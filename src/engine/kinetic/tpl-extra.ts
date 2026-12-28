import type { Pt } from '@/engine/core/geom';
import { mixHex } from '@/engine/core/color';
import { TAU } from '@/engine/core/rng';
import { drawWord, fit, inkOn, pick, withWord, wordEm, type KF, type KTemplate } from '@/engine/kinetic/kit';
import { clamp01, ease, kick, noise, rnd, spring, stag, tw } from '@/engine/kinetic/anim';
import { arc, fringe, ground, slices, tag, withFont } from '@/engine/kinetic/fx';

const pad2 = (n: number) => String(Math.max(0, n)).padStart(2, '0');
/** a rounded rectangle as a polygon */
function rr(x: number, y: number, w: number, h: number, r: number, steps = 6): Pt[] {
  const p: Pt[] = [], R = Math.min(r, w / 2, h / 2), c = [[x + w - R, y + R, -0.5], [x + w - R, y + h - R, 0], [x + R, y + h - R, 0.5], [x + R, y + R, 1]];
  for (const [cx, cy, q] of c) for (let i = 0; i <= steps; i++) { const a = (q + i / steps / 2) * Math.PI; p.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R]); }
  p.push(p[0]); return p;
}
/** width of a space at this size */
const spaceW = (f: KF, size: number) => f.fonts.width(f.font, ' ') * size;

/* --------------------------------------------------------------- Caption */
const caption: KTemplate = {
  id: 'caption', cue: 1, label: 'Caption', desc: 'Social-style subtitles: three words at a time, the current word pops in a coloured pill', group: 'Title', hidden: true, font: 'heavy', palette: 7, bpm: 108, pattern: 'afrobeat', caps: true,
  cam: { punch: 0.012, hand: 0.35 }, look: { grain: 0.4, vig: 0.7 },
  draw(f) {
    const { B, W, H, S, beat, step, frac, pal, e } = f, n = f.words.length, idx = step % n, line = Math.floor(idx / 3), k = idx % 3, lw = f.words.slice(line * 3, line * 3 + 3);
    ground(f, pal.bg); B.vgradient(W, H, pal.bg2, pal.bg);
    for (let i = 0; i < 3; i++) { B.alpha(0.22); B.circle(W * (0.18 + 0.32 * i + 0.05 * Math.sin(beat * 0.31 + i * 2)), H * (0.28 + 0.1 * Math.cos(beat * 0.23 + i)), S * (0.3 + 0.05 * i), i % 2 ? pal.b : pal.line); } B.alpha(1);
    const size = fit(wordEm(f, lw.join(' ')), W * 0.76, H * 0.09), sp = spaceW(f, size), widths = lw.map(x => wordEm(f, x) * size), total = widths.reduce((a, b) => a + b, 0) + sp * (lw.length - 1), y = H * 0.7, enter = k === 0 ? tw(frac, 0, 0.6) : 1;
    let x = W / 2 - total / 2;
    lw.forEach((wd, j) => {
      const cx = x + widths[j] / 2; x += widths[j] + sp; const on = j === k, past = j < k, pop = on ? 1 + 0.2 * (1 - spring(tw(frac, 0, 0.55), 2, 6)) * e : 1, rise = (1 - ease.out(stag(j, lw.length, enter, 0.5))) * S * 0.08;
      if (on) { const pw = widths[j] + size * 0.55, ph = size * 1.12, sc = pop; B.fill(rr(cx - (pw * sc) / 2, y + rise - (ph * sc) / 2 - size * 0.02, pw * sc, ph * sc, ph * 0.28), pal.a); }
      drawWord(f, wd, cx, y + rise, size * pop, { fill: on ? inkOn(f, pal.a) : pal.fg, alpha: (past ? 0.95 : on ? 1 : 0.4) * (k === 0 ? 0.25 + 0.75 * enter : 1) });
    });
    tag(f, `${pad2(idx + 1)} / ${pad2(n)}`, W * 0.07, H * 0.05, S * 0.022, pal.fg, 0.6);
    B.alpha(0.5); B.rect(W * 0.07, H * 0.935, (W * 0.86 * (idx + frac)) / n, S * 0.005, pal.a); B.alpha(1);
  }
};

