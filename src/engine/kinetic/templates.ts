import type { FontId } from '@/engine/config/settings';
import type { Pt } from '@/engine/core/geom';
import { mixHex } from '@/engine/core/color';
import type { PatternId } from '@/engine/kinetic/config';
import { clamp01, drawWord, easeInCubic, easeOutBack, easeOutExpo, env, fit, hh, hud, inkOn, pick, wordEm, type KF } from '@/engine/kinetic/kit';

export interface KTemplate { id: string; label: string; desc: string; group: string; font: FontId; palette: string; bpm: number; pattern: PatternId; caps: boolean; draw: (f: KF) => void }

const bgFill = (f: KF, c: string) => f.B.rect(0, 0, f.W, f.H, c);
const box = (cx: number, cy: number, hw: number, hh2: number): Pt[] => [[cx - hw, cy - hh2], [cx + hw, cy - hh2], [cx + hw, cy + hh2], [cx - hw, cy + hh2], [cx - hw, cy - hh2]];
/** greedy word wrap by width in ems */
function wrap(f: KF, words: string[], maxEm: number): string[][] {
  const out: string[][] = [[]]; let w = 0;
  for (const x of words) { const e = wordEm(f, x + ' '); if (w + e > maxEm && out[out.length - 1].length) { out.push([]); w = 0; } out[out.length - 1].push(x); w += e; }
  return out;
}

const slam: KTemplate = { id: 'slam', label: 'Slam', desc: 'One word per beat, hard cuts, colour flips', group: 'Punch', font: 'heavy', palette: 'Rose noir', bpm: 124, pattern: 'kick', caps: true, draw(f) {
  const { B, W, H, S, step, frac, pal } = f, cols = [pal.bg, pal.a, pal.bg, pal.b], bgc = cols[step % 4], w = pick(f, step), k = env(frac, 6) * f.e;
  bgFill(f, bgc); const ink = inkOn(f, bgc), size = fit(wordEm(f, w), W * 0.76, H * 0.5) * (1 + 0.32 * k), sh = Math.sin(frac * 70) * S * 0.012 * k, rot = (step % 2 ? -1 : 1) * 0.05 * k;
  drawWord(f, w, W / 2 + sh + S * 0.014, H / 2 + S * 0.014, size, { rot, fill: ink, alpha: 0.22 }); drawWord(f, w, W / 2 + sh, H / 2, size, { rot, fill: ink });
  if (step % 4 === 0) { B.alpha(0.38 * env(frac, 10) * f.e); B.rect(0, 0, W, H, '#FFFFFF'); B.alpha(1); } hud(f, ink);
} };

const stack: KTemplate = { id: 'stack', label: 'Stack', desc: 'Words pile up line by line, flush left', group: 'Punch', font: 'heavy', palette: 'Poppy field', bpm: 112, pattern: 'broken', caps: true, draw(f) {
  const { B, W, H, step, frac, pal } = f, rows = Math.max(3, Math.min(6, f.words.length)), cyc = rows + 1, ph = step % cyc, base = Math.floor(step / cyc) * rows;
  bgFill(f, pal.bg); const list = Array.from({ length: rows }, (_, i) => pick(f, base + i)), maxEm = Math.max(...list.map(x => wordEm(f, x))), rh = (H * 0.84) / rows, size = Math.min(rh * 1.12, (W * 0.88) / maxEm);
  if (ph === 0) { const prev = Array.from({ length: rows }, (_, i) => pick(f, base - rows + i)); for (let i = 0; i < rows; i++) drawWord(f, prev[i], W * 0.06, H * 0.08 + rh * (i + 0.5), size, { align: 'l', fill: pal.fg, alpha: 0.4 * env(frac, 3) }); B.alpha(0.5 * env(frac, 5)); B.rect(0, 0, W, H, pal.a); B.alpha(1); }
  for (let i = 0; i < ph; i++) {
    const y = H * 0.08 + rh * (i + 0.5), cur = i === ph - 1, slide = cur ? (1 - easeOutExpo(frac * 3)) * W * 0.6 : 0;
    if (cur) { B.alpha(0.18); B.rect(0, y - rh / 2, W * easeOutExpo(frac * 4), rh, pal.b); B.alpha(1); }
    drawWord(f, list[i], W * 0.06 - slide, y, size, { align: 'l', fill: cur ? pal.a : pal.fg, alpha: cur ? 1 : 0.4 });
  }
  hud(f);
} };

