import type { AppView } from '../components/Header';
import type { SkillId } from '../types/ielts';

export const SKILL_VIEW_SET = new Set<AppView>(['listening', 'reading', 'writing', 'speaking']);

export const ALL_VALID_VIEWS = new Set<AppView>([
  'home',
  'listening',
  'reading',
  'writing',
  'speaking',
  'progress',
  'notes',
  'vocab',
  'calculator',
]);

export interface ParsedRouteState {
  view: AppView;
  skillPageMode: 'library' | 'player';
  series?: number;
  test?: number;
  part?: number;
  fromQueryDeepLink: boolean;
}

function clampInt(val: string | null, min: number, max: number): number | undefined {
  if (!val) return undefined;
  const n = Number(val);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

/**
 * Parses both clean SPA URLs (e.g. `/reading/series-14-test-2/?part=3`) and
 * legacy/landing-page query links (`/?view=reading&series=14&test=2&part=3`).
 */
export function parseRouteFromLocation(pathname: string, search: string): ParsedRouteState {
  const params = new URLSearchParams(search);
  const qpView = params.get('view')?.toLowerCase() as AppView | undefined;
  const qpSeries = clampInt(params.get('series'), 1, 21);
  const qpTest = clampInt(params.get('test'), 1, 4);
  const qpPart = clampInt(params.get('part') ?? params.get('task'), 1, 4);

  if (qpView && ALL_VALID_VIEWS.has(qpView)) {
    const isSkill = SKILL_VIEW_SET.has(qpView);
    const openPlayer = isSkill && (qpSeries !== undefined || qpTest !== undefined);
    return {
      view: qpView,
      skillPageMode: openPlayer ? 'player' : 'library',
      series: qpSeries,
      test: qpTest,
      part: qpPart,
      fromQueryDeepLink: true,
    };
  }

  const parts = pathname.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  const seg0 = parts[0]?.toLowerCase() as AppView | undefined;
  if (seg0 && ALL_VALID_VIEWS.has(seg0)) {
    if (SKILL_VIEW_SET.has(seg0) && parts[1]) {
      const m = /^series-(\d+)-test-(\d+)$/i.exec(parts[1]);
      if (m) {
        return {
          view: seg0,
          skillPageMode: 'player',
          series: Math.max(1, Math.min(21, Number(m[1]))),
          test: Math.max(1, Math.min(4, Number(m[2]))),
          part: qpPart,
          fromQueryDeepLink: false,
        };
      }
    }
    return {
      view: seg0,
      skillPageMode: 'library',
      part: qpPart,
      fromQueryDeepLink: false,
    };
  }

  return { view: 'home', skillPageMode: 'library', fromQueryDeepLink: false };
}

export function buildCanonicalPath(opts: {
  view: AppView;
  skillPageMode: 'library' | 'player';
  useLiveGithub: boolean;
  series: number;
  test: number;
  part?: number;
}): string {
  const { view, skillPageMode, useLiveGithub, series, test, part } = opts;
  if (view === 'home') return '/';
  if (SKILL_VIEW_SET.has(view)) {
    if (skillPageMode === 'player' && useLiveGithub) {
      const base = `/${view}/series-${series}-test-${test}/`;
      if (part && part > 1) {
        const k = view === 'writing' ? 'task' : 'part';
        return `${base}?${k}=${part}`;
      }
      return base;
    }
    return `/${view}/`;
  }
  return `/${view}/`;
}

const VIEW_SEO_COPY: Record<AppView, { title: string; description: string; canonicalPath?: string }> = {
  home: {
    title: 'MockCompass — Free IELTS Mock Tests & AI Band Grader',
    description:
      'Practice 84 free Academic IELTS mock tests online with zero ads, mobile Split View Reading, synced audio, instant AI band feedback, and saved progress.',
    canonicalPath: '/',
  },
  listening: {
    title: 'Free IELTS Listening Practice Tests | MockCompass',
    description:
      'Practice 84 Academic IELTS Listening tests with synced click-to-seek transcripts, audio controls, answer keys, and instant band conversion.',
    canonicalPath: '/ielts-listening-practice/',
  },
  reading: {
    title: 'Free IELTS Reading Practice Tests | MockCompass',
    description:
      'Practice 84 Academic IELTS Reading tests in desktop & mobile Split View with highlighting, BN/HI/UR glossaries, vocab saving, and explanations.',
    canonicalPath: '/ielts-reading-practice/',
  },
  writing: {
    title: 'Free IELTS Writing Task 1 & 2 Practice | MockCompass',
    description:
      'Write Academic IELTS Task 1 and Task 2 essays with official 20m/40m timers, resizable charts, saved reviews, and 4-criterion band estimates.',
    canonicalPath: '/ielts-writing-practice/',
  },
  speaking: {
    title: 'Free IELTS Speaking Test Simulator | MockCompass',
    description:
      'Simulate real IELTS Speaking tests with Part 1 warm-ups, sealed Part 2 cue cards (1m prep + 2:15 talk), Part 3 follow-ups, and live transcript feedback.',
    canonicalPath: '/ielts-speaking-practice/',
  },
  calculator: {
    title: 'IELTS Band Score Calculator | MockCompass',
    description:
      'Convert raw Listening and Reading scores (out of 40) and calculate your overall IELTS band score with official 0.25/0.75 rounding rules.',
    canonicalPath: '/ielts-band-calculator/',
  },
  progress: {
    title: 'Progress & Saved Band Score History | MockCompass',
    description: 'Track your IELTS band trends, completed mock tests, saved reviews, and daily study streak across devices.',
  },
  notes: {
    title: 'IELTS Study Notes | MockCompass',
    description: 'Organize grammar corrections, Reading traps, Writing outlines, and Speaking cue-card notes in one calm workspace.',
  },
  vocab: {
    title: 'IELTS Vocabulary Notebook (Spaced Repetition) | MockCompass',
    description: 'Review saved Academic IELTS words and collocations with built-in spaced-repetition flashcards.',
  },
};

export function syncDocumentSeo(opts: {
  view: AppView;
  skillPageMode: 'library' | 'player';
  useLiveGithub: boolean;
  series: number;
  test: number;
}): void {
  if (typeof document === 'undefined') return;
  const { view, skillPageMode, useLiveGithub, series, test } = opts;

  let title = VIEW_SEO_COPY[view].title;
  let description = VIEW_SEO_COPY[view].description;
  let canonical = `https://mockcompass.app${VIEW_SEO_COPY[view].canonicalPath ?? `/${view}/`}`;

  if (SKILL_VIEW_SET.has(view) && skillPageMode === 'player' && useLiveGithub) {
    const cap = view.charAt(0).toUpperCase() + view.slice(1) as Capitalize<SkillId>;
    title = `IELTS ${cap} Series ${series} Test ${test} — Free Practice | MockCompass`;
    description = `Practice Academic IELTS ${cap} Series ${series} Test ${test} free online with official timing, instant scoring, and progress sync on MockCompass.`;
    canonical = `https://mockcompass.app/ielts-tests/series-${series}/test-${test}/`;
  }

  document.title = title;
  const descEl = document.querySelector('meta[name="description"]');
  if (descEl) descEl.setAttribute('content', description);
  const canonEl = document.querySelector('link[rel="canonical"]');
  if (canonEl) canonEl.setAttribute('href', canonical);
  // Keep only the canonical home URL indexable in the SPA; all /?view= and workspace shells
  // defer indexing to the 392 pre-rendered static HTML pages in /public/.
  const robotsEl = document.querySelector('meta[name="robots"]');
  if (robotsEl) {
    robotsEl.setAttribute(
      'content',
      view === 'home'
        ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
        : 'noindex, follow'
    );
  }
}
