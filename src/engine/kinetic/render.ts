import { SvgBackend, type Backend } from '@/engine/draw/backend';
import type { FontStore } from '@/engine/core/fonts';
import { ASPECTS, type FontId } from '@/engine/config/settings';
import { PALETTES } from '@/engine/config/palettes';
import { K_DEFAULTS, sanitizeK, type KSettings, type PatternId } from '@/engine/kinetic/config';
import { TEMPLATES, templateById, type KTemplate } from '@/engine/kinetic/templates';
import type { KF, Pal } from '@/engine/kinetic/kit';

export const cleanK = (raw: unknown, base: KSettings = K_DEFAULTS) => sanitizeK(raw, TEMPLATES.map(t => t.id), base);
export const kPalette = (s: KSettings, tpl: KTemplate): Pal => {
  const p = (s.palette >= 0 ? PALETTES[s.palette] : PALETTES.find(q => q.n === tpl.palette)) || PALETTES[0];
  return { bg: p.bg, bg2: p.bg2 || p.bg, fg: p.text, a: p.flower, b: p.stem, line: p.line };
};
export const kFont = (s: KSettings, tpl: KTemplate): FontId => (s.font === 'auto' ? tpl.font : s.font);
export const kPattern = (s: KSettings, tpl: KTemplate): PatternId => (s.pattern === 'auto' ? tpl.pattern : s.pattern);
export const kSize = (s: KSettings): [number, number] => { const a = ASPECTS[s.aspect]; return [a[0], a[1]]; };
/** length of one loop in seconds */
export const loopSeconds = (s: KSettings) => (s.bars * 4 * 60) / s.bpm;
/** the text a typeface can actually draw: invisible joiners and glyphs the font lacks (emoji, CJK in a Latin face) are dropped, so no word renders as a blank beat */
export const drawable = (fonts: FontStore, font: string, text: string) => [...text.replace(/[\u200b-\u200d\u2060\ufe0e\ufe0f]/g, '')].filter(ch => fonts.covers(font, ch)).join('');
export const skipped = (fonts: FontStore, font: string, text: string) => [...text.replace(/[\u200b-\u200d\u2060\ufe0e\ufe0f\s]/g, '')].filter(ch => !fonts.covers(font, ch)).length;
const words = (text: string, caps: boolean) => { const w = text.split(/\s+/).filter(Boolean).slice(0, 40).map(x => (caps ? x.toUpperCase() : x)); return w.length ? w : [caps ? 'TYPE' : 'type', caps ? 'SOMETHING' : 'something']; };

/** One frame of a kinetic edit at time t (seconds). Pure: same settings + time -> same picture, on canvas or as SVG. */
export function renderKinetic(B: Backend, fonts: FontStore, s: KSettings, t: number, W: number, H: number): void {
  const tpl = templateById(s.template), spb = 60 / s.bpm, beat = Math.max(0, t) / spb, step = Math.floor(beat);
  const f: KF = { B, fonts, font: kFont(s, tpl), W, H, S: Math.min(W, H), t, beat, step, frac: beat - step, bar: Math.floor(step / 4), inBar: step % 4, spb, words: words(drawable(fonts, kFont(s, tpl), tpl.caps ? s.text.toUpperCase() : s.text), tpl.caps), text: drawable(fonts, kFont(s, tpl), s.text), pal: kPalette(s, tpl), e: s.energy, seed: s.seed };
  B.alpha(1); tpl.draw(f); B.alpha(1);
}
export function renderKineticSvg(fonts: FontStore, s: KSettings, t: number, W?: number, H?: number): string {
  const [w, h] = W && H ? [W, H] : kSize(s), B = new SvgBackend(fonts); renderKinetic(B, fonts, s, t, w, h); return B.done(w, h, s.text.slice(0, 60) || 'Kinetic');
}
export { TEMPLATES, templateById };
