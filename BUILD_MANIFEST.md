# Build Manifest — `MockCompass_V0.1.0_20261228_1840`

- **Project Path**: `/data/user/0/ai.antigem/files/home/🛸 Home/MockCompass`
- **Remote**: `https://github.com/Shihab-Miah/mockcompass` (Private, branch `main`)
- **Stack**: React 19.1, Vite 6.3, TypeScript 5.8, Tailwind CSS v4.1, `lucide-react`, `pnpm` 12.31 (`allowBuilds: { esbuild: true }` in `pnpm-workspace.yaml`).
- **Node/Termux**: Node `v24.24.0`, Python `3.14`, `edge-tts`, `ffmpeg`.

## Key Files & Responsibilities
- `index.html`: `<meta name="color-scheme" content="light dark">` + FOUC-prevention inline theme/contrast script.
- `src/config/buildMeta.ts`: Semantic version metadata + `resolveAudioUrl(audioKey)` Cloudflare R2 / local `/audio/` adapter.
- `src/utils/answerNormalizer.ts`: Deterministic L/R grader (`gradeAnswer`, `normalizeAnswer`), `listeningRawToBand`, `academicReadingRawToBand`, `gtReadingRawToBand`, `calculateOverallBand`, `ieltsToClb`.
- `src/hooks/usePersistentState.ts`: Safe `localStorage` hook + `VocabCard` SM-2 scheduler (`scheduleVocabCard`).
- `src/data/demoTests.ts`: Original Reading Passage 1 (*Living Walls Along the Bay of Bengal*), original Listening Q1–Q6, original Writing Task 1 (SVG chart data) & Task 2 prompt, multilingual mini-dictionary (`bn`/`hi`/`ur`).
- `src/data/demoListeningTimestamps.json`: Frame-accurate speaker-turn timestamps matching `public/audio/original-demo/mc-demo-01-p1.mp3`.
- `src/components/Header.tsx`: Nav shell + progressive-disclosure Display & CD-IELTS High Contrast dialog.
- `src/components/HomeView.tsx`: Calm hero, Academic/GT track tabs, skill cards, calculator/vocab entry points.
- `src/components/ListeningPlayer.tsx`: Audio player (`±10s`, `0.75×–2×`), synced click-to-seek transcript, Guided Mode, normalized score report.
- `src/components/ReadingPlayer.tsx`: Accessible pointer+keyboard resizable split pane, token-GID highlights/notes/glossary/starring, Guided Evidence Mode, normalized score report.
- `src/components/WritingWorkspace.tsx`: Spellcheck-off default editor, 60-min timer, inline SVG chart, autosaved drafts.
- `src/components/BandCalculator.tsx`: Raw→band sliders, overall rounding, Target Band gap planner, CLB mapping.
- `src/components/VocabNotebook.tsx`: Starred deck + SM-2 flip-card review.
- `scripts/generate_demo_audio.py`: Reproducible multi-accent original MP3 generator (`edge-tts` + `ffmpeg`, retry/fallback safe).
- `public/audio/original-demo/mc-demo-01-p1.mp3`: 822.9 KB, 140.1s original Part 1 demo audio (`en-GB-RyanNeural`, `en-GB-SoniaNeural`, `en-IN-PrabhatNeural`).

## Local `localStorage` Keys
- `mockcompass:color-scheme`, `mockcompass:color-scheme-ui`, `mockcompass:high-contrast`, `mockcompass:hc-bool`
- `mockcompass:vocab-cards`
- `mc:r1:answers`, `mc:r1:highlights`, `mc:r1:notes`
- `mc:l1:answers`, `mc:w1:draft`, `mc:w2:draft`

## Next Steps (Phase 2)
1. Connect backend API (Hono/FastAPI + PostgreSQL/Neon + Upstash Redis sliding-window quotas).
2. Add SSE-streamed AI Writing Evaluator (JSON inline error spans + "+1 Band Rewrite" diff) + human anchor calibration suite.
3. Add dual-path Speaking Recorder (`Web Speech API` eligibility + `MediaRecorder` `webm`/`mp4` → ASR + prosody metrics).
4. Add full Longitudinal Analytics Dashboard (band trends, question-type weakness heatmap, pacing diagnostics).
5. Expand original bank to 5+ full 4-skill Academic & General Training mock tests served from Cloudflare R2.
