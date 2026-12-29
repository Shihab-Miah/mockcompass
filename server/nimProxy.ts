/**
 * Server-side NVIDIA NIM proxy handler shared by:
 *  - Vite dev & preview middleware (`vite.config.ts`)
 *  - Portable Edge/Serverless handler (`api/ai-evaluate.ts`)
 *
 * SECURITY: Reads NVIDIA_API_KEY strictly from server environment — never bundled client-side!
 */
import {
  AI_FALLBACK_TEXT_MODEL,
  AI_PRIMARY_MODEL,
  computeSpeakingMetrics,
  parseSpeakingEvaluation,
  parseWritingEvaluation,
  validateAiRequest,
  type AiEvaluateRequestSpeaking,
  type AiEvaluateRequestWriting,
} from '../src/utils/aiParser.ts';

const NIM_ENDPOINT = 'https://integrate.api.nvidia.com/v1/chat/completions';
const REQUEST_TIMEOUT_MS = 90_000;

function buildWritingSystemPrompt(taskType: 'task1' | 'task2'): string {
  const criterionLabel = taskType === 'task1' ? 'Task Achievement' : 'Task Response';
  return [
    'You are a strict, fair, certified IELTS Writing Examiner evaluating a student response.',
    `Grade strictly against official IELTS Writing ${taskType === 'task1' ? 'Task 1' : 'Task 2'} public band descriptors:`,
    `1. ${criterionLabel} (TA/TR)`,
    '2. Coherence and Cohesion (CC)',
    '3. Lexical Resource (LR)',
    '4. Grammatical Range and Accuracy (GRA)',
    'Apply realistic word-count penalties if below 150 words (Task 1) or 250 words (Task 2).',
    'Round every band score to the nearest 0.5 between 0.0 and 9.0.',
    'If a Task 1 chart/diagram image is attached, verify whether the student accurately cites real figures, comparisons, extremes, and overall trends from the visual!',
    'Return ONLY a single valid JSON object (no prose before or after, no markdown fences) matching this exact schema:',
    JSON.stringify({
      overall_band: 6.5,
      criteria: {
        task_achievement_or_response: { band: 6.5, feedback: 'concise examiner note', evidence: ['exact quote'] },
        coherence_and_cohesion: { band: 6.5, feedback: 'concise note', evidence: ['quote'] },
        lexical_resource: { band: 6.0, feedback: 'concise note', evidence: ['quote'] },
        grammatical_range_and_accuracy: { band: 6.5, feedback: 'concise note', evidence: ['quote'] },
      },
      word_count_penalty_note: null,
      top_strengths: ['bullet 1', 'bullet 2', 'bullet 3'],
      priority_improvements: ['actionable bullet 1', 'bullet 2', 'bullet 3'],
      line_by_line_corrections: [
        { original: 'exact sentence', improved: 'upgraded sentence', reason: 'why', category: 'grammar' },
      ],
      upgraded_paragraph_example: '1 rewritten paragraph targeting Band +1.0 to +1.5',
      suggested_vocab_to_star: [
        { word: 'word or collocation', meaning: 'clear plain meaning', example: 'short IELTS example sentence' },
      ],
    }),
  ].join('\n');
}

function buildSpeakingSystemPrompt(): string {
  return [
    'You are a friendly, realistic IELTS Speaking Examiner grading a candidate transcript plus measured delivery metrics.',
    'Be honest about pronunciation: you only see the transcript and timing metrics (NOT raw acoustic audio), so estimate cautiously and keep the disclaimer.',
    'Round every band score to the nearest 0.5 between 0.0 and 9.0.',
    'Write model_upgraded_answer in natural, conversational SPOKEN Band 8 English (not stiff essay prose).',
    'Return ONLY a single valid JSON object (no prose before or after, no markdown fences) matching this exact schema:',
    JSON.stringify({
      overall_band: 6.5,
      criteria: {
        fluency_and_coherence: { band: 6.5, feedback: 'concise note' },
        lexical_resource: { band: 6.5, feedback: 'concise note' },
        grammatical_range_and_accuracy: { band: 6.0, feedback: 'concise note' },
        pronunciation_estimated: {
          band: 6.5,
          feedback: 'estimated from transcript cues and rhythm',
          disclaimer: 'Estimated from transcript/delivery cues; not acoustic phoneme grading.',
        },
      },
      delivery_metrics: { wpm: 120, filler_count: 2, length_verdict: 'concise verdict' },
      strengths: ['bullet 1', 'bullet 2'],
      fixes: [{ original_phrase: 'quote', more_natural_band8: 'natural upgrade', why: 'reason' }],
      follow_up_questions: ['follow-up 1', 'follow-up 2'],
      model_upgraded_answer: 'natural spoken Band 8 response',
      suggested_vocab_to_star: [{ word: 'idiom or phrase', meaning: 'plain meaning', example: 'short spoken example' }],
    }),
  ].join('\n');
}

