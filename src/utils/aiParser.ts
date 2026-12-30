/**
 * Shared AI Evaluation schemas, speech delivery metrics, and resilient
 * NVIDIA NIM / Nemotron JSON parser (strips <think> reasoning tags and markdown fences,
 * clamps bands to 0.0–9.0 in 0.5 increments, guarantees crash-free typed output).
 *
 * Works identically in Node (Vite proxy + tests), Edge/Workers, and Browser UI.
 */

export const AI_TEXT_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b';
export const AI_PRIMARY_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
export const AI_FALLBACK_TEXT_MODEL = 'nvidia/nemotron-3.5-lightning-30b-a3b';

export const FILLER_WORDS = [
  'um',
  'uh',
  'erm',
  'er',
  'hmm',
  'like',
  'basically',
  'actually',
  'literally',
  'sort of',
  'kind of',
  'you know',
  'i mean',
] as const;

export interface WritingCriterionScore {
  band: number;
  feedback: string;
  evidence: string[];
}

export interface WritingCorrection {
  original: string;
  improved: string;
  reason: string;
  category: 'grammar' | 'vocab' | 'cohesion' | 'task';
}

export interface SuggestedVocabItem {
  word: string;
  meaning: string;
  example: string;
}

export interface WritingEvaluationResult {
  skill: 'writing';
  overall_band: number;
  criteria: {
    task_achievement_or_response: WritingCriterionScore;
    coherence_and_cohesion: WritingCriterionScore;
    lexical_resource: WritingCriterionScore;
    grammatical_range_and_accuracy: WritingCriterionScore;
  };
  word_count_penalty_note: string | null;
  top_strengths: string[];
  priority_improvements: string[];
  line_by_line_corrections: WritingCorrection[];
  upgraded_paragraph_example: string;
  suggested_vocab_to_star: SuggestedVocabItem[];
  meta?: {
    model: string;
    latencyMs: number;
    usedImage: boolean;
    usedChartFacts?: boolean;
    copiedSampleScope?: 'none' | 'task1' | 'task2' | 'both';
    imageRequested?: boolean;
    usedFallback?: boolean;
    fallbackReason?: string;
    evaluatedAt: number;
  };
}

export interface SpeakingCriterionScore {
  band: number;
  feedback: string;
  disclaimer?: string;
}

export interface SpeakingFix {
  original_phrase: string;
  more_natural_band8: string;
  why: string;
}

export interface SpeakingDeliveryMetrics {
  durationSeconds: number;
  wordCount: number;
  wordsPerMinute: number;
  fillerWordCount: number;
  repeatedWordRate: number; // 0..1 ratio of consecutive/excess repeated content words
  longPauseEstimate: number; // estimated from punctuation / ellipsis markers + slow cadence
}

export interface SpeakingEvaluationResult {
  skill: 'speaking';
  overall_band: number;
  criteria: {
    fluency_and_coherence: SpeakingCriterionScore;
    lexical_resource: SpeakingCriterionScore;
    grammatical_range_and_accuracy: SpeakingCriterionScore;
    pronunciation_estimated: SpeakingCriterionScore;
  };
  delivery_metrics: {
    wpm: number;
    filler_count: number;
    length_verdict: string;
  };
  strengths: string[];
  fixes: SpeakingFix[];
  follow_up_questions: string[];
  model_upgraded_answer: string;
  suggested_vocab_to_star: SuggestedVocabItem[];
  meta?: {
    model: string;
    latencyMs: number;
    evaluatedAt: number;
  };
}

/** Clamps and rounds any band score cleanly to 0.0–9.0 in official 0.5 increments. */
export function clampHalfBand(value: unknown, fallback = 5.5): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(0, Math.min(9, n));
  return Math.round(clamped * 2) / 2;
}

/** Official IELTS 4-criterion average rounding (.25 -> .5, .75 -> next whole). */
export function roundOfficialBandAverage(bands: number[]): number {
  if (bands.length === 0) return 0;
  const sum = bands.reduce((a, b) => a + b, 0);
  const avg = sum / bands.length;
  return clampHalfBand(avg, 0);
}

