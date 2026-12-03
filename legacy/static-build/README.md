# Type Garden Extended

Type, and a garden grows from your letters. Space cuts the stems, backspace withers them.
An independent, extended re-implementation of [Type Garden](https://type-garden.vercel.app/) by Akshat Agarwal, built from a reverse-engineering pass (see `docs/reverse-engineering.md`).

Single static file, no build step, no dependencies.

## Run

Open `index.html` directly, or serve it with the bundled server (also gives you the live relay):

```
node server.js                       # http://127.0.0.1:8787
PORT=9000 HOST=0.0.0.0 node server.js
RELAY_ONLY=1 node server.js          # relay only; point any copy of the app at it with ?live=http://host:port
```

Requires Node 18+ for the server only.

## Use

| Input | Action |
|---|---|
| letters | grow a plant from each letter |
| space | cut the stems, start a new word |
| backspace | wither the last letter |
| enter | clear |
| click / double-click | butterfly / plant a rose for everyone |
| Ctrl+S / Ctrl+Shift+S | PNG / SVG |
| F2 | settings drawer (garden, gallery, live, keys) |

Bottom bar: palette swatches, Sound, Replay, Share (copies a link that regrows your exact garden), PNG, SVG.
Poster mode: 1080x1080 loops with 8 motion presets; export MP4/WebM or a PNG-frame ZIP.

## Live gardeners

By default gardeners in other tabs of the same browser see each other (BroadcastChannel). To share across machines, run `node server.js` somewhere reachable and open `https://your-host/` (the app auto-detects `/live.json`), or paste the relay URL in Settings > Live. Cursors, planted roses and, optionally, typing are shared.

Relay protocol: `GET /events?room&id&n&c` (SSE: `presence`, `p`, `r`, `t`), `POST /send?room&id` with `{ev, payload}`. Payloads are schema-checked and clamped, bodies capped at 2 KB, 80 msg/s per client, 200 clients per room.

## Test

```
node server.js &
npm i -D playwright      # once
node tests/e2e.js        # 45 checks: typing, determinism, exports, share, gallery, replay, relay, hardening, phone
```

## Notes and limits

* SVG export keeps the type as live `<text>` (the original ships glyph outlines in a JSON file; this build does not bundle a font to outline).
* Video export needs MediaRecorder (MP4 on Safari/Chromium builds that support it, WebM elsewhere).
* Gardens and settings live in `localStorage` only.
