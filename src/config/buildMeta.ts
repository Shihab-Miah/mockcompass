/**
 * Build metadata & pluggable media/data configuration.
 *
 * Security & IP rules:
 *  - NEVER store GitHub Personal Access Tokens, API keys, or secrets here.
 *  - NEVER hardcode external third-party hotlinks (e.g., oss.jumpinto.com or www.jumpinto.com).
 *  - Only resolve assets against user-configured environment URLs (e.g. Cloudflare R2)
 *    or local /public assets.
 */
export const BUILD_META = {
  appName: 'MockCompass',
  tagline: 'IELTS · Guided Practice & Mock Diagnostics',
  version: '0.2.0',
  buildTimestamp: '20261228_2320',
  buildId: 'MockCompass_V0.2.0_20261228_2320',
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

/**
 * Resolves relative audio keys (e.g. "original-demo/mc-demo-01-p1.mp3")
 * against VITE_AUDIO_CDN_BASE_URL (e.g. Cloudflare R2 custom domain with $0 egress)
 * when configured, falling back to local /audio/<audioKey> assets during development.
 *
 * Intentionally returns '' for blank keys (e.g. Speaking Part 2 cue cards) and
 * blocks external third-party hotlinks.
 */
export function resolveAudioUrl(audioKey: string | null | undefined): string {
  const raw = (audioKey ?? '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) {
    return isBlockedHotlink(raw) ? '' : raw;
  }
  const cleanKey = raw.replace(/^\/+/, '').replace(/^audio\//, '');
  if (AUDIO_CDN_BASE) {
    return `${AUDIO_CDN_BASE.replace(/\/+$/, '')}/${cleanKey}`;
  }
  return `/audio/${cleanKey}`;
}

/**
 * Resolves relative image keys (e.g. "images/sample-task1.svg") against
 * VITE_IMAGE_CDN_BASE_URL or VITE_DATA_BASE_URL, blocking disallowed hotlinks.
 */
export function resolveImageUrl(imageKey: string | null | undefined): string {
  const raw = (imageKey ?? '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) {
    return isBlockedHotlink(raw) ? '' : raw;
  }
  if (raw.startsWith('/resource/exam/ielts/image/')) {
    const stripped = raw.replace(/^\/resource\/exam\/ielts\/image\//, 'images/');
    const base = (IMAGE_CDN_BASE || DATA_BASE_URL).replace(/\/+$/, '');
    return base ? `${base}/${stripped}` : '';
  }
  const cleanKey = raw.replace(/^\/+/, '');
  const base = (IMAGE_CDN_BASE || DATA_BASE_URL).replace(/\/+$/, '');
  return base ? `${base}/${cleanKey}` : `/${cleanKey}`;
}

export const AUDIO_STORAGE_MODE = AUDIO_CDN_BASE
  ? 'External CDN (Cloudflare R2)'
  : 'Local Original Assets (/public/audio)';

export const DATA_STORAGE_MODE = DATA_BASE_URL
  ? 'External Authorized JSON Pack'
  : 'Bundled Original Demo Pack (4 Skills)';
