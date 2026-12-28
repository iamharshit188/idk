import type { Backend } from '@/engine/draw/backend';
import type { FontStore } from '@/engine/core/fonts';
import type { FontId } from '@/engine/config/settings';
import { lum } from '@/engine/core/color';
import { hash1 } from '@/engine/core/rng';
import { K_MAX_WORDS, type WordEdit } from '@/engine/kinetic/config';

export type M = [number, number, number, number, number, number];
export const mT = (x: number, y: number): M => [1, 0, 0, 1, x, y];
export const mS = (x: number, y = x): M => [x, 0, 0, y, 0, 0];
export const mR = (a: number): M => { const c = Math.cos(a), s = Math.sin(a); return [c, s, -s, c, 0, 0]; };
/** p * q: q is applied first */
export const mul = (p: M, q: M): M => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];

export { clamp01, lerp } from '@/engine/kinetic/anim';
import { clamp01 } from '@/engine/kinetic/anim';
export const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(t)));
export const easeOutBack = (t: number) => { const c = 1.70158, u = clamp01(t) - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
export const easeInCubic = (t: number) => clamp01(t) ** 3;
/** exponential decay from 1 at the beat: how hard the kick "hits" right now */
export const env = (frac: number, k: number) => Math.exp(-k * frac);
export const hh = (...n: number[]) => hash1(n.reduce((a, b) => a * 31.7 + b * 12.9898 + 0.5, 1));

import type { FontId as FId } from '@/engine/config/settings';
import type { PatternId } from '@/engine/kinetic/config';
import type { Look } from '@/engine/kinetic/fx';
export interface KTemplate {
  id: string; label: string; desc: string; /** picker group: 'Title', 'Glow' or 'Signal' (K_TEMPLATE_GROUPS) */ group: string; /** kept for saved settings, left out of the picker */ hidden?: boolean; /** the beat at which everything is at rest, for stills (needed only when size alone cannot tell) */ still?: (beat: number) => number; /** beats each word stays on screen (or a function of the word count): lets lyric timing put word i on its own start time */ cue?: number | ((words: number) => number); font: FId; /** extra typefaces the template draws with, so the UI can preload them */ extra?: FId[];
  /** index into K_PALETTES */ palette: number; bpm: number; pattern: PatternId; caps: boolean;
  /** virtual camera: punch (zoom on the kick), shake, hand (always-on handheld), drift (slow push), roll */
  cam?: { punch?: number; shake?: number; hand?: number; drift?: number; roll?: number }; look?: Look; /** motion-blur shutter in seconds */ shutter?: number;
  draw: (f: KF) => void;
}
export interface Pal { bg: string; bg2: string; fg: string; a: string; b: string; line: string }
export interface KF {
  B: Backend; fonts: FontStore; font: FontId; W: number; H: number; S: number; t: number; beat: number; step: number; frac: number; bar: number; inBar: number; spb: number;
  words: string[]; text: string; pal: Pal; e: number; seed: number;
  /** strength of the post stack (grain, scanlines, vignette, split) 0..1.5 */ fx: number; /** 1 while drawing an extra motion-blur sample, so costly extras can be skipped */ sub: number; /** render quality 0..1 chosen by the governor: templates drop optional costly extras (glow) below 0.5 */ q: number;
  /** edits by word index, the picks recorded this frame (word text -> index), the camera matrix and the outline collector used by the on-canvas editor */
  ed?: Record<string, WordEdit>; pk?: Map<string, number>; cm?: M; hits?: WordHit[];
  /** user layout for hero text: scale about the centre, offset in px, tilt in radians. Small furniture (tags, counters) ignores it. */ lay?: { s: number; x: number; y: number; r: number };
}
/** where a drawn word sits on screen: index in the text and the four corners (x,y pairs) in canvas pixels */
export interface WordHit { i: number; p: [number, number, number, number, number, number, number, number]; c: [number, number] }
export const pick = (f: KF, i: number) => { const n = f.words.length, k = ((i % n) + n) % n, w = f.words[k]; if (f.pk) { f.pk.set(w, k); f.pk.set('\0', k); } return w; };
export const wordEm = (f: KF, word: string, track = 0) => { const c = [...word]; let w = 0; for (const ch of c) w += f.fonts.width(f.font, ch); return w + track * Math.max(0, c.length - 1); };
/** font size so a word of `em` ems fits `maxW` wide and capitals fit `maxH` tall */
export const fit = (em: number, maxW: number, maxH: number) => Math.min(maxW / Math.max(0.1, em), maxH / 0.75);
/** the palette colour (text or background) that reads best on `col` */
export const inkOn = (f: KF, col: string) => (Math.abs(lum(col) - lum(f.pal.fg)) > Math.abs(lum(col) - lum(f.pal.bg)) ? f.pal.fg : f.pal.bg);

export interface LetterFx { dx?: number; dy?: number; rot?: number; sc?: number; sx?: number; sy?: number; alpha?: number; fill?: string; stroke?: string }
export interface WordOpts { /** decoration (rain, ring letters): follows the layout but is not a word, so edits and hit boxes skip it */ deco?: boolean; /** furniture (tags, counters): ignore the user layout */ noLay?: boolean; rot?: number; sx?: number; sy?: number; fill?: string; stroke?: string; sw?: number; alpha?: number; track?: number; align?: 'c' | 'l'; per?: (i: number, n: number, ch: string) => LetterFx | undefined }
/** a word-level behaviour layered on whatever the template does: pure in the beat clock, so every frame is reproducible */
function behave(f: KF, b: WordEdit['b'], size: number, cy: number, o: WordOpts): { size: number; cy: number; o: WordOpts } {
  const k = Math.exp(-6 * f.frac) * f.e, base = o.per;
  const join = (own: (i: number, n: number, ch: string) => LetterFx | undefined): WordOpts => ({ ...o, per: base ? (i, n, ch) => { const a = base(i, n, ch) || {}, c = own(i, n, ch) || {}; return { ...a, ...c, dx: (a.dx || 0) + (c.dx || 0), dy: (a.dy || 0) + (c.dy || 0), rot: (a.rot || 0) + (c.rot || 0) }; } : own });
  switch (b) {
    case 'pulse': return { size: size * (1 + 0.2 * k), cy, o };
    case 'bounce': return { size, cy: cy - size * 0.32 * Math.sin(Math.PI * Math.min(1, f.frac * 1.7)), o: { ...o, sy: (o.sy ?? 1) * (1 - 0.1 * Math.max(0, Math.sin(Math.PI * Math.min(1, f.frac * 1.7 + 0.85)))) } };
    case 'shake': { const a = size * 0.035 * (0.35 + k); return { size, cy: cy + Math.sin(f.t * 61) * a, o: { ...o, rot: (o.rot || 0) + Math.sin(f.t * 47) * 0.02 * (0.4 + k), track: o.track } }; }
    case 'float': return { size, cy: cy + Math.sin(f.t * 1.7) * size * 0.07, o: { ...o, rot: (o.rot || 0) + Math.sin(f.t * 1.1) * 0.035 } };
    case 'wave': return { size, cy, o: join((i, n) => ({ dy: Math.sin(f.beat * Math.PI * 0.5 + (i / Math.max(1, n)) * 6) * size * 0.11 })) };
    case 'spin': return { size, cy, o: { ...o, rot: (o.rot || 0) + (f.step % 2 ? 1 : -1) * 0.34 * Math.exp(-5 * f.frac) * f.e } };
    case 'jitter': return { size, cy, o: join((i) => ({ dx: Math.sin(f.t * 37 + i * 5.1) * size * 0.02, dy: Math.cos(f.t * 41 + i * 3.3) * size * 0.025, rot: Math.sin(f.t * 29 + i * 2.1) * 0.05 })) };
    case 'glitch': { const tick = Math.floor(f.t * 12); return { size, cy, o: join((i, n) => { const r = hh(tick, i, 7); return r > 0.82 ? { dx: (hh(tick, i, 3) - 0.5) * size * 0.28, alpha: 0.55 + 0.45 * hh(tick, i, 5) } : r < 0.04 && n > 1 ? { dy: -size * 0.12 } : undefined; }) }; }
    default: return { size, cy, o };
  }
}
/**
 * The transform that carries decoration drawn around a word (rings, highlighter, brackets, underline, masks) to wherever
 * the layout sliders and that word's edit put it. Null when the word is hidden, identity when nothing moved it.
 */
export function follow(f: KF, word: string, cx: number, cy: number, size: number): M | null {
  let x = cx, y = cy, k = 1, rot = 0; const L = f.lay;
  if (L && size >= f.S * 0.06) { const dx = (cx - f.W / 2) * L.s, dy = (cy - f.H / 2) * L.s, c = Math.cos(L.r), s = Math.sin(L.r); x = f.W / 2 + dx * c - dy * s + L.x; y = f.H / 2 + dx * s + dy * c + L.y; k = L.s; rot = L.r; }
  const e = f.ed?.[f.pk?.get(word) ?? f.words.indexOf(word)];
  if (e) { if (e.h) return null; x += e.dx * f.W; y += e.dy * f.H; k *= e.s; rot += (e.r * Math.PI) / 180; }
  return mul(mul(mul(mT(x, y), mR(rot)), mS(k)), mT(-cx, -cy));
}
/** draws decoration that belongs to a word, moved with it (see follow) */
export function withWord(f: KF, word: string, cx: number, cy: number, size: number, draw: (b: KF['B']) => void): void {
  if (!f.lay && !f.ed) { draw(f.B); return; }
  const m = follow(f, word, cx, cy, size); if (m) f.B.group({ m }, draw);
}
/** one word as outlines under any affine transform; cx is the centre (or the left edge with align 'l'), cy the vertical middle of the capitals */
export function drawWord(f: KF, word: string, cx: number, cy: number, size: number, o: WordOpts = {}): void {
  const L = f.lay;
  if (L && !o.noLay && size >= f.S * 0.06) { const dx = (cx - f.W / 2) * L.s, dy = (cy - f.H / 2) * L.s, c = Math.cos(L.r), s = Math.sin(L.r); cx = f.W / 2 + dx * c - dy * s + L.x; cy = f.H / 2 + dx * s + dy * c + L.y; size *= L.s; o = { ...o, rot: (o.rot || 0) + L.r }; }
  let idx = -1;
  if (f.ed && !o.noLay && !o.deco) {
    idx = f.pk?.get(word) ?? f.words.indexOf(word);
    // a decoded or scrambled word is not the picked string, but it has the same length: it belongs to the last pick
    if (idx < 0 && f.pk) { const k = f.pk.get('\0'); if (k !== undefined && [...f.words[k]].length === [...word].length) idx = k; }
    const e = idx >= 0 ? f.ed[idx] : undefined;
    if (e) {
      if (e.h) return;
      cx += e.dx * f.W; cy += e.dy * f.H; size *= e.s; const R = (e.r * Math.PI) / 180; if (R) o = { ...o, rot: (o.rot || 0) + R };
      if (e.c !== 'auto') o = { ...o, fill: f.pal[e.c] };
      if (e.b !== 'none') { const w = behave(f, e.b, size, cy, o); size = w.size; cy = w.cy; o = w.o; }
    }
  }
  if (!(size > 0.5) || size > 6 * Math.max(f.W, f.H) || !Number.isFinite(cx + cy + size)) return;
  const { fonts, font } = f, ch = [...word], track = (o.track || 0) * size, ws = ch.map(c => fonts.width(font, c) * size);
  const total = ws.reduce((a, b) => a + b, 0) + track * Math.max(0, ch.length - 1), base = mul(mul(mT(cx, cy), mR(o.rot || 0)), mS(o.sx ?? 1, o.sy ?? 1));
  if (f.hits && idx >= 0 && idx < K_MAX_WORDS) {
    const x0 = o.align === 'l' ? 0 : -total / 2, hh = size * 0.42, cm = f.cm, pts: number[] = [];
    for (const [px, py] of [[x0, -hh], [x0 + total, -hh], [x0 + total, hh], [x0, hh]]) { let X = base[0] * px + base[2] * py + base[4], Y = base[1] * px + base[3] * py + base[5]; if (cm) { const nx = cm[0] * X + cm[2] * Y + cm[4]; Y = cm[1] * X + cm[3] * Y + cm[5]; X = nx; } pts.push(X, Y); }
    f.hits.push({ i: idx, p: pts as WordHit['p'], c: [(pts[0] + pts[4]) / 2, (pts[1] + pts[5]) / 2] });
  }
  let x = o.align === 'l' ? 0 : -total / 2;
  ch.forEach((c, i) => {
    const w = ws[i], fx = o.per?.(i, ch.length, c) || {};
    let m = mul(base, mT(x + w / 2 + (fx.dx || 0), fx.dy || 0));
    const r = size * 1.1 * Math.max(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3])) * (fx.sc ?? 1); // letters that are fully off-screen are skipped (also keeps SVG small)
    if (m[4] + r < 0 || m[4] - r > f.W || m[5] + r < 0 || m[5] - r > f.H) { x += w + track; return; }
    if (fx.rot) m = mul(m, mR(fx.rot)); if (fx.sc != null) m = mul(m, mS(fx.sc)); if (fx.sx != null || fx.sy != null) m = mul(m, mS(fx.sx ?? 1, fx.sy ?? 1));
    const adv = fonts.glyph(font, c).adv * size; m = mul(mul(m, mT(-adv / 2, size * 0.36)), mS(size / 1000));
    const fill = fx.fill ?? o.fill, stroke = fx.stroke ?? o.stroke;
    f.B.glyphM(font, c, m, { fill: fill ?? (stroke ? undefined : f.pal.fg), stroke, sw: o.sw, alpha: fx.alpha ?? o.alpha }); x += w + track;
  });
}
/** four small squares, one per beat of the bar */
export function hud(f: KF, col = f.pal.fg) {
  const { B, W, H, S } = f, s = S * 0.018, gap = s * 1.8, x0 = W / 2 - gap * 1.5 - s / 2, y = H - S * 0.05;
  for (let i = 0; i < 4; i++) { B.alpha(i === f.inBar ? 0.95 : 0.25); B.rect(x0 + i * gap, y, s, s, col); } B.alpha(1);
}
