import { verifyLicense } from '@/lib/license/verify';
import { readLimited } from '@/lib/http';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
/** POST { code } -> { valid, id?, reason? }. Never echoes the key. */
export async function POST(req: Request) {
  let body: unknown = null; try { const text = await readLimited(req, 2000); if (text === null) return Response.json({ valid: false, reason: 'malformed' }, { status: 413, headers: { 'Cache-Control': 'no-store' } }); body = JSON.parse(text); } catch { return Response.json({ valid: false, reason: 'malformed' }, { status: 400, headers: { 'Cache-Control': 'no-store' } }); }
  const code = (body as { code?: unknown } | null)?.code, r = verifyLicense(code, process.env.LICENSE_PUBLIC_KEY, process.env.REVOKED_LICENSES ?? '');
  return Response.json(r, { headers: { 'Cache-Control': 'no-store' } });
}
