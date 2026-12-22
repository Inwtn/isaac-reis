# Isaac Almeida, a film in fifteen shots

Portfolio told as one continuous camera take through a sumi-e valley. Scrolling rolls the film; the end joins the beginning.

| Layer | What | For |
|---|---|---|
| Base | Next.js 16, React 19, TypeScript | static pages, deploy on Vercel |
| 3D | three.js, React Three Fiber, drei, postprocessing | the valley, torii, hanging scrolls, ensō, lanterns, ema, Fuji |
| Shaders | hand-written GLSL, WebGL 2 | ink-wash mountains, ground, ensō, Fuji, and the living-ink fluid over the frame |
| Motion | GSAP + ScrollTrigger, Lenis (infinite) | smooth endless scroll, one trigger per shot, the reel, letterbox cuts |
| UI | Framer Motion | captions word by word, shot list, opening card |

```bash
npm install
npm run dev            # http://localhost:3000
npm run build          # production build (Vercel)
STATIC=1 npm run build # static export to out/
```

Where things live:
- `lib/content.ts`: all text in English and Portuguese, the projects, and the shot list (where each shot sits on the loop).
- `lib/path.ts`: the camera's closed path.
- `components/world/World.tsx`: every set piece of the film and the camera rig.
- `components/world/materials.ts`: the ink shaders.
- `lib/ink.ts`: the fluid simulation (pointer smoke, click drops, ink cuts between shots).
- `components/ui/*`: letterbox HUD, captions, top bar, opening card.

## v2
- Click to enter: the loader waits on black; the click starts the sound, the ink boils into smoke, then opens.
- Brush prelude (`components/ui/Calligraphy.tsx`): the first 10% of the scroll is a scrubbed animation; a brush writes the name, then アイザック and the seal. Scrolling back unwrites it.
- Living-ink name: the name letters are filled by the fluid simulation (`lib/ink.ts`, `setName`).
- Old film look (`components/world/OldFilm.tsx`): silver tone, gate weave, flicker, dust, scratches, edge burn. Letterbox bars stay on.
- Music (`public/audio/flute.mp3`, played by `lib/flute.ts`): an original piece for bamboo flute, warm harmony and a little guqin, rendered by `python scripts/music/make.py out.wav` and encoded with `scripts/music/encode.ps1`. Swap the file to use another (licensed) recording. Sound toggle in the top bar.
- Scroll: Lenis infinite; when you stop, the camera settles on the next composed shot; shot index on the right edge.

## v3
- Real brush painting (`lib/brush.ts`): every stroke is painted by 26 simulated bristles, each with its own ink load, so strokes pool at the entry, run dry into kasure streaks, bleed a little into the paper and throw drops on flicked endings.
- The name is written from hand-drawn letter strokes (`lib/latin.ts`); アイザック follows real stroke order from KanjiVG (`lib/kana.ts`, CC BY-SA 3.0, https://kanjivg.tagaini.net).
- 3D fude (`components/ui/Brush3D.tsx`): bamboo handle with nodes, lacquered ferrule, red cord, a hair tuft that bends against the motion and flattens under pressure, with a shadow that separates when it lifts.
- Custom cursor (vermilion drop + ink ring) instead of the arrow; the ink smoke still follows the pointer.
- World: vermilion torii with a swept black kasagi and a gold plaque, oni masks (jade, indigo, vermilion), kitsune masks, ema rack with omamori, kakejiku in brocade mounts with gold ichimonji, warm stone lanterns, dusk sky with a red sun and gold-edged clouds, coloured atmospheric mountains, mist, sumi pines, sakura petals and hitodama.
- Type: Shippori Mincho for titles, Zen Kaku Gothic New for the interface, Yuji for brush lettering.
