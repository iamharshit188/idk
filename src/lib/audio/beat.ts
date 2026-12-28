import type { PatternId, MoodId, MixId } from '@/engine/kinetic/config';
import { mix as mixHash } from '@/engine/core/rng';
import { taper } from '@/lib/audio/music';

/** Pure pattern data: 16 sixteenth-note steps per bar, each lane holds velocities (0 = silent). */
export type Lane = readonly number[];
export type BassType = 'tri' | 'saw' | 'reese' | 'wub' | 'sub808' | 'sub';
export type KickType = 'punch' | 'hard' | 'deep' | 'soft';
export type SnareType = 'tight' | 'wide' | 'rim';
export interface PatternDef {
  swing: number; kick: Lane; snare: Lane; clap: Lane; hat: Lane; open: Lane; bass: Readonly<Record<number, number>>; bassLen: number; bassGain: number;
  rim: Lane; shaker: Lane; cow: Lane; stab: Lane; pluck: Lane; bell: Lane;
  bassType: BassType; kickType: KickType; snareType: SnareType;
  /** pad level 0..1 */ pad: number; mood: MoodId; /** snare roll + tom run on the last bar of every phrase */ fill: boolean; /** low boom on the phrase downbeat */ impact: boolean; /** natural tempo of the genre */ bpm: number;
}
const L = (spec: Record<number, number>): Lane => Array.from({ length: 16 }, (_, i) => spec[i] ?? 0);
const every = (v: number, from = 0, by = 1): Record<number, number> => { const o: Record<number, number> = {}; for (let i = from; i < 16; i += by) o[i] = v; return o; };
const Z = L({});
type Core = Pick<PatternDef, 'kick' | 'snare' | 'clap' | 'hat' | 'open' | 'bass' | 'bassLen' | 'bassGain'> & Partial<PatternDef>;
const D = (o: Core): PatternDef => ({ swing: 0, rim: Z, shaker: Z, cow: Z, stab: Z, pluck: Z, bell: Z, bassType: 'tri', kickType: 'punch', snareType: 'tight', pad: 0, mood: 'dark', fill: true, impact: false, bpm: 120, ...o });
export type PlayId = Exclude<PatternId, 'off'>;
export const PATTERNS: Record<PlayId, PatternDef> = {
  kick: D({ kick: L({ 0: 1, 4: 1, 8: 1, 12: 1 }), snare: Z, clap: L({ 4: 0.8, 12: 0.8 }), hat: L({ ...every(0.14, 0, 2), 2: 0, 6: 0, 10: 0, 14: 0 }), open: L({ 2: 0.4, 6: 0.4, 10: 0.4, 14: 0.4 }), bass: { 2: 0, 6: 0, 10: 0, 14: 7 }, bassLen: 2, bassGain: 0.8, bpm: 124, pad: 0.2 }),
  lofi: D({ swing: 0.17, kick: L({ 0: 1, 7: 0.75, 10: 0.85 }), snare: L({ 4: 0.8, 12: 0.8 }), clap: Z, hat: L({ ...every(0.3, 0, 2), 2: 0.2, 6: 0.2, 10: 0.2, 14: 0.2, 15: 0.12 }), open: Z, bass: { 0: 0, 6: 7, 10: 3 }, bassLen: 5, bassGain: 0.9, kickType: 'soft', rim: L({ 15: 0.3 }), bell: L({ 3: 0.4, 11: 0.3 }), pad: 0.55, mood: 'dream', bpm: 82 }),
  house: D({ kick: L({ 0: 1, 4: 1, 8: 1, 12: 1 }), snare: Z, clap: L({ 4: 0.85, 12: 0.85 }), hat: L({ ...every(0.2, 0, 2), 2: 0, 6: 0, 10: 0, 14: 0, 15: 0.15 }), open: L({ 2: 0.5, 6: 0.5, 10: 0.5, 14: 0.5 }), bass: { 2: 0, 3: 0, 6: 0, 10: 12, 14: 7 }, bassLen: 1.6, bassGain: 0.85, shaker: L(every(0.16, 1, 2)), stab: L({ 3: 0.6, 6: 0.45, 10: 0.6 }), pad: 0.3, mood: 'dream', bpm: 124 }),
  trap: D({ kick: L({ 0: 1, 3: 0.7, 10: 0.9 }), snare: L({ 8: 1 }), clap: L({ 8: 0.6 }), hat: L({ 0: 0.3, 2: 0.3, 4: 0.3, 6: 0.3, 7: 0.22, 8: 0.3, 10: 0.3, 12: 0.3, 13: 0.2, 14: 0.3, 15: 0.25 }), open: L({ 11: 0.35 }), bass: { 0: 0, 10: -5 }, bassLen: 7, bassGain: 1, bassType: 'sub808', kickType: 'deep', bell: L({ 0: 0.4, 6: 0.3 }), pad: 0.25, impact: true, bpm: 140 }),
  broken: D({ swing: 0.08, kick: L({ 0: 1, 6: 0.8, 10: 0.9, 13: 0.5 }), snare: L({ 4: 0.9, 12: 0.9, 15: 0.35 }), clap: Z, hat: L({ ...every(0.24, 0, 2), 3: 0.15, 9: 0.15, 15: 0.15 }), open: L({ 14: 0.4 }), bass: { 0: 0, 3: 0, 8: 7, 11: 5 }, bassLen: 3, bassGain: 0.85, pluck: L({ 0: 0.5, 3: 0.4, 6: 0.5, 9: 0.35, 12: 0.5 }), shaker: L(every(0.1, 1, 2)), pad: 0.25, mood: 'dorian', bpm: 112 }),
  techno: D({ kick: L({ 0: 1, 4: 1, 8: 1, 12: 1 }), snare: Z, clap: L({ 4: 0.6, 12: 0.6 }), hat: L({ ...every(0.13, 0, 2), 2: 0, 6: 0, 10: 0, 14: 0 }), open: L({ 2: 0.45, 6: 0.45, 10: 0.45, 14: 0.45 }), bass: { 2: 0, 6: 0, 10: 0, 14: 0 }, bassLen: 1.6, bassGain: 0.7, bassType: 'saw', kickType: 'hard', rim: L({ 7: 0.4, 15: 0.35 }), shaker: L(every(0.15, 1, 2)), stab: L({ 3: 0.5, 9: 0.4, 13: 0.35 }), pad: 0.18, mood: 'dark', bpm: 128 }),
  dnb: D({ kick: L({ 0: 1, 10: 0.9 }), snare: L({ 4: 1, 12: 1, 7: 0.25, 15: 0.3 }), clap: Z, hat: L({ ...every(0.2, 0, 2), 3: 0.12, 11: 0.12 }), open: L({ 14: 0.3 }), bass: { 0: 0, 6: 7, 10: 0 }, bassLen: 6, bassGain: 0.8, bassType: 'reese', rim: L({ 13: 0.3 }), shaker: L(every(0.09, 1, 2)), pad: 0.22, mood: 'dark', bpm: 172 }),
  boombap: D({ swing: 0.14, kick: L({ 0: 1, 7: 0.7, 10: 0.85 }), snare: L({ 4: 0.9, 12: 0.9 }), clap: Z, hat: L(every(0.3, 0, 2)), open: L({ 14: 0.3 }), bass: { 0: 0, 7: 0, 10: 3 }, bassLen: 5, bassGain: 0.9, snareType: 'wide', rim: L({ 15: 0.3 }), pluck: L({ 2: 0.45, 7: 0.4, 11: 0.45 }), pad: 0.2, mood: 'dorian', bpm: 90 }),
  garage: D({ swing: 0.2, kick: L({ 0: 1, 10: 0.85 }), snare: L({ 4: 0.5, 12: 0.5 }), clap: L({ 4: 0.8, 12: 0.8 }), hat: L(every(0.2, 0, 2)), open: L({ 14: 0.35 }), bass: { 3: 0, 7: 0, 10: 5, 14: 3 }, bassLen: 2, bassGain: 0.9, bassType: 'sub', rim: L({ 6: 0.45, 15: 0.4 }), shaker: L({ 3: 0.3, 7: 0.3, 11: 0.3, 15: 0.3 }), stab: L({ 3: 0.55, 6: 0.4, 11: 0.5 }), pad: 0.3, mood: 'dream', bpm: 132 }),
  dembow: D({ kick: L({ 0: 0.9, 4: 0.9, 8: 0.9, 12: 0.9 }), snare: L({ 3: 0.85, 6: 0.7, 11: 0.85, 14: 0.7 }), clap: Z, hat: L(every(0.2, 0, 2)), open: Z, bass: { 0: 0, 3: 0, 6: 5, 8: 0, 11: 0, 14: 7 }, bassLen: 2, bassGain: 0.9, bassType: 'sub', cow: L({ 7: 0.3, 15: 0.3 }), pluck: L({ 2: 0.35, 6: 0.3, 10: 0.35, 14: 0.3 }), pad: 0.15, mood: 'dorian', bpm: 96 }),
  synthwave: D({ kick: L({ 0: 1, 8: 1, 10: 0.6 }), snare: L({ 4: 0.9, 12: 0.9 }), clap: L({ 4: 0.5, 12: 0.5 }), hat: L({ ...every(0.2, 0, 2), ...every(0.09, 1, 2) }), open: L({ 6: 0.3, 14: 0.3 }), bass: every(0, 0, 2), bassLen: 1.7, bassGain: 0.65, bassType: 'saw', snareType: 'wide', pluck: L(every(0.3, 0, 2)), pad: 0.55, mood: 'dream', impact: true, bpm: 104 }),
  halftime: D({ kick: L({ 0: 1, 7: 0.8, 11: 0.6 }), snare: L({ 8: 1 }), clap: L({ 8: 0.7 }), hat: L({ ...every(0.2, 0, 2), 13: 0.2, 14: 0.25, 15: 0.3 }), open: L({ 10: 0.3 }), bass: { 0: 0, 10: 3 }, bassLen: 7, bassGain: 0.75, bassType: 'wub', kickType: 'deep', snareType: 'wide', pad: 0.2, mood: 'dark', impact: true, bpm: 140 }),
  phonk: D({ kick: L({ 0: 1, 3: 0.8, 6: 0.9, 10: 0.7, 12: 0.55 }), snare: L({ 4: 0.9, 12: 0.9 }), clap: L({ 4: 0.7, 12: 0.7 }), hat: L({ ...every(0.2, 0, 2), 7: 0.25, 15: 0.3 }), open: L({ 14: 0.3 }), bass: { 0: 0, 6: -2, 10: -5 }, bassLen: 5, bassGain: 1, bassType: 'sub808', kickType: 'hard', snareType: 'wide', cow: L({ 0: 0.7, 3: 0.6, 6: 0.7, 8: 0.55, 10: 0.7, 12: 0.55, 14: 0.5 }), pad: 0.3, mood: 'dark', impact: true, bpm: 140 }),
  afrobeat: D({ swing: 0.06, kick: L({ 0: 0.9, 6: 0.7, 10: 0.8 }), snare: Z, clap: L({ 4: 0.7, 12: 0.7 }), hat: L(every(0.15, 0, 2)), open: L({ 14: 0.3 }), bass: { 0: 0, 3: 0, 7: -2, 10: 0, 14: 3 }, bassLen: 2.5, bassGain: 0.9, bassType: 'sub', rim: L({ 3: 0.6, 7: 0.5, 11: 0.6, 14: 0.5 }), shaker: L(every(0.2, 1, 2)), cow: L({ 6: 0.3, 14: 0.3 }), pluck: L({ 2: 0.5, 5: 0.4, 8: 0.5, 11: 0.45, 14: 0.4 }), pad: 0.2, mood: 'bright', bpm: 108 }),
  jersey: D({ kick: L({ 0: 1, 3: 0.9, 6: 0.8, 8: 1, 11: 0.9, 14: 0.8 }), snare: Z, clap: L({ 4: 0.9, 12: 0.9 }), hat: L(every(0.2, 0, 2)), open: L({ 2: 0.3, 10: 0.3 }), bass: { 0: 0, 8: -2, 11: 0 }, bassLen: 3, bassGain: 0.95, bassType: 'sub808', kickType: 'punch', stab: L({ 0: 0.5, 6: 0.4, 10: 0.5 }), shaker: L(every(0.15, 1, 2)), pad: 0.2, mood: 'bright', bpm: 140 }),
  electro: D({ kick: L({ 0: 1, 7: 0.8, 10: 0.9 }), snare: L({ 4: 1, 12: 1 }), clap: L({ 4: 0.7, 12: 0.7 }), hat: L(every(0.18, 0, 2)), open: L({ 6: 0.3, 14: 0.4 }), bass: { 0: 0, 3: 0, 6: 7, 7: 0, 10: 3, 14: 0 }, bassLen: 1.2, bassGain: 0.75, bassType: 'saw', kickType: 'hard', rim: L({ 2: 0.35, 9: 0.3, 15: 0.3 }), stab: L({ 3: 0.5, 11: 0.5 }), pad: 0.2, mood: 'dorian', bpm: 128 }),
  reggae: D({ swing: 0.1, kick: L({ 8: 1 }), snare: L({ 8: 0.65 }), snareType: 'rim', clap: Z, hat: L(every(0.2, 0, 2)), open: L({ 14: 0.3 }), bass: { 0: 0, 3: 0, 8: -5, 11: -5, 14: -2 }, bassLen: 3, bassGain: 0.9, bassType: 'sub', kickType: 'soft', rim: L({ 4: 0.3, 12: 0.3 }), stab: L({ 2: 0.6, 6: 0.6, 10: 0.6, 14: 0.6 }), shaker: L(every(0.12, 1, 2)), pad: 0.2, mood: 'dorian', fill: false, bpm: 76 }),
  trance: D({ kick: L({ 0: 1, 4: 1, 8: 1, 12: 1 }), snare: Z, clap: L({ 4: 0.7, 12: 0.7 }), hat: L({ 2: 0.55, 6: 0.55, 10: 0.55, 14: 0.55 }), open: L({ 2: 0.5, 6: 0.5, 10: 0.5, 14: 0.5 }), bass: { 2: 0, 3: 0, 5: 0, 6: 0, 7: 0, 9: 0, 10: 0, 11: 0, 13: 0, 14: 0, 15: 0 }, bassLen: 0.8, bassGain: 0.55, bassType: 'saw', kickType: 'hard', pluck: L({ 0: 0.5, 2: 0.4, 3: 0.35, 6: 0.5, 8: 0.4, 10: 0.45, 11: 0.35, 14: 0.5 }), pad: 0.85, mood: 'bright', impact: true, bpm: 138 }),
  ambient: D({ kick: L({ 0: 0.55 }), snare: Z, clap: L({ 8: 0.6 }), hat: Z, open: Z, bass: { 0: 0 }, bassLen: 15, bassGain: 0.7, bassType: 'sub', kickType: 'soft', shaker: L(every(0.08, 2, 4)), bell: L({ 0: 0.5, 6: 0.35, 10: 0.4, 13: 0.3 }), pad: 0.9, mood: 'dream', fill: false, impact: true, bpm: 72 })
};

