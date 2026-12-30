import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bug,
  Check,
  Copy,
  Layers,
  Minimize2,
  Maximize2,
  Pause,
  Play,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { Mascot } from './Mascot';
import type { AttemptRecord } from '../utils/historyStore';

export interface DevCheatActions {
  setVisitDays: (days: string[]) => void;
  setTargetBand: (b: number) => void;
  setAttempts: (atts: AttemptRecord[]) => void;
  addSampleNotesAndVocab: () => void;
  unlockBook21Visited: () => void;
  resetVisitDaysToToday: () => void;
  clearAttempts: () => void;
}

export interface DevLogEntry {
  id: number;
  time: string;
  kind: 'click' | 'net' | 'cheat';
  label: string;
  detail: string;
  status?: number | string;
  durationMs?: number;
  isError?: boolean;
}

interface DevLabModalProps {
  open: boolean;
  onClose: () => void;
  boundsOn: boolean;
  onToggleBounds: () => void;
  inspectorOn: boolean;
  onToggleInspector: () => void;
  cheats: DevCheatActions;
  onCheatToast: (msg: string) => void;
}

const CHEAT_LIST: Array<{ code: string; desc: string }> = [
  { code: 'STREAK7', desc: 'Light up last 7 consecutive days with fire' },
  { code: 'STREAK30', desc: 'Light up last 30 days (full fire month)' },
  { code: 'FIREMONTH', desc: 'Mark every past day of this month visited' },
  { code: 'RESETSTREAK', desc: 'Reset visit streak back to today only' },
  { code: 'BAND9', desc: 'Set Target Band goal to 9.0' },
  { code: 'BAND75', desc: 'Set Target Band goal to 7.5' },
  { code: 'BAND6', desc: 'Set Target Band goal to 6.0' },
  { code: 'MOCKSTATS', desc: 'Seed sample L/R/W/S scores for testing' },
  { code: 'CLEARSTATS', desc: 'Remove all attempt history stats' },
  { code: 'ADDNOTES', desc: 'Add a sample study note & vocab card' },
  { code: 'UNLOCKALL', desc: 'Mark IELTS BOOK 21 Test 1 visited' },
];

function localKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function lastNDays(n: number): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    out.push(localKey(d));
  }
  return out;
}

