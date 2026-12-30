// src/utils/aiParser.ts
var AI_PRIMARY_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";
var AI_FALLBACK_TEXT_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";
var FILLER_WORDS = [
  "um",
  "uh",
  "erm",
  "er",
  "hmm",
  "like",
  "basically",
  "actually",
  "literally",
  "sort of",
  "kind of",
  "you know",
  "i mean"
];
function clampHalfBand(value, fallback = 5.5) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(0, Math.min(9, n));
  return Math.round(clamped * 2) / 2;
}
function roundOfficialBandAverage(bands) {
  if (bands.length === 0) return 0;
  const sum = bands.reduce((a, b) => a + b, 0);
  const avg = sum / bands.length;
  return clampHalfBand(avg, 0);
}
function computeSpeakingMetrics(transcript, durationSeconds) {
  const cleaned = transcript.trim();
  const safeDuration = Math.max(1, Math.round(durationSeconds || 1));
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const wordsPerMinute = Math.round(wordCount / safeDuration * 60);
  const lowerText = ` ${cleaned.toLowerCase().replace(/[.,!?;:()"']/g, " ")} `;
  let fillerWordCount = 0;
  for (const filler of FILLER_WORDS) {
    const escaped = filler.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`\\b${escaped}\\b`, "g");
    const matches = lowerText.match(re);
    if (matches) fillerWordCount += matches.length;
  }
  const normWords = words.map((w) => w.toLowerCase().replace(/[^a-z']/g, "")).filter(Boolean);
  let dupes = 0;
  const freq = /* @__PURE__ */ new Map();
  for (let i = 0; i < normWords.length; i++) {
    const w = normWords[i];
    if (i > 0 && normWords[i - 1] === w) dupes += 1;
    if (w.length >= 4) freq.set(w, (freq.get(w) ?? 0) + 1);
  }
  let excessRepeats = 0;
  for (const count of freq.values()) {
    if (count > 3) excessRepeats += count - 3;
  }
  const repeatedWordRate = normWords.length > 0 ? Number(Math.min(1, (dupes + excessRepeats) / normWords.length).toFixed(3)) : 0;
  const pauseMarkers = (cleaned.match(/\.\.\.|—|--|\[pause\]/gi) ?? []).length;
  const cadencePenalty = wordCount > 0 && wordsPerMinute < 95 ? Math.max(0, Math.round((95 - wordsPerMinute) / 20)) : 0;
  const longPauseEstimate = pauseMarkers + cadencePenalty;
  return {
    durationSeconds: safeDuration,
    wordCount,
    wordsPerMinute,
    fillerWordCount,
    repeatedWordRate,
    longPauseEstimate
  };
}
function extractJsonObject(raw) {
  let cleaned = (raw ?? "").trim();
  cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
  }
  const start = cleaned.indexOf("{");
  if (start === -1) {
    throw new Error("Model response did not contain a JSON object.");
  }
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === "\\") {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        const candidate = cleaned.slice(start, i + 1);
        const parsed = JSON.parse(candidate);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed;
        }
        break;
      }
    }
  }
  throw new Error("Failed to parse balanced JSON object from AI response.");
}
function asString(v, fallback = "") {
  return typeof v === "string" ? v.trim() : fallback;
}
function asStringArray(v, max = 6) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => typeof x === "string" ? x.trim() : "").filter(Boolean).slice(0, max);
}
function asVocabArray(v) {
  if (!Array.isArray(v)) return [];
  return v.map((item) => {
    if (!item || typeof item !== "object") return null;
    const rec = item;
    const word = asString(rec.word);
    if (!word) return null;
    return {
      word,
      meaning: asString(rec.meaning, "Useful academic/exam expression."),
      example: asString(rec.example)
    };
  }).filter((x) => x !== null).slice(0, 6);
}
function normalizeCategory(raw) {
  const s = asString(raw).toLowerCase();
  if (s.includes("vocab") || s.includes("lex")) return "vocab";
  if (s.includes("cohes") || s.includes("coher")) return "cohesion";
  if (s.includes("task")) return "task";
  return "grammar";
}
function parseWritingEvaluation(rawText) {
  const obj = extractJsonObject(rawText);
  const rawCriteria = obj.criteria && typeof obj.criteria === "object" ? obj.criteria : {};
  const readCrit = (key, altKey) => {
    const entry = rawCriteria[key] ?? (altKey ? rawCriteria[altKey] : void 0) ?? {};
    return {
      band: clampHalfBand(entry.band, clampHalfBand(obj.overall_band, 5.5)),
      feedback: asString(entry.feedback, "No detailed feedback returned for this criterion."),
      evidence: asStringArray(entry.evidence, 4)
    };
  };
  const ta = readCrit("task_achievement_or_response", "task_response");
  const cc = readCrit("coherence_and_cohesion");
  const lr = readCrit("lexical_resource");
  const gra = readCrit("grammatical_range_and_accuracy");
  const computedOverall = roundOfficialBandAverage([ta.band, cc.band, lr.band, gra.band]);
  const reportedOverall = obj.overall_band !== void 0 ? clampHalfBand(obj.overall_band, computedOverall) : computedOverall;
  const rawCorrections = Array.isArray(obj.line_by_line_corrections) ? obj.line_by_line_corrections : [];
  const lineByLine = rawCorrections.map((item) => {
    if (!item || typeof item !== "object") return null;
    const r = item;
    const original = asString(r.original);
    const improved = asString(r.improved);
    if (!original || !improved) return null;
    return {
      original,
      improved,
      reason: asString(r.reason, "Improves precision and examiner clarity."),
      category: normalizeCategory(r.category)
    };
  }).filter((x) => x !== null).slice(0, 8);
  return {
    skill: "writing",
    overall_band: reportedOverall,
    criteria: {
      task_achievement_or_response: ta,
      coherence_and_cohesion: cc,
      lexical_resource: lr,
      grammatical_range_and_accuracy: gra
    },
    word_count_penalty_note: typeof obj.word_count_penalty_note === "string" && obj.word_count_penalty_note.trim() ? obj.word_count_penalty_note.trim() : null,
    top_strengths: asStringArray(obj.top_strengths, 4),
    priority_improvements: asStringArray(obj.priority_improvements, 5),
    line_by_line_corrections: lineByLine,
    upgraded_paragraph_example: asString(obj.upgraded_paragraph_example),
    suggested_vocab_to_star: asVocabArray(obj.suggested_vocab_to_star)
  };
}
function parseSpeakingEvaluation(rawText, fallbackMetrics) {
  const obj = extractJsonObject(rawText);
  const rawCriteria = obj.criteria && typeof obj.criteria === "object" ? obj.criteria : {};
  const readSCrit = (key, defaultDisclaimer) => {
    const entry = rawCriteria[key] ?? {};
    return {
      band: clampHalfBand(entry.band, clampHalfBand(obj.overall_band, 5.5)),
      feedback: asString(entry.feedback, "No detailed feedback returned."),
      ...defaultDisclaimer ? { disclaimer: asString(entry.disclaimer, defaultDisclaimer) } : {}
    };
  };
  const fc = readSCrit("fluency_and_coherence");
  const lr = readSCrit("lexical_resource");
  const gra = readSCrit("grammatical_range_and_accuracy");
  const pr = readSCrit(
    "pronunciation_estimated",
    "Estimated from transcript/delivery cues; not acoustic phoneme grading."
  );
  const computedOverall = roundOfficialBandAverage([fc.band, lr.band, gra.band, pr.band]);
  const reportedOverall = obj.overall_band !== void 0 ? clampHalfBand(obj.overall_band, computedOverall) : computedOverall;
  const dm = obj.delivery_metrics && typeof obj.delivery_metrics === "object" ? obj.delivery_metrics : {};
  const rawFixes = Array.isArray(obj.fixes) ? obj.fixes : [];
  const fixes = rawFixes.map((item) => {
    if (!item || typeof item !== "object") return null;
    const r = item;
    const original_phrase = asString(r.original_phrase);
    const more_natural_band8 = asString(r.more_natural_band8);
    if (!original_phrase || !more_natural_band8) return null;
    return { original_phrase, more_natural_band8, why: asString(r.why, "More idiomatic and natural.") };
  }).filter((x) => x !== null).slice(0, 6);
  return {
    skill: "speaking",
    overall_band: reportedOverall,
    criteria: {
      fluency_and_coherence: fc,
      lexical_resource: lr,
      grammatical_range_and_accuracy: gra,
      pronunciation_estimated: pr
    },
    delivery_metrics: {
      wpm: Number.isFinite(Number(dm.wpm)) && Number(dm.wpm) > 0 ? Math.round(Number(dm.wpm)) : fallbackMetrics.wordsPerMinute,
      filler_count: Number.isFinite(Number(dm.filler_count)) && Number(dm.filler_count) >= 0 ? Math.round(Number(dm.filler_count)) : fallbackMetrics.fillerWordCount,
      length_verdict: asString(
        dm.length_verdict,
        fallbackMetrics.wordCount < 40 ? "Short response \u2014 aim to develop ideas with concrete examples." : "Adequate response length."
      )
    },
    strengths: asStringArray(obj.strengths, 4),
    fixes,
    follow_up_questions: asStringArray(obj.follow_up_questions, 3),
    model_upgraded_answer: asString(obj.model_upgraded_answer),
    suggested_vocab_to_star: asVocabArray(obj.suggested_vocab_to_star)
  };
}
function validateAiRequest(body) {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Request body must be a JSON object." };
  }
  const r = body;
  if (r.skill === "writing") {
    const taskType = r.taskType === "task1" ? "task1" : r.taskType === "task2" ? "task2" : null;
    if (!taskType) return { ok: false, error: "Invalid taskType (expected task1 or task2)." };
    const prompt = asString(r.prompt);
    const essay = asString(r.essay);
    if (!prompt || prompt.length > 4e3) return { ok: false, error: "Missing or oversized prompt." };
    if (!essay || essay.split(/\s+/).filter(Boolean).length < 10) {
      return { ok: false, error: "Please write at least 10 words before requesting AI evaluation." };
    }
    if (essay.length > 12e3) return { ok: false, error: "Essay exceeds maximum length (12,000 chars)." };
    const imageDataUrl = typeof r.imageDataUrl === "string" && r.imageDataUrl.startsWith("data:image/") && r.imageDataUrl.length <= 25e5 ? r.imageDataUrl : void 0;
    return {
      ok: true,
      data: {
        skill: "writing",
        taskType,
        prompt,
        essay,
        wordCount: typeof r.wordCount === "number" ? Math.max(0, Math.round(r.wordCount)) : essay.split(/\s+/).filter(Boolean).length,
        imageDataUrl
      }
    };
  }
  if (r.skill === "speaking") {
    const transcript = asString(r.transcript);
    if (!transcript || transcript.split(/\s+/).filter(Boolean).length < 8) {
      return { ok: false, error: "Please speak or enter at least 8 words of transcript before evaluation." };
    }
    if (transcript.length > 12e3) return { ok: false, error: "Transcript exceeds maximum length (12,000 chars)." };
    const part = r.part === 1 || r.part === 2 || r.part === 3 || r.part === "full" ? r.part : 1;
    return {
      ok: true,
      data: {
        skill: "speaking",
        part,
        topic: asString(r.topic, "IELTS Speaking Practice").slice(0, 600),
        prompts: asStringArray(r.prompts, 10),
        transcript,
        durationSeconds: Math.max(1, Math.min(900, Math.round(Number(r.durationSeconds) || 30))),
        wordCount: typeof r.wordCount === "number" ? Math.max(0, Math.round(r.wordCount)) : transcript.split(/\s+/).filter(Boolean).length
      }
    };
  }
  return { ok: false, error: "Unsupported skill (expected writing or speaking)." };
}

