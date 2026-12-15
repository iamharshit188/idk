'use client';
import { useEffect, useRef } from 'react';
import { Close, GitHub, Spark } from '@/components/ui/icons';

const KEYS: [string, string][] = [['Letters', 'Grow a plant from each letter'], ['Space', 'Cut the stems and start a new word'], ['Backspace', 'Wither the last letter'], ['Enter', 'Clear the garden (Ctrl+Z brings it back)'], ['Ctrl+Z', 'Undo. Shift+Ctrl+Z or Ctrl+Y redoes. In Kinetic it undoes setting changes'], ['Click', 'A visitor drops by (pointer set to Visitors)'], ['Double-click', 'Plant a rose for everyone in the room'], ['Drag', 'Paint flowers (pointer set to Draw)'], ['Ctrl+S', 'Save a PNG'], ['Ctrl+Shift+S', 'Save an SVG'], ['F2', 'Open or close the panel'], ['?', 'Open this help when the garden is empty (otherwise it types a ?)'], ['Esc', 'Close panels, leave Zen']];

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
        <p className="lead">Type, and every letter grows into a flower. Space starts a new word; Backspace withers the last letter.</p>
        <h3>Make it yours</h3>
        <p>The buttons along the bottom open one panel each: Themes for ready-made looks, Style and Colour to build your own, Sound for notes and music, Save for images, prints and your gallery, Share for a link and gardening together.</p>
        <p>Poster and Kinetic turn your words into motion and video. Zen types quotes for you, slowly.</p>
        <h3>Mouse and touch</h3>
        <p>The pointer control beside the panels switches between Visitors (click for a butterfly, double-click to plant a rose), Draw (drag to paint flowers) and Off.</p>
        <h3>Keys</h3>
        <table className="keys" data-testid="keys"><tbody>{KEYS.map(([k, v]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{v}</td></tr>)}</tbody></table>
        <p className="muted">Everything runs in your browser. Saved gardens stay on this device.</p>
        <footer className="about" data-testid="about">
          <span className="by"><b>Harshit Tiwari</b><span>and</span><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--lichen)', fontWeight: 600 }}><Spark size={15} />Claude</span></span>
          <a href="https://github.com/iamharshit188" target="_blank" rel="noopener noreferrer" data-testid="about-github"><GitHub />iamharshit188</a>
        </footer>
      </div>
    </div>
  );
}
