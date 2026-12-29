/**
 * Build metadata & pluggable media/data configuration.
 *
 * Security & IP rules:
 *  - NEVER store GitHub Personal Access Tokens, NVIDIA API keys, or secrets here.
 *  - NVIDIA_API_KEY lives strictly server-side in .env.local (proxied via /api/ai/evaluate).
 *  - NEVER hardcode external third-party hotlinks (e.g., oss.jumpinto.com or www.jumpinto.com).
 */
export const BUILD_META = {
  appName: 'MockCompass',
  tagline: 'IELTS · Calm Precision Practice & AI Examiner',
  version: '0.3.0',
  buildTimestamp: '20261229_0300',
  buildId: 'MockCompass_V0.3.0_20261229_0300',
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
