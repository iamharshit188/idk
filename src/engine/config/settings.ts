import { clamp, own } from '@/engine/core/rng';
import { CUSTOM_PALETTE, PALETTE_COUNT, PALETTES, RANDOM_PALETTE, type Palette } from '@/engine/config/palettes';
export const BLOOM_GROUPS = [
  { id: 'flowers', label: 'Flowers', items: { mixed: 'Wildflowers', 'mix-spring': 'Spring mix', rose: 'Rose', daisy: 'Daisy', tulip: 'Tulip', aster: 'Aster', cherry: 'Cherry', lily: 'Lily', lotus: 'Lotus', sunflower: 'Sunflower', dandelion: 'Dandelion', poppy: 'Poppy', hibiscus: 'Hibiscus', lavender: 'Lavender', peony: 'Peony', anemone: 'Anemone', hydrangea: 'Hydrangea', wisteria: 'Wisteria', orchid: 'Orchid', dahlia: 'Dahlia', gentian: 'Gentian', buttercup: 'Buttercup', magnolia: 'Magnolia', moonflower: 'Moonflower', cactus: 'Cactus flower', thrift: 'Sea thrift', strelitzia: 'Bird of paradise', snowdrop: 'Snowdrop' } },
  { id: 'forest', label: 'Forest', items: { 'mix-forest': 'Forest mix', maple: 'Maple', mushroom: 'Mushroom', berry: 'Berries', olive: 'Olive', fiddlehead: 'Fiddlehead' } },
  { id: 'winter', label: 'Winter', items: { 'mix-winter': 'Winter mix', snowflake: 'Snowflake' } },
  { id: 'sea', label: 'Ocean', items: { 'mix-sea': 'Reef mix', coral: 'Coral', jellyfish: 'Jellyfish', shell: 'Shell', starfish: 'Starfish' } },
  { id: 'cosmos', label: 'Cosmos', items: { 'mix-cosmos': 'Cosmic mix', star: 'Star', planet: 'Planet', crystal: 'Crystal' } },
  { id: 'sweet', label: 'Sweet', items: { 'mix-sweet': 'Sweet mix', heart: 'Heart', lollipop: 'Lollipop' } },
  { id: 'bouquets', label: 'Bouquets', items: { 'mix-conservatory': 'Conservatory', 'mix-harvest': 'Harvest', 'mix-bluehour': 'Blue hour', 'mix-herbarium': 'Herbarium', 'mix-white': 'White garden', 'mix-stilllife': 'Still life', 'mix-october': 'October', 'mix-alpine': 'Alpine', 'mix-rainy': 'Rainy day', 'mix-woodland': 'Woodland', 'mix-desert': 'Desert', 'mix-coast': 'Coast', 'mix-tropic': 'Tropical' } }
] as const;
export const BLOOMS = { ...BLOOM_GROUPS[0].items, ...BLOOM_GROUPS[1].items, ...BLOOM_GROUPS[2].items, ...BLOOM_GROUPS[3].items, ...BLOOM_GROUPS[4].items, ...BLOOM_GROUPS[5].items, ...BLOOM_GROUPS[6].items } as const;
export const MIX_IDS = ['mixed', 'mix-spring', 'mix-forest', 'mix-winter', 'mix-sea', 'mix-cosmos', 'mix-sweet', 'mix-conservatory', 'mix-harvest', 'mix-bluehour', 'mix-herbarium', 'mix-white', 'mix-stilllife', 'mix-october', 'mix-alpine', 'mix-rainy', 'mix-woodland', 'mix-desert', 'mix-coast', 'mix-tropic'] as const;
export const STEMS = { vine: 'Vine', ribbon: 'Ribbon', wire: 'Wire', brush: 'Brush' } as const;
export const LEAVES = { lance: 'Lance', round: 'Round', heart: 'Heart', fern: 'Fern', kelp: 'Kelp', pine: 'Pine' } as const;
/** how the plants grow around the letters; `wild` is the original generator */
export const HABITS = { wild: 'Wild', climber: 'Climber', bouquet: 'Bouquet', meadow: 'Meadow', garland: 'Garland', trailing: 'Trailing', branch: 'Branch' } as const;
export const TYPES = { solid: 'Solid', outline: 'Outline', shadow: 'Shadow', duo: 'Duotone', soft: 'Soft glow', riso: 'Riso', ink: 'Inked' } as const;
export const FINISHES = { flat: 'Flat', ink: 'Inked', wash: 'Watercolour', cut: 'Paper cut', line: 'Line art', real: 'Lifelike' } as const;
export const BACKGROUNDS = { flat: 'Flat', gradient: 'Glow', sunrise: 'Horizon', grid: 'Grid', dots: 'Dots', paper: 'Notebook', grain: 'Grain', stars: 'Stars', waves: 'Waves', bokeh: 'Bokeh', hills: 'Hills', moonlit: 'Moonlit', wash: 'Wash', mist: 'Mist', halftone: 'Halftone', linen: 'Linen', blueprint: 'Blueprint', voxel: 'Blocky sky', conservatory: 'Greenhouse', velvet: 'Studio dark', goldenhour: 'Golden hour', bluehour: 'Blue hour', herbarium: 'Old paper', overcast: 'Soft daylight', water: 'Pond', rainglass: 'Rain on glass', forest: 'Deep forest', snowlight: 'Snow light' } as const;
export const AMBIENTS = { none: 'None', petals: 'Petals', leaves: 'Leaves', snow: 'Snow', rain: 'Rain', fireflies: 'Fireflies', bubbles: 'Bubbles', embers: 'Embers', confetti: 'Confetti', pollen: 'Pollen', shafts: 'Light shafts', seeds: 'Drifting seeds', lowmist: 'Ground mist' } as const;
export const CRITTERS = { butterfly: 'Butterflies', bee: 'Bees', ladybug: 'Ladybugs', fish: 'Fish', dragonfly: 'Dragonflies', moth: 'Moths', hummingbird: 'Hummingbirds', koi: 'Koi', mixed: 'Mixed' } as const;
export const INSTRUMENTS = { keys: 'Felt piano', marimba: 'Soft mallet', harp: 'Harp', bells: 'Glass bells', music: 'Music box', kalimba: 'Kalimba', glass: 'Glass harmonica', pad: 'Warm pad', drops: 'Water drops' } as const;
export const SCORES = { off: 'Off', overworld: 'Overworld', meadow: 'Meadow', cavern: 'Cavern', aurora: 'Aurora', drift: 'Drift', dusk: 'Dusk', hush: 'Hush', tide: 'Tide' } as const;
export const SCALES = { penta: 'Pentatonic', major: 'Major', minor: 'Minor', dorian: 'Dorian', whole: 'Whole tone', hirajoshi: 'Hirajoshi' } as const;
export const AMBIENCES = { off: 'Off', breeze: 'Breeze', rain: 'Rain', birds: 'Dawn birds', night: 'Night', sea: 'Ocean', drone: 'Warm drone' } as const;
export const FONT_IDS = { serif: 'Playfair', cormorant: 'Cormorant', fraunces: 'Fraunces', dmserif: 'DM Serif', cinzel: 'Cinzel', script: 'Pacifico', caveat: 'Caveat', typewriter: 'Typewriter', mono: 'DM Mono', sans: 'Inter', syne: 'Syne', heavy: 'Anton' } as const;
export const ASPECTS = { '1:1': [1080, 1080], '4:5': [1080, 1350], '9:16': [1080, 1920], '16:9': [1920, 1080] } as const;
export type HabitId = keyof typeof HABITS; export type BloomId = keyof typeof BLOOMS; export type MixId = (typeof MIX_IDS)[number]; export type InstrumentId = keyof typeof INSTRUMENTS; export type ScaleId = keyof typeof SCALES; export type AmbienceId = keyof typeof AMBIENCES; export type StemId = keyof typeof STEMS; export type LeafId = keyof typeof LEAVES; export type TypeId = keyof typeof TYPES; export type FinishId = keyof typeof FINISHES; export type ScoreId = keyof typeof SCORES;
export type BgId = keyof typeof BACKGROUNDS; export type AmbientId = keyof typeof AMBIENTS; export type CritterId = keyof typeof CRITTERS; export type FontId = keyof typeof FONT_IDS; export type AspectId = keyof typeof ASPECTS;

