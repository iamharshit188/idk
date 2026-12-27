import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { renderGardenSvg, renderPosterSvg } from '@/engine/garden/svg';
import { Scene } from '@/engine/garden/scene';
import { drawPlanted } from '@/engine/garden/planted';
import { drawBloomReal } from '@/engine/draw/blooms';
import { REAL, settle } from '@/engine/draw/real';
import { SvgBackend, lin, rad } from '@/engine/draw/backend';
import { Ambient } from '@/engine/draw/fauna';
import { kin, lum, tone } from '@/engine/core/color';
import { AMBIENTS, BLOOMS, DEFAULTS, HABITS, PRESET_IDS, sanitize, type HabitId } from '@/engine/config/settings';
import { THEMES, themeById, themePatch } from '@/engine/config/themes';
import { PALETTES } from '@/engine/config/palettes';
import { decodeGarden, encodeGarden } from '@/engine/config/codec';

const F = serverFonts(), md5 = (s: string) => createHash('md5').update(s).digest('hex').slice(0, 10), size = { width: 700, height: 420 };
const look = (id: string, over = {}) => sanitize({ ...DEFAULTS, ...themePatch(themeById(id)!), seed: 3, ...over });

describe('old gardens are untouched', () => {
  // recorded before the lifelike finish, habits and new palettes were added
  const GOLD: Record<string, string> = { 'meadow': '0cbf829f75', 'cherry-blossom': 'a22b39a152', 'poppy-field': '26e75b8c9c', 'spring-tulips': '2c89793000', 'hibiscus-tropics': '9bd726a9a9', 'woodblock': '162743e0a0', 'cyanotype': 'fd7f207ebd', 'risograph': '395820d7ae', 'matisse': '52e5f99f04', 'botanical-plate': '504045164c', 'typewriter': 'f50cd8da1d', 'rose-garden': '086f8b9eb2', 'lotus-pond': 'e6d70dd465', 'dark-academia': '60f8e3e0bb', 'starfield': '96e2391396', 'night-market': '6206b051d1', 'autumn-maple': '9396f9cb9a', 'mushroom-grove': 'a571ade5a2', 'pine-forest': '88965183d0', 'winter-night': '66bb928f05', 'coral-reef': '44126094a5', 'sunflower-field': 'a386e9a832', 'lavender-fields': 'ab7c8a10d4', 'dandelion-wish': 'ff626c3557', 'aster-dusk': '98baab639a', 'daisy-chain': '0b6f5a0da1', 'peony-evening': '43c9b7cc10', 'wisteria-rain': '873770372d', 'art-nouveau': '6b8bdbe3e0', 'sumi-ink': '7f90065829', 'pastel-hotel': '8832a1b0b3', 'lichen-moss': '395c0325c5', 'first-snow': '85f7f70810', 'deep-sea': '20cc01e034', 'seashore': 'e1fe76b470', 'nebula': 'df35029ffd', 'crystal-cave': '8f4c77a19e', 'moon-garden': 'e0d8cdd2aa', 'candy-land': '671fed6ea6', 'valentine': 'f095d0fadc', 'cotton-sky': 'd213e3d479', 'retro-print': 'e285f10983', 'sunset-drive': 'c7591ccf14' };
  it('the older themes still draw exactly the same picture', () => { for (const [id, h] of Object.entries(GOLD)) expect(md5(renderGardenSvg(F, 'Old garden', look(id), size)), id).toBe(h); });
  it('a code without a habit decodes to the wild habit', () => {
    const code = 'v2.' + Buffer.from(JSON.stringify({ t: 'hi', palette: 69, seed: 5 })).toString('base64url'), g = decodeGarden(code)!; expect(g.settings.habit).toBe('wild'); expect(g.settings.finish).toBe('flat');
  });
});

