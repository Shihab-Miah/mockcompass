/**
 * Fresh lowercase Reading-passage chunks & 10-finger touch-typing map
 * for the MockCompass Typing Speed Lab.
 *  - Lowercase simple words + everyday punctuation (no capitals or jargon).
 *  - Pulls real paragraphs lazily from ONE random Reading part JSON when live
 *    branches are configured; falls back instantaneously to bundled Reading prose.
 */
import { READING_DATA_BASE_URL, pad2 } from '../config/buildMeta';
import { adaptReadingPartPayload, fetchAuthorizedJson } from '../data/contentAdapter';
import { ORIGINAL_FULL_TEST } from '../data/originalFullPack';
import type { RawReadingPart } from '../types/ielts';

export type FingerId = 'lp' | 'lr' | 'lm' | 'li' | 'lt' | 'ri' | 'rm' | 'rr' | 'rp' | 'rt';

export interface KeyFingerMeta {
  finger: FingerId;
  hand: 'left' | 'right' | 'both';
  fingerName: string;
  rowLabel: string;
  color: string;
}

export const FINGER_COLORS: Record<FingerId, string> = {
  lp: '#e11d48', // rose
  lr: '#d97706', // amber
  lm: '#16a34a', // emerald
  li: '#2563eb', // blue
  lt: '#0891b2', // cyan
  rt: '#0891b2', // cyan
  ri: '#4f46e5', // indigo
  rm: '#16a34a', // emerald
  rr: '#d97706', // amber
  rp: '#e11d48', // rose
};

const FINGER_NAMES: Record<FingerId, string> = {
  lp: 'Left Pinky',
  lr: 'Left Ring',
  lm: 'Left Middle',
  li: 'Left Index',
  lt: 'Left Thumb',
  rt: 'Right Thumb',
  ri: 'Right Index',
  rm: 'Right Middle',
  rr: 'Right Ring',
  rp: 'Right Pinky',
};

const KEY_TO_FINGER: Record<string, { finger: FingerId; row: string }> = {
  // Top row
  q: { finger: 'lp', row: 'Top Row' },
  w: { finger: 'lr', row: 'Top Row' },
  e: { finger: 'lm', row: 'Top Row' },
  r: { finger: 'li', row: 'Top Row' },
  t: { finger: 'li', row: 'Top Row' },
  y: { finger: 'ri', row: 'Top Row' },
  u: { finger: 'ri', row: 'Top Row' },
  i: { finger: 'rm', row: 'Top Row' },
  o: { finger: 'rr', row: 'Top Row' },
  p: { finger: 'rp', row: 'Top Row' },
  // Home row
  a: { finger: 'lp', row: 'Home Row' },
  s: { finger: 'lr', row: 'Home Row' },
  d: { finger: 'lm', row: 'Home Row' },
  f: { finger: 'li', row: 'Home Row' },
  g: { finger: 'li', row: 'Home Row' },
  h: { finger: 'ri', row: 'Home Row' },
  j: { finger: 'ri', row: 'Home Row' },
  k: { finger: 'rm', row: 'Home Row' },
  l: { finger: 'rr', row: 'Home Row' },
  ';': { finger: 'rp', row: 'Home Row' },
  "'": { finger: 'rp', row: 'Home Row' },
  // Bottom row
  z: { finger: 'lp', row: 'Bottom Row' },
  x: { finger: 'lr', row: 'Bottom Row' },
  c: { finger: 'lm', row: 'Bottom Row' },
  v: { finger: 'li', row: 'Bottom Row' },
  b: { finger: 'li', row: 'Bottom Row' },
  n: { finger: 'ri', row: 'Bottom Row' },
  m: { finger: 'ri', row: 'Bottom Row' },
  ',': { finger: 'rm', row: 'Bottom Row' },
  '.': { finger: 'rr', row: 'Bottom Row' },
  '?': { finger: 'rp', row: 'Bottom Row' },
  // Special
  ' ': { finger: 'rt', row: 'Spacebar' },
  SPACE: { finger: 'rt', row: 'Spacebar' },
  BACK: { finger: 'rp', row: 'Top Right' },
};

export function getKeyFingerMeta(ch: string): KeyFingerMeta {
  const key = ch === ' ' ? ' ' : ch.toLowerCase();
  const entry = KEY_TO_FINGER[key] ?? KEY_TO_FINGER[ch] ?? { finger: 'ri' as FingerId, row: 'Keyboard' };
  const isThumb = entry.finger === 'lt' || entry.finger === 'rt';
  const hand: 'left' | 'right' | 'both' = isThumb
    ? 'both'
    : entry.finger.startsWith('l')
      ? 'left'
      : 'right';
  return {
    finger: entry.finger,
    hand,
    fingerName: isThumb ? 'Thumbs' : FINGER_NAMES[entry.finger],
    rowLabel: entry.row,
    color: FINGER_COLORS[entry.finger],
  };
}

export interface TypingDeck {
  sourceLabel: string;
  chunks: string[];
}

const LAST_OPEN_KEY = 'mockcompass:v2:typing-last-source';