// server/nimProxy.ts
var NIM_ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";
var REQUEST_TIMEOUT_MS = 9e4;
var nextKeyStartIdx = 0;
function parseApiKeys(input) {
  const rawItems = Array.isArray(input) ? input : input ? [input] : [];
  const out = [];
  for (const item of rawItems) {
    for (const part of String(item ?? "").split(/[\s,;]+/)) {
      const k = part.trim();
      if (k && !out.includes(k)) out.push(k);
    }
  }
  return out;
}
function buildWritingSystemPrompt(taskType) {
  const criterionLabel = taskType === "task1" ? "Task Achievement" : "Task Response";
  const minWords = taskType === "task1" ? 150 : 250;
  return [
    `You are an experienced, FAIR, accurately calibrated IELTS Writing Examiner grading an official ${taskType === "task1" ? "Academic Task 1" : "Task 2"} response.`,
    `Evaluate accurately against the 4 official IELTS public band descriptors (0.0\u20139.0, 0.5 steps):`,
    `1. ${criterionLabel} (TA/TR)`,
    "2. Coherence and Cohesion (CC)",
    "3. Lexical Resource (LR)",
    "4. Grammatical Range and Accuracy (GRA)",
    "",
    "CALIBRATION ANCHORS (score objectively \u2014 NEVER deflate strong writing to 6.5 and NEVER inflate weak writing):",
    "- Band 5.0\u20135.5: Partial task coverage, noticeable repetitive/simple language, frequent grammar errors that cause strain, weak paragraphing.",
    "- Band 6.0\u20136.5: Addresses all parts adequately with a clear overall direction, some mechanical linkers or awkward collocations, mix of simple/complex sentences with noticeable but non-blocking errors.",
    "- Band 7.0\u20137.5: Covers all task parts well with a clear overview (Task 1) or well-developed position (Task 2), logical paragraph progression, flexible and precise vocabulary (minor imprecision allowed), frequent error-free sentences with strong control.",
    "- Band 8.0\u20138.5: Thorough, insightful, well-supported response; skillful effortless cohesion; wide natural lexical range with rare slight slips; the large majority of sentences are completely error-free with strong syntactic variety.",
    "- Band 9.0: Fully developed, authoritative, natural and effortless throughout; virtually zero errors in vocabulary, grammar, or cohesion.",
    "",
    "FAIRNESS RULES (critical):",
    "- Do NOT artificially cap well-written, coherent, error-free essays at 6.5 or 7.0. A strong, polished essay (even Band 8.0\u20139.0 quality) MUST receive 8.0\u20139.0 honestly.",
    "- Rare stylistic preferences, British vs American spelling consistency, or 1\u20132 tiny slips must NOT drag a Band 8 criterion down to 6.5.",
    `- Only apply a proportional word-count note/penalty when meaningfully below ${minWords} words (e.g. a 140-word Task 1 deserves a mild note, NOT a 2-band crash).`,
    "- If a Task 1 chart/diagram image is attached, reward accurate figures, key trends, extremes, and comparisons from the visual.",
    "- Compute overall_band as the official mean of the 4 criteria rounded to the nearest 0.5 (.25 -> .5, .75 -> next whole).",
    "- Replace every 0.0 placeholder below with the true earned band score (0.0 to 9.0 in 0.5 steps).",
    "Return ONLY a single valid JSON object (no prose before or after, no markdown fences) matching this exact schema:",
    JSON.stringify({
      overall_band: 0,
      criteria: {
        task_achievement_or_response: { band: 0, feedback: "concise fair examiner note", evidence: ["exact quote"] },
        coherence_and_cohesion: { band: 0, feedback: "concise note", evidence: ["quote"] },
        lexical_resource: { band: 0, feedback: "concise note", evidence: ["quote"] },
        grammatical_range_and_accuracy: { band: 0, feedback: "concise note", evidence: ["quote"] }
      },
      word_count_penalty_note: null,
      top_strengths: ["bullet 1", "bullet 2", "bullet 3"],
      priority_improvements: ["actionable bullet 1", "bullet 2", "bullet 3"],
      line_by_line_corrections: [
        { original: "exact sentence", improved: "upgraded sentence", reason: "why", category: "grammar" }
      ],
      upgraded_paragraph_example: "1 rewritten paragraph showing how to elevate the response by +0.5 to +1.0 band",
      suggested_vocab_to_star: [
        { word: "word or collocation", meaning: "clear plain meaning", example: "short IELTS example sentence" }
      ]
    })
  ].join("\n");
}
function buildSpeakingSystemPrompt() {
  return [
    "You are a friendly, fair, accurately calibrated IELTS Speaking Examiner grading a candidate transcript plus measured delivery metrics.",
    "CALIBRATION ANCHORS (0.0\u20139.0, 0.5 steps \u2014 do NOT deflate strong fluent speech to 6.5 and do NOT inflate hesitant/fragmented speech):",
    "- Band 5.0\u20135.5: Frequent pauses/repetition, limited vocabulary, basic grammar with noticeable errors.",
    "- Band 6.0\u20136.5: Willing to speak at length with occasional hesitation, adequate vocabulary for familiar topics, mix of simple/complex forms.",
    "- Band 7.0\u20137.5: Speaks smoothly without noticeable effort, uses idiomatic phrasing and less common vocabulary naturally, frequent error-free sentences.",
    "- Band 8.0\u20139.0: Fluent, flexible, effortless development with precise natural vocabulary and strong grammatical control throughout.",
    "Be honest about pronunciation: you only see the transcript and timing metrics (NOT raw acoustic audio), so estimate cautiously and keep the disclaimer.",
    "Compute overall_band as the official mean of the 4 criteria rounded to the nearest 0.5.",
    "Replace every 0.0 placeholder below with the true earned band score (0.0 to 9.0 in 0.5 steps).",
    "Write model_upgraded_answer in natural, conversational SPOKEN Band 8 English (not stiff essay prose).",
    "Return ONLY a single valid JSON object (no prose before or after, no markdown fences) matching this exact schema:",
    JSON.stringify({
      overall_band: 0,
      criteria: {
        fluency_and_coherence: { band: 0, feedback: "concise note" },
        lexical_resource: { band: 0, feedback: "concise note" },
        grammatical_range_and_accuracy: { band: 0, feedback: "concise note" },
        pronunciation_estimated: {
          band: 0,
          feedback: "estimated from transcript cues and rhythm",
          disclaimer: "Estimated from transcript/delivery cues; not acoustic phoneme grading."
        }
      },
      delivery_metrics: { wpm: 120, filler_count: 2, length_verdict: "concise verdict" },
      strengths: ["bullet 1", "bullet 2"],
      fixes: [{ original_phrase: "quote", more_natural_band8: "natural upgrade", why: "reason" }],
      follow_up_questions: ["follow-up 1", "follow-up 2"],
      model_upgraded_answer: "natural spoken Band 8 response",
      suggested_vocab_to_star: [{ word: "idiom or phrase", meaning: "plain meaning", example: "short spoken example" }]
    })
  ].join("\n");
}
async function callNimWithKeyRotation(apiKeys, model, messages, maxTokens) {
  const start = nextKeyStartIdx % apiKeys.length;
  nextKeyStartIdx = (start + 1) % apiKeys.length;
  let lastStatus = 500;
  let lastErr = "Unknown upstream error";
  for (let offset = 0; offset < apiKeys.length; offset++) {
    const keyIdx = (start + offset) % apiKeys.length;
    const apiKey = apiKeys[keyIdx];
    const hasNextKey = offset < apiKeys.length - 1;
    const attempts = hasNextKey ? [0] : [0, 1];
    for (const attempt of attempts) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const res = await fetch(NIM_ENDPOINT, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model,
            messages,
            temperature: 0.25,
            top_p: 0.9,
            max_tokens: maxTokens,
            stream: false,
            chat_template_kwargs: { enable_thinking: false }
          }),
          signal: controller.signal
        });
        clearTimeout(timer);
        lastStatus = res.status;
        if (!res.ok) {
          const errBody = await res.text().catch(() => "");
          lastErr = `Upstream HTTP ${res.status}: ${errBody.slice(0, 220)}`;
          const rotatable = res.status === 401 || res.status === 403 || res.status === 429 || res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504;
          if (rotatable && hasNextKey) {
            break;
          }
          if ((res.status === 429 || res.status === 502 || res.status === 503) && attempt === 0) {
            await new Promise((r) => setTimeout(r, 1200));
            continue;
          }
          return { ok: false, status: res.status, error: lastErr };
        }
        const json = await res.json();
        const rawMsg = json.choices?.[0]?.message;
        const rawContent = rawMsg?.content;
        let content = Array.isArray(rawContent) ? rawContent.map((p) => p.text ?? "").join("\n") : typeof rawContent === "string" ? rawContent : "";
        if (!content.trim() && typeof rawMsg?.reasoning_content === "string") {
          content = rawMsg.reasoning_content;
        }
        if (!content.trim()) {
          lastErr = "Empty response content from upstream.";
          if (hasNextKey) break;
          if (attempt === 0) continue;
          return { ok: false, status: 502, error: lastErr };
        }
        return { ok: true, content, model, status: res.status };
      } catch (e) {
        clearTimeout(timer);
        lastErr = e instanceof Error ? e.message : "Network error contacting evaluation upstream.";
        if (hasNextKey) break;
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 900));
          continue;
        }
        return { ok: false, status: 504, error: lastErr };
      }
    }
  }
  return { ok: false, status: lastStatus, error: lastErr };
}
async function handleAiEvaluate(rawBody, apiKeyOrKeys) {
  const keys = parseApiKeys(apiKeyOrKeys);
  if (keys.length === 0) {
    return {
      status: 503,
      body: {
        error: "AI_KEY_MISSING",
        message: "Evaluation server keys are not configured yet (set NVIDIA_API_KEY_1 / NVIDIA_API_KEY_2 as server secrets)."
      }
    };
  }
  const validated = validateAiRequest(rawBody);
  if (!validated.ok) {
    return { status: 400, body: { error: "INVALID_REQUEST", message: validated.error } };
  }
  const req = validated.data;
  const startedAt = Date.now();
  if (req.skill === "writing") {
    const wReq = req;
    const useImage = wReq.taskType === "task1" && Boolean(wReq.imageDataUrl);
    const userText2 = [
      `TASK TYPE: ${wReq.taskType === "task1" ? "Academic Writing Task 1 (min 150 words)" : "IELTS Writing Task 2 (min 250 words)"}`,
      `MEASURED WORD COUNT: ${wReq.wordCount}`,
      `PROMPT:
${wReq.prompt}`,
      `STUDENT ESSAY:
${wReq.essay}`,
      useImage ? "Check the attached visual chart carefully: reward accurate numbers, rankings, trends, and comparisons." : "Evaluate fairly and accurately against the prompt and the official band anchors above."
    ].join("\n\n");
    const messages2 = useImage ? [
      { role: "system", content: buildWritingSystemPrompt(wReq.taskType) },
      {
        role: "user",
        content: [
          { type: "text", text: userText2 },
          { type: "image_url", image_url: { url: wReq.imageDataUrl } }
        ]
      }
    ] : [
      { role: "system", content: buildWritingSystemPrompt(wReq.taskType) },
      { role: "user", content: userText2 }
    ];
    let usedFallback = false;
    let fallbackReason;
    let nimRes2 = await callNimWithKeyRotation(keys, AI_PRIMARY_MODEL, messages2, 2600);
    if (!nimRes2.ok && !useImage) {
      fallbackReason = `Primary model HTTP ${nimRes2.status}; switched to text fallback.`;
      nimRes2 = await callNimWithKeyRotation(keys, AI_FALLBACK_TEXT_MODEL, messages2, 2600);
      usedFallback = true;
    } else if (!nimRes2.ok && useImage && (nimRes2.status === 400 || nimRes2.status === 422 || nimRes2.status === 503)) {
      fallbackReason = nimRes2.status === 503 ? "Image check returned HTTP 503; graded text-only without chart image." : `Image request returned HTTP ${nimRes2.status}; graded text-only without chart image.`;
      const textOnlyMessages = [
        { role: "system", content: buildWritingSystemPrompt(wReq.taskType) },
        { role: "user", content: `${userText2}
(Note: Visual attachment could not be processed; evaluate from essay text and prompt.)` }
      ];
      nimRes2 = await callNimWithKeyRotation(keys, AI_FALLBACK_TEXT_MODEL, textOnlyMessages, 2600);
      usedFallback = true;
    }
    if (!nimRes2.ok) {
      return { status: nimRes2.status, body: { error: "UPSTREAM_ERROR", message: nimRes2.error } };
    }
    try {
      const parsed = parseWritingEvaluation(nimRes2.content);
      parsed.meta = {
        model: nimRes2.model,
        latencyMs: Date.now() - startedAt,
        usedImage: useImage && !usedFallback && nimRes2.model === AI_PRIMARY_MODEL,
        imageRequested: useImage,
        usedFallback,
        ...fallbackReason ? { fallbackReason } : {},
        evaluatedAt: Date.now()
      };
      return { status: 200, body: { ok: true, result: parsed } };
    } catch (err) {
      return {
        status: 502,
        body: {
          error: "MALFORMED_AI_JSON",
          message: `Evaluation returned unexpected format: ${err instanceof Error ? err.message : "parse error"}`
        }
      };
    }
  }
  const sReq = req;
  const metrics = computeSpeakingMetrics(sReq.transcript, sReq.durationSeconds);
  const userText = [
    `SPEAKING PART: ${sReq.part}`,
    `TOPIC: ${sReq.topic}`,
    `PROMPTS:
${sReq.prompts.map((p, i) => `${i + 1}. ${p}`).join("\n")}`,
    `DELIVERY METRICS (computed client/server):
- Duration: ${metrics.durationSeconds}s
- Words: ${metrics.wordCount}
- WPM: ${metrics.wordsPerMinute}
- Filler words: ${metrics.fillerWordCount}
- Repeated word rate: ${(metrics.repeatedWordRate * 100).toFixed(1)}%
- Long pause estimate: ${metrics.longPauseEstimate}`,
    `TRANSCRIPT:
${sReq.transcript}`
  ].join("\n\n");
  const messages = [
    { role: "system", content: buildSpeakingSystemPrompt() },
    { role: "user", content: userText }
  ];
  let nimRes = await callNimWithKeyRotation(keys, AI_PRIMARY_MODEL, messages, 2200);
  if (!nimRes.ok) {
    nimRes = await callNimWithKeyRotation(keys, AI_FALLBACK_TEXT_MODEL, messages, 2200);
  }
  if (!nimRes.ok) {
    return { status: nimRes.status, body: { error: "UPSTREAM_ERROR", message: nimRes.error } };
  }
  try {
    const parsed = parseSpeakingEvaluation(nimRes.content, metrics);
    parsed.meta = {
      model: nimRes.model,
      latencyMs: Date.now() - startedAt,
      evaluatedAt: Date.now()
    };
    return { status: 200, body: { ok: true, result: parsed } };
  } catch (err) {
    return {
      status: 502,
      body: {
        error: "MALFORMED_AI_JSON",
        message: `Evaluation returned unexpected format: ${err instanceof Error ? err.message : "parse error"}`
      }
    };
  }
}

