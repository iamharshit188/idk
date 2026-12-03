import { describe, expect, it } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { renderGardenSvg } from '@/engine/garden/svg';
import { DEFAULTS, INSTRUMENTS, SCALES, sanitize } from '@/engine/config/settings';
import { PALETTES, CUSTOM_PALETTE, RANDOM_PALETTE } from '@/engine/config/palettes';
import { THEMES, THEME_GROUPS, themeById, themePatch } from '@/engine/config/themes';
import { SCALE_STEPS, OCTAVE_MUL, degreeFor, freqFor } from '@/lib/audio/music';
import { decodeGarden, encodeGarden } from '@/engine/config/codec';

const F = serverFonts();

describe('themes', () => {
  it('has unique ids, valid groups, enough variety', () => {
    const ids = new Set(THEMES.map(t => t.id)); expect(ids.size).toBe(THEMES.length); expect(THEMES.length).toBeGreaterThanOrEqual(30);
    const groups = new Set(THEME_GROUPS.map(g => g.id)); for (const t of THEMES) expect(groups.has(t.group as never), t.id).toBe(true);
    for (const g of THEME_GROUPS) expect(THEMES.filter(t => t.group === (g.id as string)).length, g.id).toBeGreaterThan(0);
    expect(THEMES.filter(t => t.group === 'flowers').length).toBeGreaterThanOrEqual(10);
  });
  it('every theme patches into valid settings and renders clean SVG', () => {
    for (const t of THEMES) {
      const p = themePatch(t), s = sanitize({ ...DEFAULTS, ...p });
      expect(s.theme).toBe(t.id); expect(s.bloom, t.id).toBe(t.bloom); expect(s.instrument).toBe(t.instrument); expect(s.palette).toBeLessThan(PALETTES.length);
      const out = renderGardenSvg(F, 'Ab', { ...s, seed: 3 }, { width: 360, height: 230 });
      expect(out, t.id).not.toMatch(/NaN|Infinity|undefined/); expect(out.startsWith('<svg')).toBe(true);
    }
  });
  it('themes never touch sound on/off or volume, and reset tunables', () => {
    const p = themePatch(THEMES[0]) as Record<string, unknown>; expect('sound' in p).toBe(false); expect('volume' in p).toBe(false);
    const dirty = sanitize({ ...DEFAULTS, wind: 1, density: 1.6, bloomSize: 1.7 }); const next = sanitize({ ...dirty, ...themePatch(themeById('rose-garden')!) }, dirty);
    expect(next.bloomSize).toBe(1);
  });
  it('share codes carry the look, not the theme label; bad ids are dropped', () => {
    const s = sanitize({ ...DEFAULTS, ...themePatch(themeById('cherry-blossom')!) }); const back = decodeGarden(encodeGarden('hi', s)); expect(back?.settings.bloom).toBe('cherry'); expect(back?.settings.palette).toBe(s.palette); expect(back?.settings.theme).toBe('');
    expect(sanitize({ theme: 'Bad Id!' } as never).theme).toBe('');
  });
  it('palette sentinels stay out of the real palette range', () => { expect(CUSTOM_PALETTE).toBeGreaterThanOrEqual(PALETTES.length); expect(RANDOM_PALETTE).toBeGreaterThan(CUSTOM_PALETTE); expect(sanitize({ palette: RANDOM_PALETTE } as never).palette).toBe(RANDOM_PALETTE); });
});

describe('music helpers', () => {
  it('every scale is ascending inside one octave', () => { for (const k of Object.keys(SCALES) as (keyof typeof SCALES)[]) { const st = SCALE_STEPS[k]; expect(st[0]).toBe(0); for (let i = 1; i < st.length; i++) expect(st[i]).toBeGreaterThan(st[i - 1]); expect(st[st.length - 1]).toBeLessThan(12); } });
  it('letters climb monotonically and stay in range', () => {
    for (const k of Object.keys(SCALES) as (keyof typeof SCALES)[]) { let prev = -1; for (const c of 'abcdefghijklmnopqrstuvwxyz') { const d = degreeFor(c, k); expect(d).toBeGreaterThanOrEqual(prev); prev = d; } expect(degreeFor('z', k)).toBeLessThan(SCALE_STEPS[k].length * 2.5 + 1); expect(degreeFor('7', k)).toBeGreaterThanOrEqual(0); expect(Number.isFinite(degreeFor('😀', k))).toBe(true); }
  });
  it('frequencies rise with degree and are audible for every instrument', () => {
    for (const k of Object.keys(SCALES) as (keyof typeof SCALES)[]) for (let d = 1; d < 20; d++) expect(freqFor(k, d)).toBeGreaterThan(freqFor(k, d - 1));
    for (const i of Object.keys(INSTRUMENTS) as (keyof typeof INSTRUMENTS)[]) { const lo = freqFor('penta', 0) * OCTAVE_MUL[i], hi = freqFor('penta', 13) * OCTAVE_MUL[i]; expect(lo).toBeGreaterThan(60); expect(hi).toBeLessThan(9000); }
  });
});
