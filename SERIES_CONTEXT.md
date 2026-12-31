# MockCompass — Project & Architecture Context (`SERIES_CONTEXT.md`)

**Updated**: 2026-12-31 (`MockCompass_V0.9.1_20261231_1701`, SEO Priority 1–14)
**Primary Live URL**: `https://mockcompass.app/` (also `https://www.mockcompass.app/`, preview `https://mockcompass.pages.dev/`)
**GitHub Pages Mirror**: `https://shihab-miah.github.io/mockcompass/`
**GitHub Repo**: `https://github.com/Shihab-Miah/mockcompass` (`pnpm` ONLY — never npm; leave `tsconfig.tsbuildinfo` untouched)
**Target Audience**: South Asian students (**Bangladesh → India → Pakistan**), expanding globally.

## Production Stack ($0/month, Built for 500+ DAU)
- **Domain**: `mockcompass.app` (Name.com Order `#29844981`, GitHub Student Pack `$0.00` Yr 1, expires `Dec 30, 2027`, **Auto-Renew OFF**, **WHOIS Privacy ON**). Active on Cloudflare Free (`0c56ab1fd2e1a4c6ef866670e1ad5cc1`, NS `rocco.ns.cloudflare.com` / `sue.ns.cloudflare.com`, DNS cleanly `2` CNAMEs + `1` GSC TXT record).
- **Frontend**: Cloudflare Pages (`mockcompass`, connected to `Shihab-Miah/mockcompass` `main` → `pnpm run build` → `dist`, `NODE_VERSION=22`, `VITE_BASE_PATH=/`, `VITE_EVALUATE_API_URL=/api/ai/evaluate`). Unlimited static bandwidth & auto-SSL.
- **Backend Worker**: `mockcompass-eval` (connected to `Shihab-Miah/mockcompass` `main` → `npx wrangler deploy -c worker/wrangler.toml`, route `mockcompass.app/api/*`).
  - `GET /api/health` → `{ ok, db, authConfigured, exportTokenConfigured }`
  - `/api/auth/*` → Zero-dependency Web Crypto Google OAuth 2.0 + PKCE (`S256`) + SHA-256-hashed `HttpOnly; Secure; SameSite=Lax` sessions (**90-day sliding refresh**)
  - `/api/sync/*` → Authenticated delta pull/push to D1 SQLite (permanent storage — zero auto-deletion for user data; raw Speaking `MediaRecorder` blobs stay local-only)
  - `GET /api/admin/users-export` → Admin-only newsletter email CSV/JSON export (`email,name,joined_utc,last_login_utc`) for Google Sheets (`scripts/google-sheets-newsletter-sync.gs`)
  - `POST /api/ai/evaluate` → Existing NVIDIA NIM proxy (dual-key rotation `NVIDIA_API_KEY_1` / `NVIDIA_API_KEY_2`, `550B → 120B → 30B` fallback, `173/173` image contexts + `85` hidden Task 1 chart facts) + **D1 daily quotas** (`25/day` signed-in, `6/day` guest)
- **Database**: Cloudflare D1 SQLite `mockcompass-db` (`23e3ac1e-9664-4039-a052-82a98df40e35`, binding `DB`, 9 tables including `guest_ai_quota`, `worker/migrations/0001_init.sql` + idempotent `ensureSchema()`).
- **Google OAuth**: GCP project `mockcompass` (External, **In Production**, scopes `openid email profile`, home `https://mockcompass.app`, privacy/terms `https://mockcompass.app/privacy`, redirect `https://mockcompass.app/api/auth/google/callback`). Encrypted secrets live ONLY in Cloudflare Worker + gitignored `.env.local` & `~/.config/mockcompass/google-oauth-backup.json` (`chmod 600`).
- **Assets & Media (R2-Swappable)**: Currently lazy-loaded from 6 GitHub orphan branches (`data-listening`, `data-reading`, `data-writing`, `data-speaking`, `audio-part-1`, `audio-part-2`) via `VITE_*` env vars. Zero bulk assets in `main`. `oss.jumpinto.com` / `www.jumpinto.com` unconditionally blocked in `src/config/buildMeta.ts`.

