import { hash1 } from '@/engine/core/rng';
import type { FontStore } from '@/engine/core/fonts';
import type { FontId } from '@/engine/config/settings';

/**
 * The motion-design toolkit behind the kinetic templates: the pieces an After Effects artist reaches for.
 * Everything is a pure function of time, so a frame can be rendered at any instant (that is what makes real motion blur possible).
 */
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const remap = (v: number, a: number, b: number, c = 0, d = 1) => lerp(c, d, clamp01((v - a) / (b - a || 1)));
/** progress 0..1 of a tween that starts at t0 and lasts dur */
export const tw = (t: number, t0: number, dur: number) => clamp01((t - t0) / (dur || 1));

/** CSS-style cubic bezier (the same curve family as AE's graph editor handles) */
export function bez(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t: number) => ((ax * t + bx) * t + cx) * t, Y = (t: number) => ((ay * t + by) * t + cy) * t, dX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0; if (x >= 1) return 1; let t = x;
    for (let i = 0; i < 6; i++) { const e = X(t) - x, d = dX(t); if (Math.abs(e) < 1e-5) return Y(t); if (Math.abs(d) < 1e-6) break; t -= e / d; }
    let lo = 0, hi = 1; t = x; for (let i = 0; i < 24; i++) { const e = X(t); if (Math.abs(e - x) < 1e-5) break; if (e < x) lo = t; else hi = t; t = (lo + hi) / 2; } return Y(t);
  };
}
export const ease = {
  /** AE "Easy Ease" */ io: bez(0.42, 0, 0.58, 1),
  /** slow in, very slow out: the premium title curve */ cine: bez(0.65, 0, 0.12, 1),
  /** hard stop */ out: bez(0.16, 1, 0.3, 1),
  /** fast launch, long settle */ expo: bez(0.05, 0.9, 0.1, 1),
  /** accelerating exit */ in: bez(0.7, 0, 0.84, 0),
  /** snap with overshoot */ back: bez(0.34, 1.56, 0.64, 1),
  /** violent overshoot */ boing: bez(0.2, 2.2, 0.4, 1),
  /** anticipate then go */ anti: bez(0.68, -0.6, 0.32, 1.6),
};
/** damped spring that starts at 0 and settles on 1 (freq in oscillations over t=0..1, damp = decay rate) */
export const spring = (t: number, freq = 2.2, damp = 5.5) => (t <= 0 ? 0 : t >= 1.6 ? 1 : 1 - Math.exp(-damp * t) * Math.cos(Math.PI * 2 * freq * t));
/** hits 1 at the instant t=0 and decays: the "kick" that drives camera punches and flashes */
export const kick = (frac: number, k = 7) => Math.exp(-k * Math.max(0, frac));
/** triangle wave 0..1..0 */
export const tri = (x: number) => 1 - Math.abs(2 * (x - Math.floor(x)) - 1);

/** smooth 1-D value noise in 0..1 (the engine behind wiggle()) */
export function noise(x: number, seed = 0) {
  const i = Math.floor(x), u = x - i, s = u * u * (3 - 2 * u), a = hash1(i * 12.9898 + seed * 78.233), b = hash1((i + 1) * 12.9898 + seed * 78.233);
  return a + (b - a) * s;
}
/** AE's wiggle(freq, amp): smooth random in -amp..amp */
export const wiggle = (t: number, freq: number, amp: number, seed = 0) => (noise(t * freq, seed) * 2 - 1) * amp;
export const rnd = (...n: number[]) => hash1(n.reduce((a, b) => a * 31.7 + b * 12.9898 + 0.5, 1));

export type Order = 'start' | 'end' | 'center' | 'edges' | 'random';
/** where letter i sits in the stagger order, 0..1 (AE range selector "based on characters" + shape) */
export function orderOf(i: number, n: number, mode: Order, seed = 0) {
  if (n <= 1) return 0; const u = i / (n - 1);
  switch (mode) { case 'end': return 1 - u; case 'center': return Math.abs(u - 0.5) * 2; case 'edges': return 1 - Math.abs(u - 0.5) * 2; case 'random': return rnd(i, seed); default: return u; }
}
/**
 * Local progress of letter i when the whole line moves from 0 to p. spread 0 = all together, 1 = fully sequential.
 * This is the "offset" a text animator's range selector sweeps across the letters.
 */
export const stag = (i: number, n: number, p: number, spread = 0.6, mode: Order = 'start', seed = 0) => clamp01(p * (1 + spread) - orderOf(i, n, mode, seed) * spread);

const SET = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789#%&@$+=<>/\\';
const cache = new WeakMap<FontStore, Map<string, string>>();
/** characters of the scramble alphabet the font can really draw */
export function scrambleSet(fonts: FontStore, font: FontId) {
  let m = cache.get(fonts); if (!m) { m = new Map(); cache.set(fonts, m); }
  let s = m.get(font); if (!s) { s = [...SET].filter(c => fonts.covers(font, c)).join('') || 'X'; m.set(font, s); } return s;
}
/** "Decrypt" text effect: each letter flickers through random characters until its turn, then locks to the real one. p is the line progress 0..1. */
export function decode(fonts: FontStore, font: FontId, word: string, p: number, t: number, seed = 0, fps = 22, spread = 0.7) {
  if (p >= 1) return word; const set = scrambleSet(fonts, font), ch = [...word], tick = Math.floor(t * fps);
  return ch.map((c, i) => (/\s/.test(c) || stag(i, ch.length, p, spread) >= 1 ? c : set[Math.floor(hash1(tick * 7.31 + i * 3.7 + seed) * set.length)])).join('');
}

/** decode(), except while the word editor is measuring or showing a frame (hits is set): then the word is shown readable, never as scramble */
export const decodeF = (f: { fonts: FontStore; font: FontId; hits?: unknown }, word: string, p: number, t: number, seed = 0, fps = 22, spread = 0.7) => (f.hits ? word : decode(f.fonts, f.font, word, p, t, seed, fps, spread));

/** how hard each bar of a four-bar phrase hits: the downbeat of a phrase is the drop, the last bar builds. Shared by the song form and the picture. */
const FORM = [1, 0.2, 0.2, 0.7] as const;
export const formGain = (bar: number) => 0.92 + 0.18 * FORM[((bar % 4) + 4) % 4];
