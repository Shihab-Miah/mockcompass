/**
 * Lazy, schema-strict content adapter for MockCompass v0.4.0.
 *
 * Key invariants enforced:
 *  - ZERO bulk JSON/MP3/WebP bundling: loads ONLY the single requested test/part at runtime.
 *  - In-memory + optional browser Cache API ('mockcompass-data-v1') caching minimizes GitHub bandwidth.
 *  - Listening schema: ARRAY of 4 part objects; `questions` wrapped in `{ test_question: [...] }`.
 *    Audio timestamps are ALWAYS seconds (converted unconditionally via Math.round(val * 1000)).
 *  - Reading schema: single OBJECT per part; `questions` DIRECTLY an array (NOT wrapped!).
 *    Never hardcodes 1–13 / 14–27 / 28–40 splits; computes ranges dynamically.
 *  - Supports BOTH real Academic Series 1–21 (`body`/`body_smart`/`desc`, `question_id`) AND legacy demo/fixture schemas.
 *  - Inline `<input>` markers number sequentially across `start..end`; `<input=VALUE>` tags render as read-only examples.
 *  - Speaking Part 2 intentionally blank audio strings ('') stay blank (zero broken audio players).
 *  - External third-party hotlinks (oss.jumpinto.com / www.jumpinto.com) are blocked via resolveImageUrl/resolveAudioUrl.
 */
import {
  DATA_BASE_URL,
  LISTENING_AUDIO_MANIFEST_PATH,
  LISTENING_DATA_BASE_URL,
  READING_DATA_BASE_URL,
  SPEAKING_DATA_BASE_URL,
  WRITING_DATA_BASE_URL,
  pad2,
  resolveAudioUrl,
  resolveImageUrl,
  resolveListeningAudioUrl,
} from '../config/buildMeta.ts';
import type {
  BodyLineModel,
  IeltsQuestionType,
  InlineCellSegment,
  NormalizedListeningPart,
  NormalizedQuestion,
  NormalizedQuestionGroup,
  NormalizedReadingPart,
  NormalizedSentence,
  NormalizedSpeakingPart,
  NormalizedWritingTask,
  OptionChoice,
  RawAnswerEntry,
  RawListeningPart,
  RawQuestionBody,
  RawQuestionDesc,
  RawQuestionGroup,
  RawQuestionItem,
  RawReadingArticleItem,
  RawReadingPart,
  RawSpeakingPart,
  RawWritingTask,
  TableCellModel,
} from '../types/ielts';
import { splitAcceptedVariants } from '../utils/answerNormalizer.ts';

export interface AdaptContext {
  series?: number;
  test?: number;
  imageBaseUrl?: string;
  audioBaseUrl?: string;
  audioManifestMap?: Map<string, string>;
}

export interface InlineSegment {
  kind: 'text' | 'example' | 'input';
  value: string;
  questionNumber?: number;
  unorderedPair?: boolean;
  bracketTag?: string; // '[]', '[2]', '[3]', etc.
}

const ROMAN_NUMERALS = [
  'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x',
  'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx',
];

