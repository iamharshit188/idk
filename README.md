# Grapotapy

By [Harshit Tiwari](https://github.com/iamharshit188) × Claude.

Type, and a garden grows from your letters. Space cuts the stems, backspace withers them.

An independent, extended re-implementation of [Type Garden](https://type-garden.vercel.app/) by Akshat Agarwal, rebuilt as a Next.js 16 / React 19 / TypeScript app. Written from observed behaviour; no source, font file or credential from the original is used (see `type-garden-extended/docs/reverse-engineering.md`).

## Repo layout

The Next.js app is the repo root. `legacy/static-build/` is the earlier single-file static build (own README, no build step).

## Deploy on Vercel

Zero-config Next.js. Import the repo in Vercel and deploy; `vercel.json` sets the rest.

- `NEXT_PUBLIC_LIVE=0` (set in `vercel.json`): the live-gardener relay keeps state in one server process, which serverless cannot share between requests. With it off, the Live tab still works across tabs of one browser (BroadcastChannel). Everything else works.
- `/api/og` and `/api/garden` run on Node with the native `@resvg/resvg-js` binary and the bundled fonts, both included in the function bundle via `next.config.mjs`.
- Optional `NEXT_PUBLIC_SITE_URL` fixes the canonical URL for share cards; otherwise Vercel's production or preview host is used.
- `TRUST_PROXY_HOPS` (default 1): how many proxies sit in front of a self-hosted server; the per-IP stream cap reads the client address that many entries from the right of `X-Forwarded-For` (0 ignores the header). Vercel's own headers are used on Vercel.
- Real cross-device live rooms need a shared store (Upstash Redis, Pusher, Ably) behind `src/lib/live/relay.ts`. It works as-is on a long-running host (`npm start`, Docker, Fly, Railway).

## Run

```
npm install
npm run dev            # http://localhost:3000
npm run build && npm start
```

Node 22. Set `NEXT_PUBLIC_SITE_URL` in production so Open Graph URLs are absolute, and `NEXT_PUBLIC_LIVE=0` to turn the live relay off (already set in `vercel.json`).

## What it does

| Area | Details |
|---|---|
| Plants | Seeded procedural vines, leaves and blooms per letter. Same text + seed = same garden, regardless of backspace history |
| Blooms | Mixed, rose, daisy, tulip, aster, cherry, lily, lotus, sunflower, dandelion (chosen at render time, so switching is instant) |
| Themes | 43 one-tap looks in 8 categories: Flowers (14), Art (9: woodblock, cyanotype, risograph, paper cut-out, art nouveau, sumi ink, dark academia, pastel hotel, botanical plate), Forest, Winter, Ocean, Cosmos, Sweet, Retro. Each sets bloom, palette, stems, leaves, font, lettering, background, finish, weather, visitors, instrument, scale, ambience and music; thumbnails are rendered live |
| Styles | 33 blooms in 6 groups plus 7 mixes, bloom and leaf size, 4 stems, 6 leaves, 12 fonts (Playfair, Cormorant, Fraunces, DM Serif, Cinzel, Pacifico, Caveat, Typewriter, DM Mono, Inter, Syne, Anton), 7 lettering styles, 17 backgrounds (hills, moonlit, wash, mist, halftone, linen, blueprint and more), 5 finishes (flat, ink line, watercolour, paper cut, line art), 71 muted palettes + custom + random |
| Sound | Synthesised, no audio files: 9 instruments (felt piano, soft mallet, harp, glass bells, music box, kalimba, glass harmonica, warm pad, water drops), 8 generative scores in the calm, sparse spirit of Minecraft-era ambient piano, all original: Overworld (slow rolled chords, long melody notes), Meadow (soft arpeggios), Cavern (low notes, distant bell), Aurora (airy runs through a tape echo), plus Drift, Dusk, Hush, Tide; piano over a slow pad in a hall reverb, typed letters snap to the current chord so typing always sounds in tune, 6 scales, 6 ambience beds, soft event sounds, volume |
| Life | Wind, hand-drawn boil, lean toward the pointer, 9 weather types, butterflies / bees / ladybugs / fish that perch on blooms, double-click or double-tap plants a rose |
| Modes | Garden, Poster (10 motion presets, 4 aspect ratios, MP4/WebM and PNG-frame ZIP), Kinetic, Zen (types its own quotes: Calm, Resolve, Nation, Build or Mixed sets, pace control, blocky day/night sky) |
| Kinetic | 20 After Effects / Watch Dogs style templates. Hack: ctOS (profile scan HUD), Breach (glitch tears), Rain (decrypting code rain), Network (node graph), VHS. Motion: Slam, Reveal, Fly-through (extruded 3D), Liquid, Swiss, Cinematic, Karaoke, Orbit, Caption, Pop, Neon, Extrude, Marker, Aurora, Pulse. Your own song: drop an audio file and the words land on its detected beats and loudness (in-house beat tracker, stays on device). Word editor: drag, resize, turn, re-ink, set a behaviour (pulse, bounce, shake, float, wave, spin, jitter, glitch) or hide any word, on the canvas. Real temporal motion blur (Off/Soft/Heavy), handheld camera with beat punches, film FX (grain, scanlines, vignette), 12 palettes, 4 aspect ratios (9:16, 1:1, 4:5, 16:9), 5 synthesised drum patterns (kick, lofi, house, trap, broken), tempo + tap, 4/8/16 bar loops, PNG and WebM export (with the beat as audio, cancellable, progress shown), reduced-motion aware, skips glyphs a typeface lacks |
| Sharing | `/g/<code>` regrows the exact garden with an OG image; `/api/garden` (SVG) and `/api/og` (PNG) render server-side; Share tab gives link, SVG, PNG and HTML embed |
| Library | Gallery (this browser), replay of your typing, Ctrl+Z after clear, autosave |
| Live | Server-sent-events relay: cursors, planted roses, optional shared typing, rooms |
| Export | PNG (2x), outlined SVG (no live text), transparent option, poster video / frames. Kinetic video renders offline frame by frame (no drops on slow machines): 720p or 1080p H.264 + AAC MP4, falling back to VP9 + Opus WebM, then to live recording. Print-ready PNG at 300 dpi (A4, US Letter, 8 x 10, 5 x 7) with the dpi stored in the file |
| Lyrics | Paste LRC (line or word stamps) or plain words and tap along to your uploaded song: each word lands on the moment it is sung; every template declares how many beats a word stays (`cue`) |
| Licence | Free exports of Kinetic video/PNG and prints carry a small "Made with Grapotapy" mark; a signed licence code removes it (see `docs/LICENSING.md`) |
| Quality | Reduced-motion respected, labelled controls, inert closed drawer, phone layout with soft-keyboard input and visual-viewport tracking |

Mouse modes (pill on the canvas): Visitors (click spawns a butterfly, double-click plants a rose), Draw flowers (drag paints), Off (mouse is inert). Sound tab: master switch, typing notes and music toggle independently. Help (`?` in the header) explains the basics.
Kinetic sound: 19 beat genres (techno, drum and bass, boom bap, garage, dembow, synthwave, half-time, ambient, phonk, afrobeat, jersey, electro, reggae, trance and more), a four-bar song form (crash, build, fill, riser), mood and key, drums / groove / full band, seed variation. Layout: text size, position, tilt, case, speed, camera strength.
Keys: letters, space, backspace, enter (clear), Ctrl+Z / Shift+Ctrl+Z (undo / redo, also in Kinetic), Ctrl+S (PNG), Ctrl+Shift+S (SVG), F2 (settings), `?` (help, on an empty garden), Esc (close / leave zen).

## HTTP API

```
GET /api/garden?code=v2.xxx            SVG (w,h 200..2400)
GET /api/garden?t=hello&bloom=cherry&palette=3&font=script&bg=stars
GET /api/og?code=v2.xxx                PNG, 1200x630 by default
GET /api/events?room&id&n&c            SSE: presence, p, r, t
POST /api/send?room&id  {ev,payload}   relay one event (2 KB cap, 80 msg/s per client)
GET /api/health
```

All inputs are validated and clamped; unknown values fall back to defaults.

## Architecture

```
src/
  app/                routes only: / , /g/[code], /api/* , manifest, icons, global CSS
  components/
    studio/           Studio (page shell), Drawer (settings sheet), ThemePicker, PosterView, KineticView
    ui/               controls (chips, sliders, toggles), icons
  engine/             DOM-free, runs in browser and server
    core/             rng, geometry, shared types, font outlines, text layout
    config/           settings + validation, palettes, themes, share-code codec
    draw/             drawing backends (canvas, SVG), renderer, blooms, fauna and weather
    garden/           plants, scene, poster loops, SVG export
  lib/
    app/              GardenApp controller, URL param parsing
    audio/            WebAudio synth (sound) and pure music helpers
    live/             live-gardeners client and in-memory relay
    platform/         font loading, local storage, zip
public/               icons, bundled OFL fonts
scripts/              icon and font helper scripts
tests/                unit (vitest), e2e (Playwright), stubs
docs/                 reverse-engineering notes, CI workflow template
legacy/static-build/  the earlier single-file static version
```

One renderer draws everything: the same code paints the canvas, the SVG exports and the server-rendered PNG/SVG.

## Test

```
npm run typecheck
npm test               # 290 unit tests: determinism, codec/sanitize hostile input, every style x font x finish x background, theme catalog, score planner, layout, relay, zip
npm run audio          # offline render of every instrument and score: fails on NaN, clipping, silence
npm run layers         # backend parity: canvas vs SVG layers
npm run build && npm run e2e   # 93 browser checks on a production server (Playwright)
npm run export:check   # real MP4/WebM downloads probed with ffprobe/ffmpeg (size, codec, frame count, timing, audio), licence flow, print PNG size and dpi
```

CI: copy `docs/ci.github-actions.yml` to `.github/workflows/` (needs a token with `workflow` scope to push).

`SHOTS=/some/dir npx vitest run` also writes PNG contact sheets of every style for visual review. If Playwright cannot find its browser, set `CHROMIUM_PATH`.

## Limits

* The relay keeps rooms in process memory: it works on a single Node server (`npm start`, Docker, a VM). On serverless hosts (Vercel) streams are cut and instances do not share state, so peers will not see each other; same-browser tabs still sync through BroadcastChannel. Set `NEXT_PUBLIC_LIVE=0` there.
* Kinetic video export needs WebCodecs (Chrome, Edge, Safari 16.4+, Firefox 130+) for the offline path and `MediaRecorder` for the live fallback; PNG works everywhere. Long exports are refused when they would not fit in memory (60 s on 4 GB devices, 180 s otherwise).
* The licence mark is applied in the browser, so a determined user can bypass it. It deters casual use and sells convenience, it is not DRM.
* Gallery, settings and the current garden live in `localStorage` only.

## Mobile

Bottom-sheet settings with drag-to-dismiss, icon dock, keyboard-aware layout (visual viewport), a Type button on touch devices, and the garden shifts above the sheet while you choose.
