import { describe, expect, it } from 'vitest';
import { BlobAssembler, STREAM_MB, estimateMB, exportBudget } from '@/lib/export/encode';

const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
describe('streamed export plumbing', () => {
  it('assembles positional writes and lets a later write win where they overlap', async () => {
    const a = new BlobAssembler(); a.write(new Uint8Array([0, 0, 0, 0, 1, 1, 1, 1]), 0); a.write(new Uint8Array([2, 2, 2, 2]), 8); a.write(new Uint8Array([9, 9]), 3); a.write(new Uint8Array([7]), 11);
    expect([...await bytes(a.blob('x'))]).toEqual([0, 0, 0, 9, 9, 1, 1, 1, 2, 2, 2, 7]);
  });
  it('handles a write that covers several earlier ones and one past the end', async () => {
    const a = new BlobAssembler(); a.write(new Uint8Array([1, 1]), 0); a.write(new Uint8Array([2, 2]), 2); a.write(new Uint8Array([3, 3]), 4); a.write(new Uint8Array([8, 8, 8, 8, 8]), 1); a.write(new Uint8Array([5]), 6);
    expect([...await bytes(a.blob('x'))]).toEqual([1, 8, 8, 8, 8, 8, 5]);
  });
  it('budget: a long 1080p clip fits now, a small device is capped', () => {
    expect(STREAM_MB).toBe(100); expect(Math.round(estimateMB(6.84e6, 180))).toBe(158);
    expect(exportBudget(180, 6.84e6, 8).ok).toBe(true);
    const b = exportBudget(90, 6.84e6, 4); expect(b.ok).toBe(false); expect(b.maxSeconds).toBe(60);
    expect(exportBudget(60, 6.84e6, 4).ok).toBe(true);
  });
  it('budget: maxSeconds is the longest clip that still fits', () => { const bps = 16e6, b = exportBudget(1000, bps, 8); expect(b.ok).toBe(false); expect(exportBudget(b.maxSeconds, bps, 8).ok).toBe(true); });
});
