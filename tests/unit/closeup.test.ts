import { describe, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { serverFonts } from '@/lib/platform/fonts-server';
import { renderGardenSvg } from '@/engine/garden/svg';
import { BLOOMS, DEFAULTS, sanitize } from '@/engine/config/settings';
const dir = process.env.SHOTS;
describe.skipIf(!dir)('closeups', () => {
  it('each bloom large', () => {
    mkdirSync(dir!, { recursive: true }); const f = serverFonts();
    for (const b of Object.keys(BLOOMS).filter(k => k !== 'mixed')) {
      const svg = renderGardenSvg(f, 'o', sanitize({ ...DEFAULTS, bloom: b, seed: 21, stem: 'vine' }), { width: 520, height: 520 });
      // zoom: scale up the whole scene 2.2x around the top of the glyph to inspect petals
      const z = svg.replace('viewBox="0 0 520 520"', 'viewBox="60 20 400 400"');
      writeFileSync(`${dir}/close-${b}.png`, new Resvg(z, { fitTo: { mode: 'width', value: 520 } }).render().asPng());
    }
  });
});
