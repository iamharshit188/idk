import { clamp, easeOut, mix, rng, TAU } from '@/engine/core/rng';
import { layoutCore } from '@/engine/core/layout';
import { genEnd, genLetter } from '@/engine/garden/plant';
import { newLetter, type Letter } from '@/engine/core/types';
import { drawButterfly } from '@/engine/draw/fauna';
import { drawRealButterfly } from '@/engine/draw/visitors';
import { Renderer, drawBackground, type RenderOpts } from '@/engine/draw/render';
import { resolvePalette } from '@/engine/config/theme';
import { ASPECTS, type PresetId, type Settings } from '@/engine/config/settings';
import { ellipse, type Pt } from '@/engine/core/geom';
import type { Backend } from '@/engine/draw/backend';
import type { FontStore } from '@/engine/core/fonts';

export const PRESETS: { id: PresetId; label: string; sub: string; T: number }[] = [
  { id: 'breathe', label: 'Breathe', sub: 'Slow sway · 3s', T: 3000 },
  { id: 'grow', label: 'Grow & wither', sub: 'Bloom, then back · 6s', T: 6000 },
  { id: 'typed', label: 'Typed', sub: 'Type, cut, repeat · 5s', T: 5000 },
  { id: 'wind', label: 'Gust', sub: 'Wind sweeps through · 4s', T: 4000 },
  { id: 'reach', label: 'Reach', sub: 'Stems follow a light · 6s', T: 6000 },
  { id: 'scatter', label: 'Scatter', sub: 'Random bloom, fade · 6s', T: 6000 },
  { id: 'visit', label: 'Visitor', sub: 'Butterfly drops by · 7s', T: 7000 },
  { id: 'ripple', label: 'Ripple', sub: 'Bloom spreads outward · 6s', T: 6000 },
  { id: 'spin', label: 'Swirl', sub: 'Flora twists in place · 5s', T: 5000 },
  { id: 'cascade', label: 'Cascade', sub: 'Line by line · 6s', T: 6000 }
];
export interface Poster { W: number; H: number; letters: Letter[]; S: number; T: number; preset: PresetId }

export function buildPoster(fonts: FontStore, s: Settings): Poster {
  const [W, H] = ASPECTS[s.aspect], pr = PRESETS.find(p => p.id === s.preset) || PRESETS[0], text = ([...(s.posterText || '')].slice(0, 40).join('') || ' '), seed = s.posterSeed;
  const width = (ch: string) => fonts.width(s.font, ch), ctx = { width, density: s.density, habit: s.habit };
  const L: Letter[] = []; let prev: Letter | null = null, i = 0;
  for (const ch of text) {
    const l = newLetter(ch, 9000 + i, i, 0);
    if (ch === ' ') { prev = l; L.push(l); i++; continue; }
    const same = !!prev && prev.ch !== ' ';
    l.ws = same ? prev!.ws : mix(seed, i, 5); l.wi = same ? prev!.wi + 1 : 0; l.prev = same ? prev : null; i++;
    genLetter(l, seed, ctx); L.push(l); prev = l;
  }
  const n = L.length, id = pr.id;
  const step = id === 'grow' ? Math.min(110, 3000 / n) : id === 'typed' ? Math.min(85, 3600 / n) : 0, off = id === 'grow' ? 200 : id === 'typed' ? 300 : 0;
  L.forEach((l, k) => { l.b = off + k * step; });
  if (id === 'scatter') { const r = rng(mix(seed, 31)); L.forEach(l => { l.b = 150 + r() * 2400; }); }
  const wd = Math.min(60, 900 / n);
  L.forEach((l, k) => { l.d = id === 'scatter' ? 4700 + k * 8 : 4200 + (n - 1 - k) * wd; const nx = L[k + 1]; l.cutRel = null; if (id !== 'scatter' && l.ch !== ' ' && nx && nx.ch === ' ') { l.cutRel = Math.max(30, (nx.b || 0) - (l.b || 0)); genEnd(l, l.cutRel, seed, ctx); } });
  const res = layoutCore(L, W, H, false, width); const sz = res.S;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const addP = (l: Letter, x: number, y: number, r = 0) => { const X = l.tx + x * sz, Y = l.ty + y * sz, R = r * sz; x0 = Math.min(x0, X - R); x1 = Math.max(x1, X + R); y0 = Math.min(y0, Y - R); y1 = Math.max(y1, Y + R); };
  for (const l of L) {
    if (l.ch === ' ') continue; addP(l, -l.tw / sz / 2, -0.75); addP(l, l.tw / sz / 2, 0.1);
    for (const e of [...l.els, ...(l.endEls || [])]) { if (e.k === 'stem') e.pts.forEach(q => addP(l, q[0], q[1], 0.02)); else if (e.k === 'leaf') addP(l, e.x, e.y, e.L); else addP(l, e.x, e.y, e.R * 1.2); }
  }
  let tx0 = 1e9, tx1 = -1e9, ty0 = 1e9, ty1 = -1e9;
  for (const l of L) if (l.ch !== ' ') { tx0 = Math.min(tx0, l.tx - l.tw / 2); tx1 = Math.max(tx1, l.tx + l.tw / 2); ty0 = Math.min(ty0, l.ty - 0.72 * sz); ty1 = Math.max(ty1, l.ty); }
  const bcx = (tx0 + tx1) / 2, bcy = (ty0 + ty1) / 2, k = Math.min(1.25, (W * 0.44) / Math.max(1, bcx - x0, x1 - bcx), (H * 0.44) / Math.max(1, bcy - y0, y1 - bcy));
  L.forEach(l => { l.tx = W / 2 + (l.tx - bcx) * k; l.ty = H / 2 + (l.ty - bcy) * k; l.tw *= k; l.x = l.tx; l.y = l.ty; });
  if (id === 'ripple') L.forEach(l => { if (l.ch === ' ') { l.b = 0; return; } l.b = 150 + (Math.hypot(l.tx - W / 2, l.ty - H / 2) / (Math.hypot(W, H) / 2)) * 2200; l.d = 4800 + ((l.b || 150) - 150) * 0.4; });
  if (id === 'cascade') L.forEach(l => { l.b = 200 + l.line * 900 + (l.idx % 40) * 22; l.d = 4400 + l.line * 120; });
  return { W, H, letters: L, S: sz * k, T: pr.T, preset: id };
}

