# Build Manifest — `MockCompass_V0.3.0_20261229_0313`

- **Project Path**: `/data/user/0/ai.antigem/files/home/🛸 Home/MockCompass`
- **Remote**: `https://github.com/Shihab-Miah/mockcompass` (currently `PUBLIC` on GitHub — review orphan branch visibility before pushing! Local-only commit, NOT pushed.)
- **Stack**: React 19.1, Vite 6.4.6, TypeScript 5.8, Tailwind CSS v4.1, `lucide-react`, `pnpm` (`pnpm` ONLY).
- **Storage Schema Version**: `v2` (`BUILD_META.storageSchemaVersion = 2`).
- **Build Artifact Sizes** (`pnpm build`, exit `0`, built in `20.00s`):
  - `dist/index.html`: `1.77 kB` (gzip `0.88 kB`)
  - `dist/assets/index-CK5U-v9H.css`: `38.53 kB` (gzip `8.34 kB`)
  - `dist/assets/index-C1IBKBDw.js`: `444.03 kB` (gzip `127.15 kB`)

## Design System (Stitch MCP + `modern-web-guidance` + `motion-director`)
- Stitch project: `projects/16788532430330046222` (`PRIVATE`)
- Design system v2: `assets/12587856341236342629`
- Screen 1 generated: `projects/16788532430330046222/screens/f1f19c7949634b2da5fd1bdc8d144b47` (`MockCompass — Home Command Center`)
- Screen 2 (`AI Examiner Report drawer & Writing Studio`): Stitch timed out at `3m0s` (`list_screens` returned `Service Unavailable`); authored using Design System v2 tokens.
- Loaded webfonts verified in browser: `Newsreader`, `Plus Jakarta Sans`, `JetBrains Mono`.
- Themes verified: `Light` (`rgb(250, 249, 246)` / `rgb(17, 24, 39)`), `Dark` (`rgb(13, 16, 20)` / `rgb(238, 242, 246)`), `Black-on-Yellow` (`rgb(255, 248, 184)` / `rgb(8, 8, 8)`), `Yellow-on-Black` (`rgb(5, 5, 5)` / `rgb(255, 230, 0)`).

## New & Updated Files in `v0.3.0`
- **AI Proxy & Edge Handler**:
  - `server/nimProxy.ts` — Shared NVIDIA NIM proxy (90s timeout, 1 retry on 429/502/503, `chat_template_kwargs: { enable_thinking: false }`, `reasoning_content` fallback, Task 1 VL → text fallback on 400/422/503).
  - `api/ai-evaluate.ts` — Portable Cloudflare Workers / Vercel Edge handler for `POST /api/ai/evaluate`.
  - `vite.config.ts` — Reads server-only `NVIDIA_API_KEY` via `loadEnv(mode, process.cwd(), '')` and mounts `POST /api/ai/evaluate` in both dev and preview middleware.
  - `src/utils/aiParser.ts` — Shared schemas, `AI_PRIMARY_MODEL`, `AI_FALLBACK_TEXT_MODEL`, `clampHalfBand`, `roundOfficialBandAverage`, `computeSpeakingMetrics`, `extractJsonObject`, `parseWritingEvaluation`, `parseSpeakingEvaluation`, `validateAiRequest`.
  - `src/utils/aiClient.ts` — Browser callers + `svgElementToPngDataUrl` (`<= 1024px`) + `imageUrlToDataUrl`.
- **State, Audio & Motion**:
  - `src/utils/historyStore.ts` — `AttemptRecord`, `DashboardSummary`, `computeDashboardSummary`.
  - `src/utils/soundCue.ts` — Muted-by-default Web Audio cues (`submit`, `timer-end`, `tick`).
  - `src/styles/index.css` — Editorial Academic tokens, CD-IELTS high-contrast rules, `motion-director` easing curves, View Transitions styles, `prefers-reduced-motion`, `:user-invalid` (excluding range sliders).
  - `index.html` — Google Fonts (`Newsreader`, `Plus Jakarta Sans`, `JetBrains Mono`) + FOUC-prevention script.
  - `src/config/buildMeta.ts` — `v0.3.0` metadata + blocked Jumpinto hostnames (`BLOCKED_HOTLINK_HOSTS`).
