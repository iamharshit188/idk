import { describe, expect, it } from 'vitest';
import { LIMITS, Relay, cleanColor, cleanId, cleanRoom, sanitizeEvent } from '@/lib/live/relay';
import { zip, crc32 } from '@/lib/platform/zip';

const mkClient = () => { const got: string[] = []; return { got, send: (s: string) => { got.push(s); }, close: () => { got.push('CLOSED'); } }; };
const join = (r: Relay, room: string, id: string, c = mkClient()) => { const j = r.join(room, id, 'n', '#abcdef', c.send, c.close); if ('status' in j) throw new Error(j.msg); return { ...c, leave: j.leave, pub: j.pub }; };
const evs = (got: string[], ev: string) => got.filter(g => g.startsWith(`event: ${ev}\n`)).map(g => JSON.parse(g.split('data: ')[1]));

describe('sanitizeEvent', () => {
  it('clamps cursor and rose coordinates', () => {
    expect(sanitizeEvent('p', { x: 5, y: -5 }, 'a')).toEqual({ i: 'a', x: 1.02, y: -0.02 });
    expect(sanitizeEvent('r', { x: 2, y: 0.5, s: 12.7 }, 'a')).toEqual({ i: 'a', x: 1, y: 0.5, s: 12 });
    expect(sanitizeEvent('r', { x: 0.1, y: 0.1 }, 'a')).toEqual({ i: 'a', x: 0.1, y: 0.1, s: 1 });
  });
  it('drops malformed payloads and strips extra fields', () => {
    for (const p of [null, 5, 'x', [], {}, { x: 'a', y: 1 }, { x: NaN, y: 1 }, { x: Infinity, y: 0 }]) expect(sanitizeEvent('p', p, 'a')).toBeNull();
    expect(sanitizeEvent('p', { x: 0.5, y: 0.5, evil: '<script>' }, 'a')).toEqual({ i: 'a', x: 0.5, y: 0.5 });
    expect(sanitizeEvent('zzz', { x: 0, y: 0 }, 'a')).toBeNull();
  });
  it('typing events: one printable char only', () => {
    expect(sanitizeEvent('t', { k: 'a', ch: 'x' }, 'a')).toEqual({ i: 'a', k: 'a', ch: 'x' });
    for (const ch of ['', 'ab', '\n', '\u0000', 5, null]) expect(sanitizeEvent('t', { k: 'a', ch }, 'a')).toBeNull();
    expect(sanitizeEvent('t', { k: 'b' }, 'a')).toEqual({ i: 'a', k: 'b' }); expect(sanitizeEvent('t', { k: 'q' }, 'a')).toBeNull();
  });
  it('identity cannot be spoofed through the payload', () => { expect(sanitizeEvent('p', { x: 0.1, y: 0.1, i: 'victim' }, 'me')).toEqual({ i: 'me', x: 0.1, y: 0.1 }); });
});

describe('input cleaning', () => {
  it('room and id', () => { expect(cleanRoom('<b>hi</b>/../x')).toBe('bhib..x'); expect(cleanRoom('')).toBe('garden'); expect(cleanRoom('a'.repeat(99)).length).toBe(24); expect(cleanId('ab cd!')).toBe('ab cd'); expect(cleanId('x'.repeat(50)).length).toBe(16); expect(cleanRoom('<>')).toBe('garden'); });
  it('colour', () => { expect(cleanColor('#abcdef')).toBe('#ABCDEF'); expect(cleanColor('red')).toBe('#FFFFFF'); expect(cleanColor('#abcdef;x')).toBe('#FFFFFF'); expect(cleanColor(5)).toBe('#FFFFFF'); });
});

