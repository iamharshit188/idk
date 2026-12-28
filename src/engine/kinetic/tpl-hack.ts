import type { Pt } from '@/engine/core/geom';
import { mixHex } from '@/engine/core/color';
import { TAU } from '@/engine/core/rng';
import { drawWord, fit, pick, withWord, wordEm, type KTemplate } from '@/engine/kinetic/kit';
import { clamp01, decodeF, ease, kick, lerp, noise, rnd, scrambleSet, tw, wiggle } from '@/engine/kinetic/anim';
import { arc, box, brackets, flash, fringe, ground, hexStr, slices, tag, withFont } from '@/engine/kinetic/fx';

const pad2 = (n: number) => String(Math.max(0, n)).padStart(2, '0');
/** the first fraction p of a polyline, by length: a line that draws itself on */
function partial(pts: Pt[], p: number): Pt[] {
  let total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let left = clamp01(p) * total; const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) { const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (left >= seg) { out.push(pts[i]); left -= seg; } else { const u = seg ? left / seg : 0; out.push([lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)]); break; } }
  return out;
}
const typed = (s: string, p: number) => s.slice(0, Math.floor(clamp01(p) * s.length));

/* ------------------------------------------------------------- ctOS */
const ctos: KTemplate = {
  id: 'ctos', cue: 4, label: 'ctOS', desc: 'Profile scan: a target decrypts inside tracking brackets with live readouts', group: 'Signal', font: 'sans', extra: ['mono'], palette: 0, bpm: 100, pattern: 'synthwave', caps: true,
  cam: { punch: 0.015, hand: 1.2, shake: 0.5 }, look: { grain: 0.7, scan: 1, vig: 0.9 },
  draw(f) {
    const { B, W, H, S, beat, frac, pal } = f, cue = Math.floor(beat / 4), lb = beat - cue * 4, w = pick(f, cue), cx = W / 2, cy = H * 0.46;
    ground(f, pal.bg); B.gradient(W, H, pal.bg2, pal.bg);
    // dot grid; the kick sends a ring through it
    const gs = S * 0.07, wr = ease.out(tw(frac, 0, 0.9)) * Math.hypot(W, H) * 0.6, wf = 1 - tw(frac, 0, 0.9), ds = S * 0.0045;
    for (let y = gs / 2; y < H; y += gs) for (let x = gs / 2; x < W; x += gs) { const near = Math.max(0, 1 - Math.abs(Math.hypot(x - cx, y - cy) - wr) / (gs * 2.2)) * wf; B.alpha(0.18 + 0.75 * near); B.rect(x - ds / 2, y - ds / 2, ds, ds, near > 0.3 ? pal.a : pal.line); } B.alpha(1);
    const sy = (lb / 4) * H * 1.08 - H * 0.04; B.alpha(0.06); B.rect(0, sy - S * 0.2, W, S * 0.2, pal.a); B.alpha(0.7); B.rect(0, sy, W, S * 0.003, pal.a); B.alpha(1);
    // the target
    const size = fit(wordEm(f, w), W * 0.7, H * 0.15), em = wordEm(f, w) * size, pdec = ease.io(tw(lb, 0.15, 1.3)), shown = decodeF(f, w, pdec, f.t, cue), locked = lb >= 1.5;
    const hw = em / 2 + S * 0.05, hh = size * 0.5 + S * 0.035, bp = ease.back(tw(lb, 0, 0.8)), bs = lerp(2.6, 1, bp), col = locked ? pal.b : pal.a, out = tw(lb, 3.55, 0.45);
    const heroDraw = (b: typeof B, c: string | null) => { const g = { ...f, B: b }; if (out > 0) slices(g, 10, 0.07 * out, cue, bb => drawWord({ ...g, B: bb }, shown, cx, cy, size, { fill: c ?? mixHex(pal.a, pal.fg, pdec), alpha: 1 - out * 0.6 }), 0.4); else drawWord(g, shown, cx, cy, size, { fill: c ?? mixHex(pal.a, pal.fg, pdec) }); };
    fringe(f, S * (0.004 + 0.02 * (1 - pdec) + 0.01 * kick(frac, 8)), 0, [pal.b, pal.a], heroDraw, 0.55);
    withWord(f, shown, cx, cy, size, B => { B.alpha(0.5 + 0.5 * bp); brackets(B, cx, cy, hw * bs, hh * bs, S * 0.05, col, S * (locked ? 0.007 : 0.004)); B.alpha(1); });
    const rot = beat * 0.6; for (let k = 0; k < 4; k++) { B.alpha(0.4); arc(B, cx, cy, hh * 2.1, rot + (k * TAU) / 4, rot + (k * TAU) / 4 + 0.7, pal.a, S * 0.003); } B.alpha(1);
    if (locked) { const lp = tw(lb, 1.5, 0.3); tag(f, typed('PROFILE LOCKED', lp * 1.5), cx, cy + hh + S * 0.055, S * 0.026, pal.b, 1, 'c'); }
    // readouts
    const lx = W * 0.06, ly = H * 0.72, rows = [`ID   ${hexStr(cue + 3, 8, f.t, 0.14)}`, `LAT  ${(41.8781 + wiggle(f.t, 3, 0.02, cue)).toFixed(4)}`, `LON  ${(-87.6298 + wiggle(f.t, 3, 0.02, cue + 1)).toFixed(4)}`, `SYS  ${Math.floor(60 + 39 * noise(beat * 0.5, cue))}%`];
    rows.forEach((r, i) => tag(f, typed(r, tw(lb, 0.3 + i * 0.25, 0.7)), lx, ly + i * S * 0.045, S * 0.026, pal.fg, 0.85));
    const bx = W * 0.58, bw = W * 0.34; ['SIG', 'NET', 'ENC', 'AUTH'].forEach((l, i) => { const y = ly + i * S * 0.045, v = ease.io(tw(lb, 0.4 + i * 0.2, 1.1)) * (0.45 + 0.55 * noise(beat * 0.7 + i * 2, i)); tag(f, l, bx, y, S * 0.022, pal.fg, 0.7); B.stroke(box(bx + S * 0.1, y - S * 0.011, bw - S * 0.1, S * 0.022), pal.line, S * 0.002); B.rect(bx + S * 0.1, y - S * 0.011, (bw - S * 0.1) * v, S * 0.022, i === 3 && locked ? pal.b : pal.a); });
    const lead: Pt[] = [[cx + hw, cy + hh], [cx + hw + S * 0.07, cy + hh + S * 0.07], [bx - S * 0.03, cy + hh + S * 0.07], [bx - S * 0.03, ly - S * 0.04]]; B.stroke(partial(lead, ease.out(tw(lb, 1.5, 0.6))), pal.a, S * 0.002);
    tag(f, 'ctOS // GRAPOTAPY', W * 0.06, H * 0.04, S * 0.026, pal.fg, 0.9); if (beat % 1 < 0.55) { B.circle(W * 0.9, H * 0.04, S * 0.01, pal.b); tag(f, 'REC', W * 0.9 - S * 0.07, H * 0.04, S * 0.022, pal.b); }
    const pb = lb / 4; B.stroke(box(W * 0.06, H * 0.93, W * 0.88, S * 0.014), pal.line, S * 0.002); B.rect(W * 0.06, H * 0.93, W * 0.88 * pb, S * 0.014, pal.a); tag(f, `${pad2(Math.floor(pb * 100))}%`, W * 0.06, H * 0.96, S * 0.022, pal.fg, 0.8);
  }
};

