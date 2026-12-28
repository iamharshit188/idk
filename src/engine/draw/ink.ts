import { TAU, easeOut, spring, clamp } from '@/engine/core/rng';
import { rangePts, type Pt } from '@/engine/core/geom';
import type { Backend } from '@/engine/draw/backend';
import type { Palette } from '@/engine/config/palettes';
import type { BloomEl } from '@/engine/core/types';

/**
 * Drawn flowers for the flat finish: one solid colour, petals parted by a cut of the background, and fine inked detail in the line colour,
 * so every species reads like the line-drawn rose. Same contract as blooms.ts: (cx,cy) centre, R radius, a ms since opening.
 */
type Fn = (B: Backend, C: Palette, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number) => void;
const open = (a: number) => clamp(spring(a / 1000, 8, 14), 0, 1.12);
const thin = (R: number, k = 0.038) => Math.max(0.7, R * k);
const at = (cx: number, cy: number, ang: number, d: number): Pt => [cx + Math.cos(ang) * d, cy + Math.sin(ang) * d];
const draw = (B: Backend, P: Pt[], u: number, col: string, w: number) => { if (u > 0.02) B.stroke(rangePts(P, 0, Math.min(1, u)), col, w); };

/** a petal from the centre outwards: `round` 0 comes to a point, 1 ends in a broad wavy lip */
function leafShape(cx: number, cy: number, ang: number, len: number, wid: number, round: number, ph: number, n = 12): Pt[] {
  const c = Math.cos(ang), s = Math.sin(ang), L: Pt[] = [], Rr: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, half = wid * Math.sin(Math.PI * Math.pow(u, 0.5 + round * 0.55)) * (1 - round * 0.12) + wid * round * 0.55 * u * u * u;
    const x = u * len * (1 + round * 0.04 * Math.sin(u * 9 + ph));
    L.push([cx + c * x - s * half, cy + s * x + c * half]); Rr.push([cx + c * x + s * half, cy + s * x - c * half]);
  }
  if (round > 0) for (let i = 1; i < 6; i++) { const v = i / 6, y = wid * round * 0.55 * (1 - 2 * v), x = len * (1 + 0.07 * round * Math.sin(v * Math.PI * 3 + ph) + 0.08 * round * Math.sin(v * Math.PI)); L.push([cx + c * x - s * y, cy + s * x + c * y]); }
  return L.concat(Rr.reverse());
}
/** a petal, its cut edge, and a few veins that run most of the way out */
function petalInk(B: Backend, C: Palette, cx: number, cy: number, ang: number, len: number, wid: number, round: number, ph: number, R: number, veins: number, fill = C.flower, ink = C.line) {
  const P = leafShape(cx, cy, ang, len, wid, round, ph);
  B.fill(P, fill);
  if (R < 9) return;
  B.stroke([...P, P[0]], C.bg, thin(R, 0.035));
  for (let k = 0; k < veins; k++) { const off = veins === 1 ? 0 : (k / (veins - 1) - 0.5) * 2, reach = len * (off ? 0.6 : 0.76); B.line(at(cx, cy, ang + off * 0.08, len * 0.3), at(cx, cy, ang + off * Math.atan2(wid * 0.62, reach), reach), ink, thin(R, 0.028)); }
}
function ring(cx: number, cy: number, r: number, scallops: number, amp: number, ph: number, from = 0, span = TAU): Pt[] {
  const P: Pt[] = [], n = Math.max(12, Math.round((scallops * 7 * span) / TAU));
  for (let i = 0; i <= n; i++) { const t = from + (i / n) * span, k = 1 + amp * Math.abs(Math.sin((t * scallops) / 2 + ph)); P.push(at(cx, cy, t, r * k)); }
  return P;
}
/** a heart of stamens: a disc, an inked ring and dots around it */
function stamens(B: Backend, C: Palette, cx: number, cy: number, R: number, a: number, ph: number, size: number, n = 11) {
  const c = easeOut((a - 320) / 320); if (c <= 0) return;
  B.circle(cx, cy, R * size * c, C.stem);
  if (R < 10) return;
  B.stroke(ring(cx, cy, R * size * 0.55 * c, 6, 0.08, ph), C.line, thin(R, 0.03));
  for (let i = 0; i < n; i++) { const t = (i / n) * TAU + ph, p = at(cx, cy, t, R * (size + 0.14) * c); B.line(at(cx, cy, t, R * size * c), p, C.line, thin(R, 0.022)); B.circle(p[0], p[1], thin(R, 0.036), C.line); }
}

