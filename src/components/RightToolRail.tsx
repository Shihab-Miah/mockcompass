import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Calculator, Layers, StickyNote } from 'lucide-react';
import type { AppView } from './Header';

interface RightToolRailProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  notesCount: number;
  vocabCount: number;
}

type RailState = 'active' | 'faded' | 'collapsed';

/**
 * Right-edge expandable study tools sidebar (desktop/laptop only).
 * Order: Progress -> Notes -> Vocab -> BandCalc.
 * Auto-fade after 3s untouched; smoothly tucks flush to right edge after 5s.
 */
export function RightToolRail({ activeView, onNavigate, notesCount, vocabCount }: RightToolRailProps) {
  const [railState, setRailState] = useState<RailState>('active');
  const fadeTimerRef = useRef<number | null>(null);
  const collapseTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
  }, []);

  const scheduleAutoHide = useCallback(() => {
    clearTimers();
    setRailState('active');
    fadeTimerRef.current = window.setTimeout(() => {
      setRailState('faded');
    }, 3000);
    collapseTimerRef.current = window.setTimeout(() => {
      setRailState('collapsed');
    }, 5000);
  }, [clearTimers]);

  useEffect(() => {
    scheduleAutoHide();
    return clearTimers;
  }, [scheduleAutoHide, clearTimers]);

  const tools: Array<{ id: AppView; label: string; icon: typeof BarChart3; badge?: number }> = [
    { id: 'progress', label: 'Progress', icon: BarChart3 },
    { id: 'notes', label: 'Notes', icon: StickyNote, badge: notesCount > 0 ? notesCount : undefined },
    { id: 'vocab', label: 'Vocab', icon: Layers, badge: vocabCount > 0 ? vocabCount : undefined },
    { id: 'calculator', label: 'BandCalc', icon: Calculator },
  ];

  const handleInteract = () => {
    clearTimers();
    setRailState('active');
  };

  const handleOpenClick = () => {
    scheduleAutoHide();
  };

  return (
    <div className="hidden md:block">
      {/* Minimal docked handle shown when collapsed */}
      <button
        type="button"
        aria-label="Open study tools sidebar"
        onClick={handleOpenClick}
        onMouseEnter={handleInteract}
        onFocus={handleInteract}
        className={`fixed right-0 top-1/2 z-40 -translate-y-1/2 rounded-l-xl px-1.5 py-3 text-[10px] font-extrabold uppercase tracking-widest text-white shadow-lg transition-all duration-300 ${
          railState === 'collapsed' ? 'translate-x-0 opacity-100' : 'pointer-events-none translate-x-full opacity-0'
        }`}
        style={{
          backgroundColor: 'var(--mc-brand)',
          writingMode: 'vertical-rl',
        }}
      >
        Tools
      </button>

      {/* Expandable Floating Right Rail */}
      <aside
        aria-label="Quick study tools"
        data-state={railState}
        onMouseEnter={handleInteract}
        onMouseLeave={scheduleAutoHide}
        onFocusCapture={handleInteract}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            scheduleAutoHide();
          }
        }}
        className="mc-right-rail fixed right-2.5 top-1/2 z-40 w-40 -translate-y-1/2 rounded-2xl border p-2 shadow-xl"
        style={{
          backgroundColor: 'var(--mc-surface)',
          borderColor: 'var(--mc-border)',
        }}
      >
        <p
          className="mb-1.5 px-2 text-[10px] font-extrabold uppercase tracking-wider"
          style={{ color: 'var(--mc-muted)' }}
        >
          Study Tools
        </p>
        <nav className="space-y-1">
          {tools.map(({ id, label, icon: Icon, badge }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  onNavigate(id);
                  scheduleAutoHide();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold transition hover:translate-x-[-2px]"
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
    </div>
  );
}
