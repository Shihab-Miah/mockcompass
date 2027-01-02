import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Headphones,
  Mic,
  PenLine,
  Search,
} from 'lucide-react';
import type { SkillId } from '../types/ielts';
import { computeTestScoreSummaryMap, type AttemptRecord } from '../utils/historyStore';
import { makeVisitedKey } from './HomeView';
import { Mascot } from './Mascot';

interface SkillLibraryViewProps {
  skill: SkillId;
  selectedSeries: number;
  selectedTest: number;
  visitedParts: Set<string>;
  attempts?: AttemptRecord[];
  onBackHome: () => void;
  onLaunchPart: (series: number, test: number, skill: SkillId, part: number) => void;
  onOpenTestReport?: (testId: string) => void;
}

const ALL_SERIES_DESC = Array.from({ length: 21 }, (_, i) => 21 - i);

const SKILL_CONFIG: Record<
  SkillId,
  {
    label: string;
    partLabel: 'Part' | 'Task';
    parts: number[];
    gridCols: string;
    badge: string;
    subtitle: string;
    icon: typeof Headphones;
    color: string;
    soft: string;
  }
> = {
  listening: {
    label: 'Listening',
    partLabel: 'Part',
    parts: [1, 2, 3, 4],
    gridCols: 'grid-cols-2',
    badge: '4 Parts / Test',
    subtitle: 'Multi-accent audio, synced transcripts, and HD map diagrams across IELTS BOOK 1–21.',
    icon: Headphones,
    color: 'var(--mc-listening)',
    soft: 'var(--mc-listening-soft)',
  },
  reading: {
    label: 'Reading',
    partLabel: 'Part',
    parts: [1, 2, 3],
    gridCols: 'grid-cols-3',
    badge: '3 Passages / Test',
    subtitle: 'Split-pane serif passages, evidence highlights, and BN/HI/UR glossary across IELTS BOOK 1–21.',
    icon: BookOpen,
    color: 'var(--mc-reading)',
    soft: 'var(--mc-reading-soft)',
  },
  writing: {
    label: 'Writing',
    partLabel: 'Task',
    parts: [1, 2],
    gridCols: 'grid-cols-2',
    badge: '2 Tasks / Test',
    subtitle: 'Spellcheck-off exam editor, Task 1 HD charts, model essays, and AI rubric grading across IELTS BOOK 1–21.',
    icon: PenLine,
    color: 'var(--mc-writing)',
    soft: 'var(--mc-writing-soft)',
  },
  speaking: {
    label: 'Speaking',
    partLabel: 'Part',
    parts: [1, 2, 3],
    gridCols: 'grid-cols-3',
    badge: '3 Parts / Test',
    subtitle: 'Examiner audio, Part 2 cue cards (1m prep → 2m speak), live transcript & Band 8 coaching across IELTS BOOK 1–21.',
    icon: Mic,
    color: 'var(--mc-speaking)',
    soft: 'var(--mc-speaking-soft)',
  },
};

