import { clamp, TAU } from '@/engine/core/rng';
import { ellipse, petal, type Pt } from '@/engine/core/geom';
import { lum, mixHex, tone } from '@/engine/core/color';
import { petalOutline } from '@/engine/draw/real';
import { drawDragonfly, drawHummingbird, drawKoi, drawRealBee, drawRealButterfly, drawRealLadybug, tumble } from '@/engine/draw/visitors';
import type { Perch } from '@/engine/draw/render';
import { lin, rad, type Backend } from '@/engine/draw/backend';
import type { Palette } from '@/engine/config/palettes';
import type { AmbientId, CritterId } from '@/engine/config/settings';

export type CritterKind = 'butterfly' | 'bee' | 'ladybug' | 'fish' | 'dragonfly' | 'moth' | 'hummingbird' | 'koi';
export interface Critter { kind: CritterKind; x: number; y: number; vx: number; vy: number; st: 'fly' | 'sit' | 'wander' | 'leave'; pid: number | null; hx: number; hy: number; t0: number; ph: number; seed: number; ang: number; open: number; ex: number; ey: number; sat: number; /** heading (koi: angle, hummingbird: -1 or 1) */ hd: number }

export function drawButterfly(B: Backend, x: number, y: number, s: number, ang: number, o: number, C: Palette) {
  const ca = Math.cos(ang), sa = Math.sin(ang), T = (px: number, py: number): Pt => [x + (px * ca - py * sa) * s, y + (px * sa + py * ca) * s];
  const wing = (cx: number, cy: number, rx: number, ry: number, a: number, side: number): Pt[] => ellipse(0, 0, rx, ry, a, 20, 0.08).map(([lx, ly]) => T(side * (cx + lx) * (0.12 + 0.88 * o), cy + ly));
  for (const sd of [-1, 1]) {
    B.fill(wing(0.46, 0.28, 0.36, 0.3, 0.5 * sd, sd), C.text);
    B.fill(wing(0.55, -0.32, 0.55, 0.36, -0.55 * sd, sd), C.text);
    if (o > 0.35) B.fill(wing(0.66, -0.4, 0.13, 0.11, 0, sd), C.flower);
  }
  B.fill(ellipse(0, 0, 0.08, 0.48, 0, 14).map(([px, py]) => T(px, py)), C.stem);
  const lw = Math.max(0.8, s * 0.05);
  B.stroke([T(0, -0.42), T(-0.14, -0.72), T(-0.24, -0.86)], C.stem, lw); B.stroke([T(0, -0.42), T(0.14, -0.72), T(0.24, -0.86)], C.stem, lw);
}
export function drawBee(B: Backend, x: number, y: number, s: number, ang: number, o: number, C: Palette) {
  const a = ang * 0.5, ca = Math.cos(a), sa = Math.sin(a), T = (px: number, py: number): Pt => [x + (px * ca - py * sa) * s, y + (px * sa + py * ca) * s];
  const fl = 0.25 + 0.75 * o;
  B.alpha(0.7);
  for (const sd of [-1, 1]) B.fill(ellipse(0, 0, 0.42, 0.16 * fl, sd * (0.5 + 0.5 * o), 14).map(([px, py]) => T(px * 1 + sd * 0.1, py - 0.38)), C.text);
  B.alpha(1);
  B.fill(ellipse(0, 0, 0.55, 0.36, 0, 18).map(([px, py]) => T(px, py)), '#FFC83A');
  for (const k of [-0.12, 0.18]) B.fill(ellipse(k, 0, 0.07, 0.33, 0, 10).map(([px, py]) => T(px, py)), '#1A1A1A');
  B.fill(ellipse(0.56, 0, 0.2, 0.2, 0, 12).map(([px, py]) => T(px, py)), '#1A1A1A');
  B.line(T(-0.55, 0), T(-0.78, 0), '#1A1A1A', Math.max(0.8, s * 0.06));
}
export function drawFish(B: Backend, x: number, y: number, s: number, dir: number, w: number, C: Palette) {
  const T = (px: number, py: number): Pt => [x + px * dir * s, y + py * s], tw = w * 0.22;
  B.fill([T(-0.42, 0), T(-0.95, -0.36 + tw), T(-0.8, tw * 0.4), T(-0.95, 0.36 + tw)], C.flower);
  B.fill(ellipse(0, 0, 0.62, 0.36, 0, 20).map(([px, py]) => T(px, py)), C.flower);
  B.fill(ellipse(0.04, 0.12, 0.42, 0.16, 0.1, 14).map(([px, py]) => T(px, py)), C.line);
  B.line(T(-0.1, -0.3), T(-0.1, 0.3), C.text, Math.max(0.8, s * 0.05));
  const e = T(0.36, -0.08); B.circle(e[0], e[1], Math.max(0.8, s * 0.07), C.bg);
}
export function drawLadybug(B: Backend, x: number, y: number, s: number, ang: number, C: Palette) {
  const ca = Math.cos(ang), sa = Math.sin(ang), T = (px: number, py: number): Pt => [x + (px * ca - py * sa) * s, y + (px * sa + py * ca) * s];
  B.fill(ellipse(0, 0, 0.5, 0.42, 0, 18).map(([px, py]) => T(px, py)), '#E5261F');
  B.line(T(-0.5, 0), T(0.5, 0), '#111111', Math.max(0.8, s * 0.05));
  for (const [px, py] of [[-0.2, -0.18], [-0.2, 0.18], [0.15, -0.2], [0.15, 0.2]]) { const q = T(px, py); B.circle(q[0], q[1], s * 0.08, '#111111'); }
  B.fill(ellipse(0.5, 0, 0.17, 0.2, 0, 10).map(([px, py]) => T(px, py)), '#111111');
  void C;
}
const pickKind = (c: CritterId): CritterKind => (c === 'mixed' ? (['butterfly', 'bee', 'ladybug'] as const)[Math.floor(Math.random() * 3)] : c);

