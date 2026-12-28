import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Compass,
  Headphones,
  Home,
  Layers,
  Monitor,
  Moon,
  PenLine,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { BUILD_META } from '../config/buildMeta';

export type AppView = 'home' | 'listening' | 'reading' | 'writing' | 'vocab' | 'calculator';
export type ColorSchemePref = 'system' | 'light' | 'dark';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  colorScheme: ColorSchemePref;
  onChangeColorScheme: (pref: ColorSchemePref) => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
  vocabCount: number;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Home; accent?: string }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'listening', label: 'Listening', icon: Headphones, accent: 'var(--mc-listening)' },
  { id: 'reading', label: 'Reading', icon: BookOpen, accent: 'var(--mc-reading)' },
  { id: 'writing', label: 'Writing', icon: PenLine, accent: 'var(--mc-writing)' },
  { id: 'vocab', label: 'Vocab', icon: Layers },
  { id: 'calculator', label: 'Calculator', icon: Calculator },
];

export function Header({
  activeView,
  onNavigate,
  colorScheme,
  onChangeColorScheme,
  highContrast,
  onToggleHighContrast,
  vocabCount,
}: HeaderProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    }
    if (settingsOpen) {
      document.addEventListener('mousedown', handleOutside);
      return () => document.removeEventListener('mousedown', handleOutside);
    }
  }, [settingsOpen]);

  return (
    <header
      className="sticky top-0 z-40 border-b px-3 sm:px-5"
      style={{
        backgroundColor: 'var(--mc-surface)',
        borderColor: 'var(--mc-border)',
      }}
    >
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex shrink-0 items-center gap-2 rounded-lg px-1.5 py-1 text-left transition hover:opacity-90"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white shadow-sm"
            style={{ backgroundColor: 'var(--mc-brand)' }}
          >
            <Compass className="h-4.5 w-4.5" strokeWidth={2.2} />
          </span>
          <span className="leading-tight">
            <span className="font-display block text-sm font-extrabold tracking-tight sm:text-base">
              {BUILD_META.appName}
            </span>
            <span className="hidden text-[10px] font-medium sm:block" style={{ color: 'var(--mc-muted)' }}>
              IELTS · v{BUILD_META.version}
            </span>
          </span>
        </button>

        <nav aria-label="Primary" className="flex min-w-0 items-center gap-1 overflow-x-auto py-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition sm:text-sm"
                style={{
                  backgroundColor: active ? 'var(--mc-brand-soft)' : 'transparent',
                  color: active ? 'var(--mc-brand)' : 'var(--mc-muted)',
                }}
              >
                <Icon
                  className="h-4 w-4"
                  style={{ color: item.accent && active ? item.accent : undefined }}
                />
                <span className="hidden sm:inline">{item.label}</span>
                {item.id === 'vocab' && vocabCount > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: 'var(--mc-brand)',
                      color: '#fff',
                    }}
                  >
                    {vocabCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-expanded={settingsOpen}
            aria-label="Display and accessibility settings"
            className="flex h-9 w-9 items-center justify-center rounded-lg border transition"
            style={{
              borderColor: 'var(--mc-border)',
              backgroundColor: settingsOpen ? 'var(--mc-surface-muted)' : 'transparent',
              color: 'var(--mc-text)',
            }}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          {settingsOpen && (
            <div
              role="dialog"
              aria-label="Display preferences"
              className="absolute right-0 mt-2 w-64 rounded-xl border p-3 shadow-lg"
              style={{
                backgroundColor: 'var(--mc-surface)',
                borderColor: 'var(--mc-border)',
              }}
            >
              <p className="mb-2 text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
                Color Theme
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'system' as const, label: 'Auto', Icon: Monitor },
                  { id: 'light' as const, label: 'Light', Icon: Sun },
                  { id: 'dark' as const, label: 'Dark', Icon: Moon },
                ].map(({ id, label, Icon }) => {
                  const selected = colorScheme === id && !highContrast;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        if (highContrast) onToggleHighContrast();
                        onChangeColorScheme(id);
                      }}
                      className="flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-xs font-semibold transition"
                      style={{
                        borderColor: selected ? 'var(--mc-brand)' : 'var(--mc-border)',
                        backgroundColor: selected ? 'var(--mc-brand-soft)' : 'transparent',
                        color: selected ? 'var(--mc-brand)' : 'var(--mc-text)',
                      }}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 border-t pt-3" style={{ borderColor: 'var(--mc-border)' }}>
                <button
                  type="button"
                  onClick={onToggleHighContrast}
                  className="flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition"
                  style={{
                    borderColor: highContrast ? '#000' : 'var(--mc-border)',
                    backgroundColor: highContrast ? '#ffd54f' : 'transparent',
                    color: highContrast ? '#000' : 'var(--mc-text)',
                  }}
                >
                  <span>CD-IELTS High Contrast</span>
                  <span className="rounded px-1.5 py-0.5 text-[10px] font-bold">
                    {highContrast ? 'ON' : 'OFF'}
                  </span>
                </button>
                <p className="mt-1.5 text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                  Black text on warm yellow, mirroring official computer-delivered IELTS accessibility options.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
