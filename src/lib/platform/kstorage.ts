import { K_DEFAULTS, type KSettings } from '@/engine/kinetic/config';
import { cleanK } from '@/engine/kinetic/render';
/** Kinetic settings live in their own module so the garden page does not ship the Kinetic engine. */
const KEY = 'tgn.kinetic';
export function loadKinetic(): KSettings { try { const r = localStorage.getItem(KEY); return r ? cleanK(JSON.parse(r)) : K_DEFAULTS; } catch { return K_DEFAULTS; } }
export const saveKinetic = (k: KSettings) => { try { localStorage.setItem(KEY, JSON.stringify(k)); } catch { /* quota or blocked */ } };
