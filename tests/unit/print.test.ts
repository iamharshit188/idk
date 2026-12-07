import { describe, expect, it } from 'vitest';
import { crc32, deflateSync } from 'node:zlib';
import { PAPERS, printPixels, readDpi, withDpi, type PaperId } from '@/lib/export/print';

const chunk = (type: string, data: Buffer) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'ascii'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
const png = () => { const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(2, 0); ihdr.writeUInt32BE(2, 4); ihdr[8] = 8; ihdr[9] = 2; return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.alloc(2 * (1 + 6)))), chunk('IEND', Buffer.alloc(0))]); };
describe('print export', () => {
  it('sizes paper at 300 dpi', () => { expect(printPixels('a4')).toEqual([2480, 3508]); expect(printPixels('letter')).toEqual([2550, 3300]); expect(printPixels('8x10')).toEqual([2400, 3000]); expect(printPixels('5x7')).toEqual([1500, 2100]); expect(printPixels('a4', true)).toEqual([3508, 2480]); });
  it('keeps every size inside the mobile canvas limit', () => { for (const id of Object.keys(PAPERS) as PaperId[]) { const [w, h] = printPixels(id); expect(w * h).toBeLessThanOrEqual(16_000_000); } const [w, h] = printPixels('a4', false, 600); expect(w * h).toBeLessThanOrEqual(16_000_000); });
  it('writes a valid pHYs chunk right after IHDR, with a correct CRC, and the PNG stays intact', () => {
    const src = new Uint8Array(png()), out = withDpi(src, 300); expect(out.length).toBe(src.length + 21); expect(readDpi(out)).toBe(300); expect(readDpi(src)).toBeNull();
    const b = Buffer.from(out), at = 33; expect(b.subarray(at + 4, at + 8).toString()).toBe('pHYs'); expect(b.readUInt32BE(at + 8)).toBe(11811); expect(b[at + 16]).toBe(1); expect(b.readUInt32BE(at + 17)).toBe(crc32(b.subarray(at + 4, at + 17)));
    expect(Buffer.from(out.subarray(0, 33)).equals(Buffer.from(src.subarray(0, 33)))).toBe(true); expect(Buffer.from(out.subarray(54)).equals(Buffer.from(src.subarray(33)))).toBe(true);
  });
  it('is idempotent and ignores things that are not PNGs', () => { const once = withDpi(new Uint8Array(png())); expect(withDpi(once)).toEqual(once); const odd = withDpi(new Uint8Array(png()), 72); expect(readDpi(withDpi(odd))).toBe(300); const junk = new Uint8Array([1, 2, 3]); expect(withDpi(junk)).toBe(junk); });
});
