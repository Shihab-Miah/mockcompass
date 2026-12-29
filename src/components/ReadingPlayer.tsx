import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Clock,
  Eye,
  Highlighter,
  Lock,
  Star,
  StickyNote,
  X,
} from 'lucide-react';
import { MINI_DICTIONARY } from '../data/demoTests';
import { usePersistentState, type VocabCard } from '../hooks/usePersistentState';
import type {
  HighlightColor,
  NormalizedReadingPart,
  PracticeMode,
  ReviewItem,
} from '../types/ielts';
import { gradeAnswer, scaledRawToBand } from '../utils/answerNormalizer';
import type { AttemptRecord } from '../utils/historyStore';
import { playSoftCue } from '../utils/soundCue';
import { QuestionPalette } from './QuestionPalette';
import { QuestionGroupRenderer } from './QuestionRenderer';
import { ReviewDashboard } from './ReviewDashboard';

interface ReadingPlayerProps {
  parts: NormalizedReadingPart[];
  testId: string;
  initialPart?: number;
  mode: PracticeMode;
  soundEnabled: boolean;
  onAddVocab: (card: Omit<VocabCard, 'intervalDays' | 'ease' | 'reps' | 'dueAt'>) => void;
  starredWords: Set<string>;
  onRecordAttempt: (attempt: AttemptRecord) => void;
  onSessionUpdate?: (part: number, answered: number, total: number) => void;
  onPartVisit?: (part: number) => void;
}

interface WordPopupState {
  word: string;
  cleanWord: string;
  wordGids: string[];
  sentenceText: string;
}

