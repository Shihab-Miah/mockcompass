import { useEffect, useRef, useState } from 'react';
import { Clock, Mic, Pause, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import { resolveAudioUrl } from '../config/buildMeta';
import { usePersistentState } from '../hooks/usePersistentState';
import type { NormalizedSpeakingPart, PracticeMode } from '../types/ielts';

interface SpeakingSimulatorProps {
  parts: NormalizedSpeakingPart[];
  mode: PracticeMode;
  onSessionUpdate?: (part: number, count: number, total: number) => void;
}

type CueStage = 'idle' | 'prep' | 'speak' | 'done';

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function SpeakingSimulator({ parts, mode, onSessionUpdate }: SpeakingSimulatorProps) {
  const [activePartNum, setActivePartNum] = useState<1 | 2 | 3>(1);
  const [notes, setNotes] = usePersistentState<Record<string, string>>('mc:v2:speaking-notes', {});

  // Part 2 Cue Card timer (1 min prep -> 2 min speak)
  const [cueStage, setCueStage] = useState<CueStage>('idle');
  const [cueSecLeft, setCueSecLeft] = useState(60);

  // Examiner prompt audio state
  const promptAudioRef = useRef<HTMLAudioElement>(null);
  const [playingAudioUrl, setPlayingAudioUrl] = useState<string | null>(null);
  const [audioErr, setAudioErr] = useState<string | null>(null);

  // Microphone recording state
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const part = parts.find((p) => p.partNumber === activePartNum) ?? parts[0];

  useEffect(() => {
    const totalPrompts = parts.reduce(
      (sum, p) => sum + p.topics.reduce((ts, t) => ts + (t.isCueCard ? 1 : t.items.length), 0),
      0
    );
    const noted = Object.values(notes).filter((v) => v.trim().length > 0).length;
    onSessionUpdate?.(activePartNum, Math.min(noted, totalPrompts), totalPrompts);
  }, [activePartNum, notes, parts, onSessionUpdate]);

  // Cue card countdown state machine
  useEffect(() => {
    if (cueStage !== 'prep' && cueStage !== 'speak') return;
    const id = window.setInterval(() => {
      setCueSecLeft((s) => {
        if (s > 1) return s - 1;
        if (cueStage === 'prep') {
          setCueStage('speak');
          return 120;
        }
        setCueStage('done');
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [cueStage]);

  // Recording elapsed clock
  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => setRecordSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  // Clean up audio & mic streams on unmount or part change
  useEffect(() => {
    return () => {
      promptAudioRef.current?.pause();
      recorderRef.current?.stop();
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  useEffect(() => {
    promptAudioRef.current?.pause();
    setPlayingAudioUrl(null);
    setAudioErr(null);
  }, [activePartNum]);

  function toggleExaminerAudio(rawUrl: string) {
    const url = resolveAudioUrl(rawUrl);
    if (!url) return;
    const el = promptAudioRef.current;
    if (!el) return;

    if (playingAudioUrl === url && !el.paused) {
      el.pause();
      setPlayingAudioUrl(null);
      return;
    }
    setAudioErr(null);
    el.src = url;
    el.play()
      .then(() => setPlayingAudioUrl(url))
      .catch(() => setAudioErr('Could not play examiner prompt audio.'));
  }

  async function startRecording() {
    setMicError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Audio recording is not supported in this browser. You can still practice aloud with the timers and notes.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };

      setRecordSec(0);
      recorder.start();
      setRecording(true);
    } catch {
      setMicError('Microphone permission was denied or unavailable. Check browser permissions or practice aloud with the timer.');
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <audio
        ref={promptAudioRef}
        onEnded={() => setPlayingAudioUrl(null)}
        onError={() => {
          setPlayingAudioUrl(null);
          setAudioErr('Examiner audio could not be loaded.');
        }}
      />

      {/* Part Tabs */}
      <div
        className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Speaking parts">
          {parts.map((p) => {
            const active = p.partNumber === activePartNum;
            return (
              <button
                key={p.partNumber}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActivePartNum(p.partNumber)}
                className="rounded-lg border px-3.5 py-1.5 text-xs font-bold transition sm:text-sm"
                style={{
                  borderColor: active ? 'var(--mc-speaking)' : 'var(--mc-border)',
                  backgroundColor: active ? 'var(--mc-speaking-soft)' : 'transparent',
                  color: active ? 'var(--mc-speaking)' : 'var(--mc-muted)',
                }}
              >
                Part {p.partNumber}
              </button>
            );
          })}
        </div>

        <span
          className="rounded-full px-3 py-1 text-[11px] font-bold uppercase"
          style={{ backgroundColor: 'var(--mc-speaking-soft)', color: 'var(--mc-speaking)' }}
        >
          {mode === 'exam' ? 'Exam Mode · Notes Minimized' : 'Practice Mode · Prep Notes Enabled'}
        </span>
      </div>

      {/* Main Content */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div
            className="rounded-2xl border p-5"
            style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
          >
            <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
              Speaking Part {part.partNumber} · {part.title}
            </p>
            <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--mc-muted)' }}>
              {part.instruction}
            </p>

            {audioErr && (
              <p className="mt-3 rounded-lg bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600">
                {audioErr}
              </p>
            )}

            <div className="mt-4 space-y-4">
              {part.topics.map((topic, tIdx) => (
                <div
                  key={tIdx}
                  className="rounded-xl border p-4"
                  style={{ backgroundColor: 'var(--mc-bg)', borderColor: 'var(--mc-border)' }}
                >
                  <h2 className="font-display text-base font-extrabold">
                    {topic.isCueCard ? `Cue Card: ${topic.title}` : topic.title}
                  </h2>

                  {topic.isCueCard && (
                    <p className="mt-1 text-xs font-bold uppercase" style={{ color: 'var(--mc-muted)' }}>
                      You should say:
                    </p>
                  )}

                  <ul className="mt-2.5 space-y-2.5">
                    {topic.items.map((line, iIdx) => {
                      const rawAudio = (topic.audioKeys[iIdx] ?? '').trim();
                      const hasAudio = Boolean(rawAudio);
                      const isPlaying = hasAudio && playingAudioUrl === resolveAudioUrl(rawAudio);
                      return (
                        <li
                          key={iIdx}
                          className="flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
                          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
                        >
                          <span className="leading-relaxed">
                            {topic.isCueCard ? `• ${line}` : `${iIdx + 1}. ${line}`}
                          </span>
                          {/* Gracefully omit audio button when audio key is blank (e.g. Part 2 cue cards!) */}
                          {hasAudio && (
                            <button
                              type="button"
                              onClick={() => toggleExaminerAudio(rawAudio)}
                              aria-label={isPlaying ? 'Pause examiner audio' : 'Play examiner audio'}
                              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold text-white"
                              style={{ backgroundColor: 'var(--mc-speaking)' }}
                            >
                              {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                              <Volume2 className="h-3 w-3" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  {mode === 'practice' && (
                    <div className="mt-3">
                      <label className="mb-1 block text-[11px] font-bold" htmlFor={`sp-note-${part.partNumber}-${tIdx}`}>
                        Outline / Key Vocabulary Notes
                      </label>
                      <textarea
                        id={`sp-note-${part.partNumber}-${tIdx}`}
                        rows={2}
                        value={notes[`p${part.partNumber}-t${tIdx}`] ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [`p${part.partNumber}-t${tIdx}`]: e.target.value }))
                        }
                        placeholder="Jot down 3 bullet points, linkers, and Band 7+ collocations…"
                        className="w-full resize-y rounded-lg border p-2.5 text-xs"
                        style={{
                          borderColor: 'var(--mc-border)',
                          backgroundColor: 'var(--mc-surface)',
                          color: 'var(--mc-text)',
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Cue Card Timer + Mic Recorder */}
        <aside className="space-y-4">
          {part.partNumber === 2 && (
            <div
              className="rounded-2xl border p-5"
              style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-speaking)' }}
            >
              <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                Part 2 Cue-Card Timer
              </p>
              <p className="mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
                1-minute preparation → automatic transition into 2-minute speaking turn.
              </p>

              <div className="mt-4 rounded-xl p-4 text-center" style={{ backgroundColor: 'var(--mc-speaking-soft)' }}>
                <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                  {cueStage === 'idle' && 'Ready'}
                  {cueStage === 'prep' && 'Preparation Time'}
                  {cueStage === 'speak' && 'Speaking Time'}
                  {cueStage === 'done' && 'Time Complete!'}
                </p>
                <p className="font-display mt-1 flex items-center justify-center gap-1.5 text-4xl font-extrabold tabular-nums">
                  <Clock className="h-6 w-6" style={{ color: 'var(--mc-speaking)' }} />
                  {fmtSec(cueSecLeft)}
                </p>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCueStage('prep');
                    setCueSecLeft(60);
                  }}
                  className="flex-1 rounded-xl px-3 py-2 text-xs font-bold text-white"
                  style={{ backgroundColor: 'var(--mc-speaking)' }}
                >
                  Start 1m Prep
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCueStage('speak');
                    setCueSecLeft(120);
                  }}
                  className="rounded-xl border px-3 py-2 text-xs font-bold"
                  style={{ borderColor: 'var(--mc-border)' }}
                >
                  2m Speak
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCueStage('idle');
                    setCueSecLeft(60);
                  }}
                  aria-label="Reset cue card timer"
                  className="rounded-xl border p-2"
                  style={{ borderColor: 'var(--mc-border)' }}
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Voice Recorder Card */}
          <div
            className="rounded-2xl border p-5"
            style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
          >
            <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
              Practice Voice Recorder
            </p>
            <p className="mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
              Records locally in your browser via <code>MediaRecorder</code> — zero audio leaves your device.
            </p>

            <div className="mt-4 flex items-center gap-3">
              {!recording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white"
                  style={{ backgroundColor: 'var(--mc-speaking)' }}
                >
                  <Mic className="h-4 w-4" />
                  {recordedUrl ? 'Record Again' : 'Start Recording'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white"
                >
                  <Square className="h-4 w-4" />
                  Stop ({fmtSec(recordSec)})
                </button>
              )}
            </div>

            {micError && (
              <p className="mt-3 rounded-lg bg-amber-500/15 p-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
                {micError}
              </p>
            )}

            {recordedUrl && !recording && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-bold" style={{ color: 'var(--mc-reading)' }}>
                  Play Back Your Answer ({fmtSec(recordSec)})
                </p>
                <audio controls src={recordedUrl} className="w-full" />
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
