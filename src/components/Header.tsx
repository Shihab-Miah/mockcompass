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
  SlidersHorizontal,
  Sun,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BUILD_META } from '../config/buildMeta';
import { PALETTES, type PaletteId } from '../config/palettes';
import type { ContrastMode } from '../types/ielts';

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
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenTypingTest: () => void;
  onOpenDevLab?: () => void;
  devActive?: boolean;
  isInTest?: boolean;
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
  soundEnabled,
  onToggleSound,
  onOpenTypingTest,
  onOpenDevLab,
  devActive = false,
  isInTest = false,
}: HeaderProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scrolledCompact, setScrolledCompact] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setScrolledCompact(false);
  }, [activeView]);

  // Collapse header chrome on scroll down (logo stays visible!); reveal again on scroll up.
  // Uses capturing listener so it catches both window scroll and Listening/Reading split-pane scroll!
  useEffect(() => {
    const lastPos = new WeakMap<EventTarget, number>();
    const onAnyScroll = (e: Event) => {
      const target = e.target;
      let curr = 0;
      let key: EventTarget;

      if (target === document || target === window || !target) {
        curr = window.scrollY || document.documentElement.scrollTop || 0;
        key = document;
      } else if (target instanceof HTMLElement) {
        const label = target.getAttribute('aria-label') ?? '';
        const isMainScroller =
          label === 'Listening questions' ||
          label === 'Reading questions' ||
          target.tagName === 'ARTICLE';
        if (!isMainScroller || target.scrollHeight <= target.clientHeight + 80) return;
        curr = target.scrollTop;
        key = target;
      } else {
        return;
      }

      const prev = lastPos.get(key) ?? curr;
      const delta = curr - prev;
      lastPos.set(key, curr);

      if (curr <= 24) {
        setScrolledCompact(false);
      } else if (delta > 8 && curr > 52) {
        setScrolledCompact(true);
      } else if (delta < -8) {
        setScrolledCompact(false);
      }
    };

    document.addEventListener('scroll', onAnyScroll, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', onAnyScroll, { capture: true });
  }, []);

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

  const compact = scrolledCompact && !settingsOpen;

  return (
    <header
      onMouseEnter={() => {
        if (scrolledCompact) setScrolledCompact(false);
      }}
      data-header-compact={compact ? 'true' : 'false'}
      className={`sticky top-0 z-40 px-2.5 transition-all duration-200 sm:px-5 ${
        compact ? 'border-b border-transparent bg-transparent pointer-events-none' : 'border-b backdrop-blur-md'
      }`}
      style={
        compact
          ? undefined
          : {
              backgroundColor: 'color-mix(in srgb, var(--mc-surface) 92%, transparent)',
              borderColor: 'var(--mc-border)',
            }
      }
    >
      <div
        className={`mx-auto flex max-w-7xl items-center justify-between gap-2 transition-all duration-200 ${
          compact ? 'h-10' : 'h-14'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setScrolledCompact(false);
            onNavigate('home');
          }}
          className={`pointer-events-auto flex shrink-0 items-center gap-2 rounded-xl px-1.5 py-1 text-left transition-all duration-200 hover:opacity-90 ${
            compact ? 'border shadow-md backdrop-blur-md' : ''
          }`}
          style={
            compact
              ? {
                  backgroundColor: 'color-mix(in srgb, var(--mc-surface) 92%, transparent)',
                  borderColor: 'var(--mc-border)',
                }
              : undefined
          }
        >
          <span
            className={`flex items-center justify-center rounded-lg text-white shadow-sm transition-all duration-200 ${
              compact ? 'h-6 w-6' : 'h-8 w-8'
            }`}
            style={{ backgroundColor: 'var(--mc-brand)' }}
          >
            <Compass className={compact ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5'} strokeWidth={2.2} />
          </span>
          <span className="hidden leading-tight md:block">
            <span className={`font-display block font-bold tracking-tight ${compact ? 'text-xs' : 'text-base'}`}>
              {BUILD_META.appName}
            </span>
            {!compact && (
              <span className="font-mono-num block text-[10px] font-medium" style={{ color: 'var(--mc-muted)' }}>
                IELTS · v{BUILD_META.version}
              </span>
            )}
          </span>
        </button>

        {/* Desktop Minimal Pill Nav (5 Core Views · hides smoothly on scroll down) */}
        <nav
          aria-label="Primary"
          className={`hidden min-w-0 items-center gap-1 rounded-full border px-1.5 py-1 transition-all duration-200 md:flex ${
            compact ? 'pointer-events-none -translate-y-2 opacity-0' : 'pointer-events-auto translate-y-0 opacity-100'
          }`}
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
        <span
          className={`font-display truncate text-base font-bold transition-all duration-200 md:hidden ${
            compact ? '-translate-y-2 opacity-0' : 'translate-y-0 opacity-100'
          }`}
        >
          {VIEW_TITLES[activeView] ?? BUILD_META.appName}
        </span>

        <div
          className={`flex shrink-0 items-center gap-1.5 transition-all duration-200 ${
            compact ? 'pointer-events-none -translate-y-2 opacity-0' : 'pointer-events-auto translate-y-0 opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={onOpenTypingTest}
            aria-label="Open typing speed test"
            title="Typing Speed Lab"
            className={`flex h-9 w-9 items-center justify-center rounded-lg border transition hover:opacity-85 ${isInTest ? '' : 'mc-kbd-wiggle'}`}
            style={{
              borderColor: 'var(--mc-border)',
              color: isInTest ? 'var(--mc-text)' : 'var(--mc-brand)',
              backgroundColor: isInTest ? 'transparent' : 'var(--mc-brand-soft)',
            }}
          >
            <Keyboard className="h-4 w-4" />
          </button>

          {onOpenDevLab && (
            <button
              type="button"
              onClick={onOpenDevLab}
              aria-label="Open developer testing lab"
              title="Developer Testing Lab (Cheat codes, Layout Bounds & Network Inspector)"
              className="flex h-9 w-9 items-center justify-center rounded-lg border transition hover:opacity-85"
              style={{
                borderColor: devActive ? '#0284c7' : 'var(--mc-border)',
                color: devActive ? '#ffffff' : 'var(--mc-muted)',
                backgroundColor: devActive ? '#0284c7' : 'transparent',
              }}
            >
              <Terminal className="h-4 w-4" />
            </button>
          )}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              aria-expanded={settingsOpen}
              aria-label="Display, sound, and accessibility settings"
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