/* ------------------------------------------------------------------- Pop */
const pop: KTemplate = {
  id: 'pop', cue: 1, label: 'Pop', desc: 'Bouncy letters hop in one by one with squash and stretch, confetti on the beat', group: 'Title', hidden: true, font: 'heavy', palette: 6, bpm: 140, pattern: 'jersey', caps: true,
  cam: { punch: 0.025, hand: 0.4 }, look: { grain: 0.35, vig: 0.4 },
  draw(f) {
    const { B, W, H, S, step, frac, pal } = f, w = pick(f, step), size = fit(wordEm(f, w), W * 0.84, H * 0.34), cy = H * 0.5, n = [...w].length, cols = [pal.a, pal.b, pal.fg, pal.a];
    ground(f, pal.bg); const band = cols[step % 4]; B.rect(-2, cy - size * 0.62, W + 4, size * 1.24, mixHex(pal.bg, band, 0.16));
    // confetti: ballistic dots thrown at the start of every beat
    for (let i = 0; i < 36; i++) { const a = -Math.PI / 2 + (rnd(step, i) - 0.5) * 2.2, v = S * (0.5 + rnd(step, i, 1) * 0.9), t = frac * 0.9, x = W / 2 + Math.cos(a) * v * t, y = cy + Math.sin(a) * v * t + S * 1.4 * t * t, r = S * (0.008 + 0.012 * rnd(step, i, 2)); B.alpha(1 - clamp01((frac - 0.5) * 2)); B.circle(x, y, r, cols[i % 4]); } B.alpha(1);
    const g = withFont(f, f.font);
    drawWord(g, w, W / 2, cy, size, { fill: pal.fg, per: (i, nn) => {
      const p = stag(i, nn, tw(frac, 0, 0.85), 0.9), hop = Math.sin(Math.PI * clamp01(p * 1.15)), land = Math.sin(clamp01((p - 0.7) / 0.3) * Math.PI), sy = 1 + 0.28 * hop - 0.22 * land, sx = 1 / Math.sqrt(sy);
      B.alpha(0.18 * (1 - hop * 0.6)); B.circle(W / 2 + (i - (nn - 1) / 2) * size * 0.58, cy + size * 0.52, size * 0.2 * (1 - hop * 0.4), '#000000'); B.alpha(1);
      return { dy: -hop * size * 0.5 * (1 - ease.in(clamp01(p))) , sx, sy, rot: (i % 2 ? 1 : -1) * 0.12 * hop, fill: i % 2 ? pal.a : pal.fg };
    } });
    tag(f, `${pad2((step % f.words.length) + 1)}`, W * 0.07, H * 0.05, S * 0.026, pal.fg, 0.7)
  }
};

