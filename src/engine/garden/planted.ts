import { drawBloom, drawBloomReal, kindFor } from '@/engine/draw/blooms';
import { drawRealLeaf, realStem, settle } from '@/engine/draw/real';
import type { Backend } from '@/engine/draw/backend';
import { clamp, easeOut, mix, rng, spring } from '@/engine/core/rng';
import { petal, type Pt } from '@/engine/core/geom';
import type { BloomEl } from '@/engine/core/types';
import type { Palette } from '@/engine/config/palettes';
import type { Settings } from '@/engine/config/settings';

/** a flower planted by a double-click, or a small one painted in Draw mode. k = size factor, 1 = full size */
export interface Planted { x: number; y: number; s: number; born: number; k?: number }
/** a planted flower in frame-relative units (x, y in 0..1), so an export of another size puts it in the same place */
export interface PlantedRel { u: number; v: number; s: number; k?: number }
const GROWN = -1e5;

/**
 * Planted and drawn flowers, shared by the live canvas and every export (PNG, SVG, print).
 * Each one's height, lean, curve, leaves, species and side bud come from its own seed, so a row of them reads as plants and not as copies.
 */
export function drawPlanted(B: Backend, list: readonly Planted[], now: number, S: number, s: Pick<Settings, 'weight' | 'bloom'> & Partial<Pick<Settings, 'finish' | 'leaf'>>, C: Palette) {
  const real = s.finish === 'real';
  for (const p of list) {
    const age = now - p.born, r = rng(mix(p.s, 91)), k = p.k ?? 1, R = S * (0.12 + r() * 0.13) * k, len = S * (0.38 + r() * 0.85) * k, lean = (r() - 0.5) * 0.9, bow = (r() - 0.5) * 0.7, rot = (r() - 0.5) * 0.9;
    const u0 = clamp(age / 1000, 0, 1), grow = real ? u0 * u0 * (3 - 2 * u0) : easeOut(age / 900), at = (u: number): Pt => [p.x + (lean * (u * u - 1) + bow * Math.sin(Math.PI * u) * 0.35) * len, p.y + len * (1 - u)];
    const w = Math.max(1.2, S * 0.022 * s.weight * Math.sqrt(k)), pts: Pt[] = []; for (let i = 0; i <= 16; i++) pts.push(at((i / 16) * grow));
    if (grow <= 0) continue; B.alpha(1);
    const el = (id: number): BloomEl => ({ k: 'bloom', id, kr: r(), x: 0, y: 0, R: 1, rot, ph1: r() * 6.28, ph2: r() * 6.28, turns: 1.9 + r() * 0.8, n: 9 + Math.floor(r() * 5), layer: 1, d0: 0 });
    const main = el(p.s), second = el(p.s + 1); // every random draw happens before anything depends on the age
    const bloom = (x: number, y: number, R2: number, a: number, be: BloomEl) => {
      if (a <= 0) return;
      if (real) drawBloomReal(B, C, s.bloom, be, x, y, R2, rot, a); else drawBloom(B, C, kindFor(s.bloom, be.kr), be, x, y, R2, rot, a, null);
    };
    const side = r() < 0.4, bu = 0.45 + r() * 0.2, bs = r() < 0.5 ? -1 : 1, bl = len * (0.22 + r() * 0.14), br = 0.45 + r() * 0.15;
    if (side && grow > bu) { const q = at(bu), g = settle((age - 520) / 600), m: Pt = [q[0] + bs * bl * 0.55 * g, q[1] - bl * 0.35 * g], e: Pt = [q[0] + bs * bl * 0.8 * g, q[1] - bl * g]; if (g > 0.05) { if (real) realStem(B, [q, m, e], C.stem, [w * 0.75, w * 0.65, w * 0.55], false); else B.stroke([q, m, e], C.stem, w * 0.8); } bloom(e[0], e[1], R * br, age - 950, second); }
    if (real) realStem(B, pts, C.stem, pts.map((_, i) => w * (1.25 - (0.55 * i) / 16)), false); else B.stroke(pts, C.stem, w);
    const nl = 1 + Math.floor(r() * 3), first = r() < 0.5 ? -1 : 1;
    for (let i = 0; i < nl; i++) {
      const u = 0.18 + (0.5 * (i + r() * 0.7)) / nl, sd = i % 2 ? -first : first, a = -Math.PI / 2 + lean * u + sd * (0.65 + r() * 0.55), L = len * (0.22 + r() * 0.2), bend = (r() - 0.5) * 1.2, kr = r(), t = age - 250 - u * 700; if (grow < u || t <= 0) continue;
      const q = at(u); if (real) drawRealLeaf(B, C, s.leaf ?? 'lance', q[0], q[1], a, a, L * 1.1, settle(t / 700), settle((t - 120) / 800), bend, kr); else { const sc = spring(t / 1000, 7, 15); B.fill(petal(q[0], q[1], a, L * sc, L * 0.28 * sc, 12), C.stem); }
    }
    const tip = pts[pts.length - 1]; bloom(tip[0], tip[1], R, age - 650, main);
  }
}
/** frame-relative planted flowers -> fully grown ones in a W x H frame */
export function grownAt(list: readonly PlantedRel[] | undefined, W: number, H: number): Planted[] {
  return (list ?? []).filter(p => Number.isFinite(p.u) && Number.isFinite(p.v)).slice(0, 64).map(p => ({ x: p.u * W, y: p.v * H, s: p.s | 0, born: GROWN, k: p.k }));
}