## SEO & GEO (AI Search) Package (`v0.9.1`)
- **Clean Per-Page & Per-Test URL Routing (`src/utils/seoRoutes.ts`, `src/App.tsx`)**: `pushState`/`popstate` routing for `/listening/`, `/reading/`, `/writing/`, `/speaking/`, `/listening/series-X-test-Y/`, `/calculator/`, `/progress/`, `/notes/`, `/vocab/` plus dynamic `<title>`, `<meta description>`, and `<link rel="canonical">` (consolidating players onto static test hubs).
- **140 Unique Static `HTTP 200` SEO/GEO Pages** (built via `scripts/generate_seo_pages.mjs` from metadata-only `src/data/seoTestCatalog.json` — 0 copyrighted passage bodies, English-only / no localized landing pages):
  - Core 8 pages (including upgraded interactive `/ielts-band-calculator/`)
  - `/ielts-tests/` (searchable 84-test directory) + **21 Series Hubs** (`/ielts-tests/series-1/`…`series-21/`) + **84 Unique Test Hubs** (`/ielts-tests/series-X/test-Y/`) with real titles, question-type chips, `LearningResource` + `FAQPage` + `BreadcrumbList` JSON-LD
  - **26 High-Intent Pillar Guides & Interactive Tools** (`12` v0.9.0 + `14` v0.9.1):
    - Existing 12: `/ielts-mock-test-free/` (upgraded with natural queries & `r/IELTS`/PAA FAQs), `/computer-delivered-ielts-practice/`, `/ielts-reading-true-false-not-given/`, `/ielts-reading-matching-headings/`, `/ielts-listening-score-chart/`, `/ielts-reading-score-chart/`, `/ielts-writing-task-1-academic-guide/`, `/ielts-writing-task-2-essay-types/`, `/ielts-speaking-part-2-cue-cards/` (searchable 84 real cue cards), `/ielts-speaking-score-band-descriptors/`, `/ielts-to-clb-calculator/` (live interactive converter), `/ielts-30-day-study-plan/` (saved checklist).
    - New Priority 1–14: `/ielts-online-tests-alternative/`, `/ielts-writing-checker-free/`, `/ielts-speaking-simulator-free/`, `/ielts-typing-speed-test/` (live spellcheck-OFF WPM trainer), `/ielts-to-cefr-converter/` (live CEFR/TOEFL/PTE/DET guide), `/ielts-score-validity-calculator/` (live 2-year expiry calculator), `/ielts-reading-yes-no-not-given/`, `/ielts-listening-map-labelling/`, `/ielts-writing-task-1-charts/`, `/ielts-one-skill-retake-guide/`, `/ielts-sample-paper/`, `/ielts-practice-at-home/`, `/ielts-books-interactive-guide/` (DMCA-safe PDF vs interactive pivot), `/ielts-speaking-partner-guide/`.
- **Search Engine Indexing**:
  - **Google Search Console (`sc-domain:mockcompass.app`)**: `https://mockcompass.app/sitemap.xml` submitted (**`126`→`140` URLs**; Google re-fetches automatically). Manual `Request Indexing` quota maxed at 11 hubs on Dec 31 — continue with `/ielts-writing-task-2-essay-types/` and new hubs (`/ielts-online-tests-alternative/`, `/ielts-writing-checker-free/`, `/ielts-typing-speed-test/`, `/ielts-books-interactive-guide/`) when quota resets.
  - **IndexNow**: Key live at `https://mockcompass.app/7e3b91a4c2d84f6ea91d0c55b8e24713.txt`; **140/140 URLs submitted** after deploy (Bing, Yahoo, DuckDuckGo, Yandex, Seznam, Naver).
  - **Remaining Reminder (Owner on PC later)**: Create free non-Gmail Google Account for `hello@mockcompass.app` at `https://accounts.google.com/SignUpWithoutGmail`, upload `https://mockcompass.app/email-avatar-512.png`, and set profile picture visibility to **`Anyone`** so Gmail shows the bunny logo instead of `S` for all recipients.

## Key `v0.8.0` UX & Security Upgrades
- **`DevLab` gated**: hidden from normal students unless `?dev=1`, `localhost`, or `localStorage['mc:dev-mode'] === '1'` (`?dev=0` disables).
- **`TOO_SHORT` / `DAILY_QUOTA_EXCEEDED` Drawer Fix**: `AiExaminerDrawer.tsx` now shows a crisp info notice + Record-mode tip + `Back to Answer` instead of misleading `Review Interrupted` + useless `Try Again`.
- **Speaking**: universal `en-US-AndrewNeural` Part 2 briefing MP3 (`20.13s`, `242,253 B`, no "Alright"), Part 3 autoplay pre-unlock + `Play Audio` retry + fixed row speaker + cleared stale state on part switch.
- **2-Year Streak History**: `visit-days` retention bumped from `400` → `730` days.

## Morning Action Items for Owner (Optional / One-Time)
1. **Bing Webmaster Tools** (1 click): Open the Bing Webmasters tab → click **Import from Google Search Console** → `Continue` (imports `mockcompass.app` + `sitemap.xml` automatically for Bing, DuckDuckGo, and AI search).
2. **Google Sheets Newsletter Sync** (optional, 30 sec): Add a random `ADMIN_EXPORT_TOKEN` secret to Cloudflare Worker `mockcompass-eval`, paste `scripts/google-sheets-newsletter-sync.gs` into a Google Sheet, set the same token in Script Properties, and add a daily trigger.
3. **Cloudflare R2** (when ready for >500 DAU audio bandwidth): Click **Activate R2** in Cloudflare (free 10 GB + `$0` egress; requires card on file), upload the ~1.3 GB media branches, and swap `VITE_*` env vars only.
4. **Security Hygiene**: Rotate `GOOGLE_CLIENT_SECRET` in GCP Console when convenient (it was pasted in chat during setup) and update it in Cloudflare + `.env.local`.
