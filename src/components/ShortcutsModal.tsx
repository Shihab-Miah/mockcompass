import { useEffect, useRef } from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Space', desc: 'Play / Pause Listening audio (when not typing in a field)' },
  { keys: '← / →', desc: 'Rewind / Forward Listening audio by 10 seconds (Practice Mode)' },
  { keys: '← / → (Splitter)', desc: 'Resize Reading split pane when the divider is focused' },
  { keys: 'Esc', desc: 'Close popovers, glossary modals, or this shortcuts dialog' },
  { keys: 'Ctrl / Cmd + F', desc: 'Native browser search remains safe & unobstructed' },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mc-shortcuts-title"
        className="w-full max-w-md rounded-2xl border p-5 shadow-2xl"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="mc-shortcuts-title" className="font-display flex items-center gap-2 text-lg font-extrabold">
            <Keyboard className="h-5 w-5" style={{ color: 'var(--mc-brand)' }} />
            Keyboard Shortcuts
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts dialog"
            className="rounded-lg p-1"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ul className="mt-4 space-y-2.5 text-sm">
          {SHORTCUTS.map((s) => (
            <li key={s.keys} className="flex items-start justify-between gap-3 border-b pb-2 last:border-b-0" style={{ borderColor: 'var(--mc-border)' }}>
              <span style={{ color: 'var(--mc-muted)' }}>{s.desc}</span>
              <kbd
                className="shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold"
                style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-surface-muted)' }}
              >
                {s.keys}
              </kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
