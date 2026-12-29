import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Eye,
  Headphones,
  Loader2,
  Lock,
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
import { QuestionPalette } from './QuestionPalette';
import { QuestionGroupRenderer } from './QuestionRenderer';
import { ReviewDashboard } from './ReviewDashboard';

interface ListeningPlayerProps {
  parts: NormalizedListeningPart[];
  testId: string;
  initialPart?: number;
  mode: PracticeMode;
  soundEnabled: boolean;
  onRecordAttempt: (attempt: AttemptRecord) => void;
  onSessionUpdate?: (part: number, answered: number, total: number) => void;
  onPartVisit?: (part: number) => void;
}

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function ListeningPlayer({ parts, testId, initialPart, mode, soundEnabled, onRecordAttempt, onSessionUpdate, onPartVisit }: ListeningPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const transcriptBoxRef = useRef<HTMLDivElement>(null);
  const programScrollRef = useRef(false);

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
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  const [showTranscript, setShowTranscript] = useState(mode === 'practice');
  const [guidedMode, setGuidedMode] = useState(mode === 'practice');
  const [autoFollow, setAutoFollow] = useState(true);
  const [activeQ, setActiveQ] = useState(1);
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

  // Pause audio cleanly on unmount or part switch
  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.pause();
    }
    setPlaying(false);
    setCurrentTime(0);
    setDuration(part?.durationSec ?? 0);
    setAudioErr(null);
    setLoadingAudio(false);
    return () => {
      el?.pause();
    };
  }, [activePartNum, part?.durationSec]);

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !hasAudio) return;
    if (!el.paused) {
      if (isExamLocked) return; // Exam mode simulates continuous playback
      el.pause();
    } else {
      setAudioErr(null);
      setLoadingAudio(true);
      el.play()
        .then(() => setLoadingAudio(false))
        .catch((err) => {
          setLoadingAudio(false);
          setAudioErr(String(err?.message ?? 'Tap play again to start audio.'));
        });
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

  // Auto-scroll active utterance (respects manual user scroll!)
  useEffect(() => {
    if (!activeTurnId || !autoFollow || !showTranscript) return;
    const container = transcriptBoxRef.current;
    const el = container?.querySelector(`[data-turn-id="${activeTurnId}"]`) as HTMLElement | null;
    if (!container || !el) return;
    programScrollRef.current = true;
    const top = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
    container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    window.setTimeout(() => {
      programScrollRef.current = false;
    }, 350);
  }, [activeTurnId, autoFollow, showTranscript]);

  const evidenceTurnId = useMemo(() => {
    if (!guidedMode && !submitted) return null;
    return allQuestions.find((q) => q.number === activeQ)?.evidenceGid ?? null;
  }, [guidedMode, submitted, activeQ, allQuestions]);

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

  function submitListening() {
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
      id: `att-l-${Date.now()}`,
      skill: 'listening',
      title: `Academic Listening (${parts.length} Parts)`,
      mode,
      timestamp: Date.now(),
      band: scaledRawToBand(correct, allQuestions.length, 'listening'),
      rawCorrect: correct,
      rawTotal: allQuestions.length,
      durationSec: Math.max(60, 30 * 60 - secondsLeft),
      questionTypes: Array.from(typeMap.values()),
    });
  }

  function resetAll() {
    setAnswers({});
    setFlaggedList([]);
    setSubmitted(false);
    setSecondsLeft(30 * 60);
    setConfirmSubmit(false);
    seekToSec(0);
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const lowTime = secondsLeft < 120 && !submitted;
  const warnTime = secondsLeft < 600 && !lowTime && !submitted;

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col">
      {hasAudio && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onPlay={() => {
            setPlaying(true);
            setLoadingAudio(false);
          }}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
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

      <div className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6">
        {/* Top Part Tabs & Timer */}
        <section
          className="rounded-2xl border p-4"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg"
                style={{ backgroundColor: 'var(--mc-listening-soft)', color: 'var(--mc-listening)' }}
              >
                <Headphones className="h-4 w-4" />
              </span>
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Listening parts">
                {parts.map((p) => {
                  const active = p.partNumber === activePartNum;
                  return (
                    <button
                      key={p.partNumber}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setActivePartNum(p.partNumber)}
                      className="rounded-lg border px-3 py-1 text-xs font-bold transition"
                      style={{
                        borderColor: active ? 'var(--mc-listening)' : 'var(--mc-border)',
                        backgroundColor: active ? 'var(--mc-listening-soft)' : 'transparent',
                        color: active ? 'var(--mc-listening)' : 'var(--mc-muted)',
                      }}
                    >
                      Part {p.partNumber}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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

              {!isExamLocked ? (
                <button
                  type="button"
                  aria-pressed={guidedMode}
                  onClick={() => setGuidedMode((g) => !g)}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
                  style={{
                    borderColor: guidedMode ? 'var(--mc-listening)' : 'var(--mc-border)',
                    backgroundColor: guidedMode ? 'var(--mc-listening-soft)' : 'transparent',
                    color: guidedMode ? 'var(--mc-listening)' : 'var(--mc-muted)',
                  }}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Guided {guidedMode ? 'ON' : 'OFF'}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold" style={{ borderColor: '#d97706', color: '#d97706' }}>
                  <Lock className="h-3.5 w-3.5" />
                  Exam Mode Locked
                </span>
              )}
            </div>
          </div>

          <p className="mt-2 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
            {part.title}
          </p>

          {/* Audio Controls Bar */}
          {hasAudio ? (
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-touch-target="true"
                onClick={togglePlay}
                aria-label={playing ? 'Pause audio' : 'Play audio'}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition hover:opacity-90"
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
                    className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-bold"
                    style={{ borderColor: 'var(--mc-border)' }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    -10s
                  </button>
                  <button
                    type="button"
                    onClick={() => seekToSec(currentTime + 10)}
                    aria-label="Forward 10 seconds"
                    className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-bold"
                    style={{ borderColor: 'var(--mc-border)' }}
                  >
                    +10s
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                </>
              )}

              <div className="flex min-w-[150px] flex-1 flex-col gap-1">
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
                  className="rounded-lg border px-2 py-1 text-xs font-bold"
                  style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
                >
                  {[0.75, 1, 1.25, 1.5, 2].map((s) => (
                    <option key={s} value={s}>
                      {s}x
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="rounded-lg border p-1.5"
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
                  className="hidden w-16 sm:block"
                />
              </div>
            </div>
          ) : (
            <div
              className="mt-3 rounded-xl border p-3 text-xs"
              style={{ backgroundColor: 'var(--mc-surface-muted)', borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}
            >
              Interactive schema preview (no MP3 bound to Part {part.partNumber} in the bundled demo pack — attach authorized audio via <code>VITE_AUDIO_CDN_BASE_URL</code> or explore the Map Labeling, Multi-Select MCQ, and Silent Break transcript preview below).
            </div>
          )}

          {audioErr && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600">
              <span>{audioErr}</span>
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
        </section>

        {/* Mobile Single-Column Tabs */}
        <div className="mt-4 flex gap-2 lg:hidden">
          {[
            { id: 'questions' as const, label: 'Questions' },
            { id: 'transcript' as const, label: 'Transcript' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={t.id === 'transcript' && isExamLocked}
              onClick={() => setMobileTab(t.id)}
              className="flex-1 rounded-xl border py-2 text-xs font-bold disabled:opacity-50"
              style={{
                borderColor: mobileTab === t.id ? 'var(--mc-listening)' : 'var(--mc-border)',
                backgroundColor: mobileTab === t.id ? 'var(--mc-listening-soft)' : 'var(--mc-surface)',
                color: mobileTab === t.id ? 'var(--mc-listening)' : 'var(--mc-muted)',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Post-Submit Review Dashboard */}
        {submitted && (
          <div className="mt-5">
            <ReviewDashboard
              skill="listening"
              items={reviewItems}
              onJumpToEvidence={(pNum, qNum, gid) => {
                if (gid) handleLocateEvidence(qNum, gid, pNum);
              }}
              onRetry={resetAll}
              accentVar="var(--mc-listening)"
            />
          </div>
        )}

        {/* Main Split Grid */}
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {/* Transcript Panel */}
          <section
            className={`${mobileTab === 'transcript' ? 'block' : 'hidden'} lg:block`}
          >
            <div
              className="rounded-2xl border p-4 sm:p-5"
              style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wide sm:text-sm" style={{ color: 'var(--mc-listening)' }}>
                  Synced Audioscript
                </h2>
                <div className="flex items-center gap-2">
                  {!autoFollow && showTranscript && !isExamLocked && (
                    <button
                      type="button"
                      onClick={() => setAutoFollow(true)}
                      className="rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                      style={{ backgroundColor: 'var(--mc-listening)' }}
                    >
                      Follow Live
                    </button>
                  )}
                  {!isExamLocked && (
                    <button
                      type="button"
                      onClick={() => setShowTranscript((v) => !v)}
                      className="rounded-md border px-2 py-0.5 text-[11px] font-bold"
                      style={{ borderColor: 'var(--mc-border)' }}
                    >
                      {showTranscript ? 'Hide' : 'Show'}
                    </button>
                  )}
                </div>
              </div>

              {isExamLocked ? (
                <div className="mt-4 rounded-xl p-6 text-center text-xs" style={{ backgroundColor: 'var(--mc-surface-muted)', color: 'var(--mc-muted)' }}>
                  <Lock className="mx-auto mb-2 h-5 w-5" />
                  Transcript is hidden during <strong>Exam Mode</strong>. Submit your test to unlock the synced audioscript and answer evidence.
                </div>
              ) : (
                showTranscript && (
                  <div
                    ref={transcriptBoxRef}
                    onScroll={() => {
                      if (!programScrollRef.current && autoFollow && playing) {
                        setAutoFollow(false);
                      }
                    }}
                    className="mt-4 max-h-[540px] space-y-2.5 overflow-y-auto pr-1"
                  >
                    {part.turns.map((turn) => {
                      const isLive = activeTurnId === turn.id;
                      const isEvidence = evidenceTurnId === turn.sentenceGid || evidenceTurnId === turn.id;
                      if (turn.isReadingBreak) {
                        return (
                          <div
                            key={turn.id}
                            data-turn-id={turn.sentenceGid}
                            className="rounded-xl border border-dashed p-3 text-center text-xs font-semibold italic"
                            style={{
                              borderColor: 'var(--mc-listening)',
                              backgroundColor: 'var(--mc-surface-muted)',
                              color: 'var(--mc-muted)',
                            }}
                          >
                            ⏸ {turn.text} ({fmtSec(turn.startMs / 1000)}–{fmtSec(turn.endMs / 1000)})
                          </div>
                        );
                      }
                      return (
                        <button
                          key={turn.id}
                          type="button"
                          data-turn-id={turn.sentenceGid}
                          onClick={() => {
                            if (hasAudio && !isExamLocked) seekToSec(turn.startMs / 1000);
                          }}
                          className="mc-turn block w-full rounded-xl border p-3 text-left text-sm"
                          style={{
                            borderColor: isEvidence
                              ? 'var(--mc-reading)'
                              : isLive
                                ? 'var(--mc-listening)'
                                : 'var(--mc-border)',
                            backgroundColor: isEvidence
                              ? 'var(--mc-hl-guide)'
                              : isLive
                                ? 'var(--mc-listening-soft)'
                                : 'var(--mc-bg)',
                          }}
                        >
                          <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold uppercase">
                            <span style={{ color: 'var(--mc-brand)' }}>
                              {turn.speaker}
                              {turn.evidenceFor.length > 0 && (guidedMode || submitted) && (
                                <span
                                  className="ml-1.5 rounded px-1.5 py-0.5 text-white"
                                  style={{ backgroundColor: 'var(--mc-reading)' }}
                                >
                                  Q{turn.evidenceFor.join(', ')}
                                </span>
                              )}
                            </span>
                            <span className="font-mono" style={{ color: 'var(--mc-muted)' }}>
                              {fmtSec(turn.startMs / 1000)}
                            </span>
                          </div>
                          <p className="m-0 leading-relaxed">{turn.text}</p>
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          </section>

          {/* Questions Panel */}
          <section className={`space-y-4 ${mobileTab === 'questions' ? 'block' : 'hidden'} lg:block`}>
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
        accentVar="var(--mc-listening)"
        softVar="var(--mc-listening-soft)"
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
              onClick={() => (isExamLocked ? setConfirmSubmit(true) : submitListening())}
              className="rounded-xl px-4 py-1.5 text-xs font-bold text-white sm:text-sm"
              style={{ backgroundColor: 'var(--mc-listening)' }}
            >
              Submit &amp; Score
            </button>
          )
        }
      />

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
                onClick={submitListening}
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
