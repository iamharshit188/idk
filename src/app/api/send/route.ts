import { LIMITS, cleanId, cleanRoom, relay } from '@/lib/live/relay';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const u = new URL(req.url), room = cleanRoom(u.searchParams.get('room')), id = cleanId(u.searchParams.get('id'));
  const len = Number(req.headers.get('content-length') || 0);
  if (len > LIMITS.body) return new Response('too large', { status: 413 });
  const txt = await req.text();
  if (txt.length > LIMITS.body) return new Response('too large', { status: 413 });
  let body: unknown; try { body = JSON.parse(txt); } catch { return new Response('bad json', { status: 400 }); }
  const st = relay.post(room, id, body);
  return new Response(st === 204 ? null : String(st), { status: st });
}