/* ------------------------------------------------------------------ Neon */
const neon: KTemplate = {
  id: 'neon', cue: 2, label: 'Neon', desc: 'A glass-tube sign: letters light up in turn, the tubes flicker and hum', group: 'Glow', font: 'script', palette: 8, bpm: 128, pattern: 'electro', caps: false,
  cam: { punch: 0.012, hand: 0.5 }, look: { grain: 0.5, vig: 1.0 },
  draw(f) {
    const { B, W, H, S, frac, beat, pal, e } = f, w = pick(f, Math.floor(beat / 2)), lb = beat - Math.floor(beat / 2) * 2, size = fit(wordEm(f, w), W * 0.72, H * 0.2), cy = H * 0.5, tick = Math.floor(f.t * 16);
    ground(f, pal.bg); B.vgradient(W, H, pal.bg2, pal.bg);
    for (let i = 0; i < 9; i++) { B.alpha(0.1); B.rect(0, (H / 9) * i, W, 1.2, pal.line); } B.alpha(1);
    const tube = pal.a, alt = pal.b, n = [...w].length, flick = (i: number) => (rnd(tick, i, 3) < 0.05 ? 0.35 : 1) * (1 - 0.12 * Math.abs(Math.sin(f.t * 55)));
    const draw = (col: string, mul: number, alpha: number, off = 0) => drawWord(f, w, W / 2, cy + off, size, { stroke: col, sw: S * 0.012 * mul, alpha, per: (i, nn) => { const on = stag(i, nn, tw(lb, 0, 1.2), 0.9); return { alpha: (on > 0.98 ? 1 : 0.25 * on) * flick(i) }; } });
    draw(tube, 5.5, 0.1); draw(tube, 3.4, 0.2); draw(tube, 1.9, 0.5); draw('#FFFFFF', 0.55, 0.95);
    // the second line of the sign: a thin outline echoing the word
    drawWord(f, w, W / 2, cy + size * 0.95, size * 0.5, { stroke: alt, sw: S * 0.004, alpha: 0.7 * flick(7) * (0.4 + 0.6 * kick(frac, 3)) });
    const bw = W * 0.9, bh = H * 0.62, x0 = (W - bw) / 2, y0 = cy - bh * 0.5 - H * 0.01; B.alpha(0.5 * flick(11)); B.stroke(rr(x0, y0, bw, bh, S * 0.07), alt, S * 0.006 * (1 + 0.25 * kick(frac, 8) * e)); B.alpha(1);
    tag(f, 'OPEN 24H', W / 2 - S * 0.09, H * 0.93, S * 0.026, tube, 0.6 * flick(1));
   
  }
};

/* --------------------------------------------------------------- Extrude */
const extrude: KTemplate = {
  id: 'extrude', cue: 2, label: 'Extrude', desc: 'Chunky 3D blocks: layered depth that swings with the beat and flips between words', group: 'Title', font: 'heavy', palette: 11, bpm: 138, pattern: 'trance', caps: true,
  cam: { punch: 0.03, roll: 0.03, hand: 0.5 }, look: { grain: 0.45, vig: 0.8 },
  draw(f) {
    const { B, W, H, S, beat, frac, pal, e } = f, bi = Math.floor(beat / 2), lb = beat - bi * 2, w = pick(f, bi), size = fit(wordEm(f, w), W * 0.8, H * 0.36), cx = W / 2, cy = H / 2;
    ground(f, pal.bg); B.gradient(W, H, pal.bg2, pal.bg);
    for (let i = 0; i < 6; i++) { const a = ((beat * 0.02 + i / 6) % 1) * TAU; B.alpha(0.18); B.line([cx, cy], [cx + Math.cos(a) * S * 1.4, cy + Math.sin(a) * S * 1.4], pal.line, S * 0.01); } B.alpha(1);
    const flip = ease.io(tw(lb, 0, 0.45)), yaw = (1 - flip) * Math.PI * 0.5, sx = Math.max(0.04, Math.cos(yaw)), swing = Math.sin(beat * Math.PI * 0.5) * 0.9 + 0.3, depth = S * (0.045 + 0.02 * kick(frac, 5) * e), ang = -0.6 + swing * 0.5, dx = Math.cos(ang) * depth, dy = Math.sin(ang) * depth * -0.8;
    const N = 16;
    for (let j = N; j >= 1; j--) drawWord(f, w, cx + (dx * j) / N, cy + (dy * j) / N, size, { sx, rot: swing * 0.05, fill: mixHex(pal.a, pal.bg, 0.25 + 0.6 * (j / N)) });
    drawWord(f, w, cx, cy, size, { sx, rot: swing * 0.05, fill: pal.fg });
    drawWord(f, w, cx, cy, size, { sx, rot: swing * 0.05, stroke: pal.a, sw: S * 0.004, alpha: 0.9 });
    tag(f, `DEPTH ${pad2(Math.round(depth))}`, W * 0.07, H * 0.05, S * 0.022, pal.fg, 0.6);
  }
};

