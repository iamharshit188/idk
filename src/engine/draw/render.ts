import { clamp, easeOut, hash1, spring } from '@/engine/core/rng';
import { petal, pointAt, rangePts, ribbon, type Pt } from '@/engine/core/geom';
import { drawBloom, kindFor } from '@/engine/draw/blooms';
import { layerAt } from '@/engine/garden/plant';
import type { Backend } from '@/engine/draw/backend';
import type { Palette } from '@/engine/config/palettes';
import type { BgId, BloomId, FontId, LeafId, StemId, TypeId } from '@/engine/config/settings';
import type { BloomEl, El, LeafEl, Letter, StemEl } from '@/engine/core/types';

export interface Perch { id: number; x: number; y: number; R: number; kind: string }
export interface RenderOpts {
  letters: Letter[]; S: number; C: Palette; font: FontId; bloom: BloomId; stem: StemId; leaf: LeafId; typeStyle: TypeId;
  boil: boolean; recoil: number; speed: number; wither: number; face: boolean; wind: number; weight: number;
  textAll?: boolean; warp?: (x: number, y: number, l: Letter) => Pt; rotw?: (e: El) => number; perchOn?: boolean; noKick?: boolean;
  near?: (x: number, y: number) => Pt | null; bloomSize?: number; leafSize?: number;
}
export const mixHex = (a: string, b: string, t: number) => { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16), ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t); return '#' + [16, 8, 0].map(sh => ch(sh).toString(16).padStart(2, '0')).join(''); };
export function drawBackground(B: Backend, kind: BgId, C: Palette, W: number, H: number, now: number, transparent: boolean) {
  if (transparent) return;
  const dark = lum(C.bg) < 0.45;
  B.rect(0, 0, W, H, C.bg);
  if (kind === 'gradient') B.gradient(W, H, C.bg2 || C.bg, C.bg);
  else if (kind === 'sunrise') B.vgradient(W, H, C.bg, mixHex(C.bg, C.flower, dark ? 0.38 : 0.3));
  else if (kind === 'waves') { B.alpha(dark ? 0.16 : 0.2); for (let k = 0; k < 9; k++) { const y0 = H * (0.38 + k * 0.075), pts: Pt[] = []; for (let x = -10; x <= W + 10; x += Math.max(8, W / 60)) pts.push([x, y0 + Math.sin(x / (W * 0.09) + now / 2200 + k * 0.8) * H * 0.012 * (1 + k * 0.25)]); B.stroke(pts, k % 2 ? C.stem : C.text, Math.max(1, H * 0.003)); } B.alpha(1); }
  else if (kind === 'bokeh') { for (let i = 0; i < 16; i++) { const r = (0.04 + hash1(i * 7.7) * 0.1) * Math.min(W, H), x = (hash1(i * 3.1) * 1.2 - 0.1) * W + Math.sin(now / 5000 + i) * 14, y = (hash1(i * 5.9 + 2) * 1.2 - 0.1) * H + Math.cos(now / 6000 + i * 2) * 12; B.alpha(0.06 + hash1(i * 1.9) * 0.07); B.circle(x, y, r, i % 3 ? C.flower : C.stem); } B.alpha(1); }
  else if (kind === 'paper') { const g = Math.max(26, Math.round(H / 20)); B.alpha(0.13); for (let y = g * 2; y < H; y += g) B.line([0, y], [W, y], C.text, 1); B.alpha(0.3); B.line([W * 0.08, 0], [W * 0.08, H], C.flower, 1.5); B.alpha(1); }
  else if (kind === 'grid') { const g = Math.max(24, Math.round(Math.min(W, H) / 22)); B.alpha(0.1); for (let x = g / 2; x < W; x += g) B.line([x, 0], [x, H], C.text, 1); for (let y = g / 2; y < H; y += g) B.line([0, y], [W, y], C.text, 1); B.alpha(1); }
  else if (kind === 'dots') { const g = Math.max(22, Math.round(Math.min(W, H) / 26)); B.alpha(0.18); for (let x = g / 2; x < W; x += g) for (let y = g / 2; y < H; y += g) B.circle(x, y, 1.6, C.text); B.alpha(1); }
  else if (kind === 'grain') B.grain(W, H, dark ? 0.1 : 0.16, dark);
  else if (kind === 'stars') {
    for (let i = 0; i < 140; i++) { const x = hash1(i * 12.9) * W, y = hash1(i * 78.2 + 5) * H, r = 0.5 + hash1(i * 3.3) * 1.5, tw = 0.5 + 0.5 * Math.sin(now / 900 + i * 1.7); B.alpha(0.25 + 0.6 * tw * hash1(i * 9.1 + 2)); B.circle(x, y, r, C.text); }
    B.alpha(1);
  }
}
export const lum = (hex: string) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

