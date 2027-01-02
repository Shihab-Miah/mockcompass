import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Flag,
  GripHorizontal,
  GripVertical,
  Highlighter,
  KeyRound,
  Maximize2,
  Minimize2,
  Rows2,
  Trash2,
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
import { clearReadingCacheKeys } from '../utils/testCache';
import { ClearAnswersMenu } from './ClearAnswersMenu';
import { Mascot } from './Mascot';
import { QuestionGroupRenderer } from './QuestionRenderer';
import { ReadingReviewDrawer } from './ReadingReviewDrawer';

interface ReadingPlayerProps {
  parts: NormalizedReadingPart[];
  testId: string;
  initialPart?: number;
  mode: PracticeMode;
  soundEnabled: boolean;
  onAddVocab: (card: Omit<VocabCard, 'intervalDays' | 'ease' | 'reps' | 'dueAt'>) => void;
  onRemoveVocab?: (word: string) => void;
  starredWords: Set<string>;
  onRecordAttempt: (attempt: AttemptRecord) => void;
  onClearHistory?: () => void;
  onSessionUpdate?: (part: number, answered: number, total: number) => void;
  onPartVisit?: (part: number) => void;
  onGoToWriting?: () => void;
}

interface VocabPopupState {
  displayWord: string;
  cleanWord: string;
  sentenceText: string;
}

const DEFAULT_HL_COLOR: HighlightColor = 'blue';

