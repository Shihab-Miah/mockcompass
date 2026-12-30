# MockCompass — Project & Architecture Context (`SERIES_CONTEXT.md`)

**Updated**: 2026-12-31 (`MockCompass_V0.8.0_20261231_0345`)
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

## SEO & GEO (AI Search) Package (`v0.8.0`)
- **Google Search Console**: Domain property `sc-domain:mockcompass.app` **auto-verified via Cloudflare DNS TXT**; `https://mockcompass.app/sitemap.xml` submitted (**Success · 8 discovered pages**).
- **Static SEO/GEO Landing Pages** (all return `HTTP/2 200` with `FAQPage` + `BreadcrumbList` JSON-LD, lead-first direct answers, and CTAs into `/?view=...`):
  - `/`, `/ielts-listening-practice/`, `/ielts-reading-practice/`, `/ielts-writing-practice/`, `/ielts-speaking-practice/`, `/ielts-band-calculator/`, `/about/`, `/privacy/`
- **Brand, Discovery & AI Crawlers**: `public/og-image.png` (`1200x630`), `public/favicon.svg`, `public/apple-touch-icon.png`, `public/icon-192.png`, `public/icon-512.png`, `public/site.webmanifest`, `public/robots.txt` (allows Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, PerplexityBot, Claude-Web), `public/llms.txt`, and `<noscript>` fallback + rich `@graph` JSON-LD in `index.html`.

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
