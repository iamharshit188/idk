import type { Pt } from '@/engine/core/geom';
import { mixHex } from '@/engine/core/color';
import { TAU } from '@/engine/core/rng';
import { drawWord, fit, follow, inkOn, pick, withWord, wordEm, type KF, type KTemplate } from '@/engine/kinetic/kit';
import { clamp01, ease, kick, lerp, noise, rnd, spring, stag, tw, wiggle } from '@/engine/kinetic/anim';
import { arc, flash, ground, tag, withFont } from '@/engine/kinetic/fx';

const pad2 = (n: number) => String(Math.max(0, n)).padStart(2, '0');
const poly = (...p: number[][]) => p as Pt[];

/* ------------------------------------------------------------------ Slam */
const slam: KTemplate = {
  id: 'slam', cue: 1, label: 'Slam', desc: 'Words drop and impact: squash, shockwave, speed lines, camera punch', group: 'Title', font: 'heavy', palette: 2, bpm: 140, pattern: 'halftime', caps: true,
  cam: { punch: 0.07, shake: 1.1, hand: 0.8 }, look: { grain: 0.7, vig: 0.8 },
  draw(f) {
    const { B, W, H, S, step, frac, pal, e } = f, cols = [pal.bg, pal.a, pal.bg2, pal.b], cur = cols[step % 4], prev = cols[(step + 3) % 4], w = pick(f, step), pw = pick(f, step - 1);
    ground(f, prev); const ox = W * (0.3 + 0.4 * rnd(step, 1)), oy = H * (0.35 + 0.3 * rnd(step, 2)); B.circle(ox, oy, Math.hypot(W, H) * ease.out(tw(frac, 0, 0.5)), cur);
    const ink = inkOn(f, cur), inkPrev = inkOn(f, prev), size = fit(wordEm(f, w), W * 0.82, H * 0.44), cy = H / 2, dir = step % 2 ? -1 : 1;
    // speed lines converge on the impact
    const sl = 1 - ease.expo(tw(frac, 0, 0.55));
    if (sl > 0.03) for (let i = 0; i < 24; i++) { const a = rnd(step, i) * TAU, r0 = S * (0.3 + 0.55 * rnd(step, i, 3)), r1 = r0 + S * 0.55 * sl; B.alpha(0.55 * sl); B.line([W / 2 + Math.cos(a) * r1, cy + Math.sin(a) * r1], [W / 2 + Math.cos(a) * r0, cy + Math.sin(a) * r0], ink, S * 0.004); } B.alpha(1);
    // last word is thrown out as an outline
    const out = tw(frac, 0, 0.6); if (out < 1) drawWord(f, pw, W / 2, cy - out * H * 0.1, fit(wordEm(f, pw), W * 0.82, H * 0.44) * (1 + 0.55 * out), { stroke: inkPrev, sw: S * 0.004, alpha: 0.4 * (1 - out) });
    // the drop: falls with overshoot, stretches in flight, squashes on impact
    const fall = ease.boing(tw(frac, 0, 0.34)), y = cy + lerp(-H * 0.62, 0, fall), s0 = 1 - ease.expo(tw(frac, 0, 0.5)), imp = Math.sin(clamp01((frac - 0.3) / 0.28) * Math.PI) * 0.14;
    const sy = (1 + 0.32 * (1 - ease.out(tw(frac, 0, 0.3)))) * (1 - imp), sx = (1 / Math.sqrt(1 + 0.32 * (1 - ease.out(tw(frac, 0, 0.3))))) * (1 + imp), sc = 1 + 1.1 * s0, rot = dir * 0.07 * s0;
    const dark = mixHex(cur, '#000000', 0.55);
    for (let j = 7; j >= 1; j--) drawWord(f, w, W / 2 + j * S * 0.004, y + j * S * 0.0065, size * sc, { rot, sx, sy, fill: mixHex(dark, cur, 1 - j / 8) });
    drawWord(f, w, W / 2, y, size * sc, { rot, sx, sy, fill: ink });
    // shockwave on contact
    const sw = tw(frac, 0.27, 0.55); if (sw > 0 && sw < 1) { B.alpha(0.8 * (1 - sw)); arc(B, W / 2, cy, S * 0.12 + ease.out(sw) * S * 0.95, 0, TAU, ink, S * 0.012 * (1 - sw)); B.alpha(1); }
    tag(f, `${pad2((step % f.words.length) + 1)} / ${pad2(f.words.length)}`, W * 0.06, H * 0.045, S * 0.024, ink, 0.7); tag(f, `${Math.round(60 / f.spb)} BPM`, W * 0.94 - S * 0.14, H * 0.045, S * 0.024, ink, 0.7);
    if (step % 4 === 0) flash(f, 0.5 * kick(frac, 10) * e);
  }
};

