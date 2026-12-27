import { TAU, clamp, hash1 } from '@/engine/core/rng';
import { kin, lum, mixHex, tone, turnHue } from '@/engine/core/color';
import type { Pt } from '@/engine/core/geom';
import { lin, rad, type Backend, type SpriteDraw } from '@/engine/draw/backend';
import type { Palette } from '@/engine/config/palettes';

/**
 * The lifelike finish: petals, leaves and stems with one light (upper left), shaded flanks, veins, rims and contact shadows.
 * Everything is drawn in a local space where a petal, leaf or flower is about 100 units, through Backend.sprite, so a canvas paints each picture once.
 * Flowers are lists of parts (petals, florets, a centre); opening moves and unfolds the parts, a settled flower becomes one sprite.
 */
type Box = [number, number, number, number];
export type Mat = readonly [number, number, number, number, number, number];
/** the direction the light comes from */
export const LIGHT = -2.2;
const h = (n: number) => hash1(n * 127.1 + 3.7);
const rot2 = (a: number, x = 0, y = 0, sx = 1, sy = sx): Mat => { const c = Math.cos(a), s = Math.sin(a); return [c * sx, s * sx, -s * sy, c * sy, x, y]; };
/** 0..1 with no overshoot: fast start, soft landing */
export const settle = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-6 * t) * (1 + 6 * t));

/* ---- petals ---- */
/** w half width, pk where it is widest (0..1), tip 0 pointed .. 1 flat, notch depth at the tip, ruf edge ruffle, claw width at the base */
export interface Shape { w: number; pk?: number; tip?: number; notch?: number; ruf?: number; claw?: number }
export interface Look { veins?: number; edge?: number; sheen?: number; occl?: number; throat?: string; /** colour washed over the tip */ blush?: string; /** a marking at the base */ blot?: string; /** dots along the throat */ freckle?: string }
const width = (u: number, sh: Shape) => { const pk = sh.pk ?? 0.6, tip = sh.tip ?? 0.6, claw = sh.claw ?? 0.1; return sh.w * (u < pk ? claw + (1 - claw) * Math.sin((Math.PI / 2) * Math.pow(u / pk, 0.9)) : Math.pow(Math.max(0, 1 - Math.pow((u - pk) / (1 - pk), 1.6 + 2.4 * tip)), 0.5 + 0.5 * (1 - tip))); };
/** points along each edge: a ruffled edge needs more */
const ruf0 = (sh: Shape) => ((sh.ruf ?? 0) > 0.05 ? 14 : sh.w < 0.2 ? 7 : 10);
/** outline of a petal: base at 0,0, growing along +x, L long */
export function petalOutline(L: number, sh: Shape, sd: number): Pt[] {
  const N = ruf0(sh), a: Pt[] = [], b: Pt[] = [], ruf = sh.ruf ?? 0;
  for (let i = 0; i <= N; i++) { const u = i / N, r = ruf * u * u, k = L * width(u, sh); a.push([L * (u + r * 0.5 * Math.sin(u * 17 + sd * 5)), k * (1 + r * Math.sin(u * 21 + sd * 3))]); b.push([L * (u + r * 0.5 * Math.sin(u * 19 + sd * 9)), -k * (1 + r * Math.sin(u * 23 + sd * 7))]); }
  const mid: Pt[] = sh.notch ? [[L * (1 - sh.notch), 0]] : ruf ? [[L * (1 + ruf * 0.3 * Math.sin(sd * 13)), 0]] : [[L, 0]];
  return [[0, 0], ...a.slice(1, -1), ...mid, ...b.slice(1, -1).reverse()];
}
/** one shaded petal, 100 long. lit -1..1: turned away from .. toward the light; side -1..1: which flank is in shade */
function petal(B: Backend, sh: Shape, c: string, lit: number, side: number, sd: number, px: number, o: Look) {
  const L = 100, p = petalOutline(L, sh, sd), w = L * sh.w, veins = o.veins ?? 5, sheen = o.sheen ?? 0.35, occl = o.occl ?? 0.42, d = lit * 0.13, base = tone(c, d < 0 ? d : d * 0.8), deep = o.throat ?? tone(c, -0.34), s = Math.abs(side), pale = lum(c) > 0.78;
  B.alpha(0.13); B.paint(p.map(q => [q[0] * 1.03 + 1, q[1] * 1.03] as Pt), '#12060A');
  B.alpha(1);
  B.paint(p, lin(0, 0, L, 0, o.blush ? [[0, deep], [0.3, base], [0.72, mixHex(base, o.blush, 0.45)], [1, o.blush]] : [[0, deep], [0.28, tone(base, -0.1)], [0.68, base], [1, tone(base, o.edge ?? 0.3)]]));
  B.clip(p, B => {
    const dk = tone(c, pale ? -0.36 : -0.5), hi = tone(c, 0.7), shade: [number, string, number][] = [[0, dk, 0.42 * s + 0.12], [0.45, dk, 0], [0.8, hi, 0], [1, hi, 0.32 * sheen + 0.1]];
    B.paint([[-5, -w * 1.4], [L * 1.12, -w * 1.4], [L * 1.12, w * 1.4], [-5, w * 1.4]], lin(0, -w, 0, w, side >= 0 ? shade : shade.map(([o2, q, a]) => [1 - o2, q, a] as [number, string, number]).reverse()));
    if (L * px > 13 && veins) {
      const n = L * px < 26 ? Math.min(3, veins) : veins, v1 = tone(c, -0.36), v2 = tone(c, 0.45);
      for (let i = -n; i <= n; i++) { const t = i / (n + 0.6), q: Pt[] = []; for (let k = 0; k <= 3; k++) { const u = 0.04 + (k / 3) * (0.9 - 0.18 * Math.abs(t)); q.push([L * u, w * t * 1.05 * Math.sin((Math.PI / 2) * Math.min(1, u * 1.5)) * (1 - 0.12 * u)]); } B.alpha(0.2 + 0.12 * (1 - Math.abs(t))); B.stroke(q, i % 2 ? v1 : v2, Math.max(0.35 / px, 0.7)); }
      B.alpha(1);
    }
    const hl = tone(c, 0.85); B.glow(L * 0.7, side * w * 0.28, L * 0.34, rad(L * 0.7, side * w * 0.28, L * 0.34, [[0, hl, 0.34 * sheen * (1 + lit * 0.6)], [1, hl, 0]]));
    if (occl) B.glow(0, 0, L * 0.5, rad(0, 0, L * 0.5, [[0, tone(c, -0.75), occl], [1, tone(c, -0.6), 0]]));
    if (o.blot) B.glow(0, 0, L * 0.38, rad(0, 0, L * 0.38, [[0, o.blot, 0.95], [0.62, o.blot, 0.8], [1, o.blot, 0]]));
    if (o.freckle && L * px > 18) for (let i = 0; i < 16; i++) { const u = 0.14 + 0.42 * h(i + sd), v = (h(i * 3 + sd) - 0.5) * 1.2; B.alpha(0.75); B.circle(L * u, w * v * u * 1.6, 1.1 + h(i * 7) * 1.1, o.freckle); }
    B.alpha(1);
  });
  B.alpha(0.4 + 0.25 * Math.max(0, lit)); B.stroke(p.slice(4, -4), tone(c, 0.55), Math.max(0.4 / px, 1.1)); B.alpha(1);
}
const ball = (B: Backend, x: number, y: number, r: number, c: string) => B.glow(x, y, r, rad(x - r * 0.35, y - r * 0.4, r * 1.45, [[0, tone(c, 0.55)], [0.35, c], [1, tone(c, -0.55)]]));
/** a domed disc of seeds or tiny florets on the golden angle */
function seeds(B: Backend, c: string, r: number, px: number, n: number, dark: boolean) {
  B.glow(0, 0, r * 1.14, rad(0, 0, r * 1.14, [[0, '#1A0D06', 0.45], [0.7, '#1A0D06', 0.45], [1, '#1A0D06', 0]]));
  B.glow(0, 0, r, rad(-r * 0.3, -r * 0.35, r * 1.4, [[0, tone(c, 0.2)], [0.6, tone(c, -0.2)], [1, tone(c, -0.6)]])); if (r * px < 4) return;
  const m = Math.min(n, Math.floor(r * px * 6)), k = r / Math.sqrt(m), sh = tone(c, -0.7);
  for (let i = 0; i < m; i++) { const u = Math.sqrt((i + 0.5) / m), a = i * 2.39996, x = Math.cos(a) * r * u * 0.97, y = Math.sin(a) * r * u * 0.97, q = dark ? (u > 0.62 ? 0.35 : -0.35) : 0.35 - 0.4 * u, lit = clamp(((-x * 0.5 - y * 0.7) / r) * 0.4, -0.4, 0.4); B.circle(x + r * 0.012, y + r * 0.02, k * 0.9, sh); B.circle(x, y, k * 0.72, tone(tone(c, Math.round(q * 10) / 10), Math.round(lit * 10) / 10)); }
}
function stamens(B: Backend, n: number, len: number, sd: number, px: number, fil: string, tip: string, r = 2.7) {
  const at = (i: number): Pt => { const a = ((i + h(sd + i) * 0.8) / n) * TAU, l = 100 * len * (0.6 + 0.45 * h(sd * 2 + i * 7)); return [Math.cos(a) * l, Math.sin(a) * l]; };
  for (let i = 0; i < n; i++) { const [x, y] = at(i); B.stroke([[0, 0], [x * 0.5 - y * 0.06, y * 0.5 + x * 0.06], [x, y]], fil, Math.max(0.4 / px, 1.1)); }
  for (let i = 0; i < n; i++) { const [x, y] = at(i); ball(B, x, y, r, tip); }
}

