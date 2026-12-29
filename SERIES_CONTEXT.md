# MockCompass — Project & Architecture Context (`SERIES_CONTEXT.md`)

**Updated**: 2026-12-29 (`MockCompass_V0.3.0_20261229_0313`)
**GitHub Repo**: `https://github.com/Shihab-Miah/mockcompass` (**WARNING**: currently `PUBLIC` on GitHub — review orphan branch visibility before pushing!)
**Target Audience**: South Asian students (**Bangladesh → India → Pakistan**), expanding globally.

## Brand & Design System (`v0.3.0`)
- **Name**: `MockCompass` (verified `FREE` via RDAP on `.com`, `.net`, `.org`, `.io`, `.ai`, `.in`, GitHub, YouTube `@mockcompass`, npm, PyPI on 2026-12-28).
- **Trademark-safe**: Avoids `"IELTS"` in the root domain to eliminate WIPO UDRP seizure risk from British Council / IDP / Cambridge.
- **Neighbor note**: Independent site `compassielts.com` / `ieltscompass.com` exists — differentiate visually and pair tagline `MockCompass · IELTS` during year 1.
- **Stitch MCP Design Artifacts**:
  - Project: `projects/16788532430330046222` (`MockCompass IELTS v0.3.0 — Editorial Academic Command Center`, PRIVATE)
  - Design System v2: `assets/12587856341236342629` (`MockCompass Editorial Academic System`)
  - Generated Screen 1: `projects/16788532430330046222/screens/f1f19c7949634b2da5fd1bdc8d144b47` (`MockCompass — Home Command Center`)
  - Screen 2 (`AI Examiner Report drawer & Writing Studio`): Stitch timed out at `3m0s` and `list_screens` returned `Service Unavailable`; authored directly from Design System v2 tokens + Screen 1 grammar.
- **Editorial Academic Visual Tokens**: Alabaster `#FAF9F6` (light) / Slate Obsidian `#0D1014` (dark), Mariner Teal-Navy `#0F4C5C` primary, Compass Brass `#C27D0E` accent, `Newsreader` serif display/passages, `Plus Jakarta Sans` UI, `JetBrains Mono` tabular numbers, plus official CD-IELTS `Black-on-Yellow` and `Yellow-on-Black` high-contrast modes.
- **Motion System**: `motion-director` cubic-bezier tokens (`--mc-ease-enter/exit/move/snap`), staggered reveals, View Transitions API progressive enhancement (with rejected-promise handling for rapid tab switching), timer urgency pulse (`calm → amber 10m → crimson 2m`), muted-by-default Web Audio UI cues, and full `prefers-reduced-motion` support.

## Live AI Examiner Architecture (NVIDIA NIM)
- **Endpoint**: `https://integrate.api.nvidia.com/v1/chat/completions`
- **Primary Model**: `nvidia/nemotron-3.5-super-vl-120b-a12b`
- **Fallback Text Model**: `nvidia/nemotron-3.5-lightning-30b-a3b` *(used instead of `nvidia/nemotron-3-super-120b-a12b`, which is absent from live `/v1/models` on the account)*
- **Critical Nemotron Flag**: Always pass `chat_template_kwargs: { enable_thinking: false }` (otherwise thinking tokens fill `reasoning_content`, leaving `content` empty/slow).
- **Security**: `NVIDIA_API_KEY` lives strictly in gitignored `.env.local` (dev/preview) or encrypted server secrets (`api/ai-evaluate.ts` Edge handler). Zero `VITE_*` exposure, zero `nvapi-` strings in `src/`, `dist/`, `tests/`, or git.
- **Known Upstream Caveat (2026-12-29)**: Direct PNG probe to `nvidia/nemotron-3.5-super-vl-120b-a12b` returned `HTTP 503 {"error":{"message":"content safety screening is temporarily unavailable"}}`. `server/nimProxy.ts` automatically falls back to text-only `nvidia/nemotron-3.5-lightning-30b-a3b` (`HTTP 200`), populates `meta.imageRequested` / `meta.usedFallback` / `meta.fallbackReason`, and both `AiExaminerDrawer.tsx` and `WritingWorkspace.tsx` display a compact amber **Text-only fallback · Chart not read** badge on Task 1 so the student always knows whether the chart image was inspected.
- **HD `.webp` Media Sync Note (owner update, 2026-12-29)**: Upgraded orphan-branch image assets are reported by owner as `173/173` HD `.webp` (`0` JPGs left, `0` `Serial24` hotlinks): `data-listening` (`49`, incl. `a21t2l2.webp`), `data-reading` (`40`), and `data-writing` (`84`), with `420` JSON refs updated to `.webp` and original JPGs backed up locally at `05_🗄️_ORIGINAL_IMAGES_JPG_BACKUP/`. `contentAdapter.ts` (`normalizeQuestionGroups`) now falls back through `local_image || image_url || image || desc?.image`, and `QuestionRenderer.tsx` renders `group.imageUrl` for any group type with `object-contain`. Note: `main` still ships only original demo assets and never clones/pushes orphan branches.
- **Speaking Honesty Rule**: Nemotron 3.5 Super VL is Vision+Text (not raw audio). Speaking uses browser Web Speech API live transcription plus an editable textarea fallback, computes WPM / filler count / repeat rate / pause estimates client- and server-side, and visibly discloses that pronunciation is estimated from transcript cues rather than acoustic phoneme grading.