/** Parses inline strings containing `<input=I (heavenly)>`, `<input=1>`, `<input[]>`, `<input[3]>`, or bare `<input>`. */
export function parseInlineTokens(raw: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const regex = /<input(\[\d*\])?(?:=([^>]*))?>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ kind: 'text', value: raw.slice(lastIndex, match.index) });
    }
    const bracketTag = match[1] || undefined;
    const inner = (match[2] ?? '').trim();
    if (!inner) {
      segments.push({
        kind: 'input',
        value: '',
        unorderedPair: Boolean(bracketTag) || undefined,
        bracketTag,
      });
    } else if (/^\d+$/.test(inner)) {
      segments.push({
        kind: 'input',
        value: inner,
        questionNumber: Number(inner),
        unorderedPair: Boolean(bracketTag) || undefined,
        bracketTag,
      });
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

/** Strips `<input>` / `<input[]>` / `<input[N]>` markers into clean plain text for Review Dashboard prompts. */
function cleanPromptText(raw: string): string {
  return raw
    .replace(/<input=[^>]*>/gi, '[example]')
    .replace(/<input(?:\[\d*\])?>/gi, '____')
    .replace(/\s+____\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function toSafeString(v: unknown): string {
  if (typeof v === 'string') return v.trim();
  if (Array.isArray(v)) return v.map(toSafeString).filter(Boolean).join(' ');
  if (v === null || v === undefined) return '';
  return String(v).trim();
}

/** Maps all observed raw Listening (13) & Reading (18) question types into canonical UI types. */
export function inferQuestionType(rawType?: unknown, instruction?: unknown): IeltsQuestionType {
  const t = toSafeString(rawType).toLowerCase();
  const inst = toSafeString(instruction).toLowerCase();

  if (t === 'checkbox' || t.includes('multi') || inst.includes('choose two') || inst.includes('choose three')) {
    return 'mcq-multi';
  }
  if (t === 'option-true-false' || t.includes('tfng') || t.includes('true-false') || inst.includes('true / false / not given') || inst.includes('true, false')) {
    return 'tfng';
  }
  if (t === 'option-yes-no' || t.includes('ynng') || t.includes('yes-no') || inst.includes('yes / no / not given') || inst.includes('yes, no')) {
    return 'ynng';
  }
  if (t === 'option-abc' || t.includes('mcq') || t.includes('choice') || inst.includes('correct letter')) {
    return 'mcq-single';
  }
  if (t === 'select-given-diagram' || t === 'input-diagram' || t.includes('map') || t.includes('diagram') || inst.includes('label the map') || inst.includes('label the plan')) {
    return 'map-labeling';
  }
  if (t === 'input-table' || t.includes('table')) {
    return 'input-table';
  }
  if (t === 'select-summary-given-list' || t.includes('word-bank') || t.includes('word_bank')) {
    return 'select-summary-given-list';
  }
  if (
    t === 'select-given-list' ||
    t === 'select-ending-given-list' ||
    t === 'select-flowchart-given-list' ||
    t === 'select-section' ||
    t === 'select-section-given-list' ||
    t.includes('matching') ||
    t.includes('heading')
  ) {
    return 'select-given-list';
  }
  if (t === 'input-summary' || t.includes('summary')) return 'input-summary';
  if (t === 'input-sentence' || t.includes('sentence')) return 'input-sentence';
  return 'input-note'; // covers input-note, input-form, input-answer, input-flowchart
}

function normalizeOptions(opts?: Array<string | { key?: string; value?: string; label?: string; text?: string }>): OptionChoice[] {
  if (!opts) return [];
  return opts.map((o, idx) => {
    if (typeof o === 'string') {
      const trimmed = o.trim();
      const m = trimmed.match(/^([A-Za-z0-9ivxIVX]+)[.)]\s+(.+)$/);
      return m ? { value: m[1].trim(), label: trimmed } : { value: String.fromCharCode(65 + idx), label: `${String.fromCharCode(65 + idx)}. ${trimmed}` };
    }
    const label = (o.label ?? o.text ?? o.value ?? o.key ?? '').trim();
    const value = (o.value ?? o.key ?? label).trim();
    return { value, label };
  });
}

function parseMaxWordsFromConstraint(constraint?: string): number | undefined {
  if (!constraint) return undefined;
  const c = constraint.toUpperCase();
  if (c.includes('ONE WORD')) return c.includes('NUMBER') ? 2 : 1;
  if (c.includes('TWO WORDS')) return c.includes('NUMBER') ? 3 : 2;
  if (c.includes('THREE WORDS')) return c.includes('NUMBER') ? 4 : 3;
  if (c.includes('FOUR WORDS')) return 4;
  return undefined;
}

function buildRangeOptions(range?: string[]): OptionChoice[] {
  if (!range || range.length < 2) return [];
  const [rawStart, rawEnd] = [range[0].trim(), range[1].trim()];
  // Roman numeral range (e.g. ['i', 'ix'])
  const sRom = ROMAN_NUMERALS.indexOf(rawStart.toLowerCase());
  const eRom = ROMAN_NUMERALS.indexOf(rawEnd.toLowerCase());
  if (sRom >= 0 && eRom >= sRom) {
    return ROMAN_NUMERALS.slice(sRom, eRom + 1).map((r) => ({ value: r, label: r }));
  }
  // Alphabetic range (e.g. ['A', 'I'])
  if (rawStart.length === 1 && rawEnd.length === 1) {
    const startCode = rawStart.toUpperCase().charCodeAt(0);
    const endCode = rawEnd.toUpperCase().charCodeAt(0);
    if (endCode >= startCode && endCode - startCode <= 25) {
      const out: OptionChoice[] = [];
      for (let c = startCode; c <= endCode; c++) {
        const ch = String.fromCharCode(c);
        out.push({ value: ch, label: ch });
      }
      return out;
    }
  }
  return [];
}

function buildListOptions(list: string[] | undefined, optionRange?: string[]): OptionChoice[] {
  if (!list || list.length === 0) return buildRangeOptions(optionRange);
  const useRoman = optionRange?.[0] ? ROMAN_NUMERALS.includes(optionRange[0].trim().toLowerCase()) && optionRange[0] === optionRange[0].toLowerCase() : false;
  return list.map((raw, idx) => {
    const cleaned = String(raw).trim();
    const key = useRoman ? (ROMAN_NUMERALS[idx] ?? String(idx + 1)) : String.fromCharCode(65 + idx);
    return { value: key, label: `${key}. ${cleaned}` };
  });
}

function buildDescInstruction(desc: RawQuestionDesc | string | undefined, fallbackTitle: unknown, start: number, end: number): string {
  const fallback = toSafeString(fallbackTitle);
  if (!desc) return fallback;
  if (typeof desc === 'string') return desc.trim();
  const rangeStr = desc.optionRange && desc.optionRange.length >= 2 ? `${desc.optionRange[0]}–${desc.optionRange[1]}` : '';
  const qRangeStr = start > 0 && end >= start ? (start === end ? `${start}` : `${start}–${end}`) : '';
  const lines = desc.textReadable && desc.textReadable.length > 0 ? desc.textReadable : desc.text ?? [];
  const resolved = lines
    .map((l) =>
      toSafeString(l)
        .replace(/<option-range>/gi, rangeStr || 'A–Z')
        .replace(/<question-range>/gi, qRangeStr)
        .replace(/<section-range>/gi, desc.sectionRange?.join('–') ?? rangeStr)
        .trim()
    )
    .filter(Boolean);
  if (desc.constraint) {
    resolved.push(`Write ${toSafeString(desc.constraint)}.`);
  }
  if (desc.quantity && desc.quantity > 1 && resolved.length === 0) {
    resolved.push(`Choose ${desc.quantity} answers (${rangeStr || 'A–E'}).`);
  }
  return resolved.join(' ') || fallback;
}

/** Reads string `question_id` (real Series 1–21 schema) plus legacy numeric aliases. */
export function buildAnswerLookup(entries?: RawAnswerEntry[]): Map<number, RawAnswerEntry> {
  const map = new Map<number, RawAnswerEntry>();
  for (const e of entries ?? []) {
    const rawId = e.question_id ?? e.question_number ?? e.number ?? e.id;
    const n = Number(rawId);
    if (Number.isFinite(n) && n > 0) map.set(n, e);
  }
  return map;
}

/** Listening audioscript timestamps are ALWAYS in seconds (floats like 1.89, 7.33, 1205.4). */
function secondsToMs(val: number): number {
  return Math.round((Number.isFinite(val) ? val : 0) * 1000);
}

/** Human-readable question range computed strictly from actual items, never hardcoded. */
export function computeRangeLabel(questions: NormalizedQuestion[]): string {
  if (questions.length === 0) return 'No questions';
  const nums = questions.map((q) => q.number).sort((a, b) => a - b);
  return `Q${nums[0]}–${nums[nums.length - 1]}`;
}

/** Human-readable question-type label for ReviewDashboard analytics. */
export const QUESTION_TYPE_LABELS: Record<IeltsQuestionType, string> = {
  'input-note': 'Note / Form Completion',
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

function isExampleObj(item: unknown): item is { type: 'example'; items?: unknown } {
  return Boolean(item && typeof item === 'object' && !Array.isArray(item) && (item as { type?: string }).type === 'example');
}

function flattenToText(val: unknown): string {
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) return val.map(flattenToText).filter(Boolean).join(' ');
  if (val && typeof val === 'object') {
    const rec = val as Record<string, unknown>;
    return [rec.prefix, rec.title, rec.items].map(flattenToText).filter(Boolean).join(' ');
  }
  return '';
}

/** Counts non-example `<input>` / `<input[]>` / `<input[N]>` slots inside a body tree. */
function countRawInputSlots(node: unknown): number {
  if (node === null || node === undefined) return 0;
  if (typeof node === 'string') {
    return parseInlineTokens(node).filter((s) => s.kind === 'input').length;
  }
  if (Array.isArray(node)) {
    return node.reduce((sum: number, item) => sum + countRawInputSlots(item), 0);
  }
  if (typeof node === 'object') {
    if (isExampleObj(node)) return 0;
    const rec = node as { prefix?: unknown; title?: unknown; subtitle?: unknown; items?: unknown };
    return (
      countRawInputSlots(rec.prefix) +
      countRawInputSlots(rec.title) +
      countRawInputSlots(rec.subtitle) +
      countRawInputSlots(rec.items)
    );
  }
  return 0;
}

/** Converts a real string containing `<input>` / `<input[]>` / `<input[N]>` / `<input=VAL>` into InlineCellSegments. */
function tokenizeBodyLine(
  raw: string,
  nextQ: () => number,
  onQuestion: (qNum: number, contextPrompt: string) => void,
  collapseEmptyPairs = false
): InlineCellSegment[] {
  const segs = parseInlineTokens(raw);
  const out: InlineCellSegment[] = [];
  const promptCtx = cleanPromptText(raw);
  const seenBracketQ = new Map<string, number>();

  for (const s of segs) {
    if (s.kind === 'text') {
      if (s.value) out.push({ kind: 'text', text: s.value });
    } else if (s.kind === 'example') {
      out.push({ kind: 'example', text: s.value });
    } else {
      const isNumberedGroupTag = Boolean(s.bracketTag && /^\[\d+\]$/.test(s.bracketTag));
      const shouldShare = Boolean(s.bracketTag && (isNumberedGroupTag || collapseEmptyPairs));
      let qNum: number;
      if (s.questionNumber) {
        qNum = s.questionNumber;
        onQuestion(qNum, promptCtx);
      } else if (shouldShare && s.bracketTag && seenBracketQ.has(s.bracketTag)) {
        qNum = seenBracketQ.get(s.bracketTag)!;
      } else {
        qNum = nextQ();
        if (shouldShare && s.bracketTag) seenBracketQ.set(s.bracketTag, qNum);
        onQuestion(qNum, promptCtx);
      }
      out.push({ kind: 'input', questionNumber: qNum });
    }
  }
  return out;
}

function isPlainArrow(s: string): boolean {
  const t = s.trim();
  return t === '↓' || t === '→' || t === '↑' || t === '<-' || t === '->' || t === '⬇';
}

function makeQuestion(
  qNum: number,
  partNumber: number,
  gType: IeltsQuestionType,
  prompt: string,
  instructionGroup: string,
  answerMap: Map<number, RawAnswerEntry>,
  explainByQ: Map<number, { explain?: string; gid?: string }>,
  opts?: {
    options?: OptionChoice[];
    maxWords?: number;
    chooseCount?: number;
    sharedGroupKey?: string;
    acceptedOverride?: string;
  }
): NormalizedQuestion {
  const ansEntry = answerMap.get(qNum);
  const explainMeta = explainByQ.get(qNum);
  const acceptedRaw = (opts?.acceptedOverride ?? ansEntry?.correct_answer ?? ansEntry?.answer ?? '').trim();
  return {
    number: qNum,
    type: gType,
    prompt: prompt || `Question ${qNum}`,
    instructionGroup,
    options: opts?.options && opts.options.length > 0 ? opts.options : undefined,
    chooseCount: opts?.chooseCount,
    sharedGroupKey: opts?.sharedGroupKey,
    maxWords: opts?.maxWords ?? ansEntry?.max_words,
    acceptedRaw,
    acceptedVariants: splitAcceptedVariants(acceptedRaw),
    evidenceGid: ansEntry?.evidence_sentence_gid ?? explainMeta?.gid,
    explanation: ansEntry?.explanation ?? explainMeta?.explain ?? '',
    partNumber,
  };
}

/** Dedicated parser for REAL Academic Series 1–21 `body` / `body_smart` / `desc` question groups. */
function parseRealQuestionGroup(
  grp: RawQuestionGroup,
  gIdx: number,
  partNumber: number,
  answerMap: Map<number, RawAnswerEntry>,
  explainByQ: Map<number, { explain?: string; gid?: string }>,
  ctx?: AdaptContext
): NormalizedQuestionGroup {
  const body = (grp.body ?? {}) as RawQuestionBody;
  const descObj = grp.desc && typeof grp.desc === 'object' ? (grp.desc as RawQuestionDesc) : undefined;
  const rawType = (grp.type ?? '').trim();
  const start = Number(grp.start ?? 0);
  const end = Number(grp.end ?? start);
  const rangeTitle =
    toSafeString(body.title) ||
    toSafeString(body.headline) ||
    toSafeString(grp.title) ||
    (start > 0 ? (start === end ? `Question ${start}` : `Questions ${start}–${end}`) : `Part ${partNumber} · Group ${gIdx + 1}`);
  const instruction = buildDescInstruction(grp.desc, body.instruction ?? grp.instruction ?? rangeTitle, start, end);
  const gType = inferQuestionType(rawType, instruction);
  const maxWords = parseMaxWordsFromConstraint(descObj?.constraint);

  const descImage = descObj?.image;
  const rawGroupImage =
    body.img || body.image || grp.body_smart?.img || grp.body_smart?.image || grp.local_image || grp.image_url || grp.image || descImage;
  const imageUrl = resolveImageUrl(rawGroupImage, { baseUrl: ctx?.imageBaseUrl, series: ctx?.series }) || undefined;

  let cursor = start;
  const nextQ = () => {
    const q = cursor > 0 ? cursor : 1;
    cursor += 1;
    return q;
  };
  const questions: NormalizedQuestion[] = [];
  const expectedCount = start > 0 && end >= start ? end - start + 1 : 0;
  const rawSlots = countRawInputSlots(body.items);
  const collapseEmptyPairs = expectedCount > 0 && rawSlots > expectedCount;
  const seenQNums = new Set<number>();
  const pushUniqueQuestion = (q: NormalizedQuestion) => {
    if (!seenQNums.has(q.number)) {
      seenQNums.add(q.number);
      questions.push(q);
    }
  };
  const wordBank = buildListOptions(body.list, descObj?.optionRange ?? descObj?.sectionRange);
  let tableRows: TableCellModel[][] | undefined;
  let headers: string[] | undefined;
  let bodyLines: BodyLineModel[] | undefined;
  let isCheckboxGroup = false;
  let checkboxQuantity: number | undefined;
  let checkboxQNums: number[] | undefined;

  // 1) CHECKBOX (multi-select sharing one answer set, e.g. start=11, end=12, quantity=2)
  if (rawType === 'checkbox' || (gType === 'mcq-multi' && Array.isArray(body.options) && body.options.length > 0)) {
    isCheckboxGroup = true;
    const rawQty = descObj?.quantity ?? Math.max(1, end - start + 1);
    checkboxQuantity = Math.max(1, rawQty);
    const qNums: number[] = [];
    for (let q = start; q <= end; q++) {
      if (q > 0) qNums.push(q);
    }
    if (qNums.length === 0) qNums.push(1);
    checkboxQNums = qNums;

    const opts: OptionChoice[] = (body.options ?? []).map((o, idx) => {
      const ch = String.fromCharCode(65 + idx);
      const labelText = typeof o === 'string' ? o.trim() : (o.label ?? o.value ?? o.key ?? '').trim();
      return { value: ch, label: `${ch}. ${labelText}` };
    });

    // Gather the shared unordered accepted set across all question_ids in start..end!
    const sharedAnswers = Array.from(
      new Set(
        qNums
          .flatMap((q) => splitAcceptedVariants(answerMap.get(q)?.correct_answer ?? answerMap.get(q)?.answer ?? ''))
          .map((v) => v.trim())
          .filter(Boolean)
      )
    );
    const acceptedOverride = sharedAnswers.join(' | ');
    const sharedKey = `${partNumber}-cb-${start}-${end}-${gIdx}`;
    const stem = toSafeString(body.title) || instruction || `Choose ${checkboxQuantity} options.`;

    for (const qNum of qNums) {
      questions.push(
        makeQuestion(qNum, partNumber, 'mcq-multi', stem, rangeTitle, answerMap, explainByQ, {
          options: opts,
          chooseCount: checkboxQuantity,
          sharedGroupKey: sharedKey,
          acceptedOverride: acceptedOverride || undefined,
        })
      );
    }
  }
  // 2) OPTION-ABC (single MCQ items)
  else if (rawType === 'option-abc' && Array.isArray(body.items)) {
    for (const rawItem of body.items) {
      if (isExampleObj(rawItem)) continue;
      if (!rawItem || typeof rawItem !== 'object') continue;
      const item = rawItem as { title?: string; prompt?: string; options?: Array<string | { key?: string; value?: string; label?: string }> };
      const qNum = nextQ();
      const opts: OptionChoice[] = (item.options ?? []).map((o, idx) => {
        const ch = String.fromCharCode(65 + idx);
        const text = typeof o === 'string' ? o.trim() : (o.label ?? o.value ?? o.key ?? '').trim();
        const m = text.match(/^([A-H])[.)]\s+(.+)$/);
        return m ? { value: m[1].toUpperCase(), label: `${m[1].toUpperCase()}. ${m[2]}` } : { value: ch, label: `${ch}. ${text}` };
      });
      questions.push(
        makeQuestion(qNum, partNumber, 'mcq-single', (item.title ?? item.prompt ?? `Question ${qNum}`).trim(), rangeTitle, answerMap, explainByQ, {
          options: opts,
        })
      );
    }
  }
  // 3) TRUE/FALSE/NOT GIVEN and YES/NO/NOT GIVEN
  else if ((rawType === 'option-true-false' || rawType === 'option-yes-no') && Array.isArray(body.items)) {
    const isYN = rawType === 'option-yes-no';
    const tfOpts: OptionChoice[] = isYN
      ? [
          { value: 'YES', label: 'YES' },
          { value: 'NO', label: 'NO' },
          { value: 'NOT GIVEN', label: 'NOT GIVEN' },
        ]
      : [
          { value: 'TRUE', label: 'TRUE' },
          { value: 'FALSE', label: 'FALSE' },
          { value: 'NOT GIVEN', label: 'NOT GIVEN' },
        ];
    for (const rawItem of body.items) {
      if (isExampleObj(rawItem)) continue;
      const text = typeof rawItem === 'string' ? rawItem.trim() : flattenToText(rawItem).trim();
      if (!text) continue;
      const qNum = nextQ();
      questions.push(
        makeQuestion(qNum, partNumber, isYN ? 'ynng' : 'tfng', cleanPromptText(text), rangeTitle, answerMap, explainByQ, {
          options: tfOpts,
        })
      );
    }
  }
  // 4) INPUT-TABLE (2D array with rich multi-line / multi-<input> cells; also handles `{ type: 'td', items: [...] }` row wrappers!)
  else if (rawType === 'input-table' && Array.isArray(body.items)) {
    const normalizedRows = body.items
      .map((r) => {
        if (Array.isArray(r)) return r;
        if (r && typeof r === 'object' && Array.isArray((r as { items?: unknown[] }).items)) {
          return (r as { items: unknown[] }).items;
        }
        return null;
      })
      .filter((r): r is unknown[] => Boolean(r));
    const isHeaderRow = (r: unknown[]) => !r.some((c) => flattenToText(c).includes('<input'));
    let dataRows = normalizedRows;
    if (normalizedRows.length > 1 && isHeaderRow(normalizedRows[0])) {
      headers = normalizedRows[0].map((c) => flattenToText(c).trim());
      dataRows = normalizedRows.slice(1);
    }

    const parseCellLines = (cell: unknown): InlineCellSegment[][] => {
      const collect = (v: unknown, acc: InlineCellSegment[][]) => {
        if (typeof v === 'string') {
          if (v.trim() === '' && acc.length > 0) return;
          acc.push(
            tokenizeBodyLine(
              v,
              nextQ,
              (qNum, promptCtx) => {
                pushUniqueQuestion(makeQuestion(qNum, partNumber, 'input-table', promptCtx, rangeTitle, answerMap, explainByQ, { maxWords }));
              },
              collapseEmptyPairs
            )
          );
        } else if (Array.isArray(v)) {
          for (const sub of v) collect(sub, acc);
        } else if (v && typeof v === 'object') {
          const rec = v as { type?: string; prefix?: string; title?: string; items?: unknown };
          if (rec.type === 'example') {
            acc.push([{ kind: 'example', text: cleanPromptText(flattenToText(rec.items)) }]);
            return;
          }
          if (rec.prefix) {
            if (/<input(?:\[\d*\])?(?:=[^>]*)?>/i.test(rec.prefix)) {
              acc.push(
                tokenizeBodyLine(
                  rec.prefix.trim(),
                  nextQ,
                  (qNum, promptCtx) => {
                    pushUniqueQuestion(makeQuestion(qNum, partNumber, 'input-table', promptCtx, rangeTitle, answerMap, explainByQ, { maxWords }));
                  },
                  collapseEmptyPairs
                )
              );
            } else {
              acc.push([{ kind: 'text', text: rec.prefix.trim() }]);
            }
          }
          if (rec.title) {
            if (/<input(?:\[\d*\])?(?:=[^>]*)?>/i.test(rec.title)) {
              acc.push(
                tokenizeBodyLine(
                  rec.title.trim(),
                  nextQ,
                  (qNum, promptCtx) => {
                    pushUniqueQuestion(makeQuestion(qNum, partNumber, 'input-table', promptCtx, rangeTitle, answerMap, explainByQ, { maxWords }));
                  },
                  collapseEmptyPairs
                )
              );
            } else {
              acc.push([{ kind: 'text', text: rec.title.trim() }]);
            }
          }
          if (rec.items !== undefined) collect(rec.items, acc);
        }
      };
      const out: InlineCellSegment[][] = [];
      collect(cell, out);
      return out.length > 0 ? out : [[{ kind: 'text', text: '' }]];
    };

    tableRows = dataRows.map((row) =>
      row.map((cell): TableCellModel => {
        const lines = parseCellLines(cell);
        const hasInput = lines.some((l) => l.some((s) => s.kind === 'input' || s.kind === 'example'));
        if (!hasInput && lines.length === 1 && lines[0].length === 1 && lines[0][0].kind === 'text') {
          return { kind: 'text', text: lines[0][0].text ?? '' };
        }
        return { kind: 'rich', lines };
      })
    );
  }
  // 5) ALL SELECT-* AND INPUT-* LINE/FLOWCHART/DIAGRAM GROUPS
  else if (Array.isArray(body.items)) {
    const isSelect = rawType.startsWith('select-');
    const isDiagram = rawType === 'input-diagram' || rawType === 'select-given-diagram';
    const effectiveOptions = wordBank.length > 0 ? wordBank : isSelect ? buildRangeOptions(descObj?.optionRange ?? descObj?.sectionRange) : undefined;
    const builtLines: BodyLineModel[] = [];

    const walk = (node: unknown, indent = 0) => {
      if (node === null || node === undefined) return;
      if (typeof node === 'string') {
        const trimmed = node.trim();
        if (!trimmed) return;
        if (isPlainArrow(trimmed)) {
          builtLines.push({ kind: 'arrow', text: trimmed, indent });
          return;
        }
        const hasInput = /<input(?:\[\d*\])?(?:=[^>]*)?>/i.test(node);
        if (hasInput) {
          const segs = tokenizeBodyLine(
            node,
            nextQ,
            (qNum, promptCtx) => {
              pushUniqueQuestion(
                makeQuestion(qNum, partNumber, gType, promptCtx, rangeTitle, answerMap, explainByQ, {
                  options: effectiveOptions,
                  maxWords: isSelect ? undefined : maxWords,
                })
              );
            },
            collapseEmptyPairs
          );
          builtLines.push({ kind: 'line', segments: segs, indent });
        } else if (isSelect && end >= start && cursor <= end) {
          // Matching/heading stem without explicit `<input>` marker — each stem maps to next Q!
          const qNum = nextQ();
          questions.push(
            makeQuestion(qNum, partNumber, gType, trimmed, rangeTitle, answerMap, explainByQ, {
              options: effectiveOptions,
            })
          );
          builtLines.push({
            kind: 'line',
            segments: [{ kind: 'text', text: `${trimmed} ` }, { kind: 'input', questionNumber: qNum }],
            indent,
          });
        } else {
          builtLines.push({ kind: 'line', segments: [{ kind: 'text', text: trimmed }], indent });
        }
        return;
      }
      if (Array.isArray(node)) {
        for (const sub of node) walk(sub, indent);
        return;
      }
      if (typeof node === 'object') {
        if (isExampleObj(node)) {
          builtLines.push({
            kind: 'example',
            text: flattenToText(node.items).trim(),
            segments: tokenizeBodyLine(flattenToText(node.items), () => 0, () => {}),
            indent,
          });
          return;
        }
        const rec = node as { title?: string; subtitle?: string; prefix?: string; items?: unknown };
        const pushHeaderOrInput = (rawText: string, ind: number) => {
          const clean = rawText.trim();
          if (!clean) return;
          if (/<input(?:\[\d*\])?(?:=[^>]*)?>/i.test(clean)) {
            const segs = tokenizeBodyLine(
              clean,
              nextQ,
              (qNum, promptCtx) => {
                pushUniqueQuestion(
                  makeQuestion(qNum, partNumber, gType, promptCtx, rangeTitle, answerMap, explainByQ, {
                    options: effectiveOptions,
                    maxWords: isSelect ? undefined : maxWords,
                  })
                );
              },
              collapseEmptyPairs
            );
            builtLines.push({ kind: 'line', segments: segs, indent: ind });
          } else {
            builtLines.push({ kind: 'heading', text: clean, indent: ind });
          }
        };
        if (rec.title) pushHeaderOrInput(rec.title, indent);
        if (rec.subtitle) pushHeaderOrInput(rec.subtitle, indent + 1);
        if (rec.prefix) pushHeaderOrInput(rec.prefix, indent);
        if (rec.items !== undefined) walk(rec.items, rec.title || rec.prefix ? indent + 1 : indent);
      }
    };

    // For `input-diagram` with empty item rows (`[["<input>", "<input>", ...]]`), render cleanly labeled inputs
    walk(body.items, 0);
    // Keep bodyLines for structured note/summary/flowchart/diagram groups
    if (builtLines.length > 0 && (rawType.startsWith('input-') || rawType.includes('flowchart') || isDiagram || builtLines.some((l) => l.kind === 'example' || l.kind === 'arrow' || l.kind === 'heading'))) {
      bodyLines = builtLines;
    }

    // Safety net: if a diagram/matching group declared start..end and body.items yielded fewer Qs, fill missing Qs
    if (start > 0 && end >= start && questions.length === 0) {
      for (let q = start; q <= end; q++) {
        questions.push(
          makeQuestion(q, partNumber, gType, `${rangeTitle} · Item ${q}`, rangeTitle, answerMap, explainByQ, {
            options: effectiveOptions,
            maxWords: isSelect ? undefined : maxWords,
          })
        );
      }
    }
  }
  // 6) Fallback for groups without body.items (e.g. bare start..end diagram/matching)
  else if (start > 0 && end >= start) {
    const opts = wordBank.length > 0 ? wordBank : buildRangeOptions(descObj?.optionRange ?? descObj?.sectionRange);
    for (let q = start; q <= end; q++) {
      questions.push(
        makeQuestion(q, partNumber, gType, `${rangeTitle} · Label ${q}`, rangeTitle, answerMap, explainByQ, {
          options: opts.length > 0 ? opts : undefined,
          maxWords: rawType.startsWith('select-') ? undefined : maxWords,
        })
      );
    }
  }

  const nums = questions.map((q) => q.number);
  return {
    id: grp.group_id ?? `p${partNumber}-g${gIdx}`,
    partNumber,
    title: rangeTitle,
    subtitle: toSafeString(body.subtitle) || undefined,
    instruction,
    listTitle: toSafeString(body.listTitle) || undefined,
    type: gType,
    rawType: rawType || undefined,
    rangeStart: start > 0 ? start : (nums.length ? Math.min(...nums) : 0),
    rangeEnd: end > 0 ? end : (nums.length ? Math.max(...nums) : 0),
    wordBank: wordBank.length > 0 ? wordBank : undefined,
    headers,
    tableRows,
    bodyLines,
    isCheckboxGroup: isCheckboxGroup || undefined,
    checkboxQuantity,
    checkboxQNums,
    imageUrl,
    questions,
  };
}

function normalizeQuestionGroups(
  rawGroups: RawQuestionGroup[],
  partNumber: number,
  answerMap: Map<number, RawAnswerEntry>,
  explainByQ: Map<number, { explain?: string; gid?: string }>,
  ctx?: AdaptContext
): NormalizedQuestionGroup[] {
  return rawGroups.map((grp, gIdx) => {
    // Prefer dedicated real-schema parser whenever `body` or `desc` (object) is present
    if (grp.body || (grp.desc && typeof grp.desc === 'object' && !grp.items && !grp.questions)) {
      return parseRealQuestionGroup(grp, gIdx, partNumber, answerMap, explainByQ, ctx);
    }

    // Legacy v0.2.0 / fixture shape fallback
    const instruction = (typeof grp.instruction === 'string' ? grp.instruction : typeof grp.desc === 'string' ? grp.desc : grp.title) ?? '';
    const gType = inferQuestionType(grp.type, instruction);
    const wordBank = grp.word_bank
      ? grp.word_bank.map((w) => ({ value: w.key, label: `${w.key}. ${w.label}` }))
      : normalizeOptions(grp.options);
    const rawItems = grp.items ?? grp.questions ?? [];

    const questions: NormalizedQuestion[] = [];
    for (const item of rawItems) {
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

    const descImage = grp.desc && typeof grp.desc === 'object' ? (grp.desc as RawQuestionDesc).image : undefined;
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
      imageUrl: resolveImageUrl(rawGroupImage, { baseUrl: ctx?.imageBaseUrl, series: ctx?.series }) || undefined,
      questions,
    };
  });
}

/** Adapts a Listening JSON payload (ARRAY of 4 part objects). */
export function adaptListeningPayload(rawParts: RawListeningPart[], ctx?: AdaptContext): NormalizedListeningPart[] {
  if (!Array.isArray(rawParts)) throw new Error('Listening payload must be an array of part objects.');

  return rawParts.map((rp) => {
    const tt = rp.transcript?.test_text;
    const answerMap = buildAnswerLookup(rp.answer_key);
    const turns = (tt?.audioscript ?? []).map((u, idx) => ({
      id: u.sentence_gid || `l-p${rp.part}-u${idx}`,
      sentenceGid: u.sentence_gid || `l-p${rp.part}-u${idx}`,
      speaker: u.speaker ?? 'SPEAKER',
      // Always seconds in real Listening JSON (even > 1000s!)
      startMs: secondsToMs(u.start_time ?? 0),
      endMs: secondsToMs(u.end_time ?? (u.start_time ?? 0) + 4),
      text: u.text ?? '',
      evidenceFor: u.evidence_for ?? [],
      isReadingBreak: u.is_reading_break,
    }));

    const rawGroups = rp.questions?.test_question ?? [];
    const groups = normalizeQuestionGroups(rawGroups, rp.part, answerMap, new Map(), ctx);
    const questions = groups.flatMap((g) => g.questions).sort((a, b) => a.number - b.number);
    const maxEndMs = turns.reduce((acc, t) => Math.max(acc, t.endMs), 0);

    // Resolve Listening audio strictly by (series, test, part) via manifest or deterministic builder
    let audioKey: string | undefined;
    if (ctx?.series && ctx?.test) {
      const mKey = `${ctx.series}-${ctx.test}-${rp.part}`;
      audioKey =
        ctx.audioManifestMap?.get(mKey) ||
        resolveListeningAudioUrl(ctx.series, ctx.test, rp.part) ||
        undefined;
    } else if (tt?.audio_key) {
      audioKey = tt.audio_key;
    } else if (tt?.audio_src && !tt.audio_src.startsWith('/resource/exam/ielts/audio/')) {
      audioKey = resolveAudioUrl(tt.audio_src);
    }

    return {
      partNumber: rp.part,
      title: tt?.title ?? `Listening Part ${rp.part}`,
      audioKey,
      durationSec: Math.ceil(maxEndMs / 1000),
      turns,
      groups,
      questions,
    };
  });
}

function collectArticleItems(
  items: Array<RawReadingArticleItem | string> | undefined,
  sentences: NormalizedSentence[],
  explainByQ: Map<number, { explain?: string; gid?: string }>,
  partNum: number,
  ctx?: AdaptContext
) {
  for (const rawItem of items ?? []) {
    if (!rawItem || typeof rawItem === 'string') continue;

    // Inline passage WebP/image item: `{ type: 'image', items: ['a1t2r2.webp'], src_items: ['/resource/exam/ielts/image/a1/a1t2r2.webp'] }`
    if (rawItem.type === 'image') {
      const firstFile =
        (Array.isArray(rawItem.items) && typeof rawItem.items[0] === 'string' ? rawItem.items[0] : undefined) ||
        (Array.isArray(rawItem.src_items) ? rawItem.src_items[0] : undefined);
      const imageUrl = resolveImageUrl(firstFile, { baseUrl: ctx?.imageBaseUrl, series: ctx?.series });
      if (imageUrl) {
        sentences.push({
          gid: rawItem.sentence_gid ?? `r-p${partNum}-img-${sentences.length + 1}`,
          text: '',
          imageUrl,
          imageCaption: rawItem.title?.trim() || undefined,
        });
      }
      continue;
    }

    // Sentence node (real schema carries `sentence_raw` + `sentence_gid` + optional `explain`)
    const sentenceText = (rawItem.sentence_raw ?? rawItem.text ?? rawItem.span ?? '').trim();
    if (sentenceText && rawItem.type !== 'example' && rawItem.type !== 'word') {
      const gid = rawItem.sentence_gid ?? `r-p${partNum}-s${sentences.length + 1}`;
      sentences.push({
        gid,
        text: sentenceText,
        explain: rawItem.explain,
        evidenceFor: rawItem.question_number ? [rawItem.question_number] : undefined,
      });
      if (rawItem.explain) {
        const qMatches = Array.from(rawItem.explain.matchAll(/\bQ(\d{1,2})\b/gi));
        for (const m of qMatches) {
          const qn = Number(m[1]);
          if (qn > 0 && !explainByQ.has(qn)) {
            explainByQ.set(qn, { explain: rawItem.explain, gid });
          }
        }
      }
      if (rawItem.question_number && (rawItem.explain || gid)) {
        explainByQ.set(rawItem.question_number, { explain: rawItem.explain, gid });
      }
      // Do NOT descend into word-level token arrays (`type: 'word'`)
      continue;
    }

    if (rawItem.question_number && rawItem.explain) {
      explainByQ.set(rawItem.question_number, { explain: rawItem.explain, gid: rawItem.sentence_gid });
    }
    if (Array.isArray(rawItem.items)) {
      collectArticleItems(rawItem.items, sentences, explainByQ, partNum, ctx);
    }
  }
}

/** Adapts a Reading part JSON payload (OBJECT; `questions` is DIRECTLY a list!). */
export function adaptReadingPartPayload(rawPart: RawReadingPart, ctx?: AdaptContext): NormalizedReadingPart {
  if (!rawPart || Array.isArray(rawPart)) {
    throw new Error('Reading part payload must be an object, not an array.');
  }
  const answerMap = buildAnswerLookup(rawPart.answer_key);
  const explainByQ = new Map<number, { explain?: string; gid?: string }>();

  // Merge orphan_explain_map entries (`{ "35": "Q35: ..." }`) into explanation lookup
  const orphanMap = rawPart.test_text?.orphan_explain_map;
  if (orphanMap && typeof orphanMap === 'object') {
    for (const [k, v] of Object.entries(orphanMap)) {
      const qn = Number(k);
      if (Number.isFinite(qn) && qn > 0 && typeof v === 'string' && v.trim()) {
        explainByQ.set(qn, { explain: v.trim() });
      }
    }
  }

  const partTitle = (rawPart.test_text?.title ?? `Reading Passage ${rawPart.part}`).trim();
  const paragraphs: NormalizedReadingPart['paragraphs'] = [];
  for (const sec of rawPart.test_text?.article?.sections ?? []) {
    const secLabel = (sec.label ?? sec.title ?? '').trim() || undefined;
    let labelAssigned = false;
    let flatRun: NormalizedSentence[] = [];

    const flushFlatRun = () => {
      if (flatRun.length === 0) return;
      paragraphs.push({
        label: !labelAssigned ? secLabel : undefined,
        sentences: flatRun,
      });
      if (!labelAssigned && secLabel) labelAssigned = true;
      flatRun = [];
    };

    for (const rawItem of sec.items ?? []) {
      if (!rawItem || typeof rawItem === 'string') continue;

      if (rawItem.type === 'image') {
        flushFlatRun();
        const imgSentences: NormalizedSentence[] = [];
        collectArticleItems([rawItem], imgSentences, explainByQ, rawPart.part, ctx);
        if (imgSentences.length > 0) {
          paragraphs.push({ sentences: imgSentences });
        }
        continue;
      }

      // Wrapper block (paragraph / introduction) inside a section -> preserve as its own paragraph
      if (Array.isArray(rawItem.items) && !(rawItem.sentence_raw ?? rawItem.text ?? rawItem.span ?? '').trim()) {
        flushFlatRun();
        const blockSentences: NormalizedSentence[] = [];
        collectArticleItems(rawItem.items, blockSentences, explainByQ, rawPart.part, ctx);
        if (blockSentences.length === 0) continue;

        const headingCandidate = rawItem.title?.trim();
        const heading =
          headingCandidate && headingCandidate.toLowerCase() !== partTitle.toLowerCase()
            ? headingCandidate
            : undefined;

        // Split out any nested image sentences so figures never sit inside a text <p>
        let textBuf: NormalizedSentence[] = [];
        let headingUsed = false;
        for (const s of blockSentences) {
          if (s.imageUrl) {
            if (textBuf.length > 0) {
              paragraphs.push({
                label: !labelAssigned ? secLabel : undefined,
                heading: !headingUsed ? heading : undefined,
                sentences: textBuf,
              });
              if (!labelAssigned && secLabel) labelAssigned = true;
              if (heading) headingUsed = true;
              textBuf = [];
            }
            paragraphs.push({ sentences: [s] });
          } else {
            textBuf.push(s);
          }
        }
        if (textBuf.length > 0) {
          paragraphs.push({
            label: !labelAssigned ? secLabel : undefined,
            heading: !headingUsed ? heading : undefined,
            sentences: textBuf,
          });
          if (!labelAssigned && secLabel) labelAssigned = true;
        }
        continue;
      }

      // Direct flat sentence item (legacy / demo section shape)
      collectArticleItems([rawItem], flatRun, explainByQ, rawPart.part, ctx);
    }

    flushFlatRun();
  }

  // Reading `questions` is DIRECTLY a list of question group objects (NOT wrapped in test_question).
  const rawGroups = Array.isArray(rawPart.questions) ? rawPart.questions : [];
  const groups = normalizeQuestionGroups(rawGroups, rawPart.part, answerMap, explainByQ, ctx);
  const questions = groups.flatMap((g) => g.questions).sort((a, b) => a.number - b.number);

  return {
    partNumber: rawPart.part,
    label: `PASSAGE ${rawPart.part}`,
    title: partTitle,
    subtitle: rawPart.test_text?.subtitle,
    paragraphs,
    groups,
    questions,
    rangeLabel: computeRangeLabel(questions),
  };
}

/** Adapts a Writing JSON payload (ARRAY of 2 tasks). */
export function adaptWritingPayload(rawTasks: RawWritingTask[], testId: string, ctx?: AdaptContext): NormalizedWritingTask[] {
  if (!Array.isArray(rawTasks)) throw new Error('Writing payload must be an array of task objects.');
  return rawTasks.map((t) => ({
    task: t.task,
    id: `${testId}-w${t.task}`,
    label: t.task === 1 ? 'Task 1 · Academic' : 'Task 2 · Essay',
    title: t.title ?? `Writing Task ${t.task}`,
    minutes: t.minutes ?? (t.task === 1 ? 20 : 40),
    minWords: t.min_words ?? (t.task === 1 ? 150 : 250),
    requirements: Array.isArray(t.requirement) ? t.requirement : t.requirement ? [String(t.requirement)] : [],
    imageUrl: t.task === 1 ? resolveImageUrl(t.local_image ?? t.image_ref, { baseUrl: ctx?.imageBaseUrl, series: ctx?.series }) || null : null,
    sampleParagraphs: Array.isArray(t.sample) ? t.sample : [],
  }));
}

/** Adapts a Speaking JSON payload (ARRAY of 3 parts). Part 2 blank audio stays blank and real (0,3,0) cue-card splits merge into 1 official card! */
export function adaptSpeakingPayload(rawParts: RawSpeakingPart[], ctx?: AdaptContext): NormalizedSpeakingPart[] {
  if (!Array.isArray(rawParts)) throw new Error('Speaking payload must be an array of part objects.');
  return rawParts.map((p) => {
    const rawTopics = Array.isArray(p.topics) ? p.topics : [];
    const mappedTopics = rawTopics.map((t) => {
      const audioList = t.local_audio_files ?? t.audio_urls ?? [];
      const items = Array.isArray(t.items) ? t.items : [];
      return {
        title: (t.title ?? '').trim(),
        items,
        // Preserve '' intentionally so Part 2 cue cards never render broken audio elements
        audioKeys: items.map((_, idx) => {
          const k = audioList[idx] ?? '';
          return k && k.trim() ? resolveAudioUrl(k, ctx?.audioBaseUrl) : '';
        }),
        isCueCard: p.part === 2,
      };
    });

    // Real Academic Series 1–21 Part 2 stores every cue card as 3 separate entries:
    // [0]: "Describe ..." (0 items), [1]: "You should say:" (3 bullets), [2]: "and explain ..." (0 items).
    // Merge them into 1 crisp official Cue Card topic with all bullets and empty audio entries.
    if (p.part === 2 && mappedTopics.length >= 2) {
      const withBullets = mappedTopics.filter((t) => t.items.length > 0);
      if (withBullets.length > 0) {
        const leadTopic = mappedTopics.find((t) => t.items.length === 0 && !/^you should say/i.test(t.title));
        const leadIdx = leadTopic ? mappedTopics.indexOf(leadTopic) : -1;
        const closingLines = mappedTopics
          .filter((t, idx) => t.items.length === 0 && idx !== leadIdx && t.title && !/^you should say/i.test(t.title))
          .map((t) => t.title);
        const mergedBullets = [
          ...withBullets.flatMap((t) => t.items),
          ...closingLines,
        ];
        return {
          partNumber: p.part,
          title: p.title ?? `Speaking Part ${p.part}`,
          instruction:
            p.instruction ?? 'You have 1 minute to prepare and up to 2 minutes to speak.',
          topics: [
            {
              title: leadTopic?.title || p.title || 'Cue Card',
              items: mergedBullets,
              audioKeys: mergedBullets.map(() => ''),
              isCueCard: true,
            },
          ],
        };
      }
    }

    return {
      partNumber: p.part,
      title: p.title ?? `Speaking Part ${p.part}`,
      instruction:
        p.instruction ??
        (p.part === 1
          ? 'Answer everyday questions naturally in 2–3 sentences.'
          : p.part === 2
            ? 'You have 1 minute to prepare and up to 2 minutes to speak.'
            : 'Discuss broader ideas with clear reasons and examples.'),
      topics: mappedTopics,
    };
  });
}

/* ============================================================
 * Runtime Lazy-Loader with In-Memory + Cache API Persistence
 * ============================================================ */

const fetchCache = new Map<string, Promise<unknown>>();
const CACHE_NAME = 'mockcompass-data-v1';

async function readCachedOrFetch<T>(url: string, signal?: AbortSignal): Promise<T> {
  // Try browser Cache API first to keep GitHub bandwidth minimal across reloads
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(url);
      if (hit && hit.ok) {
        return (await hit.json()) as T;
      }
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
      // Store clone safely in Cache API
      cache.put(url, res.clone()).catch(() => {});
      return (await res.json()) as T;
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') throw e;
      // Fall through to plain fetch if Cache API fails (e.g. restricted WebView)
    }
  }
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
  return (await res.json()) as T;
}

