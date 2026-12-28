# MockCompass · IELTS (`v0.1.0_20261228_1840`)

**MockCompass** is an independent, distraction-free IELTS practice platform built for **Bangladeshi, Indian, and Pakistani students** (and scalable globally to PTE, TOEFL, and DET).

> **Trademark notice**: Not affiliated with, endorsed by, or approved by the British Council, IDP IELTS, or Cambridge University Press & Assessment. Zero copyrighted Cambridge/Jumpinto test passages or third-party MP3s are included in this repository.

## What's Inside Phase 1 (`v0.1.0`)
- **Listening Player** (`/listening` view): Plays our **100% original** 2m20s multi-accent Part 1 dialogue (`en-GB-RyanNeural` + `en-GB-SoniaNeural` + `en-IN-PrabhatNeural`) with `±10s` seek, `0.75×–2×` speed, synced timestamped transcript click-to-seek, Guided Evidence highlighting, and normalized scoring.
- **Reading Player** (`/reading` view): Accessible pointer + keyboard resizable split pane, **token-level `GID` engine** (`data-word-gid`, `data-sentence-gid`), persistent highlights, inline notes, **Bangla / Hindi / Urdu quick glossary**, word starring, and Guided Evidence Mode.
- **Writing Workspace** (`/writing` view): Real CD-IELTS **spellcheck-OFF default toggle**, crisp inline **SVG** data chart for Task 1, `60-min` timer, word count target meter, and local autosave.
- **Band Score & CLB Calculator** (`/calculator` view): Academic & General Training raw→band converters, official `.25/.75` overall rounding rules, and Target Band gap planner.
- **Spaced-Repetition Vocab Notebook** (`/vocab` view): SM-2 flashcard scheduler fed by starred words from Reading passages.
- **Themes & Accessibility**: System / Light / Dark (`<meta name="color-scheme">` + `light-dark()`) **plus official CD-IELTS Yellow-on-Black High Contrast** mode.

## Quick Start (uses `pnpm`)
```bash
pnpm install
pnpm dev
```
Production build & type check:
```bash
pnpm typecheck && pnpm build
```
Regenerate the original demo Listening MP3 + timestamp manifest:
```bash
pnpm audio:demo
```

## Audio Hosting Strategy (Why Audio Doesn't Live on a Git Branch)
Read [AUDIO_STORAGE_GUIDE.md](./AUDIO_STORAGE_GUIDE.md) before uploading audio files. Set `VITE_AUDIO_CDN_BASE_URL` in `.env` (see `.env.example`) to stream **original/authorized** audio from **Cloudflare R2** (`$0` egress fees!).

## Documentation & Handoff
- [SERIES_CONTEXT.md](./SERIES_CONTEXT.md) — Architecture, brand decisions, SEO strategy, and competitor gap findings.
- [BUILD_MANIFEST.md](./BUILD_MANIFEST.md) — Exact file tree, component/schema inventory, build ID, and Phase 2 roadmap.
- [AUDIO_STORAGE_GUIDE.md](./AUDIO_STORAGE_GUIDE.md) — Cloudflare R2 setup, immutable caching, and why 1 GB+ of MP3s or third-party dumps should never be pushed to GitHub.
