import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eraser,
  Eye,
  EyeOff,
  GripVertical,
  Lock,
  Maximize2,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { WRITING_APPLICANTS_CHART_DATA } from '../data/originalFullPack';
import { usePersistentState } from '../hooks/usePersistentState';
import type { NormalizedWritingTask, PracticeMode } from '../types/ielts';
import { evaluateWritingWithAi, imageUrlToDataUrl, svgElementToPngDataUrl } from '../utils/aiClient';
import {
  detectModelSampleCopy,
  type SuggestedVocabItem,
  type WritingEvaluationResult,
} from '../utils/aiParser';
import { calculateWritingBand, countWords } from '../utils/answerNormalizer';
import type { AttemptRecord } from '../utils/historyStore';
import { playSoftCue } from '../utils/soundCue';
import { clearWritingCacheKeys } from '../utils/testCache';
import { AiExaminerDrawer } from './AiExaminerDrawer';
import { ClearAnswersMenu } from './ClearAnswersMenu';
import { Mascot } from './Mascot';

interface WritingWorkspaceProps {
  tasks: NormalizedWritingTask[];
  testId: string;
  initialTask?: 1 | 2;
  mode: PracticeMode;
  soundEnabled: boolean;
  starredWords: Set<string>;
  onStarVocab: (item: SuggestedVocabItem, sourceLabel: string) => void;
  onRecordAttempt: (attempt: AttemptRecord) => void;
  onClearHistory?: () => void;
  onSessionUpdate?: (task: number, words: number, minWords: number) => void;
  onPartVisit?: (part: number) => void;
  onGoToSpeaking?: () => void;
  onGoHome?: () => void;
}

const TASK_DEFAULT_SECONDS: Record<1 | 2, number> = {
  1: 20 * 60, // Matches official IELTS & Jumpinto Task 1 default (20m)
  2: 40 * 60, // Matches official IELTS & Jumpinto Task 2 default (40m)
};
const MIN_SCALE = 80;
const MAX_SCALE = 220;
const DEFAULT_BASE_HEIGHT_PX = 346; // +20% larger than old max-h-72 (288px)

