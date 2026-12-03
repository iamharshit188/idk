import { mix, rng, type Rand } from '@/engine/core/rng';
import { bezier, pointAt, type Pt } from '@/engine/core/geom';
import type { BloomEl, El, LeafEl, Letter, Seg, StemEl } from '@/engine/core/types';

export interface GenCtx { width: (ch: string) => number; density: number }
interface WP { roseP: number; leafy: number; dens: number; lean: number; big: number; curvy: number; bridgeP: number; w: number }
interface GrowOpts { base?: Pt; dir?: number; len?: number; pts?: Pt[]; d0: number; tip?: string | null; depth?: number; layer0?: 0 | 1 }

const wordParams = (ws: number, d: number): WP => {
  const r = rng(mix(ws, 7, 13));
  return { roseP: 0.3 + r() * 0.3, leafy: (0.6 + r() * 0.8) * d, dens: d, lean: (r() - 0.5) * 0.6, big: 0.85 + r() * 0.45, curvy: 0.8 + r() * 0.6, bridgeP: Math.min(0.95, (0.45 + r() * 0.35) * d), w: 0.5 };
};
function vine(base: Pt, dir: number, len: number, amp: number, waves: number, ph: number, bend: number, n = 40): Pt[] {
  const P: Pt[] = [[base[0], base[1]]], step = len / n; let x = base[0], y = base[1];
  for (let i = 1; i <= n; i++) { const u = i / n, a = dir + bend * u + amp * Math.sin(u * Math.PI * waves + ph) * Math.min(1, u * 3); x += Math.cos(a) * step; y += Math.sin(a) * step; P.push([x, y]); }
  return P;
}
function curl(P: Pt[], sign: number, rad: number): Pt[] {
  const n = P.length, e = P[n - 1], a = Math.atan2(e[1] - P[n - 2][1], e[0] - P[n - 2][0]);
  const c: Pt = [e[0] - Math.sin(a) * sign * rad, e[1] + Math.cos(a) * sign * rad], a0 = Math.atan2(e[1] - c[1], e[0] - c[0]);
  for (let i = 1; i <= 14; i++) { const u = i / 14, t = a0 + sign * u * Math.PI * 1.6, rr = rad * (1 - 0.5 * u); P.push([c[0] + Math.cos(t) * rr, c[1] + Math.sin(t) * rr]); }
  return P;
}
function weave(r: Rand, startLayer: 0 | 1): Seg[] {
  const cuts: number[] = [], nc = 1 + Math.floor(r() * 3);
  for (let i = 0; i < nc; i++) cuts.push(0.15 + r() * 0.7);
  cuts.sort((a, b) => a - b);
  const segs: Seg[] = []; let u0 = 0, layer: 0 | 1 = startLayer;
  for (const c of cuts) { if (c <= u0) continue; segs.push({ u0, u1: c, layer }); u0 = r() < 0.3 ? Math.min(0.98, c + 0.02 + r() * 0.03) : c; layer = layer === 0 ? 1 : 0; }
  segs.push({ u0, u1: 1, layer }); return segs;
}
export const layerAt = (segs: Seg[], u: number): 0 | 1 => { for (const s of segs) if (u >= s.u0 && u <= s.u1) return s.layer; return segs[segs.length - 1].layer; };

function grow(r: Rand, E: El[], nid: () => number, p: WP, o: GrowOpts): Pt[] {
  const tip = o.tip || (r() < p.roseP ? 'bloom' : r() < 0.45 ? 'fan' : r() < 0.6 ? 'leaf' : 'curl');
  let P = o.pts || vine(o.base!, o.dir!, o.len!, (0.35 + r() * 0.45) * p.curvy, 1 + r() * 1.6, r() * 6.28, (r() - 0.5) * 1.2, 40);
  if (tip === 'curl') P = curl(P, r() < 0.5 ? -1 : 1, 0.05 + r() * 0.05);
  const segs = weave(r, o.layer0 != null ? o.layer0 : r() < 0.5 ? 0 : 1), dur = Math.max(320, (o.len || 0.8) * 620), thorns: { u: number; s: number }[] = [];
  for (let i = 0, nt = Math.floor(r() * 2.5); i < nt; i++) thorns.push({ u: 0.15 + r() * 0.65, s: r() < 0.5 ? -1 : 1 });
  const stem: StemEl = { k: 'stem', id: nid(), pts: P, segs, d0: o.d0, dur, w: o.depth ? 0.82 : 1, thorns };
  E.push(stem);
  let sd = r() < 0.5 ? -1 : 1;
  for (let i = 0, nl = Math.floor(r() * 2.8 * p.leafy); i < nl; i++) {
    const u = 0.25 + r() * 0.6, [q, a] = pointAt(P, u); sd = -sd;
    E.push({ k: 'leaf', id: nid(), x: q[0], y: q[1], a: a + sd * (0.55 + r() * 0.5), L: (0.14 + r() * 0.2) * (o.depth ? 0.8 : 1), bend: (r() - 0.5) * 1.2, layer: layerAt(segs, u), d0: o.d0 + dur * u, kr: r() } as LeafEl);
  }
  const [tp, ta] = pointAt(P, 1), td = o.d0 + dur * 0.8, tl = layerAt(segs, 1);
  if (tip === 'bloom') {
    const R = (0.13 + r() * 0.15) * p.big * (o.depth ? 0.75 : 1);
    const over = tp[1] > -0.78 && tp[1] < 0.05 && Math.abs(tp[0]) < p.w * 0.5; // keep the letter legible
    const layer: 0 | 1 = over ? (r() < 0.22 ? 1 : 0) : r() < 0.6 ? 1 : tl;
    E.push({ k: 'bloom', kr: r(), id: nid(), x: tp[0], y: tp[1], R, rot: (r() - 0.5) * 1.0, ph1: r() * 6.28, ph2: r() * 6.28, turns: 1.8 + r() * 1, n: 9 + Math.floor(r() * 5), layer, d0: td } as BloomEl);
    if (r() < 0.2) { const oo = ta + (r() < 0.5 ? 1 : -1) * 1.3; E.push({ k: 'bloom', kr: r(), id: nid(), x: tp[0] + Math.cos(oo) * R * 1.4, y: tp[1] + Math.sin(oo) * R * 1.4, R: R * (0.6 + r() * 0.3), rot: (r() - 0.5) * 1.2, ph1: r() * 6.28, ph2: r() * 6.28, turns: 1.6, n: 9, layer, d0: td + 140 } as BloomEl); }
  } else if (tip === 'fan') {
    const spread = 0.6 + r() * 0.3;
    for (let j = 0; j < 2; j++) E.push({ k: 'leaf', id: nid(), x: tp[0], y: tp[1], a: ta + (j - 0.5) * spread, L: 0.2 + r() * 0.2, bend: (j - 0.5) * 0.8, layer: tl, d0: td + j * 60, kr: r() } as LeafEl);
  } else if (tip === 'leaf') {
    E.push({ k: 'leaf', id: nid(), x: tp[0], y: tp[1], a: ta + (r() - 0.5) * 0.3, L: 0.16 + r() * 0.16, bend: r() - 0.5, layer: tl, d0: td, kr: r() } as LeafEl);
  }
  if (!o.depth && r() < 0.3) { const u = 0.35 + r() * 0.35, [q, a] = pointAt(P, u); grow(r, E, nid, p, { base: q, dir: a + (r() < 0.5 ? -1 : 1) * (0.7 + r() * 0.4), len: (o.len || 0.8) * (0.35 + r() * 0.2), d0: o.d0 + dur * u, depth: 1, layer0: layerAt(segs, u) }); }
  return P;
}

