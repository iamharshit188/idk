import { CUSTOM_PALETTE, PALETTES, randomPalette, type Palette } from '@/engine/config/palettes';
import type { Settings } from '@/engine/config/settings';
export function resolvePalette(s: Pick<Settings, 'palette' | 'custom' | 'randomSeed'>): Palette {
  if (s.palette < PALETTES.length) return PALETTES[s.palette] || PALETTES[0];
  if (s.palette === CUSTOM_PALETTE) return { n: 'Custom', ...s.custom };
  return randomPalette(s.randomSeed);
}