export function WritingWorkspace({
  tasks,
  testId,
  initialTask,
  mode,
  soundEnabled,
  starredWords,
  onStarVocab,
  onRecordAttempt,
  onClearHistory,
  onSessionUpdate,
  onPartVisit,
  onGoToSpeaking,
  onGoHome,
}: WritingWorkspaceProps) {
  const [activeTaskNum, setActiveTaskNum] = useState<1 | 2>(initialTask ?? 1);
  const [draft1, setDraft1] = usePersistentState<string>(`mc:v2:${testId}:w1-draft`, '');
  const [draft2, setDraft2] = usePersistentState<string>(`mc:v2:${testId}:w2-draft`, '');
  const [submitted1, setSubmitted1] = usePersistentState<boolean>(`mc:v2:${testId}:w1-submitted`, false);
  const [submitted2, setSubmitted2] = usePersistentState<boolean>(`mc:v2:${testId}:w2-submitted`, false);
  const [seconds1, setSeconds1] = usePersistentState<number>(`mc:v2:${testId}:w1-timer`, TASK_DEFAULT_SECONDS[1]);
  const [seconds2, setSeconds2] = usePersistentState<number>(`mc:v2:${testId}:w2-timer`, TASK_DEFAULT_SECONDS[2]);
  const currentSubmitted = activeTaskNum === 1 ? submitted1 : submitted2;
  const setCurrentSubmitted = activeTaskNum === 1 ? setSubmitted1 : setSubmitted2;
  const [running, setRunning] = useState(!currentSubmitted);
  const [spellCheck, setSpellCheck] = useState(false); // Starts OFF (CD-IELTS style); user can toggle ON anytime
  const [showSample, setShowSample] = useState(false);
  const [chartZoomOpen, setChartZoomOpen] = useState(false);
  const [imgScale, setImgScale] = useState(100);
  const [splitPct, setSplitPct] = usePersistentState<number>('mockcompass:v2:writing-split-pct', 50);
  const [isDragging, setIsDragging] = useState(false);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const secondsLeft = activeTaskNum === 1 ? seconds1 : seconds2;
  const setSecondsLeft = activeTaskNum === 1 ? setSeconds1 : setSeconds2;
  const defaultSecondsForActive = TASK_DEFAULT_SECONDS[activeTaskNum];

  // Review drawer state (results persisted per test + synced to cloud D1 so users never lose reviews or re-spend quota)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [aiLoadingTask, setAiLoadingTask] = useState<1 | 2 | null>(null);
  const [aiErrors, setAiErrors] = useState<Partial<Record<1 | 2, { code: string; message: string }>>>({});
  const [aiResults, setAiResults] = usePersistentState<Partial<Record<1 | 2, WritingEvaluationResult>>>(
    `mc:v2:${testId}:w-results`,
    {}
  );

  const chartSvgRef = useRef<SVGSVGElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastTapRef = useRef<number>(0);
  const autoTriggeredRef = useRef(false);
  const [editPromptOpen, setEditPromptOpen] = useState(false);
  const [confirmEraseAll, setConfirmEraseAll] = useState(false);

  useEffect(() => {
    setActiveTaskNum(initialTask ?? 1);
    setAiErrors({});
    setAiLoadingTask(null);
    setDrawerOpen(false);
    setShowSample(false);
    setEditPromptOpen(false);
    setConfirmEraseAll(false);
    setImgScale(100);
    autoTriggeredRef.current = false;
  }, [testId, initialTask]);

  const task = tasks.find((t) => t.task === activeTaskNum) ?? tasks[0];
  const nextTask = tasks.find((t) => t.task === 2);
  const currentText = activeTaskNum === 1 ? draft1 : draft2;
  const setCurrentText = activeTaskNum === 1 ? setDraft1 : setDraft2;
  const aiResult = aiResults[activeTaskNum] ?? null;
  const aiError = aiErrors[activeTaskNum] ?? null;
  const aiLoading = aiLoadingTask === activeTaskNum;
  // Lock & "View Review" state must NEVER leak onto an empty, unsubmitted task.
  const isTaskLocked = currentSubmitted && (Boolean(currentText.trim()) || Boolean(aiResult));
  const words = countWords(currentText);
  const paragraphs = currentText.trim() ? currentText.trim().split(/\n\s*\n/).filter(Boolean).length : 0;
  const meetsMin = words >= task.minWords;
  const isExamLocked = mode === 'exam' && !isTaskLocked;
  const elapsedSec = Math.max(0, defaultSecondsForActive - secondsLeft);
  const timerState = secondsLeft < 120 && !isTaskLocked ? 'crimson' : secondsLeft < 300 && !isTaskLocked ? 'amber' : 'calm';

  useEffect(() => {
    setEditPromptOpen(false);
    setConfirmEraseAll(false);
  }, [activeTaskNum, isTaskLocked]);

  // Auto-start timer immediately whenever entering an unsubmitted Writing task (Task 1 or Task 2)
  useEffect(() => {
    if (!isTaskLocked && secondsLeft > 0) {
      setRunning(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testId, activeTaskNum, isTaskLocked]);

  useEffect(() => {
    onPartVisit?.(activeTaskNum);
  }, [activeTaskNum, onPartVisit]);

  useEffect(() => {
    if (isExamLocked) setShowSample(false);
  }, [isExamLocked]);

  const runAiEvaluation = useCallback(
    async (targetTaskNum: 1 | 2, opts?: { openDrawer?: boolean }) => {
      const targetTask = tasks.find((t) => t.task === targetTaskNum) ?? tasks[0];
      const essayText = targetTaskNum === 1 ? draft1 : draft2;
      const wc = countWords(essayText);

      if (opts?.openDrawer) {
        setDrawerOpen(true);
      }

      if (wc < 10) {
        setAiLoadingTask(null);
        setAiErrors((prev) => ({
          ...prev,
          [targetTaskNum]: {
            code: 'TOO_SHORT',
            message: 'Please write at least 10 words before requesting a review.',
          },
        }));
        return;
      }

      setAiLoadingTask(targetTaskNum);
      setAiErrors((prev) => ({ ...prev, [targetTaskNum]: undefined }));
      setAiResults((prev) => ({ ...prev, [targetTaskNum]: undefined }));

      let chartKey: string | undefined;
      let imageDataUrl: string | undefined;
      if (targetTaskNum === 1) {
        if (targetTask.svgChart === 'applicants-2026') {
          chartKey = 'applicants-2026';
        } else if (targetTask.imageUrl) {
          const m = targetTask.imageUrl.match(/\/([a-z0-9_-]+)\.(?:webp|png|jpe?g)(?:[?#].*)?$/i);
          if (m?.[1]) chartKey = m[1].toLowerCase();
        }
        // Only rasterize/upload pixels if no canonical chart key is available (server holds hidden Task 1 facts).
        if (!chartKey) {
          if (targetTask.imageUrl) {
            imageDataUrl = await imageUrlToDataUrl(targetTask.imageUrl, 1024);
          } else if (targetTask.svgChart === 'applicants-2026') {
            imageDataUrl = await svgElementToPngDataUrl(chartSvgRef.current, 1024);
          }
        }
      }

      const otherTask = tasks.find((t) => t.task !== targetTaskNum);
      const otherDraft = targetTaskNum === 1 ? draft2 : draft1;
      const otherTaskSampleCopied =
        otherTask && otherDraft.trim() && otherTask.sampleParagraphs.length > 0
          ? detectModelSampleCopy(otherDraft, otherTask.sampleParagraphs.join(' ')).copied
          : false;
      const sampleText =
        targetTask.sampleParagraphs.length > 0
          ? targetTask.sampleParagraphs.join('\n\n')
          : undefined;

      const fullPrompt = [targetTask.title, ...targetTask.requirements].filter(Boolean).join('\n');
      const res = await evaluateWritingWithAi({
        taskType: targetTaskNum === 1 ? 'task1' : 'task2',
        prompt: fullPrompt,
        essay: essayText,
        wordCount: wc,
        chartKey,
        imageDataUrl,
        sampleText,
        otherTaskSampleCopied,
      });

      setAiLoadingTask((curr) => (curr === targetTaskNum ? null : curr));
      if (!res.ok) {
        setAiErrors((prev) => ({
          ...prev,
          [targetTaskNum]: { code: res.code, message: res.message },
        }));
        return;
      }

      setAiResults((prev) => ({ ...prev, [targetTaskNum]: res.result }));
      playSoftCue('submit', soundEnabled);
      onRecordAttempt({
        id: `att-w-${Date.now()}`,
        skill: 'writing',
        testId,
        subPart: targetTaskNum === 1 ? 'task1' : 'task2',
        title: `Task ${targetTaskNum} · ${targetTask.title}`,
        mode,
        timestamp: Date.now(),
        band: res.result.overall_band,
        durationSec: Math.max(60, defaultSecondsForActive - secondsLeft),
        aiSummary: res.result,
      });
    },
    [tasks, draft1, draft2, soundEnabled, mode, defaultSecondsForActive, secondsLeft, onRecordAttempt]
  );

  // Timer tick -> automatically submits & sends active task for review at 0:00
  useEffect(() => {
    if (!running || isTaskLocked) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s > 1) return s - 1;
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, isTaskLocked, setSecondsLeft]);

  useEffect(() => {
    if (secondsLeft === 0 && !currentSubmitted && !autoTriggeredRef.current) {
      autoTriggeredRef.current = true;
      setRunning(false);
      setCurrentSubmitted(true);
      setShowSample(true);
      playSoftCue('timer-end', soundEnabled);
      // Automatically send the active task response for review when timer finishes
      void runAiEvaluation(activeTaskNum, { openDrawer: false });
    }
  }, [secondsLeft, currentSubmitted, soundEnabled, activeTaskNum, setCurrentSubmitted, runAiEvaluation]);

  useEffect(() => {
    onSessionUpdate?.(activeTaskNum, words, task.minWords);
  }, [activeTaskNum, words, task.minWords, onSessionUpdate]);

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
    setSplitPct(Math.max(24, Math.min(76, pct)));
  }
  function stopSplitDrag() {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
  }

  function handleZoomStep(delta: number) {
    setImgScale((prev) => {
      const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev + delta));
      // Widen the left pane smoothly when zooming in so charts stay readable without forced sideways scroll
      if (delta > 0 && next > 100) {
        setSplitPct((curr) => (curr < 62 ? Math.min(68, curr + 10) : curr));
      } else if (delta < 0 && next <= 100) {
        setSplitPct((curr) => (curr > 56 ? 50 : curr));
      }
      return next;
    });
  }

  function handleSubmitAndRequestReview(openDrawerNow = false) {
    setCurrentSubmitted(true);
    setRunning(false);
    setShowSample(true);
    playSoftCue('submit', soundEnabled);
    void runAiEvaluation(activeTaskNum, { openDrawer: openDrawerNow });
  }

  function handleViewReview() {
    setDrawerOpen(true);
    if (!aiResults[activeTaskNum] && aiLoadingTask !== activeTaskNum) {
      void runAiEvaluation(activeTaskNum, { openDrawer: true });
    }
  }

  function handleUnlockForEdit() {
    setCurrentSubmitted(false);
    setEditPromptOpen(false);
    setConfirmEraseAll(false);
    setRunning(false);
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }

  function clearCurrentTask() {
    if (activeTaskNum === 1) {
      setDraft1('');
      setSubmitted1(false);
    } else {
      setDraft2('');
      setSubmitted2(false);
    }
    setAiResults((prev) => {
      const next = { ...prev };
      delete next[activeTaskNum];
      return next;
    });
    setAiErrors((prev) => {
      const next = { ...prev };
      delete next[activeTaskNum];
      return next;
    });
    setAiLoadingTask((curr) => (curr === activeTaskNum ? null : curr));
    setDrawerOpen(false);
  }

  function clearAllWriting(removeHistory = false) {
    setDraft1('');
    setDraft2('');
    setSubmitted1(false);
    setSubmitted2(false);
    setRunning(true);
    setSeconds1(TASK_DEFAULT_SECONDS[1]);
    setSeconds2(TASK_DEFAULT_SECONDS[2]);
    setAiResults({});
    setAiErrors({});
    setAiLoadingTask(null);
    setDrawerOpen(false);
    setShowSample(false);
    setEditPromptOpen(false);
    setConfirmEraseAll(false);
    setImgScale(100);
    autoTriggeredRef.current = false;
    clearWritingCacheKeys(testId);
    if (removeHistory) onClearHistory?.();
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const elMm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const elSs = String(elapsedSec % 60).padStart(2, '0');
  const ringPct = Math.min(100, Math.round((words / task.minWords) * 100));
  const ringR = 16;
  const ringC = 2 * Math.PI * ringR;
  const ringOff = ringC - (ringPct / 100) * ringC;

  const renderTaskSwitcher = () => (
    <div
      className="grid w-full grid-cols-2 gap-1.5 rounded-xl border p-1 sm:inline-flex sm:w-auto sm:gap-1"
      style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
      role="tablist"
      aria-label="Writing tasks"
    >
      {tasks.map((t) => {
        const active = t.task === activeTaskNum;
        return (
          <button
            key={`top-${t.id}`}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => setActiveTaskNum(t.task)}
            className="min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-extrabold whitespace-nowrap transition hover:opacity-90 sm:min-h-[36px] sm:text-sm"
            style={{
              backgroundColor: active ? 'var(--mc-writing)' : 'transparent',
              color: active ? '#ffffff' : 'var(--mc-muted)',
            }}
          >
            Task {t.task}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="mx-auto max-w-[1440px] px-3 py-3 sm:px-6 sm:py-5 md:pb-20">
      {/* Top Studio Toolbar: Segmented Task 1/2 + Balanced Timer / Spellcheck / Reset / Clear */}
      <div className="mc-card mb-3 flex flex-col gap-2.5 rounded-2xl p-3 sm:mb-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-3.5">
        {renderTaskSwitcher()}

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          <button
            type="button"
            aria-pressed={spellCheck}
            onClick={() => setSpellCheck((s) => !s)}
            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition"
            style={{
              borderColor: spellCheck ? 'var(--mc-brand)' : 'var(--mc-border)',
              backgroundColor: spellCheck ? 'var(--mc-brand-soft)' : 'var(--mc-bg)',
              color: spellCheck ? 'var(--mc-brand)' : 'var(--mc-text)',
            }}
          >
            {spellCheck ? <Eye className="h-3.5 w-3.5 shrink-0" /> : <EyeOff className="h-3.5 w-3.5 shrink-0" />}
            <span className="sm:hidden">Spell {spellCheck ? 'ON' : 'OFF'}</span>
            <span className="hidden sm:inline">Spellcheck {spellCheck ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className={`font-mono-num inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap sm:flex-none ${timerState === 'crimson' ? 'mc-timer-urgent' : ''}`}
            style={{
              borderColor:
                timerState === 'crimson'
                  ? '#b91c1c'
                  : timerState === 'amber'
                    ? '#b45309'
                    : 'var(--mc-border)',
              color:
                timerState === 'crimson'
                  ? '#b91c1c'
                  : timerState === 'amber'
                    ? '#b45309'
                    : 'var(--mc-text)',
              backgroundColor: 'var(--mc-bg)',
            }}
          >
            {timerState === 'crimson' ? (
              <Mascot pose="streak_sprint" size={24} motion="one-shot" />
            ) : (
              <Clock className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{mm}:{ss} · {running ? 'Pause' : 'Resume'}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                autoTriggeredRef.current = false;
                setSecondsLeft(defaultSecondsForActive);
                setCurrentSubmitted(false);
                setRunning(true);
              }}
              aria-label="Reset writing timer"
              title={`Reset Task ${activeTaskNum} timer (${activeTaskNum === 1 ? '20:00' : '40:00'})`}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <ClearAnswersMenu
              skillLabel="Writing"
              partLabel={`Task ${activeTaskNum}`}
              hasPartData={Boolean(currentText.trim()) || Boolean(aiResults[activeTaskNum])}
              hasAllData={
                Boolean(draft1.trim()) ||
                Boolean(draft2.trim()) ||
                submitted1 ||
                submitted2 ||
                Object.keys(aiResults).length > 0 ||
                seconds1 < TASK_DEFAULT_SECONDS[1] ||
                seconds2 < TASK_DEFAULT_SECONDS[2]
              }
              onClearPart={clearCurrentTask}
              onClearAll={(rmHist) => clearAllWriting(rmHist)}
            />
          </div>
        </div>
      </div>

      {/* Expandable Left-to-Right Two-Column Split Studio (matches Reading draggable divider) */}
      <div
        ref={splitContainerRef}
        onPointerMove={onSplitDrag}
        onPointerUp={stopSplitDrag}
        onPointerCancel={stopSplitDrag}
        className="flex flex-col gap-4 lg:flex-row lg:items-stretch lg:gap-0"
      >
        {/* Left: Question Prompt + Expandable Responsive Chart/Image */}
        <div
          className="mc-card mc-enter mc-desktop-split min-w-0 rounded-2xl p-3.5 sm:p-5 lg:shrink-0"
          style={{
            ['--mc-split' as string]: `${splitPct}%`,
            maxWidth: '100%',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-writing)' }}>
              {task.label} · Target {task.minutes}m · Min {task.minWords} words
            </p>
            <span className="font-mono-num text-xs" style={{ color: 'var(--mc-muted)' }}>
              Elapsed {elMm}:{elSs}
            </span>
          </div>

          <div>
            <h1 className="font-display mt-1 text-lg font-bold">{task.title}</h1>

            <div
              className="mt-3 space-y-2 rounded-xl border p-4 text-sm leading-relaxed"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface-muted)', color: 'var(--mc-text)' }}
            >
              {task.requirements.map((req, idx) => (
                <p key={idx} className="m-0">{req}</p>
              ))}
            </div>
          </div>

          {/* Task 1 Chart / Diagram — scales smoothly with left pane width & avoids sideways scroll */}
          {(task.imageUrl || task.svgChart === 'applicants-2026') && (
            <div className="relative mt-4">
              <div
                className="overflow-x-auto overflow-y-hidden rounded-xl border p-3"
                style={{
                  borderColor: 'var(--mc-border)',
                  backgroundColor: 'var(--mc-bg)',
                }}
              >
                {task.imageUrl ? (
                  <img
                    src={task.imageUrl}
                    alt={task.title}
                    draggable={false}
                    className="mx-auto block h-auto rounded-lg object-contain"
                    style={{
                      width: imgScale <= 100 ? `${imgScale}%` : `${imgScale}%`,
                      maxWidth: imgScale <= 100 ? '100%' : 'none',
                      minHeight: `${Math.min(DEFAULT_BASE_HEIGHT_PX, 220)}px`,
                    }}
                  />
                ) : (
                  <div
                    className="mx-auto"
                    style={{ width: `${imgScale}%`, maxWidth: imgScale <= 100 ? '100%' : 'none' }}
                  >
                    <ApplicantsChart svgRef={chartSvgRef} />
                  </div>
                )}
              </div>

              {/* Compact Zoom + stacked + / - controls */}
              <div
                className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5"
                style={{ backgroundColor: 'var(--mc-surface-muted)', borderColor: 'var(--mc-border)' }}
              >
                <span className="hidden text-xs font-semibold lg:inline" style={{ color: 'var(--mc-muted)' }}>
                  Tip: Drag the center border right to enlarge the chart cleanly.
                </span>
                <span className="text-xs font-semibold lg:hidden" style={{ color: 'var(--mc-muted)' }}>
                  Chart zoom
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Decrease image size"
                    disabled={imgScale <= MIN_SCALE}
                    onClick={() => handleZoomStep(-20)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border transition hover:opacity-85 disabled:opacity-40"
                    style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImgScale(100);
                      setSplitPct(50);
                    }}
                    title="Reset image zoom and split width"
                    className="font-mono-num min-w-[46px] rounded-lg border px-1.5 py-1 text-center text-xs font-bold transition hover:opacity-85"
                    style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
                  >
                    {imgScale}%
                  </button>
                  <button
                    type="button"
                    aria-label="Increase image size"
                    disabled={imgScale >= MAX_SCALE}
                    onClick={() => handleZoomStep(20)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border transition hover:opacity-85 disabled:opacity-40"
                    style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)', color: 'var(--mc-text)' }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartZoomOpen(true)}
                    aria-label="Open fullscreen zoom"
                    className="ml-1 inline-flex h-7 items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition hover:opacity-85"
                    style={{ color: 'var(--mc-text)', borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}
                  >
                    <Maximize2 className="h-3 w-3" />
                    <span>Zoom</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Model Sample Essay */}
          <div className="mt-5">
            {isExamLocked ? (
              <div
                className="flex items-center gap-3 rounded-xl border p-3.5 text-xs"
                style={{ borderColor: '#b45309', backgroundColor: 'var(--mc-writing-soft)', color: 'var(--mc-text)' }}
              >
                <Mascot pose="exam_lock" size={56} motion="static" />
                <div className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--mc-writing)' }} />
                  <span>
                    Model sample essays are locked during <strong>Exam Mode</strong>. Submit to unlock.
                  </span>
                </div>
              </div>
            ) : (
              task.sampleParagraphs.length > 0 && (
                <div className="rounded-xl border p-4" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-brand-soft)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--mc-brand)' }}>
                      <Eye className="h-3.5 w-3.5" />
                      Band 8 Model Sample
                    </p>
                    <button
                      type="button"
                      aria-expanded={showSample}
                      onClick={() => setShowSample((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold"
                      style={{ borderColor: 'var(--mc-brand)', color: 'var(--mc-brand)', backgroundColor: 'var(--mc-surface)' }}
                    >
                      {showSample ? 'Hide Sample' : 'Reveal Sample'}
                    </button>
                  </div>
                  {showSample && (
                    <div className="font-reading-serif mt-3 space-y-2.5 text-sm leading-relaxed" style={{ color: 'var(--mc-text)' }}>
                      {task.sampleParagraphs.map((para, idx) => (
                        <p key={idx} className="m-0">{para}</p>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        </div>

        {/* Tactile, Extendable Resizable Border (drag left or right; double-click to reset 50/50) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Drag left or right to resize prompt and editor panels"
          aria-valuenow={Math.round(splitPct)}
          aria-valuemin={24}
          aria-valuemax={76}
          tabIndex={0}
          data-dragging={isDragging ? 'true' : 'false'}
          title="Drag left or right to resize · Double-click to reset 50/50"
          onPointerDown={startSplitDrag}
          onDoubleClick={() => setSplitPct(50)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setSplitPct((p) => Math.max(24, p - 4));
            if (e.key === 'ArrowRight') setSplitPct((p) => Math.min(76, p + 4));
            if (e.key === 'Home') setSplitPct(50);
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

        {/* Right Column: Essay Editor (user can freely edit/paste their own writing) */}
        <div className="mc-card mc-enter mc-stagger-1 flex min-w-0 flex-1 flex-col rounded-2xl p-3.5 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <svg width="40" height="40" viewBox="0 0 40 40" className="-rotate-90" aria-hidden="true">
                <circle cx="20" cy="20" r={ringR} fill="none" stroke="var(--mc-border)" strokeWidth="4" />
                <circle
                  cx="20"
                  cy="20"
                  r={ringR}
                  fill="none"
                  stroke={meetsMin ? '#1b6e4a' : 'var(--mc-writing)'}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringOff}
                />
              </svg>
              <div>
                <p className="font-mono-num inline-flex items-center gap-1 text-sm font-bold" style={{ color: meetsMin ? 'var(--mc-reading)' : 'var(--mc-writing)' }}>
                  <span>{words} / {task.minWords} words</span>
                  {meetsMin && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />}
                </p>
                <p className="font-mono-num text-xs" style={{ color: 'var(--mc-muted)' }}>
                  {paragraphs} paragraph(s) · Autosaved locally
                </p>
              </div>
            </div>
            {isTaskLocked && (
              <button
                type="button"
                onClick={() => {
                  setConfirmEraseAll(false);
                  setEditPromptOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition hover:opacity-85"
                style={{
                  borderColor: 'var(--mc-border)',
                  backgroundColor: 'var(--mc-surface-muted)',
                  color: 'var(--mc-muted)',
                }}
              >
                <Lock className="h-3 w-3" />
                <span>Double-tap to edit</span>
              </button>
            )}
          </div>

          <div className="relative flex flex-1 flex-col">
            <textarea
              ref={textareaRef}
              aria-label={`Essay editor for ${task.label}`}
              readOnly={isTaskLocked}
              spellCheck={spellCheck}
              autoCorrect={spellCheck ? 'on' : 'off'}
              autoCapitalize="sentences"
              autoComplete={spellCheck ? 'on' : 'off'}
              value={currentText}
              onChange={(e) => {
                if (!isTaskLocked) setCurrentText(e.target.value);
              }}
              onClick={() => {
                if (isTaskLocked) {
                  setEditPromptOpen(true);
                }
              }}
              onDoubleClick={() => {
                if (isTaskLocked) handleUnlockForEdit();
              }}
              onTouchEnd={() => {
                if (!isTaskLocked) return;
                const now = Date.now();
                if (now - lastTapRef.current < 380) {
                  lastTapRef.current = 0;
                  handleUnlockForEdit();
                } else {
                  lastTapRef.current = now;
                  setEditPromptOpen(true);
                }
              }}
              onKeyDown={(e) => {
                if (!isTaskLocked) return;
                if (e.key === 'Escape') {
                  setEditPromptOpen(false);
                  setConfirmEraseAll(false);
                  return;
                }
                const isNav =
                  e.key.startsWith('Arrow') ||
                  e.key === 'Tab' ||
                  e.key === 'Shift' ||
                  e.key === 'Control' ||
                  e.key === 'Alt' ||
                  e.key === 'Meta' ||
                  ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'c' || e.key.toLowerCase() === 'a'));
                if (!isNav) {
                  setEditPromptOpen(true);
                }
              }}
              placeholder="Begin writing your response here…"
              className={`min-h-[380px] w-full flex-1 resize-y rounded-xl border p-4 text-sm leading-relaxed transition ${
                isTaskLocked ? 'cursor-pointer opacity-95' : ''
              }`}
              style={{
                borderColor: isTaskLocked && editPromptOpen ? 'var(--mc-brand)' : 'var(--mc-border)',
                backgroundColor: 'var(--mc-bg)',
                color: 'var(--mc-text)',
              }}
            />

            {isTaskLocked && editPromptOpen && (
              <div
                role="dialog"
                aria-label="Unlock essay to edit or erase"
                className="mc-sheet absolute left-1/2 top-4 z-20 w-[min(92%,360px)] -translate-x-1/2 rounded-2xl border p-3.5 shadow-2xl"
                style={{
                  backgroundColor: 'var(--mc-surface)',
                  borderColor: 'var(--mc-brand)',
                  color: 'var(--mc-text)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <span
                      className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: 'var(--mc-brand-soft)', color: 'var(--mc-brand)' }}
                    >
                      <Lock className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <p className="text-xs font-extrabold">Essay locked after review</p>
                      <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--mc-muted)' }}>
                        Double-tap the text to edit, or erase content to start fresh.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss edit prompt"
                    onClick={() => {
                      setEditPromptOpen(false);
                      setConfirmEraseAll(false);
                    }}
                    className="rounded-lg p-1 transition hover:opacity-75"
                    style={{ color: 'var(--mc-muted)' }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {!confirmEraseAll ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleUnlockForEdit}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90"
                      style={{ backgroundColor: 'var(--mc-brand)' }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit essay</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmEraseAll(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-700 transition hover:opacity-90 dark:text-rose-300"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      <span>Erase all</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2 border-t pt-2.5" style={{ borderColor: 'var(--mc-border)' }}>
                    <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                      Clear saved draft and review?
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          clearCurrentTask();
                          setEditPromptOpen(false);
                          setConfirmEraseAll(false);
                          window.requestAnimationFrame(() => textareaRef.current?.focus());
                        }}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-extrabold text-white transition hover:bg-rose-700"
                      >
                        Erase Task {activeTaskNum}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearAllWriting(false);
                          window.requestAnimationFrame(() => textareaRef.current?.focus());
                        }}
                        className="rounded-lg border border-rose-500/50 px-2.5 py-1 text-xs font-bold text-rose-700 transition hover:bg-rose-500/10 dark:text-rose-300"
                      >
                        Erase both
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmEraseAll(false)}
                        className="ml-auto rounded-lg border px-2.5 py-1 text-xs font-semibold"
                        style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-muted)' }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Slim Pinned Bottom Action Dock (mirrors Listening & Reading docks on desktop; duplicate Task 1/2 removed) */}
      <div
        role="region"
        aria-label="Writing review and task actions"
        className="mt-4 rounded-2xl border backdrop-blur-md md:fixed md:inset-x-0 md:bottom-0 md:z-30 md:mt-0 md:rounded-none md:border-x-0 md:border-b-0 md:shadow-[0_-8px_24px_rgba(0,0,0,0.08)]"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--mc-surface) 96%, transparent)',
          borderColor: 'var(--mc-border)',
        }}
      >
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-2.5 px-3.5 py-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6 sm:py-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono-num text-xs font-bold sm:text-xs" style={{ color: 'var(--mc-muted)' }}>
              Task {activeTaskNum} of {tasks.length} · {words} words written
            </span>

            {aiResult && activeTaskNum === 1 && aiResult.meta && (
              aiResult.meta.usedChartFacts || aiResult.meta.usedImage ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--mc-reading-soft)',
                    borderColor: 'var(--mc-reading)',
                    color: 'var(--mc-reading)',
                  }}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  Chart verified
                </span>
              ) : (
                <span
                  title="Scored from the written prompt and essay."
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--mc-brass-soft)',
                    borderColor: 'var(--mc-brass)',
                    color: 'var(--mc-text)',
                  }}
                >
                  <AlertTriangle className="h-3 w-3 shrink-0" style={{ color: 'var(--mc-brass)' }} />
                  Prompt &amp; essay review
                </span>
              )
            )}

            {aiLoading && (
              <span className="font-mono-num text-xs font-bold" style={{ color: 'var(--mc-brand)' }}>
                Preparing review…
              </span>
            )}
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
            {isTaskLocked ? (
              <>
                <button
                  type="button"
                  onClick={handleViewReview}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:opacity-90 sm:min-h-[36px] sm:flex-none sm:py-1.5"
                  style={{ backgroundColor: 'var(--mc-brand)' }}
                >
                  <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {aiResult ? `View Review (Band ${aiResult.overall_band.toFixed(1)})` : 'View Review'}
                  </span>
                </button>
                {activeTaskNum === 1 && nextTask && (
                  <button
                    type="button"
                    onClick={() => setActiveTaskNum(2)}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold whitespace-nowrap transition hover:opacity-90 sm:min-h-[36px] sm:flex-none sm:py-1.5"
                    style={{
                      borderColor: 'var(--mc-writing)',
                      backgroundColor: 'var(--mc-writing-soft)',
                      color: 'var(--mc-writing)',
                    }}
                  >
                    <span>Next Task</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                )}
              </>
            ) : activeTaskNum === 1 ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSubmitAndRequestReview(false)}
                  className="min-h-[42px] flex-1 rounded-xl px-4 py-2 text-xs font-extrabold whitespace-nowrap text-white shadow-sm transition hover:opacity-90 sm:min-h-[36px] sm:flex-none sm:py-1.5"
                  style={{ backgroundColor: 'var(--mc-writing)' }}
                >
                  Unlock Review
                </button>
                {nextTask && (
                  <button
                    type="button"
                    onClick={() => setActiveTaskNum(2)}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-extrabold whitespace-nowrap transition hover:opacity-90 sm:min-h-[36px] sm:flex-none sm:py-1.5"
                    style={{
                      borderColor: 'var(--mc-border)',
                      backgroundColor: 'var(--mc-surface-muted)',
                      color: 'var(--mc-text)',
                    }}
                  >
                    <span>Next Task</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleSubmitAndRequestReview(false)}
                className="min-h-[42px] w-full rounded-xl px-5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90 sm:min-h-[36px] sm:w-auto sm:py-1.5"
                style={{ backgroundColor: 'var(--mc-writing)' }}
              >
                Submit
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Task 1 Chart Zoom Lightbox (with + / - controls too) */}
      {chartZoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setChartZoomOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Zoomed chart preview"
            className="w-full max-w-4xl rounded-2xl border p-5 shadow-2xl"
            style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold">{task.title}</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Decrease zoomed image size"
                  disabled={imgScale <= MIN_SCALE}
                  onClick={() => setImgScale((s) => Math.max(MIN_SCALE, s - 20))}
                  className="rounded-lg border p-1.5 disabled:opacity-40"
                  style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="font-mono-num min-w-[44px] text-center text-xs font-bold">{imgScale}%</span>
                <button
                  type="button"
                  aria-label="Increase zoomed image size"
                  disabled={imgScale >= MAX_SCALE}
                  onClick={() => setImgScale((s) => Math.min(MAX_SCALE, s + 20))}
                  className="rounded-lg border p-1.5 disabled:opacity-40"
                  style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setChartZoomOpen(false)}
                  aria-label="Close chart zoom"
                  className="ml-2 rounded-lg border p-1.5"
                  style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="max-h-[75vh] overflow-auto">
              {task.imageUrl ? (
                <img
                  src={task.imageUrl}
                  alt={task.title}
                  draggable={false}
                  style={{ width: `${imgScale}%`, maxWidth: imgScale <= 100 ? '100%' : 'none' }}
                  className="mx-auto block object-contain"
                />
              ) : (
                <div className="mx-auto" style={{ width: `${imgScale}%` }}>
                  <ApplicantsChart />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Writing Review Report Drawer (pen + compass animation while loading; zero model names) */}
      <AiExaminerDrawer
        open={drawerOpen}
        loading={aiLoading}
        error={aiError}
        result={aiResult}
        sourceLabel={`Writing Task ${activeTaskNum}`}
        starredWords={starredWords}
        combinedCard={(() => {
          const r1 = aiResults[1];
          const r2 = aiResults[2];
          if (!r1 && !r2) return null;
          if (r1 && r2) {
            const comb = calculateWritingBand(r1.overall_band, r2.overall_band);
            return (
              <section
                className="rounded-2xl border p-4"
                style={{
                  borderColor: 'var(--mc-writing)',
                  backgroundColor: 'var(--mc-writing-soft)',
                  color: 'var(--mc-text)',
                }}
              >
                <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-writing)' }}>
                  Combined Writing Overall (Official IELTS Formula)
                </p>
                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-display text-3xl font-extrabold" style={{ color: 'var(--mc-writing)' }}>
                    Band {comb.overallBand.toFixed(1)}
                  </p>
                  <p className="font-mono-num text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>
                    ({r1.overall_band.toFixed(1)} + 2 × {r2.overall_band.toFixed(1)}) ÷ 3 = {comb.rawWeighted.toFixed(2)}
                  </p>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-xl border p-2.5" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}>
                    <p className="text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>Task 1 (1/3 weight)</p>
                    <p className="font-mono-num text-sm font-extrabold" style={{ color: 'var(--mc-writing)' }}>Band {r1.overall_band.toFixed(1)}</p>
                  </div>
                  <div className="rounded-xl border p-2.5" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}>
                    <p className="text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>Task 2 (2/3 weight)</p>
                    <p className="font-mono-num text-sm font-extrabold" style={{ color: 'var(--mc-writing)' }}>Band {r2.overall_band.toFixed(1)}</p>
                  </div>
                </div>
              </section>
            );
          }
          const doneTask = r1 ? 1 : 2;
          const missingTask = r1 ? 2 : 1;
          const doneBand = (r1 ?? r2)!.overall_band;
          return (
            <section
              className="rounded-2xl border p-4"
              style={{
                borderColor: 'var(--mc-border)',
                backgroundColor: 'var(--mc-bg)',
                color: 'var(--mc-text)',
              }}
            >
              <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-writing)' }}>
                Combined Writing Band
              </p>
              <p className="mt-1 text-xs" style={{ color: 'var(--mc-muted)' }}>
                Task {doneTask} scored <strong className="font-mono-num" style={{ color: 'var(--mc-writing)' }}>Band {doneBand.toFixed(1)}</strong>. Complete Task {missingTask} to unlock your official weighted Writing Overall (1/3 Task 1 + 2/3 Task 2).
              </p>
            </section>
          );
        })()}
        onClose={() => setDrawerOpen(false)}
        onRetry={() => void runAiEvaluation(activeTaskNum, { openDrawer: true })}
        onStarVocab={onStarVocab}
        onNextPart={
          activeTaskNum === 1 && nextTask
            ? () => {
                setDrawerOpen(false);
                setEditPromptOpen(false);
                setConfirmEraseAll(false);
                setActiveTaskNum(2);
              }
            : onGoToSpeaking
              ? () => {
                  setDrawerOpen(false);
                  onGoToSpeaking();
                }
              : undefined
        }
        nextPartLabel={
          activeTaskNum === 1 && nextTask ? 'Go to Task 2' : 'Go to Speaking'
        }
        onGoHome={
          activeTaskNum === 2 && onGoHome
            ? () => {
                setDrawerOpen(false);
                onGoHome();
              }
            : undefined
        }
      />
    </div>
  );
}