- **UI Components**:
  - `src/components/AiExaminerDrawer.tsx` — Writing & Speaking AI Examiner drawer (skeleton loader, error/retry, criterion bars, evidence quotes, line diffs, upgraded Band +1.0 paragraph / spoken answer, follow-up practice, `+ Star` vocab buttons, pronunciation disclaimer).
  - `src/components/ProgressView.tsx` — Local attempt history, 7-day streak dots, SVG band-trend sparkline, per-skill snapshot, weak question-type radar, filterable attempt log + saved report viewer.
  - `src/components/Header.tsx` — Added `Progress` nav link, `MobileBottomNav`, sound toggle (default OFF), Display/Contrast/More Tools drawer.
  - `src/components/HomeView.tsx` — Editorial hero, SVG Target Band ring, Resume strip, 4 live skill cards, Daily Streak widget, AI Examiner launch card.
  - `src/components/WritingWorkspace.tsx` — Word-count SVG ring, paragraph count, timer urgency pulse, chart zoom lightbox, spellcheck OFF default, Exam lock, live VL AI evaluation, history logging.
  - `src/components/SpeakingSimulator.tsx` — Part 1→2→3 stepper, cue card (`1m prep → 2m speak`, blank-audio safe), live RMS mic pulse, Web Speech STT + editable textarea fallback, live WPM/filler/repeat chips, AI evaluation + follow-up practice.
  - `src/components/ReadingPlayer.tsx` — `sm/md/lg/xl`, `Serif/Sans`, `LH` line-height toggle, timer urgency, sound cue + history logging.
  - `src/components/ListeningPlayer.tsx` — Buffered seek bar, timer urgency, sound cue + history logging.
  - `src/App.tsx` — Wired `ProgressView`, `MobileBottomNav`, `soundEnabled`, `targetBand`, `attempts`, saved-report drawer, and safe `startViewTransition` (catches skipped-transition `AbortError`s on rapid navigation).
- **Tests**:
  - `tests/normalizer-and-adapter.test.ts` (9 tests — preserved from `v0.2.0`)
  - `tests/ai-and-history.test.ts` (7 new tests — AI JSON parsing, `<think>` stripping, band rounding, WPM/fillers, validation, dashboard summary)

## Live Verification Summary
- **`pnpm test:unit`**: `18 / 18 PASS`, `0 FAIL` (`2908.56ms`).
- **`pnpm typecheck && pnpm build`**: Exit `0`.
- **v0.3.1-local patch (`2026-12-29`)**:
  - Added `image?: string` and `desc?: { image?: string } | string` to `RawQuestionGroup` (`src/types/ielts.ts`) and `local_image || image_url || image || desc?.image` fallback in `normalizeQuestionGroups` (`src/data/contentAdapter.ts`).
  - Updated `src/components/QuestionRenderer.tsx` to render `group.imageUrl` for any question group type (not just `map-labeling`) with `object-contain`.
  - Extended `WritingEvaluationResult['meta']` (`src/utils/aiParser.ts` + `server/nimProxy.ts`) with `imageRequested`, `usedFallback`, and `fallbackReason`, tracked AI results per task in `src/components/WritingWorkspace.tsx`, and added compact amber **Text-only fallback · Chart not read** badges in both `AiExaminerDrawer.tsx` and `WritingWorkspace.tsx`.
  - Verified env-injected `VITE_IMAGE_CDN_BASE_URL` and `VITE_AUDIO_CDN_BASE_URL` compile cleanly via `$TMPDIR` Vite build; confirmed `VITE_AUDIO_SOURCE` is unused by `src/config/buildMeta.ts` (intentional — `AUDIO_STORAGE_GUIDE.md` avoids hardcoding GitHub orphan-branch audio streaming).
  - Synced owner `.webp` media note: `173/173` HD `.webp` (`0` JPGs, `0` `Serial24` hotlinks), `data-listening` `49` (incl. `a21t2l2.webp`), `data-reading` `40`, `data-writing` `84`, `420` JSON refs updated, backup at `05_🗄️_ORIGINAL_IMAGES_JPG_BACKUP/`.
