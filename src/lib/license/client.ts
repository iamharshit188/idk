'use client';
import { useSyncExternalStore } from 'react';
/** The buyer's licence, kept in this browser. `ok` only after the server accepted the code. */
export interface LicenseState { code: string; id: string; ok: boolean }
const KEY = 'tgn.license', NONE: LicenseState = { code: '', id: '', ok: false };
let state: LicenseState = NONE; const subs = new Set<() => void>(); let started = false;
const emit = () => subs.forEach(f => f());
const save = (s: LicenseState) => { state = s; try { if (s.ok) localStorage.setItem(KEY, JSON.stringify({ code: s.code, id: s.id })); else localStorage.removeItem(KEY); } catch { /* storage blocked */ } emit(); };
async function ask(code: string): Promise<{ valid: boolean; id?: string; reason?: string }> {
  const r = await fetch('/api/license', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) }); return r.json();
}
/** apply a pasted code; resolves with a human message */
export async function applyLicense(raw: string): Promise<{ ok: boolean; message: string }> {
  const code = raw.trim(); if (!code) return { ok: false, message: 'Paste your licence code' };
  try {
    const r = await ask(code);
    if (r.valid && r.id) { save({ code, id: r.id, ok: true }); return { ok: true, message: 'Licence active, exports are clean' }; }
    return { ok: false, message: r.reason === 'unconfigured' ? 'Licensing is not set up on this server' : r.reason === 'expired' ? 'This licence has expired' : r.reason === 'revoked' ? 'This licence was revoked' : 'That code is not valid' };
  } catch { return { ok: false, message: 'Could not reach the server, try again' }; }
}
export function clearLicense() { save(NONE); }
/** call once on the client: restores a saved licence, then re-checks it in the background (a revoked code stops working) */
export function startLicense() {
  if (started || typeof window === 'undefined') return; started = true;
  let saved: { code?: string; id?: string } | null = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* ignore */ }
  if (saved?.code && saved.id) { state = { code: saved.code, id: saved.id, ok: true }; emit(); ask(saved.code).then(r => { if (!r.valid && r.reason !== 'unconfigured' && state.code === saved!.code) save(NONE); }).catch(() => { /* offline: keep it */ }); }
}
export const useLicense = (): LicenseState => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => NONE);
/** the corner mark for free exports, null when licensed */
export const markFor = (l: LicenseState): string | undefined => (l.ok ? undefined : 'Made with Grapotapy');
