# MockCompass · IELTS (`v0.1.0_20261228_1840`)

**MockCompass** is an independent, distraction-free IELTS practice platform built for **Bangladeshi, Indian, and Pakistani students** (and scalable globally to PTE, TOEFL, and DET).

> **Trademark notice**: Not affiliated with, endorsed by, or approved by the British Council, IDP IELTS, or Cambridge University Press & Assessment.

---

## Repository Branches & Complete Data Backup Structure

All IELTS Academic **Series 1–21** datasets, images, subtitles, answer keys, and audio files are backed up across **7 clean orphan/separate branches** so `main` stays lightweight for web builds and CI:

| Branch | Contents | Files / Assets | Verified Totals | Approx. Size |
|---|---|---:|---|---:|
| **`main`** | Web app (`Vite` + `React` + `TypeScript`), switchable audio resolver (`src/config/buildMeta.ts`), `src/data/audioManifest.json`, docs | App source | `v0.1.0` | < 2 MB |
| **`audio-part-1`** | Listening MP3s: `Academic_IELTS_01/` – `Academic_IELTS_14/` | `224` MP3s | Books 1–14 | ~498 MB |
| **`audio-part-2`** | Listening MP3s: `Academic_IELTS_15/` – `Academic_IELTS_21/` | `112` MP3s | Books 15–21 | ~689 MB |
| **`data-listening`** | Listening JSONs, answers, synced subtitles, question images, docs, audio manifest, master AI index | `84` JSONs + `48` images + `3` docs | `336` parts · `3,366` answers · `21,986` subtitles | ~142 MB |
| **`data-reading`** | Reading passages, questions, official answers, explanations, diagram images, master AI index | `252` JSONs + `40` images | `721` q-groups · `3,358` answers · `3,173` explanations | ~107 MB |
| **`data-writing`** | Writing Task 1 & Task 2 prompts, model sample essays, Task 1 chart/diagram images, master AI index | `84` JSONs + `84` images | `168` tasks · `728` sample essay paragraphs | ~6 MB |
| **`data-speaking`** | Speaking Parts 1–3, cue cards, examiner prompt MP3s, master AI index | `84` JSONs + `844` MP3s | `252` parts · `508` topics · `1,096` items | ~31 MB |

> **AI Agent Tip:** Each `data-*` branch contains a top-level **`00_🤖_AI_AGENT_MASTER_INDEX.json`** documenting its exact layout, schemas, counts, and path mappings—read that single file first instead of crawling all folders.

---

### Detailed Branch Trees

#### `main` (Web App)
```text
main/
├── .env.example                    # 1-line switch: Local / GitHub / Cloudflare R2
├── AUDIO_STORAGE_GUIDE.md          # Cloudflare R2 setup & caching guide
├── BUILD_MANIFEST.md               # Component/schema inventory & roadmap
├── SERIES_CONTEXT.md               # Architecture, branding & SEO context
├── src/
│   ├── config/buildMeta.ts         # 3-mode resolveAudioUrl(audioKey)
│   ├── data/audioManifest.json     # 336-entry audio manifest (books 1–21)
│   ├── components/                 # Listening, Reading, Writing, Calculator, Vocab
│   └── utils/answerNormalizer.ts   # Deterministic grading normalizer
└── scripts/generate_demo_audio.py  # Original multi-accent Edge-TTS demo generator
```

#### `audio-part-1` & `audio-part-2` (Listening MP3s — 336 files)
```text
audio-part-1/                       # Academic_IELTS_01 .. Academic_IELTS_14 (224 MP3s)
├── Academic_IELTS_01/              # 16 MP3s: Test 1–4 × Part 1–4
│   └── Academic IELTS 1 - Test 1 - Part 1.mp3
...
└── Academic_IELTS_14/

audio-part-2/                       # Academic_IELTS_15 .. Academic_IELTS_21 (112 MP3s)
├── Academic_IELTS_15/
...
└── Academic_IELTS_21/
```

