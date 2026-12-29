/**
 * Build metadata & pluggable media/data configuration.
 *
 * Security & IP rules:
 *  - NEVER store GitHub Personal Access Tokens, NVIDIA API keys, or secrets here.
 *  - NVIDIA_API_KEY lives strictly server-side in .env.local (proxied via /api/ai/evaluate).
 *  - NEVER hardcode external third-party hotlinks (e.g., oss.jumpinto.com or www.jumpinto.com).
 *  - All branch/CDN URLs are driven strictly by VITE_* env vars so switching to Cloudflare R2
 *    requires zero code changes.
 */
export const BUILD_META = {
  appName: 'MockCompass',
  tagline: 'IELTS · Calm Precision Practice & AI Examiner',
  version: '0.6.3',
  buildTimestamp: '20261230_0113',
  buildId: 'MockCompass_V0.6.3_20261230_0113',
  storageSchemaVersion: 2,
  disclaimer:
    'Independent practice platform. Not affiliated with, endorsed by, or approved by the British Council, IDP IELTS, or Cambridge University Press & Assessment.',
} as const;

const BLOCKED_HOTLINK_HOSTS = ['oss.jumpinto.com', 'www.jumpinto.com', 'jumpinto.com'];

export function isBlockedHotlink(url: string): boolean {
  try {
    const host = new URL(url, 'https://mockcompass.local').hostname.toLowerCase();
    return BLOCKED_HOTLINK_HOSTS.some((b) => host === b || host.endsWith(`.${b}`));
  } catch {
    return false;
  }
}

