import { cleanColor, cleanId, cleanRoom, relay } from '@/lib/live/relay';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** SSE stream: presence roster plus relayed p (cursor), r (rose) and t (typing) events. */
export async function GET(req: Request) {
  const u = new URL(req.url), room = cleanRoom(u.searchParams.get('room')), id = cleanId(u.searchParams.get('id'));
  const enc = new TextEncoder(); let leave: (() => void) | null = null, hb: ReturnType<typeof setInterval> | null = null;
  const stream = new ReadableStream<Uint8Array>({
    start(ctl) {
      const end = () => { if (hb) clearInterval(hb); hb = null; if (leave) leave(); leave = null; try { ctl.close(); } catch { /* closed */ } };
      const r = relay.join(room, id, u.searchParams.get('n') || '', u.searchParams.get('c') || '', s => ctl.enqueue(enc.encode(s)), end);
      if ('status' in r) { ctl.enqueue(enc.encode(`event: error\ndata: ${JSON.stringify(r.msg)}\n\n`)); ctl.close(); return; }
      leave = r.leave; ctl.enqueue(enc.encode('retry: 2000\n\n'));
      hb = setInterval(() => { try { ctl.enqueue(enc.encode(': hb\n\n')); } catch { end(); } }, 15000);
      req.signal.addEventListener('abort', end);
    },
    cancel() { if (hb) clearInterval(hb); if (leave) leave(); leave = null; }
  });
  if (!id) return new Response('id required', { status: 400 });
  return new Response(stream, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' } });
}
