import { describe, expect, it } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { ASPECTS } from '@/engine/config/settings';
import { K_DEFAULTS, K_PALETTES } from '@/engine/kinetic/config';
import { TEMPLATES, blurSamples, cleanK, renderKineticSvg } from '@/engine/kinetic/render';
import { bez, decode, ease, kick, noise, spring, stag, tri, wiggle } from '@/engine/kinetic/anim';
import { SvgBackend } from '@/engine/draw/backend';

const F = serverFonts(), S = (o: object = {}) => cleanK({ ...K_DEFAULTS, ...o });

describe('motion toolkit', () => {
  it('bezier curves hit their endpoints and are monotonic for easy-ease', () => {
    for (const c of [ease.io, ease.cine, ease.out, ease.expo, ease.in, ease.back, ease.boing, ease.anti]) { expect(c(0)).toBe(0); expect(c(1)).toBe(1); expect(Number.isFinite(c(0.5))).toBe(true); }
    let last = -1; for (let i = 0; i <= 100; i++) { const v = ease.io(i / 100); expect(v).toBeGreaterThanOrEqual(last - 1e-9); last = v; }
    expect(bez(0, 0, 1, 1)(0.3)).toBeCloseTo(0.3, 3);
  });
  it('overshoot curves really overshoot, anticipation dips below zero', () => {
    expect(Math.max(...Array.from({ length: 101 }, (_, i) => ease.back(i / 100)))).toBeGreaterThan(1.05);
    expect(Math.min(...Array.from({ length: 101 }, (_, i) => ease.anti(i / 100)))).toBeLessThan(-0.05);
    expect(Math.max(...Array.from({ length: 101 }, (_, i) => spring(i / 100)))).toBeGreaterThan(1.05); expect(spring(2)).toBe(1); expect(spring(-1)).toBe(0);
  });
  it('stagger: every letter starts at 0, ends at 1, and later letters lag', () => {
    for (const mode of ['start', 'end', 'center', 'edges', 'random'] as const) for (const n of [1, 2, 7]) for (let i = 0; i < n; i++) { expect(stag(i, n, 0, 0.6, mode)).toBe(0); expect(stag(i, n, 1, 0.6, mode)).toBe(1); }
    expect(stag(0, 5, 0.4)).toBeGreaterThan(stag(4, 5, 0.4));
  });
  it('noise, wiggle, tri and kick stay in range and are deterministic', () => {
    for (let x = -50; x < 50; x += 0.37) { const n = noise(x, 3); expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(1); expect(Math.abs(wiggle(x, 2, 5))).toBeLessThanOrEqual(5); expect(noise(x, 3)).toBe(n); expect(tri(x)).toBeGreaterThanOrEqual(0); expect(tri(x)).toBeLessThanOrEqual(1); }
    expect(kick(0)).toBe(1); expect(kick(1)).toBeLessThan(0.01);
  });
  it('decode scrambles until its turn, keeps spaces and lands exactly on the word', () => {
    const w = 'hello world'; expect(decode(F, 'mono', w, 1, 5)).toBe(w); const mid = decode(F, 'mono', w, 0.4, 1.23); expect([...mid].length).toBe([...w].length); expect(mid[5]).toBe(' ');
    expect(decode(F, 'mono', w, 0, 1.23)).not.toBe(w); expect(decode(F, 'mono', w, 0.4, 1.23)).toBe(mid);
  });
});

describe('motion blur and camera', () => {
  it('sample count follows the setting and the quality scale, never below one', () => {
    expect(blurSamples(S({ mblur: 'off' }), 1)).toBe(1); const soft = blurSamples(S({ mblur: 'soft' }), 1), heavy = blurSamples(S({ mblur: 'heavy' }), 1);
    expect(soft).toBeGreaterThan(1); expect(heavy).toBeGreaterThan(soft); expect(blurSamples(S({ mblur: 'heavy' }), 0)).toBe(1); expect(blurSamples(S({ mblur: 'heavy' }), 0.5)).toBeLessThanOrEqual(heavy);
  });
  it('blur composes sub-frames as nested alpha groups and off does not', () => {
    for (const t of TEMPLATES.slice(0, 3)) { const off = renderKineticSvg(F, S({ template: t.id, mblur: 'off' }), 2.3, 270, 480), on = renderKineticSvg(F, S({ template: t.id, mblur: 'heavy' }), 2.3, 270, 480); expect(on.length, t.id).toBeGreaterThan(off.length); expect(on, t.id).not.toBe(off); expect(on).not.toMatch(/NaN|Infinity/); }
  });
  it('FX 0 removes grain, scanlines and vignette; FX raises them', () => {
    const a = renderKineticSvg(F, S({ template: 'ctos', fx: 0 }), 1.3, 270, 480), b = renderKineticSvg(F, S({ template: 'ctos', fx: 1 }), 1.3, 270, 480);
    expect(a).not.toContain('feTurbulence'); expect(b).toContain('feTurbulence'); expect(b.length).toBeGreaterThan(a.length);
  });
  it('the camera never exposes the frame edge: ground rect covers the viewport for every template and shape', () => {
    for (const t of TEMPLATES) for (const asp of Object.keys(ASPECTS)) { const svg = renderKineticSvg(F, S({ template: t.id, aspect: asp, energy: 1.6 }), 3.21, 300, 300); expect(svg, `${t.id} ${asp}`).toMatch(/<rect x="-2" y="-2"/); }
  });
});

