# Suggestions

Status: `open`, `fixed`, `later`. "Confirmed" means reproduced; "code" means found by reading only.

## 1. Bugs, data loss, accessibility

### Must fix
| # | Issue | Where | Basis | Status |
|---|---|---|---|---|
| B1 | Gardens of 121-160 characters are cut to 120 on reload, undo, gallery and share | `garden/scene.ts`, `config/codec.ts`, `platform/storage.ts`, `app/garden-app.ts` | confirmed | fixed |
| B2 | Replay wipes the garden and overwrites the autosave | `garden-app.ts` `replay` | confirmed | fixed |
| B3 | A shared `/g/` page overwrites the visitor's own saved garden | `Studio.tsx` | confirmed | fixed |
| B4 | Opening a gallery item discards the current garden; Ctrl+Z cannot restore it | `Studio.tsx` `openItem` | confirmed | fixed |
| B5 | Toggling sound in Zen saves the Zen look and loses the sound choice | `Studio.tsx` | confirmed | fixed |
| B6 | A Kinetic word edit is deleted as soon as that word's spelling changes | `engine/kinetic/remap.ts` | confirmed | fixed |
| B7 | No undo or redo in Kinetic; Garden undo only restores after Enter | `KineticView.tsx`, `garden-app.ts` | confirmed | fixed |
| B8 | Zen and Replay typing is broadcast to the live room; a peer's clear cannot be undone | `garden-app.ts` | code | fixed |
| B9 | Settings drawer: no focus management or focus trap; radio groups ignore arrow keys (123 tab stops on Style) | `Drawer.tsx`, `ui/controls.tsx` | confirmed | fixed |
| B10 | Mac Delete key (Backspace) does not hide a word | `kinetic/WordOverlay.tsx` | confirmed | fixed |
| B11 | `?` types in Garden instead of opening help; Enter clears with no undo hint; screen reader hears the whole garden on every key | `Studio.tsx` | confirmed | fixed |

### Nice to have
| # | Issue | Status |
|---|---|---|
| N1 | Leaving Kinetic drops the uploaded song and cancels a running export | fixed |
| N2 | Garden PNG, SVG and print leave out planted and drawn flowers | fixed |
| N3 | Every garden keystroke re-renders Studio and Drawer | fixed for Drawer and Kinetic (memoised); Studio still re-renders |
| N4 | Opening Themes parses all 12 fonts at once | fixed |
| N5 | Song waveform redraws while its tab is hidden | fixed |
| N6 | Free Kinetic PNG can have an empty mark if the mono font has not loaded | fixed |
| N7 | Duplicate words can share one edit; edits drift when a word cannot be drawn | open |
| N8 | Gallery save fails silently on a full quota; delete has no undo | fixed |
| N9 | Kinetic character counter and limit count differently | fixed |
| N10 | Relay per-IP limit trusts a client-sent `x-forwarded-for` | fixed |
| N11 | Initial JavaScript about 258 KB gzipped (opentype.js included) | fixed: about 205 KB before hydration, opentype.js loads with the first font |
| N12 | Editor gaps: tracking, leading, alignment, number entry, multi-select, copy style | open |

## 2. Design, themes and content

Implemented; browser tests not yet run. Implemented; browser tests not yet run. Screenshots from the audit are in a session scratch folder and are not kept in the repo.