export function hasExternalDataSource(): boolean {
  return Boolean(DATA_BASE_URL || LISTENING_DATA_BASE_URL || READING_DATA_BASE_URL || WRITING_DATA_BASE_URL || SPEAKING_DATA_BASE_URL);
}

/**
 * Lazy-fetches ONE JSON from a base URL (or VITE_DATA_BASE_URL) with in-memory + Cache API caching.
 */
export async function fetchAuthorizedJson<T>(
  relativePath: string,
  signal?: AbortSignal,
  baseOverride?: string
): Promise<T | null> {
  const base = (baseOverride ?? DATA_BASE_URL).replace(/\/+$/, '');
  if (!base) return null;
  const clean = relativePath.replace(/^\/+/, '');
  const url = `${base}/${clean}`;

  if (!fetchCache.has(url)) {
    const p = readCachedOrFetch<unknown>(url, signal);
    fetchCache.set(url, p);
    p.catch(() => fetchCache.delete(url));
  }
  return (await fetchCache.get(url)) as T;
}

interface ManifestFileEntry {
  book?: number;
  test?: number;
  part?: number;
  github_raw_url?: string;
}

/** Optionally loads the 336-file audio manifest (cached once); returns empty map on failure. */
export async function loadListeningAudioManifest(signal?: AbortSignal): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!LISTENING_DATA_BASE_URL) return map;
  try {
    const manifest = await fetchAuthorizedJson<{ files?: ManifestFileEntry[] }>(
      LISTENING_AUDIO_MANIFEST_PATH,
      signal,
      LISTENING_DATA_BASE_URL
    );
    for (const f of manifest?.files ?? []) {
      if (f.book && f.test && f.part && f.github_raw_url) {
        map.set(`${f.book}-${f.test}-${f.part}`, f.github_raw_url);
      }
    }
  } catch {
    // Deterministic URL builder covers all 336 files even if manifest fails
  }
  return map;
}