/* ------------------------------------------------------- Mask reveal */
const lines: KTemplate = {
  id: 'lines', cue: n => 8 / Math.min(5, Math.max(3, n)), label: 'Reveal', desc: 'Line masks, letter staggers, bars that wipe on the grid', group: 'Title', font: 'heavy', palette: 10, bpm: 98, pattern: 'dembow', caps: true,
  cam: { punch: 0.02, drift: 0.05, hand: 0.6 }, look: { grain: 0.6, vig: 0.7 },
  // rows are all in by beat 3 of each 8 and start leaving at 6.2
  still: beat => Math.floor(beat / 8) * 8 + 4.5,
  draw(f) {
    const { B, W, H, S, beat, pal } = f, cyc = 8, blk = Math.floor(beat / cyc), lb = beat - blk * cyc, R = Math.min(5, Math.max(3, f.words.length));
    ground(f, pal.bg); B.gradient(W, H, pal.bg2, pal.bg);
    const big = [...pick(f, blk * R)][0] || 'A'; drawWord(f, big, W * 0.72 - lb * S * 0.03, H * 0.5, S * 1.9, { stroke: pal.line, sw: S * 0.004, alpha: 0.35 });
    const rowH = (H * 0.78) / R, top = H * 0.11;
    for (let i = 0; i < R; i++) {
      const y0 = top + i * rowH, w = pick(f, blk * R + i), pin = tw(lb, i * 0.42, 1.25), pout = tw(lb, 6.2 + i * 0.28, 0.9);
      // accented capitals stand taller than the row allows for: set them smaller and a little lower
      const tall = /[\u0300-\u036f]/.test(w.normalize('NFD')), size = fit(wordEm(f, w), W * 0.84, rowH * (tall ? 0.6 : 0.8)), dy0 = tall ? rowH * 0.11 : 0;
      const barOn = i % 3 === 1, ink = barOn ? inkOn(f, pal.b) : i % 2 ? pal.a : pal.fg;
      if (barOn) { const x0 = W * ease.io(pout), x1 = W * ease.io(tw(lb, i * 0.42, 0.75)); if (x1 > x0) withWord(f, w, W * 0.08, y0 + rowH * 0.5 + dy0, size, B => B.rect(x0, y0 + rowH * 0.06, x1 - x0, rowH * 0.88, pal.b)); }
      const rl = ease.io(pin) * W * 0.84 * (1 - ease.io(pout)); B.line([W * 0.08 + W * 0.84 * ease.io(pout), y0], [W * 0.08 + W * 0.84 * ease.io(pout) + rl, y0], pal.line, S * 0.003);
      // the mask is only needed while letters slide: at rest it would shave accents, and it must never cut a word that was moved or resized
      const row = (b: typeof B) => drawWord({ ...f, B: b }, w, W * 0.08, y0 + rowH * 0.5 + dy0, size, { align: 'l', fill: ink, per: (ci, cn) => ({ dy: (1 - ease.cine(stag(ci, cn, pin, 0.6))) * rowH * 1.1 - ease.in(stag(ci, cn, pout, 0.5)) * rowH * 1.1 }) });
      const moved = !!f.lay || !!f.ed?.[(blk * R + i) % f.words.length];
      if (moved || (pin >= 1 && pout <= 0)) row(B); else B.group({ clip: [0, y0 + 1, W, rowH - 2] }, row);
      tag(f, pad2(i + 1), W * 0.89, y0 + rowH * 0.2, S * 0.022, pal.fg, 0.55 * pin * (1 - pout));
    }
    tag(f, `${Math.round(60 / f.spb)} BPM  /  BAR ${pad2(Math.floor(beat / 4) + 1)}`, W * 0.08, H * 0.05, S * 0.022, pal.fg, 0.55);
  }
};

