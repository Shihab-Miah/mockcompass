import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Clock,
  GripVertical,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  X,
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
import { Mascot } from './Mascot';

interface SpeakingSimulatorProps {
  parts: NormalizedSpeakingPart[];
  testId?: string;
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
type SttLang = 'en-GB' | 'en-IN' | 'en-US' | 'en-AU';

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeakingSlot {
  key: string;
  topicIdx: number;
  itemIdx: number;
  topicTitle: string;
  prompt: string;
  audioUrl: string;
}

const STT_LANG_OPTIONS: Array<{ code: SttLang; label: string }> = [
  { code: 'en-GB', label: 'UK' },
  { code: 'en-IN', label: 'IN' },
  { code: 'en-US', label: 'US' },
  { code: 'en-AU', label: 'AU' },
];

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Avoids double-resolving URLs that contentAdapter already normalized to https:// or /audio/... */
function toPlayableAudioUrl(raw: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) return trimmed;
  return resolveAudioUrl(trimmed);
}

/** Separates raw inline examiner hints like "[Why/Why not?]" into crisp pill badges. */
function splitPromptHints(line: string): { main: string; hints: string[] } {
  const hints: string[] = [];
  const main = line
    .replace(/\s*\[([^\]]+)\]/g, (_m, inner: string) => {
      const cleaned = inner.trim();
      if (cleaned) hints.push(cleaned);
      return '';
    })
    .replace(/\s+/g, ' ')
    .trim();
  return { main: main || line, hints };
}