#### `data-listening`
```text
data-listening/
├── 00_🤖_AI_AGENT_MASTER_INDEX.json
├── 00_🔗_AUDIO_URLS_MANIFEST/
│   └── 🎵_MockCompass_Audio_Manifest_336.json
├── series-1/ .. series-21/         # 84 JSONs (test-01.json .. test-04.json)
│                                   # Schema: [{part, transcript, questions, answer_key}, ...]
├── images/                         # 48 question diagram images (aXX/filename)
├── docs/                           # answer-verification.md, api-endpoints.md, subtitle-sync.md
├── INDEX.json                      # Machine-readable series/test/part index (336 parts)
├── audio_index.json                # Series/test/part -> audio_key map
└── MANIFEST.md                     # Human-readable listening dataset notes
```

#### `data-reading`
```text
data-reading/
├── 00_🤖_AI_AGENT_MASTER_INDEX.json
├── series-1/ .. series-21/         # 252 JSONs (test-01..04/part-1..3.json)
│                                   # Schema: {part, test_text, questions[], answer_key[]}
└── images/                         # 40/40 diagram images (aXX/filename) + images_index.json
```

#### `data-writing`
```text
data-writing/
├── 00_🤖_AI_AGENT_MASTER_INDEX.json
├── series-1/ .. series-21/         # 84 JSONs (test-01.json .. test-04.json)
│                                   # Schema: [{task, title, requirement[], image_ref, local_image, sample[]}, ...]
└── images/                         # 84/84 Task 1 chart/diagram images (aXX/filename) + images_index.json
```

#### `data-speaking`
```text
data-speaking/
├── 00_🤖_AI_AGENT_MASTER_INDEX.json
├── series-1/ .. series-21/         # 84 JSONs (test-01.json .. test-04.json)
│                                   # Schema: [{part, title, topics[{title, items[], local_audio_files[]}]}, ...]
└── audio/                          # 844/844 examiner prompt MP3s (aXX/filename) + audio_index.json
```

---

## What's Inside Phase 1 Web App (`v0.1.0`)
- **Listening Player** (`/listening` view): Multi-accent dialogue playback with `±10s` seek, `0.75×–2×` speed, synced timestamped transcript click-to-seek, Guided Evidence highlighting, and normalized scoring.
- **Reading Player** (`/reading` view): Accessible pointer + keyboard resizable split pane, **token-level `GID` engine** (`data-word-gid`, `data-sentence-gid`), persistent highlights, inline notes, **Bangla / Hindi / Urdu quick glossary**, word starring, and Guided Evidence Mode.
- **Writing Workspace** (`/writing` view): Real CD-IELTS **spellcheck-OFF default toggle**, inline data chart support for Task 1, `60-min` timer, word count target meter, and local autosave.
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

## Audio Hosting & 1-Line `.env` Switch
See [AUDIO_STORAGE_GUIDE.md](./AUDIO_STORAGE_GUIDE.md) and `.env.example`. `src/config/buildMeta.ts` switches modes with **zero code changes**:
1. **Local dev (default):** leave `VITE_AUDIO_SOURCE` and `VITE_AUDIO_CDN_BASE_URL` blank → `/audio/<audio_key>`
2. **Quick testing via GitHub:** set `VITE_AUDIO_SOURCE=github` → auto-routes books `1–14` to `audio-part-1` and `15–21` to `audio-part-2` *(note: GitHub `raw.githubusercontent.com` enforces 60 req/hr/IP unauthenticated)*
3. **Production launch (recommended):** upload MP3s preserving each `audio_key` to **Cloudflare R2** (`10 GB` free, `10M` reads/mo free, `$0` egress) and set `VITE_AUDIO_CDN_BASE_URL=https://audio.mockcompass.com`

## Cloning a Single Data Branch (Without Downloading 1 GB+ of MP3s)
```bash
git clone --single-branch --branch data-reading  --depth 1 https://github.com/Shihab-Miah/mockcompass.git mockcompass-reading
git clone --single-branch --branch data-writing  --depth 1 https://github.com/Shihab-Miah/mockcompass.git mockcompass-writing
git clone --single-branch --branch data-speaking --depth 1 https://github.com/Shihab-Miah/mockcompass.git mockcompass-speaking
git clone --single-branch --branch data-listening --depth 1 https://github.com/Shihab-Miah/mockcompass.git mockcompass-listening
```

## Security Notes
- Never embed any GitHub Personal Access Token or secret in frontend JS/HTML.
- In production web apps, keep `answer_key` server-side for grading if preventing browser DevTools inspection.
- See `SERIES_CONTEXT.md` and `BUILD_MANIFEST.md` for architecture, roadmap, and handoff details.