/* ------------------------------------------------- 3D fly-through */
const fly: KTemplate = {
  id: 'fly', cue: 1, label: 'Fly-through', desc: 'The camera dives through extruded words, one lunge per beat', group: 'Title', hidden: true, font: 'heavy', palette: 8, bpm: 128, pattern: 'house', caps: true,
  cam: { roll: 0.05, hand: 0.9, punch: 0.025 }, look: { grain: 0.6, vig: 0.9 },
  draw(f) {
    const { B, W, H, S, step, frac, pal, e } = f, cz = step + ease.out(tw(frac, 0, 0.85)), FOC = S * 1.05 * (1 + 0.05 * kick(frac, 6) * e), cx = W / 2, cy = H / 2;
    ground(f, pal.bg); B.gradient(W, H, pal.bg2, pal.bg);
    const fog = (rel: number) => clamp01((6.5 - rel) / 3.5) * clamp01((rel - 0.08) / 0.35), P = (x: number, y: number, rel: number): Pt => [cx + (x * FOC) / rel, cy + (y * FOC) / rel];
    // tunnel rings
    for (let k = Math.floor(cz) + 1; k < Math.floor(cz) + 9; k++) {
      const rel = k - cz; if (rel < 0.3) continue; const a = fog(rel), r = 0.58, ang = k * 0.2 + f.beat * 0.03, c = Math.cos(ang), s = Math.sin(ang);
      const pts = ([[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]] as number[][]).map(([x, y]) => P(x * c - y * s, x * s + y * c, rel)); B.alpha(0.85 * a); B.stroke(pts, k % 2 ? pal.a : pal.line, S * 0.005 / Math.sqrt(rel)); B.alpha(1);
    }
    // stars stretch with the camera speed
    const v = kick(frac, 2.4) * 1.6 + 0.12;
    for (let i = 0; i < 46; i++) { const ang = rnd(i, 1) * TAU, rad = 0.12 + rnd(i, 2) * 1.1, z = (((rnd(i, 3) * 9 - cz) % 9) + 9) % 9 + 0.15, a = fog(z); if (z < 0.45) continue; B.alpha(0.7 * a); B.line(P(Math.cos(ang) * rad, Math.sin(ang) * rad, z + 0.22 * v), P(Math.cos(ang) * rad, Math.sin(ang) * rad, z), i % 3 ? pal.fg : pal.b, S * 0.0035 / Math.pow(z, 0.3)); } B.alpha(1);
    // words, far to near, each extruded
    for (let i = step + 6; i >= step - 1; i--) {
      const rel = i + 1.8 - cz; if (rel < 0.24 || rel > 7) continue; const w = pick(f, i), size = fit(wordEm(f, w), W * 0.72, H * 0.28), dir = i % 2 ? -1 : 1, yaw = dir * 0.95 * clamp01((rel - 1.7) / 2.6);
      const ox = dir * W * 0.03 * ((i % 3) - 1 || 1), oy = ((i % 3) - 1) * H * 0.03, a = fog(rel), sx = Math.max(0.22, Math.cos(yaw));
      for (let j = 10; j >= 0; j--) { const rj = rel + j * 0.02, x = cx + (ox + dir * yaw * W * 0.12) / rj, y = cy + oy / rj; B.alpha(a); drawWord(f, w, x, y, size / rj, { sx, rot: yaw * 0.1, fill: j === 0 ? pal.fg : mixHex(pal.a, pal.bg, Math.min(0.85, j / 11 + 0.1)) }); } B.alpha(1);
    }
  }
};