describe('svg backend groups', () => {
  it('emits transform, clip, opacity and blend on a group and uses fill-opacity, never per-element opacity on shapes', () => {
    const B = new SvgBackend(F); B.view = [100, 100];
    B.group({ m: [1, 0, 0, 1, 5, 5], clip: [0, 0, 50, 50], alpha: 0.5, blend: 'screen' }, b => { b.alpha(0.4); b.rect(0, 0, 10, 10, '#ff0000'); b.circle(5, 5, 0, '#00ff00'); });
    const svg = B.done(100, 100); expect(svg).toContain('clip-path'); expect(svg).toContain('mix-blend-mode'); expect(svg).toContain('fill-opacity'); expect(svg).not.toMatch(/<circle[^>]*r="0"/); expect(svg).not.toMatch(/<rect[^>]* opacity=/);
  });
});

describe('svg document validity (browsers resolve duplicate ids to the first definition)', () => {
  it('every id in every template frame is unique, at every blur level', () => {
    for (const t of TEMPLATES) for (const mb of ['off', 'soft', 'heavy']) { const svg = renderKineticSvg(F, S({ template: t.id, mblur: mb }), 2.7, 270, 480), ids = [...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]); expect(new Set(ids).size, `${t.id}/${mb} duplicate ids`).toBe(ids.length); for (const u of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids, `${t.id} dangling ${u[1]}`).toContain(u[1]); }
  });
});

describe('palettes', () => {
  it('every palette is complete, valid hex, and legible (foreground differs from background)', () => {
    for (const p of K_PALETTES) for (const k of ['bg', 'bg2', 'fg', 'a', 'b', 'line'] as const) { expect(p[k], `${p.n}.${k}`).toMatch(/^#[0-9a-fA-F]{6}$/); expect(p.fg.toLowerCase(), p.n).not.toBe(p.bg.toLowerCase()); }
    expect(new Set(K_PALETTES.map(p => p.n)).size).toBe(K_PALETTES.length);
  });
  it('every template renders in every palette without non-finite output', () => {
    for (const t of TEMPLATES) for (let i = 0; i < K_PALETTES.length; i += 3) expect(renderKineticSvg(F, S({ template: t.id, palette: i }), 1.7, 200, 300), `${t.id}/${i}`).not.toMatch(/NaN|Infinity/);
  });
});

import { Resvg } from '@resvg/resvg-js';
describe('rasteriser survival (resvg aborts the whole process on bad geometry)', () => {
  it('every template rasterises across times, shapes, blur levels and texts', () => {
    for (const t of TEMPLATES) for (const [asp, w] of [['9:16', 135], ['1:1', 160], ['16:9', 200]] as const) for (const tm of [0, 0.21, 1.1, 2.9, 4.4, 9.7, 15.3]) for (const [mb, text] of [['heavy', 'make it loud'], ['soft', 'a'], ['off', 'one two three four five six']] as const) {
      const [aw, ah] = ASPECTS[asp], h = Math.round((w * ah) / aw), svg = renderKineticSvg(F, S({ template: t.id, aspect: asp, mblur: mb, text, bpm: t.bpm }), tm, w, h);
      const png = new Resvg(svg, { fitTo: { mode: 'width', value: w }, font: { loadSystemFonts: false } }).render().asPng(); expect(png.length, `${t.id} ${asp} ${tm}`).toBeGreaterThan(100);
    }
  }, 300000);
});
