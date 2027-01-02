import { useEffect, useState } from 'react';
import { Flag, CheckCircle2, XCircle, MapPin } from 'lucide-react';
import { parseInlineTokens } from '../data/contentAdapter';
import type { InlineCellSegment, NormalizedQuestion, NormalizedQuestionGroup, PracticeMode } from '../types/ielts';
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
  const [isMdUp, setIsMdUp] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 768px)').matches
      : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsMdUp(e.matches);
    setIsMdUp(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  function gradeFor(q: NormalizedQuestion) {
    if (!submitted) return null;
    return gradeAnswer(answers[q.number] ?? '', {
      accepted: q.acceptedVariants,
      maxWords: q.maxWords,
      isMultiSelect: q.type === 'mcq-multi' && !q.sharedGroupKey,
    });
  }

  function renderInlineSegments(segments: InlineCellSegment[], keyPrefix: string) {
    // Track occurrences of repeated question numbers (e.g. collapsed `<input[]> and <input[]>` or `<input[3]>`)
    const totalByQ = new Map<number, number>();
    for (const s of segments) {
      if (s.kind === 'input' && s.questionNumber) {
        totalByQ.set(s.questionNumber, (totalByQ.get(s.questionNumber) ?? 0) + 1);
      }
    }
    const seenByQ = new Map<number, number>();

    return segments.map((seg, sIdx) => {
      if (seg.kind === 'text') return <span key={`${keyPrefix}-${sIdx}`}>{seg.text}</span>;
      if (seg.kind === 'example') {
        return (
          <span
            key={`${keyPrefix}-${sIdx}`}
            className="mx-1 inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-semibold italic"
            style={{
              borderColor: 'var(--mc-border)',
              backgroundColor: 'var(--mc-surface-muted)',
              color: 'var(--mc-muted)',
            }}
          >
            {seg.text}
          </span>
        );
      }
      const qNum = seg.questionNumber;
      if (!qNum) return null;
      const slotCount = totalByQ.get(qNum) ?? 1;
      const slotIdx = seenByQ.get(qNum) ?? 0;
      seenByQ.set(qNum, slotIdx + 1);
      const isPrimarySlot = slotIdx === 0;
      const isLastSlot = slotIdx === slotCount - 1;

      const q = qMap.get(qNum);
      const g = q ? gradeFor(q) : null;
      const rawVal = answers[qNum] ?? '';
      const slotParts = slotCount > 1 ? rawVal.split(' & ') : [rawVal];
      const val = slotCount > 1 ? (slotParts[slotIdx] ?? '') : rawVal;
      const updateSlot = (nextText: string) => {
        if (slotCount <= 1) {
          onChangeAnswer(qNum, nextText);
          return;
        }
        const nextParts = Array.from({ length: slotCount }, (_, i) => (i === slotIdx ? nextText : (slotParts[i] ?? '')));
        onChangeAnswer(qNum, nextParts.every((p) => !p.trim()) ? '' : nextParts.join(' & '));
      };
      const isSelect = Boolean(
        q?.options &&
          q.options.length > 0 &&
          (q.type === 'select-given-list' ||
            q.type === 'select-summary-given-list' ||
            (group.rawType?.startsWith('select-') ?? false))
      );
      return (
        <span
          key={`${keyPrefix}-${sIdx}`}
          id={isPrimarySlot ? `mc-q-${qNum}` : undefined}
          data-question-number={qNum}
          onClick={() => onFocusQ(qNum)}
          className="mx-1 inline-flex flex-wrap items-center gap-1 align-middle"
        >
          {isPrimarySlot && (
            <span
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold"
              style={{
                backgroundColor: activeQ === qNum ? accentVar : 'var(--mc-surface-muted)',
                color: activeQ === qNum ? '#fff' : 'var(--mc-text)',
              }}
            >
              {qNum}
            </span>
          )}
          {isSelect && q?.options ? (
            <select
              aria-label={`Select answer for question ${qNum}`}
              disabled={submitted}
              value={val}
              onChange={(e) => updateSlot(e.target.value)}
              className="rounded-md border px-2 py-1 text-xs font-semibold"
              style={{
                borderColor: g ? (g.isCorrect ? '#16a34a' : '#dc2626') : 'var(--mc-border)',
                backgroundColor: 'var(--mc-bg)',
                color: 'var(--mc-text)',
              }}
            >
              <option value="">Choose…</option>
              {q.options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              spellCheck={false}
              disabled={submitted}
              aria-label={slotCount > 1 ? `Answer for question ${qNum} part ${slotIdx + 1}` : `Answer for question ${qNum}`}
              placeholder=""
              value={val}
              onChange={(e) => updateSlot(e.target.value)}
              className="w-24 max-w-full rounded-md border px-2 py-1 text-xs sm:w-32 sm:text-sm"
              style={{
                borderColor: g ? (g.isCorrect ? '#16a34a' : '#dc2626') : 'var(--mc-border)',
                backgroundColor: 'var(--mc-bg)',
                color: 'var(--mc-text)',
              }}
            />
          )}
          {isLastSlot && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFlag(qNum);
              }}
              aria-label={`Flag question ${qNum}`}
              aria-pressed={flagged.has(qNum)}
              className="shrink-0 rounded p-0.5"
              style={{ color: flagged.has(qNum) ? '#d97706' : 'var(--mc-muted)' }}
            >
              <Flag className="h-3 w-3" fill={flagged.has(qNum) ? 'currentColor' : 'none'} />
            </button>
          )}
          {isLastSlot && g && q && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: g.isCorrect ? '#16a34a' : '#dc2626' }}>
              {g.isCorrect ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              ) : (
                `Key: ${q.acceptedVariants.join(' | ')}`
              )}
            </span>
          )}
        </span>
      );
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
        {group.subtitle && (
          <p className="mt-0.5 text-xs font-semibold">{group.subtitle}</p>
        )}
        {group.instruction && (
          <p className="mt-0.5 text-xs" style={{ color: 'var(--mc-muted)' }}>
            {group.instruction}
          </p>
        )}
      </div>

      {/* Optional Word Bank (hide blank bare-letter lists like select-section A–G) */}
      {group.wordBank &&
        group.wordBank.length > 0 &&
        group.rawType !== 'select-given-diagram' &&
        group.rawType !== 'select-section' &&
        group.wordBank.some((opt) => opt.label.trim() !== opt.value.trim()) && (
        <div
          className="mb-4 rounded-xl border p-3 text-xs"
          style={{ backgroundColor: 'var(--mc-surface-muted)', borderColor: 'var(--mc-border)' }}
        >
          <p className="mb-1.5 font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
            {group.listTitle || 'Options List'}
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2">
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
              loading="lazy"
              className="mx-auto max-h-80 w-auto max-w-full rounded-lg object-contain"
            />
          ) : (
            <HarbourMapSvg />
          )}
        </div>
      )}

      {/* REAL CHECKBOX MULTI-SELECT GROUP (e.g. Q11–12 choose TWO sharing one unordered answer set) */}
      {group.isCheckboxGroup && group.checkboxQNums && group.checkboxQNums.length > 0 && group.questions[0]?.options ? (
        (() => {
          const qNums = group.checkboxQNums;
          const limit = group.checkboxQuantity ?? qNums.length;
          const opts = group.questions[0].options ?? [];
          const picked = qNums
            .map((qn) => (answers[qn] ?? '').trim().toUpperCase())
            .filter(Boolean);
          const pickedSet = new Set(picked);
          const acceptedSet = new Set(group.questions[0].acceptedVariants.map((v) => v.trim().toUpperCase()));

          function toggleCheckbox(letter: string) {
            if (submitted) return;
            const next = new Set(pickedSet);
            if (next.has(letter)) {
              next.delete(letter);
            } else {
              if (next.size >= limit) {
                const first = next.values().next().value;
                if (first) next.delete(first);
              }
              next.add(letter);
            }
            const sorted = Array.from(next).sort();
            qNums.forEach((qn, idx) => {
              onChangeAnswer(qn, sorted[idx] ?? '');
            });
          }

          return (
            <div
              id={`mc-q-${qNums[0]}`}
              data-question-number={qNums[0]}
              className="space-y-2 rounded-xl border p-3.5"
              style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold">
                  Questions {qNums[0]}–{qNums[qNums.length - 1]} · Choose {limit} ({pickedSet.size}/{limit} selected)
                </span>
                <div className="flex items-center gap-1">
                  {qNums.map((qn) => (
                    <span
                      key={qn}
                      id={qn !== qNums[0] ? `mc-q-${qn}` : undefined}
                      className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold"
                      style={{
                        backgroundColor: answers[qn] ? accentVar : 'var(--mc-surface-muted)',
                        color: answers[qn] ? '#fff' : 'var(--mc-muted)',
                      }}
                    >
                      {qn}
                    </span>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5" role="group" aria-label={`Questions ${qNums[0]} to ${qNums[qNums.length - 1]}`}>
                {opts.map((opt) => {
                  const letter = opt.value.toUpperCase();
                  const checked = pickedSet.has(letter);
                  const isKey = acceptedSet.has(letter);
                  return (
                    <label
                      key={letter}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-medium transition sm:text-sm"
                      style={{
                        borderColor: submitted
                          ? isKey
                            ? '#16a34a'
                            : checked
                              ? '#dc2626'
                              : 'var(--mc-border)'
                          : checked
                            ? accentVar
                            : 'var(--mc-border)',
                        backgroundColor: checked ? softVar : 'var(--mc-surface)',
                        color: checked ? accentVar : 'var(--mc-text)',
                      }}
                    >
                      <input
                        type="checkbox"
                        disabled={submitted}
                        checked={checked}
                        onChange={() => {
                          onFocusQ(qNums[0]);
                          toggleCheckbox(letter);
                        }}
                      />
                      <span className="flex-1">{opt.label}</span>
                      {submitted && isKey && (
                        <span className="text-[11px] font-bold text-emerald-600">Key</span>
                      )}
                    </label>
                  );
                })}
              </div>
              {submitted && (
                <p className="text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
                  Accepted answers (any order):{' '}
                  <strong style={{ color: 'var(--mc-text)' }}>{Array.from(acceptedSet).sort().join(', ')}</strong>
                </p>
              )}
            </div>
          );
        })()
      ) : group.type === 'input-table' && group.tableRows && group.tableRows.length > 0 ? (
        (() => {
          const rows = group.tableRows;
          const headers = group.headers ?? [];
          const colCount = Math.max(headers.length, ...rows.map((r) => r.length));
          const useStackedMobile = !isMdUp && colCount >= 3;

          const renderCell = (cell: (typeof rows)[number][number], rIdx: number, cIdx: number) => (
            <>
              {cell.kind === 'rich' && cell.lines && (
                <div className="space-y-1.5 break-words leading-relaxed">
                  {cell.lines.map((line, lIdx) => (
                    <div key={lIdx}>{renderInlineSegments(line, `tbl-${rIdx}-${cIdx}-${lIdx}`)}</div>
                  ))}
                </div>
              )}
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
              {cell.kind === 'text' && <span className="break-words">{cell.text}</span>}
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
                        placeholder=""
                        value={answers[cell.questionNumber] ?? ''}
                        onChange={(e) => onChangeAnswer(cell.questionNumber!, e.target.value)}
                        className="w-full min-w-[84px] rounded-md border px-2 py-1 text-xs sm:text-sm"
                        style={{
                          borderColor: g ? (g.isCorrect ? '#16a34a' : '#dc2626') : 'var(--mc-border)',
                          backgroundColor: 'var(--mc-bg)',
                          color: 'var(--mc-text)',
                        }}
                      />
                      <button
                        type="button"
                        tabIndex={-1}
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
            </>
          );

          if (useStackedMobile) {
            return (
              <div className="space-y-3" data-table-mode="stacked-mobile">
                {rows.map((row, rIdx) => (
                  <div
                    key={rIdx}
                    className="space-y-2 rounded-xl border p-3"
                    style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
                  >
                    {row.map((cell, cIdx) => {
                      const colLabel = headers[cIdx];
                      return (
                        <div
                          key={cIdx}
                          className={cIdx > 0 ? 'border-t pt-2' : ''}
                          style={{ borderColor: 'var(--mc-border)' }}
                        >
                          {colLabel && (
                            <p
                              className="mb-1 text-[10px] font-extrabold uppercase tracking-wider"
                              style={{ color: accentVar }}
                            >
                              {colLabel}
                            </p>
                          )}
                          <div className="text-xs leading-relaxed">{renderCell(cell, rIdx, cIdx)}</div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            );
          }

          return (
            <div className="overflow-x-auto" data-table-mode="wide-table">
              <table className="w-full table-auto border-collapse text-left text-xs sm:text-sm">
                {headers.length > 0 && (
                  <thead>
                    <tr>
                      {headers.map((h, hIdx) => (
                        <th
                          key={`${h}-${hIdx}`}
                          className="border px-3.5 py-2.5 text-xs font-extrabold uppercase tracking-wide"
                          style={{
                            backgroundColor: 'var(--mc-surface-muted)',
                            borderColor: 'var(--mc-border)',
                            color: 'var(--mc-text)',
                          }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody>
                  {rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      style={{
                        backgroundColor: rIdx % 2 === 1 ? 'color-mix(in srgb, var(--mc-surface-muted) 42%, transparent)' : 'transparent',
                      }}
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="border px-3.5 py-3 align-top leading-relaxed"
                          style={{ borderColor: 'var(--mc-border)' }}
                        >
                          {renderCell(cell, rIdx, cIdx)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })()
      ) : group.bodyLines && group.bodyLines.length > 0 ? (
        <div
          className="space-y-2.5 rounded-xl border p-4 text-sm leading-relaxed"
          style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
        >
          {group.bodyLines.map((line, lIdx) => {
            const padStyle = { paddingLeft: line.indent ? `${line.indent * 16}px` : undefined };
            if (line.kind === 'heading') {
              return (
                <p key={lIdx} style={padStyle} className="m-0 pt-1 text-xs font-extrabold uppercase tracking-wide opacity-80">
                  {line.text}
                </p>
              );
            }
            if (line.kind === 'arrow') {
              return (
                <div key={lIdx} className="py-0.5 text-center text-base font-bold opacity-50" aria-hidden="true">
                  {line.text}
                </div>
              );
            }
            if (line.kind === 'example') {
              return (
                <div
                  key={lIdx}
                  style={{ ...padStyle, borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface-muted)' }}
                  className="rounded-lg border px-3 py-2 text-xs italic"
                >
                  <strong className="mr-1.5 not-italic uppercase">Example:</strong>
                  {line.segments ? renderInlineSegments(line.segments, `ex-${lIdx}`) : line.text}
                </div>
              );
            }
            return (
              <div key={lIdx} style={padStyle} className="flex flex-wrap items-center gap-y-1">
                {line.segments && renderInlineSegments(line.segments, `ln-${lIdx}`)}
              </div>
            );
          })}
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
                      tabIndex={-1}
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
                    placeholder=""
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
