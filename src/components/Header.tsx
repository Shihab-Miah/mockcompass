import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  Headphones,
  Home,
  Keyboard,
  Mic,
  Monitor,
  Moon,
  PenLine,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BUILD_META } from '../config/buildMeta';
import { PALETTES, type PaletteId } from '../config/palettes';
import type { ContrastMode, PracticeMode } from '../types/ielts';

export type AppView =
  | 'home'
  | 'listening'
  | 'reading'
  | 'writing'
  | 'speaking'
  | 'progress'
  | 'notes'
  | 'vocab'
  | 'calculator';
export type ColorSchemePref = 'system' | 'light' | 'dark';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  colorScheme: ColorSchemePref;
  onChangeColorScheme: (pref: ColorSchemePref) => void;
  paletteId: PaletteId;
  onChangePalette: (palette: PaletteId) => void;
  contrastMode: ContrastMode;
  onChangeContrastMode: (mode: ContrastMode) => void;
  practiceMode: PracticeMode;
  onChangePracticeMode: (mode: PracticeMode) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenShortcuts: () => void;
}

const CORE_DOCK_ITEMS: Array<{ id: AppView; label: string; icon: typeof Home; accent?: string }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'listening', label: 'Listening', icon: Headphones, accent: 'var(--mc-listening)' },
  { id: 'reading', label: 'Reading', icon: BookOpen, accent: 'var(--mc-reading)' },
  { id: 'writing', label: 'Writing', icon: PenLine, accent: 'var(--mc-writing)' },
  { id: 'speaking', label: 'Speaking', icon: Mic, accent: 'var(--mc-speaking)' },
];

const VIEW_TITLES: Record<AppView, string> = {
  home: 'MockCompass',
  listening: 'Listening',
  reading: 'Reading',
  writing: 'Writing',
  speaking: 'Speaking',
  progress: 'Progress',
  notes: 'Study Notes',
  vocab: 'Vocab',
  calculator: 'BandCalc',
};

