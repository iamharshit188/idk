'use client';
import { useRef } from 'react';
import { WORD_EDIT_NONE, type WordEdit } from '@/engine/kinetic/config';
import type { WordHit } from '@/engine/kinetic/kit';

export interface HitSet { w: number; h: number; list: WordHit[] }
const area = (h: WordHit) => Math.abs((h.p[2] - h.p[0]) * (h.p[7] - h.p[1]) - (h.p[3] - h.p[1]) * (h.p[6] - h.p[0]));
/** the largest drawn box of each word (templates draw some words more than once: shadows, previews) */
export function bestHits(list: WordHit[]): Map<number, WordHit> { const m = new Map<number, WordHit>(); for (const h of list) { const o = m.get(h.i); if (!o || area(h) >= area(o)) m.set(h.i, h); } return m; }
const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

type Drag = { mode: 'move' | 'scale' | 'rot'; i: number; x0: number; y0: number; e0: WordEdit; cx: number; cy: number; d0: number; a0: number; last: Partial<WordEdit> };

/**
 * The on-canvas editor: every word the template is drawing gets a hit area; drag it to move, drag the corner dot to resize,
 * drag the top dot to turn it. Arrow keys nudge, +/- resize, Delete or Backspace hides. All edits are patches to one word's WordEdit.
 */
