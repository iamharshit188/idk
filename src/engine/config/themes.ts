import { PALETTES } from './palettes';
import type { AmbienceId, AmbientId, BgId, BloomId, CritterId, FinishId, FontId, InstrumentId, LeafId, ScaleId, ScoreId, Settings, StemId, TypeId } from './settings';

export interface Theme {
  id: string; label: string; desc: string; group: ThemeGroupId;
  bloom: BloomId; palette: string; stem: StemId; leaf: LeafId; font: FontId; typeStyle: TypeId; bg: BgId; finish: FinishId; ambient: AmbientId; critters: CritterId;
  instrument: InstrumentId; scale: ScaleId; ambience: AmbienceId; score: ScoreId;
  extra?: Partial<Pick<Settings, 'wind' | 'boil' | 'density' | 'bloomSize' | 'leafSize' | 'weight' | 'habit'>>;
  /** kept so saved settings that name it still resolve, but not offered in the picker */
  hidden?: boolean;
}
export const THEME_GROUPS = [{ id: 'classic', label: 'Classic' }, { id: 'bloom', label: 'Bloom' }, { id: 'print', label: 'Print' }, { id: 'night', label: 'Night' }, { id: 'seasons', label: 'Seasons' }] as const;
/** 'real' is retired from the picker: its themes only resolve saved settings and old links */
export type ThemeGroupId = (typeof THEME_GROUPS)[number]['id'] | 'real';

