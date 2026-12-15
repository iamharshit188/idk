/**
 * Undo/redo stack of snapshots. Framework-free; used by the garden (text) and Kinetic (settings).
 * Call push() with the state that is about to be replaced. Pushes that share a non-empty key within `window` ms of the
 * previous one merge into the step already on the stack (a slider drag, a burst of typing), so one undo reverts the whole gesture.
 */
export class History<T> {
  past: T[] = []; future: T[] = []; private key = ''; private at = -Infinity;
  constructor(private max = 100, private window = 800) {}
  push(prev: T, key = '', now = Date.now()) {
    this.future = [];
    if (key && key === this.key && now - this.at < this.window) { this.at = now; return; }
    this.past.push(prev); if (this.past.length > this.max) this.past.shift(); this.key = key; this.at = now;
  }
  /** the state to go back to (cur moves to the redo stack), or undefined when there is nothing to undo */
  undo(cur: T): T | undefined { if (!this.past.length) return undefined; const p = this.past.pop() as T; this.future.push(cur); this.key = ''; return p; }
  redo(cur: T): T | undefined { if (!this.future.length) return undefined; const n = this.future.pop() as T; this.past.push(cur); this.key = ''; return n; }
  /** end the current gesture: the next push starts a new step even with the same key */
  seal() { this.key = ''; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  clear() { this.past = []; this.future = []; this.key = ''; }
}

/** one recorded garden edit: a letter, a backspace, a clear, or a whole text set at once (undo, redo, opening a saved garden) */
export interface RecEv { t: number; k: 'a' | 'b' | 'x' | 's'; ch?: string }
/** the text after applying one recorded edit (letters are code points; backspace withers the last one) */
export function applyEv(text: string, e: Pick<RecEv, 'k' | 'ch'>): string {
  if (e.k === 'a') return text + (e.ch ?? '');
  if (e.k === 'b') return [...text].slice(0, -1).join('');
  if (e.k === 'x') return '';
  return e.ch ?? '';
}
/** the word a screen reader should hear after the text changed: the last word typed, nothing for a clear */
export function lastWord(text: string): string { const w = text.trim().split(/\s+/); return w[w.length - 1] || ''; }
