# MockCompass — Project & Architecture Context (`SERIES_CONTEXT.md`)

**Updated**: 2026-12-28 (`MockCompass_V0.1.0_20261228_1840`)
**GitHub Repo**: `https://github.com/Shihab-Miah/mockcompass` (Private)
**Target Audience**: South Asian students (**Bangladesh → India → Pakistan**), expanding globally.

## Brand & Domain Rationale
- **Name**: `MockCompass` (verified `FREE` via RDAP on `.com`, `.net`, `.org`, `.io`, `.ai`, `.in`, GitHub, YouTube `@mockcompass`, npm, PyPI on 2026-12-28).
- **Trademark-safe**: Avoids `"IELTS"` in the root domain to eliminate WIPO UDRP seizure risk from British Council / IDP / Cambridge.
- **Neighbor note**: Independent site `compassielts.com` / `ieltscompass.com` exists — differentiate visually and always pair tagline `MockCompass · IELTS` during year 1.
- **Multi-exam future**: Same domain can scale cleanly to PTE, TOEFL, and Duolingo English Test.

## Competitor Architecture Learnings (Applied)
- **From Jumpinto**: Calm ad-free UI, React/Vite/Tailwind speed, token-level `word_gid` / `sentence_gid` engine (persistent highlights, inline notes, click glossary, Guided Evidence Mode), dual MP3 mock/part model, sliding-window free AI quotas + SSE progress streams, dual-path `Web Speech API` + `MediaRecorder` speaking capture.
- **From IOT**: Skill color-coding (Listening Teal, Reading Green, Writing Amber, Speaking Rose), Practice vs Simulation mode split, SEO content hubs + free calculators, multi-locale reach, longitudinal dashboard skeleton.
- **Fixes Built Into MockCompass**:
  1. Official **CD-IELTS High-Contrast** (Black-on-Yellow) + System/Light/Dark modes via `<meta name="color-scheme">` + `light-dark()`.
  2. **Deterministic Answer Normalizer** fixing naive string-match bugs (`kn2656t` vs `KN26 56T`, `30` vs `thirty`, UK/US spelling, optional `a/an/the/of`, units, word limits).
  3. **Bangla / Hindi / Urdu** inline glossary + **SM-2 spaced-repetition** vocabulary review.
  4. **Spellcheck OFF by default** in Writing workspace + crisp inline **SVG** charts.
  5. **100% original content** + Cloudflare R2 zero-egress audio architecture (zero Cambridge copyright exposure).

## SEO Strategy (Next.js App Router Migration in Phase 3)
- Move marketing/calculator/guide routes to SSR/SSG while keeping the test player SPA-fast.
- Pillar pages: `/ielts-mock-test`, `/ielts-band-score-calculator`, `/ielts-listening-practice`, `/ielts-writing-checker`, question-type hubs, and Bangla/Hindi/Urdu low-competition explainers.