### Findings
| # | Issue | Fix | Status |
|---|---|---|---|
| S1 | Interface colours follow the artwork palette, so the app changes identity on every theme | Fixed interface colours; palette only in the canvas and swatches | fixed |
| S2 | Zen cycles garish palettes | Use curated dark palettes | fixed |
| S3 | Zen landscape: caption and pills cover the lettering | Caption for screen readers only; one control row | fixed |
| S4 | Toolbar lights the wrong button; "Sound" and "Share" each mean two things | One button per drawer tab; separate mute; "Save" tab | fixed |
| S5 | Desktop drawer crops the garden and covers Help | Drawer is a column below the top bar; garden refits | fixed |
| S6 | Kinetic first opens on scrambled characters | Default template `lines` | fixed |
| S7 | Phone Poster: Style button covers Help | Move into the top bar | fixed |
| S8 | Help lists `?` but Garden types it (same as B11); Help backdrop too faint | Opaque dialog, darker scrim | fixed |
| S9 | Word-edit hint breaks into one word per line | Width fix, shorter copy, fades | fixed |
| S10 | Landscape phone: about 80 px of Kinetic controls usable | Actions over the stage, compact export | fixed |
| S11 | Phone: template picker below the fold | Templates first; drop group filter | fixed |
| S12 | Kinetic desktop: dead space, no primary action, no timeline, cropped thumbnails | Three columns, transport, word timeline, 9:16 thumbnails | fixed |
| S13 | Swatch strip shows the loudest palettes | Remove it; colour lives in the drawer | fixed |
| S14 | Share tab mixes export, print, licence and links | Split into Save and Share | fixed |
| S15 | All-caps labels, pills everywhere, numbered tips | Sentence case, radius by hierarchy, one plain line | fixed |
| S16 | Credit footer on every drawer tab | Move into Help | fixed |
| S17 | 71 unsorted swatches | 24 in "Dark ground" and "Light ground" | fixed |
| S18 | Style tab about 15 rows; 33 bloom chips | Bloom thumbnails; Advanced section | fixed |
| S19 | Blueprint draws a stray ellipse; Hills turns muddy on light palettes | Fix both backgrounds | fixed |
| S20 | Poster has four equal buttons | One primary "Save video" | fixed |

### Direction: "Herbarium"
A quiet, fixed, green-black frame around the artwork.

- **Colours:** Loam `#1B201D` (page), Sheath `#242A26` (panels), Node `#2F3631` (inputs), Vein `#414A44` (borders), Lichen `#E6EADF` (text), Sage `#9BA79E` (labels), Pollen `#EBC651` (only accent), Signal `#F2545B` (recording, delete).
- **Type:** Instrument Sans for the interface, Fraunces for wordmark, empty hint and dialog titles. No monospace.
- **Spacing:** 4, 8, 12, 16, 24, 32. **Radius:** 6 controls, 10 cards, 16 panels, full only for mode switch and round buttons.
- **Motion:** only in response to a user action. Sentence case; buttons start with verbs.

### Simplification
Nothing is deleted: cut items are hidden from pickers, so saved settings and share links keep working. Palettes are stored by index, so the list is never reordered.

| Set | Now | Shown |
|---|---|---|
| Themes | 43 in 8 groups | 21 in Bloom, Print, Night, Seasons |
| Palettes | 71 | 24 |
| Lettering | 7 | 5 |
| Backgrounds | 18 | 10 |
| Fonts | 12 | 8 |
| Weather | 9 | 6 |
| Kinetic templates | 20 | 14 in Title, Glow, Signal |
| Kinetic palettes | 12 | 8 |

Kinetic keeps `karaoke` and `marker` (the audit rated both good).

### Already good, keep
Garden renderer, Print themes, theme cards with live thumbnails, the on-canvas word editor, sticky export bar, phone bottom sheet, plain copy, existing accessibility basics.

### Not checked
Real devices, Safari, Firefox, real GPU, audio by ear, a real song file.

## 3. Performance on low-end devices

Requested by the owner. Measured on a production build in headless Chromium with 4x and 6x CPU throttle, with the GPU on and off. Real low-end devices, Safari and Firefox were not tested.

| Measure (4x throttle unless said) | Before | After |
|---|---|---|
| Input delay opening Themes | 224 ms | 40 ms |
| Garden typing, main thread busy, 6x | 78% | 64% |
| Zen, main thread busy | 26% | 19% |
| JavaScript before hydration, gzipped | 256 KB | about 205 KB |
| Low tier (`?tier=low`), garden typing | 52% at 60 fps | 27% at 30 fps |

Status: fixed: word probe without SVG and in idle time, bloom thumbnails in idle time, Drawer and Kinetic memoised, opentype.js loaded on demand, still backgrounds cached, frame governor and device tier with lower resolution and a 30 fps cap on slow devices. Exports are unchanged.

Status: open (from the first pass), now addressed below except where said.

### Low-phone pass (second round)
Emulation only, not a real phone: production build, headless Chromium, 6x CPU throttle, GPU off (`--disable-gpu --disable-gpu-compositing --disable-accelerated-2d-canvas`), 360x780 at dpr 2, touch and mobile, `hardwareConcurrency` 2 and `deviceMemory` 2 injected, no `?tier` override. Automatic tier detection works: the page picks the low tier, starts at CSS pixels and turns the battery saver on. Before and after were measured back to back against two servers (old and new build). One run per scenario unless said; frame rates move by about 1-2 fps and busy by about 5 points between runs.

