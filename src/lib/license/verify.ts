/**
 * Licence codes: `<base64url JSON payload>.<base64url Ed25519 signature>`. The seller signs with a private key that never ships; the
 * app only holds the public key (LICENSE_PUBLIC_KEY, base64 SPKI DER). Pure functions so they are unit-testable.
 * Honest limits: all rendering happens on the buyer's device, so a determined person can always strip a watermark. This stops casual
 * sharing, gives each sale an id that is stamped into exports, and lets a leaked code be revoked (REVOKED_LICENSES, comma list).
 */
import { createPublicKey, verify, type KeyObject } from 'node:crypto';

export interface LicensePayload { id: string; /** day number since epoch the licence ends, absent = never */ exp?: number }
export interface LicenseResult { valid: boolean; id?: string; reason?: 'unconfigured' | 'malformed' | 'signature' | 'expired' | 'revoked' }

const b64u = (s: string) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
export const today = () => Math.floor(Date.now() / 86400000);

export function verifyLicense(code: unknown, publicKeyB64: string | undefined, revoked = '', day = today()): LicenseResult {
  if (!publicKeyB64) return { valid: false, reason: 'unconfigured' };
  if (typeof code !== 'string' || code.length > 600 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(code)) return { valid: false, reason: 'malformed' };
  const [p, s] = code.split('.');
  let payload: LicensePayload;
  try { payload = JSON.parse(b64u(p).toString('utf8')) as LicensePayload; } catch { return { valid: false, reason: 'malformed' }; }
  if (!payload || typeof payload.id !== 'string' || !/^[\w.@+-]{1,64}$/.test(payload.id) || (payload.exp !== undefined && !Number.isFinite(payload.exp))) return { valid: false, reason: 'malformed' };
  let key: KeyObject;
  // a key that cannot be read, or is not Ed25519, is a server setup mistake: say 'unconfigured' so no buyer's saved licence is wiped for it
  try { key = createPublicKey({ key: Buffer.from(publicKeyB64.trim(), 'base64'), format: 'der', type: 'spki' }); if (key.asymmetricKeyType !== 'ed25519') return { valid: false, reason: 'unconfigured' }; } catch { return { valid: false, reason: 'unconfigured' }; }
  try { if (!verify(null, Buffer.from(p, 'utf8'), key, b64u(s))) return { valid: false, reason: 'signature' }; } catch { return { valid: false, reason: 'signature' }; }
  if (payload.exp !== undefined && payload.exp < day) return { valid: false, id: payload.id, reason: 'expired' };
  if (revoked.split(',').map(x => x.trim().toLowerCase()).filter(Boolean).includes(payload.id.toLowerCase())) return { valid: false, id: payload.id, reason: 'revoked' };
  return { valid: true, id: payload.id };
}