describe('gradient and sprite primitives (SVG)', () => {
  it('reuses equal gradients and sprites, keeps opacity out of the shared copy', () => {
    const B = new SvgBackend(F), q = lin(0, 0, 0, 10, [[0, '#FF0000'], [1, '#0000FF', 0.5]]); B.poly([[0, 0], [9, 0], [9, 9]], q); B.glow(5, 5, 4, q); B.glow(5, 5, 4, rad(5, 5, 4, [[0, '#FFFFFF'], [1, '#FFFFFF', 0]]));
    B.alpha(0.5); for (let i = 0; i < 3; i++) B.sprite('dot', [0, 0, 9, 9], [1, 0, 0, 1, i * 10, 0], 1, G => G.circle(3, 3, 3, '#00FF00')); B.alpha(1);
    const out = B.done(100, 100, 't'); expect(out.match(/<linearGradient/g)).toHaveLength(1); expect(out.match(/<radialGradient/g)).toHaveLength(1); expect(out.match(/<use /g)).toHaveLength(3); expect(out.match(/#00FF00/g)).toHaveLength(1); expect(out.match(/<use [^>]*opacity="0.5"/g)).toHaveLength(3); expect(out).toContain('stop-opacity="0.5"');
  });
});

describe('lifelike finish', () => {
  it('every bloom draws clean at every stage of opening', () => {
    const C = PALETTES[71]; for (const id of Object.keys(BLOOMS)) for (const a of [-50, 0, 40, 300, 700, 1500, 9000]) { const B = new SvgBackend(F); drawBloomReal(B, C, id as never, { k: 'bloom', id: 1, kr: 0.4, x: 0, y: 0, R: 1, rot: 0, ph1: 1, ph2: 2, turns: 2, n: 9, layer: 0, d0: 0 }, 50, 50, 30, 0.2, a); expect(B.done(100, 100, ''), id + a).not.toMatch(/NaN|Infinity|undefined/); }
  });
  it('opening never overshoots or steps back', () => { let p = 0; for (let t = 0; t <= 3; t += 0.01) { const v = settle(t); expect(v).toBeGreaterThanOrEqual(p); expect(v).toBeLessThanOrEqual(1); p = v; } expect(settle(2)).toBeGreaterThan(0.99); });
  it('a full garden stays a reasonable SVG', () => { const out = renderGardenSvg(F, 'the quick brown fox jumps over the lazy dog and '.repeat(4).slice(0, 160), look('conservatory'), { width: 1600, height: 1000 }); expect(out.length).toBeLessThan(3.6e6); expect(out).not.toMatch(/NaN|undefined/); });
  it('posters loop without a seam', () => { for (const preset of PRESET_IDS) { const s = look('red-velvet', { preset, posterText: 'ab', aspect: '1:1' }); const T = { breathe: 3000, wind: 4000, typed: 5000, spin: 5000, visit: 7000 }[preset as string] ?? 6000; expect(md5(renderPosterSvg(F, s, 900)), preset).toBe(md5(renderPosterSvg(F, s, 900 + T))); } });
  it('tones keep their hue family and move the lightness the right way', () => { for (const c of ['#B3122A', '#F6B21B', '#4F7FD0', '#5C8A3E', '#FFFFFF', '#101010']) { expect(tone(c, 0.4)).toMatch(/^#[0-9a-f]{6}$/); expect(lum(tone(c, 0.4))).toBeGreaterThanOrEqual(lum(c) - 0.01); expect(lum(tone(c, -0.4))).toBeLessThanOrEqual(lum(c)); } });
  it('only related colours share one species', () => { expect(kin('#C65B73', '#9FB6C9')).toBe(false); expect(kin('#7E67C4', '#F0C85A')).toBe(false); expect(kin('#C65B73', '#F3E5E8')).toBe(true); expect(kin('#7E67C4', '#A98BDC')).toBe(true); });
  it('has its own artwork for every flower of the lifelike themes', () => { for (const k of ['rose', 'peony', 'anemone', 'hydrangea', 'wisteria', 'orchid', 'dahlia', 'gentian', 'buttercup', 'sunflower', 'cherry', 'maple']) expect(REAL[k], k).toBeTypeOf('function'); });
});

describe('growth habits', () => {
  const plants = (habit: HabitId | undefined, text = 'Garden of') => { const sc = new Scene(F, sanitize({ ...DEFAULTS, ...(habit ? { habit } : {}), seed: 11 })); sc.setSize(900, 500); for (const ch of text) sc.add(ch, -1e5); return sc.letters; };
  it('each one grows different, finite, repeatable plants with unique ids', () => {
    const seen = new Set<string>(); for (const h of Object.keys(HABITS) as HabitId[]) { const L = plants(h), j = JSON.stringify(L.map(l => [l.els, l.endEls])); expect(j, h).not.toMatch(/null,null|NaN/); expect(JSON.stringify(plants(h).map(l => [l.els, l.endEls])), h).toBe(j); seen.add(j); const ids = L.flatMap(l => [...l.els, ...(l.endEls ?? [])].map(e => e.id)); expect(new Set(ids).size, h).toBe(ids.length); expect(L.some(l => l.els.some(e => e.k === 'bloom')), h).toBe(true); }
    expect(seen.size).toBe(Object.keys(HABITS).length); expect(JSON.stringify(plants(undefined).map(l => l.els))).toBe(JSON.stringify(plants('wild').map(l => l.els)));
  });
  it('travels in share codes', () => { const s = look('first-light'), g = decodeGarden(encodeGarden('hi', s))!; expect([g.settings.habit, g.settings.finish, g.settings.bg]).toEqual(['branch', 'real', 'overcast']); });
});

describe('planted flowers and weather', () => {
  it('planted flowers differ from each other and are the same plant at every age', () => {
    const svg = (sd: number) => { const B = new SvgBackend(F); drawPlanted(B, [{ x: 100, y: 100, s: sd, born: -1e5 }], 0, 100, DEFAULTS, PALETTES[69]); return B.parts.join(''); }; expect(new Set([1, 2, 3, 4, 5, 6].map(svg)).size).toBe(6);
    const tip = (now: number) => { const B = new SvgBackend(F); drawPlanted(B, [{ x: 100, y: 100, s: 9, born: 0 }], now, 100, { ...DEFAULTS, finish: 'real' }, PALETTES[71]); return B.parts.filter(q => q.startsWith('<use')).at(-1)?.match(/#p\d+|href="[^"]+"/)?.[0]; }; expect(tip(9000)).toBe(tip(60000));
  });
  it('every weather draws and changing it lets the old one fade out', () => {
    const A = new Ambient(), perch = [{ id: 1, x: 50, y: 50, R: 20, kind: 'rose' }]; for (const k of Object.keys(AMBIENTS)) { for (let i = 0; i < 90; i++) A.update(k as never, 32, 400, 300, perch, i * 32); const B = new SvgBackend(F); A.draw(B, k as never, PALETTES[71], 3000, true); expect(B.done(400, 300, ''), k).not.toMatch(/NaN|undefined/); if (k !== 'none') expect(B.parts.length, k).toBeGreaterThan(0); }
    for (let i = 0; i < 60; i++) A.update('none', 32, 400, 300, perch, i * 32); const B = new SvgBackend(F); A.draw(B, 'none', PALETTES[71], 5000); expect(B.parts).toHaveLength(0);
  });
  it('lifelike themes all use the lifelike finish', () => { const L = THEMES.filter(t => t.group === 'real'); for (const t of L) { expect(t.finish, t.id).toBe('real'); expect(t.extra?.habit, t.id).toBeTruthy(); } expect(new Set(L.map(t => t.palette)).size).toBe(L.length); });
});
