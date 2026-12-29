import { Flag } from 'lucide-react';
import type { NormalizedQuestion } from '../types/ielts';
import { gradeAnswer } from '../utils/answerNormalizer';

export interface PalettePartGroup {
  partNumber: number;
  label: string;
  questions: NormalizedQuestion[];
}

interface QuestionPaletteProps {
  parts: PalettePartGroup[];
  answers: Record<number, string>;
  flagged: Set<number>;
  activePart: number;
  activeQ: number;
  submitted: boolean;
  onSelectQuestion: (partNumber: number, qNum: number) => void;
  actionButton?: React.ReactNode;
  accentVar: string;
  softVar: string;
}

export function QuestionPalette({
  parts,
  answers,
  flagged,
  activePart,
  activeQ,
  submitted,
  onSelectQuestion,
  actionButton,
  accentVar,
  softVar,
}: QuestionPaletteProps) {
  const allQuestions = parts.flatMap((p) => p.questions);
  const answeredCount = allQuestions.filter((q) => Boolean((answers[q.number] ?? '').trim())).length;
  const flaggedCount = allQuestions.filter((q) => flagged.has(q.number)).length;

  return (
    <footer
      aria-label="Question navigation palette"
      className="sticky bottom-0 z-30 border-t px-3 py-2.5 sm:px-5"
      style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-3 overflow-x-auto pb-0.5">
          {parts.map((part) => (
            <div
              key={part.partNumber}
              className="flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1"
              style={{
                borderColor: part.partNumber === activePart ? accentVar : 'var(--mc-border)',
                backgroundColor: part.partNumber === activePart ? softVar : 'var(--mc-bg)',
              }}
            >
              <span className="mr-1 text-[10px] font-extrabold uppercase tracking-wide" style={{ color: accentVar }}>
                {part.label}
              </span>
              {part.questions.map((q) => {
                const answered = Boolean((answers[q.number] ?? '').trim());
                const isFlagged = flagged.has(q.number);
                const isCurrent = activeQ === q.number && activePart === part.partNumber;
                let bg = 'var(--mc-surface)';
                let border = isCurrent ? accentVar : 'var(--mc-border)';
                let color = 'var(--mc-text)';

                if (submitted) {
                  const res = gradeAnswer(answers[q.number] ?? '', {
                    accepted: q.acceptedVariants,
                    maxWords: q.maxWords,
                    isMultiSelect: q.type === 'mcq-multi' && !q.sharedGroupKey,
                  });
                  bg = res.isCorrect ? 'rgba(22,163,74,0.18)' : 'rgba(220,38,38,0.18)';
                  border = res.isCorrect ? '#16a34a' : '#dc2626';
                  color = res.isCorrect ? '#166534' : '#991b1b';
                } else if (answered) {
                  bg = softVar;
                  border = accentVar;
                  color = accentVar;
                }

                return (
                  <button
                    key={q.number}
                    type="button"
                    data-touch-target="true"
                    onClick={() => onSelectQuestion(part.partNumber, q.number)}
                    aria-label={`Question ${q.number}${answered ? ', answered' : ', unanswered'}${isFlagged ? ', flagged' : ''}`}
                    aria-current={isCurrent ? 'step' : undefined}
                    className="relative flex h-7 min-w-7 items-center justify-center rounded-md border text-[11px] font-bold transition"
                    style={{
                      backgroundColor: bg,
                      borderColor: border,
                      color: submitted ? 'var(--mc-text)' : color,
                      boxShadow: isCurrent ? `0 0 0 2px ${accentVar}` : undefined,
                    }}
                  >
                    {q.number}
                    {isFlagged && (
                      <Flag
                        className="absolute -right-1 -top-1 h-2.5 w-2.5 text-amber-500"
                        fill="currentColor"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span className="hidden text-xs font-semibold sm:inline" style={{ color: 'var(--mc-muted)' }}>
            <strong>{answeredCount}</strong>/{allQuestions.length} answered
            {flaggedCount > 0 && ` · ${flaggedCount} flagged`}
          </span>
          {actionButton}
        </div>
      </div>
    </footer>
  );
}