export class Fauna {
  critters: Critter[] = []; private last = 0;
  spawn(style: CritterId, cx: number, cy: number, W: number, H: number, perch: Perch[], now: number) {
    if (this.critters.length >= 6) { const o = this.critters.find(f => f.st !== 'leave'); if (o) this.leave(o, W, H); }
    const taken = new Set(this.critters.filter(f => f.st !== 'leave').map(f => f.pid)); let best: Perch | null = null, bd = 1e9;
    for (const p of perch) { if (taken.has(p.id)) continue; const d = Math.hypot(p.x - cx, p.y - cy); if (d < bd) { bd = d; best = p; } }
    const left = cx < W / 2, pk = pickKind(style);
    this.critters.push({ kind: pk, x: left ? -40 : W + 40, y: cy + (Math.random() - 0.5) * H * 0.4, vx: 0, vy: 0, st: best ? 'fly' : 'wander', pid: best ? best.id : null, hx: cx, hy: cy, t0: now, ph: Math.random() * 6, seed: Math.random() * 100, ang: 0, open: 0.5, ex: 0, ey: 0, sat: 0, hd: left ? (pk === 'koi' ? 0 : 1) : pk === 'koi' ? Math.PI : -1 });
  }
  leave(f: Critter, W: number, H: number) { f.st = 'leave'; f.pid = null; f.ex = f.x < W / 2 ? -80 : W + 80; f.ey = f.y - H * 0.3; }
  clear() { this.critters = []; }
  draw(B: Backend, now: number, S: number, C: Palette, W: number, H: number, perch: Perch[], real = false) {
    const dt = Math.min(48, now - (this.last || now)); this.last = now; const byId = new Map(perch.map(p => [p.id, p])), sz = Math.max(9, S * 0.09) * (real ? 1.5 : 1);
    this.critters = this.critters.filter(f => {
      const t = (now - f.t0) / 1000; let tx = f.x, ty = f.y;
      if (f.st === 'sit' || f.st === 'fly') { const p = byId.get(f.pid as number); if (!p) this.leave(f, W, H); else { tx = p.x + p.R * 0.05; ty = p.y - p.R * 0.55; if (f.kind === 'ladybug' && f.st === 'sit') { const a = now / 1400 + f.seed; tx = p.x + Math.cos(a) * p.R * 0.55; ty = p.y + Math.sin(a) * p.R * 0.4; } } }
      if (f.st === 'wander') { tx = f.hx + Math.sin(t * 1.3 + f.seed) * 70; ty = f.hy + Math.sin(t * 2.1 + f.seed) * 40; if (t > 3.5) this.leave(f, W, H); }
      if (f.st === 'leave') { tx = f.ex; ty = f.ey; }
      if (f.st === 'sit') {
        f.x += (tx - f.x) * 0.35; f.y += (ty - f.y) * 0.35; f.ang *= 0.85; f.ph += dt * 0.004;
        f.open = f.kind === 'hummingbird' ? Math.abs(Math.cos((now / 1000) * 44 + f.seed)) : f.kind === 'dragonfly' ? 0.5 + 0.06 * Math.sin(f.ph) : f.kind === 'bee' ? Math.abs(Math.cos((now / 1000) * 40 + f.seed)) : Math.sin((now / 1000) * 0.9 + f.seed) > 0.75 ? 0.2 + 0.8 * Math.abs(Math.cos((now / 1000) * 9 + f.seed)) : 0.25 + 0.15 * Math.sin(f.ph);
        if (f.kind === 'ladybug') f.ang = (now / 1400 + f.seed) % TAU + Math.PI / 2;
        if (now - (f.sat || (f.sat = now)) > (f.kind === 'ladybug' ? 11000 : 9000)) this.leave(f, W, H);
      } else {
        const bee = f.kind === 'bee', dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy) || 1, swim = f.kind === 'koi' || f.kind === 'fish', top = bee ? 0.62 : f.kind === 'koi' ? 0.14 : f.kind === 'fish' ? 0.28 : f.kind === 'dragonfly' || f.kind === 'hummingbird' ? 0.5 : 0.34, sp = f.st === 'leave' ? top + 0.1 : Math.min(top, 0.06 + d * 0.0016);
        const jx = bee ? Math.cos(t * 19 + f.seed) * 0.2 : Math.cos(t * 4.3 + f.seed) * 0.1, jy = bee ? Math.sin(t * 23 + f.seed) * 0.2 : Math.sin(t * 7 + f.seed) * 0.12, jk = f.kind === 'koi' ? 0.1 : 1;
        f.vx += ((dx / d) * sp + jx * jk - f.vx) * 0.06 * (dt / 16); f.vy += ((dy / d) * sp + jy * jk - f.vy) * 0.06 * (dt / 16);
        f.x += f.vx * dt; f.y += f.vy * dt + (bee || (real && swim) ? 0 : Math.sin(t * 13 + f.seed) * 0.6 * (dt / 16));
        f.ang += (clamp(f.vx * 1.4, -0.5, 0.5) - f.ang) * 0.1; f.open = Math.abs(Math.cos(t * (bee ? 60 : f.kind === 'dragonfly' || f.kind === 'hummingbird' ? 44 : f.kind === 'moth' ? 13 : 17) + f.seed));
        if (f.st === 'fly' && d < 5) { f.st = 'sit'; f.ph = 0; }
        if (f.st === 'leave' && (f.x < -60 || f.x > W + 60 || f.y < -60)) return false;
      }
      if (f.kind === 'koi') { const h = Math.atan2(f.vy, f.vx), turnBy = Math.atan2(Math.sin(h - f.hd), Math.cos(h - f.hd)); if (Math.hypot(f.vx, f.vy) > 0.012 && f.st !== 'sit') f.hd += turnBy * Math.min(1, dt / 260); drawKoi(B, f.x, f.y, sz * 1.5, f.hd, Math.sin(t * (f.st === 'sit' ? 1.6 : 5) + f.seed), C); }
      else if (f.kind === 'dragonfly') drawDragonfly(B, f.x, f.y, sz * 1.1, f.ang, f.open, C); else if (f.kind === 'hummingbird') { if (Math.abs(f.vx) > 0.02 && f.st !== 'sit') f.hd = f.vx < 0 ? -1 : 1; drawHummingbird(B, f.x - (f.st === 'sit' ? f.hd * sz : 0), f.y + (f.st === 'sit' ? Math.sin(t * 2.4) * sz * 0.12 : 0), sz * 1.15, f.hd || 1, f.open, C); }
      else if (f.kind === 'moth') drawRealButterfly(B, f.x, f.y, sz * 0.9, f.ang, f.open, C, true);
      else if (real && f.kind === 'bee') drawRealBee(B, f.x, f.y, sz * 0.85, f.ang, f.open, C); else if (real && f.kind === 'ladybug') drawRealLadybug(B, f.x, f.y, sz * 0.7, f.ang, C); else if (real && f.kind === 'butterfly') drawRealButterfly(B, f.x, f.y, sz, f.ang, f.open, C);
      else if (f.kind === 'bee') drawBee(B, f.x, f.y, sz, f.ang, f.open, C); else if (f.kind === 'fish') drawFish(B, f.x, f.y, sz * 1.1, f.vx < -0.01 ? -1 : 1, Math.sin(t * 14 + f.seed), C); else if (f.kind === 'ladybug') drawLadybug(B, f.x, f.y, sz * 0.7, f.ang, C); else drawButterfly(B, f.x, f.y, sz, f.ang, f.open, C);
      return true;
    });
  }
}

