import type { Backend } from '@/engine/draw/backend';
import type { Pt } from '@/engine/core/geom';
import type { FontId } from '@/engine/config/settings';
import { lum } from '@/engine/core/color';
import { drawWord, type KF } from '@/engine/kinetic/kit';
import { clamp01, rnd } from '@/engine/kinetic/anim';

/** Building blocks shared by the templates: grounds, HUD furniture, glitch tears, colour fringes and the final post stack. */
export const withFont = (f: KF, font: FontId): KF => (f.font === font ? f : { ...f, font });
/** the frame-filling ground (the camera zooms just enough to never show an edge) */
export const ground = (f: KF, c: string) => f.B.rect(-2, -2, f.W + 4, f.H + 4, c);
const hex2 = (v: number) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0');
export const vignette = (f: KF, amount: number, col = '#000000') => { if (amount > 0.01) f.B.gradient(f.W, f.H, col + '00', col + hex2(amount)); };

export function arc(B: Backend, cx: number, cy: number, r: number, a0: number, a1: number, col: string, w: number, steps = 28) {
  const p: Pt[] = []; for (let i = 0; i <= steps; i++) { const a = a0 + ((a1 - a0) * i) / steps; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } B.stroke(p, col, w);
}
/** four L-shaped corner brackets around a box: the ctOS "tracking" frame */
export function brackets(B: Backend, cx: number, cy: number, hw: number, hh: number, arm: number, col: string, w: number) {
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = cx + sx * hw, y = cy + sy * hh; B.stroke([[x, y - sy * arm], [x, y], [x - sx * arm, y]], col, w); }
}
export function crosshair(B: Backend, cx: number, cy: number, r: number, gap: number, col: string, w: number) {
  B.line([cx - r, cy], [cx - gap, cy], col, w); B.line([cx + gap, cy], [cx + r, cy], col, w); B.line([cx, cy - r], [cx, cy - gap], col, w); B.line([cx, cy + gap], [cx, cy + r], col, w);
}
export const box = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
const HEX = '0123456789ABCDEF';
/** deterministic hex string that changes every `rate` seconds */
export const hexStr = (seed: number, n: number, t = 0, rate = 0.12) => { const k = Math.floor(t / rate); let o = ''; for (let i = 0; i < n; i++) o += HEX[Math.floor(rnd(seed, i, k) * 16)]; return o; };
/** small mono caption, left aligned at x, vertically centred on y */
export function tag(f: KF, text: string, x: number, y: number, size: number, col: string, alpha = 1, align: 'l' | 'c' = 'l') {
  const g = withFont(f, 'mono'); drawWord(g, text, x, y, size, { align, fill: col, alpha, track: 0.06, noLay: true });
}

/** the same picture in horizontal bands, each pushed sideways: the datamosh tear */
export function slices(f: KF, bands: number, amt: number, seed: number, draw: (B: Backend) => void, hit = 0.55) {
  const { W, H, S } = f; let y = 0; const hs: number[] = []; for (let i = 0; i < bands; i++) hs.push(0.4 + rnd(i, seed, 1) * 1.2); const hk = H / hs.reduce((a, b) => a + b, 0); // heights always add up to the frame
  for (let i = 0; i < bands; i++) {
    const h = hs[i] * hk, r = rnd(i, seed), dx = r > hit ? (rnd(i, seed, 2) - 0.5) * 2 * amt * S : 0; if (y > H) break;
    f.B.group({ m: [1, 0, 0, 1, dx, 0], clip: [-W, y, W * 3, h + 1] }, draw); y += h;
  }
}
export const FX_FLAGS = { layerFringe: false };
/** chromatic fringe: coloured ghosts either side of the real thing */
export function fringe(f: KF, amt: number, ang: number, cols: [string, string], draw: (B: Backend, col: string | null) => void, alpha = 0.7) {
  if (amt > 0.3) {
    const dx = Math.cos(ang) * amt, dy = Math.sin(ang) * amt;
    // test switch: composite each ghost as a layer (exact group alpha) instead of scaling its alpha per primitive (no layer, much cheaper)
    if (FX_FLAGS.layerFringe) { f.B.group({ m: [1, 0, 0, 1, -dx, -dy], alpha }, b => draw(b, cols[0])); f.B.group({ m: [1, 0, 0, 1, dx, dy], alpha }, b => draw(b, cols[1])); }
    else { f.B.mul(alpha); f.B.group({ m: [1, 0, 0, 1, -dx, -dy] }, b => draw(b, cols[0])); f.B.group({ m: [1, 0, 0, 1, dx, dy] }, b => draw(b, cols[1])); f.B.mul(1); }
  }
  draw(f.B, null);
}

export interface Look { grain?: number; scan?: number; vig?: number; scanCol?: string }
/** last pass: vignette, scanlines, animated film grain, scaled by the FX control */
export function post(f: KF, L: Look) {
  const { B, W, H } = f, fx = f.fx; if (fx <= 0.01) return; const dark = lum(f.pal.bg) < 0.5;
  const vig = L.vig ? L.vig * fx * (dark ? 0.6 : 0.3) : 0, vcol = dark ? '#000000' : '#3a3020', sgap = Math.max(3, Math.round(H / 240)), samt = L.scan ? Math.min(0.5, L.scan * fx * 0.5) : 0, scol = L.scanCol ?? '#000000';
  // vignette and scanlines never change within a look: painted once into a cached layer, then one copy per frame
  if (vig > 0.01 || samt > 0) B.stamp(`post|${vig.toFixed(3)}|${vcol}|${sgap}|${samt.toFixed(3)}|${scol}`, W, H, b => { if (vig > 0.01) b.gradient(W, H, vcol + '00', vcol + hex2(vig)); if (samt > 0) b.scan(W, H, sgap, samt, scol); });
  if (L.grain) B.grain(W, H, Math.min(0.5, L.grain * fx * 0.2), dark, Math.floor(f.t * 24) + 1);
}
export const flash = (f: KF, amount: number, col = '#FFFFFF') => { if (amount > 0.01) { f.B.alpha(clamp01(amount)); f.B.rect(-2, -2, f.W + 4, f.H + 4, col); f.B.alpha(1); } };
