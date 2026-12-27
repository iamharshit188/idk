/** In-memory live relay (rooms of SSE clients). Single Node process only: state lives on globalThis. */
import { createHash, randomBytes } from 'node:crypto';
export const LIMITS = { rooms: 200, clients: 200, body: 2048, rate: 80 } as const;
export type RelayEvent = 'p' | 'r' | 't';
export interface Client { send: (chunk: string) => void; close: () => void; n: string; c: string; win: number; cnt: number; /** the id other people see: not the secret id the client connected with, so nobody can post as someone else */ pub: string }
type Room = Map<string, Client>;

const clean = (v: unknown, max: number) => String(v == null ? '' : v).replace(/[^\w.\- ]/g, '').slice(0, max);
export const cleanRoom = (v: unknown) => clean(v, 24) || 'garden';
export const cleanId = (v: unknown) => clean(v, 16);
export const cleanColor = (v: unknown) => (typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v) ? v.toUpperCase() : '#FFFFFF');
const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);

/** Only known, bounded shapes are relayed; everything else is dropped. */
export function sanitizeEvent(ev: string, p: unknown, id: string): Record<string, unknown> | null {
  if (!p || typeof p !== 'object') return null;
  const o = p as Record<string, unknown>;
  if (ev === 'p') {
    if (o.h) return { i: id, h: 1 };
    const x = num(o.x, -0.02, 1.02), y = num(o.y, -0.02, 1.02);
    return x == null || y == null ? null : { i: id, x, y };
  }
  if (ev === 'r') {
    const x = num(o.x, 0, 1), y = num(o.y, 0, 1), s = num(o.s, 0, 1e9);
    return x == null || y == null ? null : { i: id, x, y, s: s == null ? 1 : Math.floor(s) };
  }
  if (ev === 't') {
    if (o.k === 'a' && typeof o.ch === 'string' && [...o.ch].length === 1 && !/[\u0000-\u001f\u007f\p{Cf}\p{Cs}\u2028\u2029]/u.test(o.ch)) return { i: id, k: 'a', ch: o.ch };
    if (o.k === 'b' || o.k === 'x') return { i: id, k: o.k };
  }
  return null;
}
export const frame = (ev: string, data: unknown) => `event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`;

export class Relay {
  rooms = new Map<string, Room>();
  private secret = randomBytes(16).toString('hex');
  /** public name for a private id: stable for the same id, impossible to turn back into it */
  private pubOf(id: string) { return createHash('sha256').update(this.secret + id).digest('hex').slice(0, 10); }
  private roster(room: Room) { const o: Record<string, { n: string; c: string }> = {}; for (const c of room.values()) o[c.pub] = { n: c.n, c: c.c }; return o; }
  private broadcast(room: Room, ev: string, data: unknown, except?: string) { const f = frame(ev, data); for (const [id, c] of room) if (id !== except) { try { c.send(f); } catch { /* dead client is cleaned on close */ } } }
  /** returns a leave() function, or an error status */
  join(roomName: string, id: string, n: string, c: string, send: (s: string) => void, close: () => void): { leave: () => void; pub: string } | { status: number; msg: string } {
    if (!id) return { status: 400, msg: 'id required' };
    let room = this.rooms.get(roomName);
    if (!room) { if (this.rooms.size >= LIMITS.rooms) return { status: 503, msg: 'too many rooms' }; room = new Map(); this.rooms.set(roomName, room); }
    if (room.size >= LIMITS.clients && !room.has(id)) return { status: 503, msg: 'room full' };
    const old = room.get(id), client: Client = { send, close, n: clean(n, 20) || 'visitor', c: cleanColor(c), win: 0, cnt: 0, pub: this.pubOf(id) };
    room.set(id, client); // the new client takes the slot first, so closing the old stream (whose leave() then sees it is no longer current) cannot delete the room
    if (old) { try { old.close(); } catch { /* already closed */ } }
    this.broadcast(room, 'presence', this.roster(room));
    const r = room;
    return { pub: client.pub, leave: () => { if (r.get(id) === client) { r.delete(id); if (!r.size) { if (this.rooms.get(roomName) === r) this.rooms.delete(roomName); } else this.broadcast(r, 'presence', this.roster(r)); } } };
  }
  /** returns an HTTP status */
  post(roomName: string, id: string, body: unknown, now = Date.now()): number {
    const room = this.rooms.get(roomName), client = room && room.get(id);
    if (!room || !client) return 404;
    if (now - client.win > 1000) { client.win = now; client.cnt = 0; }
    if (++client.cnt > LIMITS.rate) return 429;
    const b = body as { ev?: unknown; payload?: unknown } | null;
    if (!b || typeof b !== 'object' || (b.ev !== 'p' && b.ev !== 'r' && b.ev !== 't')) return 400;
    const out = sanitizeEvent(b.ev, b.payload, client.pub); if (out) this.broadcast(room, b.ev, out, id);
    return 204;
  }
  stats() { let clients = 0; for (const r of this.rooms.values()) clients += r.size; return { rooms: this.rooms.size, clients }; }
}
const g = globalThis as unknown as { __tgRelay?: Relay };
export const relay = (g.__tgRelay ??= new Relay());
