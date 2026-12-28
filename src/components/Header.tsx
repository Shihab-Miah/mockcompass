import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Compass,
  Headphones,
  Home,
  Keyboard,
  Layers,
  Mic,
  Monitor,
  Moon,
  PenLine,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { BUILD_META } from '../config/buildMeta';
import type { ContrastMode, PracticeMode } from '../types/ielts';

export type AppView = 'home' | 'listening' | 'reading' | 'writing' | 'speaking' | 'vocab' | 'calculator';
export type ColorSchemePref = 'system' | 'light' | 'dark';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  colorScheme: ColorSchemePref;
  onChangeColorScheme: (pref: ColorSchemePref) => void;
  contrastMode: ContrastMode;
  onChangeContrastMode: (mode: ContrastMode) => void;
  practiceMode: PracticeMode;
  onChangePracticeMode: (mode: PracticeMode) => void;
  onOpenShortcuts: () => void;
  vocabCount: number;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Home; accent?: string }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'listening', label: 'Listening', icon: Headphones, accent: 'var(--mc-listening)' },
  { id: 'reading', label: 'Reading', icon: BookOpen, accent: 'var(--mc-reading)' },
  { id: 'writing', label: 'Writing', icon: PenLine, accent: 'var(--mc-writing)' },
  { id: 'speaking', label: 'Speaking', icon: Mic, accent: 'var(--mc-speaking)' },
  { id: 'vocab', label: 'Vocab', icon: Layers },
  { id: 'calculator', label: 'Calc', icon: Calculator },
];

export function Header({
  activeView,
  onNavigate,
  colorScheme,
  onChangeColorScheme,
  contrastMode,
  onChangeContrastMode,
  practiceMode,
  onChangePracticeMode,
  onOpenShortcuts,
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
      className="sticky top-0 z-40 border-b px-2.5 sm:px-5"
      style={{
        backgroundColor: 'var(--mc-surface)',
        borderColor: 'var(--mc-border)',
      }}
    >
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex shrink-0 items-center gap-2 rounded-lg px-1 py-1 text-left transition hover:opacity-90"
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white shadow-sm"
            style={{ backgroundColor: 'var(--mc-brand)' }}
          >
            <Compass className="h-4.5 w-4.5" strokeWidth={2.2} />
          </span>
          <span className="hidden leading-tight md:block">
            <span className="font-display block text-sm font-extrabold tracking-tight">
              {BUILD_META.appName}
            </span>
            <span className="block text-[10px] font-medium" style={{ color: 'var(--mc-muted)' }}>
              IELTS · v{BUILD_META.version}
            </span>
          </span>
        </button>

        <nav aria-label="Primary" className="flex min-w-0 items-center gap-0.5 overflow-x-auto py-1 sm:gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-touch-target="true"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                title={item.label}
                className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition lg:px-2.5 lg:text-sm"
                style={{
                  backgroundColor: active ? 'var(--mc-brand-soft)' : 'transparent',
                  color: active ? 'var(--mc-brand)' : 'var(--mc-muted)',
                }}
              >
                <Icon
                  className="h-4 w-4"
                  style={{ color: item.accent && active ? item.accent : undefined }}
                />
                <span className="hidden lg:inline">{item.label}</span>
                {item.id === 'vocab' && vocabCount > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white"
                    style={{ backgroundColor: 'var(--mc-brand)' }}
                  >
                    {vocabCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Global Practice vs Simulation (Exam) Toggle */}
          <div
            role="group"
            aria-label="Test mode"
            className="hidden items-center rounded-lg border p-0.5 sm:inline-flex"
            style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
          >
            {(['practice', 'exam'] as const).map((m) => {
              const active = practiceMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangePracticeMode(m)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold capitalize transition"
                  style={{
                    backgroundColor: active ? (m === 'exam' ? '#b45309' : 'var(--mc-brand)') : 'transparent',
                    color: active ? '#fff' : 'var(--mc-muted)',
                  }}
                >
                  {m === 'exam' && <ShieldAlert className="h-3 w-3" />}
                  {m}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenShortcuts}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts"
            className="hidden h-9 w-9 items-center justify-center rounded-lg border transition sm:flex"
            style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
          >
            <Keyboard className="h-4 w-4" />
          </button>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              aria-expanded={settingsOpen}
              aria-label="Display, exam mode, and accessibility settings"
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
                className="absolute right-0 mt-2 w-72 rounded-xl border p-3.5 shadow-xl"
                style={{
                  backgroundColor: 'var(--mc-surface)',
                  borderColor: 'var(--mc-border)',
                }}
              >
                {/* Mobile Mode Toggle inside menu */}
                <div className="mb-3 sm:hidden">
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
                    Test Mode
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['practice', 'exam'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={practiceMode === m}
                        onClick={() => onChangePracticeMode(m)}
                        className="rounded-lg border py-1.5 text-xs font-bold capitalize"
                        style={{
                          borderColor: practiceMode === m ? 'var(--mc-brand)' : 'var(--mc-border)',
                          backgroundColor: practiceMode === m ? 'var(--mc-brand-soft)' : 'transparent',
                          color: practiceMode === m ? 'var(--mc-brand)' : 'var(--mc-text)',
                        }}
                      >
                        {m} Mode
                      </button>
                    ))}
                  </div>
                </div>

                <p className="mb-2 text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
                  Color Theme
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'system' as const, label: 'Auto', Icon: Monitor },
                    { id: 'light' as const, label: 'Light', Icon: Sun },
                    { id: 'dark' as const, label: 'Dark', Icon: Moon },
                  ].map(({ id, label, Icon }) => {
                    const selected = colorScheme === id && contrastMode === 'off';
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          onChangeContrastMode('off');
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

                <div className="mt-3 space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--mc-border)' }}>
                  <p className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
                    CD-IELTS High Contrast
                  </p>
                  <button
                    type="button"
                    aria-pressed={contrastMode === 'black-on-yellow'}
                    onClick={() =>
                      onChangeContrastMode(contrastMode === 'black-on-yellow' ? 'off' : 'black-on-yellow')
                    }
                    className="flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs font-bold"
                    style={{
                      borderColor: contrastMode === 'black-on-yellow' ? '#000' : 'var(--mc-border)',
                      backgroundColor: '#fff394',
                      color: '#080808',
                    }}
                  >
                    <span>Black on Yellow</span>
                    <span>{contrastMode === 'black-on-yellow' ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={contrastMode === 'yellow-on-black'}
                    onClick={() =>
                      onChangeContrastMode(contrastMode === 'yellow-on-black' ? 'off' : 'yellow-on-black')
                    }
                    className="flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs font-bold"
                    style={{
                      borderColor: contrastMode === 'yellow-on-black' ? '#ffe600' : 'var(--mc-border)',
                      backgroundColor: '#050505',
                      color: '#ffe600',
                    }}
                  >
                    <span>Yellow on Black</span>
                    <span>{contrastMode === 'yellow-on-black' ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
