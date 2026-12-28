// End-to-end suite. Usage: npm run build && npm run e2e
// Env: PORT (default 3217), BASE (test an already running server), CHROMIUM_PATH, HEADED=1
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const PORT = +process.env.PORT || 3217, BASE = process.env.BASE || `http://127.0.0.1:${PORT}`;
const exe = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const launchOpts = { headless: !process.env.HEADED, executablePath: exe, args: process.getuid?.() === 0 ? ['--no-sandbox'] : [] };

let server = null;
async function up() {
  if (process.env.BASE) return;
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT), '-H', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NODE_ENV: 'production' } });
  server.stderr.on('data', d => process.stderr.write(d));
  for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/api/health')).ok) return; } catch { /* not yet */ } await new Promise(r => setTimeout(r, 250)); }
  throw new Error('server did not start (did you run `npm run build`?)');
}

/** a 16-bit mono WAV: a kick thump on every beat from `first` seconds, a soft hat between beats */
function makeWav(bpm, secs, first = 0.35, sr = 22050) {
  const n = Math.floor(sr * secs), x = new Float32Array(n), spb = 60 / bpm; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0, t = first; t < secs - 0.3; k++, t = first + k * spb) {
    const i0 = Math.floor(t * sr), amp = k % 4 === 0 ? 1 : 0.7; for (let i = 0; i < sr * 0.14 && i0 + i < n; i++) { const tt = i / sr; x[i0 + i] += amp * Math.sin(2 * Math.PI * (120 - 700 * tt) * tt) * Math.exp(-tt * 26); }
    const h0 = Math.floor((t + spb / 2) * sr); for (let i = 0; i < sr * 0.03 && h0 + i < n; i++) x[h0 + i] += 0.2 * (rnd() * 2 - 1) * Math.exp(-i / (sr * 0.008));
  }
  const b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 0.8 * 32767))), 44 + i * 2); return b;
}

