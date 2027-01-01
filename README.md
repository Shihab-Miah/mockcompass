# MockCompass — Free Academic IELTS Mock Tests & AI Band Grader

Live site: **[https://mockcompass.app/](https://mockcompass.app/)**

**MockCompass** is a fast, calm, completely ad-free Academic IELTS practice platform built for students who want realistic computer-delivered practice without banner ads, paywalls, or forced sign-ups. Open any of **84 complete mock tests (Series 1–21)** immediately as a guest — or sign in with Google for free cloud sync across phone and laptop.

## What Makes MockCompass Stand Out
- **84 Complete Academic IELTS Tests (Series 1–21):** `336` Listening parts, `252` Reading passages, `168` Writing tasks, and `252` Speaking parts, lazy-loaded on demand.
- **Listening Studio:** Multi-accent audio, HD map/diagram visuals, buffered seek bar, and synced click-to-seek transcripts.
- **Desktop & Mobile Split View Reading:** Resizable passage + question panes on both laptops and phones (`Passage | Split View | Questions`), highlighting, S–XL text sizing, BN / HI / UR built-in glossaries, and one-tap **SM-2 spaced-repetition flashcards**.
- **Writing Studio (CD-IELTS Accurate):** Official `20m` / `40m` timers, spellcheck **OFF** default, zoomable Task 1 charts, per-task saved 4-criterion band reviews, and a built-in **Typing Speed Lab** (WPM & accuracy).
- **Speaking Simulator (Parts 1–3):** Timed Part 1 warm-ups, sealed Part 2 cue card reveal with British examiner briefing audio, `1:00` silent prep + `2:15` talk timer, Part 3 follow-ups, live captions with WPM/filler cues, and private on-device audio recording (raw voice stays in your browser).
- **Official Accessibility & Themes:** Light, Dark, **Black on Yellow**, and **Yellow on Black** CD-IELTS high-contrast modes, plus 23+ custom Option 7 animated bunny mascots.
- **Free Tools & Calculators (`392` static SEO/GEO pages):** [Band Score Calculator](https://mockcompass.app/ielts-band-calculator/), [IELTS to CLB](https://mockcompass.app/ielts-to-clb-calculator/), [IELTS to CEFR](https://mockcompass.app/ielts-to-cefr-converter/), [2-Year Validity Calculator](https://mockcompass.app/ielts-score-validity-calculator/), [CD-IELTS Typing Speed Test](https://mockcompass.app/ielts-typing-speed-test/), [84 Part 2 Cue Cards](https://mockcompass.app/ielts-speaking-part-2-cue-cards/), [30-Day Study Plan](https://mockcompass.app/ielts-30-day-study-plan/), and 252 Reading Passage overview hubs.
- **Progress Tracking & Sync:** Daily fire streak calendar, target band goal tracker (`6.0–9.0`), study notes, saved review history, and optional Google OAuth + Cloudflare D1 sync.

## Tech Stack ($0/month Architecture)
- **Frontend:** React 19, Vite 6, Tailwind CSS 4, TypeScript (`pnpm`), deployed on Cloudflare Pages (`https://mockcompass.app/`).
- **Backend & Sync:** Cloudflare Workers + D1 SQLite (Google OAuth PKCE, 90-day sliding sessions, daily AI quotas, dual-key NVIDIA NIM proxy).
- **Static SEO/GEO Engine:** `scripts/generate_seo_pages.mjs` generates `392` unique `HTTP 200` static HTML pages with JSON-LD, `sitemap.xml`, `llms.txt`, `llms-full.txt`, security `_headers`, RFC 9309 `robots.txt`, and IndexNow pings.

## Local Development (`pnpm`)
```bash
pnpm install
pnpm dev
pnpm run seo:generate
pnpm run test:unit && pnpm run typecheck && pnpm run build
```

## Documentation
- [SERIES_CONTEXT.md](./SERIES_CONTEXT.md) — Current production architecture, SEO state, and roadmap.
- [BUILD_MANIFEST.md](./BUILD_MANIFEST.md) — File inventory and build details.
- [AUDIO_STORAGE_GUIDE.md](./AUDIO_STORAGE_GUIDE.md) — Cloudflare R2 audio streaming notes.

---
*Independent educational practice platform. Not affiliated with, endorsed by, or approved by the British Council, IDP IELTS, or Cambridge University Press & Assessment.*
