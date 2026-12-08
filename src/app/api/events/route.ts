import { cleanId, cleanRoom, relay } from '@/lib/live/relay';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IP_MAX = 8, BUFFER_MAX = 64 * 1024;
/** open streams per client address: one visitor cannot fill the rooms and lock everyone else out */
const ips = ((globalThis as unknown as { __tgIps?: Map<string, number> }).__tgIps ??= new Map<string, number>());

/** SSE stream: presence roster plus relayed p (cursor), r (rose) and t (typing) events. */
export async function GET(req: Request) {
  if (process.env.NEXT_PUBLIC_LIVE === '0') return new Response('live is off', { status: 404 }); // serverless hosts have no shared memory: the relay cannot work there
  const u = new URL(req.url), room = cleanRoom(u.searchParams.get('room')), id = cleanId(u.searchParams.get('id'));
  if (!id) return new Response('id required', { status: 400 });
  const ip = (req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || '').split(',')[0].trim() || 'local';
  if ((ips.get(ip) ?? 0) >= IP_MAX) return new Response('too many connections', { status: 429 });
  const enc = new TextEncoder(); let leave: (() => void) | null = null, hb: ReturnType<typeof setInterval> | null = null, counted = false;
  const uncount = () => { if (!counted) return; counted = false; const n = (ips.get(ip) ?? 1) - 1; if (n <= 0) ips.delete(ip); else ips.set(ip, n); };
  const stream = new ReadableStream<Uint8Array>({
    start(ctl) {
      const end = () => { if (hb) clearInterval(hb); hb = null; if (leave) leave(); leave = null; uncount(); try { ctl.close(); } catch { /* closed */ } };
      // a reader that stops reading would make the server buffer every broadcast for it forever: past BUFFER_MAX it is dropped (EventSource reconnects)
      const put = (s: string) => { if ((ctl.desiredSize ?? 1) < 0) { end(); return; } ctl.enqueue(enc.encode(s)); };
      const r = relay.join(room, id, u.searchParams.get('n') || '', u.searchParams.get('c') || '', put, end);
      if ('status' in r) { ctl.enqueue(enc.encode(`event: error\ndata: ${JSON.stringify(r.msg)}\n\n`)); ctl.close(); return; }
      counted = true; ips.set(ip, (ips.get(ip) ?? 0) + 1);
      leave = r.leave; ctl.enqueue(enc.encode(`retry: 2000\n\nevent: hello\ndata: ${JSON.stringify({ i: r.pub })}\n\n`));
      hb = setInterval(() => { try { ctl.enqueue(enc.encode(': hb\n\n')); } catch { end(); } }, 15000);
      req.signal.addEventListener('abort', end);
    },
    cancel() { if (hb) clearInterval(hb); if (leave) leave(); leave = null; uncount(); }
  }, { highWaterMark: BUFFER_MAX, size: (c: Uint8Array) => c.byteLength });
  return new Response(stream, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' } });
}