export class Renderer {
  perch: Perch[] = []; fa = new Map<number, [number, number]>(); private _now = 0;
  /** per-frame jitter (hand-drawn "boil") */
  private jit(id: number, f: number, amp: number): [number, number, number] { return amp ? [(hash1(id * 1.37 + f * 7.13) * 2 - 1) * amp, (hash1(id * 2.71 + f * 3.11) * 2 - 1) * amp, (hash1(id * 5.3 + f * 1.7) * 2 - 1) * 0.035] : [0, 0, 0]; }
  private wpt(st: RenderOpts, l: Letter, x: number, y: number): Pt {
    const now = this._now;
    if (!st.noKick) { const t = ((now - l.birth) * st.speed) / 1000; if (t > 0 && t < 2.5) { const hh = Math.max(0, (l.y - y) / st.S), dmp = Math.exp(-t * 3.2), dir = l.id % 2 ? 1 : -1; x += st.S * 0.07 * hh * dmp * Math.sin(t * 11) * dir; y += st.S * 0.035 * hh * dmp * Math.sin(t * 11 + 1.2); } }
    if (st.wind) { const hh = Math.max(0, (l.y - y) / st.S); x += Math.sin((now / 1000) * 1.35 + l.x * 0.004 + hh * 1.3) * st.S * 0.03 * hh * hh * st.wind; y += Math.cos((now / 1000) * 1.1 + l.x * 0.003) * st.S * 0.006 * hh * st.wind; }
    if (st.face) { const hh = clamp((l.y - y) / st.S, 0, 2.5), f = hh * hh * 0.5 + hh * 0.5; x += l.lean[0] * st.S * 0.1 * f; y += l.lean[1] * st.S * 0.05 * f; }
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
    const sz = st.S, fr = frO != null ? frO : easeOut((age - e.d0) / e.dur) * kk; if (fr <= 0) return;
    const jt = this.jit(e.id, f, amp), P = e.pts.map(p => this.wpt(st, l, l.x + p[0] * sz + jt[0], l.y + p[1] * sz + jt[1])), w = sz * 0.022 * (e.w || 1) * st.weight;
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
      const pairs = 7; for (let i = 1; i <= pairs; i++) { const u = i / (pairs + 1), q = ax(u), len = L * 0.3 * (1 - u * 0.75); for (const sd of [-1, 1]) B.fill(petal(q[0], q[1], a + sd * 1.0, len, len * 0.3, 7), C.stem); }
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
    if (e.k === 'leaf') { const le = e as LeafEl, sc = spring((age - le.d0) / 1000, 7, 15) * kk; if (sc <= 0) return; const p = wx(le.x, le.y); this.leaf(B, st, p[0], p[1], le.a + jt[2] + rw, le.L * sz * sc * (st.leafSize || 1), le.bend); }
    else if (e.k === 'bloom') {
      const be = e as BloomEl, a = age - be.d0; if (a < 0 || kk <= 0.001) return;
      const kind = kindFor(st.bloom, be.kr), p = wx(be.x, be.y), tl = st.face && kind === 'rose' ? this.faceTurn(st, be, p[0], p[1]) : null;
      if ((st.face || st.perchOn) && l.dead == null && a > 700) this.perch.push({ id: be.id, x: p[0], y: p[1], R: be.R * sz * kk * (st.bloomSize || 1), kind });
      drawBloom(B, st.C, kind, be, p[0], p[1], be.R * sz * kk * (st.bloomSize || 1), be.rot + jt[2] + rw + (tl ? tl[0] * 0.22 : 0), a, tl);
    }
  }
  private typeGlyph(B: Backend, l: Letter, st: RenderOpts) {
    const S = st.S, C = st.C, f = st.font;
    switch (st.typeStyle) {
      case 'outline': B.glyph(f, l.ch, l.x, l.y, S, { stroke: C.text, sw: Math.max(1.5, S * 0.022) }); break;
      case 'shadow': B.glyph(f, l.ch, l.x, l.y, S, { fill: C.stem, dx: S * 0.03, dy: S * 0.035, alpha: 0.5 }); B.glyph(f, l.ch, l.x, l.y, S, { fill: C.text }); break;
      case 'duo': B.glyph(f, l.ch, l.x, l.y, S, { fill: C.flower, dx: S * 0.028, dy: S * 0.02 }); B.glyph(f, l.ch, l.x, l.y, S, { fill: C.text }); break;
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
    const pass = (layer: number) => {
      for (const l of L) {
        if (l.ch === ' ') continue;
        const age = (now - l.birth) * sp, kk = kd(l);
        const each = (e: El) => { if (e.k === 'stem') this.drawStem(B, e, l, age, kk, st, f, amp, layer); else if (e.layer === layer) this.drawEl(B, e, l, age, kk, st, f, amp); };
        l.els.forEach(each); if (l.endEls) l.endEls.forEach(each);
        const i = act.indexOf(l), nx = i >= 0 ? act[i + 1] : null;
        if (l.tend.length && (l.dead != null || !nx || nx.ch === ' ')) {
          let fr = easeOut(((now - l.tb) * sp - 150) / 450);
          if (l.cut != null) fr *= 1 - easeOut(((now - l.cut) * sp) / 150) * Math.min(0.85, st.recoil / (0.6 * sz));
          for (const e of l.tend) this.drawStem(B, e, l, age, kk, st, f, amp, layer, fr * kk);
        }
      }
    };
    pass(0);
    for (const l of L) if (l.ch !== ' ' && (st.textAll || l.dead == null)) this.typeGlyph(B, l, st);
    pass(1);
  }
}
