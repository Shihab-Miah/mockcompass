# MockCompass — Project & Architecture Context (`SERIES_CONTEXT.md`)

**Updated**: 2026-12-29 (`MockCompass_V0.4.0_20261229_1200`)
**GitHub Repo**: `https://github.com/Shihab-Miah/mockcompass` (**WARNING**: currently `PUBLIC` on GitHub — review visibility before pushing `main`!)
**Target Audience**: South Asian students (**Bangladesh → India → Pakistan**), expanding globally.

## Brand & Design System (`v0.3.0` → `v0.4.0`)
- **Name**: `MockCompass` (verified `FREE` via RDAP on `.com`, `.net`, `.org`, `.io`, `.ai`, `.in`, GitHub, YouTube `@mockcompass`, npm, PyPI on 2026-12-28).
- **Trademark-safe**: Avoids `"IELTS"` in root domain to eliminate WIPO UDRP risk. Pair tagline `MockCompass · IELTS` during year 1.
- **Stitch MCP Design Artifacts**: Project `projects/16788532430330046222` (`PRIVATE`), Design System v2 `assets/12587856341236342629`, Screen 1 `screens/f1f19c7949634b2da5fd1bdc8d144b47`.
- **Editorial Academic Visual Tokens**: Alabaster `#FAF9F6` / Obsidian `#0D1014`, Mariner Teal-Navy `#0F4C5C`, Compass Brass `#C27D0E`, `Newsreader` serif display & passages, `Plus Jakarta Sans` UI, `JetBrains Mono` tabular numerals, plus CD-IELTS `Black-on-Yellow` and `Yellow-on-Black` high-contrast modes.

## Live Lazy-Loaded Series 1–21 Architecture (`v0.4.0`)
- **Zero bulk assets in `main`**: Zero MP3s, WebPs, or bulk JSONs copied into `main/public/`. Fetches ONLY the single active test/part on demand with in-memory + browser Cache API (`mockcompass-data-v1`) caching.
- **Env-swappable to Cloudflare R2** (all configured in gitignored `.env.local` and documented in `.env.example`):
  - `VITE_DATA_SOURCE_MODE=github` (`github | demo`)
  - `VITE_LISTENING_DATA_BASE_URL` → `data-listening`
  - `VITE_READING_DATA_BASE_URL` → `data-reading`
  - `VITE_WRITING_DATA_BASE_URL` → `data-writing`
  - `VITE_SPEAKING_DATA_BASE_URL` → `data-speaking`
  - `VITE_AUDIO_PART1_BASE_URL` → `audio-part-1` (Books `1–14`)
  - `VITE_AUDIO_PART2_BASE_URL` → `audio-part-2` (Books `15–21`)
- **Offline/Error Fallback**: `src/data/originalFullPack.ts` remains strictly as the toggleable **Demo Pack** fallback (and error recovery CTA).
- **Audio & Hotlink Rules**: Listening MP3s resolve strictly by `(series, test, part)` via the 336-file manifest or deterministic `resolveListeningAudioUrl()`. `oss.jumpinto.com` / `www.jumpinto.com` / `jumpinto.com` remain unconditionally blocked in `src/config/buildMeta.ts`.

## Live AI Examiner Architecture (NVIDIA NIM)
- **Endpoint**: `https://integrate.api.nvidia.com/v1/chat/completions` (`server/nimProxy.ts` shared by Vite middleware + `api/ai-evaluate.ts`).
- **Models**: Primary `nvidia/nemotron-3.5-super-vl-120b-a12b`, fallback `nvidia/nemotron-3.5-lightning-30b-a3b` (`chat_template_kwargs: { enable_thinking: false }`).
- **Task 1 VL HTTP 503 Badge**: Upstream VL image screening returned `HTTP 503 {"error":{"message":"content safety screening is temporarily unavailable"}}` on 2026-12-29. Proxy falls back cleanly to text-only `nemotron-3.5-lightning-30b-a3b` and both `AiExaminerDrawer.tsx` and `WritingWorkspace.tsx` display an amber **Text-only fallback · Chart not read** badge.
- **Security**: `NVIDIA_API_KEY` stays strictly server-side in gitignored `.env.local` (mode `600`). Zero `nvapi-` matches in `src/`, `dist/`, `tests/`, `api/`, `server/`, `vite.config.ts`, or git.

## Content Integrity & Repo Visibility Notice
- **Action needed by owner**: `Shihab-Miah/mockcompass` is currently **`PUBLIC`** on GitHub with 6 orphan branches (`audio-part-1`, `audio-part-2`, `data-listening`, `data-reading`, `data-writing`, `data-speaking`). Do **NOT** push local `main` commits until you decide on repo visibility or migrate media to private/R2 storage.
