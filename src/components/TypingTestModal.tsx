import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, RotateCcw, Sparkles, Trophy, X, Zap } from 'lucide-react';
import { playTypewriterKey } from '../utils/soundCue';

interface TypingTestModalProps {
  open: boolean;
  onClose: () => void;
  soundEnabled: boolean;
}

type TypingMode = 'typewriter' | 'monkeytype';
type DurationOption = 15 | 30 | 60;

const PASSAGES: string[] = [
  'Overall, urban public transport expanded steadily between 2010 and 2025, while private car ownership declined across major coastal cities. Governments invested heavily in electric rail networks to reduce traffic congestion and lower carbon emissions over the long term.',
  'Many educators argue that learning a foreign language at an early age strengthens memory, empathy, and creative problem solving. Although some parents worry about extra homework, balanced daily practice builds lasting fluency without creating unnecessary stress.',
  'In conclusion, renewable energy projects require significant initial funding, yet falling solar and wind costs make them far more economical than fossil fuels. Countries that modernize their power grids early will enjoy cleaner air and stronger energy security.',
  'The bar chart compares weekly household spending on food, housing, and leisure across four Asian economies. While accommodation accounted for the largest share in every country, families allocated noticeably more income to education than to entertainment.',
  'Remote working has reshaped modern office culture by giving employees flexible schedules and shorter commutes. Nevertheless, face-to-face collaboration remains essential for mentoring younger staff, sparking spontaneous ideas, and maintaining a healthy team spirit.',
  'Public libraries continue to play a vital role in the digital era by offering quiet study spaces, reliable internet access, and free community workshops. Even as e-books grow popular, millions of readers value shared neighborhood centers for lifelong learning.',
];

const QWERTY_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

