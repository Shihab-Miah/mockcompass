/**
 * Build metadata & pluggable audio storage configuration.
 * Never store private GitHub tokens inside frontend code.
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

const GITHUB_AUDIO_REPO = 'Shihab-Miah/mockcompass';

function resolveGithubAudioBranch(audioKey: string): string | null {
  const match = audioKey.match(/^Academic_IELTS_(\d+)\//i);
  if (!match) return null;
  const book = Number.parseInt(match[1], 10);
  if (book >= 1 && book <= 14) return 'audio-part-1';
  if (book >= 15 && book <= 21) return 'audio-part-2';
  return null;
}

function encodeAudioKeyPath(cleanKey: string): string {
  return cleanKey
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

/**
 * Resolves relative audio keys (e.g. "Academic_IELTS_01/Academic IELTS 1 - Test 1 - Part 1.mp3")
 * across 3 zero-code-change modes:
 * 1. Production (Cloudflare R2 / CDN): set VITE_AUDIO_CDN_BASE_URL
 * 2. Quick Testing (Public GitHub branches): set VITE_AUDIO_SOURCE=github
 * 3. Local Dev (default): falls back to /audio/<audioKey>
 */
export function resolveAudioUrl(audioKey: string): string {
  const cdnBase = (import.meta.env.VITE_AUDIO_CDN_BASE_URL as string | undefined)?.trim();
  const audioSource = (import.meta.env.VITE_AUDIO_SOURCE as string | undefined)?.trim().toLowerCase();
  const cleanKey = audioKey.replace(/^\/+/, '');

  if (cdnBase) {
    return `${cdnBase.replace(/\/+$/, '')}/${cleanKey}`;
  }

  if (audioSource === 'github') {
    const branch = resolveGithubAudioBranch(cleanKey);
    if (branch) {
      return `https://raw.githubusercontent.com/${GITHUB_AUDIO_REPO}/${branch}/${encodeAudioKeyPath(cleanKey)}`;
    }
  }

  return `/audio/${cleanKey}`;
}

export const AUDIO_STORAGE_MODE = (() => {
  if ((import.meta.env.VITE_AUDIO_CDN_BASE_URL as string | undefined)?.trim()) {
    return 'Cloudflare R2 / External CDN';
  }
  if ((import.meta.env.VITE_AUDIO_SOURCE as string | undefined)?.trim().toLowerCase() === 'github') {
    return 'Public GitHub Testing (audio-part-1 / audio-part-2)';
  }
  return 'Local Original Demo Assets (/public/audio)';
})();