/** chord progressions, root semitones against the tonic for each bar of a four-bar phrase, and whether each chord is minor */
export const MOOD_PROG: Record<MoodId, { roots: readonly number[]; minor: readonly boolean[] }> = {
  dark: { roots: [0, -4, 3, -2], minor: [true, false, false, false] },
  dream: { roots: [0, 3, -4, -2], minor: [true, false, false, false] },
  bright: { roots: [0, -5, -3, 5], minor: [false, false, true, false] },
  dorian: { roots: [0, 5, 3, -2], minor: [true, false, false, false] }
};
export const BASS_ROOT_HZ = 55;
export interface Vary { mood?: MoodId | 'auto'; key?: number; mix?: MixId; seed?: number }
const hash = (a: number, b: number, c: number) => (mixHash(a, b, c) >>> 0) / 4294967296;
export interface Hit {
  kick: number; snare: number; clap: number; hat: number; open: number; rim: number; shaker: number; cow: number; bass: number | null; bassHz: number; bassLen: number;
  /** chord tones (Hz) when a stab lands, else null */ stab: number[] | null; /** arp note (Hz) */ pluck: number | null; /** bell note (Hz) */ bell: number | null;
  /** chord tones (Hz) of this bar, on the first step of every bar */ pad: number[] | null;
  /** 0..1 snare roll amount on the last steps of a phrase's last bar */ roll: number; /** a tom lands (Hz) */ tom: number | null;
  /** crash + boom on the first step of a phrase */ crash: boolean; /** the riser starts: first step of a phrase's last bar */ riser: boolean;
}
const NOCHORD: number[] = [];
const chordOf = (mood: MoodId, bar: number, key: number, base: number) => {
  const m = MOOD_PROG[mood], b = ((bar % 4) + 4) % 4, root = m.roots[b] + key, iv = m.minor[b] ? [0, 3, 7, 10] : [0, 4, 7, 11];
  return iv.map(i => base * Math.pow(2, (root + i) / 12));
};
/** what plays on global sixteenth-note step `i` (0 = first step of the first bar) */
export function hitsAt(id: PlayId, i: number, v: Vary = {}): Hit {
  const p = PATTERNS[id], s = ((i % 16) + 16) % 16, bar = Math.floor(i / 16), pb = ((bar % 4) + 4) % 4, mood = !v.mood || v.mood === 'auto' ? p.mood : v.mood, key = Math.max(-3, Math.min(3, Math.round(v.key ?? 0)));
  const off = p.bass[s], root = MOOD_PROG[mood].roots[pb] + key, b = ((bar % 8) + 8) % 8 >= 4;
  let bassHz = off == null ? 0 : BASS_ROOT_HZ * Math.pow(2, (root + off) / 12); while (bassHz && bassHz < 32) bassHz *= 2;
  const seed = v.seed ?? 0, needChord = p.stab[s] > 0 || p.pluck[s] > 0 || p.bell[s] > 0 || (s === 0 && p.pad > 0), chord = needChord ? chordOf(mood, bar, key, 220) : NOCHORD;
  // seed-driven ghost notes on the quiet lanes only, and only in the second half of each 8-bar cycle, so the loop evolves without touching the backbone
  const ghost = (lane: Lane, g: number) => (lane[s] > 0 ? lane[s] : b && seed && s % 2 === 1 && hash(seed, bar * 16 + s, 5) < 0.16 ? g : 0);
  const stab = p.stab[s] > 0 ? chord.map(f => f * 2) : null, arp = p.pluck[s] > 0 ? chord[Math.floor(s / 2 + pb) % 4] * 2 : null;
  return {
    kick: p.kick[s], snare: p.snare[s], clap: p.clap[s], hat: ghost(p.hat, 0.1), open: p.open[s], rim: ghost(p.rim, 0.2), shaker: ghost(p.shaker, 0.1), cow: p.cow[s],
    bass: off ?? null, bassHz, bassLen: p.bassLen, stab, pluck: arp, bell: p.bell[s] > 0 ? chord[(Math.floor(s / 3) + (b ? 2 : 0)) % 4] * 4 : null,
    pad: s === 0 && p.pad > 0 ? chord : null, roll: p.fill && pb === 3 && s >= 12 ? 0.3 + 0.17 * (s - 12) : 0, tom: p.fill && pb === 3 && (s === 10 || s === 11) ? (s === 10 ? 170 : 130) : null,
    crash: s === 0 && pb === 0, riser: s === 0 && pb === 3
  };
}
export const stepSeconds = (bpm: number) => 60 / bpm / 4;
/** time of global step i on the track timeline, with swing on odd steps */
export const stepTime = (id: PlayId, bpm: number, i: number) => i * stepSeconds(bpm) + (i % 2 === 1 ? PATTERNS[id].swing * stepSeconds(bpm) : 0);

