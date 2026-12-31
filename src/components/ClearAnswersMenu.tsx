import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Eraser, Trash2 } from 'lucide-react';

interface ClearAnswersMenuProps {
  skillLabel: 'Listening' | 'Reading' | 'Writing' | 'Speaking';
  partLabel: string;
  hasPartData: boolean;
  hasAllData: boolean;
  onClearPart: () => void;
  onClearAll: (removeHistory: boolean) => void;
  showHistoryOption?: boolean;
}

type ConfirmTarget = 'part' | 'all' | null;

/**
 * Jumpinto-style compact Eraser dropdown for clearing either the active part
 * or the entire skill test (wiping localStorage cache cleanly for a fresh start).
 */
export function ClearAnswersMenu({
  skillLabel,
  partLabel,
  hasPartData,
  hasAllData,
  onClearPart,
  onClearAll,
  showHistoryOption = true,
}: ClearAnswersMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget>(null);
  const [removeHistory, setRemoveHistory] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!confirmTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmTarget]);

  const disabled = !hasPartData && !hasAllData;

  return (
    <div ref={wrapRef} className="relative inline-flex">
      <button
        type="button"
        aria-label={`Clear ${skillLabel} answers`}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        onClick={() => setMenuOpen((o) => !o)}
        title={disabled ? 'Nothing saved to clear yet' : 'Clear this part or reset entire test'}
        className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition hover:opacity-90"
        style={{
          borderColor: menuOpen ? '#dc2626' : 'var(--mc-border)',
          backgroundColor: menuOpen ? 'rgba(220,38,38,0.08)' : 'transparent',
          color: disabled ? 'var(--mc-muted)' : 'var(--mc-text)',
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <Eraser className="h-3.5 w-3.5" />
        <ChevronDown className="h-3 w-3" />
      </button>

      {menuOpen && (
        <div
          role="menu"
          aria-label="Clear answers options"
          className="absolute right-0 top-full z-40 mt-1.5 w-52 overflow-hidden rounded-xl border p-1 shadow-xl"
          style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
        >
          <button
            type="button"
            role="menuitem"
            disabled={!hasPartData}
            onClick={() => {
              setMenuOpen(false);
              setRemoveHistory(false);
              setConfirmTarget('part');
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition hover:bg-black/5 disabled:opacity-40"
            style={{ color: 'var(--mc-text)' }}
          >
            <Eraser className="h-3.5 w-3.5 shrink-0" />
            <span>Clear This {partLabel}</span>
          </button>

          <div className="my-1 border-t" style={{ borderColor: 'var(--mc-border)' }} />

          <button
            type="button"
            role="menuitem"
            disabled={!hasAllData}
            onClick={() => {
              setMenuOpen(false);
              setRemoveHistory(false);
              setConfirmTarget('all');
            }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-bold text-rose-600 transition hover:bg-rose-500/10 disabled:opacity-40 dark:text-rose-400"
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" />
            <span>Clear All of {skillLabel}</span>
          </button>
        </div>
      )}

      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmTarget(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={confirmTarget === 'part' ? `Clear ${partLabel}` : `Clear all of ${skillLabel}`}
            className="w-full max-w-sm rounded-2xl border p-5 shadow-2xl"
            style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
          >
            <h3 className="font-display text-lg font-extrabold">
              {confirmTarget === 'part'
                ? `Clear all data in ${partLabel}?`
                : `Reset all of ${skillLabel} for this test?`}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--mc-muted)' }}>
              {confirmTarget === 'part'
                ? `Removes your saved ${skillLabel === 'Writing' ? 'draft' : skillLabel === 'Speaking' ? 'notes & transcript' : 'answers, flags, and highlights'} in ${partLabel} only. Other parts stay untouched.`
                : `Wipes all ${skillLabel} answers, ${skillLabel === 'Reading' ? 'highlights, ' : skillLabel === 'Writing' ? 'Task 1 & 2 drafts, AI feedback, ' : skillLabel === 'Speaking' ? 'notes, transcript, ' : ''}flags, timer, and removes this test's cached data from local storage so you can start completely fresh.`}
            </p>

            {confirmTarget === 'all' && showHistoryOption && (
              <label
                className="mt-3 flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
              >
                <input
                  type="checkbox"
                  checked={removeHistory}
                  onChange={(e) => setRemoveHistory(e.target.checked)}
                />
                <span>Also remove this test&apos;s past attempts from Progress</span>
              </label>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="rounded-lg border px-3.5 py-1.5 text-xs font-bold"
                style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmTarget;
                  const rmHist = removeHistory;
                  setConfirmTarget(null);
                  if (target === 'part') onClearPart();
                  else onClearAll(rmHist);
                }}
                className="rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700"
              >
                {confirmTarget === 'part' ? `Clear ${partLabel}` : 'Clear & Start Fresh'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
