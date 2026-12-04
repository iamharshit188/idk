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
### TODO next (in order)
1. Kinetic perf (Opus report): 30 fps preview cap; cache vignette/scan/grain/gradient in CanvasBackend; governor uses frame gap; recording loop 30 fps q=1; preview canvas sized to CSS size; skip redraw under reduced motion when unchanged; suspend Beat AudioContext on stop, lazy recording destination; thumbnails lazy + `allFonts` flag.
2. Kinetic sound: new patterns (techno, dnb, boombap, garage, dembow, synthwave, halftime, ambient), voices (rim, tom, shaker, cowbell, 808 sub, reese, pad, stab, pluck, bell, riser, impact), song form per bar (intro/build/drop/fill), key+mood chords, seed variation, mix layers, per-genre bpm. Keep PATTERNS/hitsAt tests and `npm run audio` passing.
3. Kinetic layout controls in KSettings: text scale, pos x/y, tilt, case, pace, camera intensity.
4. App-wide sweep: bundle analysis, fonts, idle CPU; run simplify skill on the diff.
5. Tests + README for all of the above; commit and `git push origin HEAD:main` after each green milestone.

## Known notes
- resvg aborts the process on degenerate geometry; test templates one at a time when debugging. SVG ids must be unique (Chrome resolves duplicates to the first).
- `tests/unit/_tmp_*.test.ts` are temp helpers; delete before committing.