/* ---- flowers ---- */
interface Inks { f: string; l: string; leaf: string; c: string; a: string; b: string }
/** one moving piece of a flower. d = when it starts to open (ms after the bud); mode 0 = petal (lengthens, then widens), 1 = centre (hidden in the bud), 2 = floret (packed small in the bud) */
interface Part { key: string; box: Box; draw: SpriteDraw; x: number; y: number; a: number; s: number; d: number; mode: 0 | 1 | 2; sy?: number }
interface Flower { parts: Part[]; box: Box; end: number; /** hangs or stands: takes only part of the turn */ up: boolean; pitch: number }
class Kit {
  parts: Part[] = []; up = false; pitch = 0.6; box: Box = [-150, -150, 150, 150];
  constructor(public K: Inks, public sd: number, private id: string) {}
  private n = 0;
  petal(x: number, y: number, a: number, len: number, sh: Shape, c: string, d: number, o: Look = {}, sy = 1) {
    const i = this.n++, q = Math.round(Math.cos(a - LIGHT) + 1), z = Math.sin(LIGHT - a) >= 0 ? 1 : -1, v = Math.floor(h(this.sd + i * 5.3) * 2), W = sh.w * 100 * (1 + (sh.ruf ?? 0)) * 1.12 + 4;
    const key = ['p', sh.w, sh.pk, sh.tip, sh.notch, sh.ruf, sh.claw, c, q, z, v, o.veins, o.edge, o.sheen, o.occl, o.throat, o.blush, o.blot, o.freckle].join('|');
    this.parts.push({ key, box: [-6, -W, 112, W], draw: (B, px) => petal(B, sh, c, q - 1, z * 0.6, v + 1.3, px, o), x, y, a, s: len, d: d + h(this.sd * 3 + i * 7.7) * 90, mode: 0, sy });
  }
  /** petals round the centre: r0 = distance of the base from it, both in flower radii */
  ring(n: number, r0: number, len: number, sh: Shape, c: string, d: number, o: Look = {}, turn = 0, jit = 0.12) { for (let i = 0; i < n; i++) { const j = h(this.sd + i * 3.3 + d) - 0.5, a = turn + ((i + j * jit * 2) / n) * TAU; this.petal(Math.cos(a) * r0 * 100, Math.sin(a) * r0 * 100, a, len * (1 + j * 0.13), sh, c, d, o); } }
  /** anything else: drawn in units of the flower (radius 100) */
  add(name: string, box: Box, draw: SpriteDraw, d: number, x = 0, y = 0, s = 1, a = 0, mode: 1 | 2 = 1) { this.parts.push({ key: this.id + name, box, draw, x, y, a, s, d, mode }); }
  /** green sepals: what a closed bud shows */
  sepals(n = 5, len = 0.42, turn = 0.3) { for (let i = 0; i < n; i++) { const a = turn + (i / n) * TAU; this.petal(0, 0, a, len, { w: 0.24, pk: 0.4, tip: 0.05, claw: 0.5 }, this.K.leaf, -400, { veins: 1, edge: 0.2 }); } }
}
const q5 = (v: number) => Math.round(v * 5) / 5;
type Make = (k: Kit, K: Inks) => void;
const cup: Shape = { w: 0.6, pk: 0.7, tip: 0.95, ruf: 0.025, claw: 0.35 };
/** a small four or five petal floret as one picture, 100 = its radius */
const floret = (n: number, sh: Shape, c: string, eye: string, sd: number): SpriteDraw => (B, px) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + sd; B.group({ m: rot2(a) }, B => petal(B, sh, c, Math.cos(a - LIGHT), Math.sin(LIGHT - a) * 0.8, sd + i, px, { veins: 3, edge: 0.25 })); } ball(B, 0, 0, 12, eye); };
export const REAL: Record<string, Make> = {
  rose: (k, K) => { k.sepals(); for (let i = 0; i < 24; i++) { const u = i / 23, v = q5(u), a = k.sd + i * 2.39996; k.petal(0, 0, a, 0.98 - 0.72 * u, { ...cup, w: 0.6 + 0.16 * v }, tone(K.f, 0.02 - 0.24 * v), i * 16, { veins: 4, edge: 0.24, occl: 0.66, sheen: 0.22 }); }
    k.add('heart', [-26, -26, 26, 26], B => { const q: Pt[] = []; for (let i = 0; i <= 26; i++) { const u = i / 26, a = k.sd + u * TAU * 1.7; q.push([Math.cos(a) * 17 * u, Math.sin(a) * 15 * u]); } B.alpha(0.55); B.stroke(q, tone(K.f, -0.62), 3); B.alpha(0.6); B.stroke(q.map(p => [p[0] - 1.2, p[1] - 1.6] as Pt), tone(K.f, 0.3), 1.3); B.alpha(1); }, 0); },
  peony: (k, K) => { k.sepals(); ([[8, 0.12, 0.88, 0.42, -0.2, 0], [8, 0.1, 0.76, 0.4, -0.1, 0.4], [9, 0.06, 0.64, 0.38, 0, 0.2], [9, 0.03, 0.52, 0.38, 0.08, 0.6], [8, 0, 0.4, 0.4, 0.14, 0.1], [6, 0, 0.27, 0.45, 0.05, 0.7]] as const).forEach(([n, r, l, w, d, z], i) => k.ring(n, r, l, { w, pk: 0.66, tip: 0.85, ruf: 0.12, notch: 0.06, claw: 0.2 }, tone(K.f, d), i * 85, { veins: 4, edge: 0.42, occl: 0.5 }, z + k.sd, 0.3)); },
  daisy: (k, K) => { k.pitch = 0.75; const sh = { w: 0.135, pk: 0.62, tip: 0.75, claw: 0.35 }; k.ring(13, 0.1, 0.92, { ...sh, w: 0.13 }, tone(K.f, -0.12), 0, { veins: 2, edge: 0.2, throat: tone(K.f, -0.25) }, 0.12); k.ring(14, 0.1, 0.9, sh, K.f, 70, { veins: 2, edge: 0.4, throat: tone(K.f, -0.2) }, 0, 0.3); k.add('eye', [-31, -31, 31, 31], (B, px) => seeds(B, K.c, 26, px, 120, false), -200); },
  sunflower: (k, K) => { k.sepals(9, 0.9); for (const [i, n, l, d] of [[0, 17, 0.74, -0.2], [1, 17, 0.7, 0], [2, 15, 0.6, 0.08]]) k.ring(n, 0.3, l, { w: 0.17, pk: 0.42, tip: 0.05, claw: 0.45 }, tone(K.f, d), i * 90, { veins: 3, edge: 0.25, throat: tone(K.f, -0.36) }, i * 0.17, 0.25); k.add('eye', [-49, -49, 49, 49], (B, px) => seeds(B, '#6B3A14', 42, px, 230, true), -200); },
  cherry: (k, K) => { k.sepals(5, 0.4, -1); k.ring(5, 0.04, 0.96, { w: 0.44, pk: 0.62, tip: 0.8, notch: 0.12, claw: 0.12, ruf: 0.03 }, K.f, 0, { veins: 5, edge: 0.35, throat: tone(mixHex(K.f, '#D9486E', 0.55), -0.05), occl: 0.24 }, -1.57); k.add('st', [-52, -52, 52, 52], (B, px) => stamens(B, 20, 0.42, k.sd, px, tone(mixHex(K.f, '#E0668A', 0.6), 0.05), K.c), 300); },
  anemone: (k, K) => { const sh = { w: 0.39, pk: 0.6, tip: 0.8, ruf: 0.03 }; k.ring(6, 0.03, 0.98, sh, tone(K.f, -0.08), 0, { veins: 7, edge: 0.3, throat: tone(K.f, 0.75), occl: 0 }, 0.5); k.ring(5, 0.03, 0.9, sh, K.f, 90, { veins: 7, edge: 0.3, throat: tone(K.f, 0.8), occl: 0.1 }); k.add('st', [-46, -46, 46, 46], (B, px) => { stamens(B, 32, 0.36, k.sd, px, '#1A1622', '#221C30'); ball(B, 0, 0, 15, '#241C33'); }, 100); },
  poppy: (k, K) => { const sh = { w: 0.7, pk: 0.66, tip: 0.9, ruf: 0.08, claw: 0.2 }, blot = '#1B0D14'; for (const [i, t, d, l] of [[0, 0.4, -0.1, 1], [1, 1.97, 0, 0.92]]) k.ring(2, 0, l, sh, tone(K.f, d), i * 120, { veins: 10, edge: 0.22, sheen: 0.6, blot }, t); k.add('st', [-46, -46, 46, 46], (B, px) => { stamens(B, 36, 0.34, k.sd, px, '#2A1A20', '#3B2B22'); ball(B, 0, 0, 13, '#8FA06A'); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; B.stroke([[0, 0], [Math.cos(a) * 10, Math.sin(a) * 10]], '#3C2A35', 1.4); } }, 120); },
  hydrangea: (k, K) => { k.pitch = 0.35; for (let i = 0; i < 38; i++) { const u = 1 - (i + 0.5) / 38, r = 82 * Math.sqrt(u), a = i * 2.39996 + k.sd, x = Math.cos(a) * r, y = Math.sin(a) * r, lit = clamp(0.5 - ((x * 0.6 + y * 0.8) / 100) * 0.95, -0.6, 1), d = q5(lit > 0 ? lit * 0.24 : lit * 0.5) , c = tone(mixHex(K.f, K.a, [0, 0.18, 0.36][i % 3]), d); k.add('fl' + d + (i % 3), [-112, -112, 112, 112], floret(4, { w: 0.5, pk: 0.6, tip: 0.55, claw: 0.2 }, c, tone(K.l, 0.1), 0.4), i * 11, x, y, 0.29, h(i + k.sd) * 1.5, 2); } },
  wisteria: (k, K) => { k.up = true; k.pitch = 0; k.box = [-80, -40, 80, 260]; k.add('rib', [-20, -20, 20, 250], B => B.stroke([[0, -8], [3, 60], [-2, 140], [2, 228]], tone(K.leaf, -0.1), 2.6), -300); for (let i = 0; i < 46; i++) { const u = i / 45, y = 4 + u * 226, W = 40 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + u * 0.84)), 0.8) * (1 - u * 0.45), sd = i % 3 - 1, x = sd * W * (0.55 + 0.45 * h(i + k.sd)), v = q5(0.24 - u * 0.5), c = tone(mixHex(K.f, K.a, [0, 0.3, 0.55][i % 3]), v); k.add('ke' + v + (i % 3), [-70, -60, 70, 70], (B, px) => { const P = (a: number, x: number, y: number, s: number, sh: Shape, q: string, z: number) => B.group({ m: rot2(a, x, y, s) }, G => petal(G, sh, q, z, 0.5, i % 5, px * s, { veins: 2, edge: 0.4, occl: 0.3 })); P(-2.3, 0, 6, 0.62, { w: 0.46, pk: 0.6, tip: 0.8 }, tone(c, 0.24), 0.8); P(-0.85, 0, 6, 0.62, { w: 0.46, pk: 0.6, tip: 0.8 }, tone(c, 0.12), 0); B.glow(0, -8, 12, rad(0, -8, 12, [[0, '#F6E6A0', 0.85], [1, '#F6E6A0', 0]])); P(1.35, -7, -2, 0.6, { w: 0.3, pk: 0.5, tip: 0.5 }, tone(c, -0.14), 0); P(1.75, 7, -2, 0.6, { w: 0.3, pk: 0.5, tip: 0.5 }, tone(c, -0.24), -0.6); }, i * 14, x, y, (0.5 - u * 0.3) * (0.9 + 0.2 * h(i * 5)), sd * 0.35, 2); } },
  orchid: (k, K) => { k.up = true; k.pitch = 0.3; const o = { veins: 6, edge: 0.3, occl: 0.25, throat: tone(K.f, 0.5) }; for (const a of [-1.57, 0.62, 2.52]) k.petal(0, 2, a, 0.95, { w: 0.27, pk: 0.5, tip: 0.35, claw: 0.3 }, tone(K.f, 0.18), 0, o); for (const a of [-0.28, 3.42]) k.petal(0, 0, a, 0.98, { w: 0.5, pk: 0.56, tip: 0.8, claw: 0.14, ruf: 0.03 }, K.f, 110, { ...o, veins: 9 }); const L = tone(mixHex(K.f, '#7A1450', 0.5), -0.08); for (const a of [0.85, 2.29]) k.petal(0, 8, a, 0.36, { w: 0.5, pk: 0.6, tip: 0.8 }, L, 260, { veins: 3 }); k.petal(0, 6, 1.57, 0.62, { w: 0.44, pk: 0.68, tip: 0.8, notch: 0.12, ruf: 0.12, claw: 0.25 }, L, 260, { veins: 6, throat: '#F2C23C', freckle: '#5A0F2E', occl: 0 }); k.add('col', [-14, -14, 14, 18], B => { ball(B, 0, 0, 9, tone(K.f, 0.55)); ball(B, 0, 7, 4.5, '#F2C23C'); }, 320); },
  dahlia: (k, K) => { k.pitch = 0.5; for (let i = 0; i < 62; i++) { const u = i / 61, v = q5(u); k.petal(0, 0, k.sd + i * 2.39996, 0.99 - 0.8 * u, { w: 0.17 + 0.1 * v, pk: 0.6, tip: 0.25, claw: 0.4 }, tone(K.f, 0.08 - 0.3 * v), i * 8, { veins: 1, edge: 0.4, occl: 0.6 }); } },
  gentian: (k, K) => { k.sepals(5, 0.5); const pale = tone(K.f, 0.7); k.ring(5, 0.05, 0.94, { w: 0.4, pk: 0.5, tip: 0.2, claw: 0.3 }, K.f, 0, { veins: 5, edge: 0.18, throat: pale, freckle: tone(K.f, -0.5), occl: 0 }, -1.57); k.ring(5, 0.05, 0.42, { w: 0.2, pk: 0.4, tip: 0.05 }, tone(K.f, -0.15), 60, { veins: 1, throat: pale, occl: 0 }, -0.94); k.add('eye', [-20, -20, 20, 20], B => { B.glow(0, 0, 18, rad(0, 0, 18, [[0, '#0E1236', 0.75], [0.55, '#0E1236', 0.4], [1, '#0E1236', 0]])); ball(B, 0, 0, 5, '#F2EFC8'); }, 200); },
  buttercup: (k, K) => { k.sepals(); k.ring(5, 0.02, 0.92, { w: 0.5, pk: 0.62, tip: 0.85, claw: 0.2 }, K.f, 0, { veins: 5, edge: 0.4, sheen: 1, throat: tone(K.f, -0.18), occl: 0.2 }, 0.3); k.add('st', [-38, -38, 38, 38], (B, px) => { stamens(B, 26, 0.27, k.sd, px, tone('#E0B020', 0.1), '#D99A14', 3); ball(B, 0, 0, 11, '#A9B04A'); }, 160); },
  tulip: (k, K) => { k.up = true; k.pitch = 0; k.box = [-110, -140, 110, 110]; const sh = { w: 0.3, pk: 0.45, tip: 0.3, claw: 0.55 }, o = { veins: 7, edge: 0.3, throat: tone(mixHex(K.f, '#E8D27A', 0.35), -0.1), occl: 0.4 }; for (const [a, l, w, d, t] of [[-0.3, 1.42, 0.29, 0, -0.26], [0.3, 1.42, 0.29, 20, -0.3], [0, 1.48, 0.29, 40, -0.18], [-0.34, 1.36, 0.27, 120, 0.02], [0.34, 1.36, 0.27, 150, -0.08], [0.02, 1.32, 0.34, 220, 0.08]]) k.petal(a * 40, 62, -Math.PI / 2 + a, l, { ...sh, w }, tone(K.f, t), d, o); },
  lily: (k, K) => { k.pitch = 0.7; const o = { veins: 3, edge: 0.45, freckle: tone(K.f, -0.55), throat: tone(mixHex(K.f, '#B9C46A', 0.6), 0.1), occl: 0.2 }; k.ring(3, 0.02, 1.2, { w: 0.2, pk: 0.48, tip: 0.08, claw: 0.3 }, tone(K.f, -0.06), 0, o, 0.52); k.ring(3, 0.02, 1.2, { w: 0.28, pk: 0.5, tip: 0.1, claw: 0.25, ruf: 0.05 }, K.f, 100, o, -0.52); k.add('st', [-85, -85, 85, 85], B => { for (let i = 0; i < 6; i++) { const a = -0.9 + (i - 2.5) * 0.34, x = Math.cos(a) * 68, y = Math.sin(a) * 68; B.stroke([[0, 0], [x * 0.55 + 4, y * 0.55 - 6], [x, y]], '#CBD79A', 2.6); B.group({ m: rot2(a + 1.4, x, y) }, G => G.paint([[-10, 0], [-6, -3.4], [6, -3.4], [10, 0], [6, 3.4], [-6, 3.4]], lin(0, -3, 0, 3, [[0, '#C8642A'], [1, '#6E2A12']]))); } B.stroke([[0, 0], [40, -48], [56, -62]], '#DCE4B4', 3.4); ball(B, 57, -63, 5, '#8FA05A'); }, 260); },
  lotus: (k, K) => { k.up = true; k.pitch = 0; k.box = [-150, -130, 150, 100]; const c = mixHex(K.f, '#FFFFFF', 0.35), o = { veins: 5, edge: 0.2, blush: tone(K.f, -0.06), throat: tone(mixHex(c, '#F4F0C8', 0.6), 0.1), occl: 0.35 }; const row = (n: number, sp: number, l: number, w: number, d: number, t: number) => { const ord = [...Array(n).keys()].sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2)); for (const i of ord) { const a = (i - (n - 1) / 2) * sp; k.petal(a * 14, 52, -Math.PI / 2 + a, l * (1 - 0.1 * Math.abs(a)), { w, pk: 0.5, tip: 0.05, claw: 0.45 }, tone(c, t), d, o); } }; row(7, 0.42, 1.36, 0.22, 0, -0.14); row(6, 0.38, 1.24, 0.24, 90, -0.04); row(5, 0.36, 1.08, 0.26, 180, 0.04); row(3, 0.36, 0.86, 0.28, 270, 0.1); },
  hibiscus: (k, K) => { k.pitch = 0.5; k.ring(5, 0, 1.06, { w: 0.52, pk: 0.66, tip: 0.85, ruf: 0.1, claw: 0.2 }, K.f, 0, { veins: 9, edge: 0.3, blot: tone(mixHex(K.f, '#5A0A22', 0.7), -0.2), sheen: 0.5 }, 0.2); k.add('col', [-20, -100, 100, 30], B => { B.stroke([[0, 0], [30, -34], [66, -62]], tone(K.l, -0.05), 6); B.stroke([[-1, -2], [28, -37], [64, -65]], tone(K.l, 0.4), 2); for (let i = 0; i < 26; i++) { const u = 0.42 + 0.55 * (i / 26), x = 66 * u, y = -72 * u + 12 * u * u, s = i % 2 ? 1 : -1; ball(B, x + s * (5 + 4 * h(i)), y + s * (4 + 3 * h(i * 3)), 3, '#F2C23C'); } for (let i = 0; i < 5; i++) ball(B, 70 + Math.cos(i * 1.3) * 7, -68 + Math.sin(i * 1.3) * 7, 3.2, tone(K.f, -0.1)); }, 240); },
  aster: (k, K) => { k.pitch = 0.75; const sh = { w: 0.075, pk: 0.55, tip: 0.4, claw: 0.4 }; k.ring(24, 0.12, 0.88, sh, tone(K.f, -0.12), 0, { veins: 1, edge: 0.3 }, 0.1, 0.5); k.ring(24, 0.12, 0.8, sh, K.f, 70, { veins: 1, edge: 0.45 }, 0, 0.5); k.add('eye', [-26, -26, 26, 26], (B, px) => seeds(B, K.c, 21, px, 80, false), -200); },
  lavender: (k, K) => { k.up = true; k.pitch = 0; k.box = [-60, -160, 60, 110]; k.add('rib', [-10, -140, 10, 110], B => B.stroke([[0, 104], [1, 0], [0, -120]], tone(K.leaf, -0.08), 3.4), -300); for (let i = 0; i < 74; i++) { const u = i / 73, j = [0, 1, -1, 0.5, -0.5][i % 5] * (0.85 + 0.3 * h(i + k.sd)), W = 21 * Math.pow(Math.sin(Math.PI * (0.2 + 0.72 * u)), 0.6), y = 82 - u * 214 + 5 * h(i * 3) + (i < 5 ? 22 : 0), v = q5(0.12 - Math.abs(j) * 0.16 - (j > 0 ? 0.12 : 0) + (i % 3) * 0.06); k.petal(j * W * 0.6, y, -Math.PI / 2 + j * (0.95 - 0.35 * u) + (h(i * 7) - 0.5) * 0.3, 0.215 - u * 0.075, { w: 0.42, pk: 0.62, tip: 0.8, claw: 0.55 }, tone(i % 4 ? K.f : K.a, v), i * 8, { veins: 1, edge: 0.5, occl: 0.6, throat: tone(mixHex(K.f, K.leaf, 0.55), -0.35) }); } },
  maple: (k, K) => { k.pitch = 0.45; k.add('leaf', [-118, -118, 118, 118], (B, px) => mapleLeaf(B, K.f, K.a, px), 0, 0, 0, 1.2, 0, 2); },
  snowdrop: (k, K) => { k.up = true; k.pitch = 0; k.box = [-90, -70, 90, 130]; k.add('cap', [-26, -70, 60, 26], B => { B.stroke([[34, -60], [22, -66], [6, -46], [0, -14]], tone(K.leaf, -0.12), 5); B.stroke([[33, -61], [21, -67], [5, -47]], tone(K.leaf, 0.3), 1.6); B.paint([[0, -24], [12, -14], [14, 2], [0, 10], [-14, 2], [-12, -14]], lin(-14, -10, 14, 4, [[0, tone(K.leaf, 0.25)], [1, tone(K.leaf, -0.35)]])); }, -300); const o = { veins: 3, edge: 0.2, throat: tone(K.f, -0.16), occl: 0.2 }; for (const [a, d, t] of [[-0.62, 0, -0.1], [0.62, 20, -0.16]]) k.petal(a * 10, 0, Math.PI / 2 - a, 1.04, { w: 0.24, pk: 0.62, tip: 0.35, claw: 0.3 }, tone(K.f, t), d, o); k.petal(0, 0, Math.PI / 2, 0.66, { w: 0.34, pk: 0.7, tip: 0.8, notch: 0.12, claw: 0.4 }, K.f, 90, { ...o, blush: '#6E9A4E' }); k.petal(-3, 0, Math.PI / 2 + 0.14, 1.12, { w: 0.25, pk: 0.62, tip: 0.35, claw: 0.3 }, tone(K.f, 0.02), 130, o); },
  magnolia: (k, K) => { k.up = true; k.pitch = 0; k.box = [-150, -150, 150, 110]; const c = mixHex(K.f, '#FFFFFF', 0.45), o = { veins: 5, edge: 0.55, throat: tone(mixHex(K.f, K.b, 0.92), -0.04), occl: 0.3, sheen: 0.45 }; for (const [a, l, w, d, t, x] of [[-1.12, 1.24, 0.2, 0, -0.12, -8], [1.12, 1.24, 0.2, 30, -0.16, 8], [-0.52, 1.5, 0.24, 90, -0.1, -5], [0.52, 1.5, 0.24, 120, -0.14, 5], [0, 1.58, 0.25, 150, -0.05, 0], [-0.26, 1.34, 0.27, 240, 0.04, -4], [0.3, 1.3, 0.27, 270, -0.02, 5]]) k.petal(x, 62, -Math.PI / 2 + a, l, { w, pk: 0.6, tip: 0.22, claw: 0.4 }, tone(c, t), d, o); },
  moonflower: (k, K) => { k.pitch = 0.6; k.add('disc', [-106, -106, 106, 106], (B, px) => { const p: Pt[] = []; for (let i = 0; i < 50; i++) { const a = (i / 50) * TAU, r = 96 * (1 + 0.035 * Math.cos(5 * a) + 0.012 * Math.sin(13 * a + 1)); p.push([Math.cos(a) * r, Math.sin(a) * r]); } const c = K.f; B.alpha(0.16); B.paint(p.map(q => [q[0] * 1.04 + 1, q[1] * 1.04 + 2] as Pt), '#080A14'); B.alpha(1); B.paint(p, rad(0, 0, 100, [[0, tone(mixHex(c, '#D8DE9A', 0.6), -0.12)], [0.22, tone(c, -0.2)], [0.62, c], [1, tone(c, 0.35)]])); B.clip(p, G => { G.paint([[-120, -120], [120, -120], [120, 120], [-120, 120]], lin(-70, -80, 70, 80, [[0, '#FFFFFF', 0.4], [0.45, '#FFFFFF', 0], [1, tone(c, -0.5), 0.4]])); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; G.group({ m: rot2(a) }, S => { S.alpha(0.6); S.paint([[4, 0], [40, -7], [92, -2], [96, 0], [92, 2], [40, 7]], lin(0, -7, 0, 7, [[0, tone(c, 0.5)], [1, tone(c, -0.28)]])); S.alpha(1); }); } for (let i = 0; i < 40 && px > 0.2; i++) { const a = (i / 40) * TAU; G.alpha(0.14); G.line([Math.cos(a) * 26, Math.sin(a) * 26], [Math.cos(a) * 92, Math.sin(a) * 92], tone(c, -0.4), 0.8); } G.alpha(1); }); B.alpha(0.5); B.stroke([...p.slice(22, 44)], tone(c, 0.7), 1.4); B.alpha(1); B.glow(0, 0, 17, rad(0, 0, 17, [[0, '#4F5A2E', 0.7], [1, '#4F5A2E', 0]])); stamens(B, 5, 0.14, 2, px, '#F5EFC2', '#F2D98A', 3.4); }, 0); },
  cactus: (k, K) => { k.pitch = 0.5; for (const [n, l, t, d, z] of [[13, 1, -0.2, 0, 0], [13, 0.9, -0.06, 80, 0.24], [12, 0.76, 0.08, 160, 0.1]]) k.ring(n, 0.08, l, { w: 0.17, pk: 0.55, tip: 0.12, claw: 0.4 }, tone(K.f, t), d, { veins: 2, edge: 0.4, throat: tone(mixHex(K.f, '#F7E6A0', 0.6), 0.1), sheen: 0.7, occl: 0.25 }, z, 0.3); k.add('st', [-44, -44, 44, 44], (B, px) => { stamens(B, 60, 0.32, k.sd, px, '#F4E7A8', '#F0C23A', 2.4); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; B.stroke([[0, 0], [Math.cos(a) * 11, Math.sin(a) * 11]], '#A9C46A', 4); } }, 260); },
  thrift: (k, K) => { k.pitch = 0.3; for (let i = 0; i < 30; i++) { const u = 1 - (i + 0.5) / 30, r = 76 * Math.sqrt(u), a = i * 2.39996 + k.sd, x = Math.cos(a) * r, y = Math.sin(a) * r * 0.86, lit = clamp(0.4 - ((x * 0.6 + y * 0.8) / 100) * 0.9, -0.6, 0.9), d = q5(lit * (lit > 0 ? 0.26 : 0.4)); k.add('fl' + d + (i % 2), [-112, -112, 112, 112], floret(5, { w: 0.36, pk: 0.62, tip: 0.8, notch: 0.08 }, tone(i % 2 ? K.f : mixHex(K.f, K.l, 0.25), d), tone(K.l, 0.2), 0.3), i * 12, x, y, 0.29, h(i) * 2, 2); } },
  strelitzia: (k, K) => { k.up = true; k.pitch = 0; k.box = [-150, -140, 150, 110]; const g = tone(mixHex(K.leaf, '#7A3B4A', 0.3), -0.05); const s = { w: 0.13, pk: 0.4, tip: 0, claw: 0.5 }; for (const [a, l, t, d] of [[-2.35, 1.12, -0.1, 0], [-1.9, 1.3, 0, 60], [-1.42, 1.34, 0.08, 120], [-0.98, 1.12, 0.02, 180]]) k.petal(-28, 34, a, l, s, tone(K.f, t), d, { veins: 3, edge: 0.3, sheen: 0.7 }); for (const [a, l] of [[-0.72, 1.22], [-0.56, 1.05]]) k.petal(-24, 36, a, l, { w: 0.09, pk: 0.62, tip: 0.05, claw: 0.4 }, tone(K.b, -0.02), 240, { veins: 2, sheen: 0.8 }); k.petal(-52, 50, -0.16, 1.7, { w: 0.13, pk: 0.24, tip: 0, claw: 0.55 }, g, -350, { veins: 4, edge: 0.1, blush: tone(mixHex(g, '#C0405A', 0.6), 0) }); },
  olive: (k, K) => { k.up = true; k.pitch = 0; k.box = [-90, -90, 90, 110]; for (const [a, l, t] of [[-2.5, 0.95, -0.12], [-0.7, 0.98, 0], [-1.6, 1.05, 0.08]]) k.petal(0, 20, a, l, { w: 0.13, pk: 0.5, tip: 0.1, claw: 0.3 }, tone(K.leaf, t), 0, { veins: 1, edge: 0.25, sheen: 0.6 }); for (const [x, y, c, i] of [[-24, 44, K.b, 0], [22, 38, tone(K.leaf, 0.12), 1], [2, 66, tone(K.a, -0.05), 2]] as [number, number, string, number][]) k.add('ol' + i, [-24, -30, 24, 34], B => { B.stroke([[-x * 0.3, -28], [0, -18]], tone(K.leaf, -0.2), 2.4); const p: Pt[] = []; for (let j = 0; j < 14; j++) { const t = (j / 14) * TAU; p.push([Math.cos(t) * 16, Math.sin(t) * 22 + 4]); } B.alpha(0.2); B.paint(p.map(q => [q[0] + 3, q[1] + 4] as Pt), '#0A0A08'); B.alpha(1); B.paint(p, rad(-6, -6, 32, [[0, tone(c, 0.45)], [0.35, c], [1, tone(c, -0.5)]])); B.alpha(0.65); B.glow(-6, -6, 5, rad(-6, -6, 5, [[0, '#FFFFFF', 0.9], [1, '#FFFFFF', 0]])); B.alpha(1); }, 220 + i * 90, x, y); },
  fiddlehead: (k, K) => { k.up = true; k.pitch = 0; k.box = [-125, -110, 90, 120]; k.add('curl', [-125, -110, 90, 120], (B, px) => { const c = mixHex(K.leaf, '#9DB45A', 0.3), P: Pt[] = [[8, 112], [4, 70], [10, 34]]; for (let i = 0; i <= 34; i++) { const u = i / 34, a = 0.5 - u * TAU * 1.75, r = 50 * (1 - u) + 6; P.push([-34 + Math.cos(a) * r + 2, -22 + Math.sin(a) * r]); } for (let i = 4; i < P.length - 2; i++) { const [x, y] = P[i], a = Math.atan2(P[i + 1][1] - P[i - 1][1], P[i + 1][0] - P[i - 1][0]), s = 0.24 * (1 - i / P.length) + 0.05; B.group({ m: rot2(a + 1.9, x, y, s) }, G => petal(G, { w: 0.3, pk: 0.5, tip: 0.4 }, tone(c, -0.05), 0, 1, i % 4, px * s, { veins: 2 })); } B.stroke(P, tone(c, -0.42), 12); B.stroke(P.map(q => [q[0] - 1.2, q[1] - 1.2] as Pt), tone(c, -0.08), 8.4); B.alpha(0.8); B.stroke(P.map(q => [q[0] - 2.4, q[1] - 2.4] as Pt), tone(c, 0.35), 2.8); B.alpha(1); }, 0, 0, 0, 1, 0, 1); }
};
function mapleLeaf(B: Backend, c: string, c2: string, px: number) {
  // five lobes, each a spine with paired teeth; the lower two are short
  const lobes: [number, number][] = [[-2.62, 0.6], [-2.12, 0.95], [-Math.PI / 2, 1.12], [-1.02, 0.95], [-0.52, 0.6]], out: Pt[] = [[4, 30]];
  const at = (a: number, r: number): Pt => [Math.cos(a) * r * 100, Math.sin(a) * r * 100 + 26];
  [...lobes].forEach(([a, l], i) => { if (i) { const [pa, pl] = lobes[i - 1]; out.push(at((a + pa) / 2, 0.34 * Math.min(l, pl) + 0.08)); } for (const [d, r] of [[-0.3, 0.52], [-0.34, 0.66], [-0.17, 0.66], [-0.17, 0.82], [-0.07, 0.8], [0, 1], [0.07, 0.8], [0.17, 0.82], [0.17, 0.66], [0.34, 0.66], [0.3, 0.52]]) out.push(at(a + d, l * r)); });
  out.push([0, 30]); const deep = tone(c, -0.3);
  B.alpha(0.16); B.poly(out.map(p => [p[0] + 3, p[1] + 4] as Pt), '#0A0503'); B.alpha(1);
  B.poly(out, rad(0, 26, 118, [[0, tone(mixHex(c, c2, 0.6), 0.05)], [0.5, c], [1, tone(c, -0.16)]]));
  lobes.forEach(([a, l], i) => { const tip = at(a, l * 0.93), n: Pt = [-Math.sin(a), Math.cos(a)], w = 100 * l * 0.17; // the shaded half of each lobe
    B.alpha(0.2); B.poly([at(a, 0.05), [at(a, l * 0.5)[0] + n[0] * w, at(a, l * 0.5)[1] + n[1] * w], tip], tone(c, i > 1 ? -0.5 : -0.35)); B.alpha(0.22); B.poly([at(a, 0.05), [at(a, l * 0.5)[0] - n[0] * w, at(a, l * 0.5)[1] - n[1] * w], tip], tone(c, 0.6)); B.alpha(1);
    B.stroke([at(a, 0), at(a, l * 0.5), tip], deep, Math.max(0.6 / px, 2)); B.alpha(0.7); B.stroke([at(a, 0.02), at(a - 0.012, l * 0.5), tip], tone(c, 0.5), Math.max(0.35 / px, 0.9)); B.alpha(1);
    if (px > 0.18) for (const u of [0.42, 0.6, 0.75]) for (const s of [-1, 1]) { B.alpha(0.55); B.line(at(a, l * u), at(a + s * 0.2, l * (u + 0.13)), deep, Math.max(0.35 / px, 0.9)); } B.alpha(1); });
  B.stroke([[0, 26], [3, 56], [-3, 88]], tone(c, -0.42), 4); B.stroke([[-1, 26], [2, 56], [-4, 87]], tone(c, 0.2), 1.4);
}

