// Writes PNG previews of every style when SHOTS=<dir> is set (visual review aid; always passes otherwise).
import { describe, it, expect } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { serverFonts } from '@/lib/platform/fonts-server';
import { renderGardenSvg } from '@/engine/garden/svg';
import { BLOOMS, DEFAULTS, STEMS, LEAVES, TYPES, BACKGROUNDS, sanitize, type Settings } from '@/engine/config/settings';
import { PALETTES } from '@/engine/config/palettes';
import { THEMES, themePatch } from '@/engine/config/themes';
import { K_DEFAULTS } from '@/engine/kinetic/config';
import { TEMPLATES, cleanK, renderKineticSvg } from '@/engine/kinetic/render';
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
    for (const t of TEMPLATES) for (const [k, beat] of [['a', 2.12], ['b', 5.5], ['c', 9.2]] as const) { const ks = cleanK({ ...K_DEFAULTS, template: t.id, bpm: t.bpm }); const svg = renderKineticSvg(f, ks, (beat * 60) / ks.bpm, 360, 640); writeFileSync(`${dir}/k-${t.id}-${k}.png`, png(svg, 360)); }
    for (const t of TEMPLATES) { const ks = cleanK({ ...K_DEFAULTS, template: t.id, bpm: t.bpm, aspect: '16:9' }); writeFileSync(`${dir}/kw-${t.id}.png`, png(renderKineticSvg(f, ks, (3.3 * 60) / ks.bpm, 640, 360), 640)); }
    for (let i = 0; i < PALETTES.length; i += 6) one('pal-' + i, 'palette ' + i, { palette: i });
  });
});