/* ------------------------------------------------------ Liquid flow */
const liquid: KTemplate = {
  id: 'liquid', cue: 4, label: 'Liquid', desc: 'Letters ride a wave that surges on the beat, trailing time echoes', group: 'Glow', font: 'syne', palette: 0, bpm: 96, pattern: 'lofi', caps: false,
  cam: { drift: 0.06, hand: 0.7 }, look: { grain: 0.5, vig: 0.7 },
  draw(f) {
    const { B, W, H, S, beat, frac, pal, e } = f; ground(f, pal.bg); B.gradient(W, H, pal.bg2, pal.bg);
    for (let i = 0; i < 5; i++) { const bx = W * (0.15 + 0.7 * noise(beat * 0.08 + i * 3.1, i)), by = H * (0.12 + 0.76 * noise(beat * 0.07 + i * 5.7, i + 9)), r = S * (0.3 + 0.14 * noise(beat * 0.1 + i, i + 3)); for (let k = 0; k < 10; k++) { B.alpha(0.045); B.circle(bx, by, r * (1 - k * 0.09), i % 2 ? pal.a : pal.b); } } B.alpha(1);
    const cue = Math.floor(beat / 4), lb = beat - cue * 4, w = pick(f, cue), n = [...w].length, size = fit(wordEm(f, w), W * 0.9, H * 0.36), amp = S * 0.075 * (0.7 + 0.9 * kick(frac, 4)) * e, cy = H / 2;
    const phase = (b: number) => (Math.floor(b) + ease.io(b - Math.floor(b))) * 1.7, wave = (b: number, i: number) => Math.sin(i * 0.62 - phase(b));
    const pin = tw(lb, 0, 1.3), pout = tw(lb, 3.2, 0.8), grow = (i: number) => ease.back(stag(i, n, pin, 0.7, 'random', cue)) * (1 - ease.in(stag(i, n, pout, 0.6, 'random', cue + 9)));
    for (let k = 6; k >= 1; k--) { const bb = beat - k * 0.075; drawWord(f, w, W / 2, cy, size, { stroke: k % 2 ? pal.a : pal.b, sw: S * 0.0035, alpha: 0.55 * (1 - k / 7), per: i => ({ dy: wave(bb, i) * amp * (1 + k * 0.05), rot: Math.cos(i * 0.62 - phase(bb)) * 0.28, sc: grow(i) }) }); }
    drawWord(f, w, W / 2, cy, size, { per: (i, c) => ({ dy: wave(beat, i) * amp, rot: Math.cos(i * 0.62 - phase(beat)) * 0.28, sc: grow(i) * (1 + 0.16 * Math.sin(i * 0.62 - phase(beat) + 1.2)), fill: mixHex(pal.a, pal.b, c > 1 ? i / (c - 1) : 0.5) }) });
    drawWord(f, w, W / 2 - S * 0.004, cy - S * 0.005, size, { fill: '#FFFFFF', alpha: 0.2, per: i => ({ dy: wave(beat, i) * amp, rot: Math.cos(i * 0.62 - phase(beat)) * 0.28, sc: grow(i) * 0.97 }) });
  }
};