function flyPath(B: Backend, rend: Renderer, tt: number, P: Poster, C: RenderOpts['C'], real: boolean) {
  const ps = rend.perch.slice().sort((a, b) => a.x - b.x); if (!ps.length) return;
  const { W, H } = P, p1 = ps[Math.floor(ps.length * 0.25)], p2 = ps[Math.min(ps.length - 1, Math.floor(ps.length * 0.75))];
  const A: Pt = [-W * 0.08, H * 0.28], s1: Pt = [p1.x, p1.y - p1.R * 0.55], s2: Pt = [p2.x, p2.y - p2.R * 0.55], E: Pt = [W * 1.07, H * 0.24], sz = Math.max(12, P.S * 0.09), t = tt / 1000;
  const eo = (v: number) => easeOut(clamp(v, 0, 1)), leg = (a: Pt, b: Pt, u: number, lift: number): Pt => { const e = eo(u); return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e - Math.sin(e * Math.PI) * lift]; };
  let p: Pt, flying = true, vx = 0;
  if (t < 1.8) { p = leg(A, s1, t / 1.8, H * 0.15); vx = 1; } else if (t < 3.4) { p = s1; flying = false; } else if (t < 4.6) { p = leg(s1, s2, (t - 3.4) / 1.2, H * 0.13); vx = s2[0] > s1[0] ? 1 : -1; } else if (t < 5.8) { p = s2; flying = false; } else { p = leg(s2, E, (t - 5.8) / 1.2, H * 0.06); vx = 1; }
  let o: number, ang: number;
  if (flying) { o = Math.abs(Math.cos(t * 17)); p = [p[0] + Math.sin(t * 7) * 6, p[1] + Math.sin(t * 13) * 4]; ang = vx * 0.3; }
  else { const burst = (t > 2.4 && t < 2.8) || (t > 5 && t < 5.3); o = burst ? 0.2 + 0.8 * Math.abs(Math.cos(t * 9)) : 0.3 + 0.1 * Math.sin(t * 3); ang = 0; }
  (real ? drawRealButterfly : drawButterfly)(B, p[0], p[1], sz, ang, o, C);
}

