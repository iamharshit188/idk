import { FONT_FILES, FontStore } from '@/engine/core/fonts';
import type { FontId } from '@/engine/config/settings';
const pending = new Map<string, Promise<void>>();
/** Fetches a bundled OFL font once and registers its outlines. Resolves even on failure (text then renders without glyphs). */
export function loadFont(store: FontStore, id: FontId): Promise<void> {
  if (store.has(id)) return Promise.resolve();
  let p = pending.get(id);
  if (!p) { p = fetch('/fonts/' + FONT_FILES[id] + '?v=' + (process.env.NEXT_PUBLIC_FONT_V ?? '0')).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then(b => { store.register(id, b); }).catch(() => { pending.delete(id); }); pending.set(id, p); }
  return p;
}
export const clientFonts = new FontStore();
