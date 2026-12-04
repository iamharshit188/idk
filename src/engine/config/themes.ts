import { PALETTES } from './palettes';
import type { AmbienceId, AmbientId, BgId, BloomId, CritterId, FinishId, FontId, InstrumentId, LeafId, ScaleId, ScoreId, Settings, StemId, TypeId } from './settings';

export interface Theme {
  id: string; label: string; desc: string; group: string;
  bloom: BloomId; palette: string; stem: StemId; leaf: LeafId; font: FontId; typeStyle: TypeId; bg: BgId; finish: FinishId; ambient: AmbientId; critters: CritterId;
  instrument: InstrumentId; scale: ScaleId; ambience: AmbienceId; score: ScoreId;
  extra?: Partial<Pick<Settings, 'wind' | 'boil' | 'density' | 'bloomSize' | 'leafSize' | 'weight'>>;
}
export const THEME_GROUPS = [
  { id: 'flowers', label: 'Flowers' }, { id: 'art', label: 'Art' }, { id: 'forest', label: 'Forest' }, { id: 'winter', label: 'Winter' }, { id: 'ocean', label: 'Ocean' },
  { id: 'cosmos', label: 'Cosmos' }, { id: 'sweet', label: 'Sweet' }, { id: 'retro', label: 'Retro' }
] as const;

