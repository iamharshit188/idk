import { FONT_FILES, FontStore } from '@/engine/core/fonts';
import type { FontId } from '@/engine/config/settings';
type OT = typeof import('opentype.js');
const pending = new Map<string, Promise<void>>();
/** opentype.js (about 50 KB gzipped) is fetched with the first font, in parallel with it, instead of with the page */
let ot: Promise<OT> | null = null;
const parser = () => (ot ??= import('opentype.js').then(m => ((m as { default?: OT }).default ?? m) as OT).catch(e => { ot = null; throw e; }));
/** start fetching the parser now (called while the page's script runs, before hydration) so it is not queued behind the first render */
export function warmParser() { parser().catch(() => { /* loadFont retries */ }); }
/** Fetches a bundled OFL font once and registers its outlines. Resolves even on failure (text then renders without glyphs). */
export function loadFont(store: FontStore, id: FontId): Promise<void> {
  if (store.has(id)) return Promise.resolve();
  let p = pending.get(id);
  if (!p) {
    const parse = parser(); parse.catch(() => { /* reported through p */ });
    p = Promise.all([fetch('/fonts/' + FONT_FILES[id] + '?v=' + (process.env.NEXT_PUBLIC_FONT_V ?? '0')).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))), parse])
      .then(([b, P]) => { store.register(id, P.parse(b)); }).catch(() => { pending.delete(id); });
    pending.set(id, p);
  }
  return p;
}
export const clientFonts = new FontStore();