/* ---------------------------------------------------------------- Marker */
const marker: KTemplate = {
  id: 'marker', cue: 2, label: 'Marker', desc: 'Hand-drawn notes: highlighter swipes, scribbled circles and underlines that redraw like ink', group: 'Title', font: 'caveat', palette: 10, bpm: 76, pattern: 'reggae', caps: false,
  cam: { drift: 0.03, hand: 0.4 }, look: { grain: 0.55, vig: 0.4 },
  draw(f) {
    const { B, W, H, S, beat, pal } = f, bi = Math.floor(beat / 2), lb = beat - bi * 2, w = pick(f, bi), size = fit(wordEm(f, w), W * 0.8, H * 0.26), cx = W / 2, cy = H * 0.48, tw0 = wordEm(f, w) * size, boil = Math.floor(f.t * 7);
    ground(f, pal.bg); for (let i = 1; i < 14; i++) { B.alpha(0.5); B.rect(0, (H / 14) * i, W, 1, pal.line); } B.alpha(1); B.rect(W * 0.09, 0, 2, H, pal.b);
    const jit = (i: number, a: number) => (rnd(boil, i) - 0.5) * a;
    // highlighter swipe grows left to right under the word
    const sw = ease.out(tw(lb, 0.05, 0.55)); withWord(f, w, cx, cy, size, B => { B.alpha(0.55); B.fill(([[cx - tw0 / 2 - size * 0.1, cy + size * 0.02], [cx - tw0 / 2 - size * 0.1 + (tw0 + size * 0.2) * sw, cy + jit(1, size * 0.04)], [cx - tw0 / 2 - size * 0.1 + (tw0 + size * 0.2) * sw, cy + size * 0.42 + jit(2, size * 0.04)], [cx - tw0 / 2 - size * 0.1, cy + size * 0.4]] as Pt[]), pal.b); B.alpha(1); });
    drawWord(f, w, cx, cy, size, { fill: pal.fg, per: (i, n) => ({ dy: jit(i, size * 0.025), rot: jit(i + 9, 0.05), alpha: stag(i, n, tw(lb, 0, 0.5), 0.8) > 0.1 ? 1 : 0 }) });
    // the scribbles go wherever the word was dragged
    withWord(f, w, cx, cy, size, B => {
    // a scribbled ring around the word, drawn over 0.9 beats, redrawn with a different wobble each boil step
    const ring = tw(lb, 0.6, 1.1), pts: Pt[] = [], rx = tw0 / 2 + size * 0.45, ry = size * 0.72;
    for (let i = 0; i <= Math.ceil(70 * ring); i++) { const a = -2.2 + (i / 70) * (TAU + 0.5), rad = 1 + 0.04 * Math.sin(i * 0.5) + jit(i + 30, 0.025) + i * 0.0012; pts.push([cx + Math.cos(a) * rx * rad, cy + size * 0.18 + Math.sin(a) * ry * rad]); }
    if (pts.length > 1) B.stroke(pts, pal.a, S * 0.011);
    const ul = ease.out(tw(lb, 1.2, 0.5)); if (ul > 0.01) { const up: Pt[] = []; for (let i = 0; i <= 24; i++) { const u = i / 24 * ul; up.push([cx - tw0 / 2 + tw0 * u, cy + size * 0.62 + Math.sin(u * 14 + boil) * size * 0.025]); } B.stroke(up, pal.a, S * 0.008); }
    });
    tag(f, `note ${pad2(bi + 1)}`, W * 0.13, H * 0.06, S * 0.03, pal.fg, 0.5);
  }
};

