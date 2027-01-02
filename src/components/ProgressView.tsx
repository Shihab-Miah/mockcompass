import { useMemo, useState } from 'react';
import { BarChart3, Flame, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { QUESTION_TYPE_LABELS } from '../data/contentAdapter';
import type { SkillId } from '../types/ielts';
import { computeDashboardSummary, computeTestScoreSummaryMap, type AttemptRecord } from '../utils/historyStore';
import type { AppView } from './Header';
import { Mascot } from './Mascot';

interface ProgressViewProps {
  attempts: AttemptRecord[];
  targetBand: number;
  onNavigate: (view: AppView) => void;
  onClearHistory: () => void;
  onViewAiReport: (att: AttemptRecord) => void;
  onOpenTestReport?: (testId: string) => void;
}

const SKILL_META: Record<SkillId, { label: string; color: string; soft: string }> = {
  listening: { label: 'Listening', color: 'var(--mc-listening)', soft: 'var(--mc-listening-soft)' },
  reading: { label: 'Reading', color: 'var(--mc-reading)', soft: 'var(--mc-reading-soft)' },
  writing: { label: 'Writing', color: 'var(--mc-writing)', soft: 'var(--mc-writing-soft)' },
  speaking: { label: 'Speaking', color: 'var(--mc-speaking)', soft: 'var(--mc-speaking-soft)' },
};

export function ProgressView({
  attempts,
  targetBand,
  onNavigate,
  onClearHistory,
  onViewAiReport,
  onOpenTestReport,
}: ProgressViewProps) {
  const [skillFilter, setSkillFilter] = useState<'all' | SkillId>('all');
  const summary = useMemo(() => computeDashboardSummary(attempts), [attempts]);
  const testReports = useMemo(
    () =>
      Array.from(computeTestScoreSummaryMap(attempts).values()).sort(
        (a, b) => b.latestTimestamp - a.latestTimestamp
      ),
    [attempts]
  );

  const filtered = useMemo(() => {
    const sorted = [...attempts].sort((a, b) => b.timestamp - a.timestamp);
    return skillFilter === 'all' ? sorted : sorted.filter((a) => a.skill === skillFilter);
  }, [attempts, skillFilter]);

  const trendPoints = useMemo(() => {
    return [...filtered].reverse().slice(-12);
  }, [filtered]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display flex items-center gap-2 text-lg font-bold sm:text-3xl">
            <BarChart3 className="h-6 w-6" style={{ color: 'var(--mc-brand)' }} />
            Progress &amp; Attempt History
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--mc-muted)' }}>
            Stored privately in your browser — track band trajectory, daily streak, and weak question types.
          </p>
        </div>

        {attempts.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold"
            style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear History
          </button>
        )}
      </div>

      {/* Top KPI Row */}
      <section className="mc-enter grid gap-4 sm:grid-cols-3">
        <div className="mc-card rounded-2xl p-5">
          <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
            Overall Estimate
          </p>
          <p className="font-display mt-1 text-3xl font-bold" style={{ color: 'var(--mc-brand)' }}>
            {summary.overallBandEstimate !== null ? summary.overallBandEstimate.toFixed(1) : '—'}
          </p>
          <p className="font-mono-num mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
            Target: {targetBand.toFixed(1)}
            {summary.overallBandEstimate !== null && (
              <> · Gap: {Math.max(0, targetBand - summary.overallBandEstimate).toFixed(1)}</>
            )}
          </p>
        </div>

        <div className="mc-card rounded-2xl p-5">
          <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
            Study Streak
          </p>
          <p className="font-display mt-1 flex items-center gap-2 text-3xl font-bold" style={{ color: 'var(--mc-brass)' }}>
            <Flame className="h-7 w-7" />
            {summary.streakDays} {summary.streakDays === 1 ? 'day' : 'days'}
          </p>
          <div className="mt-2 flex items-center gap-1.5">
            {summary.activeDaysLast7.map((active, i) => (
              <span
                key={i}
                title={i === 6 ? 'Today' : `${6 - i}d ago`}
                className="h-2.5 w-6 rounded-full"
                style={{
                  backgroundColor: active ? 'var(--mc-brass)' : 'var(--mc-surface-muted)',
                  border: '1px solid var(--mc-border)',
                }}
              />
            ))}
          </div>
        </div>

        <div className="mc-card rounded-2xl p-5">
          <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
            Completed Attempts
          </p>
          <p className="font-display mt-1 text-3xl font-bold">{summary.totalAttempts}</p>
          <p className="font-mono-num mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
            {summary.todayMinutes} min logged today
          </p>
        </div>
      </section>

      {/* Band Trend SVG Sparkline */}
      {trendPoints.length >= 2 && (
        <section className="mc-card mc-enter mc-stagger-1 mt-5 rounded-2xl p-5">
          <h2 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
            Band Trajectory (Latest {trendPoints.length} Attempts)
          </h2>
          <BandTrendChart points={trendPoints} targetBand={targetBand} />
        </section>
      )}

      {/* Skill Mastery + Weak Question Types */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="mc-card mc-enter mc-stagger-2 rounded-2xl p-5">
          <h2 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
            Per-Skill Snapshot
          </h2>
          <div className="mt-3 space-y-3">
            {(['listening', 'reading', 'writing', 'speaking'] as SkillId[]).map((sk) => {
              const info = summary.bySkill[sk];
              const meta = SKILL_META[sk];
              return (
                <div key={sk}>
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span style={{ color: meta.color }}>{meta.label}</span>
                    <span className="font-mono-num">
                      {info.lastBand !== null ? `Band ${info.lastBand.toFixed(1)}` : 'Not taken'} · {info.attempts} run(s)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${info.masteryPct}%`, backgroundColor: meta.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mc-card mc-enter mc-stagger-3 rounded-2xl p-5">
          <h2 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
            Question-Type Weakness Radar
          </h2>
          {summary.weakQuestionTypes.length === 0 ? (
            <p className="mt-3 text-xs" style={{ color: 'var(--mc-muted)' }}>
              Submit a Listening or Reading test to unlock per-question-type accuracy diagnostics.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {summary.weakQuestionTypes.slice(0, 6).map((q) => (
                <div key={q.type}>
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>{QUESTION_TYPE_LABELS[q.type]}</span>
                    <span className="font-mono-num">
                      {q.correct}/{q.total} ({q.pct}%)
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${q.pct}%`,
                        backgroundColor: q.pct >= 70 ? '#1b6e4a' : q.pct >= 45 ? '#b45309' : '#dc2626',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Per-Test Full 4-Skill Score Reports */}
      {testReports.length > 0 && (
        <section className="mc-card mt-5 rounded-2xl p-5">
          <h2 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
            Full Test Score Reports (L + R + W + S)
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {testReports.map((tr) => {
              const m = /^ac-s(\d+)-t(\d+)$/.exec(tr.testId);
              const label = m ? `IELTS BOOK ${m[1]} · Test ${m[2]}` : tr.testId;
              return (
                <button
                  key={tr.testId}
                  type="button"
                  onClick={() => onOpenTestReport?.(tr.testId)}
                  className="flex flex-col gap-2 rounded-2xl border p-4 text-left transition hover:opacity-90"
                  style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold">{label}</span>
                    <span
                      className="font-mono-num rounded-full px-2.5 py-0.5 text-xs font-extrabold"
                      style={{
                        backgroundColor: tr.overallBand !== null ? 'var(--mc-brand-soft)' : 'var(--mc-surface-muted)',
                        color: tr.overallBand !== null ? 'var(--mc-brand)' : 'var(--mc-muted)',
                      }}
                    >
                      {tr.overallBand !== null ? `Band ${tr.overallBand.toFixed(1)}` : `${tr.completedSkillCount}/4`}
                    </span>
                  </div>
                  <div className="font-mono-num flex flex-wrap gap-2 text-xs font-bold">
                    <span style={{ color: 'var(--mc-listening)' }}>
                      L: {tr.listening ? `${tr.listening.band.toFixed(1)} (${tr.listening.correct}/${tr.listening.total})` : '—'}
                    </span>
                    <span style={{ color: 'var(--mc-reading)' }}>
                      R: {tr.reading ? `${tr.reading.band.toFixed(1)} (${tr.reading.correct}/${tr.reading.total})` : '—'}
                    </span>
                    <span style={{ color: 'var(--mc-writing)' }}>
                      W: {tr.writing ? tr.writing.overallBand.toFixed(1) : '—'}
                    </span>
                    <span style={{ color: 'var(--mc-speaking)' }}>
                      S: {tr.speaking ? tr.speaking.overallBand.toFixed(1) : '—'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Attempt History Table */}
      <section className="mc-card mc-enter mc-stagger-4 mt-5 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
            Attempt Log
          </h2>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter history by skill">
            {(['all', 'listening', 'reading', 'writing', 'speaking'] as const).map((sk) => (
              <button
                key={sk}
                type="button"
                aria-pressed={skillFilter === sk}
                onClick={() => setSkillFilter(sk)}
                className="min-h-[36px] rounded-full border px-3 py-1 text-xs font-bold capitalize"
                style={{
                  borderColor: skillFilter === sk ? 'var(--mc-brand)' : 'var(--mc-border)',
                  backgroundColor: skillFilter === sk ? 'var(--mc-brand)' : 'transparent',
                  color: skillFilter === sk ? '#fff' : 'var(--mc-muted)',
                }}
              >
                {sk}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-4 flex flex-col items-center rounded-xl p-6 text-center text-xs" style={{ backgroundColor: 'var(--mc-surface-muted)', color: 'var(--mc-muted)' }}>
            <Mascot pose="progress" size={112} motion="idle" className="mb-2" />
            <p className="font-semibold">No attempts recorded yet.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => onNavigate('listening')} className="min-h-[38px] rounded-xl px-3.5 py-2 text-xs font-bold text-white" style={{ backgroundColor: 'var(--mc-listening)' }}>Try Listening</button>
              <button type="button" onClick={() => onNavigate('reading')} className="min-h-[38px] rounded-xl px-3.5 py-2 text-xs font-bold text-white" style={{ backgroundColor: 'var(--mc-reading)' }}>Try Reading</button>
              <button type="button" onClick={() => onNavigate('writing')} className="min-h-[38px] rounded-xl px-3.5 py-2 text-xs font-bold text-white" style={{ backgroundColor: 'var(--mc-writing)' }}>Try Writing AI</button>
            </div>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <thead>
                <tr style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                  <th className="border px-3 py-2" style={{ borderColor: 'var(--mc-border)' }}>Date</th>
                  <th className="border px-3 py-2" style={{ borderColor: 'var(--mc-border)' }}>Skill</th>
                  <th className="border px-3 py-2" style={{ borderColor: 'var(--mc-border)' }}>Title</th>
                  <th className="border px-3 py-2" style={{ borderColor: 'var(--mc-border)' }}>Mode</th>
                  <th className="border px-3 py-2" style={{ borderColor: 'var(--mc-border)' }}>Score / Band</th>
                  <th className="border px-3 py-2" style={{ borderColor: 'var(--mc-border)' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((att) => {
                  const meta = SKILL_META[att.skill];
                  return (
                    <tr key={att.id}>
                      <td className="font-mono-num border px-3 py-2 whitespace-nowrap" style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}>
                        {new Date(att.timestamp).toLocaleDateString()}
                      </td>
                      <td className="border px-3 py-2" style={{ borderColor: 'var(--mc-border)' }}>
                        <span className="rounded-full px-2 py-0.5 text-xs font-bold uppercase" style={{ backgroundColor: meta.soft, color: meta.color }}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="border px-3 py-2 font-medium" style={{ borderColor: 'var(--mc-border)' }}>{att.title}</td>
                      <td className="border px-3 py-2 capitalize" style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}>{att.mode}</td>
                      <td className="font-mono-num border px-3 py-2 font-bold" style={{ borderColor: 'var(--mc-border)' }}>
                        Band {att.band.toFixed(1)}
                        {att.rawTotal ? ` (${att.rawCorrect}/${att.rawTotal})` : ''}
                      </td>
                      <td className="border px-3 py-2" style={{ borderColor: 'var(--mc-border)' }}>
                        <div className="flex gap-1.5">
                          {att.aiSummary && (
                            <button
                              type="button"
                              onClick={() => onViewAiReport(att)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold"
                              style={{ backgroundColor: 'var(--mc-brass-soft)', color: 'var(--mc-brass)' }}
                            >
                              <Sparkles className="h-3 w-3" />
                              Report
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onNavigate(att.skill)}
                            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-bold"
                            style={{ borderColor: 'var(--mc-border)' }}
                          >
                            <RotateCcw className="h-3 w-3" />
                            Retry
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function BandTrendChart({ points, targetBand }: { points: AttemptRecord[]; targetBand: number }) {
  const w = 520;
  const h = 150;
  const padX = 32;
  const padY = 18;
  const plotW = w - padX * 2;
  const plotH = h - padY * 2;
  const toX = (i: number) => padX + (i / Math.max(1, points.length - 1)) * plotW;
  const toY = (band: number) => padY + plotH - (Math.max(0, Math.min(9, band)) / 9) * plotH;
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.band).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-3 h-auto w-full" role="img" aria-label="Band score trend line chart">
      {[3, 5, 7, 9].map((tick) => (
        <g key={tick}>
          <line x1={padX} y1={toY(tick)} x2={w - padX} y2={toY(tick)} stroke="currentColor" strokeOpacity="0.12" />
          <text x={padX - 6} y={toY(tick) + 4} textAnchor="end" fontSize="10" fill="currentColor" opacity="0.6">
            {tick}
          </text>
        </g>
      ))}
      <line
        x1={padX}
        y1={toY(targetBand)}
        x2={w - padX}
        y2={toY(targetBand)}
        stroke="var(--mc-brass)"
        strokeDasharray="4 4"
        strokeWidth="1.5"
      />
      <path d={linePath} fill="none" stroke="var(--mc-brand)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p, i) => (
        <circle key={p.id} cx={toX(i)} cy={toY(p.band)} r="4" fill="var(--mc-surface)" stroke="var(--mc-brand)" strokeWidth="2">
          <title>{`${p.skill} · Band ${p.band.toFixed(1)}`}</title>
        </circle>
      ))}
    </svg>
  );
}
