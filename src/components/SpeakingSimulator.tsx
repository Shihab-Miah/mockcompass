import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { resolveAudioUrl } from '../config/buildMeta';
import { usePersistentState } from '../hooks/usePersistentState';
import type { NormalizedSpeakingPart, PracticeMode } from '../types/ielts';
import { evaluateSpeakingWithAi } from '../utils/aiClient';
import {
  computeSpeakingMetrics,
  type SpeakingEvaluationResult,
  type SuggestedVocabItem,
} from '../utils/aiParser';
import type { AttemptRecord } from '../utils/historyStore';
import { playSoftCue } from '../utils/soundCue';
import { clearSpeakingCacheKeys } from '../utils/testCache';
import { AiExaminerDrawer } from './AiExaminerDrawer';
import { ClearAnswersMenu } from './ClearAnswersMenu';

interface SpeakingSimulatorProps {
  parts: NormalizedSpeakingPart[];
  initialPart?: 1 | 2 | 3;
  mode: PracticeMode;
  soundEnabled: boolean;
  starredWords: Set<string>;
  onStarVocab: (item: SuggestedVocabItem, sourceLabel: string) => void;
  onRecordAttempt: (attempt: AttemptRecord) => void;
  onClearHistory?: () => void;
  onSessionUpdate?: (part: number, count: number, total: number) => void;
  onPartVisit?: (part: number) => void;
}

