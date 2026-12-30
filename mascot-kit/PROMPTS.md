# Mascot Generation Prompts & Reusable Templates

Exact creative briefs used to produce **Options 1–10** (via Nano Banana / `gemini-nano-banana-3`), plus the **copy-paste master template** for generating **Options 16+** locked to **Option 7 (`Compass-Surfer`)**.

> **Rate-limit tip**: Send **1 generation request at a time** (concurrent bursts triggered HTTP `503` capacity errors). Always inspect every generated output visually for exact limb count (`2 arms, 2 feet`), ear count (`2`), crisp rounded buck teeth (`2`), and zero stray artifacts.

---

## Reusable Master Prompt Template (Options 16+ Locked to Option 7)

Attach `mascot-kit/concepts/option_07_compass_surfer_MASTER.jpg` as the primary reference image, then fill `[BRACKETS]`:

```text
Generate a single clean, high-resolution, square (1:1) 2D flat-vector mascot illustration.

PRIMARY MASTER CHARACTER & ART-STYLE REFERENCE (match this EXACT rabbit design, face, ear shape, cobalt scarf, 2.5D Lagoon Teal compass style, lighting, and flat-vector palette 100% — treat this as a new pose from the exact same official mascot sheet):
- Attach: mascot-kit/concepts/option_07_compass_surfer_MASTER.jpg

CONCEPT — Option [NN]: "[TITLE]" ([USE CASE])
EXACT SAME pure-white geometric rabbit (#FFFFFF base, cool ice-blue #DCE7F9 flat cel-shadow plane), EXACT SAME tall swept upright ear + sharply bent floppy left ear with pink interiors (#FF94A6), EXACT SAME wide peanut-cloud cheeks, wide coral-pink nose (#FF8FA1), touching/overlapping white pill eyes inside a soft #DCE7F9 eye-mask (NO grey outlines!), deep indigo-navy pupils (#1F2A48) with white circular catchlights, soft berry-maroon mouth (#B24C61) with curved pink tongue (#FE8D9F) and TWO prominent adorable rounded white front buck teeth, wearing the EXACT SAME Royal Cobalt scarf (#2067D9 / #1857B6 shadow).

NEW POSE & ACTION:
- Body pose: [DESCRIBE EXACT STANCE, TILT, ARMS, LEGS, AND SCALES]
- Face / mood: [EXPRESSION, GAZE DIRECTION, MOUTH: laugh/smirk/gasp/wink/sad]
- Compass interaction: [SURFING / HUGGING / HOLDING / SPINNING / PERCHED / PEEKING] using the tilted 2.5D Lagoon Teal compass (#01A59A bezel, #028887/#006C66 deep underside wall, #FFFFFF dial, 4 #0B5D59 ticks, #FE5722 orange needle pointing [DIRECTION], #F0B60A/#E1A006 gold hanging ring).
- Framing & backdrop: Centered solid Sky-Cyan circle (#57C4FC) on clean warm-cream outer canvas (#FDF8F2). Ears/compass may break slightly outside the circle for flat 2D depth. Flat horizontal warm ground pill shadow (#E4DCD1) directly beneath the base. Optional floating accents: [1–3 TINY #FEC506 BEE YELLOW DASHES / SPARKS].

STRICT STYLE LOCK (identical to Option 7):
- Pure flat 2D solid color blocks ONLY (~15–20 rounded geometric shapes).
- ZERO black comic outlines, ZERO thin grey eye-stroke rings, ZERO zigzag fur spikes, ZERO whiskers, ZERO gradients, ZERO 3D glossy airbrush rendering, ZERO text/letters/numbers/watermarks, NO owl.
- EXACT 2 arms, 2 feet (no extra limbs!), and 2 clean ears.
- Exact hex palette: #FDF8F2, #57C4FC, #FFFFFF, #DCE7F9, #2067D9, #1857B6, #FF94A6, #FF8FA1, #FE8D9F, #B24C61, #1F2A48, #01A59A, #028887, #006C66, #0B5D59, #FE5722, #F0B60A, #E1A006, #FEC506, #E4DCD1.
```

---

## Archive of Concept Briefs (Options 1–10)

