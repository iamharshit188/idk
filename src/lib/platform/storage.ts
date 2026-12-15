import { DEFAULTS, sanitize, type Settings } from '@/engine/config/settings';
import { clipText } from '@/engine/config/codec';
const K = { settings: 'tgn.settings', text: 'tgn.text', gallery: 'tgn.gallery' };
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
/** false when the browser refused the write (storage full or blocked) */
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
export function loadSettings(): Settings { const r = get(K.settings); if (!r) return DEFAULTS; try { return sanitize(JSON.parse(r)); } catch { return DEFAULTS; } }
export const saveSettings = (s: Settings) => set(K.settings, JSON.stringify(s));
export const loadText = () => clipText((get(K.text) || '').replace(/[\u0000-\u001f\u007f]/g, ''));
export const saveText = (t: string) => set(K.text, t);
export interface GalleryItem { id: string; text: string; settings: Settings; thumb: string; at: number }
export function loadGallery(): GalleryItem[] {
  const r = get(K.gallery); if (!r) return [];
  try {
    const a = JSON.parse(r); if (!Array.isArray(a)) return [];
    return a.filter(x => x && typeof x.id === 'string' && typeof x.text === 'string' && typeof x.thumb === 'string' && x.thumb.startsWith('data:image/')).slice(0, 40)
      .map(x => ({ id: String(x.id).slice(0, 24), text: clipText(String(x.text)), settings: sanitize(x.settings), thumb: x.thumb as string, at: Number(x.at) || 0 }));
  } catch { return []; }
}
export const saveGallery = (g: GalleryItem[]) => set(K.gallery, JSON.stringify(g.slice(0, 40)));

