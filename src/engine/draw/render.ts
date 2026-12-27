import { clamp, easeOut, hash1, spring } from '@/engine/core/rng';
import { petal, pointAt, rangePts, ribbon, type Pt } from '@/engine/core/geom';
import { drawBloom, drawBloomReal, kindFor } from '@/engine/draw/blooms';
import { drawRealLeaf, realStem, settle } from '@/engine/draw/real';
import { drawScenery, SCENERY, type SceneryId } from '@/engine/draw/scenery';
import { layerAt } from '@/engine/garden/plant';
import { lum, mixHex, tone } from '@/engine/core/color';
import { FinishBackend } from '@/engine/draw/finish';
import type { Backend } from '@/engine/draw/backend';
import type { Palette } from '@/engine/config/palettes';
import type { BgId, BloomId, FinishId, FontId, LeafId, StemId, TypeId } from '@/engine/config/settings';
import type { BloomEl, El, LeafEl, Letter, StemEl } from '@/engine/core/types';

export interface Perch { id: number; x: number; y: number; R: number; kind: string }
export interface RenderOpts {
  letters: Letter[]; S: number; C: Palette; font: FontId; bloom: BloomId; stem: StemId; leaf: LeafId; typeStyle: TypeId;
  boil: boolean; recoil: number; speed: number; wither: number; face: boolean; wind: number; weight: number;
  textAll?: boolean; warp?: (x: number, y: number, l: Letter) => Pt; rotw?: (e: El) => number; perchOn?: boolean; noKick?: boolean;
  near?: (x: number, y: number) => Pt | null; bloomSize?: number; leafSize?: number; finish?: FinishId;
  /** live view on a slow device only (battery saver or measured slow; never exports): leaves skip the art finish, ferns draw 4 leaflet pairs instead of 7, the wash finish drops its faint outline. About 1.4-1.8x the frame rate of the themed gardens at 6x CPU with no GPU */
  lite?: boolean;
}
export { mixHex, lum };
/** backgrounds whose picture does not change with time (a live view may paint them once and copy them); a unit test holds this */
export const STATIC_BG: ReadonlySet<BgId> = new Set<BgId>(['gradient', 'sunrise', 'paper', 'grid', 'dots', 'grain', 'halftone', 'linen', 'blueprint', ...SCENERY]);
export function drawBackground(B: Backend, kind: BgId, C: Palette, W: number, H: number, now: number, transparent: boolean) {
  if (transparent) return;
  const dark = lum(C.bg) < 0.45;
  B.rect(0, 0, W, H, C.bg);
  if ((SCENERY as readonly string[]).includes(kind)) drawScenery(B, kind as SceneryId, C, W, H);
  else if (kind === 'gradient') B.gradient(W, H, C.bg2 || C.bg, C.bg);
  else if (kind === 'sunrise') B.vgradient(W, H, C.bg, mixHex(C.bg, C.flower, dark ? 0.38 : 0.3));
  else if (kind === 'waves') { B.alpha(dark ? 0.16 : 0.2); for (let k = 0; k < 9; k++) { const y0 = H * (0.38 + k * 0.075), pts: Pt[] = []; for (let x = -10; x <= W + 10; x += Math.max(8, W / 60)) pts.push([x, y0 + Math.sin(x / (W * 0.09) + now / 2200 + k * 0.8) * H * 0.012 * (1 + k * 0.25)]); B.stroke(pts, k % 2 ? C.stem : C.text, Math.max(1, H * 0.003)); } B.alpha(1); }
  else if (kind === 'bokeh') { for (let i = 0; i < 16; i++) { const r = (0.04 + hash1(i * 7.7) * 0.1) * Math.min(W, H), x = (hash1(i * 3.1) * 1.2 - 0.1) * W + Math.sin(now / 5000 + i) * 14, y = (hash1(i * 5.9 + 2) * 1.2 - 0.1) * H + Math.cos(now / 6000 + i * 2) * 12; B.alpha(0.06 + hash1(i * 1.9) * 0.07); B.circle(x, y, r, i % 3 ? C.flower : C.stem); } B.alpha(1); }
  else if (kind === 'paper') { const g = Math.max(26, Math.round(H / 20)); B.alpha(0.13); for (let y = g * 2; y < H; y += g) B.line([0, y], [W, y], C.text, 1); B.alpha(0.3); B.line([W * 0.08, 0], [W * 0.08, H], C.flower, 1.5); B.alpha(1); }
  else if (kind === 'grid') { const g = Math.max(24, Math.round(Math.min(W, H) / 22)); B.alpha(0.1); for (let x = g / 2; x < W; x += g) B.line([x, 0], [x, H], C.text, 1); for (let y = g / 2; y < H; y += g) B.line([0, y], [W, y], C.text, 1); B.alpha(1); }
  else if (kind === 'dots') { const g = Math.max(22, Math.round(Math.min(W, H) / 26)); B.alpha(0.18); for (let x = g / 2; x < W; x += g) for (let y = g / 2; y < H; y += g) B.circle(x, y, 1.6, C.text); B.alpha(1); }
  else if (kind === 'grain') B.grain(W, H, dark ? 0.1 : 0.16, dark);
  else if (kind === 'hills' || kind === 'moonlit') {
    const night = kind === 'moonlit', S0 = Math.min(W, H), horizon = night ? C.bg : mixHex(C.bg, C.flower, dark ? 0.26 : 0.2);
    B.vgradient(W, H, night ? C.bg2 || C.bg : C.bg2 || C.bg, horizon);
    if (night) for (let i = 0; i < 70; i++) { const tw = 0.45 + 0.55 * Math.sin(now / 1300 + i * 2.3); B.alpha(0.1 + 0.45 * tw * hash1(i * 9.1 + 2)); B.circle(hash1(i * 12.9) * W, hash1(i * 78.2 + 5) * H * 0.62, 0.5 + hash1(i * 3.3) * 1.2, C.text); }
    const cx = W * (night ? 0.78 : 0.72), cy = H * (night ? 0.24 : 0.36), r = S0 * (night ? 0.07 : 0.085), sun = night ? mixHex(C.text, C.bg, 0.08) : mixHex(C.flower, C.line, 0.25);
    for (let k = 9; k >= 1; k--) { B.alpha(night ? 0.028 : 0.035); B.circle(cx, cy, r * (1 + k * 0.42), night ? sun : C.flower); }
    B.alpha(night ? 0.95 : 0.88); B.circle(cx, cy, r, sun);
    if (night) { B.alpha(0.13); for (const [dx, dy, k] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.17], [-0.05, 0.4, 0.12]]) B.circle(cx + dx * r, cy + dy * r, r * k, mixHex(sun, C.bg, 0.5)); }
    const layers = night ? 3 : 4, t = now / 1000;
    for (let i = 0; i < layers; i++) {
      const base = H * (0.66 + i * 0.085), amp = H * (0.032 + i * 0.006), ph = i * 1.9 + 0.6, pts: Pt[] = [[-80, H + 80]];
      for (let x = -80; x <= W + 80; x += Math.max(24, W / 14)) pts.push([x, base - Math.sin((x / W) * (2.6 + i * 0.5) + ph + t * 0.01) * amp - Math.sin((x / W) * 7.3 + ph * 2) * amp * 0.28]);
      pts.push([W + 80, H + 80]);
      // light grounds: tints of the stem over the paper (mixing in the flower-tinted horizon made brown mud); dark grounds keep the shaded stem ramp
      const k = (i + 1) / layers; B.alpha(1); B.fill(pts, night ? mixHex(mixHex(C.bg, C.stem, 0.18), '#000000', 0.15 + 0.5 * k) : dark ? mixHex(horizon, mixHex(C.stem, C.bg, 0.42), 0.22 + 0.55 * k) : mixHex(C.bg, C.stem, 0.07 + 0.2 * k));
    }
    B.alpha(1);
  }
  else if (kind === 'wash') {
    for (let i = 0; i < 11; i++) {
      const col = mixHex(C.bg, [C.flower, C.stem, C.line][i % 3], dark ? 0.32 : 0.4), x = hash1(i * 5.1 + 1) * W, y = hash1(i * 8.3 + 3) * H, r = (0.18 + hash1(i * 2.2) * 0.3) * Math.min(W, H);
      for (let k = 0; k < 7; k++) { B.alpha(0.032); B.circle(x + Math.sin(now / 9000 + i) * 6, y + Math.cos(now / 11000 + i) * 6, r * (1 - k * 0.1), col); }
    }
    B.alpha(1); B.grain(W, H, dark ? 0.07 : 0.12, dark);
  }
  else if (kind === 'mist') {
    B.vgradient(W, H, C.bg2 || C.bg, C.bg);
    const fog = mixHex(C.bg, C.text, dark ? 0.55 : 0.2);
    for (let i = 0; i < 4; i++) { const y = H * (0.28 + 0.17 * i) + Math.sin(now / 7000 + i * 2.1) * H * 0.016; for (let j = -24; j <= 24; j++) { B.alpha(0.0085 * Math.exp(-Math.pow(j / 9, 2))); B.rect(0, y + j * H * 0.0055, W, H * 0.0058, fog); } }
    B.alpha(1);
  }
  else if (kind === 'halftone') {
    const g = Math.max(14, Math.round(Math.min(W, H) / 34));
    B.alpha(dark ? 0.2 : 0.26);
    for (let y = g / 2, row = 0; y < H + g; y += g * 0.866, row++) for (let x = (row % 2) * g * 0.5; x < W + g; x += g) { const u = Math.pow(Math.min(1, Math.max(0, y / H)), 1.7), r = g * 0.52 * u; if (r > 0.7) B.circle(x, y, r, C.flower); }
    B.alpha(1);
  }
  else if (kind === 'linen') {
    const g = Math.max(3, Math.round(Math.min(W, H) / 220));
    B.alpha(0.06); for (let x = 0; x < W; x += g) B.line([x, 0], [x, H], C.text, 0.7); for (let y = 0; y < H; y += g) B.line([0, y], [W, y], C.text, 0.7);
    B.alpha(0.05); for (let x = 0; x < W; x += g * 7) B.line([x, 0], [x, H], C.text, 1.4); for (let y = 0; y < H; y += g * 7) B.line([0, y], [W, y], C.text, 1.4);
    B.alpha(1); B.grain(W, H, dark ? 0.05 : 0.08, dark);
  }
  else if (kind === 'voxel') drawVoxelSky(B, C, W, H, now);
  else if (kind === 'blueprint') {
    const g = Math.max(30, Math.round(Math.min(W, H) / 12));
    B.alpha(0.07); for (let x = 0; x < W; x += g / 5) B.line([x, 0], [x, H], C.text, 0.8); for (let y = 0; y < H; y += g / 5) B.line([0, y], [W, y], C.text, 0.8);
    B.alpha(0.16); for (let x = 0; x < W; x += g) B.line([x, 0], [x, H], C.text, 1.1); for (let y = 0; y < H; y += g) B.line([0, y], [W, y], C.text, 1.1);
    // sheet border as four straight edges (stroke() smooths its points, which turned a closed rectangle into a stray ellipse), then corner ticks
    const m = Math.min(W, H) * 0.035, cs: Pt[] = [[m, m], [W - m, m], [W - m, H - m], [m, H - m]]; B.alpha(0.3); for (let i = 0; i < 4; i++) B.line(cs[i], cs[(i + 1) % 4], C.text, 1);
    B.alpha(0.5); for (const [x, y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) { B.line([x, y], [x + sx * m * 0.9, y], C.text, 1.6); B.line([x, y], [x, y + sy * m * 0.9], C.text, 1.6); }
    B.alpha(1);
  }
  else if (kind === 'stars') {
    for (let i = 0; i < 140; i++) { const x = hash1(i * 12.9) * W, y = hash1(i * 78.2 + 5) * H, r = 0.5 + hash1(i * 3.3) * 1.5, tw = 0.5 + 0.5 * Math.sin(now / 900 + i * 1.7); B.alpha(0.25 + 0.6 * tw * hash1(i * 9.1 + 2)); B.circle(x, y, r, C.text); }
    B.alpha(1);
  }
}