/* ---- colour ---- */
/** two companions of the flower colour: the palette's own, or its neighbours on the colour wheel */
export const accents = (C: Palette): [string, string] => C.acc ?? [turnHue(C.flower, 34), turnHue(C.flower, -48)];
/** which of the palette's colours a flower takes: 0 flower, 1 and 2 companions, 3 near white */
export const slotColor = (C: Palette, slot: number) => (slot === 3 ? mixHex(C.line, '#FFFFFF', 0.6) : slot ? accents(C)[slot - 1] : C.flower);
export const leafColor = (C: Palette) => C.leaf ?? C.stem;
const inks = (C: Palette, slot: number): Inks => { const [a, b] = accents(C), f = slotColor(C, slot); const near = slot === 1 ? C.flower : a; return { f, l: C.line, leaf: leafColor(C), c: '#E3A51F', a: kin(f, near) ? near : turnHue(f, 26), b: slot === 2 ? a : b }; };

/* ---- drawing ---- */
const built = new Map<string, Flower>();
function flower(kind: string, C: Palette, slot: number, v: number): [Flower, string] {
  const K = inks(C, slot), id = [kind, K.f, K.l, K.leaf, K.a, K.b, v].join('|'); let F = built.get(id);
  if (!F) { const k = new Kit(K, v * 1.7 + 1, id); REAL[kind](k, K); let end = 0; for (const p of k.parts) end = Math.max(end, p.d); if (built.size > 200) built.clear(); F = { parts: k.parts, box: k.box, end: end + 260 + 1500, up: k.up, pitch: k.pitch }; built.set(id, F); }
  return [F, id];
}
const parts = (B: Backend, F: Flower, res: number, a: number) => {
  for (const p of F.parts) {
    const t = settle((a - 260 - p.d) / 900), s = (p.mode === 0 ? 0.22 + 0.78 * t : p.mode === 2 ? 0.34 + 0.66 * t : 0.12 + 0.88 * t) * p.s; if (p.mode === 1 && t <= 0) continue;
    const w = p.mode === 0 ? (0.3 + 0.7 * Math.pow(t, 1.5)) * p.s * (p.sy ?? 1) : s, k = p.mode === 0 && !F.up ? 0.35 + 0.65 * t : 1;
    B.sprite(p.key, p.box, rot2(p.a, p.x * k, p.y * k, s, w), res * p.s, p.draw);
  }
};
/** shows a flower at age a (ms since its bud appeared). `lite` skips the petal-by-petal opening. */
export function drawReal(B: Backend, C: Palette, kind: string, slot: number, e: { ph1: number; ph2: number; kr: number }, cx: number, cy: number, R: number, rot: number, a: number, lite = false) {
  const v = Math.floor(((e.ph2 * 7.13) % 1) * 4), [F, id] = flower(kind, C, slot, v), bud = settle(a / 420), r = (R / 100) * 1.12, open = settle((a - 260) / 900);
  if (bud < 0.01) return;
  const ax = e.ph1, sq = Math.cos(F.pitch * (0.25 + 0.75 * h(e.ph2 * 3))), c = Math.cos(ax), s = Math.sin(ax), g = r * bud, turn = F.up ? rot * 0.45 : rot + (e.ph1 - Math.PI) * 0.12;
  const dk = lum(C.bg) < 0.45 ? 1 : 0.5, sh = R * (F.up ? 0.8 : 1.3) * (0.25 + 0.75 * open) * bud; if (!lite) { B.alpha(1); B.glow(cx + R * 0.1, cy + R * 0.16, sh, rad(cx + R * 0.1, cy + R * 0.16, sh, [[0, '#050304', (F.up ? 0.2 : 0.4) * dk], [0.55, '#050304', (F.up ? 0.1 : 0.22) * dk], [1, '#050304', 0]])); }
  B.alpha(1);
  const T: Mat = [c * c + sq * s * s, c * s * (1 - sq), c * s * (1 - sq), s * s + sq * c * c, 0, 0], ct = Math.cos(turn), st = Math.sin(turn);
  const m: Mat = [(T[0] * ct + T[2] * st) * g, (T[1] * ct + T[3] * st) * g, (T[2] * ct - T[0] * st) * g, (T[3] * ct - T[1] * st) * g, cx, cy];
  if (a >= F.end || lite) { const k = lite ? 0.2 + 0.8 * open : 1; B.sprite('F|' + id, F.box, [m[0] * k, m[1] * k, m[2] * k, m[3] * k, cx, cy], r, G => parts(G, F, 1, 1e6)); }
  else B.group({ m }, G => parts(G, F, 1 / Math.max(0.01, bud), a));
}
/** a flat version of a lifelike-only flower for the older finishes: the same petals as plain shapes */
export function drawPlain(B: Backend, C: Palette, kind: string, e: { ph1: number }, cx: number, cy: number, R: number, rot: number, a: number) {
  PLAIN[kind]?.(B, C, cx, cy, R, rot, settle(a / 700), e.ph1);
}
type Plain = (B: Backend, C: Palette, x: number, y: number, R: number, rot: number, s: number, ph: number) => void;
const pl = (B: Backend, x: number, y: number, a: number, L: number, sh: Shape, col: string) => { const c = Math.cos(a), s = Math.sin(a); B.fill(petalOutline(L, sh, 1).map(([px, py]) => [x + px * c - py * s, y + px * s + py * c] as Pt), col); };
const rings = (rows: [number, number, Shape, 'flower' | 'line' | 'stem'][], eye: number, col: 'line' | 'stem' | 'text' = 'line'): Plain => (B, C, x, y, R, rot, s) => { rows.forEach(([n, l, sh, c], j) => { for (let i = 0; i < n; i++) pl(B, x, y, rot + ((i + (j % 2) * 0.5) / n) * TAU, R * l * s, sh, C[c]); }); if (eye) B.circle(x, y, R * eye * s, C[col]); };
const ball2: Plain = (B, C, x, y, R, rot, s) => { for (let i = 0; i < 22; i++) { const u = 1 - (i + 0.5) / 22, a = i * 2.39996 + rot, r = R * 0.74 * Math.sqrt(u) * s; for (let j = 0; j < 4; j++) pl(B, x + Math.cos(a) * r, y + Math.sin(a) * r, a + (j * TAU) / 4, R * 0.28 * s, { w: 0.42 }, i % 3 ? C.flower : C.line); } };
const upright = (rows: [number, number, number, 'flower' | 'line' | 'stem'][], y0 = 0.6): Plain => (B, C, x, y, R, rot, s) => { const t = rot * 0.45, bx = x - Math.sin(t) * R * y0, by = y + Math.cos(t) * R * y0; for (const [a, l, w, c] of rows) pl(B, bx, by, t - Math.PI / 2 + a, R * l * s, { w, tip: 0.5, claw: 0.4 }, C[c]); };
const PLAIN: Record<string, Plain> = {
  peony: rings([[8, 1, { w: 0.42, tip: 0.85, notch: 0.06, ruf: 0.08 }, 'flower'], [8, 0.8, { w: 0.4, tip: 0.85, ruf: 0.08 }, 'line'], [7, 0.62, { w: 0.42, tip: 0.85, ruf: 0.08 }, 'flower'], [6, 0.38, { w: 0.44, tip: 0.85 }, 'line']], 0.1, 'stem'),
  anemone: rings([[6, 1, { w: 0.42, tip: 0.8 }, 'flower'], [5, 0.86, { w: 0.42, tip: 0.8 }, 'flower'], [10, 0.34, { w: 0.08 }, 'stem']], 0.16, 'stem'),
  dahlia: rings([[16, 1, { w: 0.18, tip: 0.2 }, 'flower'], [14, 0.8, { w: 0.18, tip: 0.2 }, 'line'], [12, 0.6, { w: 0.2, tip: 0.2 }, 'flower'], [8, 0.36, { w: 0.24, tip: 0.2 }, 'line']], 0.08, 'stem'),
  gentian: rings([[5, 0.98, { w: 0.4, pk: 0.5, tip: 0.2, claw: 0.3 }, 'flower'], [5, 0.42, { w: 0.2, tip: 0.1 }, 'line']], 0.1, 'stem'),
  buttercup: rings([[5, 0.95, { w: 0.5, tip: 0.85 }, 'flower'], [12, 0.3, { w: 0.08 }, 'line']], 0.12, 'stem'),
  orchid: (B, C, x, y, R, rot, s) => { const t = rot * 0.45; for (const a of [-1.57, 0.62, 2.52]) pl(B, x, y, a + t, R * 0.95 * s, { w: 0.27, pk: 0.5, tip: 0.35 }, C.line); for (const a of [-0.28, 3.42]) pl(B, x, y, a + t, R * 0.98 * s, { w: 0.5, tip: 0.8 }, C.flower); pl(B, x, y, 1.57 + t, R * 0.6 * s, { w: 0.42, pk: 0.68, tip: 0.8, notch: 0.12 }, C.stem); B.circle(x, y, R * 0.1 * s, C.line); },
  wisteria: (B, C, x, y, R, rot, s) => { void rot; for (let i = 0; i < 30; i++) { const u = i / 29, W = R * 0.4 * (1 - u * 0.75), sd = (i % 3) - 1; for (const a of [-2.3, -0.85, 1.55]) pl(B, x + sd * W, y + R * 2.2 * u * s, a, R * (0.3 - 0.16 * u) * s, { w: 0.42, tip: 0.7 }, i % 3 === 1 ? C.line : C.flower); } },
  hydrangea: ball2, thrift: ball2,
  snowdrop: (B, C, x, y, R, rot, s) => { const t = rot * 0.4 + Math.PI / 2; for (const [a, c] of [[-0.6, 'flower'], [0.6, 'flower'], [0, 'line'], [0.12, 'flower']] as const) pl(B, x, y - R * 0.2, t + a, R * 1.05 * s, { w: 0.25, tip: 0.35 }, C[c]); B.circle(x, y - R * 0.2, R * 0.15 * s, C.stem); },
  magnolia: upright([[-1, 1.15, 0.28, 'flower'], [1, 1.15, 0.28, 'flower'], [-0.45, 1.35, 0.3, 'line'], [0.45, 1.35, 0.3, 'line'], [0, 1.4, 0.32, 'flower']]),
  moonflower: rings([[5, 1, { w: 0.72, pk: 0.8, tip: 1, claw: 0.2 }, 'flower'], [5, 0.9, { w: 0.05 }, 'line']], 0.12, 'stem'),
  cactus: rings([[13, 1, { w: 0.17, tip: 0.12 }, 'flower'], [12, 0.78, { w: 0.17, tip: 0.12 }, 'line'], [14, 0.34, { w: 0.06 }, 'stem']], 0.1, 'line'),
  strelitzia: upright([[-0.7, 1.15, 0.13, 'flower'], [-0.3, 1.35, 0.13, 'flower'], [0.15, 1.35, 0.13, 'flower'], [0.7, 1.2, 0.09, 'line'], [1.4, 1.6, 0.12, 'stem']]),
  olive: (B, C, x, y, R, rot, s) => { for (const a of [-2.5, -0.7, -1.6]) pl(B, x, y, a + rot * 0.4, R * s, { w: 0.13 }, C.stem); for (const [dx, dy] of [[-0.24, 0.4], [0.22, 0.36], [0, 0.62]]) B.circle(x + dx * R, y + dy * R, R * 0.19 * s, C.flower); },
  fiddlehead: (B, C, x, y, R, rot, s) => { const P: Pt[] = [[x, y + R]]; for (let i = 0; i <= 30; i++) { const u = i / 30, a = 0.3 + rot * 0.3 - u * TAU * 1.7 * s, r = R * (0.55 * (1 - u) + 0.05); P.push([x - R * 0.3 + Math.cos(a) * r, y - R * 0.2 + Math.sin(a) * r]); } B.stroke(P, C.flower, Math.max(1, R * 0.12)); }
};

