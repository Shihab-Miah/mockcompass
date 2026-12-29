import { useEffect, useRef, useState } from 'react';
import { BarChart3, Calculator, Home, Keyboard, Layers, Menu, StickyNote, X } from 'lucide-react';
import type { AppView } from './Header';

interface RightToolRailProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onOpenTypingTest: () => void;
  notesCount: number;
  vocabCount: number;
}

/**
 * Right-edge expandable TOOLS sidebar (desktop/laptop only).
 * Order: Home -> Progress -> Notes -> Vocab -> Typing Skill -> BandCalc.
 *  - Upright stacked "TOOLS" pill with subtle ~3x/min breathing pulse when collapsed.
 *  - Explicit × close button inside the expanded drawer.
 *  - Clicking outside the drawer border (or pressing Escape) shrinks it right back.
 */
export function RightToolRail({ activeView, onNavigate, onOpenTypingTest, notesCount, vocabCount }: RightToolRailProps) {
  const [open, setOpen] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (drawerRef.current && !drawerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const tools: Array<{ id: AppView | 'typing'; label: string; icon: typeof BarChart3; badge?: number }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'progress', label: 'Progress', icon: BarChart3 },
    { id: 'notes', label: 'Notes', icon: StickyNote, badge: notesCount > 0 ? notesCount : undefined },
    { id: 'vocab', label: 'Vocab', icon: Layers, badge: vocabCount > 0 ? vocabCount : undefined },
    { id: 'typing', label: 'Typing Skill', icon: Keyboard },
    { id: 'calculator', label: 'BandCalc', icon: Calculator },
  ];

  return (
    <div className="hidden md:block">
      {/* Upright stacked TOOLS pill near the right wall (readable, ~3x/min subtle breathe) */}
      {!open && (
        <button
          type="button"
          aria-label="Open TOOLS sidebar"
          aria-expanded={false}
          onClick={() => setOpen(true)}
          className="mc-tools-fab fixed right-1.5 top-1/2 z-40 flex -translate-y-1/2 flex-col items-center gap-0.5 rounded-2xl border border-white/35 px-2.5 py-3 text-[11px] font-extrabold leading-none text-white shadow-xl transition hover:opacity-95"
          style={{ backgroundColor: 'var(--mc-brand)' }}
        >
          <Menu className="mb-1 h-4 w-4 shrink-0" />
          <span aria-hidden="true" className="flex flex-col items-center gap-[3px]">
            {'TOOLS'.split('').map((ch, i) => (
              <span key={i}>{ch}</span>
            ))}
          </span>
        </button>
      )}

      {/* Expanded Floating TOOLS Drawer */}
      {open && (
        <aside
          ref={drawerRef}
          aria-label="TOOLS"
          data-state="active"
          className="mc-right-rail fixed right-1.5 top-1/2 z-50 w-48 -translate-y-1/2 rounded-2xl border p-2.5 shadow-2xl"
          style={{
            backgroundColor: 'var(--mc-surface)',
            borderColor: 'var(--mc-border)',
          }}
        >
          <div
            className="mb-2 flex items-center justify-between border-b px-1.5 pb-2"
            style={{ borderColor: 'var(--mc-border)' }}
          >
            <span
              className="text-[11px] font-extrabold uppercase tracking-wider"
              style={{ color: 'var(--mc-muted)' }}
            >
              TOOLS
            </span>
            <button
              type="button"
              aria-label="Close TOOLS"
              onClick={() => setOpen(false)}
              className="flex h-6 w-6 items-center justify-center rounded-lg border transition hover:opacity-80"
              style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <nav className="space-y-1">
            {tools.map(({ id, label, icon: Icon, badge }) => {
              const active = id !== 'typing' && activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    if (id === 'typing') onOpenTypingTest();
                    else onNavigate(id);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-bold transition hover:translate-x-[-2px]"
                  style={{
                    backgroundColor: active ? 'var(--mc-brand-soft)' : 'transparent',
                    color: active ? 'var(--mc-brand)' : 'var(--mc-text)',
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 truncate">{label}</span>
                  {badge !== undefined && (
                    <span
                      className="font-mono-num rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                      style={{ backgroundColor: 'var(--mc-brass-soft)', color: 'var(--mc-brass)' }}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>
      )}
    </div>
  );
}
