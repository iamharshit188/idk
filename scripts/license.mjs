// Seller tool. Never commit the private key.
//   node scripts/license.mjs keygen                 -> prints LICENSE_PUBLIC_KEY (put in Vercel env) and LICENSE_PRIVATE_KEY (keep offline)
//   LICENSE_PRIVATE_KEY=... node scripts/license.mjs sign <order-id> [days]   -> prints a licence code to send the buyer
import { generateKeyPairSync, createPrivateKey, sign } from 'node:crypto';
const [cmd, id, days] = process.argv.slice(2);
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
if (cmd === 'keygen') {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  console.log('LICENSE_PUBLIC_KEY=' + publicKey.export({ type: 'spki', format: 'der' }).toString('base64'));
  console.log('LICENSE_PRIVATE_KEY=' + privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'));
} else if (cmd === 'sign' && id) {
  if (!process.env.LICENSE_PRIVATE_KEY) { console.error('set LICENSE_PRIVATE_KEY'); process.exit(1); }
  if (!/^[\w.@+-]{1,64}$/.test(id)) { console.error('order id must be 1-64 characters of letters, digits and _ . @ + - (no # or spaces)'); process.exit(1); }
  if (days !== undefined && !/^[1-9]\d{0,4}$/.test(days)) { console.error('days must be a whole number of days, e.g. 30'); process.exit(1); }
  const payload = { id, ...(days ? { exp: Math.floor(Date.now() / 86400000) + Number(days) } : {}) }, p = b64u(JSON.stringify(payload));
  const key = createPrivateKey({ key: Buffer.from(process.env.LICENSE_PRIVATE_KEY, 'base64'), format: 'der', type: 'pkcs8' });
  console.log(p + '.' + b64u(sign(null, Buffer.from(p, 'utf8'), key)));
} else { console.error('usage: keygen | sign <order-id> [days]'); process.exit(1); }
