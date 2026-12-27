/** Client for /api/events + /api/send. Falls back to BroadcastChannel so tabs of one browser always see each other. */
export type LiveMsg = { ev: 'p' | 'r' | 't'; d: Record<string, unknown> };
export interface Roster { [id: string]: { n: string; c: string } }
const NAMES = ['Poppy', 'Fern', 'Clover', 'Iris', 'Moss', 'Daisy', 'Sage', 'Tulip', 'Willow', 'Aster', 'Lily', 'Briar', 'Olive', 'Ivy', 'Juniper', 'Marigold'];
export const randomName = () => NAMES[Math.floor(Math.random() * NAMES.length)];
export class LiveClient {
  id = (() => { try { const a = new Uint8Array(8); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, '0')).join(''); } catch { return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10); } })(); /** the secret id (only the server and this tab know it) */ /** the name others see; set by the server's hello */ pub = ''; private es: EventSource | null = null; private bc: BroadcastChannel | null = null; private q: LiveMsg[] = []; private busy = false; connected = false;
  constructor(public room: string, public name: string, public color: string, private on: { msg: (m: LiveMsg & { from: string }) => void; roster: (r: Roster) => void; status: (ok: boolean) => void }) {
    try { this.bc = new BroadcastChannel('tg-' + room); this.bc.onmessage = e => { const m = e.data; const mine = (x: unknown) => x === this.id || (!!this.pub && x === this.pub); if (m && !mine(m.from) && m.leave) { delete this.local[m.from]; this.pushRoster(); } else if (m && !mine(m.from) && m.roster) { if (m.alias) delete this.local[m.alias]; this.local[m.from] = m.roster; this.pushRoster(); } else if (m && !mine(m.from) && m.ev) on.msg(m); }; this.bc.postMessage({ from: this.id, roster: { n: name, c: color } }); } catch { /* BroadcastChannel unavailable */ }
    if (typeof window !== 'undefined') window.addEventListener('pagehide', this.bye);
    this.connect();
  }
  private raw: Roster = {};
  /** the relay's roster minus ourselves; re-run when the hello that names us arrives after the first presence */
  private applyPresence() { const r = { ...this.raw }; delete r[this.pub || this.id]; this.remote = r; this.pushRoster(); }
  private local: Record<string, { n: string; c: string }> = {}; private remote: Roster = {};
  private pushRoster() { this.on.roster({ ...this.local, ...this.remote }); }
  private connect() {
    // the SSE relay keeps state in one process, so serverless hosts (Vercel) build with NEXT_PUBLIC_LIVE=0 and rely on BroadcastChannel only
    if (process.env.NEXT_PUBLIC_LIVE === '0' || typeof EventSource === 'undefined') return;
    const u = `/api/events?room=${encodeURIComponent(this.room)}&id=${this.id}&n=${encodeURIComponent(this.name)}&c=${encodeURIComponent(this.color)}`;
    const es = new EventSource(u); this.es = es;
    es.onopen = () => { this.connected = true; this.on.status(true); };
    es.onerror = () => { this.connected = false; this.on.status(false); };
    es.addEventListener('hello', e => { try { const h = JSON.parse((e as MessageEvent).data) as { i?: string }; if (typeof h.i === 'string') { this.pub = h.i; this.applyPresence(); try { this.bc?.postMessage({ from: this.pub, alias: this.id, roster: { n: this.name, c: this.color } }); } catch { /* ignore */ } } } catch { /* ignore */ } });
    es.addEventListener('presence', e => { try { this.raw = JSON.parse((e as MessageEvent).data) as Roster; this.applyPresence(); } catch { /* ignore */ } });
    for (const ev of ['p', 'r', 't'] as const) es.addEventListener(ev, e => { try { const d = JSON.parse((e as MessageEvent).data) as Record<string, unknown>; if (typeof d.i === 'string' && this.local[d.i]) return; this.on.msg({ ev, d, from: 'relay' }); } catch { /* ignore */ } });
  }
  send(ev: LiveMsg['ev'], d: Record<string, unknown>) {
    try { this.bc?.postMessage({ from: this.pub || this.id, ev, d }); } catch { /* ignore */ }
    if (!this.connected) return;
    if (ev === 'p' && this.q.length) { const i = this.q.findIndex(m => m.ev === 'p'); if (i >= 0) { this.q[i] = { ev, d }; return; } }
    this.q.push({ ev, d }); void this.pump();
  }
  private async pump() {
    if (this.busy) return; this.busy = true;
    while (this.q.length) { const m = this.q.shift()!; try { const r = await fetch(`/api/send?room=${encodeURIComponent(this.room)}&id=${this.id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ev: m.ev, payload: m.d }) }); if (r.status === 429) await new Promise(res => setTimeout(res, 250)); } catch { break; } }
    this.busy = false;
  }
  private bye = () => { try { this.bc?.postMessage({ from: this.pub || this.id, leave: true }); if (this.pub) this.bc?.postMessage({ from: this.id, leave: true }); } catch { /* closed */ } };
  close() { this.bye(); if (typeof window !== 'undefined') window.removeEventListener('pagehide', this.bye); this.es?.close(); this.bc?.close(); this.es = null; }
}
