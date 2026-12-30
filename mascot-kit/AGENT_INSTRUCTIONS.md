# AI Agent Instructions — Using, Integrating & Extending MockCompass Mascots

Read this before modifying any MockCompass UI component, adding SVG assets, or generating new rabbit poses.

---

## 1. Golden Rules (Never Break These)

1. **Master Style Lock**: Use **Option 7 (`concepts/option_07_compass_surfer_MASTER.jpg`)** + **`tokens.json`** as the single source of truth for all new rabbit art and SVGs.
2. **Never place an unbacked white rabbit on MockCompass Light Mode (`#FFF9F3` / `#FFFFFF`)**: Contrast is only `1.04:1`. Always keep the `#57C4FC` Sky-Cyan (or crisp `#1CB0F6` Macaw) halo, Cobalt tile, or colored dial anchor behind the rabbit.
3. **Never bake text into mascot SVGs/images**: Copy belongs in accessible HTML/JSX beside the mascot (e.g., high-contrast speech bubbles).
4. **Never distract inside active exam rooms**: Keep Listening, Reading, and Writing active test interfaces calm and Jumpinto-clean (header stays Logo + `← Home`). Reserve animated poses for Home, Streak Card, AI Grading drawer, Timer warnings, Band Result screens, and Empty states.
5. **Preserve Official CD-IELTS Contrast Modes**: When `data-contrast="black-on-yellow"` or `data-contrast="yellow-on-black"` is active in `src/styles/index.css`, swap or dim decorative halo motion and ensure the mascot does not reduce text legibility.
6. **Always respect `prefers-reduced-motion: reduce`**: Disable bob/spin/blink/scarf keyframes when reduced motion is enabled.
7. **Always use `pnpm`** (never `npm` unless locked) and keep `deploy-pages.yml` safe (`main` deploys live GitHub Pages; keep experimental mascot work on `maskkot` until approved).
8. **Zero watermarked stock assets**: Never commit external copyrighted/stock clipart to this `PUBLIC` repository.

---

## 2. How to Integrate Existing SVGs into MockCompass React

All 23 files in `mascot-kit/vectors/svg/` (`option_11`..`option_33`) are standalone, XML-valid, `viewBox="0 0 240 240"` SVGs (`~9–11 KB` each) with embedded keyframes and `@media (prefers-reduced-motion: reduce)`.

