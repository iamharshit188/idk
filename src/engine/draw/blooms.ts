import { TAU, easeOut, spring, clamp } from '@/engine/core/rng';
import { ellipse, petal, notched, rangePts, type Pt } from '@/engine/core/geom';
import { CanvasBackend, type Backend } from '@/engine/draw/backend';
import type { Palette } from '@/engine/config/palettes';
import type { BloomEl } from '@/engine/core/types';
import type { BloomId } from '@/engine/config/settings';

import { kin } from '@/engine/core/color';
import * as X from '@/engine/draw/blooms2';
import { drawPlain, drawReal, REAL } from '@/engine/draw/real';
import { FinishBackend } from '@/engine/draw/finish';
import { INK } from '@/engine/draw/ink';
import type { MixId } from '@/engine/config/settings';
export type BloomKind = Exclude<BloomId, MixId>;
/** kind, share, and for the lifelike finish which palette colour it takes: 0 flower, 1 and 2 companions, 3 near white (default: by position, daisies white) */
type Mix = [BloomKind, number, (0 | 1 | 2 | 3)?][];
const MIXES: Record<MixId, Mix> = {
  mixed: [['rose', 0.3], ['daisy', 0.12], ['tulip', 0.1], ['aster', 0.1], ['cherry', 0.1], ['lily', 0.08], ['lotus', 0.07], ['sunflower', 0.08], ['dandelion', 0.05]],
  'mix-spring': [['cherry', 0.3], ['tulip', 0.25], ['daisy', 0.25], ['lily', 0.1], ['dandelion', 0.1]],
  'mix-forest': [['maple', 0.4], ['mushroom', 0.3], ['berry', 0.2], ['poppy', 0.1]],
  'mix-winter': [['snowflake', 0.55], ['crystal', 0.25], ['berry', 0.2]],
  'mix-sea': [['coral', 0.3], ['jellyfish', 0.25], ['shell', 0.2], ['starfish', 0.25]],
  'mix-cosmos': [['star', 0.45], ['planet', 0.25], ['crystal', 0.3]],
  'mix-sweet': [['heart', 0.4], ['lollipop', 0.35], ['cherry', 0.15], ['berry', 0.1]],
  'mix-conservatory': [['peony', 0.4, 0], ['rose', 0.25, 1], ['hydrangea', 0.2, 2], ['daisy', 0.15, 3]],
  'mix-harvest': [['sunflower', 0.45, 0], ['daisy', 0.3, 2], ['poppy', 0.25, 1]],
  'mix-bluehour': [['anemone', 0.6, 0], ['hydrangea', 0.25, 1], ['cherry', 0.15, 2]],
  'mix-herbarium': [['poppy', 0.35, 0], ['cherry', 0.3, 1], ['daisy', 0.2, 3], ['anemone', 0.15, 2]],
  'mix-white': [['rose', 0.4, 0], ['daisy', 0.25, 3], ['anemone', 0.35, 1]],
  'mix-stilllife': [['peony', 0.35, 0], ['tulip', 0.35, 1], ['rose', 0.3, 2]],
  'mix-october': [['maple', 0.4, 0], ['dahlia', 0.35, 1], ['maple', 0.25, 2]],
  'mix-alpine': [['gentian', 0.4, 0], ['buttercup', 0.3, 1], ['daisy', 0.3, 2]],
  'mix-rainy': [['rose', 0.55, 0], ['hydrangea', 0.3, 2], ['buttercup', 0.15, 1]],
  'mix-woodland': [['fiddlehead', 0.34, 0], ['anemone', 0.36, 0], ['mushroom', 0.3, 1]],
  'mix-desert': [['cactus', 0.55, 0], ['poppy', 0.28, 1], ['daisy', 0.17, 2]],
  'mix-coast': [['thrift', 0.6, 0], ['daisy', 0.25, 1], ['gentian', 0.15, 2]],
  'mix-tropic': [['hibiscus', 0.5, 0], ['strelitzia', 0.3, 1], ['orchid', 0.2, 2]]
};
export function kindFor(style: BloomId, kr: number): BloomKind {
  const mix = Object.prototype.hasOwnProperty.call(MIXES, style) ? MIXES[style as MixId] : null;
  if (!mix) return style as BloomKind;
  let a = 0; for (const [k, w] of mix) { a += w; if (kr < a) return k; }
  return mix[0][0];
}
/** the palette slot a bloom takes in the lifelike finish. A single species with companion colours mixes a few of them in. */
export function slotFor(style: BloomId, e: Pick<BloomEl, 'kr' | 'ph1'>, C: Palette): number {
  const mix = Object.prototype.hasOwnProperty.call(MIXES, style) ? MIXES[style as MixId] : null;
  if (!mix) { const u = (e.ph1 * 3.77) % 1; const w = !C.acc || u < 0.62 ? 0 : u < 0.82 ? 1 : 2; return w && kin(C.flower, C.acc![w - 1]) ? w : 0; }
  let a = 0; for (let i = 0; i < mix.length; i++) { a += mix[i][1]; if (e.kr < a) return mix[i][2] ?? (mix[i][0] === 'daisy' ? 3 : i % 3); }
  return 0;
}
/** a bloom in the lifelike finish; kinds without their own artwork get the shaded version of the plain one */
export function drawBloomReal(B: Backend, C: Palette, style: BloomId, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number, lite = false) {
  const kind = kindFor(style, e.kr); if (Object.prototype.hasOwnProperty.call(REAL, kind)) drawReal(B, C, kind, slotFor(style, e, C), e, cx, cy, R, rot, a, lite); else { B.alpha(1); drawBloom(lite ? B : new FinishBackend(B, 'real', C.bg, R * 6), C, kind, e, cx, cy, R, rot, a, null); }
}
const stroke = (B: Backend, P: Pt[], a: number, b: number, col: string, w: number) => { if (b > a) B.stroke(rangePts(P, a, b), col, w); };

