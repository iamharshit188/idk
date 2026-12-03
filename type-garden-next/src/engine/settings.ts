import { clamp, own } from './rng';
import { CUSTOM_PALETTE, PALETTE_COUNT, type Palette } from './palettes';
export const BLOOMS = { mixed: 'Mixed', rose: 'Rose', daisy: 'Daisy', tulip: 'Tulip', aster: 'Aster', cherry: 'Cherry', lily: 'Lily', lotus: 'Lotus', sunflower: 'Sunflower', dandelion: 'Dandelion' } as const;
export const STEMS = { vine: 'Vine', ribbon: 'Ribbon', wire: 'Wire', brush: 'Brush' } as const;
export const LEAVES = { lance: 'Lance', round: 'Round', heart: 'Heart', fern: 'Fern' } as const;
export const TYPES = { solid: 'Solid', outline: 'Outline', shadow: 'Shadow', duo: 'Duotone' } as const;
export const BACKGROUNDS = { flat: 'Flat', gradient: 'Vignette', grid: 'Grid', dots: 'Dots', grain: 'Grain', stars: 'Stars' } as const;
export const AMBIENTS = { none: 'None', petals: 'Petals', leaves: 'Leaves', snow: 'Snow', rain: 'Rain', fireflies: 'Fireflies' } as const;
export const CRITTERS = { butterfly: 'Butterflies', bee: 'Bees', ladybug: 'Ladybugs', mixed: 'Mixed' } as const;
export const FONT_IDS = { serif: 'Serif', sans: 'Sans', mono: 'Mono', script: 'Script', heavy: 'Heavy' } as const;
export const ASPECTS = { '1:1': [1080, 1080], '4:5': [1080, 1350], '9:16': [1080, 1920], '16:9': [1920, 1080] } as const;
export type BloomId = keyof typeof BLOOMS; export type StemId = keyof typeof STEMS; export type LeafId = keyof typeof LEAVES; export type TypeId = keyof typeof TYPES;
export type BgId = keyof typeof BACKGROUNDS; export type AmbientId = keyof typeof AMBIENTS; export type CritterId = keyof typeof CRITTERS; export type FontId = keyof typeof FONT_IDS; export type AspectId = keyof typeof ASPECTS;
export const PRESET_IDS = ['breathe', 'grow', 'typed', 'wind', 'reach', 'scatter', 'visit', 'ripple', 'spin', 'cascade'] as const;
export type PresetId = (typeof PRESET_IDS)[number];

export interface CustomPalette { bg: string; flower: string; stem: string; line: string; text: string }
export interface Settings {
  palette: number; custom: CustomPalette; randomSeed: number;
  bloom: BloomId; stem: StemId; leaf: LeafId; font: FontId; typeStyle: TypeId; bg: BgId; ambient: AmbientId; critters: CritterId;
  boil: boolean; recoil: number; density: number; speed: number; wind: number; weight: number;
  lean: boolean; hints: boolean; sound: boolean; transparent: boolean; seed: number;
  posterText: string; preset: PresetId; posterSeed: number; aspect: AspectId;
}
export const DEFAULTS: Settings = {
  palette: 0, custom: { bg: '#101418', flower: '#FF5C8A', stem: '#58E6B0', line: '#FFE3EC', text: '#FFFFFF' }, randomSeed: 1,
  bloom: 'mixed', stem: 'vine', leaf: 'lance', font: 'serif', typeStyle: 'solid', bg: 'flat', ambient: 'none', critters: 'butterfly',
  boil: true, recoil: 20, density: 1, speed: 1, wind: 0.2, weight: 1,
  lean: true, hints: true, sound: false, transparent: false, seed: 7,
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
  const pal = typeof r.palette === 'number' && Number.isInteger(r.palette) && r.palette >= 0 && r.palette <= CUSTOM_PALETTE + 1 ? r.palette : base.palette;
  return {
    palette: pal,
    custom: { bg: hex(c.bg, base.custom.bg), flower: hex(c.flower, base.custom.flower), stem: hex(c.stem, base.custom.stem), line: hex(c.line, base.custom.line), text: hex(c.text, base.custom.text) },
    randomSeed: Math.floor(num(r.randomSeed, base.randomSeed, 0, 1e9)),
    bloom: pick(BLOOMS, r.bloom, base.bloom), stem: pick(STEMS, r.stem, base.stem), leaf: pick(LEAVES, r.leaf, base.leaf), font: pick(FONT_IDS, r.font, base.font),
    typeStyle: pick(TYPES, r.typeStyle, base.typeStyle), bg: pick(BACKGROUNDS, r.bg, base.bg), ambient: pick(AMBIENTS, r.ambient, base.ambient), critters: pick(CRITTERS, r.critters, base.critters),
    boil: bool(r.boil, base.boil), recoil: num(r.recoil, base.recoil, 0, 80), density: num(r.density, base.density, 0.5, 1.6), speed: num(r.speed, base.speed, 0.4, 2.5), wind: num(r.wind, base.wind, 0, 1), weight: num(r.weight, base.weight, 0.5, 2.5),
    lean: bool(r.lean, base.lean), hints: bool(r.hints, base.hints), sound: bool(r.sound, base.sound), transparent: bool(r.transparent, base.transparent), seed: Math.floor(num(r.seed, base.seed, -1e9, 1e9)),
    posterText: typeof r.posterText === 'string' ? r.posterText.slice(0, 40) : base.posterText, preset: pick(Object.fromEntries(PRESET_IDS.map(k => [k, 1])), r.preset, base.preset), posterSeed: Math.floor(num(r.posterSeed, base.posterSeed, -1e9, 1e9)), aspect: pick(ASPECTS, r.aspect, base.aspect)
  };
}
export const paletteCount = PALETTE_COUNT;
export type { Palette };
