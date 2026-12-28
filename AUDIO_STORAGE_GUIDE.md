# Audio Storage & Hosting Guide — MockCompass

## Why NOT Put Bulk MP3 Files on a Git Branch?
1. **Copyright & Legal Risk**: Cambridge IELTS / Jumpinto MP3 files are copyrighted third-party assets. Never upload third-party audio dumps, scraped JSON, or HTML copies to GitHub (even in a private repo).
2. **Git Size & Streaming Limits**: Git stores binary history permanently. A 1 GB+ audio set triggers GitHub size warnings, slows every clone/CI checkout, and `raw.githubusercontent.com` throttles streaming requests (no proper byte-range CDN caching for `<audio>` seeking).
3. **Private Repo Security Trap**: A web browser **cannot** stream audio from a private GitHub repo without attaching a GitHub Personal Access Token — and putting a token inside client JS leaks full repo access to every visitor.

## Recommended Production & Testing Architecture: Cloudflare R2
- **Zero egress fees** (free tier includes 10 GB storage + 10M read ops/month — enough for hundreds of original IELTS audio tests!).
- **Proper HTTP `Range` requests** so `-10s` / `+10s` and transcript click-to-seek work instantaneously on mobile Android/iOS.
- **Immutable CDN caching**: Upload with header `Cache-Control: public, max-age=31536000, immutable`.

### How MockCompass Resolves Audio Keys
See [`src/config/buildMeta.ts`](./src/config/buildMeta.ts):
- Every test references a **relative key**, e.g. `original-demo/mc-demo-01-p1.mp3`.
- When `VITE_AUDIO_CDN_BASE_URL` is unset (local testing), MockCompass loads `/audio/original-demo/mc-demo-01-p1.mp3` from `public/audio/`.
- When you connect Cloudflare R2 (e.g., `https://audio.mockcompass.com`), set in `.env`:
  ```env
  VITE_AUDIO_CDN_BASE_URL=https://audio.mockcompass.com
  ```
  Zero code changes required across players.

### Generating Original Multi-Accent Audio
`scripts/generate_demo_audio.py` generates **100% original** scripted dialogues using `edge-tts` + `ffmpeg`, producing both a compact MP3 (`~823 KB` for `2m20s` mono `48 kbps`) and an exact per-turn timestamp JSON manifest (`src/data/demoListeningTimestamps.json`). For full production releases, swap in commercial TTS or licensed human voice actors across UK, AU, US, CA, NZ, and South Asian accents.
