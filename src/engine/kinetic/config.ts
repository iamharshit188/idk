import { ASPECTS, FONT_IDS, type AspectId, type FontId } from '@/engine/config/settings';
import { PALETTES } from '@/engine/config/palettes';
import { clamp, own } from '@/engine/core/rng';

export const K_PATTERNS = { off: 'Silent', kick: 'Four floor', lofi: 'Lo-fi', house: 'House', trap: 'Trap', broken: 'Broken' } as const;
export type PatternId = keyof typeof K_PATTERNS;
export const K_MAX_TEXT = 120;
export const K_BARS = [4, 8, 16] as const;
export type KBars = (typeof K_BARS)[number];

/** Everything a kinetic edit needs. `palette` -1 and `font`/`pattern` 'auto' mean "whatever the template ships with". */
export interface KSettings { template: string; text: string; bpm: number; aspect: AspectId; palette: number; font: FontId | 'auto'; pattern: PatternId | 'auto'; energy: number; bars: KBars; volume: number; seed: number }
export const K_DEFAULTS: KSettings = { template: 'slam', text: 'make it loud', bpm: 120, aspect: '9:16', palette: -1, font: 'auto', pattern: 'auto', energy: 1, bars: 8, volume: 0.7, seed: 7 };

const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d);
/** Accepts anything (localStorage) and returns valid settings; `templates` is the list of known template ids. */
export function sanitizeK(raw: unknown, templates: string[], base: KSettings = K_DEFAULTS): KSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const bars = K_BARS.includes(r.bars as KBars) ? (r.bars as KBars) : base.bars;
  const pal = typeof r.palette === 'number' && Number.isInteger(r.palette) && (r.palette === -1 || (r.palette >= 0 && r.palette < PALETTES.length)) ? r.palette : base.palette;
  return {
    template: typeof r.template === 'string' && templates.includes(r.template) ? r.template : base.template,
    text: typeof r.text === 'string' ? r.text.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, K_MAX_TEXT) : base.text,
    bpm: Math.round(num(r.bpm, base.bpm, 60, 180)), aspect: own(ASPECTS, r.aspect) ? (r.aspect as AspectId) : base.aspect, palette: pal,
    font: r.font === 'auto' || own(FONT_IDS, r.font) ? (r.font as FontId | 'auto') : base.font,
    pattern: r.pattern === 'auto' || own(K_PATTERNS, r.pattern) ? (r.pattern as PatternId | 'auto') : base.pattern,
    energy: num(r.energy, base.energy, 0.4, 1.6), bars, volume: num(r.volume, base.volume, 0, 1), seed: Math.floor(num(r.seed, base.seed, -1e9, 1e9))
  };
}
