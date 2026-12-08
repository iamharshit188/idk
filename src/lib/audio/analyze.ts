/**
 * Beat analysis for an uploaded track, in the style of Ellis (2007): an onset-strength envelope from half-wave
 * rectified log-spectral flux, a global tempo from its autocorrelation, then dynamic programming for the beat
 * sequence that lands on strong onsets while staying close to that tempo. Pure functions, no DOM: unit-testable.
 */
export interface Analysis {
  /** estimated tempo, beats per minute */ bpm: number;
  /** beat times in seconds, ascending */ beats: number[];
  /** index of the beat (0..3) that looks like the bar's downbeat */ downbeat: number;
  /** 0..1 loudness at LEVEL_HZ, for waveform and reactive energy */ level: Float32Array;
  /** false when no steady pulse was found (the grid is then a plain 120 bpm one) */ confident: boolean;
  duration: number;
}
export const LEVEL_HZ = 30;
const TARGET_SR = 11025, N = 512, HOP = 128;

/** in-place radix-2 FFT of (re, im), length a power of two */
export function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

/** average-decimate to about TARGET_SR (a box filter is enough for onset work) */
function decimate(x: Float32Array, sr: number): { y: Float32Array; sr: number } {
  const f = Math.max(1, Math.round(sr / TARGET_SR)); if (f === 1) return { y: x, sr };
  const n = Math.floor(x.length / f), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < f; j++) s += x[i * f + j]; y[i] = s / f; }
  return { y, sr: sr / f };
}

/** onset strength per hop (full band and low band), and RMS level per hop. A generator: yields progress (0..1) every few hundred frames so callers can stay responsive. */
function* envelopes(x: Float32Array): Generator<number, { flux: Float32Array; low: Float32Array; rms: Float32Array }> {
  const frames = Math.max(0, Math.floor((x.length - N) / HOP) + 1), win = new Float32Array(N), re = new Float32Array(N), im = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const bins = N / 2, prev = new Float32Array(bins), flux = new Float32Array(frames), low = new Float32Array(frames), rms = new Float32Array(frames);
  const lowBins = Math.max(2, Math.round((150 / (TARGET_SR / 2)) * bins));
  for (let f = 0; f < frames; f++) {
    let e = 0; for (let i = 0; i < N; i++) { const v = x[f * HOP + i]; e += v * v; re[i] = v * win[i]; im[i] = 0; } rms[f] = Math.sqrt(e / N);
    fft(re, im); let s = 0, sl = 0;
    for (let b = 1; b < bins; b++) { const m = Math.log1p(60 * Math.hypot(re[b], im[b])), d = m - prev[b]; prev[b] = m; if (d > 0) { s += d; if (b < lowBins) sl += d; } }
    flux[f] = s / bins; low[f] = sl / lowBins;
    if (f % 1500 === 1499) yield f / frames;
  }
  return { flux, low, rms };
}

/** subtract a moving mean, rectify, scale to unit deviation */
function normalise(x: Float32Array, hopsPerSec: number) {
  const n = x.length, w = Math.max(3, Math.round(hopsPerSec * 0.6)), out = new Float32Array(n), cs = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cs[i + 1] = cs[i] + x[i];
  let ss = 0; for (let i = 0; i < n; i++) { const a = Math.max(0, i - w), b = Math.min(n, i + w + 1), v = Math.max(0, x[i] - (cs[b] - cs[a]) / (b - a)); out[i] = v; ss += v * v; }
  const sd = Math.sqrt(ss / Math.max(1, n)) || 1; for (let i = 0; i < n; i++) out[i] /= sd; return out;
}

/** autocorrelation tempo with a log-normal preference around 120 bpm; returns the beat period in hops (fractional) or 0 */
function tempoPeriod(o: Float32Array, hopsPerSec: number) {
  const lagMin = Math.max(2, Math.floor((hopsPerSec * 60) / 190)), lagMax = Math.min(o.length >> 1, Math.ceil((hopsPerSec * 60) / 55)); if (lagMax <= lagMin + 2) return 0;
  const ac = new Float64Array(lagMax + 2), tau0 = hopsPerSec * 0.5; // 120 bpm
  for (let l = lagMin - 1; l <= lagMax + 1; l++) { let s = 0; for (let i = l; i < o.length; i++) s += o[i] * o[i - l]; ac[l] = s / (o.length - l); }
  let best = 0, bl = 0;
  for (let l = lagMin; l <= lagMax; l++) {
    // a pulse is also strong at twice its period: reward that, so 60 vs 120 is decided by the prior
    const lg = Math.log2(l / tau0), prior = Math.exp(-0.5 * (lg / 0.9) ** 2), v = (ac[l] + 0.5 * (ac[l * 2] || 0)) * prior; if (v > best) { best = v; bl = l; }
  }
  if (!bl || best <= 0) return 0;
  const a = ac[bl - 1], b = ac[bl], c = ac[bl + 1], d = a - 2 * b + c; return bl + (d < 0 ? (0.5 * (a - c)) / d : 0);
}

