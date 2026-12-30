# MockCompass Mascot Style Guide & Art-Direction Analysis

This document preserves all design research conducted before and during creation of the MockCompass white-rabbit mascot family — including the Duolingo flat-geometric style analysis, verified HSL color-grading math, WCAG contrast checks against MockCompass's real surfaces, and the pixel-measured teardown of **Option 7 (`Compass-Surfer`)**.

---

## 1. Core Trait Brief (Our Rabbit Identity)

- **Subject**: Pure white energetic cartoon rabbit mascot tied unmistakably to the **MockCompass** brand name via a chunky flat-vector explorer compass.
- **Signature Features**:
  - One **tall upright rounded ear** + one **playfully flopped/bent rounded ear** (strong asymmetric silhouette).
  - Wide **puffed peanut-cloud cheeks** + cute wide **coral-pink rounded nose**.
  - **Two prominent adorable slightly oversized rounded white front buck teeth** inside a rounded smiling/laughing/gasping mouth.
  - **Big touching/overlapping geometric pill eyes** with slightly asymmetric sizing and off-center pupils (never a dead-center stare).
- **Zero-Stock-Clipart Rule**: Strip out zigzag fur spikes, whiskers, thin black comic ink outlines, airbrushed glossy noses, and watermarked stock tropes.

---

## 2. Researched Duolingo Illustration & Mascot System

### 2.1 Shape Language & Anatomy
| Pillar | Rule |
|---|---|
| **3 Primitives** | Build exclusively from **circles, rounded rectangles/pills, and rounded triangles** (plus halves/quarters). |
| **Zero Pointy Edges** | Every tip, ear edge, needle point, tooth corner, and icon stroke must be generously rounded. |
| **~15-Shape Sweet Spot** | `~6` shapes = too abstract; **`~15` shapes = sweet spot**; `~30` = too cluttered at small UI sizes. Head & body = `1–2` base shapes each. |
| **Flat Color Blocking** | Solid flat fills only — **no sketchy ink outlines, no fur zigzags, no airbrush/3D glossy gradients**. |
| **Flat Perspective** | Single head-on line of sight; **ground shadows are always flat horizontal pills**, never 3D perspective ovals. |
| **Rhythm & Asymmetry** | Vary shape sizes and weights (big vs small); tilt heads/ears slightly so poses feel alive, never stiff. |
| **Limb & Hand Economy** | Arm sockets tuck cleanly behind torso; hands are simple rounded pills/circles (max **4 fingers**). |
| **5 Geometric Eye Types** | Round, pill, almond, glasses, or linear (dot eyes only at tiny sizes). Eyes may touch/overlap; pupils **never** sit dead-center vertically; eyelids/brows may break frame for extreme emotion. |
| **Minimal Teeth** | Teeth stay minimal & blocky — two smooth rounded rectangles fit naturally without jagged linework. |

### 2.2 Verified Duolingo Color-Grading Math (HSL)
Measured from real Duolingo tokens:

| Token | Hex | Hue | Sat | Light | Shift / Role |
|---|---|---|---|---|---|
| Mask Green *(highlight)* | `#89E219` | `86.6°` | `80.1%` | `49.2%` | **`+8.8% L`, `-7.9°` warmer** than base |
| Feather Green *(base)* | `#58CC02` | `94.5°` | `98.1%` | `40.4%` | Core hero anchor |
| Deep Green *(shadow)* | `#58A700` | `88.4°` | `100.0%` | `32.7%` | **`-7.6% L`** flat lip/shadow |
| Macaw Blue *(base)* | `#1CB0F6` | `199.3°` | `92.4%` | `53.7%` | Info, links, Streak Freeze |
| Whale Blue *(shadow)* | `#1899D6` | `199.3°` | `79.8%` | `46.7%` | **`-7.1% L`** same-hue lip/shadow |
| Bee Yellow | `#FFC800` | `47.1°` | `100.0%` | `50.0%` | Rewards, sparkles, milestones |
| Fox Orange | `#FF9600` | `35.3°` | `100.0%` | `50.0%` | Streak flame, energy |
| Cardinal Red | `#FF4B4B` | `0.0°` | `100.0%` | `64.7%` | Errors, hearts, perfect streak |
| Beetle Purple | `#CE82FF` | `276.5°` | `100.0%` | `75.5%` | Gems, AI/Max sparkle tier |
| Light Neutrals (`S=0%`) | `#4B4B4B` / `#777777` / `#AFAFAF` / `#E5E5E5` / `#F7F7F7` | `0°` | `0%` | `29%–97%` | Quiet zero-sat surfaces prevent casino clash |
| Dark Slate UI (`H≈199°`) | `#131F24` / `#1F2E35` / `#37464F` | `198°–203°` | `18%–31%` | `11%–26%` | Never pure `#000000`; hue-tied to Macaw Blue |