/* ----------------------------------------------------------- Breach */
const breach: KTemplate = {
  id: 'breach', cue: 1, label: 'Breach', desc: 'Signal tear: sliced words, colour fringe, block corruption, hard cuts', group: 'Signal', font: 'heavy', extra: ['mono'], palette: 7, bpm: 172, pattern: 'dnb', caps: true,
  cam: { shake: 1.7, punch: 0.04, hand: 1 }, look: { grain: 1.1, scan: 0.8, vig: 0.9 },
  draw(f) {
    const { B, W, H, S, step, frac, pal, e } = f, g = kick(frac, 4.2) * e, w = pick(f, step), pw = pick(f, step - 1), tick = Math.floor(f.t * 24), cy = H / 2, RED = '#FF2A3C', CYAN = '#19E0FF';
    ground(f, pal.bg); const word = frac < 0.1 ? decodeF(f, w, 0.02, f.t, step, 30) : w, size = fit(wordEm(f, w), W * 0.84, H * 0.4), jit = (rnd(tick, 1) - 0.5) * S * 0.02 * g;
    drawWord(f, pw, W / 2, cy, size * 0.9, { sx: 1.35, fill: pal.fg, alpha: 0.14 * g });
    fringe(f, S * 0.035 * g, (rnd(step, 3) - 0.5) * 0.6, [RED, CYAN], (b, col) => { const ff = { ...f, B: b }; slices(ff, 14, 0.13 * g, step * 13 + (g > 0.35 ? tick : 0), bb => drawWord({ ...ff, B: bb }, word, W / 2 + jit, cy, size, { fill: col ?? pal.fg }), g > 0.5 ? 0.45 : 0.8); }, 0.8);
    if (g > 0.12) for (let i = 0, n = Math.round(11 * g); i < n; i++) { const c = [pal.fg, RED, CYAN][Math.floor(rnd(tick, i, 5) * 3)]; B.alpha(0.45 + 0.5 * rnd(tick, i, 6)); B.rect(W * rnd(tick, i, 1), H * rnd(tick, i, 2), S * (0.04 + 0.42 * rnd(tick, i, 3)), S * (0.004 + 0.03 * rnd(tick, i, 4)), c); } B.alpha(1);
    if (g > 0.4) for (let i = 0; i < 42; i++) { B.alpha(0.5 * rnd(tick, i, 8)); B.rect(W * rnd(tick, i, 9), H * rnd(tick, i, 10), S * 0.006, S * 0.006, pal.fg); } B.alpha(1);
    flash(f, 0.65 * kick(frac, 16) * e); if (g > 0.3 && rnd(tick, 7) > 0.93) flash(f, 0.6, '#000000');
    tag(f, `ERR 0x${hexStr(step, 4, f.t, 0.07)}`, W * 0.06, H * 0.045, S * 0.024, RED, 0.5 + 0.5 * g); tag(f, `SIG ${Math.round(100 - 62 * g)}%`, W * 0.7, H * 0.045, S * 0.024, CYAN, 0.5 + 0.5 * g);
    tag(f, `>> BREACH ${pad2(step % 100)}`, W * 0.06, H * 0.955, S * 0.024, pal.fg, 0.7); B.alpha(0.8); B.rect(W * 0.06, H * 0.925, W * 0.88 * (f.frac), S * 0.004, RED); B.alpha(1);
  }
};

