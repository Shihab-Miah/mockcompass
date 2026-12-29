import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Keyboard, RotateCcw, Sparkles, Trophy, X, Zap } from 'lucide-react';
import { playTypewriterKey } from '../utils/soundCue';
import {
  fetchRandomReadingDeck,
  getInstantFallbackDeck,
  getKeyFingerMeta,
  type TypingDeck,
} from '../utils/typingPassages';
import { TypingHandsSvg } from './TypingHandsSvg';

interface TypingTestModalProps {
  open: boolean;
  onClose: () => void;
  soundEnabled: boolean;
}

type TypingMode = 'typewriter' | 'minimal';
type DurationOption = 15 | 30 | 60;

// Staggered ergonomic QWERTY rows with lowercase letters & everyday punctuation
const KEYBOARD_ROWS: string[][] = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '?'],
];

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
  const [mode, setMode] = useState<TypingMode>('typewriter');
  const [duration, setDuration] = useState<DurationOption>(30);
  const [deck, setDeck] = useState<TypingDeck>(() => getInstantFallbackDeck());
  const [chunkIdx, setChunkIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [finished, setFinished] = useState(false);
  const [bestWpm, setBestWpm] = useState<number>(() => readBestWpm());
  const [activeKey, setActiveKey] = useState<string>('');
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [cumulative, setCumulative] = useState({ correct: 0, errors: 0, total: 0 });
  const [tick, setTick] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const activeKeyTimer = useRef<number | null>(null);
  const typedRef = useRef('');
  const startedAtRef = useRef<number | null>(null);
  const cumulativeRef = useRef({ correct: 0, errors: 0, total: 0 });
  const queuedLiveDeckRef = useRef<TypingDeck | null>(null);
  const deckRef = useRef<TypingDeck>(deck);
  const chunkIdxRef = useRef(0);

  deckRef.current = deck;
  chunkIdxRef.current = chunkIdx;

  const prompt = deck.chunks[chunkIdx % deck.chunks.length] ?? 'soft rain falls on the quiet road.';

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

  // Every time the modal opens: pick a brand-new fallback chunk immediately AND fetch a random real Reading passage!
  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();
    queuedLiveDeckRef.current = null;
    const instant = getInstantFallbackDeck();
    resetRun(duration, instant);

    fetchRandomReadingDeck(controller.signal).then((live) => {
      if (!live || controller.signal.aborted) return;
      if (!startedAtRef.current) {
        // Swap immediately before user starts typing
        setDeck(live);
        deckRef.current = live;
        setChunkIdx(0);
        chunkIdxRef.current = 0;
      } else {
        // Queue seamlessly for the next auto-chunk if user already started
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
      if (activeKeyTimer.current !== null) window.clearTimeout(activeKeyTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Countdown tick once typing starts (also updates live WPM smoothly)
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

  // Persist personal best WPM on completion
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

  const flashKey = useCallback((label: string) => {
    setActiveKey(label);
    if (activeKeyTimer.current !== null) window.clearTimeout(activeKeyTimer.current);
    activeKeyTimer.current = window.setTimeout(() => setActiveKey(''), 120);
  }, []);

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
      const clamped = nextVal.slice(0, activePrompt.length);
      if (clamped.length > prev.length) {
        const added = clamped[clamped.length - 1];
        const isCorrect = added === activePrompt[clamped.length - 1];
        flashKey(added === ' ' ? 'SPACE' : added.toLowerCase());
        playTypewriterKey(!isCorrect ? 'error' : added === ' ' ? 'space' : 'key', soundEnabled);
        if (!startedAtRef.current) {
          const now = Date.now();
          startedAtRef.current = now;
          setStartedAt(now);
        }
      }
      if (clamped.length === activePrompt.length && activePrompt.length > 0) {
        advanceToNextChunk(clamped, activePrompt);
      } else {
        typedRef.current = clamped;
        setTyped(clamped);
      }
    },
    [finished, flashKey, soundEnabled, advanceToNextChunk]
  );

  const handleVirtualKey = (keyVal: string) => {
    if (finished) return;
    const prev = typedRef.current;
    if (keyVal === 'BACK') {
      flashKey('BACK');
      applyNextText(prev.slice(0, -1));
    } else if (keyVal === 'SPACE') {
      applyNextText(`${prev} `);
    } else {
      applyNextText(`${prev}${keyVal}`);
    }
    inputRef.current?.focus();
  };

  const handleRetryFresh = () => {
    const fresh = queuedLiveDeckRef.current ?? {
      ...deckRef.current,
      chunks: [...deckRef.current.chunks.slice(1), deckRef.current.chunks[0]].filter(Boolean),
    };
    queuedLiveDeckRef.current = null;
    resetRun(duration, fresh);
    // Also queue a fresh live Reading book in the background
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

  const expectedChar = prompt[typed.length] ?? ' ';
  const nextKeyId = expectedChar === ' ' ? 'SPACE' : expectedChar.toLowerCase();
  const nextDisplayKey = expectedChar === ' ' ? 'SPACE' : expectedChar.toLowerCase();
  const nextFingerMeta = getKeyFingerMeta(nextKeyId);

  const cdVerdict =
    stats.wpm >= 45
      ? 'CD-IELTS ready — 250 words in ~5.5 min!'
      : stats.wpm >= 32
        ? 'Solid pace — plenty of time to plan & edit.'
        : 'Steady accuracy builds real speed quickly.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2.5 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mc-typing-title"
        className="mc-sheet flex max-h-[94vh] w-full max-w-2xl flex-col overflow-y-auto rounded-2xl border p-3 shadow-2xl sm:p-5"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        {/* Top Bar: Title + Typewriter / Minimal Toggle + Close */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: 'var(--mc-brand)' }}
            >
              <Keyboard className="h-4 w-4" />
            </span>
            <div>
              <h2 id="mc-typing-title" className="font-display text-lg font-extrabold leading-tight">
                Typing Speed Lab
              </h2>
              <p className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--mc-muted)' }}>
                <BookOpen className="h-3 w-3 shrink-0" />
                <span className="truncate">{deck.sourceLabel}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              role="group"
              aria-label="Typing interface style"
              className="inline-flex rounded-xl border p-0.5 text-[11px] font-bold"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
            >
              <button
                type="button"
                aria-pressed={mode === 'typewriter'}
                onClick={() => {
                  setMode('typewriter');
                  inputRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition"
                style={{
                  backgroundColor: mode === 'typewriter' ? '#3a2c22' : 'transparent',
                  color: mode === 'typewriter' ? '#f5d996' : 'var(--mc-muted)',
                }}
              >
                <Sparkles className="h-3 w-3" />
                Typewriter
              </button>
              <button
                type="button"
                aria-pressed={mode === 'minimal'}
                onClick={() => {
                  setMode('minimal');
                  inputRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition"
                style={{
                  backgroundColor: mode === 'minimal' ? 'var(--mc-pop)' : 'transparent',
                  color: mode === 'minimal' ? '#fff' : 'var(--mc-muted)',
                }}
              >
                <Zap className="h-3 w-3" />
                Minimal
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close typing lab"
              className="flex h-8 w-8 items-center justify-center rounded-lg border transition hover:opacity-80"
              style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Timer Selector + Live Stats Strip (No manual "New Text" button — text auto-rotates!) */}
        <div
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2"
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
                  className="font-mono-num rounded-lg border px-2.5 py-1 text-xs font-bold transition"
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
            <span className="ml-1 hidden text-[10px] font-semibold sm:inline" style={{ color: 'var(--mc-muted)' }}>
              Auto-advances from Reading
            </span>
          </div>

          <div className="font-mono-num flex flex-wrap items-center gap-2.5 text-xs font-bold sm:gap-3">
            <span style={{ color: 'var(--mc-brand)' }}>{stats.wpm} WPM</span>
            <span style={{ color: stats.accuracy >= 95 ? 'var(--mc-reading)' : 'var(--mc-muted)' }}>
              {stats.accuracy}% ACC
            </span>
            <span style={{ color: timeLeft <= 5 && startedAt ? '#dc2626' : 'var(--mc-text)' }}>
              {timeLeft}s
            </span>
            {bestWpm > 0 && (
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--mc-brass)' }}>
                <Trophy className="h-3 w-3" />
                Best {bestWpm}
              </span>
            )}
          </div>
        </div>

        {/* Prompt Paper Area */}
        <div
          onClick={() => inputRef.current?.focus()}
          className="relative mt-3 cursor-text rounded-2xl border px-3.5 py-3.5 sm:px-5 sm:py-4"
          style={
            mode === 'typewriter'
              ? {
                  backgroundColor: '#fcf7ec',
                  borderColor: '#d7c39c',
                  backgroundImage:
                    'repeating-linear-gradient(transparent, transparent 27px, rgba(160,130,85,0.14) 28px)',
                  boxShadow: 'inset 0 2px 8px rgba(74, 52, 24, 0.08)',
                }
              : {
                  backgroundColor: 'var(--mc-bg)',
                  borderColor: 'var(--mc-border)',
                }
          }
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

          <p
            className={`font-mono select-none break-words ${
              mode === 'typewriter'
                ? 'text-[15px] leading-7 sm:text-base'
                : 'text-base leading-8 sm:text-xl sm:leading-9'
            }`}
          >
            {prompt.split('').map((ch, idx) => {
              const isCurrent = idx === typed.length && !finished;
              const isTyped = idx < typed.length;
              const ok = isTyped && typed[idx] === ch;
              let color = mode === 'typewriter' ? '#8c7d6b' : 'var(--mc-muted)';
              let bg = 'transparent';
              let textDeco = 'none';
              if (isTyped) {
                if (ok) {
                  color = mode === 'typewriter' ? '#1f1812' : 'var(--mc-text)';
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
                    borderRadius: '2px',
                    position: 'relative',
                  }}
                >
                  {isCurrent && (
                    <span
                      className="mc-caret pointer-events-none absolute -left-[1px] top-0.5 h-5 w-[2.5px]"
                      style={{ backgroundColor: mode === 'typewriter' ? nextFingerMeta.color : 'var(--mc-pop)' }}
                    />
                  )}
                  {ch}
                </span>
              );
            })}
          </p>

          {!startedAt && !finished && (
            <p className="mt-2 text-[11px] font-semibold" style={{ color: mode === 'typewriter' ? '#7b6852' : 'var(--mc-muted)' }}>
              Start typing (or tap the keys below) — the {duration}s timer starts on your first key.
            </p>
          )}
        </div>

        {/* Ergonomic Color-Zoned Typewriter Keyboard + Dual-Hand Finger Guide */}
        {mode === 'typewriter' && !finished && (
          <>
            <div
              aria-label="Touch-typing QWERTY keyboard"
              className="mt-3 rounded-2xl border px-1.5 py-2.5 sm:px-3.5 sm:py-3"
              style={{
                background: 'linear-gradient(180deg, #2b211a 0%, #19130f 100%)',
                borderColor: '#5b4633',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)',
              }}
            >
              <div className="space-y-1.5 sm:space-y-2">
                {KEYBOARD_ROWS.map((row, rowIdx) => (
                  <div
                    key={rowIdx}
                    className={`flex items-center justify-center gap-[3px] sm:gap-1.5 ${
                      rowIdx === 0 ? 'px-1 sm:px-3' : rowIdx === 2 ? 'pl-2 pr-1 sm:pl-6 sm:pr-2' : ''
                    }`}
                  >
                    {row.map((letter) => {
                      const kMeta = getKeyFingerMeta(letter);
                      const isPressed = activeKey === letter;
                      const isNext = nextKeyId === letter;
                      const isHomeBump = letter === 'f' || letter === 'j';
                      return (
                        <button
                          key={letter}
                          type="button"
                          data-pressed={isPressed ? 'true' : 'false'}
                          data-next={isNext ? 'true' : 'false'}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleVirtualKey(letter);
                          }}
                          className="mc-tw-key relative flex aspect-square min-w-0 max-w-[38px] flex-1 items-center justify-center rounded-full font-mono text-[11px] font-extrabold sm:text-xs"
                          style={{ ['--mc-zone-color' as string]: kMeta.color }}
                          aria-label={`${letter} (${kMeta.fingerName})`}
                        >
                          {letter}
                          {isHomeBump && (
                            <span
                              aria-hidden="true"
                              className="absolute bottom-[3px] h-[2px] w-2.5 rounded-full bg-amber-300/80"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}

                {/* Row 4: Sleek Spacebar (Thumbs) + Backspace */}
                <div className="flex items-center justify-center gap-2 pt-0.5">
                  <button
                    type="button"
                    data-pressed={activeKey === 'SPACE' ? 'true' : 'false'}
                    data-next={nextKeyId === 'SPACE' ? 'true' : 'false'}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleVirtualKey('SPACE');
                    }}
                    className="mc-tw-key h-8 w-44 rounded-full font-mono text-[10px] font-extrabold tracking-widest sm:h-9 sm:w-64"
                    style={{ ['--mc-zone-color' as string]: '#0891b2' }}
                  >
                    space
                  </button>
                  <button
                    type="button"
                    data-pressed={activeKey === 'BACK' ? 'true' : 'false'}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleVirtualKey('BACK');
                    }}
                    aria-label="Backspace"
                    className="mc-tw-key flex h-8 items-center justify-center rounded-full px-3 font-mono text-[11px] font-extrabold sm:h-9 sm:px-3.5"
                    style={{ ['--mc-zone-color' as string]: '#e11d48' }}
                  >
                    ⌫
                  </button>
                </div>
              </div>
            </div>

            {/* Dual-Hand Touch-Typing Finger Guide SVG */}
            <TypingHandsSvg meta={nextFingerMeta} nextDisplayKey={nextDisplayKey} />
          </>
        )}

        {/* Finish Result Card */}
        {finished && (
          <div
            className="mt-3.5 rounded-2xl border p-4 text-center"
            style={{ backgroundColor: 'var(--mc-brand-soft)', borderColor: 'var(--mc-brand)' }}
          >
            <p className="font-mono-num text-2xl font-extrabold" style={{ color: 'var(--mc-brand)' }}>
              {stats.wpm} WPM · {stats.accuracy}% Accuracy
            </p>
            <p className="mt-1 text-xs font-semibold" style={{ color: 'var(--mc-text)' }}>
              {cdVerdict} ({stats.correct} right · {stats.errors} mistyped)
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={handleRetryFresh}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--mc-brand)' }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Run Again
              </button>
              <button
                type="button"
                onClick={() => setMode((m) => (m === 'typewriter' ? 'minimal' : 'typewriter'))}
                className="rounded-xl border px-4 py-2 text-xs font-bold"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
              >
                Switch to {mode === 'typewriter' ? 'Minimal' : 'Typewriter'} Mode
              </button>
            </div>
          </div>
        )}

        {/* Collapsible Exam Shortcuts Reference Footer */}
        <div className="mt-3 border-t pt-2" style={{ borderColor: 'var(--mc-border)' }}>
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