/* --------------------------------------------------------- Swiss grid */
const swiss: KTemplate = {
  id: 'swiss', cue: 2, label: 'Swiss', desc: 'Grid poster: split-flap words, counters, rings, cells that fire on the beat', group: 'Title', font: 'heavy', palette: 6, bpm: 112, pattern: 'broken', caps: true, extra: ['mono'],
  cam: { punch: 0.012, hand: 0.4 }, look: { grain: 0.8, vig: 0.4 },
  // letters flip during the first beat of each pair; the half-beat shift keeps a moment caught mid-flip with the outgoing word
  still: beat => Math.max(0, Math.floor((beat - 0.5) / 2)) * 2 + 1.4,
  draw(f) {
    const { B, W, H, S, beat, step, frac, pal } = f; ground(f, pal.bg); const cols = 6, cw = W / cols, rows = Math.max(6, Math.round((cols * H) / W)), rh = H / rows, bar = Math.floor(beat / 4), lb4 = beat - bar * 4, gp = ease.io(tw(lb4, 0, 1));
    for (let c = 1; c < cols; c++) B.line([c * cw, 0], [c * cw, H * gp], pal.line, S * 0.0018); for (let r = 1; r < rows; r++) B.line([0, r * rh], [W * gp, r * rh], pal.line, S * 0.0018);
    // the cell that fires on this beat
    const ci = Math.floor(rnd(step, 5) * cols), ri = Math.floor(rnd(step, 6) * rows), cs = ease.back(tw(frac, 0, 0.35)), cc = step % 2 ? pal.a : pal.b; B.rect(ci * cw + (cw / 2) * (1 - cs), ri * rh + (rh / 2) * (1 - cs), cw * cs, rh * cs, cc);
    const pci = Math.floor(rnd(step - 1, 5) * cols), pri = Math.floor(rnd(step - 1, 6) * rows); B.alpha(0.18 * (1 - tw(frac, 0, 0.5))); B.rect(pci * cw, pri * rh, cw, rh, step % 2 ? pal.b : pal.a); B.alpha(1);
    // counters
    tag(f, String(step + 1).padStart(3, '0'), W * 0.05, H * 0.075, S * 0.1, pal.fg); tag(f, 'BEAT', W * 0.05, H * 0.03, S * 0.022, pal.fg, 0.6);
    const rcx = W * 0.85, rcy = H * 0.075, rr = S * 0.055; arc(B, rcx, rcy, rr, 0, TAU, pal.line, S * 0.006); arc(B, rcx, rcy, rr, -Math.PI / 2, -Math.PI / 2 + TAU * (lb4 / 4) + 0.001, pal.a, S * 0.012); B.circle(rcx + Math.cos(-Math.PI / 2 + TAU * (beat / 1)) * rr, rcy + Math.sin(-Math.PI / 2 + TAU * (beat / 1)) * rr, S * 0.011, pal.fg);
    // split-flap word, two beats each
    const k2 = Math.floor(beat / 2), lb2 = beat - k2 * 2, cur = [...pick(f, k2)], old = [...pick(f, k2 - 1)], n = Math.max(cur.length, old.length), fp = tw(lb2, 0, 0.9);
    // the outgoing word keeps its own size and eases into the next one's, so a long word never bursts out of the frame
    const size = lerp(fit(wordEm(f, pick(f, k2 - 1)), W * 0.88, H * 0.26), fit(wordEm(f, pick(f, k2)), W * 0.88, H * 0.26), ease.io(fp));
    const shown = Array.from({ length: n }, (_, i) => (stag(i, n, fp, 0.6) < 0.5 ? old[i] ?? ' ' : cur[i] ?? ' ')).join('');
    drawWord(f, shown, W * 0.06, H * 0.77, size, { align: 'l', fill: pal.fg, per: (i, c) => ({ sy: Math.max(0.02, Math.abs(Math.cos(Math.PI * stag(i, c, fp, 0.6)))) }) });
    B.line([0, H * 0.77], [W, H * 0.77], pal.bg, S * 0.004);
    tag(f, `${Math.round(60 / f.spb)} BPM`, W * 0.05, H * 0.95, S * 0.022, pal.fg, 0.7); tag(f, `BAR ${pad2(bar + 1)}`, W * 0.78, H * 0.95, S * 0.022, pal.fg, 0.7);
    B.rect(W * 0.05, H * 0.915, W * 0.9 * ease.io(tw(lb4, 0.2, 1.2)), S * 0.004, pal.fg);
  }
};