async function callNimWithRetry(
  apiKey: string,
  model: string,
  messages: unknown[],
  maxTokens: number
): Promise<{ ok: true; content: string; model: string; status: number } | { ok: false; status: number; error: string }> {
  const attempts = [0, 1]; // 1 retry on transient 429 / 502 / 503
  let lastStatus = 500;
  let lastErr = 'Unknown upstream error';

  for (const attempt of attempts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(NIM_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.25,
          top_p: 0.9,
          max_tokens: maxTokens,
          stream: false,
          chat_template_kwargs: { enable_thinking: false },
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      lastStatus = res.status;

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        lastErr = `NVIDIA NIM HTTP ${res.status}: ${errBody.slice(0, 240)}`;
        if ((res.status === 429 || res.status === 502 || res.status === 503) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        return { ok: false, status: res.status, error: lastErr };
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string | Array<{ text?: string }>; reasoning_content?: string } }>;
      };
      const rawMsg = json.choices?.[0]?.message;
      const rawContent = rawMsg?.content;
      let content = Array.isArray(rawContent)
        ? rawContent.map((p) => p.text ?? '').join('\n')
        : typeof rawContent === 'string'
          ? rawContent
          : '';
      if (!content.trim() && typeof rawMsg?.reasoning_content === 'string') {
        content = rawMsg.reasoning_content;
      }
      if (!content.trim()) {
        lastErr = 'Empty response content from NVIDIA NIM.';
        if (attempt === 0) continue;
        return { ok: false, status: 502, error: lastErr };
      }
      return { ok: true, content, model, status: res.status };
    } catch (e) {
      clearTimeout(timer);
      lastErr = e instanceof Error ? e.message : 'Network error contacting NVIDIA NIM.';
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }
      return { ok: false, status: 504, error: lastErr };
    }
  }
  return { ok: false, status: lastStatus, error: lastErr };
}