/* ---- leaves and stems ---- */
const LW: Record<string, [number, number]> = { lance: [0.2, 0.76], round: [0.3, 0.68], heart: [0.38, 0.46] };
function leafArt(B: Backend, kind: string, bend: number, c: string, lit: 1 | -1, px: number) {
  const L = 100, N = 10, [W, pw] = LW[kind] ?? LW.lance, ax = (u: number): Pt => [L * u, Math.sin(Math.PI * u) * bend * 15], pr = (u: number) => L * W * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, pw))), 0.85) * (1 + 0.03 * Math.sin(u * 40));
  const up: Pt[] = [], dn: Pt[] = [], mid: Pt[] = []; for (let i = 0; i <= N; i++) { const u = i / N, q = ax(u), w = pr(u); mid.push(q); up.push([q[0], q[1] - w]); dn.push([q[0], q[1] + w]); }
  const out = [mid[0], ...up.slice(1, N), mid[N], mid[N], ...dn.slice(1, N).reverse()], pt = (h2: Pt[]) => [mid[0], ...h2.slice(1, N), mid[N], mid[N], ...mid.slice(1, N).reverse()];
  B.alpha(0.16); B.paint(out.map(q => [q[0] + 2, q[1] + 3.5] as Pt), '#050805'); B.alpha(1); B.paint(out, tone(c, -0.12));
  for (const [half, s] of [[up, lit], [dn, -lit]] as [Pt[], number][]) B.paint(pt(half), lin(0, 0, L, 0, s > 0 ? [[0, tone(c, -0.12)], [0.5, tone(c, 0.14)], [1, tone(c, 0.02)]] : [[0, tone(c, -0.4)], [0.55, tone(c, -0.2)], [1, tone(c, -0.1)]]));
  if (L * px > 14) B.clip(out, B => {
    const n = L * px < 26 ? 4 : 7; for (const sg of [-1, 1]) for (let i = 1; i <= n; i++) {
      const u = i / (n + 1.2), q = ax(u), w = pr(Math.min(1, u + 0.13)), e: Pt = [q[0] + L * 0.17 * (1 - u * 0.4), q[1] + sg * w * 1.02], m: Pt = [(q[0] + e[0]) / 2 + 1, (q[1] + e[1]) / 2 - sg * w * 0.1];
      B.alpha(0.13); B.paint([q, m, e, [e[0] - L * 0.09, e[1]], [q[0] - L * 0.05, q[1] + sg * w * 0.3]], tone(c, sg === -lit ? -0.15 : 0.42)); B.alpha(0.5); B.stroke([q, m, e], tone(c, -0.42), Math.max(0.4 / px, 0.9)); B.alpha(0.38); B.stroke([[q[0] + 0.8, q[1]], [m[0] + 1, m[1]], [e[0] + 1, e[1]]], tone(c, 0.45), Math.max(0.3 / px, 0.6));
    }
    B.alpha(1); B.glow(L * 0.42, -lit * L * W * 0.45, L * 0.3, rad(L * 0.42, -lit * L * W * 0.45, L * 0.3, [[0, '#FFFFFF', 0.2], [1, '#FFFFFF', 0]]));
  });
  B.stroke(mid.slice(0, N), tone(c, -0.4), Math.max(0.6 / px, 2.2)); B.alpha(0.8); B.stroke(mid.slice(0, N).map(q => [q[0], q[1] - 0.5] as Pt), tone(c, 0.4), Math.max(0.4 / px, 1)); B.alpha(0.5); B.stroke((lit > 0 ? up : dn).slice(2, N), tone(c, 0.5), Math.max(0.35 / px, 0.7)); B.alpha(1);
}
function fernArt(B: Backend, bend: number, c: string, lit: 1 | -1, px: number, pine: boolean) {
  const ax = (u: number): Pt => [100 * u, Math.sin(Math.PI * u) * bend * 15], sp: Pt[] = []; for (let i = 0; i <= 10; i++) sp.push(ax(i / 10));
  B.stroke(sp.map(q => [q[0] + 1, q[1] + 1.4] as Pt), '#050805', 2); B.stroke(sp, tone(c, -0.35), 2.2);
  const n = pine ? 22 : 13; for (let i = 0; i < n; i++) { const u = (i + 0.7) / (n + 0.4), q = ax(u), l = pine ? 30 * (1 - u * 0.62) : 34 * Math.sin(Math.PI * Math.pow(0.16 + 0.84 * u, 0.62)) + 3; for (const s of [-1, 1]) { const a = s * (pine ? 0.75 : 1.12 - 0.45 * u), t = (s === -lit ? 0.12 : -0.2) + 0.12 * Math.sin(i * 2.1); if (pine) { const e: Pt = [q[0] + Math.cos(a) * l, q[1] + Math.sin(a) * l]; B.line(q, e, tone(c, t - 0.2), 2.1); B.line([q[0] - 0.4, q[1] - 0.5], [e[0] - 0.4, e[1] - 0.5], tone(c, t + 0.22), 0.9); } else B.group({ m: rot2(a, q[0], q[1], l / 100) }, G => { const p = petalOutline(100, { w: 0.17, pk: 0.4, tip: 0.1, claw: 0.7 }, 1); G.alpha(0.2); G.paint(p.map(z => [z[0] + 4, z[1] + 9] as Pt), '#050805'); G.alpha(1); G.paint(p, lin(0, -16, 0, 16, [[0, tone(c, t + 0.16)], [0.5, tone(c, t)], [0.52, tone(c, t - 0.16)], [1, tone(c, t - 0.08)]])); if (px > 0.3) G.stroke([[0, 0], [50, 0], [90, 0]], tone(c, t - 0.3), 4); }); } }
  if (!pine) B.stroke(sp.map(q => [q[0], q[1] - 0.5] as Pt), tone(c, 0.35), 0.8);
}
/** a leaf from its base point: grow 0..1 lengthens it, unfold 0..1 widens it. `side` is the resting angle, so the lit half does not flip while it sways. */
export function drawRealLeaf(B: Backend, C: Palette, kind: string, x: number, y: number, a: number, side: number, L: number, grow: number, unfold: number, bend: number, kr: number) {
  if (L * grow < 0.5) return; const b = clamp(Math.round(bend / 0.3), -2, 2) * 0.3, lit = Math.sin(LIGHT - side) > 0 ? 1 : -1, t = Math.floor(kr * 2.999) - 1, base = leafColor(C), c = kind === 'kelp' ? base : t ? tone(base, t * 0.12) : base, s = (L / 100) * grow, W = (LW[kind]?.[0] ?? 0.42) * 100 + 20;
  B.alpha(1); B.sprite(['L', kind, b, c, lit].join('|'), [-4, -W, 108, W], rot2(a, x, y, s, s * (0.12 + 0.88 * unfold)), L / 100, (G, px) => (kind === 'fern' || kind === 'pine' ? fernArt(G, b, c, lit, px, kind === 'pine') : leafArt(G, kind, b, c, lit, px)));
}
/** a round stem lit from the upper left, ws = its width at each point */
export function realStem(B: Backend, p: Pt[], c: string, ws: number[], lite: boolean) {
  const n = p.length, L: Pt[] = [], R: Pt[] = [], w0 = ws[0], w1 = ws[n - 1], w = (w0 + w1) / 2;
  for (let i = 0; i < n; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, k = ws[i] / 2; L.push([p[i][0] - (dy / d) * k, p[i][1] + (dx / d) * k]); R.push([p[i][0] + (dy / d) * k, p[i][1] - (dx / d) * k]); }
  if (!lite) { B.alpha(0.16); B.stroke(p.map(q => [q[0] + w * 0.4, q[1] + w * 0.6] as Pt), '#050805', w * 1.05); B.alpha(1); }
  B.fill([...L, ...R.reverse()], tone(c, -0.4)); B.circle(p[0][0], p[0][1], w0 / 2, tone(c, -0.4)); B.circle(p[n - 1][0], p[n - 1][1], w1 / 2, tone(c, -0.4));
  const up = (k: number) => p.map(q => [q[0] - w * k, q[1] - w * k * 1.1] as Pt);
  B.stroke(up(0.1), tone(c, -0.08), w * 0.6); if (lite) return; B.stroke(up(0.19), tone(c, 0.24), w * 0.24);
}
