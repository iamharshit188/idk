import { DEFAULTS, sanitize, type Settings } from '@/engine/config/settings';
import { clipText } from '@/engine/config/codec';
import { themeById, themePatch } from '@/engine/config/themes';
import type { PlantedRel } from '@/engine/garden/planted';
const K = { settings: 'tgn.settings', text: 'tgn.text', gallery: 'tgn.gallery', planted: 'tgn.planted' };
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
/** false when the browser refused the write (storage full or blocked) */
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
/**
 * A first visit opens in the classic drawn look. DEFAULTS stays as it is, because share links and old saves fill their gaps from it;
 * anyone with words or a gallery already saved keeps the look they made them in. The choice is saved, so a reload keeps it.
 */
function firstVisit(): Settings {
  const t = themeById('rose-noir'); if (!t || get(K.text) || get(K.gallery)) return DEFAULTS;
  const s = sanitize({ ...DEFAULTS, ...themePatch(t) }); saveSettings(s); return s;
}
export function loadSettings(): Settings { const r = get(K.settings); if (!r) return firstVisit(); try { return sanitize(JSON.parse(r)); } catch { return DEFAULTS; } }
export const saveSettings = (s: Settings) => set(K.settings, JSON.stringify(s));
export const loadText = () => clipText((get(K.text) || '').replace(/[\u0000-\u001f\u007f]/g, ''));
export const saveText = (t: string) => set(K.text, t);
/** planted and drawn flowers as stored: frame-relative, at most 64, anything malformed dropped */
function cleanPlanted(a: unknown): PlantedRel[] {
  if (!Array.isArray(a)) return [];
  return a.filter(p => p && Number.isFinite(p.u) && Number.isFinite(p.v) && Number.isFinite(p.s)).slice(0, 64)
    .map(p => ({ u: p.u, v: p.v, s: p.s | 0, ...(Number.isFinite(p.k) ? { k: p.k as number } : {}) }));
}
export function loadPlanted(): PlantedRel[] { try { return cleanPlanted(JSON.parse(get(K.planted) || '[]')); } catch { return []; } }
export const savePlanted = (p: readonly PlantedRel[]) => set(K.planted, JSON.stringify(p));
export interface GalleryItem { id: string; text: string; settings: Settings; thumb: string; at: number; planted?: PlantedRel[] }
export function loadGallery(): GalleryItem[] {
  const r = get(K.gallery); if (!r) return [];
  try {
    const a = JSON.parse(r); if (!Array.isArray(a)) return [];
    return a.filter(x => x && typeof x.id === 'string' && typeof x.text === 'string' && typeof x.thumb === 'string' && x.thumb.startsWith('data:image/')).slice(0, 40)
      .map(x => ({ id: String(x.id).slice(0, 24), text: clipText(String(x.text)), settings: sanitize(x.settings), thumb: x.thumb as string, at: Number(x.at) || 0, planted: cleanPlanted(x.planted) }));
  } catch { return []; }
}
export const saveGallery = (g: GalleryItem[]) => set(K.gallery, JSON.stringify(g.slice(0, 40)));

