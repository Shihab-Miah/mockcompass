/**
 * Lazy, schema-strict content adapter for MockCompass.
 *
 * Key invariants enforced:
 *  - ZERO bulk JSON bundling: loads ONLY the single requested test/part file at runtime.
 *  - Listening schema: root is an ARRAY of 4 part objects; `questions` is wrapped in `{ test_question: [...] }`.
 *  - Reading schema: root is a single OBJECT per part; `questions` is DIRECTLY an array (NOT wrapped!).
 *  - Never hardcodes 1-13 / 14-27 / 28-40 Reading ranges — always computes ranges dynamically from actual items/answer_key.
 *  - Inline `<input=EXAMPLE>` tags are parsed as read-only examples, NEVER gradable inputs or palette items.
 *  - Speaking Part 2 intentionally blank audio strings ('') stay blank (no broken audio players).
 *  - External third-party hotlinks (oss.jumpinto.com / www.jumpinto.com) are stripped via resolveImageUrl/resolveAudioUrl.
 */
import { DATA_BASE_URL, resolveAudioUrl, resolveImageUrl } from '../config/buildMeta.ts';
import type {
  IeltsQuestionType,
  NormalizedListeningPart,
  NormalizedQuestion,
  NormalizedQuestionGroup,
  NormalizedReadingPart,
  NormalizedSpeakingPart,
  NormalizedWritingTask,
  OptionChoice,
  RawAnswerEntry,
  RawListeningPart,
  RawQuestionGroup,
  RawQuestionItem,
  RawReadingArticleItem,
  RawReadingPart,
  RawSpeakingPart,
  RawWritingTask,
  TableCellModel,
} from '../types/ielts';
import { splitAcceptedVariants } from '../utils/answerNormalizer.ts';

export interface InlineSegment {
  kind: 'text' | 'example' | 'input';
  value: string;
  questionNumber?: number;
}

/** Parses inline strings containing `<input=I (heavenly)>` examples or `<input=1>` markers. */
export function parseInlineTokens(raw: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const regex = /<input=([^>]+)>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', value: raw.slice(lastIndex, match.index) });
    }
    const inner = match[1].trim();
    if (/^\d+$/.test(inner)) {
      segments.push({ kind: 'input', value: inner, questionNumber: Number(inner) });
    } else {
      segments.push({ kind: 'example', value: inner });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < raw.length) {
    segments.push({ kind: 'text', value: raw.slice(lastIndex) });
  }
  return segments;
}

export function extractInlineExample(raw: string): string | null {
  const m = raw.match(/<input=([^>\d][^>]*)>/i);
  return m ? m[1].trim() : null;
}

/** Maps arbitrary raw type strings to MockCompass's canonical IeltsQuestionType union. */
export function inferQuestionType(rawType?: string, instruction?: string): IeltsQuestionType {
  const t = (rawType ?? '').toLowerCase();
  const inst = (instruction ?? '').toLowerCase();

  if (t.includes('map') || t.includes('diagram') || inst.includes('label the map') || inst.includes('label the plan')) {
    return 'map-labeling';
  }
  if (t.includes('tfng') || t.includes('true') || inst.includes('true / false / not given') || inst.includes('true, false')) {
    return 'tfng';
  }
  if (t.includes('ynng') || t.includes('yes') || inst.includes('yes / no / not given') || inst.includes('yes, no')) {
    return 'ynng';
  }
  if (t.includes('multi') || inst.includes('choose two') || inst.includes('choose three')) {
    return 'mcq-multi';
  }
  if (t.includes('mcq') || t.includes('choice') || inst.includes('correct letter')) {
    return 'mcq-single';
  }
  if (t.includes('table')) return 'input-table';
  if (t.includes('summary-given-list') || t.includes('word-bank') || t.includes('word_bank')) {
    return 'select-summary-given-list';
  }
  if (t.includes('select-given-list') || t.includes('matching') || t.includes('heading')) {
    return 'select-given-list';
  }
  if (t.includes('summary')) return 'input-summary';
  if (t.includes('sentence')) return 'input-sentence';
  return 'input-note';
}

function normalizeOptions(opts?: Array<string | { key?: string; value?: string; label?: string; text?: string }>): OptionChoice[] {
  if (!opts) return [];
  return opts.map((o) => {
    if (typeof o === 'string') {
      const m = o.match(/^([A-Za-z0-9ivxIVX]+)[.)]\s+(.+)$/);
      return m ? { value: m[1].trim(), label: o.trim() } : { value: o.trim(), label: o.trim() };
    }
    const label = (o.label ?? o.text ?? o.value ?? o.key ?? '').trim();
    const value = (o.value ?? o.key ?? label).trim();
    return { value, label };
  });
}

