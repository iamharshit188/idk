import type { ScaleId } from '@/engine/config/settings';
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
export const OCTAVE_MUL = { keys: 2, marimba: 2, harp: 2, bells: 4, music: 4, pad: 1, drops: 2 } as const;
