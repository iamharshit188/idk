import { TAU, clamp } from '@/engine/core/rng';
import { ellipse, type Pt } from '@/engine/core/geom';
import { lum, mixHex, tone } from '@/engine/core/color';
import { lin, rad, type Backend } from '@/engine/draw/backend';
import type { Palette } from '@/engine/config/palettes';

/** Shaded visitors: gradients, wing veins and soft shadows. x, y = centre, s = about half the body length, o = wing opening 0..1 */
const at = (x: number, y: number, a: number, s: number, sx = 1): number[] => { const c = Math.cos(a), n = Math.sin(a); return [c * s * sx, n * s * sx, -n * s, c * s, x, y]; };
const shadow = (B: Backend, x: number, y: number, r: number, a = 0.2) => { B.alpha(1); B.glow(x, y, r, rad(x, y, r, [[0, '#050304', a], [1, '#050304', 0]])); };
const FORE: Pt[] = [[0.04, -0.12], [0.3, -0.62], [0.78, -0.98], [1.16, -0.98], [1.2, -0.74], [1.02, -0.36], [0.72, -0.06], [0.3, 0.04]], HIND: Pt[] = [[0.04, 0], [0.42, -0.04], [0.8, 0.08], [0.94, 0.36], [0.82, 0.68], [0.58, 0.88], [0.34, 0.76], [0.14, 0.36]];
function wing(B: Backend, p: Pt[], c: string, edge: string, tips: [number, number][], spots: string) {
  B.paint(p, edge); const cx = p.reduce((a, q) => a + q[0], 0) / p.length, cy = p.reduce((a, q) => a + q[1], 0) / p.length, inn = p.map(q => [cx + (q[0] - cx) * 0.86 - 0.015, cy + (q[1] - cy) * 0.86] as Pt);
  B.paint(inn, rad(0.05, 0, 1.35, [[0, tone(c, -0.3)], [0.4, c], [0.8, tone(c, 0.28)], [1, tone(c, 0.05)]]));
  B.alpha(0.6); for (const [x, y] of tips) B.stroke([[0.05, -0.02], [x * 0.55, y * 0.45], [x, y]], edge, 0.024); B.alpha(0.9); for (const [x, y] of tips) B.circle(x * 1.05, y * 1.05, 0.034, spots); B.alpha(1);
}
export function drawRealButterfly(B: Backend, x: number, y: number, s: number, ang: number, o: number, C: Palette, moth = false) {
  const dark = lum(C.bg) < 0.45, c = moth ? mixHex(C.line, '#C9B48A', 0.45) : C.acc?.[0] && Math.abs(lum(C.acc[0]) - lum(C.bg)) > 0.2 ? C.acc[0] : C.flower, edge = moth ? tone('#6B5638', -0.1) : '#1E1512', w = 0.16 + 0.84 * o; shadow(B, x + s * 0.25, y + s * 0.55, s * 1.1, dark ? 0.3 : 0.16);
  for (const sd of [-1, 1]) B.group({ m: at(x, y, ang, s * 1.02, sd * w * (sd > 0 ? 1 : 0.94)) }, G => {
    wing(G, HIND, tone(c, moth ? -0.05 : -0.08), edge, [[0.76, 0.22], [0.74, 0.5], [0.54, 0.72]], tone(c, 0.7)); wing(G, FORE, c, edge, [[1.04, -0.86], [1.06, -0.64], [0.92, -0.36], [0.66, -0.12]], '#FFFFFF');
    if (moth) for (const [ex, ey] of [[0.68, -0.52], [0.55, 0.38]]) { G.circle(ex, ey, 0.12, edge); G.glow(ex, ey, 0.09, rad(ex - 0.02, ey - 0.03, 0.1, [[0, '#F7EBC8'], [1, '#A9843E']])); G.circle(ex, ey, 0.04, '#17110A'); }
    G.alpha(0.3 * (1 - o)); G.paint(FORE, '#000000'); G.paint(HIND, '#000000'); G.alpha(1);
  });
  B.group({ m: at(x, y, ang, s) }, G => {
    const b = moth ? '#8A7350' : '#2A1E18'; for (const sd of [-1, 1]) { G.stroke([[0, -0.42], [sd * 0.12, -0.7], [sd * 0.28, -0.9]], b, moth ? 0.07 : 0.03); if (!moth) G.circle(sd * 0.28, -0.9, 0.035, b); }
    G.paint(ellipse(0, 0.12, 0.08, 0.42, 0, 14), lin(-0.08, 0, 0.08, 0, [[0, tone(b, 0.35)], [0.5, b], [1, tone(b, -0.5)]])); G.glow(0, -0.2, 0.13, rad(-0.04, -0.26, 0.2, [[0, tone(b, 0.4)], [1, tone(b, -0.3)]])); G.circle(0, -0.4, 0.085, b);
  });
}
export function drawRealBee(B: Backend, x: number, y: number, s: number, ang: number, o: number, C: Palette) {
  shadow(B, x + s * 0.2, y + s * 0.5, s * 0.75, lum(C.bg) < 0.45 ? 0.3 : 0.16); const wings = (G: Backend) => { for (const [a, l, w] of [[-2.05, 0.82, 0.24], [-1.55, 0.62, 0.2]]) { const t = a + (o - 0.5) * 0.5, p = ellipse(Math.cos(t) * l * 0.55 - 0.02, -0.26 + Math.sin(t) * l * 0.5, l * 0.52, w, t, 16); G.alpha(0.5); G.paint(p, lin(0, -1, 0, 0, [[0, '#FFFFFF'], [1, '#B9C9D6']])); G.alpha(0.5); G.stroke([[0, -0.26], [Math.cos(t) * l * 0.6, -0.26 + Math.sin(t) * l * 0.55], [Math.cos(t) * l, -0.26 + Math.sin(t) * l * 0.95]], '#5C6670', 0.022); G.alpha(1); } };
  B.group({ m: at(x, y, ang * 0.5, s) }, G => {
    for (const lx of [0.02, 0.2, 0.36]) G.stroke([[lx, 0.24], [lx - 0.06, 0.4], [lx - 0.1, 0.5]], '#1B1410', 0.04);
    const ab = ellipse(-0.3, 0.06, 0.46, 0.29, 0.16, 20); G.paint(ab, rad(-0.38, -0.08, 0.62, [[0, '#FFE08A'], [0.45, '#EFA91F'], [1, '#8A4E0C']])); G.clip(ab, K => { for (const k of [-0.62, -0.4, -0.16]) K.stroke([[k, -0.3], [k - 0.05, 0.06], [k + 0.02, 0.42]], '#20150F', 0.11); });
    G.glow(0.2, -0.02, 0.29, rad(0.12, -0.12, 0.4, [[0, '#F0BE55'], [0.6, '#A8701E'], [1, '#4B2E10']]));
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; G.alpha(0.7); G.line([0.2 + Math.cos(a) * 0.2, -0.02 + Math.sin(a) * 0.2], [0.2 + Math.cos(a + 0.16) * (0.31 + 0.03 * (i % 3)), -0.02 + Math.sin(a + 0.16) * (0.31 + 0.03 * (i % 3))], i % 2 ? '#D99A34' : '#F3CB70', 0.03); }
    G.alpha(1); G.glow(0.5, 0.05, 0.18, rad(0.45, -0.02, 0.24, [[0, '#4A3A2C'], [1, '#120C09']])); G.circle(0.56, 0.01, 0.055, '#000000'); G.circle(0.545, -0.01, 0.018, '#FFFFFF'); for (const dy of [0, 0.09]) G.stroke([[0.58, -0.08 + dy], [0.7, -0.2 + dy], [0.8, -0.16 + dy]], '#1B1410', 0.028); wings(G);
  });
}
export function drawRealLadybug(B: Backend, x: number, y: number, s: number, ang: number, C: Palette) {
  shadow(B, x + s * 0.12, y + s * 0.18, s * 0.72, lum(C.bg) < 0.45 ? 0.45 : 0.3);
  B.group({ m: at(x, y, ang, s) }, G => {
    for (const lx of [-0.22, 0.04, 0.28]) for (const sd of [-1, 1]) G.stroke([[lx, sd * 0.3], [lx + 0.05, sd * 0.5], [lx - 0.02, sd * 0.58]], '#120C0A', 0.05);
    G.glow(0.48, 0, 0.2, rad(0.44, -0.06, 0.26, [[0, '#4A3C36'], [1, '#0E0908']])); for (const sd of [-1, 1]) { G.circle(0.55, sd * 0.11, 0.04, '#F4EBDD'); G.stroke([[0.62, sd * 0.06], [0.74, sd * 0.14], [0.8, sd * 0.13]], '#120C0A', 0.03); }
    const p = ellipse(0, 0, 0.5, 0.43, 0, 22); G.paint(p, rad(-0.1, -0.16, 0.72, [[0, '#FF7A5C'], [0.35, '#DC2A1C'], [1, '#6E0A0A']])); G.line([-0.5, 0], [0.48, 0], '#2A0606', 0.035); for (const [a, b, r] of [[-0.22, -0.2, 0.085], [-0.22, 0.2, 0.085], [0.12, -0.23, 0.075], [0.12, 0.23, 0.075], [0.34, 0, 0.09], [-0.4, -0.07, 0.05]]) G.circle(a, b, r, '#160807'); G.glow(-0.08, -0.2, 0.15, rad(-0.08, -0.2, 0.15, [[0, '#FFFFFF', 0.75], [1, '#FFFFFF', 0]]));
  });
}
export function drawDragonfly(B: Backend, x: number, y: number, s: number, ang: number, o: number, C: Palette) {
  shadow(B, x + s * 0.25, y + s * 0.6, s * 0.9, 0.16); const c = C.acc?.[1] ?? C.flower;
  B.group({ m: at(x, y, ang + 0.35, s * 1.15) }, G => {
    for (const sd of [-1, 1]) for (const [a, l, yb] of [[-0.16, 1.22, -0.22], [0.2, 1.1, -0.08]]) { const t = a - (o - 0.5) * 0.34, p: Pt[] = []; for (let i = 0; i <= 10; i++) { const u = i / 10; p.push([sd * (0.05 + Math.cos(t) * l * u), yb + Math.sin(t) * l * u - 0.12 * Math.sin(Math.PI * Math.pow(u, 0.7))]); } for (let i = 10; i >= 0; i--) { const u = i / 10; p.push([sd * (0.05 + Math.cos(t) * l * u), yb + Math.sin(t) * l * u + 0.09 * Math.sin(Math.PI * Math.pow(u, 0.6))]); } G.alpha(0.42); G.paint(p, lin(0, 0, sd * l, 0, [[0, tone(c, 0.3)], [0.4, '#EAF6FA'], [1, '#FFFFFF']])); G.alpha(0.6); G.stroke(p.slice(0, 11), '#3A4A50', 0.016); for (const v of [0.35, 0.6]) G.line([sd * 0.08, yb], [sd * (Math.cos(t) * l * 0.92), yb + Math.sin(t) * l * 0.92 + (v - 0.5) * 0.12], '#5A6A70', 0.009); G.alpha(0.9); G.circle(sd * Math.cos(t) * l * 0.88, yb + Math.sin(t) * l * 0.88 - 0.035, 0.026, '#2A2420'); G.alpha(1); }
    for (let i = 8; i >= 0; i--) { const yy = 0.1 + i * 0.125, r = 0.062 - i * 0.003; G.glow(Math.sin(i * 0.25) * 0.03, yy, r * 1.25, rad(-0.03, yy - 0.03, r * 2, [[0, tone(c, 0.6)], [0.4, c], [1, tone(c, -0.65)]])); if (i % 2) G.line([-0.05, yy + 0.05], [0.05, yy + 0.05], tone(c, -0.75), 0.02); }
    G.paint(ellipse(0, -0.13, 0.125, 0.22, 0, 16), rad(-0.05, -0.22, 0.32, [[0, tone(c, 0.55)], [0.45, tone(c, -0.1)], [1, tone(c, -0.7)]])); for (const sd of [-1, 1]) G.glow(sd * 0.075, -0.4, 0.095, rad(sd * 0.05, -0.44, 0.13, [[0, '#BFF0D2'], [0.35, '#3E8A6C'], [1, '#0C2A24']]));
  });
}
export function drawHummingbird(B: Backend, x: number, y: number, s: number, dir: number, o: number, C: Palette) {
  shadow(B, x + s * 0.2, y + s * 0.9, s * 1.1, 0.16); const c = '#1F8F6A', t = C.flower;
  B.group({ m: [dir * s * 1.25, 0, 0, s * 1.25, x, y] }, G => {
    const w = (a: number, al: number) => { const p: Pt[] = []; for (let i = 0; i <= 9; i++) { const u = i / 9; p.push([-0.05 + Math.cos(a) * 1.15 * u - 0.1 * Math.sin(Math.PI * u), -0.15 + Math.sin(a) * 1.15 * u - 0.06 * Math.sin(Math.PI * u)]); } for (let i = 8; i > 0; i--) { const u = i / 9; p.push([-0.05 + Math.cos(a - 0.05) * 1.1 * u + 0.12 * Math.sin(Math.PI * u) + 0.03 * (i % 2), -0.1 + Math.sin(a) * 1.02 * u + 0.17 * Math.sin(Math.PI * u)]); } G.alpha(al); G.paint(p, lin(0, 0, Math.cos(a), Math.sin(a), [[0, '#2A5E52'], [0.5, '#6E8F8A'], [1, '#C3D2D0']])); G.alpha(1); };
    w(-2.0 + o * 1.5, 0.45); for (let i = 0; i < 4; i++) G.paint([[-0.42, 0.3], [-0.62 - i * 0.05, 0.62 + i * 0.05], [-0.72 + i * 0.09, 0.84], [-0.5 + i * 0.05, 0.66], [-0.34, 0.36]], lin(-0.4, 0.3, -0.7, 0.8, [[0, '#23705A'], [1, '#10231F']]));
    const body: Pt[] = [[0.5, -0.5], [0.34, -0.62], [0.16, -0.52], [0.02, -0.28], [-0.24, 0], [-0.46, 0.36], [-0.24, 0.36], [0.12, 0.2], [0.36, -0.06], [0.42, -0.3]]; G.paint(body, lin(-0.2, -0.3, 0.3, 0.2, [[0, tone(c, 0.3)], [0.45, c], [0.6, '#C9D6C2'], [1, '#8C9A88']])); G.clip(body, K => { K.glow(0.42, -0.28, 0.24, rad(0.38, -0.32, 0.26, [[0, tone(t, 0.3)], [0.5, t], [1, t, 0]])); for (let i = 0; i < 22; i++) { K.alpha(0.3); K.stroke([[0.3 - i * 0.035, -0.5 + i * 0.036], [0.27 - i * 0.035, -0.46 + i * 0.036], [0.31 - i * 0.035, -0.42 + i * 0.036]], '#D9FFE9', 0.018); } K.alpha(1); });
    G.poly([[0.47, -0.52], [1.08, -0.56], [0.48, -0.46]], '#1C1613'); G.circle(0.37, -0.5, 0.045, '#0A0807'); G.circle(0.355, -0.515, 0.015, '#FFFFFF'); w(-1.7 + o * 1.7, 0.62);
  });
}
/** a carp seen from above: heading `ang`, tail beat `w` -1..1 */
export function drawKoi(B: Backend, x: number, y: number, s: number, ang: number, w: number, C: Palette) {
  const spine = (u: number): Pt => [1.15 - 2.5 * u, Math.sin(u * 4.2 - w * 1.4) * 0.24 * u * u], prof = (u: number) => 0.33 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + u * 0.9)), 0.75) * (1 - 0.35 * u) + 0.05 * u, a: Pt[] = [], b: Pt[] = [];
  for (let i = 0; i <= 14; i++) { const u = (i / 14) * 0.86, p = spine(u), k = prof(u); a.push([p[0], p[1] - k]); b.push([p[0], p[1] + k]); } const body = [...a, ...b.reverse()], e = spine(1.0), red = C.acc?.[1] ?? '#E8743B';
  B.alpha(0.24); B.group({ m: at(x + s * 0.2, y + s * 0.5, ang, s), alpha: 0.24 }, G => G.paint(body, '#01100F')); B.alpha(1);
  B.group({ m: at(x, y, ang, s) }, G => {
    const fin = (p: Pt[]) => { G.alpha(0.72); G.paint(p, lin(p[0][0], p[0][1], p[2][0], p[2][1], [[0, '#FFF6EA'], [1, '#FFE3CC', 0.35]])); G.alpha(1); };
    fin([spine(0.74), [e[0] - 0.02, e[1] - 0.12], [e[0] - 0.05, e[1] - 0.34], [e[0] - 0.36, e[1] - 0.38], [e[0] - 0.12, e[1]], [e[0] - 0.36, e[1] + 0.36], [e[0] - 0.05, e[1] + 0.3], [e[0] - 0.02, e[1] + 0.12], spine(0.74)]); for (const sd of [-1, 1]) fin([[0.55, sd * 0.24], [0.42, sd * (0.62 + 0.06 * w)], [0.08, sd * (0.7 + 0.08 * w)], [0.22, sd * 0.34]]);
    G.paint(body, lin(0, -0.36, 0, 0.36, [[0, '#D8CFC2'], [0.35, '#FFFBF3'], [0.7, '#F3EADD'], [1, '#A99C8C']]));
    G.clip(body, K => { for (const [u, r, q] of [[0.1, 0.24, 1], [0.38, 0.34, -1], [0.66, 0.22, 1]] as const) { const p = spine(u); K.paint(ellipse(p[0], p[1] + q * 0.05, r * 1.25, r, 0.3 * q, 14, 0.12), rad(p[0], p[1] - 0.1, r * 1.8, [[0, tone(red, 0.2)], [0.6, red], [1, tone(red, -0.3)]])); } K.alpha(0.13); for (let i = 0; i < 9; i++) for (let j = -2; j <= 2; j++) { const p = spine(0.24 + i * 0.065); K.stroke([[p[0], p[1] + j * 0.12 - 0.06], [p[0] - 0.05, p[1] + j * 0.12], [p[0], p[1] + j * 0.12 + 0.06]], '#5A3B28', 0.016); } K.alpha(1); });
    G.alpha(0.5); G.stroke([0.2, 0.34, 0.48, 0.62].map(u => { const p = spine(u); return [p[0], p[1] - 0.05] as Pt; }), '#FFFFFF', 0.05); G.alpha(1); for (const sd of [-1, 1]) G.circle(0.98, sd * 0.17, 0.04, '#1A120E');
  });
}
export const tumble = (t: number) => clamp(Math.abs(Math.cos(t)), 0.12, 1);