function rose(B: Backend, C: Palette, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number, tl: [number, number] | null) {
  const cr = Math.cos(rot), sr = Math.sin(rot), tm = tl ? Math.hypot(tl[0], tl[1]) : 0, ux = tm ? tl![0] / tm : 0, uy = tm ? tl![1] / tm : 0, sq = -0.28 * tm;
  const T = (x: number, y: number, z = 0): Pt => { let dx = x * cr - y * sr, dy = x * sr + y * cr; if (tm) { const k = (dx * ux + dy * uy) * sq; dx += k * ux + tl![0] * R * z; dy += k * uy + tl![1] * R * z; } return [cx + dx, cy + dy]; };
  const P = [[0, -0.36, 0.56, 0.54, 0, 0, 0], [-0.5, -0.06, 0.6, 0.6, -0.35, 0, 0], [0.52, -0.06, 0.6, 0.6, 0.35, 0, 0], [-0.42, 0.3, 0.62, 0.48, 0.2, 0.12, 1], [0.47, 0.3, 0.62, 0.48, -0.2, 0.12, 1], [0.05, 0.42, 0.56, 0.38, 0, 0.14, 0]];
  const lw = Math.max(0.8, R * 0.045), st = 85;
  P.forEach((q, i) => {
    const s = spring((a - i * st) / 1000, 8, 14); if (s <= 0.001) return;
    const ang = q[4] + (1 - Math.min(1, s)) * (q[0] < 0 ? 0.5 : -0.5), ca = Math.cos(ang), sa = Math.sin(ang);
    const pt = (th: number): Pt => { const rr = 1 + 0.08 * Math.sin(3 * th + e.ph1 + i) + 0.04 * Math.sin(5 * th + e.ph2), lx = Math.cos(th) * q[2] * rr, ly = Math.sin(th) * q[3] * rr, px = q[0] + lx * ca - ly * sa, py = q[1] + lx * sa + ly * ca; return T(px * s * R, (0.5 + (py - 0.5) * s) * R, q[5]); };
    const pts: Pt[] = []; for (let k = 0; k < 26; k++) pts.push(pt((k / 26) * TAU));
    B.fill(pts, C.flower);
    if (q[6] && R >= 12 && s > 0.4) { const arc: Pt[] = []; for (let k = 0; k <= 14; k++) arc.push(pt(Math.PI * (1.18 + (0.64 * k) / 14))); stroke(B, arc, 0, Math.min(1, (s - 0.4) / 0.5), C.line, lw * 0.8); }
  });
  const fr = easeOut((a - P.length * st - 80) / 520);
  if (fr > 0 && R > 3) {
    const sp: Pt[] = [], turns = R < 20 ? Math.min(e.turns, 1.3) : R < 32 ? e.turns * 0.8 : e.turns;
    for (let i = 0; i <= 70; i++) { const u = i / 70, th = e.ph1 + u * turns * TAU, rr = R * (0.08 + 0.57 * u); sp.push(T(Math.cos(th) * rr * 1.05, Math.sin(th) * rr * 0.72 - 0.12 * R, 0.34 - 0.24 * u)); }
    stroke(B, sp, 0, fr, C.line, lw);
    if (R >= 14) { const scl: Pt[] = []; for (let i = 0; i <= 36; i++) { const u = i / 36; scl.push(T((-0.72 + 1.5 * u) * R, 0.36 * R + 0.16 * R * Math.abs(Math.sin(u * Math.PI * 3)), 0.18)); } stroke(B, scl, 0, fr, C.line, lw); }
  }
}
function daisy(B: Backend, C: Palette, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number) {
  const n = e.n || 12;
  for (let i = 0; i < n; i++) {
    const s = spring((a - i * 50) / 1000, 8, 14); if (s <= 0.001) continue;
    const ang = rot + (i / n) * TAU + e.ph1 * 0.05, len = R * 1.05 * s;
    B.fill(ellipse(cx + Math.cos(ang) * len * 0.56, cy + Math.sin(ang) * len * 0.56, len * 0.46, R * 0.2 * (0.55 + 0.45 * Math.min(1, s)), ang, 16, 0.04, e.ph1 + i), C.flower);
  }
  const c = easeOut((a - n * 50 + 100) / 300);
  if (c > 0) { B.fill(ellipse(cx, cy, R * 0.24 * c, R * 0.24 * c, 0, 16, 0.05, e.ph2), C.line); if (R > 14) B.stroke(ellipse(cx, cy, R * 0.15 * c, R * 0.15 * c, 0, 14), C.stem, Math.max(0.8, R * 0.035)); }
}
function tulip(B: Backend, C: Palette, _e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number) {
  const s = spring(a / 1000, 7, 13); if (s <= 0.001) return;
  const op = clamp(s, 0, 1.15), by = R * 0.55, c = Math.cos(rot), sn = Math.sin(rot);
  const T = (P: Pt[]): Pt[] => P.map(([x, y]) => [cx + x * c - y * sn, cy + x * sn + y * c] as Pt);
  const L = (ang: number, len: number, wid: number) => T(petal(0, by, -Math.PI / 2 + ang, len * R * op, wid * R, 14));
  B.fill(L(-0.55, 1.65, 0.46), C.flower); B.fill(L(0.55, 1.65, 0.46), C.flower); B.fill(L(0, 1.8, 0.5), C.flower);
  if (R >= 10) { const v: Pt[] = []; for (let i = 0; i <= 8; i++) v.push([0, by - (i / 8) * 1.5 * R * op]); stroke(B, T(v), 0, easeOut((a - 280) / 400), C.line, Math.max(0.8, R * 0.05)); }
}
function aster(B: Backend, C: Palette, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number) {
  const n = 10;
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < n; i++) {
    const s = spring((a - i * 40 - ring * 160) / 1000, 8, 13); if (s <= 0.001) continue;
    const ang = rot + ((i + ring * 0.5) / n) * TAU + e.ph1 * 0.03, len = R * (ring ? 0.66 : 1.05) * s;
    B.fill(petal(cx, cy, ang, len, R * (ring ? 0.1 : 0.12), 10), ring ? C.line : C.flower);
  }
  const c = easeOut((a - 450) / 300); if (c > 0) B.fill(ellipse(cx, cy, R * 0.16 * c, R * 0.16 * c, 0, 14), C.stem);
}
function cherry(B: Backend, C: Palette, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number) {
  for (let i = 0; i < 5; i++) {
    const s = spring((a - i * 70) / 1000, 8, 13); if (s <= 0.001) continue;
    const ang = rot - Math.PI / 2 + (i / 5) * TAU + e.ph1 * 0.02, len = R * 1.05 * s;
    B.fill(notched(cx, cy, ang, len, R * 0.44, 10), C.flower);
    if (R > 12) B.line([cx + Math.cos(ang) * R * 0.1, cy + Math.sin(ang) * R * 0.1], [cx + Math.cos(ang) * len * 0.62, cy + Math.sin(ang) * len * 0.62], C.line, Math.max(0.7, R * 0.025));
  }
  const c = easeOut((a - 380) / 300);
  if (c > 0) { B.circle(cx, cy, R * 0.12 * c, C.line); if (R > 10) for (let i = 0; i < 7; i++) { const t = rot + (i / 7) * TAU, x = cx + Math.cos(t) * R * 0.3 * c, y = cy + Math.sin(t) * R * 0.3 * c; B.line([cx, cy], [x, y], C.stem, Math.max(0.6, R * 0.02)); B.circle(x, y, R * 0.04 * c, C.stem); } }
}
function lily(B: Backend, C: Palette, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number) {
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 3; i++) {
    const s = spring((a - (i + ring * 3) * 70) / 1000, 7, 12); if (s <= 0.001) continue;
    const ang = rot + ((i + ring * 0.5) / 3) * TAU + e.ph1 * 0.02, len = R * 1.25 * s;
    B.fill(petal(cx, cy, ang, len, R * (ring ? 0.2 : 0.24), 14, 0.62), ring ? C.line : C.flower);
    if (ring === 0 && R > 10) B.line([cx, cy], [cx + Math.cos(ang) * len * 0.85, cy + Math.sin(ang) * len * 0.85], C.line, Math.max(0.7, R * 0.03));
  }
  const c = easeOut((a - 480) / 350);
  if (c > 0) for (let i = 0; i < 5; i++) { const t = rot + (i / 5) * TAU + 0.3, x = cx + Math.cos(t) * R * 0.62 * c, y = cy + Math.sin(t) * R * 0.62 * c; B.line([cx, cy], [x, y], C.stem, Math.max(0.7, R * 0.025)); B.circle(x, y, R * 0.06 * c, C.stem); }
}
function lotus(B: Backend, C: Palette, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number) {
  const c = Math.cos(rot), sn = Math.sin(rot), by = R * 0.5;
  const T = (P: Pt[]): Pt[] => P.map(([x, y]) => [cx + x * c - y * sn, cy + x * sn + y * c] as Pt);
  const layers: [number, number, number, number, boolean][] = [[5, 0.46, 1.5, 0.36, false], [4, 0.32, 1.3, 0.34, true], [3, 0.2, 1.1, 0.3, false]];
  layers.forEach(([n, spread, len, wid, light], li) => {
    for (let i = 0; i < n; i++) {
      const s = spring((a - li * 140 - i * 50) / 1000, 7, 12); if (s <= 0.001) continue;
      const off = (i - (n - 1) / 2) * spread * (0.4 + 0.6 * Math.min(1, s)), ang = -Math.PI / 2 + off;
      B.fill(T(petal(0, by, ang, len * R * s, wid * R, 12, 0.7)), light ? C.line : C.flower);
      if (R > 12 && !light) B.line(T([[0, by]])[0], T([[Math.cos(ang) * len * R * 0.7 * s, by + Math.sin(ang) * len * R * 0.7 * s]])[0], C.line, Math.max(0.7, R * 0.03));
    }
  });
  const k = easeOut((a - 480) / 300); if (k > 0) B.fill(T(ellipse(0, by - R * 0.12, R * 0.16 * k, R * 0.12 * k, 0, 12)), C.stem);
  void e;
}
function sunflower(B: Backend, C: Palette, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number) {
  const n = 20;
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < n; i++) {
    const s = spring((a - i * 28 - ring * 120) / 1000, 8, 13); if (s <= 0.001) continue;
    const ang = rot + ((i + ring * 0.5) / n) * TAU + e.ph1 * 0.02;
    B.fill(petal(cx, cy, ang, R * (ring ? 0.88 : 1.08) * s, R * 0.1, 8, 0.8), ring ? C.line : C.flower);
  }
  const c = easeOut((a - 420) / 300);
  if (c > 0) {
    B.circle(cx, cy, R * 0.44 * c, C.stem);
    const cnt = Math.floor(34 * easeOut((a - 520) / 700));
    for (let i = 0; i < cnt; i++) { const rr = R * 0.4 * Math.sqrt((i + 0.5) / 34), t = i * 2.39996 + e.ph2; B.circle(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr, Math.max(0.5, R * 0.03), C.line); }
  }
}
function dandelion(B: Backend, C: Palette, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number) {
  const n = 26, w = Math.max(0.6, R * 0.022);
  for (let i = 0; i < n; i++) {
    const s = spring((a - i * 22) / 1000, 7, 10); if (s <= 0.001) continue;
    const t = rot + (i / n) * TAU + e.ph1 * 0.05, r0 = R * 0.12, r1 = R * 0.95 * s, x = cx + Math.cos(t) * r1, y = cy + Math.sin(t) * r1;
    B.line([cx + Math.cos(t) * r0, cy + Math.sin(t) * r0], [x, y], C.flower, w);
    if (R > 9) for (let k = -1; k <= 1; k++) B.line([x, y], [x + Math.cos(t + k * 0.45) * R * 0.2 * s, y + Math.sin(t + k * 0.45) * R * 0.2 * s], C.flower, w * 0.7);
  }
  B.circle(cx, cy, R * 0.12, C.stem);
}
/** kinds that keep moving once open (spinning, pulsing, twinkling): never cached */
export const RESTLESS: ReadonlySet<BloomKind> = new Set<BloomKind>(['snowflake', 'jellyfish', 'crystal', 'heart', 'star']);
/** by this age (ms) every other kind has stopped changing */
export const SETTLED = 2600;
/** how much of a change of angle a kind follows, where it is not all of it */
const TURN: Partial<Record<BloomKind, number>> = { tulip: 0.4, mushroom: 0.5, coral: 0.4, shell: 0.6, planet: 0.5, strelitzia: 0.45, magnolia: 1, orchid: 0.45, snowdrop: 0.4, wisteria: 0, hydrangea: 1 };
/** how far a kind reaches from its centre, in radii (a unit test holds every kind inside this) */
export const REACH: Partial<Record<BloomKind, number>> = { wisteria: 2.45, coral: 3, strelitzia: 1.7 };
export const reachOf = (kind: BloomKind) => REACH[kind] ?? 1.45;
export function drawBloom(B: Backend, C: Palette, kind: BloomKind, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number, tl: [number, number] | null) {
  // a live canvas shows an open flower from a picture painted once; a rose turning to the pointer is drawn
  if (a > SETTLED && B instanceof CanvasBackend && B.stillBudget > 0 && !RESTLESS.has(kind) && !(tl && Math.abs(tl[0]) + Math.abs(tl[1]) > 0.006)) {
    const key = `${kind}|${e.ph1}|${e.ph2}|${e.turns}|${e.n}|${e.rot}|${C.flower}${C.line}${C.stem}${C.bg}${C.text}`;
    B.still(key, cx, cy, R, reachOf(kind), (rot - e.rot) * (TURN[kind] ?? 1), (G, x, y, r) => paintBloom(G, C, kind, e, x, y, r, e.rot, 1e5, null));
    return;
  }
  paintBloom(B, C, kind, e, cx, cy, R, rot, a, tl);
}
function paintBloom(B: Backend, C: Palette, kind: BloomKind, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number, tl: [number, number] | null) {
  if (Object.prototype.hasOwnProperty.call(INK, kind)) return INK[kind](B, C, e, cx, cy, R, rot, a);
  switch (kind) {
    case 'daisy': return daisy(B, C, e, cx, cy, R, rot, a);
    case 'tulip': return tulip(B, C, e, cx, cy, R, rot, a);
    case 'aster': return aster(B, C, e, cx, cy, R, rot, a);
    case 'cherry': return cherry(B, C, e, cx, cy, R, rot, a);
    case 'lily': return lily(B, C, e, cx, cy, R, rot, a);
    case 'lotus': return lotus(B, C, e, cx, cy, R, rot, a);
    case 'sunflower': return sunflower(B, C, e, cx, cy, R, rot, a);
    case 'dandelion': return dandelion(B, C, e, cx, cy, R, rot, a);
    case 'rose': return rose(B, C, e, cx, cy, R, rot, a, tl);
    default: if (!(kind in X)) return drawPlain(B, C, kind, e, cx, cy, R, rot, a); return X[kind as keyof typeof X](B, C, e, cx, cy, R, rot, a);
  }
}
