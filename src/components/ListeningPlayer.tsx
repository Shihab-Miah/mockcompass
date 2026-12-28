import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Headphones,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  XCircle,
} from 'lucide-react';
import { resolveAudioUrl } from '../config/buildMeta';
import { ORIGINAL_LISTENING_QUESTIONS } from '../data/demoTests';
import rawManifest from '../data/demoListeningTimestamps.json';
import { usePersistentState } from '../hooks/usePersistentState';
import { gradeAnswer } from '../utils/answerNormalizer';

interface TranscriptTurn {
  id: string;
  speaker: string;
  voice: string;
  text: string;
  startMs: number;
  endMs: number;
  evidenceFor: number[];
}

interface ManifestData {
  audioKey: string;
  totalDurationMs: number;
  turns: TranscriptTurn[];
}

const MANIFEST = rawManifest as ManifestData;

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function ListeningPlayer() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioUrl = resolveAudioUrl(MANIFEST.audioKey);

  const [answers, setAnswers] = usePersistentState<Record<number, string>>('mc:l1:answers', {});
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(MANIFEST.totalDurationMs / 1000);
  const [speed, setSpeed] = useState(1);
  const [showTranscript, setShowTranscript] = useState(true);
  const [guidedMode, setGuidedMode] = useState(true);
  const [activeQ, setActiveQ] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [audioErr, setAudioErr] = useState<string | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (el) el.playbackRate = speed;
  }, [speed]);

  const activeTurnId = useMemo(() => {
    const ms = currentTime * 1000;
    return MANIFEST.turns.find((t) => ms >= t.startMs && ms < t.endMs)?.id ?? null;
  }, [currentTime]);

  const evidenceTurnId = useMemo(() => {
    if (!guidedMode && !submitted) return null;
    return ORIGINAL_LISTENING_QUESTIONS.find((q) => q.number === activeQ)?.evidenceTurnId ?? null;
  }, [guidedMode, submitted, activeQ]);

  const gradeReport = useMemo(() => {
    if (!submitted) return null;
    const items = ORIGINAL_LISTENING_QUESTIONS.map((q) => ({
      question: q,
      result: gradeAnswer(answers[q.number] ?? '', q.rule),
    }));
    return {
      items,
      correct: items.filter((i) => i.result.isCorrect).length,
      total: items.length,
    };
  }, [submitted, answers]);

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      setAudioErr(null);
      el.play().catch((err) => setAudioErr(String(err?.message ?? 'Tap play again to start audio.')));
    }
  }

  function seekToSec(sec: number) {
    const el = audioRef.current;
    const target = Math.max(0, Math.min(duration || MANIFEST.totalDurationMs / 1000, sec));
    if (el) {
      el.currentTime = target;
      setCurrentTime(target);
    }
  }

  function jumpToTurn(turnId: string, qNum?: number) {
    if (qNum) setActiveQ(qNum);
    const turn = MANIFEST.turns.find((t) => t.id === turnId);
    if (!turn) return;
    setShowTranscript(true);
    seekToSec(turn.startMs / 1000);
    const el = audioRef.current;
    if (el && !playing) {
      el.play().catch(() => {});
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime((e.target as HTMLAudioElement).currentTime)}
        onLoadedMetadata={(e) => {
          const d = (e.target as HTMLAudioElement).duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onError={() => setAudioErr(`Could not load audio from ${audioUrl}`)}
      />

      {/* Audio Bar */}
      <section
        className="rounded-2xl border p-4 sm:p-5"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ backgroundColor: 'var(--mc-listening-soft)', color: 'var(--mc-listening)' }}
            >
              <Headphones className="h-4 w-4" />
            </span>
            <div>
              <h1 className="font-display text-sm font-extrabold sm:text-base">
                PART 1 · Harbour Marine Centre Volunteer Enquiry
              </h1>
              <p className="text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                100% original multi-accent demo audio (`en-GB` + `en-IN`) · Source: <code>{audioUrl}</code>
              </p>
            </div>
          </div>

          <button
            type="button"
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
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? 'Pause audio' : 'Play audio'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition hover:opacity-90"
            style={{ backgroundColor: 'var(--mc-listening)' }}
          >
            {playing ? <Pause className="h-4.5 w-4.5" /> : <Play className="h-4.5 w-4.5 translate-x-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => seekToSec(currentTime - 10)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-bold"
            style={{ borderColor: 'var(--mc-border)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            -10s
          </button>
          <button
            type="button"
            onClick={() => seekToSec(currentTime + 10)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-bold"
            style={{ borderColor: 'var(--mc-border)' }}
          >
            +10s
            <RotateCw className="h-3.5 w-3.5" />
          </button>

          <div className="flex min-w-[160px] flex-1 items-center gap-2">
            <span className="font-mono text-xs tabular-nums" style={{ color: 'var(--mc-muted)' }}>
              {fmtSec(currentTime)}
            </span>
            <input
              type="range"
              aria-label="Audio progress"
              min={0}
              max={duration || 1}
              step={0.1}
              value={Math.min(currentTime, duration || 1)}
              onChange={(e) => seekToSec(Number(e.target.value))}
              className="flex-1"
            />
            <span className="font-mono text-xs tabular-nums" style={{ color: 'var(--mc-muted)' }}>
              {fmtSec(duration)}
            </span>
          </div>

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
        </div>

        {audioErr && (
          <p className="mt-2 rounded-lg bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600">
            {audioErr}
          </p>
        )}
      </section>

      {/* Main Split Grid */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {/* Transcript with Click-to-Seek */}
        <section
          className="rounded-2xl border p-4 sm:p-5"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <h2 className="text-sm font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-listening)' }}>
              Synced Audioscript (Click any line to seek)
            </h2>
            {showTranscript ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showTranscript && (
            <div className="mt-4 max-h-[520px] space-y-2.5 overflow-y-auto pr-1">
              {MANIFEST.turns.map((turn) => {
                const isLive = activeTurnId === turn.id;
                const isEvidence = evidenceTurnId === turn.id;
                return (
                  <button
                    key={turn.id}
                    type="button"
                    onClick={() => jumpToTurn(turn.id)}
                    className="block w-full rounded-xl border p-3 text-left text-sm transition"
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
                        {turn.speaker}{' '}
                        {turn.evidenceFor.length > 0 && guidedMode && (
                          <span className="ml-1 rounded px-1.5 py-0.5 text-white" style={{ backgroundColor: 'var(--mc-reading)' }}>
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
          )}
        </section>

        {/* Questions */}
        <section
          className="rounded-2xl border p-4 sm:p-5"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
                Questions 1–6 · Form &amp; Note Completion
              </h2>
              <p className="text-xs" style={{ color: 'var(--mc-muted)' }}>
                Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.
              </p>
            </div>
            {gradeReport && (
              <span
                className="rounded-full px-3 py-1 text-xs font-extrabold"
                style={{ backgroundColor: 'var(--mc-reading-soft)', color: 'var(--mc-reading)' }}
              >
                {gradeReport.correct} / {gradeReport.total}
              </span>
            )}
          </div>

          <div className="mt-4 space-y-3">
            {ORIGINAL_LISTENING_QUESTIONS.map((q) => {
              const graded = gradeReport?.items.find((i) => i.question.number === q.number)?.result;
              const active = activeQ === q.number;
              return (
                <div
                  key={q.number}
                  onClick={() => setActiveQ(q.number)}
                  className="rounded-xl border p-3.5 transition"
                  style={{
                    backgroundColor: 'var(--mc-bg)',
                    borderColor: graded
                      ? graded.isCorrect
                        ? '#16a34a'
                        : '#dc2626'
                      : active
                        ? 'var(--mc-listening)'
                        : 'var(--mc-border)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium">
                      <span
                        className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold"
                        style={{
                          backgroundColor: active ? 'var(--mc-listening)' : 'var(--mc-surface-muted)',
                          color: active ? '#fff' : 'var(--mc-text)',
                        }}
                      >
                        {q.number}
                      </span>
                      {q.prompt} {q.suffix && <span style={{ color: 'var(--mc-muted)' }}>{q.suffix}</span>}
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        jumpToTurn(q.evidenceTurnId, q.number);
                      }}
                      className="shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold"
                      style={{ backgroundColor: 'var(--mc-listening-soft)', color: 'var(--mc-listening)' }}
                    >
                      Play Clue
                    </button>
                  </div>

                  <input
                    type="text"
                    spellCheck={false}
                    disabled={submitted}
                    placeholder={q.placeholder}
                    value={answers[q.number] ?? ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.number]: e.target.value }))}
                    className="mt-2.5 w-full rounded-lg border px-3 py-2 text-sm"
                    style={{
                      borderColor: 'var(--mc-border)',
                      backgroundColor: 'var(--mc-surface)',
                      color: 'var(--mc-text)',
                    }}
                  />

                  {graded && (
                    <div className="mt-2.5 flex items-start gap-2 rounded-lg p-2 text-xs" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                      {graded.isCorrect ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      )}
                      <div>
                        <p className="font-bold">
                          {graded.isCorrect ? 'Correct!' : `Accepted: ${q.rule.accepted.join(' | ')}`}
                        </p>
                        <p style={{ color: 'var(--mc-muted)' }}>{q.explanation}</p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSubmitted(true)}
              className="rounded-xl px-5 py-2 text-sm font-bold text-white"
              style={{ backgroundColor: 'var(--mc-listening)' }}
            >
              Check Answers
            </button>
            <button
              type="button"
              onClick={() => {
                setAnswers({});
                setSubmitted(false);
              }}
              className="rounded-xl border px-4 py-2 text-sm font-semibold"
              style={{ borderColor: 'var(--mc-border)' }}
            >
              Reset
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