export function WordOverlay({ hits, sel, edits, onSelect, onPatch }: { hits: HitSet | null; sel: number | null; edits: Record<string, WordEdit>; onSelect: (i: number | null) => void; onPatch: (i: number, p: Partial<WordEdit>, persist: boolean) => void }) {
  const svg = useRef<SVGSVGElement>(null), drag = useRef<Drag | null>(null);
  if (!hits) return null; const { w, h } = hits, best = bestHits(hits.list), E = (i: number) => edits[i] ?? WORD_EDIT_NONE;
  const pt = (ev: { clientX: number; clientY: number }): [number, number] => { const r = svg.current!.getBoundingClientRect(); return [((ev.clientX - r.left) * w) / (r.width || 1), ((ev.clientY - r.top) * h) / (r.height || 1)]; };
  const begin = (ev: React.PointerEvent, i: number, mode: Drag['mode']) => {
    ev.stopPropagation(); ev.preventDefault(); svg.current?.focus({ preventScroll: true }); onSelect(i); const hit = best.get(i); if (!hit) return; const [x, y] = pt(ev);
    drag.current = { mode, i, x0: x, y0: y, e0: E(i), cx: hit.c[0], cy: hit.c[1], d0: Math.max(8, Math.hypot(x - hit.c[0], y - hit.c[1])), a0: Math.atan2(y - hit.c[1], x - hit.c[0]), last: {} };
    svg.current?.setPointerCapture(ev.pointerId);
  };
  const move = (ev: React.PointerEvent) => {
    const d = drag.current; if (!d) return; const [x, y] = pt(ev); let p: Partial<WordEdit>;
    if (d.mode === 'move') p = { dx: clampN(d.e0.dx + (x - d.x0) / w, -1, 1), dy: clampN(d.e0.dy + (y - d.y0) / h, -1, 1) };
    else if (d.mode === 'scale') p = { s: clampN(d.e0.s * (Math.hypot(x - d.cx, y - d.cy) / d.d0), 0.25, 4) };
    else { let r = d.e0.r + ((Math.atan2(y - d.cy, x - d.cx) - d.a0) * 180) / Math.PI; r = ((((r + 180) % 360) + 360) % 360) - 180; if (Math.abs(r) < 4) r = 0; if (ev.shiftKey) r = Math.round(r / 15) * 15; p = { r: Math.round(r) }; }
    d.last = p; onPatch(d.i, p, false);
  };
  const end = () => { const d = drag.current; drag.current = null; if (d) onPatch(d.i, d.last, true); };
  const key = (ev: React.KeyboardEvent) => {
    if (ev.key === 'Escape') { onSelect(null); return; } if (sel === null) return; const e = E(sel), st = ev.shiftKey ? 0.02 : 0.005; let p: Partial<WordEdit> | null = null;
    if (ev.key === 'ArrowLeft') p = { dx: clampN(e.dx - st, -1, 1) }; else if (ev.key === 'ArrowRight') p = { dx: clampN(e.dx + st, -1, 1) }; else if (ev.key === 'ArrowUp') p = { dy: clampN(e.dy - st, -1, 1) }; else if (ev.key === 'ArrowDown') p = { dy: clampN(e.dy + st, -1, 1) };
    else if (ev.key === '+' || ev.key === '=') p = { s: clampN(e.s * 1.08, 0.25, 4) }; else if (ev.key === '-') p = { s: clampN(e.s / 1.08, 0.25, 4) }; else if (ev.key === 'Delete' || ev.key === 'Backspace') p = { h: true }; // Mac keyboards label Backspace "delete"
    if (p) { ev.preventDefault(); onPatch(sel, p, true); }
  };
  const unit = Math.min(w, h) * 0.035, order = [...best.keys()].sort((a, b) => (a === sel ? 1 : 0) - (b === sel ? 1 : 0) || a - b);
  const selHit = sel !== null ? best.get(sel) : undefined;
  let rot: [number, number] | null = null; if (selHit) { const mx = (selHit.p[0] + selHit.p[2]) / 2, my = (selHit.p[1] + selHit.p[3]) / 2, dx = mx - selHit.c[0], dy = my - selHit.c[1], L = Math.hypot(dx, dy) || 1; rot = [clampN(mx + (dx / L) * unit * 2.2, unit, w - unit), clampN(my + (dy / L) * unit * 2.2, unit, h - unit)]; }
  const sc: [number, number] | null = selHit ? [clampN(selHit.p[4], unit, w - unit), clampN(selHit.p[5], unit, h - unit)] : null;
  return (
    <svg ref={svg} className="kedit" viewBox={`0 0 ${w} ${h}`} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerDown={() => onSelect(null)} onKeyDown={key} tabIndex={0} role="group" aria-label="Word editor: drag a word to move it, arrow keys nudge, plus and minus resize, Delete or Backspace hides" data-testid="k-overlay">
      {order.map(i => { const hit = best.get(i)!, on = i === sel, pts = `${hit.p[0]},${hit.p[1]} ${hit.p[2]},${hit.p[3]} ${hit.p[4]},${hit.p[5]} ${hit.p[6]},${hit.p[7]}`; return <polygon key={i} points={pts} className={'kbox' + (on ? ' on' : '')} onPointerDown={ev => begin(ev, i, 'move')} data-testid={`k-hit-${i}`} />; })}
      {selHit && rot && <g className="khandles">
        <line x1={(selHit.p[0] + selHit.p[2]) / 2} y1={(selHit.p[1] + selHit.p[3]) / 2} x2={rot[0]} y2={rot[1]} />
        {/* unseen, finger-sized targets under the handles: on a phone the drawn dots are a few pixels across */}
        <circle cx={rot[0]} cy={rot[1]} r={unit * 0.7} className="kgrab" onPointerDown={ev => begin(ev, sel!, 'rot')} />
        <circle cx={sc![0]} cy={sc![1]} r={unit * 0.7} className="kgrab" onPointerDown={ev => begin(ev, sel!, 'scale')} />
        <circle cx={rot[0]} cy={rot[1]} r={unit * 0.7} className="krot" onPointerDown={ev => begin(ev, sel!, 'rot')} data-testid="k-handle-rot"><title>Turn</title></circle>
        <rect x={sc![0] - unit * 0.7} y={sc![1] - unit * 0.7} width={unit * 1.4} height={unit * 1.4} className="kscale" onPointerDown={ev => begin(ev, sel!, 'scale')} data-testid="k-handle-scale"><title>Resize</title></rect>
      </g>}
    </svg>
  );
}