function makePartSlots(part: NormalizedSpeakingPart | undefined): SpeakingSlot[] {
  if (!part || part.partNumber === 2) return [];
  const out: SpeakingSlot[] = [];
  part.topics.forEach((topic, tIdx) => {
    topic.items.forEach((item, iIdx) => {
      out.push({
        key: `p${part.partNumber}-t${tIdx}-q${iIdx}`,
        topicIdx: tIdx,
        itemIdx: iIdx,
        topicTitle: topic.title,
        prompt: item,
        audioUrl: toPlayableAudioUrl(topic.audioKeys[iIdx] ?? ''),
      });
    });
  });
  return out;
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
}: SpeakingSimulatorProps) {
  const safeTestId = testId ?? 'demo';
  const [activePartNum, setActivePartNum] = useState<1 | 2 | 3>(initialPart ?? 1);
  const [activeQKey, setActiveQKey] = useState<string>('');
  const [notes, setNotes] = usePersistentState<Record<string, string>>(`mc:v2:${safeTestId}:s-notes`, {});
  const [transcripts, setTranscripts] = usePersistentState<Record<string, string>>(`mc:v2:${safeTestId}:s-transcripts`, {});
  const [durations, setDurations] = usePersistentState<Record<string, number>>(`mc:v2:${safeTestId}:s-durations`, {});
  const [playedMap, setPlayedMap] = usePersistentState<Record<string, boolean>>(`mc:v2:${safeTestId}:s-played`, {});
  const [aiResults, setAiResults] = usePersistentState<Partial<Record<1 | 2 | 3, SpeakingEvaluationResult>>>(
    `mc:v2:${safeTestId}:s-results`,
    {}
  );
  const [sttLang, setSttLang] = usePersistentState<SttLang>('mockcompass:v2:stt-lang', 'en-GB');
  const [splitPct, setSplitPct] = usePersistentState<number>('mockcompass:v2:speaking-split-pct', 48);
  const [autoPlayNext, setAutoPlayNext] = usePersistentState<boolean>('mockcompass:v2:speaking-autoplay-next', false);
  const [audioSpeed, setAudioSpeed] = useState<0.85 | 1>(1);
  const [customFollowUp, setCustomFollowUp] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Cue Card timer (1m prep -> 2m speak) with Pause/Resume
  const [cueStage, setCueStage] = useState<CueStage>('idle');
  const [cueRunning, setCueRunning] = useState(false);
  const [cueSecLeft, setCueSecLeft] = useState(60);

  // Examiner prompt audio
  const promptAudioRef = useRef<HTMLAudioElement>(null);
  const [playingAudioUrl, setPlayingAudioUrl] = useState<string | null>(null);
  const [audioErr, setAudioErr] = useState<string | null>(null);

  // Split drag refs
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  // Mic + AudioContext RMS pulse + Web Speech API STT
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number | null>(null);
  const sttRef = useRef<BrowserSpeechRecognition | null>(null);
  const sttBaseRef = useRef('');
  const sttWantedRef = useRef(false);
  const recordedUrlRef = useRef<string | null>(null);
  const recordSlotKeyRef = useRef<string>('');
  const recordSecRef = useRef(0);

  const [recording, setRecording] = useState(false);
  const [recordPaused, setRecordPaused] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [sttActive, setSttActive] = useState(false);
  const [sttNotice, setSttNotice] = useState<string | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedForKey, setRecordedForKey] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  // Review Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [aiLoadingPart, setAiLoadingPart] = useState<1 | 2 | 3 | null>(null);
  const [aiErrors, setAiErrors] = useState<Partial<Record<1 | 2 | 3, { code: string; message: string }>>>({});

  const part = useMemo(
    () => parts.find((p) => p.partNumber === activePartNum) ?? parts[0],
    [parts, activePartNum]
  );
  const partSlots = useMemo(() => makePartSlots(part), [part]);
  const activeSlot = useMemo(() => {
    if (customFollowUp || activePartNum === 2) return null;
    return partSlots.find((s) => s.key === activeQKey) ?? partSlots[0] ?? null;
  }, [customFollowUp, activePartNum, partSlots, activeQKey]);

  const currentSlotKey = customFollowUp
    ? 'fu'
    : activePartNum === 2
      ? 'p2'
      : activeSlot?.key ?? `p${activePartNum}`;

  const currentTranscript = transcripts[currentSlotKey] ?? '';
  const currentRecordedSec = durations[currentSlotKey] ?? 0;
  const activeNoteKey = activePartNum === 2 ? 'p2' : `p${activePartNum}-notes`;
  const currentNote = notes[activeNoteKey] ?? '';

  // Keep refs in sync for callbacks/cleanup
  useEffect(() => {
    recordSecRef.current = recordSec;
  }, [recordSec]);

  useEffect(() => {
    recordedUrlRef.current = recordedUrl;
  }, [recordedUrl]);

  // Reset transient UI state when switching tests
  useEffect(() => {
    setActivePartNum(initialPart ?? 1);
    setCustomFollowUp(null);
    setAiErrors({});
    setAiLoadingPart(null);
    setDrawerOpen(false);
    setCueStage('idle');
    setCueRunning(false);
    setCueSecLeft(60);
    setAudioErr(null);
    setSttNotice(null);
    setMicError(null);
  }, [testId, initialPart]);

  // Ensure active question slot matches active part
  useEffect(() => {
    if (activePartNum === 2 || customFollowUp) return;
    if (partSlots.length > 0 && !partSlots.some((s) => s.key === activeQKey)) {
      setActiveQKey(partSlots[0].key);
    }
  }, [activePartNum, customFollowUp, partSlots, activeQKey]);

  useEffect(() => {
    onPartVisit?.(activePartNum);
  }, [activePartNum, onPartVisit]);

  // Accurate whole-part word total & current slot metrics
  const currentWords = useMemo(
    () => (currentTranscript.trim() ? currentTranscript.trim().split(/\s+/).filter(Boolean).length : 0),
    [currentTranscript]
  );

  const partCombinedTranscript = useMemo(() => {
    if (customFollowUp) return (transcripts.fu ?? '').trim();
    if (activePartNum === 2) return (transcripts.p2 ?? '').trim();
    const lines: string[] = [];
    for (const s of partSlots) {
      const ans = (transcripts[s.key] ?? '').trim();
      if (ans) {
        lines.push(`Q: ${splitPromptHints(s.prompt).main}\nA: ${ans}`);
      }
    }
    return lines.join('\n\n');
  }, [customFollowUp, activePartNum, partSlots, transcripts]);

  const partWordCount = useMemo(() => {
    if (customFollowUp) return currentWords;
    if (activePartNum === 2) return (transcripts.p2 ?? '').trim().split(/\s+/).filter(Boolean).length;
    return partSlots.reduce((sum, s) => {
      const t = (transcripts[s.key] ?? '').trim();
      return sum + (t ? t.split(/\s+/).filter(Boolean).length : 0);
    }, 0);
  }, [customFollowUp, activePartNum, currentWords, partSlots, transcripts]);

  const partDurationTotal = useMemo(() => {
    if (customFollowUp) return durations.fu ?? 0;
    if (activePartNum === 2) return durations.p2 ?? 0;
    return partSlots.reduce((sum, s) => sum + (durations[s.key] ?? 0), 0);
  }, [customFollowUp, activePartNum, durations, partSlots]);

  // Single consistent WPM calculation: NEVER fabricates bogus WPM for typed answers!
  const effectiveSlotSec = recording && recordSlotKeyRef.current === currentSlotKey ? recordSec : currentRecordedSec;
  const hasRealSlotDuration = effectiveSlotSec >= 3 && currentWords > 0;
  const displayMetrics = useMemo(() => {
    const safeDur = hasRealSlotDuration
      ? effectiveSlotSec
      : Math.max(15, Math.round((currentWords / 130) * 60));
    return computeSpeakingMetrics(currentTranscript, safeDur);
  }, [currentTranscript, currentWords, effectiveSlotSec, hasRealSlotDuration]);

  // Accurate session progress counter (Part 2 counts as 1 prompt, not 3!)
  useEffect(() => {
    const totalPrompts = parts.reduce(
      (sum, p) => (p.partNumber === 2 ? sum + 1 : sum + p.topics.reduce((ts, t) => ts + t.items.length, 0)),
      0
    );
    let answered = 0;
    for (const p of parts) {
      if (p.partNumber === 2) {
        if ((transcripts.p2 ?? '').trim() || (notes.p2 ?? '').trim()) answered += 1;
      } else {
        for (const s of makePartSlots(p)) {
          if ((transcripts[s.key] ?? '').trim()) answered += 1;
        }
      }
    }
    onSessionUpdate?.(activePartNum, Math.min(answered, totalPrompts), totalPrompts);
  }, [activePartNum, parts, transcripts, notes, onSessionUpdate]);

  // Sync examiner audio playback rate
  useEffect(() => {
    if (promptAudioRef.current) {
      promptAudioRef.current.playbackRate = audioSpeed;
    }
  }, [audioSpeed]);

  // Clean StrictMode-safe Part 2 countdown timer (no side effects inside state updater!)
  useEffect(() => {
    if (!cueRunning || (cueStage !== 'prep' && cueStage !== 'speak')) return;
    const id = window.setInterval(() => {
      setCueSecLeft((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cueRunning, cueStage]);

  useEffect(() => {
    if (!cueRunning || cueSecLeft > 0) return;
    if (cueStage === 'prep') {
      playSoftCue('tick', soundEnabled);
      setCueStage('speak');
      setCueSecLeft(120);
    } else if (cueStage === 'speak') {
      playSoftCue('timer-end', soundEnabled);
      setCueStage('done');
      setCueRunning(false);
    }
  }, [cueRunning, cueSecLeft, cueStage, soundEnabled]);

  // Recording elapsed timer (pauses cleanly when recorder is paused)
  useEffect(() => {
    if (!recording || recordPaused) return;
    const id = window.setInterval(() => setRecordSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [recording, recordPaused]);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setMicLevel(0);
    const ac = audioCtxRef.current;
    audioCtxRef.current = null;
    if (ac && ac.state !== 'closed') {
      ac.close().catch(() => {});
    }
  }, []);

  const stopRecognition = useCallback(() => {
    sttWantedRef.current = false;
    const sr = sttRef.current;
    sttRef.current = null;
    if (sr) {
      sr.onend = null;
      sr.onerror = null;
      sr.onresult = null;
      try {
        sr.stop();
      } catch {
        // Ignore already-stopped recognition
      }
    }
    setSttActive(false);
  }, []);

  const releaseRecordedUrl = useCallback(() => {
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
    }
    setRecordedUrl(null);
    setRecordedForKey(null);
  }, []);

  // Safe resource cleanup on unmount (closes AudioContext, revokes blob URL, guards recorder.state)
  useEffect(() => {
    return () => {
      promptAudioRef.current?.pause();
      stopRecognition();
      stopAudioMeter();
      const rec = recorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // Ignore teardown race
        }
      }
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
        recordedUrlRef.current = null;
      }
    };
  }, [stopRecognition, stopAudioMeter]);

  // Pause examiner audio when changing part
  useEffect(() => {
    promptAudioRef.current?.pause();
    setPlayingAudioUrl(null);
    setAudioErr(null);
  }, [activePartNum]);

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
    setSplitPct(Math.max(30, Math.min(72, pct)));
  }
  function stopSplitDrag() {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
  }

  function updateTranscriptForKey(key: string, nextVal: string) {
    setTranscripts((prev) => ({ ...prev, [key]: nextVal }));
    // Keep live STT base aligned if user edits manually while recording
    if (recording && recordSlotKeyRef.current === key) {
      sttBaseRef.current = nextVal.trim();
    }
  }

  function toggleExaminerAudio(rawUrl: string, slotKey?: string) {
    const url = toPlayableAudioUrl(rawUrl);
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
    el.playbackRate = audioSpeed;
    el.play()
      .then(() => {
        setPlayingAudioUrl(url);
        if (slotKey) {
          setPlayedMap((prev) => ({ ...prev, [slotKey]: true }));
        }
      })
      .catch(() => setAudioErr('Could not play examiner prompt audio. Tap again to retry.'));
  }

  function handleNextQuestion(autoPlay = false) {
    if (!activeSlot || partSlots.length === 0) return;
    const idx = partSlots.findIndex((s) => s.key === activeSlot.key);
    const next = partSlots[idx + 1];
    if (!next) return;
    setActiveQKey(next.key);
    if (autoPlay && next.audioUrl) {
      window.setTimeout(() => toggleExaminerAudio(next.audioUrl, next.key), 80);
    }
  }

  function startSpeechRecognition(slotKey: string, seedText: string) {
    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition; webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
        .SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition }).webkitSpeechRecognition;

    if (!SpeechCtor) {
      setSttActive(false);
      setSttNotice('Live speech-to-text is unavailable in this browser. Your voice is still recorded — type your answer below for review.');
      return;
    }

    stopRecognition();
    sttBaseRef.current = seedText.trim();
    sttWantedRef.current = true;
    setSttNotice(null);

    try {
      const sr = new SpeechCtor();
      sr.lang = sttLang;
      sr.continuous = true;
      sr.interimResults = true;
      sr.onresult = (ev) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = 0; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) finalChunk += `${r[0].transcript} `;
          else interimChunk += `${r[0].transcript} `;
        }
        const combined = `${sttBaseRef.current ? sttBaseRef.current + ' ' : ''}${finalChunk}${interimChunk}`
          .replace(/\s+/g, ' ')
          .trim();
        setTranscripts((prev) => ({ ...prev, [slotKey]: combined }));
      };
      sr.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          sttWantedRef.current = false;
          setSttActive(false);
          setSttNotice('Live transcription permission denied. Type or paste your answer below for review.');
        } else {
          setSttActive(false);
        }
      };
      sr.onend = () => {
        // Android Chrome stops SpeechRecognition silently after pauses; sync honestly and restart once if recording
        setSttActive(false);
        if (sttWantedRef.current && recorderRef.current?.state === 'recording') {
          window.setTimeout(() => {
            if (!sttWantedRef.current || recorderRef.current?.state !== 'recording') return;
            try {
              setTranscripts((curr) => {
                sttBaseRef.current = (curr[slotKey] ?? '').trim();
                return curr;
              });
              sr.start();
              setSttActive(true);
            } catch {
              sttWantedRef.current = false;
              setSttNotice('Live transcription paused by browser. Tap Resume or type the rest below.');
            }
          }, 250);
        }
      };
      sr.start();
      sttRef.current = sr;
      setSttActive(true);
    } catch {
      sttWantedRef.current = false;
      setSttActive(false);
    }
  }

  async function startRecording() {
    setMicError(null);
    setSttNotice(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Microphone recording is unavailable in this browser. Type or paste your spoken answer below for review.');
      return;
    }

    const slotKey = currentSlotKey;
    recordSlotKeyRef.current = slotKey;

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

      // Live RMS audio level meter (closed cleanly on stop/unmount to avoid AudioContext cap)
      stopAudioMeter();
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ac = new AudioCtx();
        audioCtxRef.current = ac;
        const src = ac.createMediaStreamSource(stream);
        const analyser = ac.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        const pump = () => {
          if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') return;
          analyser.getByteFrequencyData(buf);
          const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
          setMicLevel(Math.min(1, avg / 90));
          rafRef.current = requestAnimationFrame(pump);
        };
        pump();
      }

      startSpeechRecognition(slotKey, transcripts[slotKey] ?? '');

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (recordedUrlRef.current) URL.revokeObjectURL(recordedUrlRef.current);
        const url = URL.createObjectURL(blob);
        recordedUrlRef.current = url;
        setRecordedUrl(url);
        setRecordedForKey(slotKey);
        const elapsed = Math.max(1, recordSecRef.current);
        setDurations((prev) => ({ ...prev, [slotKey]: elapsed }));
        stopAudioMeter();
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };

      setRecordSec(0);
      recordSecRef.current = 0;
      setRecordPaused(false);
      recorder.start();
      setRecording(true);
    } catch {
      stopAudioMeter();
      setMicError('Microphone permission denied or unavailable. You can still type or paste your spoken answer below for instant feedback.');
    }
  }

  function togglePauseRecording() {
    const rec = recorderRef.current;
    if (!rec) return;
    if (!recordPaused && rec.state === 'recording' && typeof rec.pause === 'function') {
      rec.pause();
      stopRecognition();
      setRecordPaused(true);
      setMicLevel(0);
    } else if (recordPaused && rec.state === 'paused' && typeof rec.resume === 'function') {
      rec.resume();
      setRecordPaused(false);
      startSpeechRecognition(recordSlotKeyRef.current, transcripts[recordSlotKeyRef.current] ?? '');
    }
  }

  function stopRecording() {
    stopRecognition();
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // Ignore stop race
      }
    }
    setRecording(false);
    setRecordPaused(false);
  }

  async function runSpeakingEvaluation() {
    const evalPart = activePartNum;
    const textToGrade = partCombinedTranscript.trim().length >= 8 ? partCombinedTranscript : currentTranscript.trim();
    const wc = textToGrade ? textToGrade.split(/\s+/).filter(Boolean).length : 0;

    if (wc < 8) {
      setAiErrors((prev) => ({
        ...prev,
        [evalPart]: {
          code: 'TOO_SHORT',
          message: 'Record or type at least 8 words before requesting your Speaking review.',
        },
      }));
      setDrawerOpen(true);
      return;
    }

    setDrawerOpen(true);
    setAiLoadingPart(evalPart);
    setAiErrors((prev) => ({ ...prev, [evalPart]: undefined }));

    const activeTopic = customFollowUp
      ? 'Examiner Follow-Up'
      : part?.topics.map((t) => t.title).filter(Boolean).join(' / ') || `Speaking Part ${evalPart}`;

    // Send ALL prompts for the active part (no silent slice(0, 6) truncation on Part 3!)
    const prompts = customFollowUp
      ? [customFollowUp]
      : part?.topics.flatMap((t) => t.items.map((line) => splitPromptHints(line).main)) ?? [];

    // Use real recorded seconds if user recorded audio for this part; otherwise estimate natural pace (~130 WPM)
    const durationForEval =
      partDurationTotal >= 3
        ? partDurationTotal
        : Math.max(15, Math.round((wc / 130) * 60));

    const res = await evaluateSpeakingWithAi({
      part: evalPart,
      topic: activeTopic,
      prompts: prompts.slice(0, 10),
      transcript: textToGrade,
      durationSeconds: durationForEval,
      wordCount: wc,
    });

    setAiLoadingPart((curr) => (curr === evalPart ? null : curr));
    if (!res.ok) {
      setAiErrors((prev) => ({ ...prev, [evalPart]: { code: res.code, message: res.message } }));
      return;
    }
    setAiResults((prev) => ({ ...prev, [evalPart]: res.result }));
    playSoftCue('submit', soundEnabled);
    onRecordAttempt({
      id: `att-s-${Date.now()}`,
      skill: 'speaking',
      title: `Part ${evalPart} · ${activeTopic}`,
      mode,
      timestamp: Date.now(),
      band: res.result.overall_band,
      durationSec: durationForEval,
      aiSummary: res.result,
    });
  }

  function handleViewReview() {
    setDrawerOpen(true);
    if (!aiResults[activePartNum] && aiLoadingPart !== activePartNum) {
      void runSpeakingEvaluation();
    }
  }

  function clearCurrentSpeakingPart() {
    if (recording && recordSlotKeyRef.current.startsWith(`p${activePartNum}`)) {
      stopRecording();
    }
    const keysToDrop = new Set<string>(
      activePartNum === 2 ? ['p2'] : partSlots.map((s) => s.key)
    );
    setTranscripts((prev) => {
      const next = { ...prev };
      for (const k of keysToDrop) delete next[k];
      if (customFollowUp) delete next.fu;
      return next;
    });
    setDurations((prev) => {
      const next = { ...prev };
      for (const k of keysToDrop) delete next[k];
      if (customFollowUp) delete next.fu;
      return next;
    });
    setPlayedMap((prev) => {
      const next = { ...prev };
      for (const k of keysToDrop) delete next[k];
      return next;
    });
    setNotes((prev) => {
      const next = { ...prev };
      delete next[activePartNum === 2 ? 'p2' : `p${activePartNum}-notes`];
      return next;
    });
    setAiResults((prev) => {
      const next = { ...prev };
      delete next[activePartNum];
      return next;
    });
    setAiErrors((prev) => {
      const next = { ...prev };
      delete next[activePartNum];
      return next;
    });
    if (recordedForKey && keysToDrop.has(recordedForKey)) {
      releaseRecordedUrl();
    }
    if (activePartNum === 2) {
      setCueStage('idle');
      setCueRunning(false);
      setCueSecLeft(60);
    }
    setCustomFollowUp(null);
    setDrawerOpen(false);
  }

  function clearAllSpeaking(removeHistory = false) {
    if (recording) stopRecording();
    setNotes({});
    setTranscripts({});
    setDurations({});
    setPlayedMap({});
    setAiResults({});
    setAiErrors({});
    setAiLoadingPart(null);
    setCueStage('idle');
    setCueRunning(false);
    setCueSecLeft(60);
    setCustomFollowUp(null);
    setDrawerOpen(false);
    releaseRecordedUrl();
    setRecordSec(0);
    clearSpeakingCacheKeys(safeTestId);
    if (removeHistory) onClearHistory?.();
  }

  const activeResult = aiResults[activePartNum] ?? null;
  const activeError = aiErrors[activePartNum] ?? null;
  const aiLoading = aiLoadingPart === activePartNum;

  const hasCurrentPartData = useMemo(() => {
    const noteKey = activePartNum === 2 ? 'p2' : `p${activePartNum}-notes`;
    const hasNote = Boolean((notes[noteKey] ?? '').trim());
    const hasText =
      activePartNum === 2
        ? Boolean((transcripts.p2 ?? '').trim())
        : partSlots.some((s) => Boolean((transcripts[s.key] ?? '').trim()));
    return hasNote || hasText || Boolean(activeResult) || (activePartNum === 2 && cueStage !== 'idle');
  }, [activePartNum, notes, transcripts, partSlots, activeResult, cueStage]);

  const hasAnySpeakingData = useMemo(
    () =>
      Object.values(transcripts).some((v) => v.trim().length > 0) ||
      Object.values(notes).some((v) => v.trim().length > 0) ||
      Object.keys(aiResults).length > 0 ||
      Boolean(recordedUrl),
    [transcripts, notes, aiResults, recordedUrl]
  );

  const partNums = parts.map((p) => p.partNumber);
  const currentIdx = partNums.indexOf(activePartNum);
  const nextPartNum = currentIdx >= 0 && currentIdx < partNums.length - 1 ? partNums[currentIdx + 1] : null;
  const activeSlotIdx = activeSlot ? partSlots.findIndex((s) => s.key === activeSlot.key) : -1;
  const hasNextQuestion = activeSlotIdx >= 0 && activeSlotIdx < partSlots.length - 1;

  const cueCardTopic = activePartNum === 2 ? part?.topics[0] : null;
  const cueClosingLine =
    cueCardTopic && cueCardTopic.items.length > 0 && /^and\s+/i.test(cueCardTopic.items[cueCardTopic.items.length - 1])
      ? cueCardTopic.items[cueCardTopic.items.length - 1]
      : null;
  const cueBullets =
    cueCardTopic && cueClosingLine ? cueCardTopic.items.slice(0, -1) : cueCardTopic?.items ?? [];

  const partSubtitle =
    activePartNum === 1
      ? 'Warm-up questions · answer naturally in 2–4 sentences.'
      : activePartNum === 2
        ? 'Long turn cue card · 1m prep → 2m speaking.'
        : 'Two-way discussion · expand with reasons and examples.';

  return (
    <div className={`mx-auto max-w-[1440px] px-4 py-4 sm:px-6 md:pb-20 ${isDragging ? 'select-none' : ''}`}>
      <audio
        ref={promptAudioRef}
        onEnded={() => {
          setPlayingAudioUrl(null);
          if (autoPlayNext && hasNextQuestion && activeSlot) {
            handleNextQuestion(true);
          }
        }}
        onError={() => {
          setPlayingAudioUrl(null);
          setAudioErr('Examiner audio could not be loaded. Tap retry once online.');
        }}
      />

      {/* Slim Ordered Part Switcher Toolbar (matches Listening & Reading chrome) */}
      <div className="mc-card mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Speaking parts">
          {parts.map((p) => {
            const active = p.partNumber === activePartNum;
            const partDone = Boolean(aiResults[p.partNumber]);
            return active ? (
              <button
                key={p.partNumber}
                role="tab"
                type="button"
                aria-selected={true}
                onClick={() => {
                  setActivePartNum(p.partNumber);
                  setCustomFollowUp(null);
                }}
                className="font-display inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-sm font-extrabold transition sm:text-base"
                style={{
                  borderColor: 'var(--mc-speaking)',
                  backgroundColor: 'var(--mc-speaking-soft)',
                  color: 'var(--mc-speaking)',
                }}
              >
                <span>Part {p.partNumber}</span>
                {partDone && <Check className="h-3.5 w-3.5" />}
              </button>
            ) : (
              <button
                key={p.partNumber}
                role="tab"
                type="button"
                aria-selected={false}
                aria-label={`Jump to Part ${p.partNumber}`}
                onClick={() => {
                  setActivePartNum(p.partNumber);
                  setCustomFollowUp(null);
                }}
                className="font-mono-num inline-flex h-7 min-w-8 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-bold transition hover:opacity-90"
                style={{
                  borderColor: partDone ? 'var(--mc-reading)' : 'var(--mc-border)',
                  backgroundColor: partDone ? 'var(--mc-reading-soft)' : 'var(--mc-bg)',
                  color: partDone ? 'var(--mc-reading)' : 'var(--mc-muted)',
                }}
              >
                <span>P{p.partNumber}</span>
              </button>
            );
          })}
          <span className="ml-1 hidden text-[11px] font-semibold sm:inline" style={{ color: 'var(--mc-muted)' }}>
            {partSubtitle}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {activePartNum !== 2 && !customFollowUp && (
            <button
              type="button"
              onClick={() => setAudioSpeed((s) => (s === 1 ? 0.85 : 1))}
              aria-label="Toggle examiner voice speed"
              className="font-mono-num rounded-lg border px-2 py-1 text-[11px] font-bold transition hover:opacity-85"
              style={{
                borderColor: audioSpeed !== 1 ? 'var(--mc-speaking)' : 'var(--mc-border)',
                backgroundColor: audioSpeed !== 1 ? 'var(--mc-speaking-soft)' : 'var(--mc-bg)',
                color: audioSpeed !== 1 ? 'var(--mc-speaking)' : 'var(--mc-text)',
              }}
            >
              {audioSpeed}x
            </button>
          )}
          <ClearAnswersMenu
            skillLabel="Speaking"
            partLabel={`Part ${activePartNum}`}
            hasPartData={hasCurrentPartData}
            hasAllData={hasAnySpeakingData}
            onClearPart={clearCurrentSpeakingPart}
            onClearAll={(rmHist) => clearAllSpeaking(rmHist)}
          />
        </div>
      </div>

      {/* Expandable 2-Column Split Studio (matches Reading, Listening & Writing) */}
      <div
        ref={splitContainerRef}
        onPointerMove={onSplitDrag}
        onPointerUp={stopSplitDrag}
        onPointerCancel={stopSplitDrag}
        className="flex flex-col gap-4 lg:flex-row lg:items-stretch lg:gap-0"
      >
        {/* LEFT COLUMN: Prompt / Unified Cue Card / Question List + Notes */}
        <div
          className="mc-card mc-enter min-w-0 space-y-4 rounded-2xl p-5 lg:shrink-0"
          style={{ flexBasis: `${splitPct}%`, maxWidth: '100%' }}
        >
          {customFollowUp ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brass)' }}>
                  Examiner Follow-Up Question
                </p>
                <button
                  type="button"
                  onClick={() => setCustomFollowUp(null)}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold"
                  style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                >
                  <X className="h-3 w-3" />
                  <span>Back to Part {activePartNum}</span>
                </button>
              </div>
              <div
                className="rounded-xl border p-4 text-base font-bold leading-relaxed"
                style={{ borderColor: 'var(--mc-brass)', backgroundColor: 'var(--mc-brass-soft)', color: 'var(--mc-text)' }}
              >
                {customFollowUp}
              </div>
              <p className="text-xs" style={{ color: 'var(--mc-muted)' }}>
                Your Part {activePartNum} notes and question answers stay safely saved while you practice this follow-up.
              </p>
            </div>
          ) : activePartNum === 2 && cueCardTopic ? (
            /* Unified Official Part 2 Cue Card (fixes the 3-card split across all 84 books!) */
            <div className="space-y-4">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                  Candidate Task Card · Part 2
                </p>
                <div
                  className="mt-2.5 rounded-2xl border-2 p-5"
                  style={{
                    borderColor: 'color-mix(in srgb, var(--mc-speaking) 45%, var(--mc-border))',
                    backgroundColor: 'var(--mc-bg)',
                  }}
                >
                  <h1 className="font-display text-lg font-extrabold leading-snug sm:text-xl" style={{ color: 'var(--mc-text)' }}>
                    {cueCardTopic.title}
                  </h1>
                  <p className="mt-3 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
                    You should say:
                  </p>
                  <ul className="mt-2 space-y-1.5 text-sm leading-relaxed" style={{ color: 'var(--mc-text)' }}>
                    {cueBullets.map((b, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: 'var(--mc-speaking)' }} />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                  {cueClosingLine && (
                    <p
                      className="mt-3 border-t pt-3 text-sm font-semibold leading-relaxed"
                      style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                    >
                      {cueClosingLine}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold" htmlFor="sp-note-p2">
                  1-Minute Cue-Card Scratchpad
                </label>
                <textarea
                  id="sp-note-p2"
                  rows={4}
                  value={currentNote}
                  onChange={(e) => setNotes((prev) => ({ ...prev, p2: e.target.value }))}
                  placeholder="Jot quick bullet notes for who/what, when, details, and how you felt…"
                  className="w-full resize-y rounded-xl border p-3 text-xs leading-relaxed sm:text-sm"
                  style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
                />
              </div>
            </div>
          ) : (
            /* Parts 1 & 3: Active Question Focus + All Topic Prompts with Status Dots */
            <div className="space-y-4">
              {audioErr && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600">
                  <span>{audioErr}</span>
                  <button type="button" onClick={() => setAudioErr(null)} className="underline">
                    Dismiss
                  </button>
                </div>
              )}

              {activeSlot && (() => {
                const { main, hints } = splitPromptHints(activeSlot.prompt);
                const isPlaying = Boolean(activeSlot.audioUrl) && playingAudioUrl === activeSlot.audioUrl;
                return (
                  <div
                    className="rounded-2xl border-2 p-4"
                    style={{
                      borderColor: 'color-mix(in srgb, var(--mc-speaking) 48%, var(--mc-border))',
                      backgroundColor: 'var(--mc-speaking-soft)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                        Part {activePartNum} · {activeSlot.topicTitle} · Q{activeSlotIdx + 1}/{partSlots.length}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {activeSlot.audioUrl && (
                          <button
                            type="button"
                            onClick={() => toggleExaminerAudio(activeSlot.audioUrl, activeSlot.key)}
                            aria-label={isPlaying ? 'Pause examiner audio' : 'Play examiner audio'}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold text-white shadow-sm transition hover:opacity-90"
                            style={{ backgroundColor: 'var(--mc-speaking)' }}
                          >
                            {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                            <span>{isPlaying ? 'Pause' : 'Listen'}</span>
                          </button>
                        )}
                        {hasNextQuestion && (
                          <button
                            type="button"
                            onClick={() => handleNextQuestion(autoPlayNext)}
                            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition hover:opacity-85"
                            style={{
                              borderColor: 'var(--mc-border)',
                              backgroundColor: 'var(--mc-surface)',
                              color: 'var(--mc-text)',
                            }}
                          >
                            <span>Ask Next</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <h1 className="font-display mt-2 text-lg font-extrabold leading-snug sm:text-xl" style={{ color: 'var(--mc-text)' }}>
                      {main}
                    </h1>
                    {hints.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {hints.map((h, i) => (
                          <span
                            key={i}
                            className="rounded-full border px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              borderColor: 'var(--mc-speaking)',
                              backgroundColor: 'var(--mc-surface)',
                              color: 'var(--mc-speaking)',
                            }}
                          >
                            Prompt: {h}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Topic Question Switcher List */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
                    All Questions ({partSlots.filter((s) => Boolean((transcripts[s.key] ?? '').trim())).length}/{partSlots.length} drafted)
                  </p>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--mc-muted)' }}>
                    <input
                      type="checkbox"
                      checked={autoPlayNext}
                      onChange={(e) => setAutoPlayNext(e.target.checked)}
                    />
                    <span>Auto-play next</span>
                  </label>
                </div>

                {part?.topics.map((topic, tIdx) => (
                  <div key={tIdx} className="space-y-1.5">
                    {part.topics.length > 1 && (
                      <p className="text-xs font-extrabold" style={{ color: 'var(--mc-speaking)' }}>
                        {topic.title}
                      </p>
                    )}
                    <ul className="space-y-1.5">
                      {topic.items.map((rawLine, iIdx) => {
                        const key = `p${part.partNumber}-t${tIdx}-q${iIdx}`;
                        const { main, hints } = splitPromptHints(rawLine);
                        const isActive = activeSlot?.key === key;
                        const hasDraft = Boolean((transcripts[key] ?? '').trim());
                        const wasPlayed = Boolean(playedMap[key]);
                        const url = toPlayableAudioUrl(topic.audioKeys[iIdx] ?? '');
                        const isPlaying = Boolean(url) && playingAudioUrl === url;

                        return (
                          <li
                            key={key}
                            onClick={() => setActiveQKey(key)}
                            className="flex cursor-pointer items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition hover:opacity-95 sm:text-sm"
                            style={{
                              borderColor: isActive ? 'var(--mc-speaking)' : hasDraft ? 'var(--mc-reading)' : 'var(--mc-border)',
                              backgroundColor: isActive
                                ? 'var(--mc-speaking-soft)'
                                : hasDraft
                                  ? 'var(--mc-reading-soft)'
                                  : 'var(--mc-bg)',
                              color: 'var(--mc-text)',
                            }}
                          >
                            <div className="flex min-w-0 items-start gap-2">
                              <span
                                title={hasDraft ? 'Drafted' : wasPlayed ? 'Played' : 'Not started'}
                                className="mt-1.5 flex h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{
                                  backgroundColor: hasDraft
                                    ? 'var(--mc-reading)'
                                    : isActive
                                      ? 'var(--mc-speaking)'
                                      : wasPlayed
                                        ? 'var(--mc-pop)'
                                        : 'var(--mc-border)',
                                }}
                              />
                              <span className="min-w-0 leading-snug">
                                <span className={isActive ? 'font-bold' : ''}>{main}</span>
                                {hints.length > 0 && (
                                  <span
                                    className="ml-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold"
                                    style={{ backgroundColor: 'var(--mc-surface)', color: 'var(--mc-muted)' }}
                                  >
                                    {hints.join(' · ')}
                                  </span>
                                )}
                              </span>
                            </div>
                            {url && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveQKey(key);
                                  toggleExaminerAudio(url, key);
                                }}
                                aria-label={isPlaying ? 'Pause question audio' : 'Play question audio'}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold text-white"
                                style={{ backgroundColor: 'var(--mc-speaking)' }}
                              >
                                {isPlaying ? <Pause className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-bold" htmlFor={`sp-note-p${activePartNum}`}>
                  Part {activePartNum} Idea Notes
                </label>
                <textarea
                  id={`sp-note-p${activePartNum}`}
                  rows={2}
                  value={currentNote}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [activeNoteKey]: e.target.value }))}
                  placeholder="Jot 2–3 key ideas or useful Band 7+ expressions…"
                  className="w-full resize-y rounded-xl border p-2.5 text-xs"
                  style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Draggable Split Divider (mirrors Reading, Listening & Writing) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Drag left or right to resize prompts and recorder panels"
          aria-valuenow={Math.round(splitPct)}
          aria-valuemin={30}
          aria-valuemax={72}
          tabIndex={0}
          data-dragging={isDragging ? 'true' : 'false'}
          title="Drag left or right to resize · Double-click to reset"
          onPointerDown={startSplitDrag}
          onDoubleClick={() => setSplitPct(48)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setSplitPct((p) => Math.max(30, p - 4));
            if (e.key === 'ArrowRight') setSplitPct((p) => Math.min(72, p + 4));
            if (e.key === 'Home') setSplitPct(48);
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

        {/* RIGHT COLUMN: Cue Timer (P2) + Recorder + Active Transcript */}
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {activePartNum === 2 && !customFollowUp && (
            <div className="mc-card rounded-2xl p-4" style={{ borderColor: 'var(--mc-speaking)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                    Part 2 Cue-Card Timer
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                    1:00 prep → automatic 2:00 speaking turn
                  </p>
                </div>
                <span
                  className="font-mono-num inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-2xl font-extrabold"
                  style={{ backgroundColor: 'var(--mc-speaking-soft)', color: 'var(--mc-speaking)' }}
                >
                  <Clock className="h-5 w-5" />
                  {fmtSec(cueSecLeft)}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCueStage('prep');
                    setCueSecLeft(60);
                    setCueRunning(true);
                  }}
                  className="rounded-xl px-3 py-1.5 text-xs font-bold text-white transition hover:opacity-90"
                  style={{ backgroundColor: 'var(--mc-speaking)' }}
                >
                  Start 1m Prep
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCueStage('speak');
                    setCueSecLeft(120);
                    setCueRunning(true);
                  }}
                  className="rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-85"
                  style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                >
                  2m Speak
                </button>
                {(cueStage === 'prep' || cueStage === 'speak') && (
                  <button
                    type="button"
                    onClick={() => setCueRunning((r) => !r)}
                    className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-85"
                    style={{
                      borderColor: 'var(--mc-brand)',
                      backgroundColor: 'var(--mc-brand-soft)',
                      color: 'var(--mc-brand)',
                    }}
                  >
                    {cueRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    <span>{cueRunning ? 'Pause' : 'Resume'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCueRunning(false);
                    setCueStage('idle');
                    setCueSecLeft(60);
                  }}
                  aria-label="Reset cue card timer"
                  className="ml-auto rounded-xl border p-1.5"
                  style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
              {cueStage !== 'idle' && (
                <p className="mt-2 text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                  {cueStage === 'prep' && (cueRunning ? 'Preparation in progress' : 'Preparation paused')}
                  {cueStage === 'speak' && (cueRunning ? 'Speaking turn in progress' : 'Speaking turn paused')}
                  {cueStage === 'done' && 'Time complete — stop recording and review!'}
                </p>
              )}
            </div>
          )}

          {/* Voice Recorder with Accent Selector & Pause/Resume */}
          <div className="mc-card rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
                Voice Recorder
              </p>
              <div className="flex items-center gap-1" role="group" aria-label="Speech recognition accent">
                {STT_LANG_OPTIONS.map((opt) => {
                  const active = sttLang === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      disabled={recording}
                      onClick={() => setSttLang(opt.code)}
                      className="rounded-md border px-2 py-0.5 text-[10px] font-extrabold transition disabled:opacity-50"
                      style={{
                        borderColor: active ? 'var(--mc-brand)' : 'var(--mc-border)',
                        backgroundColor: active ? 'var(--mc-brand-soft)' : 'transparent',
                        color: active ? 'var(--mc-brand)' : 'var(--mc-muted)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 transition-transform duration-100"
                style={{
                  borderColor: recording && !recordPaused ? 'var(--mc-speaking)' : 'var(--mc-border)',
                  backgroundColor: recording && !recordPaused ? 'var(--mc-speaking-soft)' : 'var(--mc-surface-muted)',
                  transform: `scale(${recording && !recordPaused ? 1 + micLevel * 0.25 : 1})`,
                }}
              >
                <Mic className="h-5 w-5" style={{ color: recording && !recordPaused ? 'var(--mc-speaking)' : 'var(--mc-muted)' }} />
              </div>

              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                {!recording ? (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90 sm:text-sm"
                    style={{ backgroundColor: 'var(--mc-speaking)' }}
                  >
                    <Mic className="h-4 w-4" />
                    <span>{recordedForKey === currentSlotKey && recordedUrl ? 'Record Again' : 'Start Recording'}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={togglePauseRecording}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition hover:opacity-90"
                      style={{
                        borderColor: 'var(--mc-border)',
                        backgroundColor: 'var(--mc-surface-muted)',
                        color: 'var(--mc-text)',
                      }}
                    >
                      {recordPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                      <span>{recordPaused ? 'Resume' : 'Pause'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="font-mono-num inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-rose-700 sm:text-sm"
                    >
                      <Square className="h-3.5 w-3.5" />
                      <span>Stop ({fmtSec(recordSec)})</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            <p className="mt-2 text-[11px]" style={{ color: 'var(--mc-muted)' }}>
              Audio stays local in your browser. Only transcript text &amp; speaking duration are sent for review.
            </p>

            {micError && (
              <div className="mt-2.5 flex items-center gap-2.5 rounded-lg bg-amber-500/15 p-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
                <Mascot pose="mic_fallback" size={56} motion="static" />
                <p className="m-0">{micError}</p>
              </div>
            )}
            {sttNotice && (
              <p className="mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium" style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}>
                {sttNotice}
              </p>
            )}

            {recordedUrl && recordedForKey === currentSlotKey && !recording && (
              <div className="mt-3 space-y-1.5">
                <p className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--mc-reading)' }}>
                  Playback ({fmtSec(durations[currentSlotKey] ?? recordSec)})
                </p>
                <audio controls src={recordedUrl} className="w-full" />
              </div>
            )}
          </div>

          {/* Per-Question / Cue-Card Spoken Transcript Editor */}
          <div className="mc-card flex flex-1 flex-col rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
                  {customFollowUp
                    ? 'Follow-Up Answer'
                    : activePartNum === 2
                      ? 'Part 2 Spoken Transcript'
                      : `Transcript · Q${activeSlotIdx + 1}`}
                  {sttActive && <span className="ml-1.5 text-emerald-600">● Live STT</span>}
                </h3>
                <p className="mt-0.5 text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                  Pronunciation is estimated from transcript cues &amp; cadence — not raw audio.
                </p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono-num text-[11px] font-bold">
              <span className="rounded-md px-2 py-0.5" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                {currentWords} words
              </span>
              <span className="rounded-md px-2 py-0.5" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                {hasRealSlotDuration ? `~${displayMetrics.wordsPerMinute} WPM` : 'Typed'}
              </span>
              <span
                className="rounded-md px-2 py-0.5"
                style={{
                  backgroundColor: displayMetrics.fillerWordCount > 3 ? 'var(--mc-writing-soft)' : 'var(--mc-surface-muted)',
                  color: displayMetrics.fillerWordCount > 3 ? 'var(--mc-writing)' : 'var(--mc-text)',
                }}
              >
                {displayMetrics.fillerWordCount} filler(s)
              </span>
              <span className="rounded-md px-2 py-0.5" style={{ backgroundColor: 'var(--mc-surface-muted)' }}>
                Repeat {(displayMetrics.repeatedWordRate * 100).toFixed(0)}%
              </span>
            </div>

            <textarea
              aria-label="Editable speaking transcript"
              rows={7}
              value={currentTranscript}
              onChange={(e) => updateTranscriptForKey(currentSlotKey, e.target.value)}
              placeholder={
                activePartNum === 2
                  ? 'Live speech-to-text appears here while recording your 2-minute talk — or type your response manually…'
                  : 'Live speech-to-text appears here for this question — or type your spoken answer manually…'
              }
              className="mt-3 min-h-[210px] w-full flex-1 resize-y rounded-xl border p-3.5 text-sm leading-relaxed"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
            />
          </div>
        </div>
      </div>

      {/* Slim Pinned Bottom Action Dock (mirrors Listening, Reading & Writing!) */}
      <div
        role="region"
        aria-label="Speaking review and part actions"
        className="mt-4 rounded-2xl border backdrop-blur-md md:fixed md:inset-x-0 md:bottom-0 md:z-30 md:mt-0 md:rounded-none md:border-x-0 md:border-b-0 md:shadow-[0_-8px_24px_rgba(0,0,0,0.08)]"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--mc-surface) 96%, transparent)',
          borderColor: 'var(--mc-border)',
        }}
      >
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--mc-muted)' }}>
              Part {activePartNum} of {parts.length} · {partWordCount} words
            </span>
            {aiLoading && (
              <span className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--mc-brand)' }}>
                Preparing review…
              </span>
            )}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {activeResult ? (
              <button
                type="button"
                onClick={handleViewReview}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90"
                style={{ backgroundColor: 'var(--mc-brand)' }}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>View Review (Band {activeResult.overall_band.toFixed(1)})</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void runSpeakingEvaluation()}
                className="rounded-xl px-4 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90 disabled:opacity-60"
                style={{ backgroundColor: 'var(--mc-speaking)' }}
              >
                {activePartNum === 3 ? 'Submit' : 'Unlock Review'}
              </button>
            )}

            {nextPartNum && (
              <button
                type="button"
                onClick={() => {
                  setActivePartNum(nextPartNum);
                  setCustomFollowUp(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-extrabold transition hover:opacity-90"
                style={{
                  borderColor: activeResult ? 'var(--mc-speaking)' : 'var(--mc-border)',
                  backgroundColor: activeResult ? 'var(--mc-speaking-soft)' : 'var(--mc-surface-muted)',
                  color: activeResult ? 'var(--mc-speaking)' : 'var(--mc-text)',
                }}
              >
                <span>Go to Part {nextPartNum}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <AiExaminerDrawer
        open={drawerOpen}
        loading={aiLoading}
        error={activeError}
        result={activeResult}
        sourceLabel={`Speaking Part ${activePartNum}`}
        starredWords={starredWords}
        onClose={() => setDrawerOpen(false)}
        onRetry={() => void runSpeakingEvaluation()}
        onStarVocab={onStarVocab}
        onPracticeFollowUp={(fq) => {
          setDrawerOpen(false);
          setActivePartNum(3);
          setCustomFollowUp(fq);
          // Dedicated 'fu' slot — NEVER overwrites saved Part 1/2/3 transcripts!
        }}
      />
    </div>
  );
}