/** Computes real-time speech delivery metrics from transcript + recording duration. */
export function computeSpeakingMetrics(transcript: string, durationSeconds: number): SpeakingDeliveryMetrics {
  const cleaned = transcript.trim();
  const safeDuration = Math.max(1, Math.round(durationSeconds || 1));
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;
  const wordsPerMinute = Math.round((wordCount / safeDuration) * 60);

  const lowerText = ` ${cleaned.toLowerCase().replace(/[.,!?;:()"']/g, ' ')} `;
  let fillerWordCount = 0;
  for (const filler of FILLER_WORDS) {
    const escaped = filler.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'g');
    const matches = lowerText.match(re);
    if (matches) fillerWordCount += matches.length;
  }

  // Repeated word rate: consecutive duplicate words + heavily overused 4+ char words
  const normWords = words.map((w) => w.toLowerCase().replace(/[^a-z']/g, '')).filter(Boolean);
  let dupes = 0;
  const freq = new Map<string, number>();
  for (let i = 0; i < normWords.length; i++) {
    const w = normWords[i];
    if (i > 0 && normWords[i - 1] === w) dupes += 1;
    if (w.length >= 4) freq.set(w, (freq.get(w) ?? 0) + 1);
  }
  let excessRepeats = 0;
  for (const count of freq.values()) {
    if (count > 3) excessRepeats += count - 3;
  }
  const repeatedWordRate = normWords.length > 0
    ? Number(Math.min(1, (dupes + excessRepeats) / normWords.length).toFixed(3))
    : 0;

  const pauseMarkers = (cleaned.match(/\.\.\.|—|--|\[pause\]/gi) ?? []).length;
  const cadencePenalty = wordCount > 0 && wordsPerMinute < 95 ? Math.max(0, Math.round((95 - wordsPerMinute) / 20)) : 0;
  const longPauseEstimate = pauseMarkers + cadencePenalty;

  return {
    durationSeconds: safeDuration,
    wordCount,
    wordsPerMinute,
    fillerWordCount,
    repeatedWordRate,
    longPauseEstimate,
  };
}

/** Strips Nemotron `<think>...</think>` reasoning blocks and ```json code fences, then extracts balanced JSON. */
export function extractJsonObject(raw: string): Record<string, unknown> {
  let cleaned = (raw ?? '').trim();
  // Strip <think>...</think> blocks (including unclosed trailing think if truncated)
  cleaned = cleaned.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  // Remove markdown code fences
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  // Try direct parse first
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall through to balanced-brace scanner
  }

  // Extract first balanced {...} JSON object
  const start = cleaned.indexOf('{');
  if (start === -1) {
    throw new Error('Model response did not contain a JSON object.');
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
    if (ch === '\\') {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        const candidate = cleaned.slice(start, i + 1);
        const parsed = JSON.parse(candidate) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
        break;
      }
    }
  }
  throw new Error('Failed to parse balanced JSON object from AI response.');
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v.trim() : fallback;
}

function asStringArray(v: unknown, max = 6): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => (typeof x === 'string' ? x.trim() : ''))
    .filter(Boolean)
    .slice(0, max);
}

function asVocabArray(v: unknown): SuggestedVocabItem[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const word = asString(rec.word);
      if (!word) return null;
      return {
        word,
        meaning: asString(rec.meaning, 'Useful academic/exam expression.'),
        example: asString(rec.example),
      };
    })
    .filter((x): x is SuggestedVocabItem => x !== null)
    .slice(0, 6);
}

function normalizeCategory(raw: unknown): WritingCorrection['category'] {
  const s = asString(raw).toLowerCase();
  if (s.includes('vocab') || s.includes('lex')) return 'vocab';
  if (s.includes('cohes') || s.includes('coher')) return 'cohesion';
  if (s.includes('task')) return 'task';
  return 'grammar';
}

