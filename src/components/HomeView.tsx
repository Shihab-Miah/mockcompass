import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Headphones,
  Mic,
  PenLine,
  PlayCircle,
  Search,
  Sparkles,
} from 'lucide-react';
import { BUILD_META, HAS_LIVE_DATA_BRANCHES } from '../config/buildMeta';
import type { DataSourceMode, LastSessionRecord, PracticeMode, SkillId } from '../types/ielts';
import { computeDashboardSummary, type AttemptRecord } from '../utils/historyStore';
import type { AppView } from './Header';

interface HomeViewProps {
  onNavigate: (view: AppView) => void;
  practiceMode: PracticeMode;
  onChangePracticeMode: (mode: PracticeMode) => void;
  lastSession: LastSessionRecord | null;
  attempts: AttemptRecord[];
  targetBand: number;
  onChangeTargetBand: (b: number) => void;
  sourceMode: DataSourceMode;
  onChangeSourceMode: (m: DataSourceMode) => void;
  selectedSeries: number;
  selectedTest: number;
  onLaunchSeriesTest: (series: number, test: number, skill: SkillId) => void;
}

const ALL_SERIES_DESC = Array.from({ length: 21 }, (_, i) => 21 - i);
const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function HomeView({
  onNavigate,
  practiceMode,
  onChangePracticeMode,
  lastSession,
  attempts,
  targetBand,
  onChangeTargetBand,
  sourceMode,
  onChangeSourceMode,
  selectedSeries,
  selectedTest,
  onLaunchSeriesTest,
}: HomeViewProps) {
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'latest' | 'classic' | 'progress'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllBooks, setShowAllBooks] = useState(false);
  const [testChoiceByBook, setTestChoiceByBook] = useState<Record<number, number>>(() => ({
    [selectedSeries]: selectedTest,
  }));

  const summary = useMemo(() => computeDashboardSummary(attempts), [attempts]);

  // Honest, motivating Goal Ring state (never shows fake "+3.0 band to target" deficit!)
  const skillsWithAttempts = (['listening', 'reading', 'writing', 'speaking'] as SkillId[]).filter(
    (s) => summary.bySkill[s].attempts > 0
  );
  const nextMissingSkill = (['listening', 'reading', 'writing', 'speaking'] as SkillId[]).find(
    (s) => summary.bySkill[s].attempts === 0
  );
  const skillCount = skillsWithAttempts.length;
  const fullBand = skillCount === 4 ? summary.overallBandEstimate : null;
  const ringRadius = 42;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringPct =
    skillCount === 0
      ? 14 // inviting Day-1 spark!
      : skillCount < 4
        ? Math.round((skillCount / 4) * 100)
        : Math.min(100, Math.round(((fullBand ?? 0) / targetBand) * 100));
  const ringOffset = ringCirc - (ringPct / 100) * ringCirc;

  const goalHeadline =
    skillCount === 0
      ? `Day 1 · Target ${targetBand.toFixed(1)}`
      : skillCount < 4
        ? `${skillCount}/4 skills unlocked`
        : fullBand !== null && fullBand >= targetBand
          ? `Band ${targetBand.toFixed(1)} unlocked!`
          : `${ringPct}% toward Band ${targetBand.toFixed(1)}`;

  const goalCopy =
    skillCount === 0
      ? `Every Band ${targetBand.toFixed(1)} starts with one session — jump in when ready!`
      : skillCount < 4
        ? `Strong start! Try ${nextMissingSkill ?? 'another skill'} next to build your full ${targetBand.toFixed(1)} roadmap.`
        : fullBand !== null && fullBand >= targetBand
          ? 'Awesome consistency — keep your streak roaring!'
          : 'You are climbing fast — review weak spots to push even higher.';

  // Daily study goal progress bar for the animated Fire Streak card
  const dailyGoalPct = Math.min(100, Math.max(summary.streakDays > 0 ? 18 : 6, Math.round((summary.todayMinutes / 60) * 100)));

  // Per-book completion map derived from local attempts
  const bookProgressMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const att of attempts) {
      const m = att.testId?.match(/^ac-s(\d+)-t\d+$/) ?? att.title.match(/Academic\s+(\d+)/i);
      if (m) {
        const sNum = Number(m[1]);
        if (sNum >= 1 && sNum <= 21) {
          map.set(sNum, (map.get(sNum) ?? 0) + 1);
        }
      }
    }
    return map;
  }, [attempts]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ALL_SERIES_DESC.filter((s) => {
      if (libraryFilter === 'latest' && s < 17) return false;
      if (libraryFilter === 'classic' && s >= 17) return false;
      if (libraryFilter === 'progress' && (bookProgressMap.get(s) ?? 0) === 0) return false;
      if (q && !`academic ${s}`.includes(q) && !String(s).includes(q)) return false;
      return true;
    });
  }, [libraryFilter, searchQuery, bookProgressMap]);

  const visibleBooks = showAllBooks || searchQuery.trim() ? filteredBooks : filteredBooks.slice(0, 6);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Editorial Sunrise Hero + Motivating Goal Ring */}
      <section
        className="mc-card mc-enter grid gap-6 rounded-2xl p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center"
        style={{
          backgroundImage:
            'radial-gradient(circle at 88% 15%, color-mix(in srgb, var(--mc-reward) 16%, transparent), transparent 52%), radial-gradient(circle at 12% 10%, color-mix(in srgb, var(--mc-brand) 11%, transparent), transparent 48%)',
        }}
      >
        <div>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold"
            style={{ backgroundColor: 'var(--mc-brand-soft)', color: 'var(--mc-brand)' }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Academic IELTS · Zero Ads
          </span>

          <h1 className="font-display mt-3.5 text-3xl font-bold leading-tight sm:text-5xl">
            Build joyful momentum for your{' '}
            <span
              style={{
                color: 'var(--mc-pop)',
                backgroundImage: 'linear-gradient(transparent 68%, var(--mc-brass-soft) 68%)',
              }}
            >
              dream IELTS band
            </span>
            .
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed sm:text-base" style={{ color: 'var(--mc-muted)' }}>
            Distraction-free Academic IELTS practice crafted for Bangladeshi, Indian, and Pakistani students —
            synced Listening audio, serif Reading split panes with BN/HI/UR glossaries, chart-aware Task 1
            feedback, and Speaking coaching.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onLaunchSeriesTest(selectedSeries, selectedTest, 'listening')}
              className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
              style={{ backgroundColor: 'var(--mc-brand)' }}
            >
              Start Academic {selectedSeries} · Test {selectedTest}
              <ArrowRight className="h-4 w-4" />
            </button>

            <div
              className="inline-flex items-center rounded-xl border p-0.5 sm:hidden"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
            >
              {(['practice', 'exam'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={practiceMode === m}
                  onClick={() => onChangePracticeMode(m)}
                  className="rounded-lg px-3 py-1.5 text-xs font-bold capitalize"
                  style={{
                    backgroundColor: practiceMode === m ? (m === 'exam' ? '#b45309' : 'var(--mc-brand)') : 'transparent',
                    color: practiceMode === m ? '#fff' : 'var(--mc-muted)',
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Motivating Target Goal Ring */}
        <div
          className="flex flex-col items-center rounded-2xl border p-5 sm:w-[232px]"
          style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
        >
          <div className="relative flex h-24 w-24 items-center justify-center">
            <svg width="96" height="96" viewBox="0 0 96 96" className="-rotate-90" aria-hidden="true">
              <circle cx="48" cy="48" r={ringRadius} fill="none" stroke="var(--mc-surface-muted)" strokeWidth="8" />
              <circle
                cx="48"
                cy="48"
                r={ringRadius}
                fill="none"
                stroke={skillCount === 4 ? 'var(--mc-reading)' : 'var(--mc-brand)'}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute text-center">
              <span className="font-mono-num block text-xl font-extrabold leading-none" style={{ color: 'var(--mc-brand)' }}>
                {skillCount === 0 ? '★' : skillCount < 4 ? `${skillCount}/4` : fullBand?.toFixed(1) ?? '—'}
              </span>
              <span className="font-mono-num mt-0.5 block text-[10px] font-semibold" style={{ color: 'var(--mc-muted)' }}>
                / {targetBand.toFixed(1)}
              </span>
            </div>
          </div>
          <p className="mt-2.5 text-center text-xs font-extrabold" style={{ color: 'var(--mc-text)' }}>
            {goalHeadline}
          </p>
          <p className="mt-1 text-center text-[11px] leading-snug" style={{ color: 'var(--mc-muted)' }}>
            {goalCopy}
          </p>
          <label className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--mc-muted)' }}>
            Goal:
            <select
              aria-label="Target IELTS band goal"
              value={targetBand}
              onChange={(e) => onChangeTargetBand(Number(e.target.value))}
              className="font-mono-num rounded-md border px-2 py-0.5 text-[11px] font-bold"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
            >
              {[6, 6.5, 7, 7.5, 8, 8.5, 9].map((b) => (
                <option key={b} value={b}>
                  Band {b.toFixed(1)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Resume Last Practice Strip */}
      {lastSession && (
        <section
          className="mc-card mc-enter mc-stagger-1 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
          style={{ borderLeft: '4px solid var(--mc-brand)' }}
        >
          <div className="flex items-center gap-3">
            <PlayCircle className="h-6 w-6 shrink-0" style={{ color: 'var(--mc-brand)' }} />
            <div>
              <p className="font-mono-num text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
                Resume Last Practice · {lastSession.mode} Mode
              </p>
              <p className="text-sm font-semibold">
                {lastSession.label} — Part {lastSession.part}{' '}
                <span className="font-mono-num" style={{ color: 'var(--mc-muted)' }}>
                  ({lastSession.answeredCount}/{lastSession.totalCount})
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(lastSession.skill)}
            className="rounded-xl px-4 py-2 text-xs font-bold text-white"
            style={{ backgroundColor: 'var(--mc-brand)' }}
          >
            Resume Session
          </button>
        </section>
      )}

      {/* 4 Core Academic IELTS Skill Cards */}
      <div className="mt-7 flex items-center justify-between gap-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mc-muted)' }}>
          Academic IELTS Skills
        </h2>
        <span className="font-mono-num text-[11px]" style={{ color: 'var(--mc-muted)' }}>
          Open any module directly
        </span>
      </div>

      <section className="mt-2.5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <SkillCard
          delayClass="mc-stagger-1"
          title="Listening"
          subtitle="Multi-accent MP3, synced transcript, reading breaks & HD map diagrams."
          badge="4 Parts"
          color="var(--mc-listening)"
          soft="var(--mc-listening-soft)"
          mastery={summary.bySkill.listening.masteryPct}
          lastBand={summary.bySkill.listening.lastBand}
          attempts={summary.bySkill.listening.attempts}
          icon={<Headphones className="h-5 w-5" />}
          onClick={() => onNavigate('listening')}
        />
        <SkillCard
          delayClass="mc-stagger-2"
          title="Reading"
          subtitle="Serif/Sans optical pane, S–XL text, shifted ranges & BN/HI/UR glossary."
          badge="3 Passages"
          color="var(--mc-reading)"
          soft="var(--mc-reading-soft)"
          mastery={summary.bySkill.reading.masteryPct}
          lastBand={summary.bySkill.reading.lastBand}
          attempts={summary.bySkill.reading.attempts}
          icon={<BookOpen className="h-5 w-5" />}
          onClick={() => onNavigate('reading')}
        />
        <SkillCard
          delayClass="mc-stagger-3"
          title="Writing"
          subtitle="Spellcheck-off studio, chart zoom & multimodal AI rubric grader."
          badge="AI Graded"
          color="var(--mc-writing)"
          soft="var(--mc-writing-soft)"
          mastery={summary.bySkill.writing.masteryPct}
          lastBand={summary.bySkill.writing.lastBand}
          attempts={summary.bySkill.writing.attempts}
          icon={<PenLine className="h-5 w-5" />}
          onClick={() => onNavigate('writing')}
        />
        <SkillCard
          delayClass="mc-stagger-4"
          title="Speaking"
          subtitle="Part 2 cue card (1m→2m), live STT & Band 8 AI coaching."
          badge="AI Coached"
          color="var(--mc-speaking)"
          soft="var(--mc-speaking-soft)"
          mastery={summary.bySkill.speaking.masteryPct}
          lastBand={summary.bySkill.speaking.lastBand}
          attempts={summary.bySkill.speaking.attempts}
          icon={<Mic className="h-5 w-5" />}
          onClick={() => onNavigate('speaking')}
        />
      </section>

      {/* Animated Fire Streak Bar (Deep Ember -> Bright Gold) */}
      <section
        className="mc-card mt-4 flex flex-wrap items-center gap-4 rounded-2xl p-4 sm:flex-nowrap sm:p-5"
        style={{
          backgroundImage: 'linear-gradient(120deg, var(--mc-surface-muted), var(--mc-surface) 58%, var(--mc-brass-soft))',
          borderColor: 'color-mix(in srgb, var(--mc-brand) 30%, var(--mc-border))',
        }}
      >
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-md"
          style={{ background: 'linear-gradient(145deg, #4a1200, #8a2400)' }}
          aria-hidden="true"
        >
          <svg className="mc-flame-svg h-7 w-7" viewBox="0 0 24 24">
            <defs>
              <linearGradient id="mc-fire-grad" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#d00000" />
                <stop offset="50%" stopColor="#ff7f11" />
                <stop offset="100%" stopColor="#ffe066" />
              </linearGradient>
            </defs>
            <path
              fill="url(#mc-fire-grad)"
              d="M12 2c.7 3.2 3.3 5 4.8 7.6 1.5 2.6 1.2 6.8-1.6 9.3C13.9 20.1 12.1 21 10.6 21 6.7 21 4 17.8 4 14.1c0-3 1.7-5.6 3.5-7.4-.2 1.8.4 3 1.4 3.5C8.5 6.8 10.1 4.2 12 2z"
            />
            <path
              fill="#fff3b0"
              d="M12.2 10.5c1.6 1.8 2.8 3.5 2.3 5.7-.4 1.6-1.7 2.8-3.2 2.8-1.9 0-3-1.4-2.8-3.2.2-1.7 1.8-3.1 3.7-5.3z"
            />
          </svg>
        </div>

        <div className="min-w-[200px] flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-display text-lg font-extrabold" style={{ color: '#8a2400' }}>
              {summary.streakDays > 0
                ? `${summary.streakDays}-Day Fire Streak!`
                : 'Light Your Day-1 Streak!'}
            </p>
            <span className="font-mono-num text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>
              {summary.todayMinutes} / 60 min today · {summary.totalAttempts} completed
            </span>
          </div>

          <div
            className="mt-2 h-3.5 w-full overflow-hidden rounded-full p-0.5"
            style={{ backgroundColor: '#3a1608', boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.35)' }}
          >
            <div
              className="mc-fire-fill h-full rounded-full transition-all duration-700"
              style={{ width: `${dailyGoalPct}%` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between font-mono-num text-[10px] font-bold">
            {summary.activeDaysLast7.map((hit, idx) => (
              <span
                key={idx}
                style={{ color: hit ? 'var(--mc-brand)' : 'var(--mc-muted)' }}
              >
                {DAY_LABELS[idx]} {hit ? '✓' : '·'}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Academic IELTS Test Library (Series 21 -> 1, better than Jumpinto) */}
      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold">Academic IELTS Series Library</h2>
            <p className="text-xs" style={{ color: 'var(--mc-muted)' }}>
              Pick any book and test — launch Listening, Reading, Writing, or Speaking in one tap.
            </p>
          </div>

          {HAS_LIVE_DATA_BRANCHES && (
            <div
              className="inline-flex rounded-xl border p-0.5 text-[11px] font-bold"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}
            >
              <button
                type="button"
                aria-pressed={sourceMode === 'github'}
                onClick={() => onChangeSourceMode('github')}
                className="rounded-lg px-2.5 py-1 transition"
                style={{
                  backgroundColor: sourceMode === 'github' ? 'var(--mc-brand)' : 'transparent',
                  color: sourceMode === 'github' ? '#fff' : 'var(--mc-muted)',
                }}
              >
                Series 1–21
              </button>
              <button
                type="button"
                aria-pressed={sourceMode === 'demo'}
                onClick={() => onChangeSourceMode('demo')}
                className="rounded-lg px-2.5 py-1 transition"
                style={{
                  backgroundColor: sourceMode === 'demo' ? 'var(--mc-pop)' : 'transparent',
                  color: sourceMode === 'demo' ? '#fff' : 'var(--mc-muted)',
                }}
              >
                Demo Pack
              </button>
            </div>
          )}
        </div>

        {/* Filter Chips & Search */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1.5">
            {([
              { id: 'all', label: 'All (21)' },
              { id: 'latest', label: 'Latest (17–21)' },
              { id: 'classic', label: 'Classic (1–16)' },
              { id: 'progress', label: 'In Progress' },
            ] as const).map((chip) => {
              const active = libraryFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setLibraryFilter(chip.id)}
                  className="rounded-full border px-3 py-1 text-xs font-bold transition"
                  style={{
                    borderColor: active ? 'var(--mc-brand)' : 'var(--mc-border)',
                    backgroundColor: active ? 'var(--mc-brand)' : 'var(--mc-surface)',
                    color: active ? '#fff' : 'var(--mc-muted)',
                  }}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="relative ml-auto min-w-[160px] flex-1 sm:max-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: 'var(--mc-muted)' }} />
            <input
              type="search"
              aria-label="Search Academic series"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find series (e.g. 21)…"
              className="w-full rounded-full border py-1.5 pl-8 pr-3 text-xs font-semibold"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
            />
          </div>
        </div>

        {/* Series Cards Grid */}
        {filteredBooks.length === 0 ? (
          <div className="mc-card mt-4 rounded-2xl p-8 text-center text-sm" style={{ color: 'var(--mc-muted)' }}>
            No series match this filter yet. Try switching to <strong>All (21)</strong>!
          </div>
        ) : (
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleBooks.map((seriesNum) => {
              const chosenTest = testChoiceByBook[seriesNum] ?? (seriesNum === selectedSeries ? selectedTest : 1);
              const doneRuns = bookProgressMap.get(seriesNum) ?? 0;
              const pct = Math.min(100, Math.round((doneRuns / 16) * 100));
              const isSelectedBook = seriesNum === selectedSeries && sourceMode === 'github';
              return (
                <article
                  key={seriesNum}
                  className="mc-card mc-card-hover flex flex-col gap-3 rounded-2xl p-4"
                  style={{
                    borderColor: isSelectedBook ? 'var(--mc-brand)' : 'var(--mc-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-bold">Academic {seriesNum}</h3>
                    {seriesNum >= 20 ? (
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase"
                        style={{ backgroundColor: 'var(--mc-brass-soft)', color: 'var(--mc-brass)' }}
                      >
                        {seriesNum === 21 ? 'New · Latest' : 'Popular'}
                      </span>
                    ) : (
                      <span className="font-mono-num text-[10px] font-semibold" style={{ color: 'var(--mc-muted)' }}>
                        4 Tests
                      </span>
                    )}
                  </div>

                  {/* Test 1–4 Selector Pills */}
                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={`Tests for Academic ${seriesNum}`}>
                    {[1, 2, 3, 4].map((tNum) => {
                      const active = chosenTest === tNum;
                      return (
                        <button
                          key={tNum}
                          type="button"
                          onClick={() => setTestChoiceByBook((prev) => ({ ...prev, [seriesNum]: tNum }))}
                          className="font-mono-num rounded-lg border py-1 text-[11px] font-bold transition"
                          style={{
                            borderColor: active ? 'var(--mc-pop)' : 'var(--mc-border)',
                            backgroundColor: active ? 'var(--mc-pop-soft)' : 'var(--mc-bg)',
                            color: active ? 'var(--mc-pop)' : 'var(--mc-muted)',
                          }}
                        >
                          T{tNum}
                        </button>
                      );
                    })}
                  </div>

                  {/* 1-Click Skill Launchers */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {([
                      { id: 'listening', label: 'L', bg: 'var(--mc-listening-soft)', color: 'var(--mc-listening)', title: 'Listening' },
                      { id: 'reading', label: 'R', bg: 'var(--mc-reading-soft)', color: 'var(--mc-reading)', title: 'Reading' },
                      { id: 'writing', label: 'W', bg: 'var(--mc-writing-soft)', color: 'var(--mc-writing)', title: 'Writing' },
                      { id: 'speaking', label: 'S', bg: 'var(--mc-speaking-soft)', color: 'var(--mc-speaking)', title: 'Speaking' },
                    ] as const).map((sk) => (
                      <button
                        key={sk.id}
                        type="button"
                        aria-label={`Open Academic ${seriesNum} Test ${chosenTest} ${sk.title}`}
                        title={`Launch ${sk.title} · Test ${chosenTest}`}
                        onClick={() => onLaunchSeriesTest(seriesNum, chosenTest, sk.id)}
                        className="rounded-lg py-1.5 text-xs font-extrabold transition hover:opacity-90"
                        style={{ backgroundColor: sk.bg, color: sk.color }}
                      >
                        {sk.label}
                      </button>
                    ))}
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between font-mono-num text-[10px] font-semibold" style={{ color: 'var(--mc-muted)' }}>
                      <span>{doneRuns > 0 ? `${doneRuns} session(s) done` : 'Ready to start'}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${pct}%`, backgroundColor: 'var(--mc-reading)' }}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {!searchQuery.trim() && filteredBooks.length > 6 && (
          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={() => setShowAllBooks((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border px-5 py-2 text-xs font-bold transition hover:opacity-90"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-brand)' }}
            >
              {showAllBooks ? 'Show fewer series' : `Show all ${filteredBooks.length} Academic series`}
            </button>
          </div>
        )}
      </section>

      <footer className="mt-9 border-t pt-5 text-xs" style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}>
        <p className="font-mono-num font-semibold" style={{ color: 'var(--mc-text)' }}>
          {BUILD_META.buildId}
        </p>
        <p className="mt-1">{BUILD_META.disclaimer}</p>
      </footer>
    </div>
  );
}

function SkillCard({
  delayClass,
  title,
  subtitle,
  badge,
  color,
  soft,
  mastery,
  lastBand,
  attempts,
  icon,
  onClick,
}: {
  delayClass: string;
  title: string;
  subtitle: string;
  badge: string;
  color: string;
  soft: string;
  mastery: number;
  lastBand: number | null;
  attempts: number;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`mc-card mc-card-hover mc-enter ${delayClass} flex h-full flex-col justify-between rounded-2xl p-4 text-left`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-xl"
            style={{ backgroundColor: soft, color }}
          >
            {icon}
          </span>
          <span
            className="font-mono-num rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase"
            style={{ backgroundColor: soft, color }}
          >
            {badge}
          </span>
        </div>
        <h3 className="font-display mt-3 text-lg font-bold">{title}</h3>
        <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--mc-muted)' }}>
          {subtitle}
        </p>
      </div>

      <div className="mt-3.5">
        <div className="flex items-center justify-between font-mono-num text-[11px] font-semibold">
          <span style={{ color: 'var(--mc-muted)' }}>{attempts > 0 ? `${attempts} run(s)` : 'Ready'}</span>
          <span style={{ color }}>{lastBand !== null ? `Band ${lastBand.toFixed(1)}` : `${mastery}%`}</span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
          <div className="h-full rounded-full transition-all duration-500" style={{ width: `${mastery}%`, backgroundColor: color }} />
        </div>
      </div>
    </button>
  );
}
