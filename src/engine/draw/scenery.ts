import { hash1 } from '@/engine/core/rng';
import { lum, mixHex, tone } from '@/engine/core/color';
import type { Pt } from '@/engine/core/geom';
import { lin, rad, type Backend, type Stop } from '@/engine/draw/backend';
import type { Palette } from '@/engine/config/palettes';

/**
 * Painted grounds for the lifelike themes: layered light, out-of-focus foliage and bokeh, built only from gradients so canvas and SVG match.
 * None of them moves, so a live view paints each once. All colours come from the palette.
 */
export const SCENERY = ['conservatory', 'velvet', 'goldenhour', 'bluehour', 'herbarium', 'overcast', 'water', 'rainglass', 'forest', 'snowlight'] as const;
export type SceneryId = (typeof SCENERY)[number];
export function drawScenery(B: Backend, kind: SceneryId, C: Palette, W: number, H: number) {
  const D = Math.hypot(W, H) / 1.17, dark = lum(C.bg) < 0.45, hi = C.bg2 || mixHex(C.bg, C.line, 0.3), green = C.leaf ?? C.stem;
  const full = (s: readonly Stop[], x0 = 0, y0 = 0, x1 = 0, y1 = H) => { B.alpha(1); B.poly([[0, 0], [W, 0], [W, H], [0, H]], lin(x0, y0, x1, y1, s)); };
  const pool = (x: number, y: number, r: number, c: string, a: number) => { B.alpha(1); B.glow(x * W, y * H, r * D, rad(x * W, y * H, r * D, [[0, c, a], [0.35, c, a * 0.66], [0.7, c, a * 0.2], [1, c, 0]])); };
  const foliage = (cols: string[], sd: number, n = 40, top = 0.62, a = 0.5) => { for (let i = 0; i < n; i++) { const u = i / n, r = (0.05 + 0.13 * hash1(sd + i * 2)) * (1.1 - u * 0.5); pool(hash1(sd + i), top + 0.5 * hash1(sd + i * 5), r, cols[i % cols.length], a); } };
  const bokeh = (c: string, sd: number, n = 16, a = 1) => { for (let i = 0; i < n; i++) { const x = hash1(sd + i) * W, y = hash1(sd + i * 3) * H * 0.78, r = (0.01 + 0.026 * hash1(sd + i * 7)) * D; B.alpha((0.08 + 0.14 * hash1(i + sd * 2)) * a); B.glow(x, y, r, rad(x, y, r, [[0, c, 0.45], [0.8, c, 0.6], [0.93, c, 1], [1, c, 0]])); } B.alpha(1); };
  const vignette = (a: number, c = '#000000') => { B.alpha(1); B.poly([[0, 0], [W, 0], [W, H], [0, H]], rad(W / 2, H * 0.48, D * 0.74, [[0, c, 0], [0.6, c, 0], [1, c, a]])); };
  const dither = (a: number) => B.grain(W, H, a, dark);
  switch (kind) {
    case 'conservatory':
      full([[0, mixHex(hi, C.bg, dark ? 0.35 : 0)], [0.5, mixHex(hi, C.bg, 0.62)], [1, tone(C.bg, dark ? -0.3 : -0.08)]]); pool(0.3, 0.04, 0.55, '#FFF6D0', dark ? 0.42 : 0.6);
      foliage([mixHex(C.bg, green, 0.42), mixHex(C.bg, green, 0.26), tone(C.bg, dark ? -0.35 : -0.12)], 3); bokeh('#FFF7D6', 5); vignette(dark ? 0.45 : 0.14); dither(0.03); break;
    case 'velvet':
      full([[0, hi], [1, tone(C.bg, -0.25)]]); pool(0.28, 0.1, 0.5, mixHex(C.bg, C.flower, 0.46), 0.7); pool(0.82, 0.95, 0.42, mixHex(C.bg, C.flower, 0.2), 0.5); vignette(0.6); dither(0.035); break;
    case 'goldenhour':
      full([[0, mixHex(hi, '#FFFFFF', 0.1)], [0.52, C.bg], [1, tone(mixHex(C.bg, '#A8551C', 0.55), dark ? -0.2 : -0.12)]]); pool(0.74, 0.4, 0.42, '#FFF3C4', dark ? 0.4 : 0.9);
      foliage([mixHex(C.bg, green, 0.5), tone(C.bg, -0.18), mixHex(tone(C.bg, -0.35), green, 0.45)], 8, 40, 0.78, 0.45); bokeh('#FFE9A8', 9, 20); vignette(0.2, tone(C.bg, -0.7)); dither(0.03); break;
    case 'bluehour':
      full([[0, C.bg], [0.58, hi], [1, tone(C.bg, -0.35)]]); pool(0.76, 0.18, 0.36, mixHex(C.text, C.bg, 0.2), 0.36); pool(0.76, 0.18, 0.045, C.text, 0.85);
      foliage([mixHex(C.bg, C.stem, 0.24), tone(C.bg, -0.25), mixHex(C.bg, hi, 0.5)], 12); bokeh(mixHex(C.text, hi, 0.2), 14); vignette(0.42); dither(0.035); break;
    case 'herbarium':
      full([[0, tone(C.bg, 0.3)], [1, hi]]); pool(0.3, 0.2, 0.55, tone(C.bg, 0.7), 0.7);
      for (let i = 0; i < 16; i++) pool(hash1(i * 3), hash1(i * 5 + 1), 0.006 + 0.04 * hash1(i) * hash1(i + 9), mixHex(C.bg, '#7A4A1C', 0.6), 0.13); vignette(0.2, '#5A3A18'); dither(0.08); break;
    case 'overcast':
      full([[0, hi], [0.6, C.bg], [1, mixHex(C.bg, C.flower, 0.24)]]); pool(0.25, 0.2, 0.46, '#FFFFFF', dark ? 0.2 : 0.8);
      foliage([mixHex(C.bg, C.flower, 0.4), mixHex(C.bg, green, 0.3), mixHex(C.bg, '#FFFFFF', 0.4)], 21, 30, 0.76, 0.42); bokeh('#FFFFFF', 22, 18); vignette(0.08, tone(C.bg, -0.6)); dither(0.03); break;
    case 'water': {
      full([[0, tone(hi, 0.12)], [0.5, hi], [1, tone(C.bg, -0.25)]]); pool(0.3, 0.02, 0.5, tone(C.text, 0.2), 0.3);
      for (let i = 0; i < 30; i++) { const y = H * (0.06 + Math.pow(i / 30, 1.5) * 0.94), k = 0.3 + i / 30, w = W * (0.1 + 0.3 * hash1(i * 3.3)) * k, x = hash1(i * 7.1) * W, t = (1.5 + 5 * k) * (H / 700), p: Pt[] = []; for (let j = 0; j <= 10; j++) { const u = j / 10; p.push([x - w / 2 + w * u, y + Math.sin(u * 7 + i) * t * 0.5 - t * Math.sin(Math.PI * u) * 0.5]); } for (let j = 9; j > 0; j--) { const u = j / 10; p.push([x - w / 2 + w * u, y + Math.sin(u * 7 + i) * t * 0.5 + t * Math.sin(Math.PI * u) * 0.5]); } B.alpha(0.08 + 0.08 * hash1(i)); B.paint(p, lin(x - w / 2, 0, x + w / 2, 0, [[0, C.text, 0], [0.5, C.text, 1], [1, C.text, 0]])); } // light on the surface
      for (let i = 0; i < 13; i++) { // lily pads, larger toward the viewer
        const y = 0.3 + 0.7 * Math.pow((i + 0.5) / 13, 0.8), x = (i * 0.382 + 0.08 * hash1(i * 9)) % 1, r = D * (0.022 + 0.06 * y * y) * (0.8 + 0.5 * hash1(i * 4)), a0 = hash1(i * 6) * 6.28, p: Pt[] = [[x * W, y * H]]; for (let j = 0; j <= 22; j++) { const a = a0 + 0.2 + (j / 22) * 5.9; p.push([x * W + Math.cos(a) * r, y * H + Math.sin(a) * r * 0.42]); }
        const c = mixHex(C.bg, C.stem, 0.42 + 0.3 * y); B.alpha(0.28); B.poly(p.map(q => [q[0] + r * 0.1, q[1] + r * 0.16] as Pt), '#02100F'); B.alpha(1); B.poly(p, rad(x * W - r * 0.4, y * H - r * 0.2, r * 1.6, [[0, tone(c, 0.24)], [0.6, c], [1, tone(c, -0.35)]])); B.alpha(0.25); for (let j = 1; j < 9; j++) { const a = a0 + 0.2 + (j / 9) * 5.9; B.line(p[0], [x * W + Math.cos(a) * r * 0.9, y * H + Math.sin(a) * r * 0.38], tone(c, 0.4), Math.max(0.7, r * 0.018)); } B.alpha(1);
      }
      vignette(0.4); dither(0.03); break;
    }
    case 'rainglass': {
      full([[0, tone(C.bg, -0.1)], [0.6, hi], [1, C.bg]]); const acc = C.acc ?? [C.flower, C.line];
      for (let i = 0; i < 34; i++) { const c = [acc[0], C.flower, acc[1], '#FFE2A8'][i % 4], x = hash1(i * 3.7) * W, y = H * (0.25 + 0.6 * hash1(i * 5.3)), r = D * (0.018 + 0.042 * hash1(i * 2.9)); B.alpha(0.14 + 0.2 * hash1(i * 8)); B.glow(x, y, r, rad(x, y, r, [[0, c, 0.75], [0.86, c, 0.85], [1, c, 0]])); }
      for (let i = 0; i < 70; i++) { const x = hash1(i * 4.1 + 2) * W, y = hash1(i * 6.7 + 1) * H, r = D * (0.0025 + 0.0095 * Math.pow(hash1(i * 9.3), 2)), run = i % 9 === 0; if (run) { B.alpha(0.14); B.poly([[x - r * 0.5, y], [x + r * 0.5, y], [x + r * 0.2, y - H * 0.24], [x - r * 0.2, y - H * 0.24]], lin(0, y - H * 0.24, 0, y, [[0, '#FFFFFF', 0], [1, '#FFFFFF', 0.9]])); } B.alpha(0.85); B.glow(x, y, r, lin(x, y - r, x, y + r, [[0, tone(C.bg, -0.45), 0.75], [0.55, hi, 0.5], [1, '#FFFFFF', 0.75]])); B.glow(x - r * 0.3, y - r * 0.4, r * 0.28, '#FFFFFF'); }
      B.alpha(1); vignette(0.45); dither(0.03); break;
    }
    case 'forest': {
      full([[0, tone(mixHex(hi, '#E9E6B8', 0.35), 0)], [0.55, hi], [1, C.bg]]); pool(0.42, 0.06, 0.5, '#F3F0C4', 0.5);
      for (let l = 0; l < 4; l++) { const n = [8, 6, 4, 2][l]; for (let i = 0; i < n; i++) {
        // far trunks are thin, pale and soft; near ones dark, with a lit left side and a flare at the root
        const w = D * [0.009, 0.015, 0.026, 0.05][l] * (0.7 + 0.6 * hash1(i * 3 + l * 17)), x = l === 3 ? W * (i ? 0.96 : 0.03) : ((i + 0.2 + 0.6 * hash1(i * 5 + l * 11)) / n) * W, c = mixHex(mixHex(hi, '#DDE0B0', 0.18), tone(C.bg, -0.35), [0.16, 0.36, 0.6, 0.9][l]), k = (hash1(i + l * 3) - 0.5) * w * 1.4, bow = (hash1(i * 7 + l) - 0.5) * w * 1.6, L: Pt[] = [], R: Pt[] = [];
        for (let j = 0; j <= 8; j++) { const v = j / 8, q = w * (0.4 + 0.16 * v + 0.5 * Math.pow(v, 9)), cx = x + k * (1 - v) + bow * Math.sin(Math.PI * v); L.push([cx - q, v * (H + 8) - 4]); R.push([cx + q, v * (H + 8) - 4]); }
        const s2 = [0.5, 0.3, 0.16, 0.08][l]; B.alpha([0.5, 0.7, 0.88, 1][l]); B.poly([...L, ...R.reverse()], lin(x - w * 0.7, 0, x + w * 0.7, 0, [[0, c, 0], [s2 * 0.6, tone(c, 0.16), 1], [0.55, c, 1], [1 - s2 * 0.5, tone(c, -0.3), 1], [1, tone(c, -0.3), 0]]));
      } if (l < 3) pool(0.45, 0.5, 0.6, mixHex(hi, '#E6E8C0', 0.4), 0.1); }
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const x = W * (0.24 + 0.2 * i), w = W * (0.02 + 0.014 * j) * (0.8 + 0.4 * hash1(i * 3)); B.alpha(0.035); B.poly([[x - w / 2, -2], [x + w / 2, -2], [x - W * 0.16 + w * 1.3, H], [x - W * 0.16 - w * 1.3, H]], lin(0, 0, 0, H, [[0, '#FBF7CF', 1], [0.7, '#FBF7CF', 0.4], [1, '#FBF7CF', 0]])); }
      foliage([mixHex(C.bg, green, 0.36), tone(C.bg, -0.3), mixHex(C.bg, green, 0.18)], 31, 34, 0.8); vignette(0.5); dither(0.03); break;
    }
    case 'snowlight':
      full([[0, hi], [0.55, tone(C.bg, 0.25)], [1, tone(C.bg, 0.7)]]); pool(0.7, 0.14, 0.45, '#FFFFFF', 0.85); foliage([mixHex(hi, C.stem, 0.2), tone(hi, -0.06), '#FFFFFF'], 41, 20, 0.5, 0.3);
      for (let l = 0; l < 2; l++) { const p: Pt[] = [[-60, H + 60]]; for (let i = 0; i <= 12; i++) p.push([-60 + ((W + 120) * i) / 12, H * (0.8 + l * 0.09) + Math.sin(i * 0.7 + l * 2.2) * H * 0.028]); p.push([W + 60, H + 60]); B.alpha(0.9); B.paint(p, lin(0, H * (0.76 + l * 0.09), 0, H, [[0, '#FFFFFF'], [1, tone(hi, l ? 0.1 : -0.02)]])); }
      for (let i = 0; i < 40; i++) { B.alpha(0.4 + 0.5 * hash1(i)); B.circle(hash1(i * 3.9) * W, H * (0.8 + 0.2 * hash1(i * 7.7)), 0.5 + hash1(i * 2) * 1.1, '#FFFFFF'); } B.alpha(1); vignette(0.1, tone(C.bg, -0.6)); dither(0.03);
  }
  B.alpha(1);
}
