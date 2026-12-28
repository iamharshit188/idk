import { describe, expect, it } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { SvgBackend, type Backend } from '@/engine/draw/backend';
import { drawBloom, reachOf, RESTLESS, SETTLED, type BloomKind } from '@/engine/draw/blooms';
import { BLOOMS, MIX_IDS } from '@/engine/config/settings';
import { PALETTES } from '@/engine/config/palettes';
import type { BloomEl } from '@/engine/core/types';

const F = serverFonts(), kinds = Object.keys(BLOOMS).filter(k => !(MIX_IDS as readonly string[]).includes(k)) as BloomKind[];
const el = (s: number): BloomEl => ({ k: 'bloom', id: 1, kr: 0.4, x: 0, y: 0, R: 1, rot: s * 0.37, ph1: s * 0.61, ph2: s * 1.3, turns: 2.4, n: 9 + (s % 5), layer: 0, d0: 0 });
const svg = (kind: BloomKind, a: number) => { const B = new SvgBackend(F); drawBloom(B, PALETTES[0], kind, el(3), 100, 100, 40, el(3).rot, a, null); return B.parts.join(''); };

/** the largest difference between the numbers of two drawings of the same shape */
const far = (p: string, q: string) => { const n = (t: string) => t.match(/-?\d+(\.\d+)?/g)!.map(Number), a = n(p), b = n(q); return a.length !== b.length ? Infinity : Math.max(0, ...a.map((v, i) => Math.abs(v - b[i]))); };
/** a live canvas shows an open flower from a raster: it must not move on after SETTLED, and it must fit the raster */
describe('flower stills', () => {
  it('every kind that is cached has stopped changing by then', () => {
    for (const k of kinds) if (!RESTLESS.has(k)) for (const a of [SETTLED, SETTLED + 137, 9000]) expect(far(svg(k, a), svg(k, 1e5)), `${k} at ${a}`).toBeLessThan(0.05);
  });
  it('every kind stays inside the reach its raster is sized for', () => {
    for (const k of kinds) {
      let m = 0, R = 1; const rec = (x: number, y: number, w = 0) => { m = Math.max(m, (Math.abs(x) + w / 2) / R, (Math.abs(y) + w / 2) / R); };
      const B = new Proxy(new SvgBackend(F) as unknown as Record<string, unknown>, { get: (t, p) => p === 'fill' ? (q: number[][]) => q.forEach(v => rec(v[0], v[1])) : p === 'stroke' ? (q: number[][], _c: string, w: number) => q.forEach(v => rec(v[0], v[1], w)) : p === 'line' ? (a: number[], b: number[], _c: string, w: number) => { rec(a[0], a[1], w); rec(b[0], b[1], w); } : p === 'circle' ? (x: number, y: number, r: number) => rec(x, y, 2 * r) : typeof t[p as string] === 'function' ? () => {} : t[p as string] }) as unknown as Backend;
      for (let s = 0; s < 30; s++) for (R of [8, 30, 100]) drawBloom(B, PALETTES[0], k, el(s), 0, 0, R, el(s).rot, 1e5, null);
      expect(m, k).toBeLessThanOrEqual(reachOf(k));
    }
  });
});