**Why it feels energetic without looking like a casino:**
- **60 / 30 / 10 discipline**: ~60% one hero color (or halo/compass anchor), ~30% neutral white/cream, ~10% one warm spark accent (vermilion needle / sunshine gold).
- **High saturation (`80%–100%`), mid-high lightness (`L ≈ 40%–54%`)** for main anchors — lighter brights reserved only for small accents.
- **No muddy black shadows (`rgba(0,0,0,0.25)`)**: Every flat cel-shadow steps **`~7%–9%` lightness** within the same hue (or cool hue for white fur!).
- **Tactile UI framing**: Chunky `2–3px` borders + hard solid `4px` bottom lip shadows (no blurry drop shadows).

### 2.3 Screen Placement & Rive-Style Motion Architecture
| Slot | Duolingo Rule | MockCompass Equivalent |
|---|---|---|
| App Icon / Favicon (`32px–40px`) | `~80–85%` tight head/badge crop inside colored tile | Option 14 (`peek_buddy.svg`) or Option 6 rounded-square tile |
| Inline Prompt + Speech Bubble | Mascot left, high-contrast white bubble right (Z-pattern) | Coach tips beside Band feedback (no text baked into SVG!) |
| Home / Streak Widget | Breaks card border upward (`z-index`), mood tracks streak | Left Streak Card in `HomeView.tsx` (`64px–120px`) |
| Streak Celebration | Upper-center `25–35%` hierarchy, staggered spring overshoot | Option 11 (`victory_jump.svg`) for 7-day / Band `7.0+` |
| Loading / Sync | Replaces sterile spinner with looping animated mascot | Option 12 (`thinker.svg`) during Cloudflare Worker AI grading |
| Timer Warning / Reminder | Urgent high-emotion pose + sweat drop / speed dashes | Option 13 (`streak_sprint.svg`) at `2:00` remaining or streak risk |
| Active Focus Exam Room | **Hidden or completely still** | Keep Listening/Reading/Writing exam rooms calm & distraction-free |

**Motion principles (CSS / Rive)**:
- **Never linear** for organic body/ear/scarf motion. Use `cubic-bezier(0.34, 1.56, 0.64, 1)` (overshoot), `(0.16, 1, 0.3, 1)` (enter), `(0.65, 0, 0.35, 1)` (move).
- **Modular follow-through**: Compass moves first → body lags `~80ms` → upright/floppy ears lag `~60–90ms` → scarf trails `~120ms`.
- **Honor `prefers-reduced-motion: reduce`** on every animation class.

---

## 3. Master Specification: Option 7 (`Compass-Surfer`)

Master file: [`concepts/option_07_compass_surfer_MASTER.jpg`](./concepts/option_07_compass_surfer_MASTER.jpg) (`1024×1024`).

### 3.1 Pixel-Measured Palette (Verified Directly from Option 7 JPG)
Notice the harmonic alignment: the white rabbit's cool shadow **`#DCE7F9` (`H=217.2°`)** matches both the **Royal Cobalt scarf `#2067D9` (`H=217.0°`)** AND **MockCompass's real Ocean Blue token `--mc-pop: #1C64D6` (`H=216.8°`)**.

| Role | Color | Hex | HSL | Notes |
|---|---|---|---|---|
| Stage Halo | Sky Cyan | `#57C4FC` | `200° · 97% · 67%` | Optional crisp alternative for Light Mode: Macaw `#1CB0F6` |
| Fur Base | Pure White | `#FFFFFF` | `0° · 0% · 100%` | Body, head, eye orbs, compass dial |
| Fur Shadow | Cool Ice Blue | `#DCE7F9` | `217° · 71% · 92%` | **`-8.0% L`**; atmospheric layer-separation shadow (no outlines!) |
| Scarf Base | Royal Cobalt | `#2067D9` | `217° · 74% · 49%` | Hides neck seam & conveys wind direction |
| Scarf Shadow | Deep Cobalt | `#1857B6` | `216° · 77% · 40%` | **`-8.4% L`** back ribbon/fold |
| Ear Lining / Nose / Tongue | Pink Cluster | `#FF94A6` / `#FF8FA1` / `#FE8D9F` | `350° · 99% · 78%` | All 3 lock onto one exact pink hue |
| Mouth Cavity | Berry Maroon | `#B24C61` | `348° · 40% · 50%` | Soft warm dark cavity (**never black**) |
| Pupils & Brows | Indigo Navy | `#1F2A48` | `224° · 40% · 20%` | Deep soft ink (**never `#000000`**) |
| Compass Top Bezel | Lagoon Teal | `#01A59A` | `176° · 99% · 33%` | Main 2.5D top rim |
| Compass Inner Bevel | Mid Teal | `#028887` | `180° · 97% · 27%` | **`-5.4% L`** flat inner ring |
| Compass Underside Wall | Deep Teal | `#006C66` | `177° · 100% · 21%` | **`-11.3% L`** hard-edged 2.5D extrusion wall |
| Dial Ticks | Pine Teal | `#0B5D59` | `177° · 79% · 20%` | 4 rounded cardinal pill ticks |
| North Needle | Tangerine-Vermilion | `#FE5722` | `15° · 99% · 57%` | Energetic opposite-temperature spark |
| Crown Ring | Sunshine Gold | `#F0B60A` / `#E1A006` | `45° · 92% · 49%` | Ring highlight + stem/back shadow (`-3.7% L`) |
| Speed Dashes / Sparks | Bee Yellow | `#FEC506` | `46° · 99% · 51%` | Floating motion-rhythm accents |
| Ground Shadow (Light) | Warm Cream Taupe | `#E4DCD1` | `35° · 26% · 86%` | Tinted to MockCompass `#FFF9F3` canvas (**never grey**) |

