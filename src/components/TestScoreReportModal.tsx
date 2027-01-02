import { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Headphones,
  Mic,
  PenLine,
  Play,
  X,
  XCircle,
} from 'lucide-react';
import type { SkillId } from '../types/ielts';
import type { SpeakingEvaluationResult, WritingEvaluationResult } from '../utils/aiParser';
import type { AttemptRecord, ObjectiveSkillSummary, TestScoreSummary } from '../utils/historyStore';

interface TestScoreReportModalProps {
  open: boolean;
  summary: TestScoreSummary | null;
  onClose: () => void;
  onOpenSkill: (series: number, test: number, skill: SkillId, part: number) => void;
  onViewAiReport: (att: AttemptRecord) => void;
}

function parseTestLabel(testId: string): { series: number; test: number; label: string } {
  const m = /^ac-s(\d+)-t(\d+)$/.exec(testId);
  if (m) {
    const series = Number(m[1]);
    const test = Number(m[2]);
    return { series, test, label: `IELTS BOOK ${series} · Test ${test}` };
  }
  return { series: 1, test: 1, label: testId };
}

function ObjectiveSection({
  title,
  accent,
  soft,
  data,
  showUnansweredKey,
  onLaunch,
}: {
  title: string;
  accent: string;
  soft: string;
  data: ObjectiveSkillSummary;
  showUnansweredKey: boolean;
  onLaunch: () => void;
}) {
  const [tableOpen, setTableOpen] = useState(true);
  const qrs = data.questionResults ?? [];

  return (
    <section
      className="rounded-2xl border p-4"
      style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display flex items-center gap-2 text-lg font-bold" style={{ color: accent }}>
            {title}
          </h3>
          <p className="font-mono-num mt-1 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
            Band <strong style={{ color: accent }}>{data.band.toFixed(1)}</strong> · {data.correct} correct · {data.wrong} wrong · {data.unanswered} unanswered ({data.correct}/{data.total})
          </p>
        </div>
        <div className="flex items-center gap-2">
          {qrs.length > 0 && (
            <button
              type="button"
              onClick={() => setTableOpen((v) => !v)}
              className="inline-flex min-h-[36px] items-center rounded-xl border px-3 text-xs font-bold"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
            >
              {tableOpen ? 'Hide table' : 'Show table'}
            </button>
          )}
          <button
            type="button"
            onClick={onLaunch}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-3 text-xs font-extrabold text-white"
            style={{ backgroundColor: accent }}
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Open</span>
          </button>
        </div>
      </div>

      {/* 40-question visual inline strip (all questions visible at a glance!) */}
      {qrs.length > 0 ? (
        <>
          <div
            className="mt-4 grid grid-cols-10 gap-1 sm:grid-cols-20"
            aria-label={`${title} 40-question result strip`}
          >
            {qrs.map((q) => {
              const isUnanswered = q.status === 'unanswered';
              const bg = q.ok ? '#16a34a' : isUnanswered ? 'var(--mc-surface-muted)' : '#dc2626';
              const border = q.ok ? '#15803d' : isUnanswered ? 'var(--mc-border)' : '#b91c1c';
              const color = q.ok || !isUnanswered ? '#ffffff' : 'var(--mc-muted)';
              return (
                <span
                  key={q.n}
                  title={`Q${q.n}: ${q.ok ? 'Correct' : isUnanswered ? 'Unanswered' : `Wrong (${q.u})`}`}
                  className="font-mono-num flex h-6 items-center justify-center rounded-md border text-xs font-bold"
                  style={{ backgroundColor: bg, borderColor: border, color }}
                >
                  {q.n}
                </span>
              );
            })}
          </div>

          {tableOpen && (
            <div className="mt-4 max-h-72 overflow-auto rounded-xl border" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}>
              <table className="w-full min-w-[360px] border-collapse text-left text-xs">
                <thead className="sticky top-0" style={{ backgroundColor: soft }}>
                  <tr>
                    <th className="border-b px-3 py-2 font-extrabold" style={{ borderColor: 'var(--mc-border)', color: accent }}>Q#</th>
                    <th className="border-b px-3 py-2 font-extrabold" style={{ borderColor: 'var(--mc-border)', color: accent }}>My Answer</th>
                    <th className="border-b px-3 py-2 font-extrabold" style={{ borderColor: 'var(--mc-border)', color: accent }}>Correct Answer</th>
                  </tr>
                </thead>
                <tbody>
                  {qrs.map((q) => {
                    const isUnanswered = q.status === 'unanswered';
                    const hideKey = isUnanswered && !showUnansweredKey;
                    return (
                      <tr key={q.n} className="border-b last:border-b-0" style={{ borderColor: 'var(--mc-border)' }}>
                        <td className="font-mono-num whitespace-nowrap px-3 py-2 font-bold">
                          <span className="inline-flex items-center gap-1">
                            {q.ok ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            ) : isUnanswered ? (
                              <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--mc-muted)' }} />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                            )}
                            {q.n}
                          </span>
                        </td>
                        <td
                          className="px-3 py-2 font-semibold"
                          style={{
                            color: q.ok ? '#15803d' : isUnanswered ? 'var(--mc-muted)' : '#b91c1c',
                          }}
                        >
                          {q.u || '—'}
                        </td>
                        <td className="px-3 py-2 font-mono-num font-semibold" style={{ color: 'var(--mc-text)' }}>
                          {hideKey ? (
                            <span className="italic" style={{ color: 'var(--mc-muted)' }}>Hidden</span>
                          ) : (
                            q.c
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <p
          className="mt-3 rounded-xl border px-3 py-2 text-xs"
          style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-muted)' }}
        >
          Per-question line-by-line snapshot will appear here the next time you submit this {title.toLowerCase()} test.
        </p>
      )}
    </section>
  );
}

function CriterionChips({
  pairs,
  color,
}: {
  pairs: Array<[string, number]>;
  color: string;
}) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {pairs.map(([label, band]) => (
        <span
          key={label}
          className="font-mono-num rounded-lg border px-2 py-1 text-xs font-bold"
          style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
        >
          {label}: <span style={{ color }}>{band.toFixed(1)}</span>
        </span>
      ))}
    </div>
  );
}

export function TestScoreReportModal({
  open,
  summary,
  onClose,
  onOpenSkill,
  onViewAiReport,
}: TestScoreReportModalProps) {
  const [showUnansweredKey, setShowUnansweredKey] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !summary) return null;

  const parsed = parseTestLabel(summary.testId);
  const w1Summary = summary.writing?.task1Attempt?.aiSummary as WritingEvaluationResult | undefined;
  const w2Summary = summary.writing?.task2Attempt?.aiSummary as WritingEvaluationResult | undefined;
  const sFullSummary = summary.speaking?.fullAttempt?.aiSummary as SpeakingEvaluationResult | undefined;
  const s1Summary = summary.speaking?.part1Attempt?.aiSummary as SpeakingEvaluationResult | undefined;
  const s2Summary = summary.speaking?.part2Attempt?.aiSummary as SpeakingEvaluationResult | undefined;
  const s3Summary = summary.speaking?.part3Attempt?.aiSummary as SpeakingEvaluationResult | undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${parsed.label} Full Score Report`}
        className="mc-sheet mc-glass-sheet flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl"
        style={{ color: 'var(--mc-text)' }}
      >
        {/* Modal Header */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-4 sm:px-6"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
              <ClipboardList className="h-3.5 w-3.5 shrink-0" />
              <span>Full Test Score Report</span>
            </p>
            <h2 className="font-display truncate text-lg font-extrabold">{parsed.label}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close score report"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition hover:opacity-80"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
          {/* Top Overall Hero + 4 Skill Tiles */}
          <div className="grid gap-4 sm:grid-cols-5">
            <div
              className="flex flex-col items-center justify-center rounded-2xl border p-4 text-center sm:col-span-1"
              style={{ borderColor: 'var(--mc-brand)', backgroundColor: 'var(--mc-brand-soft)' }}
            >
              <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
                Overall
              </span>
              <span className="font-display mt-1 text-3xl font-extrabold" style={{ color: 'var(--mc-brand)' }}>
                {summary.overallBand !== null ? summary.overallBand.toFixed(1) : '—'}
              </span>
              <span className="font-mono-num mt-1 text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>
                {summary.completedSkillCount}/4 skills
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:col-span-4 sm:grid-cols-4 sm:gap-4">
              {([
                {
                  id: 'listening' as const,
                  label: 'Listening',
                  Icon: Headphones,
                  color: 'var(--mc-listening)',
                  band: summary.listening?.band,
                  sub: summary.listening ? `${summary.listening.correct}/${summary.listening.total}` : 'Not taken',
                },
                {
                  id: 'reading' as const,
                  label: 'Reading',
                  Icon: BookOpen,
                  color: 'var(--mc-reading)',
                  band: summary.reading?.band,
                  sub: summary.reading ? `${summary.reading.correct}/${summary.reading.total}` : 'Not taken',
                },
                {
                  id: 'writing' as const,
                  label: 'Writing',
                  Icon: PenLine,
                  color: 'var(--mc-writing)',
                  band: summary.writing?.overallBand,
                  sub: summary.writing ? (summary.writing.isComplete ? 'T1 + T2 (1:2)' : 'Provisional') : 'Not taken',
                },
                {
                  id: 'speaking' as const,
                  label: 'Speaking',
                  Icon: Mic,
                  color: 'var(--mc-speaking)',
                  band: summary.speaking?.overallBand,
                  sub: summary.speaking ? (summary.speaking.isComplete ? 'Parts 1–3' : 'Provisional') : 'Not taken',
                },
              ]).map(({ id, label, Icon, color, band, sub }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onOpenSkill(parsed.series, parsed.test, id, 1)}
                  className="flex flex-col items-start rounded-2xl border p-4 text-left transition hover:opacity-90"
                  style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
                >
                  <span className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color }}>
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </span>
                  <span className="font-display mt-2 text-lg font-extrabold" style={{ color: band !== undefined ? color : 'var(--mc-muted)' }}>
                    {band !== undefined ? band.toFixed(1) : '—'}
                  </span>
                  <span className="font-mono-num mt-1 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
                    {sub}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Toggle for unanswered answer keys (matches Jumpinto convenience) */}
          {(summary.listening?.questionResults?.length || summary.reading?.questionResults?.length) ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold" style={{ color: 'var(--mc-text)' }}>
              <input
                type="checkbox"
                checked={showUnansweredKey}
                onChange={(e) => setShowUnansweredKey(e.target.checked)}
                className="h-4 w-4 accent-[#168053]"
              />
              <span>Show answers for unanswered questions</span>
            </label>
          ) : null}

          {/* Listening 40-question Strip + Line-by-Line Table */}
          {summary.listening && (
            <ObjectiveSection
              title="Listening"
              accent="var(--mc-listening)"
              soft="var(--mc-listening-soft)"
              data={summary.listening}
              showUnansweredKey={showUnansweredKey}
              onLaunch={() => onOpenSkill(parsed.series, parsed.test, 'listening', 1)}
            />
          )}

          {/* Reading 40-question Strip + Line-by-Line Table */}
          {summary.reading && (
            <ObjectiveSection
              title="Reading"
              accent="var(--mc-reading)"
              soft="var(--mc-reading-soft)"
              data={summary.reading}
              showUnansweredKey={showUnansweredKey}
              onLaunch={() => onOpenSkill(parsed.series, parsed.test, 'reading', 1)}
            />
          )}

          {/* Writing Combined Breakdown (official 1/3 T1 + 2/3 T2) */}
          {summary.writing && (
            <section
              className="rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold" style={{ color: 'var(--mc-writing)' }}>
                    Writing
                  </h3>
                  <p className="font-mono-num mt-1 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
                    Overall Writing Band: <strong style={{ color: 'var(--mc-writing)' }}>{summary.writing.overallBand.toFixed(1)}</strong>
                    {summary.writing.isComplete && summary.writing.weightedRaw !== null
                      ? ` · (${summary.writing.task1Band?.toFixed(1)} + 2×${summary.writing.task2Band?.toFixed(1)}) / 3 = ${summary.writing.weightedRaw.toFixed(2)}`
                      : ' · Complete both tasks for official 1:2 weighting'}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {([
                  { label: 'Task 1 (1/3 weight)', band: summary.writing.task1Band, ai: w1Summary, att: summary.writing.task1Attempt, taskNum: 1 },
                  { label: 'Task 2 (2/3 weight)', band: summary.writing.task2Band, ai: w2Summary, att: summary.writing.task2Attempt, taskNum: 2 },
                ]).map((t) => (
                  <div
                    key={t.label}
                    className="rounded-xl border p-4"
                    style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold" style={{ color: 'var(--mc-text)' }}>{t.label}</span>
                      <span className="font-mono-num text-sm font-extrabold" style={{ color: t.band !== null ? 'var(--mc-writing)' : 'var(--mc-muted)' }}>
                        {t.band !== null ? `Band ${t.band.toFixed(1)}` : '—'}
                      </span>
                    </div>
                    {t.ai && (
                      <CriterionChips
                        color="var(--mc-writing)"
                        pairs={[
                          ['TA/TR', t.ai.criteria.task_achievement_or_response.band],
                          ['CC', t.ai.criteria.coherence_and_cohesion.band],
                          ['LR', t.ai.criteria.lexical_resource.band],
                          ['GRA', t.ai.criteria.grammatical_range_and_accuracy.band],
                        ]}
                      />
                    )}
                    <div className="mt-3 flex gap-2">
                      {t.att?.aiSummary && (
                        <button
                          type="button"
                          onClick={() => onViewAiReport(t.att!)}
                          className="min-h-[36px] rounded-xl px-3 text-xs font-extrabold text-white"
                          style={{ backgroundColor: 'var(--mc-writing)' }}
                        >
                          Open Review
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenSkill(parsed.series, parsed.test, 'writing', t.taskNum)}
                        className="min-h-[36px] rounded-xl border px-3 text-xs font-bold"
                        style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                      >
                        Go to Task {t.taskNum}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Speaking Combined Breakdown (Parts 1–3) */}
          {summary.speaking && (
            <section
              className="rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold" style={{ color: 'var(--mc-speaking)' }}>
                    Speaking
                  </h3>
                  <p className="font-mono-num mt-1 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
                    Overall Speaking Band: <strong style={{ color: 'var(--mc-speaking)' }}>{summary.speaking.overallBand.toFixed(1)}</strong>
                    {summary.speaking.fullBand !== null
                      ? ' · Full 3-Part evaluation'
                      : summary.speaking.isComplete
                        ? ` · Average of Parts 1–3 (${summary.speaking.rawAvg.toFixed(2)})`
                        : ' · Provisional (finish all 3 parts)'}
                  </p>
                </div>
                {summary.speaking.fullAttempt?.aiSummary && (
                  <button
                    type="button"
                    onClick={() => onViewAiReport(summary.speaking!.fullAttempt!)}
                    className="min-h-[36px] rounded-xl px-3 text-xs font-extrabold text-white"
                    style={{ backgroundColor: 'var(--mc-speaking)' }}
                  >
                    Open Full Review
                  </button>
                )}
              </div>

              {sFullSummary && (
                <CriterionChips
                  color="var(--mc-speaking)"
                  pairs={[
                    ['FC', sFullSummary.criteria.fluency_and_coherence.band],
                    ['LR', sFullSummary.criteria.lexical_resource.band],
                    ['GRA', sFullSummary.criteria.grammatical_range_and_accuracy.band],
                    ['P (est.)', sFullSummary.criteria.pronunciation_estimated.band],
                  ]}
                />
              )}

              <div className="mt-4 grid gap-2 sm:grid-cols-3 sm:gap-4">
                {([
                  { num: 1, band: summary.speaking.part1Band, ai: s1Summary, att: summary.speaking.part1Attempt },
                  { num: 2, band: summary.speaking.part2Band, ai: s2Summary, att: summary.speaking.part2Attempt },
                  { num: 3, band: summary.speaking.part3Band, ai: s3Summary, att: summary.speaking.part3Attempt },
                ]).map((p) => (
                  <div
                    key={p.num}
                    className="rounded-xl border p-4"
                    style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold">Part {p.num}</span>
                      <span className="font-mono-num text-sm font-extrabold" style={{ color: p.band !== null ? 'var(--mc-speaking)' : 'var(--mc-muted)' }}>
                        {p.band !== null ? `Band ${p.band.toFixed(1)}` : '—'}
                      </span>
                    </div>
                    {p.ai && (
                      <CriterionChips
                        color="var(--mc-speaking)"
                        pairs={[
                          ['FC', p.ai.criteria.fluency_and_coherence.band],
                          ['LR', p.ai.criteria.lexical_resource.band],
                          ['GRA', p.ai.criteria.grammatical_range_and_accuracy.band],
                          ['P', p.ai.criteria.pronunciation_estimated.band],
                        ]}
                      />
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {p.att?.aiSummary && (
                        <button
                          type="button"
                          onClick={() => onViewAiReport(p.att!)}
                          className="min-h-[36px] rounded-xl px-3 text-xs font-extrabold text-white"
                          style={{ backgroundColor: 'var(--mc-speaking)' }}
                        >
                          Review
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenSkill(parsed.series, parsed.test, 'speaking', p.num)}
                        className="min-h-[36px] rounded-xl border px-3 text-xs font-bold"
                        style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                      >
                        Part {p.num}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
