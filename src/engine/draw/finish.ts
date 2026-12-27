import { lin, rad, type Backend, type GlyphStyle, type GroupOpts, type Paint, type SpriteDraw } from '@/engine/draw/backend';
import type { Pt } from '@/engine/core/geom';
import type { FinishId } from '@/engine/config/settings';
import { lum, mixHex, tone } from '@/engine/core/color';

const centroid = (p: Pt[]): Pt => { let x = 0, y = 0; for (const q of p) { x += q[0]; y += q[1]; } return [x / p.length, y / p.length]; };
const disc = (x: number, y: number, r: number): Pt[] => { const o: Pt[] = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; o.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } return o; };

/**
 * Wraps a Backend so every shape the plants draw gets an art "finish" (ink outline, watercolour bleed, paper-cut shadow, line art)
 * without touching the plant, bloom or leaf code. Text, background and fauna keep using the raw backend.
 */
export class FinishBackend implements Backend {
  private a = 1; private dark: boolean; private w: number;
  constructor(private B: Backend, private kind: FinishId, private bg: string, S: number, /** live lite drawing: wash skips its faint outline */ private lite = false) { this.dark = lum(bg) < 0.45; this.w = Math.max(0.7, S * 0.0055); }
  private inkOf(col: string) { return this.dark ? mixHex(col, '#FFFFFF', 0.55) : mixHex(col, '#000000', 0.52); }
  private ring(p: Pt[], col: string, w: number, k: number) { this.B.alpha(this.a * k); this.B.stroke([...p, p[0]], col, w); this.B.alpha(this.a); }
  fill(p: Pt[], col: string) {
    const B = this.B, a = this.a;
    switch (this.kind) {
      case 'ink': B.fill(p, col); this.ring(p, this.inkOf(col), this.w, 0.85); break;
      case 'wash': {
        const c = centroid(p); B.alpha(a * 0.26); B.fill(p.map(q => [c[0] + (q[0] - c[0]) * 1.09, c[1] + (q[1] - c[1]) * 1.09] as Pt), col);
        B.alpha(a * 0.78); B.fill(p, col); B.alpha(a); if (!this.lite) this.ring(p, mixHex(col, this.dark ? '#FFFFFF' : '#000000', 0.3), this.w * 0.9, 0.3); break;
      }
      case 'cut': { const d = this.w * 2.4; B.alpha(a * 0.24); B.fill(p.map(q => [q[0] + d, q[1] + d * 1.3] as Pt), '#000000'); B.alpha(a); B.fill(p, col); break; }
      case 'line': B.alpha(a * 0.15); B.fill(p, col); B.alpha(a); this.ring(p, col, this.w * 1.15, 1); break;
      // shaded: lit from the upper left, a soft shadow under it, a bright edge
      case 'real': {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of p) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
        const d = this.w * 1.6; B.alpha(a * 0.2); B.fill(p.map(q => [q[0] + d, q[1] + d * 1.4] as Pt), '#080405'); B.alpha(a);
        B.paint(p, lin(x0 + (x1 - x0) * 0.2, y0, x1 - (x1 - x0) * 0.2, y1, [[0, tone(col, 0.26)], [0.45, col], [1, tone(col, -0.34)]])); this.ring(p, tone(col, 0.5), this.w * 0.5, 0.35); break;
      }
      default: B.fill(p, col);
    }
  }
  stroke(p: Pt[], col: string, w: number) { if (this.kind === 'wash') { this.B.alpha(this.a * 0.86); this.B.stroke(p, col, w); this.B.alpha(this.a); } else if (this.kind === 'real') { this.B.stroke(p, tone(col, -0.3), w); this.B.stroke(p.map(q => [q[0] - w * 0.13, q[1] - w * 0.15] as Pt), tone(col, 0.16), w * 0.5); } else this.B.stroke(p, col, w); }
  line(a: Pt, b: Pt, col: string, w: number) { this.B.line(a, b, col, w); }
  rect(x: number, y: number, w: number, h: number, col: string) { this.B.rect(x, y, w, h, col); }
  circle(x: number, y: number, r: number, col: string) { if (this.kind === 'real') { this.B.glow(x, y, r, rad(x - r * 0.35, y - r * 0.4, r * 1.45, [[0, tone(col, 0.5)], [0.35, col], [1, tone(col, -0.5)]])); return; } if (r < this.w * 2 || this.kind === 'wash') { this.B.circle(x, y, r, col); return; } this.fill(disc(x, y, r), col); }
  glyph(font: Parameters<Backend['glyph']>[0], ch: string, x: number, y: number, size: number, st: GlyphStyle) { this.B.glyph(font, ch, x, y, size, st); }
  glyphM(font: Parameters<Backend['glyph']>[0], ch: string, m: readonly number[], st: GlyphStyle) { this.B.glyphM(font, ch, m, st); }
  alpha(a: number) { this.a = a; this.B.alpha(a); }
  mul(m: number) { this.B.mul(m); }
  gradient(W: number, H: number, i: string, o: string) { this.B.gradient(W, H, i, o); }
  vgradient(W: number, H: number, t: string, b: string) { this.B.vgradient(W, H, t, b); }
  grain(W: number, H: number, amount: number, dark: boolean, seed?: number) { this.B.grain(W, H, amount, dark, seed); }
  stamp(key: string, W: number, H: number, draw: (B: Backend) => void) { draw(this); }
  group(o: GroupOpts, fn: (B: Backend) => void) { this.B.group(o, fn); }
  paint(p: Pt[], q: Paint) { this.B.paint(p, q); }
  poly(p: Pt[], q: Paint) { this.B.poly(p, q); }
  glow(x: number, y: number, r: number, q: Paint) { this.B.glow(x, y, r, q); }
  clip(p: Pt[], fn: (B: Backend) => void) { this.B.clip(p, fn); }
  sprite(key: string, box: [number, number, number, number], m: readonly number[], res: number, draw: SpriteDraw) { this.B.sprite(key, box, m, res, draw); }
  scan(W: number, H: number, gap: number, amount: number, col: string) { this.B.scan(W, H, gap, amount, col); }
}
