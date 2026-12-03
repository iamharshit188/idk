import { describe, expect, it } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { renderGardenSvg, renderPosterSvg } from '@/engine/garden/svg';
import { AMBIENTS, ASPECTS, BACKGROUNDS, BLOOMS, DEFAULTS, FONT_IDS, LEAVES, PRESET_IDS, STEMS, TYPES, sanitize, type Settings } from '@/engine/config/settings';
import { PALETTES } from '@/engine/config/palettes';
import { Scene } from '@/engine/garden/scene';
import { layoutCore } from '@/engine/core/layout';
import { newLetter } from '@/engine/core/types';
import { buildPoster, drawPoster } from '@/engine/garden/poster';
import { Renderer } from '@/engine/draw/render';
import { SvgBackend } from '@/engine/draw/backend';
import { Ambient, Fauna } from '@/engine/draw/fauna';

const F = serverFonts(), svg = (t: string, s: Partial<Settings> = {}, w = 700, h = 420) => renderGardenSvg(F, t, sanitize(s), { width: w, height: h });
const clean = (x: string) => { expect(x).not.toMatch(/NaN|Infinity|undefined/); expect(x.startsWith('<svg')).toBe(true); expect(x.trimEnd().endsWith('</svg>')).toBe(true); };

describe('determinism', () => {
  it('same text + settings => byte-identical SVG', () => { expect(svg('hello')).toBe(svg('hello')); });
  it('seed changes the garden, text changes it too', () => { expect(svg('hello', { seed: 1 })).not.toBe(svg('hello', { seed: 2 })); expect(svg('hello')).not.toBe(svg('hellp')); });
  it('result does not depend on backspace history', () => {
    const a = new Scene(F, DEFAULTS), b = new Scene(F, DEFAULTS); a.setSize(800, 500); b.setSize(800, 500);
    for (const c of 'abcxd') a.add(c, 0); a.wither(10); a.wither(20); a.add('d', 30);
    for (const c of 'abcd') b.add(c, 0);
    const sig = (s: Scene) => JSON.stringify(s.active().map(l => [l.ch, l.els.map(e => e.k === 'stem' ? e.pts : [(e as { x: number }).x, (e as { y: number }).y])]));
    expect(a.text()).toBe('abcd'); expect(sig(a)).toBe(sig(b));
  });
});

describe('every style renders cleanly', () => {
  for (const [name, map, key] of [['bloom', BLOOMS, 'bloom'], ['stem', STEMS, 'stem'], ['leaf', LEAVES, 'leaf'], ['type', TYPES, 'typeStyle'], ['bg', BACKGROUNDS, 'bg'], ['font', FONT_IDS, 'font']] as const) {
    for (const k of Object.keys(map)) it(`${name}:${k}`, () => { clean(svg('Ab, c!', { [key]: k })); });
  }
  it('every palette', () => { PALETTES.forEach((_, i) => clean(svg('rose', { palette: i }, 300, 200))); clean(svg('rose', { palette: PALETTES.length })); clean(svg('rose', { palette: PALETTES.length + 1 })); });
  it('transparent background drops the ground rect', () => { expect(svg('a', { transparent: true })).not.toBe(svg('a')); });
  it('missing glyphs and emoji do not crash', () => { clean(svg('a🌸b中')); });
  it('spaces only / empty', () => { clean(svg('   ')); clean(svg('')); });
});

describe('layout', () => {
  const mk = (t: string) => [...t].map((c, i) => newLetter(c, i + 1, i));
  it('fits long text inside the canvas and wraps', () => {
    const W = 600, H = 800, A = mk('the quick brown fox jumps over the lazy dog again and again'), r = layoutCore(A, W, H, false, ch => F.width('serif', ch));
    expect(r.wrapped).toBe(true); expect(r.S).toBeGreaterThan(8);
    for (const l of A) { expect(l.tx).toBeGreaterThanOrEqual(-1); expect(l.tx + l.tw).toBeLessThanOrEqual(W + 1); expect(l.ty).toBeLessThanOrEqual(H); }
  });
  it('single word stays on one line', () => { const r = layoutCore(mk('hello'), 900, 500, false, ch => F.width('serif', ch)); expect(r.wrapped).toBe(false); });
  it('handles a tiny viewport', () => { const A = mk('ab cd'); const r = layoutCore(A, 40, 40, false, ch => F.width('serif', ch)); expect(Number.isFinite(r.S)).toBe(true); });
});

describe('posters', () => {
  for (const id of PRESET_IDS) for (const asp of Object.keys(ASPECTS)) it(`${id} @ ${asp}`, () => {
    const s = sanitize({ preset: id, aspect: asp, posterText: 'in bloom' }), P = buildPoster(F, s);
    for (const t of [0, P.T * 0.25, P.T * 0.5, P.T * 0.99]) { const B = new SvgBackend(F); drawPoster(B, new Renderer(), P, s, t); clean(B.done(P.W, P.H, 'x')); }
  });
  it('loops: t and t+T are identical', () => { const s = sanitize({ preset: 'wind' }), P = buildPoster(F, s), at = (t: number) => { const B = new SvgBackend(F); drawPoster(B, new Renderer(), P, s, t); return B.done(P.W, P.H, 'x'); }; expect(at(1234)).toBe(at(1234 + P.T)); });
  it('poster svg export and empty text', () => { clean(renderPosterSvg(F, sanitize({ posterText: '' }), 100)); clean(renderPosterSvg(F, sanitize({ posterText: 'x'.repeat(80) }), 100)); });
});

describe('fauna and weather', () => {
  it('particles stay finite for every weather type', () => {
    for (const k of Object.keys(AMBIENTS) as (keyof typeof AMBIENTS)[]) {
      const a = new Ambient(), perch = [{ id: 1, x: 100, y: 100, R: 30, kind: 'rose' }];
      for (let i = 0; i < 400; i++) a.update(k, 16, 600, 400, perch, i * 16);
      for (const q of a.ps) { expect(Number.isFinite(q.x + q.y)).toBe(true); }
      const B = new SvgBackend(F); a.draw(B, k, PALETTES[0], 5000); clean(B.done(600, 400, 't'));
    }
  });
  it('critters fly, sit and leave without NaN', () => {
    const f = new Fauna(), perch = [{ id: 7, x: 200, y: 150, R: 30, kind: 'rose' }], B = new SvgBackend(F);
    f.spawn('mixed', 100, 100, 600, 400, perch, 0);
    for (let t = 0; t < 30000; t += 16) f.draw(B, t, 100, PALETTES[0], 600, 400, t > 12000 ? [] : perch);
    clean(B.done(600, 400, 't')); expect(f.critters.length).toBe(0);
  });
});
