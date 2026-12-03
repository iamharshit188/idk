import { PALETTES } from '@/engine/config/palettes';
import type { AmbienceId, AmbientId, BgId, BloomId, CritterId, FontId, InstrumentId, LeafId, ScaleId, Settings, StemId, TypeId } from '@/engine/config/settings';

export interface Theme {
  id: string; label: string; desc: string; group: string;
  bloom: BloomId; palette: string; stem: StemId; leaf: LeafId; font: FontId; typeStyle: TypeId; bg: BgId; ambient: AmbientId; critters: CritterId;
  instrument: InstrumentId; scale: ScaleId; ambience: AmbienceId;
  extra?: Partial<Pick<Settings, 'wind' | 'boil' | 'density' | 'bloomSize' | 'leafSize' | 'weight'>>;
}
export const THEME_GROUPS = [
  { id: 'flowers', label: 'Flowers' }, { id: 'forest', label: 'Forest' }, { id: 'winter', label: 'Winter' }, { id: 'ocean', label: 'Ocean' },
  { id: 'cosmos', label: 'Cosmos' }, { id: 'sweet', label: 'Sweet' }, { id: 'retro', label: 'Retro' }
] as const;

type T = [string, string, string, string, BloomId, string, StemId, LeafId, FontId, TypeId, BgId, AmbientId, CritterId, InstrumentId, ScaleId, AmbienceId, Theme['extra']?];
const rows: T[] = [
  // id, label, group, desc, bloom, palette, stem, leaf, font, lettering, bg, weather, visitors, instrument, scale, ambience
  ['rose-garden', 'Rose garden', 'flowers', 'Classic red roses on black', 'rose', 'Rose noir', 'vine', 'lance', 'serif', 'solid', 'flat', 'petals', 'butterfly', 'keys', 'major', 'birds'],
  ['cherry-blossom', 'Cherry blossom', 'flowers', 'Sakura drifting down', 'cherry', 'Sakura', 'vine', 'round', 'serif', 'solid', 'sunrise', 'petals', 'butterfly', 'music', 'hirajoshi', 'breeze'],
  ['meadow', 'Wildflower meadow', 'flowers', 'A bit of everything, in sun', 'mixed', 'Meadow', 'vine', 'lance', 'serif', 'solid', 'sunrise', 'none', 'bee', 'marimba', 'major', 'birds'],
  ['sunflower-field', 'Sunflower field', 'flowers', 'Heavy type, big heads', 'sunflower', 'Sunflower', 'brush', 'heart', 'heavy', 'shadow', 'flat', 'none', 'bee', 'marimba', 'major', 'birds', { bloomSize: 1.25 }],
  ['lotus-pond', 'Lotus pond', 'flowers', 'Still water at night', 'lotus', 'Lagoon', 'vine', 'round', 'serif', 'solid', 'waves', 'fireflies', 'butterfly', 'bells', 'whole', 'night'],
  ['spring-tulips', 'Spring tulips', 'flowers', 'Tulips, cherry and daisies', 'mix-spring', 'Blush', 'ribbon', 'lance', 'script', 'solid', 'gradient', 'petals', 'butterfly', 'harp', 'penta', 'birds'],
  ['lavender-fields', 'Lavender fields', 'flowers', 'Purple rows, slow bees', 'lavender', 'Lavender field', 'vine', 'lance', 'serif', 'solid', 'sunrise', 'none', 'bee', 'pad', 'dorian', 'breeze', { bloomSize: 1.2 }],
  ['poppy-field', 'Poppy field', 'flowers', 'Red on cream', 'poppy', 'Poppy field', 'vine', 'lance', 'serif', 'solid', 'paper', 'petals', 'ladybug', 'keys', 'major', 'off'],
  ['dandelion-wish', 'Dandelion wish', 'flowers', 'Make a wish at dusk', 'dandelion', 'Dusk', 'wire', 'lance', 'script', 'solid', 'stars', 'fireflies', 'butterfly', 'bells', 'penta', 'night'],
  ['hibiscus-tropics', 'Tropical hibiscus', 'flowers', 'Warm, loud, heavy', 'hibiscus', 'Coral reef', 'vine', 'fern', 'heavy', 'solid', 'sunrise', 'none', 'butterfly', 'marimba', 'major', 'sea'],
  ['aster-dusk', 'Aster dusk', 'flowers', 'Stars and fireflies', 'aster', 'Dusk', 'vine', 'lance', 'serif', 'solid', 'gradient', 'fireflies', 'butterfly', 'music', 'minor', 'night'],
  ['daisy-chain', 'Daisy chain', 'flowers', 'Notebook paper', 'daisy', 'Paper', 'ribbon', 'round', 'sans', 'solid', 'paper', 'none', 'ladybug', 'keys', 'major', 'birds'],
  ['peony-evening', 'Peony evening', 'flowers', 'Soft pink in the dark', 'rose', 'Peony', 'brush', 'heart', 'serif', 'solid', 'bokeh', 'petals', 'butterfly', 'harp', 'major', 'drone'],
  ['autumn-maple', 'Autumn maple', 'forest', 'Falling leaves', 'maple', 'Autumn', 'vine', 'round', 'serif', 'solid', 'gradient', 'leaves', 'ladybug', 'marimba', 'minor', 'breeze'],
  ['mushroom-grove', 'Mushroom grove', 'forest', 'Toadstools and glow', 'mushroom', 'Toadstool', 'vine', 'fern', 'serif', 'solid', 'bokeh', 'fireflies', 'ladybug', 'drops', 'penta', 'night'],
  ['harvest', 'Harvest', 'forest', 'Berries, warm paper', 'berry', 'Harvest', 'brush', 'round', 'serif', 'solid', 'paper', 'leaves', 'ladybug', 'harp', 'dorian', 'breeze'],
  ['pine-forest', 'Pine forest', 'forest', 'Needles and quiet', 'mix-forest', 'Moss', 'wire', 'pine', 'mono', 'solid', 'gradient', 'fireflies', 'ladybug', 'pad', 'dorian', 'night'],
  ['first-snow', 'First snow', 'winter', 'Frost lettering', 'snowflake', 'Frost', 'wire', 'pine', 'sans', 'outline', 'sunrise', 'snow', 'ladybug', 'bells', 'whole', 'breeze'],
  ['winter-night', 'Winter night', 'winter', 'Stars over snow', 'mix-winter', 'Winter night', 'wire', 'pine', 'script', 'solid', 'stars', 'snow', 'ladybug', 'music', 'hirajoshi', 'drone'],
  ['coral-reef', 'Coral reef', 'ocean', 'Fish and bubbles', 'mix-sea', 'Reef', 'vine', 'kelp', 'serif', 'solid', 'waves', 'bubbles', 'fish', 'drops', 'penta', 'sea'],
  ['deep-sea', 'Deep sea', 'ocean', 'Glowing jellyfish', 'jellyfish', 'Abyss', 'vine', 'kelp', 'serif', 'solid', 'gradient', 'bubbles', 'fish', 'pad', 'whole', 'sea', { bloomSize: 1.2 }],
  ['seashore', 'Seashore', 'ocean', 'Shells at sunrise', 'shell', 'Peach fuzz', 'ribbon', 'kelp', 'serif', 'solid', 'sunrise', 'bubbles', 'fish', 'harp', 'major', 'sea'],
  ['starfield', 'Starfield', 'cosmos', 'Twinkling, endless', 'star', 'Cosmos', 'wire', 'lance', 'sans', 'solid', 'stars', 'fireflies', 'butterfly', 'bells', 'whole', 'drone'],
  ['nebula', 'Nebula', 'cosmos', 'Planets, stars, crystal', 'mix-cosmos', 'Nebula', 'brush', 'lance', 'heavy', 'duo', 'bokeh', 'embers', 'butterfly', 'pad', 'dorian', 'drone'],
  ['crystal-cave', 'Crystal cave', 'cosmos', 'Neon gems on a grid', 'crystal', 'Neon', 'wire', 'lance', 'mono', 'outline', 'grid', 'fireflies', 'butterfly', 'bells', 'hirajoshi', 'drone'],
  ['candy-land', 'Candy land', 'sweet', 'Hearts, lollipops, confetti', 'mix-sweet', 'Candy', 'ribbon', 'round', 'heavy', 'shadow', 'dots', 'confetti', 'butterfly', 'music', 'major', 'off'],
  ['valentine', 'Valentine', 'sweet', 'Hearts and script', 'heart', 'Blush', 'vine', 'heart', 'script', 'solid', 'gradient', 'petals', 'butterfly', 'harp', 'major', 'breeze'],
  ['cotton-sky', 'Cotton sky', 'sweet', 'Lollipops and bubbles', 'lollipop', 'Cotton', 'ribbon', 'round', 'sans', 'solid', 'bokeh', 'bubbles', 'butterfly', 'marimba', 'major', 'birds'],
  ['retro-print', 'Retro print', 'retro', 'Two-colour poster', 'mixed', 'Retro print', 'brush', 'round', 'heavy', 'duo', 'grain', 'none', 'butterfly', 'marimba', 'major', 'off', { wind: 0.1 }],
  ['neon-night', 'Neon night', 'retro', 'Outlines and grid', 'aster', 'Neon', 'wire', 'lance', 'mono', 'outline', 'grid', 'embers', 'butterfly', 'keys', 'minor', 'drone'],
  ['typewriter', 'Typewriter', 'retro', 'Ink on ruled paper', 'daisy', 'Ink', 'wire', 'lance', 'mono', 'solid', 'paper', 'none', 'ladybug', 'marimba', 'penta', 'off', { boil: false }],
  ['sunset-drive', 'Sunset drive', 'retro', 'Warm horizon, embers', 'hibiscus', 'Sunset', 'ribbon', 'lance', 'script', 'solid', 'sunrise', 'embers', 'butterfly', 'pad', 'dorian', 'drone']
];
const palIdx = (n: string) => { const i = PALETTES.findIndex(p => p.n === n); if (i < 0) throw new Error('theme palette missing: ' + n); return i; };
export const THEMES: Theme[] = rows.map(([id, label, group, desc, bloom, palette, stem, leaf, font, typeStyle, bg, ambient, critters, instrument, scale, ambience, extra]) => ({ id, label, group, desc, bloom, palette, stem, leaf, font, typeStyle, bg, ambient, critters, instrument, scale, ambience, extra }));
export const themeById = (id: string) => THEMES.find(t => t.id === id) || null;
const RESET = { wind: 0.2, boil: true, density: 1, bloomSize: 1, leafSize: 1, weight: 1 } as const;
/** Settings patch for a theme (resets the tunables a previous theme may have changed). Sound on/off and volume are never touched. */
export function themePatch(t: Theme): Partial<Settings> {
  return { ...RESET, ...t.extra, bloom: t.bloom, palette: palIdx(t.palette), stem: t.stem, leaf: t.leaf, font: t.font, typeStyle: t.typeStyle, bg: t.bg, ambient: t.ambient, critters: t.critters, instrument: t.instrument, scale: t.scale, ambience: t.ambience, theme: t.id };
}