/* ------------------------------------------------------------- Rain */
const rain: KTemplate = {
  id: 'rain', cue: 4, label: 'Rain', desc: 'Falling code decrypts the message; the rain surges with the kick', group: 'Signal', font: 'sans', extra: ['mono'], palette: 0, bpm: 128, pattern: 'techno', caps: true,
  cam: { punch: 0.02, hand: 0.7 }, look: { grain: 0.6, scan: 1.1, vig: 1 },
  draw(f) {
    const { B, W, H, S, beat, step, frac, pal } = f; ground(f, pal.bg); B.gradient(W, H, pal.bg2, pal.bg); const mono = withFont(f, 'mono'), cell = S * 0.05, cols = Math.ceil(W / cell), rowsN = Math.ceil(H / cell), set = scrambleSet(f.fonts, 'mono');
    const cue = Math.floor(beat / 4), lb = beat - cue * 4, w = pick(f, cue), size = fit(wordEm(f, w), W * 0.8, H * 0.2), em = wordEm(f, w) * size, cy = H * 0.5, burst = step + ease.expo(frac);
    for (let c = 0; c < cols; c++) {
      const sp = lerp(1.2, 3, rnd(c, 1)), trail = 6 + Math.floor(rnd(c, 2) * 8), cyc = rowsN + trail + 6, head = ((burst * sp * 1.1 + rnd(c, 3) * cyc) % cyc) - 2;
      for (let r = 0; r <= trail; r++) {
        const row = Math.floor(head) - r; if (row < 0 || row >= rowsN) continue; const x = c * cell + cell / 2, y = row * cell + cell / 2, ch = set[Math.floor(rnd(c, row, Math.floor(beat * 1.5) + (r === 0 ? Math.floor(f.t * 12) : 0)) * set.length)];
        let a = Math.pow(1 - r / (trail + 1), 1.4); if (Math.abs(y - cy) < size * 0.65 && Math.abs(x - W / 2) < em / 2 + cell) a *= 0.3; B.alpha(a * (r === 0 ? 1 : 0.8)); drawWord(mono, ch, x, y, cell * 0.95, { fill: r === 0 ? pal.fg : pal.a, deco: true });
      }
    } B.alpha(1);
    const pdec = ease.io(tw(lb, 0.2, 1.8)), shown = decodeF(f, w, pdec, f.t, cue), fade = 1 - tw(lb, 3.6, 0.4), pw = em + cell * 2, ph = size * 1.3;
    withWord(f, shown, W / 2, cy, size, B => { B.alpha(0.8 * clamp01(pdec * 3) * fade); B.rect(W / 2 - pw / 2, cy - ph / 2, pw, ph, pal.bg); B.alpha(clamp01(pdec * 3) * fade); brackets(B, W / 2, cy, pw / 2, ph / 2, S * 0.04, pal.a, S * 0.004); B.alpha(1); });
    const hero = mixHex(pal.a, pal.fg, pdec);
    if (!f.sub && f.q > 0.5) B.group({ blur: S * 0.012, alpha: 0.8 * fade }, b => drawWord({ ...f, B: b }, shown, W / 2, cy, size, { fill: pal.a })); B.alpha(fade); drawWord(f, shown, W / 2, cy, size, { fill: hero }); B.alpha(1);
    tag(f, `DECRYPT // ${pad2(Math.floor(pdec * 100))}%`, W * 0.06, H * 0.045, S * 0.026, pal.a, 0.9); for (let i = 0; i < 3; i++) tag(f, hexStr(cue * 3 + i, 22, f.t, 0.09), W * 0.06, H * 0.9 + i * S * 0.035, S * 0.022, pal.a, 0.4 + 0.2 * i);
  }
};