export function SkillLibraryView({
  skill,
  selectedSeries,
  selectedTest,
  visitedParts,
  attempts = [],
  onBackHome,
  onLaunchPart,
  onOpenTestReport,
}: SkillLibraryViewProps) {
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'latest' | 'classic'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllBooks, setShowAllBooks] = useState(false);

  const cfg = SKILL_CONFIG[skill];
  const Icon = cfg.icon;
  const totalParts = 21 * 4 * cfg.parts.length;
  const testScoresMap = useMemo(() => computeTestScoreSummaryMap(attempts), [attempts]);

  const visitedSkillCount = useMemo(() => {
    const marker = `-${skill}-p`;
    let count = 0;
    for (const k of visitedParts) {
      if (k.includes(marker)) count += 1;
    }
    return count;
  }, [visitedParts, skill]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ALL_SERIES_DESC.filter((s) => {
      if (libraryFilter === 'latest' && s < 17) return false;
      if (libraryFilter === 'classic' && s >= 17) return false;
      if (
        q &&
        !`ielts book ${s}`.includes(q) &&
        !`book ${s}`.includes(q) &&
        !`academic ${s}`.includes(q) &&
        !`ielts ${s}`.includes(q) &&
        !`ielts book ${s} ${cfg.label.toLowerCase()}`.includes(q) &&
        !String(s).includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [libraryFilter, searchQuery, cfg.label]);

  const visibleBooks = showAllBooks || searchQuery.trim() ? filteredBooks : filteredBooks.slice(0, 6);

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
      {/* Compact Skill Header Banner */}
      <section
        className="mc-card mc-enter flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4 sm:p-5"
        style={{
          backgroundImage: `radial-gradient(circle at 90% 18%, color-mix(in srgb, ${cfg.color} 16%, transparent), transparent 55%)`,
          borderColor: `color-mix(in srgb, ${cfg.color} 28%, var(--mc-border))`,
        }}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition hover:opacity-85"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span>Home</span>
            </button>
            <span
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold"
              style={{ backgroundColor: cfg.soft, color: cfg.color }}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{cfg.badge}</span>
            </span>
          </div>

          <h1 className="font-display mt-2.5 text-lg font-bold leading-tight sm:text-3xl">
            Academic <span style={{ color: cfg.color }}>{cfg.label}</span>
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--mc-muted)' }}>
            {cfg.subtitle}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <Mascot pose="series_library" size={52} motion="hover" className="hidden sm:inline-flex" />
          <div
            className="flex shrink-0 flex-col items-center rounded-2xl border px-4 py-2.5 text-center"
            style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
          >
            <span className="font-mono-num text-lg font-extrabold leading-none" style={{ color: cfg.color }}>
              {visitedSkillCount}
            </span>
            <span className="font-mono-num mt-1 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
              / {totalParts} {cfg.partLabel.toLowerCase()}s visited
            </span>
          </div>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <div className="relative w-full min-w-0 flex-1 sm:min-w-[230px]">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--mc-muted)' }}
          />
          <input
            type="search"
            aria-label={`Search IELTS BOOK ${cfg.label}`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search IELTS BOOK ${cfg.label} (e.g. 21, 18, 1)…`}
            className="h-11 w-full rounded-full border pl-10 pr-4 text-sm font-semibold shadow-sm outline-none transition focus:ring-2"
            style={{
              borderColor: 'var(--mc-border)',
              backgroundColor: 'var(--mc-surface)',
              color: 'var(--mc-text)',
            }}
          />
        </div>

        <div className="flex w-full gap-1.5 sm:w-auto">
          {([
            { id: 'all', label: 'All (21)' },
            { id: 'latest', label: 'Latest (17–21)' },
            { id: 'classic', label: 'Classic (1–16)' },
          ] as const).map((chip) => {
            const active = libraryFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setLibraryFilter(chip.id)}
                className="inline-flex h-10 flex-1 items-center justify-center rounded-full border px-3 text-xs font-bold whitespace-nowrap transition sm:flex-none sm:px-3.5"
                style={{
                  borderColor: active ? cfg.color : 'var(--mc-border)',
                  backgroundColor: active ? cfg.color : 'var(--mc-surface)',
                  color: active ? '#fff' : 'var(--mc-muted)',
                }}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Skill-Only Series Cards (2×2 Test 1–4 Grid with ONLY this skill's Parts/Tasks) */}
      {filteredBooks.length === 0 ? (
        <div className="mc-card mt-4 flex flex-col items-center gap-2 rounded-2xl p-8 text-center text-sm" style={{ color: 'var(--mc-muted)' }}>
          <Mascot pose="series_library" size={108} motion="hover" />
          <p>
            No IELTS BOOK {cfg.label} matched &ldquo;{searchQuery}&rdquo;. Try <strong>21</strong>, <strong>15</strong>, or <strong>1</strong>.
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {visibleBooks.map((seriesNum) => (
            <article key={seriesNum} className="mc-card flex flex-col gap-3 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display flex items-center gap-2 text-lg font-bold sm:text-lg">
                  <span>
                    IELTS BOOK {seriesNum} <span style={{ color: cfg.color }}>{cfg.label}</span>
                  </span>
                </h2>
                {seriesNum >= 20 ? (
                  <span
                    className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase"
                    style={{ backgroundColor: 'var(--mc-brass-soft)', color: 'var(--mc-brass)' }}
                  >
                    {seriesNum === 21 ? 'New · Latest' : 'Popular'}
                  </span>
                ) : (
                  <span className="font-mono-num shrink-0 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
                    4 Tests
                  </span>
                )}
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {[1, 2, 3, 4].map((tNum) => {
                  const testId = `ac-s${seriesNum}-t${tNum}`;
                  const isActiveTest = seriesNum === selectedSeries && tNum === selectedTest;
                  const tSum = testScoresMap.get(testId);
                  const scoreChip =
                    skill === 'listening' && tSum?.listening
                      ? `Band ${tSum.listening.band.toFixed(1)} · ${tSum.listening.correct}/${tSum.listening.total}`
                      : skill === 'reading' && tSum?.reading
                        ? `Band ${tSum.reading.band.toFixed(1)} · ${tSum.reading.correct}/${tSum.reading.total}`
                        : skill === 'writing' && tSum?.writing
                          ? `${tSum.writing.isComplete ? 'Band ' : '~Band '}${tSum.writing.overallBand.toFixed(1)}`
                          : skill === 'speaking' && tSum?.speaking
                            ? `${tSum.speaking.isComplete ? 'Band ' : '~Band '}${tSum.speaking.overallBand.toFixed(1)}`
                            : null;
                  return (
                    <div
                      key={tNum}
                      className="rounded-xl border p-2.5"
                      style={{
                        backgroundColor: 'var(--mc-bg)',
                        borderColor: isActiveTest ? cfg.color : 'var(--mc-border)',
                      }}
                    >
                      <div className="mb-2 flex items-center justify-between gap-1.5">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="text-xs font-extrabold whitespace-nowrap" style={{ color: 'var(--mc-text)' }}>
                            Test {tNum}
                          </span>
                          {scoreChip && (
                            <button
                              type="button"
                              onClick={() => onOpenTestReport?.(testId)}
                              className="font-mono-num truncate rounded-full border px-2 py-0.5 text-xs font-extrabold transition hover:opacity-85"
                              style={{
                                borderColor: cfg.color,
                                backgroundColor: cfg.soft,
                                color: cfg.color,
                              }}
                              title="Open full test score report"
                            >
                              {scoreChip}
                            </button>
                          )}
                        </div>
                        {seriesNum >= 20 && tNum === 1 && !scoreChip && (
                          <span
                            className="shrink-0 rounded-full px-2 py-0.5 text-xs font-extrabold uppercase"
                            style={{ backgroundColor: cfg.soft, color: cfg.color }}
                          >
                            Recommended
                          </span>
                        )}
                      </div>

                      <div className={`grid ${cfg.gridCols} gap-1.5`}>
                        {cfg.parts.map((pNum) => {
                          const visited = visitedParts.has(makeVisitedKey(seriesNum, tNum, skill, pNum));
                          return (
                            <button
                              key={pNum}
                              type="button"
                              aria-label={`Open IELTS BOOK ${seriesNum} Test ${tNum} ${cfg.label} ${cfg.partLabel} ${pNum}${visited ? ' (visited)' : ''}`}
                              onClick={() => onLaunchPart(seriesNum, tNum, skill, pNum)}
                              className="flex items-center justify-center gap-1 rounded-lg border px-1.5 py-2 text-xs font-bold transition-colors duration-150 hover:opacity-90"
                              style={
                                visited
                                  ? {
                                      backgroundColor: 'var(--mc-visited-bg)',
                                      borderColor: 'var(--mc-visited-border)',
                                      color: 'var(--mc-visited-ink)',
                                    }
                                  : {
                                      backgroundColor: cfg.soft,
                                      borderColor: `color-mix(in srgb, ${cfg.color} 22%, transparent)`,
                                      color: cfg.color,
                                    }
                              }
                            >
                              {visited && <Check className="h-3 w-3 shrink-0" strokeWidth={3} />}
                              <span className="truncate">
                                {cfg.partLabel} {pNum}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
        </div>
      )}

      {!searchQuery.trim() && filteredBooks.length > 6 && (
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => setShowAllBooks((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border px-5 py-2 text-xs font-bold transition hover:opacity-90"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: cfg.color }}
          >
            {showAllBooks ? 'Show fewer books' : `Show all ${filteredBooks.length} IELTS BOOK ${cfg.label}`}
          </button>
        </div>
      )}
    </div>
  );
}
