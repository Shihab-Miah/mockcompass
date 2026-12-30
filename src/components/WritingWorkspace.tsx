import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { WRITING_APPLICANTS_CHART_DATA } from '../data/originalFullPack';
import { usePersistentState } from '../hooks/usePersistentState';
import type { NormalizedWritingTask, PracticeMode } from '../types/ielts';
import { evaluateWritingWithAi, imageUrlToDataUrl, svgElementToPngDataUrl } from '../utils/aiClient';
import type { SuggestedVocabItem, WritingEvaluationResult } from '../utils/aiParser';
import { countWords } from '../utils/answerNormalizer';
import type { AttemptRecord } from '../utils/historyStore';
import { playSoftCue } from '../utils/soundCue';
import { clearWritingCacheKeys } from '../utils/testCache';
import { AiExaminerDrawer } from './AiExaminerDrawer';
import { ClearAnswersMenu } from './ClearAnswersMenu';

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
}: WritingWorkspaceProps) {
  const [activeTaskNum, setActiveTaskNum] = useState<1 | 2>(initialTask ?? 1);
  const [draft1, setDraft1] = usePersistentState<string>(`mc:v2:${testId}:w1-draft`, '');
  const [draft2, setDraft2] = usePersistentState<string>(`mc:v2:${testId}:w2-draft`, '');
  const [submitted, setSubmitted] = usePersistentState<boolean>(`mc:v2:${testId}:w-submitted`, false);
  const [seconds1, setSeconds1] = usePersistentState<number>(`mc:v2:${testId}:w1-timer`, TASK_DEFAULT_SECONDS[1]);
  const [seconds2, setSeconds2] = usePersistentState<number>(`mc:v2:${testId}:w2-timer`, TASK_DEFAULT_SECONDS[2]);
  const [running, setRunning] = useState(!submitted);
  const [spellCheck, setSpellCheck] = useState(false); // Starts OFF (CD-IELTS style); user can toggle ON anytime
  const [showSample, setShowSample] = useState(false);
  const [chartZoomOpen, setChartZoomOpen] = useState(false);
  const [imgScale, setImgScale] = useState(100);

  const secondsLeft = activeTaskNum === 1 ? seconds1 : seconds2;
  const setSecondsLeft = activeTaskNum === 1 ? setSeconds1 : setSeconds2;
  const defaultSecondsForActive = TASK_DEFAULT_SECONDS[activeTaskNum];

  // Anti-copy warning popup (1st attempt) -> friendly study tip notification (2nd+ attempt)
  const copyAttemptsRef = useRef(0);
  const noticeTimerRef = useRef<number | null>(null);
  const [copyNotice, setCopyNotice] = useState<{ kind: 'warn' | 'tip'; text: string } | null>(null);

  // Review drawer state (tracked per task; no model names shown)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [aiLoadingTask, setAiLoadingTask] = useState<1 | 2 | null>(null);
  const [aiErrors, setAiErrors] = useState<Partial<Record<1 | 2, { code: string; message: string }>>>({});
  const [aiResults, setAiResults] = useState<Partial<Record<1 | 2, WritingEvaluationResult>>>({});

  const chartSvgRef = useRef<SVGSVGElement>(null);
  const autoTriggeredRef = useRef(false);

  useEffect(() => {
    setActiveTaskNum(initialTask ?? 1);
    setAiResults({});
    setAiErrors({});
    setAiLoadingTask(null);
    setDrawerOpen(false);
    setShowSample(false);
    setImgScale(100);
    autoTriggeredRef.current = false;
  }, [testId, initialTask]);

  // Auto-start timer immediately whenever entering Writing (Task 1 or Task 2) if not yet submitted
  useEffect(() => {
    if (!submitted && secondsLeft > 0) {
      setRunning(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [testId, submitted]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    onPartVisit?.(activeTaskNum);
  }, [activeTaskNum, onPartVisit]);

  const task = tasks.find((t) => t.task === activeTaskNum) ?? tasks[0];
  const nextTask = tasks.find((t) => t.task === 2);
  const currentText = activeTaskNum === 1 ? draft1 : draft2;
  const setCurrentText = activeTaskNum === 1 ? setDraft1 : setDraft2;
  const words = countWords(currentText);
  const paragraphs = currentText.trim() ? currentText.trim().split(/\n\s*\n/).filter(Boolean).length : 0;
  const meetsMin = words >= task.minWords;
  const isExamLocked = mode === 'exam' && !submitted;
  const elapsedSec = Math.max(0, defaultSecondsForActive - secondsLeft);
  const timerState = secondsLeft < 120 && !submitted ? 'crimson' : secondsLeft < 300 && !submitted ? 'amber' : 'calm';

  const aiResult = aiResults[activeTaskNum] ?? null;
  const aiError = aiErrors[activeTaskNum] ?? null;
  const aiLoading = aiLoadingTask === activeTaskNum;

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

      const fullPrompt = [targetTask.title, ...targetTask.requirements].filter(Boolean).join('\n');
      const res = await evaluateWritingWithAi({
        taskType: targetTaskNum === 1 ? 'task1' : 'task2',
        prompt: fullPrompt,
        essay: essayText,
        wordCount: wc,
        chartKey,
        imageDataUrl,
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
    if (!running || submitted) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s > 1) return s - 1;
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, submitted, setSecondsLeft]);

  useEffect(() => {
    if (secondsLeft === 0 && !submitted && !autoTriggeredRef.current) {
      autoTriggeredRef.current = true;
      setRunning(false);
      setSubmitted(true);
      setShowSample(true);
      playSoftCue('timer-end', soundEnabled);
      // Automatically send the response for review when timer finishes!
      const targetNum: 1 | 2 = countWords(activeTaskNum === 1 ? draft1 : draft2) >= 10
        ? activeTaskNum
        : countWords(draft1) >= 10
          ? 1
          : activeTaskNum;
      void runAiEvaluation(targetNum, { openDrawer: false });
    }
  }, [secondsLeft, submitted, soundEnabled, activeTaskNum, draft1, draft2, setSubmitted, runAiEvaluation]);

  useEffect(() => {
    onSessionUpdate?.(activeTaskNum, words, task.minWords);
  }, [activeTaskNum, words, task.minWords, onSessionUpdate]);

  function handleBlockPromptCopy(e: React.ClipboardEvent | React.MouseEvent | React.DragEvent) {
    e.preventDefault();
    copyAttemptsRef.current += 1;
    const count = copyAttemptsRef.current;
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);

    if (count === 1) {
      setCopyNotice({
        kind: 'warn',
        text: "Can't copy content",
      });
      noticeTimerRef.current = window.setTimeout(() => setCopyNotice(null), 2600);
    } else {
      setCopyNotice({
        kind: 'tip',
        text: 'Tip: You can study or jot notes from this prompt for another purpose, just avoid copying it into an AI tool to write your answer.',
      });
      noticeTimerRef.current = window.setTimeout(() => setCopyNotice(null), 4800);
    }
  }

  function handleSubmitAndRequestReview(openDrawerNow = false) {
    setSubmitted(true);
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

  function clearCurrentTask() {
    if (activeTaskNum === 1) setDraft1('');
    else setDraft2('');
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
    setSubmitted(false);
  }

  function clearAllWriting(removeHistory = false) {
    setDraft1('');
    setDraft2('');
    setSubmitted(false);
    setRunning(true);
    setSeconds1(TASK_DEFAULT_SECONDS[1]);
    setSeconds2(TASK_DEFAULT_SECONDS[2]);
    setAiResults({});
    setAiErrors({});
    setAiLoadingTask(null);
    setDrawerOpen(false);
    setShowSample(false);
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

  // Responsive layout expands the left visual column smoothly when user zooms image past 120%
  const scaledHeightPx = Math.round((DEFAULT_BASE_HEIGHT_PX * imgScale) / 100);
  const expandLeft = activeTaskNum === 1 && (Boolean(task.imageUrl) || task.svgChart === 'applicants-2026') && imgScale > 120;

  const renderTaskSwitcher = (placement: 'top' | 'bottom') => (
    <div
      className="flex flex-wrap items-center gap-2"
      role="tablist"
      aria-label={`Writing tasks (${placement})`}
    >
      {tasks.map((t) => {
        const active = t.task === activeTaskNum;
        return (
          <button
            key={`${placement}-${t.id}`}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => setActiveTaskNum(t.task)}
            className="rounded-xl border px-4 py-2 text-xs font-extrabold transition hover:opacity-90 sm:text-sm"
            style={{
              borderColor: active ? 'var(--mc-writing)' : 'var(--mc-border)',
              backgroundColor: active ? 'var(--mc-writing)' : 'var(--mc-surface-muted)',
              color: active ? '#ffffff' : 'var(--mc-text)',
            }}
          >
            Task {t.task}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
      {/* Top Studio Toolbar: Task Switcher (always visible bg on both) + Auto-started Timer + Clear */}
      <div className="mc-card mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
        {renderTaskSwitcher('top')}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={spellCheck}
            onClick={() => setSpellCheck((s) => !s)}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition"
            style={{
              borderColor: spellCheck ? 'var(--mc-brand)' : 'var(--mc-border)',
              backgroundColor: spellCheck ? 'var(--mc-brand-soft)' : 'var(--mc-bg)',
              color: spellCheck ? 'var(--mc-brand)' : 'var(--mc-text)',
            }}
          >
            {spellCheck ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>Spellcheck {spellCheck ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className={`font-mono-num inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold ${timerState === 'crimson' ? 'mc-timer-urgent' : ''}`}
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
            <Clock className="h-3.5 w-3.5" />
            {mm}:{ss} ({running ? 'Pause' : 'Resume'})
          </button>

          <button
            type="button"
            onClick={() => {
              autoTriggeredRef.current = false;
              setSecondsLeft(defaultSecondsForActive);
              setSubmitted(false);
              setRunning(true);
            }}
            aria-label="Reset writing timer"
            title={`Reset Task ${activeTaskNum} timer (${activeTaskNum === 1 ? '20:00' : '40:00'})`}
            className="rounded-lg border p-1.5"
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
              submitted ||
              Object.keys(aiResults).length > 0 ||
              seconds1 < TASK_DEFAULT_SECONDS[1] ||
              seconds2 < TASK_DEFAULT_SECONDS[2]
            }
            onClearPart={clearCurrentTask}
            onClearAll={(rmHist) => clearAllWriting(rmHist)}
          />
        </div>
      </div>

      {/* Responsive Two-Column Split Studio (left expands dynamically when zooming image >120%) */}
      <div
        className={`grid gap-4 transition-all duration-200 ${
          expandLeft ? 'lg:grid-cols-[1.35fr_0.65fr]' : 'lg:grid-cols-2'
        }`}
      >
        {/* Left: Protected Question Prompt + Bigger Zoomable Chart/Image */}
        <div
          className="mc-card mc-enter rounded-2xl p-5"
          onCopy={handleBlockPromptCopy}
          onCut={handleBlockPromptCopy}
          onContextMenu={handleBlockPromptCopy}
          onDragStart={handleBlockPromptCopy}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-writing)' }}>
              {task.label} · Target {task.minutes}m · Min {task.minWords} words
            </p>
            <span className="font-mono-num text-[11px]" style={{ color: 'var(--mc-muted)' }}>
              Elapsed {elMm}:{elSs}
            </span>
          </div>

          <div className="select-none" onCopy={handleBlockPromptCopy} onCut={handleBlockPromptCopy}>
            <h1 className="font-display mt-1 text-xl font-bold">{task.title}</h1>

            <div
              className="mt-3 space-y-2 rounded-xl border p-4 text-sm leading-relaxed"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface-muted)', color: 'var(--mc-text)' }}
            >
              {task.requirements.map((req, idx) => (
                <p key={idx} className="m-0">{req}</p>
              ))}
            </div>
          </div>

          {/* Task 1 Chart / Diagram (+20% bigger default, Zoom + / - stacked controls, responsive surrounding UI) */}
          {(task.imageUrl || task.svgChart === 'applicants-2026') && (
            <div className="relative mt-4">
              <div
                className="overflow-auto rounded-xl border p-3 transition-all duration-200"
                style={{
                  borderColor: 'var(--mc-border)',
                  backgroundColor: 'var(--mc-bg)',
                  minHeight: `${Math.min(scaledHeightPx + 24, 620)}px`,
                }}
              >
                {task.imageUrl ? (
                  <img
                    src={task.imageUrl}
                    alt={task.title}
                    draggable={false}
                    className="mx-auto block rounded-lg object-contain transition-all duration-200"
                    style={{
                      width: `${imgScale}%`,
                      maxWidth: imgScale <= 100 ? '100%' : 'none',
                      height: 'auto',
                      maxHeight: imgScale <= 100 ? `${DEFAULT_BASE_HEIGHT_PX}px` : `${scaledHeightPx}px`,
                    }}
                  />
                ) : (
                  <div
                    className="mx-auto transition-all duration-200"
                    style={{ width: `${imgScale}%`, minWidth: imgScale > 100 ? `${imgScale}%` : '100%' }}
                  >
                    <ApplicantsChart svgRef={chartSvgRef} />
                  </div>
                )}
              </div>

              {/* Compact Zoom + stacked + / - controls */}
              <div
                className="absolute right-2.5 top-2.5 flex flex-col items-stretch gap-1 rounded-xl border p-1 shadow-sm"
                style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
              >
                <button
                  type="button"
                  onClick={() => setChartZoomOpen(true)}
                  aria-label="Open fullscreen zoom"
                  className="inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition hover:opacity-85"
                  style={{ color: 'var(--mc-text)', backgroundColor: 'var(--mc-surface-muted)' }}
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>Zoom</span>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Decrease image size"
                    disabled={imgScale <= MIN_SCALE}
                    onClick={() => setImgScale((s) => Math.max(MIN_SCALE, s - 20))}
                    className="flex flex-1 items-center justify-center rounded-lg border py-1 transition hover:opacity-85 disabled:opacity-40"
                    style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Increase image size"
                    disabled={imgScale >= MAX_SCALE}
                    onClick={() => setImgScale((s) => Math.min(MAX_SCALE, s + 20))}
                    className="flex flex-1 items-center justify-center rounded-lg border py-1 transition hover:opacity-85 disabled:opacity-40"
                    style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <span className="font-mono-num text-center text-[10px] font-bold" style={{ color: 'var(--mc-muted)' }}>
                  {imgScale}%
                </span>
              </div>
            </div>
          )}

          {/* Model Sample Essay */}
          <div className="mt-5">
            {isExamLocked ? (
              <div
                className="flex items-center gap-2 rounded-xl border p-3.5 text-xs"
                style={{ borderColor: '#b45309', backgroundColor: 'var(--mc-writing-soft)', color: 'var(--mc-text)' }}
              >
                <Lock className="h-4 w-4 shrink-0" style={{ color: 'var(--mc-writing)' }} />
                Model sample essays are locked during <strong>Exam Mode</strong>. Submit to unlock.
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
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold"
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

        {/* Right Column: Essay Editor (spellcheck ALWAYS OFF, user can freely edit/paste their own writing) */}
        <div className="mc-card mc-enter mc-stagger-1 flex flex-col rounded-2xl p-5">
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
                <p className="font-mono-num text-sm font-bold" style={{ color: meetsMin ? 'var(--mc-reading)' : 'var(--mc-writing)' }}>
                  {words} / {task.minWords} words {meetsMin ? '✓' : ''}
                </p>
                <p className="font-mono-num text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                  {paragraphs} paragraph(s) · Autosaved locally
                </p>
              </div>
            </div>
          </div>

          <textarea
            aria-label={`Essay editor for ${task.label}`}
            disabled={submitted}
            spellCheck={spellCheck}
            autoCorrect={spellCheck ? 'on' : 'off'}
            autoCapitalize="sentences"
            autoComplete={spellCheck ? 'on' : 'off'}
            value={currentText}
            onChange={(e) => setCurrentText(e.target.value)}
            placeholder="Begin writing your response here…"
            className="min-h-[380px] w-full flex-1 resize-y rounded-xl border p-4 text-sm leading-relaxed"
            style={{
              borderColor: 'var(--mc-border)',
              backgroundColor: 'var(--mc-bg)',
              color: 'var(--mc-text)',
            }}
          />

          {/* Compact Status + Task 1/2 Primary Action Buttons */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {aiResult && activeTaskNum === 1 && aiResult.meta && (
                aiResult.meta.usedChartFacts || aiResult.meta.usedImage ? (
                  <span
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold"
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
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold"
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
                <span className="font-mono-num text-[11px] font-bold" style={{ color: 'var(--mc-brand)' }}>
                  Preparing review…
                </span>
              )}
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-2">
              {submitted ? (
                <>
                  <button
                    type="button"
                    onClick={handleViewReview}
                    className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90"
                    style={{ backgroundColor: 'var(--mc-brand)' }}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>
                      {aiResult ? `View Review (Band ${aiResult.overall_band.toFixed(1)})` : 'View Review'}
                    </span>
                  </button>
                  {activeTaskNum === 1 && nextTask && (
                    <button
                      type="button"
                      onClick={() => setActiveTaskNum(2)}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition hover:opacity-90"
                      style={{
                        borderColor: 'var(--mc-writing)',
                        backgroundColor: 'var(--mc-writing-soft)',
                        color: 'var(--mc-writing)',
                      }}
                    >
                      <span>Go to Next Task</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </>
              ) : activeTaskNum === 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleSubmitAndRequestReview(false)}
                    className="rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90"
                    style={{ backgroundColor: 'var(--mc-writing)' }}
                  >
                    Unlock Review
                  </button>
                  {nextTask && (
                    <button
                      type="button"
                      onClick={() => setActiveTaskNum(2)}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-extrabold transition hover:opacity-90"
                      style={{
                        borderColor: 'var(--mc-border)',
                        backgroundColor: 'var(--mc-surface-muted)',
                        color: 'var(--mc-text)',
                      }}
                    >
                      <span>Go to Next Task</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSubmitAndRequestReview(false)}
                  className="rounded-xl px-5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:opacity-90"
                  style={{ backgroundColor: 'var(--mc-writing)' }}
                >
                  Submit
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Task Switcher (always visible backgrounds on BOTH tasks) */}
      <div className="mc-card mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
        {renderTaskSwitcher('bottom')}
        <p className="font-mono-num text-[11px] font-semibold" style={{ color: 'var(--mc-muted)' }}>
          Task {activeTaskNum} of {tasks.length} · {words} words written
        </p>
      </div>

      {/* Anti-Copy Warning / Friendly Study Tip Popup */}
      {copyNotice && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed bottom-16 left-1/2 z-50 flex max-w-md -translate-x-1/2 items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-bold shadow-2xl md:bottom-6"
          style={{
            backgroundColor: copyNotice.kind === 'warn' ? '#fef2f2' : 'var(--mc-surface)',
            borderColor: copyNotice.kind === 'warn' ? '#dc2626' : 'var(--mc-brand)',
            color: copyNotice.kind === 'warn' ? '#991b1b' : 'var(--mc-text)',
          }}
        >
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0"
            style={{ color: copyNotice.kind === 'warn' ? '#dc2626' : 'var(--mc-brand)' }}
          />
          <span>{copyNotice.text}</span>
        </div>
      )}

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
        onClose={() => setDrawerOpen(false)}
        onRetry={() => void runAiEvaluation(activeTaskNum, { openDrawer: true })}
        onStarVocab={onStarVocab}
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
      <div className="mb-2 flex flex-wrap gap-3 text-[11px] font-semibold" style={{ color: 'var(--mc-text)' }}>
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
