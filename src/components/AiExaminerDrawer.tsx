import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Mic,
  RefreshCw,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type {
  SpeakingEvaluationResult,
  SuggestedVocabItem,
  WritingEvaluationResult,
} from '../utils/aiParser';

interface AiExaminerDrawerProps {
  open: boolean;
  loading: boolean;
  error: { code: string; message: string } | null;
  result: WritingEvaluationResult | SpeakingEvaluationResult | null;
  sourceLabel: string;
  starredWords: Set<string>;
  onClose: () => void;
  onRetry: () => void;
  onStarVocab: (item: SuggestedVocabItem, sourceLabel: string) => void;
  onPracticeFollowUp?: (question: string) => void;
}

export function AiExaminerDrawer({
  open,
  loading,
  error,
  result,
  sourceLabel,
  starredWords,
  onClose,
  onRetry,
  onStarVocab,
  onPracticeFollowUp,
}: AiExaminerDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="AI Examiner Report"
        className="mc-drawer flex h-full w-full max-w-xl flex-col border-l shadow-2xl"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        {/* Drawer Header */}
        <div
          className="flex items-center justify-between gap-2 border-b px-5 py-4"
          style={{ borderColor: 'var(--mc-border)' }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ backgroundColor: 'var(--mc-brass-soft)', color: 'var(--mc-brass)' }}
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold leading-tight">AI Examiner Report</h2>
              <p className="font-mono-num text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                {result?.meta?.model
                  ? `${result.meta.model} · ${(result.meta.latencyMs / 1000).toFixed(1)}s`
                  : sourceLabel}
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close AI Examiner report"
            className="rounded-lg border p-1.5"
            style={{ borderColor: 'var(--mc-border)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {loading && (
            <div className="space-y-4" aria-live="polite" aria-busy="true">
              <div className="rounded-xl border p-4" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}>
                <p className="text-sm font-bold" style={{ color: 'var(--mc-brand)' }}>
                  Grading strictly against official IELTS descriptors…
                </p>
                <p className="mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
                  Analyzing task response, coherence, lexical precision, and grammar with Nemotron 3.5 Super VL. This typically takes 8–35 seconds.
                </p>
              </div>
              <div className="mc-skeleton h-20 rounded-xl" />
              <div className="grid grid-cols-2 gap-3">
                <div className="mc-skeleton h-16 rounded-xl" />
                <div className="mc-skeleton h-16 rounded-xl" />
                <div className="mc-skeleton h-16 rounded-xl" />
                <div className="mc-skeleton h-16 rounded-xl" />
              </div>
              <div className="mc-skeleton h-28 rounded-xl" />
            </div>
          )}

          {!loading && error && (
            <div
              className="rounded-2xl border p-5"
              style={{ borderColor: '#dc2626', backgroundColor: 'rgba(220,38,38,0.06)' }}
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div>
                  <h3 className="text-sm font-bold text-rose-700 dark:text-rose-400">
                    {error.code === 'AI_KEY_MISSING' ? 'Server AI Key Not Configured' : 'Evaluation Interrupted'}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--mc-text)' }}>
                    {error.message}
                  </p>
                  <button
                    type="button"
                    onClick={onRetry}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold"
                    style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Try Again
                  </button>
                </div>
              </div>
            </div>
          )}

          {!loading && !error && result && result.skill === 'writing' && (
            <WritingReportBody
              data={result}
              sourceLabel={sourceLabel}
              starredWords={starredWords}
              onStarVocab={onStarVocab}
            />
          )}

          {!loading && !error && result && result.skill === 'speaking' && (
            <SpeakingReportBody
              data={result}
              sourceLabel={sourceLabel}
              starredWords={starredWords}
              onStarVocab={onStarVocab}
              onPracticeFollowUp={onPracticeFollowUp}
            />
          )}
        </div>
      </aside>
    </div>
  );
}