export function genLetter(l: Letter, seed: number, ctx: GenCtx) {
  const r = rng(mix(seed, l.ws, l.wi, l.ch.codePointAt(0) || 0, l.idx)), p = wordParams(l.ws, ctx.density), E: El[] = []; let k0 = 0;
  const nid = () => l.id * 100 + k0++, w = ctx.width(l.ch), inX = () => (r() - 0.5) * w * 0.7; p.w = w;
  const nUp = 1 + (r() < 0.45 * p.dens ? 1 : 0);
  for (let i = 0; i < nUp; i++) grow(r, E, nid, p, { base: [inX(), -r() * 0.3], dir: -Math.PI / 2 + p.lean * 0.5 + (r() - 0.5) * 0.7, len: 0.6 + r() * 0.5, d0: 40 + i * 130, tip: l.wi === 0 && i === 0 ? 'bloom' : null });
  if (r() < 0.4 * p.dens) grow(r, E, nid, p, { base: [inX(), -0.1 - r() * 0.35], dir: Math.PI / 2 + (r() - 0.5) * 0.8, len: 0.35 + r() * 0.35, d0: 160 });
  if (l.prev && r() < p.bridgeP) {
    const px = -(ctx.width(l.prev.ch) + w) / 2, a: Pt = [inX(), -0.05 - r() * 0.55], b: Pt = [px + (r() - 0.5) * 0.25, -0.05 - r() * 0.55];
    const bulge = (r() < 0.55 ? -1 : 1) * (0.4 + r() * 0.4), dx = b[0] - a[0];
    let P = bezier(a, [a[0] + dx * 0.15, a[1] + bulge], [b[0] - dx * 0.15, b[1] + bulge * 0.9], b, 40);
    if (r() < 0.45) P = P.slice(0, Math.floor(P.length * (0.7 + r() * 0.2)));
    grow(r, E, nid, p, { pts: P, len: Math.abs(dx) + Math.abs(bulge), d0: 90, tip: r() < 0.5 ? 'curl' : r() < 0.5 ? 'leaf' : 'bloom' });
  }
  if (l.wi === 0) grow(r, E, nid, p, { base: [-w * 0.3, -0.15 - r() * 0.4], dir: Math.PI + (r() - 0.5) * 1.2, len: 0.45 + r() * 0.3, d0: 120, tip: 'curl' });
  l.els = E; l.endEls = null;
  const T: El[] = [], tr = rng(mix(seed, l.idx, l.wi, 99));
  grow(tr, T, () => l.id * 100 + 90 + T.length, p, { base: [w * 0.25, -0.1 - tr() * 0.45], dir: (tr() - 0.5) * 1.4, len: 0.45 + tr() * 0.25, d0: 0, tip: 'curl', depth: 1 });
  l.tend = T.filter((e): e is StemEl => e.k === 'stem').slice(0, 1);
}
export function genEnd(l: Letter, rel: number, seed: number, ctx: GenCtx) {
  const r = rng(mix(seed, l.ws, l.wi, l.idx, 77)), p = wordParams(l.ws, ctx.density), E: El[] = []; let k0 = 50;
  const nid = () => l.id * 100 + k0++, w = ctx.width(l.ch), n = 1 + Math.floor(r() * 2.5); p.w = w;
  for (let i = 0; i < n; i++) grow(r, E, nid, p, { base: [(r() - 0.2) * w * 0.6, -r() * 0.5], dir: -Math.PI / 2 + 0.6 + (i - (n - 1) / 2) * 0.9 + (r() - 0.5) * 0.4, len: 0.4 + r() * 0.45, d0: rel + 40 + i * 90, depth: 1, tip: i === 0 || r() < 0.5 ? 'bloom' : 'fan' });
  l.endEls = E;
}