/* ------------------------------------------------------- Cinematic */
const cine: KTemplate = {
  id: 'cine', cue: 8, label: 'Cinematic', desc: 'Wide-tracked title, focus pull, light sweep and flare, letterbox', group: 'Title', font: 'cinzel', palette: 5, bpm: 72, pattern: 'ambient', caps: true,
  cam: { drift: 0.09, hand: 0.6, punch: 0.008 }, look: { grain: 1.1, vig: 1 }, shutter: 0.08,
  draw(f) {
    const { B, W, H, S, beat, pal } = f; ground(f, pal.bg); B.gradient(W, H, pal.bg2, pal.bg);
    for (let i = 0; i < 44; i++) { const px = W * (((rnd(i, 1) + wiggle(beat * 0.2, 0.5, 0.03, i)) % 1 + 1) % 1), py = H * ((((rnd(i, 2) - beat * 0.011 * (0.5 + rnd(i, 3))) % 1) + 1) % 1); B.alpha(0.12 + 0.4 * noise(beat * 0.6 + i, i)); B.circle(px, py, S * (0.0015 + 0.004 * rnd(i, 4)), pal.fg); } B.alpha(1);
    const cyc = 8, cue = Math.floor(beat / cyc), lb = beat - cue * cyc, w = pick(f, cue), n = [...w].length, size = fit(wordEm(f, w, 0.38), W * 0.86, H * 0.2);
    const track = lerp(0.38, 0.12, ease.cine(tw(lb, 0, 6.5))), fadeIn = (i: number) => stag(i, n, tw(lb, 0, 2.4), 0.8, 'center'), out = ease.io(tw(lb, 7, 1)), em = wordEm(f, w, track) * size;
    const sp = ease.io(tw(lb, 2.6, 3.2)), sweepX = lerp(-W * 0.2, W * 1.2, sp), pull = 1 - ease.out(tw(lb, 0, 3.2)), y = H / 2 - ease.cine(tw(lb, 0, 3)) * -S * 0.0 - (1 - ease.out(tw(lb, 0, 3))) * -S * 0.03;
    const letterX = (i: number) => W / 2 + ((i + 0.5) / Math.max(1, n) - 0.5) * em;
    if (pull > 0.03) for (const s of [-1, 1]) drawWord(f, w, W / 2 + s * pull * S * 0.03, y, size, { track, fill: pal.fg, alpha: 0.22 * pull * (1 - out), per: i => ({ alpha: fadeIn(i) }) });
    drawWord(f, w, W / 2, y, size, { track, per: (i) => { const bump = Math.pow(Math.max(0, 1 - Math.abs(letterX(i) - sweepX) / (S * 0.2)), 2); return { fill: mixHex(mixHex(pal.fg, pal.a, bump * 0.55), '#FFFFFF', bump * 0.7), alpha: fadeIn(i) * (1 - out), dy: (1 - ease.out(fadeIn(i))) * S * 0.025 }; } });
    if (sp > 0 && sp < 1) {
      const sk = Math.sin(sp * Math.PI), sl = S * 0.2; for (let k = 0; k < 3; k++) { const hw = S * (0.012 + k * 0.012); B.alpha(0.2 * sk); B.fill(poly([sweepX - hw + sl * 0.35, H / 2 - sl], [sweepX + hw + sl * 0.35, H / 2 - sl], [sweepX + hw - sl * 0.35, H / 2 + sl], [sweepX - hw - sl * 0.35, H / 2 + sl]), k ? pal.a : '#FFFFFF'); }
      for (let k = 0; k < 4; k++) { B.alpha(0.1 * sk); B.rect(W * 0.04, H / 2 - S * (0.002 + k * 0.002), W * 0.92, S * (0.004 + k * 0.004), pal.a); } for (let k = 0; k < 6; k++) { B.alpha(0.09 * sk); B.circle(sweepX, H / 2, S * 0.02 * (k + 1), '#FFFFFF'); } B.alpha(1);
    }
    const sub = tw(lb, 3, 1.5) * (1 - out); if (sub > 0.01) drawWord(f, `- ${pick(f, cue + 1)} -`, W / 2, y + size * 0.95, Math.min(size * 0.2, fit(wordEm(f, `- ${f.words[(cue + 1) % f.words.length]} -`, 0.5), W * 0.86, H)), { track: 0.5, fill: pal.fg, alpha: 0.6 * sub });
    const bh = H * lerp(0.2, 0.115, ease.cine(tw(lb, 0, 2))) + out * H * 0.02; B.rect(-2, -2, W + 4, bh + 2, '#000000'); B.rect(-2, H - bh, W + 4, bh + 2, '#000000'); B.rect(0, bh, W, S * 0.0018, pal.a); B.rect(0, H - bh - S * 0.0018, W, S * 0.0018, pal.a);
  }
};

