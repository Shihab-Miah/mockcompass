import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Clock,
  GripVertical,
  Loader2,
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
import { calculateAverageHalfBand } from '../utils/answerNormalizer';
import type { AttemptRecord } from '../utils/historyStore';
import { playRaceWhistle, playSoftCue, warmupAudio } from '../utils/soundCue';
import {
  getSpeakingPaceMessage,
  getSpeakingPacePhase,
  getSpeakingTimingSpec,
  PART2_CUE_SPEAK_SEC,
} from '../utils/speakingTiming';
import { clearSpeakingCacheKeys } from '../utils/testCache';
import { AiExaminerDrawer } from './AiExaminerDrawer';
import { ClearAnswersMenu } from './ClearAnswersMenu';
import { Mascot } from './Mascot';
import { RacingFlags } from './RacingFlags';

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
  onOpenFullReport?: () => void;
}

type CueStage = 'idle' | 'prep' | 'speak' | 'done';
type GuidedStage = 'ready' | 'countdown' | 'briefing' | 'asking' | 'paused-ask' | 'prep' | 'recording' | 'paused-rec' | 'manual';

const PART2_BRIEFING_CAPTION =
  "Let's move on to Part Two. I'm going to give you a topic, and I'd like you to talk about it for one to two minutes. Before you begin, you have one minute to think about what you want to say, and you can write down some notes if you'd like. Take a moment to look at the cue card, and your one-minute preparation time starts now.";

function getPart2BriefingUrl(): string {
  try {
    const base = import.meta.env.BASE_URL || '/';
    return `${base.replace(/\/+$/, '')}/audio/part2-briefing.mp3`;
  } catch {
    return '/audio/part2-briefing.mp3';
  }
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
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

/** Silently picks an English speech locale matching the user's device (no cluttered UI buttons). */
function resolveAutoSttLang(): string {
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string' && /^en-[a-z]{2}/i.test(navigator.language)) {
    return navigator.language;
  }
  return 'en-US';
}

function getSpeechCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const FATAL_STT_ERRORS = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'network']);
const MAX_STT_EMPTY_RESTARTS = 4;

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
  onOpenFullReport,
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
  const [fullResult, setFullResult] = usePersistentState<SpeakingEvaluationResult | null>(
    `mc:v2:${safeTestId}:s-full-result`,
    null
  );
  const [splitPct, setSplitPct] = usePersistentState<number>('mockcompass:v2:speaking-split-pct', 48);
  const [autoPlayNext, setAutoPlayNext] = usePersistentState<boolean>('mockcompass:v2:speaking-autoplay-next', false);
  const [audioSpeed, setAudioSpeed] = useState<0.85 | 1>(1);
  const [customFollowUp, setCustomFollowUp] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Cue Card timer (1m prep -> 2:15 speak, red & unstable after 2:00) with Pause/Resume
  const [cueStage, setCueStage] = useState<CueStage>('idle');
  const [cueRunning, setCueRunning] = useState(false);
  const [cueSecLeft, setCueSecLeft] = useState(60);

  // Examiner prompt audio
  const promptAudioRef = useRef<HTMLAudioElement>(null);
  const [playingAudioUrl, setPlayingAudioUrl] = useState<string | null>(null);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDur, setAudioDur] = useState(0);
  const [audioErr, setAudioErr] = useState<string | null>(null);

  // Guided Flags + Resume flow (Typing Skill style 3-2-1 blur + whistle -> question audio -> auto mic)
  const [guidedStage, setGuidedStage] = useState<GuidedStage>('ready');
  const [guidedCountdown, setGuidedCountdown] = useState(3);
  const [p2CueRevealed, setP2CueRevealed] = useState(false);
  const guidedStageRef = useRef<GuidedStage>('ready');
  const pausedAudioStageRef = useRef<'asking' | 'briefing'>('asking');
  const skipPrepToSpeakRef = useRef(false);
  const whistlePlayedRef = useRef(false);
  const unlockTokenRef = useRef(0);
  const micWarmTokenRef = useRef(0);
  const warmStreamRef = useRef<MediaStream | null>(null);
  const handoffTimerRef = useRef<number | null>(null);
  const autoMicOnPrepEndRef = useRef(false);
  const stoppedSecRef = useRef(0);
  const activePartNumRef = useRef<1 | 2 | 3>(activePartNum);
  const activeSlotUrlRef = useRef('');
  const activeSlotKeyRef = useRef('');
  const recordingRef = useRef(false);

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
  const sttActiveSlotRef = useRef('');
  const sttInterimRef = useRef<{ slotKey: string; text: string }>({ slotKey: '', text: '' });
  const sttRestartTimerRef = useRef<number | null>(null);
  const sttFailCountRef = useRef(0);
  const sttGotResultRef = useRef(false);
  const sttErrorShownRef = useRef(false);
  const pendingFinalizerRef = useRef<{
    slotKey: string;
    sr: BrowserSpeechRecognition;
    timerId: number;
  } | null>(null);
  const transcriptsRef = useRef<Record<string, string>>(transcripts);
  const recordedUrlsRef = useRef<Record<string, string>>({});
  const recordSlotKeyRef = useRef<string>('');
  const recordSecRef = useRef(0);
  const wrapupChimedRef = useRef(false);
  const prefersManualRef = useRef(false);
  // Mutually exclusive capture mode (matches Jumpinto — Android Chrome forbids MediaRecorder + SpeechRecognition sharing the mic!)
  const [captureMode, setCaptureMode] = useState<'live' | 'record'>(() => (getSpeechCtor() ? 'live' : 'record'));
  const captureModeRef = useRef<'live' | 'record'>(captureMode);
  const [sttCanSwitchRecord, setSttCanSwitchRecord] = useState(false);

  const [recording, setRecording] = useState(false);
  const [recordPaused, setRecordPaused] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [sttActive, setSttActive] = useState(false);
  const [liveInterim, setLiveInterim] = useState<{ slotKey: string; text: string } | null>(null);
  const [sttNotice, setSttNotice] = useState<string | null>(null);
  const [finalizingSlots, setFinalizingSlots] = useState<Record<string, boolean>>({});
  const [recordedUrlsBySlot, setRecordedUrlsBySlot] = useState<Record<string, string>>({});
  const [micError, setMicError] = useState<string | null>(null);
  const [lastCompletedMsg, setLastCompletedMsg] = useState<string | null>(null);
  const [autoNextCountdown, setAutoNextCountdown] = useState<number | null>(null);
  const [autoNextSlotKey, setAutoNextSlotKey] = useState<string | null>(null);

  // Review Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTarget, setDrawerTarget] = useState<1 | 2 | 3 | 'full'>(initialPart ?? 1);
  const [aiLoadingPart, setAiLoadingPart] = useState<1 | 2 | 3 | 'full' | null>(null);
  const [aiErrors, setAiErrors] = useState<Partial<Record<1 | 2 | 3 | 'full', { code: string; message: string }>>>({});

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
    transcriptsRef.current = transcripts;
  }, [transcripts]);

  useEffect(() => {
    recordedUrlsRef.current = recordedUrlsBySlot;
  }, [recordedUrlsBySlot]);

  useEffect(() => {
    guidedStageRef.current = guidedStage;
  }, [guidedStage]);

  useEffect(() => {
    activePartNumRef.current = activePartNum;
  }, [activePartNum]);

  useEffect(() => {
    activeSlotUrlRef.current = activeSlot?.audioUrl ?? '';
    activeSlotKeyRef.current = activeSlot?.key ?? '';
  }, [activeSlot]);

  useEffect(() => {
    recordingRef.current = recording;
  }, [recording]);

  useEffect(() => {
    captureModeRef.current = captureMode;
  }, [captureMode]);

  const releaseWarmStream = useCallback(() => {
    micWarmTokenRef.current += 1;
    if (warmStreamRef.current) {
      warmStreamRef.current.getTracks().forEach((tr) => tr.stop());
      warmStreamRef.current = null;
    }
  }, []);

  const clearHandoffTimer = useCallback(() => {
    if (handoffTimerRef.current !== null) {
      window.clearTimeout(handoffTimerRef.current);
      handoffTimerRef.current = null;
    }
  }, []);

  // Reset transient UI state when switching tests
  useEffect(() => {
    unlockTokenRef.current += 1;
    clearHandoffTimer();
    releaseWarmStream();
    autoMicOnPrepEndRef.current = false;
    skipPrepToSpeakRef.current = false;
    setActivePartNum(initialPart ?? 1);
    setCustomFollowUp(null);
    setAiErrors({});
    setAiLoadingPart(null);
    setDrawerOpen(false);
    setCueStage('idle');
    setCueRunning(false);
    setCueSecLeft(60);
    setAudioTime(0);
    setAudioDur(0);
    setAudioErr(null);
    setSttNotice(null);
    setMicError(null);
    setLastCompletedMsg(null);
    setAutoNextCountdown(null);
    setAutoNextSlotKey(null);
    setLiveInterim(null);
    prefersManualRef.current = false;
    setP2CueRevealed(Boolean((transcripts.p2 ?? '').trim() || (notes.p2 ?? '').trim()));
    setGuidedStage('ready');
    setGuidedCountdown(3);
  }, [testId, initialPart, clearHandoffTimer, releaseWarmStream]);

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
      // Part 2 1-minute prep runs silently -> seamlessly reveal/keep Cue Card & start 2:15 speaking turn + auto-mic!
      setP2CueRevealed(true);
      setCueStage('speak');
      setCueSecLeft(PART2_CUE_SPEAK_SEC);
      if (autoMicOnPrepEndRef.current && !recordingRef.current) {
        autoMicOnPrepEndRef.current = false;
        setGuidedStage('recording');
        void startRecording(true);
      }
    } else if (cueStage === 'speak') {
      playSoftCue('timer-end', soundEnabled);
      setCueStage('done');
      setCueRunning(false);
      if (recordingRef.current) {
        stopRecording(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const commitPendingInterim = useCallback(
    (slotKey: string) => {
      const pending = sttInterimRef.current;
      if (!slotKey || pending.slotKey !== slotKey || !pending.text.trim()) return;
      const tail = pending.text.trim();
      sttInterimRef.current = { slotKey: '', text: '' };
      setLiveInterim((curr) => (curr?.slotKey === slotKey ? null : curr));
      setTranscripts((prev) => {
        const cur = (prev[slotKey] ?? '').trim();
        if (cur.endsWith(tail)) return prev;
        return { ...prev, [slotKey]: `${cur ? cur + ' ' : ''}${tail}`.replace(/\s+/g, ' ').trim() };
      });
    },
    [setTranscripts]
  );

  const flushPendingFinalizer = useCallback(() => {
    const pf = pendingFinalizerRef.current;
    if (!pf) return;
    pendingFinalizerRef.current = null;
    window.clearTimeout(pf.timerId);
    pf.sr.onend = null;
    pf.sr.onerror = null;
    pf.sr.onresult = null;
    commitPendingInterim(pf.slotKey);
    try {
      pf.sr.stop();
    } catch {
      // Ignore already-stopped recognition
    }
    setFinalizingSlots((prev) => {
      if (!prev[pf.slotKey]) return prev;
      const next = { ...prev };
      delete next[pf.slotKey];
      return next;
    });
  }, [commitPendingInterim]);

  const clearSttRestartTimer = useCallback(() => {
    if (sttRestartTimerRef.current !== null) {
      window.clearTimeout(sttRestartTimerRef.current);
      sttRestartTimerRef.current = null;
    }
  }, []);

  const stopRecognition = useCallback(
    (allowBackgroundFlush = false, checkZeroWordsAfterSec = 0) => {
      sttWantedRef.current = false;
      clearSttRestartTimer();
      const sr = sttRef.current;
      const slotKey = sttActiveSlotRef.current;
      sttRef.current = null;
      setSttActive(false);

      const reportIfEmpty = (targetKey: string) => {
        if (checkZeroWordsAfterSec < 3 || sttErrorShownRef.current || !targetKey) return;
        const text = (transcriptsRef.current[targetKey] ?? '').trim();
        if (!text && !sttInterimRef.current.text.trim()) {
          sttErrorShownRef.current = true;
          setSttNotice(
            'No speech words were captured on this clip. Check mic permission, speak closer to your phone, or type your answer below.'
          );
          setSttCanSwitchRecord(true);
        }
      };

      if (!sr) {
        if (slotKey) {
          commitPendingInterim(slotKey);
          reportIfEmpty(slotKey);
        }
        return;
      }

      if (allowBackgroundFlush && slotKey) {
        // Detach live STT so the user can move on immediately while final words finish landing!
        flushPendingFinalizer();
        setFinalizingSlots((prev) => ({ ...prev, [slotKey]: true }));
        const done = () => {
          if (pendingFinalizerRef.current?.sr === sr) {
            window.clearTimeout(pendingFinalizerRef.current.timerId);
            pendingFinalizerRef.current = null;
          }
          sr.onend = null;
          sr.onerror = null;
          sr.onresult = null;
          commitPendingInterim(slotKey);
          setFinalizingSlots((prev) => {
            if (!prev[slotKey]) return prev;
            const next = { ...prev };
            delete next[slotKey];
            return next;
          });
          reportIfEmpty(slotKey);
        };
        sr.onend = done;
        sr.onerror = done;
        const timerId = window.setTimeout(done, 2500);
        pendingFinalizerRef.current = { slotKey, sr, timerId };
        try {
          sr.stop();
        } catch {
          done();
        }
        return;
      }

      if (slotKey) {
        commitPendingInterim(slotKey);
        reportIfEmpty(slotKey);
      }
      sr.onend = null;
      sr.onerror = null;
      sr.onresult = null;
      try {
        sr.stop();
      } catch {
        // Ignore already-stopped recognition
      }
    },
    [clearSttRestartTimer, commitPendingInterim, flushPendingFinalizer]
  );

  const releaseRecordedUrls = useCallback((keys?: Iterable<string>) => {
    if (!keys) {
      Object.values(recordedUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      recordedUrlsRef.current = {};
      setRecordedUrlsBySlot({});
      return;
    }
    const keySet = new Set(keys);
    setRecordedUrlsBySlot((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const k of keySet) {
        if (next[k]) {
          URL.revokeObjectURL(next[k]);
          delete next[k];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  // Safe resource cleanup on unmount (closes AudioContext, revokes all blob URLs, guards recorder.state)
  useEffect(() => {
    return () => {
      unlockTokenRef.current += 1;
      clearHandoffTimer();
      releaseWarmStream();
      promptAudioRef.current?.pause();
      flushPendingFinalizer();
      stopRecognition(false);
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
      Object.values(recordedUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      recordedUrlsRef.current = {};
    };
  }, [flushPendingFinalizer, stopRecognition, stopAudioMeter, clearHandoffTimer, releaseWarmStream]);

  // Pause examiner audio and cancel in-flight guided states when changing part
  useEffect(() => {
    unlockTokenRef.current += 1;
    clearHandoffTimer();
    promptAudioRef.current?.pause();
    setPlayingAudioUrl(null);
    setAudioTime(0);
    setAudioDur(0);
    setAudioErr(null);
    setCustomFollowUp(null);
    setLastCompletedMsg(null);
    releaseWarmStream();
    if (recordingRef.current) {
      stopRecording(true);
    } else if (guidedStageRef.current !== 'manual') {
      setGuidedStage('ready');
    }
    autoMicOnPrepEndRef.current = false;
    skipPrepToSpeakRef.current = false;
    setCueRunning(false);
    setAutoNextCountdown(null);
    setAutoNextSlotKey(null);
    if (activePartNum === 2) {
      const hasSavedP2 = Boolean((transcriptsRef.current.p2 ?? '').trim() || (notes.p2 ?? '').trim());
      setP2CueRevealed(hasSavedP2 || guidedStageRef.current === 'manual');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePartNum]);

  // 5-second auto-advance countdown after clicking Stop on Part 1 / Part 3 (cancelled if user replays, edits, or taps Stay)
  useEffect(() => {
    if (autoNextCountdown === null) return;
    if (autoNextCountdown <= 0) {
      const sourceKey = autoNextSlotKey;
      setAutoNextCountdown(null);
      setAutoNextSlotKey(null);
      const idx = sourceKey ? partSlots.findIndex((s) => s.key === sourceKey) : activeSlotIdx;
      const next = idx >= 0 ? partSlots[idx + 1] : undefined;
      if (next) {
        if (!prefersManualRef.current) {
          launchCountdownForSlot(next);
        } else {
          setActiveQKey(next.key);
          setLastCompletedMsg(null);
        }
      }
      return;
    }
    const id = window.setTimeout(() => {
      setAutoNextCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoNextCountdown, autoNextSlotKey, partSlots]);

  // 3 → 2 (checkered flags wave + whistle) → 1 → start question audio (or Part 2 prep) → auto mic!
  useEffect(() => {
    if (guidedStage !== 'countdown') return;

    if (guidedCountdown === 2 && !whistlePlayedRef.current) {
      whistlePlayedRef.current = true;
      playRaceWhistle(soundEnabled);
    }

    if (guidedCountdown <= 0) {
      const url = activeSlotUrlRef.current;
      if (activePartNumRef.current === 2 && !customFollowUp) {
        if (skipPrepToSpeakRef.current) {
          skipPrepToSpeakRef.current = false;
          setP2CueRevealed(true);
          autoMicOnPrepEndRef.current = false;
          setCueStage('speak');
          setCueSecLeft(PART2_CUE_SPEAK_SEC);
          setCueRunning(true);
          setGuidedStage('recording');
          void startRecording(true);
          return;
        }
        // Part 2: keep Cue Card sealed until British examiner briefing finishes!
        const briefingUrl = getPart2BriefingUrl();
        const el = promptAudioRef.current;
        if (!el) {
          revealCueCardAndStartSilentPrep();
          return;
        }
        setAudioErr(null);
        setAudioTime(0);
        setP2CueRevealed(false);
        el.src = briefingUrl;
        el.muted = false;
        el.currentTime = 0;
        el.playbackRate = 1;
        setGuidedStage('briefing');
        el.play()
          .then(() => {
            setPlayingAudioUrl(briefingUrl);
          })
          .catch(() => {
            revealCueCardAndStartSilentPrep(
              'Briefing audio could not auto-play here — Cue Card revealed & silent 1-min prep started!'
            );
          });
        return;
      }
      if (!url) {
        setGuidedStage('recording');
        void startRecording(true);
        return;
      }
      const el = promptAudioRef.current;
      if (!el) {
        setGuidedStage('recording');
        void startRecording(true);
        return;
      }
      setAudioErr(null);
      setAudioTime(0);
      if (el.src !== url) el.src = url;
      el.muted = false;
      el.currentTime = 0;
      el.playbackRate = audioSpeed;
      setGuidedStage('asking');
      el.play()
        .then(() => {
          setPlayingAudioUrl(url);
          if (activeSlotKeyRef.current) {
            const key = activeSlotKeyRef.current;
            setPlayedMap((prev) => ({ ...prev, [key]: true }));
          }
        })
        .catch(() => {
          setAudioErr('Examiner audio could not auto-play here. Tap Play Audio or Start Mic Now below.');
        });
      return;
    }

    const id = window.setTimeout(() => {
      setGuidedCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guidedStage, guidedCountdown, soundEnabled, customFollowUp, audioSpeed]);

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

  function cancelAutoNext() {
    setAutoNextCountdown(null);
    setAutoNextSlotKey(null);
  }

  /** Pre-unlock the shared <audio> element inside a user gesture to prevent Part 1/3 NotAllowedError on autoplay. */
  function preUnlockExaminerAudio(targetUrl: string, token: number) {
    const el = promptAudioRef.current;
    if (!el || !targetUrl) return;
    if (el.src !== targetUrl) el.src = targetUrl;
    el.muted = true;
    el.play()
      .then(() => {
        if (unlockTokenRef.current === token && guidedStageRef.current === 'countdown') {
          el.pause();
          el.currentTime = 0;
        }
        el.muted = false;
      })
      .catch(() => {
        el.muted = false;
      });
  }

  /** Jump straight into the 3-2-1 waving-flags countdown for the next question (no extra Resume click!). */
  function launchCountdownForSlot(next: SpeakingSlot) {
    skipPrepToSpeakRef.current = false;
    const token = (unlockTokenRef.current += 1);
    clearHandoffTimer();
    releaseWarmStream();
    promptAudioRef.current?.pause();
    setPlayingAudioUrl(null);
    setAudioTime(0);
    setAudioDur(0);
    setAudioErr(null);
    setLastCompletedMsg(null);
    activeSlotUrlRef.current = next.audioUrl ?? '';
    activeSlotKeyRef.current = next.key;
    if (next.audioUrl) {
      preUnlockExaminerAudio(next.audioUrl, token);
    }
    setActiveQKey(next.key);
    whistlePlayedRef.current = false;
    setGuidedCountdown(3);
    setGuidedStage('countdown');
  }

  function selectQuestionSlot(key: string) {
    if (key === activeSlot?.key && guidedStage !== 'manual') return;
    const wasActive = recordingRef.current || guidedStageRef.current === 'paused-rec' || guidedStageRef.current === 'asking';
    cancelAutoNext();
    unlockTokenRef.current += 1;
    clearHandoffTimer();
    promptAudioRef.current?.pause();
    setPlayingAudioUrl(null);
    setAudioTime(0);
    setAudioDur(0);
    setAudioErr(null);
    if (recordingRef.current) {
      stopRecording(guidedStageRef.current === 'manual');
    }
    releaseWarmStream();
    if (wasActive && !prefersManualRef.current) {
      const target = partSlots.find((s) => s.key === key);
      if (target) {
        launchCountdownForSlot(target);
        return;
      }
    }
    setActiveQKey(key);
    if (guidedStageRef.current !== 'manual') {
      setGuidedStage('ready');
    }
  }

  function handleNextQuestion(autoPlay = false) {
    if (!activeSlot || partSlots.length === 0) return;
    const idx = partSlots.findIndex((s) => s.key === activeSlot.key);
    const next = partSlots[idx + 1];
    if (!next) return;
    cancelAutoNext();
    if (!prefersManualRef.current && guidedStageRef.current !== 'manual') {
      launchCountdownForSlot(next);
      return;
    }
    unlockTokenRef.current += 1;
    clearHandoffTimer();
    promptAudioRef.current?.pause();
    setPlayingAudioUrl(null);
    setAudioTime(0);
    setAudioDur(0);
    setActiveQKey(next.key);
    if (autoPlay && next.audioUrl) {
      window.setTimeout(() => toggleExaminerAudio(next.audioUrl, next.key), 80);
    }
  }

  function handleResumeGuided() {
    prefersManualRef.current = false;
    cancelAutoNext();
    warmupAudio(soundEnabled);
    setAudioErr(null);
    setMicError(null);

    if (guidedStage === 'paused-ask') {
      const el = promptAudioRef.current;
      const resumeStage = pausedAudioStageRef.current;
      const expectedUrl = resumeStage === 'briefing' ? getPart2BriefingUrl() : activeSlot?.audioUrl ?? '';
      if (el && expectedUrl) {
        el.muted = false;
        setGuidedStage(resumeStage);
        el.play()
          .then(() => setPlayingAudioUrl(expectedUrl))
          .catch(() => {
            if (resumeStage === 'briefing') {
              revealCueCardAndStartSilentPrep();
            } else {
              setAudioErr('Could not resume examiner audio. Tap Start Mic Now below.');
            }
          });
      } else if (resumeStage === 'briefing') {
        revealCueCardAndStartSilentPrep();
      } else {
        setGuidedStage('recording');
        void startRecording(true);
      }
      return;
    }

    if (guidedStage === 'paused-rec') {
      togglePauseRecording();
      return;
    }

    // Fresh guided start: pre-unlock <audio> & warm microphone permission inside user gesture!
    const token = (unlockTokenRef.current += 1);
    const targetUrl = activePartNum === 2 && !customFollowUp ? getPart2BriefingUrl() : activeSlot?.audioUrl ?? '';
    preUnlockExaminerAudio(targetUrl, token);

    if (captureModeRef.current === 'record' && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && !warmStreamRef.current && !recordingRef.current) {
      const warmTok = (micWarmTokenRef.current += 1);
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          if (
            micWarmTokenRef.current !== warmTok ||
            guidedStageRef.current === 'ready' ||
            guidedStageRef.current === 'manual'
          ) {
            stream.getTracks().forEach((tr) => tr.stop());
            return;
          }
          warmStreamRef.current = stream;
        })
        .catch(() => {
          // Graceful fallback handled cleanly when startRecording triggers
        });
    }

    whistlePlayedRef.current = false;
    setGuidedCountdown(3);
    setGuidedStage('countdown');
  }

  function cancelGuidedToReady() {
    skipPrepToSpeakRef.current = false;
    unlockTokenRef.current += 1;
    clearHandoffTimer();
    releaseWarmStream();
    promptAudioRef.current?.pause();
    setPlayingAudioUrl(null);
    setAudioErr(null);
    if (activePartNum === 2) {
      autoMicOnPrepEndRef.current = false;
      setCueRunning(false);
    }
    setGuidedStage('ready');
  }

  function revealCueCardAndStartSilentPrep(notice?: string) {
    skipPrepToSpeakRef.current = false;
    unlockTokenRef.current += 1;
    clearHandoffTimer();
    promptAudioRef.current?.pause();
    setPlayingAudioUrl(null);
    setAudioTime(0);
    setAudioDur(0);
    setAudioErr(notice ?? null);
    setP2CueRevealed(true);
    autoMicOnPrepEndRef.current = true;
    setCueStage('prep');
    setCueSecLeft(60);
    setCueRunning(true);
    setGuidedStage('prep');
  }

  function startPart2CountdownToSpeak() {
    warmupAudio(soundEnabled);
    unlockTokenRef.current += 1;
    clearHandoffTimer();
    promptAudioRef.current?.pause();
    setPlayingAudioUrl(null);
    setAudioErr(null);
    setP2CueRevealed(true);
    autoMicOnPrepEndRef.current = false;
    setCueRunning(false);
    skipPrepToSpeakRef.current = true;
    whistlePlayedRef.current = false;
    setGuidedCountdown(3);
    setGuidedStage('countdown');
  }

  function skipToMicNow() {
    skipPrepToSpeakRef.current = false;
    unlockTokenRef.current += 1;
    clearHandoffTimer();
    promptAudioRef.current?.pause();
    setPlayingAudioUrl(null);
    setAudioErr(null);
    if (activePartNum === 2 && !customFollowUp) {
      setP2CueRevealed(true);
      autoMicOnPrepEndRef.current = false;
      setCueStage('speak');
      setCueSecLeft(PART2_CUE_SPEAK_SEC);
      setCueRunning(true);
    }
    setGuidedStage('recording');
    void startRecording(true);
  }

  function switchToManualMode() {
    skipPrepToSpeakRef.current = false;
    prefersManualRef.current = true;
    cancelAutoNext();
    unlockTokenRef.current += 1;
    clearHandoffTimer();
    releaseWarmStream();
    promptAudioRef.current?.pause();
    setPlayingAudioUrl(null);
    setAudioErr(null);
    autoMicOnPrepEndRef.current = false;
    if (activePartNum === 2) {
      setP2CueRevealed(true);
    }
    setGuidedStage('manual');
  }

  function startSpeechRecognition(slotKey: string, seedText: string, resetRetryCount = true): boolean {
    const SpeechCtor = getSpeechCtor();

    if (!SpeechCtor) {
      setSttActive(false);
      setSttNotice('Live speech-to-text is unavailable in this browser. Switch to Record mode or type your answer below.');
      setSttCanSwitchRecord(true);
      sttErrorShownRef.current = true;
      return false;
    }

    // Browsers only allow one active SpeechRecognition at a time -> flush any background finalizer cleanly first!
    clearSttRestartTimer();
    flushPendingFinalizer();
    stopRecognition(false);
    sttBaseRef.current = seedText.trim();
    sttActiveSlotRef.current = slotKey;
    sttInterimRef.current = { slotKey, text: '' };
    sttGotResultRef.current = false;
    if (resetRetryCount) {
      sttFailCountRef.current = 0;
      sttErrorShownRef.current = false;
      setSttCanSwitchRecord(false);
      setSttNotice(null);
    }
    setLiveInterim(null);
    sttWantedRef.current = true;

    try {
      const sr = new SpeechCtor();
      sr.lang = resolveAutoSttLang();
      sr.continuous = true;
      sr.interimResults = true;
      sr.maxAlternatives = 1;
      sr.onresult = (ev) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = 0; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) finalChunk += `${r[0].transcript} `;
          else interimChunk += `${r[0].transcript} `;
        }
        const committed = `${sttBaseRef.current ? sttBaseRef.current + ' ' : ''}${finalChunk}`
          .replace(/\s+/g, ' ')
          .trim();
        const interim = interimChunk.replace(/\s+/g, ' ').trim();
        if (finalChunk.trim() || interim) {
          sttGotResultRef.current = true;
          sttFailCountRef.current = 0;
        }
        sttInterimRef.current = { slotKey, text: interim };
        setLiveInterim(interim ? { slotKey, text: interim } : null);
        setTranscripts((prev) => {
          if ((prev[slotKey] ?? '') === committed) return prev;
          return { ...prev, [slotKey]: committed };
        });
      };
      sr.onerror = (ev) => {
        const code = ev.error ?? '';
        if (FATAL_STT_ERRORS.has(code)) {
          sttWantedRef.current = false;
          sttErrorShownRef.current = true;
          clearSttRestartTimer();
          setSttActive(false);
          setSttCanSwitchRecord(true);
          if (code === 'not-allowed' || code === 'service-not-allowed') {
            setSttNotice('Microphone permission denied for Live Transcript. Allow mic access in browser settings, or switch to Record / type below.');
          } else if (code === 'audio-capture') {
            setSttNotice('Microphone is busy or blocked for Live Transcript. Close other apps using the mic, or switch to Record / type below.');
          } else {
            setSttNotice('Speech service could not connect (check internet). Tap Retry or switch to Record / type below.');
          }
        } else {
          setSttActive(false);
        }
      };
      sr.onend = () => {
        setSttActive(false);
        if (!sttWantedRef.current || !recordingRef.current) return;
        commitPendingInterim(slotKey);

        // Fresh instance + Jumpinto-style jittered restart (100-300ms) or backoff (300ms * attempt, max 4)
        let delayMs: number;
        if (sttGotResultRef.current) {
          sttFailCountRef.current = 0;
          delayMs = 100 + Math.random() * 200;
        } else {
          sttFailCountRef.current += 1;
          if (sttFailCountRef.current > MAX_STT_EMPTY_RESTARTS) {
            sttWantedRef.current = false;
            sttErrorShownRef.current = true;
            setSttCanSwitchRecord(true);
            setSttNotice('Live Transcript is not responding on this device. Switch to Record mode or type your answer below.');
            return;
          }
          delayMs = 300 * sttFailCountRef.current;
        }

        clearSttRestartTimer();
        sttRestartTimerRef.current = window.setTimeout(() => {
          sttRestartTimerRef.current = null;
          if (!sttWantedRef.current || !recordingRef.current || captureModeRef.current !== 'live') return;
          const latestSeed = (transcriptsRef.current[slotKey] ?? '').trim();
          startSpeechRecognition(slotKey, latestSeed, false);
        }, delayMs);
      };
      sr.start();
      sttRef.current = sr;
      setSttActive(true);
      return true;
    } catch {
      sttWantedRef.current = false;
      sttErrorShownRef.current = true;
      setSttActive(false);
      setSttCanSwitchRecord(true);
      setSttNotice('Live Transcript could not start automatically. Tap Start Recording (or switch to Record mode / type below).');
      return false;
    }
  }

  async function startRecording(useWarmStream = false) {
    setMicError(null);
    setSttNotice(null);
    setSttCanSwitchRecord(false);
    sttErrorShownRef.current = false;

    const slotKey = currentSlotKey;
    recordSlotKeyRef.current = slotKey;
    stoppedSecRef.current = 0;

    // MODE 1 (Default — Jumpinto parity): SpeechRecognition ALONE. Never opens getUserMedia/MediaRecorder so Android Chrome never locks the mic!
    if (captureModeRef.current === 'live') {
      releaseWarmStream();
      setRecordSec(0);
      recordSecRef.current = 0;
      wrapupChimedRef.current = false;
      cancelAutoNext();
      setLastCompletedMsg(null);
      setRecordPaused(false);
      const ok = startSpeechRecognition(slotKey, transcriptsRef.current[slotKey] ?? '', true);
      if (ok) {
        recordingRef.current = true;
        setRecording(true);
        if (guidedStageRef.current !== 'manual') {
          setGuidedStage('recording');
        }
      } else {
        recordingRef.current = false;
        setRecording(false);
        setGuidedStage('manual');
      }
      return;
    }

    // MODE 2 (Fallback — Record audio only): MediaRecorder ALONE. Never opens SpeechRecognition alongside it!
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      releaseWarmStream();
      setMicError('Microphone recording is unavailable in this browser. Type or paste your spoken answer below for review.');
      setGuidedStage('manual');
      return;
    }

    try {
      const candidate = useWarmStream ? warmStreamRef.current : null;
      warmStreamRef.current = null;
      const warmIsLive = candidate && candidate.getTracks().some((t) => t.readyState === 'live');
      const stream = warmIsLive ? candidate : await navigator.mediaDevices.getUserMedia({ audio: true });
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

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedUrlsBySlot((prev) => {
          if (prev[slotKey]) URL.revokeObjectURL(prev[slotKey]);
          return { ...prev, [slotKey]: url };
        });
        const elapsed = Math.max(1, stoppedSecRef.current || recordSecRef.current);
        setDurations((prev) => ({ ...prev, [slotKey]: elapsed }));
        stopAudioMeter();
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };

      setRecordSec(0);
      recordSecRef.current = 0;
      wrapupChimedRef.current = false;
      cancelAutoNext();
      setLastCompletedMsg(null);
      setRecordPaused(false);
      recorder.start();
      recordingRef.current = true;
      setRecording(true);
      if (guidedStageRef.current !== 'manual') {
        setGuidedStage('recording');
      }
    } catch {
      releaseWarmStream();
      stopAudioMeter();
      setMicError('Microphone permission denied or unavailable. You can still type or paste your spoken answer below for instant feedback.');
      setGuidedStage('manual');
    }
  }

  function togglePauseRecording() {
    if (captureModeRef.current === 'live') {
      if (!recordPaused) {
        stopRecognition(true, 0);
        setRecordPaused(true);
        if (guidedStageRef.current === 'recording') {
          setGuidedStage('paused-rec');
        }
      } else {
        setRecordPaused(false);
        if (guidedStageRef.current === 'paused-rec') {
          setGuidedStage('recording');
        }
        startSpeechRecognition(
          recordSlotKeyRef.current,
          transcriptsRef.current[recordSlotKeyRef.current] ?? '',
          true
        );
      }
      return;
    }

    const rec = recorderRef.current;
    if (!rec) return;
    if (!recordPaused && rec.state === 'recording' && typeof rec.pause === 'function') {
      rec.pause();
      setRecordPaused(true);
      setMicLevel(0);
      if (guidedStageRef.current === 'recording') {
        setGuidedStage('paused-rec');
      }
    } else if (recordPaused && rec.state === 'paused' && typeof rec.resume === 'function') {
      rec.resume();
      setRecordPaused(false);
      if (guidedStageRef.current === 'paused-rec') {
        setGuidedStage('recording');
      }
    }
  }

  function stopRecording(enterManual = true, flushTranscriptInBg = true, offerAutoNext = false) {
    const elapsed = Math.max(1, recordSecRef.current);
    const activeKey = recordSlotKeyRef.current || currentSlotKey;
    stoppedSecRef.current = elapsed;
    recordingRef.current = false;

    if (captureModeRef.current === 'live') {
      // Save real speaking duration immediately in Live Transcript mode (no MediaRecorder onstop!)
      if (activeKey) {
        setDurations((prev) => ({ ...prev, [activeKey]: elapsed }));
      }
      stopRecognition(flushTranscriptInBg, elapsed);
    } else {
      stopRecognition(false, 0);
    }

    releaseWarmStream();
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
    wrapupChimedRef.current = false;
    if (enterManual) {
      setGuidedStage('manual');
    }
    if (offerAutoNext && hasNextQuestion && !customFollowUp && activePartNum !== 2 && activeSlot) {
      setAutoNextSlotKey(activeSlot.key);
      setAutoNextCountdown(5);
    }
  }

  function stopAndNextQuestion() {
    cancelAutoNext();
    // Let the finished question's transcript finish finalizing in the background while jumping to the next Q!
    stopRecording(false, true, false);
    if (!activeSlot || partSlots.length === 0) {
      setLastCompletedMsg(`Part ${activePartNum} saved! Tap ${activePartNum === 3 ? 'Submit' : 'Unlock Review'} when ready.`);
      setGuidedStage('manual');
      return;
    }
    const idx = partSlots.findIndex((s) => s.key === activeSlot.key);
    const next = partSlots[idx + 1];
    if (!next) {
      setLastCompletedMsg(`All ${partSlots.length} Part ${activePartNum} questions recorded! Tap ${activePartNum === 3 ? 'Submit' : 'Unlock Review'} below.`);
      setGuidedStage('manual');
      return;
    }
    if (!prefersManualRef.current) {
      launchCountdownForSlot(next);
    } else {
      unlockTokenRef.current += 1;
      clearHandoffTimer();
      setActiveQKey(next.key);
      setGuidedStage('manual');
    }
  }

  async function runSpeakingEvaluation() {
    const evalPart = activePartNum;
    const latestTranscripts = transcriptsRef.current;
    const textToGrade = customFollowUp
      ? (latestTranscripts.fu ?? '').trim()
      : activePartNum === 2
        ? (latestTranscripts.p2 ?? '').trim()
        : partSlots
            .map((s) => {
              const ans = (latestTranscripts[s.key] ?? '').trim();
              return ans ? `Q: ${splitPromptHints(s.prompt).main}\nA: ${ans}` : '';
            })
            .filter(Boolean)
            .join('\n\n') || (latestTranscripts[currentSlotKey] ?? '').trim();
    const wc = textToGrade ? textToGrade.split(/\s+/).filter(Boolean).length : 0;

    if (wc < 8) {
      setDrawerTarget(evalPart);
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

    setDrawerTarget(evalPart);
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
      testId: safeTestId,
      subPart: `part${evalPart}` as 'part1' | 'part2' | 'part3',
      title: `Part ${evalPart} · ${activeTopic}`,
      mode,
      timestamp: Date.now(),
      band: res.result.overall_band,
      durationSec: durationForEval,
      aiSummary: res.result,
    });
  }

  /** Evaluates all 3 Speaking parts together for one official 4-criterion final IELTS band score! */
  async function runFullSpeakingEvaluation() {
    const latestTranscripts = transcriptsRef.current;
    const sections: string[] = [];
    const combinedPrompts: string[] = [];
    let totalDuration = 0;

    for (const p of parts) {
      if (p.partNumber === 2) {
        const cueTopic = p.topics[0];
        const ans = (latestTranscripts.p2 ?? '').trim();
        if (cueTopic) {
          combinedPrompts.push(`Part 2 Cue Card: ${cueTopic.title}`);
        }
        if (ans) {
          sections.push(
            `=== PART 2 (Cue Card: ${cueTopic?.title ?? 'Long Turn'}) ===\n${cueTopic ? `Cue points: ${cueTopic.items.join('; ')}\n` : ''}A: ${ans}`
          );
          totalDuration += durations.p2 ?? 0;
        }
      } else {
        const slots = makePartSlots(p);
        const answeredLines: string[] = [];
        for (const s of slots) {
          const cleanQ = splitPromptHints(s.prompt).main;
          if (combinedPrompts.length < 10) combinedPrompts.push(`P${p.partNumber}: ${cleanQ}`);
          const ans = (latestTranscripts[s.key] ?? '').trim();
          if (ans) {
            answeredLines.push(`Q: ${cleanQ}\nA: ${ans}`);
            totalDuration += durations[s.key] ?? 0;
          }
        }
        if (answeredLines.length > 0) {
          const topicsLabel = p.topics.map((t) => t.title).filter(Boolean).join(' / ');
          sections.push(`=== PART ${p.partNumber} (${topicsLabel}) ===\n${answeredLines.join('\n\n')}`);
        }
      }
    }

    const fullText = sections.join('\n\n').trim().slice(0, 11800);
    const fullWc = fullText ? fullText.split(/\s+/).filter(Boolean).length : 0;
    setDrawerTarget('full');
    setDrawerOpen(true);

    if (fullWc < 8) {
      setAiErrors((prev) => ({
        ...prev,
        full: {
          code: 'TOO_SHORT',
          message: 'Answer at least 8 words across Parts 1–3 before requesting your full exam band score.',
        },
      }));
      return;
    }

    setAiLoadingPart('full');
    setAiErrors((prev) => ({ ...prev, full: undefined }));
    const durationForEval = totalDuration >= 10 ? Math.min(900, totalDuration) : Math.max(30, Math.round((fullWc / 130) * 60));

    const res = await evaluateSpeakingWithAi({
      part: 'full',
      topic: 'Full IELTS Speaking Test (Parts 1–3)',
      prompts: combinedPrompts.slice(0, 10),
      transcript: fullText,
      durationSeconds: durationForEval,
      wordCount: fullWc,
    });

    setAiLoadingPart((curr) => (curr === 'full' ? null : curr));
    if (!res.ok) {
      setAiErrors((prev) => ({ ...prev, full: { code: res.code, message: res.message } }));
      return;
    }
    setFullResult(res.result);
    playSoftCue('submit', soundEnabled);
    onRecordAttempt({
      id: `att-s-full-${Date.now()}`,
      skill: 'speaking',
      testId: safeTestId,
      subPart: 'full',
      title: 'Full Speaking Test · Parts 1–3',
      mode,
      timestamp: Date.now(),
      band: res.result.overall_band,
      durationSec: durationForEval,
      aiSummary: res.result,
    });
  }

  function handleViewReview() {
    setDrawerTarget(activePartNum);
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
    releaseRecordedUrls(keysToDrop);
    if (activePartNum === 2) {
      setCueStage('idle');
      setCueRunning(false);
      setCueSecLeft(60);
      setP2CueRevealed(false);
    }
    setCustomFollowUp(null);
    setLastCompletedMsg(null);
    cancelAutoNext();
    setDrawerOpen(false);
    cancelGuidedToReady();
  }

  function clearAllSpeaking(removeHistory = false) {
    flushPendingFinalizer();
    if (recording) stopRecording(false, false);
    setNotes({});
    setTranscripts({});
    setDurations({});
    setPlayedMap({});
    setAiResults({});
    setFullResult(null);
    setAiErrors({});
    setAiLoadingPart(null);
    setCueStage('idle');
    setCueRunning(false);
    setCueSecLeft(60);
    setP2CueRevealed(false);
    setCustomFollowUp(null);
    setLastCompletedMsg(null);
    cancelAutoNext();
    setDrawerOpen(false);
    releaseRecordedUrls();
    setRecordSec(0);
    cancelGuidedToReady();
    clearSpeakingCacheKeys(safeTestId);
    if (removeHistory) onClearHistory?.();
  }

  const activeResult = aiResults[activePartNum] ?? null;
  const aiLoading = aiLoadingPart === activePartNum || aiLoadingPart === 'full';
  const drawerResult = drawerTarget === 'full' ? fullResult : aiResults[drawerTarget] ?? null;
  const drawerError = aiErrors[drawerTarget] ?? null;
  const drawerLoading = aiLoadingPart === drawerTarget;

  const partCompletionStats = useMemo(() => {
    const map: Record<1 | 2 | 3, { total: number; answered: number; words: number; firstEmptyKey: string | null; firstEmptyNum: number; audioOnlyEmpty: boolean }> = {
      1: { total: 0, answered: 0, words: 0, firstEmptyKey: null, firstEmptyNum: 0, audioOnlyEmpty: false },
      2: { total: 1, answered: 0, words: 0, firstEmptyKey: 'p2', firstEmptyNum: 1, audioOnlyEmpty: false },
      3: { total: 0, answered: 0, words: 0, firstEmptyKey: null, firstEmptyNum: 0, audioOnlyEmpty: false },
    };
    for (const p of parts) {
      if (p.partNumber === 2) {
        const txt = (transcripts.p2 ?? '').trim();
        const words = txt ? txt.split(/\s+/).filter(Boolean).length : 0;
        map[2] = {
          total: 1,
          answered: txt ? 1 : 0,
          words,
          firstEmptyKey: txt ? null : 'p2',
          firstEmptyNum: txt ? 0 : 1,
          audioOnlyEmpty: !txt && (durations.p2 ?? 0) > 0,
        };
      } else {
        const slots = makePartSlots(p);
        let answered = 0;
        let words = 0;
        let firstEmptyKey: string | null = null;
        let firstEmptyNum = 0;
        let audioOnlyEmpty = false;
        slots.forEach((s, idx) => {
          const txt = (transcripts[s.key] ?? '').trim();
          if (txt) {
            answered += 1;
            words += txt.split(/\s+/).filter(Boolean).length;
          } else {
            if (!firstEmptyKey) {
              firstEmptyKey = s.key;
              firstEmptyNum = idx + 1;
            }
            if ((durations[s.key] ?? 0) > 0) audioOnlyEmpty = true;
          }
        });
        map[p.partNumber] = {
          total: slots.length,
          answered,
          words,
          firstEmptyKey,
          firstEmptyNum,
          audioOnlyEmpty,
        };
      }
    }
    return map;
  }, [parts, transcripts, durations]);

  const activePartStats = partCompletionStats[activePartNum];
  const activePartAllAnswered = activePartStats.total > 0 && activePartStats.answered >= activePartStats.total;
  const allThreePartsAnswered = parts.every((p) => {
    const st = partCompletionStats[p.partNumber];
    return st.total > 0 && st.answered >= st.total;
  });
  const totalTestWords = parts.reduce((sum, p) => sum + partCompletionStats[p.partNumber].words, 0);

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
      Object.keys(recordedUrlsBySlot).length > 0,
    [transcripts, notes, aiResults, recordedUrlsBySlot]
  );

  const partNums = parts.map((p) => p.partNumber);
  const currentIdx = partNums.indexOf(activePartNum);
  const nextPartNum = currentIdx >= 0 && currentIdx < partNums.length - 1 ? partNums[currentIdx + 1] : null;
  const activeSlotIdx = activeSlot ? partSlots.findIndex((s) => s.key === activeSlot.key) : -1;
  const hasNextQuestion = activeSlotIdx >= 0 && activeSlotIdx < partSlots.length - 1;
  const activeRecordedUrl = recordedUrlsBySlot[currentSlotKey] ?? null;
  const finalizingCount = Object.keys(finalizingSlots).length;

  // Official IELTS per-question / per-part pacing target -> red glow + wiggle Stop / Next Q!
  const timingSpec = useMemo(
    () => getSpeakingTimingSpec(activePartNum, Boolean(customFollowUp)),
    [activePartNum, customFollowUp]
  );
  const pacePhase = useMemo(
    () => getSpeakingPacePhase(recordSec, timingSpec),
    [recordSec, timingSpec]
  );
  const isWrapupAlert = recording && !recordPaused && pacePhase === 'wrapup';
  const paceMessage = useMemo(
    () => getSpeakingPaceMessage(recordSec, timingSpec, hasNextQuestion && !customFollowUp && activePartNum !== 2),
    [recordSec, timingSpec, hasNextQuestion, customFollowUp, activePartNum]
  );

  // Fire one gentle wrap-up chime when crossing the official IELTS target threshold
  useEffect(() => {
    if (!recording || recordPaused) return;
    if (pacePhase === 'wrapup' && !wrapupChimedRef.current) {
      wrapupChimedRef.current = true;
      playSoftCue('tick', soundEnabled);
    }
  }, [recording, recordPaused, pacePhase, soundEnabled]);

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
        ? 'Long turn cue card · 1m prep → 2:15 speaking (red after 2:00).'
        : 'Two-way discussion · expand with reasons and examples.';

  return (
    <div className={`mx-auto max-w-[1440px] px-3 py-3 sm:px-6 sm:py-4 md:pb-20 ${isDragging ? 'select-none' : ''}`}>
      <audio
        ref={promptAudioRef}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          setAudioDur(Number.isFinite(d) && d > 0 ? d : 0);
        }}
        onTimeUpdate={(e) => setAudioTime(e.currentTarget.currentTime || 0)}
        onEnded={() => {
          setPlayingAudioUrl(null);
          if (guidedStageRef.current === 'briefing') {
            // Briefing finished -> float the Cue Card in & start silent 1-minute preparation!
            revealCueCardAndStartSilentPrep();
            return;
          }
          if (guidedStageRef.current === 'asking') {
            clearHandoffTimer();
            handoffTimerRef.current = window.setTimeout(() => {
              handoffTimerRef.current = null;
              if (guidedStageRef.current !== 'asking') return;
              playSoftCue('tick', soundEnabled);
              setGuidedStage('recording');
              void startRecording(true);
            }, 280);
            return;
          }
          if (autoPlayNext && hasNextQuestion && activeSlot) {
            handleNextQuestion(true);
          }
        }}
        onError={() => {
          setPlayingAudioUrl(null);
          if (guidedStageRef.current === 'briefing') {
            revealCueCardAndStartSilentPrep(
              'Briefing audio unavailable offline — Cue Card revealed & silent 1-min prep started!'
            );
            return;
          }
          setAudioErr(
            guidedStageRef.current === 'asking'
              ? 'Examiner audio could not load. Tap Start Mic Now to answer right away.'
              : 'Examiner audio could not be loaded. Tap retry once online.'
          );
        }}
      />

      {/* Slim Ordered Part Switcher Toolbar (single sleek row on mobile & desktop!) */}
      <div className="mc-card mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl p-2.5 sm:mb-4 sm:px-3.5 sm:py-2.5">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Speaking parts">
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
                className="font-display inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold whitespace-nowrap transition sm:text-sm"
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
                className="font-mono-num inline-flex min-h-[36px] min-w-[40px] items-center justify-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition hover:opacity-90"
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
          <span className="ml-1 hidden text-xs font-semibold sm:inline" style={{ color: 'var(--mc-muted)' }}>
            {partSubtitle}
          </span>
        </div>

        <div className="flex items-center justify-end gap-2">
          {activePartNum !== 2 && !customFollowUp && (
            <button
              type="button"
              onClick={() => setAudioSpeed((s) => (s === 1 ? 0.85 : 1))}
              aria-label="Toggle examiner voice speed"
              className="font-mono-num min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-85"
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
          className="mc-card mc-enter mc-desktop-split min-w-0 space-y-4 rounded-2xl p-3.5 sm:p-5 lg:shrink-0"
          style={{ ['--mc-split' as string]: `${splitPct}%`, maxWidth: '100%' }}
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
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold"
                  style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                >
                  <X className="h-3 w-3" />
                  <span>Back to Part {activePartNum}</span>
                </button>
              </div>
              <div
                className="rounded-xl border p-4 text-sm font-bold leading-relaxed"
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
                {p2CueRevealed ? (
                  <div
                    className="mc-cue-float-in mt-2.5 rounded-2xl border-2 p-5 shadow-md"
                    style={{
                      borderColor: 'color-mix(in srgb, var(--mc-speaking) 45%, var(--mc-border))',
                      backgroundColor: 'var(--mc-bg)',
                    }}
                  >
                    <h1 className="font-display text-lg font-extrabold leading-snug sm:text-lg" style={{ color: 'var(--mc-text)' }}>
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
                ) : (
                  <div
                    className="mt-2.5 flex min-h-[210px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center"
                    style={{
                      borderColor: 'color-mix(in srgb, var(--mc-speaking) 40%, var(--mc-border))',
                      backgroundColor: 'var(--mc-bg)',
                    }}
                  >
                    <Mascot pose={guidedStage === 'briefing' ? 'listening' : 'exam_lock'} size={64} motion="hover" />
                    <div className="space-y-1">
                      <p className="font-display text-sm font-extrabold" style={{ color: 'var(--mc-text)' }}>
                        {guidedStage === 'briefing'
                          ? 'Listening to examiner briefing…'
                          : guidedStage === 'countdown'
                            ? 'Getting your Cue Card ready…'
                            : 'Cue Card sealed until you start'}
                      </p>
                      <p className="mx-auto max-w-xs text-xs leading-relaxed" style={{ color: 'var(--mc-muted)' }}>
                        {guidedStage === 'briefing'
                          ? 'Your topic card will float in the moment the examiner finishes explaining your preparation time.'
                          : 'Press Resume to hear the examiner instructions first — then the card floats in with a silent 1:00 prep timer.'}
                      </p>
                    </div>
                    {guidedStage === 'ready' && (
                      <button
                        type="button"
                        onClick={() => setP2CueRevealed(true)}
                        className="text-xs font-bold underline"
                        style={{ color: 'var(--mc-muted)' }}
                      >
                        Peek card early
                      </button>
                    )}
                  </div>
                )}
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
                      <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                        Part {activePartNum} · {activeSlot.topicTitle} · Q{activeSlotIdx + 1}/{partSlots.length}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {activeSlot.audioUrl && (
                          <button
                            type="button"
                            onClick={() => toggleExaminerAudio(activeSlot.audioUrl, activeSlot.key)}
                            aria-label={isPlaying ? 'Pause examiner audio' : 'Play examiner audio'}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90"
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
                            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition hover:opacity-85"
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
                    <h1 className="font-display mt-2 text-lg font-extrabold leading-snug sm:text-lg" style={{ color: 'var(--mc-text)' }}>
                      {main}
                    </h1>
                    {hints.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {hints.map((h, i) => (
                          <span
                            key={i}
                            className="rounded-full border px-2 py-0.5 text-xs font-bold"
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
                  <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
                    All Questions ({partSlots.filter((s) => Boolean((transcripts[s.key] ?? '').trim())).length}/{partSlots.length} drafted)
                  </p>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--mc-muted)' }}>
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
                        const isFinalizing = Boolean(finalizingSlots[key]);
                        const wasPlayed = Boolean(playedMap[key]);
                        const url = toPlayableAudioUrl(topic.audioKeys[iIdx] ?? '');
                        const isPlaying = Boolean(url) && playingAudioUrl === url;

                        return (
                          <li
                            key={key}
                            onClick={() => selectQuestionSlot(key)}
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
                                    className="ml-1.5 inline-block rounded px-1.5 py-0.5 text-xs font-bold"
                                    style={{ backgroundColor: 'var(--mc-surface)', color: 'var(--mc-muted)' }}
                                  >
                                    {hints.join(' · ')}
                                  </span>
                                )}
                                {isFinalizing && (
                                  <span
                                    className="ml-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-xs font-bold"
                                    style={{ backgroundColor: 'var(--mc-pop-soft)', color: 'var(--mc-pop)' }}
                                  >
                                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                    Transcribing…
                                  </span>
                                )}
                              </span>
                            </div>
                            {url && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  cancelAutoNext();
                                  unlockTokenRef.current += 1;
                                  clearHandoffTimer();
                                  releaseWarmStream();
                                  if (recordingRef.current) stopRecording(true);
                                  prefersManualRef.current = true;
                                  setActiveQKey(key);
                                  activeSlotUrlRef.current = url;
                                  activeSlotKeyRef.current = key;
                                  setGuidedStage('manual');
                                  toggleExaminerAudio(url, key);
                                }}
                                aria-label={isPlaying ? 'Pause question audio' : 'Play question audio'}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-white"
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
                <label className="mb-1 block text-xs font-bold" htmlFor={`sp-note-p${activePartNum}`}>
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

        {/* RIGHT COLUMN: Typing-Skill-style Blurred Flags + Resume Gate -> Question Audio -> Auto Mic */}
        <div className="relative flex min-w-0 flex-1 flex-col gap-4">
          {(guidedStage === 'asking' || guidedStage === 'briefing') && (
            <div
              className="mc-card rounded-2xl border-2 p-4"
              style={{ borderColor: 'var(--mc-speaking)', backgroundColor: 'var(--mc-speaking-soft)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: 'var(--mc-speaking)', color: '#fff' }}
                  >
                    <span className="flex h-4 items-end gap-0.5">
                      {[0, 120, 240, 80].map((delay, i) => (
                        <span
                          key={i}
                          className="mc-voice-bar block h-4 w-1 rounded-full bg-white"
                          style={{ animationDelay: `${delay}ms` }}
                        />
                      ))}
                    </span>
                  </span>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                      {guidedStage === 'briefing' ? 'Examiner briefing…' : 'Examiner speaking…'}
                    </p>
                    <p className="text-xs font-semibold" style={{ color: 'var(--mc-text)' }}>
                      {guidedStage === 'briefing'
                        ? 'Cue Card floats in automatically as soon as this finishes.'
                        : 'Listen carefully — your mic starts automatically when finished.'}
                    </p>
                  </div>
                </div>
                <span
                  className="font-mono-num rounded-lg px-2.5 py-1 text-xs font-extrabold"
                  style={{ backgroundColor: 'var(--mc-surface)', color: 'var(--mc-speaking)' }}
                >
                  {fmtSec(audioTime)}{audioDur > 0 ? ` / ${fmtSec(audioDur)}` : ''}
                </span>
              </div>

              {guidedStage === 'briefing' && (
                <p
                  className="mt-2.5 rounded-xl border px-3 py-2 text-xs leading-relaxed"
                  style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
                >
                  “{PART2_BRIEFING_CAPTION}”
                </p>
              )}

              {audioErr && (
                <p className="mt-2.5 rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-200">
                  {audioErr}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    pausedAudioStageRef.current = guidedStage === 'briefing' ? 'briefing' : 'asking';
                    promptAudioRef.current?.pause();
                    setPlayingAudioUrl(null);
                    setGuidedStage('paused-ask');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition hover:opacity-90"
                  style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
                >
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </button>
                {guidedStage === 'briefing' ? (
                  <button
                    type="button"
                    onClick={() => revealCueCardAndStartSilentPrep()}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold text-white transition hover:opacity-90"
                    style={{ backgroundColor: 'var(--mc-speaking)' }}
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                    <span>Skip to Cue Card</span>
                  </button>
                ) : (
                  <>
                    {audioErr && activeSlotUrlRef.current && (
                      <button
                        type="button"
                        onClick={() => {
                          const el = promptAudioRef.current;
                          const url = activeSlotUrlRef.current;
                          if (!el || !url) return;
                          setAudioErr(null);
                          setAudioTime(0);
                          if (el.src !== url) el.src = url;
                          el.muted = false;
                          el.currentTime = 0;
                          el.playbackRate = audioSpeed;
                          el.play()
                            .then(() => {
                              setPlayingAudioUrl(url);
                              if (activeSlotKeyRef.current) {
                                const key = activeSlotKeyRef.current;
                                setPlayedMap((prev) => ({ ...prev, [key]: true }));
                              }
                            })
                            .catch(() => setAudioErr('Could not play audio. Tap Start Mic Now to answer right away.'));
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-extrabold transition hover:opacity-90"
                        style={{
                          borderColor: 'var(--mc-speaking)',
                          backgroundColor: 'var(--mc-surface)',
                          color: 'var(--mc-speaking)',
                        }}
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>Play Audio</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={skipToMicNow}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold text-white transition hover:opacity-90"
                      style={{ backgroundColor: 'var(--mc-speaking)' }}
                    >
                      <Mic className="h-3.5 w-3.5" />
                      <span>Start Mic Now</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={cancelGuidedToReady}
                  className="ml-auto text-xs font-bold underline"
                  style={{ color: 'var(--mc-muted)' }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {guidedStage === 'prep' && activePartNum === 2 && !customFollowUp && (
            <div
              className="mc-card flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 px-4 py-3"
              style={{ borderColor: 'var(--mc-speaking)', backgroundColor: 'var(--mc-speaking-soft)' }}
            >
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                  1-Min Prep Active
                </p>
                <p className="text-xs font-semibold" style={{ color: 'var(--mc-text)' }}>
                  Jot notes on the left — your mic opens automatically at 0:00.
                </p>
              </div>
              <button
                type="button"
                onClick={startPart2CountdownToSpeak}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold text-white transition hover:opacity-90"
                style={{ backgroundColor: 'var(--mc-speaking)' }}
              >
                <Mic className="h-3.5 w-3.5" />
                <span>Skip Prep → Speak Now</span>
              </button>
            </div>
          )}

          {guidedStage === 'paused-rec' && (
            <div
              className="mc-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3"
              style={{ borderColor: 'var(--mc-brand)', backgroundColor: 'var(--mc-brand-soft)' }}
            >
              <div className="flex items-center gap-2.5">
                <RacingFlags waving={false} size="sm" />
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-brand)' }}>
                    Recording Paused · {fmtSec(recordSec)}
                  </p>
                  <p className="text-xs font-semibold" style={{ color: 'var(--mc-text)' }}>
                    Tap Resume to keep answering, or Stop to save.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResumeGuided}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90"
                  style={{ backgroundColor: 'var(--mc-brand)' }}
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={() => stopRecording(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold"
                  style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
                >
                  <Square className="h-3 w-3" />
                  <span>Stop</span>
                </button>
              </div>
            </div>
          )}

          <div
            className={`flex min-w-0 flex-1 flex-col gap-4 ${
              guidedStage === 'ready' || guidedStage === 'countdown' || guidedStage === 'paused-ask'
                ? 'pointer-events-none select-none opacity-45 blur-[7px]'
                : ''
            }`}
            aria-hidden={guidedStage === 'ready' || guidedStage === 'countdown' || guidedStage === 'paused-ask'}
          >
          {activePartNum === 2 && !customFollowUp && (
            <div className="mc-card rounded-2xl p-4" style={{ borderColor: 'var(--mc-speaking)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                    Part 2 Cue-Card Timer
                  </p>
                  <p className="text-xs" style={{ color: 'var(--mc-muted)' }}>
                    1:00 prep → 2:15 speaking (red &amp; unstable after 2:00)
                  </p>
                </div>
                <span
                  className={`font-mono-num inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-lg font-extrabold transition-colors ${cueStage === 'speak' && cueSecLeft <= 15 ? 'mc-unstable-shake ring-2 ring-red-500/80' : ''}`}
                  style={{
                    backgroundColor: cueStage === 'speak' && cueSecLeft <= 15 ? 'rgba(220,38,38,0.16)' : 'var(--mc-speaking-soft)',
                    color: cueStage === 'speak' && cueSecLeft <= 15 ? '#dc2626' : 'var(--mc-speaking)',
                  }}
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
                    setCueSecLeft(PART2_CUE_SPEAK_SEC);
                    setCueRunning(true);
                  }}
                  className="rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-85"
                  style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                >
                  2:15 Speak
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
                <p className="mt-2 text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                  {cueStage === 'prep' && (cueRunning ? 'Preparation in progress' : 'Preparation paused')}
                  {cueStage === 'speak' && (cueRunning ? 'Speaking turn in progress' : 'Speaking turn paused')}
                  {cueStage === 'done' && 'Time complete — stop recording and review!'}
                </p>
              )}
            </div>
          )}

          {/* Voice Recorder with Official IELTS Pacing Bar, Wrap-Up Glow & Pause/Resume */}
          <div
            className={`mc-card rounded-2xl p-4 transition-[border-color,box-shadow] ${isWrapupAlert ? `mc-rec-wrapup-glow border-2 ${activePartNum === 2 ? 'mc-unstable-shake' : ''}` : ''}`}
            style={
              isWrapupAlert
                ? {
                    borderColor: '#dc2626',
                    backgroundColor: 'color-mix(in srgb, #dc2626 6%, var(--mc-surface))',
                  }
                : undefined
            }
          >
            {guidedStage === 'manual' && !recording && (
              <div className="mb-2.5 flex items-center justify-end gap-2">
                {getSpeechCtor() && (
                  <button
                    type="button"
                    onClick={() => {
                      setCaptureMode((m) => (m === 'live' ? 'record' : 'live'));
                      setSttNotice(null);
                      setSttCanSwitchRecord(false);
                    }}
                    className="rounded-full border px-2.5 py-0.5 text-xs font-bold transition hover:opacity-85"
                    style={{
                      borderColor: 'var(--mc-border)',
                      color: 'var(--mc-muted)',
                    }}
                  >
                    {captureMode === 'live' ? 'Switch to Record' : 'Switch to Live Text'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    cancelAutoNext();
                    prefersManualRef.current = false;
                    releaseWarmStream();
                    setGuidedStage('ready');
                  }}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-extrabold transition hover:opacity-85"
                  style={{
                    borderColor: 'var(--mc-speaking)',
                    backgroundColor: 'var(--mc-speaking-soft)',
                    color: 'var(--mc-speaking)',
                  }}
                >
                  <Play className="h-2.5 w-2.5" />
                  <span>Guided Start</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 transition-transform duration-100 ${recording && !recordPaused && captureMode === 'live' && sttActive ? 'animate-pulse' : ''}`}
                style={{
                  borderColor: recording && !recordPaused ? 'var(--mc-speaking)' : 'var(--mc-border)',
                  backgroundColor: recording && !recordPaused ? 'var(--mc-speaking-soft)' : 'var(--mc-surface-muted)',
                  transform: `scale(${recording && !recordPaused && captureMode === 'record' ? 1 + micLevel * 0.25 : 1})`,
                }}
              >
                <Mic className="h-5 w-5" style={{ color: recording && !recordPaused ? 'var(--mc-speaking)' : 'var(--mc-muted)' }} />
              </div>

              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                {!recording ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void startRecording(false)}
                      className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:opacity-90 sm:text-sm"
                      style={{ backgroundColor: 'var(--mc-speaking)' }}
                    >
                      <Mic className="h-4 w-4 shrink-0" />
                      <span>{activeRecordedUrl || currentRecordedSec > 0 ? 'Record Again' : 'Start Recording'}</span>
                    </button>
                    {(activeRecordedUrl || currentRecordedSec > 0 || currentTranscript.trim().length > 0 || autoNextCountdown !== null) &&
                      hasNextQuestion &&
                      !customFollowUp &&
                      activePartNum !== 2 && (
                        <button
                          type="button"
                          onClick={stopAndNextQuestion}
                          className="relative inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-xl px-4 py-2 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:opacity-90 sm:flex-none sm:text-sm"
                          style={{ backgroundColor: 'var(--mc-brand)' }}
                        >
                          {autoNextCountdown !== null && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-0 left-0 bg-white/25 transition-[width] duration-1000 ease-linear"
                              style={{ width: `${Math.max(0, (autoNextCountdown / 5) * 100)}%` }}
                            />
                          )}
                          <span className="relative z-10">
                            Next Question{autoNextCountdown !== null ? ` (${autoNextCountdown}s)` : ''}
                          </span>
                          <ArrowRight className="relative z-10 h-3.5 w-3.5 shrink-0" />
                        </button>
                      )}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={togglePauseRecording}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold whitespace-nowrap transition hover:opacity-90"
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
                      onClick={() => stopRecording(true, true, true)}
                      className={`font-mono-num inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:bg-rose-700 sm:text-sm ${isWrapupAlert && !(hasNextQuestion && !customFollowUp && activePartNum !== 2) ? 'mc-stop-wiggle ring-2 ring-red-400/80' : ''}`}
                    >
                      <Square className="h-3.5 w-3.5 shrink-0" />
                      <span>Stop ({fmtSec(recordSec)})</span>
                    </button>
                    {hasNextQuestion && !customFollowUp && activePartNum !== 2 && (
                      <button
                        type="button"
                        onClick={stopAndNextQuestion}
                        className={`inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl px-3.5 py-2 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:opacity-90 sm:text-sm ${isWrapupAlert ? 'mc-stop-wiggle ring-2 ring-red-400/80' : ''}`}
                        style={{ backgroundColor: isWrapupAlert ? '#dc2626' : 'var(--mc-brand)' }}
                      >
                        <span>Next Q</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Real-time Word-by-Word Live Caption Stream (Live Text mode only — zero mic conflict on Android Chrome!) */}
            {recording && !recordPaused && captureMode === 'live' && (
              <div
                aria-live="polite"
                className="mt-3 rounded-xl border px-3 py-2 text-xs leading-relaxed sm:text-sm"
                style={{
                  borderColor: 'color-mix(in srgb, var(--mc-speaking) 35%, var(--mc-border))',
                  backgroundColor: 'var(--mc-bg)',
                  color: 'var(--mc-text)',
                }}
              >
                <div className="mb-1 flex items-center justify-between gap-2 text-xs font-extrabold uppercase tracking-wide">
                  <span className="inline-flex items-center gap-1.5" style={{ color: sttActive ? 'var(--mc-reading)' : 'var(--mc-muted)' }}>
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: sttActive ? 'var(--mc-reading)' : 'var(--mc-muted)' }}
                    />
                    <span>{sttActive ? 'Live words' : 'Listening…'}</span>
                  </span>
                </div>
                <p className="m-0 min-h-[1.5rem] break-words">
                  {(() => {
                    const tailWords = currentTranscript.trim().split(/\s+/).filter(Boolean).slice(-22).join(' ');
                    const liveNow = liveInterim?.slotKey === currentSlotKey ? liveInterim.text : '';
                    if (!tailWords && !liveNow) {
                      return (
                        <span className="italic" style={{ color: 'var(--mc-muted)' }}>
                          Speak now — your words will appear here as you say them…
                        </span>
                      );
                    }
                    return (
                      <>
                        {tailWords && <span>{tailWords} </span>}
                        {liveNow && (
                          <span
                            className="rounded px-1 font-semibold"
                            style={{ backgroundColor: 'var(--mc-speaking-soft)', color: 'var(--mc-speaking)' }}
                          >
                            {liveNow}
                          </span>
                        )}
                        <span
                          className="mc-caret ml-0.5 inline-block h-3.5 w-[2px] align-middle rounded-full"
                          style={{ backgroundColor: 'var(--mc-speaking)' }}
                        />
                      </>
                    );
                  })()}
                </p>
              </div>
            )}

            {!recording && autoNextCountdown !== null && hasNextQuestion && (
              <div
                aria-live="polite"
                className="mt-2.5 flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                style={{ backgroundColor: 'var(--mc-brand-soft)', color: 'var(--mc-brand)' }}
              >
                <span>Loading next question in {autoNextCountdown}s…</span>
                <button type="button" onClick={cancelAutoNext} className="underline">
                  Stay here
                </button>
              </div>
            )}

            {/* Official IELTS Per-Question Pacing Bar + Wrap-Up Alert */}
            <div className="mt-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span style={{ color: 'var(--mc-muted)' }}>
                  IELTS Part {timingSpec.part} target: <span className="font-mono-num">{timingSpec.rangeLabel}</span>
                </span>
                <span
                  className="font-mono-num"
                  style={{
                    color:
                      !recording
                        ? 'var(--mc-muted)'
                        : pacePhase === 'wrapup'
                          ? '#dc2626'
                          : pacePhase === 'warn'
                            ? '#b45309'
                            : pacePhase === 'sweet'
                              ? 'var(--mc-reading)'
                              : 'var(--mc-speaking)',
                  }}
                >
                  {fmtSec(recording ? recordSec : currentRecordedSec)} / {fmtSec(timingSpec.maxCapSec)}
                </span>
              </div>

              <div
                aria-hidden="true"
                className="relative h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--mc-surface-muted)' }}
              >
                <div
                  className="h-full rounded-full transition-[width,background-color] duration-300"
                  style={{
                    width: `${Math.min(100, ((recording ? recordSec : currentRecordedSec) / timingSpec.maxCapSec) * 100)}%`,
                    backgroundColor:
                      !recording && currentRecordedSec === 0
                        ? 'transparent'
                        : pacePhase === 'wrapup'
                          ? '#dc2626'
                          : pacePhase === 'warn'
                            ? '#d97706'
                            : pacePhase === 'sweet'
                              ? 'var(--mc-reading)'
                              : 'var(--mc-speaking)',
                  }}
                />
                {/* Sweet-spot minimum marker (15s P1 / 60s P2 / 30s P3) */}
                <span
                  title={`Ideal minimum: ${timingSpec.sweetSpotSec}s`}
                  className="absolute inset-y-0 w-[2px] opacity-80"
                  style={{
                    left: `${Math.round((timingSpec.sweetSpotSec / timingSpec.maxCapSec) * 100)}%`,
                    backgroundColor: 'var(--mc-text)',
                  }}
                />
                {/* Extra 2:00 red overtime threshold line on Part 2 (2:15 max) */}
                {timingSpec.maxCapSec > timingSpec.limitSec && (
                  <span
                    title="2:00 overtime threshold — red & unstable until 2:15"
                    className="absolute inset-y-0 w-[2px]"
                    style={{
                      left: `${Math.round((timingSpec.limitSec / timingSpec.maxCapSec) * 100)}%`,
                      backgroundColor: '#dc2626',
                    }}
                  />
                )}
              </div>

              {recording && !recordPaused && (
                <p
                  aria-live="polite"
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${isWrapupAlert ? 'ring-1 ring-red-500/60' : ''}`}
                  style={{
                    backgroundColor:
                      pacePhase === 'wrapup'
                        ? 'rgba(220,38,38,0.14)'
                        : pacePhase === 'warn'
                          ? 'rgba(217,119,6,0.14)'
                          : pacePhase === 'sweet'
                            ? 'var(--mc-reading-soft)'
                            : 'var(--mc-speaking-soft)',
                    color:
                      pacePhase === 'wrapup'
                        ? '#b91c1c'
                        : pacePhase === 'warn'
                          ? '#92400e'
                          : pacePhase === 'sweet'
                            ? 'var(--mc-reading)'
                            : 'var(--mc-speaking)',
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{
                      backgroundColor:
                        pacePhase === 'wrapup'
                          ? '#dc2626'
                          : pacePhase === 'warn'
                            ? '#d97706'
                            : pacePhase === 'sweet'
                              ? 'var(--mc-reading)'
                              : 'var(--mc-speaking)',
                    }}
                  />
                  <span>{paceMessage}</span>
                </p>
              )}

              {!recording && lastCompletedMsg && (
                <p
                  className="rounded-lg px-2.5 py-1.5 text-xs font-bold"
                  style={{ backgroundColor: 'var(--mc-reading-soft)', color: 'var(--mc-reading)' }}
                >
                  {lastCompletedMsg}
                </p>
              )}
            </div>

            {micError && (
              <div
                className="mt-3 flex items-center gap-2.5 rounded-xl border border-l-4 px-3 py-2.5 text-xs font-medium"
                style={{
                  borderColor: 'var(--mc-border)',
                  borderLeftColor: 'var(--mc-brand)',
                  backgroundColor: 'var(--mc-surface-muted)',
                  color: 'var(--mc-text)',
                }}
              >
                <Mascot pose="mic_fallback" size={50} motion="static" />
                <p className="m-0 leading-relaxed">{micError}</p>
              </div>
            )}
            {sttNotice && (
              <div
                className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-l-4 px-3 py-2.5 text-xs font-medium"
                style={{
                  borderColor: 'var(--mc-border)',
                  borderLeftColor: 'var(--mc-pop)',
                  backgroundColor: 'var(--mc-pop-soft)',
                  color: 'var(--mc-text)',
                }}
              >
                <span className="min-w-0 flex-1 leading-snug">{sttNotice}</span>
                {sttCanSwitchRecord && captureMode === 'live' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCaptureMode('record');
                      setSttNotice(null);
                      setSttCanSwitchRecord(false);
                    }}
                    className="shrink-0 rounded-lg border px-2.5 py-1 text-xs font-extrabold transition hover:opacity-90"
                    style={{
                      borderColor: 'var(--mc-pop)',
                      backgroundColor: 'var(--mc-surface)',
                      color: 'var(--mc-pop)',
                    }}
                  >
                    Switch to Record
                  </button>
                )}
              </div>
            )}

            {activeRecordedUrl && !recording && (
              <div
                className="mt-3 flex flex-wrap items-center gap-2.5 rounded-xl border px-3 py-2"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
              >
                <span
                  className="font-mono-num shrink-0 rounded-md px-2 py-0.5 text-xs font-extrabold uppercase"
                  style={{ backgroundColor: 'var(--mc-reading-soft)', color: 'var(--mc-reading)' }}
                >
                  Playback · {fmtSec(durations[currentSlotKey] ?? recordSec)}
                </span>
                <audio controls onPlay={cancelAutoNext} src={activeRecordedUrl} className="h-8 w-full min-w-0 flex-1 sm:w-auto sm:min-w-[180px]" />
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
                <p className="mt-0.5 text-xs" style={{ color: 'var(--mc-muted)' }}>
                  Pronunciation is estimated from transcript cues &amp; cadence — not raw audio.
                </p>
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono-num text-xs font-bold">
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
              onFocus={cancelAutoNext}
              onChange={(e) => {
                cancelAutoNext();
                updateTranscriptForKey(currentSlotKey, e.target.value);
              }}
              placeholder={
                activePartNum === 2
                  ? 'Live speech-to-text appears here while recording your 2-minute talk — or type your response manually…'
                  : 'Live speech-to-text appears here for this question — or type your spoken answer manually…'
              }
              className="mt-3 min-h-[210px] w-full flex-1 resize-y rounded-xl border p-3.5 text-sm leading-relaxed"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
            />
            <p className="mt-2 text-xs" style={{ color: 'var(--mc-muted)' }}>
              {captureMode === 'live'
                ? 'Live Transcript runs standalone with zero audio upload — only transcript text & speaking duration are sent for review.'
                : 'Audio-only clip stays saved locally for playback. Type your answer above for review, or switch back to Live Text.'}
            </p>
          </div>
          </div>

          {/* Typing-Skill-style Blurred Racing Flags + Resume Overlay */}
          {(guidedStage === 'ready' || guidedStage === 'countdown' || guidedStage === 'paused-ask') && (
            <div
              aria-live="polite"
              className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl p-4 sm:p-6"
              style={{ backgroundColor: 'color-mix(in srgb, var(--mc-surface) 58%, transparent)', backdropFilter: 'blur(2px)' }}
            >
              <div
                className="mc-sheet flex w-full max-w-sm flex-col items-center gap-2.5 rounded-2xl border-2 px-5 py-6 text-center shadow-xl sm:px-7"
                style={{
                  borderColor: 'color-mix(in srgb, var(--mc-speaking) 45%, var(--mc-border))',
                  backgroundColor: 'var(--mc-surface)',
                }}
              >
                <div className="relative flex items-center justify-center">
                  {guidedStage === 'countdown' && guidedCountdown <= 2 && (
                    <span
                      aria-hidden="true"
                      className="mc-flag-flash pointer-events-none absolute inset-0 -m-3 rounded-full"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(255,214,102,0.85) 0%, rgba(255,138,76,0.4) 45%, transparent 72%)',
                      }}
                    />
                  )}
                  <RacingFlags waving={guidedStage === 'countdown'} size="lg" className="relative z-10" />
                </div>

                {guidedStage === 'countdown' ? (
                  <>
                    <span
                      className="font-mono-num text-3xl font-extrabold leading-none sm:text-6xl"
                      style={{ color: 'var(--mc-speaking)' }}
                    >
                      {guidedCountdown}
                    </span>
                    <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mc-text)' }}>
                      {guidedCountdown === 3
                        ? 'Preparing mic & audio…'
                        : guidedCountdown === 2
                          ? 'On your marks!'
                          : activePartNum === 2 && !customFollowUp
                            ? skipPrepToSpeakRef.current
                              ? 'Speak now!'
                              : 'Briefing starting!'
                            : 'Listen carefully!'}
                    </p>
                    <button
                      type="button"
                      onClick={cancelGuidedToReady}
                      className="mt-1 text-xs font-bold underline"
                      style={{ color: 'var(--mc-muted)' }}
                    >
                      Cancel
                    </button>
                  </>
                ) : guidedStage === 'paused-ask' ? (
                  <>
                    <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mc-speaking)' }}>
                      {pausedAudioStageRef.current === 'briefing'
                        ? 'Paused · Examiner Briefing'
                        : 'Paused · Examiner Audio'}
                    </p>
                    <p className="text-sm font-bold" style={{ color: 'var(--mc-text)' }}>
                      Ready to continue listening?
                    </p>
                    <p className="text-xs" style={{ color: 'var(--mc-muted)' }}>
                      {pausedAudioStageRef.current === 'briefing'
                        ? 'Press Resume to finish the briefing — your Cue Card floats in right after.'
                        : 'Press Resume to finish the question — your mic starts right after.'}
                    </p>
                    <div className="mt-2 flex w-full flex-col gap-2">
                      <button
                        type="button"
                        onClick={handleResumeGuided}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:opacity-90"
                        style={{ backgroundColor: 'var(--mc-speaking)' }}
                      >
                        <Play className="h-4 w-4" />
                        <span>Resume</span>
                      </button>
                      <div className="flex items-center justify-center gap-4 text-xs font-bold">
                        {pausedAudioStageRef.current === 'briefing' ? (
                          <button type="button" onClick={() => revealCueCardAndStartSilentPrep()} style={{ color: 'var(--mc-brand)' }}>
                            Skip to Cue Card
                          </button>
                        ) : (
                          <button type="button" onClick={skipToMicNow} style={{ color: 'var(--mc-brand)' }}>
                            Skip to Mic
                          </button>
                        )}
                        <button type="button" onClick={switchToManualMode} className="underline" style={{ color: 'var(--mc-muted)' }}>
                          Manual mode
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--mc-speaking)' }}>
                      {customFollowUp
                        ? 'Examiner Follow-Up'
                        : activePartNum === 2
                          ? 'Part 2 · Cue Card'
                          : `Part ${activePartNum} · Q${activeSlotIdx + 1} of ${partSlots.length}`}
                    </p>
                    <p className="font-display text-lg font-extrabold leading-snug" style={{ color: 'var(--mc-text)' }}>
                      {activePartNum === 2 && !customFollowUp
                        ? 'Briefing → Cue Card → 1m prep → 2:15 talk'
                        : activeSlot?.audioUrl
                          ? 'Listen first, then speak'
                          : 'Ready to speak'}
                    </p>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--mc-muted)' }}>
                      {activePartNum === 2 && !customFollowUp
                        ? 'Press Resume for the flash & whistle, examiner briefing audio, floating Cue Card, silent 1:00 prep, and automatic 2:15 speaking turn.'
                        : activeSlot?.audioUrl
                          ? 'Press Resume to play the examiner question. Your mic opens right after it finishes.'
                          : 'Press Resume for the 3-2-1 countdown. Your mic opens automatically.'}
                    </p>
                    <button
                      type="button"
                      onClick={handleResumeGuided}
                      className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:opacity-90"
                      style={{ backgroundColor: 'var(--mc-speaking)' }}
                    >
                      <Play className="h-4 w-4" />
                      <span>Resume</span>
                    </button>
                    <button
                      type="button"
                      onClick={switchToManualMode}
                      className="mt-1 text-xs font-semibold underline"
                      style={{ color: 'var(--mc-muted)' }}
                    >
                      Or open manual mode (type / record separately)
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full-width balanced completion bar below both columns (keeps middle of laptop/PC workspace calm & uncluttered!) */}
      {!recording &&
        guidedStage !== 'countdown' &&
        guidedStage !== 'briefing' &&
        guidedStage !== 'asking' &&
        guidedStage !== 'prep' &&
        (customFollowUp ||
          activePartAllAnswered ||
          (!hasNextQuestion && activePartStats.answered > 0) ||
          activePartStats.audioOnlyEmpty ||
          allThreePartsAnswered) && (
          <div
            className="mc-card mt-4 rounded-2xl border px-4 py-3 sm:px-5"
            style={{
              borderColor: activePartAllAnswered || activeResult ? 'var(--mc-reading)' : 'var(--mc-border)',
              backgroundColor:
                allThreePartsAnswered && activePartNum === 3
                  ? 'var(--mc-brand-soft)'
                  : activePartAllAnswered || activeResult
                    ? 'var(--mc-reading-soft)'
                    : 'var(--mc-surface)',
            }}
          >
            {customFollowUp ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-extrabold" style={{ color: 'var(--mc-brass)' }}>
                  Follow-up response ready
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={aiLoading || finalizingCount > 0 || currentWords < 8}
                    onClick={() => void runSpeakingEvaluation()}
                    className="rounded-lg px-3.5 py-1.5 text-xs font-extrabold text-white transition hover:opacity-90 disabled:opacity-50"
                    style={{ backgroundColor: 'var(--mc-speaking)' }}
                  >
                    {finalizingCount > 0 ? 'Finalizing transcript…' : 'Evaluate Follow-Up'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomFollowUp(null);
                      cancelGuidedToReady();
                    }}
                    className="rounded-lg border px-3 py-1.5 text-xs font-bold"
                    style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
                  >
                    Back to Part 3
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <Mascot
                    pose={allThreePartsAnswered && activePartNum === 3 ? 'victory_jump' : 'ai_verified'}
                    size={allThreePartsAnswered && activePartNum === 3 ? 46 : 42}
                    motion="hover"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold sm:text-sm" style={{ color: 'var(--mc-text)' }}>
                      {activePartAllAnswered
                        ? activePartNum === 2
                          ? 'Part 2 Cue Card ready to evaluate'
                          : `All ${activePartStats.total} Part ${activePartNum} questions answered!`
                        : activePartStats.audioOnlyEmpty && activePartStats.words < 8
                          ? 'Audio saved — type your answer above to evaluate'
                          : `${activePartStats.answered}/${activePartStats.total} answered · Q${activePartStats.firstEmptyNum} still empty`}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--mc-muted)' }}>
                      {partWordCount < 8
                        ? `Add at least 8 words in Part ${activePartNum} to unlock evaluation.`
                        : activeResult
                          ? `Latest score: Band ${activeResult.overall_band.toFixed(1)}`
                          : `${partWordCount} words ready across Part ${activePartNum}.`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                  {(activePartNum === 3 || allThreePartsAnswered) && (
                    <div className="mr-1 flex items-center gap-1">
                      {parts.map((p) => {
                        const done =
                          partCompletionStats[p.partNumber].answered >= partCompletionStats[p.partNumber].total &&
                          partCompletionStats[p.partNumber].total > 0;
                        return (
                          <button
                            key={p.partNumber}
                            type="button"
                            onClick={() => {
                              cancelAutoNext();
                              setActivePartNum(p.partNumber);
                              setCustomFollowUp(null);
                            }}
                            className="font-mono-num inline-flex min-h-[36px] items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-extrabold transition hover:opacity-85"
                            style={{
                              borderColor: done ? 'var(--mc-reading)' : 'var(--mc-border)',
                              backgroundColor: done ? 'var(--mc-reading-soft)' : 'var(--mc-surface)',
                              color: done ? 'var(--mc-reading)' : 'var(--mc-muted)',
                            }}
                          >
                            <span>P{p.partNumber}</span>
                            {done && <Check className="h-3 w-3 shrink-0" strokeWidth={2.25} aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!activePartAllAnswered && activePartStats.firstEmptyKey && activePartNum !== 2 && (
                    <button
                      type="button"
                      onClick={() => selectQuestionSlot(activePartStats.firstEmptyKey!)}
                      className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-extrabold text-white transition hover:opacity-90"
                      style={{ backgroundColor: 'var(--mc-brand)' }}
                    >
                      <span>Jump to Q{activePartStats.firstEmptyNum}</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  )}

                  {activeResult ? (
                    <>
                      <button
                        type="button"
                        onClick={handleViewReview}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold text-white transition hover:opacity-90"
                        style={{ backgroundColor: 'var(--mc-brand)' }}
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        <span>View Part {activePartNum} Review (Band {activeResult.overall_band.toFixed(1)})</span>
                      </button>
                      <button
                        type="button"
                        disabled={aiLoading || finalizingCount > 0 || partWordCount < 8}
                        onClick={() => void runSpeakingEvaluation()}
                        className="text-xs font-bold underline disabled:opacity-50"
                        style={{ color: 'var(--mc-muted)' }}
                      >
                        Re-evaluate
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={aiLoading || finalizingCount > 0 || partWordCount < 8}
                      onClick={() => void runSpeakingEvaluation()}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
                      style={{ backgroundColor: 'var(--mc-speaking)' }}
                    >
                      {finalizingCount > 0 || aiLoadingPart === activePartNum ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ClipboardCheck className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {finalizingCount > 0
                          ? 'Finalizing transcript…'
                          : activePartAllAnswered
                            ? `Evaluate Speaking Part ${activePartNum}`
                            : `Evaluate Part ${activePartNum} anyway`}
                      </span>
                    </button>
                  )}

                  {nextPartNum && (
                    <button
                      type="button"
                      onClick={() => {
                        cancelAutoNext();
                        setActivePartNum(nextPartNum);
                        setCustomFollowUp(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-extrabold transition hover:opacity-90"
                      style={{
                        borderColor: 'var(--mc-speaking)',
                        backgroundColor: 'var(--mc-surface)',
                        color: 'var(--mc-speaking)',
                      }}
                    >
                      <span>Go to Part {nextPartNum}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {allThreePartsAnswered &&
                    (fullResult ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerTarget('full');
                            setDrawerOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90"
                          style={{ backgroundColor: 'var(--mc-reading)' }}
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          <span>Final Exam Band ({fullResult.overall_band.toFixed(1)})</span>
                        </button>
                        <button
                          type="button"
                          disabled={aiLoading || finalizingCount > 0 || totalTestWords < 8}
                          onClick={() => void runFullSpeakingEvaluation()}
                          className="text-xs font-bold underline disabled:opacity-50"
                          style={{ color: 'var(--mc-muted)' }}
                        >
                          Re-evaluate
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={aiLoading || finalizingCount > 0 || totalTestWords < 8}
                        onClick={() => void runFullSpeakingEvaluation()}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
                        style={{ backgroundColor: 'var(--mc-reading)' }}
                      >
                        {aiLoadingPart === 'full' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ClipboardCheck className="h-3.5 w-3.5" />
                        )}
                        <span>Evaluate Full Speaking Test</span>
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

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
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-2.5 px-3.5 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6 sm:py-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono-num text-xs font-bold sm:text-xs" style={{ color: 'var(--mc-muted)' }}>
              Part {activePartNum} of {parts.length} · {partWordCount} words
            </span>
            {finalizingCount > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold"
                style={{ backgroundColor: 'var(--mc-pop-soft)', color: 'var(--mc-pop)' }}
              >
                <Loader2 className="h-3 w-3 animate-spin" />
                Finalizing transcript in background…
              </span>
            )}
            {aiLoading && (
              <span className="font-mono-num text-xs font-bold" style={{ color: 'var(--mc-brand)' }}>
                Preparing review…
              </span>
            )}
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
            {activeResult ? (
              <button
                type="button"
                onClick={handleViewReview}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:opacity-90 sm:min-h-[36px] sm:flex-none sm:py-1.5"
                style={{ backgroundColor: 'var(--mc-brand)' }}
              >
                <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                <span>View Review (Band {activeResult.overall_band.toFixed(1)})</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void runSpeakingEvaluation()}
                className="min-h-[42px] flex-1 rounded-xl px-4 py-2 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:opacity-90 disabled:opacity-60 sm:min-h-[36px] sm:flex-none sm:py-1.5"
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
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold whitespace-nowrap transition hover:opacity-90 sm:min-h-[36px] sm:flex-none sm:py-1.5"
                style={{
                  borderColor: activeResult ? 'var(--mc-speaking)' : 'var(--mc-border)',
                  backgroundColor: activeResult ? 'var(--mc-speaking-soft)' : 'var(--mc-surface-muted)',
                  color: activeResult ? 'var(--mc-speaking)' : 'var(--mc-text)',
                }}
              >
                <span>Go to Part {nextPartNum}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            )}
          </div>
        </div>
      </div>

      <AiExaminerDrawer
        open={drawerOpen}
        loading={drawerLoading}
        error={drawerError}
        result={drawerResult}
        sourceLabel={drawerTarget === 'full' ? 'Full Speaking Test (Parts 1–3)' : `Speaking Part ${drawerTarget}`}
        starredWords={starredWords}
        combinedCard={(() => {
          const r1 = aiResults[1];
          const r2 = aiResults[2];
          const r3 = aiResults[3];
          const graded = [r1, r2, r3].filter((r): r is SpeakingEvaluationResult => Boolean(r));
          if (graded.length === 0 && !fullResult) return null;
          const avg = calculateAverageHalfBand(graded.map((r) => r.overall_band));
          const displayBand = fullResult ? fullResult.overall_band : avg.overallBand;
          const isComplete = Boolean(fullResult) || graded.length === 3;
          return (
            <section
              className="rounded-2xl border p-4"
              style={{
                borderColor: 'var(--mc-speaking)',
                backgroundColor: 'var(--mc-speaking-soft)',
                color: 'var(--mc-text)',
              }}
            >
              <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-speaking)' }}>
                Combined Speaking Overall ({fullResult ? 'Full 3-Part Eval' : isComplete ? 'All 3 Parts Average' : `${graded.length}/3 Parts Graded`})
              </p>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-display text-3xl font-extrabold" style={{ color: 'var(--mc-speaking)' }}>
                  Band {displayBand.toFixed(1)}
                </p>
                {!fullResult && graded.length >= 2 && (
                  <p className="font-mono-num text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>
                    Avg: {avg.rawAvg.toFixed(2)} → {avg.overallBand.toFixed(1)}
                  </p>
                )}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {([
                  { n: 1, r: r1 },
                  { n: 2, r: r2 },
                  { n: 3, r: r3 },
                ]).map(({ n, r }) => (
                  <div
                    key={n}
                    className="rounded-xl border p-2 text-center"
                    style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}
                  >
                    <p className="text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>Part {n}</p>
                    <p className="font-mono-num text-sm font-extrabold" style={{ color: r ? 'var(--mc-speaking)' : 'var(--mc-muted)' }}>
                      {r ? r.overall_band.toFixed(1) : '—'}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          );
        })()}
        onClose={() => setDrawerOpen(false)}
        onRetry={() => void (drawerTarget === 'full' ? runFullSpeakingEvaluation() : runSpeakingEvaluation())}
        onStarVocab={onStarVocab}
        onNextPart={drawerTarget === 3 || drawerTarget === 'full' ? (onOpenFullReport ? () => { setDrawerOpen(false); onOpenFullReport(); } : undefined) : undefined}
        nextPartLabel={drawerTarget === 3 || drawerTarget === 'full' ? 'View Full 4-Skill Score Report' : undefined}
        onPracticeFollowUp={(fq) => {
          setDrawerOpen(false);
          setActivePartNum(3);
          setDrawerTarget(3);
          setCustomFollowUp(fq);
          cancelGuidedToReady();
          // Dedicated 'fu' slot — NEVER overwrites saved Part 1/2/3 transcripts!
        }}
      />
    </div>
  );
}
