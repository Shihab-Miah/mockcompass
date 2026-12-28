/**
 * Build metadata & pluggable audio storage configuration.
 * Never store private GitHub tokens or third-party copyrighted URLs here.
 */
export const BUILD_META = {
  appName: 'MockCompass',
  tagline: 'IELTS · Guided Practice & Mock Diagnostics',
  version: '0.1.0',
  buildTimestamp: '20261228_1840',
  buildId: 'MockCompass_V0.1.0_20261228_1840',
  disclaimer:
    'Independent practice platform. Not affiliated with, endorsed by, or approved by the British Council, IDP IELTS, or Cambridge University Press & Assessment.',
} as const;

/**
 * Resolves relative audio keys (e.g. "original-demo/mc-demo-01-p1.mp3")
 * against VITE_AUDIO_CDN_BASE_URL (e.g. your Cloudflare R2 public bucket URL)
 * when configured, falling back to local /audio/ assets during development.
 */
export function resolveAudioUrl(audioKey: string): string {
  const cdnBase = (import.meta.env.VITE_AUDIO_CDN_BASE_URL as string | undefined)?.trim();
  const cleanKey = audioKey.replace(/^\/+/, '');
  if (cdnBase) {
    return `${cdnBase.replace(/\/+$/, '')}/${cleanKey}`;
  }
  return `/audio/${cleanKey}`;
}

export const AUDIO_STORAGE_MODE = (import.meta.env.VITE_AUDIO_CDN_BASE_URL as string | undefined)?.trim()
  ? 'Cloudflare R2 / External CDN'
  : 'Local Original Demo Assets (/public/audio)';
