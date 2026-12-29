# Build Manifest — `MockCompass_V0.5.5_20261229_2342`

- **Project Path**: `/data/user/0/ai.antigem/files/home/🛸 Home/MockCompass`
- **Remote**: `https://github.com/Shihab-Miah/mockcompass` (currently `PUBLIC` on GitHub — local-only commit, **NOT pushed**)
- **Stack**: React 19.1, Vite 6.4.6, TypeScript 5.8, Tailwind CSS v4.1, `lucide-react`, `pnpm` (`pnpm` ONLY).
- **Default Theme**: **Classic Citrus + Ocean Blue** (`data-palette="citrus-ocean"`, Light default, extensible `src/config/palettes.ts` registry ready for Settings switching later, both CD-IELTS high-contrast modes preserved).
- **Storage Schema Version**: `v2` (`BUILD_META.storageSchemaVersion = 2`).
- **v0.5.5 `IELTS BOOK` Renaming, Clean Top Bar & Typing Speed Lab**:
  - **`IELTS BOOK {N}` Labels (`HomeView.tsx`, `SkillLibraryView.tsx`, `SeriesSwitcher.tsx`, `App.tsx`)**: Renamed book cards, selectors, and labels from `Academic {N}` to **`IELTS BOOK {N}`** (e.g., `IELTS BOOK 21`, `IELTS BOOK 21 Listening`, `Live GitHub · IELTS BOOK 21 Test 1`). Preserved internal storage keys (`ac-s{S}-t{T}`) and GitHub MP3 paths so progress and streaming stay unbroken.
  - **Removed Top `Practice` / `Exam` Pills (`Header.tsx`, `App.tsx`)**: Removed both desktop header pills and the mobile Display Settings `Test Mode` toggle. App runs default `practice` mode with built-in timers ready (preventing stale `localStorage` from locking users in exam mode).
  - **Typing Speed Lab (`TypingTestModal.tsx`, `soundCue.ts`, `index.css`)**: Replaced the top Keyboard Shortcuts popup with a lazy-loaded (`4.91 kB` gzip) typing test featuring **two modes**:
    1. **`Typewriter`** (default): Archival cream ruled-paper prompt + pure-CSS round brass-ringed QWERTY keycap deck (`28` keys incl. `⌫` and `SPACE`, zero lag) + synthesized Web Audio mechanical key clacks (respecting `soundEnabled`). Fixed fast-tap stale closure via `typedRef`/`startedAtRef`.
    2. **`Monkeytype`**: Minimal ultra-fast mode (no key deck).
    - Includes `15s / 30s / 60s` countdown timers, 6 IELTS Writing passages, live WPM/Accuracy, persisted `Best WPM` (`mockcompass:v2:typing-best-wpm`), and collapsible **exam keyboard shortcuts** footer.
  - **5-Second Attention Wiggle (`Header.tsx`, `index.css`)**: Top Keyboard button (visible on desktop & mobile) runs `.mc-kbd-wiggle` every `5s` everywhere outside active tests (`Home`, Skill Libraries, `Progress`, `Notes`, `Vocab`, `BandCalc`) and stops automatically inside Listening/Reading/Writing/Speaking players.
  - **v0.5.5 Verification**: `pnpm test:unit` **`20 / 20 PASS`**, `pnpm typecheck && pnpm build` exit `0` (`dist/assets/index-CaVPjvpN.js 321.30 kB | gzip 99.74 kB`, `TypingTestModal-xDz8y5Eu.js 13.49 kB | gzip 4.91 kB`), `0` `nvapi-` key leaks. Live Browser QA (`1280px` desktop & `392px` mobile): `IELTS BOOK 21` + `0` old `Academic \d+` headings, `0` `Practice`/`Exam` pills, `mc-kbd-wiggle` (`5s`) ON in Home/Library and OFF inside test player, `Typewriter` (`28` keys, `deckOverflowX: false`, `modalOverflowX: false`, rapid taps `Overall` → **`84 WPM · 100% ACC`**), `Monkeytype` (`0` keys), `5` shortcuts footer items, `0` console errors.
