# MockCompass Mascot Kit (`maskkot` branch)

Complete brand mascot exploration, researched Duolingo-inspired flat-geometric art system, pixel-measured **Option 7 (`Compass-Surfer`)** master specification, **10 concept renders (`01–10`)**, **23 production-ready animated flat-vector SVGs (`11–33`)** covering every verified MockCompass view & state, machine-readable design tokens, and AI-agent recreation instructions.

> **Branch note**: This kit lives on the dedicated `maskkot` branch and does **not** touch `main` or live GitHub Pages (`deploy-pages.yml` runs only on pushes to `main`). Do not merge until final mascot selections are wired into `src/` and visually verified.

## Quick Start for Future AI Agents

1. **Read [`AGENT_INSTRUCTIONS.md`](./AGENT_INSTRUCTIONS.md)** for exact integration rules, MockCompass slot mapping, contrast/accessibility rules, and copy-paste generation prompts.
2. **Read [`tokens.json`](./tokens.json)** for machine-readable hex/HSL colors, WCAG contrast ratios, cel-shading step math, animation easing tokens, and pose-to-screen mapping.
3. **Read [`manifest.json`](./manifest.json)** to locate every concept JPG, standalone animated SVG, contact sheet, and interactive preview file.
4. **Read [`STYLE_GUIDE.md`](./STYLE_GUIDE.md)** for the complete researched Duolingo art-style & color-grading analysis plus the pixel-measured breakdown of **Option 7 (`Compass-Surfer`)**.
5. **Read [`PROMPTS.md`](./PROMPTS.md)** for verbatim generation prompts used across Options 1–10 and the reusable template for generating Options 16+.

## Master Direction (Selected Favorite: Option 7)

- **Master Concept**: [`concepts/option_07_compass_surfer_MASTER.jpg`](./concepts/option_07_compass_surfer_MASTER.jpg) — white buck-toothed rabbit with one tall upright ear and one floppy bent ear, Royal Cobalt scarf (`#2067D9`), surfing a tilted 2.5D Lagoon Teal pocket compass (`#01A59A` / `#006C66`) with a Vermilion-Orange ticking North needle (`#FE5722`) inside a Sky-Cyan halo (`#57C4FC`).
- **Production Vector Poses (Option 7 Family — 23 Standalone SVGs)**:
  - **Core Brand & Motion (`11–15`)**: `option_11_victory_jump.svg`, `option_12_thinker.svg`, `option_13_streak_sprint.svg`, `option_14_peek_buddy.svg`, `option_15_spin_guide.svg` ([preview](./vectors/option7_poses_11_15.html) · [sheet](./vectors/option7_poses_11_15_sheet.jpg))
  - **4 Core Skills & Signature Tools (`16–25`)**: `option_16_listening.svg`, `option_17_reading.svg`, `option_18_writing.svg`, `option_19_speaking.svg`, `option_20_typing_test.svg`, `option_21_band_calc.svg`, `option_22_vocab_sm2.svg`, `option_23_study_notes.svg`, `option_24_progress.svg`, `option_25_copy_guard.svg` ([preview](./vectors/option7_mockcompass_10pack.html) · [light](./vectors/mockcompass_10pack_light.jpg) · [dark](./vectors/mockcompass_10pack_dark.jpg))
  - **Missing-State Gap Fillers (`26–33`)**: `option_26_ai_verified.svg`, `option_27_offline_retry.svg`, `option_28_mic_fallback.svg`, `option_29_exam_lock.svg`, `option_30_series_library.svg`, `option_31_dev_lab.svg`, `option_32_streak_lost.svg`, `option_33_key_reveal.svg` ([preview](./vectors/option7_gaps_26_33.html) · [light](./vectors/mockcompass_gaps_26_33_light.jpg) · [dark](./vectors/mockcompass_gaps_26_33_dark.jpg))

## Folder Map

```text
mascot-kit/
├── README.md                          # Entry point & index
├── STYLE_GUIDE.md                     # Duolingo art/color research + Option 7 measured teardown
├── AGENT_INSTRUCTIONS.md              # Rules for coding, SVG, and image-gen AI agents
├── PROMPTS.md                         # Verbatim prompts (Options 1–10) + template for 16+
├── tokens.json                        # Machine-readable palette, HSL, contrast, motion & slots
├── manifest.json                      # Machine-readable index of every file & asset
├── concepts/                          # 10 generated concept renders (1024×1024 JPG)
│   ├── option_01_needle_hanger.jpg
│   ├── option_02_emerald_compass_holder.jpg
│   ├── option_03_peeking_medallion.jpg
│   ├── option_04_compass_percher.jpg
│   ├── option_05_compass_belly_hybrid.jpg
│   ├── option_06_app_icon_tile.jpg
│   ├── option_07_compass_surfer_MASTER.jpg
│   ├── option_08_portal_peekaboo.jpg
│   ├── option_09_compass_glasses.jpg
│   └── option_10_compass_staff.jpg
└── vectors/
    ├── option7_poses_11_15.html         # Live preview: core poses 11–15
    ├── option7_poses_11_15_sheet.jpg    # Verified Light + Dark sheet (11–15)
    ├── option7_mockcompass_10pack.html  # Live preview: skills & tools 16–25
    ├── mockcompass_10pack_light.jpg     # Verified Light sheet (16–25)
    ├── mockcompass_10pack_dark.jpg      # Verified Dark sheet (16–25)
    ├── option7_gaps_26_33.html          # Live preview: gap-filler states 26–33
    ├── mockcompass_gaps_26_33_light.jpg # Verified Light sheet (26–33)
    ├── mockcompass_gaps_26_33_dark.jpg  # Verified Dark sheet (26–33)
    └── svg/                             # 23 self-contained animated SVGs (240×240)
        ├── option_11_victory_jump.svg
        ├── option_12_thinker.svg
        ├── option_13_streak_sprint.svg
        ├── option_14_peek_buddy.svg
        ├── option_15_spin_guide.svg
        ├── option_16_listening.svg
        ├── option_17_reading.svg
        ├── option_18_writing.svg
        ├── option_19_speaking.svg
        ├── option_20_typing_test.svg
        ├── option_21_band_calc.svg
        ├── option_22_vocab_sm2.svg
        ├── option_23_study_notes.svg
        ├── option_24_progress.svg
        ├── option_25_copy_guard.svg
        ├── option_26_ai_verified.svg
        ├── option_27_offline_retry.svg
        ├── option_28_mic_fallback.svg
        ├── option_29_exam_lock.svg
        ├── option_30_series_library.svg
        ├── option_31_dev_lab.svg
        ├── option_32_streak_lost.svg
        └── option_33_key_reveal.svg
```

## Public Repo Hygiene Note

The two third-party inspiration images used privately during brainstorming carried Dreamstime stock watermarks and were **intentionally excluded** from this public repository. Only their non-copyrightable high-level character traits (tall upright ear + one floppy bent ear, wide puffed cheeks, rounded pink nose, two oversized rounded front buck teeth, goofy slightly asymmetric eyes) are described in `STYLE_GUIDE.md` and `PROMPTS.md`. All files in `concepts/` and `vectors/` are original MockCompass assets generated/authored for this project.
