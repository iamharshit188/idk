'use client';
import { useEffect, useRef } from 'react';
import { Close } from '@/components/ui/icons';

const KEYS: [string, string][] = [['letters', 'grow a plant from each letter'], ['space', 'cut the stems, start a new word'], ['backspace', 'wither the last letter'], ['enter', 'clear (Ctrl+Z restores)'], ['click', 'a visitor drops by (pointer mode: Visitors)'], ['double-click', 'plant a rose for everyone in the room'], ['drag', 'paint flowers (pointer mode: Draw)'], ['Ctrl+S', 'save PNG'], ['Ctrl+Shift+S', 'save SVG'], ['F2', 'open or close settings'], ['?', 'this help'], ['Esc', 'close panels, leave zen']];

/** First-time guide and key reference. A real modal: focus moves in, Tab stays inside, Escape and the backdrop close it, focus returns to the opener. */
export function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null), from = useRef<HTMLElement | null>(null), closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    if (!open) return; from.current = document.activeElement as HTMLElement | null; box.current?.querySelector<HTMLElement>('button')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeRef.current(); return; }
      if (e.key !== 'Tab' || !box.current) return; const f = [...box.current.querySelectorAll<HTMLElement>('button,a[href],[tabindex]:not([tabindex="-1"])')]; if (!f.length) return;
      const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', key, true); return () => { window.removeEventListener('keydown', key, true); from.current?.focus?.(); };
  }, [open]);
  if (!open) return null;
  return (
    <div className="helpwrap" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }} data-notype data-testid="help-wrap">
      <div className="help" role="dialog" aria-modal="true" aria-labelledby="help-title" ref={box} data-testid="help">
        <header><h2 id="help-title">How Grapotapy works</h2><button className="x" onClick={onClose} aria-label="Close help" data-testid="help-close"><Close /></button></header>
        <ol className="steps">
          <li><b>Type.</b> Every letter grows into a flower. Space starts a new word, backspace withers the last letter.</li>
          <li><b>Pick a look.</b> Open Themes for one-tap styles, or Style and Colour to make your own.</li>
          <li><b>Make it yours.</b> Add sound, save a PNG or SVG, or share a link. Poster and Kinetic turn your words into motion; Zen types calming or fierce quotes for you.</li>
        </ol>
        <h3>Mouse and touch</h3>
        <p>The pointer button on the canvas switches between <b>Visitors</b> (click for a butterfly, double-click to plant a rose), <b>Draw</b> (drag to paint flowers) and <b>Off</b> (the pointer does nothing, so you can use it freely).</p>
        <h3>Keys</h3>
        <table className="keys" data-testid="keys"><tbody>{KEYS.map(([k, v]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{v}</td></tr>)}</tbody></table>
        <p className="muted">Everything runs in your browser. Saved gardens stay on this device.</p>
      </div>
    </div>
  );
}
