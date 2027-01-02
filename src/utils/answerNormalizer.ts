/**
 * Deterministic IELTS Listening & Reading answer normalizer + official band converters.
 * Handles:
 *  - Pipe-separated accepted variants: "10 | ten", "roads | road system", "13 January | 13th January | 13.01 | 13.1"
 *  - Whitespace & casing: "kn2656t" vs "KN26 56T"
 *  - Number-word equivalence: "30" vs "thirty"
 *  - Optional connector tokens: "23rd March" vs "23rd (of) March"
 *  - UK/US spelling pairs: "color" vs "colour", "metre" vs "meter"
 *  - Unit shorthand: "1.5m" / "1.5 meters" / "1.5 metres"
 *  - Date equivalence: "13 January" / "13th Jan" / "13.01" / "13.1"
 *  - Multi-select unordered MCQ sets: "C, A" == "A,C" == "A & C" == "AC"
 */

const NUMBER_WORDS: Record<string, string> = {
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  thirteen: '13',
  fourteen: '14',
  fifteen: '15',
  sixteen: '16',
  seventeen: '17',
  eighteen: '18',
  nineteen: '19',
  twenty: '20',
  thirty: '30',
  forty: '40',
  fifty: '50',
  sixty: '60',
  seventy: '70',
  eighty: '80',
  ninety: '90',
};

const MONTH_MAP: Record<string, string> = {
  jan: '1',
  january: '1',
  feb: '2',
  february: '2',
  mar: '3',
  march: '3',
  apr: '4',
  april: '4',
  may: '5',
  jun: '6',
  june: '6',
  jul: '7',
  july: '7',
  aug: '8',
  august: '8',
  sep: '9',
  sept: '9',
  september: '9',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

const UK_US_SPELLING: Array<[string, string]> = [
  ['colour', 'color'],
  ['centre', 'center'],
  ['metre', 'meter'],
  ['litre', 'liter'],
  ['theatre', 'theater'],
  ['programme', 'program'],
  ['analyse', 'analyze'],
  ['organise', 'organize'],
  ['recognise', 'recognize'],
  ['optimise', 'optimize'],
  ['realise', 'realize'],
  ['traveller', 'traveler'],
  ['travelling', 'traveling'],
  ['cancelled', 'canceled'],
  ['favourite', 'favorite'],
  ['neighbour', 'neighbor'],
  ['behaviour', 'behavior'],
  ['defence', 'defense'],
  ['licence', 'license'],
  ['practice', 'practise'],
  ['grey', 'gray'],
  ['tyre', 'tire'],
  ['harbour', 'harbor'],
  ['labour', 'labor'],
  ['honour', 'honor'],
  ['catalogue', 'catalog'],
  ['dialogue', 'dialog'],
  ['modelling', 'modeling'],
  ['enrolment', 'enrollment'],
  ['fulfil', 'fulfill'],
  ['kilometre', 'kilometer'],
  ['centimetre', 'centimeter'],
];

const OPTIONAL_STOPWORDS = new Set(['a', 'an', 'the', 'of']);

export interface AnswerRule {
  accepted: string[];
  maxWords?: number;
  ignoreWhitespace?: boolean;
  allowOptionalStopwords?: boolean;
  allowUnitShorthand?: boolean;
  isMultiSelect?: boolean;
}

export interface GradeResult {
  isCorrect: boolean;
  status: 'correct' | 'wrong' | 'unanswered' | 'over-limit';
  wordCount: number;
  normalizedUser: string;
  matchedAnswer?: string;
}

/** Splits pipe-separated raw answer keys (e.g. "10 | ten" or "roads | road system") cleanly. */
export function splitAcceptedVariants(raw: string | string[]): string[] {
  const list = Array.isArray(raw) ? raw : [raw];
  const out: string[] = [];
  for (const item of list) {
    if (!item) continue;
    for (const part of item.split('|')) {
      const cleaned = part.trim();
      if (cleaned && !out.includes(cleaned)) out.push(cleaned);
    }
  }
  return out;
}

/** Builds an AnswerRule directly from a pipe-delimited string or string array. */
export function buildAnswerRule(
  raw: string | string[],
  opts?: Omit<AnswerRule, 'accepted'>
): AnswerRule {
  return {
    accepted: splitAcceptedVariants(raw),
    ...opts,
  };
}

export function countWords(input: string): number {
  const cleaned = input.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function canonicalizeToken(token: string): string {
  let t = token.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (t in NUMBER_WORDS) t = NUMBER_WORDS[t];
  for (const [uk, us] of UK_US_SPELLING) {
    if (t === uk) {
      t = us;
      break;
    }
  }
  return t;
}

/** Normalizes simple date expressions like "13th January", "13.01", "13.1" -> "date:13-1". */
function tryNormalizeDate(input: string): string | null {
  const s = input.trim().toLowerCase().replace(/\bof\b/g, ' ').replace(/\s+/g, ' ');
  // "13.01" / "13/1" / "13-01"
  const numMatch = s.match(/^(\d{1,2})[./-](\d{1,2})$/);
  if (numMatch) {
    const d = Number(numMatch[1]);
    const m = Number(numMatch[2]);
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      return `date:${d}-${m}`;
    }
  }
  // "13th january" / "13 jan"
  const dm = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)$/);
  if (dm && dm[2] in MONTH_MAP) {
    return `date:${Number(dm[1])}-${MONTH_MAP[dm[2]]}`;
  }
  // "january 13th"
  const md = s.match(/^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?$/);
  if (md && md[1] in MONTH_MAP) {
    return `date:${Number(md[2])}-${MONTH_MAP[md[1]]}`;
  }
  return null;
}

