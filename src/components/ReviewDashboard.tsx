import { useMemo, useState } from 'react';
import { CheckCircle2, Flag, MapPin, RotateCcw, XCircle } from 'lucide-react';
import { QUESTION_TYPE_LABELS } from '../data/contentAdapter';
import type { IeltsQuestionType, ReviewItem } from '../types/ielts';
import { scaledRawToBand } from '../utils/answerNormalizer';
import { Mascot } from './Mascot';

interface ReviewDashboardProps {
  skill: 'listening' | 'reading';
  items: ReviewItem[];
  track?: 'academic' | 'general';
  onJumpToEvidence: (partNumber: number, qNum: number, gid?: string) => void;
  onRetry: () => void;
  accentVar: string;
}

type FilterMode = 'all' | 'wrong' | 'unanswered' | 'flagged';

export function ReviewDashboard({
  skill,
  items,
  track = 'academic',
  onJumpToEvidence,
  onRetry,
  accentVar,
}: ReviewDashboardProps) {
  const [filter, setFilter] = useState<FilterMode>('all');

  const stats = useMemo(() => {
    const total = items.length;
    const correct = items.filter((i) => i.isCorrect).length;
    const wrong = items.filter((i) => !i.isCorrect && i.status !== 'unanswered').length;
    const unanswered = items.filter((i) => i.status === 'unanswered').length;
    const flagged = items.filter((i) => i.flagged).length;
    const bandKind =
      skill === 'listening'
        ? 'listening'
        : track === 'general'
          ? 'gt-reading'
          : 'academic-reading';
    const estBand = scaledRawToBand(correct, total, bandKind);

    const byTypeMap = new Map<IeltsQuestionType, { type: IeltsQuestionType; correct: number; total: number }>();
    for (const item of items) {
      const entry = byTypeMap.get(item.type) ?? { type: item.type, correct: 0, total: 0 };
      entry.total += 1;
      if (item.isCorrect) entry.correct += 1;
      byTypeMap.set(item.type, entry);
    }

    const byPartMap = new Map<number, { part: number; correct: number; total: number }>();
    for (const item of items) {
      const entry = byPartMap.get(item.partNumber) ?? { part: item.partNumber, correct: 0, total: 0 };
      entry.total += 1;
      if (item.isCorrect) entry.correct += 1;
      byPartMap.set(item.partNumber, entry);
    }

    return {
      total,
      correct,
      wrong,
      unanswered,
      flagged,
      estBand,
      byType: Array.from(byTypeMap.values()),
      byPart: Array.from(byPartMap.values()).sort((a, b) => a.part - b.part),
    };
  }, [items, skill, track]);

  const filtered = useMemo(() => {
    if (filter === 'wrong') return items.filter((i) => !i.isCorrect && i.status !== 'unanswered');
    if (filter === 'unanswered') return items.filter((i) => i.status === 'unanswered');
    if (filter === 'flagged') return items.filter((i) => i.flagged);
    return items;
  }, [items, filter]);

  return (
    <section
      className="mb-6 rounded-2xl border p-4 sm:p-6"
      style={{ backgroundColor: 'var(--mc-surface)', borderColor: accentVar }}
      aria-label="Post-submit review dashboard"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {stats.estBand >= 7.0 ? (
            <Mascot pose="victory_jump" size={88} motion="idle" />
          ) : (
            <Mascot pose="key_reveal" size={56} motion="hover" />
          )}
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: accentVar }}>
              Post-Submit Review Dashboard
            </p>
            <h2 className="font-display mt-0.5 text-2xl font-extrabold">
              {stats.correct} / {stats.total} correct · Est. Band {stats.estBand.toFixed(1)}
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--mc-muted)' }}>
              {stats.total < 40
                ? `Scaled estimate from ${stats.total} practice questions (take full 40-question mocks for exact band mapping).`
                : 'Official 40-question raw-to-band conversion.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold"
          style={{ borderColor: 'var(--mc-border)' }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Retry / Reset Test
        </button>
      </div>

      {/* Per-Part Summary */}
      <div className="mt-4 grid gap-2 sm:grid-cols-4">
        {stats.byPart.map((p) => (
          <div
            key={p.part}
            className="rounded-xl border p-3"
            style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
          >
            <p className="text-[11px] font-bold uppercase" style={{ color: 'var(--mc-muted)' }}>
              Part {p.part}
            </p>
            <p className="font-display text-lg font-extrabold">
              {p.correct}/{p.total}
            </p>
          </div>
        ))}
        <div
          className="rounded-xl border p-3"
          style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
        >
          <p className="text-[11px] font-bold uppercase" style={{ color: 'var(--mc-muted)' }}>
            Wrong / Unanswered / Flagged
          </p>
          <p className="font-display text-lg font-extrabold">
            {stats.wrong} / {stats.unanswered} / {stats.flagged}
          </p>
        </div>
      </div>

      {/* Question-Type Mastery Breakdown */}
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {stats.byType.map((entry) => {
          const pct = entry.total > 0 ? Math.round((entry.correct / entry.total) * 100) : 0;
          return (
            <div
              key={entry.type}
              className="rounded-xl border p-3"
              style={{ backgroundColor: 'var(--mc-surface-muted)', borderColor: 'var(--mc-border)' }}
            >
              <div className="flex items-center justify-between text-xs font-bold">
                <span>{QUESTION_TYPE_LABELS[entry.type]}</span>
                <span>
                  {entry.correct}/{entry.total} ({pct}%)
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-black/10">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: pct >= 70 ? '#16a34a' : pct >= 40 ? '#d97706' : '#dc2626',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="mt-5 flex flex-wrap gap-1.5" role="group" aria-label="Filter review items">
        {[
          { id: 'all' as const, label: `All (${stats.total})` },
          { id: 'wrong' as const, label: `Incorrect (${stats.wrong})` },
          { id: 'unanswered' as const, label: `Unanswered (${stats.unanswered})` },
          { id: 'flagged' as const, label: `Flagged (${stats.flagged})` },
        ].map((chip) => {
          const active = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(chip.id)}
              className="rounded-full border px-3 py-1 text-xs font-bold transition"
              style={{
                borderColor: active ? accentVar : 'var(--mc-border)',
                backgroundColor: active ? accentVar : 'transparent',
                color: active ? '#fff' : 'var(--mc-text)',
              }}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Side-by-Side Comparison Table */}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[540px] border-collapse text-left text-xs">
          <thead>
            <tr style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
              <th className="border px-2.5 py-2" style={{ borderColor: 'var(--mc-border)' }}>#</th>
              <th className="border px-2.5 py-2" style={{ borderColor: 'var(--mc-border)' }}>Your Answer</th>
              <th className="border px-2.5 py-2" style={{ borderColor: 'var(--mc-border)' }}>Accepted Key</th>
              <th className="border px-2.5 py-2" style={{ borderColor: 'var(--mc-border)' }}>Explanation</th>
              <th className="border px-2.5 py-2" style={{ borderColor: 'var(--mc-border)' }}>Evidence</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item) => (
              <tr key={item.number}>
                <td className="border px-2.5 py-2 font-bold whitespace-nowrap" style={{ borderColor: 'var(--mc-border)' }}>
                  <span className="inline-flex items-center gap-1">
                    {item.isCorrect ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-rose-600" />
                    )}
                    Q{item.number}
                    {item.flagged && <Flag className="h-3 w-3 text-amber-500" fill="currentColor" />}
                  </span>
                </td>
                <td className="border px-2.5 py-2" style={{ borderColor: 'var(--mc-border)' }}>
                  {item.userAnswer || <em style={{ color: 'var(--mc-muted)' }}>—</em>}
                </td>
                <td className="border px-2.5 py-2 font-semibold" style={{ borderColor: 'var(--mc-border)' }}>
                  {item.correctDisplay}
                </td>
                <td className="border px-2.5 py-2" style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}>
                  {item.explanation || '—'}
                </td>
                <td className="border px-2.5 py-2" style={{ borderColor: 'var(--mc-border)' }}>
                  {item.evidenceGid ? (
                    <button
                      type="button"
                      onClick={() => onJumpToEvidence(item.partNumber, item.number, item.evidenceGid)}
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-1 font-bold whitespace-nowrap"
                      style={{ borderColor: accentVar, color: accentVar }}
                    >
                      <MapPin className="h-3 w-3" />
                      P{item.partNumber}
                    </button>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="border px-3 py-4 text-center" style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}>
                  No questions match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
