import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  ClipboardCheck,
  Eye,
  GripVertical,
  Headphones,
  KeyRound,
  Loader2,
  Lock,
  PanelLeftOpen,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { resolveAudioUrl } from '../config/buildMeta';
import { usePersistentState } from '../hooks/usePersistentState';
import type { NormalizedListeningPart, PracticeMode, ReviewItem } from '../types/ielts';
import { gradeAnswer, scaledRawToBand } from '../utils/answerNormalizer';
import type { AttemptRecord } from '../utils/historyStore';
import { playSoftCue } from '../utils/soundCue';
import { clearListeningCacheKeys } from '../utils/testCache';
import { ClearAnswersMenu } from './ClearAnswersMenu';
import { ListeningReviewDrawer } from './ListeningReviewDrawer';
import { Mascot } from './Mascot';
import { QuestionGroupRenderer } from './QuestionRenderer';

interface ListeningPlayerProps {
  parts: NormalizedListeningPart[];
  testId: string;
  initialPart?: number;
  mode: PracticeMode;
  soundEnabled: boolean;
  subtitleWiggleEnabled?: boolean;
  onRecordAttempt: (attempt: AttemptRecord) => void;
  onClearHistory?: () => void;
  onSessionUpdate?: (part: number, answered: number, total: number) => void;
  onPartVisit?: (part: number) => void;
  onGoToReading?: () => void;
}

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function ListeningPlayer({ parts, testId, initialPart, mode, soundEnabled, subtitleWiggleEnabled = true, onRecordAttempt, onClearHistory, onSessionUpdate, onPartVisit, onGoToReading }: ListeningPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const transcriptBoxRef = useRef<HTMLDivElement>(null);
  const lastAutoStartKeyRef = useRef<string>('');
  const hideBtnRef = useRef<HTMLButtonElement>(null);
  const questionsBoxRef = useRef<HTMLElement>(null);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [restoreTopPx, setRestoreTopPx] = useState<number>(220);
  const [topCompact, setTopCompact] = usePersistentState<boolean>('mockcompass:v2:listening-topbar-compact', false);
  const [splitPct, setSplitPct] = usePersistentState<number>('mockcompass:v2:listening-split-pct', 34);
  const [isDragging, setIsDragging] = useState(false);
  const [isLgUp, setIsLgUp] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsLgUp(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  function startSplitDrag(e: React.PointerEvent) {
    e.preventDefault();
    draggingRef.current = true;
    setIsDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function onSplitDrag(e: React.PointerEvent) {
    if (!draggingRef.current || !splitContainerRef.current) return;
    const rect = splitContainerRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(22, Math.min(66, pct)));
  }
  function stopSplitDrag() {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
  }

  const [activePartNum, setActivePartNum] = useState(initialPart ?? parts[0]?.partNumber ?? 1);
  const [answers, setAnswers] = usePersistentState<Record<number, string>>(`mc:v2:${testId}:l-answers`, {});
  const [flaggedList, setFlaggedList] = usePersistentState<number[]>(`mc:v2:${testId}:l-flags`, []);
  const [submitted, setSubmitted] = usePersistentState<boolean>(`mc:v2:${testId}:l-submitted`, false);
  const [secondsLeft, setSecondsLeft] = usePersistentState<number>(`mc:v2:${testId}:l-timer`, 30 * 60);

  const [playing, setPlaying] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  const [showTranscript, setShowTranscript] = useState(false);
  const [guidedMode, setGuidedMode] = useState(false);
  const [activeQ, setActiveQ] = useState(1);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'review' | 'answer-keys'>('review');
  const [mobileTab, setMobileTab] = useState<'questions' | 'transcript'>('questions');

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
  const audioUrl = resolveAudioUrl(part?.audioKey);
  const hasAudio = Boolean(audioUrl);
  const flagged = useMemo(() => new Set(flaggedList), [flaggedList]);
  const allQuestions = useMemo(() => parts.flatMap((p) => p.questions), [parts]);

  const isExamLocked = mode === 'exam' && !submitted;

  useEffect(() => {
    if (isExamLocked) {
      setShowTranscript(false);
      setGuidedMode(false);
    } else if (submitted) {
      setShowTranscript(true);
    }
  }, [isExamLocked, submitted]);

  // Countdown timer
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

  // Update parent resume metadata
  useEffect(() => {
    const answered = allQuestions.filter((q) => Boolean((answers[q.number] ?? '').trim())).length;
    onSessionUpdate?.(activePartNum, answered, allQuestions.length);
  }, [activePartNum, answers, allQuestions, onSessionUpdate]);

  // Sync audio rate & volume
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = isExamLocked ? 1 : speed;
    el.volume = muted ? 0 : volume;
  }, [speed, volume, muted, isExamLocked]);

  // Auto-start audio ONCE per part open/switch (no HTML autoPlay race, never interferes with pause/resume)
  useEffect(() => {
    const el = audioRef.current;
    const key = `${testId}:p${activePartNum}:${audioUrl}`;
    if (!el || !hasAudio || submitted) {
      el?.pause();
      setPlaying(false);
      setLoadingAudio(false);
      return;
    }
    if (lastAutoStartKeyRef.current === key) return;
    lastAutoStartKeyRef.current = key;

    setPlaying(false);
    setCurrentTime(0);
    setDuration(part?.durationSec ?? 0);
    transcriptBoxRef.current?.scrollTo({ top: 0 });
    setAudioErr(null);
    setAutoplayBlocked(false);
    setLoadingAudio(true);

    let cancelled = false;
    el.currentTime = 0;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (!cancelled) {
            setPlaying(!el.paused);
            setLoadingAudio(false);
            setAutoplayBlocked(false);
          }
        })
        .catch((err) => {
          if (!cancelled && err?.name !== 'AbortError') {
            setPlaying(false);
            setLoadingAudio(false);
            setAutoplayBlocked(true);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [testId, activePartNum, audioUrl, hasAudio, submitted, part?.durationSec]);

  // Pause audio cleanly on unmount
  useEffect(() => {
    const el = audioRef.current;
    return () => {
      el?.pause();
    };
  }, []);

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !hasAudio) return;
    if (!el.paused) {
      if (isExamLocked) return; // Exam mode simulates continuous playback
      el.pause();
      setPlaying(false);
      setLoadingAudio(false);
      setAutoplayBlocked(false);
    } else {
      setAudioErr(null);
      setAutoplayBlocked(false);
      setLoadingAudio(true);
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          setPlaying(!el.paused);
          setLoadingAudio(false);
        }).catch((err) => {
          setPlaying(false);
          setLoadingAudio(false);
          if (err?.name !== 'AbortError') {
            setAudioErr(String(err?.message ?? 'Tap play again to start audio.'));
          }
        });
      }
    }
  }, [hasAudio, isExamLocked]);

  const seekToSec = useCallback(
    (sec: number) => {
      if (isExamLocked) return;
      const el = audioRef.current;
      const maxD = duration || part?.durationSec || 1;
      const target = Math.max(0, Math.min(maxD, sec));
      setCurrentTime(target);
      if (el) el.currentTime = target;
    },
    [isExamLocked, duration, part?.durationSec]
  );

  // Keyboard shortcuts: Space play/pause, Arrows ±10s (ignored when typing inside input/textarea/select)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (e.code === 'Space' && hasAudio) {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft' && !isExamLocked && hasAudio) {
        e.preventDefault();
        seekToSec(currentTime - 10);
      } else if (e.key === 'ArrowRight' && !isExamLocked && hasAudio) {
        e.preventDefault();
        seekToSec(currentTime + 10);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasAudio, isExamLocked, currentTime, togglePlay, seekToSec]);

  const activeTurnId = useMemo(() => {
    const ms = currentTime * 1000;
    return part?.turns.find((t) => ms >= t.startMs && ms < t.endMs)?.id ?? null;
  }, [currentTime, part]);

  // Group consecutive utterances by speaker for Jumpinto-style continuous flowing subtitles
  const speakerBlocks = useMemo(() => {
    type TurnItem = NonNullable<typeof part>['turns'][number];
    const blocks: Array<{ kind: 'break'; turn: TurnItem } | { kind: 'dialogue'; speaker: string; startMs: number; turns: TurnItem[] }> = [];
    for (const turn of part?.turns ?? []) {
      if (turn.isReadingBreak) {
        blocks.push({ kind: 'break', turn });
        continue;
      }
      const spk = (turn.speaker || 'SPEAKER').trim().toUpperCase();
      const last = blocks[blocks.length - 1];
      if (last && last.kind === 'dialogue' && last.speaker === spk) {
        last.turns.push(turn);
      } else {
        blocks.push({ kind: 'dialogue', speaker: spk, startMs: turn.startMs, turns: [turn] });
      }
    }
    return blocks;
  }, [part]);

  // Always auto-follow the live spoken sentence (no Follow Live toggle needed)
  useEffect(() => {
    if (!activeTurnId || !showTranscript) return;
    const container = transcriptBoxRef.current;
    const el = container?.querySelector(`[data-turn-id="${activeTurnId}"]`) as HTMLElement | null;
    if (!container || !el) return;
    const top = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
    container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [activeTurnId, showTranscript]);

  const evidenceTurnId = useMemo(() => {
    if (!guidedMode && !submitted) return null;
    return allQuestions.find((q) => q.number === activeQ)?.evidenceGid ?? null;
  }, [guidedMode, submitted, activeQ, allQuestions]);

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

  function handleLocateEvidence(qNum: number, gid: string, targetPart?: number) {
    if (targetPart && targetPart !== activePartNum) {
      setActivePartNum(targetPart);
    }
    setActiveQ(qNum);
    setShowTranscript(true);
    setMobileTab('transcript');
    window.setTimeout(() => {
      const turn = parts
        .find((p) => p.partNumber === (targetPart ?? activePartNum))
        ?.turns.find((t) => t.sentenceGid === gid || t.id === gid);
      if (turn && !isExamLocked && hasAudio) {
        seekToSec(turn.startMs / 1000);
      }
      const el = document.querySelector(`[data-turn-id="${gid}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

  function submitListening(opts?: { openReview?: boolean; goReading?: boolean }) {
    setConfirmSubmit(false);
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
      id: `att-l-${Date.now()}`,
      skill: 'listening',
      testId,
      title: `Academic Listening (${parts.length} Parts)`,
      mode,
      timestamp: Date.now(),
      band: scaledRawToBand(correct, allQuestions.length, 'listening'),
      rawCorrect: correct,
      rawTotal: allQuestions.length,
      durationSec: Math.max(60, 30 * 60 - secondsLeft),
      questionTypes: Array.from(typeMap.values()),
      questionResults: results.map((r) => r.snapshot),
    });
    if (opts?.openReview) {
      setDrawerMode('review');
      setReviewOpen(true);
    } else if (opts?.goReading && onGoToReading) {
      onGoToReading();
    }
  }

  function clearCurrentPart() {
    const partNumsSet = new Set((part?.questions ?? []).map((q) => q.number));
    setAnswers((prev) => {
      const next = { ...prev };
      for (const n of partNumsSet) delete next[n];
      return next;
    });
    setFlaggedList((prev) => prev.filter((n) => !partNumsSet.has(n)));
    if (submitted) setSubmitted(false);
    setReviewOpen(false);
    seekToSec(0);
  }

  function resetAll(removeHistory = false) {
    setAnswers({});
    setFlaggedList([]);
    setSubmitted(false);
    setReviewOpen(false);
    setSecondsLeft(30 * 60);
    setConfirmSubmit(false);
    clearListeningCacheKeys(testId);
    if (removeHistory) onClearHistory?.();
    seekToSec(0);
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
  const partQNums = activePartQs.map((q) => q.number);
  const firstQ = partQNums.length > 0 ? Math.min(...partQNums) : 1;
  const lastQ = partQNums.length > 0 ? Math.max(...partQNums) : firstQ;
  const partAnsweredCount = activePartQs.filter((q) => Boolean((answers[q.number] ?? '').trim())).length;
  const totalAnsweredCount = allQuestions.filter((q) => Boolean((answers[q.number] ?? '').trim())).length;
  const overallPct = allQuestions.length > 0 ? Math.round((totalAnsweredCount / allQuestions.length) * 100) : 0;
  const mobilePartCols = activePartQs.length <= 5 ? Math.max(1, activePartQs.length) : activePartQs.length <= 12 ? Math.ceil(activePartQs.length / 2) : 5;
  const desktopPartCols = Math.min(Math.max(activePartQs.length, 1), 12);

  const totalCorrect = submitted ? reviewItems.filter((i) => i.isCorrect).length : 0;
  const totalBand = submitted ? scaledRawToBand(totalCorrect, allQuestions.length, 'listening') : 0;

  function goToPart(nextPart: number) {
    setActivePartNum(nextPart);
    const targetObj = parts.find((p) => p.partNumber === nextPart);
    if (targetObj?.questions[0]) setActiveQ(targetObj.questions[0].number);
    setMobileTab('questions');
    questionsBoxRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    if (transcriptBoxRef.current) transcriptBoxRef.current.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div
      className={`flex min-h-[calc(100dvh-3.5rem)] flex-col lg:h-[calc(100dvh-3.5rem)] lg:min-h-0 lg:overflow-hidden ${isDragging ? 'select-none' : ''}`}
    >
      {hasAudio && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="auto"
          onPlay={() => {
            setPlaying(true);
            setLoadingAudio(false);
            setAutoplayBlocked(false);
          }}
          onPlaying={() => {
            setPlaying(true);
            setLoadingAudio(false);
            setAutoplayBlocked(false);
          }}
          onPause={() => {
            setPlaying(false);
            setLoadingAudio(false);
          }}
          onEnded={(e) => {
            const el = e.currentTarget;
            el.currentTime = 0;
            setCurrentTime(0);
            setLoadingAudio(false);
            if (transcriptBoxRef.current) {
              transcriptBoxRef.current.scrollTop = 0;
            }
            if (!submitted) {
              el.play()
                .then(() => setPlaying(true))
                .catch(() => setPlaying(false));
            } else {
              setPlaying(false);
            }
          }}
          onWaiting={() => setLoadingAudio(true)}
          onCanPlay={() => setLoadingAudio(false)}
          onTimeUpdate={(e) => {
            const el = e.target as HTMLAudioElement;
            setCurrentTime(el.currentTime);
            if (el.buffered.length > 0 && el.duration > 0) {
              setBufferedPct(Math.min(100, Math.round((el.buffered.end(el.buffered.length - 1) / el.duration) * 100)));
            }
          }}
          onProgress={(e) => {
            const el = e.target as HTMLAudioElement;
            if (el.buffered.length > 0 && el.duration > 0) {
              setBufferedPct(Math.min(100, Math.round((el.buffered.end(el.buffered.length - 1) / el.duration) * 100)));
            }
          }}
          onLoadedMetadata={(e) => {
            const d = (e.target as HTMLAudioElement).duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onError={() => {
            setLoadingAudio(false);
            setPlaying(false);
            setAudioErr(`Could not load audio from ${audioUrl}. Tap retry once online.`);
          }}
        />
      )}

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-3 py-2 sm:px-5 lg:min-h-0 lg:overflow-hidden lg:pb-[52px]">
        {/* Slim Pinned Part & Audio Header (with centered Hide/Show toggle that shrinks to essential strip) */}
        <section
          className={`relative shrink-0 rounded-2xl border shadow-sm transition-all duration-200 ${
            topCompact ? 'px-3 py-1.5' : 'px-3.5 py-2'
          }`}
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          {topCompact ? (
            /* Ultra-Slim Essential Strip (keeps Part #, Play/Pause, seek bar & timer) */
            <div className="flex items-center gap-2">
              <span
                className="shrink-0 rounded-md px-1.5 py-0.5 text-xs font-extrabold"
                style={{ backgroundColor: 'var(--mc-listening-soft)', color: 'var(--mc-listening)' }}
              >
                Part {activePartNum}
              </span>

              {hasAudio && (
                <>
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={playing ? 'Pause audio' : 'Play audio'}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white transition hover:opacity-90"
                    style={{ backgroundColor: 'var(--mc-listening)' }}
                  >
                    {loadingAudio ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : playing ? (
                      <Pause className="h-3 w-3" />
                    ) : (
                      <Play className="h-3 w-3 translate-x-0.5" />
                    )}
                  </button>

                  <span className="font-mono-num shrink-0 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
                    {fmtSec(currentTime)}
                  </span>
                  <div className="relative flex min-w-[70px] flex-1 items-center">
                    <div className="pointer-events-none absolute inset-x-0 h-1 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                      <div className="h-full rounded-full" style={{ width: `${bufferedPct}%`, backgroundColor: 'color-mix(in srgb, var(--mc-listening) 32%, transparent)' }} />
                    </div>
                    <input
                      type="range"
                      aria-label="Audio seek position"
                      disabled={isExamLocked}
                      min={0}
                      max={duration || part.durationSec || 1}
                      step={0.1}
                      value={Math.min(currentTime, duration || part.durationSec || 1)}
                      onChange={(e) => seekToSec(Number(e.target.value))}
                      className="relative z-10 w-full"
                    />
                  </div>
                  <span className="font-mono-num hidden shrink-0 text-xs font-semibold sm:inline" style={{ color: 'var(--mc-muted)' }}>
                    {fmtSec(duration || part.durationSec)}
                  </span>
                </>
              )}

              <span
                className={`font-mono-num ml-auto inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-bold ${lowTime ? 'mc-timer-urgent' : ''}`}
                style={{
                  borderColor: lowTime ? '#b91c1c' : warnTime ? '#b45309' : 'var(--mc-border)',
                  color: lowTime ? '#b91c1c' : warnTime ? '#b45309' : 'var(--mc-text)',
                }}
              >
                <Clock className="h-2.5 w-2.5" />
                {mm}:{ss}
              </span>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                  <div className="flex items-center gap-1.5" role="group" aria-label="Listening part tabs">
                    <span
                      className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:flex"
                      style={{ backgroundColor: 'var(--mc-listening-soft)', color: 'var(--mc-listening)' }}
                    >
                      <Headphones className="h-4 w-4" />
                    </span>
                    {parts.map((p) => {
                      const active = p.partNumber === activePartNum;
                      return active ? (
                        <h1
                          key={p.partNumber}
                          aria-current="page"
                          className="font-display inline-flex min-h-[36px] items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-extrabold leading-tight whitespace-nowrap sm:text-sm"
                          style={{
                            borderColor: 'var(--mc-listening)',
                            backgroundColor: 'var(--mc-listening-soft)',
                            color: 'var(--mc-listening)',
                          }}
                        >
                          Part {p.partNumber}
                        </h1>
                      ) : (
                        <button
                          key={p.partNumber}
                          type="button"
                          aria-label={`Jump to Part ${p.partNumber}`}
                          onClick={() => goToPart(p.partNumber)}
                          className="font-mono-num inline-flex min-h-[36px] min-w-[40px] items-center justify-center rounded-xl border px-2.5 py-1.5 text-xs font-bold transition hover:opacity-90"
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
                  <p className="text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
                    Listen and answer questions {firstQ} to {lastQ}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 sm:justify-end">
                  <span
                    className={`font-mono-num inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold ${lowTime ? 'mc-timer-urgent' : ''}`}
                    style={{
                      borderColor: lowTime ? '#b91c1c' : warnTime ? '#b45309' : 'var(--mc-border)',
                      color: lowTime ? '#b91c1c' : warnTime ? '#b45309' : 'var(--mc-text)',
                    }}
                  >
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    {mm}:{ss}
                  </span>
                  {lowTime && <Mascot pose="streak_sprint" size={30} motion="one-shot" />}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <ClearAnswersMenu
                      skillLabel="Listening"
                      partLabel={`Part ${activePartNum}`}
                      hasPartData={
                        activePartQs.some((q) => Boolean((answers[q.number] ?? '').trim()) || flagged.has(q.number))
                      }
                      hasAllData={
                        totalAnsweredCount > 0 || flaggedList.length > 0 || submitted || secondsLeft < 30 * 60
                      }
                      onClearPart={clearCurrentPart}
                      onClearAll={(rmHist) => resetAll(rmHist)}
                    />

                    {!isExamLocked ? (
                      <>
                        <button
                          type="button"
                          aria-pressed={showTranscript}
                          onClick={() => {
                            if (showTranscript && hideBtnRef.current) {
                              const t = hideBtnRef.current.getBoundingClientRect().top;
                              if (t > 0) setRestoreTopPx(Math.max(72, Math.min(window.innerHeight - 190, Math.round(t))));
                            }
                            setShowTranscript((v) => !v);
                          }}
                          className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold whitespace-nowrap ${
                            !showTranscript && !isExamLocked && subtitleWiggleEnabled ? 'mc-subtitle-wiggle' : ''
                          }`}
                          style={{
                            borderColor: showTranscript ? 'var(--mc-listening)' : 'var(--mc-border)',
                            backgroundColor: showTranscript ? 'var(--mc-listening-soft)' : 'transparent',
                            color: showTranscript ? 'var(--mc-listening)' : 'var(--mc-muted)',
                          }}
                        >
                          <span className="sm:hidden">CC {showTranscript ? 'ON' : 'OFF'}</span>
                          <span className="hidden sm:inline">Subtitles {showTranscript ? 'ON' : 'OFF'}</span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={guidedMode}
                          onClick={() => setGuidedMode((g) => !g)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold whitespace-nowrap"
                          style={{
                            borderColor: guidedMode ? 'var(--mc-listening)' : 'var(--mc-border)',
                            backgroundColor: guidedMode ? 'var(--mc-listening-soft)' : 'transparent',
                            color: guidedMode ? 'var(--mc-listening)' : 'var(--mc-muted)',
                          }}
                        >
                          <Eye className="h-3.5 w-3.5 shrink-0" />
                          <span>Guided {guidedMode ? 'ON' : 'OFF'}</span>
                        </button>
                      </>
                    ) : (
                      <span className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold" style={{ borderColor: '#d97706', color: '#d97706' }}>
                        <Lock className="h-3.5 w-3.5" />
                        Exam Mode Locked
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Compact Audio Controls Bar */}
              {hasAudio ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-touch-target="true"
                    onClick={togglePlay}
                    aria-label={playing ? 'Pause audio' : 'Play audio'}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition hover:opacity-90"
                    style={{ backgroundColor: 'var(--mc-listening)' }}
                  >
                    {loadingAudio ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : playing ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4 translate-x-0.5" />
                    )}
                  </button>

                  {!isExamLocked && (
                    <>
                      <button
                        type="button"
                        onClick={() => seekToSec(currentTime - 10)}
                        aria-label="Rewind 10 seconds"
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold"
                        style={{ borderColor: 'var(--mc-border)' }}
                      >
                        <RotateCcw className="h-3 w-3" />
                        -10s
                      </button>
                      <button
                        type="button"
                        onClick={() => seekToSec(currentTime + 10)}
                        aria-label="Forward 10 seconds"
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold"
                        style={{ borderColor: 'var(--mc-border)' }}
                      >
                        +10s
                        <RotateCw className="h-3 w-3" />
                      </button>
                    </>
                  )}

                  <div className="order-3 flex w-full flex-col gap-0.5 sm:order-none sm:w-auto sm:min-w-[140px] sm:flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-xs" style={{ color: 'var(--mc-muted)' }}>
                        {fmtSec(currentTime)}
                      </span>
                      <div className="relative flex flex-1 items-center">
                        <div className="pointer-events-none absolute inset-x-0 h-1 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                          <div className="h-full rounded-full" style={{ width: `${bufferedPct}%`, backgroundColor: 'color-mix(in srgb, var(--mc-listening) 32%, transparent)' }} />
                        </div>
                        <input
                          type="range"
                          aria-label="Audio seek position"
                          disabled={isExamLocked}
                          min={0}
                          max={duration || part.durationSec || 1}
                          step={0.1}
                          value={Math.min(currentTime, duration || part.durationSec || 1)}
                          onChange={(e) => seekToSec(Number(e.target.value))}
                          className="relative z-10 w-full"
                        />
                      </div>
                      <span className="font-mono-num text-xs" style={{ color: 'var(--mc-muted)' }}>
                        {fmtSec(duration || part.durationSec)}
                      </span>
                    </div>
                  </div>

                  {!isExamLocked && (
                    <select
                      aria-label="Playback speed"
                      value={speed}
                      onChange={(e) => setSpeed(Number(e.target.value))}
                      className="min-h-[34px] w-auto min-w-[54px] shrink-0 rounded-xl border px-2 py-1 text-xs font-bold"
                      style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
                    >
                      {[0.75, 1, 1.25, 1.5, 2].map((s) => (
                        <option key={s} value={s}>
                          {s}x
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                      className="flex h-[34px] w-[34px] items-center justify-center rounded-xl border"
                      style={{ borderColor: 'var(--mc-border)' }}
                    >
                      {muted || volume === 0 ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </button>
                    <input
                      type="range"
                      aria-label="Volume"
                      min={0}
                      max={1}
                      step={0.05}
                      value={muted ? 0 : volume}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setVolume(v);
                        if (v > 0 && muted) setMuted(false);
                      }}
                      className="hidden w-14 sm:block"
                    />
                  </div>
                </div>
              ) : (
                <div
                  className="mt-2 rounded-xl border p-2.5 text-xs"
                  style={{ backgroundColor: 'var(--mc-surface-muted)', borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}
                >
                  Interactive schema preview (no MP3 bound to Part {part.partNumber} in the bundled demo pack — attach authorized audio via <code>VITE_AUDIO_CDN_BASE_URL</code> or explore the Map Labeling, Multi-Select MCQ, and Silent Break transcript preview below).
                </div>
              )}
            </>
          )}

          {autoplayBlocked && !playing && hasAudio && !audioErr && (
            <button
              type="button"
              onClick={togglePlay}
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold"
              style={{
                borderColor: 'var(--mc-listening)',
                backgroundColor: 'var(--mc-listening-soft)',
                color: 'var(--mc-listening)',
              }}
            >
              <Play className="h-3 w-3 fill-current" />
              Tap to start audio (browser blocked autoplay)
            </button>
          )}

          {audioErr && (
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-600">
              <div className="flex items-center gap-2">
                <Mascot pose="offline_retry" size={44} motion="hover" />
                <span>{audioErr}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAudioErr(null);
                  audioRef.current?.load();
                }}
                className="underline"
              >
                Retry
              </button>
            </div>
          )}

          {/* Centered Hide / Show Controls Pill */}
          <button
            type="button"
            tabIndex={-1}
            aria-expanded={!topCompact}
            aria-label={topCompact ? 'Expand listening controls' : 'Minimize listening controls'}
            onClick={() => setTopCompact((c) => !c)}
            className="absolute -bottom-3 left-1/2 z-20 inline-flex h-5 -translate-x-1/2 items-center gap-1 rounded-full border px-2.5 text-xs font-extrabold shadow-sm transition hover:opacity-90"
            style={{
              backgroundColor: 'var(--mc-surface)',
              borderColor: 'var(--mc-border)',
              color: 'var(--mc-listening)',
            }}
          >
            {topCompact ? (
              <>
                <ChevronDown className="h-3 w-3" />
                <span>More</span>
              </>
            ) : (
              <>
                <ChevronUp className="h-3 w-3" />
                <span>Hide</span>
              </>
            )}
          </button>
        </section>

        {/* Mobile Single-Column Segmented Tabs */}
        <div
          className="mt-5 grid grid-cols-2 gap-1 rounded-xl border p-1 lg:hidden"
          style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}
        >
          {[
            { id: 'questions' as const, label: 'Questions' },
            { id: 'transcript' as const, label: 'Subtitles' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={t.id === 'transcript' && isExamLocked}
              onClick={() => {
                setMobileTab(t.id);
                if (t.id === 'transcript') setShowTranscript(true);
              }}
              className="min-h-[40px] flex-1 rounded-lg py-2 text-xs font-extrabold transition disabled:opacity-50"
              style={{
                backgroundColor: mobileTab === t.id ? 'var(--mc-listening-soft)' : 'transparent',
                color: mobileTab === t.id ? 'var(--mc-listening)' : 'var(--mc-muted)',
                boxShadow: mobileTab === t.id ? 'inset 0 0 0 1px var(--mc-listening)' : undefined,
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Compact Submitted Score Strip (re-opens the Answer Review Side Panel anytime) */}
        {submitted && (
          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3"
            style={{
              backgroundColor: 'rgba(22,163,74,0.08)',
              borderColor: '#16a34a',
            }}
          >
            <p className="font-mono-num text-sm font-extrabold" style={{ color: 'var(--mc-text)' }}>
              Submitted: {totalCorrect}/{allQuestions.length} Correct · Est. Band {totalBand.toFixed(1)}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setDrawerMode('review');
                  setReviewOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--mc-listening)' }}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Open Review Panel
              </button>
              {onGoToReading && (
                <button
                  type="button"
                  onClick={onGoToReading}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white"
                  style={{ backgroundColor: 'var(--mc-reading)' }}
                >
                  Go to Reading Section
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Always Side-by-Side Resizable Split (independent scroll: questions never move subtitles!) */}
        <div
          ref={splitContainerRef}
          onPointerMove={onSplitDrag}
          onPointerUp={stopSplitDrag}
          onPointerCancel={stopSplitDrag}
          className="mt-4 flex flex-col gap-4 overflow-x-clip md:pb-20 lg:min-h-0 lg:flex-1 lg:flex-row lg:items-stretch lg:gap-0 lg:pb-0"
        >
          {/* Transcript / Subtitles Panel (LEFT — scrolls independently) */}
          <section
            aria-label="Listening subtitles"
            aria-hidden={!showTranscript && !isExamLocked}
            data-subtitles-state={showTranscript ? 'visible' : 'hidden'}
            style={
              isLgUp && (showTranscript || isExamLocked)
                ? { flexBasis: `${splitPct}%`, flexGrow: 0, flexShrink: 0 }
                : undefined
            }
            className={`${mobileTab === 'transcript' ? 'block' : 'hidden'} lg:flex lg:min-h-0 lg:flex-col ${
              showTranscript || isExamLocked
                ? 'lg:min-w-0 lg:translate-x-0 lg:opacity-100'
                : 'lg:pointer-events-none lg:w-0 lg:min-w-0 lg:shrink-0 lg:-translate-x-full lg:overflow-hidden lg:p-0 lg:opacity-0'
            }`}
          >
            <div
              className="flex flex-col rounded-2xl border p-3.5 sm:p-4 lg:h-full lg:min-h-0"
              style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
            >
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--mc-border)' }}>
                <div>
                  <h2 className="text-xs font-extrabold uppercase tracking-wide sm:text-sm" style={{ color: 'var(--mc-listening)' }}>
                    Subtitles
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--mc-muted)' }}>
                    Tap any sentence to jump audio · Spoken text highlights live
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {!isExamLocked && (
                    <button
                      ref={hideBtnRef}
                      type="button"
                      onClick={() => {
                        const t = hideBtnRef.current?.getBoundingClientRect().top ?? 0;
                        if (t > 0) setRestoreTopPx(Math.max(72, Math.min(window.innerHeight - 190, Math.round(t))));
                        setShowTranscript(false);
                      }}
                      className="rounded-md border px-2 py-0.5 text-xs font-bold"
                      style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}
                    >
                      Hide
                    </button>
                  )}
                </div>
              </div>

              {isExamLocked ? (
                <div className="mt-4 flex flex-col items-center gap-2.5 rounded-xl p-6 text-center text-xs" style={{ backgroundColor: 'var(--mc-surface-muted)', color: 'var(--mc-muted)' }}>
                  <Mascot pose="exam_lock" size={64} motion="static" />
                  <p className="flex items-center justify-center gap-1.5 font-semibold">
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Transcript is hidden during <strong>Exam Mode</strong>. Submit your test to unlock the synced audioscript and answer evidence.
                    </span>
                  </p>
                </div>
              ) : (
                <div
                  ref={transcriptBoxRef}
                  data-transcript-style="continuous-highlight"
                  className="relative mt-3 max-h-[600px] space-y-4 overflow-y-auto pr-2 lg:min-h-0 lg:max-h-none lg:flex-1"
                >
                    {speakerBlocks.map((blk, bIdx) => {
                      if (blk.kind === 'break') {
                        return (
                          <div
                            key={blk.turn.id}
                            data-turn-id={blk.turn.sentenceGid}
                            className="border-y border-dashed py-1.5 text-center text-xs font-semibold italic"
                            style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}
                          >
                            ⏸ {blk.turn.text} ({fmtSec(blk.turn.startMs / 1000)}–{fmtSec(blk.turn.endMs / 1000)})
                          </div>
                        );
                      }
                      return (
                        <div key={`${blk.speaker}-${bIdx}`} className="mc-dialogue-block space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="text-xs font-extrabold uppercase tracking-wider"
                              style={{ color: 'var(--mc-brand)' }}
                            >
                              {blk.speaker}
                            </span>
                            <span className="font-mono-num text-xs" style={{ color: 'var(--mc-muted)' }}>
                              {fmtSec(blk.startMs / 1000)}
                            </span>
                          </div>
                          <p className="m-0 text-sm leading-[1.85]" style={{ color: 'var(--mc-text)' }}>
                            {blk.turns.map((turn) => {
                              const isLive = activeTurnId === turn.id;
                              const isEvidence = evidenceTurnId === turn.sentenceGid || evidenceTurnId === turn.id;
                              const handleJump = () => {
                                if (hasAudio && !isExamLocked) seekToSec(turn.startMs / 1000);
                              };
                              return (
                                <span
                                  key={turn.id}
                                  role="button"
                                  tabIndex={0}
                                  data-turn-id={turn.sentenceGid}
                                  data-active={isLive ? 'true' : 'false'}
                                  data-evidence={isEvidence ? 'true' : 'false'}
                                  onClick={handleJump}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      handleJump();
                                    }
                                  }}
                                  className="mc-sub-span"
                                >
                                  {turn.text.trim()}{' '}
                                  {turn.evidenceFor.length > 0 && (guidedMode || submitted) && (
                                    <span
                                      className="mr-1 inline-block rounded px-1 py-0 align-middle text-xs font-bold text-white"
                                      style={{ backgroundColor: 'var(--mc-reading)' }}
                                    >
                                      Q{turn.evidenceFor.join(',')}
                                    </span>
                                  )}
                                </span>
                              );
                            })}
                          </p>
                        </div>
                      );
                    })}
                  </div>
              )}
            </div>
          </section>

          {/* Extendable Resizable Border between Subtitles and Questions (drag left/right; double-click resets) */}
          {(showTranscript || isExamLocked) && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Drag left or right to resize subtitles and questions panels"
              aria-valuenow={Math.round(splitPct)}
              aria-valuemin={22}
              aria-valuemax={66}
              tabIndex={-1}
              data-dragging={isDragging ? 'true' : 'false'}
              title="Drag left or right to resize · Double-click to reset"
              onPointerDown={startSplitDrag}
              onDoubleClick={() => setSplitPct(34)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') setSplitPct((p) => Math.max(22, p - 4));
                if (e.key === 'ArrowRight') setSplitPct((p) => Math.min(66, p + 4));
                if (e.key === 'Home') setSplitPct(34);
              }}
              className="mc-splitter relative z-10 mx-1 hidden w-3 shrink-0 items-center justify-center lg:flex"
            >
              <span aria-hidden="true" className="mc-splitter-line pointer-events-none h-full w-[2px]" />
              <span
                aria-hidden="true"
                className="mc-splitter-grip pointer-events-none absolute flex h-12 w-4 items-center justify-center rounded-full border shadow-sm"
              >
                <GripVertical className="h-3.5 w-3.5" />
              </span>
            </div>
          )}

          {/* Questions Panel (scrolls independently; expands to 100% width when Subtitles are OFF) */}
          <section
            ref={questionsBoxRef}
            aria-label="Listening questions"
            className={`min-w-0 flex-1 space-y-4 lg:min-h-0 lg:h-full lg:overflow-y-auto lg:pr-1 lg:pb-6 ${mobileTab === 'questions' ? 'block' : 'hidden'} lg:block`}
          >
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
                onLocateEvidence={(qNum, gid) => handleLocateEvidence(qNum, gid, part.partNumber)}
                accentVar="var(--mc-listening)"
                softVar="var(--mc-listening-soft)"
              />
            ))}
          </section>
        </div>
        {/* Slim Active-Part Question Navigator (pinned permanently to bottom of PC/laptop viewport) */}
        <section
          aria-label="Listening part and question navigation"
          className="mt-6 overflow-hidden rounded-2xl border md:fixed md:inset-x-0 md:bottom-0 md:z-30 md:mt-0 md:rounded-none md:border-x-0 md:border-b-0 md:shadow-[0_-8px_24px_rgba(0,0,0,0.08)]"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          {/* Thin overall progress bar across all parts */}
          <div className="h-[2px] w-full" style={{ backgroundColor: 'var(--mc-surface-muted)' }} aria-hidden="true">
            <div
              className="h-full transition-all duration-300"
              style={{ width: `${overallPct}%`, backgroundColor: '#16a34a' }}
            />
          </div>

          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-3 py-1.5 sm:px-4 sm:py-2 lg:flex-row lg:items-center lg:gap-3">
            {/* Active part title + count (slimmed ~30%) */}
            <div className="flex shrink-0 items-center justify-between gap-2 lg:min-w-[72px] lg:flex-col lg:items-start lg:gap-0">
              <span className="text-xs font-extrabold leading-tight" style={{ color: 'var(--mc-listening)' }}>
                Part {activePartNum}
              </span>
              <span className="font-mono-num text-xs font-bold leading-tight" style={{ color: 'var(--mc-muted)' }}>
                {partAnsweredCount}/{activePartQs.length} · {totalAnsweredCount}/{allQuestions.length} all
              </span>
            </div>

            {/* Active part's exact question boxes (~30% shorter) */}
            <div
              className="mc-part-qgrid min-w-0 flex-1"
              style={{
                ['--mc-part-cols-mobile' as string]: mobilePartCols,
                ['--mc-part-cols' as string]: desktopPartCols,
              }}
            >
              {activePartQs.map((q) => {
                const answered = Boolean((answers[q.number] ?? '').trim());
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
                    aria-label={`Question ${q.number}${answered ? ', answered' : ', unanswered'}`}
                    aria-current={isCurrent ? 'step' : undefined}
                    className="font-mono-num flex h-8 w-full min-w-0 items-center justify-center rounded-lg border text-xs font-bold transition hover:opacity-90 sm:h-7 sm:rounded-md sm:text-xs"
                    style={{
                      backgroundColor: bg,
                      borderColor: border,
                      color,
                      boxShadow: isCurrent ? '0 0 0 1.5px var(--mc-listening)' : undefined,
                    }}
                  >
                    {q.number}
                  </button>
                );
              })}
            </div>

            {/* Clean Slim Action Controls */}
            <div className="flex flex-wrap items-center justify-stretch gap-1.5 sm:justify-end lg:shrink-0">
              {!isExamLocked && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerMode(submitted ? 'review' : 'answer-keys');
                    setReviewOpen(true);
                  }}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition hover:opacity-85 sm:min-h-0 sm:flex-none sm:rounded-full sm:py-1 sm:text-xs"
                  style={{
                    borderColor: 'var(--mc-listening)',
                    backgroundColor: 'var(--mc-listening-soft)',
                    color: 'var(--mc-listening)',
                  }}
                >
                  <KeyRound className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                  <span>Answer Keys</span>
                </button>
              )}

              {prevPartNum !== null && (
                <button
                  type="button"
                  onClick={() => goToPart(prevPartNum)}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition hover:opacity-85 sm:min-h-0 sm:flex-none sm:rounded-full sm:py-1 sm:text-xs"
                  style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                  <span className="sm:hidden">P{prevPartNum}</span>
                  <span className="hidden sm:inline">Part {prevPartNum}</span>
                </button>
              )}

              {!isLastPart ? (
                <button
                  type="button"
                  onClick={() => goToPart(nextPartNum)}
                  className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:opacity-90 sm:min-h-0 sm:flex-none sm:rounded-full sm:py-1 sm:text-xs"
                  style={{ backgroundColor: 'var(--mc-listening)' }}
                >
                  <span className="sm:hidden">Next · P{nextPartNum}</span>
                  <span className="hidden sm:inline">Next · Part {nextPartNum}</span>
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
                        submitListening({ openReview: true });
                      }
                    }}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap text-white transition hover:opacity-90 sm:min-h-0 sm:flex-none sm:rounded-full sm:py-1 sm:text-xs"
                    style={{ backgroundColor: 'var(--mc-listening)' }}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                    <span>{submitted ? 'Review' : 'Submit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => submitListening({ goReading: true })}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:opacity-90 sm:min-h-0 sm:flex-none sm:rounded-full sm:py-1 sm:text-xs"
                    style={{ backgroundColor: 'var(--mc-reading)' }}
                  >
                    <span className="sm:hidden">Reading</span>
                    <span className="hidden sm:inline">Submit &amp; Go to Reading Section</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                  </button>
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
        </section>
      </div>

      <ListeningReviewDrawer
        open={reviewOpen}
        items={reviewItems}
        drawerMode={drawerMode}
        defaultPartFilter={activePartNum}
        onClose={() => setReviewOpen(false)}
        onJumpToEvidence={(pNum, qNum, gid) => {
          if (gid) handleLocateEvidence(qNum, gid, pNum);
        }}
        onGoToReading={onGoToReading}
        onRetry={() => resetAll(false)}
      />

      {/* Upright LEFT-edge SUBTITLE restore pill aligned at eye level with the Hide button */}
      {!showTranscript && !isExamLocked && (
        <button
          type="button"
          aria-label="Show subtitles panel"
          onClick={() => setShowTranscript(true)}
          className={`fixed left-0.5 z-40 hidden flex-col items-center gap-1 rounded-r-xl border border-l-0 border-white/35 px-1.5 py-2.5 text-xs font-extrabold leading-none text-white shadow-xl transition hover:opacity-95 lg:flex ${
            subtitleWiggleEnabled ? 'mc-subtitle-wiggle' : ''
          }`}
          style={{ top: `${restoreTopPx}px`, backgroundColor: 'var(--mc-listening)' }}
        >
          <PanelLeftOpen className="h-3.5 w-3.5 shrink-0" />
          <span aria-hidden="true" className="flex flex-col items-center gap-[2.5px]">
            {'SUBTITLE'.split('').map((ch, i) => (
              <span key={i}>{ch}</span>
            ))}
          </span>
        </button>
      )}

      {/* Exam Mode Submit Confirmation */}
      {confirmSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm submit"
            className="w-full max-w-sm rounded-2xl border p-5 shadow-2xl"
            style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
          >
            <h3 className="font-display text-lg font-extrabold">Submit Listening Test?</h3>
            <p className="mt-1.5 text-xs" style={{ color: 'var(--mc-muted)' }}>
              In Exam Mode, submitting locks your answers and unlocks the review dashboard, explanations, and transcript.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSubmit(false)}
                className="rounded-lg border px-3.5 py-1.5 text-xs font-bold"
                style={{ borderColor: 'var(--mc-border)' }}
              >
                Keep Working
              </button>
              <button
                type="button"
                onClick={() => submitListening({ openReview: true })}
                className="rounded-lg px-4 py-1.5 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--mc-listening)' }}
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
