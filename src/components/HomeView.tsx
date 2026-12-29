import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronsDown,
  Headphones,
  Mic,
  PenLine,
  Play,
  Search,
  Sparkles,
} from 'lucide-react';
import { BUILD_META } from '../config/buildMeta';
import type { LastSessionRecord, SkillId } from '../types/ielts';
import { computeDashboardSummary, type AttemptRecord } from '../utils/historyStore';
import type { AppView } from './Header';

interface HomeViewProps {
  onNavigate: (view: AppView) => void;
  lastSession: LastSessionRecord | null;
  attempts: AttemptRecord[];
  targetBand: number;
  onChangeTargetBand: (b: number) => void;
  selectedSeries: number;
  selectedTest: number;
  visitedParts: Set<string>;
  onLaunchSeriesPart: (series: number, test: number, skill: SkillId, part: number) => void;
}

const ALL_SERIES_DESC = Array.from({ length: 21 }, (_, i) => 21 - i);
const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const BAND_MOTIVATION: Record<string, string> = {
  '6.0': 'Solid foundation — steady daily practice gets you across the line.',
  '6.5': 'University-ready momentum — sharpen T/F/NG and overview clarity.',
  '7.0': 'Strong competitor tier — spelling & Writing cohesion unlock 7.0.',
  '7.5': 'High-achiever zone — turn small grammar slips into crisp accuracy.',
  '8.0': 'Scholarship level — natural phrasing & sharp critical reading win here.',
  '8.5': 'Elite mastery — near-effortless fluency, nuance & zero wasted words.',
  '9.0': 'Expert precision — command every passage, accent & essay rubric.',
};

const SKILL_PART_META: Array<{
  id: SkillId;
  label: string;
  partPrefix: 'P' | 'T';
  parts: number[];
  bg: string;
  color: string;
}> = [
  { id: 'listening', label: 'Listening', partPrefix: 'P', parts: [1, 2, 3, 4], bg: 'var(--mc-listening-soft)', color: 'var(--mc-listening)' },
  { id: 'reading', label: 'Reading', partPrefix: 'P', parts: [1, 2, 3], bg: 'var(--mc-reading-soft)', color: 'var(--mc-reading)' },
  { id: 'writing', label: 'Writing', partPrefix: 'T', parts: [1, 2], bg: 'var(--mc-writing-soft)', color: 'var(--mc-writing)' },
  { id: 'speaking', label: 'Speaking', partPrefix: 'P', parts: [1, 2, 3], bg: 'var(--mc-speaking-soft)', color: 'var(--mc-speaking)' },
];

export function makeVisitedKey(series: number, test: number, skill: SkillId, part: number): string {
  return `ac-s${series}-t${test}-${skill}-p${part}`;
}

function formatResumePart(skill: SkillId, part: number): string {
  const title = skill.charAt(0).toUpperCase() + skill.slice(1);
  return skill === 'writing' ? `${title} · Task ${part}` : `${title} · Part ${part}`;
}