// api/ai-evaluate.ts
var ALLOWED_ORIGINS = /* @__PURE__ */ new Set([
  "https://shihab-miah.github.io",
  "http://localhost:5173",
  "http://localhost:4173",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:4173"
]);
var MAX_BODY_BYTES = 26e5;
var BURST_LIMIT = 4;
var BURST_WINDOW_MS = 6e4;
var WINDOW_LIMIT = 12;
var LONG_WINDOW_MS = 6e5;
var MAX_TRACKED_IPS = 5e3;
var ipHits = /* @__PURE__ */ new Map();
function getAllowedOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  return ALLOWED_ORIGINS.has(origin) ? origin : null;
}
function baseHeaders(allowedOrigin) {
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    Vary: "Origin"
  };
  if (allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = allowedOrigin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
    headers["Access-Control-Max-Age"] = "600";
  }
  return headers;
}
function jsonResponse(status, payload, allowedOrigin, extraHeaders) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...baseHeaders(allowedOrigin),
      "Content-Type": "application/json",
      ...extraHeaders
    }
  });
}
function collectKeys(env) {
  const p = typeof process !== "undefined" ? process.env : void 0;
  return parseApiKeys([
    env?.NVIDIA_API_KEY_1 ?? p?.NVIDIA_API_KEY_1 ?? "",
    env?.NVIDIA_API_KEY_2 ?? p?.NVIDIA_API_KEY_2 ?? "",
    ...(env?.NVIDIA_API_KEYS ?? p?.NVIDIA_API_KEYS ?? "").split(/[\s,;]+/),
    env?.NVIDIA_API_KEY ?? p?.NVIDIA_API_KEY ?? ""
  ]);
}
function getClientIp(request) {
  const cfIp = request.headers.get("CF-Connecting-IP")?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim();
  if (xff) return xff;
  return "unknown";
}
async function hashIp(rawIp) {
  const data = new TextEncoder().encode(`mc-eval-rl-v1:${rawIp}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest)).slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function getEdgeCache() {
  const maybeCaches = globalThis.caches;
  return maybeCaches?.default ?? null;
}
async function checkAndRecordRateLimit(request) {
  const now = Date.now();
  const cutoff = now - LONG_WINDOW_MS;
  const ipHash = await hashIp(getClientIp(request));
  const merged = /* @__PURE__ */ new Set();
  const memExisting = ipHits.get(ipHash);
  if (memExisting) {
    for (const ts of memExisting) {
      if (ts > cutoff) merged.add(ts);
    }
  }
  const cache = getEdgeCache();
  const cacheUrl = `https://rate.mockcompass.internal/v1/${ipHash}`;
  if (cache) {
    try {
      const hit = await cache.match(cacheUrl);
      if (hit) {
        const cached = await hit.json();
        if (Array.isArray(cached)) {
          for (const ts of cached) {
            if (typeof ts === "number" && ts > cutoff) merged.add(ts);
          }
        }
      }
    } catch {
    }
  }
  const timestamps = Array.from(merged).sort((a, b) => a - b);
  const recentBurst = timestamps.filter((ts) => ts > now - BURST_WINDOW_MS);
  if (recentBurst.length >= BURST_LIMIT) {
    const oldestBurst = recentBurst[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldestBurst + BURST_WINDOW_MS - now) / 1e3));
    return { allowed: false, retryAfterSec };
  }
  if (timestamps.length >= WINDOW_LIMIT) {
    const oldestWindow = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldestWindow + LONG_WINDOW_MS - now) / 1e3));
    return { allowed: false, retryAfterSec };
  }
  timestamps.push(now);
  if (ipHits.size >= MAX_TRACKED_IPS && !ipHits.has(ipHash)) {
    const oldestKey = ipHits.keys().next().value;
    if (oldestKey !== void 0) ipHits.delete(oldestKey);
  }
  ipHits.set(ipHash, timestamps);
  if (cache) {
    try {
      await cache.put(
        cacheUrl,
        new Response(JSON.stringify(timestamps), {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": `public, max-age=${Math.ceil(LONG_WINDOW_MS / 1e3)}`
          }
        })
      );
    } catch {
    }
  }
  return { allowed: true };
}
async function readTextWithByteLimit(request, maxBytes) {
  const lenHeader = request.headers.get("Content-Length");
  if (lenHeader) {
    const declared = Number(lenHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false };
    }
  }
  if (!request.body) {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) return { ok: false };
    return { ok: true, text };
  }
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {
        });
        return { ok: false };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged) };
}
async function handler(request, env) {
  const allowedOrigin = getAllowedOrigin(request);
  if (request.method === "OPTIONS") {
    if (!allowedOrigin) {
      return jsonResponse(403, { error: "FORBIDDEN_ORIGIN", message: "Requests are only allowed from MockCompass." }, null);
    }
    return new Response(null, { status: 204, headers: baseHeaders(allowedOrigin) });
  }
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "METHOD_NOT_ALLOWED", message: "Use POST." }, allowedOrigin, { Allow: "POST, OPTIONS" });
  }
  if (!allowedOrigin) {
    return jsonResponse(403, { error: "FORBIDDEN_ORIGIN", message: "Requests are only allowed from MockCompass." }, null);
  }
  const contentType = request.headers.get("Content-Type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonResponse(415, { error: "UNSUPPORTED_MEDIA_TYPE", message: "Expected application/json." }, allowedOrigin);
  }
  const bodyRead = await readTextWithByteLimit(request, MAX_BODY_BYTES);
  if (!bodyRead.ok) {
    return jsonResponse(413, { error: "PAYLOAD_TOO_LARGE", message: "Request payload is too large." }, allowedOrigin);
  }
  let body;
  try {
    body = JSON.parse(bodyRead.text);
  } catch {
    return jsonResponse(400, { error: "INVALID_JSON", message: "Malformed JSON body." }, allowedOrigin);
  }
  const rl = await checkAndRecordRateLimit(request);
  if (!rl.allowed) {
    return jsonResponse(
      429,
      { error: "RATE_LIMITED", message: "Too many review requests. Please wait a minute and try again." },
      allowedOrigin,
      { "Retry-After": String(rl.retryAfterSec) }
    );
  }
  const keys = collectKeys(env);
  const { status, body: out } = await handleAiEvaluate(body, keys);
  return jsonResponse(status, out, allowedOrigin);
}

// worker/index.ts
var index_default = {
  async fetch(request, env) {
    return handler(request, env);
  }
};
export {
  index_default as default
};
