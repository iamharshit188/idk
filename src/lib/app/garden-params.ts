import { decodeGarden, type Garden } from '@/engine/config/codec';
import { DEFAULTS, sanitize } from '@/engine/config/settings';
/** Resolve ?code=... or ?t=...&palette=.. into a validated garden. Never throws. */
export function gardenFromParams(sp: URLSearchParams): Garden {
  const code = sp.get('code');
  if (code) { const g = decodeGarden(code); if (g) return g; }
  const raw: Record<string, unknown> = {};
  for (const k of ['bloom', 'stem', 'leaf', 'font', 'typeStyle', 'bg', 'ambient']) { const v = sp.get(k); if (v) raw[k] = v; }
  for (const k of ['palette', 'seed', 'density', 'wind', 'weight']) { const v = sp.get(k); if (v != null && v !== '' && Number.isFinite(+v)) raw[k] = +v; }
  const text = [...(sp.get('t') || 'type garden').replace(/[\u0000-\u001f\u007f]/g, '')].slice(0, 120).join('') || 'type garden';
  return { text, settings: sanitize(raw, DEFAULTS) };
}
export const dim = (v: string | null, d: number, lo: number, hi: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && v ? Math.min(hi, Math.max(lo, n)) : d; };