const SHORTCUTS = [
  { keys: 'Space', desc: 'Play / Pause Listening audio (when not typing)' },
  { keys: '← / →', desc: 'Rewind / Forward Listening audio by 10 seconds' },
  { keys: '← / → (Splitter)', desc: 'Resize Reading split pane when divider is focused' },
  { keys: 'Esc', desc: 'Close popovers, glossary modals, or this typing test' },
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
  const [passageIdx, setPassageIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [finished, setFinished] = useState(false);
  const [bestWpm, setBestWpm] = useState<number>(() => readBestWpm());
  const [activeKey, setActiveKey] = useState<string>('');
  const [showShortcuts, setShowShortcuts] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const activeKeyTimer = useRef<number | null>(null);
  const typedRef = useRef('');
  const startedAtRef = useRef<number | null>(null);

  const prompt = PASSAGES[passageIdx % PASSAGES.length];

  const resetTest = useCallback(
    (nextDuration?: DurationOption, nextPassage?: boolean) => {
      const d = nextDuration ?? duration;
      setDuration(d);
      setTimeLeft(d);
      setTyped('');
      typedRef.current = '';
      setStartedAt(null);
      startedAtRef.current = null;
      setFinished(false);
      if (nextPassage) {
        setPassageIdx((i) => (i + 1) % PASSAGES.length);
      }
      requestAnimationFrame(() => inputRef.current?.focus());
    },
    [duration]
  );

  // Focus input on open & handle Escape
  useEffect(() => {
    if (!open) return;
    resetTest(duration, false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (activeKeyTimer.current !== null) window.clearTimeout(activeKeyTimer.current);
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
      if (remaining === 0) {
        setFinished(true);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [open, startedAt, finished, duration]);

  const stats = useMemo(() => {
    let correct = 0;
    let errors = 0;
    for (let i = 0; i < typed.length; i += 1) {
      if (typed[i] === prompt[i]) correct += 1;
      else errors += 1;
    }
    const elapsedMin = startedAt
      ? Math.max(1 / 60, (finished ? Math.max(1, duration - timeLeft) : (Date.now() - startedAt) / 1000) / 60)
      : 0;
    const wpm = elapsedMin > 0 ? Math.round((correct / 5) / elapsedMin) : 0;
    const accuracy = typed.length > 0 ? Math.round((correct / typed.length) * 100) : 100;
    return { correct, errors, wpm, accuracy };
  }, [typed, prompt, startedAt, finished, duration, timeLeft]);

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
    activeKeyTimer.current = window.setTimeout(() => setActiveKey(''), 115);
  }, []);

  const applyNextText = useCallback(
    (nextVal: string) => {
      if (finished) return;
      const prev = typedRef.current;
      const clamped = nextVal.slice(0, prompt.length);
      if (clamped.length > prev.length) {
        const added = clamped[clamped.length - 1];
        const isCorrect = added === prompt[clamped.length - 1];
        flashKey(added === ' ' ? 'SPACE' : added.toUpperCase());
        playTypewriterKey(
          !isCorrect ? 'error' : added === ' ' ? 'space' : 'key',
          soundEnabled
        );
        if (!startedAtRef.current) {
          const now = Date.now();
          startedAtRef.current = now;
          setStartedAt(now);
        }
      }
      typedRef.current = clamped;
      setTyped(clamped);
      if (clamped.length === prompt.length) {
        setFinished(true);
      }
    },
    [finished, prompt, flashKey, soundEnabled]
  );

  const handleVirtualKey = (keyVal: string) => {
    if (finished) return;
    const prev = typedRef.current;
    if (keyVal === 'BACK') {
      applyNextText(prev.slice(0, -1));
    } else if (keyVal === 'SPACE') {
      applyNextText(`${prev} `);
    } else {
      // Match expected character case if letter matches case-insensitively on touch keyboard
      const expected = prompt[prev.length] ?? '';
      const ch = expected.toLowerCase() === keyVal.toLowerCase() ? expected : keyVal.toLowerCase();
      applyNextText(`${prev}${ch}`);
    }
    inputRef.current?.focus();
  };

  if (!open) return null;

  const expectedChar = (prompt[typed.length] ?? '').toUpperCase();
  const nextExpectedKey = expectedChar === ' ' ? 'SPACE' : expectedChar;
  const cdVerdict =
    stats.wpm >= 45
      ? 'CD-IELTS ready — 250 words in ~5.5 min!'
      : stats.wpm >= 32
        ? 'Solid pace — plenty of time to plan & edit.'
        : 'Warm up daily — steady accuracy builds speed fast.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mc-typing-title"
        className="mc-sheet flex max-h-[92vh] w-full max-w-2xl flex-col overflow-y-auto rounded-2xl border p-4 shadow-2xl sm:p-5"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        {/* Top Bar: Title + Typewriter/Monkeytype Toggle + Close */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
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
              <p className="text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                Train CD-IELTS Writing speed &amp; accuracy
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
                aria-pressed={mode === 'monkeytype'}
                onClick={() => {
                  setMode('monkeytype');
                  inputRef.current?.focus();
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition"
                style={{
                  backgroundColor: mode === 'monkeytype' ? 'var(--mc-pop)' : 'transparent',
                  color: mode === 'monkeytype' ? '#fff' : 'var(--mc-muted)',
                }}
              >
                <Zap className="h-3 w-3" />
                Monkeytype
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close typing test"
              className="flex h-8 w-8 items-center justify-center rounded-lg border transition hover:opacity-80"
              style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Timer Selector + Live Stats Strip */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}>
          <div className="flex items-center gap-1.5">
            {([15, 30, 60] as DurationOption[]).map((sec) => {
              const active = duration === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => resetTest(sec, false)}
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
            <button
              type="button"
              onClick={() => resetTest(duration, true)}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition hover:opacity-85"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
            >
              <RotateCcw className="h-3 w-3" />
              New Text
            </button>
          </div>

          <div className="font-mono-num flex flex-wrap items-center gap-3 text-xs font-bold">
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

        {/* Prompt Paper Area (Typewriter archival sheet OR clean Monkeytype minimal surface) */}
        <div
          onClick={() => inputRef.current?.focus()}
          className="relative mt-3.5 cursor-text rounded-2xl border p-4 sm:p-5"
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
          {/* Hidden accessible input synced for physical + mobile keyboards */}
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
            className={`font-mono select-none break-words leading-7 ${
              mode === 'typewriter' ? 'text-sm sm:text-[15px]' : 'text-base sm:text-lg sm:leading-8'
            }`}
            aria-live="off"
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
                  bg = 'rgba(220,38,38,0.14)';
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
                      className="mc-caret pointer-events-none absolute -left-[1px] top-0.5 h-5 w-[2px]"
                      style={{ backgroundColor: mode === 'typewriter' ? '#c84b0e' : 'var(--mc-pop)' }}
                    />
                  )}
                  {ch}
                </span>
              );
            })}
          </p>

          {!startedAt && !finished && (
            <p className="mt-2.5 text-[11px] font-semibold" style={{ color: mode === 'typewriter' ? '#7b6852' : 'var(--mc-muted)' }}>
              Tap here and start typing — the {duration}s timer starts automatically on your first key.
            </p>
          )}
        </div>

        {/* Classic Round Brass-Ringed Typewriter Keycap Deck (Typewriter mode only — zero lag CSS!) */}
        {mode === 'typewriter' && !finished && (
          <div
            aria-label="Typewriter round QWERTY keys"
            className="mt-3.5 rounded-2xl border px-2 py-3 sm:px-4"
            style={{
              background: 'linear-gradient(180deg, #2d231c 0%, #1d1612 100%)',
              borderColor: '#5c4632',
            }}
          >
            <div className="space-y-2">
              {QWERTY_ROWS.map((row, rowIdx) => (
                <div
                  key={rowIdx}
                  className="flex items-center justify-center gap-1 sm:gap-2"
                >
                  {row.map((letter) => {
                    const isPressed = activeKey === letter;
                    const isNext = nextExpectedKey === letter;
                    return (
                      <button
                        key={letter}
                        type="button"
                        data-pressed={isPressed ? 'true' : 'false'}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleVirtualKey(letter);
                        }}
                        className="mc-tw-key flex h-[26px] w-[26px] items-center justify-center rounded-full font-mono text-[10px] font-extrabold sm:h-9 sm:w-9 sm:text-xs"
                        style={
                          isNext && !isPressed
                            ? { borderColor: '#6ea8ff', color: '#ffe680' }
                            : undefined
                        }
                      >
                        {letter}
                      </button>
                    );
                  })}
                  {rowIdx === 2 && (
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleVirtualKey('BACK');
                      }}
                      className="mc-tw-key flex h-[26px] items-center justify-center rounded-full px-2 font-mono text-[10px] font-extrabold sm:h-9 sm:px-3"
                    >
                      ⌫
                    </button>
                  )}
                </div>
              ))}
              <div className="flex justify-center pt-0.5">
                <button
                  type="button"
                  data-pressed={activeKey === 'SPACE' ? 'true' : 'false'}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleVirtualKey('SPACE');
                  }}
                  className="mc-tw-key h-7 w-44 rounded-full font-mono text-[10px] font-bold tracking-widest sm:h-8 sm:w-64"
                  style={
                    nextExpectedKey === 'SPACE' && activeKey !== 'SPACE'
                      ? { borderColor: '#6ea8ff', color: '#ffe680' }
                      : undefined
                  }
                >
                  SPACE
                </button>
              </div>
            </div>
          </div>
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
                onClick={() => resetTest(duration, true)}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--mc-brand)' }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Try Next Passage
              </button>
              <button
                type="button"
                onClick={() => setMode((m) => (m === 'typewriter' ? 'monkeytype' : 'typewriter'))}
                className="rounded-xl border px-4 py-2 text-xs font-bold"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
              >
                Switch to {mode === 'typewriter' ? 'Monkeytype' : 'Typewriter'} Mode
              </button>
            </div>
          </div>
        )}

        {/* Collapsible Exam Shortcuts Reference Footer */}
        <div className="mt-3 border-t pt-2.5" style={{ borderColor: 'var(--mc-border)' }}>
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