| Low phone, 6x, GPU off | Before | After |
|---|---|---|
| Default garden, idle: drawn fps, main thread busy | 30 fps, 80-87% | 20 fps, 51-56% |
| Default garden, typing: fps, worst input delay | 26 fps, 48 ms | 27 fps, 48 ms |
| Meadow, typing: fps, worst input delay | 16 fps, 84 ms | 23 fps, 55 ms |
| Tropical hibiscus, typing | 13 fps, 92 ms | 23 fps, 57 ms |
| Cherry blossom, typing | 13 fps, 88 ms | 17 fps, 74 ms |
| Lotus pond, typing | 13 fps, 91 ms | 19 fps, 68 ms |
| Winter night, typing | 26 fps, 48 ms | 27 fps, 47 ms |
| Themed gardens just after typing (meadow, hibiscus, cherry, lotus) | 10-11 fps | 14-18 fps |
| Zen: fps, busy, canvas | 23 fps, 100%, 516x888 | 28 fps, 89%, 344x592 |
| Themes drawer open: first thumbnail, garden busy behind it | 275 ms, 84% | 127 ms, 51% |
| Cold load on Slow 4G (1.6 Mbps, 150 ms): time to typable, 3 runs each | 2567, 3073, 3079 ms | 2550, 2552, 2557 ms |
| Cold load: FCP, LCP | about 620, 2540 ms | about 620, 2510 ms |
| Cold load: bytes, JS, fonts | 358 KB, 264 KB JS, 4 fonts 80 KB | same |
| 60 s typing soak: heap after GC, DOM nodes | 4.8 to 7.7 MB, 263 to 265 | 4.8 to 7.6 MB, 263 to 265 |
| Kinetic idle, playing (lines, slam, neon, aurora, breach), typing | 15 fps idle, 30 fps playing, busy 24-46% | same frame rates; the preview governor now picks a larger canvas (275x488 instead of 206x366), busy 26-58% |
| Kinetic 4-bar video export on the low profile | finished in 88 s, JS heap peak 16 MB | finished in 91 s, 16 MB |

412x915 at dpr 2.6, same throttle: hibiscus typing 12 to 20 fps, meadow 14 to 19, lotus 12 to 16, default idle busy 93% to 65%. Mid phone (4x, 4 cores, 4 GB, GPU flag on; not capped, so only the general fix applies): hibiscus typing 21 to 29 fps, meadow 25 to 28, cherry 21 to 24, lotus 20 to 26.

What was slow: with the GPU off about 60% of a themed frame is canvas raster in Commit and 40% script; a third of the script was building temporary arrays in `trace`. Fern leaves (15 leaflet fills each, doubled by the paper-cut finish) were about half of a hibiscus frame; the wash finish's outline stroke about a third of a meadow frame. The CSS has no backdrop-filter, large shadows or filters; layout and style cost under 5 ms per 6 s window. Listeners are fine.

Changed:
- `trace` draws the smoothed path without temporary arrays (identical commands, unit-tested against the old form). All tiers, Kinetic included.
- Lite drawing for the live garden while capped (battery saver, which a low-tier device starts with, or measured slow): leaves skip the art finish, ferns draw 4 leaflet pairs instead of 7, the wash finish drops its faint outline. Exports, prints, SVG, thumbnails and share links never use it.
- Quiet and capped: the garden draws the idle sway at 20 fps, 15 fps after 20 s, instead of 30. Any input returns to 30 at once.
- While capped, the resolution governor steps back down when frames run 1.2x late (was 1.4x), so a resolution raised in a cheap moment (Zen starts empty) comes back to CSS pixels; below CSS pixels still needs 1.4x.
- opentype.js starts downloading while the page script runs instead of after hydration.
- Battery saver hint says what it does.

Status: open:
- Themed gardens with the GPU off are still 14-23 fps on the low profile and keep the main thread busy while typing; the rest is raster of many anti-aliased paths. Further gains need fewer shapes (sprite caching would change pixels) or a GPU.
- Time to typable on Slow 4G is bound by about 264 KB of JS; opentype.js in the browser (about 50 KB) could go if glyph outlines were shipped as JSON.
- On the larger phone profile Zen climbs back to full resolution (792x1454) because its frames stay on time; it holds 29 fps at 89% busy.
- The live background cache is still not covered by `npm run layers` (it checks Kinetic only).
- Not verified: real phones, Safari, Firefox, real GPUs, thermal throttling, battery drain.

