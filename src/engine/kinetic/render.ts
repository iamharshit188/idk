import { NullBackend, SvgBackend, type Backend } from '@/engine/draw/backend';
import type { FontStore } from '@/engine/core/fonts';
import { ASPECTS, type FontId } from '@/engine/config/settings';
import { K_DEFAULTS, K_MAX_LYRIC_WORDS, K_PALETTES, sanitizeK, type KSettings, type PatternId } from '@/engine/kinetic/config';
import { TEMPLATES, templateById, type KTemplate } from '@/engine/kinetic/templates';
import { mT, mR, mS, mul, type KF, type Pal, type M, type WordHit } from '@/engine/kinetic/kit';
import { ease, formGain, kick, wiggle } from '@/engine/kinetic/anim';
import { post, tag } from '@/engine/kinetic/fx';

export const cleanK = (raw: unknown, base: KSettings = K_DEFAULTS) => sanitizeK(raw, TEMPLATES.map(t => t.id), base);
export const kPalette = (s: KSettings, tpl: KTemplate): Pal => { const p = K_PALETTES[s.palette >= 0 ? s.palette : tpl.palette] || K_PALETTES[0]; return { bg: p.bg, bg2: p.bg2, fg: p.fg, a: p.a, b: p.b, line: p.line }; };
export const kFont = (s: KSettings, tpl: KTemplate): FontId => (s.font === 'auto' ? tpl.font : s.font);
export const kPattern = (s: KSettings, tpl: KTemplate): PatternId => (s.pattern === 'auto' ? tpl.pattern : s.pattern);
export const kSize = (s: KSettings): [number, number] => { const a = ASPECTS[s.aspect]; return [a[0], a[1]]; };
/** length of one loop in seconds */
export const loopSeconds = (s: KSettings) => (s.bars * 4 * 60) / s.bpm;
/** the text a typeface can actually draw: invisible joiners and glyphs the font lacks (emoji, CJK in a Latin face) are dropped, so no word renders as a blank beat */
export const drawable = (fonts: FontStore, font: string, text: string) => [...text.replace(/[\u200b-\u200d\u2060\ufe0e\ufe0f]/g, '')].filter(ch => fonts.covers(font, ch)).join('');
export const skipped = (fonts: FontStore, font: string, text: string) => [...text.replace(/[\u200b-\u200d\u2060\ufe0e\ufe0f\s]/g, '')].filter(ch => !fonts.covers(font, ch)).length;
export type Cased = 'upper' | 'lower' | 'title' | 'keep';
export const caseOf = (s: KSettings, tpl: KTemplate): Cased => (s.tcase === 'auto' ? (tpl.caps ? 'upper' : 'keep') : s.tcase);
export const recase = (x: string, c: Cased) => (c === 'upper' ? x.toUpperCase() : c === 'lower' ? x.toLowerCase() : c === 'title' ? x.charAt(0).toUpperCase() + x.slice(1).toLowerCase() : x);
export const kWords = (fonts: FontStore, s: KSettings, tpl: KTemplate): string[] => { const font = kFont(s, tpl), cs = caseOf(s, tpl); return words(drawable(fonts, font, recase(s.text, cs)), cs); };
/** lyric start times matched to the words that actually draw: a token the typeface cannot draw at all is dropped by kWords, so its time goes too (otherwise every later word lands on the previous word's time) */
export const kLyr = (fonts: FontStore, s: KSettings, tpl: KTemplate): number[] => {
  if (!s.lyr.length) return s.lyr; const font = kFont(s, tpl), toks = recase(s.text, caseOf(s, tpl)).split(/\s+/).filter(Boolean), out: number[] = [];
  toks.forEach((tk, i) => { if (drawable(fonts, font, tk) && i < s.lyr.length) out.push(s.lyr[i]); });
  return out.slice(0, K_MAX_LYRIC_WORDS);
};
const words = (text: string, c: Cased) => { const w = text.split(/\s+/).filter(Boolean).slice(0, K_MAX_LYRIC_WORDS).map(x => recase(x, c)); return w.length ? w : [recase('type', c), recase('something', c)]; };

const SAMPLES = { off: 1, soft: 3, heavy: 6 } as const;
/** how many motion-blur samples a frame uses at quality q (0..1) */
export const blurSamples = (s: KSettings, q = 1) => Math.max(1, Math.round(1 + (SAMPLES[s.mblur] - 1) * Math.max(0, Math.min(1, q))));