type T = [string, string, string, string, BloomId, string, StemId, LeafId, FontId, TypeId, BgId, FinishId, AmbientId, CritterId, InstrumentId, ScaleId, AmbienceId, ScoreId, Theme['extra']?];
const rows: T[] = [
  // id, label, group, desc, bloom, palette, stem, leaf, font, lettering, background, finish, weather, visitors, instrument, scale, ambience, score
  // ---- flowers: each one a different mood, not just a different flower
  ['rose-garden', 'Rose garden', 'flowers', 'Classic red roses on black', 'rose', 'Velvet', 'vine', 'lance', 'dmserif', 'solid', 'gradient', 'flat', 'petals', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['cherry-blossom', 'Cherry blossom', 'flowers', 'Sakura on watercolour paper', 'cherry', 'Sakura', 'brush', 'round', 'cormorant', 'soft', 'wash', 'wash', 'petals', 'butterfly', 'music', 'hirajoshi', 'breeze', 'hush', { wind: 0.14 }],
  ['meadow', 'Spirit meadow', 'flowers', 'Wildflowers on soft green hills', 'mixed', 'Spirit meadow', 'vine', 'lance', 'fraunces', 'soft', 'hills', 'wash', 'none', 'bee', 'keys', 'major', 'birds', 'meadow'],
  ['sunflower-field', 'Sunflower field', 'flowers', 'Paper-cut heads on a golden hill', 'sunflower', 'Sunflower', 'brush', 'heart', 'dmserif', 'shadow', 'hills', 'cut', 'none', 'bee', 'marimba', 'major', 'birds', 'meadow', { bloomSize: 1.15 }],
  ['lotus-pond', 'Lotus pond', 'flowers', 'Still water under the moon', 'lotus', 'Moon garden', 'vine', 'round', 'cormorant', 'soft', 'moonlit', 'wash', 'fireflies', 'butterfly', 'glass', 'penta', 'night', 'hush', { wind: 0.1 }],
  ['spring-tulips', 'Spring tulips', 'flowers', 'Pastel paper cut', 'mix-spring', 'Pastel hotel', 'ribbon', 'lance', 'fraunces', 'solid', 'linen', 'cut', 'petals', 'butterfly', 'harp', 'penta', 'birds', 'meadow'],
  ['lavender-fields', 'Lavender fields', 'flowers', 'Rows at dusk, slow bees', 'lavender', 'Lavender field', 'vine', 'lance', 'cormorant', 'soft', 'hills', 'wash', 'none', 'bee', 'pad', 'dorian', 'breeze', 'dusk', { bloomSize: 1.1 }],
  ['poppy-field', 'Poppy field', 'flowers', 'Inked red on cream', 'poppy', 'Poppy field', 'vine', 'lance', 'fraunces', 'solid', 'linen', 'ink', 'petals', 'ladybug', 'keys', 'major', 'off', 'drift'],
  ['dandelion-wish', 'Dandelion wish', 'flowers', 'Make a wish under the stars', 'dandelion', 'Dusk', 'wire', 'lance', 'caveat', 'soft', 'moonlit', 'flat', 'fireflies', 'butterfly', 'bells', 'penta', 'night', 'aurora'],
  ['hibiscus-tropics', 'Tropical hibiscus', 'flowers', 'Warm clay, risograph dots', 'hibiscus', 'Clay', 'vine', 'fern', 'syne', 'riso', 'halftone', 'cut', 'none', 'butterfly', 'marimba', 'major', 'sea', 'meadow'],
  ['aster-dusk', 'Aster dusk', 'flowers', 'Violet hills, last light', 'aster', 'Aster', 'vine', 'lance', 'cinzel', 'soft', 'hills', 'wash', 'fireflies', 'butterfly', 'music', 'minor', 'night', 'dusk'],
  ['daisy-chain', 'Daisy chain', 'flowers', 'Notebook margins', 'daisy', 'Linen', 'ribbon', 'round', 'caveat', 'ink', 'paper', 'ink', 'none', 'ladybug', 'kalimba', 'major', 'birds', 'meadow'],
  ['peony-evening', 'Peony evening', 'flowers', 'Plum wine and mist', 'rose', 'Plum wine', 'brush', 'heart', 'dmserif', 'soft', 'mist', 'wash', 'petals', 'butterfly', 'harp', 'major', 'drone', 'dusk'],
  ['wisteria-rain', 'Wisteria rain', 'flowers', 'Rain on lilac mist', 'lavender', 'Wisteria', 'vine', 'round', 'cormorant', 'soft', 'mist', 'wash', 'rain', 'butterfly', 'keys', 'penta', 'rain', 'dusk'],
  // ---- art: named styles, each with its own finish
  ['woodblock', 'Woodblock', 'art', 'Ukiyo-e: flat colour, black outline', 'cherry', 'Woodblock', 'brush', 'pine', 'cormorant', 'ink', 'wash', 'ink', 'petals', 'butterfly', 'kalimba', 'hirajoshi', 'breeze', 'hush', { wind: 0.12 }],
  ['cyanotype', 'Cyanotype', 'art', 'White line print on Prussian blue', 'lily', 'Cyanotype', 'wire', 'fern', 'typewriter', 'solid', 'blueprint', 'line', 'none', 'ladybug', 'harp', 'whole', 'off', 'hush', { boil: false, wind: 0.08 }],
  ['risograph', 'Risograph', 'art', 'Misprinted pink and blue ink', 'daisy', 'Riso', 'ribbon', 'round', 'syne', 'riso', 'halftone', 'flat', 'none', 'bee', 'marimba', 'major', 'off', 'tide'],
  ['matisse', 'Paper cut-out', 'art', 'Matisse shapes, soft shadows', 'coral', 'Cut-out', 'ribbon', 'kelp', 'fraunces', 'solid', 'linen', 'cut', 'none', 'fish', 'marimba', 'penta', 'off', 'tide', { boil: false }],
  ['art-nouveau', 'Art nouveau', 'art', 'Ochre, rose, curling lines', 'lily', 'Art nouveau', 'ribbon', 'round', 'cinzel', 'ink', 'wash', 'ink', 'none', 'butterfly', 'harp', 'major', 'off', 'dusk'],
  ['sumi-ink', 'Sumi ink', 'art', 'Brush and wash on rice paper', 'lotus', 'Sumi', 'brush', 'pine', 'cormorant', 'solid', 'wash', 'wash', 'none', 'butterfly', 'kalimba', 'hirajoshi', 'breeze', 'hush', { weight: 1.3 }],
  ['dark-academia', 'Dark academia', 'art', 'Burgundy, brass and old paper', 'rose', 'Dark academia', 'vine', 'fern', 'cinzel', 'ink', 'linen', 'ink', 'none', 'butterfly', 'keys', 'minor', 'rain', 'dusk', { wind: 0.1 }],
  ['pastel-hotel', 'Pastel hotel', 'art', 'Symmetry, peach and teal', 'tulip', 'Pastel hotel', 'ribbon', 'round', 'fraunces', 'shadow', 'flat', 'cut', 'none', 'butterfly', 'music', 'major', 'off', 'drift', { boil: false, wind: 0.05 }],
  ['botanical-plate', 'Botanical plate', 'art', 'Sepia line drawing, aged paper', 'mix-spring', 'Botanical plate', 'wire', 'fern', 'cormorant', 'ink', 'linen', 'line', 'none', 'ladybug', 'harp', 'major', 'birds', 'drift', { boil: false, wind: 0.1 }],
  // ---- forest
  ['autumn-maple', 'Autumn maple', 'forest', 'Paper-cut leaves on warm hills', 'maple', 'Harvest', 'vine', 'round', 'fraunces', 'soft', 'hills', 'cut', 'leaves', 'ladybug', 'keys', 'dorian', 'breeze', 'overworld'],
  ['mushroom-grove', 'Mushroom grove', 'forest', 'Inked toadstools in the mist', 'mushroom', 'Toadstool', 'vine', 'fern', 'typewriter', 'ink', 'mist', 'ink', 'fireflies', 'ladybug', 'kalimba', 'minor', 'night', 'cavern'],
  ['lichen-moss', 'Lichen and berries', 'forest', 'Watercolour on pale green', 'berry', 'Lichen', 'vine', 'heart', 'caveat', 'ink', 'wash', 'wash', 'none', 'ladybug', 'harp', 'major', 'birds', 'overworld'],
  ['pine-forest', 'Pine forest', 'forest', 'Needles, mist and quiet', 'mix-forest', 'Evergreen', 'wire', 'pine', 'cinzel', 'soft', 'mist', 'ink', 'leaves', 'butterfly', 'glass', 'dorian', 'breeze', 'cavern'],
  // ---- winter
  ['first-snow', 'First snow', 'winter', 'Line-art flakes, soft fog', 'snowflake', 'Frost', 'wire', 'pine', 'cormorant', 'soft', 'mist', 'line', 'snow', 'butterfly', 'music', 'major', 'breeze', 'aurora'],
  ['winter-night', 'Winter night', 'winter', 'Moon over snowy hills', 'mix-winter', 'Winter night', 'wire', 'pine', 'cormorant', 'soft', 'moonlit', 'wash', 'snow', 'butterfly', 'glass', 'penta', 'off', 'aurora'],
  // ---- ocean
  ['coral-reef', 'Coral reef', 'ocean', 'Fish, bubbles, warm water', 'mix-sea', 'Reef', 'vine', 'kelp', 'syne', 'soft', 'waves', 'wash', 'bubbles', 'fish', 'drops', 'penta', 'sea', 'tide'],
  ['deep-sea', 'Deep sea', 'ocean', 'Glowing jellyfish in the dark', 'jellyfish', 'Abyss', 'vine', 'kelp', 'cormorant', 'soft', 'mist', 'wash', 'bubbles', 'fish', 'glass', 'whole', 'sea', 'cavern', { bloomSize: 1.2 }],
  ['seashore', 'Seashore', 'ocean', 'Shells on warm sand', 'shell', 'Linen', 'ribbon', 'kelp', 'dmserif', 'soft', 'wash', 'wash', 'bubbles', 'fish', 'harp', 'major', 'sea', 'meadow'],
  // ---- cosmos
  ['starfield', 'Starfield', 'cosmos', 'Twinkling, endless', 'star', 'Cosmos', 'wire', 'lance', 'cinzel', 'soft', 'stars', 'flat', 'fireflies', 'butterfly', 'bells', 'whole', 'drone', 'aurora'],
  ['nebula', 'Nebula', 'cosmos', 'Planets and stars in violet haze', 'mix-cosmos', 'Nebula', 'brush', 'lance', 'syne', 'soft', 'wash', 'wash', 'fireflies', 'butterfly', 'pad', 'dorian', 'drone', 'aurora'],
  ['crystal-cave', 'Crystal cave', 'cosmos', 'Line-art gems on blueprint', 'crystal', 'Abyss', 'wire', 'lance', 'mono', 'outline', 'blueprint', 'line', 'fireflies', 'butterfly', 'glass', 'hirajoshi', 'drone', 'cavern', { boil: false }],
  ['moon-garden', 'Moon garden', 'cosmos', 'Planets blooming at night', 'planet', 'Moon garden', 'vine', 'round', 'cormorant', 'soft', 'moonlit', 'flat', 'fireflies', 'butterfly', 'keys', 'penta', 'night', 'overworld'],
  // ---- sweet
  ['candy-land', 'Candy land', 'sweet', 'Lollipops, confetti, paper cut', 'mix-sweet', 'Candy', 'ribbon', 'round', 'script', 'duo', 'dots', 'cut', 'confetti', 'butterfly', 'music', 'major', 'off', 'meadow'],
  ['valentine', 'Valentine', 'sweet', 'Watercolour hearts', 'heart', 'Dusty rose', 'vine', 'heart', 'caveat', 'soft', 'wash', 'wash', 'petals', 'butterfly', 'harp', 'major', 'breeze', 'dusk'],
  ['cotton-sky', 'Cotton sky', 'sweet', 'Pastel mist and bubbles', 'mix-sweet', 'Cotton', 'ribbon', 'round', 'fraunces', 'soft', 'mist', 'wash', 'bubbles', 'butterfly', 'kalimba', 'penta', 'breeze', 'meadow'],
  // ---- retro
  ['retro-print', 'Retro print', 'retro', 'Two-colour poster, halftone sky', 'mixed', 'Retro print', 'brush', 'round', 'dmserif', 'riso', 'halftone', 'flat', 'none', 'bee', 'marimba', 'major', 'off', 'tide', { wind: 0.1 }],
  ['night-market', 'Night market', 'retro', 'Warm lights, soft blur', 'daisy', 'Night market', 'wire', 'lance', 'syne', 'soft', 'bokeh', 'flat', 'fireflies', 'butterfly', 'keys', 'minor', 'night', 'cavern'],
  ['typewriter', 'Typewriter', 'retro', 'Ink on ruled paper', 'daisy', 'Ink', 'wire', 'lance', 'typewriter', 'ink', 'paper', 'ink', 'none', 'ladybug', 'kalimba', 'major', 'off', 'drift', { boil: false }],
  ['sunset-drive', 'Sunset drive', 'retro', 'Warm horizon, layered hills', 'mix-spring', 'Sunset', 'brush', 'lance', 'script', 'soft', 'hills', 'cut', 'none', 'butterfly', 'glass', 'major', 'drone', 'dusk']
];
const palIdx = (n: string) => { const i = PALETTES.findIndex(p => p.n === n); if (i < 0) throw new Error('theme palette missing: ' + n); return i; };
export const THEMES: Theme[] = rows.map(([id, label, group, desc, bloom, palette, stem, leaf, font, typeStyle, bg, finish, ambient, critters, instrument, scale, ambience, score, extra]) => ({ id, label, group, desc, bloom, palette, stem, leaf, font, typeStyle, bg, finish, ambient, critters, instrument, scale, ambience, score, extra }));
export const themeById = (id: string) => THEMES.find(t => t.id === id) || null;
const RESET = { wind: 0.2, boil: true, density: 1, bloomSize: 1, leafSize: 1, weight: 1 } as const;
/** Settings patch for a theme (resets the tunables a previous theme may have changed). Sound on/off and volume are never touched. */
export function themePatch(t: Theme): Partial<Settings> {
  return { ...RESET, ...t.extra, bloom: t.bloom, palette: palIdx(t.palette), stem: t.stem, leaf: t.leaf, font: t.font, typeStyle: t.typeStyle, bg: t.bg, finish: t.finish, ambient: t.ambient, critters: t.critters, instrument: t.instrument, scale: t.scale, ambience: t.ambience, score: t.score, theme: t.id };
}