### Complete Verified Slot Mapping (Options 11–33)
| MockCompass Location | File / Pose | Recommended Size | Dynamic Trigger / Purpose |
|---|---|---|---|
| **Header Logo / Favicon / PWA Icon** | `option_14_peek_buddy.svg` *(or Option 6 tile)* | `32px–40px` (`180/512` PWA) | Calm logo mark (`gentle peek` on hover only) |
| **Home Left Streak Card (`HomeView.tsx`)** | `option_14_peek_buddy.svg` (1–6d) / `option_11_victory_jump.svg` (7d+) / `option_32_streak_lost.svg` (0d) / `option_13_streak_sprint.svg` (late reminder) | `64px–96px` | Tracks `calendarInfo.streak` & `summary.todayMinutes` |
| **Home Welcome & Empty Prompts** | `option_15_spin_guide.svg` | `120px–160px` | First-time onboarding / resume guide |
| **Listening Card / Player Empty** | `option_16_listening.svg` | `64px–120px` | Compass headphones + sound waves (never animates loudly mid-test!) |
| **Reading Card / Highlight Prompt** | `option_17_reading.svg` | `64px–120px` | Open book + blue token-highlight + compass magnifying glass |
| **Writing Card / Prompt Header** | `option_18_writing.svg` | `64px–120px` | Task 1 bar-chart pad + vermilion fountain pen |
| **Speaking Card / Studio Idle** | `option_19_speaking.svg` | `64px–120px` | Berry studio mic (`--mc-speaking`) + Part 2 Cue Card |
| **Typing Speed Test (`TypingTestModal.tsx`)** | `option_20_typing_test.svg` | `88px–128px` | WPM result screen (`Enter` = Run Again) |
| **Band Calculator (`BandCalculator.tsx`)** | `option_21_band_calc.svg` | `96px–136px` | 0–40 → Band 9.0 gauge dial |
| **SM-2 Vocab Notebook (`VocabNotebook.tsx`)** | `option_22_vocab_sm2.svg` | `96px–140px` | Due review header / empty cards state |
| **Study Notes (`NotesView.tsx`)** | `option_23_study_notes.svg` | `104px–140px` | Empty state (`"Tap New Note"`) |
| **Progress Analytics (`ProgressView.tsx`)** | `option_24_progress.svg` | `112px–156px` | Empty state & rising band-trend sparkline |
| **Copy Guard / Test Eraser (`WritingWorkspace` + `HomeView`)** | `option_25_copy_guard.svg` | `56px–96px` | 2-step copy rule warning, sample-copy tips & eraser confirm |
| **AI Grading Loading (`AiExaminerDrawer.tsx`)** | `option_12_thinker.svg` | `96px–140px` | While Cloudflare Worker evaluates Writing/Speaking |
| **AI Grading Done / Chart Verified (`AiExaminerDrawer.tsx`)** | `option_26_ai_verified.svg` | `72px–112px` | Completed evaluation & `"Chart verified"` badge |
| **Offline / Load Error / Demo Pack (`App.tsx` + `ListeningPlayer`)** | `option_27_offline_retry.svg` | `104px–148px` | `"Could not load ..."` retry / switch to Demo Pack |
| **Mic Denied / Type Fallback (`SpeakingSimulator.tsx`)** | `option_28_mic_fallback.svg` | `64px–96px` | Reassuring fallback beside editable transcript box |
| **Exam Mode Locked (`WritingWorkspace` + `ListeningPlayer`)** | `option_29_exam_lock.svg` | `72px–112px` | Transcript & Band 8 sample locked until submit |
| **Series 1–21 Library / Empty Search (`HomeView` + `SkillLibraryView`)** | `option_30_series_library.svg` | `96px–140px` | Book stack header / zero search matches |
| **Developer Testing Lab (`DevLab.tsx`)** | `option_31_dev_lab.svg` | `64px–96px` | Cheat codes, Layout Bounds HUD & Network Inspector |
| **Streak Lost / Comeback (`HomeView.tsx`)** | `option_32_streak_lost.svg` | `72px–112px` | Empathetic desaturated slate-blue `0`-day streak reset |
| **Answer-Key Reveal & Review (`ReviewDashboard` + `*ReviewDrawer`)** | `option_33_key_reveal.svg` | `64px–112px` | Wiggling `KeyRound` spoiler reveal & post-submit review |
| **Post-Submit Band Celebration** | `option_11_victory_jump.svg` (`Band >= 7.0`) | `112px–160px` | Upper-center celebration beside speech bubble |

### Integration Options
- **Option A (Fastest — Static `<img>` or Vite asset import)**:
  Copy needed SVGs into `src/assets/mascot/` and import them (`import peekBuddy from '../assets/mascot/option_14_peek_buddy.svg'`). Note: embedded CSS animations run cleanly in `<img>` on modern browsers, while CSS-variable Dark Mode tinting requires inline JSX.
- **Option B (Recommended — React `<MascotSvg pose="..." size={...} halo="sky|macaw" />`)**:
  Convert the paths into a single shared React component exposing:
  - `pose`: `'peek' | 'jump' | 'think' | 'sprint' | 'guide' | 'surf'`
  - `size`: number (px)
  - `halo`: `'#57C4FC'` (default sunny sky) or `'#1CB0F6'` (extra Light Mode pop)
  - `animated`: boolean (default `true`, always disabled by `prefers-reduced-motion`)
  - Override `.ground-pill` fill with CSS `var(--mc-surface-muted)` / `rgba(0,0,0,0.42)` in dark mode!
- **Option C (Optional Cleanup Before Merging)**:
  - Check **Option 15** & **Option 12** in the live preview HTML (`vectors/option7_poses_11_15.html`) alongside the **actual** `HomeView.tsx` cream card gradient (`linear-gradient(165deg, var(--mc-surface) 0%, var(--mc-surface-muted) 56%, var(--mc-brass-soft) 100%)`).
  - Rename `src/components/HomeView.tsx`'s legacy `CompassMascotSvg` cleanly and remove unused `.mc-mascot-*` keyframes only after verifying no other component references them.