function readLastSource(): string {
  try {
    return window.sessionStorage.getItem(LAST_OPEN_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveLastSource(id: string): void {
  try {
    window.sessionStorage.setItem(LAST_OPEN_KEY, id);
  } catch {
    // Ignore storage error
  }
}

/**
 * Cleans any Reading paragraph into smooth lowercase words + simple punctuation
 * (`,`, `.`, `;`, `'`, `?`), dropping citations, bare numbers, and words > 10 letters.
 */
export function cleanToSimpleLowercaseChunks(rawText: string, wordsPerChunk = 22): string[] {
  const ascii = rawText
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”"]/g, '')
    .replace(/[—–]/g, ', ')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z,.;?' ]+/g, ' ')
    .replace(/\s+([,.;?])/g, '$1')
    .replace(/([,.;?]){2,}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  if (!ascii) return [];

  const words = ascii
    .split(' ')
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter((w) => {
      if (!w || w === ',' || w === '.' || w === ';' || w === '?') return false;
      const alpha = w.replace(/[^a-z]/g, '');
      return alpha.length >= 1 && alpha.length <= 10;
    });

  if (words.length < 8) return [];

  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += wordsPerChunk) {
    const slice = words.slice(i, i + wordsPerChunk);
    if (slice.length < 8 && chunks.length > 0) break;
    let joined = slice.join(' ').replace(/[,;]+$/g, '');
    if (!/[.?]$/.test(joined)) joined = `${joined}.`;
    chunks.push(joined);
  }
  return chunks;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Built-in instant fallback pool derived from bundled Reading passages + smooth punctuation drills. */
const EXTRA_SIMPLE_DRILLS: string[] = [
  "soft rain falls on the quiet road, and small lights glow near the park; we walk home slowly, talk about our day, and feel calm.",
  "each morning brings a fresh page. read a few lines, check your pace, keep your hands relaxed, and let your fingers find the home row.",
  "good plans start with small steps: note the main idea, keep your words clear, pause before you rush, and ask, is this easy to read?",
  "a warm cup of tea sits by the desk while the clock ticks softly; steady habits build real skill far faster than noisy late nights.",
  "on the top shelf sit old maps, blue pens, and a small lamp; when night comes, we turn it on, open a book, and learn something new.",
  "don't look down at the keys when you miss a letter. breathe, tap back, find the ridge on f and j, and keep a smooth, even rhythm.",
];

export function getInstantFallbackDeck(): TypingDeck {
  const last = readLastSource();
  const bundledChunks: string[] = [];

  for (const part of ORIGINAL_FULL_TEST.reading) {
    for (const para of part.paragraphs) {
      const joined = para.sentences
        .map((s) => s.text)
        .filter(Boolean)
        .join(' ');
      bundledChunks.push(...cleanToSimpleLowercaseChunks(joined, 22));
    }
  }

  const all = shuffle([...bundledChunks, ...EXTRA_SIMPLE_DRILLS]);
  // Ensure first chunk differs from the previous open when possible
  if (all.length > 1 && all[0] === last) {
    [all[0], all[1]] = [all[1], all[0]];
  }
  saveLastSource(all[0] ?? 'fallback');
  return {
    sourceLabel: 'Reading Practice Bank',
    chunks: all,
  };
}

/**
 * Lazily fetches ONE random Reading part JSON (Series 1–21, Test 1–4, Part 1–3)
 * and extracts fresh lowercase simple-word chunks. Never repeats the previous book/test/part.
 */
export async function fetchRandomReadingDeck(signal?: AbortSignal): Promise<TypingDeck | null> {
  if (!READING_DATA_BASE_URL) return null;

  const last = readLastSource();
  let series = 1;
  let test = 1;
  let part = 1;
  let sourceId = '';

  for (let tries = 0; tries < 8; tries += 1) {
    series = 1 + Math.floor(Math.random() * 21);
    test = 1 + Math.floor(Math.random() * 4);
    part = 1 + Math.floor(Math.random() * 3);
    sourceId = `s${series}t${test}p${part}`;
    if (sourceId !== last) break;
  }

  const base = READING_DATA_BASE_URL.replace(/\/+$/, '');
  const relPath = `series-${series}/test-${pad2(test)}/part-${part}.json`;

  try {
    const raw = await fetchAuthorizedJson<RawReadingPart>(relPath, signal, base);
    if (!raw) return null;
    const adapted = adaptReadingPartPayload(raw, { series, test, imageBaseUrl: base });
    const rawChunks: string[] = [];

    for (const para of adapted.paragraphs) {
      const text = para.sentences
        .map((s) => s.text)
        .filter(Boolean)
        .join(' ');
      rawChunks.push(...cleanToSimpleLowercaseChunks(text, 22));
    }

    if (rawChunks.length === 0) return null;

    saveLastSource(sourceId);
    return {
      sourceLabel: `IELTS BOOK ${series} · Test ${test} · Reading P${part}`,
      chunks: shuffle(rawChunks),
    };
  } catch {
    return null;
  }
}
