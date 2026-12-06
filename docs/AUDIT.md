# Visual and performance audit

Scope: every bloom (32), stem (4), leaf (6), lettering (7), background (18), palette (71, 12 sampled sheets), theme (43), Poster motion (10) and shape (4), Kinetic template (20, 3 frames each at 9:16 plus 16:9), Kinetic palette (12) and shape (4), Zen, Help, every drawer tab. Viewports: 320x568, 390x780, 768x1024, 780x360 (landscape), 1280x800, 1920x1080. Method: SVG contact sheets (`SHOTS=<dir> npx vitest run tests/unit/shots.test.ts`), live Playwright screenshots, automated checks (console and page errors, failed requests, horizontal scroll, off-screen and under-24px targets, blank-frame detection, word-vs-frame overflow for every template, aspect and two text lengths).

## Found and fixed
| # | Where | Issue | Fix |
|---|---|---|---|
| 1 | Kinetic Caption | The coloured pill around the active word overflowed the frame edge when the row filled the width (9:16) | Row width budget 0.9 to 0.76 of the frame |
| 2 | Kinetic Neon | Tall script glyphs ("it", "loud") crossed the sign tube; the echo line fell outside the sign | Smaller glyph budget, sign centred on the word, echo pulled in |
| 3 | Zen, phones | The pointer pill (Visitors / Draw / Off) sat on top of the Slow / Steady / Fast pill | On phones it moves under the header |
| 4 | Zen, phones | "Exit zen" wrapped to two lines | Label is "Exit" on phones (accessible name unchanged) |
| 5 | 320 px width | The help button was pushed off-screen; Poster "Style" overlapped the mode tabs; Zen exit 3 px off-screen | Compact header at 340 px and below |
| 6 | 721 to 960 px (landscape phones, small tablets) | The bottom dock overflowed: Share, PNG, SVG were cut off | Swatch strip width now leaves room for the dock |
| 7 | Zen, 360 px and below | Quote set pills wrapped, "Mixed" fell on a second row | One row, tighter padding |
| 8 | Credit link in the drawer | 17 px tall tap target | 24 px minimum |
| 9 | Help button | 22 px wide when squeezed | Never shrinks below 34 px |

## Checked, no defect
- All 32 blooms, stems, leaves, lettering styles, 18 backgrounds, 43 themes: render cleanly, no clipped or empty output.
- 20 Kinetic templates x 3 frames x 2 aspects: no blank frames; the overflow scan shows only intentional motion (Swiss slide-in, Orbit ring text, Breach glitch tears, Marker scribbles).
- Poster: all 10 motions and 4 shapes render, no console errors.
- Live app: 20 templates, 12 palettes, 4 shapes cycled with 0 console or page errors, 0 failed requests on desktop and mobile.
- Performance: analyser 0.9 s for 4 minutes of audio; word probe 7 to 86 ms per template; all 20 templates hold 28 to 31 fps at 4x CPU throttle; edit mode idles at about 4 percent CPU.

## Known, not changed
- The app is dark-only (no light colour scheme).
- Contact-sheet frames are SVG renders; the canvas path is held to them by `npm run layers` (worst channel difference 2).
- Left as is by design: the Swatch strip scrolls horizontally on phones; visually hidden file and toggle inputs are 1 px.
- Not verified: real devices, real GPU, audio by ear, Safari.
