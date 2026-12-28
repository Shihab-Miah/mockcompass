import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Headphones,
  Layers,
  Mic,
  PenLine,
  PlayCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AUDIO_STORAGE_MODE, BUILD_META, DATA_STORAGE_MODE } from '../config/buildMeta';
import type { LastSessionRecord, PracticeMode } from '../types/ielts';
import type { AppView } from './Header';

interface HomeViewProps {
  onNavigate: (view: AppView) => void;
  vocabCount: number;
  practiceMode: PracticeMode;
  onChangePracticeMode: (mode: PracticeMode) => void;
  lastSession: LastSessionRecord | null;
}

export function HomeView({
  onNavigate,
  vocabCount,
  practiceMode,
  onChangePracticeMode,
  lastSession,
}: HomeViewProps) {
  const [track, setTrack] = useState<'academic' | 'general'>('academic');

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Calm Hero */}
      <section
        className="rounded-2xl border p-6 sm:p-9"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
            style={{ backgroundColor: 'var(--mc-brand-soft)', color: 'var(--mc-brand)' }}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            100% Original Content · Zero Ads Inside Exams
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
            style={{ backgroundColor: 'var(--mc-surface-muted)', color: 'var(--mc-muted)' }}
          >
            Data: {DATA_STORAGE_MODE}
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
            style={{ backgroundColor: 'var(--mc-surface-muted)', color: 'var(--mc-muted)' }}
          >
            Audio: {AUDIO_STORAGE_MODE}
          </span>
        </div>

        <h1 className="font-display mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">
          Calm, accurate IELTS practice built for{' '}
          <span style={{ color: 'var(--mc-brand)' }}>South Asian students</span>.
        </h1>
        <p className="mt-3 max-w-2xl text-sm sm:text-base" style={{ color: 'var(--mc-muted)' }}>
          All 4 IELTS skills with Practice &amp; Simulation Exam modes, dynamic question palettes,
          text-selection highlighting &amp; notes, Bangla / Hindi / Urdu glossary, normalized
          pipe-variant grading, and CD-IELTS accessibility contrast themes.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('listening')}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-95"
            style={{ backgroundColor: 'var(--mc-brand)' }}
          >
            Start Listening
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reading')}
            className="inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-bold transition"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface-muted)' }}
          >
            Open Reading
          </button>

          <div
            className="inline-flex items-center rounded-xl border p-1"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
          >
            {(['practice', 'exam'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={practiceMode === m}
                onClick={() => onChangePracticeMode(m)}
                className="rounded-lg px-3 py-1 text-xs font-bold capitalize"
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
      </section>

      {/* Resume Where You Left Off */}
      {lastSession && (
        <section
          className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
          style={{ backgroundColor: 'var(--mc-brand-soft)', borderColor: 'var(--mc-brand)' }}
        >
          <div className="flex items-center gap-3">
            <PlayCircle className="h-6 w-6 shrink-0" style={{ color: 'var(--mc-brand)' }} />
            <div>
              <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
                Resume Last Practice · {lastSession.mode} Mode
              </p>
              <p className="text-sm font-semibold">
                {lastSession.label} — Part {lastSession.part} ({lastSession.answeredCount}/{lastSession.totalCount})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(lastSession.skill)}
            className="rounded-xl px-4 py-2 text-xs font-bold text-white"
            style={{ backgroundColor: 'var(--mc-brand)' }}
          >
            Resume
          </button>
        </section>
      )}

      {/* Track Tabs */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="IELTS Track"
          className="inline-flex rounded-xl border p-1"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          {[
            { id: 'academic' as const, label: 'Academic' },
            { id: 'general' as const, label: 'General Training' },
          ].map((t) => {
            const active = track === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTrack(t.id)}
                className="rounded-lg px-4 py-1.5 text-xs font-bold transition sm:text-sm"
                style={{
                  backgroundColor: active ? 'var(--mc-brand)' : 'transparent',
                  color: active ? '#fff' : 'var(--mc-muted)',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <span className="text-xs font-medium" style={{ color: 'var(--mc-muted)' }}>
          Build: {BUILD_META.buildId}
        </span>
      </div>

      {/* All 4 Active Skill Cards */}
      <section className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <SkillCard
          title="Listening · Parts 1–2"
          subtitle="Multi-accent MP3 + live sentence highlight, silent break marker, SVG map & multi-select MCQ."
          badge="Audio Synced"
          color="var(--mc-listening)"
          soft="var(--mc-listening-soft)"
          icon={<Headphones className="h-5 w-5" />}
          onClick={() => onNavigate('listening')}
        />
        <SkillCard
          title={track === 'academic' ? 'Reading · 3 Passages' : 'Reading · Dynamic Preview'}
          subtitle="Shifted Q1–6 / Q7–13 / Q14–18 ranges, table/TFNG/YNNG/headings, selection highlight & notes."
          badge="Split Pane"
          color="var(--mc-reading)"
          soft="var(--mc-reading-soft)"
          icon={<BookOpen className="h-5 w-5" />}
          onClick={() => onNavigate('reading')}
        />
        <SkillCard
          title="Writing · Tasks 1 & 2"
          subtitle="20m/40m/60m timer, spellcheck-off default, SVG chart, and Exam-locked Band 8 model samples."
          badge="Autosaved"
          color="var(--mc-writing)"
          soft="var(--mc-writing-soft)"
          icon={<PenLine className="h-5 w-5" />}
          onClick={() => onNavigate('writing')}
        />
        <SkillCard
          title="Speaking · Parts 1–3"
          subtitle="Part 2 cue card (1m prep → 2m speak timer), local MediaRecorder playback & blank-audio guard."
          badge="Interactive"
          color="var(--mc-speaking)"
          soft="var(--mc-speaking-soft)"
          icon={<Mic className="h-5 w-5" />}
          onClick={() => onNavigate('speaking')}
        />
      </section>

      {/* Retention & SEO Tools */}
      <section className="mt-6 grid gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => onNavigate('calculator')}
          className="flex items-start gap-4 rounded-2xl border p-5 text-left transition hover:shadow-md"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--mc-brand-soft)', color: 'var(--mc-brand)' }}
          >
            <Calculator className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold">Official Band Score &amp; CLB Calculator</h2>
            <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--mc-muted)' }}>
              Raw-to-band converters for Academic &amp; General Training, 4-skill rounding rules, and Target Band gap planner.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('vocab')}
          className="flex items-start gap-4 rounded-2xl border p-5 text-left transition hover:shadow-md"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--mc-reading-soft)', color: 'var(--mc-reading)' }}
          >
            <Layers className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold">
              Spaced-Repetition Vocab Notebook ({vocabCount} saved)
            </h2>
            <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--mc-muted)' }}>
              Star words directly inside Reading passages with Bangla / Hindi / Urdu meanings, then review via SM-2 flashcards.
            </p>
          </div>
        </button>
      </section>

      <footer className="mt-10 border-t pt-5 text-xs" style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}>
        <p className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--mc-text)' }}>
          <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--mc-brand)' }} />
          {BUILD_META.appName} v{BUILD_META.version} · {BUILD_META.buildTimestamp}
        </p>
        <p className="mt-1">{BUILD_META.disclaimer}</p>
      </footer>
    </div>
  );
}

function SkillCard({
  title,
  subtitle,
  badge,
  color,
  soft,
  icon,
  onClick,
}: {
  title: string;
  subtitle: string;
  badge: string;
  color: string;
  soft: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-full flex-col justify-between rounded-2xl border p-5 text-left transition hover:shadow-md"
      style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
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
            className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide"
            style={{ backgroundColor: soft, color }}
          >
            {badge}
          </span>
        </div>
        <h3 className="mt-4 text-sm font-bold sm:text-base">{title}</h3>
        <p className="mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
          {subtitle}
        </p>
      </div>
      <div className="mt-4 flex items-center gap-1 text-xs font-bold" style={{ color }}>
        Start Practice
        <ArrowRight className="h-3.5 w-3.5" />
      </div>
    </button>
  );
}
