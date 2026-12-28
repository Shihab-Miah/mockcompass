import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Headphones,
  Layers,
  Mic,
  PenLine,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AUDIO_STORAGE_MODE, BUILD_META } from '../config/buildMeta';
import type { AppView } from './Header';

interface HomeViewProps {
  onNavigate: (view: AppView) => void;
  vocabCount: number;
}

export function HomeView({ onNavigate, vocabCount }: HomeViewProps) {
  const [track, setTrack] = useState<'academic' | 'general'>('academic');

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      {/* Calm Hero */}
      <section
        className="rounded-2xl border p-6 sm:p-10"
        style={{
          backgroundColor: 'var(--mc-surface)',
          borderColor: 'var(--mc-border)',
        }}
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
            Audio Source: {AUDIO_STORAGE_MODE}
          </span>
        </div>

        <h1 className="font-display mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">
          Calm, accurate IELTS practice built for{' '}
          <span style={{ color: 'var(--mc-brand)' }}>South Asian students</span>.
        </h1>
        <p className="mt-3 max-w-2xl text-sm sm:text-base" style={{ color: 'var(--mc-muted)' }}>
          Practice with Guided Evidence Mode, token-level highlights &amp; Bangla / Hindi / Urdu quick
          glossary, CD-IELTS high-contrast mode, normalized answer checking, and click-to-seek
          multi-accent Listening audio.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate('listening')}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-95"
            style={{ backgroundColor: 'var(--mc-brand)' }}
          >
            Try Listening Demo
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reading')}
            className="inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-bold transition"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface-muted)' }}
          >
            Try Reading Player
          </button>
          <button
            type="button"
            onClick={() => onNavigate('calculator')}
            className="inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-semibold transition"
            style={{ borderColor: 'var(--mc-border)' }}
          >
            <Calculator className="h-4 w-4" />
            Band Calculator
          </button>
        </div>
      </section>

      {/* Track Tabs */}
      <div className="mt-8 flex items-center justify-between gap-4">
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

      {/* Original Sample Test Card */}
      <section className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <SkillCard
          title="Listening · Part 1"
          subtitle="Harbour Marine Centre Enquiry (Multi-accent TTS + Turn Seek)"
          badge="Original Audio"
          color="var(--mc-listening)"
          soft="var(--mc-listening-soft)"
          icon={<Headphones className="h-5 w-5" />}
          onClick={() => onNavigate('listening')}
        />
        <SkillCard
          title={track === 'academic' ? 'Reading · Passage 1' : 'Reading · GT Preview'}
          subtitle="Living Walls Along the Bay of Bengal (Token-GID + Glossary)"
          badge="Split Pane"
          color="var(--mc-reading)"
          soft="var(--mc-reading-soft)"
          icon={<BookOpen className="h-5 w-5" />}
          onClick={() => onNavigate('reading')}
        />
        <SkillCard
          title="Writing · Tasks 1 & 2"
          subtitle="Spellcheck-off CD-IELTS workspace + SVG data chart"
          badge="Draft Autosave"
          color="var(--mc-writing)"
          soft="var(--mc-writing-soft)"
          icon={<PenLine className="h-5 w-5" />}
          onClick={() => onNavigate('writing')}
        />
        <SkillCard
          title="Speaking · Phase 2"
          subtitle="Dual-path Web Speech + MediaRecorder + SSE rubric grading"
          badge="Next Milestone"
          color="var(--mc-speaking)"
          soft="var(--mc-speaking-soft)"
          icon={<Mic className="h-5 w-5" />}
          disabled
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
  disabled,
}: {
  title: string;
  subtitle: string;
  badge: string;
  color: string;
  soft: string;
  icon: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-full flex-col justify-between rounded-2xl border p-5 text-left transition hover:shadow-md disabled:cursor-not-allowed disabled:opacity-75"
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
        {disabled ? 'Planned in Phase 2' : 'Start Practice'}
        {!disabled && <ArrowRight className="h-3.5 w-3.5" />}
      </div>
    </button>
  );
}
