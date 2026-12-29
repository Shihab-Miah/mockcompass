/**
 * Extensible color palette registry for MockCompass.
 *
 * Testing phase: ONLY the default 'citrus-ocean' (Classic Citrus + Ocean Blue)
 * palette is enabled right now. To unlock additional palettes from Settings later,
 * append entries here and add matching `:root[data-palette="<id>"]` token overrides
 * in `src/styles/index.css`.
 */
export type PaletteId = 'citrus-ocean';

export interface PaletteDefinition {
  id: PaletteId;
  name: string;
  description: string;
  swatches: [string, string, string, string];
}

export const DEFAULT_PALETTE_ID: PaletteId = 'citrus-ocean';

export const PALETTES: PaletteDefinition[] = [
  {
    id: 'citrus-ocean',
    name: 'Classic Citrus + Ocean',
    description: 'Warm peach-cream canvas, joyful citrus CTA & ocean blue pop.',
    swatches: ['#FFF9F3', '#C84B0E', '#F2B705', '#1C64D6'],
  },
];
