/**
 * Radio groups as one tab stop (WAI-ARIA APG): only the checked radio (or the first, if none is checked) is in the tab order;
 * arrow keys, Home and End move between the radios and, by default, select as they go.
 */
const KEYS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
/** the index the focus moves to for a key, or -1 when the key is not a radio-group key. Wraps at both ends. */
export function rovingIndex(key: string, i: number, n: number): number {
  if (n <= 0) return -1;
  if (key === 'Home') return 0; if (key === 'End') return n - 1;
  const d = KEYS[key]; if (!d) return -1;
  return i < 0 ? (d > 0 ? 0 : n - 1) : (i + d + n) % n;
}
/** tabIndex for radio `i` when radio `checked` is selected (-1 = none) */
export const rovingTab = (i: number, checked: number) => (i === (checked < 0 ? 0 : checked) ? 0 : -1);

/** keydown handler for an element with role=radiogroup (or any wrapper of radios). follow=false moves focus only; Enter or Space then selects. */
export function radioKeys(follow = true) {
  return (e: { key: string; currentTarget: EventTarget | null; target: EventTarget | null; preventDefault: () => void; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean }) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const root = e.currentTarget as HTMLElement | null, from = (e.target as HTMLElement | null)?.closest?.('[role=radio]') as HTMLElement | null; if (!root || !from) return;
    const list = [...root.querySelectorAll<HTMLElement>('[role=radio]')].filter(r => !(r as HTMLButtonElement).disabled && r.getClientRects().length > 0);
    const n = rovingIndex(e.key, list.indexOf(from), list.length); if (n < 0) return;
    e.preventDefault(); const to = list[n]; to.focus(); if (follow && to.getAttribute('aria-checked') !== 'true') to.click();
  };
}
