# Hero: the living print

Files
- `public/hero/print.jpg`   the original print (put a new one here via the script below)
- `public/hero/plate.jpg`   same print with the dragon painted out (inpainting), shown only in the few px the dragon uncovers
- `public/hero/print.webp`, `plate.webp`  what the page actually loads (WebP, q88). After replacing a JPG, regenerate: `node -e "const s=require('sharp');for(const n of ['print','plate'])s('public/hero/'+n+'.jpg').webp({quality:88}).toFile('public/hero/'+n+'.webp')"`
- `public/hero/map.png`     R dragon alpha, G whiskers/mane weight, B water weight
- `public/hero/aux-map.png`     R cloud region, G depth for parallax, B position along the spine (0 head, 1 tail)
- `lib/dragonPrint.ts`      WebGL2 renderer (one fragment shader, no three.js), framework-free
- `components/hero/DragonHero.tsx`  React wrapper + caption cartouche, wired to the film's scroll
- `scripts/hero_masks.py`   builds plate/map/aux from the single flat image

Regenerate after changing the image (same composition, any size):
    pip install numpy opencv-python
    python3 scripts/hero_masks.py path/to/original.png      # add --debug for overlays
For a different composition, retrace SPINE / HEAD / ARM / WHISK / TAIL in the script (image pixels at 1672x941)
and copy SPINE into lib/dragonPrint.ts.

What works from one flat image
- body wave along the spine, head turn, whiskers and mane, eye warmth: from the traced masks + plate
- waves: colour-keyed indigo moves, light foam barely moves
- clouds: a sway, not a true drift (a flat image has nothing behind a cloud to reveal)
What needs real layers (separate transparent PNGs of dragon / waves / clouds / sky)
- clouds drifting across the sun, waves overlapping each other, larger body motion without the inpainted plate showing
