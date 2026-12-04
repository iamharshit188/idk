import type { InstrumentId, ScaleId, ScoreId } from '@/engine/config/settings';
import { mix, rng } from '@/engine/core/rng';
/** Pure music helpers (no WebAudio) so mapping and tuning can be unit tested. */
export const SCALE_STEPS: Record<ScaleId, number[]> = { penta: [0, 2, 4, 7, 9], major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], whole: [0, 2, 4, 6, 8, 10], hirajoshi: [0, 2, 3, 7, 8] };
export const ROOT_HZ = 130.8128; // C3
const SPAN = 2.5; // octaves covered by a-z
/** a..z climb across the scale (so words become little melodies); everything else hashes into the same range */
export function degreeFor(ch: string, scale: ScaleId): number {
  const n = SCALE_STEPS[scale].length, c = (ch.toLowerCase().codePointAt(0) || 0);
  if (c >= 97 && c <= 122) return Math.floor(((c - 97) * n * SPAN) / 26);
  return (c * 7) % Math.floor(n * SPAN);
}
export function freqFor(scale: ScaleId, degree: number, root = ROOT_HZ): number {
  const st = SCALE_STEPS[scale], n = st.length, oct = Math.floor(degree / n), step = st[((degree % n) + n) % n];
  return root * Math.pow(2, (12 * oct + step) / 12);
}
export const OCTAVE_MUL = { keys: 2, marimba: 2, harp: 2, bells: 4, music: 4, kalimba: 4, glass: 2, pad: 1, drops: 2 } as const;

// ---- generative score (original; sparse, slow, chord-led: piano over a pad) ----

export type ScoreKey = Exclude<ScoreId, 'off'>;
export interface ScoreDef {
  label: string; root: number; mode: number[]; prog: number[]; bar: number; density: number; rest: number; voice: InstrumentId; bass: boolean; pad: number;
}
const IONIAN = [0, 2, 4, 5, 7, 9, 11], AEOLIAN = [0, 2, 3, 5, 7, 8, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10];
/** root = semitones above C; prog = chord roots as scale degrees (one per bar); bar = seconds per bar */
export const SCORE_DEFS: Record<ScoreKey, ScoreDef> = {
  drift: { label: 'Drift', root: 0, mode: IONIAN, prog: [0, 2, 3, 4], bar: 5.6, density: 0.46, rest: 0.14, voice: 'keys', bass: true, pad: 1 },
  dusk: { label: 'Dusk', root: 9, mode: AEOLIAN, prog: [0, 5, 3, 6], bar: 6.6, density: 0.38, rest: 0.18, voice: 'keys', bass: true, pad: 1.1 },
  hush: { label: 'Hush', root: 3, mode: IONIAN, prog: [0, 3, 1, 4], bar: 8, density: 0.24, rest: 0.34, voice: 'keys', bass: false, pad: 0.95 },
  tide: { label: 'Tide', root: 5, mode: LYDIAN, prog: [0, 1, 0, 4], bar: 5, density: 0.52, rest: 0.12, voice: 'harp', bass: true, pad: 0.9 }
};
export const MELODY_LO = 7, MELODY_HI = 16; // scale degrees counted from the root: C4 .. about D5 in C
export const isScore = (id: string): id is ScoreKey => Object.prototype.hasOwnProperty.call(SCORE_DEFS, id);
/** frequency of scale degree `deg` of the score's key; degree 0 is the root at C3 */
export function degFreq(def: ScoreDef, deg: number): number {
  const n = def.mode.length, oct = Math.floor(deg / n), st = def.mode[((deg % n) + n) % n];
  return ROOT_HZ * Math.pow(2, (def.root + 12 * oct + st) / 12);
}
export const chordRoot = (def: ScoreDef, bar: number) => def.prog[((bar % def.prog.length) + def.prog.length) % def.prog.length];
/** chord tones as degrees: root, third, fifth, seventh (diatonic) */
export const chordDegrees = (def: ScoreDef, bar: number): number[] => { const r = chordRoot(def, bar); return [r, r + 2, r + 4, r + 6]; };
const fold = (d: number, lo: number, hi: number) => { while (d < lo) d += 7; while (d > hi) d -= 7; return d; };

export interface ScoreEvent { at: number; f: number; dur: number; vel: number; part: 'melody' | 'pad' | 'bass' }
/** deterministic plan of one bar; the same (score, bar, seed) always yields the same notes */
export function planBar(id: ScoreKey, bar: number, seed = 1): ScoreEvent[] {
  const def = SCORE_DEFS[id], len = def.prog.length, slot = bar % len, cycle = Math.floor(bar / len), out: ScoreEvent[] = [];
  const ch = chordDegrees(def, bar), idHash = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
  // chord bed: one pad stack per bar, a soft low root
  for (const d of ch.slice(0, 3)) out.push({ at: 0, f: degFreq(def, d + 7), dur: def.bar * 1.18, vel: 0.5, part: 'pad' });
  if (def.bass) out.push({ at: 0, f: degFreq(def, ch[0]), dur: def.bar * 0.9, vel: 0.5, part: 'bass' });
  // melody: bars repeat in pairs of cycles (motif returns, then a variation)
  const r = rng(mix(seed, idHash, slot, cycle >> 1)), r2 = rng(mix(seed, idHash, bar, 9));
  if (r() < def.rest) return out;
  const tones = ch.map(d => fold(d, MELODY_LO, MELODY_HI)); let prev = MELODY_LO + 3 + Math.floor(r() * 3);
  for (let s = 0; s < 4; s++) {
    if (r() > def.density) continue;
    const near = tones.filter(t => Math.abs(t - prev) <= 3);
    let d = r() < 0.66 && near.length ? near[Math.floor(r() * near.length)] : prev + (r() < 0.5 ? -1 : 1) * (1 + Math.floor(r() * 2));
    d = Math.min(MELODY_HI, Math.max(MELODY_LO, d)); prev = d;
    const at = (s + (r() < 0.22 ? 0.5 : 0)) * (def.bar / 4) + r2() * 0.03;
    out.push({ at, f: degFreq(def, d), dur: (def.bar / 4) * (1.4 + r() * 2.2), vel: 0.42 + r() * 0.38, part: 'melody' });
  }
  return out;
}
/** typed character -> a tone of the current chord (plus its 9th), climbing a..z, so typing always sounds in tune with the score */
export function typedFreq(id: ScoreKey, bar: number, ch: string): number {
  const def = SCORE_DEFS[id], set = new Set([...chordDegrees(def, bar), chordRoot(def, bar) + 1].map(d => ((d % 7) + 7) % 7));
  const cand: number[] = []; for (let d = MELODY_LO - 2; d <= MELODY_HI + 3; d++) if (set.has(((d % 7) + 7) % 7)) cand.push(d);
  const c = ch.toLowerCase().codePointAt(0) || 0, frac = c >= 97 && c <= 122 ? (c - 97) / 26 : ((c * 7) % 26) / 26;
  return degFreq(def, cand[Math.min(cand.length - 1, Math.floor(frac * cand.length))]);
}