const marquee: KTemplate = { id: 'marquee', label: 'Marquee', desc: 'Rows of type sliding both ways, one row lights up', group: 'Punch', font: 'heavy', palette: 'Riso', bpm: 100, pattern: 'house', caps: true, draw(f) {
  const { B, W, H, beat, step, frac, pal } = f, rows = Math.max(3, Math.min(9, Math.round(H / (f.S * 0.2)))), rh = H / rows, str = f.words.join(' ') + '   ', em = wordEm(f, str), size = rh * 0.92, rowW = em * size, hot = (step * 2 + (step >> 2)) % rows;
  bgFill(f, pal.bg);
  for (let r = 0; r < rows; r++) {
    const y = rh * (r + 0.5), dir = r % 2 ? 1 : -1, off = (((beat * rowW) / 8) * dir) % rowW, on = r === hot;
    if (on) { B.alpha(0.2 + 0.2 * env(frac, 4)); B.rect(0, y - rh / 2, W, rh, pal.b); B.alpha(1); }
    for (let x = -rowW + off - (dir > 0 ? 0 : 0); x < W + rowW; x += rowW) drawWord(f, str, x + rowW / 2, y, size, on ? { fill: pal.a } : { stroke: pal.fg, sw: Math.max(1.5, f.S * 0.004), alpha: 0.85 });
  }
} };

const tunnel: KTemplate = { id: 'tunnel', label: 'Tunnel', desc: 'Words fly at the camera through a frame tunnel', group: 'Depth', font: 'sans', palette: 'Nebula', bpm: 128, pattern: 'house', caps: true, draw(f) {
  const { B, W, H, S, step, frac, pal } = f, sc = (age: number) => 0.05 * Math.exp(age * 0.62), kick = env(frac, 5) * f.e, cam = 1 + 0.05 * kick;
  B.gradient(W, H, pal.bg2, pal.bg);
  for (let j = 8; j >= 0; j--) { const age = j + frac, s = sc(age) * cam; B.alpha(clamp01((8 - age) / 3) * 0.55); B.stroke(box(W / 2, H / 2, W * 0.55 * s, H * 0.55 * s), j % 2 ? pal.line : pal.b, Math.max(1, S * 0.004 * s * 3)); }
  B.alpha(1);
  for (let j = 7; j >= 0; j--) {
    const n = step - j, age = j + frac, s = sc(age) * cam, w = pick(f, n), a = clamp01(age * 1.4) * clamp01((7 - age) / 1.4), em = wordEm(f, w), size = fit(em, W * 0.9, H * 0.6) * s * 1.1;
    drawWord(f, w, W / 2 + ((((n % 5) + 5) % 5) - 2) * S * 0.05 * s, H / 2 + ((((n % 3) + 3) % 3) - 1) * S * 0.04 * s, size, { rot: Math.sin(f.beat * 0.25) * 0.09, alpha: a, fill: [pal.fg, pal.a, pal.b][((n % 3) + 3) % 3] });
  }
} };

const wave: KTemplate = { id: 'wave', label: 'Wave', desc: 'Letters ride a sine that pumps on the kick', group: 'Flow', font: 'syne', palette: 'Cotton', bpm: 96, pattern: 'lofi', caps: false, draw(f) {
  const { B, W, H, S, beat, frac, pal } = f, lines = wrap(f, f.words, 7), strs = lines.map(l => l.join(' ')), maxEm = Math.max(...strs.map(x => wordEm(f, x))), size = Math.min((W * 0.9) / maxEm, (H * 0.8) / (strs.length * 1.25) / 0.75), kick = env(frac, 4) * f.e;
  bgFill(f, pal.bg); B.alpha(0.18); B.circle(W / 2, H / 2, S * (0.32 + 0.1 * kick), pal.a); B.alpha(1);
  for (let k = 0; k < 3; k++) { const pts: Pt[] = []; for (let x = 0; x <= W; x += W / 24) pts.push([x, H * (0.74 + k * 0.07) + Math.sin(x / W * 7 + beat * 1.5 + k) * S * 0.03 * (0.6 + kick)]); B.alpha(0.5); B.stroke(pts, k % 2 ? pal.b : pal.a, S * 0.006); } B.alpha(1);
  strs.forEach((s, li) => drawWord(f, s, W / 2, H / 2 + (li - (strs.length - 1) / 2) * size * 1.25, size, { per: (i, n) => { const ph = i * 0.55 - beat * Math.PI * 0.5, v = Math.sin(ph); return { dy: v * S * 0.07 * (0.45 + 0.8 * kick), rot: Math.cos(ph) * 0.14 * f.e, sc: 1 + 0.14 * kick * (n > 0 ? 1 : 0), fill: mixHex(pal.a, pal.b, v * 0.5 + 0.5) }; } }));
} };

