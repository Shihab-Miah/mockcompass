import { useEffect, useRef, useState } from 'react';
import peekBuddyRaw from '../assets/mascot/option_14_peek_buddy.svg?raw';

export type MascotPose =
  | 'victory_jump'
  | 'thinker'
  | 'streak_sprint'
  | 'peek_buddy'
  | 'spin_guide'
  | 'listening'
  | 'reading'
  | 'writing'
  | 'speaking'
  | 'typing_test'
  | 'band_calc'
  | 'vocab_sm2'
  | 'study_notes'
  | 'progress'
  | 'copy_guard'
  | 'ai_verified'
  | 'offline_retry'
  | 'mic_fallback'
  | 'exam_lock'
  | 'series_library'
  | 'dev_lab'
  | 'streak_lost'
  | 'key_reveal';

export type MascotMotion = 'idle' | 'hover' | 'static' | 'one-shot';

export interface MascotProps {
  pose: MascotPose;
  size?: number;
  motion?: MascotMotion;
  halo?: string;
  decorative?: boolean;
  label?: string;
  hero?: boolean;
  className?: string;
}

const DEFAULT_LABELS: Record<MascotPose, string> = {
  victory_jump: 'MockCompass rabbit jumping in celebration',
  thinker: 'MockCompass rabbit thinking carefully',
  streak_sprint: 'MockCompass rabbit sprinting ahead',
  peek_buddy: 'MockCompass rabbit peeking over a teal compass',
  spin_guide: 'MockCompass rabbit spinning a guide compass',
  listening: 'MockCompass rabbit wearing headphones',
  reading: 'MockCompass rabbit reading a passage',
  writing: 'MockCompass rabbit writing with a pen',
  speaking: 'MockCompass rabbit speaking into a microphone',
  typing_test: 'MockCompass rabbit typing quickly',
  band_calc: 'MockCompass rabbit checking a band score gauge',
  vocab_sm2: 'MockCompass rabbit holding vocabulary flashcards',
  study_notes: 'MockCompass rabbit organizing study notes',
  progress: 'MockCompass rabbit exploring progress charts',
  copy_guard: 'MockCompass rabbit guarding original work',
  ai_verified: 'MockCompass rabbit holding a verification check',
  offline_retry: 'MockCompass rabbit waiting to reconnect',
  mic_fallback: 'MockCompass rabbit typing when microphone is unavailable',
  exam_lock: 'MockCompass rabbit guarding locked exam content',
  series_library: 'MockCompass rabbit with a stack of practice books',
  dev_lab: 'MockCompass rabbit inspecting developer tools',
  streak_lost: 'MockCompass rabbit ready to restart your streak',
  key_reveal: 'MockCompass rabbit holding an answer key',
};

function extractInnerSvg(raw: string): string {
  return raw
    .replace(/^\s*<svg\b[^>]*>/i, '')
    .replace(/<\/svg>\s*$/i, '')
    .trim();
}

const SVG_CACHE = new Map<MascotPose, string>([
  ['peek_buddy', extractInnerSvg(peekBuddyRaw)],
]);

const SVG_LOADERS: Record<Exclude<MascotPose, 'peek_buddy'>, () => Promise<{ default: string }>> = {
  victory_jump: () => import('../assets/mascot/option_11_victory_jump.svg?raw'),
  thinker: () => import('../assets/mascot/option_12_thinker.svg?raw'),
  streak_sprint: () => import('../assets/mascot/option_13_streak_sprint.svg?raw'),
  spin_guide: () => import('../assets/mascot/option_15_spin_guide.svg?raw'),
  listening: () => import('../assets/mascot/option_16_listening.svg?raw'),
  reading: () => import('../assets/mascot/option_17_reading.svg?raw'),
  writing: () => import('../assets/mascot/option_18_writing.svg?raw'),
  speaking: () => import('../assets/mascot/option_19_speaking.svg?raw'),
  typing_test: () => import('../assets/mascot/option_20_typing_test.svg?raw'),
  band_calc: () => import('../assets/mascot/option_21_band_calc.svg?raw'),
  vocab_sm2: () => import('../assets/mascot/option_22_vocab_sm2.svg?raw'),
  study_notes: () => import('../assets/mascot/option_23_study_notes.svg?raw'),
  progress: () => import('../assets/mascot/option_24_progress.svg?raw'),
  copy_guard: () => import('../assets/mascot/option_25_copy_guard.svg?raw'),
  ai_verified: () => import('../assets/mascot/option_26_ai_verified.svg?raw'),
  offline_retry: () => import('../assets/mascot/option_27_offline_retry.svg?raw'),
  mic_fallback: () => import('../assets/mascot/option_28_mic_fallback.svg?raw'),
  exam_lock: () => import('../assets/mascot/option_29_exam_lock.svg?raw'),
  series_library: () => import('../assets/mascot/option_30_series_library.svg?raw'),
  dev_lab: () => import('../assets/mascot/option_31_dev_lab.svg?raw'),
  streak_lost: () => import('../assets/mascot/option_32_streak_lost.svg?raw'),
  key_reveal: () => import('../assets/mascot/option_33_key_reveal.svg?raw'),
};

