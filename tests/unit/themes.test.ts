import { describe, expect, it } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { renderGardenSvg } from '@/engine/garden/svg';
import { AMBIENTS, BACKGROUNDS, BLOOMS, DEFAULTS, FONT_IDS, HIDDEN_AMBIENTS, HIDDEN_BACKGROUNDS, HIDDEN_BLOOMS, HIDDEN_FONTS, HIDDEN_TYPES, INSTRUMENTS, PICKER_BACKGROUNDS, PICKER_BLOOM_GROUPS, PICKER_FONTS, PICKER_TYPES, SCALES, TYPES, sanitize } from '@/engine/config/settings';
import { PALETTES, CUSTOM_PALETTE, RANDOM_PALETTE, PICKER_PALETTES, PICKER_PALETTE_IDS, HIDDEN_PALETTES } from '@/engine/config/palettes';
import { lum } from '@/engine/core/color';
import { HIDDEN_THEME_IDS, PICKER_THEMES, THEMES, THEME_GROUPS, themeById, themePatch } from '@/engine/config/themes';
import { SCALE_STEPS, OCTAVE_MUL, degreeFor, freqFor } from '@/lib/audio/music';
import { decodeGarden, encodeGarden } from '@/engine/config/codec';

const F = serverFonts();

describe('themes', () => {
  it('has unique ids, valid groups, enough variety', () => {
    const ids = new Set(THEMES.map(t => t.id)); expect(ids.size).toBe(THEMES.length); expect(THEMES.length).toBeGreaterThanOrEqual(30);
    const groups = new Set(THEME_GROUPS.map(g => g.id)); for (const t of THEMES) expect(t.group === 'real' || groups.has(t.group as never), t.id).toBe(true);
    expect(THEMES.filter(t => t.group === 'real').every(t => t.hidden)).toBe(true);
    for (const g of THEME_GROUPS) expect(THEMES.filter(t => t.group === (g.id as string)).length, g.id).toBeGreaterThan(0);
  });
  it('the picker shows 14 Classic themes first, then 21 in Bloom, Print, Night, Seasons; the rest stay resolvable', () => {
    expect(THEME_GROUPS.map(g => g.label)).toEqual(['Classic', 'Bloom', 'Print', 'Night', 'Seasons']);
    const by = (g: string) => PICKER_THEMES.filter(t => t.group === g).map(t => t.id);
    expect(by('bloom')).toEqual(['meadow', 'cherry-blossom', 'poppy-field', 'spring-tulips', 'hibiscus-tropics']);
    expect(by('print')).toEqual(['woodblock', 'cyanotype', 'risograph', 'matisse', 'botanical-plate', 'typewriter']);
    expect(by('night')).toEqual(['rose-garden', 'lotus-pond', 'dark-academia', 'starfield', 'night-market']);
    expect(by('seasons')).toEqual(['autumn-maple', 'mushroom-grove', 'pine-forest', 'winter-night', 'coral-reef']);
    expect(by('classic')).toHaveLength(14); expect(by('real')).toHaveLength(0); expect(PICKER_THEMES.length).toBe(21 + 14); expect(HIDDEN_THEME_IDS.size).toBe(THEMES.length - 35);
    for (const id of ['sunflower-field', 'candy-land', 'crystal-cave', 'sunset-drive']) { expect(themeById(id)?.hidden, id).toBe(true); expect(HIDDEN_THEME_IDS.has(id)).toBe(true); }
  });
  it('no shown theme leans on a hidden lettering, background, font or weather', () => {
    for (const t of PICKER_THEMES) { expect(HIDDEN_TYPES.has(t.typeStyle), t.id).toBe(false); expect(HIDDEN_BACKGROUNDS.has(t.bg), t.id).toBe(false); expect(HIDDEN_FONTS.has(t.font), t.id).toBe(false); expect(HIDDEN_AMBIENTS.has(t.ambient), t.id).toBe(false); expect(HIDDEN_PALETTES.has(themePatch(t).palette!), t.id).toBe(false); }
  });
  it('picker option lists hide without deleting', () => {
    expect(Object.keys(PICKER_TYPES)).toHaveLength(5); expect(Object.keys(PICKER_BACKGROUNDS)).toHaveLength(20); expect(Object.keys(PICKER_FONTS)).toHaveLength(8);
    expect(Object.keys(TYPES)).toHaveLength(7); expect(Object.keys(BACKGROUNDS)).toHaveLength(28); expect(Object.keys(FONT_IDS)).toHaveLength(12); expect(Object.keys(AMBIENTS)).toHaveLength(13);
    for (const g of PICKER_BLOOM_GROUPS) for (const k of Object.keys(g.items)) expect(HIDDEN_BLOOMS.has(k as never), k).toBe(false);
    expect(PICKER_BLOOM_GROUPS.reduce((n, g) => n + Object.keys(g.items).length, 0)).toBe(Object.keys(BLOOMS).length - HIDDEN_BLOOMS.size);
    expect(TYPES.riso).toBe('Riso'); expect(BACKGROUNDS.gradient).toBe('Glow'); expect(BACKGROUNDS.paper).toBe('Notebook');
    // every old value still sanitizes to itself
    for (const k of [...HIDDEN_TYPES]) expect(sanitize({ typeStyle: k }).typeStyle).toBe(k);
    for (const k of [...HIDDEN_BACKGROUNDS]) expect(sanitize({ bg: k }).bg).toBe(k);
    for (const k of [...HIDDEN_FONTS]) expect(sanitize({ font: k }).font).toBe(k);
    for (const k of [...HIDDEN_AMBIENTS]) expect(sanitize({ ambient: k }).ambient).toBe(k);
    for (const k of [...HIDDEN_BLOOMS]) expect(sanitize({ bloom: k }).bloom).toBe(k);
    for (const i of [...HIDDEN_PALETTES]) expect(sanitize({ palette: i }).palette).toBe(i);
  });
  it('picker palettes: split by ground, all distinct, list only ever grows and stays below the custom index', () => {
    expect(PALETTES.length).toBe(95); expect(PALETTES.length).toBeLessThanOrEqual(CUSTOM_PALETTE); expect(PALETTES[70].n).toBe('Aster'); expect(PALETTES[71].n).toBe('Conservatory'); expect(PALETTES[69].n).toBe('Velvet'); expect(PALETTES[12].n).toBe('Sakura');
    expect(new Set(PICKER_PALETTE_IDS).size).toBe(48); expect(HIDDEN_PALETTES.size).toBe(PALETTES.length - 48);
    for (const i of PICKER_PALETTES.dark) expect(lum(PALETTES[i].bg), PALETTES[i].n).toBeLessThan(0.45);
    for (const i of PICKER_PALETTES.light) expect(lum(PALETTES[i].bg), PALETTES[i].n).toBeGreaterThan(0.45);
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
