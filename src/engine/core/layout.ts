import type { Letter } from '@/engine/core/types';
export interface LayoutResult { S: number; wrapped: boolean; n: number }
/** Sets tx/ty/tw/line on letters. `width(ch)` is em width. Keeps headroom above/below for the garden. */
export function layoutCore(A: Letter[], W: number, H: number, prevWrapped: boolean, width: (ch: string) => number): LayoutResult {
  const maxW = W * 0.8, S0 = Math.min(H * 0.28, W * 0.3), LH = 2.1, ws = A.map(l => width(l.ch));
  const words: { sp?: boolean; idx: number[] }[] = []; let cur: { idx: number[] } | null = null;
  A.forEach((l, i) => { if (l.ch === ' ') { if (cur) { words.push(cur); cur = null; } words.push({ sp: true, idx: [i] }); } else { (cur = cur || { idx: [] }).idx.push(i); } });
  if (cur) words.push(cur);
  const lineW = (li: number[], s: number) => { let e = li.length; while (e > 0 && A[li[e - 1]].ch === ' ') e--; let w = 0; for (let k = 0; k < e; k++) w += ws[li[k]]; return w * s; };
  // a word too wide for one line even at a small size is broken between letters
  const emOf = (w: { idx: number[] }) => w.idx.reduce((a, i) => a + ws[i], 0), huge = (w: { idx: number[] }) => emOf(w) * H * 0.075 > maxW;
  const wrap = (s: number) => { const lines: number[][] = [[]]; let lw = 0; const put = (idx: number[], ww: number, sp?: boolean) => { if (!sp && lw > 0 && lw + ww > maxW) { lines.push([]); lw = 0; } lines[lines.length - 1].push(...idx); lw += ww; }; for (const w of words) { if (!w.sp && huge(w)) for (const i of w.idx) put([i], ws[i] * s); else put(w.idx, emOf(w) * s, w.sp); } return lines; };
  let lines: number[][] = [A.map((_, i) => i)];
  const unit = lineW(lines[0], 1);
  let sz = unit > 0 ? Math.min(S0, maxW / unit) : S0;
  const multi = words.filter(w => !w.sp).length > 1 || words.some(w => !w.sp && huge(w));
  let wrapped = multi && (sz < H * 0.1 || (prevWrapped && sz < H * 0.14));
  if (wrapped) {
    let lo = H * 0.03, hi = Math.min(H * 0.15, W * 0.2);
    for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2, ls = wrap(m); if (ls.every(li => lineW(li, m) <= maxW) && ls.length * LH * m <= H * 0.74) lo = m; else hi = m; }
    sz = lo; lines = wrap(sz); if (lines.length < 2) wrapped = false;
  }
  const n = lines.length, lh = LH * sz;
  lines.forEach((li, k) => { let x = W / 2 - lineW(li, sz) / 2; const y = H / 2 + (k - (n - 1) / 2) * lh + 0.33 * sz; li.forEach(i => { const l = A[i], w = ws[i] * sz; l.tx = x + w / 2; l.ty = y; l.tw = w; l.line = k; x += w; }); });
  return { S: sz, wrapped, n };
}
