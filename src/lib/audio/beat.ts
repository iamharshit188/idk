import type { PatternId } from '@/engine/kinetic/config';

/** Pure pattern data: 16 sixteenth-note steps per bar, each lane holds velocities (0 = silent). */
export type Lane = readonly number[];
export interface PatternDef { swing: number; kick: Lane; snare: Lane; clap: Lane; hat: Lane; open: Lane; bass: Readonly<Record<number, number>>; bassLen: number; bassGain: number }
const L = (spec: Record<number, number>): Lane => Array.from({ length: 16 }, (_, i) => spec[i] ?? 0);
const every = (v: number, from = 0, by = 1): Record<number, number> => { const o: Record<number, number> = {}; for (let i = from; i < 16; i += by) o[i] = v; return o; };
export type PlayId = Exclude<PatternId, 'off'>;
export const PATTERNS: Record<PlayId, PatternDef> = {
  kick: { swing: 0, kick: L({ 0: 1, 4: 1, 8: 1, 12: 1 }), snare: L({}), clap: L({ 4: 0.8, 12: 0.8 }), hat: L({ ...every(0.14, 0, 2), 2: 0, 6: 0, 10: 0, 14: 0 }), open: L({ 2: 0.4, 6: 0.4, 10: 0.4, 14: 0.4 }), bass: { 2: 0, 6: 0, 10: 0, 14: 7 }, bassLen: 2, bassGain: 0.8 },
  lofi: { swing: 0.17, kick: L({ 0: 1, 7: 0.75, 10: 0.85 }), snare: L({ 4: 0.8, 12: 0.8 }), clap: L({}), hat: L({ ...every(0.3, 0, 2), 2: 0.2, 6: 0.2, 10: 0.2, 14: 0.2, 15: 0.12 }), open: L({}), bass: { 0: 0, 6: 7, 10: 3 }, bassLen: 5, bassGain: 0.9 },
  house: { swing: 0, kick: L({ 0: 1, 4: 1, 8: 1, 12: 1 }), snare: L({}), clap: L({ 4: 0.85, 12: 0.85 }), hat: L({ ...every(0.2, 0, 2), 2: 0, 6: 0, 10: 0, 14: 0, 15: 0.15 }), open: L({ 2: 0.5, 6: 0.5, 10: 0.5, 14: 0.5 }), bass: { 2: 0, 3: 0, 6: 0, 10: 12, 14: 7 }, bassLen: 1.6, bassGain: 0.85 },
  trap: { swing: 0, kick: L({ 0: 1, 3: 0.7, 10: 0.9 }), snare: L({ 8: 1 }), clap: L({ 8: 0.6 }), hat: L({ 0: 0.3, 2: 0.3, 4: 0.3, 6: 0.3, 7: 0.22, 8: 0.3, 10: 0.3, 12: 0.3, 13: 0.2, 14: 0.3, 15: 0.25 }), open: L({ 11: 0.35 }), bass: { 0: 0, 10: -5 }, bassLen: 7, bassGain: 1 },
  broken: { swing: 0.08, kick: L({ 0: 1, 6: 0.8, 10: 0.9, 13: 0.5 }), snare: L({ 4: 0.9, 12: 0.9, 15: 0.35 }), clap: L({}), hat: L({ ...every(0.24, 0, 2), 3: 0.15, 9: 0.15, 15: 0.15 }), open: L({ 14: 0.4 }), bass: { 0: 0, 3: 0, 8: 7, 11: 5 }, bassLen: 3, bassGain: 0.85 }
};
/** root of the bass for each bar of a four-bar minor loop, in semitones above A1 */
export const BASS_PROG = [0, -2, -4, -2] as const;
export const BASS_ROOT_HZ = 55;
export interface Hit { kick: number; snare: number; clap: number; hat: number; open: number; bass: number | null; bassHz: number; bassLen: number }
/** what plays on global sixteenth-note step `i` (0 = first step of the first bar) */
export function hitsAt(id: PlayId, i: number): Hit {
  const p = PATTERNS[id], s = ((i % 16) + 16) % 16, bar = Math.floor(i / 16), root = BASS_PROG[((bar % 4) + 4) % 4], off = p.bass[s];
  return { kick: p.kick[s], snare: p.snare[s], clap: p.clap[s], hat: p.hat[s], open: p.open[s], bass: off ?? null, bassHz: off == null ? 0 : BASS_ROOT_HZ * Math.pow(2, (root + off) / 12), bassLen: p.bassLen };
}
export const stepSeconds = (bpm: number) => 60 / bpm / 4;
/** time of global step i on the track timeline, with swing on odd steps */
export const stepTime = (id: PlayId, bpm: number, i: number) => i * stepSeconds(bpm) + (i % 2 === 1 ? PATTERNS[id].swing * stepSeconds(bpm) : 0);