/** start Hz, end Hz, sweep s, decay s, peak, click */
const KICKS: Record<KickType, readonly number[]> = { punch: [155, 42, 0.13, 0.3, 0.95, 0.18], hard: [190, 46, 0.09, 0.3, 1, 0.3], deep: [135, 38, 0.2, 0.5, 0.95, 0.1], soft: [118, 50, 0.11, 0.22, 0.8, 0] };
type Ctx = BaseAudioContext;
/** Drum machine, bass and harmony, all synthesised. One class owns the transport: audio hits and the visual clock share the AudioContext time, so picture and sound stay locked. */
export class Beat {
  private ctx: Ctx | null = null; private out!: GainNode; private bus!: GainNode; private comp: DynamicsCompressorNode | null = null; private dest: MediaStreamAudioDestinationNode | null = null; private noise: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null; private sleep: ReturnType<typeof setTimeout> | null = null; private next = 0; private t0 = 0; private offset = 0; private perf0 = 0; private id: PlayId | null = null; private vary: Vary = {};
  bpm = 120; playing = false; volume = 0.7;
  /** a track the listener supplied: when set, start() plays it instead of generated drums */
  track: AudioBuffer | null = null; private src: AudioBufferSourceNode | null = null;
  private gk() { return this.track ? 0.9 : 0.7; }
  constructor(private factory?: () => Ctx) {}
  private ensure(): Ctx | null {
    if (this.ctx) return this.ctx;
    let c: Ctx;
    if (this.factory) c = this.factory();
    else { if (typeof window === 'undefined') return null; const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!AC) return null; c = new AC(); }
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 12; comp.attack.value = 0.002; comp.release.value = 0.2;
    this.out = c.createGain(); this.out.gain.value = taper(this.volume, 0.7) * 0.7; this.out.connect(comp).connect(c.destination); this.comp = comp; this.bus = c.createGain(); this.bus.connect(this.out);
    this.ctx = c; return c;
  }
  /** decode an uploaded file with this transport's context (resampled to the context rate) */
  async decode(data: ArrayBuffer): Promise<AudioBuffer> { const c = this.ensure(); if (!c) throw new Error('no audio'); return c.decodeAudioData(data); }
  /** audio of this transport as a stream (for video recording); the capture node is made on first use so normal playback never pays for it */
  stream(): MediaStream | null {
    if (!this.dest && this.ctx && this.comp && typeof (this.ctx as AudioContext).createMediaStreamDestination === 'function') { this.dest = (this.ctx as AudioContext).createMediaStreamDestination(); this.comp.connect(this.dest); }
    return this.dest ? this.dest.stream : null;
  }
  /** drop the capture node once a recording is over so playback stops feeding it */
  releaseStream() { if (this.dest && this.comp) { this.comp.disconnect(this.dest); this.dest = null; } }
  /** call from a user gesture. `atSec` resumes inside the loop. */
  start(bpm: number, pattern: PatternId, volume: number, atSec = 0, vary: Vary = {}) {
    this.stopTimer(); this.bpm = bpm; this.volume = volume; this.id = pattern === 'off' ? null : pattern; this.vary = vary;
    const c = this.ensure(); this.offset = atSec; this.perf0 = performance.now(); this.playing = true;
    if (!c) return; this.cut(c); if (!this.factory && (c as AudioContext).state === 'suspended') void (c as AudioContext).resume();
    this.out.gain.setTargetAtTime(taper(volume, 0.7) * this.gk(), c.currentTime, 0.02); this.t0 = c.currentTime + 0.06;
    if (this.comp) { this.comp.threshold.value = this.track ? -3 : -14; this.comp.ratio.value = this.track ? 2 : 12; }
    if (this.track && !this.factory) { this.id = null; const s = c.createBufferSource(); s.buffer = this.track; s.loop = true; s.connect(this.bus); s.start(this.t0, ((atSec % this.track.duration) + this.track.duration) % this.track.duration); this.src = s; return; }
    this.next = Math.max(0, Math.ceil((atSec - 1e-6) / stepSeconds(bpm)));
    if (this.id && !this.factory) { this.pump(); this.timer = setInterval(() => this.pump(), 40); }
  }
  /** resolves once the audio clock is running (recording waits for it so picture and sound start together) */
  async awake() { const c = this.ctx as AudioContext | null; if (c && !this.factory && c.state !== 'running') { try { await Promise.race([c.resume(), new Promise(r => setTimeout(r, 600))]); } catch { /* blocked: the picture falls back to the wall clock */ } } }
  /** stop the transport; the audio context is suspended shortly after so a stopped beat costs nothing */
  stop() {
    this.stopTimer(); this.playing = false; if (this.ctx) this.cut(this.ctx);
    if (this.sleep) clearTimeout(this.sleep);
    if (this.ctx && !this.factory) this.sleep = setTimeout(() => { if (!this.playing && this.ctx && (this.ctx as AudioContext).state === 'running') void (this.ctx as AudioContext).suspend(); }, 1200);
  }
  /** silence what is already scheduled (up to 250 ms of look-ahead) and give the next start a clean bus, so a restart never doubles hits */
  private cut(c: Ctx) { if (this.src) { try { this.src.stop(c.currentTime + 0.05); } catch { /* not started */ } this.src = null; } const old = this.bus; if (!old) return; old.gain.cancelScheduledValues(c.currentTime); old.gain.setTargetAtTime(0, c.currentTime, 0.008); setTimeout(() => { try { old.disconnect(); } catch { /* already gone */ } }, 300); this.bus = c.createGain(); this.bus.connect(this.out); }
  private stopTimer() { if (this.timer) clearInterval(this.timer); this.timer = null; if (this.sleep) { clearTimeout(this.sleep); this.sleep = null; } }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.out.gain.setTargetAtTime(taper(v, 0.7) * this.gk(), this.ctx.currentTime, 0.02); }
  /** seconds into the track as the listener hears it; null when stopped */
  time(): number | null {
    if (!this.playing) return null; const c = this.ctx;
    if (c && (this.factory || (c as AudioContext).state === 'running')) { const lat = Math.min(0.25, ((c as AudioContext).outputLatency || 0) + ((c as AudioContext).baseLatency || 0)); return this.wrap(Math.max(0, c.currentTime - this.t0 - lat + this.offset)); }
    const el = (performance.now() - this.perf0) / 1000; if (c && !this.factory && el < 0.4) return this.offset; // the context is still waking: hold the picture instead of running ahead and jumping back
    return this.wrap(el + this.offset);
  }
  private wrap(t: number) { return this.track ? t % this.track.duration : t; }
  private pump() {
    const c = this.ctx; if (!c || !this.id) return;
    while (this.t0 + stepTime(this.id, this.bpm, this.next) - this.offset < c.currentTime + 0.25) { const t = this.t0 + stepTime(this.id, this.bpm, this.next) - this.offset; if (t >= c.currentTime - 0.01) this.hit(c, this.id, this.next, t); this.next++; }
  }
  /** schedule `bars` bars from time 0 on the injected context (offline rendering and tests) */
  renderBars(pattern: PlayId, bpm: number, bars: number, volume = 0.7, t0 = 0.05, vary: Vary = {}) { if (this.prepare(bpm, volume, vary)) this.renderSteps(pattern, bpm, 0, bars * 16, t0); }
  /** set tempo, variation and level on the injected context before any renderSteps; false when there is no context */
  prepare(bpm: number, volume = 0.7, vary: Vary = {}) { const c = this.ensure(); if (!c) return false; this.bpm = bpm; this.vary = vary; this.out.gain.value = taper(volume, 0.7) * 0.7; return true; }
  /** schedule steps [from, to) only: a long offline render adds a bar at a time so the audio graph stays small (it grows quadratically otherwise) */
  renderSteps(pattern: PlayId, bpm: number, from: number, to: number, t0 = 0.05) { const c = this.ensure(); if (!c) return; for (let i = from; i < to; i++) this.hit(c, pattern, i, t0 + stepTime(pattern, bpm, i)); }
  /** when step i sounds, in seconds from the start of the render */
  stepAt(pattern: PlayId, bpm: number, i: number, t0 = 0.05) { return t0 + stepTime(pattern, bpm, i); }
  private nz(c: Ctx) { if (!this.noise || this.noise.sampleRate !== c.sampleRate) { const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = b; } return this.noise; }
  private env(c: Ctx, t: number, peak: number, dec: number, att = 0.001) { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dec); return g; }
  private burst(c: Ctx, t: number, type: BiquadFilterType, freq: number, q: number, peak: number, dec: number) { const s = c.createBufferSource(); s.buffer = this.nz(c); const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; s.connect(f).connect(this.env(c, t, peak, dec)).connect(this.bus); s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.05); }
  /** one oscillator through an optional lowpass with a decaying envelope */
  private tone(c: Ctx, t: number, type: OscillatorType, f: number, dur: number, peak: number, o: { att?: number; f2?: number; glide?: number; det?: number; lp?: number; lpTo?: number; into?: AudioNode } = {}) {
    const g = this.env(c, t, peak, dur, o.att ?? 0.004), os = c.createOscillator(); os.type = type; os.frequency.setValueAtTime(f, t); if (o.f2) os.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide ?? dur)); if (o.det) os.detune.value = o.det;
    let n: AudioNode = os; if (o.lp) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(o.lp, t); if (o.lpTo) lp.frequency.exponentialRampToValueAtTime(Math.max(60, o.lpTo), t + dur); os.connect(lp); n = lp; }
    n.connect(g).connect(o.into ?? this.bus); os.start(t); os.stop(t + dur + 0.06);
  }
  private kick(c: Ctx, t: number, kind: KickType, v: number) {
    const k = KICKS[kind];
    const o = c.createOscillator(), g = this.env(c, t, k[4] * v, k[3]); o.frequency.setValueAtTime(k[0], t); o.frequency.exponentialRampToValueAtTime(k[1], t + k[2]); o.connect(g).connect(this.bus); o.start(t); o.stop(t + k[3] + 0.05);
    if (k[5]) this.burst(c, t, 'lowpass', 2200, 0.5, k[5] * v, 0.012);
  }
  private snare(c: Ctx, t: number, kind: SnareType, v: number) {
    if (kind === 'rim') { this.burst(c, t, 'bandpass', 2600, 1.2, 0.4 * v, 0.05); this.tone(c, t, 'triangle', 420, 0.05, 0.25 * v, { f2: 300 }); return; }
    if (kind === 'wide') { this.burst(c, t, 'bandpass', 1500, 0.7, 0.5 * v, 0.3); this.burst(c, t, 'highpass', 4500, 0.7, 0.18 * v, 0.26); this.tone(c, t, 'triangle', 190, 0.13, 0.3 * v, { f2: 140, glide: 0.09 }); return; }
    this.burst(c, t, 'bandpass', 1900, 0.8, 0.5 * v, 0.17); this.tone(c, t, 'triangle', 205, 0.11, 0.3 * v, { f2: 150, glide: 0.08 });
  }
  private bassNote(c: Ctx, t: number, kind: BassType, hz: number, len: number, gain: number) {
    const peak = 0.36 * gain;
    if (kind === 'sub808') { this.tone(c, t, 'sine', hz * 1.6, len, 0.62 * gain, { att: 0.004, f2: hz, glide: 0.05 }); this.tone(c, t, 'triangle', hz * 2, len * 0.5, 0.08 * gain, { lp: 600 }); return; }
    if (kind === 'sub') { this.tone(c, t, 'sine', hz, len, 0.5 * gain, { att: 0.01 }); this.tone(c, t, 'triangle', hz * 2, len * 0.6, 0.07 * gain, { lp: 500 }); return; }
    if (kind === 'saw') { this.tone(c, t, 'sawtooth', hz, len, peak * 0.6, { att: 0.006, lp: 900, lpTo: 220 }); this.tone(c, t, 'sine', hz, len, peak * 0.6); return; }
    if (kind === 'reese') { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(700, t); lp.frequency.exponentialRampToValueAtTime(260, t + len); const g = this.env(c, t, peak * 0.7, len, 0.01); lp.connect(g).connect(this.bus); for (const d of [-14, 14]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + len + 0.08); } return; }
    if (kind === 'wub') {
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 6; lp.frequency.value = 420; const g = this.env(c, t, peak * 0.7, len, 0.01); lp.connect(g).connect(this.bus);
      const lfo = c.createOscillator(), depth = c.createGain(); lfo.frequency.value = (this.bpm / 60) * 2; depth.gain.value = 300; lfo.connect(depth).connect(lp.frequency); lfo.start(t); lfo.stop(t + len + 0.08);
      for (const d of [-10, 10]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + len + 0.08); } return;
    }
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; const g = this.env(c, t, peak, len, 0.006); lp.connect(g).connect(this.bus);
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = hz; const o2 = c.createOscillator(); o2.frequency.value = hz; o.connect(lp); o2.connect(lp); o.start(t); o2.start(t); o.stop(t + len + 0.05); o2.stop(t + len + 0.05);
  }
  private chordStab(c: Ctx, t: number, tones: number[], dur: number, peak: number) {
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2200, t); lp.frequency.exponentialRampToValueAtTime(700, t + dur); const g = this.env(c, t, peak, dur, 0.004); lp.connect(g).connect(this.bus);
    for (const f of tones) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t); o.stop(t + dur + 0.05); }
  }
  private padChord(c: Ctx, t: number, tones: number[], dur: number, level: number) {
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * level, t + dur * 0.35); g.gain.setValueAtTime(0.05 * level, t + dur * 0.75); g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.12); lp.connect(g).connect(this.bus);
    for (const f of tones) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(t); o.stop(t + dur * 1.15); }
  }
  private riser(c: Ctx, t: number, dur: number) {
    const s = c.createBufferSource(); s.buffer = this.nz(c); const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(5200, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + dur * 0.97); g.gain.linearRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(this.bus); s.loop = true; s.start(t); s.stop(t + dur + 0.02);
  }
  private hit(c: Ctx, id: PlayId, step: number, t: number) {
    const v = this.vary, h = hitsAt(id, step, v), p = PATTERNS[id], sw = stepSeconds(this.bpm), mix = v.mix ?? 'full', groove = mix !== 'drums', full = mix === 'full';
    if (h.kick) this.kick(c, t, p.kickType, h.kick);
    if (h.snare) this.snare(c, t, p.snareType, h.snare);
    if (h.clap) for (const d of [0, 0.011, 0.023]) this.burst(c, t + d, 'bandpass', 1300, 1.1, 0.34 * h.clap, d === 0.023 ? 0.14 : 0.03);
    if (h.hat) this.burst(c, t, 'highpass', 7200, 0.7, 0.2 * h.hat, 0.045);
    if (h.open) this.burst(c, t, 'highpass', 6800, 0.7, 0.2 * h.open, 0.24);
    if (h.rim) this.snare(c, t, 'rim', h.rim);
    if (h.shaker) this.burst(c, t, 'bandpass', 6000, 1.2, 0.16 * h.shaker, 0.07);
    if (h.cow) { for (const f of [540, 800]) this.tone(c, t, 'square', f, 0.2, 0.07 * h.cow, { lp: 1800 }); }
    if (h.roll) this.snare(c, t, 'tight', Math.min(1, h.roll));
    if (h.tom) this.tone(c, t, 'sine', h.tom, 0.22, 0.5, { f2: h.tom * 0.6, glide: 0.18 });
    if (h.crash) { this.burst(c, t, 'highpass', 5500, 0.6, 0.2, 0.9); if (full && p.impact) this.tone(c, t, 'sine', 62, 0.8, 0.55, { f2: 34, glide: 0.5 }); }
    if (groove && h.bass != null) this.bassNote(c, t, p.bassType, h.bassHz, Math.max(0.05, h.bassLen * sw), p.bassGain);
    if (!full) return;
    if (h.stab) this.chordStab(c, t, h.stab, 0.2, 0.05);
    if (h.pluck) this.tone(c, t, 'triangle', h.pluck, 0.24, 0.16, { lp: 3200, lpTo: 900 });
    if (h.bell) { this.tone(c, t, 'sine', h.bell, 1.1, 0.07); this.tone(c, t, 'sine', h.bell * 2.76, 0.5, 0.025); }
    if (h.pad) this.padChord(c, t, h.pad, sw * 16, p.pad);
    if (h.riser && p.fill) this.riser(c, t, sw * 16);
  }
  dispose() { this.stopTimer(); this.playing = false; if (this.ctx && 'close' in this.ctx) void (this.ctx as AudioContext).close(); this.ctx = null; this.dest = null; this.comp = null; }
}
