import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Keyboard, RotateCcw, Trophy, X } from 'lucide-react';
import { playRaceWhistle, playTypewriterKey, warmupAudio } from '../utils/soundCue';
import {
  fetchRandomReadingDeck,
  getInstantFallbackDeck,
  type TypingDeck,
} from '../utils/typingPassages';
import { Mascot } from './Mascot';

interface TypingTestModalProps {
  open: boolean;
  onClose: () => void;
  soundEnabled: boolean;
}

type DurationOption = 15 | 30 | 60;

const BEST_WPM_KEY = 'mockcompass:v2:typing-best-wpm';

function readBestWpm(): number {
  try {
    const raw = window.localStorage.getItem(BEST_WPM_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  } catch {
    return 0;
  }
}

/** Crisp two crossed checkered racing flags SVG (shown at 2s & 1s during the race countdown). */
function RacingFlagsSvg() {
  return (
    <div className="flex items-center justify-center gap-1" aria-hidden="true">
      <svg className="mc-flag-left h-11 w-11 sm:h-12 sm:w-12" viewBox="0 0 48 48">
        <line x1="12" y1="42" x2="12" y2="8" stroke="#3a2c22" strokeWidth="3" strokeLinecap="round" />
        <g transform="translate(13,9)">
          <rect width="26" height="18" rx="2" fill="#ffffff" stroke="#1f1812" strokeWidth="1.5" />
          <rect x="0" y="0" width="6.5" height="6" fill="#1f1812" />
          <rect x="13" y="0" width="6.5" height="6" fill="#1f1812" />
          <rect x="6.5" y="6" width="6.5" height="6" fill="#1f1812" />
          <rect x="19.5" y="6" width="6.5" height="6" fill="#1f1812" />
          <rect x="0" y="12" width="6.5" height="6" fill="#1f1812" />
          <rect x="13" y="12" width="6.5" height="6" fill="#1f1812" />
        </g>
      </svg>
      <svg className="mc-flag-right h-11 w-11 sm:h-12 sm:w-12" viewBox="0 0 48 48">
        <line x1="36" y1="42" x2="36" y2="8" stroke="#3a2c22" strokeWidth="3" strokeLinecap="round" />
        <g transform="translate(9,9)">
          <rect width="26" height="18" rx="2" fill="#ffffff" stroke="#1f1812" strokeWidth="1.5" />
          <rect x="0" y="0" width="6.5" height="6" fill="#1f1812" />
          <rect x="13" y="0" width="6.5" height="6" fill="#1f1812" />
          <rect x="6.5" y="6" width="6.5" height="6" fill="#1f1812" />
          <rect x="19.5" y="6" width="6.5" height="6" fill="#1f1812" />
          <rect x="0" y="12" width="6.5" height="6" fill="#1f1812" />
          <rect x="13" y="12" width="6.5" height="6" fill="#1f1812" />
        </g>
      </svg>
    </div>
  );
}

export function TypingTestModal({ open, onClose, soundEnabled }: TypingTestModalProps) {
  const [duration, setDuration] = useState<DurationOption>(30);
  const [deck, setDeck] = useState<TypingDeck>(() => getInstantFallbackDeck());
  const [chunkIdx, setChunkIdx] = useState(0);
  const [paraCount, setParaCount] = useState(1);
  const [typed, setTyped] = useState('');
  const [countdown, setCountdown] = useState<number>(3);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [finished, setFinished] = useState(false);
  const [bestWpm, setBestWpm] = useState<number>(() => readBestWpm());
  const [cumulative, setCumulative] = useState({ correct: 0, errors: 0, total: 0 });
  const [tick, setTick] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const typedRef = useRef('');
  const startedAtRef = useRef<number | null>(null);
  const cumulativeRef = useRef({ correct: 0, errors: 0, total: 0 });
  const queuedLiveDeckRef = useRef<TypingDeck | null>(null);
  const preloadingRef = useRef(false);
  const deckRef = useRef<TypingDeck>(deck);
  const chunkIdxRef = useRef(0);
  const whistlePlayedRef = useRef(false);

  deckRef.current = deck;
  chunkIdxRef.current = chunkIdx;

  const prompt = deck.chunks[chunkIdx % deck.chunks.length] ?? 'soft rain falls on the quiet road';
  const isCountingDown = countdown > 0 && !finished;

  const queueNextRandomDeck = useCallback(() => {
    if (preloadingRef.current) return;
    preloadingRef.current = true;
    fetchRandomReadingDeck()
      .then((live) => {
        if (!live) return;
        if (!startedAtRef.current) {
          setDeck(live);
          deckRef.current = live;
          setChunkIdx(0);
          chunkIdxRef.current = 0;
        } else {
          queuedLiveDeckRef.current = live;
        }
      })
      .finally(() => {
        preloadingRef.current = false;
      });
  }, []);

  const resetRun = useCallback(
    (nextDuration?: DurationOption, freshDeck?: TypingDeck, withCountdown = true) => {
      const d = nextDuration ?? duration;
      setDuration(d);
      setTimeLeft(d);
      setTyped('');
      typedRef.current = '';
      if (inputRef.current) inputRef.current.value = '';
      setStartedAt(null);
      startedAtRef.current = null;
      setFinished(false);
      setParaCount(1);
      setCumulative({ correct: 0, errors: 0, total: 0 });
      cumulativeRef.current = { correct: 0, errors: 0, total: 0 };
      whistlePlayedRef.current = false;
      setCountdown(withCountdown ? 3 : 0);
      if (freshDeck) {
        setDeck(freshDeck);
        deckRef.current = freshDeck;
        setChunkIdx(0);
        chunkIdxRef.current = 0;
      }
      if (!withCountdown) {
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    },
    [duration]
  );

  // Every open: pre-warm audio, load a fresh fallback immediately, fetch a live random Reading passage
  // behind the 3s blur countdown so there is zero animation/sound/network lag when typing begins!
  useEffect(() => {
    if (!open) return;

    warmupAudio(soundEnabled);
    const controller = new AbortController();
    queuedLiveDeckRef.current = null;
    preloadingRef.current = false;
    resetRun(duration, getInstantFallbackDeck(), true);

    fetchRandomReadingDeck(controller.signal).then((live) => {
      if (!live || controller.signal.aborted) return;
      if (!startedAtRef.current) {
        setDeck(live);
        deckRef.current = live;
        setChunkIdx(0);
        chunkIdxRef.current = 0;
      } else {
        queuedLiveDeckRef.current = live;
      }
    });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      controller.abort();
      window.removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // 3s → 2s (racing flags + whistle) → 1s → 0s (unblur & focus!)
  useEffect(() => {
    if (!open || finished || countdown <= 0) return;

    if (countdown === 2 && !whistlePlayedRef.current) {
      whistlePlayedRef.current = true;
      playRaceWhistle(soundEnabled);
    }

    const timer = window.setTimeout(() => {
      const next = countdown - 1;
      setCountdown(next);
      if (next === 0) {
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [open, finished, countdown, soundEnabled]);

  // Typing countdown tick once user presses their first key
  useEffect(() => {
    if (!open || !startedAt || finished) return;
    const id = window.setInterval(() => {
      const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
      const remaining = Math.max(0, duration - elapsedSec);
      setTimeLeft(remaining);
      setTick((n) => n + 1);
      if (remaining === 0) {
        setFinished(true);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [open, startedAt, finished, duration]);

  const stats = useMemo(() => {
    let curCorrect = 0;
    let curErrors = 0;
    for (let i = 0; i < typed.length; i += 1) {
      if (typed[i] === prompt[i]) curCorrect += 1;
      else curErrors += 1;
    }
    const totalCorrect = cumulative.correct + curCorrect;
    const totalErrors = cumulative.errors + curErrors;
    const totalChars = cumulative.total + typed.length;

    const elapsedSec = startedAt
      ? finished
        ? Math.max(1, duration - timeLeft)
        : Math.max(1, (Date.now() - startedAt) / 1000)
      : 0;
    const wpm = elapsedSec > 0 ? Math.round((totalCorrect / 5) / (elapsedSec / 60)) : 0;
    const accuracy = totalChars > 0 ? Math.round((totalCorrect / totalChars) * 100) : 100;
    return { correct: totalCorrect, errors: totalErrors, wpm, accuracy };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed, prompt, cumulative, startedAt, finished, duration, timeLeft, tick]);

  useEffect(() => {
    if (!finished || stats.wpm <= 0) return;
    if (stats.wpm > bestWpm) {
      setBestWpm(stats.wpm);
      try {
        window.localStorage.setItem(BEST_WPM_KEY, String(stats.wpm));
      } catch {
        // Ignore storage error
      }
    }
  }, [finished, stats.wpm, bestWpm]);

  const advanceToNextChunk = useCallback(
    (completedTyped: string, completedPrompt: string) => {
      let c = 0;
      let e = 0;
      for (let i = 0; i < completedTyped.length; i += 1) {
        if (completedTyped[i] === completedPrompt[i]) c += 1;
        else e += 1;
      }
      const nextCum = {
        correct: cumulativeRef.current.correct + c,
        errors: cumulativeRef.current.errors + e,
        total: cumulativeRef.current.total + completedTyped.length,
      };
      cumulativeRef.current = nextCum;
      setCumulative(nextCum);

      if (queuedLiveDeckRef.current) {
        const queued = queuedLiveDeckRef.current;
        queuedLiveDeckRef.current = null;
        setDeck(queued);
        deckRef.current = queued;
        setChunkIdx(0);
        chunkIdxRef.current = 0;
      } else {
        const nextIdx = (chunkIdxRef.current + 1) % deckRef.current.chunks.length;
        setChunkIdx(nextIdx);
        chunkIdxRef.current = nextIdx;
        // Preload another random Reading book when nearing the end so text never repeats
        if (nextIdx >= deckRef.current.chunks.length - 1) {
          queueNextRandomDeck();
        }
      }

      setParaCount((n) => n + 1);
      typedRef.current = '';
      setTyped('');
      if (inputRef.current) inputRef.current.value = '';
    },
    [queueNextRandomDeck]
  );

  const applyNextText = useCallback(
    (nextVal: string) => {
      if (finished || countdown > 0) return;
      const prev = typedRef.current;
      const activePrompt = deckRef.current.chunks[chunkIdxRef.current % deckRef.current.chunks.length] ?? '';
      const normalized = nextVal.toLowerCase();
      const clamped = normalized.slice(0, activePrompt.length);

      if (clamped.length > prev.length) {
        const added = clamped[clamped.length - 1];
        const isCorrect = added === activePrompt[clamped.length - 1];
        playTypewriterKey(!isCorrect ? 'error' : added === ' ' ? 'space' : 'key', soundEnabled);
        if (!startedAtRef.current) {
          const now = Date.now();
          startedAtRef.current = now;
          setStartedAt(now);
        }
      }

      if (normalized.length >= activePrompt.length && activePrompt.length > 0) {
        advanceToNextChunk(clamped, activePrompt);
      } else {
        typedRef.current = clamped;
        setTyped(clamped);
      }
    },
    [finished, countdown, soundEnabled, advanceToNextChunk]
  );

  const handleRetryFresh = useCallback(() => {
    warmupAudio(soundEnabled);
    const fresh = queuedLiveDeckRef.current ?? {
      ...deckRef.current,
      chunks: [...deckRef.current.chunks.slice(1), deckRef.current.chunks[0]].filter(Boolean),
    };
    queuedLiveDeckRef.current = null;
    resetRun(duration, fresh, true);
    queueNextRandomDeck();
  }, [soundEnabled, duration, resetRun, queueNextRandomDeck]);

  // Press Enter on the result screen to Run Again instantly.
  useEffect(() => {
    if (!open || !finished) return;
    const onResultEnter = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        handleRetryFresh();
      }
    };
    window.addEventListener('keydown', onResultEnter);
    return () => window.removeEventListener('keydown', onResultEnter);
  }, [open, finished, handleRetryFresh]);

  if (!open) return null;

  const cdVerdict =
    stats.wpm >= 45
      ? 'CD-IELTS ready — 250 words in ~5.5 min!'
      : stats.wpm >= 32
        ? 'Solid pace — plenty of time to plan and edit.'
        : 'Steady accuracy builds real speed quickly.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mc-typing-title"
        className="mc-sheet flex max-h-[92vh] w-full max-w-3xl flex-col overflow-y-auto rounded-2xl border p-4 shadow-2xl sm:p-6"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        {/* Clean Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: 'var(--mc-brand)' }}
            >
              <Keyboard className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h2 id="mc-typing-title" className="font-display text-xl font-extrabold leading-tight">
                Typing Skill
              </h2>
              <p className="flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{deck.sourceLabel}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close typing skill"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition hover:opacity-80"
            style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Timer Chips + Live Stats */}
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5"
          style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
        >
          <div className="flex items-center gap-1.5">
            {([15, 30, 60] as DurationOption[]).map((sec) => {
              const active = duration === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => {
                    warmupAudio(soundEnabled);
                    resetRun(sec, undefined, false);
                  }}
                  className="font-mono-num rounded-lg border px-3 py-1 text-xs font-bold transition"
                  style={{
                    borderColor: active ? 'var(--mc-brand)' : 'var(--mc-border)',
                    backgroundColor: active ? 'var(--mc-brand)' : 'transparent',
                    color: active ? '#fff' : 'var(--mc-muted)',
                  }}
                >
                  {sec}s
                </button>
              );
            })}
            <span
              className="font-mono-num ml-1 rounded-md px-2 py-0.5 text-[11px] font-bold"
              style={{ backgroundColor: 'var(--mc-surface-muted)', color: 'var(--mc-muted)' }}
            >
              Para {paraCount}
            </span>
          </div>

          <div className="font-mono-num flex flex-wrap items-center gap-3 text-xs font-bold sm:text-sm">
            <span style={{ color: 'var(--mc-brand)' }}>{stats.wpm} WPM</span>
            <span style={{ color: stats.accuracy >= 95 ? 'var(--mc-reading)' : 'var(--mc-muted)' }}>
              {stats.accuracy}% ACC
            </span>
            <span style={{ color: timeLeft <= 5 && startedAt ? '#dc2626' : 'var(--mc-text)' }}>
              {timeLeft}s
            </span>
            {bestWpm > 0 && (
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--mc-brass)' }}>
                <Trophy className="h-3.5 w-3.5" />
                Best {bestWpm}
              </span>
            )}
          </div>
        </div>

        {/* Spacious Minimal Text-Only Typing Canvas with 3s Blurred Race Start Overlay */}
        {!finished ? (
          <div
            onClick={() => {
              if (!isCountingDown) inputRef.current?.focus();
            }}
            className="relative mt-4 cursor-text overflow-hidden rounded-2xl border px-5 py-8 sm:px-8 sm:py-11"
            style={{
              backgroundColor: 'var(--mc-bg)',
              borderColor: 'var(--mc-border)',
            }}
          >
            <input
              ref={inputRef}
              type="text"
              value={typed}
              readOnly={isCountingDown}
              onChange={(e) => applyNextText(e.target.value)}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-label="Typing test input"
              className="sr-only"
            />

            <div
              style={{
                filter: isCountingDown ? 'blur(7px)' : 'none',
                opacity: isCountingDown ? 0.45 : 1,
                userSelect: 'none',
              }}
            >
              <p className="font-mono select-none break-words text-xl leading-[2.35rem] tracking-[0.01em] sm:text-2xl sm:leading-[2.9rem]">
                {prompt.split('').map((ch, idx) => {
                  const isCurrent = !isCountingDown && idx === typed.length;
                  const isTyped = idx < typed.length;
                  const ok = isTyped && typed[idx] === ch;
                  let color = 'var(--mc-muted)';
                  let bg = 'transparent';
                  let textDeco = 'none';
                  if (isTyped) {
                    if (ok) {
                      color = 'var(--mc-text)';
                    } else {
                      color = '#dc2626';
                      bg = 'rgba(220,38,38,0.16)';
                      textDeco = 'underline';
                    }
                  }
                  return (
                    <span
                      key={idx}
                      style={{
                        color,
                        backgroundColor: bg,
                        textDecoration: textDeco,
                        borderRadius: '3px',
                        position: 'relative',
                      }}
                    >
                      {isCurrent && (
                        <span
                          className="mc-caret pointer-events-none absolute -left-[1px] top-0.5 h-6 w-[2.5px] rounded-full sm:h-7"
                          style={{ backgroundColor: 'var(--mc-brand)' }}
                        />
                      )}
                      {ch}
                    </span>
                  );
                })}
              </p>

              {!startedAt && (
                <div className="mt-5 flex items-center gap-3">
                  <Mascot pose="typing_test" size={48} halo="#1CB0F6" motion="static" />
                  <p className="text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
                    Start typing lowercase words — paragraphs advance automatically while the timer runs.
                  </p>
                </div>
              )}
            </div>

            {/* 3s → 2s (Two Racing Flags + Whistle) → 1s Overlay */}
            {isCountingDown && (
              <div
                aria-live="polite"
                aria-label={`Starting in ${countdown} seconds`}
                className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 rounded-2xl bg-[color-mix(in_srgb,var(--mc-surface)_58%,transparent)] backdrop-blur-[2px]"
              >
                {countdown <= 2 && <RacingFlagsSvg />}
                <span
                  className="font-mono-num text-5xl font-extrabold leading-none sm:text-6xl"
                  style={{ color: 'var(--mc-brand)' }}
                >
                  {countdown}
                </span>
                <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mc-text)' }}>
                  {countdown === 3 ? 'Loading passage…' : countdown === 2 ? 'On your marks!' : 'Fingers ready!'}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div
            className="mt-4 flex flex-col items-center rounded-2xl border p-6 text-center sm:p-8"
            style={{ backgroundColor: 'var(--mc-brand-soft)', borderColor: 'var(--mc-brand)' }}
          >
            <Mascot pose="typing_test" size={92} motion="idle" className="mb-3" />
            <p className="font-mono-num text-3xl font-extrabold" style={{ color: 'var(--mc-brand)' }}>
              {stats.wpm} WPM · {stats.accuracy}% Accuracy
            </p>
            <p className="mt-2 text-sm font-semibold" style={{ color: 'var(--mc-text)' }}>
              {cdVerdict} ({stats.correct} right · {stats.errors} mistyped · {paraCount} para)
            </p>
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={handleRetryFresh}
                className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-90"
                style={{ backgroundColor: 'var(--mc-brand)' }}
              >
                <RotateCcw className="h-4 w-4" />
                Run Again
                <kbd className="ml-1 rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px] font-bold">Enter</kbd>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