/** Normalizes unordered multi-select option codes like "C, A", "A & C", "AC" -> "A,C". */
export function normalizeMultiSelect(input: string): string {
  const cleaned = input.trim().toUpperCase().replace(/\bAND\b/g, ',');
  const rawTokens = cleaned.split(/[\s,/&;]+/).filter(Boolean);
  const letters: string[] = [];
  for (const tok of rawTokens) {
    if (/^[A-Z]$/.test(tok)) {
      letters.push(tok);
    } else if (/^[A-Z]{2,5}$/.test(tok)) {
      letters.push(...tok.split(''));
    } else {
      letters.push(tok);
    }
  }
  return Array.from(new Set(letters)).sort().join(',');
}

/** Expands optional parenthetical text inside answer keys like "23rd (of) March" -> both forms. */
function expandParentheticals(candidate: string): string[] {
  if (!candidate.includes('(')) return [candidate];
  const without = candidate.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const withText = candidate.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(new Set([withText, without].filter(Boolean)));
}

export function normalizeAnswer(
  raw: string,
  options?: { ignoreWhitespace?: boolean; allowOptionalStopwords?: boolean; allowUnitShorthand?: boolean }
): string {
  let s = raw.trim().toLowerCase();
  if (!s) return '';

  // Normalize percentages, currency symbols, ampersands, trailing decimal zeros, apostrophes, and punctuation
  s = s
    .replace(/[£$€]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/(\d)\s*%/g, '$1 percent ')
    .replace(/\bper\s+cent\b/g, 'percent')
    .replace(/\b(\d+\.\d*?[1-9])0+\b/g, '$1')
    .replace(/\b(\d+)\.0+\b/g, '$1')
    .replace(/[’']/g, "'")
    .replace(/[,;:!?()[\]"]+/g, ' ')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ');

  if (options?.allowUnitShorthand) {
    s = s
      .replace(/(\d+(?:\.\d+)?)\s*(?:cm|centimetre|centimetres|centimeter|centimeters)\b/g, '$1 centimeter')
      .replace(/(\d+(?:\.\d+)?)\s*(?:km|kilometre|kilometres|kilometer|kilometers)\b/g, '$1 kilometer')
      .replace(/(\d+(?:\.\d+)?)\s*(?:m|meter|meters|metre|metres)\b/g, '$1 meter')
      .replace(/(\d+(?:\.\d+)?)\s*(?:kg|kilo|kilos|kilogram|kilograms)\b/g, '$1 kilogram')
      .replace(/(\d+(?:\.\d+)?)\s*(?:hr|hrs|hour|hours)\b/g, '$1 hour')
      .replace(/(\d+(?:\.\d+)?)\s*(?:min|mins|minute|minutes)\b/g, '$1 minute');
  }

  let tokens = s
    .replace(/-/g, ' ')
    .split(/\s+/)
    .map(canonicalizeToken)
    .filter(Boolean);

  if (options?.allowOptionalStopwords) {
    tokens = tokens.filter((t) => !OPTIONAL_STOPWORDS.has(t));
  }

  return options?.ignoreWhitespace ? tokens.join('') : tokens.join(' ');
}

export function gradeAnswer(userInput: string, rule: AnswerRule): GradeResult {
  const trimmed = userInput.trim();
  if (!trimmed) {
    return { isCorrect: false, status: 'unanswered', wordCount: 0, normalizedUser: '' };
  }

  const expandedCandidates = splitAcceptedVariants(rule.accepted).flatMap(expandParentheticals);
  if (expandedCandidates.length === 0) {
    return { isCorrect: false, status: 'wrong', wordCount: countWords(trimmed), normalizedUser: trimmed.toLowerCase() };
  }

  // Multi-select unordered matching ("A,C" == "c & a" == "AC")
  if (rule.isMultiSelect) {
    const uSet = normalizeMultiSelect(trimmed);
    for (const cand of expandedCandidates) {
      if (uSet === normalizeMultiSelect(cand)) {
        return { isCorrect: true, status: 'correct', wordCount: countWords(trimmed), normalizedUser: uSet, matchedAnswer: cand };
      }
    }
    return { isCorrect: false, status: 'wrong', wordCount: countWords(trimmed), normalizedUser: uSet };
  }

  const wc = countWords(trimmed.replace(/&/g, ' '));
  const normOpts = {
    ignoreWhitespace: rule.ignoreWhitespace ?? false,
    allowOptionalStopwords: rule.allowOptionalStopwords ?? true,
    allowUnitShorthand: rule.allowUnitShorthand ?? true,
  };

  const userNorm = normalizeAnswer(trimmed, normOpts);
  const userDate = tryNormalizeDate(trimmed);

  // Check valid accepted variants BEFORE maxWords rejection so official multi-word/pair keys always pass
  for (const candidate of expandedCandidates) {
    const candNorm = normalizeAnswer(candidate, normOpts);
    if (userNorm === candNorm) {
      return { isCorrect: true, status: 'correct', wordCount: wc, normalizedUser: userNorm, matchedAnswer: candidate };
    }
    // Unordered pair equivalence for keys joined with "&" or "and" (e.g. "history & economics" == "economics and history")
    if (/[&]/.test(candidate) && userNorm.includes(' and ')) {
      const cParts = candNorm.split(/\s+and\s+/).map((p) => p.trim()).filter(Boolean).sort();
      const uParts = userNorm.split(/\s+and\s+/).map((p) => p.trim()).filter(Boolean).sort();
      if (cParts.length === 2 && uParts.length === 2 && cParts[0] === uParts[0] && cParts[1] === uParts[1]) {
        return { isCorrect: true, status: 'correct', wordCount: wc, normalizedUser: userNorm, matchedAnswer: candidate };
      }
    }
    // Date equivalence (e.g. "13.1" == "13th January" == "13 January")
    if (userDate) {
      const candDate = tryNormalizeDate(candidate);
      if (candDate && candDate === userDate) {
        return { isCorrect: true, status: 'correct', wordCount: wc, normalizedUser: userDate, matchedAnswer: candidate };
      }
    }
    // Compact code match (e.g. "kn2656t" == "KN26 56T")
    if (
      /\d/.test(userNorm) &&
      userNorm.replace(/\s+/g, '') === candNorm.replace(/\s+/g, '')
    ) {
      return { isCorrect: true, status: 'correct', wordCount: wc, normalizedUser: userNorm, matchedAnswer: candidate };
    }
  }

  if (rule.maxWords && wc > rule.maxWords) {
    return { isCorrect: false, status: 'over-limit', wordCount: wc, normalizedUser: userNorm };
  }

  return { isCorrect: false, status: 'wrong', wordCount: wc, normalizedUser: userNorm };
}

/** Scales raw score from a partial quiz (e.g. 6 or 12 Qs) cleanly onto 0-40 only when displaying band estimates. */
export function scaledRawToBand(correct: number, total: number, kind: 'listening' | 'academic-reading' | 'gt-reading'): number {
  if (total <= 0) return 0;
  const scaled = Math.round((correct / total) * 40);
  if (kind === 'listening') return listeningRawToBand(scaled);
  if (kind === 'academic-reading') return academicReadingRawToBand(scaled);
  return gtReadingRawToBand(scaled);
}

/** Official IELTS Listening raw score (0-40) to Band score. */
export function listeningRawToBand(raw: number): number {
  const r = Math.max(0, Math.min(40, Math.round(raw)));
  if (r >= 39) return 9.0;
  if (r >= 37) return 8.5;
  if (r >= 35) return 8.0;
  if (r >= 32) return 7.5;
  if (r >= 30) return 7.0;
  if (r >= 26) return 6.5;
  if (r >= 23) return 6.0;
  if (r >= 18) return 5.5;
  if (r >= 16) return 5.0;
  if (r >= 13) return 4.5;
  if (r >= 11) return 4.0;
  if (r >= 8) return 3.5;
  if (r >= 6) return 3.0;
  if (r >= 4) return 2.5;
  if (r >= 2) return 2.0;
  if (r >= 1) return 1.0;
  return 0.0;
}

/** Official IELTS Academic Reading raw score (0-40) to Band score. */
export function academicReadingRawToBand(raw: number): number {
  const r = Math.max(0, Math.min(40, Math.round(raw)));
  if (r >= 39) return 9.0;
  if (r >= 37) return 8.5;
  if (r >= 35) return 8.0;
  if (r >= 33) return 7.5;
  if (r >= 30) return 7.0;
  if (r >= 27) return 6.5;
  if (r >= 23) return 6.0;
  if (r >= 19) return 5.5;
  if (r >= 15) return 5.0;
  if (r >= 13) return 4.5;
  if (r >= 10) return 4.0;
  if (r >= 8) return 3.5;
  if (r >= 6) return 3.0;
  if (r >= 4) return 2.5;
  if (r >= 2) return 2.0;
  if (r >= 1) return 1.0;
  return 0.0;
}

/** Official IELTS General Training Reading raw score (0-40) to Band score. */
export function gtReadingRawToBand(raw: number): number {
  const r = Math.max(0, Math.min(40, Math.round(raw)));
  if (r >= 40) return 9.0;
  if (r >= 39) return 8.5;
  if (r >= 37) return 8.0;
  if (r >= 36) return 7.5;
  if (r >= 34) return 7.0;
  if (r >= 32) return 6.5;
  if (r >= 30) return 6.0;
  if (r >= 27) return 5.5;
  if (r >= 23) return 5.0;
  if (r >= 19) return 4.5;
  if (r >= 15) return 4.0;
  if (r >= 12) return 3.5;
  if (r >= 9) return 3.0;
  if (r >= 6) return 2.5;
  if (r >= 3) return 2.0;
  if (r >= 1) return 1.0;
  return 0.0;
}

/** Official IELTS 4-skill overall rounding (.25 rounds to .5, .75 rounds to next whole). */
export function calculateOverallBand(l: number, r: number, w: number, s: number): number {
  const avg = (l + r + w + s) / 4;
  return Math.round((avg + 1e-9) * 2) / 2;
}

/**
 * Official IELTS Writing overall band score:
 * Task 1 counts for 1/3 (33.3%) and Task 2 counts for 2/3 (66.7%),
 * rounded to the nearest 0.5 band (.25 -> .5, .75 -> next whole).
 * Example: T1=6.0, T2=7.0 -> (6 + 14)/3 = 6.67 -> Band 6.5.
 */
export function calculateWritingBand(task1Band: number, task2Band: number): {
  rawWeighted: number;
  overallBand: number;
} {
  const t1 = Math.max(0, Math.min(9, task1Band));
  const t2 = Math.max(0, Math.min(9, task2Band));
  const rawWeighted = (t1 + 2 * t2) / 3;
  const overallBand = Math.round((rawWeighted + 1e-9) * 2) / 2;
  return { rawWeighted, overallBand };
}

/** Official IELTS half-band rounding helper for combining multiple speaking parts. */
export function calculateAverageHalfBand(bands: number[]): {
  rawAvg: number;
  overallBand: number;
} {
  if (bands.length === 0) return { rawAvg: 0, overallBand: 0 };
  const clamped = bands.map((b) => Math.max(0, Math.min(9, b)));
  const rawAvg = clamped.reduce((a, b) => a + b, 0) / clamped.length;
  const overallBand = Math.round((rawAvg + 1e-9) * 2) / 2;
  return { rawAvg, overallBand };
}

/** Rough IELTS to CLB (Canadian Language Benchmark) helper for study/PR planning. */
export function ieltsToClb(skill: 'listening' | 'reading' | 'writing' | 'speaking', band: number): number {
  if (skill === 'listening') {
    if (band >= 8.5) return 10;
    if (band >= 8.0) return 9;
    if (band >= 7.5) return 8;
    if (band >= 6.0) return 7;
    if (band >= 5.5) return 6;
    if (band >= 5.0) return 5;
    if (band >= 4.5) return 4;
    return 3;
  }
  if (skill === 'reading') {
    if (band >= 8.0) return 10;
    if (band >= 7.0) return 9;
    if (band >= 6.5) return 8;
    if (band >= 6.0) return 7;
    if (band >= 5.0) return 6;
    if (band >= 4.0) return 5;
    if (band >= 3.5) return 4;
    return 3;
  }
  if (band >= 7.5) return 10;
  if (band >= 7.0) return 9;
  if (band >= 6.5) return 8;
  if (band >= 6.0) return 7;
  if (band >= 5.5) return 6;
  if (band >= 5.0) return 5;
  if (band >= 4.0) return 4;
  return 3;
}