function CriterionBar({ label, band, feedback, evidence, delayMs }: { label: string; band: number; feedback: string; evidence?: string[]; delayMs: number }) {
  const pct = Math.min(100, Math.round((band / 9) * 100));
  const color = band >= 7.5 ? '#1b6e4a' : band >= 6 ? '#0f4c5c' : '#b45309';

  return (
    <div
      className="mc-enter rounded-xl border p-3.5"
      style={{
        backgroundColor: 'var(--mc-bg)',
        borderColor: 'var(--mc-border)',
        animationDelay: `${delayMs}ms`,
      }}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-bold">
        <span>{label}</span>
        <span className="font-mono-num text-sm font-extrabold" style={{ color }}>
          {band.toFixed(1)}
        </span>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-black/10">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
      <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--mc-muted)' }}>
        {feedback}
      </p>
      {evidence && evidence.length > 0 && (
        <ul className="mt-2 space-y-1 text-[11px] italic" style={{ color: 'var(--mc-text)' }}>
          {evidence.map((ev, i) => (
            <li key={i} className="rounded border-l-2 pl-2" style={{ borderColor: color }}>
              &ldquo;{ev}&rdquo;
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function VocabStarChips({
  items,
  sourceLabel,
  starredWords,
  onStarVocab,
}: {
  items: SuggestedVocabItem[];
  sourceLabel: string;
  starredWords: Set<string>;
  onStarVocab: (item: SuggestedVocabItem, sourceLabel: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section>
      <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brass)' }}>
        Upgrade Vocabulary (Star to SM-2 Deck)
      </h3>
      <div className="space-y-2">
        {items.map((v) => {
          const isStarred = starredWords.has(v.word.toLowerCase());
          return (
            <div
              key={v.word}
              className="flex items-start justify-between gap-3 rounded-xl border p-3 text-xs"
              style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
            >
              <div>
                <p className="font-bold">{v.word}</p>
                <p className="mt-0.5" style={{ color: 'var(--mc-muted)' }}>{v.meaning}</p>
                {v.example && <p className="mt-1 italic">&ldquo;{v.example}&rdquo;</p>}
              </div>
              <button
                type="button"
                onClick={() => onStarVocab(v, sourceLabel)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold"
                style={{
                  borderColor: isStarred ? 'var(--mc-brass)' : 'var(--mc-border)',
                  backgroundColor: isStarred ? 'var(--mc-brass-soft)' : 'var(--mc-surface)',
                  color: isStarred ? 'var(--mc-brass)' : 'var(--mc-text)',
                }}
              >
                <Star className="h-3 w-3" fill={isStarred ? 'currentColor' : 'none'} />
                {isStarred ? 'Starred' : 'Star'}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function WritingReportBody({
  data,
  sourceLabel,
  starredWords,
  onStarVocab,
}: {
  data: WritingEvaluationResult;
  sourceLabel: string;
  starredWords: Set<string>;
  onStarVocab: (item: SuggestedVocabItem, sourceLabel: string) => void;
}) {
  return (
    <div className="space-y-5">
      {/* Overall Band Banner */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--mc-brand-soft)', borderColor: 'var(--mc-brand)' }}
      >
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
            Estimated Overall Writing Band
          </p>
          <p className="font-display text-4xl font-bold" style={{ color: 'var(--mc-brand)' }}>
            Band {data.overall_band.toFixed(1)}
          </p>
          {data.meta?.usedImage ? (
            <span className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: 'var(--mc-surface)', color: 'var(--mc-reading)' }}>
              <CheckCircle2 className="h-3 w-3" />
              Visual chart verified by VL examiner
            </span>
          ) : data.meta && (data.meta.imageRequested || data.meta.usedFallback || /task\s*1/i.test(sourceLabel)) ? (
            <span
              title={
                data.meta.fallbackReason ??
                `Chart image was not read (${data.meta.model}). Evaluate visual numbers carefully.`
              }
              className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200"
            >
              <AlertTriangle className="h-3 w-3 shrink-0" />
              Text-only fallback · Chart not read ({data.meta.model.split('/').pop()})
            </span>
          ) : null}
        </div>
        {data.word_count_penalty_note && (
          <p className="max-w-xs rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] font-medium text-amber-800 dark:text-amber-200">
            {data.word_count_penalty_note}
          </p>
        )}
      </div>

      {/* 4 Official Criteria */}
      <div className="grid gap-3 sm:grid-cols-2">
        <CriterionBar
          label="Task Achievement / Response"
          band={data.criteria.task_achievement_or_response.band}
          feedback={data.criteria.task_achievement_or_response.feedback}
          evidence={data.criteria.task_achievement_or_response.evidence}
          delayMs={40}
        />
        <CriterionBar
          label="Coherence & Cohesion"
          band={data.criteria.coherence_and_cohesion.band}
          feedback={data.criteria.coherence_and_cohesion.feedback}
          evidence={data.criteria.coherence_and_cohesion.evidence}
          delayMs={100}
        />
        <CriterionBar
          label="Lexical Resource"
          band={data.criteria.lexical_resource.band}
          feedback={data.criteria.lexical_resource.feedback}
          evidence={data.criteria.lexical_resource.evidence}
          delayMs={160}
        />
        <CriterionBar
          label="Grammatical Range & Accuracy"
          band={data.criteria.grammatical_range_and_accuracy.band}
          feedback={data.criteria.grammatical_range_and_accuracy.feedback}
          evidence={data.criteria.grammatical_range_and_accuracy.evidence}
          delayMs={220}
        />
      </div>

      {/* Strengths & Priorities */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border p-3.5 text-xs" style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}>
          <h3 className="mb-2 font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-reading)' }}>
            Top Strengths
          </h3>
          <ul className="space-y-1.5 pl-4 list-disc">
            {data.top_strengths.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
        <div className="rounded-xl border p-3.5 text-xs" style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}>
          <h3 className="mb-2 font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-writing)' }}>
            Priority Improvements
          </h3>
          <ul className="space-y-1.5 pl-4 list-disc">
            {data.priority_improvements.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      </div>

      {/* Line-by-Line Corrections */}
      {data.line_by_line_corrections.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
            Line-by-Line Revisions
          </h3>
          <div className="space-y-2.5">
            {data.line_by_line_corrections.map((c, i) => (
              <div key={i} className="rounded-xl border p-3 text-xs" style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}>
                <span className="mb-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase" style={{ backgroundColor: 'var(--mc-surface-muted)', color: 'var(--mc-brand)' }}>
                  {c.category}
                </span>
                <p className="line-through opacity-70">{c.original}</p>
                <p className="mt-1 flex items-start gap-1.5 font-semibold" style={{ color: 'var(--mc-reading)' }}>
                  <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{c.improved}</span>
                </p>
                <p className="mt-1" style={{ color: 'var(--mc-muted)' }}>{c.reason}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Upgraded Paragraph Example */}
      {data.upgraded_paragraph_example && (
        <section className="rounded-xl border p-4" style={{ backgroundColor: 'var(--mc-reading-soft)', borderColor: 'var(--mc-reading)' }}>
          <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-reading)' }}>
            Upgraded Paragraph (+1.0 to +1.5 Band Rewrite)
          </h3>
          <p className="mt-2 font-reading-serif text-sm leading-relaxed">
            {data.upgraded_paragraph_example}
          </p>
        </section>
      )}

      <VocabStarChips
        items={data.suggested_vocab_to_star}
        sourceLabel={sourceLabel}
        starredWords={starredWords}
        onStarVocab={onStarVocab}
      />
    </div>
  );
}

function SpeakingReportBody({
  data,
  sourceLabel,
  starredWords,
  onStarVocab,
  onPracticeFollowUp,
}: {
  data: SpeakingEvaluationResult;
  sourceLabel: string;
  starredWords: Set<string>;
  onStarVocab: (item: SuggestedVocabItem, sourceLabel: string) => void;
  onPracticeFollowUp?: (question: string) => void;
}) {
  return (
    <div className="space-y-5">
      <div
        className="rounded-2xl border p-4"
        style={{ backgroundColor: 'var(--mc-speaking-soft)', borderColor: 'var(--mc-speaking)' }}
      >
        <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
          Estimated Overall Speaking Band
        </p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
          <p className="font-display text-4xl font-bold" style={{ color: 'var(--mc-speaking)' }}>
            Band {data.overall_band.toFixed(1)}
          </p>
          <div className="flex flex-wrap gap-1.5 font-mono-num text-[11px] font-bold">
            <span className="rounded-md px-2 py-0.5" style={{ backgroundColor: 'var(--mc-surface)' }}>
              {data.delivery_metrics.wpm} WPM
            </span>
            <span className="rounded-md px-2 py-0.5" style={{ backgroundColor: 'var(--mc-surface)' }}>
              {data.delivery_metrics.filler_count} fillers
            </span>
          </div>
        </div>
        <p className="mt-1.5 text-xs" style={{ color: 'var(--mc-text)' }}>
          {data.delivery_metrics.length_verdict}
        </p>
      </div>

      <p className="rounded-lg border px-3 py-2 text-[11px]" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface-muted)', color: 'var(--mc-muted)' }}>
        <strong>Honest pronunciation note:</strong> {data.criteria.pronunciation_estimated.disclaimer ?? 'Estimated from speech cues & transcript — raw audio accent grading is approximate.'}
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <CriterionBar label="Fluency & Coherence" band={data.criteria.fluency_and_coherence.band} feedback={data.criteria.fluency_and_coherence.feedback} delayMs={40} />
        <CriterionBar label="Lexical Resource" band={data.criteria.lexical_resource.band} feedback={data.criteria.lexical_resource.feedback} delayMs={100} />
        <CriterionBar label="Grammatical Range" band={data.criteria.grammatical_range_and_accuracy.band} feedback={data.criteria.grammatical_range_and_accuracy.feedback} delayMs={160} />
        <CriterionBar label="Pronunciation (est.)" band={data.criteria.pronunciation_estimated.band} feedback={data.criteria.pronunciation_estimated.feedback} delayMs={220} />
      </div>

      {data.fixes.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
            Natural Band 8 Phrasing Upgrades
          </h3>
          <div className="space-y-2">
            {data.fixes.map((f, i) => (
              <div key={i} className="rounded-xl border p-3 text-xs" style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}>
                <p className="line-through opacity-70">{f.original_phrase}</p>
                <p className="mt-1 font-semibold" style={{ color: 'var(--mc-reading)' }}>→ {f.more_natural_band8}</p>
                <p className="mt-1" style={{ color: 'var(--mc-muted)' }}>{f.why}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {data.model_upgraded_answer && (
        <section className="rounded-xl border p-4" style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}>
          <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
            Natural Spoken Band 8 Answer
          </h3>
          <p className="mt-2 font-reading-serif text-sm leading-relaxed">{data.model_upgraded_answer}</p>
        </section>
      )}

      {data.follow_up_questions.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
            Examiner Follow-Up Questions
          </h3>
          <div className="space-y-2">
            {data.follow_up_questions.map((fq, i) => (
              <div key={i} className="flex items-center justify-between gap-2 rounded-xl border p-3 text-xs" style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}>
                <span className="font-medium">{fq}</span>
                {onPracticeFollowUp && (
                  <button
                    type="button"
                    onClick={() => onPracticeFollowUp(fq)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white"
                    style={{ backgroundColor: 'var(--mc-speaking)' }}
                  >
                    <Mic className="h-3 w-3" />
                    Practice
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <VocabStarChips
        items={data.suggested_vocab_to_star}
        sourceLabel={sourceLabel}
        starredWords={starredWords}
        onStarVocab={onStarVocab}
      />
    </div>
  );
}
