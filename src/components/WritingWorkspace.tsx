import { useEffect, useState } from 'react';
import { Clock, Eye, EyeOff, Lock, RotateCcw, Sparkles } from 'lucide-react';
import { WRITING_APPLICANTS_CHART_DATA } from '../data/originalFullPack';
import { usePersistentState } from '../hooks/usePersistentState';
import type { NormalizedWritingTask, PracticeMode } from '../types/ielts';
import { countWords } from '../utils/answerNormalizer';

interface WritingWorkspaceProps {
  tasks: NormalizedWritingTask[];
  testId: string;
  mode: PracticeMode;
  onSessionUpdate?: (task: number, words: number, minWords: number) => void;
}

export function WritingWorkspace({ tasks, testId, mode, onSessionUpdate }: WritingWorkspaceProps) {
  const [activeTaskNum, setActiveTaskNum] = useState<1 | 2>(1);
  const [draft1, setDraft1] = usePersistentState<string>(`mc:v2:${testId}:w1-draft`, '');
  const [draft2, setDraft2] = usePersistentState<string>(`mc:v2:${testId}:w2-draft`, '');
  const [submitted, setSubmitted] = usePersistentState<boolean>(`mc:v2:${testId}:w-submitted`, false);
  const [presetMinutes, setPresetMinutes] = useState<20 | 40 | 60>(60);
  const [secondsLeft, setSecondsLeft] = usePersistentState<number>(`mc:v2:${testId}:w-timer`, 60 * 60);
  const [running, setRunning] = useState(mode === 'exam' && !submitted);
  const [spellCheck, setSpellCheck] = useState(false); // Real CD-IELTS disables spellcheck!
  const [showSample, setShowSample] = useState(false);

  const task = tasks.find((t) => t.task === activeTaskNum) ?? tasks[0];
  const currentText = activeTaskNum === 1 ? draft1 : draft2;
  const setCurrentText = activeTaskNum === 1 ? setDraft1 : setDraft2;
  const words = countWords(currentText);
  const meetsMin = words >= task.minWords;
  const isExamLocked = mode === 'exam' && !submitted;
  const lowTime = secondsLeft < 300 && !submitted;

  useEffect(() => {
    if (isExamLocked) setShowSample(false);
  }, [isExamLocked]);

  useEffect(() => {
    if (!running || submitted) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s > 1) return s - 1;
        setRunning(false);
        if (mode === 'exam') setSubmitted(true);
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, submitted, mode, setSecondsLeft, setSubmitted]);

  useEffect(() => {
    onSessionUpdate?.(activeTaskNum, words, task.minWords);
  }, [activeTaskNum, words, task.minWords, onSessionUpdate]);

  function applyPreset(mins: 20 | 40 | 60) {
    setPresetMinutes(mins);
    setSecondsLeft(mins * 60);
    setRunning(false);
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Header Bar */}
      <div
        className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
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
                className="rounded px-2 py-1 text-[11px] font-bold"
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
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-bold tabular-nums"
            style={{
              borderColor: lowTime ? '#dc2626' : 'var(--mc-border)',
              color: lowTime ? '#dc2626' : 'var(--mc-text)',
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
        </div>
      </div>

      {/* Two-Column Split Workspace */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div
          className="rounded-2xl border p-5"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-writing)' }}>
            {task.label} · Recommended {task.minutes}m · Min {task.minWords} words
          </p>
          <h1 className="font-display mt-1 text-lg font-extrabold">{task.title}</h1>

          <div
            className="mt-3 space-y-2 rounded-xl border p-4 text-sm font-medium leading-relaxed"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface-muted)' }}
          >
            {task.requirements.map((req, idx) => (
              <p key={idx} className="m-0">
                {req}
              </p>
            ))}
          </div>

          {task.imageUrl ? (
            <img
              src={task.imageUrl}
              alt={task.title}
              className="mt-4 max-h-72 w-full rounded-xl border object-contain p-2"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
            />
          ) : (
            task.svgChart === 'applicants-2026' && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>
                  Applicant Field Preference (%, 2026 — crisp inline SVG)
                </p>
                <ApplicantsChart />
              </div>
            )
          )}

          {/* Model Sample Essay — strictly hidden during Exam Mode */}
          <div className="mt-5">
            {isExamLocked ? (
              <div
                className="flex items-center gap-2 rounded-xl border p-3.5 text-xs"
                style={{ borderColor: '#d97706', backgroundColor: 'var(--mc-writing-soft)', color: 'var(--mc-writing)' }}
              >
                <Lock className="h-4 w-4 shrink-0" />
                Model sample essays are locked during <strong>Exam Mode</strong>. Submit to reveal.
              </div>
            ) : (
              task.sampleParagraphs.length > 0 && (
                <div className="rounded-xl border p-4" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-brand-soft)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--mc-brand)' }}>
                      <Sparkles className="h-3.5 w-3.5" />
                      Original Band 8 Model Sample
                    </p>
                    <button
                      type="button"
                      aria-expanded={showSample}
                      onClick={() => setShowSample((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold"
                      style={{ borderColor: 'var(--mc-brand)', color: 'var(--mc-brand)', backgroundColor: 'var(--mc-surface)' }}
                    >
                      <Eye className="h-3 w-3" />
                      {showSample ? 'Hide Sample' : 'Reveal Sample'}
                    </button>
                  </div>
                  {showSample && (
                    <div className="mt-3 space-y-2.5 text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--mc-text)' }}>
                      {task.sampleParagraphs.map((para, idx) => (
                        <p key={idx} className="m-0">
                          {para}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        </div>

        <div
          className="flex flex-col rounded-2xl border p-5"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <textarea
            aria-label={`Essay editor for ${task.label}`}
            disabled={submitted}
            spellCheck={spellCheck}
            autoCorrect={spellCheck ? 'on' : 'off'}
            autoCapitalize="sentences"
            value={currentText}
            onChange={(e) => setCurrentText(e.target.value)}
            placeholder="Type your response here… (autosaves locally so you never lose work on unstable Wi-Fi)"
            className="min-h-[360px] w-full flex-1 resize-y rounded-xl border p-4 text-sm leading-relaxed"
            style={{
              borderColor: 'var(--mc-border)',
              backgroundColor: 'var(--mc-bg)',
              color: 'var(--mc-text)',
            }}
          />

          {/* Progress Bar toward min words */}
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-black/10">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, Math.round((words / task.minWords) * 100))}%`,
                backgroundColor: meetsMin ? '#16a34a' : 'var(--mc-writing)',
              }}
            />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <span style={{ color: meetsMin ? 'var(--mc-reading)' : 'var(--mc-writing)' }}>
              Words: {words} / {task.minWords} min {meetsMin ? '✓' : ''}
            </span>
            <div className="flex items-center gap-2">
              <span style={{ color: 'var(--mc-muted)' }}>Autosaved</span>
              {submitted ? (
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="rounded-lg border px-3 py-1 text-xs font-bold"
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
                  }}
                  className="rounded-lg px-3.5 py-1 text-xs font-bold text-white"
                  style={{ backgroundColor: 'var(--mc-writing)' }}
                >
                  Finish &amp; Reveal Sample
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ApplicantsChart() {
  const maxVal = 50;
  const barColors = ['#0b3b8c', '#1a7347', '#b45c0c'];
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
      <svg viewBox="0 0 420 190" className="h-auto w-full" role="img" aria-label="Bar chart of applicant subject preferences for Bangladesh, India, and Pakistan">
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
                    <text x={gx + bIdx * 20 + 8} y={y - 3} textAnchor="middle" fontSize="8" fill="currentColor" opacity="0.75">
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