function getEnvVar(key: string): string {
  try {
    const val = (import.meta.env as Record<string, string | undefined>)[key];
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

export const AUDIO_CDN_BASE = getEnvVar('VITE_AUDIO_CDN_BASE_URL');
export const DATA_BASE_URL = getEnvVar('VITE_DATA_BASE_URL');
export const IMAGE_CDN_BASE = getEnvVar('VITE_IMAGE_CDN_BASE_URL');

// Configurable Series 1–21 branch URLs (swappable to R2 later via env vars only)
export const LISTENING_DATA_BASE_URL = getEnvVar('VITE_LISTENING_DATA_BASE_URL');
export const READING_DATA_BASE_URL = getEnvVar('VITE_READING_DATA_BASE_URL');
export const WRITING_DATA_BASE_URL = getEnvVar('VITE_WRITING_DATA_BASE_URL');
export const SPEAKING_DATA_BASE_URL = getEnvVar('VITE_SPEAKING_DATA_BASE_URL');
export const AUDIO_PART1_BASE_URL = getEnvVar('VITE_AUDIO_PART1_BASE_URL');
export const AUDIO_PART2_BASE_URL = getEnvVar('VITE_AUDIO_PART2_BASE_URL');

export const HAS_LIVE_DATA_BRANCHES = Boolean(
  LISTENING_DATA_BASE_URL || READING_DATA_BASE_URL || WRITING_DATA_BASE_URL || SPEAKING_DATA_BASE_URL
);

const rawSourceMode = getEnvVar('VITE_DATA_SOURCE_MODE').toLowerCase();
export const DEFAULT_DATA_SOURCE_MODE: 'github' | 'demo' =
  rawSourceMode === 'demo' ? 'demo' : HAS_LIVE_DATA_BRANCHES ? 'github' : 'demo';

export const LISTENING_AUDIO_MANIFEST_PATH =
  '00_%F0%9F%94%97_AUDIO_URLS_MANIFEST/%F0%9F%8E%B5_MockCompass_Audio_Manifest_336.json';

export function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

/**
 * Deterministic Listening MP3 URL resolver matching audio-part-1 (Books 1–14) & audio-part-2 (Books 15–21):
 *   {BASE}/Academic_IELTS_{SS}/Academic%20IELTS%20{S}%20-%20Test%20{T}%20-%20Part%20{P}.mp3
 * Never relies on legacy transcript.test_text.audio_src paths.
 */
export function resolveListeningAudioUrl(
  series: number,
  test: number,
  part: number,
  bases?: { part1?: string; part2?: string; cdn?: string }
): string {
  const s = Math.max(1, Math.min(21, Math.floor(series)));
  const t = Math.max(1, Math.min(4, Math.floor(test)));
  const p = Math.max(1, Math.min(4, Math.floor(part)));
  const ss = pad2(s);
  const encodedFile = encodeURIComponent(`Academic IELTS ${s} - Test ${t} - Part ${p}.mp3`);
  const relKey = `Academic_IELTS_${ss}/${encodedFile}`;

  const cdn = (bases?.cdn ?? AUDIO_CDN_BASE).replace(/\/+$/, '');
  if (cdn) return `${cdn}/${relKey}`;

  const partBase = (s <= 14 ? (bases?.part1 ?? AUDIO_PART1_BASE_URL) : (bases?.part2 ?? AUDIO_PART2_BASE_URL)).replace(
    /\/+$/,
    ''
  );
  if (partBase) return `${partBase}/${relKey}`;
  return '';
}

export function resolveAudioUrl(audioKey: string | null | undefined, baseOverride?: string): string {
  const raw = (audioKey ?? '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) {
    return isBlockedHotlink(raw) ? '' : raw;
  }
  const cleanRaw = raw.replace(/^\/+/, '');
  const override = (baseOverride ?? '').replace(/\/+$/, '');
  if (override) {
    return `${override}/${cleanRaw}`;
  }
  const cleanKey = cleanRaw.replace(/^audio\//, '');
  if (AUDIO_CDN_BASE) {
    return `${AUDIO_CDN_BASE.replace(/\/+$/, '')}/${cleanKey}`;
  }

  if (audioSource === 'github') {
    const branch = resolveGithubAudioBranch(cleanKey);
    if (branch) {
      return `https://raw.githubusercontent.com/${GITHUB_AUDIO_REPO}/${branch}/${encodeAudioKeyPath(cleanKey)}`;
    }
  }

  return `/audio/${cleanKey}`;
}

export interface ResolveImageOptions {
  baseUrl?: string;
  series?: number;
}

/**
 * Resolves relative, bare-filename, or `/resource/exam/ielts/image/...` paths to safe URLs.
 *  - Blocks third-party Jumpinto hotlinks unconditionally.
 *  - Bare filename (e.g. `a21t2l2.webp`) + `series=21` -> `{base}/images/a21/a21t2l2.webp`.
 *  - `/resource/exam/ielts/image/a1/a1t2r2.webp` -> `{base}/images/a1/a1t2r2.webp`.
 *  - `images/a1/a1t1w1.webp` -> `{base}/images/a1/a1t1w1.webp`.
 */
export function resolveImageUrl(imageKey: string | null | undefined, opts?: ResolveImageOptions): string {
  const raw = (imageKey ?? '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) {
    return isBlockedHotlink(raw) ? '' : raw;
  }
  const base = (opts?.baseUrl || IMAGE_CDN_BASE || DATA_BASE_URL).replace(/\/+$/, '');

  if (raw.startsWith('/resource/exam/ielts/image/')) {
    const stripped = raw.replace(/^\/resource\/exam\/ielts\/image\//, 'images/');
    return base ? `${base}/${stripped}` : '';
  }

  const cleanKey = raw.replace(/^\/+/, '');
  // Bare filename (no slash, e.g. 'a21t2l2.webp' or 'a1t2r2-1.webp')
  if (!cleanKey.includes('/')) {
    if (opts?.series && Number.isFinite(opts.series)) {
      const normalized = `images/a${Math.floor(opts.series)}/${cleanKey}`;
      return base ? `${base}/${normalized}` : `/${normalized}`;
    }
    return base ? `${base}/${cleanKey}` : `/${cleanKey}`;
  }

  return base ? `${base}/${cleanKey}` : `/${cleanKey}`;
}

export const AUDIO_STORAGE_MODE = AUDIO_CDN_BASE
  ? 'External CDN (Cloudflare R2)'
  : AUDIO_PART1_BASE_URL || AUDIO_PART2_BASE_URL
    ? 'Live GitHub Branches (R2-Swappable)'
    : 'Local Original Assets (/public/audio)';

export const DATA_STORAGE_MODE = HAS_LIVE_DATA_BRANCHES
  ? 'Live GitHub Series 1–21 (R2-Swappable)'
  : DATA_BASE_URL
    ? 'External Authorized JSON Pack'
    : 'Bundled Original Demo Pack (4 Skills)';