/** Validates and normalizes raw NIM JSON into a strict WritingEvaluationResult. */
export function parseWritingEvaluation(rawText: string): WritingEvaluationResult {
  const obj = extractJsonObject(rawText);
  const rawCriteria = (obj.criteria && typeof obj.criteria === 'object'
    ? obj.criteria
    : {}) as Record<string, unknown>;

  const readCrit = (key: string, altKey?: string): WritingCriterionScore => {
    const entry = ((rawCriteria[key] ?? (altKey ? rawCriteria[altKey] : undefined)) ?? {}) as Record<string, unknown>;
    return {
      band: clampHalfBand(entry.band, clampHalfBand(obj.overall_band, 5.5)),
      feedback: asString(entry.feedback, 'No detailed feedback returned for this criterion.'),
      evidence: asStringArray(entry.evidence, 4),
    };
  };

  const ta = readCrit('task_achievement_or_response', 'task_response');
  const cc = readCrit('coherence_and_cohesion');
  const lr = readCrit('lexical_resource');
  const gra = readCrit('grammatical_range_and_accuracy');

  const computedOverall = roundOfficialBandAverage([ta.band, cc.band, lr.band, gra.band]);
  const hasReportedOverall =
    obj.overall_band !== null &&
    obj.overall_band !== undefined &&
    obj.overall_band !== '' &&
    Number.isFinite(Number(obj.overall_band)) &&
    Number(obj.overall_band) > 0;
  const reportedOverall = hasReportedOverall ? clampHalfBand(obj.overall_band, computedOverall) : computedOverall;

  const rawCorrections = Array.isArray(obj.line_by_line_corrections) ? obj.line_by_line_corrections : [];
  const lineByLine: WritingCorrection[] = rawCorrections
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const r = item as Record<string, unknown>;
      const original = asString(r.original);
      const improved = asString(r.improved);
      if (!original || !improved) return null;
      return {
        original,
        improved,
        reason: asString(r.reason, 'Improves precision and examiner clarity.'),
        category: normalizeCategory(r.category),
      };
    })
    .filter((x): x is WritingCorrection => x !== null)
    .slice(0, 8);

  return {
    skill: 'writing',
    overall_band: reportedOverall,
    criteria: {
      task_achievement_or_response: ta,
      coherence_and_cohesion: cc,
      lexical_resource: lr,
      grammatical_range_and_accuracy: gra,
    },
    word_count_penalty_note:
      typeof obj.word_count_penalty_note === 'string' && obj.word_count_penalty_note.trim()
        ? obj.word_count_penalty_note.trim()
        : null,
    top_strengths: asStringArray(obj.top_strengths, 4),
    priority_improvements: asStringArray(obj.priority_improvements, 5),
    line_by_line_corrections: lineByLine,
    upgraded_paragraph_example: asString(obj.upgraded_paragraph_example),
    suggested_vocab_to_star: asVocabArray(obj.suggested_vocab_to_star),
  };
}