function buildAnswerLookup(entries?: RawAnswerEntry[]): Map<number, RawAnswerEntry> {
  const map = new Map<number, RawAnswerEntry>();
  for (const e of entries ?? []) {
    const n = Number(e.question_number ?? e.number ?? e.id);
    if (Number.isFinite(n) && n > 0) map.set(n, e);
  }
  return map;
}

function toMs(val: number): number {
  // Handle seconds (typical small numbers like 14.5) vs milliseconds (> 1000 for multi-minute audio)
  return val > 1000 ? Math.round(val) : Math.round(val * 1000);
}

/** Human-readable question range computed strictly from actual items, never hardcoded. */
export function computeRangeLabel(questions: NormalizedQuestion[]): string {
  if (questions.length === 0) return 'No questions';
  const nums = questions.map((q) => q.number).sort((a, b) => a - b);
  return `Q${nums[0]}–${nums[nums.length - 1]}`;
}

/** Human-readable question-type label for ReviewDashboard analytics. */
export const QUESTION_TYPE_LABELS: Record<IeltsQuestionType, string> = {
  'input-note': 'Note Completion',
  'input-table': 'Table Completion',
  'input-summary': 'Summary Completion',
  'input-sentence': 'Sentence Completion',
  'select-summary-given-list': 'Summary (Word Bank)',
  'select-given-list': 'Matching / Headings',
  'mcq-single': 'Multiple Choice (Single)',
  'mcq-multi': 'Multiple Choice (Multi)',
  tfng: 'True / False / Not Given',
  ynng: 'Yes / No / Not Given',
  'map-labeling': 'Map / Diagram Labeling',
};

function normalizeQuestionGroups(
  rawGroups: RawQuestionGroup[],
  partNumber: number,
  answerMap: Map<number, RawAnswerEntry>,
  explainByQ: Map<number, { explain?: string; gid?: string }>
): NormalizedQuestionGroup[] {
  return rawGroups.map((grp, gIdx) => {
    const instruction = grp.instruction ?? grp.title ?? '';
    const gType = inferQuestionType(grp.type, instruction);
    const wordBank = grp.word_bank
      ? grp.word_bank.map((w) => ({ value: w.key, label: `${w.key}. ${w.label}` }))
      : normalizeOptions(grp.options);
    const rawItems = grp.items ?? grp.questions ?? [];

    const questions: NormalizedQuestion[] = [];
    for (const item of rawItems) {
      // Skip explicit read-only example rows from grading & Question Palette!
      if (item.type === 'example') continue;
      const qNum = Number(item.number ?? item.id);
      if (!Number.isFinite(qNum) || qNum <= 0) continue;

      const ansEntry = answerMap.get(qNum);
      const explainMeta = explainByQ.get(qNum);
      const acceptedRaw = (item.correct_answer ?? ansEntry?.correct_answer ?? ansEntry?.answer ?? '').trim();
      const rawPrompt = item.prompt ?? item.body ?? item.text ?? '';
      const qType = item.type ? inferQuestionType(item.type, instruction) : gType;
      const opts = item.options ? normalizeOptions(item.options) : wordBank.length > 0 ? wordBank : undefined;

      questions.push({
        number: qNum,
        type: qType,
        prompt: rawPrompt,
        instructionGroup: grp.title || instruction || `Part ${partNumber}`,
        suffix: item.suffix,
        placeholder: item.placeholder,
        options: opts && opts.length > 0 ? opts : undefined,
        chooseCount: item.choose_count ?? (qType === 'mcq-multi' ? 2 : undefined),
        exampleValue: extractInlineExample(rawPrompt) ?? undefined,
        maxWords: item.max_words ?? ansEntry?.max_words,
        acceptedRaw,
        acceptedVariants: splitAcceptedVariants(acceptedRaw),
        evidenceGid: item.evidence_sentence_gid ?? item.evidence_turn_id ?? ansEntry?.evidence_sentence_gid ?? explainMeta?.gid,
        explanation: item.explanation ?? ansEntry?.explanation ?? explainMeta?.explain ?? '',
        partNumber,
      });
    }

    const tableRows: TableCellModel[][] | undefined = grp.rows?.map((row) =>
      row.map((cell) => {
        if (typeof cell === 'string') {
          const ex = extractInlineExample(cell);
          if (ex) return { kind: 'example', text: ex };
          return { kind: 'text', text: cell };
        }
        if (cell.example) return { kind: 'example', text: cell.example };
        if (cell.question_number) {
          return {
            kind: 'input',
            questionNumber: cell.question_number,
            text: cell.text,
            placeholder: cell.placeholder,
          };
        }
        return { kind: 'text', text: cell.text ?? '' };
      })
    );

    const descImage = grp.desc && typeof grp.desc === 'object' ? grp.desc.image : undefined;
    const rawGroupImage = grp.local_image || grp.image_url || grp.image || descImage;
    const nums = questions.map((q) => q.number);
    return {
      id: grp.group_id ?? `p${partNumber}-g${gIdx}`,
      partNumber,
      title: grp.title ?? `Part ${partNumber} · Group ${gIdx + 1}`,
      instruction,
      type: gType,
      rangeStart: grp.start ?? (nums.length ? Math.min(...nums) : 0),
      rangeEnd: grp.end ?? (nums.length ? Math.max(...nums) : 0),
      wordBank: wordBank.length > 0 ? wordBank : undefined,
      headers: grp.headers,
      tableRows,
      summaryTemplate: grp.summary_lines,
      imageUrl: resolveImageUrl(rawGroupImage) || undefined,
      questions,
    };
  });
}

