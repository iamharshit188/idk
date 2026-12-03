import { describe, expect, it } from 'vitest';
import { decodeGarden, encodeGarden, MAX_TEXT } from '@/engine/config/codec';
import { DEFAULTS, sanitize } from '@/engine/config/settings';
import { CUSTOM_PALETTE } from '@/engine/config/palettes';
import { gardenFromParams } from '@/lib/app/garden-params';

const b64u = (o: unknown) => 'v2.' + Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');

describe('share codes', () => {
  it('round-trips text and visual settings', () => {
    const s = sanitize({ palette: 5, bloom: 'cherry', stem: 'ribbon', leaf: 'fern', font: 'script', typeStyle: 'duo', bg: 'stars', ambient: 'snow', seed: 99, wind: 0.7, density: 1.3 });
    const g = decodeGarden(encodeGarden('héllo wörld 🌸', s))!;
    expect(g.text).toBe('héllo wörld 🌸');
    for (const k of ['palette', 'bloom', 'stem', 'leaf', 'font', 'typeStyle', 'bg', 'ambient', 'seed', 'wind', 'density'] as const) expect(g.settings[k]).toBe(s[k]);
  });
  it('carries the custom palette only when selected', () => {
    const s = sanitize({ palette: CUSTOM_PALETTE, custom: { bg: '#112233', flower: '#AABBCC', stem: '#010203', line: '#FFFFFF', text: '#000000' } });
    expect(decodeGarden(encodeGarden('x', s))!.settings.custom.bg).toBe('#112233');
    expect(encodeGarden('x', DEFAULTS)).not.toContain('custom');
  });
  it('rejects hostile and malformed codes without throwing', () => {
    for (const c of ['', 'v1.abc', 'v2.', 'v2.!!!!', 'v2.' + 'A'.repeat(3000), b64u('not json'), b64u({ t: 5 }), b64u({ t: '   ' }), b64u([]), b64u('null')]) expect(decodeGarden(c)).toBeNull();
  });
  it('strips control characters and caps length', () => {
    const g = decodeGarden(b64u({ t: 'a\u0000b\u0007c' + 'z'.repeat(500) }))!;
    expect(g.text.startsWith('abc')).toBe(true); expect(g.text.length).toBeLessThanOrEqual(MAX_TEXT);
  });
  it('ignores prototype-pollution keys and unknown enum values', () => {
    const g = decodeGarden(b64u('{"t":"x","bloom":"__proto__","stem":"constructor","font":"toString","palette":"1","__proto__":{"polluted":1}}'))!;
    expect(g.settings.bloom).toBe(DEFAULTS.bloom); expect(g.settings.stem).toBe(DEFAULTS.stem); expect(g.settings.font).toBe(DEFAULTS.font); expect(g.settings.palette).toBe(DEFAULTS.palette);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('sanitize', () => {
  it('clamps numbers and rejects NaN/Infinity/strings', () => {
    const s = sanitize({ wind: 9, density: -3, speed: Infinity, weight: NaN, recoil: '12', seed: 1e15, posterText: 'x'.repeat(200) });
    expect(s.wind).toBe(1); expect(s.density).toBe(0.5); expect(s.speed).toBe(DEFAULTS.speed); expect(s.weight).toBe(DEFAULTS.weight); expect(s.recoil).toBe(DEFAULTS.recoil);
    expect(Math.abs(s.seed)).toBeLessThanOrEqual(1e9); expect(s.posterText.length).toBe(40);
  });
  it('validates colours as #RRGGBB', () => {
    const s = sanitize({ custom: { bg: 'red', flower: 'url(javascript:1)', stem: '#abc', line: '#aabbcc', text: 5 } });
    expect(s.custom.bg).toBe(DEFAULTS.custom.bg); expect(s.custom.flower).toBe(DEFAULTS.custom.flower); expect(s.custom.stem).toBe(DEFAULTS.custom.stem); expect(s.custom.line).toBe('#AABBCC'); expect(s.custom.text).toBe(DEFAULTS.custom.text);
  });
  it('survives non-object input', () => { for (const v of [null, undefined, 5, 'x', [], true]) expect(sanitize(v)).toEqual(DEFAULTS); });
});

describe('api params', () => {
  it('falls back safely', () => {
    const g = gardenFromParams(new URLSearchParams('code=garbage&t=hi%00there&bloom=__proto__&palette=abc'));
    expect(g.text).toBe('hithere');
  });
  it('honours valid params', () => { const g = gardenFromParams(new URLSearchParams('t=abc&bloom=lily&palette=4')); expect(g.text).toBe('abc'); expect(g.settings.bloom).toBe('lily'); expect(g.settings.palette).toBe(4); });
});
