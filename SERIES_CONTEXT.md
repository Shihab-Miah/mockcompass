# MockCompass — Project & Architecture Context (`SERIES_CONTEXT.md`)

**Updated**: 2026-12-28 (`MockCompass_V0.2.0_20261228_2320`)
**GitHub Repo**: `https://github.com/Shihab-Miah/mockcompass` (**WARNING**: currently `PUBLIC` on GitHub — review orphan branch visibility!)
**Target Audience**: South Asian students (**Bangladesh → India → Pakistan**), expanding globally.

## Brand & Domain Rationale
- **Name**: `MockCompass` (verified `FREE` via RDAP on `.com`, `.net`, `.org`, `.io`, `.ai`, `.in`, GitHub, YouTube `@mockcompass`, npm, PyPI on 2026-12-28).
- **Trademark-safe**: Avoids `"IELTS"` in the root domain to eliminate WIPO UDRP seizure risk from British Council / IDP / Cambridge.
- **Neighbor note**: Independent site `compassielts.com` / `ieltscompass.com` exists — differentiate visually and pair tagline `MockCompass · IELTS` during year 1.

## Jumpinto vs. IOT vs. MockCompass Feature Parity Matrix
| Capability | Jumpinto | IOT | MockCompass v0.2.0 |
| :--- | :---: | :---: | :--- |
| Zero ads inside test player | Yes | No | **Yes** |
| Practice vs. Strict Exam Mode | Partial | Yes | **Yes** (global header toggle; locks transcript/hints/samples/seek) |
| Listening Live Transcript + Click-to-Seek | Yes | No | **Yes** + pauses auto-scroll on manual scroll ("Follow Live") + reading-break markers |
| All IELTS Question Types | Yes | Yes | **Yes** (note/table/summary/sentence, `<input=EXAMPLE>`, word bank, matching, TFNG/YNNG, single & multi MCQ, SVG map) |
| Dynamic Non-Uniform Reading Ranges | Yes | Partial | **Yes** (tested on Q1–6 / Q7–13 / Q14–18; zero hardcoded 1–13 / 14–27 / 28–40) |
| Token-GID Highlighting + Notes + Glossary | Yes | Partial | **Yes** (3 highlight colors, mouse/touch selection bar, persistent `localStorage`, BN/HI/UR glossary) |
| Question Palette (1–N, Flagged, States) | Minimal | Yes | **Yes** (`unanswered / answered / current / flagged / correct / wrong`) |
| Post-Submit Review Dashboard | Basic | Yes | **Yes** (raw→band, per-part, question-type accuracy bars, filters, evidence jump) |
| Writing Workspace + Spellcheck OFF | Plain textarea | Basic | **Yes** (`20m/40m/60m` presets, spellcheck OFF default, SVG chart, Exam-locked Band 8 sample) |
| Speaking Simulator (Parts 1–3) | Yes (SSE AI) | Paid AI | **Yes** (1m prep → 2m speak cue card, blank-audio guard, local `MediaRecorder` playback) |
| High-Contrast Accessibility Themes | Light/Dark | Light only | **Yes** (Auto / Light / Dark / **Black-on-Yellow** / **Yellow-on-Black**) |
| Spaced-Repetition Vocab Notebook | Flat list | None | **Yes** (SM-2 flashcards fed from Reading) |
| Normalized Pipe/Date/Multi-Select Grader | Basic | Brittle | **Yes** (9/9 unit tests passing) |

## Content Integrity & Repo Visibility Notice
- `main` ships **100% original** copyright-free content across all 4 skills (`src/data/originalFullPack.ts` + `public/audio/original-demo/mc-demo-01-p1.mp3`).
- `src/config/buildMeta.ts` blocks `oss.jumpinto.com` / `www.jumpinto.com` hotlinks and holds zero tokens or hardcoded third-party branch URLs.
- **Action needed by owner**: GitHub API confirmed `Shihab-Miah/mockcompass` is currently **PUBLIC** and contains 6 orphan branches (`audio-part-1`, `audio-part-2`, `data-listening`, `data-reading`, `data-writing`, `data-speaking`). To protect against DMCA takedowns and keep your public portfolio clean, switch the repo to **Private** (or remove third-party copyrighted assets and serve only original/licensed tests from Cloudflare R2).
