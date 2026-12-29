import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calculator,
  Flame,
  Headphones,
  Layers,
  Mic,
  PenLine,
  PlayCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AUDIO_STORAGE_MODE, BUILD_META, DATA_STORAGE_MODE } from '../config/buildMeta';
import type { DataSourceMode, LastSessionRecord, PracticeMode } from '../types/ielts';
import { computeDashboardSummary, type AttemptRecord } from '../utils/historyStore';
import type { AppView } from './Header';
import { SeriesSwitcher } from './SeriesSwitcher';

interface HomeViewProps {
  onNavigate: (view: AppView) => void;
  vocabCount: number;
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
  onChangeSeries: (s: number) => void;
  onChangeTest: (t: number) => void;
}

export function HomeView({
  onNavigate,
  vocabCount,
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
  onChangeSeries,
  onChangeTest,
}: HomeViewProps) {
  const [track, setTrack] = useState<'academic' | 'general'>('academic');
  const summary = useMemo(() => computeDashboardSummary(attempts), [attempts]);

  const currentOverall = summary.overallBandEstimate ?? 0;
  const gap = Math.max(0, Number((targetBand - currentOverall).toFixed(1)));
  const ringPct = Math.min(100, Math.round(((currentOverall || 0) / targetBand) * 100));
  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (ringPct / 100) * ringCirc;

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-9">
      {/* Editorial Hero + Target Band Gap Ring */}
      <section className="mc-card mc-enter grid gap-6 rounded-2xl p-6 sm:p-9 lg:grid-cols-[1fr_auto] lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold"
              style={{ backgroundColor: 'var(--mc-brand-soft)', color: 'var(--mc-brand)' }}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Original 4-Skill Pack · Zero Ads
            </span>
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
              style={{ backgroundColor: 'var(--mc-brass-soft)', color: 'var(--mc-brass)' }}
            >
              <Sparkles className="h-3 w-3" />
              Nemotron 3.5 VL AI Examiner
            </span>
          </div>

          <h1 className="font-display mt-4 text-3xl font-bold leading-tight sm:text-5xl">
            Calm precision for your{' '}
            <span style={{ color: 'var(--mc-brand)' }}>target IELTS band</span>.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed sm:text-base" style={{ color: 'var(--mc-muted)' }}>
            Distraction-free preparation crafted for Bangladeshi, Indian, and Pakistani students — combining
            synced Listening transcripts, serif Reading split panes with Bangla/Hindi/Urdu glossaries,
            multimodal Task 1 chart grading, and transcript-based Speaking coaching.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('listening')}
              className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-95"
              style={{ backgroundColor: 'var(--mc-brand)' }}
            >
              Start Full Practice
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('writing')}
              className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface-muted)' }}
            >
              <Sparkles className="h-4 w-4" style={{ color: 'var(--mc-brass)' }} />
              Try AI Writing Examiner
            </button>

            <div
              className="inline-flex items-center rounded-xl border p-0.5"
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
                  {m} Mode
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Target Band SVG Ring */}
        <div
          className="flex flex-col items-center rounded-2xl border p-5 sm:min-w-[210px]"
          style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
        >
          <div className="relative flex h-28 w-28 items-center justify-center">
            <svg width="112" height="112" viewBox="0 0 112 112" className="-rotate-90" aria-hidden="true">
              <circle cx="56" cy="56" r={ringRadius} fill="none" stroke="var(--mc-border)" strokeWidth="8" />
              <circle
                cx="56"
                cy="56"
                r={ringRadius}
                fill="none"
                stroke="var(--mc-brass)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute text-center">
              <span className="font-mono-num block text-2xl font-bold leading-none" style={{ color: 'var(--mc-brand)' }}>
                {summary.overallBandEstimate !== null ? summary.overallBandEstimate.toFixed(1) : '—'}
              </span>
              <span className="font-mono-num text-[10px] font-medium" style={{ color: 'var(--mc-muted)' }}>
                / {targetBand.toFixed(1)}
              </span>
            </div>
          </div>
          <p className="mt-2 text-xs font-bold" style={{ color: 'var(--mc-text)' }}>
            {summary.overallBandEstimate === null ? 'Complete a mock to track' : gap <= 0 ? 'Target reached!' : `+${gap.toFixed(1)} band to target`}
          </p>
          <label className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--mc-muted)' }}>
            Goal:
            <select
              aria-label="Target IELTS band goal"
              value={targetBand}
              onChange={(e) => onChangeTargetBand(Number(e.target.value))}
              className="font-mono-num rounded-md border px-1.5 py-0.5 text-[11px] font-bold"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
            >
              {[6, 6.5, 7, 7.5, 8, 8.5, 9].map((b) => (
                <option key={b} value={b}>{b.toFixed(1)}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Live Series 1–21 Selector & Source Toggle */}
      <section className="mt-4">
        <SeriesSwitcher
          sourceMode={sourceMode}
          onChangeSourceMode={onChangeSourceMode}
          series={selectedSeries}
          test={selectedTest}
          onChangeSeries={onChangeSeries}
          onChangeTest={onChangeTest}
        />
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

      {/* Track Tabs + Build Meta */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="IELTS Track"
          className="inline-flex rounded-xl border p-1"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          {(['academic', 'general'] as const).map((t) => {
            const active = track === t;
            return (
              <button
                key={t}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTrack(t)}
                className="rounded-lg px-4 py-1.5 text-xs font-bold transition sm:text-sm"
                style={{
                  backgroundColor: active ? 'var(--mc-brand)' : 'transparent',
                  color: active ? '#fff' : 'var(--mc-muted)',
                }}
              >
                {t === 'academic' ? 'Academic' : 'General Training'}
              </button>
            );
          })}
        </div>
        <span className="font-mono-num text-[11px]" style={{ color: 'var(--mc-muted)' }}>
          {DATA_STORAGE_MODE} · {AUDIO_STORAGE_MODE}
        </span>
      </div>

      {/* 4 Skill Cards with Live Local Mastery Stats */}
      <section className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SkillCard
          delayClass="mc-stagger-1"
          title="Listening"
          subtitle="Multi-accent MP3, synced transcript, Follow Live, reading break & SVG map."
          badge="Parts 1–2"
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
          title={track === 'academic' ? 'Reading' : 'Reading · GT'}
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
          subtitle="Spellcheck-off CD-IELTS studio, chart zoom & multimodal VL AI rubric grader."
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
          subtitle="Part 2 cue card (1m→2m), live STT + mic pulse & Band 8 AI coaching."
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

      {/* Bottom Asymmetric Row: Streak Widget + AI Examiner Quick Launch */}
      <section className="mt-5 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="mc-card rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
                Daily Streak &amp; Study Goal
              </p>
              <p className="font-display mt-1 flex items-center gap-2 text-2xl font-bold" style={{ color: 'var(--mc-brass)' }}>
                <Flame className="h-5 w-5" />
                {summary.streakDays} {summary.streakDays === 1 ? 'day' : 'days'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('progress')}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold"
              style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-brand)' }}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Progress
            </button>
          </div>
          <p className="font-mono-num mt-2 text-xs" style={{ color: 'var(--mc-muted)' }}>
            {summary.todayMinutes} / 60 min today · {summary.totalAttempts} total attempt(s)
          </p>
          <div className="mt-3 flex items-center gap-1.5">
            {summary.activeDaysLast7.map((active, i) => (
              <span
                key={i}
                className="h-2.5 flex-1 rounded-full"
                style={{
                  backgroundColor: active ? 'var(--mc-brass)' : 'var(--mc-surface-muted)',
                  border: '1px solid var(--mc-border)',
                }}
                title={i === 6 ? 'Today' : `${6 - i} days ago`}
              />
            ))}
          </div>
        </div>

        <div
          className="mc-card flex flex-col justify-between rounded-2xl p-5"
          style={{ backgroundColor: 'var(--mc-brass-soft)', borderColor: 'color-mix(in srgb, var(--mc-brass) 45%, var(--mc-border))' }}
        >
          <div>
            <span
              className="font-mono-num inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
              style={{ backgroundColor: 'var(--mc-surface)', color: 'var(--mc-brass)' }}
            >
              <Sparkles className="h-3 w-3" />
              Multimodal AI Examiner
            </span>
            <h2 className="font-display mt-2 text-xl font-bold">
              Visual Task 1 chart grading &amp; Speaking coaching
            </h2>
            <p className="mt-1 text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--mc-muted)' }}>
              Powered by NVIDIA Nemotron 3.5 Super VL — verifies real chart figures on Task 1,
              grades all 4 official rubric criteria, flags line-by-line fixes, and sends upgrade
              collocations straight to your SM-2 Vocab Notebook.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('writing')}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--mc-brand)' }}
            >
              Evaluate Essay
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('speaking')}
              className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
            >
              Evaluate Speaking
            </button>
          </div>
        </div>
      </section>

      {/* Retention & Utilities Row */}
      <section className="mt-4 grid gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => onNavigate('calculator')}
          className="mc-card mc-card-hover flex items-start gap-4 rounded-2xl p-5 text-left"
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--mc-brand-soft)', color: 'var(--mc-brand)' }}
          >
            <Calculator className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold sm:text-base">Official Band Score &amp; CLB Calculator</h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--mc-muted)' }}>
              Raw-to-band converters for Academic &amp; General Training, .25/.75 rounding, and target gap planner.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('vocab')}
          className="mc-card mc-card-hover flex items-start gap-4 rounded-2xl p-5 text-left"
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--mc-reading-soft)', color: 'var(--mc-reading)' }}
          >
            <Layers className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold sm:text-base">
              SM-2 Vocab Notebook <span className="font-mono-num">({vocabCount})</span>
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--mc-muted)' }}>
              Collect words from Reading passages or AI Examiner reports with Bangla, Hindi, and Urdu meanings.
            </p>
          </div>
        </button>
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
      className={`mc-card mc-card-hover mc-enter ${delayClass} flex h-full flex-col justify-between rounded-2xl p-5 text-left`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl"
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
        <h3 className="font-display mt-4 text-lg font-bold">{title}</h3>
        <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--mc-muted)' }}>
          {subtitle}
        </p>
      </div>

      <div className="mt-4">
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