interface Particle { x: number; y: number; vx: number; vy: number; rot: number; vr: number; sz: number; ph: number; a: number; k?: AmbientId }
const CAP: Record<AmbientId, number> = { none: 0, petals: 90, leaves: 60, snow: 170, rain: 150, fireflies: 26, bubbles: 70, embers: 70, confetti: 90, pollen: 60, shafts: 0, seeds: 24, lowmist: 0 };
export class Ambient {
  ps: Particle[] = []; private W = 0; private H = 0; /** fade level of the two weathers that are light, not particles */ private lvl = { shafts: 0, lowmist: 0 };
  update(kind: AmbientId, dt: number, W: number, H: number, perch: Perch[], now: number) {
    const cap = CAP[kind]; this.W = W; this.H = H; for (const k of ['shafts', 'lowmist'] as const) this.lvl[k] = clamp(this.lvl[k] + (kind === k ? dt : -dt) / 900, 0, 1);
    let have = 0; for (const q of this.ps) if (q.k === kind) have++;
    const before = this.ps.length;
    if (kind === 'pollen') { while (have++ < cap) this.ps.push({ x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, rot: 0, vr: 0, sz: 0.7 + Math.random() * Math.random() * 2.6, ph: Math.random() * 100, a: 1 }); }
    else if (kind === 'fireflies') { while (have++ < cap) this.ps.push({ x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, rot: 0, vr: 0, sz: 2 + Math.random() * 2, ph: Math.random() * 100, a: 1 }); }
    else if (cap) {
      const rate = kind === 'seeds' ? dt / 700 : kind === 'bubbles' ? dt / 160 : kind === 'embers' ? dt / 130 : kind === 'confetti' ? dt / 90 : kind === 'rain' ? dt / 6 : kind === 'snow' ? dt / 55 : kind === 'leaves' ? dt / 420 : dt / 380;
      for (let n = rate; n > 0 && have + this.ps.length - before < cap; n--) {
        if (n < 1 && Math.random() > n) break;
        if (kind === 'petals') { if (!perch.length) break; const p = perch[Math.floor(Math.random() * perch.length)]; this.ps.push({ x: p.x + (Math.random() - 0.5) * p.R, y: p.y, vx: (Math.random() - 0.3) * 0.02, vy: 0.02 + Math.random() * 0.03, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 0.004, sz: Math.max(3, p.R * (0.16 + Math.random() * 0.12)), ph: Math.random() * 6, a: 1 }); }
        else if (kind === 'bubbles' || kind === 'embers') this.ps.push({ x: Math.random() * (W + 40) - 20, y: H + 20, vx: 0, vy: -(0.03 + Math.random() * 0.05) * (kind === 'embers' ? 1.6 : 1), rot: 0, vr: 0, sz: kind === 'bubbles' ? 3 + Math.random() * 7 : 1.2 + Math.random() * 2, ph: Math.random() * 6, a: 1 });
        else if (kind === 'seeds') this.ps.push({ x: -20 - Math.random() * 40, y: H * (0.15 + Math.random() * 0.8), vx: 0.03 + Math.random() * 0.03, vy: -0.004 - Math.random() * 0.008, rot: Math.random() * 6, vr: 0, sz: 5 + Math.random() * 7, ph: Math.random() * 6, a: 1 });
        else this.ps.push({ x: Math.random() * (W + 120) - 60, y: -20, vx: kind === 'rain' ? 0.08 : (Math.random() - 0.4) * 0.03, vy: kind === 'rain' ? 0.9 + Math.random() * 0.5 : kind === 'snow' ? 0.04 + Math.random() * 0.06 : 0.05 + Math.random() * 0.05, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 0.004, sz: kind === 'rain' ? 10 + Math.random() * 14 : kind === 'snow' ? 1.2 + Math.random() * 2.2 : 6 + Math.random() * 8, ph: Math.random() * 6, a: 1 });
      }
    }
    for (let i = before; i < this.ps.length; i++) this.ps[i].k = kind;
    this.ps = this.ps.filter(q => {
      const k = q.k ?? kind;
      if (k !== kind) { q.a -= dt / 600; if (q.a <= 0) return false; } // the old weather drifts on and fades
      if (k === 'pollen') { const t = now / 1000 + q.ph, z = q.sz / 3.3; q.x += (0.006 + 0.012 * z + Math.sin(t * 0.35 + q.y * 0.004) * 0.012) * dt; q.y += (Math.cos(t * 0.28 + q.x * 0.003) * 0.011 - 0.003) * dt; q.x = ((q.x + 20 + W + 40) % (W + 40)) - 20; q.y = ((q.y + 20 + H + 40) % (H + 40)) - 20; return true; }
      if (k === 'seeds') { q.x += (q.vx + Math.sin(now / 1900 + q.ph) * 0.012) * dt; q.y += (q.vy + Math.sin(now / 1300 + q.ph * 2) * 0.012) * dt; return q.x < W + 40 && q.y > -40; }
      if (k === 'fireflies') { const t = now / 1000 + q.ph; q.x += (Math.sin(t * 0.7) + Math.sin(t * 1.9) * 0.5) * 0.03 * dt; q.y += (Math.cos(t * 0.5) + Math.cos(t * 1.3) * 0.5) * 0.03 * dt; q.x = ((q.x + 40 + W + 80) % (W + 80)) - 40; q.y = ((q.y + 40 + H + 80) % (H + 80)) - 40; return true; }
      q.x += (q.vx + (k === 'rain' ? 0 : k === 'snow' ? Math.sin(now / 1100 + q.ph) * 0.007 * q.sz : Math.sin(now / 700 + q.ph) * 0.03)) * dt; q.y += q.vy * dt; q.rot += q.vr * dt; if (k === 'petals') q.vy = Math.min(0.09, q.vy + 0.00003 * dt);
      return k === 'bubbles' || k === 'embers' ? q.y > -30 : q.y < H + 24;
    });
  }
  draw(B: Backend, current: AmbientId, C: Palette, now: number, real = false) {
    const night = lum(C.bg) < 0.45, { W, H } = this;
    if (this.lvl.shafts > 0) { for (let i = 0; i < 5; i++) { const a = (night ? 0.09 : 0.2) * this.lvl.shafts * (0.55 + 0.45 * Math.sin((now / 20000) * TAU + i * 1.9)), x = W * (0.02 + 0.2 * i + 0.02 * Math.sin((now / 20000) * TAU + i)), w = W * (0.05 + 0.03 * (i % 3)); for (let j = 0; j < 4; j++) { const q = (j * w) / 9; B.alpha(a * 0.3); B.poly([[x + q, -2], [x + w - q, -2], [x + w * 2.4 + H * 0.34 - q * 2.6, H], [x + H * 0.3 + q * 2.6, H]], lin(0, 0, 0, H, [[0, '#FFF4CC', 1], [0.7, '#FFF4CC', 0.3], [1, '#FFF4CC', 0]])); } } B.alpha(1); }
    if (this.lvl.lowmist > 0) { const c = mixHex(C.bg2 || C.bg, night ? C.text : '#FFFFFF', 0.45); for (let i = 0; i < 9; i++) { const r = Math.max(W, H) * (0.16 + 0.07 * (i % 3)), x = ((((i * 0.137 + now / (90000 + i * 9000)) % 1) + 1) % 1) * (W + r * 2) - r, y = H * (0.86 + 0.1 * Math.sin(i * 2.1)); B.group({ m: [1, 0, 0, 0.36, 0, y * 0.64], alpha: 1 }, G => { G.alpha(0.3 * this.lvl.lowmist); G.glow(x, y, r, rad(x, y, r, [[0, c, 1], [0.5, c, 0.4], [1, c, 0]])); G.alpha(1); }); } B.alpha(1); }
    if (!this.ps.length) return;
    const seen = C.acc?.[0] ?? C.flower;
    for (const q of this.ps) {
      const kind = q.k ?? current;
      if (q.a < 1) B.mul(Math.max(0, q.a));
      if (kind === 'petals' || kind === 'leaves') {
        // turning over as it falls: seen edge-on it is a sliver, and the back is darker
        const leafy = kind === 'leaves', turn = Math.cos(now / 620 + q.ph * 3), k = tumble(now / 620 + q.ph * 3);
        if (!real) B.fill(petal(q.x, q.y, q.rot, q.sz * (leafy ? 2.2 : 2), q.sz * (leafy ? 0.8 : 0.7) * (0.3 + 0.7 * k), 8), leafy ? C.stem : C.flower);
        else { const c0 = leafy ? [C.flower, seen, C.stem][Math.floor(q.ph * 5) % 3] : C.flower, c = turn < 0 ? tone(c0, -0.2) : c0, L = q.sz * 2, cs = Math.cos(q.rot), sn = Math.sin(q.rot); B.group({ m: [cs * L / 100, sn * L / 100, (-sn * k * L) / 100, (cs * k * L) / 100, q.x, q.y] }, G => { const p = petalOutline(100, leafy ? { w: 0.3, pk: 0.45, tip: 0.1, claw: 0.2 } : { w: 0.42, pk: 0.62, tip: 0.85, notch: 0.06 }, 1.3); G.paint(p, lin(0, -30, 100, 30, [[0, tone(c, -0.28)], [0.6, c], [1, tone(c, 0.35)]])); G.alpha(0.4 * Math.min(1, q.a)); G.stroke([[6, 0], [50, 3], [92, 0]], tone(c, -0.4), 2.5); G.alpha(1); }); }
      }
      else if (kind === 'pollen') { const t = now / 1000 + q.ph, p = 0.55 + 0.45 * Math.sin(t * 1.3), c = night ? '#FFEFB0' : mixHex('#FFF6D0', C.text, 0.12), r = q.sz * 3.4; B.alpha((night ? 0.75 : 0.95) * p); B.glow(q.x, q.y, r, rad(q.x, q.y, r, [[0, c, 0.95], [0.22, c, 0.6], [1, c, 0]])); B.alpha(1); }
      else if (kind === 'seeds') { const a = -Math.PI / 2 + Math.sin(now / 1500 + q.ph) * 0.4, c = night ? '#FFFFFF' : mixHex('#FFFFFF', C.text, 0.42), ca = Math.cos(a), sa = Math.sin(a), hx = q.x + ca * q.sz, hy = q.y + sa * q.sz; B.alpha(0.75); B.line([q.x, q.y], [hx, hy], c, 0.8); for (let i = -4; i <= 4; i++) { const b = a + i * 0.27; B.line([hx, hy], [hx + Math.cos(b) * q.sz * 0.75, hy + Math.sin(b) * q.sz * 0.75], c, 0.6); } B.alpha(1); B.circle(q.x, q.y, 1.3, '#7A5A36'); }
      else if (kind === 'snow') { const c = night ? C.text : real ? '#FFFFFF' : C.stem; if (real) { const r = q.sz * 1.5; B.alpha(0.45 + q.sz * 0.15); B.glow(q.x, q.y, r, rad(q.x, q.y, r, [[0, c, 1], [0.45, c, 0.8], [1, c, 0]])); } else { B.alpha(0.45 + Math.min(0.5, q.sz * 0.16)); B.circle(q.x, q.y, q.sz, c); } B.alpha(1); }
      else if (kind === 'rain') { B.alpha(0.4); B.line([q.x, q.y], [q.x - q.sz * 0.1, q.y - q.sz], night ? C.text : C.stem, 1.2); B.alpha(1); }
      else if (kind === 'bubbles') { B.alpha(0.22); B.circle(q.x, q.y, q.sz, night ? C.text : C.flower); B.alpha(0.55); B.circle(q.x - q.sz * 0.3, q.y - q.sz * 0.3, Math.max(0.6, q.sz * 0.22), C.text); B.alpha(1); }
      else if (kind === 'embers') { const p = 0.5 + 0.5 * Math.sin(now / 140 + q.ph * 5); B.alpha(0.12 * p); B.circle(q.x, q.y, q.sz * 4, C.flower); B.alpha(0.4 + 0.6 * p); B.circle(q.x, q.y, q.sz, C.flower); B.alpha(1); }
      else if (kind === 'confetti') { const c = Math.cos(q.rot), sn = Math.sin(q.rot), w = q.sz, h = q.sz * 0.5 * (0.4 + 0.6 * Math.abs(Math.sin(now / 300 + q.ph))); B.fill([[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [q.x + x * c - y * sn, q.y + x * sn + y * c] as Pt), [C.flower, C.stem, C.line, C.text][Math.floor(q.ph) % 4]); }
      else if (kind === 'fireflies') { const p = 0.5 + 0.5 * Math.sin(now / 500 + q.ph * 3), col = night ? '#F4FF8A' : C.flower; B.alpha(0.07 * p); B.circle(q.x, q.y, q.sz * 5, col); B.alpha(0.16 * p); B.circle(q.x, q.y, q.sz * 2.6, col); B.alpha(0.5 + 0.5 * p); B.circle(q.x, q.y, q.sz * 0.7, col); B.alpha(1); }
      if (q.a < 1) B.mul(1);
    }
  }
}
