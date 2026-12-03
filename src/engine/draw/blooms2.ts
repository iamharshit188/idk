import { TAU, easeOut, spring, clamp } from '@/engine/core/rng';
import { ellipse, petal, type Pt } from '@/engine/core/geom';
import type { Backend } from '@/engine/draw/backend';
import type { Palette } from '@/engine/config/palettes';
import type { BloomEl } from '@/engine/core/types';

/** Non-floral "blooms": forest, winter, ocean, cosmos and sweet families. Same contract as blooms.ts: (cx,cy) centre, R radius, a ms since opening. */
type Fn = (B: Backend, C: Palette, e: BloomEl, cx: number, cy: number, R: number, rot: number, a: number) => void;
const rotator = (cx: number, cy: number, rot: number) => { const c = Math.cos(rot), s = Math.sin(rot); return (x: number, y: number): Pt => [cx + x * c - y * s, cy + x * s + y * c]; };
const open = (a: number, k = 7, w = 13) => clamp(spring(a / 1000, k, w), 0, 1.12);
const lw = (R: number, k = 0.05) => Math.max(0.8, R * k);

export const poppy: Fn = (B, C, e, cx, cy, R, rot, a) => {
  for (let i = 0; i < 4; i++) {
    const s = open(a - i * 70); if (s <= 0.001) continue;
    const ang = rot + (i * TAU) / 4 + 0.5 + e.ph1 * 0.04, d = R * 0.42 * s;
    B.fill(ellipse(cx + Math.cos(ang) * d, cy + Math.sin(ang) * d, R * 0.62 * s, R * 0.56 * s, ang, 22, 0.07, e.ph1 + i), C.flower);
    if (R > 12) B.stroke([[cx + Math.cos(ang) * d * 0.4, cy + Math.sin(ang) * d * 0.4], [cx + Math.cos(ang) * d * 1.5, cy + Math.sin(ang) * d * 1.5]], C.line, lw(R, 0.03));
  }
  const c = easeOut((a - 260) / 300);
  if (c > 0) { B.circle(cx, cy, R * 0.2 * c, C.stem); if (R > 10) for (let i = 0; i < 12; i++) { const t = (i / 12) * TAU + e.ph2; B.circle(cx + Math.cos(t) * R * 0.3 * c, cy + Math.sin(t) * R * 0.3 * c, Math.max(0.5, R * 0.025), C.text); } }
};
export const hibiscus: Fn = (B, C, e, cx, cy, R, rot, a) => {
  for (let i = 0; i < 5; i++) {
    const s = open(a - i * 60); if (s <= 0.001) continue;
    const ang = rot + (i * TAU) / 5 + e.ph1 * 0.03;
    B.fill(petal(cx, cy, ang, R * 1.1 * s, R * 0.7 * s, 16, 0.95), C.flower);
    if (R > 12 && s > 0.5) B.stroke([[cx + Math.cos(ang) * R * 0.1, cy + Math.sin(ang) * R * 0.1], [cx + Math.cos(ang) * R * 0.62 * s, cy + Math.sin(ang) * R * 0.62 * s]], C.line, lw(R, 0.035));
  }
  const c = easeOut((a - 300) / 350);
  if (c > 0) { const tx = cx + Math.cos(rot - 0.9) * R * 0.85 * c, ty = cy + Math.sin(rot - 0.9) * R * 0.85 * c; B.stroke([[cx, cy], [tx, ty]], C.line, lw(R, 0.045)); for (let i = 0; i < 5; i++) B.circle(tx + Math.cos(i * 1.3) * R * 0.1, ty + Math.sin(i * 1.3) * R * 0.1, Math.max(0.6, R * 0.05), C.text); B.circle(cx, cy, R * 0.12 * c, C.stem); }
};
export const lavender: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const T = rotator(cx, cy, rot), n = 11, H = R * 2.1;
  for (let i = 0; i < n; i++) {
    const s = open(a - i * 55); if (s <= 0.001) continue;
    const u = i / (n - 1), y = H * 0.5 - u * H, w = R * (0.34 - u * 0.15) * s;
    for (const sd of [-1, 1]) B.fill(ellipse(0, 0, w, w * 0.62, sd * 0.7, 10).map(([x, yy]) => T(sd * w * 0.62 + x, y + yy)), (i + (sd > 0 ? 1 : 0)) % 3 === 0 ? C.line : C.flower);
  }
  B.fill(ellipse(0, 0, R * 0.12, R * 0.16, 0, 8).map(([x, yy]) => T(x, -H * 0.5 - R * 0.05 + yy)), C.flower);
};
export const maple: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a); if (s <= 0.001) return; const T = rotator(cx, cy, rot), pts: Pt[] = [], th0 = -Math.PI / 2;
  for (let i = 0; i < 90; i++) { const t = (i / 90) * TAU, k = Math.pow(Math.abs(Math.cos(2.5 * (t - th0))), 0.85), r = R * s * (0.5 + 0.62 * k) * (1 + 0.045 * Math.sin(t * 22 + e.ph1)); pts.push(T(Math.cos(t) * r, Math.sin(t) * r)); }
  B.fill(pts, C.flower);
  if (R > 10) { for (let i = 0; i < 5; i++) { const t = th0 + (i * TAU) / 5; B.line(T(0, 0), T(Math.cos(t) * R * s * 0.82, Math.sin(t) * R * s * 0.82), C.line, lw(R, 0.03)); } B.line(T(0, 0), T(0, R * s * 0.5), C.line, lw(R, 0.04)); }
};
export const mushroom: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a); if (s <= 0.001) return; const T = rotator(cx, cy, rot * 0.5);
  B.fill([T(-R * 0.17 * s, R * 0.1), T(-R * 0.13 * s, R * 0.82 * s), T(R * 0.13 * s, R * 0.82 * s), T(R * 0.17 * s, R * 0.1)], C.text);
  const cap: Pt[] = []; for (let i = 0; i <= 28; i++) { const t = Math.PI + (i / 28) * Math.PI; cap.push(T(Math.cos(t) * R * 0.95 * s, Math.sin(t) * R * 0.78 * s + R * 0.12)); }
  cap.push(T(R * 0.7 * s, R * 0.2), T(0, R * 0.26), T(-R * 0.7 * s, R * 0.2)); B.fill(cap, C.flower);
  const sp = easeOut((a - 280) / 300); if (sp > 0) for (const [x, y, r] of [[-0.45, -0.28, 0.13], [0.1, -0.5, 0.16], [0.5, -0.2, 0.11], [-0.1, -0.12, 0.08]]) { const q = T(x * R * s, y * R * s); B.circle(q[0], q[1], Math.max(0.6, r * R * sp), C.line); }
};
export const berry: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const T = rotator(cx, cy, rot), spots: [number, number, number][] = [[0, -0.18, 0.4], [-0.42, 0.1, 0.36], [0.42, 0.12, 0.36], [-0.15, 0.5, 0.32], [0.22, 0.52, 0.3]];
  spots.forEach(([x, y, r], i) => { const s = open(a - i * 90); if (s <= 0.001) return; const q = T(x * R, y * R), rr = Math.max(0.6, r * R * s); B.circle(q[0], q[1], rr, C.flower); if (R > 8) B.circle(q[0] - rr * 0.32, q[1] - rr * 0.34, rr * 0.26, C.line); });
};
export const snowflake: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a, 6, 11); if (s <= 0.001) return; const w = lw(R, 0.07), spin = rot + a / 9000;
  for (let i = 0; i < 6; i++) {
    const t = spin + (i * TAU) / 6, ca = Math.cos(t), sa = Math.sin(t), L = R * 1.05 * s, P = (u: number, v = 0): Pt => [cx + ca * u * L - sa * v * L, cy + sa * u * L + ca * v * L];
    B.stroke([P(0), P(1)], C.flower, w);
    if (R > 9) for (const u of [0.45, 0.72]) for (const sd of [-1, 1]) B.stroke([P(u), P(u + 0.18, sd * 0.2)], C.flower, w * 0.8);
  }
  B.circle(cx, cy, R * 0.14 * s, C.line);
};
export const coral: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const T = rotator(cx, cy + R * 0.7, rot * 0.4), g = easeOut(a / 900), w0 = lw(R, 0.11), ph = e.ph1;
  const grow = (x: number, y: number, ang: number, len: number, d: number, k: number) => {
    const x2 = x + Math.cos(ang) * len * g, y2 = y + Math.sin(ang) * len * g; B.stroke([T(x, y), T(x2, y2)], C.flower, Math.max(0.8, w0 * (1 - d * 0.22)));
    if (d >= 3) { const q = T(x2, y2); B.circle(q[0], q[1], Math.max(0.7, w0 * 0.55), C.line); return; }
    const sp = 0.5 + 0.18 * Math.sin(ph + k + d);
    grow(x2, y2, ang - sp, len * 0.72, d + 1, k * 2 + 1); grow(x2, y2, ang + sp * 0.9, len * 0.7, d + 1, k * 2 + 2);
  };
  grow(0, 0, -Math.PI / 2, R * 0.85, 0, 1);
};
export const jellyfish: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a, 6, 10); if (s <= 0.001) return; const T = rotator(cx, cy, rot * 0.5), pulse = 1 + 0.05 * Math.sin(a / 260 + e.ph1);
  for (let i = 0; i < 6; i++) { const x0 = (-0.5 + i / 5) * R * 0.95, pts: Pt[] = []; for (let k = 0; k <= 12; k++) { const u = k / 12; pts.push(T(x0 + Math.sin(a / 300 + i * 1.1 + u * 5) * R * 0.1 * u, R * 0.15 + u * R * 1.05 * s)); } B.alpha(0.7); B.stroke(pts, C.line, lw(R, 0.04)); B.alpha(1); }
  const bell: Pt[] = []; for (let i = 0; i <= 26; i++) { const t = Math.PI + (i / 26) * Math.PI; bell.push(T(Math.cos(t) * R * 0.95 * s * pulse, Math.sin(t) * R * 0.8 * s * pulse + R * 0.15)); }
  B.alpha(0.92); B.fill(bell, C.flower); B.alpha(1);
  if (R > 9) { const arc: Pt[] = []; for (let i = 0; i <= 12; i++) { const t = Math.PI * (1.2 + (0.6 * i) / 12); arc.push(T(Math.cos(t) * R * 0.62 * s, Math.sin(t) * R * 0.5 * s + R * 0.15)); } B.stroke(arc, C.line, lw(R, 0.05)); }
};
export const shell: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a); if (s <= 0.001) return; const T = rotator(cx, cy + R * 0.3, rot * 0.6), n = 9, fan: Pt[] = [T(0, R * 0.12)];
  for (let i = 0; i <= n * 4; i++) { const u = i / (n * 4), t = -Math.PI * 0.98 + u * Math.PI * 0.96, bump = 1 - 0.07 * Math.abs(Math.sin(u * n * Math.PI)); fan.push(T(Math.cos(t) * R * s * bump, Math.sin(t) * R * 1.05 * s * bump)); }
  B.fill(fan, C.flower);
  if (R > 9) for (let i = 0; i <= n; i++) { const t = -Math.PI * 0.98 + (i / n) * Math.PI * 0.96; B.line(T(0, R * 0.12), T(Math.cos(t) * R * 0.92 * s, Math.sin(t) * R * 0.96 * s), C.line, lw(R, 0.028)); }
  B.fill([T(-R * 0.2, R * 0.08), T(R * 0.2, R * 0.08), T(R * 0.13, R * 0.3), T(-R * 0.13, R * 0.3)], C.line);
};
export const starfish: Fn = (B, C, e, cx, cy, R, rot, a) => {
  for (let i = 0; i < 5; i++) {
    const s = open(a - i * 55); if (s <= 0.001) continue; const t = rot + (i * TAU) / 5 - Math.PI / 2;
    B.fill(petal(cx, cy, t, R * 1.12 * s, R * 0.3 * s, 12, 0.35), C.flower);
    if (R > 9) for (const u of [0.35, 0.58, 0.8]) B.circle(cx + Math.cos(t) * R * u * s, cy + Math.sin(t) * R * u * s, Math.max(0.5, R * 0.04), C.line);
  }
  B.circle(cx, cy, R * 0.2, C.flower);
};
export const star: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a, 6, 10); if (s <= 0.001) return; const tw = 0.9 + 0.1 * Math.sin(a / 230 + e.ph1), r = R * s * tw;
  const mk = (rr: number, ang: number): Pt[] => { const P: Pt[] = []; for (let i = 0; i < 8; i++) { const t = ang + (i * TAU) / 8, k = i % 2 ? 0.2 : 1; P.push([cx + Math.cos(t) * rr * k, cy + Math.sin(t) * rr * k]); } return P; };
  B.alpha(0.13); B.circle(cx, cy, r * 1.4, C.flower); B.alpha(1);
  B.fill(mk(r * 1.05, rot - Math.PI / 2), C.flower); B.fill(mk(r * 0.55, rot - Math.PI / 4), C.line); B.circle(cx, cy, r * 0.12, C.text);
};
export const planet: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a); if (s <= 0.001) return; const r = R * 0.64 * s, T = rotator(cx, cy, rot * 0.5 - 0.35), ring = (from: number, to: number): Pt[] => { const P: Pt[] = []; for (let i = 0; i <= 24; i++) { const t = from + ((to - from) * i) / 24; P.push(T(Math.cos(t) * R * 1.12 * s, Math.sin(t) * R * 0.32 * s)); } return P; };
  B.stroke(ring(Math.PI, TAU), C.line, lw(R, 0.09)); B.circle(cx, cy, r, C.flower);
  if (R > 10) for (const d of [-0.32, 0.12, 0.4]) { const half = Math.sqrt(Math.max(0, 1 - d * d)) * r; B.alpha(0.35); B.line(T(-half, d * r), T(half, d * r), C.line, lw(R, 0.08)); B.alpha(1); }
  B.stroke(ring(0, Math.PI), C.line, lw(R, 0.09));
};
export const crystal: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a, 6, 11); if (s <= 0.001) return; const T = rotator(cx, cy, rot * 0.5), V: Pt[] = []; for (let i = 0; i < 6; i++) { const t = -Math.PI / 2 + (i * TAU) / 6; V.push(T(Math.cos(t) * R * 0.85 * s, Math.sin(t) * R * 1.05 * s)); }
  B.fill(V, C.flower); B.alpha(0.4); B.fill([V[0], V[1], T(0, 0)], C.line); B.fill([V[3], V[4], T(0, 0)], C.stem); B.alpha(1);
  if (R > 9) { for (let i = 0; i < 6; i++) B.line(V[i], T(0, 0), C.line, lw(R, 0.025)); const sp = 0.5 + 0.5 * Math.sin(a / 300 + e.ph1), q = T(-R * 0.3, -R * 0.4); B.alpha(sp); B.line([q[0] - R * 0.14, q[1]], [q[0] + R * 0.14, q[1]], C.text, lw(R, 0.04)); B.line([q[0], q[1] - R * 0.14], [q[0], q[1] + R * 0.14], C.text, lw(R, 0.04)); B.alpha(1); }
};
export const heart: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a, 7, 12); if (s <= 0.001) return; const T = rotator(cx, cy, rot * 0.5), beat = 1 + 0.05 * Math.max(0, Math.sin(a / 190 + e.ph1)) , P: Pt[] = [];
  for (let i = 0; i < 48; i++) { const t = (i / 48) * TAU, x = 16 * Math.pow(Math.sin(t), 3), y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)); P.push(T((x / 17) * R * s * beat, (y / 17) * R * s * beat + R * 0.05)); }
  B.fill(P, C.flower);
  if (R > 9) { const h: Pt[] = []; for (let i = 0; i <= 8; i++) { const t = Math.PI * (1.15 + (0.3 * i) / 8); h.push(T(Math.cos(t) * R * 0.55 * s - R * 0.3, Math.sin(t) * R * 0.45 * s - R * 0.02)); } B.stroke(h, C.line, lw(R, 0.06)); }
};
export const lollipop: Fn = (B, C, e, cx, cy, R, rot, a) => {
  const s = open(a); if (s <= 0.001) return; const r = R * 0.8 * s; B.circle(cx, cy, r, C.flower);
  const sp: Pt[] = []; for (let i = 0; i <= 70; i++) { const u = i / 70, t = rot + e.ph1 + u * TAU * 2.6; sp.push([cx + Math.cos(t) * r * 0.9 * u, cy + Math.sin(t) * r * 0.9 * u]); }
  B.stroke(sp, C.line, lw(R, 0.1)); B.stroke([[cx - r * 0.55, cy - r * 0.55], [cx - r * 0.3, cy - r * 0.8]], C.text, lw(R, 0.05));
};