export function HomeView({
  onNavigate,
  lastSession,
  attempts,
  targetBand,
  onChangeTargetBand,
  selectedSeries,
  selectedTest,
  visitedParts,
  onLaunchSeriesPart,
}: HomeViewProps) {
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'latest' | 'classic'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllBooks, setShowAllBooks] = useState(false);
  const [showScrollHint, setShowScrollHint] = useState(false);
  const libraryRef = useRef<HTMLElement>(null);

  // Show frosted-glass scroll-down arrow after 10s of inactivity near the top of Home
  useEffect(() => {
    let idleTimer: number | null = null;
    const arm = () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      setShowScrollHint(false);
      if (window.scrollY > 180) return;
      idleTimer = window.setTimeout(() => {
        const hasMoreBelow = document.documentElement.scrollHeight > window.innerHeight + 120;
        if (hasMoreBelow && window.scrollY <= 180) {
          setShowScrollHint(true);
        }
      }, 10_000);
    };

    const onActivity = () => arm();
    arm();
    window.addEventListener('scroll', onActivity, { passive: true });
    window.addEventListener('mousemove', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity, { passive: true });
    window.addEventListener('touchstart', onActivity, { passive: true });
    return () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      window.removeEventListener('scroll', onActivity);
      window.removeEventListener('mousemove', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('touchstart', onActivity);
    };
  }, []);

  const summary = useMemo(() => computeDashboardSummary(attempts), [attempts]);

  // Goal Ring: unique sentence per selected band + honest progress without fake "+3.0" deficit
  const skillsWithAttempts = (['listening', 'reading', 'writing', 'speaking'] as SkillId[]).filter(
    (s) => summary.bySkill[s].attempts > 0
  );
  const skillCount = skillsWithAttempts.length;
  const fullBand = skillCount === 4 ? summary.overallBandEstimate : null;
  const ringRadius = 32;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringPct =
    skillCount === 0
      ? 14
      : skillCount < 4
        ? Math.round((skillCount / 4) * 100)
        : Math.min(100, Math.round(((fullBand ?? 0) / targetBand) * 100));
  const ringOffset = ringCirc - (ringPct / 100) * ringCirc;

  const bandKey = targetBand.toFixed(1);
  const bandSentence = BAND_MOTIVATION[bandKey] ?? `Stay steady — your Band ${bandKey} goal is within reach.`;
  const goalHeadline =
    skillCount === 0
      ? `Target: Band ${bandKey}`
      : skillCount < 4
        ? `${skillCount}/4 skills · Band ${bandKey}`
        : fullBand !== null && fullBand >= targetBand
          ? `Band ${bandKey} unlocked!`
          : `${ringPct}% toward Band ${bandKey}`;

  // Daily study goal progress bar for the animated Fire Streak card
  const dailyGoalPct = Math.min(100, Math.max(summary.streakDays > 0 ? 18 : 6, Math.round((summary.todayMinutes / 60) * 100)));

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ALL_SERIES_DESC.filter((s) => {
      if (libraryFilter === 'latest' && s < 17) return false;
      if (libraryFilter === 'classic' && s >= 17) return false;
      if (q && !`academic ${s}`.includes(q) && !`ielts ${s}`.includes(q) && !String(s).includes(q)) return false;
      return true;
    });
  }, [libraryFilter, searchQuery]);

  const visibleBooks = showAllBooks || searchQuery.trim() ? filteredBooks : filteredBooks.slice(0, 6);

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
      {/* Compact Sunrise Hero + Integrated Resume Session Pill + Motivating Goal Ring */}
      <section
        className="mc-card mc-enter grid gap-4 rounded-2xl p-4 sm:p-6 lg:grid-cols-[1fr_auto] lg:items-center"
        style={{
          backgroundImage:
            'radial-gradient(circle at 88% 15%, color-mix(in srgb, var(--mc-reward) 16%, transparent), transparent 52%), radial-gradient(circle at 12% 10%, color-mix(in srgb, var(--mc-brand) 11%, transparent), transparent 48%)',
        }}
      >
        <div>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
            style={{ backgroundColor: 'var(--mc-brand-soft)', color: 'var(--mc-brand)' }}
          >
            <Sparkles className="h-3 w-3" />
            Academic IELTS · Zero Ads
          </span>

          <h1 className="font-display mt-2.5 text-2xl font-bold leading-tight sm:text-4xl">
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
          <p className="mt-1.5 max-w-xl text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--mc-muted)' }}>
            Synced Listening audio, serif Reading split panes with BN/HI/UR glossaries, Writing feedback, and Speaking coaching.
          </p>

          {/* Integrated Compact Resume Session Pill */}
          <div className="mt-3.5">
            {lastSession ? (
              <button
                type="button"
                onClick={() => onNavigate(lastSession.skill)}
                className="inline-flex max-w-full flex-wrap items-center gap-2.5 rounded-2xl border px-3 py-2 text-left transition hover:opacity-95"
                style={{
                  backgroundColor: 'var(--mc-bg)',
                  borderColor: 'var(--mc-border)',
                  borderLeft: '4px solid var(--mc-brand)',
                }}
              >
                <span
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white"
                  style={{ backgroundColor: 'var(--mc-brand)' }}
                >
                  <Play className="h-3 w-3 fill-current" />
                  Resume Session
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-xs font-extrabold sm:text-sm" style={{ color: 'var(--mc-text)' }}>
                    {formatResumePart(lastSession.skill, lastSession.part)}
                  </span>
                  <span className="font-mono-num block truncate text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                    {lastSession.label} · {lastSession.mode} ({lastSession.answeredCount}/{lastSession.totalCount})
                  </span>
                </span>
              </button>
            ) : (
              <div
                className="inline-flex flex-wrap items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold"
                style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}
              >
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-white"
                  style={{ backgroundColor: 'var(--mc-brand)' }}
                >
                  <Play className="h-2.5 w-2.5 fill-current" />
                  Ready
                </span>
                <span>Open any module or part below to start your first session.</span>
              </div>
            )}
          </div>
        </div>

        {/* Compact Motivating Target Goal Ring */}
        <div
          className="flex flex-col items-center rounded-2xl border px-4 py-3.5 sm:w-[238px]"
          style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
        >
          <div className="relative flex h-[76px] w-[76px] items-center justify-center">
            <svg width="76" height="76" viewBox="0 0 76 76" className="-rotate-90" aria-hidden="true">
              <circle cx="38" cy="38" r={ringRadius} fill="none" stroke="var(--mc-surface-muted)" strokeWidth="7" />
              <circle
                cx="38"
                cy="38"
                r={ringRadius}
                fill="none"
                stroke={skillCount === 4 ? 'var(--mc-reading)' : 'var(--mc-brand)'}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute text-center">
              <span className="font-mono-num block text-base font-extrabold leading-none" style={{ color: 'var(--mc-brand)' }}>
                {skillCount === 0 ? '★' : skillCount < 4 ? `${skillCount}/4` : fullBand?.toFixed(1) ?? '—'}
              </span>
              <span className="font-mono-num mt-0.5 block text-[9px] font-semibold" style={{ color: 'var(--mc-muted)' }}>
                / {bandKey}
              </span>
            </div>
          </div>
          <p className="mt-2 text-center text-xs font-extrabold" style={{ color: 'var(--mc-text)' }}>
            {goalHeadline}
          </p>
          <p className="mt-0.5 min-h-[30px] text-center text-[11px] leading-snug" style={{ color: 'var(--mc-muted)' }}>
            {bandSentence}
          </p>
          <label className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--mc-muted)' }}>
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

      {/* 4 Core Academic IELTS Skill Cards */}
      <div className="mt-6 flex items-center justify-between gap-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mc-muted)' }}>
          Academic IELTS Skills
        </h2>
        <span className="font-mono-num text-[11px]" style={{ color: 'var(--mc-muted)' }}>
          Open any module directly
        </span>
      </div>

      <section className="mt-2.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SkillCard
          delayClass="mc-stagger-1"
          title="Listening"
          subtitle="Multi-accent MP3, synced transcript & HD map diagrams."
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
          subtitle="Serif split pane, S–XL text & BN/HI/UR glossary."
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
          subtitle="Spellcheck-off studio, chart zoom & AI rubric grader."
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
          subtitle="Part 2 cue card (1m→2m), live STT & Band 8 coaching."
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
        className="mc-card mt-4 flex flex-wrap items-center gap-4 rounded-2xl p-4 sm:flex-nowrap"
        style={{
          backgroundImage: 'linear-gradient(120deg, var(--mc-surface-muted), var(--mc-surface) 58%, var(--mc-brass-soft))',
          borderColor: 'color-mix(in srgb, var(--mc-brand) 30%, var(--mc-border))',
        }}
      >
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-md"
          style={{ background: 'linear-gradient(145deg, #4a1200, #8a2400)' }}
          aria-hidden="true"
        >
          <svg className="mc-flame-svg h-6 w-6" viewBox="0 0 24 24">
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
            <p className="font-display text-base font-extrabold sm:text-lg" style={{ color: '#8a2400' }}>
              {summary.streakDays > 0 ? `${summary.streakDays}-Day Fire Streak!` : 'Light Your Day-1 Streak!'}
            </p>
            <span className="font-mono-num text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>
              {summary.todayMinutes} / 60 min today · {summary.totalAttempts} completed
            </span>
          </div>

          <div
            className="mt-2 h-3 w-full overflow-hidden rounded-full p-0.5"
            style={{ backgroundColor: '#3a1608', boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.35)' }}
          >
            <div className="mc-fire-fill h-full rounded-full transition-all duration-700" style={{ width: `${dailyGoalPct}%` }} />
          </div>

          <div className="mt-1.5 flex items-center justify-between font-mono-num text-[10px] font-bold">
            {summary.activeDaysLast7.map((hit, idx) => (
              <span key={idx} style={{ color: hit ? 'var(--mc-brand)' : 'var(--mc-muted)' }}>
                {DAY_LABELS[idx]} {hit ? '✓' : '·'}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Academic IELTS Series Library (2×2 Test 1–4 Grid with Part Tiles & Visited Highlight) */}
      <section ref={libraryRef} id="mc-series-library" className="mt-7">
        <div>
          <h2 className="font-display text-2xl font-bold">Academic IELTS Series Library</h2>
          <p className="text-xs" style={{ color: 'var(--mc-muted)' }}>
            All 4 tests visible per book — tap any Listening, Reading, Writing, or Speaking part to jump straight in.
          </p>
        </div>

        {/* Clean Toolbar: Larger Wider Search Bar + All / Latest / Classic */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[230px] flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--mc-muted)' }}
            />
            <input
              type="search"
              aria-label="Search Academic IELTS series"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Academic IELTS series (e.g. 21, 18, 1)…"
              className="h-11 w-full rounded-full border pl-10 pr-4 text-sm font-semibold shadow-sm outline-none transition focus:ring-2"
              style={{
                borderColor: 'var(--mc-border)',
                backgroundColor: 'var(--mc-surface)',
                color: 'var(--mc-text)',
              }}
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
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
                  className="h-10 rounded-full border px-3.5 text-xs font-bold transition"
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
        </div>

        {/* Series Cards: 2×2 Test Grid (Test 1 | Test 2 / Test 3 | Test 4) with 4-Skill Part Tiles inside */}
        {filteredBooks.length === 0 ? (
          <div className="mc-card mt-4 rounded-2xl p-8 text-center text-sm" style={{ color: 'var(--mc-muted)' }}>
            No Academic series matched &ldquo;{searchQuery}&rdquo;. Try <strong>21</strong>, <strong>15</strong>, or <strong>1</strong>.
          </div>
        ) : (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {visibleBooks.map((seriesNum) => (
              <article key={seriesNum} className="mc-card flex flex-col gap-3 rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-xl font-bold">Academic {seriesNum}</h3>
                  {seriesNum >= 20 ? (
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase"
                      style={{ backgroundColor: 'var(--mc-brass-soft)', color: 'var(--mc-brass)' }}
                    >
                      {seriesNum === 21 ? 'New · Latest' : 'Popular'}
                    </span>
                  ) : (
                    <span className="font-mono-num text-[11px] font-semibold" style={{ color: 'var(--mc-muted)' }}>
                      4 Tests
                    </span>
                  )}
                </div>

                {/* Jumpinto-inspired 2×2 Test Grid (Test 1 | Test 2 over Test 3 | Test 4) with Part Tiles */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {[1, 2, 3, 4].map((tNum) => {
                    const isActiveTest = seriesNum === selectedSeries && tNum === selectedTest;
                    return (
                      <div
                        key={tNum}
                        className="rounded-xl border p-2.5"
                        style={{
                          backgroundColor: 'var(--mc-bg)',
                          borderColor: isActiveTest ? 'var(--mc-pop)' : 'var(--mc-border)',
                        }}
                      >
                        <div className="mb-2 flex items-center justify-between gap-1">
                          <span className="text-xs font-extrabold" style={{ color: 'var(--mc-text)' }}>
                            Test {tNum}
                          </span>
                          {seriesNum >= 20 && tNum === 1 && (
                            <span
                              className="rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase"
                              style={{ backgroundColor: 'var(--mc-pop-soft)', color: 'var(--mc-pop)' }}
                            >
                              Recommended
                            </span>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          {SKILL_PART_META.map((sk) => (
                            <div key={sk.id} className="flex items-center gap-1.5">
                              <span
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-extrabold"
                                style={{ backgroundColor: sk.bg, color: sk.color }}
                                title={sk.label}
                              >
                                {sk.label[0]}
                              </span>
                              <div className="flex flex-wrap gap-1">
                                {sk.parts.map((pNum) => {
                                  const visited = visitedParts.has(makeVisitedKey(seriesNum, tNum, sk.id, pNum));
                                  return (
                                    <button
                                      key={pNum}
                                      type="button"
                                      aria-label={`Open Academic ${seriesNum} Test ${tNum} ${sk.label} ${sk.partPrefix === 'T' ? 'Task' : 'Part'} ${pNum}${visited ? ' (visited)' : ''}`}
                                      onClick={() => onLaunchSeriesPart(seriesNum, tNum, sk.id, pNum)}
                                      className="font-mono-num inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition hover:scale-[1.05]"
                                      style={
                                        visited
                                          ? {
                                              backgroundColor: 'var(--mc-visited-bg)',
                                              borderColor: 'var(--mc-visited-border)',
                                              color: 'var(--mc-visited-ink)',
                                            }
                                          : {
                                              backgroundColor: 'var(--mc-surface)',
                                              borderColor: 'var(--mc-border)',
                                              color: 'var(--mc-text)',
                                            }
                                      }
                                    >
                                      {visited && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                                      {sk.partPrefix}
                                      {pNum}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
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
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-brand)' }}
            >
              {showAllBooks ? 'Show fewer series' : `Show all ${filteredBooks.length} Academic series`}
            </button>
          </div>
        )}
      </section>

      <footer className="mt-8 border-t pt-4 text-xs" style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}>
        <p className="font-mono-num font-semibold" style={{ color: 'var(--mc-text)' }}>
          {BUILD_META.buildId}
        </p>
        <p className="mt-1">{BUILD_META.disclaimer}</p>
      </footer>

      {/* Frosted-Glass Scroll-Down Hint Arrow (appears after 10s idle near top) */}
      {showScrollHint && (
        <button
          type="button"
          aria-label="Scroll down to view Academic IELTS series"
          onClick={() => {
            setShowScrollHint(false);
            libraryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="fixed bottom-16 left-1/2 z-40 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold shadow-lg backdrop-blur-md transition hover:scale-105 md:bottom-5"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--mc-surface) 74%, transparent)',
            borderColor: 'color-mix(in srgb, var(--mc-border) 85%, white)',
            color: 'var(--mc-brand)',
          }}
        >
          <ChevronsDown className="mc-scroll-hint-arrow h-4 w-4" />
          <span>More below</span>
        </button>
      )}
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