export async function loadListeningTest(series: number, test: number, signal?: AbortSignal): Promise<NormalizedListeningPart[]> {
  const base = LISTENING_DATA_BASE_URL || DATA_BASE_URL;
  if (!base) throw new Error('Listening data base URL is not configured.');
  const raw = await fetchAuthorizedJson<RawListeningPart[]>(
    `series-${series}/test-${pad2(test)}.json`,
    signal,
    base
  );
  if (!raw) throw new Error('Listening data base URL is empty.');
  const audioManifestMap = await loadListeningAudioManifest(signal);
  return adaptListeningPayload(raw, { series, test, imageBaseUrl: base, audioManifestMap });
}

export async function loadReadingTest(series: number, test: number, signal?: AbortSignal): Promise<NormalizedReadingPart[]> {
  const base = READING_DATA_BASE_URL || DATA_BASE_URL;
  if (!base) throw new Error('Reading data base URL is not configured.');
  const tt = pad2(test);
  const rawParts = await Promise.all(
    [1, 2, 3].map((p) => fetchAuthorizedJson<RawReadingPart>(`series-${series}/test-${tt}/part-${p}.json`, signal, base))
  );
  return rawParts
    .filter((rp): rp is RawReadingPart => Boolean(rp))
    .map((rp) => adaptReadingPartPayload(rp, { series, test, imageBaseUrl: base }));
}

