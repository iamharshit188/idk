/**
 * Locking the picture to an uploaded track. The engine is a pure function of "grid time" (beat k happens at k * spb).
 * A track's real beats are not on that grid, so the warp maps track time onto it piecewise-linearly: the k-th detected
 * beat lands exactly on grid beat k, and everything between is interpolated. Words therefore hit when the music hits.
 */
export interface Warp { (tau: number): number }

/** beats: detected beat times (s, ascending); downbeat/nudge: which beat is the bar start; spb: seconds per beat of the grid the templates run on */
export function makeWarp(beats: readonly number[], downbeat: number, nudge: number, spb: number): Warp {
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
