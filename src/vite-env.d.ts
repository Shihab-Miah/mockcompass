/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AUDIO_CDN_BASE_URL?: string;
  readonly VITE_AUDIO_SOURCE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
