/**
 * Locking the picture to an uploaded track. The engine is a pure function of "grid time" (beat k happens at k * spb).
 * A track's real beats are not on that grid, so the warp maps track time onto it piecewise-linearly: the k-th detected
 * beat lands exactly on grid beat k, and everything between is interpolated. Words therefore hit when the music hits.
 */
import { K_MAX_LYRIC_TEXT } from './config';
export interface Warp { (tau: number): number }

/** beats: detected beat times (s, ascending); downbeat/nudge: which beat is the bar start; spb: seconds per beat of the grid the templates run on */
export function makeWarp(raw: readonly number[], downbeat: number, nudge: number, spb: number): Warp {
  const beats: number[] = []; for (const b of [...raw].filter(Number.isFinite).sort((a, c) => a - c)) if (!beats.length || b - beats[beats.length - 1] > 1e-3) beats.push(b); // finite, ascending, no zero gaps
  const n = beats.length, shift = (((downbeat + nudge) % 4) + 4) % 4;
  if (n < 2) return tau => Math.max(0, tau);
  const first = beats[1] - beats[0], last = beats[n - 1] - beats[n - 2];
  return tau => {
    let g: number;
    if (tau <= beats[0]) g = (tau - beats[0]) / first;
    else if (tau >= beats[n - 1]) g = n - 1 + (tau - beats[n - 1]) / last;
    else { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (beats[m] <= tau) lo = m; else hi = m; } g = lo + (tau - beats[lo]) / (beats[hi] - beats[lo]); }
    return (g - shift) * spb;
  };
}

/** loudness (0..1) of the track at time tau, linearly interpolated from the analysis envelope */
export function levelAt(level: Float32Array, hz: number, tau: number) {
  if (!level.length) return 0; const x = Math.max(0, tau) * hz, i = Math.min(level.length - 1, Math.floor(x)), j = Math.min(level.length - 1, i + 1), u = x - Math.floor(x); return level[i] + (level[j] - level[i]) * u;
}
/** the energy multiplier a loudness gives: quiet passages calm the picture, loud ones push it (smoothed by the caller if needed) */
export const energyOf = (lv: number) => 0.8 + 0.5 * Math.max(0, Math.min(1, lv));

/**
 * Lyric timing. `starts[i]` is the second word i begins on the track. A template shows word i during grid beats [i*cue, (i+1)*cue), so the
 * warp lays each word's window onto the time between its start and the next word's start: the word lands exactly when it is sung.
 * Inside a window the grid runs at the natural rate clamped to 0.25..4x (so pulses never crawl or blur), and holds at the window end
 * when the word is held longer than that allows; the next word then snaps in on its own start.
 */
export function makeLyricWarp(starts: readonly number[], cue: number, spb: number): Warp {
  const n = starts.length, win = Math.max(1e-3, cue * spb); if (n < 1) return tau => Math.max(0, tau);
  const gaps: number[] = []; for (let i = 1; i < n; i++) gaps.push(starts[i] - starts[i - 1]); gaps.sort((a, b) => a - b);
  const tail = Math.min(3, Math.max(0.4, gaps.length ? gaps[gaps.length >> 1] : 1));
  return tau => {
    if (!(tau > starts[0])) return 0;
    let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= tau) lo = m; else hi = m - 1; }
    const end = lo + 1 < n ? starts[lo + 1] : starts[lo] + tail, dur = Math.max(1e-3, end - starts[lo]), slope = Math.min(4, Math.max(0.25, win / dur));
    return lo * win + Math.min(win * 0.999, (tau - starts[lo]) * slope);
  };
}

/** make start times strictly increasing: equal or backwards stamps are pushed forward so every word gets a moment of its own (the lyric warp only shows the last word of a tie) */
export function spreadStarts(a: readonly number[], gap = 0.08): number[] { const o: number[] = []; for (let i = 0; i < a.length; i++) o.push(i ? Math.round(Math.max(a[i], o[i - 1] + gap) * 1000) / 1000 : a[i]); return o; }