function ApplicantsChart({ svgRef }: { svgRef?: React.RefObject<SVGSVGElement | null> }) {
  const maxVal = 50;
  const barColors = ['#0f4c5c', '#1b6e4a', '#b45309'];
  const labels = ['Bangladesh', 'India', 'Pakistan'];

  return (
    <div className="rounded-xl border p-3" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}>
      <div className="mb-2 flex flex-wrap gap-3 text-xs font-semibold" style={{ color: 'var(--mc-text)' }}>
        {labels.map((lbl, idx) => (
          <span key={lbl} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: barColors[idx] }} />
            {lbl}
          </span>
        ))}
      </div>
      <svg
        ref={svgRef}
        viewBox="0 0 420 190"
        className="h-auto w-full"
        role="img"
        aria-label="Bar chart of applicant subject preferences for Bangladesh, India, and Pakistan in 2026"
      >
        {[0, 10, 20, 30, 40, 50].map((tick) => {
          const y = 155 - (tick / maxVal) * 130;
          return (
            <g key={tick}>
              <line x1="34" y1={y} x2="405" y2={y} stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" />
              <text x="28" y={y + 4} textAnchor="end" fontSize="10" fill="currentColor" opacity="0.65">
                {tick}%
              </text>
            </g>
          );
        })}
        {WRITING_APPLICANTS_CHART_DATA.map((row, idx) => {
          const gx = 52 + idx * 88;
          const vals = [row.bd, row.in, row.pk];
          return (
            <g key={row.field}>
              {vals.map((v, bIdx) => {
                const bh = (v / maxVal) * 130;
                const y = 155 - bh;
                return (
                  <g key={bIdx}>
                    <rect x={gx + bIdx * 20} y={y} width="16" height={bh} rx="3" fill={barColors[bIdx]} />
                    <text x={gx + bIdx * 20 + 8} y={y - 3} textAnchor="middle" fontSize="8" fill="currentColor" opacity="0.8">
                      {v}
                    </text>
                  </g>
                );
              })}
              <text x={gx + 28} y="175" textAnchor="middle" fontSize="10" fontWeight="600" fill="currentColor">
                {row.field}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
