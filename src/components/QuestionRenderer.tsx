import { Flag, CheckCircle2, XCircle, MapPin } from 'lucide-react';
import { parseInlineTokens } from '../data/contentAdapter';
import type { NormalizedQuestion, NormalizedQuestionGroup, PracticeMode } from '../types/ielts';
import { gradeAnswer, normalizeMultiSelect } from '../utils/answerNormalizer';

interface QuestionGroupRendererProps {
  group: NormalizedQuestionGroup;
  answers: Record<number, string>;
  onChangeAnswer: (qNum: number, value: string) => void;
  flagged: Set<number>;
  onToggleFlag: (qNum: number) => void;
  activeQ: number;
  onFocusQ: (qNum: number) => void;
  submitted: boolean;
  mode: PracticeMode;
  guidedMode: boolean;
  onLocateEvidence?: (qNum: number, gid: string) => void;
  accentVar: string; // e.g. 'var(--mc-listening)' or 'var(--mc-reading)'
  softVar: string;
}

export function QuestionGroupRenderer({
  group,
  answers,
  onChangeAnswer,
  flagged,
  onToggleFlag,
  activeQ,
  onFocusQ,
  submitted,
  mode,
  guidedMode,
  onLocateEvidence,
  accentVar,
  softVar,
}: QuestionGroupRendererProps) {
  const showClueButton = (mode === 'practice' && guidedMode) || submitted;
  const qMap = new Map(group.questions.map((q) => [q.number, q]));

  function gradeFor(q: NormalizedQuestion) {
    if (!submitted) return null;
    return gradeAnswer(answers[q.number] ?? '', {
      accepted: q.acceptedVariants,
      maxWords: q.maxWords,
      isMultiSelect: q.type === 'mcq-multi',
    });
  }

  return (
    <div
      className="rounded-2xl border p-4 sm:p-5"
      style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
    >
      <div className="mb-3">
        <h2 className="text-xs font-extrabold uppercase tracking-wide sm:text-sm" style={{ color: accentVar }}>
          {group.title}
        </h2>
        {group.instruction && (
          <p className="mt-0.5 text-xs" style={{ color: 'var(--mc-muted)' }}>
            {group.instruction}
          </p>
        )}
      </div>

      {/* Optional Word Bank (Matching / Summary Given List) */}
      {group.wordBank && group.wordBank.length > 0 && group.type !== 'map-labeling' && (
        <div
          className="mb-4 rounded-xl border p-3 text-xs"
          style={{ backgroundColor: 'var(--mc-surface-muted)', borderColor: 'var(--mc-border)' }}
        >
          <p className="mb-1.5 font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
            Options List
          </p>
          <div className="flex flex-wrap gap-2">
            {group.wordBank.map((opt) => (
              <span
                key={opt.value}
                className="rounded-md border px-2 py-1 font-medium"
                style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
              >
                {opt.label}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Optional SVG Map / Plan or Authorized Diagram Image */}
      {(group.imageUrl || group.type === 'map-labeling') && (
        <div
          className="mb-4 rounded-xl border p-3"
          style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
        >
          {group.imageUrl ? (
            <img
              src={group.imageUrl}
              alt={group.title}
              className="mx-auto max-h-72 w-auto rounded-lg object-contain"
            />
          ) : (
            <HarbourMapSvg />
          )}
        </div>
      )}

      {/* Specialized Table Completion Grid */}
      {group.type === 'input-table' && group.tableRows && group.tableRows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[440px] border-collapse text-left text-xs sm:text-sm">
            {group.headers && (
              <thead>
                <tr>
                  {group.headers.map((h) => (
                    <th
                      key={h}
                      className="border px-3 py-2 font-bold"
                      style={{ backgroundColor: 'var(--mc-surface-muted)', borderColor: 'var(--mc-border)' }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {group.tableRows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="border px-3 py-2.5 align-middle"
                      style={{ borderColor: 'var(--mc-border)' }}
                    >
                      {cell.kind === 'example' && (
                        <span
                          className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold italic"
                          style={{
                            borderColor: 'var(--mc-border)',
                            backgroundColor: 'var(--mc-surface-muted)',
                            color: 'var(--mc-muted)',
                          }}
                        >
                          Ex: {cell.text}
                        </span>
                      )}
                      {cell.kind === 'text' && <span>{cell.text}</span>}
                      {cell.kind === 'input' && cell.questionNumber && (() => {
                        const q = qMap.get(cell.questionNumber);
                        const g = q ? gradeFor(q) : null;
                        return (
                          <div
                            id={`mc-q-${cell.questionNumber}`}
                            data-question-number={cell.questionNumber}
                            onClick={() => onFocusQ(cell.questionNumber!)}
                            className="space-y-1"
                          >
                            <div className="flex items-center gap-1.5">
                              <span
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold"
                                style={{
                                  backgroundColor:
                                    activeQ === cell.questionNumber ? accentVar : 'var(--mc-surface-muted)',
                                  color: activeQ === cell.questionNumber ? '#fff' : 'var(--mc-text)',
                                }}
                              >
                                {cell.questionNumber}
                              </span>
                              <input
                                type="text"
                                spellCheck={false}
                                disabled={submitted}
                                aria-label={`Question ${cell.questionNumber}`}
                                placeholder={cell.placeholder ?? 'Answer'}
                                value={answers[cell.questionNumber] ?? ''}
                                onChange={(e) => onChangeAnswer(cell.questionNumber!, e.target.value)}
                                className="w-full rounded-md border px-2 py-1 text-xs sm:text-sm"
                                style={{
                                  borderColor: g
                                    ? g.isCorrect
                                      ? '#16a34a'
                                      : '#dc2626'
                                    : 'var(--mc-border)',
                                  backgroundColor: 'var(--mc-bg)',
                                  color: 'var(--mc-text)',
                                }}
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleFlag(cell.questionNumber!);
                                }}
                                aria-label={`Flag question ${cell.questionNumber}`}
                                aria-pressed={flagged.has(cell.questionNumber!)}
                                className="shrink-0 rounded p-1"
                                style={{
                                  color: flagged.has(cell.questionNumber!) ? '#d97706' : 'var(--mc-muted)',
                                }}
                              >
                                <Flag className="h-3.5 w-3.5" fill={flagged.has(cell.questionNumber!) ? 'currentColor' : 'none'} />
                              </button>
                            </div>
                            {g && q && (
                              <p className="text-[11px] font-semibold" style={{ color: g.isCorrect ? '#16a34a' : '#dc2626' }}>
                                {g.isCorrect ? 'Correct' : `Key: ${q.acceptedVariants.join(' | ')}`}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-3">
          {group.questions.map((q) => {
            const g = gradeFor(q);
            const active = activeQ === q.number;
            const isFlagged = flagged.has(q.number);
            const val = answers[q.number] ?? '';
            const selectedMulti = q.type === 'mcq-multi' && val
              ? new Set(normalizeMultiSelect(val).split(',').filter(Boolean))
              : new Set<string>();

            function toggleMultiOption(letter: string) {
              const next = new Set(selectedMulti);
              if (next.has(letter)) {
                next.delete(letter);
              } else {
                const limit = q.chooseCount ?? 2;
                if (next.size >= limit) {
                  // Replace oldest selection cleanly when user picks beyond limit
                  const first = next.values().next().value;
                  if (first) next.delete(first);
                }
                next.add(letter);
              }
              onChangeAnswer(q.number, Array.from(next).sort().join(','));
            }

            return (
              <div
                key={q.number}
                id={`mc-q-${q.number}`}
                data-question-number={q.number}
                onClick={() => onFocusQ(q.number)}
                className="rounded-xl border p-3.5 transition"
                style={{
                  backgroundColor: 'var(--mc-bg)',
                  borderColor: g
                    ? g.isCorrect
                      ? '#16a34a'
                      : '#dc2626'
                    : active
                      ? accentVar
                      : 'var(--mc-border)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-medium leading-relaxed">
                    <span
                      className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold"
                      style={{
                        backgroundColor: active ? accentVar : 'var(--mc-surface-muted)',
                        color: active ? '#fff' : 'var(--mc-text)',
                      }}
                    >
                      {q.number}
                    </span>
                    <PromptWithExamples raw={q.prompt} />
                    {q.suffix && (
                      <span className="ml-1.5 text-xs" style={{ color: 'var(--mc-muted)' }}>
                        {q.suffix}
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {showClueButton && q.evidenceGid && onLocateEvidence && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onLocateEvidence(q.number, q.evidenceGid!);
                        }}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold"
                        style={{ backgroundColor: softVar, color: accentVar }}
                      >
                        <MapPin className="h-3 w-3" />
                        Clue
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFlag(q.number);
                      }}
                      aria-label={isFlagged ? `Unflag question ${q.number}` : `Flag question ${q.number} for review`}
                      aria-pressed={isFlagged}
                      title="Flag for review"
                      className="rounded-md border p-1 transition"
                      style={{
                        borderColor: isFlagged ? '#d97706' : 'var(--mc-border)',
                        color: isFlagged ? '#d97706' : 'var(--mc-muted)',
                      }}
                    >
                      <Flag className="h-3.5 w-3.5" fill={isFlagged ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>

                {/* Renderer Switch across ALL IELTS question types */}
                {(q.type === 'input-note' ||
                  q.type === 'input-summary' ||
                  q.type === 'input-sentence' ||
                  q.type === 'input-table') && (
                  <input
                    type="text"
                    spellCheck={false}
                    disabled={submitted}
                    aria-label={`Answer for question ${q.number}`}
                    placeholder={q.placeholder ?? (q.maxWords ? `Max ${q.maxWords} word(s)` : 'Type your answer')}
                    value={val}
                    onChange={(e) => onChangeAnswer(q.number, e.target.value)}
                    className="mt-2.5 w-full rounded-lg border px-3 py-2 text-sm"
                    style={{
                      borderColor: 'var(--mc-border)',
                      backgroundColor: 'var(--mc-surface)',
                      color: 'var(--mc-text)',
                    }}
                  />
                )}

                {(q.type === 'select-given-list' ||
                  q.type === 'select-summary-given-list' ||
                  q.type === 'map-labeling') &&
                  q.options && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Select answer for question ${q.number}`}
                        disabled={submitted}
                        value={val}
                        onChange={(e) => onChangeAnswer(q.number, e.target.value)}
                        className="min-w-[160px] rounded-lg border px-3 py-2 text-sm font-semibold"
                        style={{
                          borderColor: 'var(--mc-border)',
                          backgroundColor: 'var(--mc-surface)',
                          color: 'var(--mc-text)',
                        }}
                      >
                        <option value="">Choose an option…</option>
                        {q.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                {(q.type === 'tfng' || q.type === 'ynng') && q.options && (
                  <div className="mt-2.5 flex flex-wrap gap-2" role="radiogroup" aria-label={`Question ${q.number}`}>
                    {q.options.map((opt) => {
                      const selected = val === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition"
                          style={{
                            borderColor: selected ? accentVar : 'var(--mc-border)',
                            backgroundColor: selected ? softVar : 'var(--mc-surface)',
                            color: selected ? accentVar : 'var(--mc-text)',
                          }}
                        >
                          <input
                            type="radio"
                            name={`mc-q-${q.number}`}
                            disabled={submitted}
                            checked={selected}
                            onChange={() => onChangeAnswer(q.number, opt.value)}
                            className="sr-only"
                          />
                          {opt.label}
                        </label>
                      );
                    })}
                  </div>
                )}

                {q.type === 'mcq-single' && q.options && (
                  <div className="mt-2.5 space-y-1.5" role="radiogroup" aria-label={`Question ${q.number}`}>
                    {q.options.map((opt) => {
                      const selected = val === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition sm:text-sm"
                          style={{
                            borderColor: selected ? accentVar : 'var(--mc-border)',
                            backgroundColor: selected ? softVar : 'var(--mc-surface)',
                            color: selected ? accentVar : 'var(--mc-text)',
                          }}
                        >
                          <input
                            type="radio"
                            name={`mc-q-${q.number}`}
                            disabled={submitted}
                            checked={selected}
                            onChange={() => onChangeAnswer(q.number, opt.value)}
                          />
                          <span>{opt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {q.type === 'mcq-multi' && q.options && (
                  <div className="mt-2.5 space-y-1.5" role="group" aria-label={`Question ${q.number} select ${q.chooseCount ?? 2}`}>
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--mc-muted)' }}>
                      Select exactly {q.chooseCount ?? 2} options ({selectedMulti.size} selected).
                    </p>
                    {q.options.map((opt) => {
                      const selected = selectedMulti.has(opt.value.toUpperCase());
                      return (
                        <label
                          key={opt.value}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition sm:text-sm"
                          style={{
                            borderColor: selected ? accentVar : 'var(--mc-border)',
                            backgroundColor: selected ? softVar : 'var(--mc-surface)',
                            color: selected ? accentVar : 'var(--mc-text)',
                          }}
                        >
                          <input
                            type="checkbox"
                            disabled={submitted}
                            checked={selected}
                            onChange={() => toggleMultiOption(opt.value.toUpperCase())}
                          />
                          <span>{opt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* Post-Submit Inline Feedback */}
                {g && (
                  <div
                    className="mt-2.5 flex items-start gap-2 rounded-lg p-2.5 text-xs"
                    style={{ backgroundColor: 'var(--mc-surface-muted)' }}
                  >
                    {g.isCorrect ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    )}
                    <div>
                      <p className="font-bold">
                        {g.isCorrect
                          ? 'Correct!'
                          : g.status === 'over-limit'
                            ? `Over word limit (${g.wordCount} > ${q.maxWords}) · Key: ${q.acceptedVariants.join(' | ')}`
                            : `Accepted: ${q.acceptedVariants.join(' | ')}`}
                      </p>
                      {q.explanation && (
                        <p className="mt-0.5" style={{ color: 'var(--mc-muted)' }}>
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Renders prompt text while turning `<input=EXAMPLE>` tags into read-only example badges. */
function PromptWithExamples({ raw }: { raw: string }) {
  const segments = parseInlineTokens(raw);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.kind === 'example' ? (
          <span
            key={idx}
            className="mx-1 inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-semibold italic"
            style={{
              borderColor: 'var(--mc-border)',
              backgroundColor: 'var(--mc-surface-muted)',
              color: 'var(--mc-muted)',
            }}
          >
            {seg.value}
          </span>
        ) : (
          <span key={idx}>{seg.value}</span>
        )
      )}
    </>
  );
}

/** Crisp inline SVG schematic map (zero copyright, scales cleanly in Dark & High Contrast modes). */
function HarbourMapSvg() {
  return (
    <svg
      viewBox="0 0 400 210"
      className="mx-auto h-auto w-full max-w-md"
      role="img"
      aria-label="West Pier schematic site map with labeled positions A through E"
    >
      <rect x="0" y="0" width="400" height="210" rx="10" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
      {/* Water / Jetty */}
      <rect x="12" y="12" width="376" height="32" rx="6" fill="#0d8094" fillOpacity="0.18" />
      <text x="200" y="32" textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor" opacity="0.8">
        HARBOUR WATERFRONT &amp; JETTY
      </text>
      {/* Central Courtyard */}
      <rect x="145" y="75" width="110" height="60" rx="8" fill="#1a7347" fillOpacity="0.18" stroke="currentColor" strokeOpacity="0.3" />
      <text x="200" y="109" textAnchor="middle" fontSize="10" fontWeight="600" fill="currentColor">
        Courtyard
      </text>
      {/* East Entrance */}
      <rect x="18" y="168" width="364" height="28" rx="4" fill="currentColor" fillOpacity="0.08" />
      <text x="200" y="186" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">
        MAIN EAST ROAD &amp; ENTRANCE
      </text>
      {/* Positions A–E */}
      {[
        { label: 'A', x: 70, y: 128 },
        { label: 'B', x: 200, y: 148 },
        { label: 'C', x: 295, y: 80 },
        { label: 'D', x: 70, y: 74 },
        { label: 'E', x: 332, y: 135 },
      ].map((p) => (
        <g key={p.label}>
          <rect
            x={p.x - 22}
            y={p.y - 16}
            width="44"
            height="32"
            rx="6"
            fill="currentColor"
            fillOpacity="0.1"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize="13" fontWeight="800" fill="currentColor">
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  );
}
