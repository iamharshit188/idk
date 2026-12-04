# UX walkthrough log

Scripted like a person: iPhone 13 (touch) and 1440x900 desktop, production build. Load, type "hello world" with human key timing, open Themes, apply Art themes, visit Style and Sound, enable sound with a score, switch Poster and Zen. Console clean on both.

## Measured
- Ready in about 0.3 s; first theme thumbnail in about 0.5 s; no horizontal scroll; no console errors or warnings.

## Major (fixed)
- Settings drawer hid the garden, so a theme could not be judged while choosing it. The stage now moves and scales clear of the drawer (right side on desktop, above the sheet on phone).
- First impression was the saturated red-on-black, blue-vine look. Default is now the muted "Velvet" palette.
- Tapping the dimmed area over the top bar closed the drawer and also fired the button underneath (ghost click, switched to Poster). The scrim now closes on click.

## Minor (fixed)
- Theme category row clipped "Ocean" with no scroll cue. It wraps now.
- A drawer tab opened already scrolled down. Tabs now reset to the top.
- Mode tabs and swatches were 30-32 px on touch. Now 38-44 px on coarse pointers.
- Several Mist backgrounds showed hard horizontal bands, and Hills used harsh colours. Both softened.

## Sound
- Added Minecraft-style scores (Overworld, Meadow, Cavern, Aurora), a tape-style echo, lower and warmer registers (pads were voiced too high; Aurora reached 4 kHz).

## Still open
- Audio is verified by offline render (no NaN, clipping or silence) and by reading the note plans, not by ear.
- Drawer is long on the Style tab (about 15 rows); collapsible groups would help.