### Batch 1 — Structural Exploration (Options 1–5)
- **Option 1 (`option_01_needle_hanger.jpg`)**: Head-on royal cobalt (`#1C64D6`) & deep navy (`#102C66`) pocket compass with gold top ring (`#F5B705`), minimal white ticks, diagonal vermilion/sky-blue needle (`#FF5722` / `#90CAF9`). Pure white buck-toothed rabbit hangs playfully by both paws off the red-orange needle kicking both feet mid-air. *(Cleaned in v2 pass to remove an extra arm, smooth cheek fur tufts, and flatten the horizontal pill shadow.)*
- **Option 2 (`option_02_emerald_compass_holder.jpg`)**: Chunky pure white rabbit wearing a vibrant emerald-green neckerchief (`#00B86B` / `#067A4B`) holding a matching emerald-rimmed cream-dial compass (`#FFFDF7`) with coral-orange North needle (`#FF5A26`) pointing up-right.
- **Option 3 (`option_03_peeking_medallion.jpg`)**: Iconic electric cobalt (`#1D5EFF`) & deep navy (`#13317A`) compass medallion with marigold-gold crown ring & cardinal ticks (`#FFB800`) and vermilion North needle (`#FF4B2B`). White rabbit peeks over the bottom curve with both paws on the rim and ears breaking above the circle.
- **Option 4 (`option_04_compass_percher.jpg`)**: Homage to energetic top-balancing pose (swapping carrot cliché for a giant tilted Lagoon Teal compass `#00A69C` / `#006B68`, gold crown ring `#F5B705`, cream dial `#FFFDF6`, tangerine needle `#FF6D1F`). White rabbit balances joyfully right on top of the rim.
- **Option 5 (`option_05_compass_belly_hybrid.jpg`)**: Unified logo-character — plump white rabbit with chest-mounted sky-cyan compass (`#1CB0F6`) on deep indigo-navy straps (`#232E7A`), vermilion ticking needle (`#FF4E2A`), and vermilion North-arrow chevron tip on its tall upright ear. *(v2 tightened the flat horizontal pill shadow.)*

### Batch 2 — Upgraded with HSL Grading & Contrast Anchors (Options 6–10)
- **Option 6 (`option_06_app_icon_tile.jpg`)**: Duolingo-style rounded-square app icon tile (`~24%` corner radius) in Cobalt Blue (`#1D5EFF`) with hard `4px` Royal Navy bottom lip (`#13317A`), lighter flat inner compass ring (`#3B7BFF`), marigold cardinal ticks (`#F2B705`), vermilion North pointer crest (`#FF4B2B`), and `~80%` head-only white rabbit crop (`#DCE7FA` ice-blue cel-shadow).
- **Option 7 (`option_07_compass_surfer_MASTER.jpg`)**: **SELECTED MASTER** — dynamic diagonal surfing rabbit wearing a trailing Royal Cobalt scarf (`#2067D9` / `#1857B6`) balancing across a tilted 2.5D Lagoon Teal compass (`#01A59A` / `#006C66`) with gold ring (`#F0B60A`), tangerine needle (`#FE5722`), 2 Bee Yellow dashes (`#FEC506`), and solid Sky-Cyan halo (`#57C4FC`) on warm cream (`#FDF8F2`).
- **Option 8 (`option_08_portal_peekaboo.jpg`)**: Tall stadium-pill emerald compass portal (`#00B86B` / `#059A5A` / `#067A4B`) with gold top ring and tilted vermilion North arrow above; white rabbit peeks from right side gripping edge and waving right (built for Streak Card Z-pattern speech bubbles).
- **Option 9 (`option_09_compass_glasses.jpg`)**: Cobalt circular medallion (`#1D5EFF` / `#13317A`) with navy bowtie scholar rabbit wearing Sunshine Gold (`#F2B705` / `#D19400`) rounded compass-bezel glasses (4 ticks per lens) + vermilion North arrow. *(Recommended tweak if used: rotate red arrow to `12 o'clock` straight up.)*
- **Option 10 (`option_10_compass_staff.jpg`)**: Cobalt circular stage (`#1D5EFF`), full-body rabbit wearing Royal Navy explorer cape (`#13317A`) with vermilion clasp (`#FF4B2B`), raising a gold-and-vermilion compass-arrow staff with 2 Bee Yellow sparkles (`#FFC800`). *(Recommended tweak if used: fill gold ring with cream dial + 4 ticks.)*

### Batch 3 — Pure Flat-Vector SVG Poses (Options 11–15)
Authored directly in clean geometric SVG inside [`vectors/option7_poses_11_15.html`](./vectors/option7_poses_11_15.html) and exported to `vectors/svg/option_11..15.svg` using Option 7's exact measured palette & modular CSS animation rig (after Nano Banana returned `HTTP 429 RESOURCE_EXHAUSTED`).
