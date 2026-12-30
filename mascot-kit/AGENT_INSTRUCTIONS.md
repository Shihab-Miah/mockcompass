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

All 5 files in `mascot-kit/vectors/svg/` are standalone, XML-valid, `viewBox="0 0 240 240"` SVGs (`~9–10 KB` each) with embedded keyframes and `@media (prefers-reduced-motion: reduce)`.

### Recommended Slot Mapping
| MockCompass Location | File / Pose | Recommended Size | Dynamic Trigger |
|---|---|---|---|
| **Header Logo / Favicon / PWA Icon** | `option_14_peek_buddy.svg` *(or Option 6 tile)* | `32px–40px` (`180px/512px` PWA) | Always calm (`gentle peek` only on hover) |
| **Home Left Streak Card (`src/components/HomeView.tsx`)** | `option_14_peek_buddy.svg` *(default)* → `option_11_victory_jump.svg` *(streak >= 7)* → `option_13_streak_sprint.svg` *(0 min today late evening)* | `64px–96px` | Based on `calendarInfo.streak` & `summary.todayMinutes` |
| **AI Examiner Grading Loading (`src/components/AiExaminerDrawer.tsx`)** | `option_12_thinker.svg` | `96px–140px` | Shown while Cloudflare Worker evaluates Writing/Speaking |
| **Post-Submit Band Celebration / Review** | `option_11_victory_jump.svg` (`Band >= 7.0`) / `option_15_spin_guide.svg` (`< 7.0` encouragement) | `112px–160px` | Shown in summary header beside speech bubble |
| **Timer Warning (`2:00` left, non-intrusive toast/badge)** | `option_13_streak_sprint.svg` | `40px–56px` | Subtle corner pulse only when user enables hints/badges |
| **Empty States (Notes / Vocab / Progress)** | `option_15_spin_guide.svg` | `120px–160px` | Friendly guide prompt with CTA below |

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

## 5. Recommended Future Poses to Build Next (Options 16+)
- **Option 16 — Band-8/9 Sunglasses Cool**: Option 7 bunny leaning on the compass wearing flat rounded sunshine-gold sunglasses (mirroring Duolingo's milestone cool pose!).
- **Option 17 — Sleeping / Rest Day**: Curled softly beside the resting compass (`needle` vertical calm, tiny floating `Z` pill shapes — zero text noise!).
- **Option 18 — Speaking Mic Coach**: Holding a rounded flat cobalt-and-gold microphone in one paw while pointing the orange needle with the other (for `SpeakingSimulator.tsx`!).
- **Option 19 — Writing Pencil Buddy**: Holding an oversized rounded orange-and-gold pencil beside the compass (`WritingWorkspace.tsx` empty prompt state!).
- **Option 20 — Sad Streak-Lost Rain**: Drooping floppy ear, calm desaturated slate-blue halo (`-50%` saturation!), tiny cobalt teardrop (respecting Duolingo's state-based color-grading rule!).
