type IdleDeadline = { timeRemaining: () => number; didTimeout: boolean };
type RIC = (f: (d: IdleDeadline) => void, o?: { timeout: number }) => number;
const ric = (): { req: RIC; cancel: (id: number) => void } | null => {
  const w = (typeof window !== 'undefined' ? window : undefined) as unknown as { requestIdleCallback?: RIC; cancelIdleCallback?: (id: number) => void } | undefined;
  return w?.requestIdleCallback && w.cancelIdleCallback ? { req: w.requestIdleCallback.bind(w), cancel: w.cancelIdleCallback.bind(w) } : null;
};

/** resolves in the browser's next idle slot (a short timeout where requestIdleCallback is missing) */
export const idle = (timeout = 400) => new Promise<void>(r => { const I = ric(); if (I) I.req(() => r(), { timeout }); else setTimeout(r, 40); });

/**
 * Runs resumable work in idle slices: step(budgetMs) does up to that much and returns true when finished.
 * Each slice gets what the idle period has left (capped at maxSlice ms, at least minSlice so a busy page still makes progress).
 * Returns a cancel function. onDone runs once, after the last slice.
 */
export function runIdle(step: (budgetMs: number) => boolean, onDone: () => void, o: { maxSlice?: number; minSlice?: number; timeout?: number } = {}): () => void {
  const maxSlice = o.maxSlice ?? 8, minSlice = o.minSlice ?? 4, timeout = o.timeout ?? 300, I = ric(); let off = false, id = 0;
  const tick = (d?: IdleDeadline) => {
    if (off) return; const budget = d ? Math.max(minSlice, Math.min(maxSlice, d.timeRemaining())) : maxSlice;
    if (step(budget)) { off = true; onDone(); return; }
    id = I ? I.req(tick, { timeout }) : (setTimeout(tick, 16) as unknown as number);
  };
  id = I ? I.req(tick, { timeout }) : (setTimeout(tick, 0) as unknown as number);
  return () => { off = true; if (I) I.cancel(id); else clearTimeout(id); };
}