- **v0.5.4 Dedicated Skill Libraries, `TOOLS` Rail & WebView Nav Fix**:
  - **`TOOLS` Sidebar (`RightToolRail.tsx`)**: Added **Home** directly above **Progress** (`Home → Progress → Notes → Vocab → BandCalc`), and updated both the upright handle (`T / O / O / L / S`) and expanded drawer title to **`TOOLS`**.
  - **Skill-Specific Series Libraries (`SkillLibraryView.tsx`, `App.tsx`, `HomeView.tsx`)**: New lazy chunk (`2.60 kB` gzip). Clicking any of the 4 **Academic IELTS Skills** boxes on Home OR any of the 4 module pills in the top nav / mobile bottom nav now opens that skill's dedicated library (`Academic Listening`, `Academic Reading`, `Academic Writing`, `Academic Speaking`), showing `Academic {S} {Skill}` cards with `Test 1–4` boxes containing **only that skill's parts/tasks** (no 4-module buttons): Listening `Part 1–4`, Reading `Part 1–3`, Writing `Task 1–2`, Speaking `Part 1–3`. Preserves Warm Sunlit Gold visited highlights (synced with Home's 4-skill Test cards), adds an **`← All Academic {Skill}`** button in players, keeps **Resume Session** jumping straight into the active player, and avoids fetching test JSON while browsing libraries.
  - **Android WebView Stalling Fix (`App.tsx`)**: Removed `document.startViewTransition()` in `navigate()` after live QA caught it stalling view updates `>4000ms` inside Android WebView (`cbCalledAt: null` at `1500ms`); navigation now completes instantly (`71–236ms` end-to-end incl. lazy chunks).
  - **v0.5.4 Verification**: `pnpm test:unit` **`20 / 20 PASS`**, `pnpm typecheck && pnpm build` exit `0` (`9.54s`, `dist/assets/index-BAR-SRWj.js 324.21 kB | gzip 100.38 kB`, `SkillLibraryView-Dqd_3XbP.js 7.88 kB | gzip 2.60 kB`), `0` `nvapi-` keys. Live Browser QA (`1280px` desktop & `392px` mobile): `TOOLS` order verified, all 4 skill libraries verified (`0` 4-module buttons inside Test boxes, `0` clipped buttons, `overflowX: false`), `Resume Session` opened player directly, top nav `Speaking` pill returned from player to library, `TOOLS → Home` returned cleanly, Sunlit Gold visited state synced between Skill Library and Home, `0` console errors.
- **v0.5.3 Polish**:
  - **UI Sound Cues (`App.tsx`, `Header.tsx`)**: Defaulted `mockcompass:v2:sound-enabled` to `true` (ON by default). Removed the standalone top-bar Sound button and mobile `SFX On/Muted` duplicate; moved the **UI Sound Cues** (`ON` / `OFF`) toggle inside the Display Settings popover right below Color Theme (desktop & mobile).
  - **Calm Top Nav Hover (`Header.tsx`, `index.css`)**: Removed macOS Dock cosine magnification (`dockScales`, `handleDockMove`, `mc-dock-item` scale/lift). Replaced with `.mc-nav-pill` simple `background-color` / `color` hover transition (`150ms ease`, plus `#050505` active text contrast in CD-IELTS `yellow-on-black`).
  - **Balanced 4-Skill Test Cards (`HomeView.tsx`)**: Replaced cluttered `P1–P4` / `T1–T2` links inside each `Test 1–4` box of the 2×2 Academic series grid with a symmetrical 2×2 grid of 4 skill buttons (`Listening`, `Reading`, `Writing`, `Speaking`). Preserved Warm Sunlit Gold (`#FFF1B8` / `#D99A00` / `#5C3B00` + `Check`) highlight whenever any part of that Test+Skill exists in `visitedParts` (O(1) `visitedSkillKeys` lookup).
  - **v0.5.3 Verification**: `pnpm test:unit` **`20 / 20 PASS`**, `pnpm typecheck && pnpm build` exit `0` (`9.66s`, `dist/assets/index-Bhk_Pdx2.js 323.32 kB | gzip 100.11 kB`), `0` `nvapi-` matches, `0` dock refs. Live Browser QA (`1280px` desktop & `392px` mobile): `overflowX: false`, `0` console errors, `0` clipped buttons, `0` `P1–P4`/`T1–T2` buttons, identical `111×32px` (desktop) / `150×32px` (mobile) skill tiles, visited Sunlit Gold verified via `ac-s21-t2-listening-p3`.
- **v0.5.0–v0.5.2 UX Redesign**:
  - **Top Bar (`Header.tsx`)**: Minimal 5-item pill dock (`Home`, `Listening`, `Reading`, `Writing`, `Speaking`) with GPU-composited **macOS cosine-falloff magnification hover** (`scale 1.0 → 1.26` + upward lift, icons-only on `md` tablet, full labels on `lg+`).
  - **Right-Edge Auto-Hide Study Rail (`RightToolRail.tsx`)**: Desktop/laptop only, exact order **`Progress → Notes → Vocab → BandCalc`**. Verified live timing: **`active → faded (3s) → collapsed (5s)`** with minimal edge `TOOLS` handle; mobile keeps all 4 in Header Settings → **More Tools**.
  - **Student Study Notes (`NotesView.tsx`)**: New local workspace (`mockcompass:v2:notes`, `2.44 kB` gzip lazy chunk) with create/edit/pin/delete, skill tags (`General/L/R/W/S`), search, word count, and autosave.
  - **Home Screen (`HomeView.tsx`)**: Removed General Training toggle (Academic IELTS only), removed redundant AI/Vocab/Calc bottom clutter cards, rewrote Goal Ring to honest encouraging states (`Day 1 · Target X.X` / `1/4 skills unlocked` / `XX% toward Band X.X` — zero fake `+3.0` deficit!), added animated **deep-ember → orange → gold Fire Streak Bar**, and added **Academic IELTS Series Library (21 → 1)** with `All / Latest / Classic / In Progress` filters, search, `6 + Show all 21`, per-book live progress bar, `T1–T4` selectors, and 1-click `L / R / W / S` launchers.
- **Optimized Code-Split Build** (`pnpm build`, exit `0`, built in `9.07s`):
  - `dist/index.html`: `2.18 kB` (gzip `1.00 kB`)
  - `dist/assets/index-DFS1DFYj.css`: `42.82 kB` (gzip `9.15 kB`)
  - `dist/assets/index-BBqV73et.js`: `322.48 kB` (gzip `99.97 kB`)
  - Lazy chunks include `NotesView` (`2.44 kB` gz), `ListeningPlayer` (`5.61 kB` gz), `ReadingPlayer` (`8.20 kB` gz), `WritingWorkspace` (`4.43 kB` gz), `SpeakingSimulator` (`5.55 kB` gz), `AiExaminerDrawer` (`3.79 kB` gz), `ProgressView` (`2.97 kB` gz), `ReviewDashboard` (`6.94 kB` gz), `BandCalculator` (`1.62 kB` gz), `VocabNotebook` (`1.60 kB` gz).

## Full 504-File Live GitHub Branch Audit (`2026-12-29`)
- **Listening (`84/84`)**: **`0` missing questions** across all `3,366` answer keys (`s12t3` & `s19t3` have `42` slots vs `40` keys in upstream data, `missing=[]`). Fixed `<input[]>`, `<input[N]>` grouped tags, and inline `<input>` inside `prefix`/`title` + split multi-box UI in `QuestionRenderer.tsx`.
- **Reading (`252/252`)**: **`0` issues** (`3,358 / 3,358` answer keys mapped, `0` crashes, `0` missing passages).
- **Writing (`84/84`)**: **`0` issues** (all 84 Task 1 `.webp` refs resolve cleanly, all 84 Task 2 have `imageUrl: null`).
- **Speaking (`84/84`)**: **`0` issues** (all 84 Part 2 cue cards keep `0` non-empty broken audio entries).
- **Tests & Security**: `pnpm test:unit` **`20 / 20 PASS`**, `pnpm typecheck && pnpm build` exit `0`, `nvapi-` grep = **`0` matches**.

## What Changed in `v0.4.0`
- **Env-Swappable Live Data & Audio Config** (`src/config/buildMeta.ts`, `.env.example`, gitignored `.env.local`):
  - Supports `VITE_DATA_SOURCE_MODE`, `VITE_LISTENING_DATA_BASE_URL`, `VITE_READING_DATA_BASE_URL`, `VITE_WRITING_DATA_BASE_URL`, `VITE_SPEAKING_DATA_BASE_URL`, `VITE_AUDIO_PART1_BASE_URL`, `VITE_AUDIO_PART2_BASE_URL`.
  - Added deterministic `resolveListeningAudioUrl(series, test, part)` routing Books `1–14` → `audio-part-1` and `15–21` → `audio-part-2`.
  - Extended `resolveImageUrl(key, { baseUrl, series })` to map bare filenames (e.g., `a21t2l2.webp`) → `{base}/images/a21/a21t2l2.webp` and strip `/resource/exam/ielts/image/`.
  - `oss.jumpinto.com` / `www.jumpinto.com` / `jumpinto.com` remain unconditionally blocked.
- **Real Series 1–21 Schema Adapter** (`src/data/contentAdapter.ts`, `src/types/ielts.ts`):
  - `buildAnswerLookup()` reads string `question_id` (`"1"`, `"11"`, `"41"`) plus legacy aliases.
  - Listening `secondsToMs()` converts timestamps unconditionally (`Math.round(val * 1000)`), fixing `>1000s` parts.
  - Dedicated `parseRealQuestionGroup()` handles `body` / `body_smart` / `desc` across ALL 13 Listening + 18 Reading raw types (`checkbox` with shared unordered answer sets, `option-abc`, `option-true-false`, `option-yes-no`, `input-table` incl. `{ type: 'td', items: [...] }` row wrappers and multi-`<input>` cells, `input-note`/`form`/`summary`/`sentence`/`answer`/`flowchart`/`diagram`, `select-*` with Roman or alphabetic ranges and sequential `<input>` vs read-only `<input=VALUE>`).
  - Reading recursive passage walker supports `sentence_raw`, `sentence_gid`, `explain`, `orphan_explain_map`, and inline `type: 'image'` `.webp` rendering.
  - Safe `toSafeString()` helper handles array-valued `body.instruction` (caught live on Series 1 Test 2 Reading).
  - In-memory + browser Cache API (`mockcompass-data-v1`) caching; fetches ONLY the active test/part (`Promise.all` for Reading P1–P3); optional 336-file audio manifest lookup with deterministic fallback.
- **UI & Loader Wiring**:
  - `src/components/SeriesSwitcher.tsx` — Series (`Academic 1–21`) + Test (`Test 1–4`) selector, `Series 1–21` vs `Demo Pack` toggle, refresh button, status pill (`Live GitHub · Academic {S} Test {T}` / `Demo Fallback · Original Pack`).
  - `src/App.tsx` — Lazy-loads only the active skill view with `AbortController`, skeleton loader, error retry card, Demo Pack fallback CTA, and `key={activeTestId}` state isolation across tests.
  - `src/components/QuestionRenderer.tsx` — Renders real `checkbox` multi-select groups, rich multi-line/multi-`<input>` tables, `bodyLines` flowcharts/notes/examples, and `object-contain` `.webp` diagrams.
  - `src/components/ReadingPlayer.tsx` — Renders inline passage `.webp` figures cleanly.
  - `src/components/SpeakingSimulator.tsx` — Hides empty `"You should say:"` label on cue cards with `items: []`.
  - `src/components/QuestionPalette.tsx`, `ListeningPlayer.tsx`, `ReadingPlayer.tsx` — Grade `checkbox` sub-questions per slot against the group's shared unordered answer set (`isMultiSelect: q.type === 'mcq-multi' && !q.sharedGroupKey`).
  - Preserved `v0.3.1` Task 1 VL `HTTP 503` amber text-only fallback badge (`AiExaminerDrawer.tsx`, `WritingWorkspace.tsx`) and all 4 themes (`Light`, `Dark`, `Black-on-Yellow`, `Yellow-on-Black`).

## Verification Results
- **`pnpm test:unit`**: `19 / 19 PASS`, `0 FAIL` (`2965.51ms`) — includes real-shape fixtures for `question_id`, `<input>` vs `<input=VAL>`, `checkbox` qty=2, Reading inline `type='image'`, bare `body.img`, `>1000s` timestamps, and deterministic `audio-part-1` vs `audio-part-2` routing.
- **`pnpm typecheck && pnpm build`**: Exit `0` (`dist/assets/index-CGVCGJp9.js 480.71 kB | gzip 137.71 kB`).
- **Node 6-Series × 4-Skill Adapter Stress Test (`s1t1`, `s1t2`, `s10t3`, `s15t1`, `s20t4`, `s21t2`)**: `24 / 24` adapted cleanly (`R s15t1 p1` fixed from `Q1–12` to `Q1–13` via `{ type: 'td' }` row-wrapper fix). Minor data note: `L s10t3` Part 4 emitted `9` inputs (`Q31–39`) from `body.items` while `answer_key` has `40` entries — worth a quick inspect later.
- **Live Browser QA (`http://127.0.0.1:4173/`)**:
  - `Series 1 Test 1` (all 4 skills): Listening MP3 (`audio-part-1/Academic_IELTS_01/...`) + subtitles + `a1t1l1-1..4.webp` (`1200×370–390`, HTTP `200`); Reading `"A spark, a flint: How fire leapt to life"` (`34` sentences, `41` pills); Writing `a1t1w1.webp` (`1200×900`, HTTP `200`) + sample reveal; Speaking Part 1 (`4` examiner play buttons) & Part 2 (`0` broken players, no empty `"You should say:"`).
  - `Series 1 Test 2` Reading: Non-uniform tabs `P1 · Q1–12`, `P2 · Q13–27`, `P3 · Q28–41`; `a1t2r2.webp` (`1260×1076`) & `a1t2r2-1.webp` (`1066×804`) loaded HTTP `200`.
  - `Series 21 Test 2` Listening: `audio-part-2/Academic_IELTS_21/...`, `a21t2l2.webp` (`1200×951`, HTTP `200`), checkboxes `Q11–12` & `Q13–14` (`10` inputs), `Melby Coal Mine` rendered.
  - **Console / Network / Security**: `0` console errors, `0` HTTP `404`s (or any `4xx`/`5xx`), `0` `jumpinto.com` requests, `0` `nvapi-` matches across `dist/src/tests/index.html/api/vite.config.ts/server/`, `.env.local` gitignored (`chmod 600`).
