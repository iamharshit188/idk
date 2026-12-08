import { describe, it, expect } from 'vitest';
import { generateKeyPairSync, sign } from 'node:crypto';
import { verifyLicense } from '@/lib/license/verify';
const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const { publicKey, privateKey } = generateKeyPairSync('ed25519'), pub = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const mint = (payload: object, key = privateKey) => { const p = b64u(JSON.stringify(payload)); return p + '.' + b64u(sign(null, Buffer.from(p, 'utf8'), key)); };
describe('licence codes', () => {
  it('accepts a signed code and returns its id', () => { expect(verifyLicense(mint({ id: 'order-7' }), pub)).toEqual({ valid: true, id: 'order-7' }); });
  it('is unconfigured without a public key', () => { expect(verifyLicense(mint({ id: 'a' }), undefined).reason).toBe('unconfigured'); });
  it('a broken or non-Ed25519 server key is unconfigured, never a verdict on the buyer', () => {
    expect(verifyLicense(mint({ id: 'a' }), 'not-a-key').reason).toBe('unconfigured');
    const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'der' }).toString('base64'); expect(verifyLicense(mint({ id: 'a' }), rsa).reason).toBe('unconfigured');
  });
  it('revocation ignores case and spaces', () => { expect(verifyLicense(mint({ id: 'Order-1' }), pub, ' ORDER-1 , x ').reason).toBe('revoked'); });
  it('rejects a tampered payload', () => { const [, s] = mint({ id: 'a' }).split('.'); expect(verifyLicense(b64u(JSON.stringify({ id: 'b' })) + '.' + s, pub).reason).toBe('signature'); });
  it('rejects a code signed by another key', () => { expect(verifyLicense(mint({ id: 'a' }, generateKeyPairSync('ed25519').privateKey), pub).reason).toBe('signature'); });
  it('rejects hostile input without throwing', () => { for (const x of [null, undefined, 5, '', 'a', 'a.b.c', '....', 'x'.repeat(5000), {}, 'é.é', '__proto__.__proto__']) expect(verifyLicense(x, pub).valid).toBe(false); });
  it('honours expiry and revocation', () => {
    const day = 20000; expect(verifyLicense(mint({ id: 'e', exp: day - 1 }), pub, '', day).reason).toBe('expired'); expect(verifyLicense(mint({ id: 'e', exp: day }), pub, '', day).valid).toBe(true);
    expect(verifyLicense(mint({ id: 'gone' }), pub, 'x, gone ,y').reason).toBe('revoked');
  });
  it('rejects ids with odd characters', () => { expect(verifyLicense(mint({ id: '<script>' }), pub).reason).toBe('malformed'); });
});
