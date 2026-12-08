/** Read a request body but stop (and report) as soon as it passes `max` bytes, so an oversized or chunked body is never fully buffered. null = too large. */
export async function readLimited(req: Request, max: number): Promise<string | null> {
  const len = Number(req.headers.get('content-length') || 0); if (len > max) return null;
  if (!req.body) return '';
  const rd = req.body.getReader(), parts: Uint8Array[] = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.byteLength; if (n > max) { try { await rd.cancel(); } catch { /* already closed */ } return null; } parts.push(value); }
  const all = new Uint8Array(n); let o = 0; for (const x of parts) { all.set(x, o); o += x.byteLength; }
  return new TextDecoder().decode(all);
}
