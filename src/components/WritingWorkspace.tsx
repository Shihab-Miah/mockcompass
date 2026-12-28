import { useEffect, useState } from 'react';
import { Clock, EyeOff, RotateCcw, Sparkles } from 'lucide-react';
import { ORIGINAL_WRITING_TASKS } from '../data/demoTests';
import { usePersistentState } from '../hooks/usePersistentState';
import { countWords } from '../utils/answerNormalizer';

export function WritingWorkspace() {
  const [taskKey, setTaskKey] = useState<'task1' | 'task2'>('task1');
  const [draft1, setDraft1] = usePersistentState<string>('mc:w1:draft', '');
  const [draft2, setDraft2] = usePersistentState<string>('mc:w2:draft', '');
  const [spellCheck, setSpellCheck] = useState(false); // Real CD-IELTS disables spellcheck!
  const [secondsLeft, setSecondsLeft] = useState(60 * 60);
  const [running, setRunning] = useState(false);

  const task = ORIGINAL_WRITING_TASKS[taskKey];
  const currentText = taskKey === 'task1' ? draft1 : draft2;
  const setCurrentText = taskKey === 'task1' ? setDraft1 : setDraft2;
  const words = countWords(currentText);
  const meetsMin = words >= task.minWords;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setSecondsLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* Header Bar */}
      <div
        className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        <div className="flex items-center gap-2">
          {(['task1', 'task2'] as const).map((k) => {
            const active = taskKey === k;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setTaskKey(k)}
                className="rounded-lg px-3.5 py-1.5 text-xs font-bold transition sm:text-sm"
                style={{
                  backgroundColor: active ? 'var(--mc-writing-soft)' : 'transparent',
                  color: active ? 'var(--mc-writing)' : 'var(--mc-muted)',
                  border: active ? '1px solid var(--mc-writing)' : '1px solid transparent',
                }}
              >
                {ORIGINAL_WRITING_TASKS[k].label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSpellCheck((s) => !s)}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
            style={{ borderColor: 'var(--mc-border)', color: spellCheck ? 'var(--mc-brand)' : 'var(--mc-muted)' }}
          >
            <EyeOff className="h-3.5 w-3.5" />
            Spellcheck {spellCheck ? 'ON' : 'OFF (Real Exam)'}
          </button>

          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-bold"
            style={{ borderColor: 'var(--mc-border)' }}
          >
            <Clock className="h-3.5 w-3.5" />
            {mm}:{ss} ({running ? 'Pause' : 'Start'})
          </button>

          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(60 * 60);
            }}
            aria-label="Reset timer"
            className="rounded-lg border p-1.5"
            style={{ borderColor: 'var(--mc-border)' }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Two-Column Workspace */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div
          className="rounded-2xl border p-5"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <p className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--mc-writing)' }}>
            {task.label} · Recommended {task.minutes} minutes · Min {task.minWords} words
          </p>
          <p className="mt-3 rounded-xl border p-4 text-sm font-medium leading-relaxed" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface-muted)' }}>
            {task.prompt}
          </p>

          {taskKey === 'task1' && (
            <div className="mt-5">
              <p className="mb-2 text-xs font-bold" style={{ color: 'var(--mc-muted)' }}>
                Applicant Field Preference (%, 2026 — crisp inline SVG, zero blurry JPEGs)
              </p>
              <ApplicantsChart />
            </div>
          )}

          <div
            className="mt-5 rounded-xl border p-4 text-xs"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-brand-soft)' }}
          >
            <p className="flex items-center gap-1.5 font-bold" style={{ color: 'var(--mc-brand)' }}>
              <Sparkles className="h-3.5 w-3.5" />
              Phase 2 Roadmap: Streaming AI Rubric Evaluator
            </p>
            <p className="mt-1" style={{ color: 'var(--mc-text)' }}>
              Next milestone connects this editor via SSE to a calibrated 4-criterion grader (Task Achievement/Response, Coherence &amp; Cohesion, Lexical Resource, Grammatical Range) with clickable inline error spans and a &ldquo;+1 Band Rewrite&rdquo; diff.
            </p>
          </div>
        </div>

        <div
          className="flex flex-col rounded-2xl border p-5"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <textarea
            aria-label={`Essay editor for ${task.label}`}
            spellCheck={spellCheck}
            autoCorrect={spellCheck ? 'on' : 'off'}
            autoCapitalize="sentences"
            value={currentText}
            onChange={(e) => setCurrentText(e.target.value)}
            placeholder="Type your response here… (autosaves locally so you never lose work on unstable Wi-Fi)"
            className="min-h-[340px] w-full flex-1 resize-y rounded-xl border p-4 text-sm leading-relaxed"
            style={{
              borderColor: 'var(--mc-border)',
              backgroundColor: 'var(--mc-bg)',
              color: 'var(--mc-text)',
            }}
          />
          <div className="mt-3 flex items-center justify-between text-xs font-semibold">
            <span style={{ color: meetsMin ? 'var(--mc-reading)' : 'var(--mc-writing)' }}>
              Words: {words} / {task.minWords} min {meetsMin ? '✓' : ''}
            </span>
            <span style={{ color: 'var(--mc-muted)' }}>Autosaved locally</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ApplicantsChart() {
  const data = ORIGINAL_WRITING_TASKS.task1.chartData;
  const maxVal = 50;
  const barColors = ['#0b3b8c', '#1f7a4d', '#c26d18'];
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
        {data.map((row, idx) => {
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
