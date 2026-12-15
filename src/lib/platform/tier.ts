/**
 * Device tier: a cheap guess at how much drawing the device can afford, used only to pick starting quality for live previews.
 * Never changes exports, and never overrides a choice the person made (callers check that first).
 *
 * low:  2 cores or fewer, 2 GB of memory or less, Save-Data on, or a live loop measured slow in this session
 * mid:  4 cores or fewer, or 4 GB or less
 * high: everything else (and whatever the browser does not report)
 */
export type Tier = 'low' | 'mid' | 'high';
export interface TierHints { cores?: number; memGB?: number; saveData?: boolean; measuredSlow?: boolean }

export function deviceTier(h: TierHints): Tier {
  const c = h.cores && h.cores > 0 ? h.cores : 8, m = h.memGB && h.memGB > 0 ? h.memGB : 8;
  if (h.saveData || h.measuredSlow || c <= 2 || m <= 2) return 'low';
  if (c <= 4 || m <= 4) return 'mid';
  return 'high';
}

const SLOW_KEY = 'tgn.slow';
/** remember for this session that a live loop ran slow even at its lowest resolution, so other views start low too */
export function noteSlow() { try { sessionStorage.setItem(SLOW_KEY, '1'); } catch { /* private mode */ } }

/** the tier of this browser; `?tier=low|mid|high` in the URL forces one (for testing) */
export function clientTier(): Tier {
  if (typeof navigator === 'undefined') return 'high';
  try { const f = new URLSearchParams(location.search).get('tier'); if (f === 'low' || f === 'mid' || f === 'high') return f; } catch { /* no location */ }
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  let slow = false; try { slow = sessionStorage.getItem(SLOW_KEY) === '1'; } catch { /* private mode */ }
  return deviceTier({ cores: n.hardwareConcurrency, memGB: n.deviceMemory, saveData: !!n.connection?.saveData, measuredSlow: slow });
}