- **Secret Leak Check**: `grep -rn 'nvapi-' dist/ src/ tests/ index.html api/ vite.config.ts server/` → `0` matches. `.env.local` gitignored (`chmod 600`), not in `git status`.
- **Hotlink Check**: Only `BLOCKED_HOTLINK_HOSTS` array inside `src/config/buildMeta.ts` references `jumpinto.com`.
- **Live NVIDIA NIM Tests**:
  - Direct Task 1 VL (`imageDataUrl` attached): HTTP `200` (`30,227 ms`), `overall_band: 6.5` — fell back to text-only `nvidia/nemotron-3.5-lightning-30b-a3b` because NVIDIA's VL endpoint returned `HTTP 503 {"error":{"message":"content safety screening is temporarily unavailable"}}` (confirmed again on 2026-12-29 re-probe: `HTTP 503`, `1,706 ms`).
  - Direct Task 2 Essay: HTTP `200` (`29,578 ms`), model `nvidia/nemotron-3.5-super-vl-120b-a12b`, `overall_band: 5.0` (`8` corrections, `5` vocab).
  - Direct Speaking Part 2: HTTP `200` (`15,839 ms`), model `nvidia/nemotron-3.5-super-vl-120b-a12b`, `overall_band: 6.5` (`129 WPM`, `5 fillers`, `3` fixes, `2` follow-ups).
  - **Live Vite Preview Proxy (`POST http://127.0.0.1:4173/api/ai/evaluate`)**: HTTP `200` (`16,272 ms`), caught 35-word severe Task 2 penalty (`overall_band: 1.0`).
- **Browser QA (`http://127.0.0.1:4173/`)**:
  - Desktop (`1280×2132`): All 8 views loaded, `overflowX: false`, all 4 themes verified, all 3 webfonts loaded, Listening MP3 HTTP `200` (`audio/mpeg`, `842,637` B), Writing lightbox/spellcheck/Exam lock passed, Speaking cue card + live WPM/filler chips + honesty note passed.
  - Mobile (`392×654`): `MobileBottomNav` visible, `Home/Listen/Read (incl. xl)/Write/Speak/Vocab/Calculator` verified `overflowX: false`; `Progress` accessible via Header Settings → More Tools (verified `OVERALL ESTIMATE 7.0` with seeded 3 attempts before cleanup).
  - **Bug Caught & Fixed**: Rapid tab switching threw `Uncaught (in promise) AbortError: Transition was skipped. New ViewTransition started`. Fixed in `src/App.tsx` by handling `.ready/.finished/.updateCallbackDone` rejections; rebuilt and re-verified `0` console messages across 10 rapid 30ms tab switches.
  - **Caveat**: In-app Android WebView screenshots returned blank frames earlier in this environment, so visual QA used DOM, computed-style, font-status, overflow, and network/console assertions rather than pixel screenshots.

## LocalStorage Keys (`v2`)
- `mockcompass:color-scheme`, `mockcompass:color-scheme-ui`, `mockcompass:high-contrast`, `mockcompass:v2:contrast-mode`
- `mockcompass:v2:practice-mode`, `mockcompass:v2:sound-enabled`, `mockcompass:v2:target-band`, `mockcompass:v2:attempts`, `mockcompass:v2:last-session`, `mockcompass:vocab-cards`
- `mc:v2:<testId>:l-*`, `r-*`, `w1-draft`, `w2-draft`, `w-submitted`, `w-timer`, `mc:v2:speaking-notes`

## 3-Step Morning Launch Guide
1. In `/data/user/0/ai.antigem/files/home/🛸 Home/MockCompass`, run `pnpm dev` (or `pnpm preview` to test the compiled `dist/` bundle with the live `/api/ai/evaluate` proxy).
2. Open `http://127.0.0.1:5173/` (or `:4173` for preview), test **Writing → Evaluate with AI Examiner** (Task 1 chart + Task 2 essay), **Speaking → Part 2 cue card**, and **Progress**.
3. Before pushing `main`, review `Shihab-Miah/mockcompass` visibility on GitHub (currently `PUBLIC` with 6 orphan branches).