const results = []; let current = '';
const check = async (name, fn) => { current = name; const t = Date.now(); try { await fn(); results.push([name, true]); console.log(`  ok   ${name} (${Date.now() - t}ms)`); } catch (e) { results.push([name, false, e]); console.log(`  FAIL ${name}\n       ${String(e.message || e).split('\n').slice(0, 14).join('\n       ')}`); } };
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m || 'not equal'}: got ${JSON.stringify(a)} expected ${JSON.stringify(b)}`); };

const errors = [];
/** Kinetic controls live in tabs; a person clicks the tab first. Wrapping the page keeps the long test scripts readable: before an action on a control inside a hidden tab panel, open that tab. */
const reveal = async (pg, sel) => { if (typeof sel !== 'string' || !sel.startsWith('[data-testid')) return; try { await pg.evaluate(q => { const el = document.querySelector(q), pan = el && el.closest('[data-ktab]'); if (pan && pan.hidden) document.querySelector(`[data-testid=ktab-${pan.dataset.ktab}]`).click(); }, sel); } catch { /* not a CSS selector, or navigating */ } };
const withTabs = pg => { for (const m of ['click', 'dblclick', 'tap', 'fill', 'inputValue', 'focus', 'hover', 'setInputFiles', 'textContent', 'waitForSelector', 'getAttribute']) { const orig = pg[m].bind(pg); pg[m] = async (sel, ...rest) => { await reveal(pg, sel); return orig(sel, ...rest); }; } return pg; };
const open = async (ctx, path = '/', watch = true) => {
  const p = withTabs(await ctx.newPage());
  if (watch) { p.on('pageerror', e => errors.push(`[${current}] pageerror ${e.message}`)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|EventSource|net::ERR/.test(m.text())) errors.push(`[${current}] console ${m.text()}`); }); }
  await p.goto(BASE + path); await p.waitForSelector('[data-testid=studio][data-ready="1"]', { timeout: 15000 }); return p;
};
const text = p => p.evaluate(() => window.__tg.text());
const waitText = (p, t, ms = 5000) => p.waitForFunction(x => window.__tg.text() === x, t, { timeout: ms });
const openAll = q => q.evaluate(() => document.querySelectorAll('details.sec').forEach(d => { d.open = true; }));
const settings = p => p.evaluate(() => window.__tg.settings());
const readDownload = async d => readFileSync(await d.path());

await up();
const browser = await chromium.launch(launchOpts);
const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });

try {
  console.log('boot and typing');
  let p = await open(ctx);
  await check('boots with hint and live badge, no errors', async () => { ok(await p.isVisible('[data-testid=hint]'), 'hint'); ok(/here/.test(await p.textContent('[data-testid=peer-count]')), 'badge'); });
  await check('typing grows letters; the a11y live region says the new word after a pause, not the whole garden', async () => { await p.keyboard.type('hello', { delay: 25 }); await waitText(p, 'hello'); await p.waitForFunction(() => document.querySelector('[data-testid=live-text]').textContent === 'hello', null, { timeout: 3000 }); eq(await p.getAttribute('[data-testid=garden-canvas]', 'data-text'), 'hello'); ok(!(await p.isVisible('[data-testid=hint]')), 'hint hides'); });
  await check('space cuts a word, backspace withers, enter clears, ctrl+z restores', async () => {
    await p.keyboard.type(' ab'); await waitText(p, 'hello ab'); await p.keyboard.press('Backspace'); await waitText(p, 'hello a');
    await p.keyboard.press('Enter'); await waitText(p, ''); await p.keyboard.press('Control+z'); await waitText(p, 'hello a');
  });
  await check('leading/duplicate spaces are not planted as words', async () => { await p.keyboard.press('Enter'); await p.keyboard.type('   '); eq(await text(p), ''); });
  await check('typing is blocked inside the settings drawer inputs', async () => {
    await p.keyboard.type('zz'); await waitText(p, 'zz'); await p.click('[data-testid=act-settings]'); await p.click('[data-testid=tab-share]'); await openAll(p); await p.fill('[data-testid=live-name]', 'Tester'); await p.keyboard.type('qq'); eq(await text(p), 'zz'); await p.keyboard.press('Escape'); await p.keyboard.press('Enter');
  });
  await check('soft-keyboard path (input events) types and backspaces', async () => {
    await p.focus('[data-testid=input]'); await p.keyboard.insertText('abc'); await waitText(p, 'abc'); await p.keyboard.press('Backspace'); await waitText(p, 'ab'); await p.keyboard.press('Enter');
  });
  await check('160-character cap shows a toast and stops', async () => {
    await p.evaluate(() => { const a = window.__tg.app; for (let i = 0; i < 170; i++) a.type(i % 7 === 6 ? ' ' : 'a'); });
    ok((await text(p)).length <= 160, 'cap'); await p.waitForFunction(() => /full/i.test(document.querySelector('[data-testid=toast]').textContent), null, { timeout: 3000 }).catch(() => {}); ok(/full/i.test(await p.textContent('[data-testid=toast]')), 'toast ' + await p.textContent('[data-testid=toast]')); /* React paints the toast in a later task */ await p.keyboard.press('Enter');
  });

  console.log('styles and persistence');
  await check('planted flowers survive a reload, step aside for Zen, and come back with Ctrl+Z after a clear', async () => {
    const n = () => p.evaluate(() => window.__tg.app.planted.length);
    await p.keyboard.type('bed'); await p.mouse.dblclick(200, 180); await p.mouse.dblclick(1000, 220); eq(await n(), 2);
    await p.reload(); await p.waitForSelector('[data-testid=studio][data-ready="1"]'); eq(await n(), 2, 'after reload');
    await p.click('[data-testid=mode-zen]'); eq(await n(), 0, 'zen'); await p.click('[data-testid=zen-exit]'); eq(await n(), 2, 'after zen');
    await p.keyboard.press('Enter'); eq(await n(), 0, 'cleared'); await p.keyboard.press('Control+z'); eq(await n(), 2, 'undone'); await waitText(p, 'bed');
    await p.keyboard.press('Enter'); eq(await p.evaluate(() => localStorage.getItem('tgn.planted')), '[]');
  });
  await check('a share link carries the planted flowers to another visitor without a warning on arrival', async () => {
    await p.keyboard.type('give'); await p.mouse.dblclick(250, 560); await p.mouse.dblclick(980, 180); await p.click('[data-testid=act-share]');
    const link = await p.inputValue('[data-testid=share-page]'); const c2 = await browser.newContext({ viewport: { width: 1280, height: 800 } }), q = await c2.newPage();
    await c2.addInitScript(() => localStorage.setItem('tgn.text', 'mine')); await q.goto(link); await q.waitForSelector('[data-testid=studio][data-ready="1"]');
    eq(await q.evaluate(() => window.__tg.app.planted.length), 2, 'flowers arrived'); eq(await q.evaluate(() => localStorage.getItem('tgn.planted')), null, 'not saved over the visitor');
    ok(!/shared garden/i.test(await q.textContent('[data-testid=toast]') ?? ''), 'no warning'); await q.waitForTimeout(1500); if (process.env.SHOT) await q.screenshot({ path: process.env.SHOT });
    await c2.close(); await p.keyboard.press('Escape'); await p.keyboard.press('Enter');
  });
  await check('every style option applies and persists across reload', async () => {
    await p.keyboard.type('styles'); await p.click('[data-testid=act-settings]'); await p.click('[data-testid=tab-style]'); await openAll(p);
    for (const id of ['blooms-lotus', 'stems-brush', 'leaves-fern', 'font-heavy', 'lettering-riso', 'background-stars', 'weather-snow', 'visitors-bee']) await p.click(`[data-testid="${id}"]`);
    await p.click('[data-testid=tab-palette]'); await openAll(p); await p.click('[data-testid=palette-12]'); await p.click('[data-testid=tab-style]'); await openAll(p);
    await p.fill('[data-testid=slider-wind]', '0.6'); await p.click('[data-testid=tab-sound]'); await openAll(p); await p.click('[data-testid=toggle-sound]');
    const s = await settings(p); eq([s.bloom, s.stem, s.leaf, s.font, s.typeStyle, s.bg, s.ambient, s.critters, s.palette, s.wind, s.sound], ['lotus', 'brush', 'fern', 'heavy', 'riso', 'stars', 'snow', 'bee', 12, 0.6, true]);
    await p.keyboard.press('Escape'); await p.reload(); await p.waitForSelector('[data-testid=studio][data-ready="1"]'); await waitText(p, 'styles');
    const r = await settings(p); eq([r.bloom, r.font, r.palette, r.ambient], ['lotus', 'heavy', 12, 'snow']);
  });
  await check('the interface keeps its own colours whatever the palette (only the garden plate follows it)', async () => {
    const ui = () => p.$eval('[data-testid=studio]', e => getComputedStyle(e).backgroundColor); eq(await ui(), 'rgb(0, 0, 0)');
    const plate = await p.$eval('.stage', e => getComputedStyle(e).getPropertyValue('--canvas-bg').trim()); ok(plate.length > 0, 'plate colour ' + plate);
  });
  await check('custom palette and random palette', async () => {
    await p.click('[data-testid=act-settings]'); await p.click('[data-testid=tab-palette]'); await openAll(p); await p.fill('[data-testid=color-bg]', '#123456'); let s = await settings(p); eq([s.palette, s.custom.bg], [100, '#123456']);
    await p.click('[data-testid=palette-random]'); s = await settings(p); eq(s.palette, 101); await p.keyboard.press('Escape');
  });
  await check('Surprise me in the Colour tab picks the random palette', async () => { await p.click('[data-testid=act-colour]'); await p.click('[data-testid=dice]'); eq((await settings(p)).palette, 101); await p.keyboard.press('Escape'); });
  await check('reseed changes seed and regrows same text', async () => { await p.click('[data-testid=act-settings]'); await p.click('[data-testid=tab-style]'); await openAll(p); const a = (await settings(p)).seed; await p.click('[data-testid=reseed]'); const b = (await settings(p)).seed; ok(a !== b, 'seed'); eq(await text(p), 'styles'); await p.keyboard.press('Escape'); });
  await check('font switch loads the new font and keeps text', async () => { await p.click('[data-testid=act-settings]'); await p.click('[data-testid=tab-style]'); await openAll(p); await p.click('[data-testid="font-caveat"]'); await p.waitForTimeout(600); eq(await text(p), 'styles'); await p.keyboard.press('Escape'); });
  await check('hostile localStorage falls back to defaults', async () => {
    const c2 = await browser.newContext(); const q = await c2.newPage(); await q.addInitScript(() => { localStorage.setItem('tgn.settings', '{"bloom":"__proto__","palette":"x","wind":1e99,"__proto__":{"x":1}}'); localStorage.setItem('tgn.gallery', '[{"id":1},{"id":"a","text":"t","thumb":"javascript:alert(1)"},"x"]'); localStorage.setItem('tgn.text', 'a\u0000b'); });
    q.on('pageerror', e => errors.push('hostile pageerror ' + e.message)); await q.goto(BASE); await q.waitForSelector('[data-testid=studio][data-ready="1"]'); const s = await settings(q); eq([s.bloom, s.palette, s.wind], ['mixed', 69, 1]); eq(await text(q), 'ab'); await c2.close();
  });

  console.log('share, export, gallery, replay');
  await check('share copies a /g link that regrows the exact garden with OG metadata', async () => {
    await p.keyboard.press('Enter'); await p.keyboard.type('share me'); await waitText(p, 'share me'); await p.click('[data-testid=act-share]'); await p.click('[data-testid=share-copy-page]'); await p.keyboard.press('Escape');
    const url = await p.evaluate(() => navigator.clipboard.readText()); ok(/\/g\/v2\./.test(url), url);
    const q = await ctx.newPage(); await q.goto(url); await q.waitForSelector('[data-testid=studio][data-ready="1"]'); eq(await text(q), 'share me');
    const sp = await settings(q), ss = await settings(p); eq([sp.bloom, sp.stem, sp.palette, sp.seed, sp.font], [ss.bloom, ss.stem, ss.palette, ss.seed, ss.font]);
    const og = await q.getAttribute('meta[property="og:image"]', 'content'); ok(/\/api\/og\?code=v2\./.test(og), og); await q.close();
  });
  await check('shared link does not overwrite the visitor\'s saved garden until they edit', async () => {
    const c2 = await browser.newContext(); const q = await c2.newPage(); await q.goto(BASE); await q.waitForSelector('[data-testid=studio][data-ready="1"]'); await q.keyboard.type('mine'); await q.waitForTimeout(200);
    const url = await p.evaluate(() => navigator.clipboard.readText()); await q.goto(url); await q.waitForSelector('[data-testid=studio][data-ready="1"]'); await q.goto(BASE); await q.waitForSelector('[data-testid=studio][data-ready="1"]'); eq(await text(q), 'mine'); await c2.close();
  });
  await check('invalid share code gives the 404 page', async () => { const q = await ctx.newPage(); const r = await q.goto(BASE + '/g/v2.%21%21%21'); eq(r.status(), 404); ok(/Nothing grows here/.test(await q.content()), 'copy'); await q.close(); });
  await check('PNG export (button and Ctrl+S) is a real PNG', async () => {
    const [d] = await Promise.all([p.waitForEvent('download'), (async () => { await p.click('[data-testid=act-save]'); await p.click('[data-testid=lib-png]'); })()]); eq(d.suggestedFilename(), 'grapotapy.png'); await p.keyboard.press('Escape'); const b = await readDownload(d); eq([...b.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]); ok(b.length > 5000, 'size ' + b.length);
    const [d2] = await Promise.all([p.waitForEvent('download'), p.keyboard.press('Control+s')]); eq(d2.suggestedFilename(), 'grapotapy.png');
  });
  await check('SVG export (button and Ctrl+Shift+S) is outlined vector art with no live text', async () => {
    await p.click('[data-testid=act-save]'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-testid=lib-svg]')]); await p.keyboard.press('Escape'); const s = (await readDownload(d)).toString(); ok(s.startsWith('<svg') && s.includes('<use') && !s.includes('<text') && !/NaN|undefined/.test(s), 'svg shape');
    const [d2] = await Promise.all([p.waitForEvent('download'), p.keyboard.press('Control+Shift+S')]); eq(d2.suggestedFilename(), 'grapotapy.svg');
  });
  await check('export honours transparent background', async () => {
    await p.click('[data-testid=act-save]'); await p.click('[data-testid=toggle-transparent-background]');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-testid=lib-svg]')]); const s = (await readDownload(d)).toString(); const on = !/<rect[^>]*width="\d+" height="\d+" fill="#/.test(s.slice(0, 400)); ok(on, 'ground rect present');
    await p.click('[data-testid=toggle-transparent-background]'); await p.keyboard.press('Escape');
  });
  await check('gallery save, persist, open, link, delete', async () => {
    await p.click('[data-testid=act-settings]'); await p.click('[data-testid=tab-save]'); await openAll(p); await p.click('[data-testid=gallery-save]'); eq(await p.locator('[data-testid=gallery-item]').count(), 1);
    await p.keyboard.press('Escape'); await p.keyboard.press('Enter'); await p.keyboard.type('other'); await waitText(p, 'other');
    await p.reload(); await p.waitForSelector('[data-testid=studio][data-ready="1"]'); await p.click('[data-testid=act-settings]'); await p.click('[data-testid=tab-save]'); await openAll(p); eq(await p.locator('[data-testid=gallery-item]').count(), 1);
    await p.click('[data-testid=gallery-item] >> button >> nth=0'); await waitText(p, 'share me'); await p.click('[data-testid=act-settings]'); await p.click('[data-testid=tab-save]'); await openAll(p);
    await p.click('[data-testid=gallery-item] >> text=link'); ok(/\/g\/v2\./.test(await p.evaluate(() => navigator.clipboard.readText())), 'link'); await p.click('[data-testid=gallery-item] >> text=delete'); eq(await p.locator('[data-testid=gallery-item]').count(), 0); await p.keyboard.press('Escape');
  });
  await check('share tab offers page, SVG, PNG and embed links that really resolve', async () => {
    await p.keyboard.press('Enter'); await p.keyboard.type('embed'); await waitText(p, 'embed'); await p.click('[data-testid=act-settings]'); await p.click('[data-testid=tab-share]'); await openAll(p);
    const v = id => p.inputValue(`[data-testid=share-${id}]`), page = await v('page'), svg = await v('svg'), png = await v('png'), emb = await v('embed');
    ok(/\/g\/v2\./.test(page) && /\/api\/garden\?code=v2\./.test(svg) && /\/api\/og\?code=v2\./.test(png) && emb.startsWith('<img src="'), 'links');
    const r1 = await fetch(svg); eq([r1.status, r1.headers.get('content-type')], [200, 'image/svg+xml; charset=utf-8']); const r2 = await fetch(png); eq(r2.headers.get('content-type'), 'image/png'); await r2.arrayBuffer();
    ok((await r1.text()).includes('<title>embed</title>'), 'svg is the typed garden');
    await p.click('[data-testid=share-copy-svg]'); eq(await p.evaluate(() => navigator.clipboard.readText()), svg); await p.keyboard.press('Escape');
  });
  await check('replay re-types the recorded session', async () => {
    await p.keyboard.press('Enter'); await p.keyboard.type('replay'); await waitText(p, 'replay'); await p.keyboard.press('Backspace'); await p.keyboard.type('y!'); await waitText(p, 'replay!'.slice(0, 5) + 'y!');
    await p.click('[data-testid=act-replay]'); await waitText(p, '', 1500).catch(() => {}); await waitText(p, 'replay'.slice(0, 5) + 'y!', 12000); // the log now also holds the gallery open, so it runs a little longer
  });

  console.log('interaction');
  await check('click spawns a visitor, double-click plants a rose', async () => {
    await p.keyboard.press('Enter'); await p.keyboard.type('bloom'); await p.waitForTimeout(2500);
    await p.mouse.click(600, 300); ok(await p.evaluate(() => window.__tg.app.fauna.critters.length) >= 1, 'critter'); await p.mouse.dblclick(300, 500); ok(await p.evaluate(() => window.__tg.app.planted.length) >= 1, 'planted');
  });
  await check('canvas actually paints (non-empty, non-uniform)', async () => {
    const px = await p.evaluate(() => { const c = document.querySelector('[data-testid=garden-canvas]'), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data, seen = new Set(); for (let i = 0; i < d.length; i += 4 * 97) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); return seen.size; });
    ok(px > 5, 'colours ' + px);
  });
  await check('zen mode types quotes on its own and Escape leaves', async () => {
    await p.click('[data-testid=mode-zen]'); await p.waitForFunction(() => window.__tg.text().length > 3, null, { timeout: 8000 }); await p.keyboard.press('Escape'); await p.waitForSelector('[data-testid=mode-garden][aria-pressed=true]');
  });

  console.log('poster');
  await check('poster presets, aspects and exports', async () => {
    await p.click('[data-testid=mode-poster]'); await p.waitForSelector('[data-testid=poster-canvas][data-ready="1"]');
    for (const id of ['breathe', 'grow', 'typed', 'wind', 'reach', 'scatter', 'visit', 'ripple', 'spin', 'cascade']) { await p.click(`[data-testid=preset-${id}]`); await p.waitForTimeout(120); eq((await settings(p)).preset, id); }
    await p.fill('[data-testid=poster-text]', 'hello poster'); await p.click('[data-testid=aspect-9\\:16]'); await p.waitForTimeout(500); eq(await p.$eval('[data-testid=poster-canvas]', c => [c.width, c.height]), [1080, 1920]);
    await p.click('[data-testid=aspect-1\\:1]'); await p.click('[data-testid=preset-breathe]'); await p.waitForTimeout(500);
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-testid=poster-png]')]); eq([...(await readDownload(d)).subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
    const [z] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('[data-testid=poster-frames]')]); const zb = await readDownload(z); eq([...zb.subarray(0, 2)], [0x50, 0x4b]); ok(zb.length > 90 * 3000, 'zip size ' + zb.length);
  });
  await check('poster video export produces a playable container (or says it is unsupported)', async () => {
    await p.click('[data-testid=preset-breathe]');
    const click = p.click('[data-testid=poster-video]'); const out = await Promise.race([p.waitForEvent('download', { timeout: 20000 }).then(d => ({ d })), p.waitForFunction(() => /not supported|No video/.test(document.querySelector('[data-testid=toast]')?.textContent || ''), null, { timeout: 20000 }).then(() => ({ unsupported: true }))]); await click;
    if (out.d) { const b = await readDownload(out.d); ok(b.length > 2000, 'video size'); ok(/\.(webm|mp4)$/.test(out.d.suggestedFilename()), 'ext'); }
  });
  await check('switching back to garden restores typing', async () => { await p.click('[data-testid=mode-garden]'); await p.keyboard.type('x'); ok((await text(p)).endsWith('x'), 'typing'); });

  console.log('api and security');
  await check('/api/og returns a 1200x630 PNG', async () => { const r = await fetch(BASE + '/api/og?t=hello&bloom=cherry&palette=3'); eq([r.status, r.headers.get('content-type')], [200, 'image/png']); const b = Buffer.from(await r.arrayBuffer()); eq([b.readUInt32BE(16), b.readUInt32BE(20)], [1200, 630]); });
  await check('/api/og and /api/garden survive hostile input', async () => {
    for (const q of ['', '?t=' + 'x'.repeat(5000), '?code=%00%00', '?w=99999&h=-5', '?bloom=__proto__&palette=NaN&t=%00', '?code=' + 'A'.repeat(5000)]) for (const path of ['/api/og', '/api/garden']) { const r = await fetch(BASE + path + q); ok(r.status === 200, `${path}${q.slice(0, 30)} -> ${r.status}`); await r.arrayBuffer(); }
    const s = await (await fetch(BASE + '/api/garden?w=99999&h=1')).text(); ok(/width="2400" height="200"/.test(s), 'dims clamped');
  });
  await check('/api/garden is deterministic and cacheable; download flag sets attachment', async () => { const a = await (await fetch(BASE + '/api/garden?t=abc')).text(), r = await fetch(BASE + '/api/garden?t=abc&download=1'); eq(a, await r.text()); ok(/attachment/.test(r.headers.get('content-disposition')), 'cd'); ok(/max-age/.test(r.headers.get('cache-control')), 'cache'); });
  await check('relay rejects bad requests', async () => {
    eq((await fetch(BASE + '/api/events')).status, 400);
    eq((await fetch(BASE + '/api/send?id=ghost', { method: 'POST', body: '{}' })).status, 404);
    eq((await fetch(BASE + '/api/send?id=ghost', { method: 'POST', body: 'x'.repeat(5000) })).status, 413);
    eq((await fetch(BASE + '/api/send?id=ghost', { method: 'POST', body: 'not json' })).status, 400);
    eq((await fetch(BASE + '/api/send', { method: 'GET' })).status, 405);
  });
  await check('security headers are set', async () => { const r = await fetch(BASE + '/'); eq(r.headers.get('x-content-type-options'), 'nosniff'); eq(r.headers.get('x-frame-options'), 'SAMEORIGIN'); ok(!r.headers.get('x-powered-by'), 'powered-by'); });
  await check('manifest and icon are served', async () => { const m = await (await fetch(BASE + '/manifest.webmanifest')).json(); eq(m.name, 'Grapotapy'); eq((await fetch(BASE + '/icon.svg')).status, 200); });
  await check('bundled fonts are served for every family', async () => { for (const f of ['serif', 'sans', 'mono', 'script', 'heavy', 'cormorant', 'fraunces', 'caveat', 'cinzel', 'typewriter', 'dmserif', 'syne']) { const r = await fetch(`${BASE}/fonts/${f}.woff`); eq(r.status, 200); const b = Buffer.from(await r.arrayBuffer()); eq(b.subarray(0, 4).toString(), 'wOFF'); } });

  console.log('live relay across browsers');
  const room = 'e2e-' + Math.random().toString(36).slice(2, 8), inRoom = async r => { const c = await browser.newContext({ viewport: { width: 1000, height: 700 } }); await c.addInitScript(x => { try { if (!localStorage.getItem('tgn.room')) localStorage.setItem('tgn.room', x); } catch { /* blocked */ } }, r); return c; };
  const ctxA = await inRoom(room), ctxB = await inRoom(room), isolated = async (pg, n) => pg.waitForFunction(k => new RegExp('^' + k + ' here').test(document.querySelector('[data-testid=peer-count]')?.textContent || ''), n, { timeout: 8000 });
  const a = await open(ctxA, '/'), b = await open(ctxB, '/');
  await check('two browsers see each other in the roster', async () => { await isolated(a, 2); await isolated(b, 2); });
  await check('cursor and planted rose travel through the relay', async () => {
    await b.mouse.move(400, 300); await b.mouse.move(500, 350); await a.waitForFunction(() => window.__tg.app.peers.size >= 1, null, { timeout: 5000 });
    await b.mouse.dblclick(300, 400); await a.waitForFunction(() => window.__tg.app.planted.length >= 1, null, { timeout: 5000 });
  });
  await check('typing is private until both opt in to share typing', async () => {
    await a.keyboard.press('Enter'); await b.keyboard.press('Enter'); await a.keyboard.type('quiet'); await b.waitForTimeout(600); eq(await text(b), '');
    for (const q of [a, b]) { await q.click('[data-testid=act-settings]'); await q.click('[data-testid=tab-share]'); await openAll(q); await q.click('[data-testid=toggle-share-typing]'); await q.keyboard.press('Escape'); }
    await a.keyboard.press('Enter'); await a.keyboard.type('hi b'); await waitText(b, 'hi b'); await b.keyboard.press('Backspace'); await waitText(b, 'hi '); await b.keyboard.type('a'); await waitText(a, 'hi a');
  });
  await check('leaving drops the peer', async () => { await ctxB.close(); await isolated(a, 1); });
  await check('rooms are separate', async () => {
    const r2 = 'rs-' + Math.random().toString(36).slice(2, 7), c1 = await inRoom(r2), c2 = await inRoom(r2); const x = await open(c1, '/'), y = await open(c2, '/'); await isolated(x, 2);
    await y.click('[data-testid=act-settings]'); await y.click('[data-testid=tab-share]'); await openAll(y); await y.fill('[data-testid=live-room]', 'other-' + r2); await y.press('[data-testid=live-room]', 'Enter');
    await isolated(x, 1); await isolated(y, 1); await c1.close(); await c2.close();
  });
  await check('live can be turned off', async () => { await a.click('[data-testid=act-settings]'); await a.click('[data-testid=tab-share]'); await openAll(a); await a.click('[data-testid=toggle-live-gardeners]'); await a.waitForFunction(() => !document.querySelector('[data-testid=peer-count]'), null, { timeout: 3000 }); await a.keyboard.press('Escape'); });

  console.log('themes, sound, new options');
  await check('themes tab: thumbnails render, applying a theme sets the whole look', async () => {
    await p.click('[data-testid=act-themes]'); await p.waitForSelector('[data-testid=theme-grid] img', { timeout: 15000 });
    await p.waitForFunction(() => document.querySelectorAll('[data-testid=theme-grid] img').length >= 4, null, { timeout: 15000 }).catch(() => {}); ok((await p.locator('[data-testid=theme-grid] img').count()) >= 4, 'thumbs'); // thumbnails draw one per idle slot
    await p.click('[data-testid=tgroup-bloom]'); await p.click('[data-testid=theme-cherry-blossom]'); let s = await settings(p); eq([s.bloom, s.theme, s.instrument, s.scale], ['cherry', 'cherry-blossom', 'music', 'hirajoshi']);
    ok(await p.locator('[data-testid=theme-cherry-blossom]').getAttribute('aria-pressed') === 'true', 'pressed');
    await p.click('[data-testid=tgroup-seasons]'); await p.click('[data-testid=theme-coral-reef]'); s = await settings(p); eq([s.theme, s.critters], ['coral-reef', 'fish']);
    await p.click('[data-testid=tgroup-night]'); await p.waitForSelector('[data-testid=theme-starfield] img', { timeout: 8000 }); await p.click('[data-testid=theme-starfield]'); eq((await settings(p)).bg, 'stars');
  });
  await check('theme keeps sound on/off and applies instantly', async () => { const before = (await settings(p)).sound; await p.click('[data-testid=tgroup-night]'); await p.click('[data-testid=theme-rose-garden]'); eq((await settings(p)).sound, before); });
  await check('classic theme sets the flat drawn look; a new variation and the colour dots keep it', async () => {
    await p.click('[data-testid=tgroup-classic]'); await p.click('[data-testid=theme-midnight]'); let s = await settings(p); eq([s.finish, s.bg, s.bloom, s.typeStyle], ['flat', 'flat', 'anemone', 'solid']);
    const seed = s.seed; await p.click('[data-testid=theme-vary]'); s = await settings(p); eq([s.finish, s.bloom, s.theme], ['flat', 'anemone', 'midnight']); ok(s.seed !== seed, 'new plants');
  });
  await check('random theme button works', async () => { await p.click('[data-testid=theme-shuffle]'); ok((await settings(p)).theme.length > 0, 'theme set'); });
  await check('sound tab: instrument, scale, ambience, volume and enabling', async () => {
    await p.click('[data-testid=tab-sound]'); await openAll(p); await p.click('[data-testid=instrument-marimba]'); await p.click('[data-testid=scale-minor]'); await p.click('[data-testid=ambience-rain]'); await p.fill('[data-testid=slider-volume]', '0.35');
    const s = await settings(p); eq([s.instrument, s.scale, s.ambience, s.volume, s.sound], ['marimba', 'minor', 'rain', 0.35, true]);
    await p.click('[data-testid=sound-preview]'); await p.click('[data-testid=toggle-event-sounds]'); eq((await settings(p)).sfx, false); await p.click('[data-testid=toggle-event-sounds]');
  });
  await check('audio engine is live: notes create oscillators for every instrument and event', async () => {
    const r = await p.evaluate(async () => {
      const a = window.__tg.app; let oscs = 0; const proto = AudioContext.prototype, orig = proto.createOscillator; proto.createOscillator = function () { oscs++; return orig.call(this); };
      a.sound.unlock(); a.type('a'); await new Promise(r => setTimeout(r, 40)); const typed = oscs; a.type(' '); a.sound.event('wither'); a.sound.event('clear'); a.sound.event('plant'); a.sound.event('visitor');
      for (const i of ['keys', 'marimba', 'harp', 'bells', 'music', 'pad', 'drops']) a.sound.voice(440, i);
      await new Promise(r => setTimeout(r, 200)); proto.createOscillator = orig; return { on: a.sound.on, inst: a.sound.instrument, amb: a.sound.ambience, typed: typed > 0, many: oscs > 8 };
    });
    eq(r, { on: true, inst: 'marimba', amb: 'rain', typed: true, many: true }); await p.click('[data-testid=ambience-off]'); eq((await settings(p)).ambience, 'off');
  });
  await check('music score plays on its own, follows the setting, and every instrument incl. kalimba/glass sounds', async () => {
    await p.click('[data-testid=tab-sound]'); await openAll(p); await p.click('[data-testid=instrument-kalimba]'); await p.click('[data-testid=track-off]');
    await p.evaluate(() => { const proto = AudioContext.prototype, orig = proto.createOscillator; window.__osc = { n: 0, orig }; proto.createOscillator = function () { window.__osc.n++; return orig.call(this); }; });
    await p.click('[data-testid=track-dusk]'); eq((await settings(p)).score, 'dusk'); await p.waitForTimeout(900);
    const r = await p.evaluate(async () => {
      const a = window.__tg.app, scored = window.__osc.n; a.sound.unlock(); a.type('h'); a.type('i'); a.type(' '); a.sound.voice(440, 'kalimba'); a.sound.voice(440, 'glass'); await new Promise(r => setTimeout(r, 150));
      const typed = window.__osc.n; AudioContext.prototype.createOscillator = window.__osc.orig; return { score: a.sound.score, scored: scored > 6, typed: typed > scored };
    });
    eq(r, { score: 'dusk', scored: true, typed: true }); await p.click('[data-testid=track-off]'); eq((await settings(p)).score, 'off'); await p.click('[data-testid=instrument-marimba]');
  });
  await check('finish chips, new fonts and art themes apply', async () => {
    await p.click('[data-testid=tab-style]'); await openAll(p); for (const id of ['finish-wash', 'font-cormorant', 'background-moonlit', 'lettering-ink']) await p.click(`[data-testid="${id}"]`);
    let s = await settings(p); eq([s.finish, s.font, s.bg, s.typeStyle], ['wash', 'cormorant', 'moonlit', 'ink']); await p.waitForTimeout(500); ok((await text(p)).length > 0, 'text kept');
    await p.click('[data-testid=tab-themes]'); await openAll(p); await p.click('[data-testid=tgroup-print]'); await p.waitForSelector('[data-testid=theme-woodblock] img', { timeout: 15000 }); await p.click('[data-testid=theme-woodblock]');
    s = await settings(p); eq([s.theme, s.finish, s.bg, s.score], ['woodblock', 'ink', 'grain', 'hush']);
  });
  await check('bloom groups, size sliders and new options apply', async () => {
    await p.click('[data-testid=tab-style]'); await openAll(p); for (const id of ['blooms-coral', 'blooms-mix-cosmos', 'blooms-snowflake', 'leaves-kelp', 'background-linen', 'weather-rain', 'visitors-fish']) await p.click(`[data-testid="${id}"]`);
    await p.fill('[data-testid=slider-bloom-size]', '1.4'); await p.fill('[data-testid=slider-leaf-size]', '0.8');
    const s = await settings(p); eq([s.bloom, s.leaf, s.bg, s.ambient, s.critters, s.bloomSize, s.leafSize], ['snowflake', 'kelp', 'linen', 'rain', 'fish', 1.4, 0.8]);
    await p.waitForTimeout(600); await p.keyboard.press('Escape');
  });
  await check('new options persist across reload', async () => {
    await p.reload(); await p.waitForSelector('[data-testid=studio][data-ready="1"]'); const r = await settings(p); eq([r.bloom, r.instrument, r.bloomSize], ['snowflake', 'kalimba', 1.4]);
  });

  console.log('kinetic mode');
  await check('kinetic mode opens with 14 template thumbnails (hidden ones stay out of the picker), canvas ready, no garden typing leaks', async () => {
    await p.keyboard.press('Escape'); await p.click('[data-testid=mode-kinetic]'); await p.waitForSelector('[data-testid=kinetic-canvas][data-ready="1"]'); await p.waitForSelector('[data-testid=k-tpl-slam] img', { timeout: 15000 });
    await p.waitForFunction(() => document.querySelectorAll('.ktpl img').length === 14, null, { timeout: 15000 }); const before = await text(p); await p.click('[data-testid=k-text]'); await p.keyboard.type('zz'); eq(await text(p), before);
  });
  await check('kinetic: text, template, shape, colour, typeface, length controls apply and persist', async () => {
    await p.fill('[data-testid=k-text]', 'feel the beat'); ok((await p.getAttribute('[data-testid=kinetic-canvas]', 'aria-label')).includes('feel the beat'), 'label');
    await p.click('[data-testid=k-tpl-pulse]'); eq(await p.getAttribute('[data-testid=k-tpl-pulse]', 'aria-checked'), 'true'); eq(await p.inputValue('[data-testid=slider-tempo]'), '130');
    await p.click('[data-testid="shape-16:9"]'); const d = await p.evaluate(() => { const c = document.querySelector('[data-testid=kinetic-canvas]'); return [c.width, c.height]; }); ok(d[0] > d[1], 'wide ' + d);
    await p.click('[data-testid=k-pal-auto]'); await p.click('[data-testid=beat-house]'); await p.click('[data-testid=typeface-heavy]'); await p.click('[data-testid=length-4]'); await p.fill('[data-testid=slider-intensity]', '1.3'); await p.click('[data-testid="motion blur-heavy"]'); await p.fill('[data-testid=slider-grain-and-glow]', '0.4'); await p.click('[data-testid=k-pal-5]');
    await p.reload(); await p.waitForSelector('[data-testid=studio][data-ready="1"]'); await p.click('[data-testid=mode-kinetic]'); await p.waitForSelector('[data-testid=kinetic-canvas][data-ready="1"]');
    eq(await p.inputValue('[data-testid=k-text]'), 'feel the beat'); eq(await p.getAttribute('[data-testid=k-tpl-pulse]', 'aria-checked'), 'true'); eq(await p.getAttribute('[data-testid=beat-house]', 'aria-checked'), 'true'); eq(await p.getAttribute('[data-testid="shape-16:9"]', 'aria-checked'), 'true'); eq(await p.getAttribute('[data-testid=length-4]', 'aria-checked'), 'true');
    eq(await p.getAttribute('[data-testid="motion blur-heavy"]', 'aria-checked'), 'true'); eq(await p.inputValue('[data-testid=slider-grain-and-glow]'), '0.4'); eq(await p.getAttribute('[data-testid=k-pal-5]', 'aria-checked'), 'true');
  });
  await check('kinetic: every template draws something different on the canvas', async () => {
    const seen = new Set(); for (const id of ['ctos', 'breach', 'rain', 'slam', 'lines', 'liquid', 'swiss', 'cine', 'karaoke', 'neon', 'extrude', 'marker', 'aurora', 'pulse']) { await p.click(`[data-testid=k-tpl-${id}]`); await p.waitForTimeout(350); seen.add(await p.evaluate(() => { const c = document.querySelector('[data-testid=kinetic-canvas]'), g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 97) h = (h * 31 + d[i]) | 0; return h; })); }
    ok(seen.size >= 13, 'distinct frames ' + seen.size);
  });
  await check('kinetic: play starts the beat clock, dots move, drums synthesise, tempo change keeps playing', async () => {
    await p.click('[data-testid=k-tpl-slam]'); await p.evaluate(() => { const pr = AudioContext.prototype, o = pr.createOscillator; window.__ko = { n: 0, o }; pr.createOscillator = function () { window.__ko.n++; return o.call(this); }; });
    await p.click('[data-testid=k-play]'); eq(await p.textContent('[data-testid=k-play]'), 'Stop beat');
    const seen = new Set(); for (let i = 0; i < 12; i++) { seen.add(await p.evaluate(() => { const c = document.querySelector('[data-testid=kinetic-canvas]'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let j = 0; j < d.length; j += 61) h = (h * 31 + d[j]) | 0; return h; })); await p.waitForTimeout(110); }
    ok(seen.size >= 3, 'frames move ' + seen.size); ok((await p.evaluate(() => window.__ko.n)) > 4, 'oscillators');
    await p.fill('[data-testid=slider-tempo]', '150'); eq(await p.textContent('[data-testid=k-play]'), 'Stop beat'); await p.waitForTimeout(300);
    await p.click('[data-testid=k-play]'); eq(await p.textContent('[data-testid=k-play]'), 'Play with beat'); await p.evaluate(() => { AudioContext.prototype.createOscillator = window.__ko.o; });
  });
  await check('kinetic: PNG export has the right size and signature, all aspects', async () => {
    for (const [a, w, h] of [['9:16', 1080, 1920], ['1:1', 1080, 1080], ['4:5', 1080, 1350], ['16:9', 1920, 1080]]) {
      await p.click(`[data-testid="shape-${a}"]`); const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click('[data-testid=k-png]')]); const b = await readDownload(dl);
      eq(b.subarray(1, 4).toString(), 'PNG'); eq([b.readUInt32BE(16), b.readUInt32BE(20)], [w, h]); ok(/grapotapy-kinetic-.*\.png$/.test(dl.suggestedFilename()), dl.suggestedFilename());
    }
  });
  await check('kinetic: video export records a playable MP4 (or WebM) with audio and returns to idle', async () => {
    await p.click('[data-testid="shape-1:1"]'); await p.click('[data-testid=length-4]'); await p.click('[data-testid=beat-kick]'); await p.fill('[data-testid=slider-tempo]', '180');
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 40000 }), p.click('[data-testid=k-video]')]); const b = await readDownload(dl);
    ok(b.length > 20000, 'size ' + b.length); const webm = b.subarray(0, 4).toString('hex') === '1a45dfa3', mp4 = b.subarray(4, 8).toString() === 'ftyp'; ok(webm || mp4, 'container ' + b.subarray(0, 8).toString('hex'));
    ok(webm ? b.includes(Buffer.from('opus')) || b.includes(Buffer.from('A_OPUS')) : b.includes(Buffer.from('mp4a')) || b.includes(Buffer.from('Opus')), 'audio track'); ok((webm ? /\.webm$/ : /\.mp4$/).test(dl.suggestedFilename()), dl.suggestedFilename());
    await p.waitForFunction(() => document.querySelector('[data-testid=k-status]').textContent === '', null, { timeout: 5000 }); eq(await p.textContent('[data-testid=k-play]'), 'Play with beat');
  });
  await check('kinetic: shuffle and back to garden restores typing', async () => {
    await p.click('[data-testid=k-shuffle]'); await p.click('[data-testid=mode-garden]'); await p.waitForTimeout(300); const before = await text(p); await p.keyboard.type('qx'); await waitText(p, before + 'qx');
  });

  console.log('kinetic stress');
  const kHash = q => q.evaluate(() => { const c = document.querySelector('[data-testid=kinetic-canvas]'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let j = 0; j < d.length; j += 61) h = (h * 31 + d[j]) | 0; return h; });
  const kOpen = async (c, init) => { if (init) await c.addInitScript(init); const q = await open(c, '/'); await q.click('[data-testid=mode-kinetic]'); await q.waitForSelector('[data-testid=kinetic-canvas][data-ready="1"]'); return q; };
  await check('kinetic: hostile or corrupt stored settings fall back to safe defaults', async () => {
    for (const raw of ['{"template":"__proto__","bpm":1e99,"aspect":"x","palette":"no","text":"a\u0000b","bars":3,"__proto__":{"x":1}}', 'not json', '[]', 'null', '{"text":' + JSON.stringify('x'.repeat(5000)) + '}']) {
      const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 } }), q = await kOpen(c2, `localStorage.setItem('tgn.kinetic', ${JSON.stringify(raw)})`);
      const bpm = +(await q.inputValue('[data-testid=slider-tempo]')); ok(bpm >= 60 && bpm <= 180, 'bpm ' + bpm); ok((await q.inputValue('[data-testid=k-text]')).length <= 2400, 'text'); ok(await q.evaluate(() => document.querySelectorAll('.ktpl [aria-checked=true]').length === 1), 'one template selected'); await c2.close();
    }
  });
  await check('kinetic: awkward text (empty, blank, emoji, RTL, CJK, markup, 120 chars) never breaks the canvas', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 } }), q = await kOpen(c2);
    for (const t of ['', '   ', 'hi 🎉🔥', 'مرحبا بالعالم', '日本語のテキスト', '<img src=x onerror=alert(1)>', 'W'.repeat(120), 'a b c d e f g h i j k l m n o p q r s t u v w x y z']) {
      await q.fill('[data-testid=k-text]', t); for (const id of ['slam', 'rain', 'pulse', 'breach', 'karaoke', 'swiss']) { await q.click(`[data-testid=k-tpl-${id}]`); await q.waitForTimeout(60); }
      ok((await q.getAttribute('[data-testid=kinetic-canvas]', 'aria-label')).startsWith('Kinetic typography'), 'label');
    }
    await q.waitForTimeout(300); ok(await q.evaluate(() => !document.querySelector('img[alt=""][src*="onerror"]') && !document.querySelector('[data-testid=kinetic] img[onerror]')), 'no injected markup'); await c2.close();
  });
  await check('kinetic: rapid template, shape and tempo changes while playing keep the beat running', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 } }), q = await kOpen(c2); await q.click('[data-testid=k-play]');
    const ids = ['ctos', 'breach', 'rain', 'pulse', 'slam', 'lines', 'aurora', 'liquid', 'swiss', 'cine', 'karaoke', 'neon'];
    for (let i = 0; i < 48; i++) { await q.click(`[data-testid=k-tpl-${ids[i % 12]}]`); if (i % 7 === 0) await q.click(`[data-testid="shape-${['9:16', '1:1', '4:5', '16:9'][i % 4]}"]`); if (i % 5 === 0) await q.fill('[data-testid=slider-tempo]', String(70 + i)); }
    eq(await q.textContent('[data-testid=k-play]'), 'Stop beat'); const a = await kHash(q); await q.waitForTimeout(250); ok(a !== await kHash(q), 'still animating'); await q.click('[data-testid=k-play]'); await c2.close();
  });
  await check('kinetic: tap tempo sets the tempo from the tap interval', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 } }), q = await kOpen(c2); await q.evaluate(() => new Promise(res => { let n = 0; const go = () => { document.querySelector('[data-testid=k-tempo-tap]').click(); if (++n < 5) setTimeout(go, 500); else res(); }; go(); }));
    const bpm = +(await q.inputValue('[data-testid=slider-tempo]')); ok(bpm >= 105 && bpm <= 135, 'bpm ' + bpm); await c2.close();
  });
  await check('kinetic: reduced motion holds a still frame until play is pressed', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 }, reducedMotion: 'reduce' }), q = await kOpen(c2); await q.waitForTimeout(1200); const a = await kHash(q); await q.waitForTimeout(500); eq(await kHash(q), a, 'still');
    await q.click('[data-testid=k-play]'); await q.waitForTimeout(300); const b = await kHash(q); await q.waitForTimeout(250); ok(b !== await kHash(q), 'animates on play'); await q.click('[data-testid=k-play]'); await c2.close();
  });
  await check('kinetic: genres set their tempo, song and layout controls persist and reset, preview pixels follow the display', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1100, height: 760 } }), q = await kOpen(c2); await openAll(q);
    for (const [id, bpm] of [['dnb', '172'], ['ambient', '72'], ['dembow', '96'], ['synthwave', '104']]) { await q.click(`[data-testid=beat-${id}]`); eq(await q.inputValue('[data-testid=slider-tempo]'), bpm, id); }
    await q.click('[data-testid=mood-bright]'); await q.click('[data-testid=band-drums]'); await q.fill('[data-testid=slider-key]', '2'); await q.click('[data-testid=k-variation]');
    await q.fill('[data-testid=slider-text-size]', '1.4'); await q.fill('[data-testid=slider-move-across]', '0.2'); await q.fill('[data-testid=slider-tilt]', '10'); await q.click('[data-testid=case-lower]'); await q.click('[data-testid=speed-2]'); await q.fill('[data-testid=slider-camera]', '0.5');
    const st = await q.evaluate(() => JSON.parse(localStorage.getItem('tgn.kinetic'))); eq([st.pattern, st.mood, st.mix, st.key, st.tscale, st.tx, st.tilt, st.tcase, st.pace, st.cam], ['synthwave', 'bright', 'drums', 2, 1.4, 0.2, 10, 'lower', 2, 0.5]);
    await q.click('[data-testid=k-play]'); await q.waitForTimeout(500); eq(await q.textContent('[data-testid=k-play]'), 'Stop beat'); await q.click('[data-testid=k-play]');
    const px = await q.evaluate(() => { const c = document.querySelector('[data-testid=kinetic-canvas]'), r = c.getBoundingClientRect(); return { w: c.width, cw: r.width, h: c.height, ch: r.height }; }); ok(px.w <= Math.ceil(px.cw * 2) + 2 && px.h <= Math.ceil(px.ch * 2) + 2, 'canvas not oversized ' + JSON.stringify(px)); ok(px.w >= 160, 'canvas big enough');
    await q.click('[data-testid=k-layout-reset]'); const rs = await q.evaluate(() => JSON.parse(localStorage.getItem('tgn.kinetic'))); eq([rs.tscale, rs.tx, rs.tilt, rs.tcase, rs.pace, rs.cam], [1, 0, 0, 'auto', 1, 1]); await c2.close();
  });
  await check('kinetic: video cancel discards the take, restores the controls and leaves no stuck state', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 }, acceptDownloads: true }), q = await kOpen(c2); await q.click('[data-testid=length-16]'); await q.fill('[data-testid=slider-tempo]', '60');
    let downloads = 0; q.on('download', () => downloads++); await q.click('[data-testid=k-video]'); await q.waitForSelector('[data-testid=k-progress]'); ok(await q.evaluate(() => document.querySelector('.kpanel').hasAttribute('inert')), 'controls inert while recording'); await q.waitForTimeout(900);
    await q.click('[data-testid=k-cancel]'); await q.waitForSelector('[data-testid=k-play]', { timeout: 6000 }); await q.waitForTimeout(400); eq(downloads, 0, 'no download'); ok(!(await q.evaluate(() => document.querySelector('.kpanel').hasAttribute('inert'))), 'controls live again'); eq(await q.textContent('[data-testid=k-play]'), 'Play with beat');
    await q.click('[data-testid=length-4]'); await q.fill('[data-testid=slider-tempo]', '180'); const [dl] = await Promise.all([q.waitForEvent('download', { timeout: 30000 }), q.click('[data-testid=k-video]')]); ok((await readDownload(dl)).length > 10000, 'second take works'); await c2.close();
  });
  await check('kinetic: leaving the mode mid-export keeps the export running (N1), the garden keeps working, and it can be cancelled on return', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 }, acceptDownloads: true }), q = await kOpen(c2); await q.click('[data-testid=length-16]'); await q.fill('[data-testid=slider-tempo]', '60');
    let downloads = 0; q.on('download', () => downloads++); await q.click('[data-testid=k-video]'); await q.waitForSelector('[data-testid=k-progress]'); await q.waitForTimeout(700); await q.click('[data-testid=mode-garden]'); await q.waitForTimeout(600);
    ok(!(await q.isVisible('[data-testid=kinetic]')), 'kinetic hidden, not unmounted'); await q.keyboard.type('ok'); await q.waitForFunction(() => window.__tg.text().endsWith('ok'), null, { timeout: 4000 });
    await q.click('[data-testid=mode-kinetic]'); ok(downloads > 0 || !!(await q.$('[data-testid=k-progress]')), 'export survived leaving the mode');
    if (await q.$('[data-testid=k-cancel]')) await q.click('[data-testid=k-cancel]'); await q.waitForSelector('[data-testid=k-play]', { timeout: 8000 }); await q.waitForSelector('[data-testid=kinetic-canvas][data-ready="1"]'); eq(await q.textContent('[data-testid=k-play]'), 'Play with beat'); await c2.close();
  });
  await check('kinetic: silent pattern records video without an audio track; double-click starts one take only', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 }, acceptDownloads: true }), q = await kOpen(c2); await q.click('[data-testid=beat-off]'); await q.click('[data-testid=length-4]'); await q.fill('[data-testid=slider-tempo]', '180'); await q.click('[data-testid="shape-16:9"]');
    let n = 0; q.on('download', () => n++); const [dl] = await Promise.all([q.waitForEvent('download', { timeout: 30000 }), q.dblclick('[data-testid=k-video]')]); const b = await readDownload(dl);
    ok(b.subarray(0, 4).toString('hex') === '1a45dfa3' || b.subarray(4, 8).toString() === 'ftyp', 'webm or mp4'); ok(!b.includes(Buffer.from('A_OPUS')) && !b.includes(Buffer.from('mp4a')), 'no audio track'); await q.waitForTimeout(1500); eq(n, 1, 'one download'); await c2.close();
  });
  await check('kinetic: keyboard reaches template, colour and shape controls and activates them', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 } }), q = await kOpen(c2); await q.focus('[data-testid=k-tpl-liquid]'); await q.keyboard.press('Enter'); eq(await q.getAttribute('[data-testid=k-tpl-liquid]', 'aria-checked'), 'true');
    await q.focus('[data-testid=k-tpl-breach]'); await q.keyboard.press('Space'); eq(await q.getAttribute('[data-testid=k-tpl-breach]', 'aria-checked'), 'true');
    await q.focus('[data-testid=k-pal-auto]'); await q.keyboard.press('Enter'); eq(await q.getAttribute('[data-testid=k-pal-auto]', 'aria-checked'), 'true');
    await q.focus('[data-testid="shape-1:1"]'); await q.keyboard.press('Enter'); eq(await q.getAttribute('[data-testid="shape-1:1"]', 'aria-checked'), 'true');
    const nm = await q.evaluate(() => [...document.querySelectorAll('.pside button, .pside textarea, .pside input')].filter(e => !(e.getAttribute('aria-label') || e.textContent.trim() || e.title)).map(e => e.outerHTML.slice(0, 60))); eq(nm, [], 'every control has an accessible name'); await c2.close();
  });
  await check('kinetic: characters the typeface lacks are reported and skipped, never a blank canvas', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1000, height: 700 } }), q = await kOpen(c2); await q.fill('[data-testid=k-text]', 'hello'); eq(await q.locator('[data-testid=k-skipped]').count(), 0);
    await q.fill('[data-testid=k-text]', '日本語 hi'); await q.waitForSelector('[data-testid=k-skipped]'); ok(/^3 characters/.test(await q.textContent('[data-testid=k-skipped]')), 'count');
    await q.fill('[data-testid=k-text]', '日本語'); await q.waitForTimeout(400); ok(await q.evaluate(() => { const c = document.querySelector('[data-testid=kinetic-canvas]'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const bg = [d[0], d[1], d[2]]; let diff = 0; for (let i = 0; i < d.length; i += 4 * 7) if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 90) diff++; return diff > 40; }), 'placeholder text is drawn'); await c2.close();
  });
  for (const [name, vp] of [['320x568', { width: 320, height: 568 }], ['360x640', { width: 360, height: 640 }], ['390x844', { width: 390, height: 844 }], ['844x390', { width: 844, height: 390 }], ['768x1024', { width: 768, height: 1024 }]]) await check(`kinetic: ${name} has no horizontal scroll, header fits, canvas and play are on screen`, async () => {
    const c2 = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true }), q = await kOpen(c2);
    for (const a of ['9:16', '16:9']) { await q.tap(`[data-testid="shape-${a}"]`); await q.waitForTimeout(150); const m = await q.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(), cv = r('[data-testid=kinetic-canvas]'), pl = r('[data-testid=k-play]'), modes = r('.modes'), badge = document.querySelector('.peers-badge'); return { hx: document.documentElement.scrollWidth > innerWidth, cv: [cv.left >= 0, cv.right <= innerWidth, cv.top >= 0, cv.bottom <= innerHeight, cv.width > 90], pl: [pl.top >= 0, pl.bottom <= innerHeight, pl.left >= 0, pl.right <= innerWidth], top: modes.right <= innerWidth && (!badge || badge.getBoundingClientRect().right <= innerWidth) }; }); ok(!m.hx, 'hx'); ok(m.cv.every(Boolean), 'canvas ' + m.cv); ok(m.pl.every(Boolean), 'play ' + m.pl); ok(m.top, 'header overflow'); }
    for (const t of ['style', 'look', 'sound', 'audio', 'words', 'export']) { await q.tap(`[data-testid=ktab-${t}]`); const small = await q.evaluate(() => [...document.querySelectorAll('.pside button')].filter(e => e.offsetParent !== null).filter(e => { const b = e.getBoundingClientRect(); return b.height < 30; }).map(e => e.dataset.testid)); eq(small, [], 'touch targets in ' + t); } await c2.close();
  });
  await check('kinetic: viewport resize while playing keeps rendering with no errors', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1200, height: 800 } }), q = await kOpen(c2); await q.click('[data-testid=k-play]');
    for (const [w, h] of [[800, 900], [360, 640], [1400, 700], [500, 500]]) { await q.setViewportSize({ width: w, height: h }); await q.waitForTimeout(150); ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no hx at ${w}x${h}`); }
    const a = await kHash(q); await q.waitForTimeout(250); ok(a !== await kHash(q), 'animating'); await q.click('[data-testid=k-play]'); await c2.close();
  });

  console.log('kinetic studio: new styles and sounds, your own song, word editor');
  const kst = q => q.evaluate(() => JSON.parse(localStorage.getItem('tgn.kinetic')));
  const kPix = q => q.evaluate(() => { const c = document.querySelector('[data-testid=kinetic-canvas]'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 53) h = (h * 31 + d[i]) | 0; return h; });
  await check('kinetic: the new genres set their natural tempo and persist', async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 800 } }), q = await kOpen(c);
    for (const [g, bpm] of [['phonk', 140], ['afrobeat', 108], ['jersey', 140], ['electro', 128], ['reggae', 76], ['trance', 138]]) { await q.click(`[data-testid="beat-${g}"]`); eq(+(await q.inputValue('[data-testid=slider-tempo]')), bpm, g); eq((await kst(q)).pattern, g); }
    await q.click('[data-testid=k-play]'); await q.waitForTimeout(700); ok((await q.textContent('[data-testid=k-play]')).includes('Stop'), 'playing'); await q.click('[data-testid=k-play]'); await c.close();
  });
  await check('kinetic: your own song is decoded, its beats found, the picture follows it', async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 800 } }), q = await kOpen(c);
    ok(await q.$('[data-testid=k-audio-pick]'), 'upload prompt');
    await q.setInputFiles('[data-testid=k-audio-input]', { name: 'demo-128.wav', mimeType: 'audio/wav', buffer: makeWav(128, 16, 0.35) });
    await q.waitForSelector('[data-testid=k-audio-info]', { timeout: 20000 });
    const info = await q.textContent('[data-testid=k-audio-info]'); const bpm = +/(\d+) bpm/.exec(info)[1]; ok(Math.abs(bpm - 128) <= 2 || Math.abs(bpm - 64) <= 1 || Math.abs(bpm - 256) <= 3, 'detected ' + info);
    ok(!(await q.$('[data-testid=k-audio-weak]')), 'confident'); const st = await kst(q); ok(Math.abs(st.bpm - 128) <= 2, 'template tempo follows the track ' + st.bpm);
    eq(await q.$('[data-testid=slider-tempo]'), null, 'generated-beat controls step aside'); ok(await q.$('[data-testid=slider-track-volume]'), 'track volume');
    const ink = await q.evaluate(() => { const c = document.querySelector('[data-testid=k-wave]'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; }); ok(ink > 2000, 'waveform drawn ' + ink);
    await q.click('[data-testid=k-play]'); await q.waitForTimeout(500); ok((await q.textContent('[data-testid=k-play]')).includes('Stop'), 'playing the track');
    const seen = new Set(); for (let i = 0; i < 10; i++) { seen.add(await kPix(q)); await q.waitForTimeout(120); } ok(seen.size >= 5, 'picture moves with the track ' + seen.size);
    await q.click('[data-testid="bars start on-2"]'); eq((await kst(q)).abar, 2); ok((await q.textContent('[data-testid=k-play]')).includes('Stop'), 'bar start nudge does not stop it');
    await q.click('[data-testid=toggle-use-my-track]'); await q.waitForTimeout(200); ok((await q.textContent('[data-testid=k-play]')).includes('Play'), 'switching the source stops the transport'); ok(await q.$('[data-testid=slider-tempo]'), 'generated controls are back');
    await q.click('[data-testid=toggle-use-my-track]'); await q.click('[data-testid=k-audio-clear]'); ok(await q.$('[data-testid=k-audio-pick]'), 'removed');
    await c.close();
  });
  await check('kinetic: bad audio files are refused with a clear message and nothing breaks', async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 800 } }), q = await kOpen(c);
    await q.setInputFiles('[data-testid=k-audio-input]', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await q.waitForSelector('[data-testid=k-audio-error]'); ok(/not an audio/i.test(await q.textContent('[data-testid=k-audio-error]')), 'txt refused');
    await q.setInputFiles('[data-testid=k-audio-input]', { name: 'broken.wav', mimeType: 'audio/wav', buffer: Buffer.from('RIFFxxxxWAVEnonsense'.repeat(20)) }); await q.waitForFunction(() => /decode/i.test(document.querySelector('[data-testid=k-audio-error]')?.textContent || ''), null, { timeout: 8000 });
    await q.setInputFiles('[data-testid=k-audio-input]', { name: 'tiny.wav', mimeType: 'audio/wav', buffer: makeWav(120, 1) }); await q.waitForFunction(() => /short/i.test(document.querySelector('[data-testid=k-audio-error]')?.textContent || ''), null, { timeout: 8000 });
    ok(!(await q.$('[data-testid=k-audio-info]')), 'no track loaded'); ok(await q.$('[data-testid=k-play]'), 'still usable'); await c.close();
  });
  await check('kinetic: silence gives a plain grid and a warning instead of a failure', async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 800 } }), q = await kOpen(c), w = makeWav(120, 8); w.fill(0, 44);
    await q.setInputFiles('[data-testid=k-audio-input]', { name: 'silence.wav', mimeType: 'audio/wav', buffer: w }); await q.waitForSelector('[data-testid=k-audio-weak]', { timeout: 20000 });
    await q.click('[data-testid=k-play]'); await q.waitForTimeout(400); await q.click('[data-testid=k-play]'); await c.close();
  });
  await check('kinetic: word editor selects, resizes, drags, turns, nudges, hides and resets words; edits persist and play', async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 1300 } }), q = await kOpen(c);
    await q.fill('[data-testid=k-text]', 'alpha bravo charlie'); await q.click('[data-testid=k-tpl-swiss]'); await q.waitForTimeout(400);
    await q.click('[data-testid=k-edit-toggle]'); await q.waitForSelector('[data-testid=k-overlay]'); await q.waitForSelector('[data-testid=k-word-2]');
    ok((await q.textContent('[data-testid=k-play]')).includes('Play'), 'editing pauses playback'); const base = await kPix(q);
    await q.click('[data-testid=k-word-0]'); await q.waitForSelector('[data-testid=k-inspector]'); await q.waitForSelector('[data-testid=k-hit-0]');
    await q.fill('[data-testid=slider-word-size]', '1.5'); await q.waitForTimeout(150); eq((await kst(q)).edits['0'].s, 1.5, 'size'); ok(await kPix(q) !== base, 'picture reflects the size');
    const box = async () => (await q.locator('[data-testid=k-hit-0]').boundingBox());
    const b0 = await box(); await q.mouse.move(b0.x + b0.width / 2, b0.y + b0.height / 2); await q.mouse.down(); await q.mouse.move(b0.x + b0.width / 2 + 40, b0.y + b0.height / 2 + 30, { steps: 6 }); await q.mouse.up(); await q.waitForTimeout(200);
    const e1 = (await kst(q)).edits['0']; ok(e1.dx > 0.03 && e1.dy > 0.01, 'drag moved it ' + JSON.stringify(e1)); const b1 = await box(); ok(b1.x > b0.x + 20, 'box followed the drag');
    const hs = await q.locator('[data-testid=k-handle-scale]').boundingBox(); const s0 = (await kst(q)).edits['0'].s; const hc = await q.locator('[data-testid=k-hit-0]').boundingBox(), hx = hs.x + hs.width / 2, hy = hs.y + hs.height / 2, vx = hx - (hc.x + hc.width / 2), vy = hy - (hc.y + hc.height / 2), vl = Math.hypot(vx, vy) || 1; await q.mouse.move(hx, hy); await q.mouse.down(); await q.mouse.move(hx + (vx / vl) * 70, hy + (vy / vl) * 70, { steps: 6 }); await q.mouse.up(); await q.waitForTimeout(150); ok((await kst(q)).edits['0'].s > s0, 'scaled by the corner');
    const hr = await q.locator('[data-testid=k-handle-rot]').boundingBox(), hb = await q.locator('[data-testid=k-hit-0]').boundingBox(); await q.mouse.move(hr.x + hr.width / 2, hr.y + hr.height / 2); await q.mouse.down(); await q.mouse.move(hb.x + hb.width + 40, hb.y + hb.height / 2, { steps: 6 }); await q.mouse.up(); await q.waitForTimeout(150); ok((await kst(q)).edits['0'].r !== 0, 'rotated');
    await q.locator('[data-testid=k-overlay]').focus(); const dx0 = (await kst(q)).edits['0'].dx; await q.keyboard.press('ArrowRight'); await q.keyboard.press('ArrowRight'); await q.waitForTimeout(100); ok((await kst(q)).edits['0'].dx > dx0, 'arrow nudge');
    await q.click('[data-testid="behaviour-wave"]'); eq((await kst(q)).edits['0'].b, 'wave'); await q.click('[data-testid="word colour-a"]'); eq((await kst(q)).edits['0'].c, 'a');
    await q.click('[data-testid=k-word-1]'); await q.click('[data-testid=k-word-hide]'); eq((await kst(q)).edits['1'].h, true, 'hidden'); await q.waitForSelector('[data-testid=k-hit-1]', { state: 'detached', timeout: 3000 }).catch(() => {}); ok(!(await q.$('[data-testid=k-hit-1]')), 'hidden word has no box');
    await q.click('[data-testid=k-word-reset]'); eq((await kst(q)).edits['1'], undefined, 'word reset');
    await q.click('[data-testid=k-edit-toggle]'); ok(!(await q.$('[data-testid=k-overlay]')), 'overlay closed'); await q.click('[data-testid=k-play]'); await q.waitForTimeout(500); const seen = new Set(); for (let i = 0; i < 8; i++) { seen.add(await kPix(q)); await q.waitForTimeout(110); } ok(seen.size >= 4, 'edited design still animates'); await q.click('[data-testid=k-play]');
    await q.reload(); await q.waitForSelector('[data-testid=studio][data-ready="1"]'); await q.click('[data-testid=mode-kinetic]'); await q.waitForSelector('[data-testid=kinetic-canvas][data-ready="1"]'); ok((await kst(q)).edits['0'].b === 'wave', 'edits survive a reload');
    await q.click('[data-testid=k-edit-toggle]'); await q.click('[data-testid=k-edit-reset-all]'); eq((await kst(q)).edits, {}, 'reset all'); await c.close();
  });
  await check('kinetic: lyrics from LRC and tap-along time the words to the song and survive a reload and a video export', async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true }), q = await kOpen(c);
    ok(!(await q.$('[data-testid=k-lyrics]')), 'lyrics panel waits for a song');
    await q.setInputFiles('[data-testid=k-audio-input]', { name: 'demo.wav', mimeType: 'audio/wav', buffer: makeWav(120, 12, 0.35) }); await q.waitForSelector('[data-testid=k-lyrics]', { timeout: 20000 });
    await q.fill('[data-testid=k-lrc-text]', '[ti:x]\n[00:01.00]hello big world\n[00:04.00]second line here\n[00:08.00]<00:08.00>last <00:09.50>words'); await q.click('[data-testid=k-lrc-use]');
    await q.waitForFunction(() => /8 words timed/.test(document.querySelector('[data-testid=k-lyr-msg]')?.textContent || ''), null, { timeout: 4000});
    let st = await kst(q); eq(st.text, 'hello big world second line here last words'); eq(st.lyr.length, 8); ok(st.lyr[0] === 1 && st.lyr[3] === 4 && st.lyr[6] === 8 && st.lyr[7] === 9.5, 'times ' + st.lyr); ok(!(await q.$('[data-testid=k-lyr-mismatch]')), 'counts agree');
    await q.click('[data-testid=k-play]'); const seen = new Set(); for (let i = 0; i < 14; i++) { seen.add(await kPix(q)); await q.waitForTimeout(150); } ok(seen.size >= 4, 'picture moves with the lyrics ' + seen.size); await q.click('[data-testid=k-play]');
    await q.reload(); await q.waitForSelector('[data-testid=studio][data-ready="1"]'); await q.click('[data-testid=mode-kinetic]'); await q.waitForSelector('[data-testid=kinetic-canvas][data-ready="1"]'); eq((await kst(q)).lyr.length, 8, 'timing persists');
    await q.setInputFiles('[data-testid=k-audio-input]', { name: 'demo.wav', mimeType: 'audio/wav', buffer: makeWav(120, 12, 0.35) }); await q.waitForSelector('[data-testid=k-lyrics]', { timeout: 20000 });
    const [dl] = await Promise.all([q.waitForEvent('download', { timeout: 120000 }), q.click('[data-testid=k-video]')]); ok((await readDownload(dl)).length > 20000, 'lyric-timed video exports');
    await q.click('[data-testid=k-lyr-clear]'); eq((await kst(q)).lyr.length, 0, 'cleared'); eq((await kst(q)).text.split(' ').length, 8, 'words kept');
    await q.click('[data-testid=k-tap-start]'); await q.waitForSelector('[data-testid=k-tap]'); ok(/hello/i.test(await q.textContent('[data-testid=k-tap-word]')), 'first word is shown');
    for (let i = 0; i < 8; i++) { await q.waitForTimeout(260); await q.click('[data-testid=k-tap]'); }
    await q.waitForFunction(() => /8 words timed/.test(document.querySelector('[data-testid=k-lyr-msg]')?.textContent || ''), null, { timeout: 4000 }); st = await kst(q); eq(st.lyr.length, 8); ok(st.lyr.every((t, i, a) => !i || t >= a[i - 1]) && st.lyr[7] > 1.5, 'tapped times ascend ' + st.lyr);
    await q.click('[data-testid=k-tap-start]'); await q.waitForSelector('[data-testid=k-tap]'); await q.click('[data-testid=k-tap]'); await q.click('[data-testid=k-tap-cancel]'); eq((await kst(q)).lyr.length, 8, 'cancel keeps the old timing'); ok((await q.textContent('[data-testid=k-play]')).includes('Play'), 'cancel stops the song');
    await c.close();
  });
  await check('kinetic: controls sit in six tabs, one panel at a time, no tab is a long scroll, and the steps strip shows once', async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 800 } }), q = await kOpen(c);
    ok(await q.isVisible('[data-testid=k-coach]'), 'first visit shows the four steps'); eq(await q.getAttribute('[data-testid=ktab-style]', 'aria-selected'), 'true'); ok(await q.isVisible('[data-testid=k-tpl-slam]'), 'templates are on screen');
    const names = await q.evaluate(() => [...document.querySelectorAll('[role=tab].ktab')].map(e => e.textContent.trim())); eq(names, ['Text', 'Look', 'Sound', 'My song', 'Words', 'Export'], 'wide layout: templates live in their own column, so the first tab is Text');
    ok(await q.isVisible('.kcol [data-testid=k-tpl-slam]'), 'template column on the left');
    for (const t of ['style', 'look', 'sound', 'audio', 'words', 'export']) {
      await q.click(`[data-testid=ktab-${t}]`); eq(await q.evaluate(() => [...document.querySelectorAll('[data-ktab]')].filter(e => !e.hidden).map(e => e.dataset.ktab)), [t], 'only one panel shows');
      const m = await q.evaluate(() => { const k = document.querySelector('.kpanel'), s = document.querySelector('.pside'); return { content: k.scrollHeight, shown: k.clientHeight, sideScroll: s.scrollHeight - s.clientHeight, doc: document.documentElement.scrollHeight - innerHeight }; });
      ok(m.sideScroll <= 1 && m.doc <= 1, `${t}: the page itself never scrolls (${JSON.stringify(m)})`); ok(m.content <= m.shown * 1.6, `${t}: at most 1.6 screens of controls (${m.content} in ${m.shown})`);
    }
    await q.click('[data-testid=ktab-style]'); await q.focus('[data-testid=ktab-style]'); await q.keyboard.press('ArrowRight'); eq(await q.evaluate(() => document.activeElement.dataset.testid), 'ktab-look'); await q.keyboard.press('End'); eq(await q.evaluate(() => document.activeElement.dataset.testid), 'ktab-export'); await q.keyboard.press('Home'); eq(await q.evaluate(() => document.activeElement.dataset.testid), 'ktab-style');
    await q.click('[data-testid=k-edit-toggle]'); await q.waitForFunction(() => document.querySelector('[data-testid=ktab-words]').getAttribute('aria-selected') === 'true'); ok(await q.isVisible('[data-testid=k-word-0]'), 'Edit words opens the Words tab'); await q.click('[data-testid=k-edit-toggle]');
    await q.click('[data-testid=ktab-words]'); ok(await q.isVisible('[data-testid=k-edit-start]'), 'Words tab explains itself and offers to start'); await q.click('[data-testid=k-edit-start]'); await q.waitForSelector('[data-testid=k-word-0]'); await q.click('[data-testid=k-edit-toggle]');
    await q.click('[data-testid=ktab-style]'); await q.click('[data-testid=k-coach-ok]'); ok(!(await q.isVisible('[data-testid=k-coach]')), 'dismissed'); await q.reload(); await q.waitForSelector('[data-testid=studio][data-ready="1"]'); await q.click('[data-testid=mode-kinetic]'); await q.waitForSelector('[data-testid=kinetic-canvas][data-ready="1"]'); ok(!(await q.isVisible('[data-testid=k-coach]')), 'stays dismissed');
    const groups = await q.evaluate(() => [...document.querySelectorAll('.kcol .grp-h, .kcol h3')].map(e => e.textContent.trim())); eq(groups, ['Title', 'Glow', 'Signal'], 'templates grouped');
    eq(await q.evaluate(() => document.querySelectorAll('.ktpl .kt').length), 14, 'every picker template shown');
    await c.close();
  });
  await check('kinetic: the editor works on every template, in every shape, and survives text and template changes', async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 900 } }), q = await kOpen(c); await q.fill('[data-testid=k-text]', 'one two three four'); await q.click('[data-testid=k-edit-toggle]');
    for (const id of ['ctos', 'slam', 'karaoke', 'cine', 'pulse', 'neon', 'extrude', 'marker']) { await q.click(`[data-testid=k-tpl-${id}]`); await q.waitForSelector('[data-testid=k-overlay] polygon', { timeout: 8000 }); ok((await q.$$('[data-testid=k-overlay] polygon')).length >= 1, id + ' has boxes'); }
    for (const a of ['1:1', '16:9', '9:16']) { await q.click(`[data-testid="shape-${a}"]`); await q.waitForTimeout(300); ok((await q.$$('[data-testid=k-overlay] polygon')).length >= 1, a); }
    await q.fill('[data-testid=k-text]', 'x'); await q.waitForSelector('[data-testid=k-word-0]'); ok(!(await q.$('[data-testid=k-word-1]')), 'word list follows the text'); await c.close();
  });

  console.log('responsive, a11y, motion');
  await check('phone viewport: no horizontal scroll, controls inside the screen, typing works', async () => {
    const m = await browser.newContext({ viewport: { width: 360, height: 700 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); const q = await open(m, '/');
    await q.tap('[data-testid=garden-canvas]'); await q.keyboard.insertText('phone'); await waitText(q, 'phone');
    const o = await q.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, btns: [...document.querySelectorAll('.bar button, .top button')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; }) }));
    ok(o.sw <= o.cw, `overflow ${o.sw}>${o.cw}`); ok(o.btns.every(([l, , t, bt]) => l >= -1 && t >= 0 && bt <= 700), 'button off-screen ' + JSON.stringify(o.btns.filter(([l, , t, bt]) => l < -1 || t < 0 || bt > 700)));
    await q.tap('[data-testid=act-settings]'); const dw = await q.$eval('[data-testid=drawer]', e => e.getBoundingClientRect().width); ok(dw <= 360, 'drawer width ' + dw);
    await q.tap('[data-testid=tab-share]'); ok(await q.isVisible('[data-testid=tab-share]'), 'live tab reachable');
    const sh = await q.$eval('[data-testid=drawer]', e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.bottom)]; }); ok(sh[0] === 0 && sh[1] === 360 && sh[2] === 700, 'bottom sheet ' + sh);
    await q.tap('[data-testid=tab-themes]'); await q.waitForSelector('[data-testid=theme-grid] img', { timeout: 15000 }); const cards = await q.$$eval('[data-testid=theme-grid] .tcard', els => els.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.right]; })); ok(cards.length >= 2 && cards.every(([l, r]) => l >= 0 && r <= 360), 'theme cards fit ' + JSON.stringify(cards));
    await q.tap('[data-testid=tgroup-bloom]'); await q.tap('[data-testid=theme-cherry-blossom]'); eq((await q.evaluate(() => window.__tg.settings().bloom)), 'cherry');
    await q.tap('[data-testid=scrim]', { position: { x: 180, y: 40 } }); await q.waitForFunction(() => document.querySelector('[data-testid=drawer]').hasAttribute('inert')); ok(await q.isVisible('[data-testid=act-type]'), 'type button on touch'); await m.close();
  });
  await check('phone poster layout fits', async () => {
    const m = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }); const q = await open(m, '/'); await q.tap('[data-testid=mode-poster]'); await q.waitForSelector('[data-testid=poster-canvas][data-ready="1"]');
    const r = await q.evaluate(() => { const c = document.querySelector('[data-testid=poster-canvas]').getBoundingClientRect(); return { r: c.right, b: c.bottom, sw: document.documentElement.scrollWidth }; }); ok(r.r <= 391 && r.b <= 781 && r.sw <= 391, JSON.stringify(r)); await m.close();
  });
  await check('drawer is inert and hidden from assistive tech while closed; controls are labelled', async () => {
    await p.keyboard.press('Escape'); const st = await p.$eval('[data-testid=drawer]', e => [e.getAttribute('aria-hidden'), e.hasAttribute('inert')]); eq(st, ['true', true]);
    const unnamed = await p.evaluate(() => [...document.querySelectorAll('button, input, textarea')].filter(e => !e.closest('[inert]') && !(e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.length)).length); eq(unnamed, 0, 'unlabelled controls');
  });
  await check('reduced motion renders without errors', async () => {
    const m = await browser.newContext({ reducedMotion: 'reduce' }); const q = await open(m, '/'); await q.keyboard.type('calm'); await waitText(q, 'calm'); await q.waitForTimeout(500); eq(await q.evaluate(() => window.__tg.app.reduced), true); await m.close();
  });
  await check('resizing the window keeps the garden', async () => { await p.click('[data-testid=mode-garden]'); await p.focus('[data-testid=input]'); await p.keyboard.press('Enter'); await p.keyboard.type('resize'); try { await p.setViewportSize({ width: 500, height: 900 }); await p.waitForTimeout(300); eq(await text(p), 'resize'); const [w, sw] = await p.evaluate(() => [window.__tg.app.W, document.querySelector('.stage').clientWidth]); eq(w, sw, 'garden fills the stage'); ok(w > 400 && w <= 500, 'garden width follows the window ' + w); } finally { await p.setViewportSize({ width: 1280, height: 760 }); } });
  await check('pointer modes: draw paints small flowers, off keeps the mouse inert, visitors restore', async () => {
    await p.click('[data-testid=mode-garden]'); const box = await p.$eval('.stage', e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }); const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    await p.click('[data-testid=ptr-draw]'); await p.evaluate(() => { window.__tg.app.planted = []; });
    await p.mouse.move(cx - 150, cy + 60); await p.mouse.down(); for (let i = 1; i <= 24; i++) await p.mouse.move(cx - 150 + i * 14, cy + 60 + Math.sin(i / 2) * 20); await p.mouse.up();
    const drawn = await p.evaluate(() => window.__tg.app.planted.length); ok(drawn >= 3 && drawn <= 48, 'draw mode planted ' + drawn);
    await p.click('[data-testid=ptr-off]'); await p.evaluate(() => { window.__tg.app.planted = []; }); await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 120, cy + 40); await p.mouse.up(); await p.mouse.dblclick(cx, cy);
    eq(await p.evaluate(() => window.__tg.app.planted.length), 0, 'off mode must be inert');
    await p.click('[data-testid=ptr-play]'); await p.mouse.dblclick(cx, cy - 80); ok(await p.evaluate(() => window.__tg.app.planted.length) >= 1, 'double-click plants in visitors mode');
    eq(await p.evaluate(() => localStorage.getItem('tgn.mouse')), 'play');
  });
  await check('help dialog opens from the header and from ?, traps focus, lists the keys, closes on Escape', async () => {
    await p.click('[data-testid=act-help]'); await p.waitForSelector('[data-testid=help]'); ok(await p.$('[data-testid=keys]'), 'keys table inside help');
    await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); ok(await p.evaluate(() => !!document.activeElement?.closest('[data-testid=help]')), 'focus stays inside');
    await p.keyboard.press('Escape'); await p.waitForSelector('[data-testid=help]', { state: 'detached' }); eq(await p.evaluate(() => document.activeElement?.getAttribute('data-testid')), 'act-help', 'focus returns');
  });
  await check('drawer tabs are a keyboard-navigable tablist', async () => {
    await p.click('[data-testid=act-settings]'); await p.click('[data-testid=tab-themes]'); await p.waitForFunction(() => document.activeElement?.getAttribute('data-testid') === 'tab-themes' || document.querySelector('[data-testid=tab-themes]')?.getAttribute('aria-selected') === 'true'); await p.focus('[data-testid=tab-themes]'); await p.keyboard.press('ArrowRight'); await p.waitForFunction(() => document.activeElement?.getAttribute('data-testid') === 'tab-style', null, { timeout: 2000 }); eq(await p.evaluate(() => document.activeElement?.getAttribute('data-testid')), 'tab-style');
    const focused = async id => { await p.waitForFunction(x => document.activeElement?.getAttribute('data-testid') === x, id, { timeout: 3000 }).catch(() => undefined); return p.evaluate(() => document.activeElement?.getAttribute('data-testid')); };
    await p.keyboard.press('End'); eq(await focused('tab-share'), 'tab-share'); await p.keyboard.press('Home'); eq(await focused('tab-themes'), 'tab-themes');
    eq(await p.evaluate(() => document.querySelector('[data-testid=drawer] [role=tabpanel]')?.getAttribute('aria-labelledby')), 'tab-themes'); // Kinetic stays mounted with its own tabpanels
  });
  await check('typing notes and music toggle independently', async () => {
    await p.click('[data-testid=tab-sound]'); await openAll(p);
    const set = async (label, on) => { const sel = `[data-testid=toggle-${label}]`; if ((await p.isChecked(sel)) !== on) await p.click(sel, { force: true }); };
    await set('music', true); await set('typing-notes', false); let s = await settings(p); eq([s.typing, s.music], [false, true]); await set('music', false); await set('typing-notes', true); s = await settings(p); eq([s.typing, s.music], [true, false]);
    await set('music', true); s = await settings(p); ok(s.music && s.score !== 'off', 'music on picks a track'); await p.click('[data-testid=track-off]');
  });
  await check('zen: quote sets, pace and the blocky sky', async () => {
    await p.keyboard.press('Escape'); await p.click('[data-testid=mode-zen]'); await p.waitForSelector('[data-testid=zen-set-nation]'); await p.click('[data-testid=zen-set-nation]'); await p.click('[data-testid=zen-pace-fast]');
    await p.waitForFunction(() => window.__tg.text().length > 3, null, { timeout: 12000 }); eq((await settings(p)).bg, 'voxel'); ok(await p.$('[data-testid=zen-caption]'), 'caption shown');
    eq(await p.evaluate(() => localStorage.getItem('tgn.zen')), 'nation'); await p.keyboard.press('Escape'); await p.waitForSelector('[data-testid=mode-garden][aria-pressed=true]');
  });
  console.log('new layout behaviour');
  await check('desktop drawer is a column beside the garden, not a layer over it', async () => {
    await p.click('[data-testid=act-themes]'); await p.waitForSelector('[data-testid=drawer].open'); const r = await p.evaluate(() => { const d = document.querySelector('[data-testid=drawer]').getBoundingClientRect(), s = document.querySelector('.stage').getBoundingClientRect(); return [s.right, d.left]; }); ok(r[0] <= r[1] + 1, 'stage ends before the drawer ' + r);
    eq(await p.getAttribute('[data-testid=act-themes]', 'aria-expanded'), 'true'); await p.keyboard.press('Escape');
  });
  await check('mute button toggles sound and reports its state', async () => {
    const before = (await settings(p)).sound; await p.click('[data-testid=act-mute]'); eq((await settings(p)).sound, !before); eq(await p.getAttribute('[data-testid=act-mute]', 'aria-pressed'), String(before)); await p.click('[data-testid=act-mute]'); eq((await settings(p)).sound, before);
  });
  await check('a saved hidden bloom, theme and template still show as selected', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await c2.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('tgn.settings', JSON.stringify({ bloom: 'crystal' })); localStorage.setItem('tgn.kinetic', JSON.stringify({ template: 'vhs' })); } });
    const q = await open(c2, '/'); await q.click('[data-testid=act-settings]'); await q.waitForSelector('[data-testid=blooms-crystal]'); eq(await q.getAttribute('[data-testid=blooms-crystal]', 'aria-checked'), 'true');
    await q.keyboard.press('Escape'); await q.click('[data-testid=mode-kinetic]'); await q.waitForSelector('[data-testid=kinetic-canvas][data-ready="1"]'); eq(await q.getAttribute('[data-testid=k-tpl-vhs]', 'aria-checked'), 'true'); await c2.close();
  });
  await check('hibiscus is offered in the bloom picker', async () => { await p.click('[data-testid=act-settings]'); ok(await p.isVisible('[data-testid=blooms-hibiscus]'), 'hibiscus'); await p.keyboard.press('Escape'); });
  await check('kinetic: Backspace hides the selected word like Delete', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 } }), q = await kOpen(c2); await q.fill('[data-testid=k-text]', 'alpha bravo'); await q.click('[data-testid=k-edit-toggle]'); await q.waitForSelector('[data-testid=k-word-1]');
    await q.click('[data-testid=k-word-1]'); await q.locator('[data-testid=k-overlay]').focus(); await q.keyboard.press('Backspace'); await q.waitForTimeout(150); eq(!!(await kst(q)).edits['1']?.h, true, 'hidden'); await c2.close();
  });
  await check('kinetic: the word timeline lists each word and clicking one selects it for editing', async () => {
    const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 } }), q = await kOpen(c2); await q.fill('[data-testid=k-text]', 'every word lands'); await q.click('[data-testid=k-tpl-slam]'); await q.waitForSelector('[data-testid=k-tl-2]', { timeout: 8000 }); await q.waitForSelector('[data-testid=k-timeline]:not([data-stale])', { timeout: 8000 });
    const xs = await q.$$eval('[data-testid=k-timeline] .ktl-w', els => els.map(e => e.getBoundingClientRect().left)); ok(new Set(xs.map(Math.round)).size >= 2, 'words spread along the loop ' + xs);
    await q.click('[data-testid=k-tl-1]'); await q.waitForFunction(() => document.querySelector('[data-testid=ktab-words]').getAttribute('aria-selected') === 'true'); eq(await q.getAttribute('[data-testid=k-tl-1]', 'aria-pressed'), 'true'); await c2.close();
  });
  await check('phone landscape (780x360): bar and Kinetic controls stay on screen', async () => {
    const m = await browser.newContext({ viewport: { width: 780, height: 360 }, isMobile: true, hasTouch: true }); const q = await open(m, '/');
    const off = sel => q.evaluate(s => [...document.querySelectorAll(s)].filter(b => b.offsetParent).map(b => b.getBoundingClientRect()).filter(r => r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1).length, sel);
    eq(await off('.bar button, .top button'), 0, 'garden controls'); await q.tap('[data-testid=mode-kinetic]'); await q.waitForSelector('[data-testid=kinetic-canvas][data-ready="1"]'); eq(await off('.ktransport button, .kexport button'), 0, 'kinetic controls');
    eq(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll'); await m.close();
  });
  await check('no uncaught page errors or console errors anywhere', async () => { ok(errors.length === 0, errors.slice(0, 5).join('\n')); });
} finally {
  await browser.close(); if (server) server.kill();
}
const failed = results.filter(r => !r[1]);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
