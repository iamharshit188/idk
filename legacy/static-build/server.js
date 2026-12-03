#!/usr/bin/env node
// Type Garden Extended: static host + live relay. Zero dependencies, Node >= 18.
//   node server.js            -> http://localhost:8787  (app + relay on one origin)
//   PORT=9000 HOST=0.0.0.0 node server.js
//   RELAY_ONLY=1 node server.js   -> relay only (point the app at it with ?live=http://host:port)
//
// Protocol (all JSON):
//   GET  /events?room=R&id=ID&n=NAME&c=%23RRGGBB   Server-Sent Events stream. Events:
//        presence  {id:{n,c},...}   whole roster, sent on every join/leave
//        p {i,x,y,h}  cursor        r {x,y,s}  planted rose        t {i,k,ch}  typed op
//   POST /send?room=R&id=ID   body {ev:'p'|'r'|'t', payload:{...}}  relayed to everyone else in the room
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = +process.env.PORT || 8787;
const HOST = process.env.HOST || '127.0.0.1';
const ROOT = __dirname;
const RELAY_ONLY = !!process.env.RELAY_ONLY;
const MAX_ROOMS = 200, MAX_CLIENTS = 200, MAX_BODY = 2048, RATE = 80; // messages per second per client

const rooms = new Map(); // room -> Map(id -> client)
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8' };
const STATIC_OK = new Set(['index.html', 'README.md']);

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type' };
const clean = (v, max) => String(v == null ? '' : v).replace(/[^\w.\- ]/g, '').slice(0, max);
const color = v => (/^#[0-9A-Fa-f]{6}$/.test(v || '') ? v : '#FFFFFF');
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);

function roster(room) {
  const out = {};
  for (const [id, c] of room) out[id] = { n: c.n, c: c.c };
  return out;
}
function write(res, ev, data) { res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`); }
function broadcast(room, ev, data, except) {
  for (const [id, c] of room) if (id !== except) { try { write(c.res, ev, data); } catch (e) {} }
}

// only known, bounded shapes are relayed; anything else is dropped
function sanitize(ev, p, id) {
  if (!p || typeof p !== 'object') return null;
  if (ev === 'p') {
    if (p.h) return { i: id, h: 1 };
    const x = num(p.x, -0.02, 1.02), y = num(p.y, -0.02, 1.02);
    return x == null || y == null ? null : { i: id, x, y };
  }
  if (ev === 'r') {
    const x = num(p.x, 0, 1), y = num(p.y, 0, 1), s = num(p.s, 0, 1e9);
    return x == null || y == null ? null : { x, y, s: s == null ? 1 : Math.floor(s) };
  }
  if (ev === 't') {
    if (p.k === 'a' && typeof p.ch === 'string' && [...p.ch].length === 1) return { i: id, k: 'a', ch: p.ch };
    if (p.k === 'b' || p.k === 'x') return { i: id, k: p.k };
  }
  return null;
}

function handleEvents(req, res, url) {
  const roomName = clean(url.searchParams.get('room') || 'garden', 24) || 'garden';
  const id = clean(url.searchParams.get('id'), 16);
  if (!id) { res.writeHead(400, cors).end('id required'); return; }
  let room = rooms.get(roomName);
  if (!room) { if (rooms.size >= MAX_ROOMS) { res.writeHead(503, cors).end('too many rooms'); return; } room = new Map(); rooms.set(roomName, room); }
  if (room.size >= MAX_CLIENTS && !room.has(id)) { res.writeHead(503, cors).end('room full'); return; }
  res.writeHead(200, { ...cors, 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
  res.write('retry: 2000\n\n');
  const old = room.get(id); if (old) { try { old.res.end(); } catch (e) {} }
  const client = { res, n: clean(url.searchParams.get('n'), 20) || 'visitor', c: color(url.searchParams.get('c')), win: 0, cnt: 0 };
  room.set(id, client);
  broadcast(room, 'presence', roster(room));
  const hb = setInterval(() => { try { res.write(': hb\n\n'); } catch (e) {} }, 15000);
  req.on('close', () => {
    clearInterval(hb);
    if (room.get(id) === client) { room.delete(id); if (!room.size) rooms.delete(roomName); else broadcast(room, 'presence', roster(room)); }
  });
}

function handleSend(req, res, url) {
  const room = rooms.get(clean(url.searchParams.get('room') || 'garden', 24) || 'garden');
  const id = clean(url.searchParams.get('id'), 16);
  const client = room && room.get(id);
  if (!client) { res.writeHead(404, cors).end('not connected'); return; }
  const now = Date.now(); if (now - client.win > 1000) { client.win = now; client.cnt = 0; }
  if (++client.cnt > RATE) { res.writeHead(429, cors).end('slow down'); return; }
  let size = 0; const chunks = [];
  req.on('data', d => { size += d.length; if (size > MAX_BODY) { res.writeHead(413, cors).end('too large'); req.destroy(); } else chunks.push(d); });
  req.on('end', () => {
    if (res.writableEnded) return;
    let body; try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (e) { res.writeHead(400, cors).end('bad json'); return; }
    if (!body || !['p', 'r', 't'].includes(body.ev)) { res.writeHead(400, cors).end('bad event'); return; }
    const out = sanitize(body.ev, body.payload, id);
    if (out) broadcast(room, body.ev, out, id);
    res.writeHead(204, cors).end();
  });
}

function serveStatic(req, res, url) {
  if (RELAY_ONLY) { res.writeHead(404, cors).end('relay only'); return; }
  let name = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
  if (!STATIC_OK.has(name)) { res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); return; }
  const file = path.join(ROOT, name);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(buf);
  });
}

const server = http.createServer((req, res) => {
  let url; try { url = new URL(req.url, 'http://x'); } catch (e) { res.writeHead(400).end(); return; }
  if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return; }
  if (req.method === 'GET' && url.pathname === '/events') return handleEvents(req, res, url);
  if (req.method === 'POST' && url.pathname === '/send') return handleSend(req, res, url);
  if (req.method === 'GET' && url.pathname === '/live.json') { res.writeHead(200, { ...cors, 'content-type': 'application/json' }).end(JSON.stringify({ url: '' + (process.env.PUBLIC_URL || `http://${req.headers.host}`) })); return; }
  if (req.method === 'GET' && url.pathname === '/health') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, rooms: rooms.size })); return; }
  if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, url);
  res.writeHead(405, cors).end();
});

if (require.main === module) {
  server.listen(PORT, HOST, () => console.log(`Type Garden Extended on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}${RELAY_ONLY ? ' (relay only)' : ''}`));
}
module.exports = { server, sanitize };
