// Rasterises src/app/icon.svg into the PNG icons used by the PWA manifest (run once: node scripts/make-icons.mjs).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
const svg = readFileSync('src/app/icon.svg', 'utf8'); mkdirSync('public', { recursive: true });
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512]]) writeFileSync('public/' + name, new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng());
writeFileSync('src/app/apple-icon.png', new Resvg(svg, { fitTo: { mode: 'width', value: 180 } }).render().asPng());
console.log('icons written');
