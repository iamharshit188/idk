/** Client for /api/events + /api/send. Falls back to BroadcastChannel so tabs of one browser always see each other. */
export type LiveMsg = { ev: 'p' | 'r' | 't'; d: Record<string, unknown> };
export interface Roster { [id: string]: { n: string; c: string } }
const NAMES = ['Poppy', 'Fern', 'Clover', 'Iris', 'Moss', 'Daisy', 'Sage', 'Tulip', 'Willow', 'Aster', 'Lily', 'Briar', 'Olive', 'Ivy', 'Juniper', 'Marigold'];
export const randomName = () => NAMES[Math.floor(Math.random() * NAMES.length)];
export class LiveClient {
  id = Math.random().toString(36).slice(2, 10); private es: EventSource | null = null; private bc: BroadcastChannel | null = null; private q: LiveMsg[] = []; private busy = false; connected = false;
  constructor(public room: string, public name: string, public color: string, private on: { msg: (m: LiveMsg & { from: string }) => void; roster: (r: Roster) => void; status: (ok: boolean) => void }) {
    try { this.bc = new BroadcastChannel('tg-' + room); this.bc.onmessage = e => { const m = e.data; if (m && m.from !== this.id && m.roster) { this.local[m.from] = m.roster; this.pushRoster(); } else if (m && m.from !== this.id && m.ev) on.msg(m); }; this.bc.postMessage({ from: this.id, roster: { n: name, c: color } }); } catch { /* BroadcastChannel unavailable */ }
    this.connect();
  }
  private local: Record<string, { n: string; c: string }> = {}; private remote: Roster = {};
  private pushRoster() { this.on.roster({ ...this.local, ...this.remote }); }
  private connect() {
    // the SSE relay keeps state in one process, so serverless hosts (Vercel) build with NEXT_PUBLIC_LIVE=0 and rely on BroadcastChannel only
    if (process.env.NEXT_PUBLIC_LIVE === '0' || typeof EventSource === 'undefined') return;
    const u = `/api/events?room=${encodeURIComponent(this.room)}&id=${this.id}&n=${encodeURIComponent(this.name)}&c=${encodeURIComponent(this.color)}`;
    const es = new EventSource(u); this.es = es;
    es.onopen = () => { this.connected = true; this.on.status(true); };
    es.onerror = () => { this.connected = false; this.on.status(false); };
    es.addEventListener('presence', e => { try { const r = JSON.parse((e as MessageEvent).data) as Roster; delete r[this.id]; this.remote = r; this.pushRoster(); } catch { /* ignore */ } });
    for (const ev of ['p', 'r', 't'] as const) es.addEventListener(ev, e => { try { this.on.msg({ ev, d: JSON.parse((e as MessageEvent).data), from: 'relay' }); } catch { /* ignore */ } });
  }
  send(ev: LiveMsg['ev'], d: Record<string, unknown>) {
    try { this.bc?.postMessage({ from: this.id, ev, d }); } catch { /* ignore */ }
    if (!this.connected) return;
    if (ev === 'p' && this.q.length) { const i = this.q.findIndex(m => m.ev === 'p'); if (i >= 0) { this.q[i] = { ev, d }; return; } }
    this.q.push({ ev, d }); void this.pump();
  }
  private async pump() {
    if (this.busy) return; this.busy = true;
    while (this.q.length) { const m = this.q.shift()!; try { const r = await fetch(`/api/send?room=${encodeURIComponent(this.room)}&id=${this.id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ev: m.ev, payload: m.d }) }); if (r.status === 429) await new Promise(res => setTimeout(res, 250)); } catch { break; } }
    this.busy = false;
  }
  close() { this.es?.close(); this.bc?.close(); this.es = null; }
}