function currentMonthPastDays(): string[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = now.getDate();
  const out: string[] = [];
  for (let d = 1; d <= today; d++) {
    out.push(`${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return out;
}

function describeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl, window.location.origin);
    const p = decodeURIComponent(u.pathname);
    if (u.hostname.includes('workers.dev') || p.includes('/api/ai/evaluate')) {
      return 'Writing/Speaking Evaluation Server';
    }
    if (u.hostname.includes('raw.githubusercontent.com')) {
      if (p.includes('/audio-part-') || p.toLowerCase().endsWith('.mp3')) {
        const file = p.split('/').pop() ?? 'audio.mp3';
        return p.includes('/data-speaking/')
          ? `Speaking Examiner Audio (${file})`
          : `Listening Audio (${file})`;
      }
      if (p.toLowerCase().endsWith('.webp') || p.toLowerCase().endsWith('.png') || p.toLowerCase().endsWith('.jpg')) {
        return `Chart / Diagram Image (${p.split('/').pop()})`;
      }
      if (p.includes('/data-listening/')) return `Listening Test JSON (${p.split('/').slice(-2).join('/')})`;
      if (p.includes('/data-reading/')) return `Reading Passage JSON (${p.split('/').slice(-3).join('/')})`;
      if (p.includes('/data-writing/')) return `Writing Test JSON (${p.split('/').slice(-2).join('/')})`;
      if (p.includes('/data-speaking/')) return `Speaking Test JSON (${p.split('/').slice(-2).join('/')})`;
    }
    if (p.endsWith('.js') || p.endsWith('.css')) return `App Asset (${p.split('/').pop()})`;
    return `${u.hostname}${p.slice(0, 60)}`;
  } catch {
    return rawUrl.slice(0, 80);
  }
}

function safeUrlDisplay(rawUrl: string): string {
  try {
    const u = new URL(rawUrl, window.location.origin);
    return `${u.origin}${decodeURIComponent(u.pathname)}`;
  } catch {
    return rawUrl.split('?')[0].slice(0, 120);
  }
}

function describeElement(el: HTMLElement): string {
  const tag = el.tagName.toLowerCase();
  const role = el.getAttribute('role');
  const aria = el.getAttribute('aria-label');
  const txt = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 34);
  if (aria) return `<${tag}> "${aria.slice(0, 40)}"`;
  if (txt) return `<${tag}> "${txt}"`;
  if (role) return `<${tag} role="${role}">`;
  const id = el.id ? `#${el.id}` : '';
  return `<${tag}${id}>`;
}

export function DevLabModal({
  open,
  onClose,
  boundsOn,
  onToggleBounds,
  inspectorOn,
  onToggleInspector,
  cheats,
  onCheatToast,
}: DevLabModalProps) {
  const [tab, setTab] = useState<'cheats' | 'visual'>('cheats');
  const [codeInput, setCodeInput] = useState('');
  const [lastMsg, setLastMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  function applyCheat(raw: string) {
    const code = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) return;

    let msg = '';
    switch (code) {
      case 'STREAK7':
        cheats.setVisitDays(lastNDays(7));
        msg = '7-day fire streak activated!';
        break;
      case 'STREAK30':
        cheats.setVisitDays(lastNDays(30));
        msg = '30-day fire streak activated!';
        break;
      case 'FIREMONTH':
        cheats.setVisitDays(currentMonthPastDays());
        msg = 'Every past day this month lit with fire!';
        break;
      case 'RESETSTREAK':
        cheats.resetVisitDaysToToday();
        msg = 'Streak reset to today only.';
        break;
      case 'BAND9':
        cheats.setTargetBand(9.0);
        msg = 'Target Band set to 9.0!';
        break;
      case 'BAND75':
        cheats.setTargetBand(7.5);
        msg = 'Target Band set to 7.5!';
        break;
      case 'BAND6':
        cheats.setTargetBand(6.0);
        msg = 'Target Band set to 6.0!';
        break;
      case 'MOCKSTATS': {
        const now = Date.now();
        const day = 86_400_000;
        cheats.setAttempts([
          { id: 'dev-l1', skill: 'listening', testId: 'ac-s21-t1', title: 'BOOK 21 T1 Listening', mode: 'practice', timestamp: now - 3 * day, band: 7.5, rawCorrect: 33, rawTotal: 40, durationSec: 1620 },
          { id: 'dev-r1', skill: 'reading', testId: 'ac-s21-t1', title: 'BOOK 21 T1 Reading', mode: 'practice', timestamp: now - 2 * day, band: 7.0, rawCorrect: 31, rawTotal: 40, durationSec: 1980, questionTypes: [{ type: 'option-true-false' as never, correct: 3, total: 6 }] },
          { id: 'dev-w1', skill: 'writing', testId: 'ac-s21-t1', title: 'BOOK 21 T1 Writing', mode: 'practice', timestamp: now - day, band: 7.5, durationSec: 1500 },
          { id: 'dev-s1', skill: 'speaking', testId: 'ac-s21-t1', title: 'BOOK 21 T1 Speaking', mode: 'practice', timestamp: now, band: 8.0, durationSec: 720 },
        ]);
        msg = 'Sample L/R/W/S Band stats seeded!';
        break;
      }
      case 'CLEARSTATS':
        cheats.clearAttempts();
        msg = 'All attempt history cleared.';
        break;
      case 'ADDNOTES':
        cheats.addSampleNotesAndVocab();
        msg = 'Added sample note & vocab card!';
        break;
      case 'UNLOCKALL':
        cheats.unlockBook21Visited();
        msg = 'Marked BOOK 21 Test 1 visited!';
        break;
      default:
        msg = `Unknown code "${code}". Try STREAK7, STREAK30, MOCKSTATS, or BAND9.`;
        setLastMsg(msg);
        return;
    }

    setLastMsg(`CHEAT ACTIVATED · ${code}: ${msg}`);
    onCheatToast(`CHEAT ACTIVATED: ${code}`);
    setCodeInput('');
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Developer testing lab"
        className="mc-sheet flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{ backgroundColor: 'var(--mc-surface)', borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
      >
        <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: 'var(--mc-border)' }}>
          <div className="flex items-center gap-2.5">
            <Mascot pose="dev_lab" size={48} halo="#1CB0F6" motion="hover" />
            <div>
              <h2 className="font-display flex items-center gap-1.5 text-base font-extrabold leading-tight">
                <Terminal className="h-4 w-4 shrink-0" style={{ color: 'var(--mc-brand)' }} />
                <span>Developer Testing Lab</span>
              </h2>
              <p className="text-[11px] font-medium" style={{ color: 'var(--mc-muted)' }}>
                Cheat codes, layout bounds &amp; human-readable network inspector
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close developer lab"
            className="rounded-lg border p-1.5"
            style={{ borderColor: 'var(--mc-border)', color: 'var(--mc-text)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-1.5 border-b px-4 py-2" style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}>
          <button
            type="button"
            onClick={() => setTab('cheats')}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition"
            style={{
              borderColor: tab === 'cheats' ? 'var(--mc-brand)' : 'var(--mc-border)',
              backgroundColor: tab === 'cheats' ? 'var(--mc-brand)' : 'transparent',
              color: tab === 'cheats' ? '#fff' : 'var(--mc-text)',
            }}
          >
            <Bug className="h-3.5 w-3.5" />
            Cheat Codes
          </button>
          <button
            type="button"
            onClick={() => setTab('visual')}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition"
            style={{
              borderColor: tab === 'visual' ? 'var(--mc-brand)' : 'var(--mc-border)',
              backgroundColor: tab === 'visual' ? 'var(--mc-brand)' : 'transparent',
              color: tab === 'visual' ? '#fff' : 'var(--mc-text)',
            }}
          >
            <Layers className="h-3.5 w-3.5" />
            Inspectors
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'cheats' ? (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  applyCheat(codeInput);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="Enter cheat code (e.g. STREAK7)…"
                  className="font-mono h-10 flex-1 rounded-xl border px-3 text-xs font-bold uppercase tracking-wider outline-none"
                  style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)', color: 'var(--mc-text)' }}
                />
                <button
                  type="submit"
                  className="rounded-xl px-4 text-xs font-extrabold text-white"
                  style={{ backgroundColor: '#111827' }}
                >
                  Apply
                </button>
              </form>

              {lastMsg && (
                <div
                  className="rounded-xl border px-3 py-2 font-mono text-[11px] font-bold"
                  style={{ borderColor: '#16a34a', backgroundColor: 'rgba(22,163,74,0.1)', color: 'var(--mc-text)' }}
                >
                  {lastMsg}
                </div>
              )}

              <div className="grid gap-1.5 sm:grid-cols-2">
                {CHEAT_LIST.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => applyCheat(item.code)}
                    className="flex flex-col items-start rounded-xl border px-3 py-2 text-left transition hover:opacity-85"
                    style={{ borderColor: 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
                  >
                    <span className="font-mono text-xs font-extrabold" style={{ color: 'var(--mc-brand)' }}>
                      {item.code}
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--mc-muted)' }}>
                      {item.desc}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Android Developer Mode Style Layout Bounds Toggle */}
              <div
                className="flex items-start justify-between gap-3 rounded-2xl border p-4"
                style={{ borderColor: boundsOn ? '#0284c7' : 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
              >
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-extrabold">
                    <Layers className="h-4 w-4 text-sky-600" />
                    Layout Bounds &amp; Animation HUD
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--mc-muted)' }}>
                    Draws color-coded borders on every section, flex/grid gap, and button across all pages. Hover any element to inspect size, padding, margin, gap, border, radius, and active animations.
                  </p>
                </div>
                <button
                  type="button"
                  aria-pressed={boundsOn}
                  onClick={onToggleBounds}
                  className="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-extrabold text-white transition"
                  style={{ backgroundColor: boundsOn ? '#0284c7' : '#64748b' }}
                >
                  {boundsOn ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* Human-Readable Click & Network Inspector Toggle */}
              <div
                className="flex items-start justify-between gap-3 rounded-2xl border p-4"
                style={{ borderColor: inspectorOn ? '#7c3aed' : 'var(--mc-border)', backgroundColor: 'var(--mc-bg)' }}
              >
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-extrabold">
                    <Activity className="h-4 w-4 text-violet-600" />
                    Action &amp; Network Inspector
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--mc-muted)' }}>
                    Opens a live floating console across every page showing which button you clicked and which URL/data is fetched in plain English (status, timing, zero secrets shown).
                  </p>
                </div>
                <button
                  type="button"
                  aria-pressed={inspectorOn}
                  onClick={onToggleInspector}
                  className="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-extrabold text-white transition"
                  style={{ backgroundColor: inspectorOn ? '#7c3aed' : '#64748b' }}
                >
                  {inspectorOn ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Persistent site-wide Layout Bounds & Animation Inspector HUD (runs on EVERY page when enabled). */
export function DevBoundsOverlay({ enabled, onDisable }: { enabled: boolean; onDisable: () => void }) {
  const [info, setInfo] = useState<{
    name: string;
    rect: string;
    pad: string;
    margin: string;
    gap: string;
    border: string;
    radius: string;
    display: string;
    anim: string;
    box: { x: number; y: number; w: number; h: number };
  } | null>(null);
  const [stats, setStats] = useState({ animCount: 0, vw: 0, vh: 0, fps: 0 });

  useEffect(() => {
    const root = document.documentElement;
    if (enabled) root.dataset.devBounds = 'on';
    else delete root.dataset.devBounds;
    return () => {
      delete root.dataset.devBounds;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setInfo(null);
      return;
    }

    const onMove = (e: MouseEvent) => {
      const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      if (!target || target.closest('[data-dev-hud="true"]')) return;
      const r = target.getBoundingClientRect();
      const cs = getComputedStyle(target);
      const animName = cs.animationName && cs.animationName !== 'none'
        ? `${cs.animationName} · ${cs.animationDuration} · ${cs.animationPlayState}`
        : cs.transitionDuration && cs.transitionDuration !== '0s'
          ? `transition ${cs.transitionDuration} ${cs.transitionTimingFunction}`
          : 'none';
      setInfo({
        name: describeElement(target),
        rect: `${Math.round(r.width)} × ${Math.round(r.height)} px`,
        pad: `${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`,
        margin: `${cs.marginTop} ${cs.marginRight} ${cs.marginBottom} ${cs.marginLeft}`,
        gap: cs.gap && cs.gap !== 'normal' ? cs.gap : '0px',
        border: `${cs.borderTopWidth} ${cs.borderTopStyle}`,
        radius: cs.borderRadius || '0px',
        display: cs.display,
        anim: animName,
        box: { x: r.left, y: r.top, w: r.width, h: r.height },
      });
    };

    let frames = 0;
    let lastT = performance.now();
    let rafId = 0;
    const loop = (t: number) => {
      frames += 1;
      if (t - lastT >= 1000) {
        const animCount = typeof document.getAnimations === 'function' ? document.getAnimations().length : 0;
        setStats({ animCount, vw: window.innerWidth, vh: window.innerHeight, fps: Math.round((frames * 1000) / (t - lastT)) });
        frames = 0;
        lastT = t;
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    document.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      document.removeEventListener('mousemove', onMove);
      cancelAnimationFrame(rafId);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div data-dev-hud="true" className="pointer-events-none fixed inset-0 z-[70]">
      {/* Highlight box for hovered element */}
      {info && (
        <div
          style={{
            position: 'fixed',
            left: `${info.box.x}px`,
            top: `${info.box.y}px`,
            width: `${info.box.w}px`,
            height: `${info.box.h}px`,
            backgroundColor: 'rgba(14, 165, 233, 0.12)',
            border: '2px solid #0284c7',
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Top-right compact viewport / animation counter */}
      <div className="pointer-events-auto fixed right-3 top-16 flex items-center gap-2 rounded-full border border-sky-500/60 bg-slate-950/90 px-3 py-1 font-mono text-[10px] font-bold text-sky-200 shadow-xl backdrop-blur-sm">
        <span>BOUNDS ON</span>
        <span className="text-slate-400">|</span>
        <span>{stats.vw}×{stats.vh}</span>
        <span className="text-slate-400">|</span>
        <span>{stats.animCount} anims</span>
        <span className="text-slate-400">|</span>
        <span>{stats.fps} fps</span>
        <button
          type="button"
          onClick={onDisable}
          className="ml-1 rounded-full bg-sky-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white hover:bg-sky-500"
        >
          OFF
        </button>
      </div>

      {/* Bottom-left live element metrics inspector */}
      {info && (
        <div className="fixed bottom-16 left-3 max-w-[340px] rounded-xl border border-sky-500/60 bg-slate-950/92 p-2.5 font-mono text-[10px] leading-relaxed text-slate-100 shadow-2xl backdrop-blur-md md:bottom-4">
          <p className="truncate font-extrabold text-sky-300">{info.name}</p>
          <p><span className="text-slate-400">size:</span> {info.rect} <span className="text-slate-400">display:</span> {info.display}</p>
          <p><span className="text-slate-400">pad:</span> {info.pad} <span className="text-slate-400">gap:</span> {info.gap}</p>
          <p><span className="text-slate-400">margin:</span> {info.margin}</p>
          <p><span className="text-slate-400">border:</span> {info.border} <span className="text-slate-400">radius:</span> {info.radius}</p>
          <p className="truncate"><span className="text-amber-300">anim:</span> {info.anim}</p>
        </div>
      )}
    </div>
  );
}

/** Persistent human-readable Button-Click & Network Inspector drawer (safe: zero secrets/headers logged). */
export function DevNetworkDrawer({ enabled, onClose }: { enabled: boolean; onClose: () => void }) {
  const [entries, setEntries] = useState<DevLogEntry[]>([]);
  const [paused, setPaused] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [copied, setCopied] = useState(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const seqRef = useRef(1);

  const pushEntry = useMemo(() => {
    return (e: Omit<DevLogEntry, 'id' | 'time'>) => {
      if (pausedRef.current) return;
      const now = new Date();
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      setEntries((prev) => [{ id: seqRef.current++, time, ...e }, ...prev].slice(0, 60));
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const onClick = (ev: MouseEvent) => {
      const target = (ev.target as HTMLElement | null)?.closest('button,a,input,select') as HTMLElement | null;
      if (!target || target.closest('[data-dev-hud="true"]')) return;
      const desc = describeElement(target);
      const href = target instanceof HTMLAnchorElement ? ` → ${target.getAttribute('href') ?? ''}` : '';
      pushEntry({ kind: 'click', label: `CLICK ${desc}`, detail: `${window.location.pathname}${href}` });
    };

    const origFetch = window.fetch.bind(window);
    window.fetch = async (...args: Parameters<typeof fetch>) => {
      const input = args[0];
      const init = args[1];
      const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
      const t0 = performance.now();
      try {
        const res = await origFetch(...args);
        const ms = Math.round(performance.now() - t0);
        pushEntry({
          kind: 'net',
          label: `${method} · ${describeUrl(rawUrl)}`,
          detail: safeUrlDisplay(rawUrl),
          status: res.status,
          durationMs: ms,
          isError: !res.ok,
        });
        return res;
      } catch (err) {
        const ms = Math.round(performance.now() - t0);
        pushEntry({
          kind: 'net',
          label: `${method} · ${describeUrl(rawUrl)}`,
          detail: err instanceof Error ? err.message : 'Network error',
          status: 'ERR',
          durationMs: ms,
          isError: true,
        });
        throw err;
      }
    };

    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.fetch = origFetch;
    };
  }, [enabled, pushEntry]);

  if (!enabled) return null;

  if (minimized) {
    return (
      <button
        data-dev-hud="true"
        type="button"
        onClick={() => setMinimized(false)}
        className="fixed bottom-16 right-3 z-[71] inline-flex items-center gap-1.5 rounded-full border border-violet-500/70 bg-slate-950/92 px-3 py-1.5 font-mono text-[11px] font-bold text-violet-200 shadow-2xl md:bottom-4"
      >
        <Activity className="h-3.5 w-3.5" />
        <span>Inspector ({entries.length})</span>
        <Maximize2 className="h-3 w-3" />
      </button>
    );
  }

  return (
    <aside
      data-dev-hud="true"
      aria-label="Action and network inspector"
      className="fixed bottom-16 right-3 z-[71] flex max-h-[48vh] w-[min(94vw,410px)] flex-col overflow-hidden rounded-2xl border border-violet-500/60 bg-slate-950/94 text-slate-100 shadow-2xl backdrop-blur-md md:bottom-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-extrabold text-violet-300">
          <Activity className="h-3.5 w-3.5" />
          Human Action &amp; Network ({entries.length})
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title={paused ? 'Resume' : 'Pause'}
            onClick={() => setPaused((p) => !p)}
            className="rounded p-1 text-slate-300 hover:bg-slate-800"
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
          </button>
          <button
            type="button"
            title="Copy log"
            onClick={() => {
              const txt = entries
                .map((x) => `[${x.time}] ${x.label} ${x.status ? `(${x.status} · ${x.durationMs ?? 0}ms)` : ''} -> ${x.detail}`)
                .join('\n');
              void navigator.clipboard?.writeText(txt).catch(() => {});
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1200);
            }}
            className="rounded p-1 text-slate-300 hover:bg-slate-800"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          </button>
          <button
            type="button"
            title="Clear"
            onClick={() => setEntries([])}
            className="rounded p-1 text-slate-300 hover:bg-slate-800"
          >
            <Trash2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Minimize"
            onClick={() => setMinimized(true)}
            className="rounded p-1 text-slate-300 hover:bg-slate-800"
          >
            <Minimize2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Close inspector"
            onClick={onClose}
            className="rounded p-1 text-slate-300 hover:bg-slate-800"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto p-2 font-mono text-[10px]">
        {entries.length === 0 ? (
          <p className="p-3 text-center text-slate-400">
            Click any button or load a test — actions &amp; pulled URLs appear here live.
          </p>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={
                    entry.kind === 'click'
                      ? 'font-bold text-amber-300'
                      : entry.isError
                        ? 'font-bold text-rose-400'
                        : 'font-bold text-emerald-300'
                  }
                >
                  {entry.label}
                </span>
                <span className="shrink-0 text-[9px] text-slate-400">
                  {entry.status ? `${entry.status} · ${entry.durationMs ?? 0}ms` : entry.time}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[9px] text-slate-400">{entry.detail}</p>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