/* ---------------------------------------------------------- Network */
const net: KTemplate = {
  id: 'net', cue: 1, label: 'Network', desc: 'Nodes and links carry data; each beat hacks a node and tags it', group: 'Signal', hidden: true, font: 'sans', extra: ['mono'], palette: 4, bpm: 130, pattern: 'garage', caps: true,
  cam: { drift: 0.1, hand: 1, punch: 0.015 }, look: { grain: 0.6, scan: 0.7, vig: 0.9 },
  draw(f) {
    const { B, W, H, S, beat, step, frac, pal } = f; ground(f, pal.bg); B.gradient(W, H, pal.bg2, pal.bg); const N = 24;
    const node = (i: number): Pt => { const z = 0.6 + rnd(i, 3) * 0.9; return [W * (0.08 + 0.84 * rnd(i, 1)) + wiggle(f.t, 0.5, S * 0.025, i) + Math.sin(beat * 0.1) * S * 0.05 * (z - 1), H * (0.1 + 0.8 * rnd(i, 2)) + wiggle(f.t, 0.5, S * 0.025, i + 50) + Math.cos(beat * 0.08) * S * 0.04 * (z - 1)]; };
    const P = Array.from({ length: N }, (_, i) => node(i)), seen = new Set<string>();
    for (let i = 0; i < N; i++) {
      const d = P.map((p, j) => [j === i ? 1e9 : Math.hypot(p[0] - P[i][0], p[1] - P[i][1]), j]).sort((a, b) => a[0] - b[0]);
      for (let k = 0; k < 2; k++) { const j = d[k][1], key = Math.min(i, j) + '-' + Math.max(i, j); if (seen.has(key)) continue; seen.add(key); B.alpha(0.85); B.line(P[i], P[j], pal.line, S * 0.003); if (rnd(i, j) > 0.4) { const u = (beat * 0.5 + rnd(i, j, 2)) % 1; B.alpha(0.95); B.rect(lerp(P[i][0], P[j][0], u) - S * 0.005, lerp(P[i][1], P[j][1], u) - S * 0.005, S * 0.01, S * 0.01, pal.a); } }
    } B.alpha(1);
    const hn = Math.floor(rnd(step, 9) * N), wr = ease.out(tw(frac, 0, 1)) * S * 0.9;
    for (let i = 0; i < N; i++) { const near = Math.max(0, 1 - Math.abs(Math.hypot(P[i][0] - P[hn][0], P[i][1] - P[hn][1]) - wr) / (S * 0.07)) * (1 - tw(frac, 0, 1)), s = S * 0.018 * (1 + near * 1.6); B.alpha(0.5 + 0.5 * near); B.rect(P[i][0] - s / 2, P[i][1] - s / 2, s, s, near > 0.3 ? pal.b : pal.fg); } B.alpha(1);
    for (let kk = 3; kk >= 0; kk--) {
      const s2 = step - kk, h2 = Math.floor(rnd(s2, 9) * N), p = P[h2], side = rnd(s2, 4) > 0.5 ? 1 : -1, a = kk === 0 ? 1 : 0.55 / kk, wd = pick(f, s2), lp = ease.out(tw(kk === 0 ? frac : 1, 0, 0.4));
      const lx = Math.min(W - S * 0.07 - wordEm(f, wd) * S * 0.064 - S * 0.03, Math.max(S * 0.06, p[0] + side * S * 0.14)), ly = Math.min(H * 0.8, Math.max(H * 0.1, p[1] - S * 0.1)), lsz = S * 0.064, lw = wordEm(f, wd) * lsz;
      B.alpha(a); arc(B, p[0], p[1], S * 0.035, beat * 1.2, beat * 1.2 + 2.2, pal.b, S * 0.003); arc(B, p[0], p[1], S * 0.035, beat * 1.2 + Math.PI, beat * 1.2 + Math.PI + 2.2, pal.b, S * 0.003);
      B.stroke(partial([p, [p[0] + side * S * 0.05, ly], [lx, ly]], lp), pal.a, S * 0.0025);
      if (lp > 0.7) { drawWord(f, wd, lx + lw / 2 + S * 0.02, ly, lsz, { fill: pal.fg }); brackets(B, lx + lw / 2 + S * 0.02, ly, lw / 2 + S * 0.03, lsz * 0.62, S * 0.02, pal.a, S * 0.003); tag(f, hexStr(s2, 10, 0), lx, ly + lsz * 0.95, S * 0.02, pal.a, 0.8); } B.alpha(1);
    }
    const cue = Math.floor(beat / 4), lb = beat - cue * 4, w = pick(f, cue + 7), size = fit(wordEm(f, w), W * 0.8, H * 0.09), pdec = ease.io(tw(lb, 0, 1.4)); drawWord(f, decodeF(f, w, pdec, f.t, cue), W / 2, H * 0.88, size, { fill: mixHex(pal.a, pal.fg, pdec) });
    B.rect(W * 0.1, H * 0.88 + size * 0.7, W * 0.8 * ease.io(tw(lb, 0.2, 1.2)), S * 0.004, pal.a); tag(f, `NETWORK // ${N} NODES  ${seen.size} LINKS`, W * 0.06, H * 0.04, S * 0.024, pal.fg, 0.85);
  }
};

export const HACK: KTemplate[] = [ctos, breach, rain, net];