/** Ellis dynamic programming: best beat sequence for onset strength o and beat period `per` (in hops) */
function trackBeats(o: Float32Array, per: number, tight = 100) {
  const n = o.length, score = new Float64Array(n), back = new Int32Array(n).fill(-1), lo = Math.max(1, Math.round(per / 2)), hi = Math.round(per * 2);
  for (let i = 0; i < n; i++) {
    let bs = i < per ? 0 : -1e18, bj = -1; // a beat may be the first one only early in the track
    for (let l = lo; l <= hi; l++) { const j = i - l; if (j < 0) break; const v = score[j] - tight * Math.log(l / per) ** 2; if (v > bs) { bs = v; bj = j; } }
    score[i] = o[i] + (bj < 0 && bs <= 0 ? 0 : bs); back[i] = bj;
  }
  // start the backtrace from the best-scoring of the last beat period
  let end = Math.max(0, n - Math.ceil(per)), bv = -1e18; for (let i = end; i < n; i++) if (score[i] > bv) { bv = score[i]; end = i; }
  const idx: number[] = []; for (let i = end; i >= 0; i = back[i]) { idx.push(i); if (back[i] < 0) break; } return idx.reverse();
}

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

/** the fallback grid: a steady 120 bpm from the start */
const plain = (duration: number, level: Float32Array): Analysis => { const beats: number[] = []; for (let t = 0; t < duration; t += 0.5) beats.push(t); return { bpm: 120, beats, downbeat: 0, level, confident: false, duration }; };

/** the whole analysis as a generator over already decimated mono samples (rate dsr) */
function* analysis(y: Float32Array, dsr: number, duration: number): Generator<number, Analysis> {
  const hps = dsr / HOP, { flux, low, rms } = yield* envelopes(y);
  // level: RMS resampled to LEVEL_HZ and scaled by a high percentile so a quiet master still moves
  const lv = new Float32Array(Math.max(1, Math.ceil(duration * LEVEL_HZ)));
  for (let i = 0; i < lv.length; i++) { const a = Math.floor((i / LEVEL_HZ) * hps), b = Math.max(a + 1, Math.floor(((i + 1) / LEVEL_HZ) * hps)); let m = 0; for (let j = a; j < b && j < rms.length; j++) m = Math.max(m, rms[j]); lv[i] = m; }
  const sorted = Float32Array.from(lv).sort(), p95 = sorted[Math.floor(sorted.length * 0.95)] || 1e-6; for (let i = 0; i < lv.length; i++) lv[i] = Math.min(1, lv[i] / p95);
  if (flux.length < hps * 4) return plain(duration, lv);
  const o = normalise(flux, hps), per = tempoPeriod(o, hps); if (!per) return plain(duration, lv);
  const idx = trackBeats(o, per); if (idx.length < 6) return plain(duration, lv);
  // a track with no real pulse still yields a grid, but its onsets are weak; say so
  let sum = 0; for (const i of idx) sum += o[i]; const mean = sum / idx.length;
  const beats = idx.map(i => (i * HOP + N / 2) / dsr + 0.01), ivs: number[] = []; for (let i = 1; i < beats.length; i++) ivs.push(beats[i] - beats[i - 1]);
  const bpm = 60 / median(ivs);
  // downbeat: the phase of four whose beats carry the most low-frequency attack (kick), with a small preference for the earliest
  const ln = normalise(low, hps), ph = [0, 0, 0, 0], cn = [0, 0, 0, 0]; idx.forEach((fi, k) => { ph[k % 4] += ln[fi] + 0.25 * o[fi]; cn[k % 4]++; });
  let down = 0, bv = -1; for (let p = 0; p < 4; p++) { const v = ph[p] / Math.max(1, cn[p]); if (v > bv * 1.02) { bv = v; down = p; } }
  return { bpm: Math.min(200, Math.max(40, bpm)), beats, downbeat: down, level: lv, confident: mean > 0.35, duration };
}
const drain = <T>(g: Generator<number, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
const MAX_SECONDS = 600; // the same ceiling as loadTrack, so the analysis never covers less than the waveform

/** analyse mono samples at sample rate sr (tracks are capped at 10 minutes) */
export function analyseSamples(samples: Float32Array, sr: number): Analysis {
  const capped = samples.length > sr * MAX_SECONDS ? samples.subarray(0, Math.floor(sr * MAX_SECONDS)) : samples, { y, sr: dsr } = decimate(capped, sr);
  return drain(analysis(y, dsr, capped.length / sr));
}
/** analyse decoded channels without ever building a full-rate mono copy; awaits between chunks so the page stays alive */
export async function analyseChannels(ch: Float32Array[], sr: number, onProgress?: (p: number) => void): Promise<Analysis> {
  const len = Math.min(ch[0]?.length ?? 0, Math.floor(sr * MAX_SECONDS)), f = Math.max(1, Math.round(sr / TARGET_SR)), n = Math.floor(len / f), y = new Float32Array(n), inv = 1 / (f * Math.max(1, ch.length));
  for (let i = 0; i < n; i++) { let s = 0; for (const c of ch) for (let j = 0; j < f; j++) s += c[i * f + j]; y[i] = s * inv; }
  const g = analysis(y, sr / f, len / sr); let last = 0;
  for (;;) { const r = g.next(); if (r.done) { onProgress?.(1); return r.value; } if (r.value - last >= 0.05) { last = r.value; onProgress?.(r.value); } await new Promise<void>(res => setTimeout(res, 0)); }
}

/** mix an AudioBuffer-like object down to mono */
export function monoOf(ch: Float32Array[]): Float32Array {
  if (ch.length === 1) return ch[0]; const n = ch[0].length, out = new Float32Array(n);
  for (const c of ch) for (let i = 0; i < n; i++) out[i] += c[i] / ch.length; return out;
}