### 3.2 Measured WCAG Contrast Ratios vs MockCompass Surfaces
MockCompass Light canvas = `#FFF9F3` (`H=30°`), Card = `#FFFFFF`, Dark card = `#221B15` (`H=28°`).

| Pair | Ratio | Status |
|---|---|---|
| `#1F2A48` (pupils) vs `#FFFFFF` (eyes) | **`14.16:1`** | Pass — razor-sharp eyes |
| `#FFFFFF` (teeth) vs `#B24C61` (mouth) | **`5.12:1`** | Pass — clear buck teeth |
| `#2067D9` (scarf) vs `#FFFFFF` (fur) | **`5.25:1`** | Pass — strong neck anchor |
| `#57C4FC` (halo) vs `#221B15` (Dark card) | **`8.67:1`** | Pass — pops hard in Dark Mode |
| `#01A59A` (teal rim) vs `#221B15` (Dark card) | **`5.54:1`** | Pass |
| `#FE5722` (needle) vs `#FFFFFF` (dial) | **`3.18:1`** | Pass (AA graphics `3:1+`) |
| `#01A59A` (teal rim) vs `#FFF9F3` (Light BG) | **`2.93:1`** | Slight soft edge — solid at `64px+` |
| `#FFFFFF` (rabbit) vs `#57C4FC` (halo) | **`1.96:1`** | Soft pastel at small sizes; consider `#1CB0F6` Macaw halo for extra Light Mode snap |
| `#FFFFFF` (rabbit) vs `#FFF9F3` (Light BG) | **`1.04:1`** | **Never** place white rabbit unbacked on cream/white Light Mode surfaces! |
| `#006C66` (teal wall) vs `#221B15` (Dark card) | **`2.70:1`** | Supported by brighter `#01A59A` top bezel directly above |

### 3.3 Exact Proportions, Depth Stack & Line of Action
- **3-Layer Depth Stack**:
  1. **Background**: Flat sky-cyan halo (`~72%` canvas width). Rabbit ears break **above** the circle; compass breaks **below** the circle (**double-pole break** creates depth on a 2D flat plane).
  2. **Midground**: 2.5D tilted disc compass (`~46%` width, extruded teal wall + gold side hanging ring + white dial + 4 `#0B5D59` ticks + `#FE5722` needle).
  3. **Foreground**: Chubby white rabbit (`head ≈ 1.1× torso width`, `ears ≈ 1.0× head height`, zero neck — cobalt scarf hides the head-body joint!), atmospheric `#DCE7F9` shadow on far arm/leg/cheek crease.
- **Unified Line of Action**: Lean, bent knee, gaze, and orange needle all aim **`~+25°` up-right** (progress toward Band 9!), while scarf tails, yellow dashes, and upright ear trail slightly back for wind/motion.

### 3.4 All 10 Concept Renders — Quick Evaluation
| # | File | Strength | Note / Watch-out |
|---|---|---|---|
| 1 | `option_01_needle_hanger.jpg` | Best comedy motion gag (hangs off ticking needle) & white-on-navy contrast | Rabbit small at `32px`; best at `80px+` |
| 2 | `option_02_emerald_compass_holder.jpg` | Best full-body emerald dopamine pop | White ears soft on cream without backing circle |
| 3 | `option_03_peeking_medallion.jpg` | Strongest `32px` medallion app-icon contrast | Remove/layer yellow South tick behind chest in SVG |
| 4 | `option_04_compass_percher.jpg` | Playful tilted teal compass balance | Needs backing circle in Light Mode; shorten needle tips |
| 5 | `option_05_compass_belly_hybrid.jpg` | Cleanest unified single-IP character (~15 shapes) | Needs backing circle for white ears on cream |
| 6 | `option_06_app_icon_tile.jpg` | Best standalone rounded-square PWA/App Icon (`4px` navy lip) | Head-only crop — pair with full-body hero |
| **7** | **`option_07_compass_surfer_MASTER.jpg`** | **#1 Selected Master Style** — joyful action pose, sky halo, scarf, 2.5D teal compass | Pair with Option 14 SVG for tiny `32px` slots |
| 8 | `option_08_portal_peekaboo.jpg` | Great side-peek waving gag for card edges | Arched portal looks door-like standalone |
| 9 | `option_09_compass_glasses.jpg` | Clever compass-bezel glasses + bowtie scholar | Move red arrow from diagonal right to `12 o'clock` straight up (avoid `♂` resemblance) |
| 10 | `option_10_compass_staff.jpg` | Heroic Band-9 cape + compass staff | Fill golden staff ring with cream dial + 4 ticks in SVG |
