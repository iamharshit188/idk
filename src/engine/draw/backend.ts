import { trace, type Pt, type PathSink } from '@/engine/core/geom';
import type { FontStore } from '@/engine/core/fonts';
import type { FontId } from '@/engine/config/settings';
export interface GlyphStyle { fill?: string; stroke?: string; sw?: number; dx?: number; dy?: number; alpha?: number }
/** A scoped layer: transform, rectangular clip (both in the local space), opacity, blend with what is below, gaussian blur. Plain transform/clip groups cost nothing; opacity, blend and blur render the group on its own layer first. */
export interface GroupOpts { m?: readonly number[]; clip?: readonly [number, number, number, number]; alpha?: number; blend?: 'screen' | 'multiply'; blur?: number }
type Rect = [number, number, number, number];
/** a gradient stop: offset 0..1, hex colour, opacity (default 1) */
export type Stop = readonly [number, string, number?];
/** a flat colour, or a linear / radial gradient in the current local space */
export type Paint = string | { x0: number; y0: number; x1: number; y1: number; s: readonly Stop[] } | { cx: number; cy: number; r: number; s: readonly Stop[] };
export const lin = (x0: number, y0: number, x1: number, y1: number, s: readonly Stop[]): Paint => ({ x0, y0, x1, y1, s });
export const rad = (cx: number, cy: number, r: number, s: readonly Stop[]): Paint => ({ cx, cy, r, s });
/** draws a sprite in its own local space; px = pixels per local unit it will be shown at (choose detail from it) */
export type SpriteDraw = (B: Backend, px: number) => void;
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
  /** scale every alpha set from now on by m (1 turns it off): a cheap ghost without a layer, at the cost of overlaps inside the ghost showing through */
  mul(m: number): void;
  gradient(W: number, H: number, inner: string, outer: string): void;
  vgradient(W: number, H: number, top: string, bottom: string): void;
  grain(W: number, H: number, amount: number, dark: boolean, seed?: number): void;
  /** draw something that only changes with `key` (a vignette, scanlines): a canvas keeps it painted once and later frames copy it; vector backends just draw it */
  stamp(key: string, W: number, H: number, draw: (B: Backend) => void): void;
  /** like fill(), with a gradient */
  paint(p: Pt[], q: Paint): void;
  /** polygon with straight edges and sharp corners */
  poly(p: Pt[], q: Paint): void;
  /** disc filled with a gradient: soft light, soft shadow, a shaded ball */
  glow(x: number, y: number, r: number, q: Paint): void;
  /** draw only inside a smooth closed shape */
  clip(p: Pt[], fn: (B: Backend) => void): void;
  /**
   * A picture that depends only on `key`, placed under matrix `m`. `box` is its extent in its own space, `res` the size one local unit will have once grown (used to
   * pick the raster resolution, so a sprite that is still unfolding is not redrawn at every size). A canvas keeps the raster; SVG defines it once and refers to it.
   */
  sprite(key: string, box: Rect, m: readonly number[], res: number, draw: SpriteDraw): void;
}
interface Raster { c: HTMLCanvasElement; px: number; used: number; bytes: number; /** stills: the device radius painted */ size?: number }
/** rasters shared by every canvas backend, by key and size step; the least recently used go first when the total passes the cap */
class SpriteStore {
  map = new Map<string, Map<number, Raster>>(); bytes = 0; cap = 48e6; tick = 0;
  get(key: string, step: number) { return this.map.get(key)?.get(step); }
  /** another size of the same picture, preferably a larger one, at most one octave away */
  near(key: string, step: number): Raster | undefined { const m = this.map.get(key); if (!m) return; for (const d of [1, 2, 3, -1, -2, -3]) { const r = m.get(step + d); if (r) return r; } return; }
  put(key: string, step: number, r: Raster) { let m = this.map.get(key); if (!m) this.map.set(key, (m = new Map())); const old = m.get(step); if (old) { this.bytes -= old.bytes; old.c.width = old.c.height = 0; } m.set(step, r); this.bytes += r.bytes; if (this.bytes > this.cap) this.trim(); }
  private trim() {
    const all: [string, number, Raster][] = []; for (const [k, m] of this.map) for (const [s, r] of m) all.push([k, s, r]); all.sort((a, b) => a[2].used - b[2].used);
    for (const [k, s, r] of all) { if (this.bytes < this.cap * 0.7 || r.used >= this.tick - 1) break; r.c.width = r.c.height = 0; this.bytes -= r.bytes; const m = this.map.get(k)!; m.delete(s); if (!m.size) this.map.delete(k); }
  }
  clear() { this.map.clear(); this.bytes = 0; }
}
const rgba = (c: string, a = 1) => { if (a >= 1) return c; const n = parseInt(c.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
export class CanvasBackend implements Backend {
  /** test switch: composite whole layers instead of tracked boxes, to prove both give identical pixels */
  static fullLayers = false;
  /** test switch: draw stamps directly every frame, to prove the cached copy gives the same pixels */
  static noStamp = false;
  private paths = new Map<string, Path2D>();
  private child: { c: HTMLCanvasElement; B: CanvasBackend; /** device rect the last use drew into: the only part that needs clearing next time */ prev: Rect | null } | null = null;
  /** layer backends track the device-space box of everything drawn, so compositing and clearing touch only that box, not the whole canvas */
  private d: Rect | null = null;
  /** the box already covers the whole canvas (a ground or gradient went first), so later primitives skip the bounds maths */
  private full = false;
  private markDev(x0: number, y0: number, x1: number, y1: number) { const d = this.d; if (!d) this.d = [x0, y0, x1, y1]; else { if (x0 < d[0]) d[0] = x0; if (y0 < d[1]) d[1] = y0; if (x1 > d[2]) d[2] = x1; if (y1 > d[3]) d[3] = y1; } const q = this.d!, cv = this.g.canvas; this.full = q[0] <= 0 && q[1] <= 0 && q[2] >= cv.width && q[3] >= cv.height; }
  /** mark a box given in the current local space */
  private mark(x0: number, y0: number, x1: number, y1: number) {
    if (!this.tr || this.full) return; const m = this.g.getTransform(); let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity;
    for (let i = 0; i < 4; i++) { const x = i & 1 ? x1 : x0, y = i & 2 ? y1 : y0, X = m.a * x + m.c * y + m.e, Y = m.b * x + m.d * y + m.f; if (X < a) a = X; if (X > c) c = X; if (Y < b) b = Y; if (Y > e) e = Y; }
    this.markDev(a, b, c, e);
  }
  private markAll() { if (this.tr) this.markDev(0, 0, this.g.canvas.width, this.g.canvas.height); }
  private markPts(p: Pt[], pad: number) { if (!this.tr || this.full || !p.length) return; let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity; for (const q of p) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > e) e = q[1]; } this.mark(a - pad, b - pad, c + pad, e + pad); }
  /** patterns and gradients are built once per distinct key, not once per frame */
  private pats = new Map<string, CanvasPattern>(); private grads = new Map<string, CanvasGradient>();
  private cached<T>(m: Map<string, T>, key: string, make: () => T | null): T | null { let v = m.get(key); if (!v) { v = make() ?? undefined; if (!v) return null; if (m.size > 24) m.clear(); m.set(key, v); } return v; }
  constructor(public g: CanvasRenderingContext2D, private fonts: FontStore, private shared?: Map<string, Path2D>, private tr = false) { if (shared) this.paths = shared; }
  private layer() {
    const c0 = this.g.canvas as HTMLCanvasElement;
    if (!this.child) { const c = document.createElement('canvas'); this.child = { c, B: new CanvasBackend(c.getContext('2d')!, this.fonts, this.paths, true), prev: null }; }
    const { c } = this.child; if (c.width !== c0.width || c.height !== c0.height) { c.width = c0.width; c.height = c0.height; this.child.prev = null; } return this.child;
  }
  group(o: GroupOpts, fn: (B: Backend) => void) {
    const g = this.g, layered = (o.alpha != null && o.alpha < 1) || !!o.blend || !!o.blur;
    const enter = (x: CanvasRenderingContext2D) => { if (o.m) x.transform(o.m[0], o.m[1], o.m[2], o.m[3], o.m[4], o.m[5]); if (o.clip) { x.beginPath(); x.rect(o.clip[0], o.clip[1], o.clip[2], o.clip[3]); x.clip(); } };
    if (!layered) { g.save(); enter(g); fn(this); g.restore(); return; }
    const L = this.layer(), Lb = L.B, lg = Lb.g; lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalAlpha = 1; lg.globalCompositeOperation = 'source-over';
    if (L.prev) lg.clearRect(L.prev[0], L.prev[1], L.prev[2] - L.prev[0], L.prev[3] - L.prev[1]);
    Lb.d = null; Lb.full = false; lg.save(); lg.setTransform(g.getTransform()); enter(lg); fn(Lb); lg.restore();
    const d = (CanvasBackend.fullLayers ? ([0, 0, L.c.width, L.c.height] as Rect) : (Lb.d as Rect | null)); if (!d) { L.prev = null; return; }
    const pad = o.blur ? Math.ceil(o.blur * 3) : 0, cw = L.c.width, ch = L.c.height, x0 = Math.max(0, Math.floor(d[0]) - 2), y0 = Math.max(0, Math.floor(d[1]) - 2), x1 = Math.min(cw, Math.ceil(d[2]) + 2), y1 = Math.min(ch, Math.ceil(d[3]) + 2);
    L.prev = [x0, y0, x1, y1]; if (x1 <= x0 || y1 <= y0) return;
    const sx = Math.max(0, x0 - pad), sy = Math.max(0, y0 - pad), ex = Math.min(cw, x1 + pad), ey = Math.min(ch, y1 + pad);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha *= o.alpha ?? 1; if (o.blend) g.globalCompositeOperation = o.blend; if (o.blur && 'filter' in g) g.filter = `blur(${o.blur}px)`; g.drawImage(L.c, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy); g.restore();
    this.markDev(sx, sy, ex, ey);
  }
  scan(W: number, H: number, gap: number, amount: number, col: string) {
    if (typeof document === 'undefined') return; const g = this.g; this.markAll();
    const pat = this.cached(this.pats, 's' + gap + col, () => { const t = document.createElement('canvas'); t.width = 1; t.height = Math.max(2, Math.round(gap)); const x = t.getContext('2d')!; x.fillStyle = col; x.fillRect(0, 0, 1, 1); return g.createPattern(t, 'repeat'); });
    if (!pat) return; g.save(); g.globalAlpha *= amount; g.fillStyle = pat; g.fillRect(0, 0, W, H); g.restore();
  }
  private stampCv: { key: string; c: HTMLCanvasElement } | null = null;
  stamp(key: string, W: number, H: number, draw: (B: Backend) => void) {
    if (typeof document === 'undefined' || CanvasBackend.noStamp) { draw(this); return; } const g = this.g, w = Math.max(1, Math.ceil(W)), h = Math.max(1, Math.ceil(H)), k = key + '|' + w + 'x' + h;
    if (!this.stampCv || this.stampCv.key !== k) { const c = this.stampCv?.c ?? document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (!x) { draw(this); return; } draw(new CanvasBackend(x, this.fonts, this.paths)); this.stampCv = { key: k, c }; }
    this.markAll(); g.save(); g.drawImage(this.stampCv.c, 0, 0, W, H); g.restore();
  }
  private sink(): PathSink { return this.g; }
  private ink(q: Paint): string | CanvasGradient { if (typeof q === 'string') return q; const g = this.g, x = 'r' in q ? g.createRadialGradient(q.cx, q.cy, 0, q.cx, q.cy, Math.max(0.01, q.r)) : g.createLinearGradient(q.x0, q.y0, q.x1, q.y1); for (const [o, c, a] of q.s) x.addColorStop(o, rgba(c, a)); return x; }
  paint(p: Pt[], q: Paint) { const g = this.g; this.markPts(p, 1); g.beginPath(); trace(this.sink(), p, true); g.fillStyle = this.ink(q); g.fill(); }
  poly(p: Pt[], q: Paint) { const g = this.g; if (p.length < 3) return; this.markPts(p, 1); g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]); g.closePath(); g.fillStyle = this.ink(q); g.fill(); }
  glow(x: number, y: number, r: number, q: Paint) { if (!(r > 0)) return; const g = this.g; this.mark(x - r - 1, y - r - 1, x + r + 1, y + r + 1); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = this.ink(q); g.fill(); }
  clip(p: Pt[], fn: (B: Backend) => void) { const g = this.g; g.save(); g.beginPath(); trace(this.sink(), p, true); g.clip(); fn(this); g.restore(); }
  /** sprite rasters, shared by all canvases of the page */
  static sprites = new SpriteStore();
  /** test switch: draw sprites directly, to prove the cached copy looks the same */
  static noSprite = false;
  /** ms a frame may spend redrawing sprites that already exist at another size (a live view sets it; Infinity = always exact, for exports) */
  budget = Infinity; private spent = 0;
  /** call at the start of each live frame */
  beginFrame() { this.spent = 0; this.stillSpent = 0; CanvasBackend.sprites.tick++; CanvasBackend.stills.tick++; }
  /** finished flowers, painted once: a flower of the flat finish is dozens of paths and nothing about it changes once it is open */
  static stills = new SpriteStore();
  /** ms a frame may spend painting stills; 0 (the default, and every export) draws the paths each time */
  stillBudget = 0; private stillSpent = 0;
  /**
   * A picture of radius R around (x, y) that depends only on `key` (and on R for its line widths and detail), turned by `turn`. `ext` is how far it reaches, in radii.
   * It is kept at the device size it is shown at (within 3%); while the budget is used up it is stretched from a nearby size, or drawn as paths.
   */
  still(key: string, x: number, y: number, R: number, ext: number, turn: number, draw: (B: Backend, x: number, y: number, R: number) => void) {
    const g = this.g, S = CanvasBackend.stills, t = g.getTransform(), k = Math.hypot(t.a, t.b), n = Math.ceil(2 * ext * R * k) + 2;
    let r = n <= 640 && R > 0 ? S.get(key, 0) : undefined;
    const off = r ? (R * k) / r.size! : 0;
    if (n <= 640 && R > 0 && (!r || off < 0.97 || off > 1.03)) {
      // repainting one that can be stretched meanwhile gets the smaller share: during typing every size changes a little with each key
      if (this.stillSpent < (r && off > 0.7 && off < 1.4 ? this.stillBudget * 0.4 : this.stillBudget)) {
        const t0 = performance.now(), c = document.createElement('canvas'); c.width = c.height = n; const cx = c.getContext('2d');
        if (cx) { cx.setTransform(k, 0, 0, k, n / 2, n / 2); draw(new CanvasBackend(cx, this.fonts, this.paths), 0, 0, R); S.put(key, 0, (r = { c, px: k, used: S.tick, bytes: n * n * 4, size: R * k })); }
        this.stillSpent += performance.now() - t0;
      } else if (off < 0.7 || off > 1.4) r = undefined;
    }
    g.save(); g.translate(x, y); if (turn) g.rotate(turn);
    if (r) { r.used = S.tick; const w = (r.c.width / r.px) * ((R * k) / r.size!); this.mark(-w / 2, -w / 2, w / 2, w / 2); g.drawImage(r.c, -w / 2, -w / 2, w, w); }
    else draw(this, 0, 0, R);
    g.restore();
  }
  sprite(key: string, box: Rect, m: readonly number[], res: number, draw: SpriteDraw) {
    const g = this.g, S = CanvasBackend.sprites, t = g.getTransform(), want = Math.max(0.02, res * Math.sqrt(Math.abs(t.a * t.d - t.b * t.c))), step = Math.ceil(3 * Math.log2(want) - 0.02), px = Math.pow(2, step / 3);
    g.save(); g.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
    const w = box[2] - box[0], h = box[3] - box[1]; this.mark(box[0], box[1], box[2], box[3]);
    if (CanvasBackend.noSprite || typeof document === 'undefined' || w * px > 2400 || h * px > 2400) { const a = this.am; const ga = g.globalAlpha; this.am = ga; g.globalAlpha = ga; draw(this, px); this.am = a; g.restore(); return; }
    let r = S.get(key, step);
    // live: text shrinks as it grows longer, so a raster up to two steps (1.6x) larger is shown as it is instead of being redrawn at every size on the way
    if (!r && this.budget < Infinity) r = S.get(key, step + 1) ?? S.get(key, step + 2);
    if (!r && this.spent >= this.budget) r = S.near(key, step);
    if (!r) {
      const t0 = performance.now(), c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * px)); c.height = Math.max(1, Math.ceil(h * px)); const x = c.getContext('2d');
      if (!x) { draw(this, px); g.restore(); return; }
      x.setTransform(px, 0, 0, px, -box[0] * px, -box[1] * px); draw(new CanvasBackend(x, this.fonts, this.paths), px); r = { c, px, used: S.tick, bytes: c.width * c.height * 4 }; S.put(key, step, r); this.spent += performance.now() - t0;
    }
    r.used = S.tick; g.drawImage(r.c, box[0], box[1], r.c.width / r.px, r.c.height / r.px); g.restore();
  }
  fill(p: Pt[], col: string) { const g = this.g; this.markPts(p, 1); g.beginPath(); trace(this.sink(), p, true); g.fillStyle = col; g.fill(); }
  stroke(p: Pt[], col: string, w: number) { const g = this.g; this.markPts(p, w + 1); g.beginPath(); trace(this.sink(), p, false); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }
  line(a: Pt, b: Pt, col: string, w: number) { const g = this.g; this.mark(Math.min(a[0], b[0]) - w - 1, Math.min(a[1], b[1]) - w - 1, Math.max(a[0], b[0]) + w + 1, Math.max(a[1], b[1]) + w + 1); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); }
  rect(x: number, y: number, w: number, h: number, col: string) { this.mark(x - 1, y - 1, x + w + 1, y + h + 1); this.g.fillStyle = col; this.g.fillRect(x, y, w, h); }
  circle(x: number, y: number, r: number, col: string) { const g = this.g; this.mark(x - r - 1, y - r - 1, x + r + 1, y + r + 1); g.beginPath(); g.arc(x, y, Math.max(0, r), 0, Math.PI * 2); g.fillStyle = col; g.fill(); }
  private am = 1;
  alpha(a: number) { this.g.globalAlpha = a * this.am; }
  mul(m: number) { const g = this.g, old = this.am; this.am = m; g.globalAlpha = (g.globalAlpha / old) * m; }
  glyph(font: FontId, ch: string, x: number, y: number, size: number, st: GlyphStyle) {
    const gl = this.fonts.glyph(font, ch); if (!gl.d) return;
    const key = font + ':' + ch; let p = this.paths.get(key); if (!p) { p = new Path2D(gl.d); this.paths.set(key, p); }
    const g = this.g, k = size / 1000, prev = g.globalAlpha; { const x0 = x - (gl.adv * size) / 2 + (st.dx || 0) - 300 * k, y0 = y + (st.dy || 0), sw = (st.sw || 0) + 2; this.mark(x0 - sw, y0 - 1200 * k - sw, x0 + (gl.adv * 1000 + 600) * k + sw, y0 + 600 * k + sw); }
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
    g.save(); g.transform(m[0], m[1], m[2], m[3], m[4], m[5]);
    if (this.tr && !this.full) { const sw = (st.sw || 0) / sc + 20; this.mark(-300 - sw, -1200 - sw, gl.adv * 1000 + 300 + sw, 600 + sw); } if (st.alpha != null) g.globalAlpha = prev * st.alpha;
    if (st.fill) { g.fillStyle = st.fill; g.fill(p); }
    if (st.stroke) { g.strokeStyle = st.stroke; g.lineWidth = (st.sw || 1) / sc; g.lineJoin = 'round'; g.stroke(p); }
    g.restore();
  }
  gradient(W: number, H: number, inner: string, outer: string) {
    this.markAll(); const g = this.g, gr = this.cached(this.grads, `r|${W}|${H}|${inner}|${outer}`, () => { const r = Math.hypot(W, H) / 2, x = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, r); x.addColorStop(0, inner); x.addColorStop(1, outer); return x; });
    if (gr) { g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  }
  vgradient(W: number, H: number, top: string, bottom: string) {
    this.markAll(); const g = this.g, gr = this.cached(this.grads, `v|${H}|${top}|${bottom}`, () => { const x = g.createLinearGradient(0, 0, 0, H); x.addColorStop(0, top); x.addColorStop(1, bottom); return x; });
    if (gr) { g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  }
  grain(W: number, H: number, amount: number, dark: boolean, seed = 0) {
    if (typeof document === 'undefined') return;
    this.markAll(); const g = this.g, pat = this.cached(this.pats, 'grain', () => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, d = x.createImageData(128, 128); let s = 12345;
      for (let i = 0; i < d.data.length; i += 4) { s = (Math.imul(s, 1664525) + 1013904223) | 0; const v = 70 + (((s >>> 24) & 255) * 116 >> 8); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
      x.putImageData(d, 0, 0); return g.createPattern(c, 'repeat');
    }); if (!pat) return;
    pat.setTransform(new DOMMatrix([1, 0, 0, 1, seed ? (seed * 37) % 128 : 0, seed ? (seed * 91) % 128 : 0])); g.save(); g.globalAlpha = amount; g.globalCompositeOperation = dark ? 'screen' : 'multiply'; g.fillStyle = pat; g.fillRect(0, 0, W, H); g.restore();
  }
}
/** Draws nothing: for passes that only need what the drawing code computes on the way (the word editor's hit boxes). Groups still run their contents. */
export class NullBackend implements Backend {
  group(_o: GroupOpts, fn: (B: Backend) => void) { fn(this); }
  scan() {} fill() {} stroke() {} line() {} rect() {} circle() {} glyph() {} glyphM() {} alpha() {} mul() {} gradient() {} vgradient() {} grain() {}
  stamp(_key: string, _W: number, _H: number, draw: (B: Backend) => void) { draw(this); }
  paint() {} poly() {} glow() {} sprite() {}
  clip(_p: Pt[], fn: (B: Backend) => void) { fn(this); }
}
const n2 = (v: number) => Math.round(v * 100) / 100;
const n4 = (v: number) => Math.round(v * 1e4) / 1e4;
export class SvgBackend implements Backend {
  parts: string[] = []; defs: string[] = []; op = 1; /** canvas size: layered groups are clipped to it so off-screen overdraw never allocates a giant layer */ view: [number, number] | null = null; private gid = new Map<string, string>(); private seq = 0;
  constructor(private fonts: FontStore) {}
  /** opacity as fill/stroke-opacity: no per-element compositing layer (cheaper, and avoids a resvg abort with nested layers) */
  private o() { return this.op < 1 ? ` fill-opacity="${n4(this.op)}" stroke-opacity="${n4(this.op)}"` : ''; }
  /** inside a sprite one unit is well under a pixel, so one decimal is plenty */
  private fine = true;
  private d(p: Pt[], closed: boolean) {
    if (!this.fine) { const r = (v: number) => Math.round(v * 10) / 10; let d = ''; trace({ moveTo: (x, y) => (d += `M${r(x)} ${r(y)}`), lineTo: (x, y) => (d += `L${r(x)} ${r(y)}`), quadraticCurveTo: (a, b, x, y) => (d += `Q${r(a)} ${r(b)} ${r(x)} ${r(y)}`), closePath: () => (d += 'Z') }, p, closed); return d; }
    let d = ''; trace({ moveTo: (x, y) => (d += `M${n2(x)} ${n2(y)}`), lineTo: (x, y) => (d += `L${n2(x)} ${n2(y)}`), quadraticCurveTo: (a, b, x, y) => (d += `Q${n2(a)} ${n2(b)} ${n2(x)} ${n2(y)}`), closePath: () => (d += 'Z') }, p, closed); return d;
  }
  group(o: GroupOpts, fn: (B: Backend) => void) {
    const at: string[] = [], a = this.op * (o.alpha ?? 1), f = (v: number) => Math.round(v * 1e5) / 1e5;
    if (o.m) at.push(`transform="matrix(${f(o.m[0])} ${f(o.m[1])} ${f(o.m[2])} ${f(o.m[3])} ${n2(o.m[4])} ${n2(o.m[5])})"`);
    const vp = !o.clip && this.view && (o.alpha != null || o.blend || o.blur) ? ([0, 0, this.view[0], this.view[1]] as const) : null, clip = o.clip || vp;
    if (clip && !o.m) { const id = 'c' + this.seq++; this.defs.push(`<clipPath id="${id}"><rect x="${n2(clip[0])}" y="${n2(clip[1])}" width="${n2(clip[2])}" height="${n2(clip[3])}"/></clipPath>`); at.push(`clip-path="url(#${id})"`); } else if (o.clip) { const id = 'c' + this.seq++; this.defs.push(`<clipPath id="${id}"><rect x="${n2(o.clip[0])}" y="${n2(o.clip[1])}" width="${n2(o.clip[2])}" height="${n2(o.clip[3])}"/></clipPath>`); at.push(`clip-path="url(#${id})"`); }
    if (o.blur) { const id = 'f' + this.seq++; this.defs.push(`<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${n2(o.blur)}"/></filter>`); at.push(`filter="url(#${id})"`); }
    if (a < 1) at.push(`opacity="${n4(a)}"`); if (o.blend) at.push(`style="mix-blend-mode:${o.blend}"`);
    this.parts.push(`<g ${at.join(' ')}>`); const prev = this.op; this.op = 1; fn(this); this.op = prev; this.parts.push('</g>');
  }
  scan(W: number, H: number, gap: number, amount: number, col: string) {
    const id = 's' + this.seq++, g2 = Math.max(2, Math.round(gap));
    this.defs.push(`<pattern id="${id}" width="1" height="${g2}" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="${col}"/></pattern>`);
    this.parts.push(`<rect width="${n2(W)}" height="${n2(H)}" fill="url(#${id})" opacity="${n4(amount * this.op)}"/>`);
  }
  stamp(_key: string, _W: number, _H: number, draw: (B: Backend) => void) { draw(this); }
  fill(p: Pt[], col: string) { this.parts.push(`<path d="${this.d(p, true)}" fill="${col}"${this.o()}/>`); }
  stroke(p: Pt[], col: string, w: number) { this.parts.push(`<path d="${this.d(p, false)}" fill="none" stroke="${col}" stroke-width="${n2(w)}" stroke-linecap="round" stroke-linejoin="round"${this.o()}/>`); }
  line(a: Pt, b: Pt, col: string, w: number) { this.parts.push(`<path d="M${n2(a[0])} ${n2(a[1])}L${n2(b[0])} ${n2(b[1])}" fill="none" stroke="${col}" stroke-width="${n2(w)}" stroke-linecap="round"${this.o()}/>`); }
  rect(x: number, y: number, w: number, h: number, col: string) { this.parts.push(`<rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" fill="${col}"${this.o()}/>`); }
  circle(x: number, y: number, r: number, col: string) { if (!(r > 0.01)) return; this.parts.push(`<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(Math.max(0, r))}" fill="${col}"${this.o()}/>`); }
  private stops(s: readonly Stop[]) { return s.map(([o, c, a]) => `<stop offset="${n4(o)}" stop-color="${c}"${a != null && a < 1 ? ` stop-opacity="${n4(Math.max(0, a))}"` : ''}/>`).join(''); }
  private ink(q: Paint): string {
    if (typeof q === 'string') return q; const s = this.stops(q.s);
    const at = 'r' in q ? `cx="${n2(q.cx)}" cy="${n2(q.cy)}" r="${n2(Math.max(0.01, q.r))}"` : `x1="${n2(q.x0)}" y1="${n2(q.y0)}" x2="${n2(q.x1)}" y2="${n2(q.y1)}"`, tag = 'r' in q ? 'radialGradient' : 'linearGradient';
    return `url(#${this.defId('q|' + at + s, 'q', i => `<${tag} id="${i}" gradientUnits="userSpaceOnUse" ${at}>${s}</${tag}>`)})`;
  }
  paint(p: Pt[], q: Paint) { this.parts.push(`<path d="${this.d(p, true)}" fill="${this.ink(q)}"${this.o()}/>`); }
  poly(p: Pt[], q: Paint) { if (p.length < 3) return; this.parts.push(`<path d="${p.map((v, i) => (i ? 'L' : 'M') + n2(v[0]) + ' ' + n2(v[1])).join('')}Z" fill="${this.ink(q)}"${this.o()}/>`); }
  glow(x: number, y: number, r: number, q: Paint) {
    // a gradient centred on its own disc does not depend on where the disc is: one definition serves them all
    if (typeof q !== 'string' && 'r' in q && q.cx === x && q.cy === y && q.r === r && r > 0.01) { const s = this.stops(q.s), id = this.defId('o|' + s, 'q', i => `<radialGradient id="${i}">${s}</radialGradient>`); this.parts.push(`<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" fill="url(#${id})"${this.o()}/>`); return; }
    if (r > 0.01) this.parts.push(`<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r)}" fill="${this.ink(q)}"${this.o()}/>`);
  }
  clip(p: Pt[], fn: (B: Backend) => void) { const d = this.d(p, true), id = this.defId('k|' + d, 'k', i => `<clipPath id="${i}"><path d="${d}"/></clipPath>`), op = this.op; this.parts.push(`<g clip-path="url(#${id})">`); fn(this); this.op = op; this.parts.push('</g>'); }
  sprite(key: string, _box: Rect, m: readonly number[], _res: number, draw: SpriteDraw) {
    const id = this.defId('S|' + key, 'p', i => { const parts = this.parts, op = this.op, am = this.am, fine = this.fine; this.fine = false; this.parts = []; this.op = 1; this.am = 1; draw(this, 0.5); const body = this.parts.join(''); this.parts = parts; this.op = op; this.am = am; this.fine = fine; return `<g id="${i}">${body}</g>`; });
    const f = (v: number) => Math.round(v * 1e4) / 1e4; this.parts.push(`<use href="#${id}" transform="matrix(${f(m[0])} ${f(m[1])} ${f(m[2])} ${f(m[3])} ${n2(m[4])} ${n2(m[5])})"${this.op < 1 ? ` opacity="${n4(this.op)}"` : ''}/>`);
  }
  private am = 1;
  alpha(a: number) { this.op = a * this.am; }
  mul(m: number) { const old = this.am; this.am = m; this.op = (this.op / old) * m; }
  glyph(font: FontId, ch: string, x: number, y: number, size: number, st: GlyphStyle) {
    const gl = this.fonts.glyph(font, ch); if (!gl.d) return;
    const key = font + ':' + ch; let id = this.gid.get(key);
    if (!id) { id = 'g' + this.seq++; this.gid.set(key, id); this.defs.push(`<path id="${id}" d="${gl.d}"/>`); }
    const k = size / 1000, tx = x - (gl.adv * size) / 2 + (st.dx || 0), ty = y + (st.dy || 0), a = st.alpha != null ? this.op * st.alpha : this.op;
    const at = (a < 1 ? ` fill-opacity="${n4(a)}" stroke-opacity="${n4(a)}"` : '') + (st.stroke ? ` stroke="${st.stroke}" stroke-width="${n2((st.sw || 1) / k)}" stroke-linejoin="round"` : '');
    this.parts.push(`<use href="#${id}" transform="translate(${n2(tx)} ${n2(ty)}) scale(${n2(k * 1e4) / 1e4})" fill="${st.fill || 'none'}"${at}/>`);
  }
  glyphM(font: FontId, ch: string, m: readonly number[], st: GlyphStyle) {
    const gl = this.fonts.glyph(font, ch); if (!gl.d) return;
    const key = font + ':' + ch; let id = this.gid.get(key);
    if (!id) { id = 'g' + this.seq++; this.gid.set(key, id); this.defs.push(`<path id="${id}" d="${gl.d}"/>`); }
    const sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1, a = st.alpha != null ? this.op * st.alpha : this.op, f = (v: number) => Math.round(v * 1e5) / 1e5;
    const at = (a < 1 ? ` fill-opacity="${n4(a)}" stroke-opacity="${n4(a)}"` : '') + (st.stroke ? ` stroke="${st.stroke}" stroke-width="${n2((st.sw || 1) / sc)}" stroke-linejoin="round"` : '');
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
    const esc = [...title].slice(0, 60).join('').replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(W)}" height="${n2(H)}" viewBox="0 0 ${n2(W)} ${n2(H)}"><title>${esc}</title><defs>${this.defs.join('')}</defs>${this.parts.join('')}</svg>`;
  }
}