/* --------------------------------------------------------- Karaoke */
const karaoke: KTemplate = {
  id: 'karaoke', cue: 1, label: 'Karaoke', desc: 'Sung words fill left to right, a bouncing ball, retro sun and equalizer', group: 'Title', font: 'fraunces', palette: 11, bpm: 92, pattern: 'boombap', caps: false,
  cam: { punch: 0.02, hand: 0.5, drift: 0.04 }, look: { grain: 0.6, vig: 0.7 },
  draw(f) {
    const { B, W, H, S, beat, step, frac, pal, e } = f; ground(f, pal.bg); B.vgradient(W, H, pal.bg, pal.bg2);
    const sunY = H * 0.4, sr = S * 0.34; B.alpha(0.92); B.circle(W / 2, sunY, sr, pal.a); B.alpha(1);
    for (let k = 0; k < 7; k++) { const yy = sunY + sr * (0.1 + k * 0.13) + ((beat * 0.5) % 1) * sr * 0.13, hh = sr * 0.012 * (k + 1) * 1.2; if (yy < sunY + sr) B.rect(W / 2 - sr, yy, sr * 2, hh, pal.bg2); }
    for (let i = 0; i < 26; i++) { const bw = W / 26, hgt = S * (0.02 + 0.11 * noise(beat * 1.4 + i * 0.7, i)) * (1 + 0.5 * kick(frac, 5)) * e; B.alpha(0.5); B.rect(i * bw + bw * 0.15, H - hgt, bw * 0.7, hgt, pal.b); } B.alpha(1);
    const total = f.words.length, idx = step % total, line = Math.floor(idx / 3), k = idx % 3, lw = f.words.slice(line * 3, line * 3 + 3), nextLine = f.words.slice(((line + 1) * 3) % total, ((line + 1) * 3) % total + 3);
    const joined = lw.join(' '), size = fit(wordEm(f, joined), W * 0.9, H * 0.11), y = H * 0.68, sp = f.fonts.width(f.font, ' ') * size, widths = lw.map(x => wordEm(f, x) * size), totalW = widths.reduce((a, b) => a + b, 0) + sp * (lw.length - 1);
    const xs: number[] = []; let x = W / 2 - totalW / 2; lw.forEach((_, j) => { xs.push(x); x += widths[j] + sp; });
    const enter = k === 0 ? tw(frac, 0, 0.7) : 1;
    lw.forEach((wd, j) => {
      const cx = xs[j] + widths[j] / 2, prog = j < k ? 1 : j === k ? ease.io(tw(frac, 0, 0.85)) : 0, rise = (1 - ease.out(stag(j, lw.length, enter, 0.5))) * S * 0.1, pop = j === k ? 1 + 0.12 * kick(frac, 6) : 1, yy = y + rise - (j === k ? S * 0.012 * kick(frac, 6) : 0);
      drawWord(f, wd, cx, yy, size * pop, { fill: pal.fg, alpha: 0.62 * (k === 0 ? enter : 1) }); if (prog > 0.001) {
        // the fill is wiped in through a mask, which has to sit where the word is (dragged, resized or turned)
        const m = follow(f, wd, cx, yy, size * pop); if (!m) return;
        const x0 = xs[j] - size * 0.2, x1 = x0 + widths[j] * prog + size * 0.2 * (prog >= 1 ? 2 : 0), at = (px: number, py: number): Pt => [m[0] * px + m[2] * py + m[4], m[1] * px + m[3] * py + m[5]];
        B.clip([at(x0, yy - size), at(x1, yy - size), at(x1, yy + size), at(x0, yy + size)], b => drawWord({ ...f, B: b }, wd, cx, yy, size * pop, { fill: j % 2 ? pal.b : pal.a }));
      }
    });
    const cxk = xs[k] + widths[k] / 2, cxn = k + 1 < lw.length ? xs[k + 1] + widths[k + 1] / 2 : cxk + size * 0.9;
    const moved = (j: number, px: number): Pt => { const m = follow(f, lw[j], xs[j] + widths[j] / 2, y, size), py = y - size * 0.95; return m ? [m[0] * px + m[2] * py + m[4] - px, m[1] * px + m[3] * py + m[5] - py] : [0, 0]; };
    const d0 = moved(k, cxk), d1 = k + 1 < lw.length ? moved(k + 1, cxn) : d0;
    for (let t = 4; t >= 0; t--) { const fr = Math.max(0, frac - t * 0.045), u = ease.io(fr), bx = lerp(cxk, cxn, u) + lerp(d0[0], d1[0], u), by = y - size * 0.95 - Math.sin(Math.PI * fr) * S * 0.12 + lerp(d0[1], d1[1], u); B.alpha(0.2 + 0.8 * (1 - t / 5)); B.circle(bx, by, S * 0.02 * (1 - t * 0.12), t ? pal.a : pal.b); } B.alpha(1);
    const u = ease.io(frac), bx = lerp(cxk, cxn, u) + lerp(d0[0], d1[0], u), by = y - size * 0.95 - Math.sin(Math.PI * frac) * S * 0.12 + lerp(d0[1], d1[1], u); B.alpha(0.9); B.circle(bx - S * 0.006, by - S * 0.006, S * 0.007, '#FFFFFF'); B.alpha(1);
    if (nextLine.length) drawWord(f, nextLine.join(' '), W / 2, y + size * 1.5, size * 0.55, { fill: pal.fg, alpha: 0.5 });
  }
};

