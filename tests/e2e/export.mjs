// Offline video export + licence check. Usage: npm run build && npm run export:check   (needs ffmpeg/ffprobe; skips the file checks without them)
// Starts its own server with a throwaway licence key pair so the licence flow is tested for real.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { generateKeyPairSync, sign } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const PORT = +process.env.PORT || 3218, BASE = `http://127.0.0.1:${PORT}`;
const exe = process.env.CHROMIUM_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const mint = (payload) => { const p = b64u(JSON.stringify(payload)); return p + '.' + b64u(sign(null, Buffer.from(p, 'utf8'), privateKey)); };
const good = mint({ id: 'test-order-1' }), revoked = mint({ id: 'test-revoked' });
const server = spawn('npx', ['next', 'start', '-p', String(PORT)], { env: { ...process.env, LICENSE_PUBLIC_KEY: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), REVOKED_LICENSES: 'test-revoked' }, stdio: 'ignore' });
const probe = (f, args) => spawnSync('ffprobe', ['-v', 'error', ...args, f], { encoding: 'utf8' });
const haveFf = spawnSync('ffprobe', ['-version']).status === 0 && spawnSync('ffmpeg', ['-version']).status === 0;
let fails = 0; const ok = (c, m) => { if (c) console.log('  ok   ' + m); else { fails++; console.log('  FAIL ' + m); } };
try {
  for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/api/health')).ok) break; } catch { /* wait */ } await new Promise(r => setTimeout(r, 250)); }
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: process.getuid?.() === 0 ? ['--no-sandbox'] : [] });
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, acceptDownloads: true, reducedMotion: 'reduce' }), p = await ctx.newPage(), errors = [];
  for (const m of ['click', 'fill', 'waitForSelector', 'textContent']) { const orig = p[m].bind(p); p[m] = async (sel, ...rest) => { if (typeof sel === 'string' && sel.startsWith('[data-testid')) { try { await p.evaluate(x => { const el = document.querySelector(x), pan = el && el.closest('[data-ktab]'); if (pan && pan.hidden) document.querySelector(`[data-testid=ktab-${pan.dataset.ktab}]`).click(); }, sel); } catch { /* not CSS */ } } return orig(sel, ...rest); }; } // controls live in tabs: open the tab a control is in, like a person would
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(BASE); await p.waitForSelector('[data-testid=studio][data-ready="1"]'); await p.click('[data-testid=mode-kinetic]'); await p.waitForSelector('[data-testid=kinetic-canvas][data-ready="1"]');
  await p.evaluate(() => document.querySelectorAll('details.sec').forEach(d => { d.open = true; }));
  const dir = mkdtempSync(join(tmpdir(), 'tgx-')), save = async (name, click) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), click()]); const f = join(dir, name + '-' + d.suggestedFilename()); writeFileSync(f, readFileSync(await d.path())); return f; };
  const video = async (opts, tag) => {
    await p.click(`[data-testid="shape-${opts.shape}"]`); await p.click(`[data-testid="video quality-${opts.q}"]`); await p.click(`[data-testid=length-${opts.bars}]`); await p.click(`[data-testid=beat-${opts.beat}]`); await p.fill('[data-testid=slider-tempo]', String(opts.bpm));
    return save(tag, () => p.click('[data-testid=k-video]'));
  };
  const check = async (f, o) => {
    const ext = f.split('.').pop(); ok(ext === 'mp4' || ext === 'webm', `${o.tag}: container ${ext}`); if (!haveFf) { console.log('  skip ffprobe checks (no ffmpeg)'); return; }
    const j = JSON.parse(probe(f, ['-show_streams', '-show_format', '-of', 'json']).stdout || '{}'), v = j.streams?.find(s => s.codec_type === 'video'), a = j.streams?.find(s => s.codec_type === 'audio');
    ok(!!v, `${o.tag}: has video`); ok(ext === 'mp4' ? v.codec_name === 'h264' && /^yuvj?420p$/.test(v.pix_fmt) : v.codec_name === 'vp9', `${o.tag}: codec ${v?.codec_name} ${v?.pix_fmt}`);
    ok(v.width % 2 === 0 && v.height % 2 === 0 && Math.max(v.width, v.height) === o.long, `${o.tag}: size ${v.width}x${v.height} long side ${o.long}`);
    const pk = probe(f, ['-select_streams', 'v', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0']).stdout.trim().split('\n').map(Number).sort((x, y) => x - y), exp = Math.round(o.secs * 30);
    ok(Math.abs(pk.length - exp) <= 1, `${o.tag}: ${pk.length} frames, expected ${exp}`); ok(pk.every((t, i) => i === 0 || Math.abs(t - pk[i - 1] - 1 / 30) < 0.002), `${o.tag}: even frame spacing`);
    if (o.audio) { ok(!!a, `${o.tag}: has audio (${a?.codec_name})`); const lastPts = st => Math.max(...probe(f, ['-select_streams', st, '-show_entries', 'packet=pts_time,duration_time', '-of', 'csv=p=0']).stdout.trim().split('\n').map(l => l.split(',').map(Number)).map(([t, d]) => t + (d || 0))), dv = lastPts('v'), da = lastPts('a'); ok(Math.abs(dv - da) < 0.15 && Math.abs(+j.format.duration - o.secs) < 0.15, `${o.tag}: durations video ${dv.toFixed(2)} audio ${da.toFixed(2)} container ${j.format.duration} want ${o.secs.toFixed(2)}`); ok(Math.abs(+(a.start_time || 0) - +(v.start_time || 0)) < 0.05, `${o.tag}: a/v start aligned`); }
    else ok(!a, `${o.tag}: no audio stream`);
    const dec = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'null', '-'], { encoding: 'utf8' }); ok(dec.status === 0 && !dec.stderr.trim(), `${o.tag}: decodes clean ${dec.stderr.trim().slice(0, 120)}`);
    if (o.audio) { const vol = spawnSync('ffmpeg', ['-v', 'info', '-i', f, '-af', 'volumedetect', '-vn', '-f', 'null', '-'], { encoding: 'utf8' }).stderr; const m = /max_volume: (-?[\d.]+) dB/.exec(vol); ok(!!m && +m[1] > -30, `${o.tag}: audio is audible (${m?.[1]} dB)`); }
  };
  console.log('video');
  let f = await video({ shape: '1:1', q: '720', bars: 4, beat: 'kick', bpm: 180 }, 'a'); await check(f, { tag: 'beat 1:1 720p', long: 1280, secs: 4 * 4 * 60 / 180, audio: true });
  f = await video({ shape: '16:9', q: '1080', bars: 4, beat: 'off', bpm: 180 }, 'b'); await check(f, { tag: 'silent 16:9 1080p', long: 1920, secs: 4 * 4 * 60 / 180, audio: false });
  f = await video({ shape: '9:16', q: '720', bars: 4, beat: 'kick', bpm: 120 }, 'c'); await check(f, { tag: 'beat 9:16 720p', long: 1280, secs: 4 * 4 * 60 / 120, audio: true });
  await p.evaluate(() => { window.__streamMB = 0; }); // force the streamed (large file) muxing path
  f = await video({ shape: '9:16', q: '720', bars: 4, beat: 'kick', bpm: 120 }, 'streamed'); await check(f, { tag: 'streamed 9:16 720p', long: 1280, secs: 4 * 4 * 60 / 120, audio: true });
  await p.evaluate(() => { delete window.__streamMB; });
  console.log('licence');
  const pngA = readFileSync(await (async () => { const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-testid=k-png]')]); return d.path(); })());
  await p.fill('[data-testid=k-lic-input]', 'garbage'); await p.click('[data-testid=k-lic-apply]'); await p.waitForSelector('[data-testid=k-lic-msg]'); ok(/not valid/.test(await p.textContent('[data-testid=k-lic-msg]')), 'garbage code rejected');
  await p.fill('[data-testid=k-lic-input]', revoked); await p.click('[data-testid=k-lic-apply]'); await p.waitForFunction(() => /revoked/.test(document.querySelector('[data-testid=k-lic-msg]')?.textContent || '')); ok(true, 'revoked code rejected');
  await p.fill('[data-testid=k-lic-input]', good); await p.click('[data-testid=k-lic-apply]'); await p.waitForSelector('[data-testid=k-lic-state]'); ok(/test-order-1/.test(await p.textContent('[data-testid=k-lic-state]')), 'valid code accepted');
  const pngB = readFileSync(await (async () => { const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-testid=k-png]')]); return d.path(); })());
  ok(!pngA.equals(pngB), 'licensed PNG differs from the watermarked one'); 
  await p.reload(); await p.waitForSelector('[data-testid=studio][data-ready="1"]'); await p.click('[data-testid=mode-kinetic]'); await p.waitForSelector('[data-testid=kinetic-canvas][data-ready="1"]'); await p.evaluate(() => document.querySelectorAll('details.sec').forEach(d => { d.open = true; })); await p.waitForSelector('[data-testid=k-lic-state]', { timeout: 8000 }); ok(true, 'licence survives reload');
  console.log('print');
  const c2 = await browser.newContext({ viewport: { width: 1100, height: 800 }, acceptDownloads: true, reducedMotion: 'reduce' }), q = await c2.newPage(); q.on('pageerror', e => errors.push(e.message));
  await q.goto(BASE); await q.waitForSelector('[data-testid=studio][data-ready="1"]'); await q.keyboard.type('bloom'); await q.waitForTimeout(500);
  let printN = 0; const printOnce = async paper => { await q.click('[data-testid=act-settings]'); await q.click('[data-testid=tab-share]'); await q.click(`[data-testid="paper-${paper}"]`); const [d] = await Promise.all([q.waitForEvent('download', { timeout: 60000 }), q.click('[data-testid=lib-print]')]); const f = join(dir, (printN++) + '-' + d.suggestedFilename()); writeFileSync(f, readFileSync(await d.path())); return f; };
  const dims = f => { const b = readFileSync(f); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), sig: b.subarray(1, 4).toString(), ppm: b.indexOf('pHYs') > 0 ? b.readUInt32BE(b.indexOf('pHYs') + 4) : 0 }; };
  const pa = await printOnce('a4'), da = dims(pa); ok(da.sig === 'PNG' && da.w === 2480 && da.h === 3508, `A4 print is ${da.w}x${da.h}`); ok(da.ppm === 11811, `pHYs says 300 dpi (${da.ppm} px/m)`); ok(/a4-300dpi/.test(pa), 'file name');
  const p57 = await printOnce('5x7'), d57 = dims(p57); ok(d57.w === 1500 && d57.h === 2100, `5x7 print is ${d57.w}x${d57.h}`);
  if (haveFf) { const j = JSON.parse(probe(pa, ['-show_streams', '-of', 'json']).stdout || '{}'); ok(j.streams?.[0]?.width === 2480, 'ffprobe reads the print'); const dec = spawnSync('ffmpeg', ['-v', 'error', '-i', pa, '-f', 'null', '-'], { encoding: 'utf8' }); ok(dec.status === 0 && !dec.stderr.trim(), 'print decodes clean'); spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', pa, '-vf', 'scale=620:-1', join(dir, 'print-small.png')]); }
  await q.fill('[data-testid=k-lic-input]', good); await q.click('[data-testid=k-lic-apply]'); await q.waitForSelector('[data-testid=k-lic-state]'); const pb = await printOnce('5x7'); ok(!readFileSync(p57).equals(readFileSync(pb)), 'licensed print has no mark');
  if (process.env.KEEP) { writeFileSync(join(process.env.KEEP, 'print-free.png'), readFileSync(p57)); writeFileSync(join(process.env.KEEP, 'print-licensed.png'), readFileSync(pb)); }
  ok(errors.length === 0, 'no page errors ' + errors.join(' | ')); await browser.close();
} finally { server.kill(); }
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