## Jumpinto vs. IOT vs. MockCompass Feature Parity Matrix (`v0.3.0`)
| Capability | Jumpinto | IOT | MockCompass v0.3.0 |
| :--- | :---: | :---: | :--- |
| Zero ads inside test player | Yes | No | **Yes** (calm editorial-academic layout) |
| Practice vs. Strict Exam Mode | Partial | Yes | **Yes** (global header toggle; locks transcript/hints/samples/seek) |
| Listening Live Transcript + Click-to-Seek | Yes | No | **Yes** + buffered seek bar + Follow Live + reading-break markers |
| All IELTS Question Types | Yes | Yes | **Yes** (note/table/summary/sentence, `<input=EXAMPLE>`, word bank, matching, TFNG/YNNG, single & multi MCQ, SVG map) |
| Dynamic Non-Uniform Reading Ranges | Yes | Partial | **Yes** (tested on Q1–6 / Q7–13 / Q14–18; zero hardcoded 1–13 / 14–27 / 28–40) |
| Reading Typography & Accessibility Controls | Minimal | Basic | **Yes** (`sm/md/lg/xl`, `Serif/Sans`, `LH`, drag+keyboard resizer, BN/HI/UR glossary, persistent highlights/notes) |
| Question Palette (1–N, Flagged, States) | Minimal | Yes | **Yes** (`unanswered / answered / current / flagged / correct / wrong`) |
| Post-Submit Review & Progress Analytics | Basic | Yes | **Yes** (band trend sparkline, streak dots, weak question-type radar, filterable attempt log + saved AI reports) |
| Writing Workspace + Multimodal AI Examiner | Paid SSE | Paid AI | **Yes** (word-count ring, paragraph counter, chart zoom lightbox, spellcheck OFF default, Task 1 VL + Task 2 NIM grading, Exam-locked Band 8 sample) |
| Speaking Simulator + AI Coaching | Yes (SSE AI) | Paid AI | **Yes** (Parts 1–3 stepper, 1m→2m cue card, live RMS mic pulse, Web Speech STT + editable fallback, WPM/filler chips, NIM grading, follow-up practice) |
| High-Contrast Accessibility Themes | Light/Dark | Light only | **Yes** (Auto / Light / Dark / **Black-on-Yellow** / **Yellow-on-Black**) |
| Spaced-Repetition Vocab Notebook | Flat list | None | **Yes** (SM-2 flashcards fed from Reading + AI Examiner suggested vocab) |
| Normalized Pipe/Date/Multi-Select Grader | Basic | Brittle | **Yes** (**16/16** unit tests passing) |

## Content Integrity & Repo Visibility Notice
- `main` ships **100% original** copyright-free content across all 4 skills (`src/data/originalFullPack.ts` + `public/audio/original-demo/mc-demo-01-p1.mp3`).
- `src/config/buildMeta.ts` blocks `oss.jumpinto.com` / `www.jumpinto.com` / `jumpinto.com` hotlinks and holds zero tokens or hardcoded third-party branch URLs.
- **Action needed by owner**: GitHub API confirmed `Shihab-Miah/mockcompass` is currently **PUBLIC** and contains 6 orphan branches (`audio-part-1`, `audio-part-2`, `data-listening`, `data-reading`, `data-writing`, `data-speaking`). Switch the repo to **Private** (or remove third-party copyrighted assets and serve only original/licensed tests from Cloudflare R2) **before pushing** any further changes.