export function ReadingPlayer({
  parts,
  testId,
  initialPart,
  mode,
  soundEnabled,
  onAddVocab,
  starredWords,
  onRecordAttempt,
  onSessionUpdate,
  onPartVisit,
}: ReadingPlayerProps) {
  const [activePartNum, setActivePartNum] = useState(initialPart ?? parts[0]?.partNumber ?? 1);
  const [answers, setAnswers] = usePersistentState<Record<number, string>>(`mc:v2:${testId}:r-answers`, {});
  const [flaggedList, setFlaggedList] = usePersistentState<number[]>(`mc:v2:${testId}:r-flags`, []);
  const [highlights, setHighlights] = usePersistentState<Record<string, HighlightColor>>(`mc:v2:${testId}:r-highlights`, {});
  const [notes, setNotes] = usePersistentState<Record<string, string>>(`mc:v2:${testId}:r-notes`, {});
  const [submitted, setSubmitted] = usePersistentState<boolean>(`mc:v2:${testId}:r-submitted`, false);
  const [secondsLeft, setSecondsLeft] = usePersistentState<number>(`mc:v2:${testId}:r-timer`, 60 * 60);

  const [splitPct, setSplitPct] = useState(50);
  const [hlColor, setHlColor] = useState<HighlightColor>('yellow');
  const [toolMode, setToolMode] = useState<'dict' | 'highlight' | 'note'>('dict');
  const [guidedMode, setGuidedMode] = useState(mode === 'practice');
  const [glossaryLang, setGlossaryLang] = useState<'bn' | 'hi' | 'ur'>('bn');
  const [fontSize, setFontSize] = usePersistentState<'sm' | 'md' | 'lg' | 'xl'>('mc:v2:reading-size', 'md');
  const [fontFamily, setFontFamily] = usePersistentState<'serif' | 'sans'>('mc:v2:reading-font', 'serif');
  const [relaxedLeading, setRelaxedLeading] = usePersistentState<boolean>('mc:v2:reading-leading', true);
  const [activeQ, setActiveQ] = useState<number>(parts[0]?.questions[0]?.number ?? 1);
  const [mobileTab, setMobileTab] = useState<'passage' | 'questions'>('passage');
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  const [popup, setPopup] = useState<WordPopupState | null>(null);
  const [selectionBar, setSelectionBar] = useState<{ gids: string[]; text: string } | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const nextPart = initialPart && parts.some((p) => p.partNumber === initialPart) ? initialPart : (parts[0]?.partNumber ?? 1);
    setActivePartNum(nextPart);
    const pObj = parts.find((p) => p.partNumber === nextPart) ?? parts[0];
    setActiveQ(pObj?.questions[0]?.number ?? 1);
  }, [testId, parts, initialPart]);

  useEffect(() => {
    onPartVisit?.(activePartNum);
  }, [activePartNum, onPartVisit]);

  const part = parts.find((p) => p.partNumber === activePartNum) ?? parts[0];
  const allQuestions = useMemo(() => parts.flatMap((p) => p.questions), [parts]);
  const flagged = useMemo(() => new Set(flaggedList), [flaggedList]);
  const isExamLocked = mode === 'exam' && !submitted;

  useEffect(() => {
    if (isExamLocked) setGuidedMode(false);
  }, [isExamLocked]);

  useEffect(() => {
    if (submitted) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s > 1) return s - 1;
        if (mode === 'exam') {
          setSubmitted(true);
          return 0;
        }
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [submitted, mode, setSecondsLeft, setSubmitted]);

  useEffect(() => {
    const answered = allQuestions.filter((q) => Boolean((answers[q.number] ?? '').trim())).length;
    onSessionUpdate?.(activePartNum, answered, allQuestions.length);
  }, [activePartNum, answers, allQuestions, onSessionUpdate]);

  const activeEvidenceGid = useMemo(() => {
    if ((!guidedMode || isExamLocked) && !submitted) return null;
    return allQuestions.find((q) => q.number === activeQ)?.evidenceGid ?? null;
  }, [guidedMode, isExamLocked, submitted, activeQ, allQuestions]);

  const reviewItems: ReviewItem[] = useMemo(() => {
    if (!submitted) return [];
    return allQuestions.map((q) => {
      const res = gradeAnswer(answers[q.number] ?? '', {
        accepted: q.acceptedVariants,
        maxWords: q.maxWords,
        isMultiSelect: q.type === 'mcq-multi' && !q.sharedGroupKey,
      });
      return {
        number: q.number,
        partNumber: q.partNumber,
        type: q.type,
        prompt: q.prompt,
        userAnswer: answers[q.number] ?? '',
        correctDisplay: q.acceptedVariants.join(' | '),
        acceptedVariants: q.acceptedVariants,
        status: res.status,
        isCorrect: res.isCorrect,
        flagged: flagged.has(q.number),
        explanation: q.explanation,
        evidenceGid: q.evidenceGid,
        wordCount: res.wordCount,
      };
    });
  }, [submitted, allQuestions, answers, flagged]);

  function startDrag(e: React.PointerEvent) {
    draggingRef.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onDrag(e: React.PointerEvent) {
    if (!draggingRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(30, Math.min(70, pct)));
  }
  function stopDrag() {
    draggingRef.current = false;
  }

  /** Mouse & touch text-selection capture -> collects all `data-word-gid` tokens in selection. */
  function handleSelectionEnd() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      setSelectionBar(null);
      return;
    }
    const text = sel.toString().trim();
    if (!text || text.length < 2) {
      setSelectionBar(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const words = Array.from(document.querySelectorAll('[data-word-gid]'));
    const gids: string[] = [];
    for (const el of words) {
      try {
        if (range.intersectsNode(el)) {
          const g = el.getAttribute('data-word-gid');
          if (g) gids.push(g);
        }
      } catch {
        // Ignore cross-node selection quirks
      }
    }
    if (gids.length > 0) {
      setSelectionBar({ gids, text });
    }
  }

  function applyHighlight(gids: string[], color: HighlightColor) {
    setHighlights((prev) => {
      const next = { ...prev };
      for (const g of gids) next[g] = color;
      return next;
    });
    setSelectionBar(null);
    window.getSelection()?.removeAllRanges();
  }

  function removeHighlight(gids: string[]) {
    setHighlights((prev) => {
      const next = { ...prev };
      for (const g of gids) delete next[g];
      return next;
    });
    setSelectionBar(null);
    window.getSelection()?.removeAllRanges();
  }

  function handleWordClick(rawWord: string, wordGid: string, sentenceText: string) {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return; // Let multi-word selection bar handle it!
    const cleanWord = rawWord.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/gi, '');
    if (!cleanWord) return;

    if (toolMode === 'highlight') {
      setHighlights((prev) => {
        const next = { ...prev };
        if (next[wordGid]) delete next[wordGid];
        else next[wordGid] = hlColor;
        return next;
      });
      return;
    }
    if (isExamLocked && toolMode === 'dict') {
      // Exam Mode disables dictionary lookup, keeps highlighting & notes!
      setPopup({ word: rawWord, cleanWord, wordGids: [wordGid], sentenceText });
      setNoteDraft(notes[wordGid] ?? '');
      return;
    }
    setPopup({ word: rawWord, cleanWord, wordGids: [wordGid], sentenceText });
    setNoteDraft(notes[wordGid] ?? '');
  }

  function jumpToEvidence(partNum: number, qNum: number, gid?: string) {
    setActivePartNum(partNum);
    setActiveQ(qNum);
    setMobileTab('passage');
    window.setTimeout(() => {
      if (gid) {
        document.querySelector(`[data-sentence-gid="${gid}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
  }

  function handlePaletteSelect(partNum: number, qNum: number) {
    setActivePartNum(partNum);
    setActiveQ(qNum);
    setMobileTab('questions');
    window.setTimeout(() => {
      document.getElementById(`mc-q-${qNum}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }

  function submitReading() {
    setConfirmSubmit(false);
    setSubmitted(true);
    playSoftCue('submit', soundEnabled);
    const results = allQuestions.map((q) => {
      const r = gradeAnswer(answers[q.number] ?? '', {
        accepted: q.acceptedVariants,
        maxWords: q.maxWords,
        isMultiSelect: q.type === 'mcq-multi' && !q.sharedGroupKey,
      });
      return { type: q.type, isCorrect: r.isCorrect };
    });
    const correct = results.filter((r) => r.isCorrect).length;
    const typeMap = new Map<string, { type: (typeof results)[number]['type']; correct: number; total: number }>();
    for (const r of results) {
      const e = typeMap.get(r.type) ?? { type: r.type, correct: 0, total: 0 };
      e.total += 1;
      if (r.isCorrect) e.correct += 1;
      typeMap.set(r.type, e);
    }
    onRecordAttempt({
      id: `att-r-${Date.now()}`,
      skill: 'reading',
      title: `Academic Reading (${parts.length} Passages)`,
      mode,
      timestamp: Date.now(),
      band: scaledRawToBand(correct, allQuestions.length, 'academic-reading'),
      rawCorrect: correct,
      rawTotal: allQuestions.length,
      durationSec: Math.max(60, 60 * 60 - secondsLeft),
      questionTypes: Array.from(typeMap.values()),
    });
  }

  function resetAll() {
    setAnswers({});
    setFlaggedList([]);
    setSubmitted(false);
    setSecondsLeft(60 * 60);
    setConfirmSubmit(false);
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const lowTime = secondsLeft < 120 && !submitted;
  const warnTime = secondsLeft < 600 && !lowTime && !submitted;
  const sizeClass = fontSize === 'sm' ? 'text-[14px]' : fontSize === 'lg' ? 'text-[17px]' : fontSize === 'xl' ? 'text-[19px]' : 'text-[15.5px]';
  const leadingClass = relaxedLeading ? 'leading-8' : 'leading-6';

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col md:h-[calc(100vh-3.5rem)]">
      {/* Toolbar */}
      <div
        role="toolbar"
        aria-label="Reading tools"
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 sm:px-5"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Passage tabs">
          {parts.map((p) => {
            const active = p.partNumber === activePartNum;
            return (
              <button
                key={p.partNumber}
                type="button"
                aria-pressed={active}
                onClick={() => setActivePartNum(p.partNumber)}
                className="rounded-lg border px-2.5 py-1 text-xs font-bold transition"
                style={{
                  borderColor: active ? 'var(--mc-reading)' : 'var(--mc-border)',
                  backgroundColor: active ? 'var(--mc-reading-soft)' : 'transparent',
                  color: active ? 'var(--mc-reading)' : 'var(--mc-muted)',
                }}
              >
                P{p.partNumber} · {p.rangeLabel}
              </button>
            );
          })}
          <span
            className={`font-mono-num inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold ${lowTime ? 'mc-timer-urgent' : ''}`}
            style={{
              borderColor: lowTime ? '#b91c1c' : warnTime ? '#b45309' : 'var(--mc-border)',
              color: lowTime ? '#b91c1c' : warnTime ? '#b45309' : 'var(--mc-text)',
            }}
          >
            <Clock className="h-3.5 w-3.5" />
            {mm}:{ss}
          </span>
          <div className="hidden items-center gap-1 rounded-lg border px-1 py-0.5 lg:inline-flex" style={{ borderColor: 'var(--mc-border)' }} role="group" aria-label="Reading typography">
            {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                aria-pressed={fontSize === sz}
                onClick={() => setFontSize(sz)}
                className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase"
                style={{
                  backgroundColor: fontSize === sz ? 'var(--mc-reading-soft)' : 'transparent',
                  color: fontSize === sz ? 'var(--mc-reading)' : 'var(--mc-muted)',
                }}
              >
                {sz}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setFontFamily((f) => (f === 'serif' ? 'sans' : 'serif'))}
              className="rounded border-l px-1.5 py-0.5 text-[10px] font-bold"
              style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
              title="Toggle Serif / Sans reading font"
            >
              {fontFamily === 'serif' ? 'Serif' : 'Sans'}
            </button>
            <button
              type="button"
              aria-pressed={relaxedLeading}
              onClick={() => setRelaxedLeading((l) => !l)}
              className="rounded px-1.5 py-0.5 text-[10px] font-bold"
              style={{ color: relaxedLeading ? 'var(--mc-reading)' : 'var(--mc-muted)' }}
              title="Toggle line height"
            >
              LH
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Annotation tools">
          {[
            { id: 'dict' as const, label: 'Dictionary', Icon: BookMarked, disabled: isExamLocked },
            { id: 'highlight' as const, label: 'Highlight', Icon: Highlighter, disabled: false },
            { id: 'note' as const, label: 'Note', Icon: StickyNote, disabled: false },
          ].map(({ id, label, Icon, disabled }) => {
            const active = toolMode === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                aria-disabled={disabled}
                onClick={() => !disabled && setToolMode(id)}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition"
                style={{
                  opacity: disabled ? 0.45 : 1,
                  borderColor: active ? 'var(--mc-brand)' : 'var(--mc-border)',
                  backgroundColor: active ? 'var(--mc-brand-soft)' : 'transparent',
                  color: active ? 'var(--mc-brand)' : 'var(--mc-muted)',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}

          {/* Highlight Color Swatches */}
          <div className="inline-flex items-center gap-1 rounded-lg border px-1.5 py-1" style={{ borderColor: 'var(--mc-border)' }}>
            {([
              { id: 'yellow' as const, bg: '#fde047', label: 'Yellow highlight' },
              { id: 'green' as const, bg: '#86efac', label: 'Green highlight' },
              { id: 'blue' as const, bg: '#7dd3fc', label: 'Blue highlight' },
            ]).map((sw) => (
              <button
                key={sw.id}
                type="button"
                aria-label={sw.label}
                aria-pressed={hlColor === sw.id}
                onClick={() => {
                  setHlColor(sw.id);
                  setToolMode('highlight');
                }}
                className="h-4 w-4 rounded-full border"
                style={{
                  backgroundColor: sw.bg,
                  borderColor: hlColor === sw.id ? '#000' : 'transparent',
                  boxShadow: hlColor === sw.id ? '0 0 0 1px var(--mc-brand)' : undefined,
                }}
              />
            ))}
          </div>

          {!isExamLocked ? (
            <>
              <button
                type="button"
                aria-pressed={guidedMode}
                onClick={() => setGuidedMode((g) => !g)}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold"
                style={{
                  borderColor: guidedMode ? 'var(--mc-reading)' : 'var(--mc-border)',
                  backgroundColor: guidedMode ? 'var(--mc-reading-soft)' : 'transparent',
                  color: guidedMode ? 'var(--mc-reading)' : 'var(--mc-muted)',
                }}
              >
                <Eye className="h-3.5 w-3.5" />
                Guided
              </button>
              <select
                aria-label="Glossary language"
                value={glossaryLang}
                onChange={(e) => setGlossaryLang(e.target.value as 'bn' | 'hi' | 'ur')}
                className="rounded-lg border px-2 py-1 text-xs font-semibold"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}
              >
                <option value="bn">BN</option>
                <option value="hi">HI</option>
                <option value="ur">UR</option>
              </select>
            </>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold" style={{ borderColor: '#d97706', color: '#d97706' }}>
              <Lock className="h-3 w-3" />
              Exam Mode
            </span>
          )}
        </div>
      </div>

      {/* Mobile Passage / Questions Toggle */}
      <div className="flex gap-2 border-b px-3 py-2 md:hidden" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}>
        {[
          { id: 'passage' as const, label: `Passage ${part.partNumber}` },
          { id: 'questions' as const, label: `Questions (${part.rangeLabel})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMobileTab(t.id)}
            className="flex-1 rounded-lg border py-1.5 text-xs font-bold"
            style={{
              borderColor: mobileTab === t.id ? 'var(--mc-reading)' : 'var(--mc-border)',
              backgroundColor: mobileTab === t.id ? 'var(--mc-reading-soft)' : 'transparent',
              color: mobileTab === t.id ? 'var(--mc-reading)' : 'var(--mc-muted)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Split Pane */}
      <div
        ref={containerRef}
        className="flex min-h-0 flex-1 flex-col md:flex-row"
        onPointerMove={onDrag}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
      >
        {/* Passage Pane */}
        <article
          onMouseUp={handleSelectionEnd}
          onTouchEnd={() => window.setTimeout(handleSelectionEnd, 120)}
          className={`${mobileTab === 'passage' ? 'block' : 'hidden'} min-h-0 min-w-0 overflow-y-auto px-5 py-6 sm:px-8 md:block md:h-full`}
          style={{ flexBasis: `${splitPct}%`, flexGrow: 0, flexShrink: 0 }}
        >
          <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mc-reading)' }}>
            {part.label} · {part.rangeLabel} · Select text to highlight or tap any word
          </p>
          <h1 className="font-display mt-2 text-2xl font-extrabold">{part.title}</h1>
          {part.subtitle && (
            <p className="mt-1 text-sm italic" style={{ color: 'var(--mc-muted)' }}>
              {part.subtitle}
            </p>
          )}

          {/* Multi-word Text Selection Action Bar */}
          {selectionBar && (
            <div
              role="toolbar"
              aria-label="Selection actions"
              className="sticky top-2 z-20 mt-4 inline-flex flex-wrap items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold shadow-lg"
              style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-brand)' }}
            >
              <span className="max-w-[140px] truncate" style={{ color: 'var(--mc-muted)' }}>
                &ldquo;{selectionBar.text}&rdquo;
              </span>
              {(['yellow', 'green', 'blue'] as HighlightColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => applyHighlight(selectionBar.gids, c)}
                  className="rounded border px-2 py-0.5 capitalize"
                  style={{
                    borderColor: 'var(--mc-border)',
                    backgroundColor: c === 'yellow' ? 'var(--mc-hl-user)' : c === 'green' ? 'var(--mc-hl-green)' : 'var(--mc-hl-blue)',
                    color: '#0f172a',
                  }}
                >
                  {c}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  const first = selectionBar.gids[0];
                  setPopup({
                    word: selectionBar.text,
                    cleanWord: selectionBar.text.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/gi, ''),
                    wordGids: selectionBar.gids,
                    sentenceText: selectionBar.text,
                  });
                  setNoteDraft(notes[first] ?? '');
                  setSelectionBar(null);
                }}
                className="rounded border px-2 py-0.5"
                style={{ borderColor: 'var(--mc-border)' }}
              >
                Note
              </button>
              <button
                type="button"
                onClick={() => removeHighlight(selectionBar.gids)}
                className="rounded border px-2 py-0.5 text-rose-600"
                style={{ borderColor: 'var(--mc-border)' }}
              >
                Clear
              </button>
            </div>
          )}

          <div className={`mt-6 space-y-5 break-words ${sizeClass} ${leadingClass} ${fontFamily === 'serif' ? 'font-reading-serif' : ''}`}>
            {part.paragraphs.map((para, pIdx) => {
              // Partition paragraph sentences into text runs (<p>) and standalone image blocks (<figure>)
              // so <figure> is NEVER illegally nested inside <p>.
              const blocks: Array<{ kind: 'text'; sentences: typeof para.sentences } | { kind: 'image'; sentence: (typeof para.sentences)[number] }> = [];
              let currentText: typeof para.sentences = [];
              for (const sent of para.sentences) {
                if (sent.imageUrl) {
                  if (currentText.length > 0) {
                    blocks.push({ kind: 'text', sentences: currentText });
                    currentText = [];
                  }
                  blocks.push({ kind: 'image', sentence: sent });
                } else {
                  currentText.push(sent);
                }
              }
              if (currentText.length > 0) {
                blocks.push({ kind: 'text', sentences: currentText });
              }

              let labelRendered = false;
              return (
                <div key={pIdx} className="space-y-3">
                  {para.heading && (
                    <h2 className="font-display m-0 text-base font-bold sm:text-lg" style={{ color: 'var(--mc-text)' }}>
                      {para.heading}
                    </h2>
                  )}
                  {blocks.map((blk, bIdx) => {
                    if (blk.kind === 'image') {
                      const sent = blk.sentence;
                      return (
                        <figure
                          key={sent.gid}
                          className="my-2 rounded-xl border p-2.5 text-center"
                          style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
                        >
                          <img
                            src={sent.imageUrl}
                            alt={sent.imageCaption || `${part.title} diagram`}
                            loading="lazy"
                            className="mx-auto max-h-96 w-auto max-w-full rounded-lg object-contain"
                          />
                          {sent.imageCaption && (
                            <figcaption className="mt-1.5 text-xs" style={{ color: 'var(--mc-muted)' }}>
                              {sent.imageCaption}
                            </figcaption>
                          )}
                        </figure>
                      );
                    }
                    const showLabel = Boolean(para.label && !labelRendered);
                    if (showLabel) labelRendered = true;
                    return (
                      <p key={`p-${pIdx}-${bIdx}`} className="m-0 min-w-0 break-words">
                        {showLabel && (
                          <strong className="mr-2 rounded px-1.5 py-0.5 text-xs" style={{ backgroundColor: 'var(--mc-surface-muted)', color: 'var(--mc-reading)' }}>
                            {para.label}
                          </strong>
                        )}
                        {blk.sentences.map((sent, sIdx) => {
                          const isGuided = activeEvidenceGid === sent.gid;
                          const words = sent.text.split(/\s+/).filter(Boolean);
                          return (
                            <span key={sent.gid}>
                              <span
                                data-sentence-gid={sent.gid}
                                data-guided={isGuided ? 'true' : 'false'}
                                className="mc-sentence"
                              >
                                {words.map((w, wIdx) => {
                                  const wordGid = `${sent.gid}-w${wIdx}`;
                                  const color = highlights[wordGid];
                                  const hasNote = Boolean(notes[wordGid]);
                                  return (
                                    <span key={wordGid}>
                                      <span
                                        data-word-gid={wordGid}
                                        data-hl-color={color}
                                        data-noted={hasNote ? 'true' : 'false'}
                                        className="mc-word"
                                        title={hasNote ? `Note: ${notes[wordGid]}` : undefined}
                                        onClick={() => handleWordClick(w, wordGid, sent.text)}
                                      >
                                        {w}
                                      </span>
                                      {wIdx < words.length - 1 ? ' ' : null}
                                    </span>
                                  );
                                })}
                                {isGuided && (
                                  <span
                                    className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full align-middle text-[10px] font-bold text-white"
                                    style={{ backgroundColor: 'var(--mc-reading)' }}
                                  >
                                    {activeQ}
                                  </span>
                                )}
                              </span>
                              {sIdx < blk.sentences.length - 1 ? ' ' : null}
                            </span>
                          );
                        })}
                      </p>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {Object.keys(highlights).length > 0 && (
            <button
              type="button"
              onClick={() => setHighlights({})}
              className="mt-6 text-xs font-semibold underline"
              style={{ color: 'var(--mc-muted)' }}
            >
              Clear {Object.keys(highlights).length} highlights
            </button>
          )}
        </article>

        {/* Accessible Resizable Divider */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize passage and questions panes"
          aria-valuenow={Math.round(splitPct)}
          aria-valuemin={30}
          aria-valuemax={70}
          tabIndex={0}
          onPointerDown={startDrag}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setSplitPct((p) => Math.max(30, p - 3));
            if (e.key === 'ArrowRight') setSplitPct((p) => Math.min(70, p + 3));
          }}
          className="mc-splitter hidden w-1.5 shrink-0 md:block"
        />

        {/* Questions Pane */}
        <section
          className={`${mobileTab === 'questions' ? 'block' : 'hidden'} min-h-0 flex-1 overflow-y-auto border-t px-4 py-5 sm:px-6 md:block md:h-full md:border-t-0`}
          style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
        >
          {submitted && (
            <ReviewDashboard
              skill="reading"
              items={reviewItems}
              onJumpToEvidence={jumpToEvidence}
              onRetry={resetAll}
              accentVar="var(--mc-reading)"
            />
          )}

          <div className="space-y-4">
            {part.groups.map((grp) => (
              <QuestionGroupRenderer
                key={grp.id}
                group={grp}
                answers={answers}
                onChangeAnswer={(qNum, val) => setAnswers((prev) => ({ ...prev, [qNum]: val }))}
                flagged={flagged}
                onToggleFlag={(qNum) =>
                  setFlaggedList((prev) => (prev.includes(qNum) ? prev.filter((n) => n !== qNum) : [...prev, qNum]))
                }
                activeQ={activeQ}
                onFocusQ={setActiveQ}
                submitted={submitted}
                mode={mode}
                guidedMode={guidedMode}
                onLocateEvidence={(qNum, gid) => jumpToEvidence(part.partNumber, qNum, gid)}
                accentVar="var(--mc-reading)"
                softVar="var(--mc-reading-soft)"
              />
            ))}
          </div>
        </section>
      </div>

      {/* Bottom Question Palette */}
      <QuestionPalette
        parts={parts.map((p) => ({ partNumber: p.partNumber, label: `P${p.partNumber}`, questions: p.questions }))}
        answers={answers}
        flagged={flagged}
        activePart={activePartNum}
        activeQ={activeQ}
        submitted={submitted}
        onSelectQuestion={handlePaletteSelect}
        accentVar="var(--mc-reading)"
        softVar="var(--mc-reading-soft)"
        actionButton={
          submitted ? (
            <button
              type="button"
              onClick={resetAll}
              className="rounded-xl border px-4 py-1.5 text-xs font-bold"
              style={{ borderColor: 'var(--mc-border)' }}
            >
              Reset
            </button>
          ) : (
            <button
              type="button"
              onClick={() => (isExamLocked ? setConfirmSubmit(true) : submitReading())}
              className="rounded-xl px-4 py-1.5 text-xs font-bold text-white sm:text-sm"
              style={{ backgroundColor: 'var(--mc-reading)' }}
            >
              Submit &amp; Score
            </button>
          )
        }
      />

      {/* Word Glossary & Inline Note Modal */}
      {popup && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPopup(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Word tools for ${popup.cleanWord}`}
            className="w-full max-w-md rounded-2xl border p-5 shadow-2xl"
            style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-xl font-extrabold">{popup.cleanWord || popup.word}</h3>
                {!isExamLocked && MINI_DICTIONARY[popup.cleanWord] && (
                  <span className="text-xs font-semibold italic" style={{ color: 'var(--mc-brand)' }}>
                    {MINI_DICTIONARY[popup.cleanWord].pos}
                  </span>
                )}
              </div>
              <button type="button" onClick={() => setPopup(null)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            {!isExamLocked && MINI_DICTIONARY[popup.cleanWord] && (
              <div className="mt-3 space-y-2 text-sm">
                <p>{MINI_DICTIONARY[popup.cleanWord].definition}</p>
                <div className="grid grid-cols-3 gap-2 rounded-xl p-2.5 text-xs" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                  <div><strong className="block" style={{ color: 'var(--mc-muted)' }}>Bangla</strong>{MINI_DICTIONARY[popup.cleanWord].bn}</div>
                  <div><strong className="block" style={{ color: 'var(--mc-muted)' }}>Hindi</strong>{MINI_DICTIONARY[popup.cleanWord].hi}</div>
                  <div><strong className="block" style={{ color: 'var(--mc-muted)' }}>Urdu</strong>{MINI_DICTIONARY[popup.cleanWord].ur}</div>
                </div>
              </div>
            )}

            <div className="mt-4">
              <label className="mb-1 block text-xs font-bold" htmlFor="mc-word-note">
                Inline Note (persisted locally)
              </label>
              <textarea
                id="mc-word-note"
                rows={2}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Write a synonym, trap reminder, or Bengali/Hindi/Urdu cue..."
                className="w-full resize-y rounded-lg border p-2 text-xs"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(['yellow', 'green', 'blue'] as HighlightColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => applyHighlight(popup.wordGids, c)}
                    className="rounded-lg border px-2 py-1 text-[11px] font-bold capitalize"
                    style={{ borderColor: 'var(--mc-border)' }}
                  >
                    {c}
                  </button>
                ))}
                {!isExamLocked && (
                  <button
                    type="button"
                    onClick={() => {
                      const entry = MINI_DICTIONARY[popup.cleanWord];
                      onAddVocab({
                        id: `vocab-${popup.cleanWord}`,
                        word: popup.cleanWord,
                        contextSentence: popup.sentenceText,
                        sourceLabel: `Reading P${part.partNumber}`,
                        pos: entry?.pos,
                        definition: entry?.definition ?? 'Saved from Reading context.',
                        bn: entry?.bn,
                        hi: entry?.hi,
                        ur: entry?.ur,
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold"
                    style={{
                      borderColor: starredWords.has(popup.cleanWord) ? 'var(--mc-writing)' : 'var(--mc-border)',
                      color: starredWords.has(popup.cleanWord) ? 'var(--mc-writing)' : 'var(--mc-text)',
                    }}
                  >
                    <Star className="h-3 w-3" />
                    {starredWords.has(popup.cleanWord) ? 'Starred' : 'Star'}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  const first = popup.wordGids[0];
                  const trimmed = noteDraft.trim();
                  setNotes((prev) => {
                    const next = { ...prev };
                    if (!trimmed) delete next[first];
                    else next[first] = trimmed;
                    return next;
                  });
                  setPopup(null);
                }}
                className="rounded-lg px-4 py-1.5 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--mc-brand)' }}
              >
                Save Note
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exam Mode Submit Confirmation */}
      {confirmSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm reading submission"
            className="w-full max-w-sm rounded-2xl border p-5 shadow-2xl"
            style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
          >
            <h3 className="font-display text-lg font-extrabold">Submit Reading Test?</h3>
            <p className="mt-1.5 text-xs" style={{ color: 'var(--mc-muted)' }}>
              Submitting locks your answers and unlocks the review dashboard, question-type accuracy bars, and explanations.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmSubmit(false)} className="rounded-lg border px-3.5 py-1.5 text-xs font-bold" style={{ borderColor: 'var(--mc-border)' }}>
                Keep Working
              </button>
              <button
                type="button"
                onClick={submitReading}
                className="rounded-lg px-4 py-1.5 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--mc-reading)' }}
              >
                Submit Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
