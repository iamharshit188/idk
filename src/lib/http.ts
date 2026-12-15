/** Read a request body but stop (and report) as soon as it passes `max` bytes, so an oversized or chunked body is never fully buffered. null = too large. */
export async function readLimited(req: Request, max: number): Promise<string | null> {
  const len = Number(req.headers.get('content-length') || 0); if (len > max) return null;
  if (!req.body) return '';
  const rd = req.body.getReader(), parts: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.byteLength; if (n > max) { try { await rd.cancel(); } catch { /* already closed */ } return null; } parts.push(value); }
  const all = new Uint8Array(n); let o = 0; for (const x of parts) { all.set(x, o); o += x.byteLength; }
  return new TextDecoder().decode(all);
}

/**
 * The client address for per-IP limits. X-Forwarded-For is a list the client can start itself, so its leftmost entries prove nothing:
 * only the entries appended by our own proxies can be trusted. On Vercel the platform sets x-vercel-forwarded-for / x-real-ip itself.
 * Elsewhere TRUST_PROXY_HOPS (default 1) says how many proxies sit in front of the app; the entry that many places from the right is used.
 * With TRUST_PROXY_HOPS=0 (no proxy) the headers are ignored, since anyone could have sent them.
 */
export function clientIp(h: Headers, env: Record<string, string | undefined> = process.env): string {
  if (env.VERCEL) { const v = (h.get('x-vercel-forwarded-for') || h.get('x-real-ip') || '').split(',')[0].trim(); if (v) return v; }
  const n = env.TRUST_PROXY_HOPS == null || env.TRUST_PROXY_HOPS === '' ? 1 : Math.max(0, Math.floor(Number(env.TRUST_PROXY_HOPS)) || 0); if (!n) return 'direct';
  const list = (h.get('x-forwarded-for') || '').split(',').map(x => x.trim()).filter(Boolean);
  return list.length ? list[Math.max(0, list.length - n)] : (h.get('x-real-ip') || '').trim() || 'local';
}
