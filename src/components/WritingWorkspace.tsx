import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Maximize2,
  RotateCcw,
  Sparkles,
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
  const [presetMinutes, setPresetMinutes] = useState<20 | 40 | 60>(60);
  const [secondsLeft, setSecondsLeft] = usePersistentState<number>(`mc:v2:${testId}:w-timer`, 60 * 60);
  const [running, setRunning] = useState(mode === 'exam' && !submitted);
  const [spellCheck, setSpellCheck] = useState(false); // Real CD-IELTS disables spellcheck!
  const [showSample, setShowSample] = useState(false);
  const [chartZoomOpen, setChartZoomOpen] = useState(false);

  // AI Examiner drawer state (tracked per task so Task 1 VL/fallback badges never bleed onto Task 2)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<{ code: string; message: string } | null>(null);
  const [aiResults, setAiResults] = useState<Partial<Record<1 | 2, WritingEvaluationResult>>>({});
  const aiResult = aiResults[activeTaskNum] ?? null;

  const chartSvgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    setActiveTaskNum(initialTask ?? 1);
    setAiResults({});
    setAiError(null);
    setDrawerOpen(false);
    setShowSample(false);
  }, [testId, initialTask]);

  useEffect(() => {
    onPartVisit?.(activeTaskNum);
  }, [activeTaskNum, onPartVisit]);

  const task = tasks.find((t) => t.task === activeTaskNum) ?? tasks[0];
  const currentText = activeTaskNum === 1 ? draft1 : draft2;
  const setCurrentText = activeTaskNum === 1 ? setDraft1 : setDraft2;
  const words = countWords(currentText);
  const paragraphs = currentText.trim() ? currentText.trim().split(/\n\s*\n/).filter(Boolean).length : 0;
  const meetsMin = words >= task.minWords;
  const isExamLocked = mode === 'exam' && !submitted;
  const elapsedSec = Math.max(0, presetMinutes * 60 - secondsLeft);
  const timerState = secondsLeft < 120 && !submitted ? 'crimson' : secondsLeft < 600 && !submitted ? 'amber' : 'calm';

  useEffect(() => {
    if (isExamLocked) setShowSample(false);
  }, [isExamLocked]);

  useEffect(() => {
    if (!running || submitted) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s > 1) return s - 1;
        setRunning(false);
        playSoftCue('timer-end', soundEnabled);
        if (mode === 'exam') setSubmitted(true);
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, submitted, mode, soundEnabled, setSecondsLeft, setSubmitted]);

  useEffect(() => {
    onSessionUpdate?.(activeTaskNum, words, task.minWords);
  }, [activeTaskNum, words, task.minWords, onSessionUpdate]);

  function applyPreset(mins: 20 | 40 | 60) {
    setPresetMinutes(mins);
    setSecondsLeft(mins * 60);
    setRunning(false);
  }

  function clearCurrentTask() {
    if (activeTaskNum === 1) setDraft1('');
    else setDraft2('');
    setAiResults((prev) => {
      const next = { ...prev };
      delete next[activeTaskNum];
      return next;
    });
    setAiError(null);
    setDrawerOpen(false);
    setSubmitted(false);
  }

  function clearAllWriting(removeHistory = false) {
    setDraft1('');
    setDraft2('');
    setSubmitted(false);
    setRunning(false);
    setSecondsLeft(60 * 60);
    setPresetMinutes(60);
    setAiResults({});
    setAiError(null);
    setDrawerOpen(false);
    setShowSample(false);
    clearWritingCacheKeys(testId);
    if (removeHistory) onClearHistory?.();
  }

  async function runAiEvaluation() {
    if (words < 10) {
      setAiError({ code: 'TOO_SHORT', message: 'Please write at least 10 words before asking the AI Examiner to grade.' });
      setDrawerOpen(true);
      return;
    }
    setDrawerOpen(true);
    setAiLoading(true);
    setAiError(null);
    setAiResults((prev) => ({ ...prev, [activeTaskNum]: undefined }));

    let imageDataUrl: string | undefined;
    if (activeTaskNum === 1) {
      if (task.imageUrl) {
        imageDataUrl = await imageUrlToDataUrl(task.imageUrl, 1024);
      } else if (task.svgChart === 'applicants-2026') {
        imageDataUrl = await svgElementToPngDataUrl(chartSvgRef.current, 1024);
      }
    }

    const res = await evaluateWritingWithAi({
      taskType: activeTaskNum === 1 ? 'task1' : 'task2',
      prompt: task.requirements.join(' '),
      essay: currentText,
      wordCount: words,
      imageDataUrl,
    });

    setAiLoading(false);
    if (!res.ok) {
      setAiError({ code: res.code, message: res.message });
      return;
    }
    setAiResults((prev) => ({ ...prev, [activeTaskNum]: res.result }));
    playSoftCue('submit', soundEnabled);
    onRecordAttempt({
      id: `att-w-${Date.now()}`,
      skill: 'writing',
      title: `Task ${activeTaskNum} · ${task.title}`,
      mode,
      timestamp: Date.now(),
      band: res.result.overall_band,
      durationSec: elapsedSec || 300,
      aiSummary: res.result,
    });
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const elMm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const elSs = String(elapsedSec % 60).padStart(2, '0');
  const ringPct = Math.min(100, Math.round((words / task.minWords) * 100));
  const ringR = 16;
  const ringC = 2 * Math.PI * ringR;
  const ringOff = ringC - (ringPct / 100) * ringC;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Studio Toolbar */}
      <div className="mc-card mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {tasks.map((t) => {
            const active = t.task === activeTaskNum;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTaskNum(t.task)}
                className="rounded-lg border px-3.5 py-1.5 text-xs font-bold transition sm:text-sm"
                style={{
                  borderColor: active ? 'var(--mc-writing)' : 'transparent',
                  backgroundColor: active ? 'var(--mc-writing-soft)' : 'transparent',
                  color: active ? 'var(--mc-writing)' : 'var(--mc-muted)',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: 'var(--mc-border)' }}>
            {([20, 40, 60] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => applyPreset(m)}
                className="font-mono-num rounded px-2 py-1 text-[11px] font-bold"
                style={{
                  backgroundColor: presetMinutes === m ? 'var(--mc-writing-soft)' : 'transparent',
                  color: presetMinutes === m ? 'var(--mc-writing)' : 'var(--mc-muted)',
                }}
              >
                {m}m
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={spellCheck}
            onClick={() => setSpellCheck((s) => !s)}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
            style={{ borderColor: 'var(--mc-border)', color: spellCheck ? 'var(--mc-brand)' : 'var(--mc-muted)' }}
          >
            <EyeOff className="h-3.5 w-3.5" />
            Spellcheck {spellCheck ? 'ON' : 'OFF'}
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
            }}
          >
            <Clock className="h-3.5 w-3.5" />
            {mm}:{ss} ({running ? 'Pause' : 'Start'})
          </button>

          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(presetMinutes * 60);
              setSubmitted(false);
            }}
            aria-label="Reset writing timer"
            className="rounded-lg border p-1.5"
            style={{ borderColor: 'var(--mc-border)' }}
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
              secondsLeft < presetMinutes * 60
            }
            onClearPart={clearCurrentTask}
            onClearAll={(rmHist) => clearAllWriting(rmHist)}
          />
        </div>
      </div>

      {/* Two-Column Split Studio */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="mc-card mc-enter rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-writing)' }}>
              {task.label} · Target {task.minutes}m · Min {task.minWords} words
            </p>
            <span className="font-mono-num text-[11px]" style={{ color: 'var(--mc-muted)' }}>
              Elapsed {elMm}:{elSs}
            </span>
          </div>
          <h1 className="font-display mt-1 text-xl font-bold">{task.title}</h1>

          <div
            className="mt-3 space-y-2 rounded-xl border p-4 text-sm leading-relaxed"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface-muted)' }}
          >
            {task.requirements.map((req, idx) => (
              <p key={idx} className="m-0">{req}</p>
            ))}
          </div>

          {task.imageUrl ? (
            <div className="relative mt-4">
              <img
                src={task.imageUrl}
                alt={task.title}
                className="max-h-72 w-full rounded-xl border object-contain p-2"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
              />
              <button
                type="button"
                onClick={() => setChartZoomOpen(true)}
                className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface)' }}
              >
                <Maximize2 className="h-3 w-3" />
                Zoom
              </button>
            </div>
          ) : (
            task.svgChart === 'applicants-2026' && (
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>
                    Applicant Field Preference (%, 2026 — crisp SVG + sent to VL examiner)
                  </p>
                  <button
                    type="button"
                    onClick={() => setChartZoomOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold"
                    style={{ borderColor: 'var(--mc-border)' }}
                  >
                    <Maximize2 className="h-3 w-3" />
                    Zoom
                  </button>
                </div>
                <ApplicantsChart svgRef={chartSvgRef} />
              </div>
            )
          )}

          {/* Model Sample Essay — strictly locked during Exam Mode */}
          <div className="mt-5">
            {isExamLocked ? (
              <div
                className="flex items-center gap-2 rounded-xl border p-3.5 text-xs"
                style={{ borderColor: '#b45309', backgroundColor: 'var(--mc-writing-soft)', color: 'var(--mc-writing)' }}
              >
                <Lock className="h-4 w-4 shrink-0" />
                Model sample essays and AI grading are locked during <strong>Exam Mode</strong>. Submit to unlock.
              </div>
            ) : (
              task.sampleParagraphs.length > 0 && (
                <div className="rounded-xl border p-4" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-brand-soft)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--mc-brand)' }}>
                      <Eye className="h-3.5 w-3.5" />
                      Original Band 8 Model Sample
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
                    <div className="font-reading-serif mt-3 space-y-2.5 text-sm leading-relaxed">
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

        {/* Right Column: Essay Editor + Word Ring + AI CTA */}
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

            {!isExamLocked && (
              <button
                type="button"
                onClick={runAiEvaluation}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
                style={{ backgroundColor: 'var(--mc-brand)' }}
              >
                <Sparkles className="h-3.5 w-3.5" style={{ color: '#f0ad42' }} />
                {aiLoading ? 'Grading…' : 'Evaluate with AI Examiner'}
              </button>
            )}
          </div>

          <textarea
            aria-label={`Essay editor for ${task.label}`}
            disabled={submitted}
            spellCheck={spellCheck}
            autoCorrect={spellCheck ? 'on' : 'off'}
            autoCapitalize="sentences"
            value={currentText}
            onChange={(e) => setCurrentText(e.target.value)}
            placeholder="Begin writing your response here… (autosaves every keystroke; spellcheck is OFF to match real CD-IELTS)"
            className="min-h-[380px] w-full flex-1 resize-y rounded-xl border p-4 text-sm leading-relaxed"
            style={{
              borderColor: 'var(--mc-border)',
              backgroundColor: 'var(--mc-bg)',
              color: 'var(--mc-text)',
            }}
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            {aiResult && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="font-mono-num inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-bold"
                  style={{ borderColor: 'var(--mc-brass)', backgroundColor: 'var(--mc-brass-soft)', color: 'var(--mc-brass)' }}
                >
                  <Sparkles className="h-3 w-3" />
                  View Last Report: Band {aiResult.overall_band.toFixed(1)}
                </button>
                {activeTaskNum === 1 && aiResult.meta && (
                  aiResult.meta.usedImage ? (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{ backgroundColor: 'var(--mc-reading-soft)', color: 'var(--mc-reading)' }}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      VL chart read
                    </span>
                  ) : (
                    <span
                      title={
                        aiResult.meta.fallbackReason ??
                        `Text-only grading via ${aiResult.meta.model}; chart image was not read.`
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200"
                    >
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      Text-only · chart not read
                    </span>
                  )
                )}
              </div>
            )}
            <div className="ml-auto flex items-center gap-2">
              {submitted ? (
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="rounded-lg border px-3 py-1.5 text-xs font-bold"
                  style={{ borderColor: 'var(--mc-border)' }}
                >
                  Edit Again
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(true);
                    setRunning(false);
                    setShowSample(true);
                    playSoftCue('submit', soundEnabled);
                  }}
                  className="rounded-lg px-4 py-1.5 text-xs font-bold text-white"
                  style={{ backgroundColor: 'var(--mc-writing)' }}
                >
                  Finish &amp; Unlock Review
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Task 1 Chart Zoom Lightbox */}
      {chartZoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setChartZoomOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Zoomed chart preview"
            className="w-full max-w-3xl rounded-2xl border p-5 shadow-2xl"
            style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">{task.title}</h2>
              <button type="button" onClick={() => setChartZoomOpen(false)} aria-label="Close chart zoom">
                <X className="h-5 w-5" />
              </button>
            </div>
            {task.imageUrl ? (
              <img src={task.imageUrl} alt={task.title} className="max-h-[75vh] w-full object-contain" />
            ) : (
              <ApplicantsChart />
            )}
          </div>
        </div>
      )}

      {/* Multimodal AI Examiner Report Drawer */}
      <AiExaminerDrawer
        open={drawerOpen}
        loading={aiLoading}
        error={aiError}
        result={aiResult}
        sourceLabel={`Writing Task ${activeTaskNum}`}
        starredWords={starredWords}
        onClose={() => setDrawerOpen(false)}
        onRetry={runAiEvaluation}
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
      <div className="mb-2 flex flex-wrap gap-3 text-[11px] font-semibold">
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