/* ------------------------------------------------------------------- VHS */
const vhs: KTemplate = {
  id: 'vhs', cue: 2, label: 'VHS', desc: 'Worn tape: tracking bar, colour bleed, tears and a camcorder overlay', group: 'Signal', hidden: true, font: 'mono', palette: 4, bpm: 140, pattern: 'phonk', caps: true,
  cam: { shake: 0.8, hand: 0.9, punch: 0.02 }, look: { grain: 1.0, scan: 0.6, vig: 1.0 },
  draw(f) {
    const { B, W, H, S, step, frac, beat, pal, e } = f, w = pick(f, Math.floor(beat / 2)), size = fit(wordEm(f, w), W * 0.84, H * 0.2), cy = H * 0.5, hit = kick(frac, 7) * e, bar = (((beat * 0.19) % 1) + 1) % 1;
    ground(f, mixHex(pal.bg, pal.bg2, 0.6)); B.vgradient(W, H, pal.bg2, pal.bg);
    const word = (b: KF['B'], col: string | null) => drawWord({ ...f, B: b }, w, W / 2, cy, size, { fill: col ?? pal.fg });
    slices(f, 14, 0.035 * (0.3 + hit + (bar < 0.08 ? 1.2 : 0)), Math.floor(f.t * 12), b => fringe({ ...f, B: b }, S * (0.004 + 0.012 * hit), 0, [pal.b, pal.a], word, 0.75), 0.7);
    // the tracking bar rolls down the picture
    const by = H * bar; B.alpha(0.16); B.rect(0, by - S * 0.02, W, S * 0.05, '#FFFFFF'); B.alpha(0.5); for (let i = 0; i < 6; i++) B.rect(rnd(step, i) * W * 0.6, by + (i - 3) * S * 0.006, W * (0.15 + rnd(step, i, 2) * 0.4), 1.5, '#FFFFFF'); B.alpha(1);
    const g = withFont(f, 'mono'); drawWord(g, 'PLAY', W * 0.07, H * 0.07, S * 0.04, { align: 'l', fill: pal.fg, track: 0.08, noLay: true });
    B.circle(W * 0.9, H * 0.07, S * 0.012, Math.floor(f.t * 2) % 2 ? pal.b : pal.bg); tag(f, 'REC', W * 0.79, H * 0.07, S * 0.03, pal.fg, 0.9);
    const sec = Math.floor(f.t); tag(f, `00:${pad2(Math.floor(sec / 60) % 60)}:${pad2(sec % 60)}   SP`, W * 0.07, H * 0.93, S * 0.026, pal.fg, 0.85);
  }
};