/* ------------------------------------------------------------ Orbit */
const orbit: KTemplate = {
  id: 'orbit', cue: 4, label: 'Orbit', desc: 'Rings of type wrap around a hero word, mirrored on the far side', group: 'Title', hidden: true, font: 'sans', palette: 10, bpm: 140, pattern: 'trap', caps: true,
  cam: { punch: 0.025, roll: 0.03, hand: 0.5 }, look: { grain: 0.6, vig: 0.3 },
  draw(f) {
    const { B, W, H, S, beat, step, frac, pal, e } = f; ground(f, pal.bg); B.gradient(W, H, pal.bg2, pal.bg);
    const cx = W / 2, cy = H * 0.5, cue = Math.floor(beat / 4), w = pick(f, cue), tilt = 0.3 + 0.1 * Math.sin((beat * Math.PI) / 8), burst = step + ease.io(frac);
    const rings = [{ r: 0.26, dir: 1, sp: 0.5, sz: 0.12, col: pal.a }, { r: 0.4, dir: -1, sp: 0.35, sz: 0.1, col: pal.b }, { r: 0.54, dir: 1, sp: 0.22, sz: 0.085, col: pal.fg }];
    type It = { d: number; ch: string; x: number; y: number; sz: number; sx: number; a: number; col: string };
    const items: It[] = [];
    rings.forEach((rg, ri) => {
      const r = rg.r * S, sz = rg.sz * S, txt = [...(pick(f, cue + ri) + ' · ')], N = Math.max(12, Math.round((TAU * r) / (sz * 0.9))), a0 = rg.dir * (rg.sp * beat * 0.5 + burst * (0.5 + ri * 0.2));
      for (let i = 0; i < N; i++) { const th = a0 + (i * TAU) / N, s = Math.sin(th), d = (s + 1) / 2, mag = Math.max(0.1, Math.abs(s)); items.push({ d: s, ch: txt[i % txt.length], x: cx + Math.cos(th) * r, y: cy + s * r * tilt, sz: sz * (0.6 + 0.4 * d), sx: s < 0 ? -mag : mag, a: 0.25 + 0.75 * d, col: rg.col }); }
      const g: Pt[] = []; for (let i = 0; i <= 48; i++) { const th = (i / 48) * TAU; g.push([cx + Math.cos(th) * r, cy + Math.sin(th) * r * tilt]); } B.alpha(0.25); B.stroke(g, pal.line, S * 0.002); B.alpha(1);
    });
    items.sort((p, q) => p.d - q.d); const mid = items.findIndex(i => i.d >= 0), draw = (it: It) => { B.alpha(it.a); drawWord(f, it.ch, it.x, it.y, it.sz, { sx: it.sx, fill: it.col, deco: true }); B.alpha(1); };
    (mid < 0 ? items : items.slice(0, mid)).forEach(draw);
    const size = fit(wordEm(f, w), W * 0.78, H * 0.2), pop = 1 + 0.2 * kick(frac, 6) * e; drawWord(f, w, cx + S * 0.008, cy + S * 0.01, size * pop, { fill: mixHex(pal.bg, pal.fg, 0.2), alpha: 0.5 }); drawWord(f, w, cx, cy, size * pop, { fill: pal.fg });
    drawWord(f, w, cx, cy, size * pop * (1 + 0.5 * tw(frac, 0, 0.5)), { stroke: pal.a, sw: S * 0.003, alpha: 0.5 * (1 - tw(frac, 0, 0.5)) });
    if (mid >= 0) items.slice(mid).forEach(draw);
    void withFont;
  }
};
void spring;
export const MOTION: KTemplate[] = [slam, lines, fly, liquid, swiss, cine, karaoke, orbit];
export type { KF };
