// Offline audio check: bundles the real Sound class, renders each instrument, score and ambience-free phrase through an
// OfflineAudioContext in Chromium and fails on NaN, clipping, silence, or a score that is too loud/quiet or has no dynamics.
import { build } from 'vite';
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'grapo-audio-'));
const entry = path.join(out, 'entry.ts');
fs.writeFileSync(entry, `import { Sound } from '${root}/src/lib/audio/sound';\nimport { Beat } from '${root}/src/lib/audio/beat';\n(window as any).__Sound = Sound; (window as any).__Beat = Beat;`);
await build({ root, logLevel: 'error', resolve: { alias: { '@': path.join(root, 'src') } }, build: { outDir: out, emptyOutDir: false, minify: false, lib: { entry, name: 'G', formats: ['iife'], fileName: () => 'bundle.js' } } });
const code = fs.readFileSync(path.join(out, 'bundle.js'), 'utf8');

const exe = process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath: exe, args: process.getuid?.() === 0 ? ['--no-sandbox'] : [] }); const page = await browser.newPage(); await page.setContent('<html></html>'); await page.addScriptTag({ content: code });
const INST = ['keys', 'marimba', 'harp', 'bells', 'music', 'kalimba', 'glass', 'pad', 'drops'], SCORES = ['overworld', 'meadow', 'cavern', 'aurora', 'drift', 'dusk', 'hush', 'tide'];
const res = await page.evaluate(async ({ INST, SCORES }) => {
  const SR = 22050, stats = (b) => { const d = b.getChannelData(0); let peak = 0, sq = 0, bad = 0; for (let i = 0; i < d.length; i++) { const v = d[i]; if (!Number.isFinite(v)) bad++; else { peak = Math.max(peak, Math.abs(v)); sq += v * v; } } const win = SR; const rms = []; for (let s = 0; s + win <= d.length; s += win) { let q = 0; for (let i = s; i < s + win; i++) q += d[i] * d[i]; rms.push(Math.sqrt(q / win)); } return { peak, rms: Math.sqrt(sq / d.length), bad, windows: rms }; };
  const cfg = (o) => ({ sound: true, volume: 0.6, instrument: 'keys', scale: 'penta', ambience: 'off', sfx: true, score: 'off', ...o });
  const out = {};
  for (const inst of INST) { const ctx = new OfflineAudioContext(2, SR * 4, SR), s = new window.__Sound(() => ctx); s.configure(cfg({ instrument: inst })); [261.6, 329.6, 392, 523.3].forEach((f, i) => s.voice(f, inst, i * 0.3)); out['inst:' + inst] = stats(await ctx.startRendering()); }
  for (const sc of SCORES) { const ctx = new OfflineAudioContext(2, SR * 40, SR), s = new window.__Sound(() => ctx); s.configure(cfg({ score: sc })); s.schedulePlan(sc, 0, 8, 0.3); out['score:' + sc] = stats(await ctx.startRendering()); }
  for (const pat of ['kick', 'lofi', 'house', 'techno', 'dnb', 'boombap', 'garage', 'dembow', 'synthwave', 'trap', 'halftime', 'broken', 'ambient', 'phonk', 'afrobeat', 'jersey', 'electro', 'reggae', 'trance']) for (const mix of ['full', 'drums']) { const bpm = { dnb: 172, lofi: 82, boombap: 90, ambient: 72, phonk: 140, afrobeat: 108, jersey: 140, electro: 128, reggae: 76, trance: 138 }[pat] || 124, ctx = new OfflineAudioContext(2, Math.ceil(SR * (60 / bpm) * 16 + SR), SR), b = new window.__Beat(() => ctx); b.renderBars(pat, bpm, 4, 0.7, 0.05, { mix, seed: 9, mood: mix === 'full' ? 'auto' : 'bright', key: mix === 'full' ? 0 : 2 }); out['beat:' + pat + ':' + mix] = stats(await ctx.startRendering()); }
  { const ctx = new OfflineAudioContext(2, SR * 8, SR), s = new window.__Sound(() => ctx); s.configure(cfg({ score: 'drift', volume: 1 })); s.schedulePlan('drift', 0, 1, 0.1); for (const [i, ch] of [...'thequickbrownfox'].entries()) s.voice(300 + i * 40, 'keys', 0.5 + i * 0.12); for (const k of ['wither', 'clear', 'plant', 'visitor']) s.event(k); out['loud'] = stats(await ctx.startRendering()); }
  return out;
}, { INST, SCORES });
await browser.close(); fs.rmSync(out, { recursive: true, force: true });

let fail = 0; const f = (n) => n.toFixed(3);
for (const [k, r] of Object.entries(res)) {
  const probs = []; if (r.bad) probs.push('NaN samples ' + r.bad); if (r.peak < 0.01) probs.push('silent'); if (r.peak > 0.98) probs.push('clipping ' + f(r.peak));
  if (k.startsWith('beat:')) { if (r.rms < (k === 'beat:ambient:drums' ? 0.01 : 0.02)) probs.push('too quiet rms ' + f(r.rms)); if (r.rms > 0.3) probs.push('too loud rms ' + f(r.rms)); }
  if (k.startsWith('score:')) { if (r.rms < 0.004) probs.push('too quiet rms ' + f(r.rms)); if (r.rms > 0.12) probs.push('too loud rms ' + f(r.rms)); const w = r.windows.filter(x => x > 0); if (Math.max(...w) / Math.max(1e-6, Math.min(...w)) < 1.12) probs.push('no dynamics'); }
  console.log((probs.length ? 'FAIL ' : 'ok   ') + k.padEnd(14) + ' peak ' + f(r.peak) + ' rms ' + f(r.rms) + (probs.length ? '  ' + probs.join(', ') : '')); if (probs.length) fail++;
}
if (fail) { console.error(fail + ' audio check(s) failed'); process.exit(1); }
console.log('audio ok');
