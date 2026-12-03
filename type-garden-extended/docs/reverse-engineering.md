# Reverse-engineering notes: Type Garden

Target: https://type-garden.vercel.app/ (a project by Akshat Agarwal).
Method: `rea-agents` 7.0.0 (`capture-browser-scenario`, Playwright/Chromium) for runtime evidence, plus static decoding of the shipped bundle.
This build is an independent re-implementation. No source, font file or credential from the original is reused.

## How the evidence was gathered

1. `npm i rea-agents`, `rea setup --yes --client claude_code` (MCP registration + skill installed).
2. `rea capture-browser-scenario` against the live page: load, 3 s settle, type `h e l l o`, Space, wait, Backspace. Events captured: console, page errors, network (with response bodies), workers. Chromium needed `REA_BROWSER_NO_SANDBOX=true` because the container runs as root.
3. Static decode of the page: the HTML is a "bundler" shell with four inline blocks (`__bundler/manifest`, `ext_resources`, `page_order`, `template`). The manifest is base64 (+gzip) assets: a generic `dc-runtime` (React template engine), React 18.3.1 + ReactDOM UMD (from unpkg), 8 woff2 fonts (DM Mono, Playfair Display) and one OTF display face. The app itself is one `Component` class in the template (about 1100 lines) with `props`: `boil`, `recoil`, `density`, `showHint`.
4. Playwright (own scripts) for screenshots of both modes and a DOM dump of the poster panel.

## Runtime network surface (from REA evidence)

| Request | Purpose |
|---|---|
| `unpkg.com/react@18.3.1`, `react-dom@18.3.1` | UI runtime |
| `/vendor-supabase.js` + Supabase realtime websocket | presence + cursor + rose broadcast (channel `garden`) |
| `/glyphs.json` | glyph outlines so SVG export is real shapes, not live text |
| `/source.txt` | the "Copy code" button |
| `/_vercel/insights/script.js` | analytics |

## Behaviour model

**Input.** Hidden 1 px input holding a zero-width sentinel; `keydown` for desktop, input-diff for soft keyboards (IME composition aware). Space cuts the word (the last letter gets an "end" burst and its tendril recoils), Backspace withers the last letter and regrows the previous letter's tendril, Enter clears. Ctrl/Cmd+S is PNG, plus Shift is SVG.

**Layout.** Single line sized `min(0.28 H, 0.8 W / textWidth)`; when that falls below 0.1 H on multi-word text it word-wraps with a 22-step binary search for the largest size that fits (line height 2.1, max 82 % of H). Text is Playfair/GT-style bold, measured at 100 px and cached per glyph; space is 1.4x.

**Plant per letter** (seeded RNG): 1-2 upward vines (first letter of a word always ends in a rose), optional downward vine, a "bridge" bezier to the previous letter, a curl on the first letter, a tendril at the word end. Each stem has a growth duration `max(320, len*620) ms`, a 1-3 cut "weave" that alternates the stem between behind-the-type and in-front-of-the-type layers (the interlaced look), optional thorns, leaves spawned along it and a tip (rose / fan of leaves / leaf / curl). Roses sitting over the letter body mostly go behind it for legibility.

**Animation.** Eased growth `1-(1-t)^3`; petals/leaves open with a damped spring `1-e^(-kt)cos(wt)` staggered 85 ms per petal; "boil" jitter re-rolled every 120 ms; a damped sway kick after each letter is born; letters and stems lean toward the pointer (smoothstep falloff, reach `max(260, 3.2 S)`); roses turn their faces toward it; the caret blinks at 530 ms and holds solid for 500 ms after a key.

**Butterflies.** A click spawns one from the nearer edge; it flies to the closest free rose (perch list rebuilt every frame), sits, flutters in bursts, and leaves. Max 6.

**Live gardeners.** Supabase realtime channel `garden`: presence (`{n: flower name, c: tint}`) + broadcast events `p` (cursor `{i,x,y}` normalised to 0..1, or `{i,h:1}` for hidden) and `r` (planted rose `{x,y,s}`). Send rate scales with room size (about 40 msg/s room-wide), peers fade after 8 s idle and drop after 45 s. A `?tglocal` BroadcastChannel fallback exists for tests.

**Poster mode.** 1080x1080 canvas, seeded garden for up to 40 characters, fitted to a 6 % margin, 7 loop presets (Breathe 3 s, Grow and wither 6 s, Typed 5 s, Gust 4 s, Reach 6 s, Scatter 6 s, Visitor 7 s) implemented as per-preset birth/death schedules plus warp/rotate hooks into the same renderer. Export: MediaRecorder MP4/WebM at 30 fps, or a hand-rolled stored-ZIP of numbered PNG frames.

**Palettes.** 10 presets, each: background, flower, stem/leaf, flower line, type colour.

## What this build adds

| Area | Addition |
|---|---|
| Blooms | Daisy, tulip, aster alongside the rose; per-bloom style picker or mixed |
| Type | 5 letterform families (serif, sans, mono, script, heavy) |
| Palettes | 14 presets + a custom 5-colour palette with colour pickers |
| Determinism | Growth seeded by (seed, word, position, character): same words + seed always grow the same garden, regardless of backspace history |
| Motion | Wind sway, growth speed, stem weight, density, falling petals, hand-drawn boil toggle |
| Sound | Pentatonic note per key (WebAudio, off by default) |
| Replay | Records your typing and replays it with timing; can record the replay to video |
| Share | URL-hash share links (text, palette, seed, bloom, font, density, wind, custom colours) with strict validation |
| Gallery | Save/open/delete gardens with thumbnails (localStorage) |
| Export | Transparent PNG/SVG option, still PNG from poster, plus the original's video/frame exports |
| Poster | 8th preset "Ripple" (bloom spreads outward) |
| Live | Own backend: zero-dependency `server.js` (SSE + POST relay with presence, schema-checked relay, size/rate limits, path-traversal-safe static host) in place of the original's hosted Supabase project; optional shared typing between gardeners |
| Mobile | Same soft-keyboard input diff, visual-viewport tracking, wrapping palette row |

## Deliberately not copied

* The original's Supabase URL and publishable key are present in its shipped JS. They belong to the author's project, so this build neither connects to it nor reuses the key. Live mode uses a relay you run yourself.
* The display font file (GT Ultra) is not redistributed; the stack falls back to Playfair Display (Google Fonts) then Georgia.
* The code is written fresh from the observed behaviour above.
