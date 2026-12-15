import { TAU, clamp } from '@/engine/core/rng';
export type Pt = [number, number];
export interface PathSink { moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; quadraticCurveTo(a: number, b: number, x: number, y: number): void; closePath(): void }
/** smooth path through the midpoints of p (hot: runs for every shape of every frame, so no temporary arrays) */
export function trace(c: PathSink, p: Pt[], closed: boolean) {
  const n = p.length; if (n < 2) return;
  if (closed) {
    let a = p[n - 1], b = p[0]; c.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    for (let i = 0; i < n; i++) { a = p[i]; b = p[i + 1 < n ? i + 1 : 0]; c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    c.closePath();
  } else {
    c.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < n - 1; i++) { const a = p[i], b = p[i + 1]; c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    c.lineTo(p[n - 1][0], p[n - 1][1]);
  }
}
export const bezier = (a: Pt, b: Pt, c: Pt, d: Pt, n: number): Pt[] => {
  const P: Pt[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; P.push([u*u*u*a[0] + 3*u*u*t*b[0] + 3*u*t*t*c[0] + t*t*t*d[0], u*u*u*a[1] + 3*u*u*t*b[1] + 3*u*t*t*c[1] + t*t*t*d[1]]); }
  return P;
};
export const pointAt = (P: Pt[], u: number): [Pt, number] => {
  const n = P.length, i = clamp(Math.round(u * (n - 1)), 1, n - 2);
  return [P[i], Math.atan2(P[i + 1][1] - P[i - 1][1], P[i + 1][0] - P[i - 1][0])];
};
export const ellipse = (cx: number, cy: number, rx: number, ry: number, ang: number, n = 22, wob = 0, ph = 0): Pt[] => {
  const P: Pt[] = [], c = Math.cos(ang), s = Math.sin(ang);
  for (let k = 0; k < n; k++) { const th = (k / n) * TAU, r = 1 + wob * Math.sin(3 * th + ph), x = Math.cos(th) * rx * r, y = Math.sin(th) * ry * r; P.push([cx + x * c - y * s, cy + x * s + y * c]); }
  return P;
};
/** teardrop petal from a base point along an angle; `blunt` rounds the tip (<1 pointier) */
export const petal = (bx: number, by: number, ang: number, len: number, wid: number, n = 12, blunt = 0.75): Pt[] => {
  const c = Math.cos(ang), s = Math.sin(ang), A: Pt[] = [], B: Pt[] = [];
  for (let i = 0; i <= n; i++) { const u = i / n, w = wid * Math.sin(Math.PI * Math.pow(u, blunt)), x = u * len; A.push([bx + x * c - w * s, by + x * s + w * c]); B.push([bx + x * c + w * s, by + x * s - w * c]); }
  return [...A, ...B.reverse().slice(1, -1)];
};
/** broad petal with a notched tip (cherry blossom): narrow base, widest near the end, shallow notch between two lobes */
export const notched = (bx: number, by: number, ang: number, len: number, wid: number, n = 12): Pt[] => {
  const c = Math.cos(ang), s = Math.sin(ang), A: Pt[] = [], B: Pt[] = [];
  const at = (x: number, w: number): Pt => [bx + x * c - w * s, by + x * s + w * c];
  for (let i = 1; i <= n; i++) { const u = i / n, w = wid * Math.pow(u, 0.6) * Math.sqrt(Math.max(0, 1 - Math.pow(u, 8))); A.push(at(u * len * 0.97, w)); B.push(at(u * len * 0.97, -w)); }
  return [at(0, 0), ...A, at(len * 0.86, 0), ...B.reverse()];
};
export function rangePts(P: Pt[], a: number, b: number): Pt[] {
  const n = P.length - 1, ia = a * n, ib = b * n;
  const lerp = (t: number): Pt => { const i = Math.min(n - 1, Math.floor(t)), f = t - i; return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]; };
  const pts: Pt[] = [lerp(ia)];
  for (let i = Math.floor(ia) + 1; i < ib; i++) pts.push(P[i]);
  pts.push(lerp(ib));
  return pts;
}
/** closed outline of a tapered ribbon following a polyline */
export function ribbon(P: Pt[], w0: number, w1: number): Pt[] {
  const n = P.length, L: Pt[] = [], R: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), u = n > 1 ? i / (n - 1) : 0, w = (w0 + (w1 - w0) * u) / 2;
    L.push([P[i][0] - Math.sin(ang) * w, P[i][1] + Math.cos(ang) * w]); R.push([P[i][0] + Math.sin(ang) * w, P[i][1] - Math.cos(ang) * w]);
  }
  return [...L, ...R.reverse()];
}