type Ctx = BaseAudioContext;
/** Drum machine + bass, all synthesised. One class owns the transport: audio hits and the visual clock share the AudioContext time, so picture and sound stay locked. */
export class Beat {
  private ctx: Ctx | null = null; private out!: GainNode; private dest: MediaStreamAudioDestinationNode | null = null; private noise: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null; private next = 0; private t0 = 0; private offset = 0; private perf0 = 0; private id: PlayId | null = null;
  bpm = 120; playing = false; volume = 0.7;
  constructor(private factory?: () => Ctx) {}
  private ensure(): Ctx | null {
    if (this.ctx) return this.ctx;
    let c: Ctx;
    if (this.factory) c = this.factory();
    else { if (typeof window === 'undefined') return null; const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!AC) return null; c = new AC(); }
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 6; comp.ratio.value = 14; comp.attack.value = 0.002; comp.release.value = 0.18;
    this.out = c.createGain(); this.out.gain.value = this.volume * 0.7; this.out.connect(comp).connect(c.destination);
    if (typeof (c as AudioContext).createMediaStreamDestination === 'function') { this.dest = (c as AudioContext).createMediaStreamDestination(); comp.connect(this.dest); }
    this.ctx = c; return c;
  }
  /** audio of this transport as a stream (for video recording); null before the first play or where unsupported */
  stream(): MediaStream | null { return this.dest ? this.dest.stream : null; }
  /** call from a user gesture. `atSec` resumes inside the loop. */
  start(bpm: number, pattern: PatternId, volume: number, atSec = 0) {
    this.stopTimer(); this.bpm = bpm; this.volume = volume; this.id = pattern === 'off' ? null : pattern;
    const c = this.ensure(); this.offset = atSec; this.perf0 = performance.now(); this.playing = true;
    if (!c) return; if (!this.factory && (c as AudioContext).state === 'suspended') void (c as AudioContext).resume();
    this.out.gain.setTargetAtTime(volume * 0.7, c.currentTime, 0.02); this.t0 = c.currentTime + 0.06;
    this.next = Math.max(0, Math.ceil((atSec - 1e-6) / stepSeconds(bpm)));
    if (this.id && !this.factory) { this.pump(); this.timer = setInterval(() => this.pump(), 40); }
  }
  stop() { this.stopTimer(); this.playing = false; }
  private stopTimer() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.out.gain.setTargetAtTime(v * 0.7, this.ctx.currentTime, 0.02); }
  /** seconds into the track as the listener hears it; null when stopped */
  time(): number | null {
    if (!this.playing) return null; const c = this.ctx;
    if (c && (this.factory || (c as AudioContext).state === 'running')) { const lat = Math.min(0.25, ((c as AudioContext).outputLatency || 0) + ((c as AudioContext).baseLatency || 0)); return Math.max(0, c.currentTime - this.t0 - lat + this.offset); }
    return (performance.now() - this.perf0) / 1000 + this.offset;
  }
  private pump() {
    const c = this.ctx; if (!c || !this.id) return;
    while (this.t0 + stepTime(this.id, this.bpm, this.next) - this.offset < c.currentTime + 0.25) { const t = this.t0 + stepTime(this.id, this.bpm, this.next) - this.offset; if (t >= c.currentTime - 0.01) this.hit(c, this.id, this.next, t); this.next++; }
  }
  /** schedule `bars` bars from time 0 on the injected context (offline rendering and tests) */
  renderBars(pattern: PlayId, bpm: number, bars: number, volume = 0.7, t0 = 0.05) {
    const c = this.ensure(); if (!c) return; this.bpm = bpm; this.out.gain.value = volume * 0.7;
    for (let i = 0; i < bars * 16; i++) this.hit(c, pattern, i, t0 + stepTime(pattern, bpm, i));
  }
  private nz(c: Ctx) { if (!this.noise || this.noise.sampleRate !== c.sampleRate) { const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = b; } return this.noise; }
  private env(c: Ctx, t: number, peak: number, dec: number, att = 0.001) { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dec); return g; }
  private burst(c: Ctx, t: number, type: BiquadFilterType, freq: number, q: number, peak: number, dec: number) { const s = c.createBufferSource(); s.buffer = this.nz(c); const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; s.connect(f).connect(this.env(c, t, peak, dec)).connect(this.out); s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.05); }
  private hit(c: Ctx, id: PlayId, step: number, t: number) {
    const h = hitsAt(id, step), sw = stepSeconds(this.bpm);
    if (h.kick) { const o = c.createOscillator(), g = this.env(c, t, 0.95 * h.kick, 0.3); o.frequency.setValueAtTime(155, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.35); this.burst(c, t, 'lowpass', 2200, 0.5, 0.18 * h.kick, 0.012); }
    if (h.snare) { this.burst(c, t, 'bandpass', 1900, 0.8, 0.5 * h.snare, 0.17); const o = c.createOscillator(), g = this.env(c, t, 0.3 * h.snare, 0.11); o.type = 'triangle'; o.frequency.setValueAtTime(205, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.14); }
    if (h.clap) for (const d of [0, 0.011, 0.023]) this.burst(c, t + d, 'bandpass', 1300, 1.1, 0.34 * h.clap, d === 0.023 ? 0.14 : 0.03);
    if (h.hat) this.burst(c, t, 'highpass', 7200, 0.7, 0.2 * h.hat, 0.045);
    if (h.open) this.burst(c, t, 'highpass', 6800, 0.7, 0.2 * h.open, 0.24);
    if (h.bass != null) { const len = h.bassLen * sw, g = this.env(c, t, 0.36 * PATTERNS[id].bassGain, len, 0.006), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = h.bassHz; const o2 = c.createOscillator(); o2.frequency.value = h.bassHz; o.connect(lp); o2.connect(lp); lp.connect(g).connect(this.out); o.start(t); o2.start(t); o.stop(t + len + 0.05); o2.stop(t + len + 0.05); }
  }
  dispose() { this.stopTimer(); this.playing = false; if (this.ctx && 'close' in this.ctx) void (this.ctx as AudioContext).close(); this.ctx = null; this.dest = null; }
}