type T = [string, string, ThemeGroupId, string, BloomId, string, StemId, LeafId, FontId, TypeId, BgId, FinishId, AmbientId, CritterId, InstrumentId, ScaleId, AmbienceId, ScoreId, Theme['extra']?];
/** shown in the picker, in display order inside each group */
const shownRows: T[] = [
  // id, label, group, desc, bloom, palette, stem, leaf, font, lettering, background, finish, weather, visitors, instrument, scale, ambience, score
  // ---- classic: the flat, drawn look: solid colour, line-inked flowers
  ['rose-noir', 'Rose noir', 'classic', 'Red roses, blue vines, black', 'rose', 'Rose noir', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['paper', 'Paper', 'classic', 'Vermilion on warm paper', 'rose', 'Paper', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['midnight', 'Midnight', 'classic', 'Coral anemones on deep navy', 'anemone', 'Midnight', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['citrus', 'Citrus', 'classic', 'Orange suns on dark green', 'sunflower', 'Citrus', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['orchid-night', 'Orchid', 'classic', 'Magenta hibiscus, teal vines', 'hibiscus', 'Orchid', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['moss', 'Moss', 'classic', 'Pink peonies on moss', 'peony', 'Moss', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['tomato', 'Tomato', 'classic', 'Cream daisies on tomato red', 'daisy', 'Tomato', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['butter', 'Butter', 'classic', 'Crimson tulips on butter', 'tulip', 'Butter', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['blush', 'Blush', 'classic', 'Red peonies, blue leaves, blush', 'peony', 'Blush', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['mono', 'Mono', 'classic', 'Black and white', 'rose', 'Mono', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['posy', 'Posy', 'classic', 'A bit of everything, on paper', 'mixed', 'Paper', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['dahlia-dusk', 'Dahlia', 'classic', 'Peach dahlias at dusk', 'dahlia', 'Dusk', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['cobalt', 'Cobalt', 'classic', 'Cobalt poppies, orange stems', 'poppy', 'Cobalt', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['lagoon', 'Lagoon', 'classic', 'Buttercups over a dark lagoon', 'buttercup', 'Lagoon', 'vine', 'lance', 'serif', 'solid', 'flat', 'flat', 'none', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  // ---- bloom
  ['meadow', 'Spirit meadow', 'bloom', 'Wildflowers on soft green hills', 'mixed', 'Spirit meadow', 'vine', 'lance', 'fraunces', 'solid', 'hills', 'wash', 'none', 'bee', 'keys', 'major', 'birds', 'meadow'],
  ['cherry-blossom', 'Cherry blossom', 'bloom', 'Sakura on watercolour paper', 'cherry', 'Sakura', 'brush', 'round', 'serif', 'solid', 'wash', 'wash', 'petals', 'butterfly', 'music', 'hirajoshi', 'breeze', 'hush', { wind: 0.14 }],
  ['poppy-field', 'Poppy field', 'bloom', 'Inked red on cream', 'poppy', 'Poppy field', 'vine', 'lance', 'fraunces', 'solid', 'linen', 'ink', 'petals', 'ladybug', 'keys', 'major', 'off', 'drift'],
  ['spring-tulips', 'Spring tulips', 'bloom', 'Pastel paper cut', 'mix-spring', 'Dusty rose', 'ribbon', 'lance', 'fraunces', 'solid', 'linen', 'cut', 'petals', 'butterfly', 'harp', 'penta', 'birds', 'meadow'],
  ['hibiscus-tropics', 'Tropical hibiscus', 'bloom', 'Warm clay, risograph dots', 'hibiscus', 'Clay', 'vine', 'fern', 'syne', 'solid', 'halftone', 'cut', 'none', 'butterfly', 'marimba', 'major', 'sea', 'meadow'],
  // ---- print: named print styles, each with its own finish
  ['woodblock', 'Woodblock', 'print', 'Ukiyo-e: flat colour, black outline', 'cherry', 'Woodblock', 'brush', 'pine', 'fraunces', 'ink', 'grain', 'ink', 'petals', 'butterfly', 'kalimba', 'hirajoshi', 'breeze', 'hush', { wind: 0.12 }],
  ['cyanotype', 'Cyanotype', 'print', 'White line print on Prussian blue', 'lily', 'Cyanotype', 'wire', 'fern', 'typewriter', 'solid', 'grain', 'line', 'none', 'ladybug', 'harp', 'whole', 'off', 'hush', { boil: false, wind: 0.08 }],
  ['risograph', 'Risograph', 'print', 'Misprinted pink and blue ink', 'daisy', 'Riso', 'ribbon', 'round', 'syne', 'riso', 'halftone', 'flat', 'none', 'bee', 'marimba', 'major', 'off', 'tide'],
  ['matisse', 'Paper cut-out', 'print', 'Matisse shapes, soft shadows', 'coral', 'Cut-out', 'ribbon', 'kelp', 'fraunces', 'solid', 'linen', 'cut', 'none', 'fish', 'marimba', 'penta', 'off', 'tide', { boil: false }],
  ['botanical-plate', 'Botanical plate', 'print', 'Sepia line drawing, aged paper', 'mix-spring', 'Botanical plate', 'wire', 'fern', 'cormorant', 'ink', 'linen', 'line', 'none', 'ladybug', 'harp', 'major', 'birds', 'drift', { boil: false, wind: 0.1 }],
  ['typewriter', 'Typewriter', 'print', 'Ink on ruled paper', 'daisy', 'Ink', 'wire', 'lance', 'typewriter', 'ink', 'paper', 'ink', 'none', 'ladybug', 'kalimba', 'major', 'off', 'drift', { boil: false }],
  // ---- night
  ['rose-garden', 'Rose garden', 'night', 'Classic red roses on black', 'rose', 'Velvet', 'vine', 'lance', 'serif', 'solid', 'gradient', 'flat', 'petals', 'butterfly', 'keys', 'major', 'birds', 'overworld'],
  ['lotus-pond', 'Lotus pond', 'night', 'Still water under the moon', 'lotus', 'Moon garden', 'vine', 'round', 'fraunces', 'solid', 'moonlit', 'wash', 'fireflies', 'butterfly', 'glass', 'penta', 'night', 'hush', { wind: 0.1 }],
  ['dark-academia', 'Dark academia', 'night', 'Burgundy, brass and old paper', 'rose', 'Dark academia', 'vine', 'fern', 'cinzel', 'ink', 'linen', 'ink', 'none', 'butterfly', 'keys', 'minor', 'rain', 'dusk', { wind: 0.1 }],
  ['starfield', 'Starfield', 'night', 'Twinkling, endless', 'star', 'Cosmos', 'wire', 'lance', 'cinzel', 'solid', 'stars', 'flat', 'fireflies', 'butterfly', 'bells', 'whole', 'drone', 'aurora'],
  ['night-market', 'Night market', 'night', 'Warm lanterns after dark', 'daisy', 'Night market', 'wire', 'lance', 'syne', 'shadow', 'gradient', 'flat', 'fireflies', 'butterfly', 'keys', 'minor', 'night', 'cavern'],
  // ---- seasons
  ['autumn-maple', 'Autumn maple', 'seasons', 'Paper-cut leaves on warm hills', 'maple', 'Harvest', 'vine', 'round', 'fraunces', 'solid', 'hills', 'cut', 'leaves', 'ladybug', 'keys', 'dorian', 'breeze', 'overworld'],
  ['mushroom-grove', 'Mushroom grove', 'seasons', 'Inked toadstools on the forest floor', 'mushroom', 'Toadstool', 'vine', 'fern', 'typewriter', 'ink', 'grain', 'ink', 'fireflies', 'ladybug', 'kalimba', 'minor', 'night', 'cavern'],
  ['pine-forest', 'Pine forest', 'seasons', 'Needles, dusk and quiet', 'mix-forest', 'Evergreen', 'wire', 'pine', 'cinzel', 'solid', 'gradient', 'ink', 'leaves', 'butterfly', 'glass', 'dorian', 'breeze', 'cavern'],
  ['winter-night', 'Winter night', 'seasons', 'Moon over snowy hills', 'mix-winter', 'Winter night', 'wire', 'pine', 'cormorant', 'solid', 'moonlit', 'wash', 'snow', 'butterfly', 'glass', 'penta', 'off', 'aurora'],
  ['coral-reef', 'Coral reef', 'seasons', 'Fish and coral in warm water', 'mix-sea', 'Reef', 'vine', 'kelp', 'syne', 'solid', 'gradient', 'wash', 'none', 'fish', 'drops', 'penta', 'sea', 'tide']
];
/** retired from the picker; ids and looks kept so saved settings and old links still resolve */
const hiddenRows: T[] = [
  // ---- lifelike: shaded plants, painted light
  ['conservatory', 'Conservatory', 'real', 'Peonies and hydrangea under glass', 'mix-conservatory', 'Conservatory', 'vine', 'lance', 'fraunces', 'solid', 'conservatory', 'real', 'shafts', 'butterfly', 'keys', 'major', 'birds', 'meadow', { habit: 'wild' }],
  ['red-velvet', 'Red velvet', 'real', 'One deep red rose, one light', 'rose', 'Red velvet', 'vine', 'lance', 'serif', 'solid', 'velvet', 'real', 'petals', 'butterfly', 'keys', 'minor', 'off', 'dusk', { habit: 'climber' }],
  ['golden-hour', 'Golden hour', 'real', 'Sunflowers in low sun', 'mix-harvest', 'Golden hour', 'vine', 'lance', 'fraunces', 'solid', 'goldenhour', 'real', 'pollen', 'bee', 'harp', 'major', 'birds', 'meadow', { habit: 'meadow' }],
  ['blue-hour', 'Blue hour', 'real', 'Anemones after sunset', 'mix-bluehour', 'Blue hour', 'vine', 'round', 'cormorant', 'solid', 'bluehour', 'real', 'fireflies', 'moth', 'glass', 'penta', 'night', 'aurora', { habit: 'wild' }],
  ['herbarium', 'Herbarium', 'real', 'Pressed flowers on old paper', 'mix-herbarium', 'Herbarium', 'vine', 'fern', 'cormorant', 'solid', 'herbarium', 'real', 'none', 'ladybug', 'kalimba', 'major', 'off', 'drift', { habit: 'wild' }],
  ['first-light', 'First light', 'real', 'Cherry branches at dawn', 'cherry', 'First light', 'vine', 'lance', 'serif', 'solid', 'overcast', 'real', 'petals', 'butterfly', 'music', 'hirajoshi', 'breeze', 'hush', { habit: 'branch' }],
  ['white-garden', 'White garden', 'real', 'Cream roses against deep green', 'mix-white', 'White garden', 'vine', 'round', 'cormorant', 'solid', 'conservatory', 'real', 'pollen', 'butterfly', 'harp', 'major', 'birds', 'drift', { habit: 'bouquet' }],
  ['still-life', 'Dutch still life', 'real', 'Peony and tulip by candlelight', 'mix-stilllife', 'Dutch still life', 'vine', 'lance', 'cinzel', 'solid', 'velvet', 'real', 'none', 'ladybug', 'keys', 'dorian', 'off', 'dusk', { habit: 'bouquet' }],
  ['wisteria-arch', 'Wisteria arch', 'real', 'Hanging racemes in soft light', 'wisteria', 'Wisteria arch', 'vine', 'round', 'cormorant', 'solid', 'overcast', 'real', 'petals', 'bee', 'harp', 'penta', 'breeze', 'hush', { habit: 'trailing', bloomSize: 1.35 }],
  ['orchid-house', 'Orchid house', 'real', 'Warm glass, humid air', 'orchid', 'Orchid house', 'vine', 'round', 'syne', 'solid', 'conservatory', 'real', 'shafts', 'dragonfly', 'marimba', 'penta', 'rain', 'tide', { habit: 'climber', bloomSize: 1.2 }],
  ['october', 'October', 'real', 'Maple and dahlia', 'mix-october', 'October', 'vine', 'lance', 'fraunces', 'solid', 'goldenhour', 'real', 'leaves', 'ladybug', 'keys', 'dorian', 'breeze', 'overworld', { habit: 'branch' }],
  ['alpine', 'Alpine morning', 'real', 'Gentian and buttercup', 'mix-alpine', 'Alpine morning', 'vine', 'lance', 'fraunces', 'solid', 'overcast', 'real', 'none', 'bee', 'music', 'major', 'breeze', 'meadow', { habit: 'meadow' }],
  ['koi-pond', 'Koi pond', 'real', 'Lotus over dark water', 'lotus', 'Koi pond', 'vine', 'round', 'fraunces', 'solid', 'water', 'real', 'none', 'koi', 'glass', 'penta', 'night', 'hush', { habit: 'meadow' }],
  ['rainy-window', 'Rainy window', 'real', 'Roses behind wet glass', 'mix-rainy', 'Rainy window', 'vine', 'round', 'serif', 'solid', 'rainglass', 'real', 'rain', 'butterfly', 'keys', 'minor', 'rain', 'dusk', { habit: 'bouquet' }],
  ['old-forest', 'Old forest', 'real', 'Fiddleheads, toadstools, wood anemone', 'mix-woodland', 'Old forest', 'vine', 'fern', 'cinzel', 'solid', 'forest', 'real', 'lowmist', 'moth', 'kalimba', 'dorian', 'breeze', 'cavern', { habit: 'climber' }],
  ['snowdrop', 'Snowdrop', 'real', 'First flowers through the snow', 'snowdrop', 'Snowdrop', 'vine', 'lance', 'cormorant', 'solid', 'snowlight', 'real', 'snow', 'butterfly', 'music', 'major', 'breeze', 'aurora', { habit: 'meadow' }],
  ['midnight-moth', 'Midnight moth', 'real', 'Moonflowers open at night', 'moonflower', 'Midnight moth', 'vine', 'heart', 'cormorant', 'solid', 'bluehour', 'real', 'fireflies', 'moth', 'bells', 'whole', 'night', 'aurora', { habit: 'climber' }],
  ['desert-bloom', 'Desert bloom', 'real', 'Cactus flowers in the heat', 'mix-desert', 'Desert bloom', 'vine', 'lance', 'syne', 'solid', 'goldenhour', 'real', 'pollen', 'hummingbird', 'marimba', 'dorian', 'drone', 'tide', { habit: 'bouquet' }],
  ['seaside', 'Seaside thrift', 'real', 'Pink thrift on the cliffs', 'mix-coast', 'Seaside thrift', 'vine', 'lance', 'fraunces', 'solid', 'overcast', 'real', 'none', 'bee', 'drops', 'major', 'sea', 'tide', { habit: 'meadow' }],
  ['olive-grove', 'Olive grove', 'real', 'Silver leaves, ripe fruit', 'olive', 'Olive grove', 'vine', 'lance', 'typewriter', 'solid', 'herbarium', 'real', 'none', 'bee', 'harp', 'dorian', 'breeze', 'drift', { habit: 'branch' }],
  ['magnolia', 'Magnolia', 'real', 'Porcelain cups on bare wood', 'magnolia', 'Magnolia', 'vine', 'round', 'serif', 'solid', 'overcast', 'real', 'petals', 'butterfly', 'keys', 'major', 'birds', 'hush', { habit: 'branch' }],
  ['tropic-night', 'Tropic night', 'real', 'Hibiscus and bird of paradise', 'mix-tropic', 'Tropic night', 'vine', 'fern', 'syne', 'solid', 'conservatory', 'real', 'rain', 'hummingbird', 'marimba', 'penta', 'rain', 'cavern', { habit: 'wild' }],
  ['lavender-rows', 'Lavender rows', 'real', 'Bees in the late sun', 'lavender', 'Lavender rows', 'vine', 'lance', 'cormorant', 'solid', 'goldenhour', 'real', 'seeds', 'bee', 'pad', 'dorian', 'breeze', 'dusk', { habit: 'meadow' }],
  ['frosted-rose', 'Frosted rose', 'real', 'Roses on the first cold morning', 'rose', 'Frosted rose', 'vine', 'lance', 'serif', 'solid', 'snowlight', 'real', 'snow', 'butterfly', 'music', 'minor', 'off', 'aurora', { habit: 'garland' }],
  ['sunflower-field', 'Sunflower field', 'bloom', 'Paper-cut heads on a golden hill', 'sunflower', 'Sunflower', 'brush', 'heart', 'dmserif', 'shadow', 'hills', 'cut', 'none', 'bee', 'marimba', 'major', 'birds', 'meadow', { bloomSize: 1.15 }],
  ['lavender-fields', 'Lavender fields', 'bloom', 'Rows at dusk, slow bees', 'lavender', 'Lavender field', 'vine', 'lance', 'cormorant', 'soft', 'hills', 'wash', 'none', 'bee', 'pad', 'dorian', 'breeze', 'dusk', { bloomSize: 1.1 }],
  ['dandelion-wish', 'Dandelion wish', 'bloom', 'Make a wish under the stars', 'dandelion', 'Dusk', 'wire', 'lance', 'caveat', 'soft', 'moonlit', 'flat', 'fireflies', 'butterfly', 'bells', 'penta', 'night', 'aurora'],
  ['aster-dusk', 'Aster dusk', 'bloom', 'Violet hills, last light', 'aster', 'Aster', 'vine', 'lance', 'cinzel', 'soft', 'hills', 'wash', 'fireflies', 'butterfly', 'music', 'minor', 'night', 'dusk'],
  ['daisy-chain', 'Daisy chain', 'bloom', 'Notebook margins', 'daisy', 'Linen', 'ribbon', 'round', 'caveat', 'ink', 'paper', 'ink', 'none', 'ladybug', 'kalimba', 'major', 'birds', 'meadow'],
  ['peony-evening', 'Peony evening', 'bloom', 'Plum wine and mist', 'rose', 'Plum wine', 'brush', 'heart', 'dmserif', 'soft', 'mist', 'wash', 'petals', 'butterfly', 'harp', 'major', 'drone', 'dusk'],
  ['wisteria-rain', 'Wisteria rain', 'bloom', 'Rain on lilac mist', 'lavender', 'Wisteria', 'vine', 'round', 'cormorant', 'soft', 'mist', 'wash', 'rain', 'butterfly', 'keys', 'penta', 'rain', 'dusk'],
  ['art-nouveau', 'Art nouveau', 'print', 'Ochre, rose, curling lines', 'lily', 'Art nouveau', 'ribbon', 'round', 'cinzel', 'ink', 'wash', 'ink', 'none', 'butterfly', 'harp', 'major', 'off', 'dusk'],
  ['sumi-ink', 'Sumi ink', 'print', 'Brush and wash on rice paper', 'lotus', 'Sumi', 'brush', 'pine', 'cormorant', 'solid', 'wash', 'wash', 'none', 'butterfly', 'kalimba', 'hirajoshi', 'breeze', 'hush', { weight: 1.3 }],
  ['pastel-hotel', 'Pastel hotel', 'print', 'Symmetry, peach and teal', 'tulip', 'Pastel hotel', 'ribbon', 'round', 'fraunces', 'shadow', 'flat', 'cut', 'none', 'butterfly', 'music', 'major', 'off', 'drift', { boil: false, wind: 0.05 }],
  ['lichen-moss', 'Lichen and berries', 'seasons', 'Watercolour on pale green', 'berry', 'Lichen', 'vine', 'heart', 'caveat', 'ink', 'wash', 'wash', 'none', 'ladybug', 'harp', 'major', 'birds', 'overworld'],
  ['first-snow', 'First snow', 'seasons', 'Line-art flakes, soft fog', 'snowflake', 'Frost', 'wire', 'pine', 'cormorant', 'soft', 'mist', 'line', 'snow', 'butterfly', 'music', 'major', 'breeze', 'aurora'],
  ['deep-sea', 'Deep sea', 'seasons', 'Glowing jellyfish in the dark', 'jellyfish', 'Abyss', 'vine', 'kelp', 'cormorant', 'soft', 'mist', 'wash', 'bubbles', 'fish', 'glass', 'whole', 'sea', 'cavern', { bloomSize: 1.2 }],
  ['seashore', 'Seashore', 'seasons', 'Shells on warm sand', 'shell', 'Linen', 'ribbon', 'kelp', 'dmserif', 'soft', 'wash', 'wash', 'bubbles', 'fish', 'harp', 'major', 'sea', 'meadow'],
  ['nebula', 'Nebula', 'night', 'Planets and stars in violet haze', 'mix-cosmos', 'Nebula', 'brush', 'lance', 'syne', 'soft', 'wash', 'wash', 'fireflies', 'butterfly', 'pad', 'dorian', 'drone', 'aurora'],
  ['crystal-cave', 'Crystal cave', 'night', 'Line-art gems on blueprint', 'crystal', 'Abyss', 'wire', 'lance', 'mono', 'outline', 'blueprint', 'line', 'fireflies', 'butterfly', 'glass', 'hirajoshi', 'drone', 'cavern', { boil: false }],
  ['moon-garden', 'Moon garden', 'night', 'Planets blooming at night', 'planet', 'Moon garden', 'vine', 'round', 'cormorant', 'soft', 'moonlit', 'flat', 'fireflies', 'butterfly', 'keys', 'penta', 'night', 'overworld'],
  ['candy-land', 'Candy land', 'bloom', 'Lollipops, confetti, paper cut', 'mix-sweet', 'Candy', 'ribbon', 'round', 'script', 'duo', 'dots', 'cut', 'confetti', 'butterfly', 'music', 'major', 'off', 'meadow'],
  ['valentine', 'Valentine', 'bloom', 'Watercolour hearts', 'heart', 'Dusty rose', 'vine', 'heart', 'caveat', 'soft', 'wash', 'wash', 'petals', 'butterfly', 'harp', 'major', 'breeze', 'dusk'],
  ['cotton-sky', 'Cotton sky', 'bloom', 'Pastel mist and bubbles', 'mix-sweet', 'Cotton', 'ribbon', 'round', 'fraunces', 'soft', 'mist', 'wash', 'bubbles', 'butterfly', 'kalimba', 'penta', 'breeze', 'meadow'],
  ['retro-print', 'Retro print', 'print', 'Two-colour poster, halftone sky', 'mixed', 'Retro print', 'brush', 'round', 'dmserif', 'riso', 'halftone', 'flat', 'none', 'bee', 'marimba', 'major', 'off', 'tide', { wind: 0.1 }],
  ['sunset-drive', 'Sunset drive', 'print', 'Warm horizon, layered hills', 'mix-spring', 'Sunset', 'brush', 'lance', 'script', 'soft', 'hills', 'cut', 'none', 'butterfly', 'glass', 'major', 'drone', 'dusk']
];
const palIdx = (n: string) => { const i = PALETTES.findIndex(p => p.n === n); if (i < 0) throw new Error('theme palette missing: ' + n); return i; };
/** the picker's look is one family: solid ground, plain lettering, no weather. Named print styles keep their own finish and lettering. */
const flatten = (t: Theme): Theme => t.group === 'print' ? t : { ...t, bg: t.bg === 'stars' ? 'stars' : 'flat', finish: 'flat', typeStyle: 'solid', ambient: 'none' };
const toTheme = (hidden: boolean) => ([id, label, group, desc, bloom, palette, stem, leaf, font, typeStyle, bg, finish, ambient, critters, instrument, scale, ambience, score, extra]: T): Theme =>
  ({ id, label, group, desc, bloom, palette, stem, leaf, font, typeStyle, bg, finish, ambient, critters, instrument, scale, ambience, score, extra, ...(hidden ? { hidden: true } : {}) });
/** every theme, shown and hidden (resolve saved ids against this) */
export const THEMES: Theme[] = [...shownRows.map(toTheme(false)).map(flatten), ...hiddenRows.map(toTheme(true))];
/** the themes the picker offers, in display order */
export const PICKER_THEMES: Theme[] = THEMES.filter(t => !t.hidden);
export const HIDDEN_THEME_IDS: ReadonlySet<string> = new Set(THEMES.filter(t => t.hidden).map(t => t.id));
export const themeById = (id: string) => THEMES.find(t => t.id === id) || null;
const RESET = { wind: 0.2, boil: false, density: 1, bloomSize: 1, leafSize: 1, weight: 1, habit: 'wild' } as const;
/** Settings patch for a theme (resets the tunables a previous theme may have changed). Sound on/off and volume are never touched. */
export function themePatch(t: Theme): Partial<Settings> {
  return { ...RESET, ...t.extra, bloom: t.bloom, palette: palIdx(t.palette), stem: t.stem, leaf: t.leaf, font: t.font, typeStyle: t.typeStyle, bg: t.bg, finish: t.finish, ambient: t.ambient, critters: t.critters, instrument: t.instrument, scale: t.scale, ambience: t.ambience, score: t.score, theme: t.id };
}
