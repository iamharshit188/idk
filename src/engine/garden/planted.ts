import { drawBloom, kindFor } from '@/engine/draw/blooms';
import type { Backend } from '@/engine/draw/backend';
import { easeOut, mix, rng, spring } from '@/engine/core/rng';
import { petal } from '@/engine/core/geom';
import type { BloomEl } from '@/engine/core/types';
import type { Palette } from '@/engine/config/palettes';
import type { Settings } from '@/engine/config/settings';

/** a rose planted by a double-click, or a small flower painted in Draw mode. k = size factor, 1 = a full rose */
export interface Planted { x: number; y: number; s: number; born: number; k?: number }
/** a planted flower in frame-relative units (x, y in 0..1), so an export of another size puts it in the same place */
export interface PlantedRel { u: number; v: number; s: number; k?: number }
const GROWN = -1e5;

/** Planted and drawn flowers: stem, one leaf, a bloom. Shared by the live canvas and every export (PNG, SVG, print). */
export function drawPlanted(B: Backend, list: readonly Planted[], now: number, S: number, s: Pick<Settings, 'weight' | 'bloom'>, C: Palette) {
  for (const p of list) {
    const age = now - p.born, r = rng(mix(p.s, 91)), k = p.k ?? 1, R = S * (0.15 + r() * 0.08) * k, len = S * (0.55 + r() * 0.35) * k, sway = (r() - 0.5) * R * 1.6, rot = (r() - 0.5);
    const grow = easeOut(age / 900), pts: [number, number][] = [];
    for (let i = 0; i <= 14; i++) { const u = (i / 14) * grow; pts.push([p.x + Math.sin(u * 2.4) * sway * u, p.y + len * (1 - u)]); }
    if (pts.length > 1) B.stroke(pts, C.stem, Math.max(1.2, S * 0.022 * s.weight * Math.sqrt(k)));
    if (grow > 0.5) { const q = pts[Math.floor(pts.length * 0.55)]; if (q) { const sc = spring((age - 450) / 1000, 7, 15); if (sc > 0) B.fill(petal(q[0], q[1], rot - 1.2, len * 0.4 * sc, len * 0.11 * sc, 12), C.stem); } }
    const tip = pts[pts.length - 1], a = age - 650;
    if (a > 0) { const be: BloomEl = { k: 'bloom', id: p.s, kr: r(), x: 0, y: 0, R: 1, rot, ph1: r() * 6.28, ph2: r() * 6.28, turns: 2.2, n: 11, layer: 1, d0: 0 }; drawBloom(B, C, kindFor(s.bloom === 'mixed' ? 'rose' : s.bloom, be.kr), be, tip[0], tip[1], R, rot, a, null); }
  }
}
/** frame-relative planted flowers -> fully grown ones in a W x H frame */
export function grownAt(list: readonly PlantedRel[] | undefined, W: number, H: number): Planted[] {
  return (list ?? []).filter(p => Number.isFinite(p.u) && Number.isFinite(p.v)).slice(0, 64).map(p => ({ x: p.u * W, y: p.v * H, s: p.s | 0, born: GROWN, k: p.k }));
}