/* Options kept valid (saved settings, share links, themes) but left out of the pickers. Nothing is ever deleted from the maps above. */
export const HIDDEN_BLOOMS: ReadonlySet<BloomId> = new Set<BloomId>(['aster', 'dandelion', 'berry', 'shell', 'starfish', 'planet', 'crystal', 'heart', 'lollipop']);
export const HIDDEN_TYPES: ReadonlySet<TypeId> = new Set<TypeId>(['soft', 'duo']);
export const HIDDEN_BACKGROUNDS: ReadonlySet<BgId> = new Set<BgId>(['grid', 'dots', 'sunrise', 'waves', 'bokeh', 'mist', 'blueprint', 'voxel']);
export const HIDDEN_FONTS: ReadonlySet<FontId> = new Set<FontId>(['dmserif', 'script', 'mono', 'sans']);
export const HIDDEN_AMBIENTS: ReadonlySet<AmbientId> = new Set<AmbientId>(['embers', 'confetti', 'bubbles']);
const shown = <M extends Record<string, string>>(map: M, hidden: ReadonlySet<string>) => Object.fromEntries(Object.entries(map).filter(([k]) => !hidden.has(k))) as Partial<M>;
/** picker-ready option maps (same shape as the full maps, hidden keys removed, order kept) */
export const PICKER_TYPES = shown(TYPES, HIDDEN_TYPES);
export const PICKER_BACKGROUNDS = shown(BACKGROUNDS, HIDDEN_BACKGROUNDS);
export const PICKER_FONTS = shown(FONT_IDS, HIDDEN_FONTS);
export const PICKER_AMBIENTS = shown(AMBIENTS, HIDDEN_AMBIENTS);
/** BLOOM_GROUPS without hidden blooms (a group left empty is dropped) */
export const PICKER_BLOOM_GROUPS = BLOOM_GROUPS.map(g => ({ id: g.id, label: g.label, items: shown(g.items as Record<string, string>, HIDDEN_BLOOMS) as Partial<Record<BloomId, string>> })).filter(g => Object.keys(g.items).length > 0);
export const PRESET_IDS = ['breathe', 'grow', 'typed', 'wind', 'reach', 'scatter', 'visit', 'ripple', 'spin', 'cascade'] as const;
export type PresetId = (typeof PRESET_IDS)[number];