export interface Lrc { text: string; lyr: number[]; timed: boolean; words: number; clipped: boolean }
const STAMP = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g, WORD_STAMP = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g, HAS_LETTER = /[\p{L}\p{N}]/u;
const secs = (m: string, s: string, f?: string) => Number(m) * 60 + Number(s) + (f ? Number(f) / 10 ** f.length : 0);
/** Reads LRC (line stamps `[01:23.45]`, optional word stamps `<01:23.80>`) or plain text. Timed words come back with one start time each; plain text has none. */
export function parseLrc(input: string, maxWords = 240): Lrc {
  const lines: { t: number; text: string; t0: number }[] = []; let timed = false, offset = 0; const plain: string[] = [];
  for (const raw of String(input).slice(0, 60000).split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue;
    const om = /^\[offset\s*:\s*([+-]?\d+)\s*\]/i.exec(line); if (om) { offset = Number(om[1]) / 1000; continue; }
    if (/^\[(?:ar|ti|al|au|by|length|re|ve)\s*:[^\]]*\]/i.test(line) || /^\[#[^\]]*\]/.test(line)) continue;
    const head = /^(?:\s*\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+/.exec(line), stamps = head ? [...head[0].matchAll(STAMP)] : [];
    if (stamps.length && head) { timed = true; const body = line.slice(head[0].length).replace(STAMP, (_m, a, b, c) => `<${a}:${b}${c ? '.' + c : ''}>`).trim(); const st = stamps.map(m => secs(m[1], m[2], m[3])), ws = [...body.matchAll(WORD_STAMP)], w0 = ws.length ? secs(ws[0][1], ws[0][2], ws[0][3]) : st[0], t0 = st.reduce((a, b) => (Math.abs(b - w0) < Math.abs(a - w0) ? b : a)); // word stamps belong to the line stamp nearest them; the other repeats shift with theirs
      for (const m of stamps.slice(0, 4)) lines.push({ t: secs(m[1], m[2], m[3]), text: body, t0 }); }
    else plain.push(line.replace(/\[[^\]]*\]/g, ' '));
  }
  if (!timed) { const all = plain.join(' ').split(/\s+/).filter(w => HAS_LETTER.test(w)); let n = Math.min(all.length, maxWords), chars = 0; for (let i = 0; i < n; i++) { chars += [...all[i]].length + (i ? 1 : 0); if (chars > K_MAX_LYRIC_TEXT) { n = i; break; } } return { text: all.slice(0, n).join(' '), lyr: [], timed: false, words: n, clipped: all.length > n }; }
  lines.sort((a, b) => a.t - b.t); const words: string[] = [], lyr: number[] = []; let clipped = false;
  lines.forEach((ln, i) => {
    const next = i + 1 < lines.length ? lines[i + 1].t : ln.t + 4, span = Math.min(6, Math.max(0.4, next - ln.t));
    const enhanced = [...ln.text.matchAll(WORD_STAMP)];
    if (enhanced.length) { // `<t>word` pairs: each word starts at its own stamp (words before the first stamp start with the line)
      const parts = ln.text.split(WORD_STAMP), pre = parts[0].trim(); let at = ln.t; const sh = ln.t - ln.t0; if (pre) for (const w of pre.split(/\s+/).filter(x => HAS_LETTER.test(x))) { words.push(w); lyr.push(at); }
      for (let j = 0; j < enhanced.length; j++) { at = secs(enhanced[j][1], enhanced[j][2], enhanced[j][3]) + sh; for (const w of (parts[1 + j * 4 + 3] ?? '').trim().split(/\s+/).filter(x => HAS_LETTER.test(x))) { words.push(w); lyr.push(at); } }
      return;
    }
    const toks = ln.text.split(/\s+/).filter(x => HAS_LETTER.test(x)); if (!toks.length) return; const weight = toks.map(w => [...w].length + 1), sum = weight.reduce((a, b) => a + b, 0); let acc = 0;
    toks.forEach((w, j) => { words.push(w); lyr.push(ln.t + (acc / sum) * span); acc += weight[j]; });
  });
  // keep what the text box can hold: whole words only, so the text and the timings stay the same length
  let n = Math.min(words.length, maxWords), chars = 0; for (let i = 0; i < n; i++) { chars += [...words[i]].length + (i ? 1 : 0); if (chars > K_MAX_LYRIC_TEXT) { n = i; break; } }
  if (words.length > n) clipped = true; const w = words.slice(0, n), l = spreadStarts(lyr.slice(0, n).map(t => Math.max(0, t - offset)).map((t, i, a) => Math.max(t, i ? a[i - 1] : 0)));
  return { text: w.join(' '), lyr: l.map(t => Math.round(t * 1000) / 1000), timed: w.length > 0, words: w.length, clipped };
}