const glitch: KTemplate = { id: 'glitch', label: 'Glitch', desc: 'RGB split, torn letters, scanlines on the hits', group: 'Punch', font: 'mono', palette: 'Night market', bpm: 140, pattern: 'trap', caps: true, draw(f) {
  const { B, W, H, S, t, beat, frac, pal } = f, w = pick(f, Math.floor(beat / 2)), burst = frac > 0.5 && hh(Math.floor(beat), f.seed) > 0.6 ? 0.5 : 0, amt = Math.min(1.4, env(frac, 7) * f.e + burst * f.e), em = wordEm(f, w), size = fit(em, W * 0.9, H * 0.4), d = S * 0.028 * amt, tick = Math.floor(t * 24);
  bgFill(f, pal.bg); const per = (i: number) => { const h = hh(i, tick, f.seed); return h > 1 - 0.32 * amt ? { dy: (hh(i, tick, 9) - 0.5) * S * 0.16 * amt, dx: (hh(i, tick, 4) - 0.5) * S * 0.05 * amt } : undefined; };
  drawWord(f, w, W / 2 - d, H / 2, size, { fill: pal.a, alpha: 0.85, per }); drawWord(f, w, W / 2 + d, H / 2, size, { fill: pal.b, alpha: 0.85, per }); drawWord(f, w, W / 2, H / 2, size, { fill: pal.fg, per });
  if (amt > 0.3) for (let i = 0; i < 4; i++) { B.alpha(0.5); B.rect(hh(i, tick, 1) * W, hh(i, tick, 2) * H, W * (0.1 + hh(i, tick, 3) * 0.3), S * 0.02 + hh(i, tick, 5) * S * 0.04, i % 2 ? pal.a : pal.b); }
  B.alpha(0.1); for (let y = 0; y < H; y += Math.max(4, S * 0.006)) B.rect(0, y, W, Math.max(1, S * 0.002), '#000000'); B.alpha(1);
} };

const type: KTemplate = { id: 'type', label: 'Terminal', desc: 'Typed on a screen, cursor blinking to the beat', group: 'Flow', font: 'mono', palette: 'Cyanotype', bpm: 90, pattern: 'lofi', caps: false, draw(f) {
  const { B, W, H, S, beat, frac, pal } = f, lines = wrap(f, f.words, 9).map(l => '> ' + l.join(' ')), all = lines.join('\n'), total = [...all].length - lines.length + 1, hold = 14;
  const maxEm = Math.max(...lines.map(l => wordEm(f, l))), size = Math.min((W * 0.86) / maxEm, (H * 0.8) / (lines.length * 1.5) / 0.75), n = Math.floor(beat * 6 * f.e) % (total + hold), shown = Math.min(n, total);
  bgFill(f, pal.bg); B.alpha(0.07 * env(frac, 6)); B.rect(0, 0, W, H, pal.a); B.alpha(1);
  drawWord(f, 'grapotapy://kinetic', W * 0.07, H * 0.06, S * 0.03, { align: 'l', fill: pal.b, alpha: 0.8 });
  let left = shown, lastX = 0, lastY = 0; const y0 = H / 2 - ((lines.length - 1) / 2) * size * 1.5;
  lines.forEach((l, i) => { const take = Math.max(0, Math.min([...l].length, left)); left -= take; const part = [...l].slice(0, take).join(''), y = y0 + i * size * 1.5; if (part) drawWord(f, part, W * 0.07, y, size, { align: 'l', fill: pal.fg }); if (take > 0 || i === 0) { lastX = W * 0.07 + wordEm(f, part) * size; lastY = y; } });
  if (frac < 0.62 || n < total) { B.alpha(0.9); B.rect(lastX + size * 0.05, lastY - size * 0.42, size * 0.5, size * 0.84, pal.a); B.alpha(1); }
} };

