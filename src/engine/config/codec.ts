import { DEFAULTS, sanitize, type Settings } from '@/engine/config/settings';
import { CUSTOM_PALETTE } from '@/engine/config/palettes';
import type { PlantedRel } from '@/engine/garden/planted';
/** Share codes: `v2.` + base64url(JSON). Only visual settings travel; every field is re-validated on decode. */
const VISUAL = ['palette', 'randomSeed', 'bloom', 'stem', 'leaf', 'font', 'typeStyle', 'bg', 'density', 'wind', 'weight', 'seed', 'boil', 'ambient', 'bloomSize', 'leafSize', 'critters', 'finish', 'habit'] as const;
/** the one garden length limit (letters, counted as code points): typing, autosave, gallery, share codes and server renders all use it */
export const MAX_TEXT = 160;
/** the first `n` code points of `t` (String.slice counts UTF-16 units and can split an emoji) */
export const clipText = (t: string, n = MAX_TEXT) => [...t].slice(0, n).join('');
const b64 = (bytes: Uint8Array) => { let bin = ''; bytes.forEach(b => (bin += String.fromCharCode(b))); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const b64u = (s: string) => b64(new TextEncoder().encode(s));
const unb64u = (s: string) => new TextDecoder().decode(fromB64(s));
export interface Garden { text: string; settings: Settings; planted?: PlantedRel[] }
/* planted and drawn flowers travel as 9 bytes each: u and v (int16, 1/10000 of the frame), seed (int32), size (percent, 0 = full) */
const MAX_PLANTED = 64, BYTES = 9, UNIT = 10000;
function packPlanted(list: readonly PlantedRel[]): string {
  const a = list.slice(-MAX_PLANTED), d = new DataView(new ArrayBuffer(a.length * BYTES)), at = (n: number) => Math.round(Math.max(-3, Math.min(3, n)) * UNIT);
  a.forEach((p, i) => { const o = i * BYTES; d.setInt16(o, at(p.u)); d.setInt16(o + 2, at(p.v)); d.setInt32(o + 4, p.s | 0); d.setUint8(o + 8, p.k == null ? 0 : Math.max(1, Math.min(255, Math.round(p.k * 100)))); });
  return b64(new Uint8Array(d.buffer));
}
function unpackPlanted(v: unknown): PlantedRel[] {
  if (typeof v !== 'string') return [];
  try {
    const bytes = fromB64(v), d = new DataView(bytes.buffer), n = Math.min(MAX_PLANTED, Math.floor(bytes.length / BYTES));
    return Array.from({ length: n }, (_, i) => { const o = i * BYTES, k = d.getUint8(o + 8); return { u: d.getInt16(o) / UNIT, v: d.getInt16(o + 2) / UNIT, s: d.getInt32(o + 4), ...(k ? { k: k / 100 } : {}) }; });
  } catch { return []; }
}
export function encodeGarden(text: string, s: Settings, planted?: readonly PlantedRel[]): string {
  const o: Record<string, unknown> = { t: clipText(text) };
  const sx = s as unknown as Record<string, unknown>, dx = DEFAULTS as unknown as Record<string, unknown>;
  for (const k of VISUAL) if (sx[k] !== dx[k]) o[k] = sx[k];
  o.boil = s.boil; // always written: codes without it date from when the default was on
  if (s.palette >= CUSTOM_PALETTE) o.custom = s.custom;
  if (planted?.length) o.p = packPlanted(planted);
  return 'v2.' + b64u(JSON.stringify(o));
}
export function decodeGarden(code: string, base: Settings = DEFAULTS): Garden | null {
  try {
    if (typeof code !== 'string' || code.length > 4000 || !code.startsWith('v2.') || !/^[A-Za-z0-9_-]*$/.test(code.slice(3))) return null;
    const o = JSON.parse(unb64u(code.slice(3)));
    if (!o || typeof o !== 'object' || typeof o.t !== 'string') return null;
    const text = clipText(o.t.replace(/[\u0000-\u001f\u007f]/g, '')); // codes made when the limit was 120 still decode unchanged
    if (!text.trim()) return null;
    const planted = unpackPlanted(o.p);
    return { text, settings: sanitize({ boil: true, ...o }, base), ...(planted.length ? { planted } : {}) };
  } catch { return null; }
}