/* ---------------------------------------------------------------- Aurora */
const aurora: KTemplate = {
  id: 'aurora', cue: 4, label: 'Aurora', desc: 'Slow northern lights: soft ribbons drift behind words that rise and dissolve letter by letter', group: 'Glow', font: 'cormorant', palette: 8, bpm: 72, pattern: 'ambient', caps: false,
  cam: { drift: 0.06, hand: 0.35 }, look: { grain: 0.3, vig: 0.9 },
  draw(f) {
    const { B, W, H, S, beat, pal } = f, bi = Math.floor(beat / 4), lb = beat - bi * 4, w = pick(f, bi), size = fit(wordEm(f, w), W * 0.8, H * 0.2), cy = H * 0.52;
    ground(f, pal.bg); B.vgradient(W, H, pal.bg2, pal.bg);
    for (let i = 0; i < 90; i++) { B.alpha(0.2 + 0.5 * rnd(i, 3) * (0.5 + 0.5 * Math.sin(beat * 0.9 + i))); B.circle(rnd(i, 1) * W, rnd(i, 2) * H * 0.7, S * 0.0025, pal.fg); } B.alpha(1);
    for (let r = 0; r < 5; r++) {
      const pts: Pt[] = [], col = r % 2 ? pal.b : pal.a, base = H * (0.3 + 0.05 * r);
      for (let i = 0; i <= 28; i++) { const x = (i / 28) * W; pts.push([x, base + Math.sin(x / W * 5 + beat * 0.25 + r) * H * 0.07 + Math.sin(x / W * 11 - beat * 0.15 + r * 2) * H * 0.025 + (noise(beat * 0.3 + i * 0.4, r) - 0.5) * H * 0.04]); }
      B.alpha(0.07); B.stroke(pts, col, S * 0.13); B.alpha(0.1); B.stroke(pts, col, S * 0.07); B.alpha(0.2); B.stroke(pts, col, S * 0.02); B.alpha(1);
    }
    const pin = tw(lb, 0, 1.4), pout = tw(lb, 3.1, 0.9);
    drawWord(f, w, W / 2, cy, size, { fill: pal.fg, per: (i, n) => { const a = ease.cine(stag(i, n, pin, 0.7)), o = 1 - ease.in(stag(i, n, pout, 0.6)); return { dy: (1 - a) * size * 0.45 - (1 - o) * size * 0.2, alpha: a * o, sc: 0.92 + 0.08 * a }; } });
    withWord(f, w, W / 2, cy, size, B => { B.alpha(0.35 * pin * (1 - pout)); B.rect(W / 2 - W * 0.12 * pin, cy + size * 0.62, W * 0.24 * pin, S * 0.0035, pal.fg); B.alpha(1); });
  }
};

/* ----------------------------------------------------------------- Pulse */
const pulse: KTemplate = {
  id: 'pulse', cue: 1, label: 'Pulse', desc: 'Shockwave rings leave the word on every beat; the word thumps, rings carry the colour', group: 'Glow', font: 'syne', palette: 5, bpm: 130, pattern: 'garage', caps: true,
  cam: { punch: 0.04, shake: 0.5, hand: 0.4 }, look: { grain: 0.4, vig: 0.8 },
  draw(f) {
    const { B, W, H, S, step, frac, beat, pal, e } = f, w = pick(f, step), size = fit(wordEm(f, w), W * 0.78, H * 0.3), cx = W / 2, cy = H / 2, thump = 1 + 0.16 * kick(frac, 8) * e;
    ground(f, pal.bg); B.gradient(W, H, mixHex(pal.bg2, pal.a, 0.12 * kick(frac, 4)), pal.bg);
    for (let k = 0; k < 6; k++) { const age = k + frac, r = S * (0.1 + 0.2 * age) * 1.0, a = clamp01(1 - age / 5.5); arc(B, cx, cy, r, 0, TAU, k % 2 ? pal.b : pal.a, S * (0.016 - 0.0022 * k) * (k === 0 ? 1.5 : 1), 64); }
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU + step * 0.3, d = S * (0.12 + 0.9 * ease.out(tw(frac, 0, 0.9))) * (0.6 + 0.4 * rnd(step, i)); B.alpha(1 - tw(frac, 0.3, 0.7)); B.circle(cx + Math.cos(a) * d, cy + Math.sin(a) * d, S * 0.007, i % 2 ? pal.fg : pal.a); } B.alpha(1);
    const dark = mixHex(pal.bg, '#000000', 0.5);
    for (let j = 5; j >= 1; j--) drawWord(f, w, cx, cy + j * S * 0.004, size * thump, { fill: mixHex(dark, pal.a, 0.5 - j * 0.08) });
    drawWord(f, w, cx, cy, size * thump, { fill: pal.fg, rot: Math.sin(beat * 0.5) * 0.02 });
    tag(f, `${Math.round(60 / f.spb)} BPM`, W * 0.07, H * 0.05, S * 0.022, pal.fg, 0.6)
  }
};

export const EXTRA_MOTION: KTemplate[] = [caption, pop, neon, extrude, marker, aurora, pulse];
export const EXTRA_HACK: KTemplate[] = [vhs];
