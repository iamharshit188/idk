import { describe, expect, it } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { K_DEFAULTS, WORD_EDIT_NONE, sanitizeEdits, type WordEdit } from '@/engine/kinetic/config';
import { SvgBackend } from '@/engine/draw/backend';
import { TEMPLATES, cleanK, kWords, probeKey, probeWords, renderKinetic, renderKineticSvg, templateById } from '@/engine/kinetic/render';
import type { WordHit } from '@/engine/kinetic/kit';
import { energyOf, levelAt, makeWarp } from '@/engine/kinetic/sync';

const F = serverFonts(), S = (o: object = {}) => cleanK({ ...K_DEFAULTS, ...o });
const E = (o: Partial<WordEdit>): WordEdit => ({ ...WORD_EDIT_NONE, ...o });
const hitsAt = (s: ReturnType<typeof S>, t: number, W = 270, H = 480) => { const hits: WordHit[] = [], B = new SvgBackend(F); B.view = [W, H]; renderKinetic(B, F, { ...s, mblur: 'off', cam: 0 }, t, W, H, 1, { hits }); return hits; };

describe('word edit sanitising', () => {
  it('drops junk, clamps ranges and removes neutral entries', () => {
    const r = sanitizeEdits({ '0': { dx: 9, dy: -9, s: 100, r: 999, b: 'pulse', c: 'a', h: true }, '1': {}, '2': { s: 1 }, x: { s: 2 }, '99': { s: 2 }, '3': 'no', '4': { b: 'nope', c: 'zzz', s: 0 } });
    expect(Object.keys(r).sort()).toEqual(['0', '4']);
    expect(r['0']).toEqual({ dx: 1, dy: -1, s: 4, r: 180, b: 'pulse', c: 'a', h: true }); expect(r['4'].s).toBe(0.25); expect(r['4'].b).toBe('none'); expect(r['4'].c).toBe('auto');
  });
  it('is idempotent and survives hostile input', () => {
    const a = sanitizeEdits({ '5': { dx: 0.3333333, s: 1.23456 } }); expect(sanitizeEdits(a)).toEqual(a);
    for (const bad of [null, 5, 'x', [], [1, 2], { __proto__: { s: 3 } }, { '0': null }]) expect(() => sanitizeEdits(bad)).not.toThrow();
    expect(sanitizeEdits(undefined, { '1': E({ s: 2 }) })).toEqual({ '1': E({ s: 2 }) }); expect(sanitizeEdits('junk', { '1': E({ s: 2 }) })).toEqual({});
  });
  it('rides through cleanK and older saved settings without edits', () => {
    expect(S().edits).toEqual({}); expect(S().abar).toBe(0); const s = S({ edits: { '0': E({ s: 2 }) }, abar: 9 }); expect(s.edits['0'].s).toBe(2); expect(s.abar).toBe(3);
    const legacy = { ...K_DEFAULTS } as Record<string, unknown>; delete legacy.edits; delete legacy.abar; expect(cleanK(legacy).edits).toEqual({});
  });
});