export function ReadingPlayer({
  parts,
  testId,
  initialPart,
  mode,
  soundEnabled,
  onAddVocab,
  onRemoveVocab,
  starredWords,
  onRecordAttempt,
  onClearHistory,
  onSessionUpdate,
  onPartVisit,
  onGoToWriting,
}: ReadingPlayerProps) {
  const [activePartNum, setActivePartNum] = useState(initialPart ?? parts[0]?.partNumber ?? 1);
  const [answers, setAnswers] = usePersistentState<Record<number, string>>(`mc:v2:${testId}:r-answers`, {});
  const [flaggedList, setFlaggedList] = usePersistentState<number[]>(`mc:v2:${testId}:r-flags`, []);
  const [highlights, setHighlights] = usePersistentState<Record<string, HighlightColor>>(`mc:v2:${testId}:r-highlights`, {});
  const [submitted, setSubmitted] = usePersistentState<boolean>(`mc:v2:${testId}:r-submitted`, false);
  const [secondsLeft, setSecondsLeft] = usePersistentState<number>(`mc:v2:${testId}:r-timer`, 60 * 60);

  const [splitPct, setSplitPct] = useState(50);
  const [mobileSplitPct, setMobileSplitPct] = usePersistentState<number>('mockcompass:v2:reading-mobile-split-pct', 46);
  const [isDragging, setIsDragging] = useState(false);
  const [isMobileDragging, setIsMobileDragging] = useState(false);
  const [highlightEnabled, setHighlightEnabled] = useState(true);
  const [activeQ, setActiveQ] = useState<number>(parts[0]?.questions[0]?.number ?? 1);
  const [mobileTab, setMobileTab] = useState<'passage' | 'split' | 'questions'>('split');
  const [mobileGridOpen, setMobileGridOpen] = useState(false);
  const [mobileFullscreen, setMobileFullscreen] = useState(false);
  const [orbMenuOpen, setOrbMenuOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'review' | 'answer-keys'>('review');
  const [highlightedEvidenceGid, setHighlightedEvidenceGid] = useState<string | null>(null);

  const [vocabPopup, setVocabPopup] = useState<VocabPopupState | null>(null);
  const [meaningDraft, setMeaningDraft] = useState('');
  const [vocabToast, setVocabToast] = useState<string | null>(null);
  const [selectionBar, setSelectionBar] = useState<{ gids: string[]; text: string } | null>(null);

  const [isMdUp, setIsMdUp] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 768px)').matches
      : true
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const passageRef = useRef<HTMLElement>(null);
  const questionsRef = useRef<HTMLElement>(null);
  const draggingRef = useRef(false);
  const mobileDraggingRef = useRef(false);
  const singleClickTimerRef = useRef<number | null>(null);
  const touchSelTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsMdUp(e.matches);
    setIsMdUp(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    return () => {
      if (singleClickTimerRef.current) window.clearTimeout(singleClickTimerRef.current);
      if (touchSelTimerRef.current) window.clearTimeout(touchSelTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const nextPart = initialPart && parts.some((p) => p.partNumber === initialPart) ? initialPart : (parts[0]?.partNumber ?? 1);
    setActivePartNum(nextPart);
    const pObj = parts.find((p) => p.partNumber === nextPart) ?? parts[0];
    setActiveQ(pObj?.questions[0]?.number ?? 1);
  }, [testId, parts, initialPart]);

  useEffect(() => {
    onPartVisit?.(activePartNum);
  }, [activePartNum, onPartVisit]);

  // Close Vocab modal on Escape
  useEffect(() => {
    if (!vocabPopup) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVocabPopup(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [vocabPopup]);

  const part = parts.find((p) => p.partNumber === activePartNum) ?? parts[0];
  const allQuestions = useMemo(() => parts.flatMap((p) => p.questions), [parts]);
  const flagged = useMemo(() => new Set(flaggedList), [flaggedList]);

  useEffect(() => {
    if (submitted) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [submitted, setSecondsLeft]);

  // Auto-exit mobile fullscreen when switching to desktop or when the Reading timer hits 00:00
  useEffect(() => {
    if (isMdUp && mobileFullscreen) {
      setMobileFullscreen(false);
      setOrbMenuOpen(false);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
  }, [isMdUp, mobileFullscreen]);

  useEffect(() => {
    if (secondsLeft === 0 && mobileFullscreen) {
      setMobileFullscreen(false);
      setOrbMenuOpen(false);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      playSoftCue('timer-end', soundEnabled);
    }
  }, [secondsLeft, mobileFullscreen, soundEnabled]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        // Keep CSS overlay closed if user exited native fullscreen via OS gesture/back button
        setMobileFullscreen(false);
        setOrbMenuOpen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }, []);

  function enterMobileFullscreen() {
    setMobileTab('split');
    setOrbMenuOpen(false);
    setMobileFullscreen(true);
    try {
      const el = document.documentElement;
      if (el.requestFullscreen && !document.fullscreenElement) {
        void el.requestFullscreen().catch(() => {
          // Graceful CSS fixed-inset-0 fallback on WebView/iOS Safari
        });
      }
    } catch {
      // Ignore unsupported fullscreen API
    }
  }

  function exitMobileFullscreen() {
    setMobileFullscreen(false);
    setOrbMenuOpen(false);
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // Ignore
    }
  }

  useEffect(() => {
    const answered = allQuestions.filter((q) => Boolean((answers[q.number] ?? '').trim())).length;
    onSessionUpdate?.(activePartNum, answered, allQuestions.length);
  }, [activePartNum, answers, allQuestions, onSessionUpdate]);

  // All word GIDs belonging to the currently visible passage (for scoped Clear)
  const currentPassageWordGids = useMemo(() => {
    const list: string[] = [];
    for (const para of part?.paragraphs ?? []) {
      for (const sent of para.sentences) {
        if (sent.imageUrl) continue;
        const count = sent.text.split(/\s+/).filter(Boolean).length;
        for (let i = 0; i < count; i++) list.push(`${sent.gid}-w${i}`);
      }
    }
    return list;
  }, [part]);

  const currentPassageHighlightCount = useMemo(
    () => currentPassageWordGids.filter((g) => Boolean(highlights[g])).length,
    [currentPassageWordGids, highlights]
  );

  const activeEvidenceGid = useMemo(() => {
    if (!submitted && !highlightedEvidenceGid) return null;
    if (highlightedEvidenceGid) return highlightedEvidenceGid;
    return allQuestions.find((q) => q.number === activeQ)?.evidenceGid ?? null;
  }, [submitted, highlightedEvidenceGid, activeQ, allQuestions]);

  const reviewItems: ReviewItem[] = useMemo(() => {
    if (!submitted && !reviewOpen) return [];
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
  }, [submitted, reviewOpen, allQuestions, answers, flagged]);

  function showToast(msg: string) {
    setVocabToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setVocabToast(null), 2200);
  }

  function startDrag(e: React.PointerEvent) {
    e.preventDefault();
    draggingRef.current = true;
    setIsDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onDrag(e: React.PointerEvent) {
    if (draggingRef.current && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.max(22, Math.min(78, pct)));
    } else if (mobileDraggingRef.current && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.height <= 0) return;
      const pct = ((e.clientY - rect.top) / rect.height) * 100;
      setMobileSplitPct(Math.max(22, Math.min(76, pct)));
    }
  }
  function stopDrag() {
    if (draggingRef.current) {
      draggingRef.current = false;
      setIsDragging(false);
    }
    if (mobileDraggingRef.current) {
      mobileDraggingRef.current = false;
      setIsMobileDragging(false);
    }
  }
  function startMobileDrag(e: React.PointerEvent) {
    e.preventDefault();
    mobileDraggingRef.current = true;
    setIsMobileDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  /** Mouse & touch text-selection capture scoped strictly to the passage container. */
  function handleSelectionEnd() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0 || !passageRef.current) {
      setSelectionBar(null);
      return;
    }
    const text = sel.toString().trim();
    if (!text || text.length < 2) {
      setSelectionBar(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const words = Array.from(passageRef.current.querySelectorAll('[data-word-gid]'));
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

  function applyBlueHighlight(gids: string[]) {
    setHighlights((prev) => {
      const next = { ...prev };
      for (const g of gids) next[g] = DEFAULT_HL_COLOR;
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

  function cleanToken(raw: string): string {
    return raw.trim().replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '');
  }

  function openVocabModal(displayText: string, sentenceText: string) {
    const cleaned = cleanToken(displayText).toLowerCase();
    if (!cleaned) return;
    const entry = MINI_DICTIONARY[cleaned];
    setMeaningDraft(entry?.definition ?? '');
    setVocabPopup({
      displayWord: cleanToken(displayText) || displayText.trim(),
      cleanWord: cleaned,
      sentenceText,
    });
    setSelectionBar(null);
    window.getSelection()?.removeAllRanges();
  }

  function handleWordClick(wordGid: string) {
    if (!highlightEnabled) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    if (singleClickTimerRef.current) window.clearTimeout(singleClickTimerRef.current);
    // Short debounce so double-click to Add to Vocab never flickers the highlight state
    singleClickTimerRef.current = window.setTimeout(() => {
      setHighlights((prev) => {
        const next = { ...prev };
        if (next[wordGid]) delete next[wordGid];
        else next[wordGid] = DEFAULT_HL_COLOR;
        return next;
      });
    }, 200);
  }

  function handleWordDoubleClick(rawWord: string, sentenceText: string) {
    if (singleClickTimerRef.current) {
      window.clearTimeout(singleClickTimerRef.current);
      singleClickTimerRef.current = null;
    }
    openVocabModal(rawWord, sentenceText);
  }

  function handleAddToVocab() {
    if (!vocabPopup) return;
    const entry = MINI_DICTIONARY[vocabPopup.cleanWord];
    onAddVocab({
      id: `vocab-${vocabPopup.cleanWord.replace(/\s+/g, '-')}`,
      word: vocabPopup.cleanWord,
      contextSentence: vocabPopup.sentenceText,
      sourceLabel: `Reading Passage ${part.partNumber}`,
      pos: entry?.pos,
      definition: meaningDraft.trim() || entry?.definition || 'Saved from Reading passage.',
      bn: entry?.bn,
      hi: entry?.hi,
      ur: entry?.ur,
    });
    playSoftCue('tick', soundEnabled);
    showToast(`Added "${vocabPopup.displayWord}" to Tools → Vocab`);
    setVocabPopup(null);
  }

  function goToPassage(nextPart: number) {
    setActivePartNum(nextPart);
    const targetObj = parts.find((p) => p.partNumber === nextPart);
    if (targetObj?.questions[0]) setActiveQ(targetObj.questions[0].number);
    setHighlightedEvidenceGid(null);
    setSelectionBar(null);
    if (mobileTab === 'questions') setMobileTab('passage');
    if (passageRef.current) passageRef.current.scrollTop = 0;
    if (questionsRef.current) questionsRef.current.scrollTop = 0;
  }

  function jumpToEvidence(partNum: number, qNum: number, gid?: string) {
    setActivePartNum(partNum);
    setActiveQ(qNum);
    setHighlightedEvidenceGid(gid ?? null);
    if (mobileTab !== 'split') setMobileTab('passage');
    window.setTimeout(() => {
      if (gid && passageRef.current) {
        passageRef.current
          .querySelector(`[data-sentence-gid="${gid}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 90);
  }

  function handlePaletteSelect(partNum: number, qNum: number) {
    setActivePartNum(partNum);
    setActiveQ(qNum);
    if (mobileTab !== 'split') setMobileTab('questions');
    window.setTimeout(() => {
      document.getElementById(`mc-q-${qNum}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }

  function submitReading(opts?: { openReview?: boolean; goWriting?: boolean }) {
    setSubmitted(true);
    playSoftCue('submit', soundEnabled);
    const results = allQuestions.map((q) => {
      const userAns = answers[q.number] ?? '';
      const r = gradeAnswer(userAns, {
        accepted: q.acceptedVariants,
        maxWords: q.maxWords,
        isMultiSelect: q.type === 'mcq-multi' && !q.sharedGroupKey,
      });
      return {
        type: q.type,
        isCorrect: r.isCorrect,
        snapshot: {
          n: q.number,
          u: userAns.trim(),
          c: q.acceptedVariants.join(' | '),
          ok: r.isCorrect,
          status: r.status,
        },
      };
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
      testId,
      title: `Academic Reading (${parts.length} Passages)`,
      mode,
      timestamp: Date.now(),
      band: scaledRawToBand(correct, allQuestions.length, 'academic-reading'),
      rawCorrect: correct,
      rawTotal: allQuestions.length,
      durationSec: Math.max(60, 60 * 60 - secondsLeft),
      questionTypes: Array.from(typeMap.values()),
      questionResults: results.map((r) => r.snapshot),
    });
    if (opts?.openReview) {
      setDrawerMode('review');
      setReviewOpen(true);
    } else if (opts?.goWriting && onGoToWriting) {
      onGoToWriting();
    }
  }

  function clearCurrentPassage() {
    const partNumsSet = new Set((part?.questions ?? []).map((q) => q.number));
    setAnswers((prev) => {
      const next = { ...prev };
      for (const n of partNumsSet) delete next[n];
      return next;
    });
    setFlaggedList((prev) => prev.filter((n) => !partNumsSet.has(n)));
    if (currentPassageWordGids.length > 0) {
      removeHighlight(currentPassageWordGids);
    }
    if (submitted) setSubmitted(false);
    setReviewOpen(false);
    setHighlightedEvidenceGid(null);
  }

  function resetAll(removeHistory = false) {
    setAnswers({});
    setFlaggedList([]);
    setHighlights({});
    setSubmitted(false);
    setReviewOpen(false);
    setHighlightedEvidenceGid(null);
    setSecondsLeft(60 * 60);
    clearReadingCacheKeys(testId);
    if (removeHistory) onClearHistory?.();
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const lowTime = secondsLeft < 120 && !submitted;
  const warnTime = secondsLeft < 600 && !lowTime && !submitted;

  const partNums = parts.map((p) => p.partNumber);
  const currentIdx = partNums.indexOf(activePartNum);
  const prevPartNum = currentIdx > 0 ? partNums[currentIdx - 1] : null;
  const nextPartNum = currentIdx >= 0 && currentIdx < partNums.length - 1 ? partNums[currentIdx + 1] : null;
  const isLastPart = nextPartNum === null;

  const activePartQs = part?.questions ?? [];
  const partAnsweredCount = activePartQs.filter((q) => Boolean((answers[q.number] ?? '').trim())).length;
  const totalAnsweredCount = allQuestions.filter((q) => Boolean((answers[q.number] ?? '').trim())).length;
  const overallPct = allQuestions.length > 0 ? Math.round((totalAnsweredCount / allQuestions.length) * 100) : 0;

  // Balanced active-part question grid (max 10 per row, symmetric split above 10 — zero ugly 10+3 orphans)
  const desktopPartCols =
    activePartQs.length <= 10 ? Math.max(1, activePartQs.length) : Math.ceil(activePartQs.length / 2);
  const mobilePartCols =
    activePartQs.length <= 6
      ? Math.max(1, activePartQs.length)
      : activePartQs.length <= 14
        ? Math.ceil(activePartQs.length / 2)
        : 5;

  const totalCorrect = submitted ? reviewItems.filter((i) => i.isCorrect).length : 0;
  const totalBand = submitted ? scaledRawToBand(totalCorrect, allQuestions.length, 'academic-reading') : 0;

  const isWordStarred = vocabPopup ? starredWords.has(vocabPopup.cleanWord) : false;
  const fsActive = mobileFullscreen && !isMdUp;

  return (
    <div
      data-mobile-fullscreen={fsActive ? 'true' : 'false'}
      className={`flex flex-col md:h-[calc(100dvh-3.5rem)] md:overflow-hidden ${
        fsActive
          ? 'fixed inset-0 z-[60] h-dvh w-screen overflow-hidden'
          : mobileTab === 'split'
            ? 'h-[calc(100dvh-3.5rem-4.25rem-env(safe-area-inset-bottom,0px))] overflow-hidden'
            : ''
      } ${isDragging || isMobileDragging ? 'select-none' : ''}`}
      style={fsActive ? { backgroundColor: 'var(--mc-bg)' } : undefined}
    >
      {/* Ultra-clean Reading Toolbar (hidden in mobile fullscreen focus mode) */}
      <div
        role="toolbar"
        aria-label="Reading tools"
        className={`${fsActive ? 'hidden' : 'flex'} shrink-0 flex-wrap items-center justify-between gap-1.5 border-b px-2.5 py-1.5 sm:gap-2 sm:px-5 sm:py-2`}
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        <div className="flex items-center gap-1" role="group" aria-label="Passage tabs">
          {parts.map((p) => {
            const active = p.partNumber === activePartNum;
            return active ? (
              <button
                key={p.partNumber}
                type="button"
                aria-pressed={true}
                onClick={() => goToPassage(p.partNumber)}
                className="inline-flex min-h-[34px] items-center justify-center rounded-xl border px-2.5 py-1 text-xs font-extrabold whitespace-nowrap transition sm:min-h-[36px] sm:px-3 sm:py-1.5"
                style={{
                  borderColor: 'var(--mc-reading)',
                  backgroundColor: 'var(--mc-reading-soft)',
                  color: 'var(--mc-reading)',
                }}
              >
                <span className="sm:hidden">P{p.partNumber}</span>
                <span className="hidden sm:inline">Passage {p.partNumber} · {p.rangeLabel}</span>
              </button>
            ) : (
              <button
                key={p.partNumber}
                type="button"
                aria-pressed={false}
                aria-label={`Jump to Passage ${p.partNumber}`}
                onClick={() => goToPassage(p.partNumber)}
                className="font-mono-num inline-flex min-h-[34px] min-w-[36px] items-center justify-center rounded-xl border px-2 py-1 text-xs font-bold transition hover:opacity-90 sm:min-h-[36px] sm:min-w-[40px] sm:px-2.5 sm:py-1.5"
                style={{
                  borderColor: 'var(--mc-border)',
                  backgroundColor: 'var(--mc-bg)',
                  color: 'var(--mc-muted)',
                }}
              >
                P{p.partNumber}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <span
            className={`font-mono-num inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold sm:min-h-[36px] sm:gap-1.5 sm:px-3 sm:py-1.5 ${lowTime ? 'mc-timer-urgent' : ''}`}
            style={{
              borderColor: lowTime ? '#b91c1c' : warnTime ? '#b45309' : 'var(--mc-border)',
              color: lowTime ? '#b91c1c' : warnTime ? '#b45309' : 'var(--mc-text)',
            }}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            {mm}:{ss}
          </span>
          {lowTime && <Mascot pose="streak_sprint" size={28} motion="one-shot" />}

          <ClearAnswersMenu
            skillLabel="Reading"
            partLabel={`Passage ${activePartNum}`}
            hasPartData={
              activePartQs.some((q) => Boolean((answers[q.number] ?? '').trim()) || flagged.has(q.number)) ||
              currentPassageHighlightCount > 0
            }
            hasAllData={
              totalAnsweredCount > 0 ||
              flaggedList.length > 0 ||
              Object.keys(highlights).length > 0 ||
              submitted ||
              secondsLeft < 60 * 60
            }
            onClearPart={clearCurrentPassage}
            onClearAll={(rmHist) => resetAll(rmHist)}
          />

          <button
            type="button"
            aria-pressed={highlightEnabled}
            aria-label={highlightEnabled ? 'Disable blue highlight tool' : 'Enable blue highlight tool'}
            onClick={() => setHighlightEnabled((v) => !v)}
            className="inline-flex h-[34px] min-w-[34px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-bold transition sm:h-auto sm:min-h-[36px] sm:px-2.5 sm:py-1.5"
            style={{
              borderColor: highlightEnabled ? '#0284c7' : 'var(--mc-border)',
              backgroundColor: highlightEnabled ? 'var(--mc-hl-blue)' : 'transparent',
              color: highlightEnabled ? '#0c4a6e' : 'var(--mc-muted)',
            }}
            title="Tap or select text to highlight in blue · Double-click any word to save to Vocab"
          >
            <Highlighter className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Highlight</span>
          </button>
        </div>
      </div>

      {/* Compact Submitted Score Strip (hidden in mobile fullscreen focus mode) */}
      {submitted && !fsActive && (
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2 sm:px-5"
          style={{ backgroundColor: 'rgba(22,163,74,0.08)', borderColor: '#16a34a' }}
        >
          <p className="font-mono-num text-xs font-extrabold sm:text-sm" style={{ color: 'var(--mc-text)' }}>
            Submitted: {totalCorrect}/{allQuestions.length} Correct · Est. Band {totalBand.toFixed(1)}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setDrawerMode('review');
                setReviewOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--mc-reading)' }}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Open Review Panel
            </button>
            {onGoToWriting && (
              <button
                type="button"
                onClick={onGoToWriting}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--mc-writing)' }}
              >
                Go to Writing Section
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile Passage / Split / Questions Segmented Toggle (hidden in fullscreen focus mode) */}
      <div
        className={`${fsActive ? 'hidden' : 'block'} shrink-0 border-b px-3 py-2 md:hidden`}
        style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}
      >
        <div
          className="grid grid-cols-3 gap-1 rounded-xl border p-1"
          style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
          role="tablist"
          aria-label="Mobile reading layout"
        >
          {[
            { id: 'passage' as const, label: `Passage ${part.partNumber}` },
            { id: 'split' as const, label: 'Split', icon: true },
            { id: 'questions' as const, label: `Q${part.rangeLabel.replace(/^Q/i, '')}` },
          ].map((t) => {
            const active = mobileTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMobileTab(t.id)}
                className="inline-flex min-h-[38px] min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-extrabold whitespace-nowrap transition"
                style={{
                  backgroundColor: active ? 'var(--mc-reading-soft)' : 'transparent',
                  color: active ? 'var(--mc-reading)' : 'var(--mc-muted)',
                  boxShadow: active ? 'inset 0 0 0 1px var(--mc-reading)' : undefined,
                }}
              >
                {t.icon && <Rows2 className="h-3.5 w-3.5 shrink-0" />}
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Resizable Split Pane (desktop: side-by-side, mobile split: top-and-bottom) */}
      <div
        ref={containerRef}
        className="relative flex min-h-0 flex-1 flex-col md:flex-row"
        onPointerMove={onDrag}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
      >
        {/* Live split ratio indicator (visible ONLY while actively dragging the divider) */}
        {isDragging && isMdUp && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed left-1/2 top-24 z-50 -translate-x-1/2 rounded-full border px-3 py-1 font-mono-num text-xs font-extrabold shadow-lg"
            style={{
              backgroundColor: 'var(--mc-surface)',
              borderColor: 'var(--mc-reading)',
              color: 'var(--mc-reading)',
            }}
          >
            {Math.round(splitPct)}% Reading · {Math.round(100 - splitPct)}% Questions
          </div>
        )}
        {isMobileDragging && !isMdUp && (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed left-1/2 top-24 z-50 -translate-x-1/2 rounded-full border px-3 py-1 font-mono-num text-xs font-extrabold shadow-lg"
            style={{
              backgroundColor: 'var(--mc-surface)',
              borderColor: 'var(--mc-reading)',
              color: 'var(--mc-reading)',
            }}
          >
            {Math.round(mobileSplitPct)}% Passage · {Math.round(100 - mobileSplitPct)}% Questions
          </div>
        )}

        {/* Passage Pane */}
        <article
          ref={passageRef}
          onMouseUp={handleSelectionEnd}
          onTouchEnd={() => {
            if (touchSelTimerRef.current) window.clearTimeout(touchSelTimerRef.current);
            touchSelTimerRef.current = window.setTimeout(handleSelectionEnd, 120);
          }}
          className={`${
            mobileTab === 'passage' || mobileTab === 'split' ? 'block' : 'hidden'
          } min-h-0 min-w-0 overflow-y-auto px-4 py-4 sm:px-8 md:block md:h-full md:py-6 md:pb-20 ${
            mobileTab === 'split' ? 'shrink-0' : ''
          }`}
          style={
            isMdUp
              ? { flexBasis: `${splitPct}%`, flexGrow: 0, flexShrink: 0 }
              : mobileTab === 'split'
                ? { flexBasis: `${mobileSplitPct}%`, flexGrow: 0, flexShrink: 0 }
                : undefined
          }
        >
          <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--mc-reading)' }}>
            {part.label} · {part.rangeLabel} · Tap to highlight blue · Double-click word to add to Vocab
          </p>
          <h1 className="font-display mt-2 text-lg font-extrabold">{part.title}</h1>
          {part.subtitle && (
            <p className="mt-1 text-sm italic" style={{ color: 'var(--mc-muted)' }}>
              {part.subtitle}
            </p>
          )}

          {/* Minimal Floating Selection Bar (Blue Highlight + Vocab + Clear) */}
          {selectionBar && (
            <div
              role="toolbar"
              aria-label="Selection actions"
              className="sticky top-2 z-20 mt-4 inline-flex flex-wrap items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold shadow-lg"
              style={{ backgroundColor: 'var(--mc-surface)', borderColor: '#0284c7' }}
            >
              <span className="max-w-[140px] truncate" style={{ color: 'var(--mc-muted)' }}>
                &ldquo;{selectionBar.text}&rdquo;
              </span>
              <button
                type="button"
                onClick={() => applyBlueHighlight(selectionBar.gids)}
                className="inline-flex items-center gap-1 rounded border px-2 py-0.5"
                style={{
                  borderColor: '#0284c7',
                  backgroundColor: 'var(--mc-hl-blue)',
                  color: '#0c4a6e',
                }}
              >
                <Highlighter className="h-3 w-3" />
                Highlight
              </button>
              <button
                type="button"
                onClick={() => openVocabModal(selectionBar.text, selectionBar.text)}
                className="inline-flex items-center gap-1 rounded border px-2 py-0.5"
                style={{ borderColor: 'var(--mc-reading)', color: 'var(--mc-reading)' }}
              >
                <BookmarkPlus className="h-3 w-3" />
                + Vocab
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

          <div className="font-reading-serif mt-6 space-y-5 break-words text-sm leading-8">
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
                    <h2 className="font-display m-0 text-sm font-bold sm:text-lg" style={{ color: 'var(--mc-text)' }}>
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
                                  return (
                                    <span key={wordGid}>
                                      <span
                                        data-word-gid={wordGid}
                                        data-hl-color={color}
                                        className="mc-word"
                                        onClick={() => handleWordClick(wordGid)}
                                        onDoubleClick={() => handleWordDoubleClick(w, sent.text)}
                                      >
                                        {w}
                                      </span>
                                      {wIdx < words.length - 1 ? ' ' : null}
                                    </span>
                                  );
                                })}
                                {isGuided && (
                                  <span
                                    className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full align-middle text-xs font-bold text-white"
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

          {currentPassageHighlightCount > 0 && (
            <button
              type="button"
              onClick={() => removeHighlight(currentPassageWordGids)}
              className="mt-6 text-xs font-semibold underline"
              style={{ color: 'var(--mc-muted)' }}
            >
              Clear {currentPassageHighlightCount} highlights in Passage {part.partNumber}
            </button>
          )}
        </article>

        {/* Tactile, Extendable Resizable Border (drag left or right; double-click to reset 50/50) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Drag left or right to resize passage and questions panels"
          aria-valuenow={Math.round(splitPct)}
          aria-valuemin={22}
          aria-valuemax={78}
          tabIndex={0}
          data-dragging={isDragging ? 'true' : 'false'}
          title="Drag left or right to resize · Double-click to reset 50/50"
          onPointerDown={startDrag}
          onDoubleClick={() => setSplitPct(50)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setSplitPct((p) => Math.max(22, p - 4));
            if (e.key === 'ArrowRight') setSplitPct((p) => Math.min(78, p + 4));
            if (e.key === 'Home') setSplitPct(50);
          }}
          className="mc-splitter relative z-10 hidden w-3 shrink-0 items-center justify-center md:flex"
        >
          <span
            aria-hidden="true"
            className="mc-splitter-line pointer-events-none h-full w-[2px]"
          />
          <span
            aria-hidden="true"
            className="mc-splitter-grip pointer-events-none absolute flex h-12 w-4 items-center justify-center rounded-full border shadow-sm"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        </div>

        {/* Mobile-Only Horizontal Resizable Drag Bar (shown only in Split View) */}
        {mobileTab === 'split' && (
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Drag up or down to resize passage and questions height"
            aria-valuenow={Math.round(mobileSplitPct)}
            aria-valuemin={22}
            aria-valuemax={76}
            tabIndex={0}
            data-dragging={isMobileDragging ? 'true' : 'false'}
            onPointerDown={startMobileDrag}
            onDoubleClick={() => setMobileSplitPct(46)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp') setMobileSplitPct((p) => Math.max(22, p - 4));
              if (e.key === 'ArrowDown') setMobileSplitPct((p) => Math.min(76, p + 4));
              if (e.key === 'Home') setMobileSplitPct(46);
            }}
            className="relative z-20 flex h-6 w-full shrink-0 cursor-row-resize touch-none items-center justify-center border-y md:hidden"
            style={{
              backgroundColor: isMobileDragging ? 'var(--mc-reading-soft)' : 'var(--mc-surface)',
              borderColor: isMobileDragging ? 'var(--mc-reading)' : 'var(--mc-border)',
            }}
          >
            <span
              className="flex h-4 w-16 items-center justify-center rounded-full border shadow-sm"
              style={{
                backgroundColor: 'var(--mc-bg)',
                borderColor: isMobileDragging ? 'var(--mc-reading)' : 'var(--mc-border)',
                color: isMobileDragging ? 'var(--mc-reading)' : 'var(--mc-muted)',
              }}
            >
              <GripHorizontal className="h-3.5 w-3.5" />
            </span>
          </div>
        )}

        {/* Questions Pane */}
        <section
          ref={questionsRef}
          aria-label="Reading questions"
          className={`${
            mobileTab === 'questions' || mobileTab === 'split' ? 'block' : 'hidden'
          } min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 md:block md:h-full md:border-t-0 md:py-5 md:pb-20 ${
            mobileTab === 'split' ? '' : 'border-t'
          }`}
          style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
        >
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
                guidedMode={false}
                onLocateEvidence={(qNum, gid) => jumpToEvidence(part.partNumber, qNum, gid)}
                accentVar="var(--mc-reading)"
                softVar="var(--mc-reading-soft)"
              />
            ))}
          </div>
        </section>
      </div>

      {/* Slim Active-Passage Question Navigator (hidden in mobile fullscreen focus mode) */}
      <footer
        aria-label="Reading passage and question navigation"
        className={`${fsActive ? 'hidden' : 'block'} mt-2 shrink-0 overflow-hidden border-t md:fixed md:inset-x-0 md:bottom-0 md:z-30 md:mt-0 md:shadow-[0_-8px_24px_rgba(0,0,0,0.08)]`}
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        {/* Thin overall progress bar across all passages */}
        <div className="h-[2px] w-full" style={{ backgroundColor: 'var(--mc-surface-muted)' }} aria-hidden="true">
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${overallPct}%`, backgroundColor: '#16a34a' }}
          />
        </div>

        <div className="mx-auto flex max-w-7xl flex-col gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-4 sm:py-2 lg:flex-row lg:items-center lg:gap-3">
          {/* Active passage label + counts + mobile Grid toggle in Split View */}
          <div className="flex shrink-0 items-center justify-between gap-2 lg:min-w-[84px] lg:flex-col lg:items-start lg:gap-0">
            <div className="flex items-center gap-2 lg:flex-col lg:items-start lg:gap-0">
              <span className="text-xs font-extrabold leading-tight" style={{ color: 'var(--mc-reading)' }}>
                Passage {activePartNum}
              </span>
              <span className="font-mono-num text-xs font-bold leading-tight" style={{ color: 'var(--mc-muted)' }}>
                {partAnsweredCount}/{activePartQs.length} · {totalAnsweredCount}/{allQuestions.length} all
              </span>
            </div>
            {mobileTab === 'split' && (
              <button
                type="button"
                onClick={() => setMobileGridOpen((o) => !o)}
                aria-expanded={mobileGridOpen}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-bold md:hidden"
                style={{
                  borderColor: mobileGridOpen ? 'var(--mc-reading)' : 'var(--mc-border)',
                  backgroundColor: mobileGridOpen ? 'var(--mc-reading-soft)' : 'var(--mc-bg)',
                  color: mobileGridOpen ? 'var(--mc-reading)' : 'var(--mc-text)',
                }}
              >
                <span>{mobileGridOpen ? 'Hide grid' : 'Grid'}</span>
                {mobileGridOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              </button>
            )}
          </div>

          {/* Active passage's exact question boxes — collapsible on mobile Split View for spacious reading! */}
          {(isMdUp || mobileTab !== 'split' || mobileGridOpen) && (
          <div
            className="mc-part-qgrid min-w-0 flex-1"
            style={{
              ['--mc-part-cols-mobile' as string]: mobilePartCols,
              ['--mc-part-cols' as string]: desktopPartCols,
            }}
          >
            {activePartQs.map((q) => {
              const answered = Boolean((answers[q.number] ?? '').trim());
              const isFlagged = flagged.has(q.number);
              const isCurrent = activeQ === q.number;
              let bg = 'var(--mc-bg)';
              let border = 'var(--mc-border)';
              let color = 'var(--mc-muted)';

              if (submitted) {
                const res = gradeAnswer(answers[q.number] ?? '', {
                  accepted: q.acceptedVariants,
                  maxWords: q.maxWords,
                  isMultiSelect: q.type === 'mcq-multi' && !q.sharedGroupKey,
                });
                bg = res.isCorrect ? '#16a34a' : '#dc2626';
                border = res.isCorrect ? '#15803d' : '#b91c1c';
                color = '#ffffff';
              } else if (answered) {
                bg = '#16a34a';
                border = '#15803d';
                color = '#ffffff';
              }

              return (
                <button
                  key={q.number}
                  type="button"
                  onClick={() => handlePaletteSelect(activePartNum, q.number)}
                  aria-label={`Question ${q.number}${answered ? ', answered' : ', unanswered'}${isFlagged ? ', flagged' : ''}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  className="font-mono-num relative flex h-8 w-full min-w-0 items-center justify-center rounded-lg border text-xs font-bold transition hover:opacity-90 sm:h-7 sm:rounded-md sm:text-xs"
                  style={{
                    backgroundColor: bg,
                    borderColor: border,
                    color,
                    boxShadow: isCurrent ? '0 0 0 1.5px var(--mc-reading)' : undefined,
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
          )}

          {/* Slim Action Controls */}
          <div className="flex flex-wrap items-center justify-stretch gap-1.5 sm:justify-end lg:shrink-0">
            <button
              type="button"
              onClick={() => {
                setDrawerMode(submitted ? 'review' : 'answer-keys');
                setReviewOpen(true);
              }}
              className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition hover:opacity-85 sm:min-h-0 sm:flex-none sm:rounded-full sm:py-1 sm:text-xs"
              style={{
                borderColor: 'var(--mc-reading)',
                backgroundColor: 'var(--mc-reading-soft)',
                color: 'var(--mc-reading)',
              }}
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
              <span>Answer Keys</span>
            </button>

            {prevPartNum !== null && (
              <button
                type="button"
                onClick={() => goToPassage(prevPartNum)}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition hover:opacity-85 sm:min-h-0 sm:flex-none sm:rounded-full sm:py-1 sm:text-xs"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                <span className="sm:hidden">P{prevPartNum}</span>
                <span className="hidden sm:inline">Passage {prevPartNum}</span>
              </button>
            )}

            {!isLastPart ? (
              <button
                type="button"
                onClick={() => goToPassage(nextPartNum)}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:opacity-90 sm:min-h-0 sm:flex-none sm:rounded-full sm:py-1 sm:text-xs"
                style={{ backgroundColor: 'var(--mc-reading)' }}
              >
                <span className="sm:hidden">Next · P{nextPartNum}</span>
                <span className="hidden sm:inline">Next · Passage {nextPartNum}</span>
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/20">
                  <ArrowRight className="h-2.5 w-2.5" strokeWidth={2.5} />
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (submitted) {
                      setDrawerMode('review');
                      setReviewOpen(true);
                    } else {
                      submitReading({ openReview: true });
                    }
                  }}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap text-white transition hover:opacity-90 sm:min-h-0 sm:flex-none sm:rounded-full sm:py-1 sm:text-xs"
                  style={{ backgroundColor: 'var(--mc-reading)' }}
                >
                  <ClipboardCheck className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                  <span>{submitted ? 'Review' : 'Submit'}</span>
                </button>
                {onGoToWriting && (
                  <button
                    type="button"
                    onClick={() => submitReading({ goWriting: true })}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:opacity-90 sm:min-h-0 sm:flex-none sm:rounded-full sm:py-1 sm:text-xs"
                    style={{ backgroundColor: 'var(--mc-writing)' }}
                  >
                    <span className="sm:hidden">Writing</span>
                    <span className="hidden sm:inline">Submit &amp; Go to Writing Section</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                  </button>
                )}
                {submitted && (
                  <button
                    type="button"
                    onClick={() => resetAll(false)}
                    className="min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-bold sm:min-h-0 sm:rounded-full sm:py-1 sm:text-xs"
                    style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}
                  >
                    Reset
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </footer>

      {/* Mobile-Only Reading Fullscreen Focus Orb (strictly hidden on desktop/laptop!) */}
      {!fsActive ? (
        <div className="fixed right-3 top-1/2 z-40 -translate-y-1/2 md:hidden">
          <button
            type="button"
            onClick={enterMobileFullscreen}
            aria-label="Enter fullscreen reading mode"
            title="Fullscreen focus mode"
            className="mc-focus-orb-wiggle mc-glass-sheet flex h-12 w-12 items-center justify-center rounded-full border-2 shadow-xl transition hover:scale-105"
            style={{
              backgroundColor: 'var(--mc-reading)',
              borderColor: 'color-mix(in oklab, var(--mc-surface) 85%, transparent)',
              color: '#ffffff',
            }}
          >
            <Maximize2 className="h-5 w-5" strokeWidth={2.2} />
          </button>
        </div>
      ) : (
        <div
          className="fixed right-3 top-[max(0.75rem,env(safe-area-inset-top,0px))] z-[70] flex flex-col items-end gap-2 md:hidden"
          aria-label="Fullscreen reading controls"
        >
          <button
            type="button"
            onClick={() => setOrbMenuOpen((v) => !v)}
            aria-expanded={orbMenuOpen}
            aria-label={`Reading timer ${mm}:${ss}. Tap to open fullscreen controls`}
            className={`mc-glass-sheet flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 shadow-2xl transition active:scale-95 ${lowTime ? 'mc-timer-urgent' : ''}`}
            style={{
              borderColor: lowTime ? '#dc2626' : warnTime ? '#b45309' : 'var(--mc-reading)',
              color: lowTime ? '#dc2626' : warnTime ? '#b45309' : 'var(--mc-reading)',
            }}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
            <span className="font-mono-num text-xs font-extrabold leading-tight">
              {mm}:{ss}
            </span>
          </button>

          {orbMenuOpen && (
            <div
              role="menu"
              aria-label="Fullscreen passage switcher"
              className="mc-orb-unfold mc-glass-sheet flex min-w-[200px] flex-col gap-2 rounded-2xl p-2 shadow-2xl"
              style={{ color: 'var(--mc-text)' }}
            >
              <button
                type="button"
                role="menuitem"
                onClick={exitMobileFullscreen}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition active:scale-95"
                style={{
                  borderColor: 'var(--mc-border)',
                  backgroundColor: 'var(--mc-bg)',
                  color: 'var(--mc-text)',
                }}
              >
                <Minimize2 className="h-4 w-4 shrink-0" style={{ color: 'var(--mc-reading)' }} />
                <span>Full screen · Exit</span>
              </button>

              <div
                className="flex items-center justify-center gap-1.5"
                role="group"
                aria-label="Switch reading passage"
              >
                {parts.map((p) => {
                  const active = p.partNumber === activePartNum;
                  return (
                    <button
                      key={p.partNumber}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => {
                        goToPassage(p.partNumber);
                        setOrbMenuOpen(false);
                      }}
                      className={`font-mono-num flex items-center justify-center rounded-xl border font-extrabold transition-all duration-200 ${
                        active
                          ? 'h-12 flex-[1.7] text-sm shadow-md'
                          : 'h-9 flex-1 text-xs opacity-85 hover:opacity-100'
                      }`}
                      style={{
                        borderColor: active ? 'var(--mc-reading)' : 'var(--mc-border)',
                        backgroundColor: active ? 'var(--mc-reading)' : 'var(--mc-bg)',
                        color: active ? '#ffffff' : 'var(--mc-muted)',
                      }}
                    >
                      P{p.partNumber}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <ReadingReviewDrawer
        open={reviewOpen}
        items={reviewItems}
        drawerMode={drawerMode}
        defaultPartFilter={activePartNum}
        onClose={() => setReviewOpen(false)}
        onJumpToEvidence={(pNum, qNum, gid) => jumpToEvidence(pNum, qNum, gid)}
        onGoToWriting={onGoToWriting}
        onRetry={() => resetAll(false)}
      />

      {/* Double-Click / Selection Quick Add-to-Vocab Modal */}
      {vocabPopup && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVocabPopup(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Add ${vocabPopup.displayWord} to Vocab`}
            className="w-full max-w-sm rounded-2xl border p-5 shadow-2xl"
            style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mc-reading)' }}>
                  Tools → Vocab Notebook
                </p>
                <h3 className="font-display mt-0.5 text-lg font-extrabold">{vocabPopup.displayWord}</h3>
              </div>
              <button type="button" onClick={() => setVocabPopup(null)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <p
              className="mt-2.5 line-clamp-2 rounded-lg border px-2.5 py-2 text-xs italic"
              style={{
                borderColor: 'var(--mc-border)',
                backgroundColor: 'var(--mc-bg)',
                color: 'var(--mc-muted)',
              }}
            >
              &ldquo;{vocabPopup.sentenceText}&rdquo;
            </p>

            <div className="mt-3">
              <label className="mb-1 block text-xs font-bold" htmlFor="mc-vocab-meaning">
                Meaning (optional)
              </label>
              <textarea
                id="mc-vocab-meaning"
                rows={2}
                value={meaningDraft}
                onChange={(e) => setMeaningDraft(e.target.value)}
                placeholder="Write a quick meaning, synonym, or reminder…"
                className="w-full resize-none rounded-lg border p-2 text-xs"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
              />
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              {isWordStarred && onRemoveVocab && (
                <button
                  type="button"
                  onClick={() => {
                    onRemoveVocab(vocabPopup.cleanWord);
                    showToast(`Removed "${vocabPopup.displayWord}" from Vocab`);
                    setVocabPopup(null);
                  }}
                  className="mr-auto inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-bold text-rose-600"
                  style={{ borderColor: 'var(--mc-border)' }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
              <button
                type="button"
                onClick={() => setVocabPopup(null)}
                className="rounded-lg border px-3 py-1.5 text-xs font-bold"
                style={{ borderColor: 'var(--mc-border)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isWordStarred}
                onClick={handleAddToVocab}
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold text-white disabled:opacity-70"
                style={{ backgroundColor: isWordStarred ? '#16a34a' : 'var(--mc-reading)' }}
              >
                {isWordStarred ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Saved in Vocab
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Add to Vocab
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Brief confirmation toast when a word is added/removed from Vocab */}
      {vocabToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] left-1/2 z-50 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full border px-4 py-1.5 text-center text-xs font-bold shadow-lg md:bottom-6"
          style={{
            backgroundColor: 'var(--mc-surface)',
            borderColor: 'var(--mc-reading)',
            color: 'var(--mc-reading)',
          }}
        >
          {vocabToast}
        </div>
      )}
    </div>
  );
}
