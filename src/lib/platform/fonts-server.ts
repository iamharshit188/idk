import 'server-only';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import opentype from 'opentype.js';
import { FONT_FILES, FontStore } from '@/engine/core/fonts';
import type { FontId } from '@/engine/config/settings';
let store: FontStore | null = null;
/** Loads the bundled OFL fonts once per server process. */
export function serverFonts(): FontStore {
  if (store) return store;
  const s = new FontStore(), dir = path.join(process.cwd(), 'public', 'fonts');
  for (const [id, file] of Object.entries(FONT_FILES)) { const b = readFileSync(path.join(dir, file)); s.register(id as FontId, opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)); }
  return (store = s);
}
