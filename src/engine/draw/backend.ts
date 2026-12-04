import { trace, type Pt, type PathSink } from '@/engine/core/geom';
import type { FontStore } from '@/engine/core/fonts';
import type { FontId } from '@/engine/config/settings';
export interface GlyphStyle { fill?: string; stroke?: string; sw?: number; dx?: number; dy?: number; alpha?: number }
/** A scoped layer: transform, rectangular clip (both in the local space), opacity, blend with what is below, gaussian blur. Plain transform/clip groups cost nothing; opacity, blend and blur render the group on its own layer first. */
export interface GroupOpts { m?: readonly number[]; clip?: readonly [number, number, number, number]; alpha?: number; blend?: 'screen' | 'multiply'; blur?: number }
export interface Backend {
  group(o: GroupOpts, fn: (B: Backend) => void): void;
  /** horizontal scanlines: 1 px of colour every `gap` px */
  scan(W: number, H: number, gap: number, amount: number, col: string): void;
  fill(p: Pt[], col: string): void;
  stroke(p: Pt[], col: string, w: number): void;
  line(a: Pt, b: Pt, col: string, w: number): void;
  rect(x: number, y: number, w: number, h: number, col: string): void;
  circle(x: number, y: number, r: number, col: string): void;
  glyph(font: FontId, ch: string, x: number, y: number, size: number, st: GlyphStyle): void;
  /** glyph under an affine matrix [a b c d e f] that maps glyph units (1000 per em, y down, origin at the left of the baseline) to the canvas */
  glyphM(font: FontId, ch: string, m: readonly number[], st: GlyphStyle): void;
  alpha(a: number): void;
  gradient(W: number, H: number, inner: string, outer: string): void;
  vgradient(W: number, H: number, top: string, bottom: string): void;
  grain(W: number, H: number, amount: number, dark: boolean, seed?: number): void;
}
export class CanvasBackend implements Backend {
  private paths = new Map<string, Path2D>();
  private child: { c: HTMLCanvasElement; B: CanvasBackend } | null = null;
  /** patterns and gradients are built once per distinct key, not once per frame */
  private pats = new Map<string, CanvasPattern>(); private grads = new Map<string, CanvasGradient>();
  private cached<T>(m: Map<string, T>, key: string, make: () => T | null): T | null { let v = m.get(key); if (!v) { v = make() ?? undefined; if (!v) return null; if (m.size > 24) m.clear(); m.set(key, v); } return v; }
  constructor(public g: CanvasRenderingContext2D, private fonts: FontStore, private shared?: Map<string, Path2D>) { if (shared) this.paths = shared; }
  private layer() {
    const c0 = this.g.canvas as HTMLCanvasElement;
    if (!this.child) { const c = document.createElement('canvas'); this.child = { c, B: new CanvasBackend(c.getContext('2d')!, this.fonts, this.paths) }; }
    const { c } = this.child; if (c.width !== c0.width || c.height !== c0.height) { c.width = c0.width; c.height = c0.height; } return this.child;
  }
  group(o: GroupOpts, fn: (B: Backend) => void) {
    const g = this.g, layered = (o.alpha != null && o.alpha < 1) || !!o.blend || !!o.blur;
    const enter = (x: CanvasRenderingContext2D) => { if (o.m) x.transform(o.m[0], o.m[1], o.m[2], o.m[3], o.m[4], o.m[5]); if (o.clip) { x.beginPath(); x.rect(o.clip[0], o.clip[1], o.clip[2], o.clip[3]); x.clip(); } };
    if (!layered) { g.save(); enter(g); fn(this); g.restore(); return; }
    const L = this.layer(), lg = L.B.g; lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalAlpha = 1; lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, L.c.width, L.c.height);
    lg.save(); lg.setTransform(g.getTransform()); enter(lg); fn(L.B); lg.restore();
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha *= o.alpha ?? 1; if (o.blend) g.globalCompositeOperation = o.blend; if (o.blur && 'filter' in g) g.filter = `blur(${o.blur}px)`; g.drawImage(L.c, 0, 0); g.restore();
  }
  scan(W: number, H: number, gap: number, amount: number, col: string) {
    if (typeof document === 'undefined') return; const g = this.g;
    const pat = this.cached(this.pats, 's' + gap + col, () => { const t = document.createElement('canvas'); t.width = 1; t.height = Math.max(2, Math.round(gap)); const x = t.getContext('2d')!; x.fillStyle = col; x.fillRect(0, 0, 1, 1); return g.createPattern(t, 'repeat'); });
    if (!pat) return; g.save(); g.globalAlpha *= amount; g.fillStyle = pat; g.fillRect(0, 0, W, H); g.restore();
  }
  private sink(): PathSink { return this.g; }
  fill(p: Pt[], col: string) { const g = this.g; g.beginPath(); trace(this.sink(), p, true); g.fillStyle = col; g.fill(); }
  stroke(p: Pt[], col: string, w: number) { const g = this.g; g.beginPath(); trace(this.sink(), p, false); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }
  line(a: Pt, b: Pt, col: string, w: number) { const g = this.g; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); }
  rect(x: number, y: number, w: number, h: number, col: string) { this.g.fillStyle = col; this.g.fillRect(x, y, w, h); }
  circle(x: number, y: number, r: number, col: string) { const g = this.g; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, Math.PI * 2); g.fillStyle = col; g.fill(); }
  alpha(a: number) { this.g.globalAlpha = a; }
  glyph(font: FontId, ch: string, x: number, y: number, size: number, st: GlyphStyle) {
    const gl = this.fonts.glyph(font, ch); if (!gl.d) return;
    const key = font + ':' + ch; let p = this.paths.get(key); if (!p) { p = new Path2D(gl.d); this.paths.set(key, p); }
    const g = this.g, k = size / 1000, prev = g.globalAlpha;
    g.save(); g.translate(x - (gl.adv * size) / 2 + (st.dx || 0), y + (st.dy || 0)); g.scale(k, k);
    if (st.alpha != null) g.globalAlpha = prev * st.alpha;
    if (st.fill) { g.fillStyle = st.fill; g.fill(p); }
    if (st.stroke) { g.strokeStyle = st.stroke; g.lineWidth = (st.sw || 1) / k; g.lineJoin = 'round'; g.stroke(p); }
    g.restore();
  }
  glyphM(font: FontId, ch: string, m: readonly number[], st: GlyphStyle) {
    const gl = this.fonts.glyph(font, ch); if (!gl.d) return;
    const key = font + ':' + ch; let p = this.paths.get(key); if (!p) { p = new Path2D(gl.d); this.paths.set(key, p); }
    const g = this.g, prev = g.globalAlpha, sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
    g.save(); g.transform(m[0], m[1], m[2], m[3], m[4], m[5]); if (st.alpha != null) g.globalAlpha = prev * st.alpha;
    if (st.fill) { g.fillStyle = st.fill; g.fill(p); }
    if (st.stroke) { g.strokeStyle = st.stroke; g.lineWidth = (st.sw || 1) / sc; g.lineJoin = 'round'; g.stroke(p); }
    g.restore();
  }
  gradient(W: number, H: number, inner: string, outer: string) {
    const g = this.g, gr = this.cached(this.grads, `r|${W}|${H}|${inner}|${outer}`, () => { const r = Math.hypot(W, H) / 2, x = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, r); x.addColorStop(0, inner); x.addColorStop(1, outer); return x; });
    if (gr) { g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  }
  vgradient(W: number, H: number, top: string, bottom: string) {
    const g = this.g, gr = this.cached(this.grads, `v|${H}|${top}|${bottom}`, () => { const x = g.createLinearGradient(0, 0, 0, H); x.addColorStop(0, top); x.addColorStop(1, bottom); return x; });
    if (gr) { g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  }
  grain(W: number, H: number, amount: number, dark: boolean, seed = 0) {
    if (typeof document === 'undefined') return;
    const g = this.g, pat = this.cached(this.pats, 'grain', () => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, d = x.createImageData(128, 128); let s = 12345;
      for (let i = 0; i < d.data.length; i += 4) { s = (Math.imul(s, 1664525) + 1013904223) | 0; const v = 70 + (((s >>> 24) & 255) * 116 >> 8); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
      x.putImageData(d, 0, 0); return g.createPattern(c, 'repeat');
    }); if (!pat) return;
    g.save(); g.globalAlpha = amount; g.globalCompositeOperation = dark ? 'screen' : 'multiply'; if (seed) g.translate((seed * 37) % 128, (seed * 91) % 128); g.fillStyle = pat; g.fillRect(-128, -128, W + 256, H + 256); g.restore();
  }
}
const n2 = (v: number) => Math.round(v * 100) / 100;
export class SvgBackend implements Backend {
  parts: string[] = []; defs: string[] = []; op = 1; /** canvas size: layered groups are clipped to it so off-screen overdraw never allocates a giant layer */ view: [number, number] | null = null; private gid = new Map<string, string>(); private seq = 0;
  constructor(private fonts: FontStore) {}
  /** opacity as fill/stroke-opacity: no per-element compositing layer (cheaper, and avoids a resvg abort with nested layers) */
  private o() { return this.op < 1 ? ` fill-opacity="${n2(this.op)}" stroke-opacity="${n2(this.op)}"` : ''; }
  private d(p: Pt[], closed: boolean) {
    let d = ''; trace({ moveTo: (x, y) => (d += `M${n2(x)} ${n2(y)}`), lineTo: (x, y) => (d += `L${n2(x)} ${n2(y)}`), quadraticCurveTo: (a, b, x, y) => (d += `Q${n2(a)} ${n2(b)} ${n2(x)} ${n2(y)}`), closePath: () => (d += 'Z') }, p, closed); return d;
  }
  group(o: GroupOpts, fn: (B: Backend) => void) {
    const at: string[] = [], a = this.op * (o.alpha ?? 1), f = (v: number) => Math.round(v * 1e5) / 1e5;
    if (o.m) at.push(`transform="matrix(${f(o.m[0])} ${f(o.m[1])} ${f(o.m[2])} ${f(o.m[3])} ${n2(o.m[4])} ${n2(o.m[5])})"`);
    const vp = !o.clip && this.view && (o.alpha != null || o.blend || o.blur) ? ([0, 0, this.view[0], this.view[1]] as const) : null, clip = o.clip || vp;
    if (clip && !o.m) { const id = 'c' + this.seq++; this.defs.push(`<clipPath id="${id}"><rect x="${n2(clip[0])}" y="${n2(clip[1])}" width="${n2(clip[2])}" height="${n2(clip[3])}"/></clipPath>`); at.push(`clip-path="url(#${id})"`); } else if (o.clip) { const id = 'c' + this.seq++; this.defs.push(`<clipPath id="${id}"><rect x="${n2(o.clip[0])}" y="${n2(o.clip[1])}" width="${n2(o.clip[2])}" height="${n2(o.clip[3])}"/></clipPath>`); at.push(`clip-path="url(#${id})"`); }
    if (o.blur) { const id = 'f' + this.seq++; this.defs.push(`<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${n2(o.blur)}"/></filter>`); at.push(`filter="url(#${id})"`); }
    if (a < 1) at.push(`opacity="${n2(a)}"`); if (o.blend) at.push(`style="mix-blend-mode:${o.blend}"`);
    this.parts.push(`<g ${at.join(' ')}>`); const prev = this.op; this.op = 1; fn(this); this.op = prev; this.parts.push('</g>');
  }
  scan(W: number, H: number, gap: number, amount: number, col: string) {
    const id = 's' + this.seq++, g2 = Math.max(2, Math.round(gap));
    this.defs.push(`<pattern id="${id}" width="1" height="${g2}" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="${col}"/></pattern>`);
    this.parts.push(`<rect width="${n2(W)}" height="${n2(H)}" fill="url(#${id})" opacity="${n2(amount * this.op)}"/>`);
  }
  fill(p: Pt[], col: string) { this.parts.push(`<path d="${this.d(p, true)}" fill="${col}"${this.o()}/>`); }
  stroke(p: Pt[], col: string, w: number) { this.parts.push(`<path d="${this.d(p, false)}" fill="none" stroke="${col}" stroke-width="${n2(w)}" stroke-linecap="round" stroke-linejoin="round"${this.o()}/>`); }
  line(a: Pt, b: Pt, col: string, w: number) { this.parts.push(`<path d="M${n2(a[0])} ${n2(a[1])}L${n2(b[0])} ${n2(b[1])}" fill="none" stroke="${col}" stroke-width="${n2(w)}" stroke-linecap="round"${this.o()}/>`); }
  rect(x: number, y: number, w: number, h: number, col: string) { this.parts.push(`<rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" fill="${col}"${this.o()}/>`); }
  circle(x: number, y: number, r: number, col: string) { if (!(r > 0.01)) return; this.parts.push(`<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(Math.max(0, r))}" fill="${col}"${this.o()}/>`); }
  alpha(a: number) { this.op = a; }
  glyph(font: FontId, ch: string, x: number, y: number, size: number, st: GlyphStyle) {
    const gl = this.fonts.glyph(font, ch); if (!gl.d) return;
    const key = font + ':' + ch; let id = this.gid.get(key);
    if (!id) { id = 'g' + this.seq++; this.gid.set(key, id); this.defs.push(`<path id="${id}" d="${gl.d}"/>`); }
    const k = size / 1000, tx = x - (gl.adv * size) / 2 + (st.dx || 0), ty = y + (st.dy || 0), a = st.alpha != null ? this.op * st.alpha : this.op;
    const at = (a < 1 ? ` fill-opacity="${n2(a)}" stroke-opacity="${n2(a)}"` : '') + (st.stroke ? ` stroke="${st.stroke}" stroke-width="${n2((st.sw || 1) / k)}" stroke-linejoin="round"` : '');
    this.parts.push(`<use href="#${id}" transform="translate(${n2(tx)} ${n2(ty)}) scale(${n2(k * 1e4) / 1e4})" fill="${st.fill || 'none'}"${at}/>`);
  }
  glyphM(font: FontId, ch: string, m: readonly number[], st: GlyphStyle) {
    const gl = this.fonts.glyph(font, ch); if (!gl.d) return;
    const key = font + ':' + ch; let id = this.gid.get(key);
    if (!id) { id = 'g' + this.seq++; this.gid.set(key, id); this.defs.push(`<path id="${id}" d="${gl.d}"/>`); }
    const sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1, a = st.alpha != null ? this.op * st.alpha : this.op, f = (v: number) => Math.round(v * 1e5) / 1e5;
    const at = (a < 1 ? ` fill-opacity="${n2(a)}" stroke-opacity="${n2(a)}"` : '') + (st.stroke ? ` stroke="${st.stroke}" stroke-width="${n2((st.sw || 1) / sc)}" stroke-linejoin="round"` : '');
    this.parts.push(`<use href="#${id}" transform="matrix(${f(m[0])} ${f(m[1])} ${f(m[2])} ${f(m[3])} ${n2(m[4])} ${n2(m[5])})" fill="${st.fill || 'none'}"${at}/>`);
  }
  /** one def per distinct key: ids must be unique in the document or browsers resolve every reference to the first */
  private defIds = new Map<string, string>();
  private defId(key: string, pre: string, make: (id: string) => string) { let id = this.defIds.get(key); if (!id) { id = pre + this.seq++; this.defIds.set(key, id); this.defs.push(make(id)); } return id; }
  gradient(W: number, H: number, inner: string, outer: string) {
    const id = this.defId('r|' + inner + '|' + outer, 'vg', i => `<radialGradient id="${i}" cx="50%" cy="50%" r="71%"><stop offset="0" stop-color="${inner}"/><stop offset="1" stop-color="${outer}"/></radialGradient>`);
    this.parts.push(`<rect width="${n2(W)}" height="${n2(H)}" fill="url(#${id})"/>`);
  }
  vgradient(W: number, H: number, top: string, bottom: string) {
    const id = this.defId('l|' + top + '|' + bottom, 'vv', i => `<linearGradient id="${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`);
    this.parts.push(`<rect width="${n2(W)}" height="${n2(H)}" fill="url(#${id})"/>`);
  }
  grain(W: number, H: number, amount: number, dark: boolean, seed = 0) {
    const sd = 3 + Math.abs(Math.floor(seed)) % 50, id = this.defId('g|' + sd, 'gr', i => `<filter id="${i}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="${sd}"/><feColorMatrix type="saturate" values="0"/></filter>`);
    this.parts.push(`<rect width="${n2(W)}" height="${n2(H)}" filter="url(#${id})" opacity="${n2(amount)}" style="mix-blend-mode:${dark ? 'screen' : 'multiply'}"/>`);
  }
  done(W: number, H: number, title = 'Grapotapy') {
    const esc = title.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(W)}" height="${n2(H)}" viewBox="0 0 ${n2(W)} ${n2(H)}"><title>${esc}</title><defs>${this.defs.join('')}</defs>${this.parts.join('')}</svg>`;
  }
}
