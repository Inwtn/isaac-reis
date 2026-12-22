# Hero: the living print

Files
- `public/hero/print.jpg`   the original print, 1672x941; not loaded by the site, everything below is made from it
- `public/hero/print.webp`  the same print redrawn at twice the size: this is what the hero shows
- `public/hero/plate.jpg`   same print without the dragon, shown only in the few px the dragon uncovers
- `public/hero/map.png`, `aux-map.png`   the masters of the maps below: R the dragon, cut out exactly (the blank it leaves in the paper), G whiskers/mane weight, B water weight
- `public/hero/aux-map.png`     R cloud region, G depth for parallax, B position along the spine (0 head, 1 tail)
- `public/hero/dragon.webp` every part of the drawn dragon, cut out and redrawn at four times the size: the skin of the model
- `public/hero/dragon.bin`  the 3D dragon: the same parts lifted into relief (gzip)
- `public/hero/*.webp`      what the page downloads (`scripts/dragon/web.cjs`): `plate.webp` (only the part the dragon hides), `map.webp` and `aux-map.webp`
  (lossless), `print-phone.webp` and `dragon-phone.webp` (half size). A phone gets 1.4 MB, a computer 2.7 MB
- `lib/heroFiles.ts`        the list of those files, their version (written by web.cjs, it goes in the address, so they are cached for a year)
  and the small script in the page's head that starts the downloads before the JavaScript arrives
- `lib/dragonPrint.ts`      the renderer (three.js): the sheet shader, the shadow, the blank paper with the lines pressed into it, the tear
- `lib/dragon3d.ts`         the model: loader, its printed material, the flight path (`Way`: place, back, scroll moment)
- `components/hero/DragonHero.tsx`  React wrapper + caption cartouche, wired to the film's scroll
- `scripts/hero_masks.py`   builds map/aux (and a first plate) from the single flat image
- `scripts/dragon/`         builds the dragon out of the print: `python scripts/dragon/build.py` after hero_masks.py

Regenerate after changing the image (same composition, any size):
    pip install numpy opencv-python
    python3 scripts/hero_masks.py path/to/original.png      # add --debug for overlays
For a different composition, retrace SPINE / HEAD / ARM / WHISK / TAIL in the script (image pixels at 1672x941)
and copy SPINE into lib/dragonPrint.ts; the 3D dragon has its own tracing in scripts/dragon/trace.py.

The 3D dragon
- Nothing is modelled from imagination: head, mane, horns, arm and plume are the drawing itself in relief, so it can only be as good as the print.
- Only the scales of the flank are drawn anew (scripts/dragon/scales.py), one by one in the print's manner: the body passes too close for the originals.
- It was drawn from the side. Keep the head turned (TURN in lib/dragon3d.ts), never face on; the legs keep their drawn side to the reader.

What works from one flat image
- body wave along the spine, head turn, whiskers and mane, eye warmth: from the traced masks + plate
- waves: colour-keyed indigo moves, light foam barely moves
- clouds: a sway, not a true drift (a flat image has nothing behind a cloud to reveal)
What needs real layers (separate transparent PNGs of dragon / waves / clouds / sky)
- clouds drifting across the sun, waves overlapping each other, larger body motion without the inpainted plate showing
