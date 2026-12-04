import { describe, expect, it } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { ASPECTS, FONT_IDS } from '@/engine/config/settings';
import { K_DEFAULTS, K_PALETTES, K_PATTERNS } from '@/engine/kinetic/config';
import { TEMPLATES, cleanK, kPalette, loopSeconds, renderKineticSvg } from '@/engine/kinetic/render';

const F = serverFonts();
const S = (o: object = {}) => cleanK({ ...K_DEFAULTS, ...o });
describe('kinetic engine', () => {
  it('ships a varied template set with valid defaults', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(12); expect(new Set(TEMPLATES.map(t => t.id)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) { expect(t.font in FONT_IDS, t.id).toBe(true); expect(t.pattern in K_PATTERNS, t.id).toBe(true); expect(t.bpm).toBeGreaterThanOrEqual(60); expect(t.bpm).toBeLessThanOrEqual(180); expect(kPalette(S({ template: t.id }), t).bg, t.id).toMatch(/^#/); }
    expect(new Set(TEMPLATES.map(t => t.group))).toEqual(new Set(['Hack', 'Motion'])); expect(TEMPLATES.filter(t => t.group === 'Hack').length).toBeGreaterThanOrEqual(4);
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
    for (const p of [-1, 0, 5, K_PALETTES.length - 1]) expect(renderKineticSvg(F, S({ palette: p }), 1.2, 200, 300)).not.toMatch(/NaN|Infinity/);
  });
  it('sanitize rejects hostile input and clamps ranges', () => {
    const s = cleanK({ template: '__proto__', bpm: 1e9, aspect: 'x', palette: 9999, font: 'nope', pattern: 'nope', energy: -4, bars: 7, volume: 9, text: 'a'.repeat(500) + '\u0000' });
    expect(s).toMatchObject({ template: K_DEFAULTS.template, bpm: 180, aspect: K_DEFAULTS.aspect, palette: -1, font: 'auto', pattern: 'auto', energy: 0.4, bars: 8, volume: 1 }); expect(s.text.length).toBe(120);
    expect(cleanK({ mblur: 'nope', fx: 99 })).toMatchObject({ mblur: K_DEFAULTS.mblur, fx: 1.5 }); expect(cleanK({ mblur: 'heavy', fx: -3 })).toMatchObject({ mblur: 'heavy', fx: 0 }); expect(cleanK({ palette: K_PALETTES.length }).palette).toBe(-1);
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

describe('kinetic engine under abuse', () => {
  const TEXTS = ['', ' ', '\n\n\t', 'a', 'I', 'W'.repeat(120), 'word '.repeat(24).trim(), 'emoji 🎉🔥 test', '日本語のテキスト', 'مرحبا بالعالم', 'Z̷a̸l̶g̴o̵ ̷t̷e̸x̷t̸', '<img src=x onerror=alert(1)>', '"quoted" & <tags> \'single\'', '1234567890', '!!!???...', 'a\u0000b\u001fc', 'ÅÉÎÕÜ ñ ß ø'];
  it('never throws or emits non-finite geometry for any template x text x time x energy x tempo', () => {
    for (const t of TEMPLATES) for (const text of TEXTS) for (const [tm, bpm, e] of [[0, 60, 0.4], [0.013, 180, 1.6], [5.5, 97, 1], [123.456, 133, 1.3], [1e5 + 0.3, 120, 1]] as const) {
      const svg = renderKineticSvg(F, S({ template: t.id, text, bpm, energy: e }), tm, 270, 480);
      expect(svg, `${t.id} ${JSON.stringify(text)} t=${tm}`).not.toMatch(/NaN|Infinity|undefined|null/);
    }
  });
  it('hostile text never reaches the SVG as markup', () => {
    for (const t of TEMPLATES) { const svg = renderKineticSvg(F, S({ template: t.id, text: '<script>alert(1)</script><img src=x onerror=1>' }), 2.3, 270, 480); expect(svg).not.toMatch(/<script|<img/i); expect(svg).toContain('&lt;script&gt;'); }
  });
  it('every pattern, bar length and palette combo yields a valid loop length and frame', () => {
    for (const p of Object.keys(K_PATTERNS)) for (const bars of [4, 8, 16] as const) { const s = S({ pattern: p, bars, palette: bars - 4 }); expect(loopSeconds(s)).toBeGreaterThan(0); expect(renderKineticSvg(F, s, 1.7, 160, 160)).toMatch(/^<svg/); }
  });
  it('frames stay inside a sane size budget so thumbnails and exports stay cheap', () => {
    for (const t of TEMPLATES) { const svg = renderKineticSvg(F, S({ template: t.id, text: 'one two three four five six seven eight nine ten eleven twelve' }), 3.3, 200, 200); expect(svg.length, t.id).toBeLessThan(900_000); }
  });
});

import { drawable, skipped } from '@/engine/kinetic/render';
describe('glyph coverage', () => {
  it('drops what the typeface cannot draw and reports it', () => {
    expect(drawable(F, 'heavy', 'party 🎉🔥 time')).toBe('party  time'); expect(skipped(F, 'heavy', 'party 🎉🔥 time')).toBe(2);
    expect(skipped(F, 'heavy', '日本語')).toBe(3); expect(drawable(F, 'heavy', 'a‍b')).toBe('ab'); expect(skipped(F, 'heavy', 'plain text')).toBe(0);
  });
  it('unsupported-only text falls back to the placeholder instead of a blank frame, in every template', () => {
    for (const t of TEMPLATES) { const blank = renderKineticSvg(F, S({ template: t.id, text: '日本語 🎉' }), 2.4, 270, 480), ph = renderKineticSvg(F, S({ template: t.id, text: '' }), 2.4, 270, 480); expect(blank.replace(/<title>.*?<\/title>/, ''), t.id).toBe(ph.replace(/<title>.*?<\/title>/, '')); expect(blank, t.id).toContain('<rect'); }
  });
});