const whorl = (n: number, len: number, wid: number, round: number, veins: number, heart: number, step = 60): Fn => (B, C, e, cx, cy, R, rot, a) => {
  for (let i = 0; i < n; i++) { const s = open(a - i * step); if (s > 0.001) petalInk(B, C, cx, cy, rot + (i / n) * TAU + e.ph1 * 0.1, R * len * s, R * wid * s, round, e.ph1 + i, R, veins); }
  if (heart) stamens(B, C, cx, cy, R, a, e.ph2, heart);
};
const double = (n: number, len: number, wid: number, round: number): Fn => (B, C, e, cx, cy, R, rot, a) => {
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) {
    const s = open(a - k * 190 - i * 34); if (s <= 0.001) continue;
    petalInk(B, C, cx, cy, rot + ((i + k * 0.5) / n) * TAU + e.ph1 * 0.06, R * len * (k ? 0.64 : 1) * s, R * wid * (k ? 0.8 : 1) * s, round, e.ph2 + i, R, 1);
  }
  stamens(B, C, cx, cy, R, a, e.ph2, 0.17, 9);
};

/** petals folded into one another: a scalloped head with inked ridges closing on a tight heart */
const peony: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a); if (s <= 0.001) return;
  const head = ring(cx, cy, R * 0.94 * s, 9, 0.12, e.ph1); B.fill(head, C.flower);
  if (R < 9) return;
  const layers: [number, number, number, number][] = [[0.7, 4, 0.1, 0.07], [0.46, 3, -0.08, -0.04], [0.25, 3, 0.02, 0.05]];
  layers.forEach(([r, parts, dx, dy], i) => {
    const u = easeOut((a - 160 - i * 130) / 420);
    for (let p = 0; p < parts; p++) draw(B, ring(cx + dx * R, cy + dy * R, r * R * s, parts * 3, 0.13, e.ph2 + p, rot + e.ph1 + i * 1.1 + (p / parts) * TAU, (TAU / parts) * 0.74), u, C.line, thin(R));
  });
  const k = easeOut((a - 560) / 340), sp: Pt[] = [];
  for (let i = 0; i <= 26; i++) { const u = i / 26; sp.push(at(cx, cy, e.ph1 + u * TAU * 1.6, R * 0.14 * u)); }
  draw(B, sp, k, C.line, thin(R));
};
const tulip: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a); if (s <= 0.001) return;
  const up = -Math.PI / 2 + rot * 0.4, by = at(cx, cy, up + Math.PI, R * 0.62);
  for (const [off, len, wid] of [[-0.5, 1.5, 0.4], [0.5, 1.5, 0.4], [0, 1.66, 0.44]]) {
    petalInk(B, C, by[0], by[1], up + off * s, R * len * s, R * wid * s, 0, e.ph1, R, 0);
    if (R >= 9) { const P: Pt[] = []; for (let i = 0; i <= 10; i++) { const u = 0.2 + (i / 10) * 0.62; P.push(at(by[0], by[1], up + off * s + Math.sin(u * 3) * 0.07 * (off || 1), R * len * s * u)); } draw(B, P, easeOut((a - 300) / 420), C.line, thin(R)); }
  }
};
const hydrangea: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const n = 12;
  for (let i = 0; i < n; i++) {
    const s = open(a - i * 48); if (s <= 0.001) continue;
    const t = i * 2.39996 + rot, d = R * 0.82 * Math.sqrt((n - 1 - i) / n), p = at(cx, cy, t, d), r = R * 0.38 * s, th = e.ph1 + i * 0.7;
    const F: Pt[] = []; for (let k = 0; k <= 32; k++) { const q = (k / 32) * TAU; F.push(at(p[0], p[1], q + th, r * (0.66 + 0.4 * Math.pow(Math.abs(Math.cos(q * 2)), 0.55)))); }
    B.fill(F, C.flower);
    if (R < 12) continue;
    B.stroke(F, C.bg, thin(R, 0.032));
    for (let k = 0; k < 2; k++) B.line(at(p[0], p[1], th + k * Math.PI / 2, r * 0.42), at(p[0], p[1], th + k * Math.PI / 2 + Math.PI, r * 0.42), C.line, thin(R, 0.022));
    B.circle(p[0], p[1], thin(R, 0.04), C.stem);
  }
};
/** a trumpet seen face on: five soft points, a rib down to each and a scalloped throat */
const trumpet = (sharp: number, throat: number): Fn => (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a); if (s <= 0.001) return;
  const P: Pt[] = [], th = rot + e.ph1 * 0.2;
  for (let i = 0; i <= 60; i++) { const q = (i / 60) * TAU; P.push(at(cx, cy, q + th, R * s * (1 - sharp + sharp * Math.pow(Math.abs(Math.cos(q * 2.5)), 2.2)))); }
  B.fill(P, C.flower);
  if (R < 9) return;
  const u = easeOut((a - 220) / 420);
  for (let i = 0; i < 5; i++) { const t = th + (i / 5) * TAU; draw(B, [at(cx, cy, t, R * throat * s), at(cx, cy, t, R * 0.86 * s)], u, C.line, thin(R)); }
  draw(B, ring(cx, cy, R * throat * s, 5, 0.22, th), u, C.line, thin(R));
  stamens(B, C, cx, cy, R, a, e.ph2, throat * 0.4, 5);
};
const sunflower: Fn = (B, C, e, cx, cy, R, rot, a) => {
  for (let i = 0; i < 16; i++) { const s = open(a - i * 26); if (s > 0.001) petalInk(B, C, cx, cy, rot + (i / 16) * TAU + e.ph1 * 0.05, R * 1.08 * s, R * 0.19 * s, 0, e.ph1 + i, R, 1); }
  const c = easeOut((a - 420) / 300); if (c <= 0) return;
  B.circle(cx, cy, R * 0.46 * c, C.stem);
  if (R < 10) return;
  B.stroke(ring(cx, cy, R * 0.46 * c, 14, 0.07, e.ph2), C.line, thin(R, 0.028));
  const n = Math.floor(30 * easeOut((a - 520) / 600));
  for (let i = 0; i < n; i++) { const p = at(cx, cy, i * 2.39996 + e.ph2, R * 0.37 * Math.sqrt((i + 0.5) / 30)); B.circle(p[0], p[1], Math.max(0.5, R * 0.028), C.line); }
};
const hibiscus: Fn = (B, C, e, cx, cy, R, rot, a) => {
  for (let i = 0; i < 5; i++) { const s = open(a - i * 70); if (s > 0.001) petalInk(B, C, cx, cy, rot + (i / 5) * TAU + e.ph1 * 0.05, R * 0.94 * s, R * 0.52 * s, 0.9, e.ph1 + i, R, 3); }
  const c = easeOut((a - 360) / 380); if (c <= 0) return;
  const tip = at(cx, cy, rot - 0.9, R * 1.02 * c);
  B.line([cx, cy], tip, C.line, thin(R, 0.07));
  for (let i = 0; i < 5; i++) { const p = at(tip[0], tip[1], i * 1.26 + e.ph2, R * 0.12 * c); B.circle(p[0], p[1], Math.max(0.6, R * 0.055), C.line); }
  B.circle(cx, cy, R * 0.13 * c, C.stem);
};

export const INK: Record<string, Fn> = {
  daisy: double(11, 1.02, 0.2, 0.6), aster: double(14, 1.08, 0.11, 0.2), dahlia: double(10, 1.04, 0.24, 0),
  anemone: whorl(6, 0.98, 0.46, 0.85, 3, 0.26), poppy: whorl(4, 0.96, 0.6, 1, 4, 0.22, 80), buttercup: whorl(5, 0.9, 0.46, 0.75, 3, 0.18),
  magnolia: whorl(7, 1.08, 0.34, 0.25, 2, 0.14), cherry: whorl(5, 1, 0.42, 0.55, 1, 0.12, 70), lily: whorl(6, 1.2, 0.24, 0, 1, 0.1, 70),
  peony, tulip, hydrangea, sunflower, hibiscus, gentian: trumpet(0.42, 0.3), moonflower: trumpet(0.12, 0.34)
};