const spin: KTemplate = { id: 'spin', label: 'Spin', desc: 'Quarter turns and flips with colour blocks', group: 'Depth', font: 'heavy', palette: 'Cut-out', bpm: 118, pattern: 'house', caps: true, draw(f) {
  const { B, W, H, S, step, frac, pal } = f, cols = [pal.bg, pal.a, pal.b, pal.fg], bgc = cols[step % 4], w = pick(f, step), p = easeOutBack(frac * 2.2), flip = Math.floor(step / 4) % 2 === 1, ink = inkOn(f, bgc), kick = env(frac, 5) * f.e;
  bgFill(f, bgc); const ang = -Math.PI / 2 * (step + p), em = wordEm(f, w), size = fit(em, S * 0.9, S * 0.5) * (1 + 0.1 * kick);
  B.alpha(0.2); B.stroke(box(W / 2, H / 2, S * 0.4 * (1 + kick * 0.1), S * 0.4 * (1 + kick * 0.1)).map(([x, y]) => { const c = Math.cos(ang), s = Math.sin(ang), dx = x - W / 2, dy = y - H / 2; return [W / 2 + dx * c - dy * s, H / 2 + dx * s + dy * c] as Pt; }), ink, S * 0.012); B.alpha(1);
  if (flip) { const c = Math.cos(Math.PI * (step + p)); drawWord(f, w, W / 2, H / 2, size, { sx: Math.abs(c) < 0.04 ? 0.04 : c, fill: ink }); } else drawWord(f, w, W / 2, H / 2, size, { rot: ang, fill: ink });
  hud(f, ink);
} };

const echo: KTemplate = { id: 'echo', label: 'Echo', desc: 'Outline rings ripple out from every word', group: 'Flow', font: 'serif', palette: 'Moon garden', bpm: 84, pattern: 'lofi', caps: false, draw(f) {
  const { B, W, H, S, step, frac, pal } = f; B.gradient(W, H, pal.bg2, pal.bg); const kick = env(frac, 5) * f.e; B.alpha(0.12 * (0.5 + kick)); B.circle(W / 2, H / 2, S * (0.3 + 0.12 * kick), pal.a); B.alpha(1);
  for (let j = 4; j >= 0; j--) { const n = step - j, age = j + frac, w = pick(f, n), size = fit(wordEm(f, w), W * 0.8, H * 0.4) * (1 + age * 0.34); drawWord(f, w, W / 2, H / 2, size, { stroke: j % 2 ? pal.b : pal.a, sw: Math.max(1.5, S * 0.004), alpha: Math.max(0, 0.55 - age * 0.12) }); }
  const w = pick(f, step); drawWord(f, w, W / 2, H / 2, fit(wordEm(f, w), W * 0.8, H * 0.4) * (1 + 0.1 * kick), { fill: pal.fg });
} };

const karaoke: KTemplate = { id: 'karaoke', label: 'Karaoke', desc: 'Lyric lines, the sung word jumps and fills', group: 'Flow', font: 'fraunces', palette: 'Sunset', bpm: 100, pattern: 'broken', caps: false, draw(f) {
  const { B, W, H, step, frac, pal } = f, a = step % f.words.length, lines = wrap(f, f.words, 6.5), starts: number[] = []; let c = 0; for (const l of lines) { starts.push(c); c += l.length; }
  const curLine = Math.max(0, starts.findIndex((s, i) => a >= s && a < s + lines[i].length)), first = Math.max(0, Math.min(lines.length - 3, curLine - 1)), show = lines.slice(first, first + 3), size = Math.min(W * 0.12, H * 0.14), lh = size * 1.55;
  B.vgradient(W, H, pal.bg2, pal.bg); const y0 = H / 2 - ((show.length - 1) / 2) * lh;
  show.forEach((l, i) => {
    const li = first + i, y = y0 + i * lh; let x = W / 2 - (wordEm(f, l.join(' ')) * size) / 2;
    l.forEach((w, k) => {
      const gi = starts[li] + k, on = gi === a, done = gi < a, wi = wordEm(f, w) * size, cx = x + wi / 2, bounce = on ? Math.sin(Math.min(1, frac * 2) * Math.PI) * size * 0.16 : 0;
      if (on) { B.rect(cx - wi / 2 - size * 0.18, y - size * 0.52 - bounce, wi + size * 0.36, size * 1.04, pal.a); B.rect(cx - wi / 2, y + size * 0.62 - bounce, wi * frac, size * 0.09, pal.b); }
      drawWord(f, w, cx, y - bounce, size, { fill: on ? inkOn(f, pal.a) : pal.fg, alpha: on || done ? 1 : 0.38, sx: on ? 1.06 : 1, sy: on ? 1.06 : 1 }); x += wordEm(f, w + ' ') * size;
    });
  });
} };

