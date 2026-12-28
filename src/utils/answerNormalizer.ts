/**
 * Deterministic IELTS Listening & Reading answer normalizer + official band converters.
 * Fixes common naive string-match bugs such as:
 *  - "kn2656t" vs "KN26 56T" (whitespace/casing)
 *  - "30" vs "thirty" (number-word equivalence)
 *  - "23rd March" vs "23rd (of) March" (optional connector tokens)
 *  - "color" vs "colour" (UK/US spelling pairs)
 *  - "1.5m" / "1.5 meters" / "1.5 metres" (unit normalization)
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
];

const OPTIONAL_STOPWORDS = new Set(['a', 'an', 'the', 'of']);

export interface AnswerRule {
  accepted: string[];
  maxWords?: number;
  ignoreWhitespace?: boolean;
  allowOptionalStopwords?: boolean;
  allowUnitShorthand?: boolean;
}

export interface GradeResult {
  isCorrect: boolean;
  status: 'correct' | 'wrong' | 'unanswered' | 'over-limit';
  wordCount: number;
  normalizedUser: string;
  matchedAnswer?: string;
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

export function normalizeAnswer(
  raw: string,
  options?: { ignoreWhitespace?: boolean; allowOptionalStopwords?: boolean; allowUnitShorthand?: boolean }
): string {
  let s = raw.trim().toLowerCase();
  if (!s) return '';

  // Preserve decimal points between digits and normalize % / "per cent" -> "percent"
  s = s
    .replace(/(\d)\s*%/g, '$1 percent ')
    .replace(/\bper\s+cent\b/g, 'percent')
    .replace(/[’']/g, "'")
    .replace(/[,;:!?()[\]"]+/g, ' ')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ');

  if (options?.allowUnitShorthand) {
    s = s
      .replace(/(\d+(?:\.\d+)?)\s*(?:m|meter|meters|metre|metres)\b/g, '$1 meter')
      .replace(/(\d+(?:\.\d+)?)\s*(?:km|kilometre|kilometres|kilometer|kilometers)\b/g, '$1 kilometer')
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

  if (options?.ignoreWhitespace) {
    return tokens.join('');
  }
  return tokens.join(' ');
}

export function gradeAnswer(userInput: string, rule: AnswerRule): GradeResult {
  const trimmed = userInput.trim();
  if (!trimmed) {
    return {
      isCorrect: false,
      status: 'unanswered',
      wordCount: 0,
      normalizedUser: '',
    };
  }

  const wc = countWords(trimmed);
  if (rule.maxWords && wc > rule.maxWords) {
    return {
      isCorrect: false,
      status: 'over-limit',
      wordCount: wc,
      normalizedUser: normalizeAnswer(trimmed, rule),
    };
  }

  const normOpts = {
    ignoreWhitespace: rule.ignoreWhitespace ?? false,
    allowOptionalStopwords: rule.allowOptionalStopwords ?? true,
    allowUnitShorthand: rule.allowUnitShorthand ?? true,
  };

  const userNorm = normalizeAnswer(trimmed, normOpts);
  for (const candidate of rule.accepted) {
    const candNorm = normalizeAnswer(candidate, normOpts);
    if (userNorm === candNorm) {
      return {
        isCorrect: true,
        status: 'correct',
        wordCount: wc,
        normalizedUser: userNorm,
        matchedAnswer: candidate,
      };
    }
  }

  // Fallback compact comparison for codes like postcodes ("KN26 56T" vs "kn2656t")
  if (userNorm.replace(/\s+/g, '') === normalizeAnswer(rule.accepted[0], normOpts).replace(/\s+/g, '') && /\d/.test(userNorm)) {
    return {
      isCorrect: true,
      status: 'correct',
      wordCount: wc,
      normalizedUser: userNorm,
      matchedAnswer: rule.accepted[0],
    };
  }

  return {
    isCorrect: false,
    status: 'wrong',
    wordCount: wc,
    normalizedUser: userNorm,
  };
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
  return Math.round(avg * 2) / 2;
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
  // Writing & Speaking
  if (band >= 7.5) return 10;
  if (band >= 7.0) return 9;
  if (band >= 6.5) return 8;
  if (band >= 6.0) return 7;
  if (band >= 5.5) return 6;
  if (band >= 5.0) return 5;
  if (band >= 4.0) return 4;
  return 3;
}