// Single shared IntersectionObserver pauses all offscreen mascot SVGs
let sharedObserver: IntersectionObserver | null = null;
let visibilityBound = false;

function ensureVisibilityListener(): void {
  if (visibilityBound || typeof document === 'undefined') return;
  visibilityBound = true;
  const sync = () => {
    document.documentElement.dataset.mcTabHidden = document.hidden ? 'true' : 'false';
  };
  sync();
  document.addEventListener('visibilitychange', sync);
}

function getSharedObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return null;
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          el.dataset.mcMascotPaused = entry.isIntersecting ? 'false' : 'true';
        }
      },
      { rootMargin: '64px 0px' }
    );
  }
  return sharedObserver;
}

export function Mascot({
  pose,
  size = 72,
  motion = 'idle',
  halo,
  decorative = true,
  label,
  hero = false,
  className = '',
}: MascotProps) {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const [innerSvg, setInnerSvg] = useState<string>(() => SVG_CACHE.get(pose) ?? '');

  useEffect(() => {
    ensureVisibilityListener();
    const el = wrapRef.current;
    if (!el || motion !== 'idle') return;
    const obs = getSharedObserver();
    if (!obs) return;
    obs.observe(el);
    return () => obs.unobserve(el);
  }, [motion]);

  useEffect(() => {
    const cached = SVG_CACHE.get(pose);
    if (cached) {
      setInnerSvg(cached);
      return;
    }
    if (pose === 'peek_buddy') return;
    let active = true;
    SVG_LOADERS[pose]()
      .then((mod) => {
        const cleaned = extractInnerSvg(mod.default);
        SVG_CACHE.set(pose, cleaned);
        if (active) setInnerSvg(cleaned);
      })
      .catch(() => {
        // Keep clean explicit-size placeholder if chunk fetch fails offline
      });
    return () => {
      active = false;
    };
  }, [pose]);

  const resolvedLabel = label ?? DEFAULT_LABELS[pose];
  const styleVars = {
    width: `${size}px`,
    height: `${size}px`,
    ...(halo ? { ['--mc-mascot-halo' as string]: halo } : {}),
  };

  return (
    <span
      ref={wrapRef}
      data-mc-pose={pose}
      data-mc-motion={motion}
      data-mc-mascot-paused={motion === 'idle' ? 'false' : 'true'}
      data-mc-hero={hero ? 'true' : undefined}
      aria-hidden={decorative ? true : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : resolvedLabel}
      style={styleVars}
      className={`mc-mascot-wrap inline-flex shrink-0 aspect-square items-center justify-center select-none ${className}`}
    >
      {innerSvg ? (
        <svg
          viewBox="0 0 240 240"
          width={size}
          height={size}
          aria-hidden="true"
          focusable="false"
          className="h-full w-full block"
          // Static build-time bundled repo SVGs validated with zero <script>/<style>/<text>
          dangerouslySetInnerHTML={{ __html: innerSvg }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="block rounded-full"
          style={{
            width: '72%',
            height: '72%',
            backgroundColor: pose === 'streak_lost' ? '#88A6C0' : halo ?? '#57C4FC',
            opacity: 0.35,
          }}
        />
      )}
    </span>
  );
}