/** Adapts an external Listening JSON payload (ARRAY of 4 part objects). */
export function adaptListeningPayload(rawParts: RawListeningPart[]): NormalizedListeningPart[] {
  if (!Array.isArray(rawParts)) throw new Error('Listening payload must be an array of part objects.');

  return rawParts.map((rp) => {
    const tt = rp.transcript?.test_text;
    const answerMap = buildAnswerLookup(rp.answer_key);
    const turns = (tt?.audioscript ?? []).map((u, idx) => ({
      id: u.sentence_gid || `l-p${rp.part}-u${idx}`,
      sentenceGid: u.sentence_gid || `l-p${rp.part}-u${idx}`,
      speaker: u.speaker ?? 'SPEAKER',
      startMs: toMs(u.start_time ?? 0),
      endMs: toMs(u.end_time ?? (u.start_time ?? 0) + 4),
      text: u.text ?? '',
      evidenceFor: u.evidence_for ?? [],
      isReadingBreak: u.is_reading_break,
    }));

    // Listening questions ARE wrapped in { test_question: [...] }
    const rawGroups = rp.questions?.test_question ?? [];
    const groups = normalizeQuestionGroups(rawGroups, rp.part, answerMap, new Map());
    const questions = groups.flatMap((g) => g.questions).sort((a, b) => a.number - b.number);
    const maxEndMs = turns.reduce((acc, t) => Math.max(acc, t.endMs), 0);

    return {
      partNumber: rp.part,
      title: tt?.title ?? `Listening Part ${rp.part}`,
      audioKey: tt?.audio_key ?? (tt?.audio_src ? resolveAudioUrl(tt.audio_src) : undefined),
      durationSec: Math.ceil(maxEndMs / 1000),
      turns,
      groups,
      questions,
    };
  });
}

function collectArticleItems(
  items: RawReadingArticleItem[] | undefined,
  sentences: NormalizedReadingPart['paragraphs'][number]['sentences'],
  explainByQ: Map<number, { explain?: string; gid?: string }>,
  partNum: number
) {
  for (const item of items ?? []) {
    const text = (item.text ?? item.span ?? (typeof item.items === 'string' ? item.items : '') ?? '').trim();
    const gid = item.sentence_gid ?? `r-p${partNum}-s${sentences.length + 1}`;
    if (text && item.type !== 'example') {
      sentences.push({
        gid,
        text,
        explain: item.explain,
        evidenceFor: item.question_number ? [item.question_number] : undefined,
      });
    }
    if (item.question_number && (item.explain || gid)) {
      explainByQ.set(item.question_number, { explain: item.explain, gid });
    }
    if (Array.isArray(item.items)) {
      collectArticleItems(item.items, sentences, explainByQ, partNum);
    }
  }
}