/** what does not change between motion-blur samples of one frame: computed once per renderKinetic, not once per sample */
interface Shared { font: FontId; words: string[]; text: string; pal: Pal; lay?: KF['lay']; S: number; ed?: KF['ed']; pk?: Map<string, number> }
/** extras a caller can hand to one render: lv scales the energy (a live loudness), hits collects where each word was drawn */
export interface KX { lv?: number; hits?: WordHit[]; /** burned into the corner of the frame (free exports) */ mark?: string }
/** a small pill with the mark text, bottom centre; drawn last so every export path carries it */
function watermark(f: KF, text: string) {
  const { B, W, H, S } = f, sz = S * 0.026; let em = 0; for (const ch of text) em += f.fonts.width('mono', ch); const w = em * sz + sz * 1.6, h = sz * 2.1, x = (W - w) / 2, y = H - h - H * 0.018;
  B.alpha(0.5); B.rect(x, y, w, h, '#000000'); B.alpha(1); tag(f, text, W / 2, y + h * 0.5, sz, '#FFFFFF', 0.92, 'c');
}
function shared(fonts: FontStore, s: KSettings, tpl: KTemplate, W: number, H: number, hits = false): Shared {
  const font = kFont(s, tpl), cs = caseOf(s, tpl);
  return { font, S: Math.min(W, H), words: words(drawable(fonts, font, recase(s.text, cs)), cs), text: drawable(fonts, font, s.text), pal: kPalette(s, tpl), lay: s.tscale !== 1 || s.tx || s.ty || s.tilt ? { s: s.tscale, x: s.tx * W, y: s.ty * H, r: (s.tilt * Math.PI) / 180 } : undefined, ed: hits || Object.keys(s.edits).length ? s.edits : undefined, pk: hits || Object.keys(s.edits).length ? new Map() : undefined };
}
function frameAt(B: Backend, fonts: FontStore, s: KSettings, sh: Shared, t: number, W: number, H: number, sub: number, q = 1, lv = 1, hits?: WordHit[]): KF {
  const spb = 60 / s.bpm, beat = (Math.max(0, t) * s.pace) / spb, step = Math.floor(beat);
  return { B, fonts, font: sh.font, W, H, S: sh.S, t: t * s.pace, beat, step, frac: beat - step, bar: Math.floor(step / 4), inBar: step % 4, spb, words: sh.words, text: sh.text, pal: sh.pal, e: s.energy * lv * formGain(Math.floor(Math.max(0, t) / spb / 4)), seed: s.seed, fx: s.fx, sub, q, lay: sh.lay, ed: sh.ed, pk: sh.pk, hits };
}
/** the virtual camera: a punch on every kick, handheld wiggle, a slow push, optional roll */
function camera(f: KF, c: NonNullable<KTemplate['cam']>, g: number): M {
  const k = kick(f.frac, 6) * f.e, push = 0.5 - 0.5 * Math.cos((f.beat * Math.PI) / 8), sh = (c.shake || 0) * g * k, hand = (c.hand || 0) * g;
  const dx = wiggle(f.t, 21, (sh * 0.02 + hand * 0.004) * f.S, 1), dy = wiggle(f.t, 19, (sh * 0.02 + hand * 0.004) * f.S, 2), roll = wiggle(f.t, 13, sh * 0.02 + hand * 0.003, 3) + (c.roll || 0) * g * ease.io(0.5 - 0.5 * Math.cos((f.beat * Math.PI) / 4));
  const need = 1 + Math.abs(roll) * (Math.max(f.W, f.H) / Math.min(f.W, f.H)) + 2 * Math.max(Math.abs(dx) / f.W, Math.abs(dy) / f.H) + 0.004, zoom = (1 + (c.punch || 0) * g * k + (c.drift || 0) * g * push) * need;
  return mul(mul(mul(mT(f.W / 2 + dx, f.H / 2 + dy), mR(roll)), mS(zoom)), mT(-f.W / 2, -f.H / 2));
}

/**
 * One frame of a kinetic edit at time t (seconds). Pure: same settings + time -> same picture, on canvas or as SVG.
 * Motion blur is real: the frame is the average of several sub-frames across the shutter interval, each a full render of the template.
 * q (0..1) trades blur quality for speed.
 */
