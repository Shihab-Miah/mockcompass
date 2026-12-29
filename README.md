# MockCompass · IELTS (`v0.4.0_20261229_1200`)

**MockCompass** is an independent, distraction-free IELTS practice platform with lazy-loaded **Academic Series 1–21** data (R2-swappable via `.env`) and a live **NVIDIA NIM AI Examiner** (`nvidia/nemotron-3.5-super-vl-120b-a12b`), designed for **Bangladeshi, Indian, and Pakistani students**.

> **Trademark notice**: Not affiliated with, endorsed by, or approved by the British Council, IDP IELTS, or Cambridge University Press & Assessment. Zero bulk MP3s, WebPs, or third-party JSON dumps are bundled inside `main`.

## What's New in `v0.4.0`
- **Live Series 1–21 Lazy Loader** (`src/components/SeriesSwitcher.tsx`, `src/data/contentAdapter.ts`): Fetches only the active test/part on demand from env-configured branch/R2 URLs (`VITE_LISTENING_DATA_BASE_URL`, `VITE_READING_DATA_BASE_URL`, `VITE_WRITING_DATA_BASE_URL`, `VITE_SPEAKING_DATA_BASE_URL`, `VITE_AUDIO_PART1_BASE_URL`, `VITE_AUDIO_PART2_BASE_URL`) with in-memory + Cache API (`mockcompass-data-v1`) caching and one-click **Demo Pack** fallback.
- **Full Real-Schema Support**: `question_id` lookups, all 13 Listening & 18 Reading question types (incl. multi-select `checkbox` groups, rich tables, flowcharts, bare `.webp` diagram filenames, inline Reading passage images, `orphan_explain_map`), unconditional seconds→ms Listening timestamps, and deterministic `audio-part-1` (Books 1–14) / `audio-part-2` (Books 15–21) MP3 resolution.

## What's New in `v0.3.0`
- **Editorial Academic Design System** (Stitch MCP + `modern-web-guidance` + `motion-director`): `Newsreader` serif display & Reading passages, `Plus Jakarta Sans` UI, `JetBrains Mono` tabular timers/scores, Light (`#FAF9F6`) / Dark (`#0D1014`) / System themes, plus **CD-IELTS Black-on-Yellow** and **Yellow-on-Black** high-contrast modes.
- **Home Command Center**: Target Band gap ring (`6.0–9.0`), Resume Last Practice strip, 4 live skill mastery cards, Daily Streak widget, and AI Examiner quick-launch card.
- **Multimodal AI Writing Examiner**: Word-count SVG ring, paragraph count, calm → amber → crimson timer urgency, Task 1 chart zoom lightbox, spellcheck OFF default, Exam-locked Band 8 model sample, and live `/api/ai/evaluate` proxy grading (Task 1 PNG base64 `image_url` + Task 2 text-only) with side-by-side line corrections, upgraded paragraph, and one-click `+ Star` to SM-2 Vocab Notebook.
- **Speaking Simulator & AI Coach**: Part 1 → Part 2 (`1:00` prep → `2:00` speak cue card, blank-audio safe) → Part 3 stepper, live `AnalyserNode` mic RMS pulse, Web Speech API live transcription + editable textarea fallback, live WPM / filler / repeat chips, honest transcript-based pronunciation disclaimer, AI Examiner drawer, and follow-up question practice.
- **Reading & Listening Upgrades**: `sm/md/lg/xl` font sizing, `Serif/Sans` & `LH` line-height toggles, persistent highlights/notes & BN/HI/UR glossary, Listening buffered seek bar + Follow Live + reading-break markers.
- **Progress & Attempt History** (`ProgressView`): Private local attempt log (`localStorage` v2), 7-day streak dots, SVG band-trend sparkline, per-skill mastery cards, weakest question-type breakdown, and saved AI Examiner report drawer.
- **Portable Server Security**: Server-only `NVIDIA_API_KEY` read inside Vite dev/preview middleware (`vite.config.ts`) and Edge handler (`api/ai-evaluate.ts`) sharing `server/nimProxy.ts`. Zero keys exposed to client JS.

## 3-Step Morning Quick Start (uses `pnpm`)
1. Open `/data/user/0/ai.antigem/files/home/🛸 Home/MockCompass` and ensure `.env.local` has your `NVIDIA_API_KEY=...` (already configured locally, mode `600`, gitignored).
2. Run:
   ```bash
   pnpm dev
   ```
   (Or run the built preview server with the live AI proxy: `pnpm build && pnpm preview`.)
3. Open `http://127.0.0.1:5173/` (or `:4173` for preview), try **Writing → Evaluate with AI Examiner**, **Speaking → Part 2 cue card + transcript → Evaluate**, and inspect **Progress** & **CD-IELTS contrast themes** under the Display menu.

## Checks & Tests
```bash
pnpm test:unit
pnpm typecheck && pnpm build
```

## Documentation & Handoff
- [SERIES_CONTEXT.md](./SERIES_CONTEXT.md) — Brand tokens, Stitch IDs, live AI architecture, parity matrix, and repo visibility notice.
- [BUILD_MANIFEST.md](./BUILD_MANIFEST.md) — Complete file inventory, test/build verification results, live NIM metrics, and known caveats.
- [AUDIO_STORAGE_GUIDE.md](./AUDIO_STORAGE_GUIDE.md) — Cloudflare R2 audio streaming guide (`$0` egress).
