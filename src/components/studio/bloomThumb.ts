import { SvgBackend } from '@/engine/draw/backend';
import { drawBloom, drawBloomReal, kindFor } from '@/engine/draw/blooms';
import type { BloomEl } from '@/engine/core/types';
import type { Palette } from '@/engine/config/palettes';
import type { BloomId } from '@/engine/config/settings';
import type { FontStore } from '@/engine/core/fonts';

const cache = new Map<string, string>();
const el = (kr: number): BloomEl => ({ k: 'bloom', id: 1, kr, x: 0, y: 0, R: 1, rot: 0, ph1: 1.3, ph2: 2.1, turns: 2.2, n: 11, layer: 1, d0: 0 });
/** spots for a mix: three different members, the largest in front */
const MIX_SPOTS: [number, number, number, number][] = [[0.95, 20, 21, 9.5], [0.55, 44, 23, 10], [0.02, 32, 33, 13]];

/** A fully grown bloom (or three members of a mix) on the palette's ground, as a data URL. Uses the real bloom drawing code. */
const keyOf = (id: BloomId, C: Palette, real: boolean) => id + (real ? '|R|' : '|') + (C.acc?.join('') ?? '') + C.bg + C.flower + C.stem + C.line + C.text;
/** the thumbnail if it has been drawn already, else undefined (never draws) */
export const bloomThumbCached = (id: BloomId, C: Palette, real = false): string | undefined => cache.get(keyOf(id, C, real));
export function bloomThumb(fonts: FontStore, id: BloomId, C: Palette, mix: boolean, real = false): string {
  const key = keyOf(id, C, real); let u = cache.get(key); if (u) return u;
  const B = new SvgBackend(fonts), W = 64, H = 48; B.view = [W, H];
  B.rect(0, 0, W, H, C.bg);
  const hang = id === 'wisteria' ? 0.55 : id === 'lavender' ? 0.75 : 1, draw = (kr: number, x: number, y: number, R: number, rot: number) => (real ? drawBloomReal(B, C, id, { ...el(kr), ph1: 1.3 + kr }, x, y, R, rot, 1e5) : drawBloom(B, C, kindFor(id, kr), el(kr), x, y, R, rot, 6000, null));
  if (mix) for (const [kr, x, y, R] of MIX_SPOTS) draw(kr, x, y, R, -0.2);
  else draw(0.5, W / 2, id === 'wisteria' ? 12 : H / 2 + 1, 16 * hang, -0.15);
  u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(B.done(W, H, '')); cache.set(key, u); return u;
}
