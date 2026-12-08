# PLAN.md — resume guide

Project: Grapotapy (Next.js 16 / React 19 / TS). Repo `iamharshit188/idk`, app at repo root. Push straight to `main` is authorised. No PRs unless asked. Never force-push. Do not push `.github/workflows/*` (token lacks workflow scope).
Commit trailers (exact):
```
Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TRi1XgsyS22MoQVMgvZCgS
```
Style the user wants: terse, precise, no emojis, no fillers. Final report states what was and was not verified.

Verify loop: `npx tsc --noEmit` -> `npx vitest run` -> `npm run audio` -> `npx next build` -> `npm run e2e` (needs a build; port 3217). Kill stale servers with `pkill -f next-server`.
Scratch dir for temp files: `/tmp/claude-0/s/415008381083/scratchpad` (contact-sheet tools, perf scripts `kperf.mjs`, `thumb.mjs`, `shot.mjs`).

## Done and pushed (main)
- Aesthetic overhaul, walkthrough fixes, Kinetic mode with 12 AE / Watch Dogs templates, motion blur, camera, film FX, adaptive blur quality, 205 unit + 80 e2e (commit 2891449).

## Current request (user, in order)
1. Optimise everything (fans spin hard in Kinetic and on the main garden screen).
2. Kinetic: more sounds (current ones repeat), more control over how animation is laid out, repeated research. Opus agent was spawned for a read-only perf review (result arrives as a notification; apply its "do first" list).
3. Garden UI: easier for first-timers, accessible, toggle to draw/spawn flowers vs free mouse, themes and canvas more polished.
4. Sound: pause/enable music separately from typing sounds.
5. Zen: brutal motivational + patriotic (non-hateful, original) quotes, blocky pixel look that is Minecraft-like but original, more unique and full.
6. Keep this PLAN.md current; commit and push.