/** the wind at a place and time, about -1.3..1.6: two slow swells and a gust that crosses the frame every 11 s */
const breeze = (x: number, t: number) => { const u = ((t % 11) / 11) * 2.6 - 0.5, d = x / 1400 - u; return 0.6 * Math.sin(0.9 * t + x * 0.004) + 0.3 * Math.sin(1.7 * t + x * 0.009 + 1.3) + 0.8 * Math.exp(-d * d * 14); };
export class Renderer {
  perch: Perch[] = []; fa = new Map<number, [number, number]>(); private _now = 0; private raw: Backend | null = null;
  /** per-frame jitter (hand-drawn "boil") */
  private jit(id: number, f: number, amp: number): [number, number, number] { return amp ? [(hash1(id * 1.37 + f * 7.13) * 2 - 1) * amp, (hash1(id * 2.71 + f * 3.11) * 2 - 1) * amp, (hash1(id * 5.3 + f * 1.7) * 2 - 1) * 0.035] : [0, 0, 0]; }
  private wpt(st: RenderOpts, l: Letter, x: number, y: number): Pt {
    const now = this._now;
    if (st.finish === 'real') return this.wptReal(st, l, x, y);
    if (!st.noKick) { const t = ((now - l.birth) * st.speed) / 1000; if (t > 0 && t < 2.5) { const hh = Math.max(0, (l.y - y) / st.S), dmp = Math.exp(-t * 3.2), dir = l.id % 2 ? 1 : -1; x += st.S * 0.07 * hh * dmp * Math.sin(t * 11) * dir; y += st.S * 0.035 * hh * dmp * Math.sin(t * 11 + 1.2); } }
    if (st.wind) { const hh = Math.max(0, (l.y - y) / st.S); x += Math.sin((now / 1000) * 1.35 + l.x * 0.004 + hh * 1.3) * st.S * 0.03 * hh * hh * st.wind; y += Math.cos((now / 1000) * 1.1 + l.x * 0.003) * st.S * 0.006 * hh * st.wind; }
    if (st.face) { const hh = clamp((l.y - y) / st.S, 0, 2.5), f = hh * hh * 0.5 + hh * 0.5; x += l.lean[0] * st.S * 0.1 * f; y += l.lean[1] * st.S * 0.05 * f; }
    return st.warp ? st.warp(x, y, l) : [x, y];
  }
  /** lifelike motion: a small soft kick on typing, then the wind field, bending more toward the tips */
  private wptReal(st: RenderOpts, l: Letter, x: number, y: number): Pt {
    const hh = Math.min(2.5, Math.max(0, (l.y - y) / st.S)), t = ((this._now - l.birth) * st.speed) / 1000;
    if (!st.noKick && t > 0 && t < 2.5) x += st.S * 0.03 * hh * Math.min(1, t * 5) * Math.exp(-t * 2.4) * Math.sin(t * 5.5) * (l.id % 2 ? 1 : -1);
    if (st.wind) { const w = breeze(l.x + hh * 30, this._now / 1000) * st.wind; x += w * st.S * 0.05 * hh * hh; y += Math.abs(w) * st.S * 0.008 * hh; }
    if (st.face) { const f = hh * hh * 0.5 + hh * 0.5; x += l.lean[0] * st.S * 0.1 * f; y += l.lean[1] * st.S * 0.05 * f; }
    return st.warp ? st.warp(x, y, l) : [x, y];
  }
  private stemPaint(B: Backend, st: RenderOpts, pts: Pt[], u0: number, u1: number, w: number) {
    const col = st.C.stem;
    if (pts.length < 2) return;
    switch (st.stem) {
      case 'ribbon': B.fill(ribbon(pts, w * (3 - 2.5 * u0), w * (3 - 2.5 * u1)), col); break;
      case 'wire': B.stroke(pts, col, w * 0.4); for (let i = 3; i < pts.length - 1; i += 6) B.circle(pts[i][0], pts[i][1], w * 0.95, col); break;
      case 'brush': for (const [dx, dy, k] of [[0, 0, 1.5], [0.5, -0.4, 1.2], [-0.4, 0.5, 1.0]]) B.stroke(pts.map(p => [p[0] + dx * w * 0.5, p[1] + dy * w * 0.5] as Pt), col, w * k); break;
      default: B.stroke(pts, col, w);
    }
  }
  private drawStem(B: Backend, e: StemEl, l: Letter, age: number, kk: number, st: RenderOpts, f: number, amp: number, layer: number, frO?: number) {
    const real = st.finish === 'real', sz = st.S, tt = clamp((age - e.d0) / e.dur, 0, 1), fr = frO != null ? frO : (real ? tt * tt * (3 - 2 * tt) : easeOut((age - e.d0) / e.dur)) * kk; if (fr <= 0) return;
    if (!e.segs.some(sg => sg.layer === layer)) return; // nothing of this stem lives on this layer: skip the wind mapping entirely
    const jt = this.jit(e.id, f, amp), P = e.pts.map(p => this.wpt(st, l, l.x + p[0] * sz + jt[0], l.y + p[1] * sz + jt[1])), w = sz * 0.022 * (e.w || 1) * st.weight;
    if (real) {
      // tapers from base to tip, and the growing end is thinner still
      const k = st.stem === 'wire' ? 0.6 : st.stem === 'ribbon' ? 1.35 : st.stem === 'brush' ? 1.2 : 1, wd = (u: number) => w * k * (1.22 - 0.62 * u) * (0.4 + 0.6 * clamp((fr - u) / 0.22, fr >= 0.999 ? 1 : 0, 1));
      B.alpha(1); let from = 0; // the paths carry 40 points; the curve through every third one is the same to the eye
      for (const sg of e.segs) { const a = from, b = Math.min(sg.u1, fr); from = sg.u1; if (sg.layer !== layer || b <= a) continue; const q0 = rangePts(P, a, b), m = Math.max(2, Math.min(q0.length, Math.ceil(q0.length / 3.2))), q = q0.length < 6 ? q0 : Array.from({ length: m }, (_, i) => q0[Math.round((i * (q0.length - 1)) / (m - 1))]); if (q.length > 1) realStem(B, q, st.C.stem, q.map((_, i) => wd(a + ((b - a) * i) / (q.length - 1))), !!st.lite); }
      if (st.stem === 'vine') for (const th of e.thorns) if (fr > th.u + 0.05 && layerAt(e.segs, th.u) === layer) { const [p, a] = pointAt(P, th.u), d = a + th.s * 2.0, L = w * 1.7, h2 = w * 0.55; B.poly([[p[0] - Math.cos(a) * h2, p[1] - Math.sin(a) * h2], [p[0] + Math.cos(d) * L, p[1] + Math.sin(d) * L], [p[0] + Math.cos(a) * h2, p[1] + Math.sin(a) * h2]], tone(st.C.stem, -0.18)); }
      return;
    }
    for (const sg of e.segs) { if (sg.layer !== layer) continue; const b = Math.min(sg.u1, fr); if (b <= sg.u0) continue; this.stemPaint(B, st, rangePts(P, sg.u0, b), sg.u0, b, w); }
    if (st.stem === 'vine' || st.stem === 'brush') for (const th of e.thorns) if (fr > th.u && layerAt(e.segs, th.u) === layer) { const [p, a] = pointAt(P, th.u), d = a + th.s * 2.3, L = sz * 0.045; B.stroke([p, [p[0] + Math.cos(d) * L, p[1] + Math.sin(d) * L]], st.C.stem, w); }
  }
  private leaf(B: Backend, st: RenderOpts, bx: number, by: number, a: number, L: number, bend: number) {
    if (L < 0.5) return;
    const C = st.C, ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
    const ax = (u: number): Pt => { const b = Math.sin(Math.PI * u) * bend * 0.15 * L; return [bx + ca * u * L + px * b, by + sa * u * L + py * b]; };
    const N = 12, prof = (u: number) => (st.leaf === 'round' ? L * 0.27 * Math.sin(Math.PI * Math.pow(u, 0.68)) : st.leaf === 'heart' ? L * 0.34 * Math.sin(Math.PI * Math.pow(u, 0.45)) * (1 - u * 0.55) : L * 0.18 * Math.sin(Math.PI * Math.pow(u, 0.8)));
    if (st.leaf === 'kelp') {
      const c: Pt[] = []; for (let i = 0; i <= 14; i++) { const u = i / 14, q = ax(u), off = Math.sin(u * 8 + bend * 3 + this._now / 900) * L * 0.09 * u; c.push([q[0] + px * off, q[1] + py * off]); }
      B.fill(ribbon(c, L * 0.09, L * 0.015), C.stem); return;
    }
    if (st.leaf === 'pine') {
      const spine: Pt[] = []; for (let i = 0; i <= 8; i++) spine.push(ax(i / 8)); B.stroke(spine, C.stem, Math.max(0.8, L * 0.03));
      for (let i = 1; i <= 9; i++) { const u = i / 10, q = ax(u), len = L * 0.3 * (1 - u * 0.6); for (const sd of [-1, 1]) B.line(q, [q[0] + Math.cos(a + sd * 0.9) * len, q[1] + Math.sin(a + sd * 0.9) * len], C.stem, Math.max(0.8, L * 0.028)); }
      return;
    }
    if (st.leaf === 'fern') {
      const spine: Pt[] = []; for (let i = 0; i <= 8; i++) spine.push(ax(i / 8));
      B.stroke(spine, C.stem, Math.max(0.8, L * 0.025));
      const pairs = st.lite ? 4 : 7; for (let i = 1; i <= pairs; i++) { const u = i / (pairs + 1), q = ax(u), len = L * 0.3 * (1 - u * 0.75); for (const sd of [-1, 1]) B.fill(petal(q[0], q[1], a + sd * 1.0, len, len * 0.3, 7), C.stem); }
      B.fill(petal(ax(0.9)[0], ax(0.9)[1], a, L * 0.12, L * 0.04, 6), C.stem); return;
    }
    const s1: Pt[] = [], s2: Pt[] = [];
    for (let i = 0; i <= N; i++) { const u = i / N, c = ax(u), w = prof(u); s1.push([c[0] + px * w, c[1] + py * w]); s2.push([c[0] - px * w, c[1] - py * w]); }
    const tip = ax(1), base = ax(0);
    B.fill([base, ...s1.slice(1, N), tip, tip, ...s2.slice(1, N).reverse(), base], C.stem);
    if (L > 6) { const v: Pt[] = []; for (let i = 0; i <= 8; i++) v.push(ax(0.08 + (0.72 * i) / 8)); B.stroke(v, C.bg, Math.max(0.8, L * 0.03)); }
  }
  private faceTurn(st: RenderOpts, e: El, x: number, y: number): [number, number] {
    let wx = 0, wy = 0; const A = st.near ? st.near(x, y) : null;
    if (A) { const dx = A[0] - x, dy = A[1] - y, d = Math.hypot(dx, dy), reach = 300; if (d < reach && d > 0.001) { const w = 1 - d / reach, s = w * w * (3 - 2 * w) * Math.min(1, d / 40); wx = (dx / d) * s; wy = (dy / d) * s; } }
    const c = this.fa.get(e.id) || [0, 0]; c[0] += (wx - c[0]) * 0.09; c[1] += (wy - c[1]) * 0.09; this.fa.set(e.id, c); return c;
  }
  private drawEl(B: Backend, e: El, l: Letter, age: number, kk: number, st: RenderOpts, f: number, amp: number) {
    const sz = st.S, jt = this.jit(e.id, f, amp), wx = (x: number, y: number) => this.wpt(st, l, l.x + x * sz + jt[0], l.y + y * sz + jt[1]), rw = st.rotw ? st.rotw(e) : 0;
    if (e.k === 'leaf' && st.finish === 'real') {
      const le = e as LeafEl, t = age - le.d0, g = settle(t / 750) * kk; if (g < 0.02) return;
      const p = wx(le.x, le.y), fl = st.wind ? Math.sin(this._now / 620 + le.id * 1.7) * 0.035 * st.wind * (1 + breeze(p[0], this._now / 1000)) : 0;
      drawRealLeaf(B, st.C, st.leaf, p[0], p[1], le.a + jt[2] + rw + fl, le.a, le.L * sz * (st.leafSize || 1) * 1.08, g, settle((t - 130) / 850), le.bend, le.kr ?? 0.5);
    }
    else if (e.k === 'leaf') { const le = e as LeafEl, sc = spring((age - le.d0) / 1000, 7, 15) * kk; if (sc <= 0) return; const p = wx(le.x, le.y); this.leaf(st.lite && this.raw ? this.raw : B, st, p[0], p[1], le.a + jt[2] + rw, le.L * sz * sc * (st.leafSize || 1), le.bend); }
    else if (e.k === 'bloom') {
      const be = e as BloomEl, a = age - be.d0; if (a < 0 || kk <= 0.001) return;
      const kind = kindFor(st.bloom, be.kr), p = wx(be.x, be.y), tl = st.face && kind === 'rose' ? this.faceTurn(st, be, p[0], p[1]) : null;
      if ((st.face || st.perchOn) && l.dead == null && a > 700) this.perch.push({ id: be.id, x: p[0], y: p[1], R: be.R * sz * kk * (st.bloomSize || 1), kind });
      if (st.finish === 'real') { const nod = st.wind ? breeze(p[0], this._now / 1000 - 0.18) * 0.09 * st.wind : 0; drawBloomReal(B, st.C, st.bloom, be, p[0], p[1], be.R * sz * (0.3 + 0.7 * kk) * (st.bloomSize || 1), be.rot + jt[2] + rw + nod, (a - 120) * (kk < 1 ? Math.min(1, kk * 1.2) : 1), st.lite); return; }
      drawBloom(B, st.C, kind, be, p[0], p[1], be.R * sz * kk * (st.bloomSize || 1), be.rot + jt[2] + rw + (tl ? tl[0] * 0.22 : 0), a, tl);
    }
  }
  private typeGlyph(B: Backend, l: Letter, st: RenderOpts) {
    const S = st.S, C = st.C, f = st.font;
    // letters stand a little off the page: three offsets make a soft edge without a blur filter
    if (st.finish === 'real' && st.typeStyle !== 'outline') for (const [d, a] of st.lite ? [[0.016, 0.24]] : [[0.012, 0.2], [0.022, 0.11], [0.034, 0.06]]) B.glyph(f, l.ch, l.x, l.y, S, { fill: lum(C.bg) < 0.45 ? '#020103' : tone(C.text, -0.4), dx: S * d * 0.7, dy: S * d, alpha: a });
    switch (st.typeStyle) {
      case 'outline': B.glyph(f, l.ch, l.x, l.y, S, { stroke: C.text, sw: Math.max(1.5, S * 0.022) }); break;
      case 'shadow': B.glyph(f, l.ch, l.x, l.y, S, { fill: C.stem, dx: S * 0.03, dy: S * 0.035, alpha: 0.5 }); B.glyph(f, l.ch, l.x, l.y, S, { fill: C.text }); break;
      case 'duo': B.glyph(f, l.ch, l.x, l.y, S, { fill: C.flower, dx: S * 0.028, dy: S * 0.02 }); B.glyph(f, l.ch, l.x, l.y, S, { fill: C.text }); break;
      case 'soft': for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.glyph(f, l.ch, l.x, l.y, S, { fill: C.flower, dx: dx * S * 0.018, dy: dy * S * 0.018, alpha: 0.1 }); B.glyph(f, l.ch, l.x, l.y, S, { fill: C.stem, dy: S * 0.035, alpha: 0.16 }); B.glyph(f, l.ch, l.x, l.y, S, { fill: C.text, alpha: 0.97 }); break;
      case 'riso': B.glyph(f, l.ch, l.x, l.y, S, { fill: C.flower, dx: -S * 0.014, dy: S * 0.01, alpha: 0.88 }); B.glyph(f, l.ch, l.x, l.y, S, { fill: C.stem, dx: S * 0.014, dy: -S * 0.008, alpha: 0.72 }); B.glyph(f, l.ch, l.x, l.y, S, { fill: C.text, alpha: 0.9 }); break;
      case 'ink': B.glyph(f, l.ch, l.x, l.y, S, { fill: C.text, dx: S * 0.012, dy: S * 0.016, alpha: 0.16 }); B.glyph(f, l.ch, l.x, l.y, S, { fill: C.text, stroke: lum(C.text) > 0.5 ? '#FFFFFF' : '#000000', sw: Math.max(0.8, S * 0.004) }); break;
      default: B.glyph(f, l.ch, l.x, l.y, S, { fill: C.text });
    }
  }
  render(B: Backend, now: number, st: RenderOpts) {
    const sz = st.S, L = st.letters, act = L.filter(l => l.dead == null);
    this._now = now; if (st.face || st.perchOn) this.perch = [];
    if (st.face) for (const l of L) {
      let tx = 0, ty = 0; const A = l.dead == null && l.ch !== ' ' && st.near ? st.near(l.x, l.y - sz * 0.6) : null;
      if (A) { const dx = A[0] - l.x, dy = A[1] - (l.y - sz * 0.6), d = Math.hypot(dx, dy), reach = Math.max(260, sz * 3.2); if (d < reach && d > 1) { const w = 1 - d / reach, s = w * w * (3 - 2 * w); tx = (dx / d) * s; ty = (dy / d) * s; } }
      l.lean[0] += (tx - l.lean[0]) * 0.07; l.lean[1] += (ty - l.lean[1]) * 0.07;
    }
    const f = st.boil ? Math.floor(now / 120) : 0, amp = st.boil ? Math.max(0.8, sz * 0.01) : 0, sp = st.speed;
    const kd = (l: Letter) => (l.dead != null ? 1 - easeOut((now - l.dead) / st.wither) : 1);
    const FB: Backend = st.finish && st.finish !== 'flat' && st.finish !== 'real' ? new FinishBackend(B, st.finish, st.C.bg, sz, !!st.lite) : B; this.raw = B;
    const pass = (layer: number) => {
      for (const l of L) {
        if (l.ch === ' ') continue;
        const age = (now - l.birth) * sp, kk = kd(l);
        const each = (e: El) => { if (e.k === 'stem') this.drawStem(FB, e, l, age, kk, st, f, amp, layer); else if (e.layer === layer) this.drawEl(FB, e, l, age, kk, st, f, amp); };
        l.els.forEach(each);
        if (l.endEls) { const ek = l.endDead != null ? kk * (1 - easeOut((now - l.endDead) / st.wither)) : kk; l.endEls.forEach(e => { if (e.k === 'stem') this.drawStem(FB, e, l, age, ek, st, f, amp, layer); else if (e.layer === layer) this.drawEl(FB, e, l, age, ek, st, f, amp); }); }
        const i = act.indexOf(l), nx = i >= 0 ? act[i + 1] : null;
        const followed = l.dead == null && !!nx && nx.ch !== ' ', back = followed && l.tendCut != null ? 1 - easeOut(((now - l.tendCut) * sp) / 220) : followed ? 0 : 1;
        if (l.tend.length && back > 0) {
          let fr = easeOut(((now - l.tb) * sp - 150) / 450) * back;
          if (l.cut != null) fr *= 1 - easeOut(((now - l.cut) * sp) / 150) * Math.min(0.85, st.recoil / (0.6 * sz));
          for (const e of l.tend) this.drawStem(FB, e, l, age, kk, st, f, amp, layer, fr * kk);
        }
      }
    };
    pass(0);
    for (const l of L) {
      if (l.ch === ' ') continue;
      // letters ease in as they are typed and out as they wither
      const a = st.textAll ? 1 : l.dead != null ? 1 - (now - l.dead) / 200 : Math.min(1, 0.15 + ((now - l.birth) * sp) / 160);
      if (a <= 0) continue;
      if (a >= 1) this.typeGlyph(B, l, st); else B.group({ alpha: Math.max(0.02, a) }, G => this.typeGlyph(G, l, st));
    }
    pass(1);
  }
}