describe('word edits in the render', () => {
  it('every template reports a hit box for every word it draws, inside sane bounds', () => {
    for (const t of TEMPLATES) {
      const s = S({ template: t.id, text: 'alpha bravo charlie delta' }), seen = new Set<number>();
      for (let j = 0; j < 40; j++) for (const h of hitsAt(s, (j + 0.55) * 60 / s.bpm / 2)) { seen.add(h.i); expect(h.p.every(Number.isFinite), t.id).toBe(true); }
      expect(seen.size, `${t.id} shows ${[...seen]}`).toBeGreaterThanOrEqual(3);
    }
  });
  it('an offset moves the box by exactly the edit, size scales it, hide removes it', () => {
    for (const id of ['swiss', 'cine', 'karaoke', 'ctos']) {
      const s = S({ template: id, text: 'hello world' }), pr = probeWords(F, s)[0]; expect(pr, id).not.toBeNull(); const t = pr!.t;
      const base = hitsAt(s, t).filter(h => h.i === 0).at(-1)!, W = 270, H = 480;
      const moved = hitsAt({ ...s, edits: { '0': E({ dx: 0.1, dy: -0.05 }) } }, t).filter(h => h.i === 0).at(-1)!;
      expect(moved.c[0] - base.c[0], id).toBeCloseTo(0.1 * W, 0); expect(moved.c[1] - base.c[1], id).toBeCloseTo(-0.05 * H, 0);
      const big = hitsAt({ ...s, edits: { '0': E({ s: 2 }) } }, t).filter(h => h.i === 0).at(-1)!, w = (h: WordHit) => Math.hypot(h.p[2] - h.p[0], h.p[3] - h.p[1]);
      expect(w(big) / w(base), id).toBeCloseTo(2, 1);
      expect(hitsAt({ ...s, edits: { '0': E({ h: true }) } }, t).some(h => h.i === 0), id).toBe(false);
    }
  });
  it('rotation turns the box and colour overrides reach the SVG', () => {
    const s = S({ template: 'cine', text: 'hello' }), t = probeWords(F, s)[0]!.t, a = hitsAt(s, t).at(-1)!, b = hitsAt({ ...s, edits: { '0': E({ r: 90 }) } }, t).at(-1)!;
    expect(Math.abs(a.p[3] - a.p[1])).toBeLessThan(1); expect(Math.abs(a.p[2] - a.p[0])).toBeGreaterThan(20); expect(Math.abs(b.p[2] - b.p[0])).toBeLessThan(2); expect(Math.abs(b.p[3] - b.p[1])).toBeGreaterThan(20);
    const plain = renderKineticSvg(F, S({ template: 'swiss', text: 'hello' }), 2.3, 200, 300), inked = renderKineticSvg(F, S({ template: 'swiss', text: 'hello', edits: { '0': E({ c: 'a' }) } }), 2.3, 200, 300);
    expect(inked).not.toBe(plain);
  });
  it('every behaviour animates, stays finite and differs from the plain render', () => {
    const behaviours = ['pulse', 'bounce', 'shake', 'float', 'wave', 'spin', 'jitter', 'glitch'] as const;
    for (const id of ['swiss', 'slam', 'ctos']) for (const b of behaviours) {
      const s = S({ template: id, text: 'hello world', edits: { '0': E({ b }), '1': E({ b }) } }), p = S({ template: id, text: 'hello world' });
      const frames = [0.7, 1.1, 2.9, 3.4].map(t => renderKineticSvg(F, s, t, 200, 300)); for (const f of frames) expect(f, `${id} ${b}`).not.toMatch(/NaN|Infinity|undefined/);
      expect(frames.some((f, i) => f !== renderKineticSvg(F, p, [0.7, 1.1, 2.9, 3.4][i], 200, 300)), `${id} ${b} changes the picture`).toBe(true);
    }
  });
  it('edits are deterministic', () => { const s = S({ template: 'swiss', edits: { '0': E({ b: 'wave', s: 1.3, dx: 0.05 }) } }); expect(renderKineticSvg(F, s, 2.2, 200, 300)).toBe(renderKineticSvg(F, s, 2.2, 200, 300)); });
  it('edits never touch furniture such as tags', () => {
    const s = S({ template: 'slam', text: 'one two' }), a = renderKineticSvg(F, s, 2.3, 300, 400), b = renderKineticSvg(F, { ...s, edits: { '0': E({ h: true }), '1': E({ h: true }) } }, 2.3, 300, 400);
    expect(b.length).toBeLessThan(a.length); expect(b).toMatch(/<path/);
  });
});

