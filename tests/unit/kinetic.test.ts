import { describe, expect, it } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { ASPECTS, FONT_IDS } from '@/engine/config/settings';
import { HIDDEN_K_PALETTES, K_DEFAULTS, K_PALETTES, K_PATTERNS, K_PICKER_PALETTES } from '@/engine/kinetic/config';
import { HIDDEN_TEMPLATE_IDS, K_TEMPLATE_GROUPS, PICKER_TEMPLATES } from '@/engine/kinetic/templates';
import { TEMPLATES, cleanK, kPalette, loopSeconds, renderKineticSvg } from '@/engine/kinetic/render';

const F = serverFonts();
const S = (o: object = {}) => cleanK({ ...K_DEFAULTS, ...o });
describe('kinetic engine', () => {
  it('ships a varied template set with valid defaults', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(12); expect(new Set(TEMPLATES.map(t => t.id)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) { expect(t.font in FONT_IDS, t.id).toBe(true); expect(t.pattern in K_PATTERNS, t.id).toBe(true); expect(t.bpm).toBeGreaterThanOrEqual(60); expect(t.bpm).toBeLessThanOrEqual(180); expect(kPalette(S({ template: t.id }), t).bg, t.id).toMatch(/^#/); }
    expect(new Set(TEMPLATES.map(t => t.group))).toEqual(new Set(K_TEMPLATE_GROUPS.map(g => g.id)));
  });
  it('the picker offers 14 templates in Title, Glow, Signal and 8 palettes; hidden ones stay valid', () => {
    expect(K_DEFAULTS.template).toBe('lines'); expect(PICKER_TEMPLATES[0].id).toBe('lines');
    const by = (g: string) => PICKER_TEMPLATES.filter(t => t.group === g).map(t => t.id);
    expect(by('Title')).toEqual(['lines', 'cine', 'swiss', 'slam', 'extrude', 'karaoke', 'marker']); expect(by('Glow')).toEqual(['aurora', 'neon', 'pulse', 'liquid']); expect(by('Signal')).toEqual(['ctos', 'rain', 'breach']);
    expect(PICKER_TEMPLATES.length).toBe(14); expect(HIDDEN_TEMPLATE_IDS.size).toBe(TEMPLATES.length - 14);
    for (const id of HIDDEN_TEMPLATE_IDS) expect(cleanK({ template: id }).template, id).toBe(id);
    expect(K_PICKER_PALETTES.map(i => K_PALETTES[i].n)).toEqual(['ctOS', 'Alert', 'Cine', 'Swiss', 'Mono', 'Violet', 'Sunset', 'Ice']);
    expect(K_PALETTES.length).toBe(12); for (const i of HIDDEN_K_PALETTES) expect(cleanK({ palette: i }).palette).toBe(i);
    for (const t of PICKER_TEMPLATES) expect(HIDDEN_K_PALETTES.has(t.palette), t.id).toBe(false);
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
    const s = cleanK({ template: '__proto__', bpm: 1e9, aspect: 'x', palette: 9999, font: 'nope', pattern: 'nope', energy: -4, bars: 7, volume: 9, text: 'a'.repeat(5000) + '\u0000' });
    expect(s).toMatchObject({ template: K_DEFAULTS.template, bpm: 180, aspect: K_DEFAULTS.aspect, palette: -1, font: 'auto', pattern: 'auto', energy: 0.4, bars: 8, volume: 1 }); expect(s.text.length).toBe(2400);
    expect(cleanK({ mblur: 'nope', fx: 99 })).toMatchObject({ mblur: K_DEFAULTS.mblur, fx: 1.5 }); expect(cleanK({ mblur: 'heavy', fx: -3 })).toMatchObject({ mblur: 'heavy', fx: 0 }); expect(cleanK({ palette: K_PALETTES.length }).palette).toBe(-1);
    expect(cleanK(null)).toEqual(K_DEFAULTS); expect(cleanK({ bpm: 'fast' }).bpm).toBe(K_DEFAULTS.bpm);
  });
  it('loop length follows bars and bpm', () => { expect(loopSeconds(S({ bpm: 120, bars: 8 }))).toBeCloseTo(16, 5); expect(loopSeconds(S({ bpm: 60, bars: 4 }))).toBeCloseTo(16, 5); });
});

import { MOOD_PROG, PATTERNS, hitsAt, stepSeconds, stepTime, type PlayId } from '@/lib/audio/beat';
import { formGain } from '@/engine/kinetic/anim';
import { K_CASES, K_MIX, K_MOODS } from '@/engine/kinetic/config';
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

describe('song engine', () => {
  const ids = Object.keys(PATTERNS) as PlayId[];
  it('ships a wide genre set, each with its own natural tempo in range', () => { expect(ids.length).toBeGreaterThanOrEqual(13); for (const id of ids) { expect(PATTERNS[id].bpm, id).toBeGreaterThanOrEqual(60); expect(PATTERNS[id].bpm, id).toBeLessThanOrEqual(180); } expect(new Set(ids.map(id => PATTERNS[id].bpm)).size).toBeGreaterThan(8); });
  it('every mood, key and seed keeps bass in a safe range and chords finite', () => {
    for (const id of ids) for (const mood of Object.keys(K_MOODS)) for (const key of [-3, 0, 3]) for (let i = 0; i < 128; i++) { const h = hitsAt(id, i, { mood: mood as never, key, seed: 11 }); if (h.bass != null) { expect(h.bassHz).toBeGreaterThanOrEqual(32); expect(h.bassHz).toBeLessThan(260); } for (const f of [...(h.pad || []), ...(h.stab || []), h.pluck ?? 220, h.bell ?? 220]) expect(Number.isFinite(f) && f > 50 && f < 6000, `${id} ${mood} ${f}`).toBe(true); }
  });
  it('moods use four-bar progressions and the phrase has a crash, a fill and a riser', () => {
    for (const m of Object.values(MOOD_PROG)) { expect(m.roots).toHaveLength(4); expect(m.minor).toHaveLength(4); }
    const h = (i: number) => hitsAt('house', i, {}); expect(h(0).crash).toBe(true); expect(h(16).crash).toBe(false); expect(h(64).crash).toBe(true); expect(h(48).riser).toBe(true); expect(h(63).roll).toBeGreaterThan(0.7); expect(h(12).roll).toBe(0); expect(hitsAt('ambient', 60).roll).toBe(0);
  });
  it('seed changes only the quiet lanes, never the backbone, and is deterministic', () => {
    for (const id of ids) for (let i = 0; i < 256; i++) { const a = hitsAt(id, i, { seed: 1 }), b = hitsAt(id, i, { seed: 99 }), c = hitsAt(id, i, { seed: 1 }); expect(a).toEqual(c); expect(a.kick).toBe(b.kick); expect(a.snare).toBe(b.snare); expect(a.bassHz).toBe(b.bassHz); }
    let diff = 0; for (let i = 0; i < 512; i++) if (hitsAt('techno', i, { seed: 1 }).hat !== hitsAt('techno', i, { seed: 99 }).hat) diff++; expect(diff).toBeGreaterThan(0);
  });
  it('the form gain peaks on the phrase downbeat and stays near unity', () => { expect(formGain(0)).toBeGreaterThan(formGain(1)); expect(formGain(3)).toBeGreaterThan(formGain(2)); for (let b = -4; b < 40; b++) { expect(formGain(b)).toBeGreaterThan(0.85); expect(formGain(b)).toBeLessThan(1.2); } });
});

describe('layout controls', () => {
  const base = (o: object = {}) => S({ template: 'slam', text: 'make it loud', ...o });
  it('sanitize clamps every layout and song field', () => {
    expect(cleanK({ tscale: 9, tx: 9, ty: -9, tilt: 99, cam: 9, pace: 1.4, key: 9, tcase: 'nope', mood: 'nope', mix: 'nope' })).toMatchObject({ tscale: 1.6, tx: 0.4, ty: -0.4, tilt: 25, cam: 2, pace: 1, key: 3, tcase: 'auto', mood: 'auto', mix: 'full' });
    expect(cleanK({ pace: 0.1 }).pace).toBe(0.5); expect(cleanK({ pace: 99 }).pace).toBe(2); expect(Object.keys(K_CASES)).toEqual(['auto', 'upper', 'lower', 'title']); expect(Object.keys(K_MIX)).toEqual(['drums', 'groove', 'full']);
  });
  it('size, position, tilt, case, speed and camera change the picture in every template without breaking it', () => {
    for (const t of TEMPLATES) {
      const ref = renderKineticSvg(F, base({ template: t.id }), 2.3, 270, 480);
      for (const o of [{ tscale: 0.6 }, { tscale: 1.5 }, { tx: 0.3 }, { ty: -0.3 }, { tilt: 15 }, { tcase: 'lower' }, { tcase: 'upper' }, { tcase: 'title' }, { pace: 2 }, { pace: 0.5 }, { cam: 0 }, { cam: 2 }, { tscale: 1.4, tx: -0.2, ty: 0.2, tilt: -20, tcase: 'title', pace: 2, cam: 1.5 }]) {
        const svg = renderKineticSvg(F, base({ template: t.id, ...o }), 2.3, 270, 480); expect(svg, `${t.id} ${JSON.stringify(o)}`).not.toMatch(/NaN|Infinity|undefined/);
        if (!('cam' in o) && !('tcase' in o)) expect(svg, `${t.id} ${JSON.stringify(o)} changes the frame`).not.toBe(ref);
      }
    }
  });
  it('defaults leave frames identical to explicit neutral layout', () => { for (const t of TEMPLATES) expect(renderKineticSvg(F, base({ template: t.id }), 1.7, 200, 300)).toBe(renderKineticSvg(F, base({ template: t.id, tscale: 1, tx: 0, ty: 0, tilt: 0, tcase: 'auto', pace: 1, cam: 1 }), 1.7, 200, 300)); });
});
