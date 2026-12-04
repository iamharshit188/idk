import { DEFAULTS, sanitize, type Settings } from '@/engine/config/settings';
import { MAX_TEXT } from '@/engine/config/codec';
import { K_DEFAULTS, type KSettings } from '@/engine/kinetic/config';
import { cleanK } from '@/engine/kinetic/render';
const K = { settings: 'tgn.settings', text: 'tgn.text', gallery: 'tgn.gallery', kinetic: 'tgn.kinetic' };
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* quota or blocked */ } };
export function loadSettings(): Settings { const r = get(K.settings); if (!r) return DEFAULTS; try { return sanitize(JSON.parse(r)); } catch { return DEFAULTS; } }
export const saveSettings = (s: Settings) => set(K.settings, JSON.stringify(s));
export const loadText = () => (get(K.text) || '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, MAX_TEXT);
export const saveText = (t: string) => set(K.text, t);
export interface GalleryItem { id: string; text: string; settings: Settings; thumb: string; at: number }
export function loadGallery(): GalleryItem[] {
  const r = get(K.gallery); if (!r) return [];
  try {
    const a = JSON.parse(r); if (!Array.isArray(a)) return [];
    return a.filter(x => x && typeof x.id === 'string' && typeof x.text === 'string' && typeof x.thumb === 'string' && x.thumb.startsWith('data:image/')).slice(0, 40)
      .map(x => ({ id: String(x.id).slice(0, 24), text: String(x.text).slice(0, MAX_TEXT), settings: sanitize(x.settings), thumb: x.thumb as string, at: Number(x.at) || 0 }));
  } catch { return []; }
}
export const saveGallery = (g: GalleryItem[]) => set(K.gallery, JSON.stringify(g.slice(0, 40)));

export function loadKinetic(): KSettings { const r = get(K.kinetic); if (!r) return K_DEFAULTS; try { return cleanK(JSON.parse(r)); } catch { return K_DEFAULTS; } }
export const saveKinetic = (k: KSettings) => set(K.kinetic, JSON.stringify(k));
