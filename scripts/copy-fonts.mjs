import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const out = join(process.cwd(), 'public', 'fonts'); mkdirSync(out, { recursive: true });
const list = [
  ['playfair-display', 'playfair-display-latin-700-normal.woff', 'serif.woff'],
  ['inter', 'inter-latin-800-normal.woff', 'sans.woff'],
  ['dm-mono', 'dm-mono-latin-500-normal.woff', 'mono.woff'],
  ['pacifico', 'pacifico-latin-400-normal.woff', 'script.woff'],
  ['anton', 'anton-latin-400-normal.woff', 'heavy.woff'],
  ['cormorant-garamond', 'cormorant-garamond-latin-600-italic.woff', 'cormorant.woff'],
  ['fraunces', 'fraunces-latin-600-normal.woff', 'fraunces.woff'],
  ['caveat', 'caveat-latin-700-normal.woff', 'caveat.woff'],
  ['cinzel', 'cinzel-latin-600-normal.woff', 'cinzel.woff'],
  ['special-elite', 'special-elite-latin-400-normal.woff', 'typewriter.woff'],
  ['dm-serif-display', 'dm-serif-display-latin-400-italic.woff', 'dmserif.woff'],
  ['syne', 'syne-latin-700-normal.woff', 'syne.woff']
];
for (const [pkg, file, name] of list) {
  const src = join(process.cwd(), 'node_modules', '@fontsource', pkg, 'files', file);
  if (!existsSync(src)) { console.error('missing', src); process.exitCode = 1; continue; }
  copyFileSync(src, join(out, name));
}
console.log('fonts copied');