/** Adapts an external Reading part JSON payload (OBJECT; `questions` is DIRECTLY a list!). */
export function adaptReadingPartPayload(rawPart: RawReadingPart): NormalizedReadingPart {
  if (!rawPart || Array.isArray(rawPart)) {
    throw new Error('Reading part payload must be an object, not an array.');
  }
  const answerMap = buildAnswerLookup(rawPart.answer_key);
  const explainByQ = new Map<number, { explain?: string; gid?: string }>();
  const paragraphs: NormalizedReadingPart['paragraphs'] = [];

  for (const sec of rawPart.test_text?.article?.sections ?? []) {
    const sentences: NormalizedReadingPart['paragraphs'][number]['sentences'] = [];
    collectArticleItems(sec.items, sentences, explainByQ, rawPart.part);
    if (sentences.length > 0) {
      paragraphs.push({ label: sec.label ?? sec.title, sentences });
    }
  }

  // Reading `questions` is DIRECTLY a list of question group objects (NOT wrapped in test_question).
  const rawGroups = Array.isArray(rawPart.questions) ? rawPart.questions : [];
  const groups = normalizeQuestionGroups(rawGroups, rawPart.part, answerMap, explainByQ);
  const questions = groups.flatMap((g) => g.questions).sort((a, b) => a.number - b.number);

  return {
    partNumber: rawPart.part,
    label: `PASSAGE ${rawPart.part}`,
    title: rawPart.test_text?.title ?? `Reading Passage ${rawPart.part}`,
    subtitle: rawPart.test_text?.subtitle,
    paragraphs,
    groups,
    questions,
    rangeLabel: computeRangeLabel(questions),
  };
}

/** Adapts an external Writing JSON payload (ARRAY of 2 tasks). */
export function adaptWritingPayload(rawTasks: RawWritingTask[], testId: string): NormalizedWritingTask[] {
  if (!Array.isArray(rawTasks)) throw new Error('Writing payload must be an array of task objects.');
  return rawTasks.map((t) => ({
    task: t.task,
    id: `${testId}-w${t.task}`,
    label: t.task === 1 ? 'Task 1 · Academic' : 'Task 2 · Essay',
    title: t.title ?? `Writing Task ${t.task}`,
    minutes: t.minutes ?? (t.task === 1 ? 20 : 40),
    minWords: t.min_words ?? (t.task === 1 ? 150 : 250),
    requirements: t.requirement ?? [],
    imageUrl: t.task === 1 ? resolveImageUrl(t.local_image ?? t.image_ref) || null : null,
    sampleParagraphs: t.sample ?? [],
  }));
}

/** Adapts an external Speaking JSON payload (ARRAY of 3 parts). Part 2 blank audio stays blank! */
export function adaptSpeakingPayload(rawParts: RawSpeakingPart[]): NormalizedSpeakingPart[] {
  if (!Array.isArray(rawParts)) throw new Error('Speaking payload must be an array of part objects.');
  return rawParts.map((p) => ({
    partNumber: p.part,
    title: p.title ?? `Speaking Part ${p.part}`,
    instruction:
      p.instruction ??
      (p.part === 1
        ? 'Answer everyday questions naturally in 2–3 sentences.'
        : p.part === 2
          ? 'You have 1 minute to prepare and up to 2 minutes to speak.'
          : 'Discuss broader ideas with clear reasons and examples.'),
    topics: (p.topics ?? []).map((t) => {
      const audioList = t.local_audio_files ?? t.audio_urls ?? [];
      return {
        title: t.title,
        items: t.items ?? [],
        // Preserve '' intentionally so Part 2 cue cards never render broken audio elements
        audioKeys: audioList.map((k) => (k && k.trim() ? resolveAudioUrl(k) : '')),
        isCueCard: p.part === 2,
      };
    }),
  }));
}

// Runtime in-memory cache so navigating between tabs never re-fetches already-loaded JSON
const fetchCache = new Map<string, Promise<unknown>>();

export function hasExternalDataSource(): boolean {
  return Boolean(DATA_BASE_URL);
}

/**
 * Lazy-fetches ONE authorized test/part JSON from VITE_DATA_BASE_URL with AbortController support.
 * Returns null if VITE_DATA_BASE_URL is not configured (caller uses bundled original demo pack).
 */
export async function fetchAuthorizedJson<T>(relativePath: string, signal?: AbortSignal): Promise<T | null> {
  if (!DATA_BASE_URL) return null;
  const clean = relativePath.replace(/^\/+/, '');
  const url = `${DATA_BASE_URL.replace(/\/+$/, '')}/${clean}`;

  if (!fetchCache.has(url)) {
    const p = fetch(url, { signal }).then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status} loading ${clean}`);
      return (await res.json()) as unknown;
    });
    fetchCache.set(url, p);
    p.catch(() => fetchCache.delete(url));
  }
  return (await fetchCache.get(url)) as T;
}

export function clearDataCache(): void {
  fetchCache.clear();
}

export type { RawQuestionItem };