const drop: KTemplate = { id: 'drop', label: 'Drop', desc: 'Letters fall, bounce and settle on the groove', group: 'Flow', font: 'dmserif', palette: 'Sunflower', bpm: 104, pattern: 'broken', caps: false, draw(f) {
  const { B, W, H, S, beat, pal } = f; bgFill(f, pal.bg); const durs = f.words.map(w => [...w].length * 0.5 + 3), total = durs.reduce((a, b) => a + b, 0); let p = beat % total, wi = 0; while (p >= durs[wi]) { p -= durs[wi]; wi++; }
  const w = f.words[wi], n = [...w].length, size = fit(wordEm(f, w), W * 0.9, H * 0.35), ground = H * 0.62, out = n * 0.5 + 0.8;
  B.alpha(0.5); B.rect(W * 0.08, ground + size * 0.5, W * 0.84, Math.max(2, S * 0.006), pal.b); B.alpha(1);
  drawWord(f, w, W / 2, ground, size, { per: i => {
    const ti = p - i * 0.5; if (ti < 0) return { alpha: 0 };
    const u = ti / 0.7, fly = p > out ? easeInCubic((p - out) / 1.8) : 0; let dy = 0;
    if (u < 1) dy = -(1 - u * u) * H * 0.7; else { const k = u - 1; dy = -Math.abs(Math.sin(k * Math.PI * 1.6)) * Math.exp(-k * 2.4) * H * 0.1; }
    return { dy: dy - fly * H * 1.1 * (1 + (i % 3) * 0.2), rot: fly * (i % 2 ? 4 : -4), fill: i % 2 ? pal.a : pal.fg, alpha: 1 - fly * 0.5 };
  } });
} };

const grid: KTemplate = { id: 'grid', label: 'Grid', desc: 'Poster cells flashing in and out of sync', group: 'Punch', font: 'sans', palette: 'Retro print', bpm: 110, pattern: 'broken', caps: true, draw(f) {
  const { B, W, H, S, step, frac, pal } = f, wide = W > H * 1.3, tall = H > W * 1.3, cols = wide ? 4 : tall ? 2 : 3, rows = wide ? 2 : tall ? 4 : 3, cw = W / cols, ch = H / rows, fills = [pal.bg, pal.bg2, pal.a, pal.fg, pal.b];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, hot = hh(step, i, f.seed) < 0.34, k = hot ? env(frac, 6) * f.e : 0, bgc = hot ? fills[(i + step) % fills.length] : fills[(i * 2 + Math.floor(step / 4)) % 2], w = pick(f, i + step), ink = inkOn(f, bgc);
    B.rect(c * cw, r * ch, cw + 1, ch + 1, bgc); drawWord(f, w, c * cw + cw / 2, r * ch + ch / 2, fit(wordEm(f, w), cw * 0.86, ch * 0.5) * (1 + 0.18 * k), hot ? { fill: ink } : { stroke: ink, sw: Math.max(1.2, S * 0.003), alpha: 0.7 });
  }
  B.alpha(0.3); for (let c = 1; c < cols; c++) B.line([c * cw, 0], [c * cw, H], pal.line, 2); for (let r = 1; r < rows; r++) B.line([0, r * ch], [W, r * ch], pal.line, 2); B.alpha(1);
} };

export const TEMPLATES: KTemplate[] = [slam, stack, marquee, tunnel, wave, glitch, type, spin, echo, karaoke, drop, grid];
export const templateById = (id: string) => TEMPLATES.find(t => t.id === id) || TEMPLATES[0];
