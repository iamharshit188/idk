/** Print-ready PNGs: paper sizes at 300 dpi, with the dpi written into the file (pHYs) so a print shop or Preview sizes it correctly. */
export const PRINT_DPI = 300;
export const PAPERS = { a4: { label: 'A4', mm: [210, 297] }, letter: { label: 'US Letter', mm: [215.9, 279.4] }, '8x10': { label: '8 x 10 in', mm: [203.2, 254] }, '5x7': { label: '5 x 7 in', mm: [127, 177.8] } } as const;
export type PaperId = keyof typeof PAPERS;
/** pixels for a paper size; `landscape` swaps the sides. Capped so the canvas stays inside iOS Safari's 16.7 MP limit. */
export function printPixels(id: PaperId, landscape = false, dpi = PRINT_DPI): [number, number] {
  const [w, h] = PAPERS[id].mm; let px = [Math.round((w / 25.4) * dpi), Math.round((h / 25.4) * dpi)]; const area = px[0] * px[1], cap = 16_000_000; if (area > cap) { const k = Math.sqrt(cap / area); px = px.map(v => Math.floor(v * k)); }
  return landscape ? [px[1], px[0]] : [px[0], px[1]];
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** inserts a pHYs chunk (pixels per metre) right after IHDR; returns the input unchanged if it is not a PNG or already has one */
/** a complete pHYs chunk (length, type, ppm x2, unit, crc) */
function phys(dpi: number): Uint8Array {
  const ppm = Math.round((dpi / 25.4) * 1000), chunk = new Uint8Array(21), cv = new DataView(chunk.buffer); cv.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4); cv.setUint32(8, ppm); cv.setUint32(12, ppm); chunk[16] = 1; cv.setUint32(17, crc32(chunk.subarray(4, 17))); return chunk;
}
export function withDpi(png: Uint8Array, dpi = PRINT_DPI): Uint8Array {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]; if (png.length < 33 || sig.some((v, i) => png[i] !== v)) return png;
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength); let at = 8; while (at + 8 <= png.length) { const len = dv.getUint32(at), type = String.fromCharCode(png[at + 4], png[at + 5], png[at + 6], png[at + 7]); if (type === 'pHYs' && len === 9) { const o = png.slice(), pc = phys(dpi); o.set(pc, at); return o; } if (type === 'IDAT') break; at += 12 + len; }
  const chunk = phys(dpi);
  const out = new Uint8Array(png.length + 21), ihdrEnd = 8 + 12 + 13; out.set(png.subarray(0, ihdrEnd), 0); out.set(chunk, ihdrEnd); out.set(png.subarray(ihdrEnd), ihdrEnd + 21); return out;
}
/** reads the dpi back from a PNG (null when absent); used by tests */
export function readDpi(png: Uint8Array): number | null {
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength); let at = 8; while (at + 8 <= png.length) { const len = dv.getUint32(at), type = String.fromCharCode(png[at + 4], png[at + 5], png[at + 6], png[at + 7]); if (type === 'pHYs') return Math.round((dv.getUint32(at + 8) * 25.4) / 1000); at += 12 + len; }
  return null;
}
/** an SVG string to a print PNG of exactly w x h pixels; `mark` adds the free-tier footer */
export async function svgToPrintPng(svg: string, w: number, h: number, mark?: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (!g) throw new Error('no canvas'); g.drawImage(img, 0, 0, w, h);
    if (mark) { const sz = Math.round(Math.min(w, h) * 0.022); g.font = `600 ${sz}px ui-monospace, Menlo, Consolas, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; const tw = g.measureText(mark).width, pw = tw + sz * 1.6, ph = sz * 1.9, x = (w - pw) / 2, y = h - ph - sz * 1.2; g.globalAlpha = 0.5; g.fillStyle = '#000'; g.beginPath(); if (g.roundRect) g.roundRect(x, y, pw, ph, ph / 2); else g.rect(x, y, pw, ph); g.fill(); g.globalAlpha = 0.92; g.fillStyle = '#fff'; g.fillText(mark, w / 2, y + ph / 2 + sz * 0.05); g.globalAlpha = 1; }
    const b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png')); if (!b) throw new Error('encode failed');
    return new Blob([withDpi(new Uint8Array(await b.arrayBuffer())) as BlobPart], { type: 'image/png' });
  } finally { URL.revokeObjectURL(url); }
}
