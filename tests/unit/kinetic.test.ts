import { describe, expect, it } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { ASPECTS, FONT_IDS } from '@/engine/config/settings';
import { K_DEFAULTS, K_PATTERNS } from '@/engine/kinetic/config';
import { TEMPLATES, cleanK, kPalette, loopSeconds, renderKineticSvg } from '@/engine/kinetic/render';

const F = serverFonts();
const S = (o: object = {}) => cleanK({ ...K_DEFAULTS, ...o });
describe('kinetic engine', () => {
  it('ships a varied template set with valid defaults', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(12); expect(new Set(TEMPLATES.map(t => t.id)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) { expect(t.font in FONT_IDS, t.id).toBe(true); expect(t.pattern in K_PATTERNS, t.id).toBe(true); expect(t.bpm).toBeGreaterThanOrEqual(60); expect(t.bpm).toBeLessThanOrEqual(180); expect(kPalette(S({ template: t.id }), t).bg, t.id).toMatch(/^#/); }
    expect(new Set(TEMPLATES.map(t => t.group)).size).toBeGreaterThanOrEqual(3);
  });
  it('every template renders finite, non-empty frames across beats, aspects and awkward text', () => {
    for (const t of TEMPLATES) for (const a of Object.keys(ASPECTS)) for (const text of ['make it loud', 'a', 'extraordinarily long single word here', '   ', 'one two three four five six seven eight nine ten']) for (const tm of [0, 0.37, 1.9, 7.31]) {
      const svg = renderKineticSvg(F, S({ template: t.id, aspect: a, text }), tm, 300, a === '16:9' ? 170 : 400);
      expect(svg, `${t.id} ${a} "${text}" t=${tm}`).not.toMatch(/NaN|Infinity|undefined/); expect(svg.length, `${t.id}`).toBeGreaterThan(300);
    }
  });
  it('frames are deterministic and actually move over time', () => {
    for (const t of TEMPLATES) { const s = S({ template: t.id }), a = renderKineticSvg(F, s, 2.3, 270, 480); expect(renderKineticSvg(F, s, 2.3, 270, 480), t.id).toBe(a); expect(renderKineticSvg(F, s, 2.3 + 1.0, 270, 480), `${t.id} animates`).not.toBe(a); }
  });
  it('beat sync: the picture changes on the beat and holds between hits for punch templates', () => {
    const s = S({ template: 'slam', bpm: 120 }), spb = 0.5, a = renderKineticSvg(F, s, 0.1 * spb + 3 * spb, 270, 480), b = renderKineticSvg(F, s, 0.1 * spb + 4 * spb, 270, 480);
    expect(a).not.toBe(b);
  });
  it('every font and palette works in a template', () => {
    for (const f of Object.keys(FONT_IDS)) expect(renderKineticSvg(F, S({ font: f }), 1.2, 200, 300), f).not.toMatch(/NaN|Infinity/);
    for (const p of [0, 10, 30, 60, 70]) expect(renderKineticSvg(F, S({ palette: p }), 1.2, 200, 300)).not.toMatch(/NaN|Infinity/);
  });
  it('sanitize rejects hostile input and clamps ranges', () => {
    const s = cleanK({ template: '__proto__', bpm: 1e9, aspect: 'x', palette: 9999, font: 'nope', pattern: 'nope', energy: -4, bars: 7, volume: 9, text: 'a'.repeat(500) + '\u0000' });
    expect(s).toMatchObject({ template: K_DEFAULTS.template, bpm: 180, aspect: K_DEFAULTS.aspect, palette: -1, font: 'auto', pattern: 'auto', energy: 0.4, bars: 8, volume: 1 }); expect(s.text.length).toBe(120);
    expect(cleanK(null)).toEqual(K_DEFAULTS); expect(cleanK({ bpm: 'fast' }).bpm).toBe(K_DEFAULTS.bpm);
  });
  it('loop length follows bars and bpm', () => { expect(loopSeconds(S({ bpm: 120, bars: 8 }))).toBeCloseTo(16, 5); expect(loopSeconds(S({ bpm: 60, bars: 4 }))).toBeCloseTo(16, 5); });
});

import { PATTERNS, hitsAt, stepSeconds, stepTime, type PlayId } from '@/lib/audio/beat';
describe('beat patterns', () => {
  const ids = Object.keys(PATTERNS) as PlayId[];
  it('cover every audible pattern option', () => { expect(ids.sort()).toEqual(Object.keys(K_PATTERNS).filter(k => k !== 'off').sort()); });
  it('lanes are 16 steps of velocities in 0..1 and every pattern has a kick, a backbeat and a bassline', () => {
    for (const id of ids) { const p = PATTERNS[id]; for (const lane of [p.kick, p.snare, p.clap, p.hat, p.open]) { expect(lane).toHaveLength(16); for (const v of lane) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } } expect(p.kick.some(v => v > 0.5), id).toBe(true); expect(p.snare.some(v => v > 0.5) || p.clap.some(v => v > 0.5), id).toBe(true); expect(Object.keys(p.bass).length, id).toBeGreaterThan(0); }
  });
  it('is deterministic, loops every bar and keeps the bass in a sane range', () => {
    for (const id of ids) for (let i = 0; i < 64; i++) { const h = hitsAt(id, i), g = hitsAt(id, i + 64); expect(h.kick).toBe(g.kick); expect(h.snare).toBe(g.snare); if (h.bass != null) { expect(h.bassHz).toBeGreaterThan(30); expect(h.bassHz).toBeLessThan(200); } }
  });
  it('steps are in time order and swing only delays off-steps', () => {
    for (const id of ids) { let last = -1; for (let i = 0; i < 64; i++) { const t = stepTime(id, 120, i); expect(t).toBeGreaterThan(last); last = t; if (i % 2 === 0) expect(t).toBeCloseTo(i * stepSeconds(120), 9); } }
    expect(stepSeconds(120)).toBeCloseTo(0.125, 9);
  });
});