## Status (update as you go)
### DONE and pushed (milestone 2: garden/UI/zen/sound toggles; 206 unit + 85 e2e green)
- Garden loop perf: suspend when hidden, idle relax to 30 fps, adaptive backing scale, battery saver; backdrop-filter removed from CSS.
- Mouse modes (Visitors / Draw flowers / Off), pointer pill, Help dialog, 5-tab drawer with collapsible sections, keyboard tablist.
- Typing notes and Music toggles separate from master sound; Track chips (testid `track-<id>`).
- Zen: quote sets (calm/resolve/nation/build/mixed), pace, blocky `voxel` sky with day/night, caption.
### Milestone 3 (this commit): Kinetic perf + sound + layout
- Done: 30 fps preview cap, pause when hidden/offscreen, cached patterns/gradients, shared per-frame data, governor on JS time + frame gap + resolution step, canvas sized to display, recording 30 fps q=1 with hidden-tab guard, lazy capture node + context suspend on stop, incremental thumbnails, garden relax to 20 fps after 20 s idle.
- Done: 13 genres, new voices, phrase form, mood/key/mix/seed, per-genre tempo; layout controls (size, x, y, tilt, case, speed, camera); 214 unit + 86 e2e + audio check.
### Milestone 4: verification pass
- Measured (headless Chromium, software canvas, 1440x900, % of one core): garden idle 90 -> ~47-53; kinetic 122-137 -> 40-77 at a 30 fps cap; playing 137 -> ~54. Noise about +-10.
- Throttled 4x and 6x: all 12 templates hold 27-31 fps (governor works). 0 console errors across a 30-cycle soak.
- Leak hunt: live DOM flat (277 elements), heap flat, drawer cycles flat. Kinetic Nodes growth is Chrome's cache of the 12 SVG thumbnail image documents; it plateaus. Not an app leak.
- Fixed: desktop drawer overlapped the bottom dock (swatches now hidden while the drawer is open); mobile dock ghosted through the sheet (now hidden while open).
- Not verified: audio by ear (only level/tempo/band/structure analysis), real devices, real GPU.
### Milestone 5: second Opus review, applied
- Fixed: quality collapse after video export (recording branch now resets the frame timer); Sound.mute(false) now wakes a napping context; Beat hits already scheduled are cut on stop/restart (per-start bus), no doubled hits on shuffle or tempo drag; picture holds while the audio clock wakes; recording waits for the clock; glyph() dirty box width (adv is em); idle garden relax no longer defeated by quiet peers; off-layer stems skip the wind mapping; layer backends skip bounds maths once the box is full; governor follows the display's vsync interval and ignores single hitches; other templates' fonts load one per idle slot.
- Verified after: tsc, 214 unit, audio, 86 e2e, layers (360 renders, worst channel diff 2), 4x throttle holds 27-30 fps.
- Skipped from review: #11 cached vignette+scanline overlay (needs a Backend API), #10 PNG thumbnails, opentype-to-JSON, endStep for export, raw (latency-free) recording clock.
### Milestone 6: your own song, word editor, more styles and sounds
- Audio sync: `src/lib/audio/analyze.ts` (Ellis 2007 beat tracking, in-house: log-spectral flux onsets, autocorrelation tempo with 120 bpm prior, DP beat sequence, downbeat from low-band attack, 30 Hz loudness). `src/engine/kinetic/sync.ts` warps grid time onto the detected beats so every template hits the music's beats; loudness scales energy. Beat transport plays the decoded file on the shared clock. Export records the track. Bar start A-D shifts the downbeat; weak-pulse files fall back to a plain 120 grid and say so. Files stay on the device.
- Word editor (Canva-style): per-word `WordEdit` (move, size, turn, behaviour, ink, hide) keyed by word index, applied in `drawWord`, hit boxes recorded through the camera matrix. `WordOverlay` drags, corner-scales, top-turns, arrow/+/-/Delete keys. `probeWords` jumps to the moment each word is clearest. Handles are clamped into the frame.
- 8 new templates (Caption, Pop, Neon, Extrude, Marker, Aurora, Pulse, VHS): 20 total. 6 new genres (phonk, afrobeat, jersey, electro, reggae, trance): 19 total. 8 word behaviours, 6 inks.
- Verified: tsc, 245 unit (31 new: analysis, editor), audio 19 genres, 92 e2e (incl. upload, weak track, bad file, editor drag/scale/turn/nudge/hide/reset, persistence), layers 600 renders worst diff 2, screenshots of song panel, overlay, mobile.
- Not verified: real music files (only synthetic tracks), audio by ear, real devices and GPU, Safari decodeAudioData.
### Milestone 7: optimise and polish
- Measured, not guessed: analyser 0.9 s for a 4 minute track, word probe 7-86 ms per template, all 20 templates hold 28-31 fps at 4x CPU throttle, frozen edit mode idles at 4 percent CPU. No code change needed on the hot paths.
- UI: Kinetic panel regrouped into Look and Sound sections (open), editor opens and scrolls into view, inspector sliders paired two per row (Left/right, Up/down), sticky Save PNG / Save video bar, shorter canvas hint.
- Verified: tsc, 245 unit, 92 e2e, layers worst diff 2, desktop and mobile screenshots.
### Milestone 8: SaaS features (export, licence, lyrics, print)
- Offline WebCodecs export (`src/lib/export/encode.ts`): frame i rendered at t=i/fps, H.264 + AAC MP4 (VP9 + Opus WebM fallback, then MediaRecorder), generated beat or the listener's track rendered offline, cancellable with progress, memory budget.
- Licence: Ed25519-signed codes verified on `/api/license` (`LICENSE_PUBLIC_KEY`, optional `REVOKED_LICENSES`), `scripts/license.mjs` keygen/sign. Free exports carry a corner mark.
- Lyric sync: LRC import and tap-along, per-template `cue`, `makeLyricWarp` (speed clamped 0.25-4x, hold through gaps).
- Print: 300 dpi PNG with pHYs for A4/Letter/8x10/5x7 from the garden SVG.
- Verified: tsc, 290 unit, 93 e2e, `npm run export:check` (ffprobe). NOT verified: AAC audio in MP4 (sandbox Chromium has no AAC encoder, so MP4 was checked video-only and the WebM path with Opus), Safari/Firefox, real payment flow.
### Milestone 9: Kinetic panel rebuild + review fixes
- Panel is six tabs (Words, Style, Sound, Song, Export, More); every panel stays mounted (`hidden`), `.kpanel` is the only scroller. Lyrics and audio controls live in `kinetic/LyricsPanel.tsx` and `AudioPanel.tsx`.
- Review fixes: edit mode shows unscrambled words (`decodeF`), plain-language labels (Intensity, Grain and glow, Bars start on, Video quality), tap-tempo progress text, licence Apply waits for a code, 44px touch targets on coarse pointers, phone/landscape layouts.
- Opus bug hunt fixed: double-start export guard, LRC parsing (leading stamps, inline word stamps, offset, text cap, equal times), word/time drift for undrawable tokens, tap-along loop, stale timings on a new song, licence script/route/race, pHYs replace, too-long exports trimmed.
- Opus performance fixed: offline beat render adds one bar at a time (about 10x faster at 16 bars), export yields on time (30 ms) not frame count, idle preview at half rate with no motion blur, waveform loop stops when idle, muxers load on first export.
- Second pass on the Opus findings: files over about 100 MB stream through `BlobAssembler` (peak memory 714 MB to 266 MB measured in Node; MP4 loses fast start, so the moov box is at the end); vignette and scanlines are a cached stamp (`Backend.stamp`); VHS/ctOS/Breach ghosts scale alpha per primitive instead of compositing a layer (`Backend.mul`, 0.02-0.08% of pixels differ, VHS soft about 190 ms to 14 ms at 1080p in the sandbox); font URLs carry a content hash and are cached for a year; Edit mode switches to the Words tab in the click handler (an effect raced the test).
- Not done: motion-blur sub-frame skipping (word hit boxes are not a safe proxy for motion: backgrounds, particles and camera move too), thumbnails with fewer decimals (measured 3% smaller, reverted), the Reveal template cue (its stagger and exit overlap if stretched to the cue), the suspended audio context left after a cancel (offline contexts cannot be closed; not measured).
- Review round 3 (six Opus reviewers: Kinetic UI/UX, Kinetic engine, audio/export races, server/security, garden/poster/zen UI, accessibility). Fixed:
  - Kinetic: preview mirror during live recording (had been commented out), word edits follow their word when the text changes (`remapEdits`), compact coach and Text first on phones, 44 px targets that survive the CSS cascade, ArrowLeft wraps the tablist, Speed chips in order, tap-along ends when playback stops, lyrics draft survives the track toggle, stale timings tied to the song name, Sound tab hides drum controls while a song plays, export buttons disabled while rendering with "Rendering" vs "Recording" wording, long paste hint, Shuffle disabled while editing, last tab remembered per session.
  - Engine: decoration (rain, orbit letters) no longer takes word edits, no hit boxes past the edit limit, glitch bands always cover the frame, repeated LRC lines shift their word stamps, `makeWarp` survives odd beat lists, tied lyric times are spread, XML-illegal characters and split surrogates stripped from SVG titles, analysis ceiling matches the 10 minute upload limit.
  - Export/state: a MediaRecorder that stops by itself no longer wedges the UI, capture tracks are stopped, `VideoFrame` closed on error, a cancelled offline render resumes so it can be freed, a failing licence recheck no longer wipes a valid licence, a late apply cannot undo Clear, poster video cannot run twice.
  - Garden/a11y: Enter and Space activate focused buttons instead of clearing the garden, tapping the canvas keeps the keyboard sink focused, pinch-zoom no longer resizes the app, Ctrl+S ignored in Poster and Kinetic, Zen restores the previous look and text, drawer name and room fields show the stored values, phone header keeps the help button, Zen exit stays visible on touch, two-tone focus ring, forced-colors selected states, presence ignores our own entry whichever of hello and presence arrives first, closing a tab announces its leave to sibling tabs.
  - Server: SSE per-IP cap and backpressure, secret client id vs public id, body size limits, licence key-type check and case-insensitive revoke, CSP on the SVG route, og size clamp, safe share-code decode.
- Not done from round 3 (logged for later): roving-tabindex radiogroups, drawer focus management and `aria-modal`, shared-garden pages writing to the visitor's storage, the 120 vs 160 character limit mismatch, live region announcing the whole garden text, Enter clearing without an undo toast, `?` shortcut in Garden, per-word index passed explicitly by every template (Breach scramble, Caption, Karaoke still guess from the string), Opus pre-skip 6 ms in WebM, tempo bias of up to 1 bpm and sub-55 bpm tracks, licence id stamping into exports.
### Possible follow-ups
- Thumbnails as small PNGs instead of SVG image documents (about 4.7k fewer nodes); opentype in the browser (217 KB); memo Studio/Drawer; per-letter allocations in drawWord; caret shadowBlur sprite.
- Extract a shared governor/frame-loop used by Garden and Kinetic; apply layout as a group transform instead of inside drawWord; lazy thumbnails by visibility; unit test for Zen quotes module and voxel background in the style sweep.

## Known notes
- resvg aborts the process on degenerate geometry; test templates one at a time when debugging. SVG ids must be unique (Chrome resolves duplicates to the first).
- `tests/unit/_tmp_*.test.ts` are temp helpers; delete before committing.
