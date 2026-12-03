// Writes PNG previews of every style when SHOTS=<dir> is set (visual review aid; always passes otherwise).
import { describe, it, expect } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { serverFonts } from '@/lib/platform/fonts-server';
import { renderGardenSvg } from '@/engine/garden/svg';
import { BLOOMS, DEFAULTS, STEMS, LEAVES, TYPES, BACKGROUNDS, sanitize, type Settings } from '@/engine/config/settings';
import { PALETTES } from '@/engine/config/palettes';
import { THEMES, themePatch } from '@/engine/config/themes';
const dir = process.env.SHOTS;
const png = (svg: string, w: number) => new Resvg(svg, { fitTo: { mode: 'width', value: w }, font: { loadSystemFonts: false } }).render().asPng();
describe.skipIf(!dir)('visual previews', () => {
  it('renders contact sheets', () => {
    mkdirSync(dir!, { recursive: true }); const f = serverFonts();
    const one = (name: string, text: string, o: Partial<Settings>, w = 900, h = 520) => { const svg = renderGardenSvg(f, text, sanitize({ ...DEFAULTS, ...o }), { width: w, height: h }); writeFileSync(`${dir}/${name}.png`, png(svg, w)); expect(svg.startsWith('<svg')).toBe(true); };
    for (const b of Object.keys(BLOOMS)) one('bloom-' + b, 'bloom', { bloom: b as never, seed: 3 });
    for (const k of Object.keys(STEMS)) one('stem-' + k, 'stem', { stem: k as never, bloom: 'rose' });
    for (const k of Object.keys(LEAVES)) one('leaf-' + k, 'leaf', { leaf: k as never, bloom: 'daisy' });
    for (const k of Object.keys(TYPES)) one('type-' + k, 'type', { typeStyle: k as never });
    for (const k of Object.keys(BACKGROUNDS)) one('bg-' + k, 'night', { bg: k as never, palette: 2 });
    for (const t of THEMES) one('theme-' + t.id, 'garden', { ...themePatch(t), seed: 7 }, 900, 560);
    for (let i = 0; i < PALETTES.length; i += 6) one('pal-' + i, 'palette ' + i, { palette: i });
  });
});
