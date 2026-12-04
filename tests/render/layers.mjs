// Pixel-equality check: tracked-box layer compositing must give exactly the pixels of whole-canvas compositing,
// for every Kinetic template, motion-blur level, layout and a spread of times. Needs a running server (BASE, default http://127.0.0.1:3217) for the fonts.
import { build } from 'vite';
import { chromium } from 'playwright';
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), BASE = process.env.BASE || 'http://127.0.0.1:3217';
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'grapo-l-')), entry = path.join(out, 'entry.ts');
fs.writeFileSync(entry, `import { CanvasBackend } from '${root}/src/engine/draw/backend';\nimport { renderKinetic, cleanK, TEMPLATES } from '${root}/src/engine/kinetic/render';\nimport { clientFonts, loadFont } from '${root}/src/lib/platform/fonts-client';\nimport { FONT_IDS } from '${root}/src/engine/config/settings';\n(window as any).__L = { CanvasBackend, renderKinetic, cleanK, TEMPLATES, clientFonts, loadFont, FONT_IDS };`);
await build({ root, logLevel: 'error', resolve: { alias: { '@': path.join(root, 'src') } }, build: { outDir: out, emptyOutDir: false, minify: false, lib: { entry, name: 'G', formats: ['iife'], fileName: () => 'b.js' } } });
const code = fs.readFileSync(path.join(out, 'b.js'), 'utf8');
const exe = process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const browser = await chromium.launch({ executablePath: exe, args: process.getuid?.() === 0 ? ['--no-sandbox'] : [] }); const page = await browser.newPage();
await page.goto(BASE + '/api/health'); await page.addScriptTag({ content: code });
const res = await page.evaluate(async () => {
  const { CanvasBackend, renderKinetic, cleanK, TEMPLATES, clientFonts, loadFont, FONT_IDS } = window.__L; await Promise.all(Object.keys(FONT_IDS).map(f => loadFont(clientFonts, f).catch(() => 0)));
  const W = 360, H = 640, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, a = mk(), b = mk(), ga = a.getContext('2d', { willReadFrequently: true }), gb = b.getContext('2d', { willReadFrequently: true }), Ba = new CanvasBackend(ga, clientFonts), Bb = new CanvasBackend(gb, clientFonts);
  const bad = []; let n = 0, worst = 0;
  const variants = [{}, { mblur: 'heavy' }, { mblur: 'off' }, { tscale: 1.4, tx: 0.2, ty: -0.15, tilt: 12, pace: 2 }, { fx: 1.5, cam: 2, text: 'a b c d e f g h i j' }];
  for (const t of TEMPLATES) for (const v of variants) for (const tm of [0.2, 0.9, 1.7, 2.6, 3.4, 5.1]) {
    const s = cleanK({ template: t.id, bpm: t.bpm, text: 'make it loud tonight', ...v });
    for (const [g, B, full] of [[ga, Ba, false], [gb, Bb, true]]) { window.__L.CanvasBackend.fullLayers = full; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, W, H); renderKinetic(B, clientFonts, s, tm, W, H, 1); }
    const da = ga.getImageData(0, 0, W, H).data, db = gb.getImageData(0, 0, W, H).data; let diff = 0, mx = 0; for (let i = 0; i < da.length; i++) { const d = Math.abs(da[i] - db[i]); if (d) { diff++; if (d > mx) mx = d; } }
    n++; worst = Math.max(worst, mx); if (mx > 3) bad.push(`${t.id} ${JSON.stringify(v)} t=${tm}: ${diff} samples differ, max ${mx}`);
  }
  window.__L.CanvasBackend.fullLayers = false; return { n, worst, bad: bad.slice(0, 20), nbad: bad.length };
});
await browser.close(); fs.rmSync(out, { recursive: true, force: true });
console.log(`${res.n} renders compared, worst channel difference ${res.worst}`); if (res.nbad) { console.error(res.bad.join('\n')); console.error(res.nbad + ' mismatches'); process.exit(1); } console.log('layers ok');
