import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronsDown,
  Eraser,
  Flame,
  Headphones,
  Mic,
  PenLine,
  Play,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { BUILD_META } from '../config/buildMeta';
import type { LastSessionRecord, SkillId } from '../types/ielts';
import { computeDashboardSummary, computeTestScoreSummaryMap, type AttemptRecord, type TestScoreSummary } from '../utils/historyStore';
import type { AppView } from './Header';
import { Mascot, type MascotPose } from './Mascot';

interface HomeViewProps {
  onNavigate: (view: AppView) => void;
  onResumeSession?: () => void;
  lastSession: LastSessionRecord | null;
  attempts: AttemptRecord[];
  targetBand: number;
  onChangeTargetBand: (b: number) => void;
  selectedSeries: number;
  selectedTest: number;
  visitedParts: Set<string>;
  visitDays: string[];
  onLaunchSeriesPart: (series: number, test: number, skill: SkillId, part: number) => void;
  onClearTestData?: (series: number, test: number) => void;
  onOpenTestReport?: (testId: string) => void;
}

const ALL_SERIES_DESC = Array.from({ length: 21 }, (_, i) => 21 - i);
const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function MiniFlameSvg({ isToday }: { isToday?: boolean }) {
  return (
    <svg
      className={`mc-mini-flame h-4 w-4 ${isToday ? 'scale-110' : ''}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mc-mini-fire-grad" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#d00000" />
          <stop offset="55%" stopColor="#ff7f11" />
          <stop offset="100%" stopColor="#ffe066" />
        </linearGradient>
      </defs>
      <path
        fill="url(#mc-mini-fire-grad)"
        d="M12 2c.7 3.2 3.3 5 4.8 7.6 1.5 2.6 1.2 6.8-1.6 9.3C13.9 20.1 12.1 21 10.6 21 6.7 21 4 17.8 4 14.1c0-3 1.7-5.6 3.5-7.4-.2 1.8.4 3 1.4 3.5C8.5 6.8 10.1 4.2 12 2z"
      />
      <path
        fill="#fff3b0"
        d="M12.2 11c1.3 1.5 2.2 2.9 1.8 4.6-.3 1.3-1.4 2.2-2.6 2.2-1.5 0-2.4-1.1-2.2-2.6.2-1.4 1.4-2.5 3-4.2z"
      />
    </svg>
  );
}

const BAND_MOTIVATION: Record<string, string> = {
  '6.0': 'Solid foundation — steady daily practice gets you across the line.',
  '6.5': 'University-ready momentum — sharpen T/F/NG and overview clarity.',
  '7.0': 'Strong competitor tier — spelling & Writing cohesion unlock 7.0.',
  '7.5': 'High-achiever zone — turn small grammar slips into crisp accuracy.',
  '8.0': 'Scholarship level — natural phrasing & sharp critical reading win here.',
  '8.5': 'Elite mastery — near-effortless fluency, nuance & zero wasted words.',
  '9.0': 'Expert precision — command every passage, accent & essay rubric.',
};

const SKILL_BUTTON_META: Array<{
  id: SkillId;
  label: string;
  icon: typeof Headphones;
  bg: string;
  color: string;
}> = [
  { id: 'listening', label: 'Listening', icon: Headphones, bg: 'var(--mc-listening-soft)', color: 'var(--mc-listening)' },
  { id: 'reading', label: 'Reading', icon: BookOpen, bg: 'var(--mc-reading-soft)', color: 'var(--mc-reading)' },
  { id: 'writing', label: 'Writing', icon: PenLine, bg: 'var(--mc-writing-soft)', color: 'var(--mc-writing)' },
  { id: 'speaking', label: 'Speaking', icon: Mic, bg: 'var(--mc-speaking-soft)', color: 'var(--mc-speaking)' },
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
  onResumeSession,
  lastSession,
  attempts,
  targetBand,
  onChangeTargetBand,
  selectedSeries,
  selectedTest,
  visitedParts,
  visitDays,
  onLaunchSeriesPart,
  onClearTestData,
  onOpenTestReport,
}: HomeViewProps) {
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'latest' | 'classic'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllBooks, setShowAllBooks] = useState(false);
  const [showScrollHint, setShowScrollHint] = useState(false);
  const [eraseToast, setEraseToast] = useState<string | null>(null);
  const eraseToastTimerRef = useRef<number | null>(null);
  const libraryRef = useRef<HTMLElement>(null);

  useEffect(() => {
    return () => {
      if (eraseToastTimerRef.current) window.clearTimeout(eraseToastTimerRef.current);
    };
  }, []);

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
  const testScoresMap = useMemo(() => computeTestScoreSummaryMap(attempts), [attempts]);

  // O(1) lookup for whether any part of a Test+Skill has been visited
  const visitedSkillKeys = useMemo(() => {
    const set = new Set<string>();
    for (const key of visitedParts) {
      const idx = key.lastIndexOf('-p');
      set.add(idx > 0 ? key.slice(0, idx) : key);
    }
    return set;
  }, [visitedParts]);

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

  // Daily study goal progress bar + Monthly Visit Calendar (Duolingo-style vertical widget)
  const calendarInfo = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const todayDate = now.getDate();
    const todayKey = localDayKey(now);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDow = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0 .. Sunday = 6
    const monthName = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const monthShort = now.toLocaleString('en-US', { month: 'short' });

    const visitedSet = new Set<string>(visitDays);
    for (const att of attempts) visitedSet.add(localDayKey(new Date(att.timestamp)));
    visitedSet.add(todayKey);

    let monthVisitedCount = 0;
    const cells: Array<{ day: number; key: string; visited: boolean; isToday: boolean; isFuture: boolean } | null> = [];
    for (let b = 0; b < firstDow; b++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const k = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const visited = visitedSet.has(k);
      if (visited) monthVisitedCount += 1;
      cells.push({ day: d, key: k, visited, isToday: d === todayDate, isFuture: d > todayDate });
    }

    let streak = 0;
    const cursor = new Date(now);
    if (!visitedSet.has(localDayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    while (visitedSet.has(localDayKey(cursor)) && streak < 365) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }

    const motivation =
      streak >= 14
        ? 'Unstoppable rhythm — Band 8+ habits are locked in!'
        : streak >= 7
          ? 'Full week on fire — your compass points straight to success!'
          : streak >= 2
            ? `${streak} days strong — keep showing up to grow your flame.`
            : 'Welcome back! Even 10 minutes today lights your path forward.';

    return { monthName, monthShort, daysInMonth, monthVisitedCount, streak, totalVisited: visitedSet.size, motivation, cells };
  }, [visitDays, attempts]);

  const dailyGoalPct = Math.min(100, Math.max(calendarInfo.streak > 0 ? 18 : 6, Math.round((summary.todayMinutes / 60) * 100)));
  const currentHour = new Date().getHours();
  const streakMascotPose: MascotPose =
    calendarInfo.streak === 0
      ? 'streak_lost'
      : summary.todayMinutes === 0 && currentHour >= 19
        ? 'streak_sprint'
        : calendarInfo.streak >= 7
          ? 'victory_jump'
          : 'peek_buddy';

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
        !String(s).includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [libraryFilter, searchQuery]);

  const visibleBooks = showAllBooks || searchQuery.trim() ? filteredBooks : filteredBooks.slice(0, 6);

  return (
    <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-6">
      {/* Top Split: Left = Vertical Monthly Streak Widget | Right = Hero + "Test Your Skills" 4 cards (exact top-to-bottom alignment!) */}
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-[296px_1fr] lg:items-stretch">
        {/* Left Column on PC/Laptop (stacks cleanly below on mobile): Vertical Duolingo-Style Streak Calendar */}
        <aside
          aria-label="Daily visit streak and monthly calendar"
          className="mc-card mc-enter order-2 flex flex-col justify-between rounded-2xl p-4 sm:p-6 lg:order-1"
          style={{
            borderColor: 'color-mix(in oklab, var(--mc-brand) 28%, var(--mc-border))',
          }}
        >
          {/* Top: Animated Compass Mascot + Days Visited Headline + Motivation */}
          <div>
            <div className="flex items-center gap-3">
              <Mascot
                pose={streakMascotPose}
                size={72}
                motion="idle"
                hero
                decorative={false}
                label={`MockCompass streak buddy showing ${calendarInfo.streak}-day streak`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-3xl font-extrabold leading-none" style={{ color: '#9a2a00' }}>
                    {calendarInfo.totalVisited}
                  </span>
                  <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: '#b45309' }}>
                    {calendarInfo.totalVisited === 1 ? 'Day Visited' : 'Days Visited'}
                  </span>
                </div>
                <p className="font-mono-num mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold text-white" style={{ background: 'linear-gradient(90deg, #b91c1c, #f97316)' }}>
                  <Flame className="h-3 w-3 shrink-0" strokeWidth={2} aria-hidden="true" />
                  {calendarInfo.streak}-day streak
                </p>
              </div>
            </div>

            <p className="mt-2.5 text-xs font-semibold leading-snug" style={{ color: 'var(--mc-text)' }}>
              {calendarInfo.motivation}
            </p>

            {/* Daily Goal Ember Progress Bar */}
            <div className="mt-3">
              <div className="flex items-center justify-between font-mono-num text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>
                <span>Today&apos;s goal</span>
                <span>{summary.todayMinutes} / 60 min</span>
              </div>
              <div
                className="mt-1 h-2.5 w-full overflow-hidden rounded-full p-0.5"
                style={{ backgroundColor: '#3a1608', boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.35)' }}
              >
                <div className="mc-fire-fill h-full rounded-full transition-all duration-700" style={{ width: `${dailyGoalPct}%` }} />
              </div>
            </div>
          </div>

          {/* Middle: Monthly Calendar Grid (Fire on visited days, normal numbers otherwise) */}
          <div
            className="mt-3.5 rounded-xl border p-2.5"
            style={{ backgroundColor: 'color-mix(in srgb, var(--mc-surface) 88%, transparent)', borderColor: 'var(--mc-border)' }}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-extrabold" style={{ color: 'var(--mc-text)' }}>
                {calendarInfo.monthName}
              </span>
              <span className="font-mono-num text-xs font-bold" style={{ color: 'var(--mc-brand)' }}>
                {calendarInfo.monthVisitedCount}/{calendarInfo.daysInMonth} days
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center font-mono-num text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>
              {DAY_LABELS.map((lbl, idx) => (
                <span key={idx} className="pb-0.5">
                  {lbl}
                </span>
              ))}
            </div>

            <div className="mt-0.5 grid grid-cols-7 gap-1 text-center">
              {calendarInfo.cells.map((cell, idx) => {
                if (!cell) return <span key={`empty-${idx}`} aria-hidden="true" className="h-7" />;
                return (
                  <div
                    key={cell.key}
                    title={`${calendarInfo.monthShort} ${cell.day}${cell.visited ? ' — Visited!' : ''}`}
                    aria-label={`${calendarInfo.monthShort} ${cell.day}${cell.visited ? ', visited' : ''}`}
                    className="font-mono-num flex h-7 items-center justify-center rounded-lg text-xs font-bold transition"
                    style={{
                      backgroundColor: cell.visited
                        ? 'rgba(249, 115, 22, 0.14)'
                        : cell.isToday
                          ? 'var(--mc-surface-muted)'
                          : 'transparent',
                      border: cell.isToday ? '1.5px solid var(--mc-brand)' : '1px solid transparent',
                      color: cell.isFuture ? 'color-mix(in srgb, var(--mc-muted) 48%, transparent)' : 'var(--mc-text)',
                    }}
                  >
                    {cell.visited ? <MiniFlameSvg isToday={cell.isToday} /> : cell.day}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer Micro-Stat */}
          <p className="mt-2.5 text-center font-mono-num text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>
            {summary.totalAttempts} module{summary.totalAttempts === 1 ? '' : 's'} completed · Fire marks every visit
          </p>
        </aside>

        {/* Right Column on PC/Laptop (first on mobile) */}
        <div className="order-1 flex min-w-0 flex-col lg:order-2">
          {/* Compact Sunrise Hero + Integrated Resume Session Pill + Motivating Goal Ring */}
          <section
            className="mc-card mc-enter grid gap-6 rounded-2xl p-4 sm:p-6 xl:grid-cols-[1fr_auto] xl:items-center"
          >
        <div>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold"
            style={{ backgroundColor: 'var(--mc-brand-soft)', color: 'var(--mc-brand)' }}
          >
            <Sparkles className="h-3 w-3" />
            Academic IELTS · Zero Ads
          </span>

          <h1 className="font-display mt-2 text-3xl font-bold leading-tight">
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
                onClick={() => (onResumeSession ? onResumeSession() : onNavigate(lastSession.skill))}
                className="inline-flex max-w-full flex-wrap items-center gap-2.5 rounded-2xl border px-3 py-2 text-left transition hover:opacity-95"
                style={{
                  backgroundColor: 'var(--mc-bg)',
                  borderColor: 'var(--mc-border)',
                  borderLeft: '4px solid var(--mc-brand)',
                }}
              >
                <span
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide text-white"
                  style={{ backgroundColor: 'var(--mc-brand)' }}
                >
                  <Play className="h-3 w-3 fill-current" />
                  Resume Session
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-xs font-extrabold sm:text-sm" style={{ color: 'var(--mc-text)' }}>
                    {formatResumePart(lastSession.skill, lastSession.part)}
                  </span>
                  <span className="font-mono-num block truncate text-xs" style={{ color: 'var(--mc-muted)' }}>
                    {lastSession.label} · {lastSession.mode} ({lastSession.answeredCount}/{lastSession.totalCount})
                  </span>
                </span>
              </button>
            ) : (
              <div
                className="inline-flex flex-wrap items-center gap-3 rounded-2xl border px-3 py-2 text-xs font-semibold"
                style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}
              >
                <Mascot pose="spin_guide" size={64} motion="idle" />
                <div className="flex min-w-0 flex-col gap-1">
                  <span
                    className="inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase text-white"
                    style={{ backgroundColor: 'var(--mc-brand)' }}
                  >
                    <Play className="h-2.5 w-2.5 fill-current" />
                    Ready
                  </span>
                  <span>Open any module or part below to start your first session.</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Compact Motivating Target Goal Ring */}
        <div
          className="flex flex-col items-center rounded-2xl border px-4 py-3.5 xl:w-[228px]"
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
              <span className="font-mono-num block text-sm font-extrabold leading-none" style={{ color: 'var(--mc-brand)' }}>
                {skillCount === 0 ? <Star className="mx-auto h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> : skillCount < 4 ? `${skillCount}/4` : fullBand?.toFixed(1) ?? '—'}
              </span>
              <span className="font-mono-num mt-0.5 block text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
                / {bandKey}
              </span>
            </div>
          </div>
          <p className="mt-2 text-center text-xs font-extrabold" style={{ color: 'var(--mc-text)' }}>
            {goalHeadline}
          </p>
          <p className="mt-0.5 min-h-[30px] text-center text-xs leading-snug" style={{ color: 'var(--mc-muted)' }}>
            {bandSentence}
          </p>
          <label className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
            Goal:
            <select
              aria-label="Target IELTS band goal"
              value={targetBand}
              onChange={(e) => onChangeTargetBand(Number(e.target.value))}
              className="font-mono-num min-h-[40px] rounded-md border px-2.5 py-1 text-xs font-bold"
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

      {/* 4 Core Skill Cards — "Test Your Skills" */}
      <div className="mt-6 flex items-center justify-between gap-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mc-muted)' }}>
          Test Your Skills
        </h2>
        <span className="font-mono-num text-xs" style={{ color: 'var(--mc-muted)' }}>
          Open any module directly
        </span>
      </div>

      <section className="mt-3 grid flex-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
          mascotPose="listening"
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
          mascotPose="reading"
          onClick={() => onNavigate('reading')}
        />
        <SkillCard
          delayClass="mc-stagger-3"
          title="Writing"
          subtitle="Spellcheck-off studio, chart zoom & AI rubric grader."
          badge="2 Tasks"
          color="var(--mc-writing)"
          soft="var(--mc-writing-soft)"
          mastery={summary.bySkill.writing.masteryPct}
          lastBand={summary.bySkill.writing.lastBand}
          attempts={summary.bySkill.writing.attempts}
          icon={<PenLine className="h-5 w-5" />}
          mascotPose="writing"
          onClick={() => onNavigate('writing')}
        />
        <SkillCard
          delayClass="mc-stagger-4"
          title="Speaking"
          subtitle="Part 2 cue card (1m→2m), live STT & Band 8 coaching."
          badge="3 Parts"
          color="var(--mc-speaking)"
          soft="var(--mc-speaking-soft)"
          mastery={summary.bySkill.speaking.masteryPct}
          lastBand={summary.bySkill.speaking.lastBand}
          attempts={summary.bySkill.speaking.attempts}
          icon={<Mic className="h-5 w-5" />}
          mascotPose="speaking"
          onClick={() => onNavigate('speaking')}
        />
      </section>
      </div>
      </div>

      {/* IELTS BOOK Library (2×2 Test 1–4 Grid with 4-Skill Tiles & Visited Highlight) */}
      <section ref={libraryRef} id="mc-series-library" className="mt-8">
        <div>
          <h2 className="font-display text-lg font-bold">IELTS BOOK Library</h2>
          <p className="mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
            All 4 tests visible per book — open Listening, Reading, Writing, or Speaking in one tap.
          </p>
        </div>

        {/* Clean Toolbar: Larger Wider Search Bar + All / Latest / Classic */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="relative w-full min-w-0 flex-1 sm:min-w-[230px]">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--mc-muted)' }}
            />
            <input
              type="search"
              aria-label="Search IELTS BOOK"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search IELTS BOOK (e.g. 21, 18, 1)…"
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
          <div className="mc-card mt-4 flex flex-col items-center gap-2 rounded-2xl p-8 text-center text-sm" style={{ color: 'var(--mc-muted)' }}>
            <Mascot pose="series_library" size={108} motion="hover" />
            <p>
              No IELTS BOOK matched &ldquo;{searchQuery}&rdquo;. Try <strong>21</strong>, <strong>15</strong>, or <strong>1</strong>.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {visibleBooks.map((seriesNum) => (
              <article key={seriesNum} className="mc-card flex flex-col gap-3 rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold">IELTS BOOK {seriesNum}</h3>
                  {seriesNum >= 20 ? (
                    <span
                      className="rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase"
                      style={{ backgroundColor: 'var(--mc-brass-soft)', color: 'var(--mc-brass)' }}
                    >
                      {seriesNum === 21 ? 'New · Latest' : 'Popular'}
                    </span>
                  ) : (
                    <span className="font-mono-num text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
                      4 Tests
                    </span>
                  )}
                </div>

                {/* Jumpinto-inspired 2×2 Test Grid with 5s hover wiggling Eraser */}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {[1, 2, 3, 4].map((tNum) => {
                    const isActiveTest = seriesNum === selectedSeries && tNum === selectedTest;
                    return (
                      <TestBoxCard
                        key={tNum}
                        seriesNum={seriesNum}
                        testNum={tNum}
                        isActiveTest={isActiveTest}
                        visitedSkillKeys={visitedSkillKeys}
                        testSummary={testScoresMap.get(`ac-s${seriesNum}-t${tNum}`)}
                        onLaunchSeriesPart={onLaunchSeriesPart}
                        onOpenTestReport={onOpenTestReport}
                        onErase={() => {
                          onClearTestData?.(seriesNum, tNum);
                          setEraseToast(`Erased saved data for IELTS BOOK ${seriesNum} Test ${tNum}`);
                          if (eraseToastTimerRef.current) window.clearTimeout(eraseToastTimerRef.current);
                          eraseToastTimerRef.current = window.setTimeout(() => setEraseToast(null), 2600);
                        }}
                      />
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
              {showAllBooks ? 'Show fewer books' : `Show all ${filteredBooks.length} IELTS books`}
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

      {eraseToast && (
        <div
          role="status"
          className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] left-1/2 z-50 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full border px-4 py-2 text-center text-xs font-bold shadow-xl md:bottom-5"
          style={{
            backgroundColor: 'var(--mc-surface)',
            borderColor: 'var(--mc-brand)',
            color: 'var(--mc-text)',
          }}
        >
          {eraseToast}
        </div>
      )}

      {/* Frosted-Glass Scroll-Down Hint Arrow (appears after 10s idle near top) */}
      {showScrollHint && (
        <button
          type="button"
          aria-label="Scroll down to view IELTS books"
          onClick={() => {
            setShowScrollHint(false);
            libraryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] left-1/2 z-40 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold shadow-lg backdrop-blur-md transition hover:scale-105 md:bottom-5"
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

function TestBoxCard({
  seriesNum,
  testNum,
  isActiveTest,
  visitedSkillKeys,
  testSummary,
  onLaunchSeriesPart,
  onOpenTestReport,
  onErase,
}: {
  seriesNum: number;
  testNum: number;
  isActiveTest: boolean;
  visitedSkillKeys: Set<string>;
  testSummary?: TestScoreSummary;
  onLaunchSeriesPart: (series: number, test: number, skill: SkillId, part: number) => void;
  onOpenTestReport?: (testId: string) => void;
  onErase: () => void;
}) {
  const [showEraser, setShowEraser] = useState(false);
  const [hoveringEraser, setHoveringEraser] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const hoveringCardRef = useRef(false);
  const hoveringEraserRef = useRef(false);
  const confirmOpenRef = useRef(false);
  const waitTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (waitTimerRef.current !== null) {
      window.clearTimeout(waitTimerRef.current);
      waitTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const scheduleCycle = () => {
    clearTimers();
    waitTimerRef.current = window.setTimeout(() => {
      if (!hoveringCardRef.current) return;
      setShowEraser(true);
      hideTimerRef.current = window.setTimeout(() => {
        if (hoveringEraserRef.current || confirmOpenRef.current) return;
        setShowEraser(false);
        if (hoveringCardRef.current) scheduleCycle();
      }, 5000);
    }, 5000);
  };

  useEffect(() => {
    confirmOpenRef.current = confirmOpen;
  }, [confirmOpen]);

  useEffect(() => () => clearTimers(), []);

  return (
    <div
      onMouseEnter={() => {
        hoveringCardRef.current = true;
        if (!showEraser && waitTimerRef.current === null) scheduleCycle();
      }}
      onMouseLeave={() => {
        hoveringCardRef.current = false;
        hoveringEraserRef.current = false;
        setHoveringEraser(false);
        setShowEraser(false);
        setConfirmOpen(false);
        clearTimers();
      }}
      className="relative rounded-xl border p-2.5"
      style={{
        backgroundColor: 'var(--mc-bg)',
        borderColor: isActiveTest ? 'var(--mc-pop)' : 'var(--mc-border)',
      }}
    >
      <div className="mb-2 flex items-center justify-between gap-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="text-xs font-extrabold whitespace-nowrap" style={{ color: 'var(--mc-text)' }}>
            Test {testNum}
          </span>
          {testSummary && (
            <button
              type="button"
              onClick={() => onOpenTestReport?.(testSummary.testId)}
              className="font-mono-num inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-extrabold whitespace-nowrap transition hover:opacity-85"
              style={{
                borderColor: testSummary.overallBand !== null ? 'var(--mc-brand)' : 'var(--mc-pop)',
                backgroundColor: testSummary.overallBand !== null ? 'var(--mc-brand-soft)' : 'var(--mc-pop-soft)',
                color: testSummary.overallBand !== null ? 'var(--mc-brand)' : 'var(--mc-pop)',
              }}
              title="Open full 4-skill score report"
            >
              {testSummary.overallBand !== null ? `Band ${testSummary.overallBand.toFixed(1)}` : 'Report'}
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {seriesNum >= 20 && testNum === 1 && !showEraser && !testSummary && (
            <span
              className="rounded-full px-2 py-0.5 text-xs font-extrabold uppercase"
              style={{ backgroundColor: 'var(--mc-pop-soft)', color: 'var(--mc-pop)' }}
            >
              Recommended
            </span>
          )}
          {showEraser && (
            <div
              className="relative"
              onMouseEnter={() => {
                hoveringEraserRef.current = true;
                setHoveringEraser(true);
                if (hideTimerRef.current !== null) {
                  window.clearTimeout(hideTimerRef.current);
                  hideTimerRef.current = null;
                }
              }}
              onMouseLeave={() => {
                hoveringEraserRef.current = false;
                setHoveringEraser(false);
                if (!confirmOpenRef.current && hoveringCardRef.current) {
                  hideTimerRef.current = window.setTimeout(() => {
                    if (hoveringEraserRef.current || confirmOpenRef.current) return;
                    setShowEraser(false);
                    if (hoveringCardRef.current) scheduleCycle();
                  }, 5000);
                }
              }}
            >
              <button
                type="button"
                aria-label={`Erase saved data for IELTS BOOK ${seriesNum} Test ${testNum}`}
                onClick={() => setConfirmOpen((v) => !v)}
                className="flex h-6 w-6 items-center justify-center rounded-lg border shadow-sm transition hover:opacity-90"
                style={{
                  borderColor: '#dc2626',
                  backgroundColor: '#fef2f2',
                  color: '#dc2626',
                }}
              >
                <Eraser className="mc-eraser-wiggle h-3.5 w-3.5" />
              </button>
              {hoveringEraser && !confirmOpen && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute -top-8 right-0 z-30 whitespace-nowrap rounded-lg border px-2 py-1 text-xs font-bold shadow-lg"
                  style={{
                    backgroundColor: 'var(--mc-surface)',
                    borderColor: 'var(--mc-border)',
                    color: 'var(--mc-text)',
                  }}
                >
                  Erase saved data for this test
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {confirmOpen ? (
        <div
          className="flex flex-col items-center justify-center gap-1.5 rounded-lg border p-2 text-center"
          style={{ borderColor: '#dc2626', backgroundColor: '#fef2f2', color: '#7f1d1d' }}
        >
          <Mascot pose="copy_guard" size={44} motion="hover" />
          <p className="text-xs font-extrabold">Erase saved data for Test {testNum}?</p>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                onErase();
                setConfirmOpen(false);
                setShowEraser(false);
                clearTimers();
              }}
              className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-extrabold text-white hover:bg-rose-700"
            >
              Erase
            </button>
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="rounded-md border border-rose-300 bg-white px-2.5 py-1 text-xs font-bold text-rose-800 hover:bg-rose-50"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          {SKILL_BUTTON_META.map((sk) => {
            const Icon = sk.icon;
            const visited = visitedSkillKeys.has(`ac-s${seriesNum}-t${testNum}-${sk.id}`);
            const badgeText =
              sk.id === 'listening' && testSummary?.listening
                ? `${testSummary.listening.band.toFixed(1)} · ${testSummary.listening.correct}/${testSummary.listening.total}`
                : sk.id === 'reading' && testSummary?.reading
                  ? `${testSummary.reading.band.toFixed(1)} · ${testSummary.reading.correct}/${testSummary.reading.total}`
                  : sk.id === 'writing' && testSummary?.writing
                    ? `${testSummary.writing.isComplete ? '' : '~'}${testSummary.writing.overallBand.toFixed(1)}`
                    : sk.id === 'speaking' && testSummary?.speaking
                      ? `${testSummary.speaking.isComplete ? '' : '~'}${testSummary.speaking.overallBand.toFixed(1)}`
                      : null;
            return (
              <button
                key={sk.id}
                type="button"
                aria-label={`Open IELTS BOOK ${seriesNum} Test ${testNum} ${sk.label}${badgeText ? ` (${badgeText})` : ''}${visited ? ' (visited)' : ''}`}
                onClick={() => onLaunchSeriesPart(seriesNum, testNum, sk.id, 1)}
                className="flex min-h-[42px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-xs font-bold transition-colors duration-150 hover:opacity-90 sm:min-h-[40px] sm:rounded-lg"
                style={
                  visited
                    ? {
                        backgroundColor: 'var(--mc-visited-bg)',
                        borderColor: 'var(--mc-visited-border)',
                        color: 'var(--mc-visited-ink)',
                      }
                    : {
                        backgroundColor: sk.bg,
                        borderColor: `color-mix(in srgb, ${sk.color} 22%, transparent)`,
                        color: sk.color,
                      }
                }
              >
                <span className="flex items-center justify-center gap-1.5">
                  {visited ? (
                    <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} />
                  ) : (
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="truncate">{sk.label}</span>
                </span>
                {badgeText && (
                  <span
                    className="font-mono-num mt-0.5 truncate text-xs font-extrabold leading-tight"
                    style={{ color: visited ? 'var(--mc-visited-ink)' : sk.color }}
                  >
                    {badgeText}
                  </span>
                )}
              </button>
            );
          })}
        </div>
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
  mascotPose,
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
  mascotPose: MascotPose;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group mc-card mc-card-hover mc-enter ${delayClass} flex h-full flex-col justify-between rounded-2xl p-4 text-left`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mascot pose={mascotPose} size={48} halo="#1CB0F6" motion="hover" />
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: soft, color }}
            >
              {icon}
            </span>
          </div>
          <span
            className="font-mono-num shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold uppercase"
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
        <div className="flex items-center justify-between font-mono-num text-xs font-semibold">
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
