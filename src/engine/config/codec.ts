import { DEFAULTS, sanitize, type Settings } from '@/engine/config/settings';
import { CUSTOM_PALETTE } from '@/engine/config/palettes';
/** Share codes: `v2.` + base64url(JSON). Only visual settings travel; every field is re-validated on decode. */
const VISUAL = ['palette', 'randomSeed', 'bloom', 'stem', 'leaf', 'font', 'typeStyle', 'bg', 'density', 'wind', 'weight', 'seed', 'boil', 'ambient', 'bloomSize', 'leafSize', 'critters', 'finish'] as const;
export const MAX_TEXT = 120;
const b64u = (s: string) => { const bytes = new TextEncoder().encode(s); let bin = ''; bytes.forEach(b => (bin += String.fromCharCode(b))); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s: string) => { const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const bytes = Uint8Array.from(bin, c => c.charCodeAt(0)); return new TextDecoder().decode(bytes); };
export interface Garden { text: string; settings: Settings }
export function encodeGarden(text: string, s: Settings): string {
  const o: Record<string, unknown> = { t: text.slice(0, MAX_TEXT) };
  const sx = s as unknown as Record<string, unknown>, dx = DEFAULTS as unknown as Record<string, unknown>;
  for (const k of VISUAL) if (sx[k] !== dx[k]) o[k] = sx[k];
  if (s.palette >= CUSTOM_PALETTE) o.custom = s.custom;
  return 'v2.' + b64u(JSON.stringify(o));
}
export function decodeGarden(code: string, base: Settings = DEFAULTS): Garden | null {
  try {
    if (typeof code !== 'string' || code.length > 2400 || !code.startsWith('v2.') || !/^[A-Za-z0-9_-]*$/.test(code.slice(3))) return null;
    const o = JSON.parse(unb64u(code.slice(3)));
    if (!o || typeof o !== 'object' || typeof o.t !== 'string') return null;
    const text = [...o.t.replace(/[\u0000-\u001f\u007f]/g, '')].slice(0, MAX_TEXT).join('');
    if (!text.trim()) return null;
    return { text, settings: sanitize(o, base) };
  } catch { return null; }
}