export function Header({
  activeView,
  onNavigate,
  colorScheme,
  onChangeColorScheme,
  paletteId,
  onChangePalette,
  contrastMode,
  onChangeContrastMode,
  practiceMode,
  onChangePracticeMode,
  soundEnabled,
  onToggleSound,
  onOpenShortcuts,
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
      className="sticky top-0 z-40 border-b px-2.5 backdrop-blur-md sm:px-5"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--mc-surface) 92%, transparent)',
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
            <span className="font-display block text-base font-bold tracking-tight">
              {BUILD_META.appName}
            </span>
            <span className="font-mono-num block text-[10px] font-medium" style={{ color: 'var(--mc-muted)' }}>
              IELTS · v{BUILD_META.version}
            </span>
          </span>
        </button>

        {/* Desktop Minimal Pill Nav (5 Core Views · Calm Hover) */}
        <nav
          aria-label="Primary"
          className="hidden min-w-0 items-center gap-1 rounded-full border px-1.5 py-1 md:flex"
          style={{
            backgroundColor: 'var(--mc-surface-muted)',
            borderColor: 'var(--mc-border)',
          }}
        >
          {CORE_DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                data-active={active ? 'true' : 'false'}
                title={item.label}
                className="mc-nav-pill flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold lg:text-sm"
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="hidden lg:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Mobile Compact Title Pill */}
        <span className="font-display truncate text-base font-bold md:hidden">
          {VIEW_TITLES[activeView] ?? BUILD_META.appName}
        </span>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Practice / Exam Toggle */}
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
                className="mc-sheet absolute right-0 mt-2 w-72 rounded-xl border p-3.5 shadow-xl"
                style={{
                  backgroundColor: 'var(--mc-surface)',
                  borderColor: 'var(--mc-border)',
                }}
              >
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
                        className="rounded-lg border py-1.5 text-[11px] font-bold capitalize"
                        style={{
                          borderColor: practiceMode === m ? 'var(--mc-brand)' : 'var(--mc-border)',
                          backgroundColor: practiceMode === m ? 'var(--mc-brand-soft)' : 'transparent',
                          color: practiceMode === m ? 'var(--mc-brand)' : 'var(--mc-text)',
                        }}
                      >
                        {m}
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

                <div className="mt-3 border-t pt-3" style={{ borderColor: 'var(--mc-border)' }}>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
                    UI Sound Cues
                  </p>
                  <button
                    type="button"
                    aria-pressed={soundEnabled}
                    onClick={onToggleSound}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition"
                    style={{
                      borderColor: soundEnabled ? 'var(--mc-brand)' : 'var(--mc-border)',
                      backgroundColor: soundEnabled ? 'var(--mc-brand-soft)' : 'transparent',
                      color: soundEnabled ? 'var(--mc-brand)' : 'var(--mc-text)',
                    }}
                  >
                    <span className="flex items-center gap-2">
                      {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                      <span>{soundEnabled ? 'Sound cues enabled' : 'Sound cues muted'}</span>
                    </span>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase"
                      style={{
                        backgroundColor: soundEnabled ? 'var(--mc-brand)' : 'var(--mc-surface-muted)',
                        color: soundEnabled ? '#fff' : 'var(--mc-muted)',
                      }}
                    >
                      {soundEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                </div>

                <div className="mt-3 border-t pt-3" style={{ borderColor: 'var(--mc-border)' }}>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
                    Color Palette
                  </p>
                  <div className="space-y-1.5">
                    {PALETTES.map((pal) => {
                      const active = paletteId === pal.id;
                      return (
                        <button
                          key={pal.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onChangePalette(pal.id)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition"
                          style={{
                            borderColor: active ? 'var(--mc-brand)' : 'var(--mc-border)',
                            backgroundColor: active ? 'var(--mc-brand-soft)' : 'transparent',
                            color: 'var(--mc-text)',
                          }}
                        >
                          <span className="flex items-center gap-2">
                            <span className="inline-flex gap-1" aria-hidden="true">
                              {pal.swatches.slice(1).map((hex) => (
                                <span
                                  key={hex}
                                  className="h-3 w-3 rounded-full border border-black/15"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            <span>{pal.name}</span>
                          </span>
                          <span className="text-[10px] font-bold uppercase" style={{ color: 'var(--mc-brand)' }}>
                            {active ? 'Active' : 'Use'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 text-[10px]" style={{ color: 'var(--mc-muted)' }}>
                    Testing phase: additional palettes unlock here later without code changes.
                  </p>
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

                {/* Mobile secondary nav links */}
                <div className="mt-3 border-t pt-3 md:hidden" style={{ borderColor: 'var(--mc-border)' }}>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--mc-muted)' }}>
                    More Tools
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      { id: 'progress', label: 'Progress' },
                      { id: 'notes', label: 'Notes' },
                      { id: 'vocab', label: 'Vocab' },
                      { id: 'calculator', label: 'BandCalc' },
                    ] as Array<{ id: AppView; label: string }>).map(({ id, label }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          onNavigate(id);
                          setSettingsOpen(false);
                        }}
                        className="rounded-lg border px-2 py-1.5 text-xs font-semibold"
                        style={{
                          borderColor: activeView === id ? 'var(--mc-brand)' : 'var(--mc-border)',
                          backgroundColor: activeView === id ? 'var(--mc-brand-soft)' : 'transparent',
                          color: activeView === id ? 'var(--mc-brand)' : 'var(--mc-text)',
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

/** Crisp mobile bottom tab bar for thumb-friendly navigation across primary exam views. */
export function MobileBottomNav({ activeView, onNavigate }: { activeView: AppView; onNavigate: (view: AppView) => void }) {
  const items: Array<{ id: AppView; label: string; icon: typeof Home; accent?: string }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'listening', label: 'Listen', icon: Headphones, accent: 'var(--mc-listening)' },
    { id: 'reading', label: 'Read', icon: BookOpen, accent: 'var(--mc-reading)' },
    { id: 'writing', label: 'Write', icon: PenLine, accent: 'var(--mc-writing)' },
    { id: 'speaking', label: 'Speak', icon: Mic, accent: 'var(--mc-speaking)' },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t px-1 py-1 backdrop-blur-md md:hidden"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--mc-surface) 95%, transparent)',
        borderColor: 'var(--mc-border)',
      }}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeView === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            aria-current={active ? 'page' : undefined}
            className="flex min-w-[56px] flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] font-bold"
            style={{
              color: active ? item.accent ?? 'var(--mc-brand)' : 'var(--mc-muted)',
              backgroundColor: active ? 'var(--mc-brand-soft)' : 'transparent',
            }}
          >
            <Icon className="h-4 w-4" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
