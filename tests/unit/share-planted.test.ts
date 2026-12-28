import { describe, expect, it } from 'vitest';
import { decodeGarden, encodeGarden, MAX_TEXT } from '@/engine/config/codec';
import { DEFAULTS } from '@/engine/config/settings';

const flowers = Array.from({ length: 64 }, (_, i) => ({ u: i / 64, v: 1 - i / 64, s: 999999999 - i, ...(i % 2 ? { k: 0.47 } : {}) }));

describe('planted flowers in share links', () => {
  it('come back where they were, with the same seed and size', () => {
    const g = decodeGarden(encodeGarden('hello', DEFAULTS, flowers))!;
    expect(g.planted).toHaveLength(64);
    g.planted!.forEach((p, i) => { expect(p.u).toBeCloseTo(flowers[i].u, 3); expect(p.v).toBeCloseTo(flowers[i].v, 3); expect([p.s, p.k]).toEqual([flowers[i].s, flowers[i].k]); });
  });
  it('a full garden with the longest wide text still fits the link limit', () => {
    const code = encodeGarden('🌸'.repeat(MAX_TEXT), { ...DEFAULTS, palette: 100 }, flowers);
    expect(decodeGarden(code)?.planted).toHaveLength(64);
  });
  it('links without flowers are unchanged, and a damaged flower field is ignored', () => {
    expect(encodeGarden('hello', DEFAULTS, [])).toBe(encodeGarden('hello', DEFAULTS));
    expect(decodeGarden(encodeGarden('hello', DEFAULTS))).not.toHaveProperty('planted');
    const bad = 'v2.' + Buffer.from(JSON.stringify({ t: 'hello', p: '%%%' })).toString('base64url');
    expect(decodeGarden(bad)).toMatchObject({ text: 'hello' });
  });
});