export interface CustomPalette { bg: string; flower: string; stem: string; line: string; text: string }
export interface Settings {
  palette: number; custom: CustomPalette; randomSeed: number;
  bloom: BloomId; stem: StemId; leaf: LeafId; font: FontId; typeStyle: TypeId; bg: BgId; ambient: AmbientId; critters: CritterId;
  boil: boolean; recoil: number; density: number; speed: number; wind: number; weight: number;
  lean: boolean; hints: boolean; sound: boolean; /** a note for every key typed */ typing: boolean; /** the background score is playing (false = paused, the track stays chosen) */ music: boolean; transparent: boolean; seed: number;
  bloomSize: number; leafSize: number; instrument: InstrumentId; scale: ScaleId; volume: number; ambience: AmbienceId; sfx: boolean; theme: string; finish: FinishId; score: ScoreId; habit: HabitId;
  posterText: string; preset: PresetId; posterSeed: number; aspect: AspectId;
}
export const DEFAULTS: Settings = {
  palette: PALETTES.findIndex(q => q.n === 'Velvet'), custom: { bg: '#101418', flower: '#FF5C8A', stem: '#58E6B0', line: '#FFE3EC', text: '#FFFFFF' }, randomSeed: 1,
  bloom: 'mixed', stem: 'vine', leaf: 'lance', font: 'serif', typeStyle: 'solid', bg: 'flat', ambient: 'none', critters: 'butterfly',
  boil: false, recoil: 20, density: 1, speed: 1, wind: 0.2, weight: 1,
  lean: true, hints: true, sound: false, typing: true, music: true, transparent: false, seed: 7,
  bloomSize: 1, leafSize: 1, instrument: 'keys', scale: 'penta', volume: 0.6, ambience: 'off', sfx: true, theme: '', finish: 'flat', score: 'off', habit: 'wild',
  posterText: 'in bloom', preset: 'breathe', posterSeed: 7, aspect: '1:1'
};
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toUpperCase() : d);
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const pick = <T extends string>(map: object, v: unknown, d: T): T => (own(map, v) ? (v as T) : d);
/** Accepts anything (localStorage, URL, API) and returns a fully valid Settings. */
export function sanitize(raw: unknown, base: Settings = DEFAULTS): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const c = (r.custom && typeof r.custom === 'object' ? r.custom : {}) as Record<string, unknown>;
  const pal = typeof r.palette === 'number' && Number.isInteger(r.palette) && (r.palette === CUSTOM_PALETTE || r.palette === RANDOM_PALETTE || (r.palette >= 0 && r.palette < PALETTES.length)) ? r.palette : base.palette;
  return {
    palette: pal,
    custom: { bg: hex(c.bg, base.custom.bg), flower: hex(c.flower, base.custom.flower), stem: hex(c.stem, base.custom.stem), line: hex(c.line, base.custom.line), text: hex(c.text, base.custom.text) },
    randomSeed: Math.floor(num(r.randomSeed, base.randomSeed, 0, 1e9)),
    bloom: pick(BLOOMS, r.bloom, base.bloom), stem: pick(STEMS, r.stem, base.stem), leaf: pick(LEAVES, r.leaf, base.leaf), font: pick(FONT_IDS, r.font, base.font),
    typeStyle: pick(TYPES, r.typeStyle, base.typeStyle), bg: pick(BACKGROUNDS, r.bg, base.bg), ambient: pick(AMBIENTS, r.ambient, base.ambient), critters: pick(CRITTERS, r.critters, base.critters),
    boil: bool(r.boil, base.boil), recoil: num(r.recoil, base.recoil, 0, 80), density: num(r.density, base.density, 0.5, 1.6), speed: num(r.speed, base.speed, 0.4, 2.5), wind: num(r.wind, base.wind, 0, 1), weight: num(r.weight, base.weight, 0.5, 2.5),
    bloomSize: num(r.bloomSize, base.bloomSize, 0.6, 1.7), leafSize: num(r.leafSize, base.leafSize, 0.6, 1.7), instrument: pick(INSTRUMENTS, r.instrument, base.instrument), scale: pick(SCALES, r.scale, base.scale), volume: num(r.volume, base.volume, 0, 1), ambience: pick(AMBIENCES, r.ambience, base.ambience), sfx: bool(r.sfx, base.sfx), theme: typeof r.theme === 'string' && /^[a-z0-9-]{0,32}$/.test(r.theme) ? r.theme : base.theme,
    finish: pick(FINISHES, r.finish, base.finish), score: pick(SCORES, r.score, base.score), habit: pick(HABITS, r.habit, base.habit),
    lean: bool(r.lean, base.lean), hints: bool(r.hints, base.hints), sound: bool(r.sound, base.sound), typing: bool(r.typing, base.typing), music: bool(r.music, base.music), transparent: bool(r.transparent, base.transparent), seed: Math.floor(num(r.seed, base.seed, -1e9, 1e9)),
    posterText: typeof r.posterText === 'string' ? r.posterText.slice(0, 40) : base.posterText, preset: pick(Object.fromEntries(PRESET_IDS.map(k => [k, 1])), r.preset, base.preset), posterSeed: Math.floor(num(r.posterSeed, base.posterSeed, -1e9, 1e9)), aspect: pick(ASPECTS, r.aspect, base.aspect)
  };
}
export const paletteCount = PALETTE_COUNT;
export type { Palette };