export async function loadWritingTest(series: number, test: number, signal?: AbortSignal): Promise<NormalizedWritingTask[]> {
  const base = WRITING_DATA_BASE_URL || DATA_BASE_URL;
  if (!base) throw new Error('Writing data base URL is not configured.');
  const raw = await fetchAuthorizedJson<RawWritingTask[]>(`series-${series}/test-${pad2(test)}.json`, signal, base);
  if (!raw) throw new Error('Writing data base URL is empty.');
  return adaptWritingPayload(raw, `ac-s${series}-t${test}`, { series, test, imageBaseUrl: base });
}

export async function loadSpeakingTest(series: number, test: number, signal?: AbortSignal): Promise<NormalizedSpeakingPart[]> {
  const base = SPEAKING_DATA_BASE_URL || DATA_BASE_URL;
  if (!base) throw new Error('Speaking data base URL is not configured.');
  const raw = await fetchAuthorizedJson<RawSpeakingPart[]>(`series-${series}/test-${pad2(test)}.json`, signal, base);
  if (!raw) throw new Error('Speaking data base URL is empty.');
  return adaptSpeakingPayload(raw, { series, test, audioBaseUrl: base });
}

export function clearDataCache(): void {
  fetchCache.clear();
}

export type { RawQuestionItem };
