/**
 * Fresh lowercase letters-only Reading-passage chunks for the Typing Skill Lab.
 *  - Lowercase words + single spaces ONLY (`[a-z ]`) — zero capitals, zero punctuation.
 *  - Lazily fetches ONE random Reading part JSON (IELTS BOOK 1–21) when live branches
 *    are configured; falls back instantaneously to bundled Reading prose.
 */
import { READING_DATA_BASE_URL, pad2 } from '../config/buildMeta';
import { adaptReadingPartPayload, fetchAuthorizedJson } from '../data/contentAdapter';
import { ORIGINAL_FULL_TEST } from '../data/originalFullPack';
import type { RawReadingPart } from '../types/ielts';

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
 * Cleans any Reading paragraph into smooth lowercase words separated by single spaces.
 * Strips ALL capitals, numbers, citations, punctuation, and long jargon words (> 10 chars).
 */
export function cleanToLowercaseWordsChunks(rawText: string, wordsPerChunk = 22): string[] {
  const cleaned = rawText
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z]+/g, ' ')
    .trim();

  if (!cleaned) return [];

  const words = cleaned.split(' ').filter((w) => w.length >= 1 && w.length <= 10);
  if (words.length < 8) return [];

  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += wordsPerChunk) {
    const slice = words.slice(i, i + wordsPerChunk);
    if (slice.length < 8 && chunks.length > 0) break;
    chunks.push(slice.join(' '));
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

const EXTRA_SIMPLE_DRILLS: string[] = [
  'soft rain falls on the quiet road and small lights glow near the park we walk home slowly talk about our day and feel calm',
  'each morning brings a fresh page read a few lines check your pace keep your hands relaxed and let your typing flow with steady rhythm',
  'good plans start with small steps note the main idea keep your words clear pause before you rush and focus on accuracy first',
  'a warm cup of tea sits by the desk while the clock ticks softly steady habits build real skill far faster than noisy late nights',
  'on the top shelf sit old maps blue pens and a small lamp when night comes we turn it on open a book and learn something new',
  'never rush after a missed letter breathe tap back keep your eyes on the line ahead and build smooth even speed every single day',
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
      bundledChunks.push(...cleanToLowercaseWordsChunks(joined, 22));
    }
  }

  const all = shuffle([...bundledChunks, ...EXTRA_SIMPLE_DRILLS]);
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
 * Lazily fetches ONE random Reading part JSON (IELTS BOOK 1–21, Test 1–4, Part 1–3)
 * and extracts fresh lowercase letters-only chunks. Never repeats the previous source.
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
      rawChunks.push(...cleanToLowercaseWordsChunks(text, 22));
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
