import { SvgBackend } from '@/engine/draw/backend';
import { drawBloom, kindFor } from '@/engine/draw/blooms';
import type { BloomEl } from '@/engine/core/types';
import type { Palette } from '@/engine/config/palettes';
import type { BloomId } from '@/engine/config/settings';
import type { FontStore } from '@/engine/core/fonts';

const cache = new Map<string, string>();
const el = (kr: number): BloomEl => ({ k: 'bloom', id: 1, kr, x: 0, y: 0, R: 1, rot: 0, ph1: 1.3, ph2: 2.1, turns: 2.2, n: 11, layer: 1, d0: 0 });
/** spots for a mix: three different members, the largest in front */
const MIX_SPOTS: [number, number, number, number][] = [[0.95, 20, 21, 9.5], [0.55, 44, 23, 10], [0.02, 32, 33, 13]];

/** A fully grown bloom (or three members of a mix) on the palette's ground, as a data URL. Uses the real bloom drawing code. */
const keyOf = (id: BloomId, C: Palette) => id + '|' + C.bg + C.flower + C.stem + C.line + C.text;
/** the thumbnail if it has been drawn already, else undefined (never draws) */
export const bloomThumbCached = (id: BloomId, C: Palette): string | undefined => cache.get(keyOf(id, C));
export function bloomThumb(fonts: FontStore, id: BloomId, C: Palette, mix: boolean): string {
  const key = keyOf(id, C); let u = cache.get(key); if (u) return u;
  const B = new SvgBackend(fonts), W = 64, H = 48; B.view = [W, H];
  B.rect(0, 0, W, H, C.bg);
  if (mix) for (const [kr, x, y, R] of MIX_SPOTS) drawBloom(B, C, kindFor(id, kr), el(kr), x, y, R, -0.2, 6000, null);
  else drawBloom(B, C, kindFor(id, 0.5), el(0.5), W / 2, H / 2 + 1, 16, -0.15, 6000, null);
  u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(B.done(W, H, '')); cache.set(key, u); return u;
}