describe('Relay', () => {
  it('relays to others, never back to the sender', () => {
    const r = new Relay(), a = join(r, 'g', 'a'), b = join(r, 'g', 'b');
    expect(r.post('g', 'a', { ev: 'p', payload: { x: 0.2, y: 0.3 } })).toBe(204);
    expect(evs(b.got, 'p')).toEqual([{ i: a.pub, x: 0.2, y: 0.3 }]); expect(evs(a.got, 'p')).toEqual([]);
  });
  it('rooms are isolated', () => { const r = new Relay(), a = join(r, 'one', 'a'), b = join(r, 'two', 'b'); r.post('one', 'a', { ev: 'r', payload: { x: 0.5, y: 0.5 } }); expect(evs(b.got, 'r')).toEqual([]); expect(evs(a.got, 'r')).toEqual([]); });
  it('presence updates on join and leave', () => {
    const r = new Relay(), a = join(r, 'g', 'a'), b = join(r, 'g', 'b');
    expect(Object.keys(evs(a.got, 'presence').pop())).toEqual([a.pub, b.pub]);
    b.leave(); expect(Object.keys(evs(a.got, 'presence').pop())).toEqual([a.pub]);
    a.leave(); expect(r.rooms.size).toBe(0);
  });
  it('unknown sender 404, bad event 400, rate limit 429 then recovers', () => {
    const r = new Relay(); join(r, 'g', 'a');
    const t = 1_000_000;
    expect(r.post('g', 'ghost', { ev: 'p', payload: {} }, t)).toBe(404); expect(r.post('nope', 'a', { ev: 'p', payload: {} }, t)).toBe(404);
    expect(r.post('g', 'a', { ev: 'zz' }, t)).toBe(400); expect(r.post('g', 'a', null, t)).toBe(400); let last = 0; for (let i = 0; i < LIMITS.rate + 5; i++) last = r.post('g', 'a', { ev: 'p', payload: { x: 0, y: 0 } }, t); expect(last).toBe(429);
    expect(r.post('g', 'a', { ev: 'p', payload: { x: 0, y: 0 } }, t + 1500)).toBe(204);
  });
  it('caps rooms and clients', () => {
    const r = new Relay(); for (let i = 0; i < LIMITS.clients; i++) join(r, 'full', 'c' + i);
    expect('status' in r.join('full', 'extra', 'n', '#000000', () => {}, () => {})).toBe(true);
    const r2 = new Relay(); for (let i = 0; i < LIMITS.rooms; i++) join(r2, 'r' + i, 'a');
    const j = r2.join('overflow', 'a', 'n', '#000000', () => {}, () => {}); expect('status' in j && j.status).toBe(503);
  });
  it('reconnecting with the same id replaces and closes the old stream', () => { const r = new Relay(), a = join(r, 'g', 'a'); join(r, 'g', 'a'); expect(a.got).toContain('CLOSED'); a.leave(); expect(r.stats().clients).toBe(1); });
  it('the public id differs from the secret id, so the roster never reveals what posts are accepted under', () => {
    const r = new Relay(), a = join(r, 'g', 'secret1'); expect(a.pub).not.toContain('secret1'); expect(JSON.stringify(evs(a.got, 'presence'))).not.toContain('secret1');
    expect(r.post('g', a.pub, { ev: 'p', payload: { x: 0, y: 0 } })).toBe(404);
  });
  it('rejoining with the same id keeps the room alive and the old stream closing never removes it', () => {
    const r = new Relay(), a = join(r, 'rj', 'alice'), a2 = join(r, 'rj', 'alice'); expect(a.got).toContain('CLOSED'); expect(r.rooms.has('rj')).toBe(true); expect(r.post('rj', 'alice', { ev: 'p', payload: { x: 0, y: 0 } })).toBe(204);
    const b = join(r, 'rj', 'bob'); expect(evs(a2.got, 'presence').pop()).toHaveProperty(b.pub); a.leave(); expect(r.rooms.has('rj')).toBe(true); expect(r.post('rj', 'bob', { ev: 'p', payload: { x: 0, y: 0 } })).toBe(204);
    expect(a2.pub).toBe(a.pub);
  });
  it('typing events refuse invisible and bidi characters', () => { for (const ch of ['\u202e', '\u200b', '\u2028', '\ud800']) expect(sanitizeEvent('t', { k: 'a', ch }, 'a')).toBeNull(); expect(sanitizeEvent('t', { k: 'a', ch: 'é' }, 'a')).not.toBeNull(); });
  it('a dead client does not break broadcast', () => { const r = new Relay(), bad = { send: () => { throw new Error('x'); }, close: () => {} }; r.join('g', 'bad', 'n', '#000000', bad.send, bad.close); const b = join(r, 'g', 'b'); expect(() => r.post('g', 'b', { ev: 'r', payload: { x: 0.1, y: 0.1 } })).not.toThrow(); expect(b.got.length).toBeGreaterThan(0); });
  it('requires an id', () => { const r = new Relay(); expect('status' in r.join('g', '', 'n', '#000000', () => {}, () => {})).toBe(true); });
});

describe('zip', () => {
  it('crc32 matches the standard check value', () => { expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926); });
  it('writes a valid stored archive', async () => {
    const z = zip([{ name: 'a.txt', data: new TextEncoder().encode('hello') }, { name: 'b.bin', data: new Uint8Array([1, 2, 3]) }]), b = new DataView(await z.arrayBuffer());
    expect(b.getUint32(0, true)).toBe(0x04034b50); expect(b.getUint32(b.byteLength - 22, true)).toBe(0x06054b50); expect(b.getUint16(b.byteLength - 22 + 10, true)).toBe(2);
    const cdOff = b.getUint32(b.byteLength - 22 + 16, true); expect(b.getUint32(cdOff, true)).toBe(0x02014b50);
  });
});
