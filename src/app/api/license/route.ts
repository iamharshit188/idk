import { verifyLicense } from '@/lib/license/verify';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
/** POST { code } -> { valid, id?, reason? }. Never echoes the key. */
export async function POST(req: Request) {
  if (Number(req.headers.get('content-length') ?? 0) > 4000) return Response.json({ valid: false, reason: 'malformed' }, { status: 413 });
  let body: unknown = null; try { const text = await req.text(); if (text.length > 2000) return Response.json({ valid: false, reason: 'malformed' }, { status: 413 }); body = JSON.parse(text); } catch { return Response.json({ valid: false, reason: 'malformed' }, { status: 400 }); }
  const code = (body as { code?: unknown } | null)?.code, r = verifyLicense(code, process.env.LICENSE_PUBLIC_KEY, process.env.REVOKED_LICENSES ?? '');
  return Response.json(r, { headers: { 'Cache-Control': 'no-store' } });
}