export function renderKinetic(B: Backend, fonts: FontStore, s: KSettings, t: number, W: number, H: number, q = 1, X: KX = {}): void {
  const tpl = templateById(s.template), sh = shared(fonts, s, tpl, W, H, !!X.hits), n = blurSamples(s, q), shutter = tpl.shutter ?? (s.mblur === 'heavy' ? 0.09 : 0.06);
  const one = (b: Backend, tt: number, sub: number, last = false) => { const f = frameAt(b, fonts, s, sh, tt, W, H, sub, q, X.lv, last ? X.hits : undefined), cm = camera(f, tpl.cam || {}, s.cam); b.alpha(1); b.group({ m: cm }, bb => tpl.draw({ ...f, B: bb, cm })); b.alpha(1); };
  for (let k = 0; k < n; k++) { const tt = n === 1 ? t : t - shutter * (1 - k / (n - 1)); if (k === 0) one(B, tt, n > 1 ? 1 : 0, n === 1); else B.group({ alpha: 1 / (k + 1) }, b => one(b, tt, 1, k === n - 1)); }
  const f = frameAt(B, fonts, s, sh, t, W, H, 0, 1, X.lv); if (tpl.look) post(f, tpl.look); B.alpha(1); if (X.mark) watermark(f, X.mark);
}
export function renderKineticSvg(fonts: FontStore, s: KSettings, t: number, W?: number, H?: number): string {
  const [w, h] = W && H ? [W, H] : kSize(s), B = new SvgBackend(fonts); B.view = [w, h]; renderKinetic(B, fonts, s, t, w, h); return B.done(w, h, s.text.slice(0, 60) || 'Kinetic');
}
export type Probe = ({ t: number; area: number; on: number } | null)[];
/** the settings a probe depends on: a probe made under another key is stale (edits, colours and effects do not move words in time) */
export const probeKey = (s: KSettings) => JSON.stringify([s.text, s.template, s.font, s.tcase, s.bars, s.bpm, s.pace, s.aspect]);
/**
 * The probe as resumable work: run(budgetMs) renders frames until the budget is spent and returns true once every frame is done.
 * Frames go to a backend that draws nothing (only the hit boxes the drawing code computes are needed), so the cost is the template's
 * own maths. A caller can spread it over idle slots instead of blocking a frame; the result is the same as running it in one go.
 */
export function probeJob(fonts: FontStore, s: KSettings, steps = 4): { run: (budgetMs?: number) => boolean; result: () => Probe } {
  const tpl = templateById(s.template), n = kWords(fonts, s, tpl).length, [aw, ah] = kSize(s), k = 200 / Math.max(aw, ah), W = Math.max(40, Math.round(aw * k)), H = Math.max(40, Math.round(ah * k));
  const out: Probe = Array.from({ length: n }, () => null), seen: [number, number][][] = Array.from({ length: n }, () => []), probe = { ...s, edits: {}, mblur: 'off' as const, cam: 0 }, spb = 60 / s.bpm / Math.max(0.01, s.pace), total = s.bars * 4 * steps, B = new NullBackend();
  let j = 0, done = false;
  const run = (budgetMs = Infinity) => {
    if (done) return true; const t0 = performance.now();
    for (; j < total; ) {
      const t = ((j + 0.55) / steps) * spb, hits: WordHit[] = []; renderKinetic(B, fonts, probe, t, W, H, 0.2, { hits }); j++;
      for (const h of hits) { const [x0, y0, x1, y1, , , x3, y3] = h.p, a = Math.abs((x1 - x0) * (y3 - y0) - (y1 - y0) * (x3 - x0)); if (h.c[0] < 0 || h.c[0] > W || h.c[1] < 0 || h.c[1] > H) continue; seen[h.i]?.push([t, a]); if (!out[h.i] || a > out[h.i]!.area * 1.02) out[h.i] = { t, area: a, on: t }; }
      if (j < total && performance.now() - t0 >= budgetMs) return false;
    }
    // on: the first moment the word is drawn at more than half its largest size (where it lands in the loop)
    for (let i = 0; i < n; i++) {
      const o = out[i]; if (!o) continue; o.on = seen[i].find(([, a]) => a >= o.area * 0.5)?.[0] ?? o.t;
      // t: the middle of the longest stretch at (nearly) full size, where the word has landed and is not yet leaving
      const big = [...new Set(seen[i].filter(([, a]) => a >= o.area * 0.85).map(([t]) => t))], gap = (spb / steps) * 1.5;
      let from = 0, best: [number, number] = [0, 0];
      for (let k = 1; k <= big.length; k++) if (k === big.length || big[k] - big[k - 1] > gap) { if (k - from > best[1] - best[0]) best = [from, k]; from = k; }
      if (best[1] > best[0]) o.t = big[Math.floor((best[0] + best[1]) / 2)];
      // a template whose words keep their size while they slide in and out has to say when it is at rest
      // only if the word is really on screen then: the resting beat of a neighbouring cue shows another word
      if (tpl.still) { const r = tpl.still(o.t / spb) * spb; if (seen[i].some(([t]) => Math.abs(t - r) <= gap)) o.t = r; }
    }
    done = true; return true;
  };
  return { run, result: () => out };
}
/**
 * For each word of the text: the moment in the loop where it is most clearly on screen (largest, inside the frame), so the editor can
 * jump straight to it. null when a template never shows the word within the loop. Runs the whole probe at once; see probeJob to spread it.
 */
export function probeWords(fonts: FontStore, s: KSettings, steps = 4): Probe { const p = probeJob(fonts, s, steps); p.run(); return p.result(); }
export { TEMPLATES, templateById };
