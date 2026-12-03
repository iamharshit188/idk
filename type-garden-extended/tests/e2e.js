// End-to-end checks. Requires: node >= 18 and `playwright` resolvable (npm i -D playwright).
//   node server.js &   then   node tests/e2e.js
const { chromium } = require('playwright');
const http = require('http');
const BASE = process.env.BASE || 'http://localhost:8787';
const results = [];
const check = (name, ok, extra) => { results.push({ name, ok: !!ok, extra }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + (extra || ''))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sig = page => page.evaluate(() => JSON.stringify(__tgx.garden.letters.filter(l => !l.dead).map(l => [l.ch, l.els.map(e => [e.k, e.kind || '', +(e.x || 0).toFixed(4), +(e.R || e.L || 0).toFixed(4), e.pts ? e.pts.length : 0])])));
const raw = (method, path, body, headers = {}) => new Promise(res => {
  const u = new URL(BASE); const r = http.request({ host: u.hostname, port: u.port, path, method, headers }, rs => { let d = ''; rs.on('data', c => d += c); rs.on('end', () => res({ status: rs.statusCode, body: d })); });
  r.on('error', e => res({ status: 0, body: String(e) })); if (body) r.write(body); r.end();
});

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const mk = async (opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true, ...opts });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE }).catch(() => {});
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    page.errs = errs; return page;
  };

  /* 1. load + typing semantics */
  const a = await mk();
  await a.goto(BASE + '/?test', { waitUntil: 'load' }); await sleep(3000);
  check('loads with intro text', (await a.evaluate(() => __tgx.garden.text())) === 'in bloom');
  await a.keyboard.press('Enter'); await a.keyboard.type('hi there', { delay: 20 });
  check('typing grows letters', (await a.evaluate(() => __tgx.garden.text())) === 'hi there');
  await a.keyboard.press('Backspace');
  check('backspace withers last', (await a.evaluate(() => __tgx.garden.text())) === 'hi ther');
  await a.keyboard.press('Enter');
  check('enter clears', (await a.evaluate(() => __tgx.garden.text())) === '');
  check('no console errors during typing', a.errs.length === 0, a.errs.join(' | '));

  /* 2. determinism: same words + seed -> same garden, regardless of backspace history */
  await a.evaluate(() => { __tgx.S.seed = 42; });
  await a.keyboard.type('garden', { delay: 5 }); const s1 = await sig(a);
  await a.keyboard.press('Enter'); await a.keyboard.type('gardxx', { delay: 5 }); await a.keyboard.press('Backspace'); await a.keyboard.press('Backspace');
  await a.keyboard.type('en', { delay: 5 }); const s2 = await sig(a);
  check('same words + seed grow the same garden (even after backspace detour)', s1 === s2 && s1.length > 100);
  await a.evaluate(() => { __tgx.S.seed = 43; }); await a.keyboard.press('Enter'); await a.keyboard.type('garden', { delay: 5 });
  check('different seed grows a different garden', (await sig(a)) !== s1);

  /* 3. bloom styles all render */
  for (const bl of ['rose', 'daisy', 'tulip', 'aster', 'mixed']) {
    await a.evaluate(bl => { __tgx.S.bloom = bl; __tgx.S.seed = 5; __tgx.garden.typeText('abcdef', 5); }, bl); await sleep(1500);
    const kinds = await a.evaluate(() => [...new Set(__tgx.garden.letters.flatMap(l => l.els.filter(e => e.k === 'bloom').map(e => e.kind)))]);
    check(`bloom style ${bl} yields expected kinds (${kinds})`, bl === 'mixed' ? kinds.length >= 2 : kinds.length === 1 && kinds[0] === bl);
  }

  /* 4. exports */
  await a.evaluate(() => { __tgx.S.bloom = 'mixed'; __tgx.S.seed = 7; __tgx.garden.typeText('export', 5); }); await sleep(1800);
  let [dl] = await Promise.all([a.waitForEvent('download'), a.click('#b-png')]);
  const pngPath = await dl.path(); const png = require('fs').readFileSync(pngPath);
  check('PNG export is a PNG', dl.suggestedFilename() === 'garden.png' && png.slice(0, 8).toString('hex') === '89504e470d0a1a0a' && png.length > 5000);
  [dl] = await Promise.all([a.waitForEvent('download'), a.click('#b-svg')]);
  const svg = require('fs').readFileSync(await dl.path(), 'utf8');
  check('SVG export has paths + text + bg', dl.suggestedFilename() === 'garden.svg' && svg.startsWith('<svg') && (svg.match(/<path /g) || []).length > 20 && svg.includes('<text ') && svg.includes('<rect'));
  await a.evaluate(() => { __tgx.S.transparent = true; });
  [dl] = await Promise.all([a.waitForEvent('download'), a.click('#b-svg')]);
  const svgT = require('fs').readFileSync(await dl.path(), 'utf8');
  check('transparent SVG omits background rect', !svgT.includes('<rect'));
  await a.evaluate(() => { __tgx.S.transparent = false; });

  /* 5. share link round trip */
  await a.evaluate(() => { __tgx.S.palette = 4; __tgx.S.bloom = 'tulip'; __tgx.S.seed = 99; __tgx.S.font = 'mono'; __tgx.garden.typeText('share me', 5); }); await sleep(1500);
  const sigA = await sig(a);
  await a.click('#b-share'); await sleep(300);
  const url = await a.evaluate(() => location.href);
  check('share writes a hash with state', /#t=share\+me&p=4&s=99&b=tulip&f=mono/.test(url), url);
  const b2 = await mk(); await b2.goto(url.replace('/#', '/?test#'), { waitUntil: 'load' }); await sleep(2500);
  const [sigB, st] = await Promise.all([sig(b2), b2.evaluate(() => [__tgx.garden.text(), __tgx.S.palette, __tgx.S.bloom, __tgx.S.seed, __tgx.S.font])]);
  check('share link reproduces text + settings', JSON.stringify(st) === JSON.stringify(['share me', 4, 'tulip', 99, 'mono']), JSON.stringify(st));
  check('share link reproduces the same garden', sigA === sigB);
  const evil = await mk(); await evil.goto(BASE + '/?test#t=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E&p=999&s=abc&b=__proto__&f=evil&d=9e9&w=-5&c=zzzzzz-1-2-3-4', { waitUntil: 'load' }); await sleep(2500);
  const evilSt = await evil.evaluate(() => [__tgx.S.palette, __tgx.S.bloom, __tgx.S.font, __tgx.S.density, __tgx.S.wind, document.querySelectorAll('img').length]);
  check('hostile hash is clamped/ignored', evilSt[0] <= 14 && ['mixed', 'rose', 'daisy', 'tulip', 'aster'].includes(evilSt[1]) && evilSt[2] !== 'evil' && evilSt[3] <= 1.6 && evilSt[4] >= 0 && evilSt[5] === 0, JSON.stringify(evilSt));
  await evil.context().close();

  /* 6. replay */
  await a.evaluate(() => { __tgx.garden.letters = []; __tgx.garden.rec = { ops: [], t0: 0 }; });
  await a.keyboard.type('replay', { delay: 60 }); await a.keyboard.press('Backspace'); await a.keyboard.type('y', { delay: 10 });
  const before = await a.evaluate(() => __tgx.garden.text());
  await a.click('#b-replay'); await sleep(200);
  check('replay clears then re-types', await a.evaluate(() => !!__tgx.garden.replaying));
  await sleep(4500);
  check('replay finishes with identical text', (await a.evaluate(() => [__tgx.garden.text(), !!__tgx.garden.replaying])).join() === before + ',false', before);

  /* 7. gallery */
  await a.evaluate(() => { __tgx.garden.typeText('saved one', 5); }); await sleep(1500);
  await a.click('#gear'); await a.click('#tabs [data-tab="gal"]'); await a.fill('#dbody input[type=text]', 'my garden'); await a.click('#dbody .btn:has-text("Save")'); await sleep(300);
  check('gallery lists the saved garden', (await a.locator('#dbody .card').count()) === 1);
  await a.evaluate(() => { __tgx.garden.typeText('other words', 5); }); await sleep(1500);
  await a.click('#dbody .card .btn:has-text("Open")'); await sleep(2200);
  check('gallery open restores text', (await a.evaluate(() => __tgx.garden.text())) === 'saved one');
  await a.click('#gear'); await a.click('#tabs [data-tab="gal"]'); await a.click('#dbody .card .btn:has-text("Delete")');
  check('gallery delete works', (await a.locator('#dbody .card').count()) === 0);
  await a.keyboard.press('Escape');

  /* 8. settings drawer doesn't hijack typing */
  await a.keyboard.press('Enter'); await a.keyboard.press('F2'); await sleep(300); await a.click('#tabs [data-tab="set"]');
  await a.focus('#dbody input[type=range]'); await a.keyboard.type('zzz');
  check('keys inside the drawer do not grow letters', (await a.evaluate(() => __tgx.garden.text())) === '');
  await a.keyboard.press('Escape');

  /* 9. poster frames export */
  await a.click('#modes [data-mode="poster"]'); await a.evaluate(() => { __tgx.S.preset = 'breathe'; __tgx.ui.sync(); });
  [dl] = await Promise.all([a.waitForEvent('download', { timeout: 60000 }), a.click('#p-frames')]);
  const zipBuf = require('fs').readFileSync(await dl.path());
  const eocd = zipBuf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  check('poster zip has 90 stored PNG frames', zipBuf.slice(0, 4).toString('hex') === '504b0304' && zipBuf.readUInt16LE(eocd + 10) === 90, 'count=' + zipBuf.readUInt16LE(eocd + 10));
  const py = await mk(); void py;
  check('no console errors across the session', a.errs.length === 0, a.errs.join(' | '));
  await a.context().close(); await b2.context().close(); await py.context().close();

  /* 10. live relay across two isolated contexts */
  const L = encodeURIComponent(BASE);
  const p1 = await mk(), p2 = await mk();
  await p1.goto(`${BASE}/?test&live=${L}`, { waitUntil: 'load' }); await p2.goto(`${BASE}/?test&live=${L}`, { waitUntil: 'load' });
  await sleep(2500);
  check('relay presence: both see 2 gardeners', (await p1.textContent('#count')) === '2 gardeners here' && (await p2.textContent('#count')) === '2 gardeners here', (await p1.textContent('#count')) + '/' + (await p2.textContent('#count')));
  await p1.mouse.move(400, 300); await p1.mouse.move(600, 360, { steps: 8 }); await sleep(900);
  check('peer cursor appears on the other page', (await p2.evaluate(() => __tgx.garden.peers.size)) === 1);
  await p1.mouse.dblclick(500, 200); await sleep(700);
  check('planted rose reaches the other gardener', (await p2.evaluate(() => __tgx.garden.gifts.length)) >= 1);
  await p1.evaluate(() => { __tgx.ui.shareTyping = true; }); await p2.evaluate(() => { __tgx.ui.shareTyping = true; });
  await p1.keyboard.press('Enter'); await sleep(200); await p1.keyboard.type('hello', { delay: 30 }); await sleep(800);
  check('shared typing mirrors without echo storms', (await p2.evaluate(() => __tgx.garden.text())) === 'hello' && (await p1.evaluate(() => __tgx.garden.text())) === 'hello');
  await p2.context().close(); await sleep(1200);
  check('presence drops when a gardener leaves', (await p1.textContent('#count')) === '');
  check('no console errors with relay', p1.errs.length === 0, p1.errs.join(' | '));
  await p1.context().close();

  /* 11. relay hardening */
  check('path traversal is refused', (await raw('GET', '/..%2f..%2f..%2fetc%2fpasswd')).status === 404);
  check('server source is not served', (await raw('GET', '/server.js')).status === 404);
  check('send without a connection is 404', (await raw('POST', '/send?room=garden&id=nobody', '{"ev":"p","payload":{}}')).status === 404);
  const es = http.get(`${BASE}/events?room=t&id=abc123&n=x&c=%23ff0000`); await sleep(300);
  check('oversized body rejected', (await raw('POST', '/send?room=t&id=abc123', JSON.stringify({ ev: 'p', payload: { x: 0.5, y: 0.5, pad: 'x'.repeat(5000) } }))).status === 413);
  check('unknown event rejected', (await raw('POST', '/send?room=t&id=abc123', '{"ev":"evil","payload":{}}')).status === 400);
  check('malformed json rejected', (await raw('POST', '/send?room=t&id=abc123', '{nope')).status === 400);
  check('valid event accepted', (await raw('POST', '/send?room=t&id=abc123', '{"ev":"p","payload":{"x":0.5,"y":0.5}}')).status === 204);
  let hit = 0; for (let i = 0; i < 120; i++) { const r = await raw('POST', '/send?room=t&id=abc123', '{"ev":"p","payload":{"x":0.5,"y":0.5}}'); if (r.status === 429) hit++; }
  check('rate limit kicks in', hit > 0, 'limited=' + hit);
  es.destroy();
  const { sanitize } = require('../server.js');
  check('sanitize clamps + drops junk', JSON.stringify(sanitize('p', { x: 99, y: -9 }, 'i1')) === '{"i":"i1","x":1.02,"y":-0.02}' && sanitize('t', { k: 'a', ch: 'ab' }, 'i') === null && sanitize('r', { x: 'a', y: 1 }, 'i') === null && sanitize('zzz', {}, 'i') === null);

  /* 12. phone layout + input-diff typing */
  const m = await mk({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await m.goto(BASE + '/?test', { waitUntil: 'load' }); await sleep(2500);
  check('phone: no horizontal scroll', await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await m.evaluate(() => { const i = document.querySelector('#hidden-in'); i.value = '​new'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  check('phone: soft-keyboard input diff types letters', (await m.evaluate(() => __tgx.garden.text())).endsWith('new'));
  await m.evaluate(() => { const i = document.querySelector('#hidden-in'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await m.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/phone.png' : '/tmp/tgx-phone.png' });
  check('phone: no console errors', m.errs.length === 0, m.errs.join(' | '));
  await m.context().close();

  await browser.close();
  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
