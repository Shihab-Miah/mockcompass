import { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Home,
  Mic,
  RefreshCw,
  Star,
  X,
} from 'lucide-react';
import type {
  SpeakingEvaluationResult,
  SuggestedVocabItem,
  WritingEvaluationResult,
} from '../utils/aiParser';
import { Mascot } from './Mascot';

interface AiExaminerDrawerProps {
  open: boolean;
  loading: boolean;
  error: { code: string; message: string } | null;
  result: WritingEvaluationResult | SpeakingEvaluationResult | null;
  sourceLabel: string;
  starredWords: Set<string>;
  combinedCard?: React.ReactNode;
  onClose: () => void;
  onRetry: () => void;
  onStarVocab: (item: SuggestedVocabItem, sourceLabel: string) => void;
  onPracticeFollowUp?: (question: string) => void;
  onNextPart?: () => void;
  nextPartLabel?: string;
  onGoHome?: () => void;
}

export function AiExaminerDrawer({
  open,
  loading,
  error,
  result,
  sourceLabel,
  starredWords,
  combinedCard,
  onClose,
  onRetry,
  onStarVocab,
  onPracticeFollowUp,
  onNextPart,
  nextPartLabel,
  onGoHome,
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

  const isWriting = /writing/i.test(sourceLabel);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={isWriting ? 'Writing Review' : 'Performance Review'}
        className="mc-drawer mc-glass-sheet flex h-dvh w-full max-w-xl flex-col border-l"
        style={{ color: 'var(--mc-text)' }}
      >
        {/* Drawer Header */}
        <div
          className="flex items-center justify-between gap-2 border-b px-4 py-3 sm:px-5 sm:py-4"
          style={{
            backgroundColor: 'var(--mc-surface)',
            borderColor: 'var(--mc-border)',
          }}
        >
          <div>
            <h2 className="font-display text-lg font-extrabold leading-tight" style={{ color: 'var(--mc-text)' }}>
              {isWriting ? 'Writing Review' : 'Speaking Review'}
            </h2>
            <p className="font-mono-num text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
              {result?.meta?.latencyMs
                ? `${sourceLabel} · ${(result.meta.latencyMs / 1000).toFixed(1)}s`
                : sourceLabel}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close review"
            className="rounded-lg border p-1.5 transition hover:opacity-80"
            style={{
              borderColor: 'var(--mc-border)',
              backgroundColor: 'var(--mc-bg)',
              color: 'var(--mc-text)',
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div
          className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5"
          style={{ backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
        >
          {loading && <ReviewWritingCompassLoader />}

          {!loading && error && (() => {
            const isValidationHint = error.code === 'TOO_SHORT';
            const isQuotaLimit = error.code === 'DAILY_QUOTA_EXCEEDED';
            const accentColor = isValidationHint ? 'var(--mc-brand)' : isQuotaLimit ? 'var(--mc-pop)' : '#dc2626';
            const headingColor = isValidationHint ? 'var(--mc-brand)' : isQuotaLimit ? 'var(--mc-pop)' : '#b91c1c';
            const heading = isValidationHint
              ? 'Add a few more words first'
              : isQuotaLimit
                ? 'Daily Review Limit Reached'
                : error.code === 'AI_KEY_MISSING'
                  ? 'Automated Review Unavailable'
                  : 'Review Interrupted';

            return (
              <div
                className="rounded-2xl border-l-4 border p-5"
                style={{
                  borderColor: 'var(--mc-border)',
                  borderLeftColor: accentColor,
                  backgroundColor: 'var(--mc-surface-muted)',
                  color: 'var(--mc-text)',
                }}
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" style={{ color: accentColor }} />
                  <div>
                    <h3 className="text-sm font-extrabold" style={{ color: headingColor }}>
                      {heading}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--mc-text)' }}>
                      {error.message}
                    </p>
                    {isValidationHint && !isWriting && (
                      <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--mc-muted)' }}>
                        Tip: If you used Record (audio-only) mode, switch to Live Text or type your response in the transcript box before submitting.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={isValidationHint || isQuotaLimit ? onClose : onRetry}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold"
                      style={{
                        borderColor: 'var(--mc-border)',
                        backgroundColor: 'var(--mc-surface)',
                        color: 'var(--mc-text)',
                      }}
                    >
                      {isValidationHint || isQuotaLimit ? (
                        <span>Back to Answer</span>
                      ) : (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Try Again</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {!loading && !error && result && result.skill === 'writing' && (
            <WritingReportBody
              data={result}
              sourceLabel={sourceLabel}
              starredWords={starredWords}
              onStarVocab={onStarVocab}
              combinedCard={combinedCard}
            />
          )}

          {!loading && !error && result && result.skill === 'speaking' && (
            <SpeakingReportBody
              data={result}
              sourceLabel={sourceLabel}
              starredWords={starredWords}
              onStarVocab={onStarVocab}
              onPracticeFollowUp={onPracticeFollowUp}
              combinedCard={combinedCard}
            />
          )}
        </div>

        {/* Sticky Next Part / Next Module / Home Footer inside Review Drawer */}
        {!loading && (onNextPart || onGoHome) && (
          <div
            className="flex shrink-0 flex-wrap items-center gap-2 border-t px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5"
            style={{
              backgroundColor: 'var(--mc-surface)',
              borderColor: 'var(--mc-border)',
            }}
          >
            {onGoHome ? (
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition hover:opacity-85 sm:flex-none"
                style={{
                  borderColor: 'var(--mc-border)',
                  backgroundColor: 'var(--mc-bg)',
                  color: 'var(--mc-text)',
                }}
              >
                <Home className="h-3.5 w-3.5" />
                <span>Home</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-xl border px-3.5 py-2 text-xs font-bold transition hover:opacity-85"
                style={{
                  borderColor: 'var(--mc-border)',
                  backgroundColor: 'var(--mc-bg)',
                  color: 'var(--mc-text)',
                }}
              >
                Close
              </button>
            )}
            {onNextPart && (
              <button
                type="button"
                onClick={onNextPart}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90"
                style={{ backgroundColor: isWriting && !/speaking/i.test(nextPartLabel ?? '') ? 'var(--mc-writing)' : 'var(--mc-speaking)' }}
              >
                <span>{nextPartLabel ?? 'Go to Next Part'}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

/** Custom animated fountain pen writing + orienting compass loader (zero model names). */
function ReviewWritingCompassLoader() {
  return (
    <div
      className="flex flex-col items-center justify-center gap-4 rounded-2xl border px-6 py-9 text-center"
      style={{
        borderColor: 'var(--mc-border)',
        backgroundColor: 'var(--mc-bg)',
        color: 'var(--mc-text)',
      }}
      aria-live="polite"
      aria-busy="true"
    >
      <Mascot
        pose="thinker"
        size={112}
        motion="idle"
        decorative={false}
        label="MockCompass rabbit reviewing your response"
      />

      <div className="space-y-1.5">
        <h3 className="font-display text-lg font-extrabold" style={{ color: 'var(--mc-brand)' }}>
          Reviewing your response…
        </h3>
        <p className="max-w-sm text-xs leading-relaxed" style={{ color: 'var(--mc-muted)' }}>
          Evaluating task coverage, coherence, vocabulary, and grammar against official band descriptors. Your feedback will appear here automatically.
        </p>
      </div>

      <div className="grid w-full grid-cols-2 gap-2.5 pt-2">
        <div className="mc-skeleton h-12 rounded-xl" />
        <div className="mc-skeleton h-12 rounded-xl" />
      </div>
    </div>
  );
}

function CriterionBar({
  label,
  band,
  feedback,
  evidence,
  delayMs,
}: {
  label: string;
  band: number;
  feedback: string;
  evidence?: string[];
  delayMs: number;
}) {
  const pct = Math.min(100, Math.round((band / 9) * 100));
  const color = band >= 7.5 ? 'var(--mc-reading)' : band >= 6 ? 'var(--mc-pop)' : 'var(--mc-brand)';

  return (
    <div
      className="mc-enter rounded-xl border p-3.5"
      style={{
        backgroundColor: 'var(--mc-bg)',
        borderColor: 'var(--mc-border)',
        color: 'var(--mc-text)',
        animationDelay: `${delayMs}ms`,
      }}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-bold" style={{ color: 'var(--mc-text)' }}>
        <span>{label}</span>
        <span className="font-mono-num text-sm font-extrabold" style={{ color }}>
          {band.toFixed(1)}
        </span>
      </div>
      <div
        className="mt-2 h-2 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: 'var(--mc-surface-muted)' }}
      >
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
      <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--mc-text)' }}>
        {feedback}
      </p>
      {evidence && evidence.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs italic" style={{ color: 'var(--mc-muted)' }}>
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
      <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
        Upgrade Vocabulary (Save to Vocab)
      </h3>
      <div className="space-y-2">
        {items.map((v) => {
          const isStarred = starredWords.has(v.word.toLowerCase());
          return (
            <div
              key={v.word}
              className="flex items-start justify-between gap-3 rounded-xl border p-3 text-xs"
              style={{
                backgroundColor: 'var(--mc-bg)',
                borderColor: 'var(--mc-border)',
                color: 'var(--mc-text)',
              }}
            >
              <div>
                <p className="font-bold" style={{ color: 'var(--mc-text)' }}>{v.word}</p>
                <p className="mt-0.5" style={{ color: 'var(--mc-muted)' }}>{v.meaning}</p>
                {v.example && (
                  <p className="mt-1 italic" style={{ color: 'var(--mc-text)' }}>
                    &ldquo;{v.example}&rdquo;
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onStarVocab(v, sourceLabel)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold"
                style={{
                  borderColor: isStarred ? 'var(--mc-reading)' : 'var(--mc-border)',
                  backgroundColor: isStarred ? 'var(--mc-reading-soft)' : 'var(--mc-surface)',
                  color: isStarred ? 'var(--mc-reading)' : 'var(--mc-text)',
                }}
              >
                <Star className="h-3 w-3" fill={isStarred ? 'currentColor' : 'none'} />
                {isStarred ? 'Saved' : 'Save'}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export interface SectionBandTile {
  label: string;
  value: string;
  done?: boolean;
  highlight?: boolean;
}

export function SectionOverallBandCard({
  eyebrow,
  band,
  badge,
  accent,
  soft,
  tiles,
  complete = true,
  pendingLabel,
}: {
  eyebrow: string;
  band: number | null;
  badge?: string;
  accent: string;
  soft: string;
  tiles: SectionBandTile[];
  complete?: boolean;
  pendingLabel?: string;
}) {
  return (
    <section
      aria-label={eyebrow}
      className={`rounded-2xl p-4 ${complete ? 'border-2 shadow-sm' : 'border border-dashed'}`}
      style={{
        borderColor: complete ? accent : 'var(--mc-border)',
        backgroundColor: complete ? soft : 'var(--mc-bg)',
        color: 'var(--mc-text)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide"
          style={{
            backgroundColor: complete ? accent : 'var(--mc-surface-muted)',
            color: complete ? '#ffffff' : 'var(--mc-muted)',
          }}
        >
          <Award className="h-3.5 w-3.5 shrink-0" />
          <span>{eyebrow}</span>
        </span>
        {badge && (
          <span
            className="font-mono-num rounded-full border px-2.5 py-0.5 text-xs font-bold"
            style={{
              borderColor: complete ? accent : 'var(--mc-border)',
              backgroundColor: 'var(--mc-surface)',
              color: complete ? accent : 'var(--mc-muted)',
            }}
          >
            {badge}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          {complete && band !== null ? (
            <p className="font-display text-3xl font-extrabold leading-none" style={{ color: accent }}>
              Band {band.toFixed(1)}
            </p>
          ) : (
            <p className="font-display text-lg font-extrabold leading-tight" style={{ color: 'var(--mc-muted)' }}>
              {pendingLabel ?? 'Pending'}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {tiles.map((t) => (
            <div
              key={t.label}
              className="rounded-xl border px-2.5 py-1.5 text-center"
              style={{
                borderColor: t.highlight ? accent : 'var(--mc-border)',
                backgroundColor: 'var(--mc-surface)',
              }}
            >
              <p className="text-xs font-bold leading-tight" style={{ color: 'var(--mc-muted)' }}>
                {t.label}
              </p>
              <p
                className="font-mono-num text-sm font-extrabold leading-tight"
                style={{ color: t.done === false ? 'var(--mc-muted)' : accent }}
              >
                {t.value}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function WritingReportBody({
  data,
  sourceLabel,
  starredWords,
  onStarVocab,
  combinedCard,
}: {
  data: WritingEvaluationResult;
  sourceLabel: string;
  starredWords: Set<string>;
  onStarVocab: (item: SuggestedVocabItem, sourceLabel: string) => void;
  combinedCard?: React.ReactNode;
}) {
  const taskMatch = /task\s*(\d)/i.exec(sourceLabel);
  const taskTitle = taskMatch ? `Writing Task ${taskMatch[1]} Band` : `${sourceLabel} Band`;
  const taskBadge = taskMatch ? `Task ${taskMatch[1]} of 2` : null;

  return (
    <div className="space-y-5" style={{ color: 'var(--mc-text)' }}>
      {/* Active Task Band Banner (explicitly labeled so user never confuses Task 1/2 with Final Writing Band) */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--mc-brand-soft)',
          borderColor: 'var(--mc-brand)',
          color: 'var(--mc-text)',
        }}
      >
          <div className="flex items-center gap-3">
            <Mascot pose="ai_verified" size={64} motion="hover" />
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
                  {taskTitle}
                </p>
                {taskBadge && (
                  <span
                    className="rounded-full px-2 py-0.5 text-xs font-bold"
                    style={{ backgroundColor: 'var(--mc-surface)', color: 'var(--mc-muted)' }}
                  >
                    {taskBadge}
                  </span>
                )}
              </div>
              <p className="font-display text-3xl font-extrabold" style={{ color: 'var(--mc-brand)' }}>
                Band {data.overall_band.toFixed(1)}
              </p>
              {data.meta?.usedChartFacts || data.meta?.usedImage ? (
                <span
                  className="mt-1 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--mc-surface)',
                    borderColor: 'var(--mc-reading)',
                    color: 'var(--mc-reading)',
                  }}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  Chart data verified
                </span>
              ) : data.meta && (data.meta.imageRequested || data.meta.usedFallback || /task\s*1/i.test(sourceLabel)) ? (
                <span
                  title="Scored from the written prompt and essay."
                  className="mt-1 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--mc-surface)',
                    borderColor: 'var(--mc-brass)',
                    color: 'var(--mc-text)',
                  }}
                >
                  <AlertTriangle className="h-3 w-3 shrink-0" style={{ color: 'var(--mc-brass)' }} />
                  Scored from prompt &amp; essay
                </span>
              ) : null}
            </div>
          </div>
        {data.word_count_penalty_note && (
          <p
            className="max-w-xs rounded-lg border p-2.5 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--mc-surface)',
              borderColor: 'var(--mc-brass)',
              color: 'var(--mc-text)',
            }}
          >
            {data.word_count_penalty_note}
          </p>
        )}
      </div>

      {/* Model Sample Copy Warning & Tailored Writing Tips (Task 1, Task 2, or Both) */}
      {data.meta?.copiedSampleScope && data.meta.copiedSampleScope !== 'none' && (
        <section
          role="alert"
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: '#fef2f2',
            borderColor: '#dc2626',
            color: '#7f1d1d',
          }}
        >
          <div className="flex items-start gap-2.5">
            <Mascot pose="copy_guard" size={52} motion="hover" className="hidden sm:inline-flex" />
            <div className="space-y-2 text-xs">
              <p className="flex items-center gap-1.5 font-extrabold">
                <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: '#dc2626' }} />
                <span>
                  {data.meta.copiedSampleScope === 'both'
                    ? 'Please do not copy from the Band 8 model samples (Task 1 & Task 2).'
                    : `Please do not copy from the Band 8 model sample (${data.meta.copiedSampleScope === 'task1' ? 'Task 1' : 'Task 2'}).`}
                </span>
              </p>
              <p className="leading-relaxed">
                Copying a model answer won&apos;t help you grow — on test day, memorized or copied text is marked down heavily. Try rewriting in your own words using these tips:
              </p>
              {(data.meta.copiedSampleScope === 'task1' || data.meta.copiedSampleScope === 'both') && (
                <div>
                  <p className="font-extrabold">Task 1 Writing Tips</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    <li>Paraphrase the chart title and question in your own opening sentence.</li>
                    <li>Write a clear 1–2 sentence overview naming the biggest trends without listing raw numbers.</li>
                    <li>Group similar lines, bars, or stages together and compare peaks, lows, and ties accurately.</li>
                  </ul>
                </div>
              )}
              {(data.meta.copiedSampleScope === 'task2' || data.meta.copiedSampleScope === 'both') && (
                <div>
                  <p className="font-extrabold">Task 2 Writing Tips</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    <li>State a clear opinion or position in your introduction and echo it in your conclusion.</li>
                    <li>Plan 2 focused body paragraphs with one central idea each (Point → Explain → Example → Link).</li>
                    <li>Use natural wording you actually own instead of memorized template sentences.</li>
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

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

      {combinedCard}

      {/* Strengths & Priorities */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div
          className="rounded-xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--mc-bg)',
            borderColor: 'var(--mc-border)',
            color: 'var(--mc-text)',
          }}
        >
          <h3 className="mb-2 font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-reading)' }}>
            Top Strengths
          </h3>
          <ul className="list-disc space-y-1.5 pl-4" style={{ color: 'var(--mc-text)' }}>
            {data.top_strengths.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
        <div
          className="rounded-xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--mc-bg)',
            borderColor: 'var(--mc-border)',
            color: 'var(--mc-text)',
          }}
        >
          <h3 className="mb-2 font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-writing)' }}>
            Priority Improvements
          </h3>
          <ul className="list-disc space-y-1.5 pl-4" style={{ color: 'var(--mc-text)' }}>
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
              <div
                key={i}
                className="rounded-xl border p-3 text-xs"
                style={{
                  backgroundColor: 'var(--mc-bg)',
                  borderColor: 'var(--mc-border)',
                  color: 'var(--mc-text)',
                }}
              >
                <span
                  className="mb-1.5 inline-block rounded px-1.5 py-0.5 text-xs font-bold uppercase"
                  style={{ backgroundColor: 'var(--mc-surface-muted)', color: 'var(--mc-brand)' }}
                >
                  {c.category}
                </span>
                <p className="line-through opacity-75" style={{ color: 'var(--mc-text)' }}>{c.original}</p>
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
        <section
          className="rounded-xl border p-4"
          style={{
            backgroundColor: 'var(--mc-reading-soft)',
            borderColor: 'var(--mc-reading)',
            color: 'var(--mc-text)',
          }}
        >
          <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-reading)' }}>
            Upgraded Paragraph (+1.0 to +1.5 Band Rewrite)
          </h3>
          <p className="font-reading-serif mt-2 text-sm leading-relaxed" style={{ color: 'var(--mc-text)' }}>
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

      <p
        className="rounded-xl border px-3 py-2 text-center text-xs font-medium"
        style={{
          backgroundColor: 'var(--mc-bg)',
          borderColor: 'var(--mc-border)',
          color: 'var(--mc-text-muted)',
        }}
      >
        Estimated practice score — actual band scores may vary when reviewed by a certified human examiner.
      </p>
    </div>
  );
}

function SpeakingReportBody({
  data,
  sourceLabel,
  starredWords,
  onStarVocab,
  onPracticeFollowUp,
  combinedCard,
}: {
  data: SpeakingEvaluationResult;
  sourceLabel: string;
  starredWords: Set<string>;
  onStarVocab: (item: SuggestedVocabItem, sourceLabel: string) => void;
  onPracticeFollowUp?: (question: string) => void;
  combinedCard?: React.ReactNode;
}) {
  const isFullTest = /full\s*speaking/i.test(sourceLabel);
  const partMatch = /part\s*(\d)/i.exec(sourceLabel);
  const partHeading = isFullTest
    ? 'Full Speaking Test Band (Parts 1–3)'
    : partMatch
      ? `Speaking Part ${partMatch[1]} Band`
      : `${sourceLabel} Band`;
  const partBadge = isFullTest ? 'All 3 Parts' : partMatch ? `Part ${partMatch[1]} of 3` : null;

  return (
    <div className="space-y-5" style={{ color: 'var(--mc-text)' }}>
      <div
        className="rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--mc-speaking-soft)',
          borderColor: 'var(--mc-speaking)',
          color: 'var(--mc-text)',
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
            {partHeading}
          </p>
          {partBadge && (
            <span
              className="rounded-full px-2 py-0.5 text-xs font-bold"
              style={{ backgroundColor: 'var(--mc-surface)', color: 'var(--mc-muted)' }}
            >
              {partBadge}
            </span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Mascot pose="ai_verified" size={60} motion="hover" />
            <p className="font-display text-3xl font-extrabold" style={{ color: 'var(--mc-speaking)' }}>
              Band {data.overall_band.toFixed(1)}
            </p>
          </div>
          <div className="font-mono-num flex flex-wrap gap-1.5 text-xs font-bold">
            <span className="rounded-md px-2 py-0.5" style={{ backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}>
              {data.delivery_metrics.wpm} WPM
            </span>
            <span className="rounded-md px-2 py-0.5" style={{ backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}>
              {data.delivery_metrics.filler_count} fillers
            </span>
          </div>
        </div>
        <p className="mt-1.5 text-xs" style={{ color: 'var(--mc-text)' }}>
          {data.delivery_metrics.length_verdict}
        </p>
      </div>

      <p
        className="rounded-lg border px-3 py-2 text-xs"
        style={{
          borderColor: 'var(--mc-border)',
          backgroundColor: 'var(--mc-surface-muted)',
          color: 'var(--mc-text)',
        }}
      >
        <strong>Pronunciation note:</strong>{' '}
        {data.criteria.pronunciation_estimated.disclaimer ??
          'Estimated from speech cues & transcript — raw audio accent grading is approximate.'}
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <CriterionBar label="Fluency & Coherence" band={data.criteria.fluency_and_coherence.band} feedback={data.criteria.fluency_and_coherence.feedback} delayMs={40} />
        <CriterionBar label="Lexical Resource" band={data.criteria.lexical_resource.band} feedback={data.criteria.lexical_resource.feedback} delayMs={100} />
        <CriterionBar label="Grammatical Range" band={data.criteria.grammatical_range_and_accuracy.band} feedback={data.criteria.grammatical_range_and_accuracy.feedback} delayMs={160} />
        <CriterionBar label="Pronunciation (est.)" band={data.criteria.pronunciation_estimated.band} feedback={data.criteria.pronunciation_estimated.feedback} delayMs={220} />
      </div>

      {combinedCard}

      {data.strengths.length > 0 && (
        <div
          className="rounded-xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'var(--mc-bg)',
            borderColor: 'var(--mc-border)',
            color: 'var(--mc-text)',
          }}
        >
          <h3 className="mb-2 font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-reading)' }}>
            Top Strengths
          </h3>
          <ul className="list-disc space-y-1.5 pl-4" style={{ color: 'var(--mc-text)' }}>
            {data.strengths.map((s, i) => <li key={i}>{s}</li>)}
          </ul>
        </div>
      )}

      {data.fixes.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
            Natural Band 8 Phrasing Upgrades
          </h3>
          <div className="space-y-2">
            {data.fixes.map((f, i) => (
              <div
                key={i}
                className="rounded-xl border p-3 text-xs"
                style={{
                  backgroundColor: 'var(--mc-bg)',
                  borderColor: 'var(--mc-border)',
                  color: 'var(--mc-text)',
                }}
              >
                <p className="line-through opacity-75" style={{ color: 'var(--mc-text)' }}>{f.original_phrase}</p>
                <p className="mt-1 font-semibold" style={{ color: 'var(--mc-reading)' }}>→ {f.more_natural_band8}</p>
                <p className="mt-1" style={{ color: 'var(--mc-muted)' }}>{f.why}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {data.model_upgraded_answer && (
        <section
          className="rounded-xl border p-4"
          style={{
            backgroundColor: 'var(--mc-bg)',
            borderColor: 'var(--mc-border)',
            color: 'var(--mc-text)',
          }}
        >
          <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
            Natural Spoken Band 8 Answer
          </h3>
          <p className="font-reading-serif mt-2 text-sm leading-relaxed" style={{ color: 'var(--mc-text)' }}>
            {data.model_upgraded_answer}
          </p>
        </section>
      )}

      {data.follow_up_questions.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
            Examiner Follow-Up Questions
          </h3>
          <div className="space-y-2">
            {data.follow_up_questions.map((fq, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                style={{
                  backgroundColor: 'var(--mc-bg)',
                  borderColor: 'var(--mc-border)',
                  color: 'var(--mc-text)',
                }}
              >
                <span className="font-medium" style={{ color: 'var(--mc-text)' }}>{fq}</span>
                {onPracticeFollowUp && (
                  <button
                    type="button"
                    onClick={() => onPracticeFollowUp(fq)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold text-white"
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

      <p
        className="rounded-xl border px-3 py-2 text-center text-xs font-medium"
        style={{
          backgroundColor: 'var(--mc-bg)',
          borderColor: 'var(--mc-border)',
          color: 'var(--mc-text-muted)',
        }}
      >
        Estimated practice score — actual band scores may vary when reviewed by a certified human examiner.
      </p>
    </div>
  );
}