/** Validates and normalizes raw NIM JSON into a strict SpeakingEvaluationResult. */
export function parseSpeakingEvaluation(
  rawText: string,
  fallbackMetrics: SpeakingDeliveryMetrics
): SpeakingEvaluationResult {
  const obj = extractJsonObject(rawText);
  const rawCriteria = (obj.criteria && typeof obj.criteria === 'object'
    ? obj.criteria
    : {}) as Record<string, unknown>;

  const readSCrit = (key: string, defaultDisclaimer?: string): SpeakingCriterionScore => {
    const entry = (rawCriteria[key] ?? {}) as Record<string, unknown>;
    return {
      band: clampHalfBand(entry.band, clampHalfBand(obj.overall_band, 5.5)),
      feedback: asString(entry.feedback, 'No detailed feedback returned.'),
      ...(defaultDisclaimer
        ? { disclaimer: asString(entry.disclaimer, defaultDisclaimer) }
        : {}),
    };
  };

  const fc = readSCrit('fluency_and_coherence');
  const lr = readSCrit('lexical_resource');
  const gra = readSCrit('grammatical_range_and_accuracy');
  const pr = readSCrit(
    'pronunciation_estimated',
    'Estimated from transcript/delivery cues; not acoustic phoneme grading.'
  );

  const computedOverall = roundOfficialBandAverage([fc.band, lr.band, gra.band, pr.band]);
  const hasReportedOverall =
    obj.overall_band !== null &&
    obj.overall_band !== undefined &&
    obj.overall_band !== '' &&
    Number.isFinite(Number(obj.overall_band)) &&
    Number(obj.overall_band) > 0;
  const reportedOverall = hasReportedOverall ? clampHalfBand(obj.overall_band, computedOverall) : computedOverall;

  const dm = (obj.delivery_metrics && typeof obj.delivery_metrics === 'object'
    ? obj.delivery_metrics
    : {}) as Record<string, unknown>;

  const rawFixes = Array.isArray(obj.fixes) ? obj.fixes : [];
  const fixes: SpeakingFix[] = rawFixes
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const r = item as Record<string, unknown>;
      const original_phrase = asString(r.original_phrase);
      const more_natural_band8 = asString(r.more_natural_band8);
      if (!original_phrase || !more_natural_band8) return null;
      return { original_phrase, more_natural_band8, why: asString(r.why, 'More idiomatic and natural.') };
    })
    .filter((x): x is SpeakingFix => x !== null)
    .slice(0, 6);

  return {
    skill: 'speaking',
    overall_band: reportedOverall,
    criteria: {
      fluency_and_coherence: fc,
      lexical_resource: lr,
      grammatical_range_and_accuracy: gra,
      pronunciation_estimated: pr,
    },
    delivery_metrics: {
      wpm: Number.isFinite(Number(dm.wpm)) && Number(dm.wpm) > 0 ? Math.round(Number(dm.wpm)) : fallbackMetrics.wordsPerMinute,
      filler_count:
        Number.isFinite(Number(dm.filler_count)) && Number(dm.filler_count) >= 0
          ? Math.round(Number(dm.filler_count))
          : fallbackMetrics.fillerWordCount,
      length_verdict: asString(
        dm.length_verdict,
        fallbackMetrics.wordCount < 40
          ? 'Short response — aim to develop ideas with concrete examples.'
          : 'Adequate response length.'
      ),
    },
    strengths: asStringArray(obj.strengths, 4),
    fixes,
    follow_up_questions: asStringArray(obj.follow_up_questions, 3),
    model_upgraded_answer: asString(obj.model_upgraded_answer),
    suggested_vocab_to_star: asVocabArray(obj.suggested_vocab_to_star),
  };
}

/** Validates incoming /api/ai/evaluate payload cleanly on the server. */
export interface AiEvaluateRequestWriting {
  skill: 'writing';
  taskType: 'task1' | 'task2';
  prompt: string;
  essay: string;
  wordCount: number;
  chartKey?: string;
  imageDataUrl?: string;
  sampleText?: string;
  otherTaskSampleCopied?: boolean;
}

/**
 * Detects whether a student pasted directly from a Band 8 model sample.
 * Uses normalized n-gram containment (4-grams, or 3-grams for short drafts) plus
 * longest consecutive verbatim word run so harmless shared phrases never false-trigger.
 */
