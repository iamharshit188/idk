import type opentype from 'opentype.js';
import type { FontId } from '@/engine/config/settings';
export interface Glyph { adv: number; d: string | null }
/** Glyph outlines + advance widths in em units. DOM-free: the same data drives canvas, SVG and the server renderer. */
export class FontStore {
  private fonts = new Map<string, opentype.Font>();
  private cache = new Map<string, Glyph>();
  /** add a parsed font (opentype.parse); the parser is not imported here, so the browser can load it on demand */
  register(id: FontId, font: opentype.Font) { this.fonts.set(id, font); for (const k of [...this.cache.keys()]) if (k.startsWith(id + ':')) this.cache.delete(k); }
  has(id: string) { return this.fonts.has(id); }
  /** true when the font can draw ch (whitespace counts); an unregistered font claims everything so nothing is dropped before it loads */
  covers(id: string, ch: string) { const f = this.fonts.get(id); return !f || /\s/.test(ch) || f.charToGlyph(ch).index !== 0; }
  glyph(id: string, ch: string): Glyph {
    const key = id + ':' + ch, hit = this.cache.get(key); if (hit) return hit;
    const f = this.fonts.get(id); let g: Glyph = { adv: ch === ' ' ? 0.3 : 0.58, d: null };
    if (f) {
      const og = f.charToGlyph(ch), adv = (og.advanceWidth || 0) / f.unitsPerEm;
      if (ch === ' ') g = { adv: adv || 0.3, d: null };
      else if (og.index === 0) g = { adv: 0.58, d: null };
      else g = { adv, d: og.getPath(0, 0, 1000).toPathData(2) };
    }
    this.cache.set(key, g); return g;
  }
  /** width of a character in em (spaces are widened 1.4x like the original look) */
  width(id: string, ch: string) { const g = this.glyph(id, ch); return ch === ' ' ? g.adv * 1.4 : g.adv; }
}
export const FONT_FILES: Record<FontId, string> = { serif: 'serif.woff', sans: 'sans.woff', mono: 'mono.woff', script: 'script.woff', heavy: 'heavy.woff', cormorant: 'cormorant.woff', fraunces: 'fraunces.woff', caveat: 'caveat.woff', cinzel: 'cinzel.woff', typewriter: 'typewriter.woff', dmserif: 'dmserif.woff', syne: 'syne.woff' };
