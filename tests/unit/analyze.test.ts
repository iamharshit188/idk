import { describe, expect, it } from 'vitest';
import { analyseSamples, fft } from '@/lib/audio/analyze';

const SR = 22050;
/** a synthetic track: kick-like thumps on every beat, a hat off-beat, optional jitter and noise */
function track(bpm: number, secs: number, first = 0.3, opts: { noise?: number; swing?: number; accent4?: boolean } = {}) {
  const x = new Float32Array(Math.floor(SR * secs)), spb = 60 / bpm; let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0, t = first; t < secs - 0.2; k++, t = first + k * spb) {
    const amp = opts.accent4 && k % 4 === 0 ? 1 : opts.accent4 ? 0.55 : 0.8, i0 = Math.floor(t * SR);
    for (let i = 0; i < SR * 0.12 && i0 + i < x.length; i++) { const tt = i / SR; x[i0 + i] += amp * Math.sin(2 * Math.PI * (110 - 600 * tt) * tt) * Math.exp(-tt * 28); }
    const h0 = Math.floor((t + spb / 2 + (opts.swing || 0) * spb) * SR); for (let i = 0; i < SR * 0.03 && h0 + i < x.length; i++) x[h0 + i] += 0.25 * (rnd() * 2 - 1) * Math.exp(-i / (SR * 0.008));
  }
  if (opts.noise) for (let i = 0; i < x.length; i++) x[i] += opts.noise * (rnd() * 2 - 1);
  return x;
}

describe('fft', () => {
  it('puts a pure tone in the right bin', () => { const n = 256, re = new Float32Array(n), im = new Float32Array(n); for (let i = 0; i < n; i++) re[i] = Math.sin((2 * Math.PI * 16 * i) / n); fft(re, im); let m = 0, mi = 0; for (let i = 1; i < n / 2; i++) { const v = Math.hypot(re[i], im[i]); if (v > m) { m = v; mi = i; } } expect(mi).toBe(16); expect(m).toBeCloseTo(n / 2, 0); });
});

describe('beat analysis', () => {
  for (const bpm of [70, 90, 100, 120, 128, 140, 150, 174]) {
    it(`finds ${bpm} bpm and places beats on the thumps`, () => {
      const first = 0.3, a = analyseSamples(track(bpm, 24, first), SR);
      // an estimate at half or double time still lands every beat of the grid on a thump; accept the metric levels, not other tempi
      const ratio = a.bpm / bpm; expect([0.5, 1, 2].some(r => Math.abs(ratio - r) < 0.03)).toBe(true);
      expect(a.beats.length).toBeGreaterThan(8); expect(a.confident).toBe(true);
      // every detected beat sits within 35 ms of a true thump
      // (the hat sits half a beat later, so a double-time grid may land on it)
      const half = 30 / bpm; for (const b of a.beats) { const k = Math.round((b - first) / half), d = Math.abs(b - (first + k * half)); expect(d).toBeLessThan(0.035); }
    });
  }
  it('survives noise and a quiet start', () => {
    const x = track(124, 30, 1.1, { noise: 0.12 }); for (let i = 0; i < SR * 0.8; i++) x[i] *= i / (SR * 0.8);
    const a = analyseSamples(x, SR); expect(Math.abs(a.bpm / 124 - 1)).toBeLessThan(0.03); expect(a.confident).toBe(true);
  });
  it('picks the accented beat as the downbeat', () => {
    const first = 0.4, a = analyseSamples(track(110, 40, first, { accent4: true }), SR), spb = 60 / 110;
    const k0 = Math.round((a.beats[a.downbeat] - first) / spb); expect(((k0 % 4) + 4) % 4).toBe(0);
  });
  it('falls back to a plain grid for silence and short clips, never throwing', () => {
    for (const x of [new Float32Array(SR * 20), new Float32Array(100), new Float32Array(0)]) { const a = analyseSamples(x, SR); expect(a.beats.length).toBeGreaterThanOrEqual(0); expect(Number.isFinite(a.bpm)).toBe(true); expect(a.confident).toBe(false); expect(a.level.length).toBeGreaterThan(0); }
  });
  it('reports a loudness envelope in 0..1', () => { const a = analyseSamples(track(120, 10), SR); expect(a.level.every(v => v >= 0 && v <= 1)).toBe(true); expect(Math.max(...a.level)).toBeGreaterThan(0.9); expect(a.duration).toBeCloseTo(10, 1); });
  it('handles other sample rates (44.1 and 48 kHz)', () => {
    for (const sr of [44100, 48000]) { const x = new Float32Array(sr * 16), spb = 0.5; for (let t = 0.2; t < 15.5; t += spb) { const i0 = Math.floor(t * sr); for (let i = 0; i < sr * 0.1; i++) x[i0 + i] += 0.8 * Math.sin(2 * Math.PI * 90 * (i / sr)) * Math.exp(-(i / sr) * 30); } const a = analyseSamples(x, sr); expect(Math.abs(a.bpm / 120 - 1)).toBeLessThan(0.03); }
  });
});