export function detectModelSampleCopy(
  essay: string,
  sample: string
): { copied: boolean; overlapRatio: number; longestRun: number } {
  const tokenize = (s: string) =>
    String(s ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

  const eWords = tokenize(essay);
  const sWords = tokenize(sample);
  if (eWords.length < 15 || sWords.length < 15) {
    return { copied: false, overlapRatio: 0, longestRun: 0 };
  }

  const n = eWords.length >= 25 ? 4 : 3;
  const sampleNgrams = new Set<string>();
  for (let i = 0; i <= sWords.length - n; i++) {
    sampleNgrams.add(sWords.slice(i, i + n).join(' '));
  }

  const totalNgrams = Math.max(1, eWords.length - n + 1);
  let matchedNgrams = 0;
  for (let i = 0; i <= eWords.length - n; i++) {
    if (sampleNgrams.has(eWords.slice(i, i + n).join(' '))) matchedNgrams += 1;
  }
  const overlapRatio = Number((matchedNgrams / totalNgrams).toFixed(3));

  // Longest contiguous matching word run via position index of sample words
  const posMap = new Map<string, number[]>();
  for (let j = 0; j < sWords.length; j++) {
    const arr = posMap.get(sWords[j]);
    if (arr) arr.push(j);
    else posMap.set(sWords[j], [j]);
  }
  let longestRun = 0;
  for (let i = 0; i < eWords.length; i++) {
    const starts = posMap.get(eWords[i]);
    if (!starts) continue;
    for (const j0 of starts) {
      let len = 1;
      while (i + len < eWords.length && j0 + len < sWords.length && eWords[i + len] === sWords[j0 + len]) {
        len += 1;
      }
      if (len > longestRun) longestRun = len;
    }
  }

  const copied = overlapRatio >= 0.35 || longestRun >= 12;
  return { copied, overlapRatio, longestRun };
}

export interface AiEvaluateRequestSpeaking {
  skill: 'speaking';
  part: 1 | 2 | 3 | 'full';
  topic: string;
  prompts: string[];
  transcript: string;
  durationSeconds: number;
  wordCount: number;
}

export type AiEvaluateRequest = AiEvaluateRequestWriting | AiEvaluateRequestSpeaking;

export function validateAiRequest(body: unknown): { ok: true; data: AiEvaluateRequest } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const r = body as Record<string, unknown>;
  if (r.skill === 'writing') {
    const taskType = r.taskType === 'task1' ? 'task1' : r.taskType === 'task2' ? 'task2' : null;
    if (!taskType) return { ok: false, error: 'Invalid taskType (expected task1 or task2).' };
    const prompt = asString(r.prompt);
    const essay = asString(r.essay);
    if (!prompt || prompt.length > 4000) return { ok: false, error: 'Missing or oversized prompt.' };
    const measuredWordCount = essay ? essay.split(/\s+/).filter(Boolean).length : 0;
    if (!essay || measuredWordCount < 10) {
      return { ok: false, error: 'Please write at least 10 words before requesting evaluation.' };
    }
    if (essay.length > 12000) return { ok: false, error: 'Essay exceeds maximum length (12,000 chars).' };
    const rawChartKey = typeof r.chartKey === 'string' ? r.chartKey.trim().toLowerCase() : '';
    const chartKey = /^[a-z0-9_-]{1,40}$/.test(rawChartKey) ? rawChartKey : undefined;
    const isAllowedImageMime =
      typeof r.imageDataUrl === 'string' &&
      /^data:image\/(?:png|jpeg|webp);base64,/i.test(r.imageDataUrl) &&
      r.imageDataUrl.length <= 2_500_000;
    const imageDataUrl = isAllowedImageMime ? (r.imageDataUrl as string) : undefined;
    const sampleText =
      typeof r.sampleText === 'string' && r.sampleText.trim().length > 0
        ? r.sampleText.slice(0, 8000)
        : undefined;
    const otherTaskSampleCopied = r.otherTaskSampleCopied === true;
    return {
      ok: true,
      data: {
        skill: 'writing',
        taskType,
        prompt,
        essay,
        // Always recompute word count server-side so client values cannot be spoofed.
        wordCount: measuredWordCount,
        chartKey,
        imageDataUrl,
        sampleText,
        otherTaskSampleCopied,
      },
    };
  }
  if (r.skill === 'speaking') {
    const transcript = asString(r.transcript);
    const measuredWordCount = transcript ? transcript.split(/\s+/).filter(Boolean).length : 0;
    if (!transcript || measuredWordCount < 8) {
      return { ok: false, error: 'Please speak or enter at least 8 words of transcript before evaluation.' };
    }
    if (transcript.length > 12000) return { ok: false, error: 'Transcript exceeds maximum length (12,000 chars).' };
    const part = r.part === 1 || r.part === 2 || r.part === 3 || r.part === 'full' ? r.part : 1;
    return {
      ok: true,
      data: {
        skill: 'speaking',
        part,
        topic: asString(r.topic, 'IELTS Speaking Practice').slice(0, 600),
        prompts: asStringArray(r.prompts, 10),
        transcript,
        durationSeconds: Math.max(1, Math.min(900, Math.round(Number(r.durationSeconds) || 30))),
        // Always recompute word count server-side so client values cannot be spoofed.
        wordCount: measuredWordCount,
      },
    };
  }
  return { ok: false, error: 'Unsupported skill (expected writing or speaking).' };
}
