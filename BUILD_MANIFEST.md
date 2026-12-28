# Build Manifest — `MockCompass_V0.2.0_20261228_2320`

- **Project Path**: `/data/user/0/ai.antigem/files/home/🛸 Home/MockCompass`
- **Remote**: `https://github.com/Shihab-Miah/mockcompass` (currently `PUBLIC` on GitHub — see `SERIES_CONTEXT.md` notice!)
- **Stack**: React 19.1, Vite 6.4.6, TypeScript 5.8, Tailwind CSS v4.1, `lucide-react`, `pnpm` 12.31 (`pnpm` ONLY).
- **Storage Schema Version**: `v2` (`BUILD_META.storageSchemaVersion = 2`).

## Architecture & Lazy-Loading Data Plan
- `src/types/ielts.ts`: Strict TS interfaces for raw external Listening (4-part array, wrapped `questions.test_question`), Reading (single-part object, unwrapped `questions[]`), Writing (2-task array), Speaking (3-part array), and unified UI models.
- `src/config/buildMeta.ts`: Pluggable `resolveAudioUrl` / `resolveImageUrl` using `VITE_AUDIO_CDN_BASE_URL`, `VITE_DATA_BASE_URL`, and `VITE_IMAGE_CDN_BASE_URL`. Blocks `oss.jumpinto.com` / `www.jumpinto.com` hotlinks. Zero secrets or GitHub tokens.
- `src/data/contentAdapter.ts`: Zero-bundle runtime loader (`fetchAuthorizedJson` with `AbortController` + in-memory cache) and schema normalizers (`adaptListeningPayload`, `adaptReadingPartPayload`, `adaptWritingPayload`, `adaptSpeakingPayload`, `parseInlineTokens`, `computeRangeLabel`).
- `src/data/originalFullPack.ts`: 100% original 4-skill demo test exercising EVERY question type, `<input=EXAMPLE>`, SVG map labeling, multi-select MCQ, silent reading breaks, non-uniform Reading ranges (`Q1–6`, `Q7–13`, `Q14–18`), Writing Task 1 SVG chart + Band 8 model samples, and Speaking Part 2 cue card with blank audio.

## UI Components
- `src/components/Header.tsx`: All 4 skills + Vocab + Calc nav, global **Practice / Exam** mode pill, Keyboard Shortcuts button, Display & CD-IELTS High-Contrast menu (`Auto`, `Light`, `Dark`, `Black on Yellow`, `Yellow on Black`).
- `src/components/HomeView.tsx`: Calm hero, Data/Audio storage badges, **Resume Last Practice** banner, Academic/GT track tabs, all 4 skill cards active, Calculator & Vocab entry points.
- `src/components/ListeningPlayer.tsx`: Multi-part tabs, Exam lock mode, play/pause/seek/`±10s`/speed/volume/mute/loading/retry, pauses on part switch/unmount, live transcript highlight + manual-scroll-safe auto-scroll ("Follow Live"), reading breaks, `Space`/`←`/`→` shortcuts, Question Palette, Review Dashboard.
- `src/components/ReadingPlayer.tsx`: Dynamic passage ranges, mobile `Passage | Questions` tabs, accessible pointer+keyboard split handle, mouse/touch multi-word selection bar (3 colors + Note + Clear), inline word glossary (BN/HI/UR), Guided Evidence Mode, Question Palette, Review Dashboard.
- `src/components/QuestionRenderer.tsx`: Supports `input-note`, `input-table`, `input-summary`, `input-sentence`, `select-summary-given-list`, `select-given-list`, `mcq-single`, `mcq-multi`, `tfng`, `ynng`, `map-labeling`, and read-only `<input=EXAMPLE>` parsing + flag toggle.
- `src/components/QuestionPalette.tsx`: Dynamic part-grouped numbered pills (`unanswered`, `answered`, `current`, `flagged`, `correct`, `wrong`) + completion count.
- `src/components/ReviewDashboard.tsx`: Raw→band estimate, per-part summary, question-type accuracy bars, filter chips (`All / Incorrect / Unanswered / Flagged`), side-by-side table, evidence jump, retry/reset.
- `src/components/WritingWorkspace.tsx`: `20m/40m/60m` presets, low-time warning, spellcheck-OFF default, SVG chart/image slot, progress bar, Exam-locked Band 8 model sample panel.
- `src/components/SpeakingSimulator.tsx`: Parts 1–3, cue card (`1m prep → 2m speak` auto-transition), graceful blank-audio omission on Part 2, local `MediaRecorder` record/playback with mic-denied fallback.
- `src/components/ShortcutsModal.tsx`: Accessible keyboard shortcuts dialog.
- `src/components/BandCalculator.tsx` & `src/components/VocabNotebook.tsx`.

## Tests & Utilities
- `src/utils/answerNormalizer.ts`: Pipe-separated `|` splitting, date equivalence (`13 January` / `13th Jan` / `13.01`), multi-select unordered matching (`A,C` == `c & a`), UK/US spelling, number words, optional stopwords, unit shorthand, compact code matching, word-limit checks.
- `tests/normalizer-and-adapter.test.ts`: 9 deterministic Node unit tests (`pnpm test:unit`).

## LocalStorage Keys (`v2`)
- `mockcompass:color-scheme`, `mockcompass:color-scheme-ui`, `mockcompass:high-contrast`, `mockcompass:v2:contrast-mode`
- `mockcompass:v2:practice-mode`, `mockcompass:v2:last-session`, `mockcompass:vocab-cards`
- `mc:v2:<testId>:l-answers`, `l-flags`, `l-submitted`, `l-timer`
- `mc:v2:<testId>:r-answers`, `r-flags`, `r-highlights`, `r-notes`, `r-submitted`, `r-timer`
- `mc:v2:<testId>:w1-draft`, `w2-draft`, `w-submitted`, `w-timer`
- `mc:v2:speaking-notes`
