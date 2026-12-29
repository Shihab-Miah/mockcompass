import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Keyboard, RotateCcw, Trophy, X } from 'lucide-react';
import { playTypewriterKey } from '../utils/soundCue';
import {
  fetchRandomReadingDeck,
  getInstantFallbackDeck,
  type TypingDeck,
} from '../utils/typingPassages';

interface TypingTestModalProps {
  open: boolean;
  onClose: () => void;
  soundEnabled: boolean;
}

type DurationOption = 15 | 30 | 60;

const SHORTCUTS = [
  { keys: 'Space', desc: 'Play / Pause Listening audio (when not typing)' },
  { keys: '← / →', desc: 'Rewind / Forward Listening audio by 10 seconds' },
  { keys: '← / → (Splitter)', desc: 'Resize Reading split pane when divider is focused' },
  { keys: 'Esc', desc: 'Close popovers, glossary modals, or this typing lab' },
  { keys: 'Ctrl / Cmd + F', desc: 'Native browser search remains safe' },
];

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

export function TypingTestModal({ open, onClose, soundEnabled }: TypingTestModalProps) {
  const [duration, setDuration] = useState<DurationOption>(30);
  const [deck, setDeck] = useState<TypingDeck>(() => getInstantFallbackDeck());
  const [chunkIdx, setChunkIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [finished, setFinished] = useState(false);
  const [bestWpm, setBestWpm] = useState<number>(() => readBestWpm());
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [cumulative, setCumulative] = useState({ correct: 0, errors: 0, total: 0 });
  const [tick, setTick] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const typedRef = useRef('');
  const startedAtRef = useRef<number | null>(null);
  const cumulativeRef = useRef({ correct: 0, errors: 0, total: 0 });
  const queuedLiveDeckRef = useRef<TypingDeck | null>(null);
  const deckRef = useRef<TypingDeck>(deck);
  const chunkIdxRef = useRef(0);

  deckRef.current = deck;
  chunkIdxRef.current = chunkIdx;

  const prompt = deck.chunks[chunkIdx % deck.chunks.length] ?? 'soft rain falls on the quiet road';

  const resetRun = useCallback(
    (nextDuration?: DurationOption, freshDeck?: TypingDeck) => {
      const d = nextDuration ?? duration;
      setDuration(d);
      setTimeLeft(d);
      setTyped('');
      typedRef.current = '';
      setStartedAt(null);
      startedAtRef.current = null;
      setFinished(false);
      setCumulative({ correct: 0, errors: 0, total: 0 });
      cumulativeRef.current = { correct: 0, errors: 0, total: 0 };
      if (freshDeck) {
        setDeck(freshDeck);
        deckRef.current = freshDeck;
        setChunkIdx(0);
        chunkIdxRef.current = 0;
      }
      requestAnimationFrame(() => inputRef.current?.focus());
    },
    [duration]
  );

  // Every open picks a brand-new local chunk instantly AND fetches a random real IELTS BOOK Reading passage
  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();
    queuedLiveDeckRef.current = null;
    resetRun(duration, getInstantFallbackDeck());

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

  // Countdown tick once typing starts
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

  const advanceToNextChunk = useCallback((completedTyped: string, completedPrompt: string) => {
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
    }
    typedRef.current = '';
    setTyped('');
  }, []);

  const applyNextText = useCallback(
    (nextVal: string) => {
      if (finished) return;
      const prev = typedRef.current;
      const activePrompt = deckRef.current.chunks[chunkIdxRef.current % deckRef.current.chunks.length] ?? '';
      // Keep lowercase letters & spaces strictly so mobile autocapitalize never causes unfair errors
      const normalized = nextVal.toLowerCase().slice(0, activePrompt.length);
      if (normalized.length > prev.length) {
        const added = normalized[normalized.length - 1];
        const isCorrect = added === activePrompt[normalized.length - 1];
        playTypewriterKey(!isCorrect ? 'error' : added === ' ' ? 'space' : 'key', soundEnabled);
        if (!startedAtRef.current) {
          const now = Date.now();
          startedAtRef.current = now;
          setStartedAt(now);
        }
      }
      if (normalized.length === activePrompt.length && activePrompt.length > 0) {
        advanceToNextChunk(normalized, activePrompt);
      } else {
        typedRef.current = normalized;
        setTyped(normalized);
      }
    },
    [finished, soundEnabled, advanceToNextChunk]
  );

  const handleRetryFresh = () => {
    const fresh = queuedLiveDeckRef.current ?? {
      ...deckRef.current,
      chunks: [...deckRef.current.chunks.slice(1), deckRef.current.chunks[0]].filter(Boolean),
    };
    queuedLiveDeckRef.current = null;
    resetRun(duration, fresh);
    fetchRandomReadingDeck().then((live) => {
      if (live) {
        if (!startedAtRef.current) {
          setDeck(live);
          deckRef.current = live;
          setChunkIdx(0);
          chunkIdxRef.current = 0;
        } else {
          queuedLiveDeckRef.current = live;
        }
      }
    });
  };

  if (!open) return null;

  const cdVerdict =
    stats.wpm >= 45
      ? 'CD-IELTS ready — 250 words in ~5.5 min!'
      : stats.wpm >= 32
        ? 'Solid pace — plenty of time to plan and edit.'
        : 'Steady accuracy builds real speed quickly.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5"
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
          <div className="flex items-center gap-2.5 min-w-0">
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
                  onClick={() => resetRun(sec)}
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

        {/* Spacious Minimal Text-Only Typing Canvas */}
        {!finished ? (
          <div
            onClick={() => inputRef.current?.focus()}
            className="relative mt-4 cursor-text rounded-2xl border px-5 py-7 sm:px-8 sm:py-10"
            style={{
              backgroundColor: 'var(--mc-bg)',
              borderColor: 'var(--mc-border)',
            }}
          >
            <input
              ref={inputRef}
              type="text"
              value={typed}
              onChange={(e) => applyNextText(e.target.value)}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-label="Typing test input"
              className="sr-only"
            />

            <p className="font-mono select-none break-words text-xl leading-[2.35rem] tracking-[0.01em] sm:text-2xl sm:leading-[2.9rem]">
              {prompt.split('').map((ch, idx) => {
                const isCurrent = idx === typed.length;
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
              <p className="mt-5 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
                Tap here and start typing lowercase words — {duration}s starts on your first key and new text loads automatically.
              </p>
            )}
          </div>
        ) : (
          <div
            className="mt-4 rounded-2xl border p-6 text-center sm:p-8"
            style={{ backgroundColor: 'var(--mc-brand-soft)', borderColor: 'var(--mc-brand)' }}
          >
            <p className="font-mono-num text-3xl font-extrabold" style={{ color: 'var(--mc-brand)' }}>
              {stats.wpm} WPM · {stats.accuracy}% Accuracy
            </p>
            <p className="mt-2 text-sm font-semibold" style={{ color: 'var(--mc-text)' }}>
              {cdVerdict} ({stats.correct} right · {stats.errors} mistyped)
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
              </button>
            </div>
          </div>
        )}

        {/* Collapsible Exam Shortcuts Reference Footer */}
        <div className="mt-4 border-t pt-2.5" style={{ borderColor: 'var(--mc-border)' }}>
          <button
            type="button"
            aria-expanded={showShortcuts}
            onClick={() => setShowShortcuts((v) => !v)}
            className="text-[11px] font-bold transition hover:opacity-80"
            style={{ color: 'var(--mc-muted)' }}
          >
            {showShortcuts ? 'Hide exam keyboard shortcuts ▴' : 'View exam keyboard shortcuts ▾'}
          </button>
          {showShortcuts && (
            <ul className="mt-2 space-y-1.5 text-xs">
              {SHORTCUTS.map((s) => (
                <li key={s.keys} className="flex items-start justify-between gap-2">
                  <span style={{ color: 'var(--mc-muted)' }}>{s.desc}</span>
                  <kbd
                    className="shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold"
                    style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
                  >
                    {s.keys}
                  </kbd>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