type CueStage = 'idle' | 'prep' | 'speak' | 'done';

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
}

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function SpeakingSimulator({
  parts,
  testId,
  initialPart,
  mode,
  soundEnabled,
  starredWords,
  onStarVocab,
  onRecordAttempt,
  onClearHistory,
  onSessionUpdate,
  onPartVisit,
}: SpeakingSimulatorProps & { testId?: string }) {
  const safeTestId = testId ?? 'demo';
  const [activePartNum, setActivePartNum] = useState<1 | 2 | 3>(initialPart ?? 1);
  const [notes, setNotes] = usePersistentState<Record<string, string>>(`mc:v2:${safeTestId}:s-notes`, {});
  const [transcript, setTranscript] = usePersistentState<string>(`mc:v2:${safeTestId}:s-transcript`, '');
  const [customFollowUp, setCustomFollowUp] = useState<string | null>(null);

  // Cue Card timer (1m prep -> 2m speak)
  const [cueStage, setCueStage] = useState<CueStage>('idle');
  const [cueSecLeft, setCueSecLeft] = useState(60);

  // Examiner prompt audio
  const promptAudioRef = useRef<HTMLAudioElement>(null);
  const [playingAudioUrl, setPlayingAudioUrl] = useState<string | null>(null);
  const [audioErr, setAudioErr] = useState<string | null>(null);

  // Mic + AudioContext RMS pulse + Web Speech API STT
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const sttRef = useRef<BrowserSpeechRecognition | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [micLevel, setMicLevel] = useState(0); // 0..1
  const [sttActive, setSttActive] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  // AI Examiner Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<{ code: string; message: string } | null>(null);
  const [aiResult, setAiResult] = useState<SpeakingEvaluationResult | null>(null);

  useEffect(() => {
    setActivePartNum(initialPart ?? 1);
    setAiResult(null);
    setAiError(null);
    setCustomFollowUp(null);
  }, [testId, initialPart]);

  useEffect(() => {
    onPartVisit?.(activePartNum);
  }, [activePartNum, onPartVisit]);

  const part = parts.find((p) => p.partNumber === activePartNum) ?? parts[0];
  const liveMetrics = useMemo(
    () => computeSpeakingMetrics(transcript, Math.max(recordSec || 45, 10)),
    [transcript, recordSec]
  );

  useEffect(() => {
    const totalPrompts = parts.reduce(
      (sum, p) => sum + p.topics.reduce((ts, t) => ts + (t.isCueCard ? 1 : t.items.length), 0),
      0
    );
    const noted = Object.values(notes).filter((v) => v.trim().length > 0).length;
    onSessionUpdate?.(activePartNum, Math.min(noted, totalPrompts), totalPrompts);
  }, [activePartNum, notes, parts, onSessionUpdate]);

  useEffect(() => {
    if (cueStage !== 'prep' && cueStage !== 'speak') return;
    const id = window.setInterval(() => {
      setCueSecLeft((s) => {
        if (s > 1) return s - 1;
        if (cueStage === 'prep') {
          playSoftCue('tick', soundEnabled);
          setCueStage('speak');
          return 120;
        }
        playSoftCue('timer-end', soundEnabled);
        setCueStage('done');
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [cueStage, soundEnabled]);

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => setRecordSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  useEffect(() => {
    return () => {
      promptAudioRef.current?.pause();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      sttRef.current?.stop();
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
      setMicError('Microphone recording is unavailable in this browser. Type or paste your answer in the transcript box below for AI evaluation.');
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

      // Live RMS audio level meter
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ac = new AudioCtx();
        const src = ac.createMediaStreamSource(stream);
        const analyser = ac.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        const pump = () => {
          analyser.getByteFrequencyData(buf);
          const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
          setMicLevel(Math.min(1, avg / 90));
          rafRef.current = requestAnimationFrame(pump);
        };
        pump();
      }

      // Optional Web Speech API live transcription
      const SpeechCtor =
        (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition; webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
          .SpeechRecognition ??
        (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition }).webkitSpeechRecognition;

      if (SpeechCtor) {
        try {
          const sr = new SpeechCtor();
          sr.lang = 'en-GB';
          sr.continuous = true;
          sr.interimResults = true;
          const base = transcript.trim();
          sr.onresult = (ev) => {
            let finalText = '';
            let interimText = '';
            for (let i = 0; i < ev.results.length; i++) {
              const r = ev.results[i];
              if (r.isFinal) finalText += `${r[0].transcript} `;
              else interimText += `${r[0].transcript} `;
            }
            const combined = `${base ? base + ' ' : ''}${finalText}${interimText}`.replace(/\s+/g, ' ').trim();
            setTranscript(combined);
          };
          sr.onerror = () => setSttActive(false);
          sr.start();
          sttRef.current = sr;
          setSttActive(true);
        } catch {
          setSttActive(false);
        }
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(URL.createObjectURL(blob));
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        setMicLevel(0);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };

      setRecordSec(0);
      recorder.start();
      setRecording(true);
    } catch {
      setMicError('Microphone permission denied or unavailable. You can still type or paste your spoken answer below for instant AI coaching.');
    }
  }

  function stopRecording() {
    sttRef.current?.stop();
    setSttActive(false);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  }

  async function runSpeakingAiEvaluation() {
    if (liveMetrics.wordCount < 8) {
      setAiError({ code: 'TOO_SHORT', message: 'Record or type at least 8 words of your spoken answer before evaluating.' });
      setDrawerOpen(true);
      return;
    }
    setDrawerOpen(true);
    setAiLoading(true);
    setAiError(null);
    setAiResult(null);

    const activeTopic = customFollowUp
      ? 'Examiner Follow-Up'
      : part.topics[0]?.title ?? `Speaking Part ${part.partNumber}`;
    const prompts = customFollowUp
      ? [customFollowUp]
      : part.topics.flatMap((t) => t.items).slice(0, 6);

    const res = await evaluateSpeakingWithAi({
      part: activePartNum,
      topic: activeTopic,
      prompts,
      transcript,
      durationSeconds: recordSec || Math.max(15, Math.round((liveMetrics.wordCount / 120) * 60)),
      wordCount: liveMetrics.wordCount,
    });

    setAiLoading(false);
    if (!res.ok) {
      setAiError({ code: res.code, message: res.message });
      return;
    }
    setAiResult(res.result);
    playSoftCue('submit', soundEnabled);
    onRecordAttempt({
      id: `att-s-${Date.now()}`,
      skill: 'speaking',
      title: `Part ${activePartNum} · ${activeTopic}`,
      mode,
      timestamp: Date.now(),
      band: res.result.overall_band,
      durationSec: recordSec || 45,
      aiSummary: res.result,
    });
  }

  function clearCurrentSpeakingPart() {
    if (activePartNum === 2) {
      setNotes((prev) => {
        const next = { ...prev };
        delete next[String(activePartNum)];
        for (const k of Object.keys(next)) {
          if (k.startsWith('p2-') || k.includes('cue')) delete next[k];
        }
        return next;
      });
    }
    setTranscript('');
    setRecordedUrl(null);
    setRecordSec(0);
    setCueStage('idle');
    setCueSecLeft(60);
    setAiResult(null);
    setAiError(null);
    setCustomFollowUp(null);
  }

  function clearAllSpeaking(removeHistory = false) {
    setNotes({});
    setTranscript('');
    setRecordedUrl(null);
    setRecordSec(0);
    setCueStage('idle');
    setCueSecLeft(60);
    setAiResult(null);
    setAiError(null);
    setDrawerOpen(false);
    setCustomFollowUp(null);
    clearSpeakingCacheKeys(safeTestId);
    if (removeHistory) onClearHistory?.();
  }

  const steps: Array<{ num: 1 | 2 | 3; label: string }> = [
    { num: 1, label: 'Part 1 · Warm-Up' },
    { num: 2, label: 'Part 2 · 1m Prep / 2m Speak' },
    { num: 3, label: 'Part 3 · Discussion' },
  ];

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

      {/* Examiner Stepper Header */}
      <div className="mc-card mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Speaking parts">
          {steps.map((s) => {
            const active = s.num === activePartNum;
            return (
              <button
                key={s.num}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setActivePartNum(s.num);
                  setCustomFollowUp(null);
                }}
                className="rounded-lg border px-3 py-1.5 text-xs font-bold transition"
                style={{
                  borderColor: active ? 'var(--mc-speaking)' : 'var(--mc-border)',
                  backgroundColor: active ? 'var(--mc-speaking-soft)' : 'transparent',
                  color: active ? 'var(--mc-speaking)' : 'var(--mc-muted)',
                }}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <ClearAnswersMenu
            skillLabel="Speaking"
            partLabel={`Part ${activePartNum}`}
            hasPartData={Boolean(transcript.trim()) || Boolean(recordedUrl) || Object.keys(notes).length > 0 || Boolean(aiResult)}
            hasAllData={Boolean(transcript.trim()) || Boolean(recordedUrl) || Object.keys(notes).length > 0 || Boolean(aiResult)}
            onClearPart={clearCurrentSpeakingPart}
            onClearAll={(rmHist) => clearAllSpeaking(rmHist)}
          />
          <span
            className="font-mono-num rounded-full px-3 py-1 text-[11px] font-bold uppercase"
            style={{ backgroundColor: 'var(--mc-speaking-soft)', color: 'var(--mc-speaking)' }}
          >
            {mode === 'exam' ? 'Exam Mode' : 'Practice Mode'}
          </span>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Left: Topic Prompts + Editable Transcript */}
        <div className="space-y-4 lg:col-span-2">
          <div className="mc-card mc-enter rounded-2xl p-5">
            <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
              Speaking Part {part.partNumber} · {part.title}
            </p>
            <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--mc-muted)' }}>
              {part.instruction}
            </p>

            {customFollowUp && (
              <div
                className="mt-3 flex items-center justify-between gap-2 rounded-xl border p-3.5 text-sm font-semibold"
                style={{ borderColor: 'var(--mc-brass)', backgroundColor: 'var(--mc-brass-soft)' }}
              >
                <span>Follow-Up: {customFollowUp}</span>
                <button type="button" onClick={() => setCustomFollowUp(null)} className="text-xs underline">
                  Clear
                </button>
              </div>
            )}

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
                  <h2 className="font-display text-lg font-bold">
                    {topic.isCueCard ? `Cue Card: ${topic.title}` : topic.title}
                  </h2>

                  {topic.isCueCard && topic.items.length > 0 && (
                    <p className="mt-1 text-xs font-bold uppercase" style={{ color: 'var(--mc-muted)' }}>
                      You should say:
                    </p>
                  )}

                  <ul className="mt-2.5 space-y-2">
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
                          {/* Gracefully omit audio player for blank Part 2 entries */}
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
                        Quick Idea Notes
                      </label>
                      <textarea
                        id={`sp-note-${part.partNumber}-${tIdx}`}
                        rows={2}
                        value={notes[`p${part.partNumber}-t${tIdx}`] ?? ''}
                        onChange={(e) => setNotes((prev) => ({ ...prev, [`p${part.partNumber}-t${tIdx}`]: e.target.value }))}
                        placeholder="Jot 3 key points, linkers, and Band 7+ expressions…"
                        className="w-full resize-y rounded-lg border p-2.5 text-xs"
                        style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Live Transcript + Editable Fallback for AI Coaching */}
          <div className="mc-card rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
                  Spoken Transcript {sttActive && <span className="ml-1 text-emerald-600">● Live STT</span>}
                </h3>
                <p className="mt-0.5 text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                  Pronunciation is estimated from speech cues &amp; transcript — raw audio accent grading is approximate.
                </p>
              </div>
              <button
                type="button"
                onClick={runSpeakingAiEvaluation}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                style={{ backgroundColor: 'var(--mc-brand)' }}
              >
                <Sparkles className="h-3.5 w-3.5" style={{ color: '#f0ad42' }} />
                {aiLoading ? 'Analyzing…' : 'Evaluate Speaking'}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2 font-mono-num text-[11px] font-bold">
              <span className="rounded-md px-2 py-0.5" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                {liveMetrics.wordCount} words
              </span>
              <span className="rounded-md px-2 py-0.5" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                ~{liveMetrics.wordsPerMinute} WPM
              </span>
              <span className="rounded-md px-2 py-0.5" style={{ backgroundColor: liveMetrics.fillerWordCount > 3 ? 'var(--mc-writing-soft)' : 'var(--mc-surface-muted)', color: liveMetrics.fillerWordCount > 3 ? 'var(--mc-writing)' : 'var(--mc-text)' }}>
                {liveMetrics.fillerWordCount} filler(s)
              </span>
              <span className="rounded-md px-2 py-0.5" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                Repeat {(liveMetrics.repeatedWordRate * 100).toFixed(0)}%
              </span>
            </div>

            <textarea
              aria-label="Editable speaking transcript"
              rows={5}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Live speech-to-text appears here while recording — or type/paste your answer manually if Web Speech is unsupported."
              className="mt-3 w-full resize-y rounded-xl border p-3.5 text-sm leading-relaxed"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
            />

            {aiResult && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="font-mono-num mt-2 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold"
                style={{ borderColor: 'var(--mc-brass)', backgroundColor: 'var(--mc-brass-soft)', color: 'var(--mc-brass)' }}
              >
                <Sparkles className="h-3 w-3" />
                View Last Report: Band {aiResult.overall_band.toFixed(1)}
              </button>
            )}
          </div>
        </div>

        {/* Right: Cue-Card Timer + Pulsing Mic Recorder */}
        <aside className="space-y-4">
          {part.partNumber === 2 && (
            <div className="mc-card rounded-2xl p-5" style={{ borderColor: 'var(--mc-speaking)' }}>
              <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                Part 2 Cue-Card Timer
              </p>
              <p className="mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
                1:00 prep → automatic transition into 2:00 speaking turn.
              </p>

              <div className="mt-4 rounded-xl p-4 text-center" style={{ backgroundColor: 'var(--mc-speaking-soft)' }}>
                <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                  {cueStage === 'idle' && 'Ready'}
                  {cueStage === 'prep' && 'Preparation Time'}
                  {cueStage === 'speak' && 'Speaking Time'}
                  {cueStage === 'done' && 'Time Complete'}
                </p>
                <p className="font-mono-num mt-1 flex items-center justify-center gap-1.5 text-4xl font-bold">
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

          {/* Voice Recorder with live RMS pulse */}
          <div className="mc-card rounded-2xl p-5">
            <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
              Voice Recorder &amp; Mic Level
            </p>
            <p className="mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
              Audio stays local in your browser; only transcript text + timing metrics are sent on AI evaluation.
            </p>

            <div className="my-4 flex items-center justify-center">
              <div
                className="flex h-16 w-16 items-center justify-center rounded-full border-2 transition-transform duration-100"
                style={{
                  borderColor: recording ? 'var(--mc-speaking)' : 'var(--mc-border)',
                  backgroundColor: recording ? 'var(--mc-speaking-soft)' : 'var(--mc-surface-muted)',
                  transform: `scale(${recording ? 1 + micLevel * 0.28 : 1})`,
                }}
              >
                <Mic className="h-6 w-6" style={{ color: recording ? 'var(--mc-speaking)' : 'var(--mc-muted)' }} />
              </div>
            </div>

            {!recording ? (
              <button
                type="button"
                onClick={startRecording}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white"
                style={{ backgroundColor: 'var(--mc-speaking)' }}
              >
                <Mic className="h-4 w-4" />
                {recordedUrl ? 'Record Again' : 'Start Recording'}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                className="font-mono-num inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white"
              >
                <Square className="h-4 w-4" />
                Stop ({fmtSec(recordSec)})
              </button>
            )}

            {micError && (
              <p className="mt-3 rounded-lg bg-amber-500/15 p-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
                {micError}
              </p>
            )}

            {recordedUrl && !recording && (
              <div className="mt-4 space-y-2">
                <p className="font-mono-num text-xs font-bold" style={{ color: 'var(--mc-reading)' }}>
                  Playback ({fmtSec(recordSec)})
                </p>
                <audio controls src={recordedUrl} className="w-full" />
              </div>
            )}
          </div>
        </aside>
      </div>

      <AiExaminerDrawer
        open={drawerOpen}
        loading={aiLoading}
        error={aiError}
        result={aiResult}
        sourceLabel={`Speaking Part ${activePartNum}`}
        starredWords={starredWords}
        onClose={() => setDrawerOpen(false)}
        onRetry={runSpeakingAiEvaluation}
        onStarVocab={onStarVocab}
        onPracticeFollowUp={(fq) => {
          setDrawerOpen(false);
          setActivePartNum(3);
          setCustomFollowUp(fq);
          setTranscript('');
        }}
      />
    </div>
  );
}