/** Draw one frame of a poster loop at time t (ms). Pure function of (poster, settings, t) apart from the renderer's transient lean/face state. */
export function drawPoster(B: Backend, rend: Renderer, P: Poster, s: Settings, t: number) {
  const { W, H } = P, C = resolvePalette(s), tt = ((t % P.T) + P.T) % P.T, L = P.letters, sz = P.S;
  drawBackground(B, s.bg, C, W, H, tt, s.transparent);
  const st: RenderOpts = { letters: L, S: sz, C, font: s.font, bloom: s.bloom, stem: s.stem, leaf: s.leaf, typeStyle: s.typeStyle, boil: s.boil, recoil: s.recoil, speed: 1, wither: 600, face: false, wind: 0, weight: s.weight, bloomSize: s.bloomSize, finish: s.finish, leafSize: s.leafSize, textAll: true };
  L.forEach(l => { l.x = l.tx; l.y = l.ty; l.dead = null; });
  const set = (base: number) => L.forEach(l => { l.birth = base + (l.b || 0); l.tb = l.birth; l.cut = l.cutRel != null ? l.birth + l.cutRel : null; });
  const id = P.preset; let light: Pt | null = null;
  if (id === 'breathe') {
    set(-1e5); const ph = (tt / P.T) * TAU;
    st.warp = (x, y, l) => { const h = Math.max(0, (l.y - y) / sz); return [x + Math.sin(ph + l.x * 0.004 + h * 1.1) * sz * 0.03 * h, y + Math.cos(ph + x * 0.003) * sz * 0.008 * h]; };
    st.rotw = e => Math.sin(ph + e.id * 0.7) * 0.12;
  } else if (id === 'grow' || id === 'scatter' || id === 'ripple' || id === 'cascade') {
    set(0); L.forEach(l => { if (tt >= (l.d || 0)) l.dead = l.d || 0; });
  } else if (id === 'wind') {
    set(-1e5); const u = tt / P.T, front = -0.35 + u * 1.9;
    const gust = (x: number) => { const d = x / W - front; return d < 0 ? Math.exp(d * 2.2) * Math.cos(-d * 9) : Math.exp(-d * d * 30); };
    st.warp = (x, y, l) => { const hh = Math.max(0, (l.y - y) / sz), gg = gust(l.x), idle = Math.sin((tt / 1000) * 1.6 + l.x * 0.01) * 0.012; return [x + (gg * 0.13 + idle) * sz * (hh * hh * 0.6 + hh * 0.4), y + Math.abs(gg) * 0.02 * sz * hh]; };
    st.rotw = e => gust(e.k === 'stem' ? 0 : (e as { x: number }).x) * 0.35;
  } else if (id === 'reach') {
    set(-1e5); const ph = (tt / P.T) * TAU, lx = W / 2 + Math.sin(ph) * W * 0.4, ly = H / 2 + Math.sin(ph * 2) * H * 0.24; light = [lx, ly];
    st.warp = (x, y, l) => { const dx = lx - l.x, dy = ly - (l.y - sz * 0.6), d = Math.hypot(dx, dy) || 1, w = Math.max(0, 1 - d / (Math.min(W, H) * 0.52)), q = w * w * (3 - 2 * w), hh = clamp((l.y - y) / sz, 0, 2.5), f = hh * hh * 0.5 + hh * 0.5; return [x + (dx / d) * q * sz * 0.12 * f, y + (dy / d) * q * sz * 0.06 * f]; };
    st.rotw = e => (e.k === 'stem' ? 0 : Math.sin(Math.atan2(ly - (e as { y: number }).y, lx - (e as { x: number }).x)) * 0.15);
  } else if (id === 'visit') {
    set(-1e5); st.perchOn = true; rend.perch = []; const ph = (tt / P.T) * TAU;
    st.warp = (x, y, l) => { const hh = Math.max(0, (l.y - y) / sz); return [x + Math.sin(ph + l.x * 0.004 + hh) * sz * 0.015 * hh, y]; };
  } else if (id === 'spin') {
    set(-1e5); const ph = (tt / P.T) * TAU;
    st.warp = (x, y, l) => { const hh = clamp((l.y - y) / sz, 0, 2.5), a = Math.sin(ph) * 0.2 * hh, dx = x - l.x, dy = y - l.y, c = Math.cos(a), s2 = Math.sin(a); return [l.x + dx * c - dy * s2, l.y + dx * s2 + dy * c]; };
    st.rotw = () => Math.sin(ph) * 0.2;
  } else { // typed
    if (tt >= 4400) return; set(0); st.letters = L.filter(l => tt >= (l.birth || 0)); st.textAll = false;
  }
  rend.render(B, tt, st);
  if (light) { const r = sz * 0.09; B.fill(ellipse(light[0], light[1], r, r, 0, 20), C.line); }
  if (id === 'visit') flyPath(B, rend, tt, P, C, s.finish === 'real');
  if (id === 'typed') { const born = st.letters, last = born[born.length - 1]; if (Math.floor(tt / 400) % 2 === 0 || (last && tt - last.birth < 300)) { const x = last ? last.tx + last.tw / 2 + 0.07 * sz : W / 2, y = last ? last.ty - 0.33 * sz : H / 2, w = Math.max(2, sz * 0.03); B.rect(x - w / 2, y - 0.4 * sz, w, 0.8 * sz, C.text); } }
}
