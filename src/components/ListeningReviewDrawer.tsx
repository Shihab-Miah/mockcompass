import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Eye, EyeOff, KeyRound, LocateFixed, RotateCcw, X } from 'lucide-react';
import { usePersistentState } from '../hooks/usePersistentState';
import type { ReviewItem } from '../types/ielts';
import { scaledRawToBand } from '../utils/answerNormalizer';
import { SectionOverallBandCard } from './AiExaminerDrawer';
import { Mascot } from './Mascot';

interface ListeningReviewDrawerProps {
  open: boolean;
  items: ReviewItem[];
  drawerMode?: 'review' | 'answer-keys';
  defaultPartFilter?: number | null;
  onClose: () => void;
  onJumpToEvidence: (partNumber: number, qNum: number, gid?: string) => void;
  onGoToReading?: () => void;
  onRetry: () => void;
}

type ReviewFilter = 'all' | 'wrong' | 'correct' | 'unanswered';

export function ListeningReviewDrawer({
  open,
  items,
  drawerMode = 'review',
  defaultPartFilter = null,
  onClose,
  onJumpToEvidence,
  onGoToReading,
  onRetry,
}: ListeningReviewDrawerProps) {
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [partScope, setPartScope] = useState<'active' | 'all'>(defaultPartFilter ? 'active' : 'all');
  const [showUnanswered, setShowUnanswered] = usePersistentState<boolean>('mc:v2:show-unanswered-answers', false);
  const [revealedIds, setRevealedIds] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    if (open) {
      setPartScope(defaultPartFilter ? 'active' : 'all');
      setFilter('all');
      setRevealedIds(new Set());
    }
  }, [open, drawerMode, defaultPartFilter]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const scopedItems = useMemo(() => {
    if (partScope === 'active' && defaultPartFilter) {
      return items.filter((i) => i.partNumber === defaultPartFilter);
    }
    return items;
  }, [items, partScope, defaultPartFilter]);

  const summary = useMemo(() => {
    const correct = scopedItems.filter((i) => i.isCorrect).length;
    const wrong = scopedItems.filter((i) => !i.isCorrect && i.status !== 'unanswered').length;
    const unanswered = scopedItems.filter((i) => i.status === 'unanswered').length;
    const band = scaledRawToBand(correct, scopedItems.length, 'listening');
    return { total: scopedItems.length, correct, wrong, unanswered, band };
  }, [scopedItems]);

  const overallSummary = useMemo(() => {
    const correct = items.filter((i) => i.isCorrect).length;
    const wrong = items.filter((i) => !i.isCorrect && i.status !== 'unanswered').length;
    const unanswered = items.filter((i) => i.status === 'unanswered').length;
    const band = scaledRawToBand(correct, items.length, 'listening');
    return { total: items.length, correct, wrong, unanswered, band };
  }, [items]);

  const filtered = useMemo(() => {
    if (filter === 'correct') return scopedItems.filter((i) => i.isCorrect);
    if (filter === 'wrong') return scopedItems.filter((i) => !i.isCorrect && i.status !== 'unanswered');
    if (filter === 'unanswered') return scopedItems.filter((i) => i.status === 'unanswered');
    return scopedItems;
  }, [scopedItems, filter]);

  const groupedByPart = useMemo(() => {
    const map = new Map<number, ReviewItem[]>();
    for (const item of filtered) {
      const list = map.get(item.partNumber) ?? [];
      list.push(item);
      map.set(item.partNumber, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [filtered]);

  if (!open) return null;

  const isAnswerKeys = drawerMode === 'answer-keys';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={isAnswerKeys ? 'Listening answer keys' : 'Listening answer review'}
        className="mc-drawer flex h-full w-full max-w-xl flex-col border-l shadow-2xl"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 border-b px-4 py-3.5 sm:px-5"
          style={{ borderColor: 'var(--mc-border)' }}
        >
          <div className="flex items-center gap-2.5">
            <Mascot pose="key_reveal" size={48} halo="#1CB0F6" motion="hover" />
            <div>
              <h2 className="font-display text-lg font-extrabold leading-tight">
                {isAnswerKeys
                  ? 'Listening Answer Keys'
                  : partScope === 'active' && defaultPartFilter
                    ? `Part ${defaultPartFilter} Review`
                    : 'Listening Review'}
              </h2>
              <p className="font-mono-num mt-0.5 text-xs font-bold" style={{ color: 'var(--mc-listening)' }}>
                {partScope === 'active' && defaultPartFilter ? `Part ${defaultPartFilter}: ` : 'All Parts: '}
                {summary.correct}/{summary.total} Correct
                {!isAnswerKeys && partScope === 'active' && defaultPartFilter && ` · Est. ${summary.band.toFixed(1)}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review panel"
            className="flex h-9 w-9 items-center justify-center rounded-xl border transition hover:opacity-80"
            style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Scope + Anti-Spoiler Toggle (Jumpinto-style "Show answers for unanswered") */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 sm:px-5"
          style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface-muted)' }}
        >
          {defaultPartFilter ? (
            <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}>
              <button
                type="button"
                aria-pressed={partScope === 'active'}
                onClick={() => setPartScope('active')}
                className="rounded-md px-2.5 py-1 text-xs font-bold transition"
                style={{
                  backgroundColor: partScope === 'active' ? 'var(--mc-listening)' : 'transparent',
                  color: partScope === 'active' ? '#fff' : 'var(--mc-muted)',
                }}
              >
                Part {defaultPartFilter}
              </button>
              <button
                type="button"
                aria-pressed={partScope === 'all'}
                onClick={() => setPartScope('all')}
                className="rounded-md px-2.5 py-1 text-xs font-bold transition"
                style={{
                  backgroundColor: partScope === 'all' ? 'var(--mc-listening)' : 'transparent',
                  color: partScope === 'all' ? '#fff' : 'var(--mc-muted)',
                }}
              >
                All Parts
              </button>
            </div>
          ) : (
            <span />
          )}

          <button
            type="button"
            role="switch"
            aria-checked={showUnanswered}
            onClick={() => setShowUnanswered((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition"
            style={{
              borderColor: showUnanswered ? 'var(--mc-listening)' : 'var(--mc-border)',
              backgroundColor: showUnanswered ? 'var(--mc-listening-soft)' : 'var(--mc-surface)',
              color: showUnanswered ? 'var(--mc-listening)' : 'var(--mc-text)',
            }}
          >
            {showUnanswered ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>Show answers for unanswered</span>
          </button>
        </div>

        {/* Filter Chips */}
        <div
          className="flex flex-wrap gap-1.5 border-b px-4 py-2 sm:px-5"
          style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
        >
          {([
            { id: 'all', label: `All (${summary.total})` },
            { id: 'correct', label: `Right (${summary.correct})` },
            { id: 'wrong', label: `Wrong (${summary.wrong})` },
            { id: 'unanswered', label: `Blank (${summary.unanswered})` },
          ] as Array<{ id: ReviewFilter; label: string }>).map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(chip.id)}
                className="font-mono-num rounded-full border px-3 py-1 text-xs font-bold transition"
                style={{
                  borderColor: active ? 'var(--mc-listening)' : 'var(--mc-border)',
                  backgroundColor: active ? 'var(--mc-listening)' : 'var(--mc-surface)',
                  color: active ? '#fff' : 'var(--mc-muted)',
                }}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Question Review Table */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {!isAnswerKeys && (
            <SectionOverallBandCard
              eyebrow="Final Listening Band"
              band={overallSummary.band}
              badge={`${overallSummary.correct}/${overallSummary.total}`}
              accent="var(--mc-listening)"
              soft="var(--mc-listening-soft)"
              complete={true}
              tiles={[
                { label: 'Right', value: String(overallSummary.correct), done: true },
                { label: 'Wrong', value: String(overallSummary.wrong), done: overallSummary.wrong === 0 },
                { label: 'Blank', value: String(overallSummary.unanswered), done: overallSummary.unanswered === 0 },
              ]}
            />
          )}
          {groupedByPart.length === 0 ? (
            <p className="py-10 text-center text-sm font-semibold" style={{ color: 'var(--mc-muted)' }}>
              No questions in this filter.
            </p>
          ) : (
            groupedByPart.map(([partNum, list]) => (
              <div key={partNum} className="space-y-2">
                <h3
                  className="text-xs font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--mc-listening)' }}
                >
                  Part {partNum}
                </h3>

                <div
                  className="overflow-hidden rounded-xl border"
                  style={{ borderColor: 'var(--mc-border)' }}
                >
                  <div
                    className="grid grid-cols-[44px_1fr_1fr] gap-2 border-b px-3 py-2 text-xs font-extrabold uppercase tracking-wide"
                    style={{
                      backgroundColor: 'var(--mc-surface-muted)',
                      borderColor: 'var(--mc-border)',
                      color: 'var(--mc-muted)',
                    }}
                  >
                    <span>Q#</span>
                    <span>Your Answer</span>
                    <span>Correct Answer</span>
                  </div>

                  {list.map((item) => {
                    const hasMultiple = item.acceptedVariants.length > 1;
                    const userDisplay = item.userAnswer.trim();
                    const isUnanswered = item.status === 'unanswered';
                    const blurred = isUnanswered && !showUnanswered && !revealedIds.has(item.number);
                    const rowBg = isUnanswered
                      ? 'rgba(217,119,6,0.08)'
                      : item.isCorrect
                        ? 'rgba(22,163,74,0.06)'
                        : 'rgba(220,38,38,0.05)';

                    return (
                      <div
                        key={item.number}
                        className="grid grid-cols-[44px_1fr_1fr] items-start gap-2 border-b px-3 py-2.5 text-xs last:border-b-0"
                        style={{
                          borderColor: 'var(--mc-border)',
                          backgroundColor: rowBg,
                        }}
                      >
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className="font-mono-num inline-flex h-6 min-w-7 items-center justify-center rounded-md px-1 text-xs font-extrabold text-white"
                            style={{
                              backgroundColor: isUnanswered
                                ? '#d97706'
                                : item.isCorrect
                                  ? '#16a34a'
                                  : '#dc2626',
                            }}
                          >
                            {item.number}
                          </span>
                          {item.evidenceGid && (
                            <button
                              type="button"
                              onClick={() => {
                                onJumpToEvidence(item.partNumber, item.number, item.evidenceGid);
                                onClose();
                              }}
                              title="Jump to transcript evidence"
                              className="inline-flex items-center gap-0.5 text-xs font-bold underline"
                              style={{ color: 'var(--mc-listening)' }}
                            >
                              <LocateFixed className="h-3 w-3" />
                              Clue
                            </button>
                          )}
                        </div>

                        <div className="min-w-0">
                          {isUnanswered ? (
                            <span className="italic" style={{ color: 'var(--mc-muted)' }}>
                              Unanswered
                            </span>
                          ) : item.isCorrect ? (
                            <span className="inline-flex flex-wrap items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                              <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} />
                              <span className="break-words">{userDisplay}</span>
                            </span>
                          ) : (
                            <span className="inline-flex flex-wrap items-center gap-1 font-bold text-rose-700 dark:text-rose-400">
                              <X className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                              <span className="break-words italic">{userDisplay}</span>
                            </span>
                          )}
                        </div>

                        <div className="min-w-0">
                          <div
                            aria-hidden={blurred}
                            className={`flex flex-wrap gap-1 transition-all duration-200 ${
                              blurred ? 'pointer-events-none select-none opacity-55 blur-[5px]' : ''
                            }`}
                          >
                            {item.acceptedVariants.map((v) => (
                              <span
                                key={v}
                                className="rounded border px-1.5 py-0.5 font-mono text-xs font-bold"
                                style={{
                                  borderColor: 'color-mix(in srgb, #16a34a 35%, var(--mc-border))',
                                  backgroundColor: 'var(--mc-surface)',
                                  color: 'var(--mc-text)',
                                }}
                              >
                                {v}
                              </span>
                            ))}
                          </div>
                          {blurred ? (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedIds((prev) => {
                                  const next = new Set(prev);
                                  next.add(item.number);
                                  return next;
                                })
                              }
                              aria-label={`Reveal answer for question ${item.number}`}
                              title="Tap key to reveal this answer"
                              className="mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold transition hover:opacity-90"
                              style={{
                                borderColor: 'var(--mc-listening)',
                                backgroundColor: 'var(--mc-listening-soft)',
                                color: 'var(--mc-listening)',
                              }}
                            >
                              <KeyRound className="mc-key-wiggle h-3 w-3 shrink-0" />
                              <span>Hidden to avoid spoilers</span>
                            </button>
                          ) : (
                            hasMultiple && (
                              <span className="mt-0.5 block text-xs font-medium" style={{ color: 'var(--mc-muted)' }}>
                                Any listed answer accepted
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Actions */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 sm:px-5"
          style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
        >
          <button
            type="button"
            onClick={() => {
              onRetry();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition hover:opacity-85"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Test
          </button>

          {onGoToReading && !isAnswerKeys && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToReading();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white transition hover:opacity-90"
              style={{ backgroundColor: 'var(--mc-reading)' }}
            >
              Go to Reading Section
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