describe('probeWords', () => {
  it('finds a visible moment for the first words of every template', () => {
    for (const t of TEMPLATES) { const s = S({ template: t.id, text: 'one two three four', bars: 8, bpm: t.bpm }), r = probeWords(F, s); expect(r.length).toBe(4); expect(r.filter(Boolean).length, t.id).toBeGreaterThanOrEqual(3); for (const x of r) if (x) { expect(x.t).toBeGreaterThanOrEqual(0); expect(x.t).toBeLessThanOrEqual(s.bars * 4 * 60 / s.bpm); } }
  });
  it('a probe is stale once the text, template or timing changes, not for colours or word edits', () => {
    // the timeline and the editor read the probe of the current settings only; an older one put every word at the previous template's moments
    const s = S({ template: 'lines', text: 'every word lands' }), k = probeKey(s);
    for (const o of [{ text: 'every word' }, { template: 'slam' }, { font: 'serif' }, { tcase: 'lower' }, { bars: 16 }, { bpm: 90 }, { pace: 2 }, { aspect: '16:9' }]) expect(probeKey({ ...s, ...o } as typeof s), JSON.stringify(o)).not.toBe(k);
    expect(probeKey({ ...s, palette: 2, fx: 1, edits: { '0': E({ s: 2 }) } })).toBe(k);
    const a = probeWords(F, s, 3).map(x => x?.on), b = probeWords(F, { ...s, template: 'slam' }, 3).map(x => x?.on); expect(new Set(b).size, 'slam lands its words at different moments').toBeGreaterThan(1); expect(a).not.toEqual(b);
  });
  it('word list matches the case option', () => { const s = S({ template: 'swiss', text: 'Hello big World', tcase: 'upper' }); expect(kWords(F, s, templateById('swiss'))).toEqual(['HELLO', 'BIG', 'WORLD']); });
});

describe('track warp', () => {
  const beats = [0.3, 0.8, 1.31, 1.8, 2.32, 2.8, 3.31, 3.8, 4.3];
  it('puts every detected beat on a grid beat', () => { const w = makeWarp(beats, 0, 0, 0.5); beats.forEach((b, k) => expect(w(b)).toBeCloseTo(k * 0.5, 6)); });
  it('is monotonic and continuous, extrapolating at both ends', () => { const w = makeWarp(beats, 0, 0, 0.5); let p = w(-1); for (let t = -1; t < 7; t += 0.01) { const v = w(t); expect(v).toBeGreaterThanOrEqual(p - 1e-9); p = v; } expect(w(0.3)).toBeCloseTo(0, 9); expect(w(0)).toBeLessThan(0); expect(w(6)).toBeGreaterThan(w(4.3)); });
  it('the downbeat and the nudge move the bar start', () => { const spb = 0.5; expect(makeWarp(beats, 2, 0, spb)(beats[2])).toBeCloseTo(0, 9); expect(makeWarp(beats, 2, 1, spb)(beats[3])).toBeCloseTo(0, 9); expect(makeWarp(beats, 3, 1, spb)(beats[0])).toBeCloseTo(0, 9); });
  it('degrades to the clock with fewer than two beats', () => { expect(makeWarp([], 0, 0, 0.5)(1.5)).toBe(1.5); expect(makeWarp([2], 0, 0, 0.5)(-1)).toBe(0); });
  it('level interpolation and energy mapping stay in range', () => { const l = Float32Array.from([0, 1, 0.5]); expect(levelAt(l, 10, 0.05)).toBeCloseTo(0.5, 6); expect(levelAt(l, 10, 99)).toBe(0.5); expect(levelAt(new Float32Array(0), 10, 1)).toBe(0); expect(energyOf(0)).toBeCloseTo(0.8); expect(energyOf(2)).toBeCloseTo(1.3); });
  it('a warped render lands the template beat on the detected beat', () => {
    const s = S({ template: 'slam', bpm: 120 }), spb = 0.5, w = makeWarp(beats, 0, 0, spb), at = (tau: number) => renderKineticSvg(F, s, w(tau), 200, 300);
    // just after detected beat k the picture equals the grid picture just after grid beat k, even though the clock times differ
    for (const k of [2, 3, 5]) expect(at(beats[k] + 0.03)).toBe(renderKineticSvg(F, s, k * spb + w(beats[k] + 0.03) - k * spb, 200, 300));
    expect(at(beats[4] + 0.02)).not.toBe(at(beats[3] + 0.02));
  });
});
