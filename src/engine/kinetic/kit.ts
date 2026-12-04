import type { Backend } from '@/engine/draw/backend';
import type { FontStore } from '@/engine/core/fonts';
import type { FontId } from '@/engine/config/settings';
import { lum } from '@/engine/core/color';
import { hash1 } from '@/engine/core/rng';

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
  id: string; label: string; desc: string; group: string; font: FId; /** extra typefaces the template draws with, so the UI can preload them */ extra?: FId[];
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
  /** user layout for hero text: scale about the centre, offset in px, tilt in radians. Small furniture (tags, counters) ignores it. */ lay?: { s: number; x: number; y: number; r: number };
}
export const pick = (f: KF, i: number) => f.words[((i % f.words.length) + f.words.length) % f.words.length];
export const wordEm = (f: KF, word: string, track = 0) => { const c = [...word]; let w = 0; for (const ch of c) w += f.fonts.width(f.font, ch); return w + track * Math.max(0, c.length - 1); };
/** font size so a word of `em` ems fits `maxW` wide and capitals fit `maxH` tall */
export const fit = (em: number, maxW: number, maxH: number) => Math.min(maxW / Math.max(0.1, em), maxH / 0.75);
/** the palette colour (text or background) that reads best on `col` */
export const inkOn = (f: KF, col: string) => (Math.abs(lum(col) - lum(f.pal.fg)) > Math.abs(lum(col) - lum(f.pal.bg)) ? f.pal.fg : f.pal.bg);

export interface LetterFx { dx?: number; dy?: number; rot?: number; sc?: number; sx?: number; sy?: number; alpha?: number; fill?: string; stroke?: string }
export interface WordOpts { /** furniture (tags, counters): ignore the user layout */ noLay?: boolean; rot?: number; sx?: number; sy?: number; fill?: string; stroke?: string; sw?: number; alpha?: number; track?: number; align?: 'c' | 'l'; per?: (i: number, n: number, ch: string) => LetterFx | undefined }
/** one word as outlines under any affine transform; cx is the centre (or the left edge with align 'l'), cy the vertical middle of the capitals */
export function drawWord(f: KF, word: string, cx: number, cy: number, size: number, o: WordOpts = {}): void {
  const L = f.lay;
  if (L && !o.noLay && size >= f.S * 0.06) { const dx = (cx - f.W / 2) * L.s, dy = (cy - f.H / 2) * L.s, c = Math.cos(L.r), s = Math.sin(L.r); cx = f.W / 2 + dx * c - dy * s + L.x; cy = f.H / 2 + dx * s + dy * c + L.y; size *= L.s; o = { ...o, rot: (o.rot || 0) + L.r }; }
  if (!(size > 0.5) || size > 6 * Math.max(f.W, f.H) || !Number.isFinite(cx + cy + size)) return;
  const { fonts, font } = f, ch = [...word], track = (o.track || 0) * size, ws = ch.map(c => fonts.width(font, c) * size);
  const total = ws.reduce((a, b) => a + b, 0) + track * Math.max(0, ch.length - 1), base = mul(mul(mT(cx, cy), mR(o.rot || 0)), mS(o.sx ?? 1, o.sy ?? 1));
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