/**
 * A blocky pixel sky with a slow day and night cycle (about 3 minutes): a square sun and moon cross the sky, stars blink in as squares at night,
 * square clouds drift, and stepped hills sit in front. Everything is axis-aligned rectangles on a coarse grid, so it is cheap and crisp.
 */
function drawVoxelSky(B: Backend, C: Palette, W: number, H: number, now: number) {
  const u = Math.max(6, Math.round(Math.min(W, H) / 52)), cyc = ((now / 1000) / 180) % 1, ang = cyc * Math.PI * 2, day = Math.max(0, Math.sin(ang)), night = 1 - Math.min(1, day * 2.2);
  B.vgradient(W, H, C.bg2 || C.bg, mixHex(C.bg, C.flower, 0.22 * day));
  const sx = (c: number) => Math.round(((c % 1) * (W + u * 8) - u * 4) / u) * u, sunX = sx(0.5 - Math.cos(ang) * 0.5), sunY = Math.round((H * 0.62 - Math.abs(Math.sin(ang)) * H * 0.46) / u) * u;
  if (day > 0.02) { B.alpha(0.18 * day); B.rect(sunX - u * 3, sunY - u * 3, u * 10, u * 10, C.flower); B.alpha(0.9); B.rect(sunX, sunY, u * 4, u * 4, mixHex(C.flower, C.text, 0.4)); }
  const moonX = sx(0.5 + Math.cos(ang) * 0.5), moonY = Math.round((H * 0.62 - Math.abs(Math.sin(ang + Math.PI)) * H * 0.4) / u) * u;
  if (night > 0.05) { B.alpha(0.9 * night); B.rect(moonX, moonY, u * 3, u * 3, C.text); B.alpha(0.25 * night); B.rect(moonX + u, moonY, u, u, C.bg); B.rect(moonX, moonY + u * 2, u, u, C.bg); }
  for (let i = 0; i < 44; i++) { const x = Math.floor(hash1(i * 12.9) * (W / u)) * u, y = Math.floor(hash1(i * 78.2 + 5) * (H * 0.55 / u)) * u, tw = 0.5 + 0.5 * Math.sin(now / 900 + i * 2.3); B.alpha(night * (0.25 + 0.6 * tw)); B.rect(x, y, u * (i % 7 === 0 ? 2 : 1), u * (i % 7 === 0 ? 2 : 1), C.text); }
  for (let i = 0; i < 5; i++) {
    const x = Math.round((((hash1(i * 3.7) + now / (95000 + i * 22000)) % 1) * (W + u * 20) - u * 10) / u) * u, y = Math.round((H * (0.14 + hash1(i * 9.1) * 0.3)) / u) * u, w = u * (6 + (i % 3) * 3);
    B.alpha(0.12 + 0.1 * day); B.rect(x, y, w, u * 2, C.text); B.rect(x + u * 2, y - u, w - u * 4, u, C.text); B.rect(x + u, y + u * 2, w - u * 2, u, C.text);
  }
  for (let l = 0; l < 3; l++) {
    const col = mixHex(mixHex(C.bg, C.stem, 0.16 + l * 0.12), '#000000', 0.12 + 0.18 * l + 0.25 * night), base = H * (0.7 + l * 0.08), cw = u * 2;
    B.alpha(1); for (let x = 0, k = 0; x < W + cw; x += cw, k++) { const hgt = Math.round((Math.sin(k * 0.21 + l * 2.1) * 3 + Math.sin(k * 0.07 + l) * 5 + hash1(k * 1.7 + l * 11) * 2) / 1) * u * 0.5, y = Math.round((base - hgt) / u) * u; B.rect(x, y, cw + 1, H - y + 2, col); }
  }
  B.alpha(0.5 * night); B.rect(0, 0, W, H, '#05060F'); B.alpha(1);
}
