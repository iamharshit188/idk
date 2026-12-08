import { LIMITS, cleanId, cleanRoom, relay } from '@/lib/live/relay';
import { readLimited } from '@/lib/http';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const u = new URL(req.url), room = cleanRoom(u.searchParams.get('room')), id = cleanId(u.searchParams.get('id'));
  if (process.env.NEXT_PUBLIC_LIVE === '0') return new Response('live is off', { status: 404 });
  const txt = await readLimited(req, LIMITS.body); if (txt === null) return new Response('too large', { status: 413 });
  let body: unknown; try { body = JSON.parse(txt); } catch { return new Response('bad json', { status: 400 }); }
  const st = relay.post(room, id, body);
  return new Response(st === 204 ? null : String(st), { status: st });
}