### Mandatory Verification Before Merging to `main`
```bash
pnpm test:unit && pnpm typecheck && pnpm build
```
Then visually verify:
- Light Mode (`#FFF9F3` + Streak Card gradient)
- Dark Mode (`#17120E` / `#221B15`)
- Official CD-IELTS `black-on-yellow` and `yellow-on-black` contrast modes
- `32px` Header logo legibility + `64px–120px` Streak Card layout + Mobile `390px` viewport.

---

## 3. How to Recreate Option 7 or Generate NEW Poses (For Image-Gen Agents)

Always pass **`mascot-kit/concepts/option_07_compass_surfer_MASTER.jpg`** as the primary visual reference image and obey every constraint below:

### Checklist for Every New Pose Prompt
- [ ] **Attach** `concepts/option_07_compass_surfer_MASTER.jpg` as the master character sheet.
- [ ] **Specify exact pose/action** (arms, legs, head tilt, gaze direction, mouth mood: `laugh`, `smirk`, `gasp`, `wink`, `sleepy`, `sad-droop`).
- [ ] **Specify compass interaction** (surfing, holding, hugging, spinning needle, perched, peeking over bezel, hanging off needle).
- [ ] **Lock exact palette hexes from `tokens.json`**: `#57C4FC`, `#FFFFFF`, `#DCE7F9`, `#2067D9`, `#1857B6`, `#FF94A6`, `#FF8FA1`, `#FE8D9F`, `#B24C61`, `#1F2A48`, `#01A59A`, `#028887`, `#006C66`, `#0B5D59`, `#FE5722`, `#F0B60A`, `#E1A006`, `#FEC506`, `#E4DCD1`.
- [ ] **Enforce negative constraints**:
  - `ZERO black outlines`, `ZERO thin grey eye rings`, `ZERO zigzag fur spikes`, `ZERO whiskers`, `ZERO 3D rendering`, `ZERO glossy airbrush highlights`, `ZERO gradients`, `ZERO text/letters/numbers/watermarks`, `NO owl`, `EXACT 2 arms and 2 feet (no extra limbs)`, `EXACT 2 ears (one upright, one floppy bent)`.
- [ ] **Single-call rule on rate-limited APIs**: Generate one image at a time to avoid HTTP `503` spikes; never retry HTTP `429 RESOURCE_EXHAUSTED` loops.
- [ ] **Visual inspection required**: Always open generated images and verify limb count (2 arms, 2 feet), ear count (2), buck teeth (2 rounded), zero extra artifacts, and Light/Dark contrast before committing!

---

## 4. How to Author New Pure-Vector SVG Poses (For Coding Agents)

When image-gen quota is exhausted or when shipping production UI assets:
1. Reuse the **exact `headSvg()` and `compassDiscSvg()` / `compassFrontSvg()` geometry** from `mascot-kit/vectors/option7_poses_11_15.html`.
2. Use `viewBox="0 0 240 240"`, `<circle class="halo-circle" cx="120" cy="116..122" r="82..84" fill="#57C4FC"/>`, and `<rect class="ground-pill" ... rx="5.25"/>`.
3. Keep the **continuous folded floppy left ear** joined seamlessly to the head crown (no detached floating lobe!).
4. Keep **independent animation groups**:
   - `.bob-*` (body), `.ear-lag` (floppy ear, `0ms`), `.ear-upright-lag` (upright ear, `90ms`), `.scarf-flutter` (scarf, follow-through), `.needle-tick` / `.needle-spin`, `.eyes-blink`, `.spark` / `.spark-2`.
5. Validate XML with `xml.etree.ElementTree.parse()` AND **visually inspect rendered pixels** in BOTH Light (`#FFF9F3`) and Dark (`#221B15`) modes before shipping (e.g., rasterize SVGs onto a canvas contact sheet in headless browser / WebView).
6. Never forget `@media (prefers-reduced-motion: reduce)` disabling all keyframes.

---

## 5. Next Expansion Ideas (Options 34+)
- **Option 34 — Band-8/9 Sunglasses Cool**: Option 7 bunny wearing rounded sunshine-gold sunglasses (mirroring Duolingo's milestone cool pose!).
- **Option 35 — Rest Day / Sleepy**: Curled softly beside the calm resting compass (zero loud text; tiny pill Z accents).
- **Option 36 — High-Contrast CD-IELTS Monochrome Variant**: Auto-themed stroke-clean SVG mode specifically for `data-contrast="black-on-yellow"` and `yellow-on-black`.