export async function handleAiEvaluate(
  rawBody: unknown,
  apiKey: string | undefined
): Promise<{ status: number; body: Record<string, unknown> }> {
  const key = (apiKey ?? '').trim();
  if (!key) {
    return {
      status: 503,
      body: {
        error: 'AI_KEY_MISSING',
        message: 'Add NVIDIA_API_KEY to .env.local (server-side only) and restart the server to enable live AI grading.',
      },
    };
  }

  const validated = validateAiRequest(rawBody);
  if (!validated.ok) {
    return { status: 400, body: { error: 'INVALID_REQUEST', message: validated.error } };
  }

  const req = validated.data;
  const startedAt = Date.now();

  if (req.skill === 'writing') {
    const wReq = req as AiEvaluateRequestWriting;
    const useImage = wReq.taskType === 'task1' && Boolean(wReq.imageDataUrl);
    const userText = [
      `TASK TYPE: ${wReq.taskType === 'task1' ? 'Academic Writing Task 1 (min 150 words)' : 'IELTS Writing Task 2 (min 250 words)'}`,
      `MEASURED WORD COUNT: ${wReq.wordCount}`,
      `PROMPT:\n${wReq.prompt}`,
      `STUDENT ESSAY:\n${wReq.essay}`,
      useImage
        ? 'Check the attached visual chart carefully: verify reported numbers, rankings, trends, and comparisons.'
        : 'Evaluate strictly against the prompt and official descriptors.',
    ].join('\n\n');

    const messages = useImage
      ? [
          { role: 'system', content: buildWritingSystemPrompt(wReq.taskType) },
          {
            role: 'user',
            content: [
              { type: 'text', text: userText },
              { type: 'image_url', image_url: { url: wReq.imageDataUrl } },
            ],
          },
        ]
      : [
          { role: 'system', content: buildWritingSystemPrompt(wReq.taskType) },
          { role: 'user', content: userText },
        ];

    let usedFallback = false;
    let fallbackReason: string | undefined;
    let nimRes = await callNimWithRetry(key, AI_PRIMARY_MODEL, messages, 2600);
    // Automatic fallback to fast text model if VL fails on text-only or busy 503
    if (!nimRes.ok && !useImage) {
      fallbackReason = `Primary model HTTP ${nimRes.status}; switched to text fallback.`;
      nimRes = await callNimWithRetry(key, AI_FALLBACK_TEXT_MODEL, messages, 2600);
      usedFallback = true;
    } else if (!nimRes.ok && useImage && (nimRes.status === 400 || nimRes.status === 422 || nimRes.status === 503)) {
      fallbackReason =
        nimRes.status === 503
          ? 'VL image screening returned HTTP 503; graded text-only without chart image.'
          : `VL image request returned HTTP ${nimRes.status}; graded text-only without chart image.`;
      const textOnlyMessages = [
        { role: 'system', content: buildWritingSystemPrompt(wReq.taskType) },
        { role: 'user', content: `${userText}\n(Note: Visual attachment could not be processed; evaluate from essay text and prompt.)` },
      ];
      nimRes = await callNimWithRetry(key, AI_FALLBACK_TEXT_MODEL, textOnlyMessages, 2600);
      usedFallback = true;
    }

    if (!nimRes.ok) {
      return { status: nimRes.status, body: { error: 'UPSTREAM_ERROR', message: nimRes.error } };
    }

    try {
      const parsed = parseWritingEvaluation(nimRes.content);
      parsed.meta = {
        model: nimRes.model,
        latencyMs: Date.now() - startedAt,
        usedImage: useImage && !usedFallback && nimRes.model === AI_PRIMARY_MODEL,
        imageRequested: useImage,
        usedFallback,
        ...(fallbackReason ? { fallbackReason } : {}),
        evaluatedAt: Date.now(),
      };
      return { status: 200, body: { ok: true, result: parsed } };
    } catch (err) {
      return {
        status: 502,
        body: {
          error: 'MALFORMED_AI_JSON',
          message: `AI returned unexpected format: ${err instanceof Error ? err.message : 'parse error'}`,
        },
      };
    }
  }

  // Speaking evaluation
  const sReq = req as AiEvaluateRequestSpeaking;
  const metrics = computeSpeakingMetrics(sReq.transcript, sReq.durationSeconds);
  const userText = [
    `SPEAKING PART: ${sReq.part}`,
    `TOPIC: ${sReq.topic}`,
    `PROMPTS:\n${sReq.prompts.map((p, i) => `${i + 1}. ${p}`).join('\n')}`,
    `DELIVERY METRICS (computed client/server):\n- Duration: ${metrics.durationSeconds}s\n- Words: ${metrics.wordCount}\n- WPM: ${metrics.wordsPerMinute}\n- Filler words: ${metrics.fillerWordCount}\n- Repeated word rate: ${(metrics.repeatedWordRate * 100).toFixed(1)}%\n- Long pause estimate: ${metrics.longPauseEstimate}`,
    `TRANSCRIPT:\n${sReq.transcript}`,
  ].join('\n\n');

  const messages = [
    { role: 'system', content: buildSpeakingSystemPrompt() },
    { role: 'user', content: userText },
  ];

  let nimRes = await callNimWithRetry(key, AI_PRIMARY_MODEL, messages, 2200);
  if (!nimRes.ok) {
    nimRes = await callNimWithRetry(key, AI_FALLBACK_TEXT_MODEL, messages, 2200);
  }
  if (!nimRes.ok) {
    return { status: nimRes.status, body: { error: 'UPSTREAM_ERROR', message: nimRes.error } };
  }

  try {
    const parsed = parseSpeakingEvaluation(nimRes.content, metrics);
    parsed.meta = {
      model: nimRes.model,
      latencyMs: Date.now() - startedAt,
      evaluatedAt: Date.now(),
    };
    return { status: 200, body: { ok: true, result: parsed } };
  } catch (err) {
    return {
      status: 502,
      body: {
        error: 'MALFORMED_AI_JSON',
        message: `AI returned unexpected format: ${err instanceof Error ? err.message : 'parse error'}`,
      },
    };
  }
}
