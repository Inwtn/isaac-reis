# Isaac Almeida — portfolio ("a film in fifteen shots")

Context for Claude Code, handed over from a long design session in Claude. Read this before changing anything.

## Who / how to talk
- Owner: Isaac Almeida (GitHub `Inwtn`). Writes in Portuguese — reply in Portuguese. Timezone America/Sao_Paulo.
- He reacts to screenshots; show him visual results, not descriptions. He is blunt ("tá feio") — take it literally and redo, don't defend.
- Production: Vercel project `isaac-reis` deploys `main` of `Inwtn/isaac-reis`. The previous portfolio is on branch `legacy-portfolio` (it had Upstash/Redis analytics + `/api` routes that the film site dropped).

## Stack
Next.js 16 (turbopack) · React 19 · TypeScript · three.js + @react-three/fiber + drei + @react-three/postprocessing · GSAP + ScrollTrigger · Lenis · Framer Motion. npm (not pnpm).
- `npm run dev` / `npm run build`
- Static export for single-file hosting: `STATIC=1 npx next build` (next.config.mjs switches to `output: 'export'`).

## Concept
A film: infinite camera on a closed, level CatmullRom loop (`lib/path.ts`) through a painted Japanese countryside, letterbox bars, old-film post effect, bilingual EN/PT (EN default), responsive. Scroll is infinite (Lenis). It never moves on its own (snapping was removed at his request).

Flow:
1. Black loader, site starts only on click (`components/ui/Loader.tsx`). Music: `public/audio/flute.mp3`, an original piece rendered by `scripts/music/make.py` and encoded by `scripts/music/encode.ps1`, played by `lib/flute.ts`. The owner asked for a clean, relaxing, bamboo-flute-led meditation piece: long joined flute phrases, the plucked string ("banjo") only at the right moment, no stray notes.
2. Smoke churn, ink opens (`lib/ink.ts`, WebGL2 fluid; also the cursor smoke and the click burst).
3. **Hero print** (`components/hero/DragonHero.tsx`, `lib/dragonPrint.ts`): the dragon print animates (spine wave, head, whiskers, waves, clouds, parallax). On scroll the drawn dragon becomes a real 3D one in the same pose (`lib/dragon3d.ts`, built by `scripts/dragon/build.py` out of the drawing itself: every part cut out of the print, redrawn 4x and lifted into relief, into `public/hero/dragon.webp` + `dragon.bin`; a first, procedural model was rejected as ugly, so never go back to modelling it from scratch), leaves blank paper behind, comes at the camera, passes it, flies out over the valley while the sheet tears open onto the world, sweeps in front of Fuji and climbs out of the top of the sky, the whole body following. He never fades: he leaves the frame (the owner asked for it). No black, no ink cut (he disliked it). All driven by scroll, reversible. Layers come from ONE flat image via `scripts/hero_masks.py` (see `components/hero/README.md`). The image is a modern ukiyo-e-style illustration the user supplied (not Hokusai) — don't credit Hokusai.
4. Brush prelude (`components/ui/Calligraphy.tsx`, `lib/brush.ts` bristle painter, `Brush3D.tsx` 3D fude): paints "Isaac Almeida", then アイザック (KanjiVG strokes, CC BY-SA 3.0 — keep attribution in `lib/kana.ts`), then stamps the hanko. Driven by scroll, reversible.
5. Film: 15 shots (`lib/content.ts`): open, about, gate (torii), 8 projects on kakejiku scrolls, process (zen garden), journey (lanterns), tools (ema rack), contact (Fuji).
6. Time of day (`lib/daylight.ts`): one lap of the camera is one day: dawn at the open, day through the projects, golden/sunset at process/journey, night (moon, stars, fireflies, lit lanterns) at tools/contact, dawn again at the loop seam. `setHour(film.u)` runs in `Sky`; every shader reads the `DAY` uniforms, and OldFilm multiplies the frame by `day.grade`. Edit the KEYS there to retune (sRGB hex; only `grade` is a raw multiplier).
7. The world is real 3D geometry, all made in code (Dec 2026 remake, asked for by the owner):
   - `lib/terrain.ts`: `heightAt(x, z)` is the ground everywhere (flat at the path and props, carved at the river, hills beyond). Anything placed on the ground must ask it. Also the mountains and Fuji (seen from journey, tools, contact and the brush prelude).
   - `lib/build.ts`: the models (torii, lantern, pagoda, hall, bridge, scroll frame, ema rack, trees, bamboo, cedar, grass, crane). A `Kit` merges parts into one geometry with vertex colours.
   - `components/world/print.ts`: the materials. One light, real shadow map, three flat blocks of colour, haze. Lanterns light the ground at night through `uLamp` (8 slots).
   - `components/world/KeyLine.tsx`: the ink outline, found in the depth buffer (no duplicated outline meshes).
   - Placement is in `World.tsx`: `put(...)` for the hero props of each shot, then seeded scatter. `page` keeps dark things away from where the brush writes the name.
   - Heavy geometry goes through `build()` in `lib/idle.ts`, in slices behind the loader. Never build it in one go in a `useMemo`: it freezes the opening.
   - Nothing may be seen by the GPU for the first time while the reader scrolls (that is a pause of 150-300 ms). `Warmup` in `World.tsx` compiles the shaders on the driver's threads (for the composer's buffer: compiled for the screen they are thrown away and made again), uploads every model, runs one quick lap, and only then sets `film.warm`, which the loader waits for. `Rehearsal` in `Loader.tsx` does the same for the captions and the seal, unseen on the black. A new kind of caption or canvas goes in there too.
   - Canvases that are read back (`getImageData`) need `willReadFrequently: true`, or the first read waits half a second for the GPU.
   - The resolution follows the frame rate (`Pace` in `Film.tsx`, 0.7x to 1.5x).

The camera is a dolly on rails (`Rig` in `World.tsx`; the owner asked for it: "a câmera tem que ser linear"):
- One height all the way, no zigzag in the path, a level gaze straight down the path. Nothing makes it nod, swing, lean or turn to a subject. The mouse only slides it a little sideways.
- The words and the subject share the frame, with the red sun in the gap. The eight projects are all alike (words left, scroll right, same place). The other shots vary, because the owner found everything on one side dull: `side` in `lib/content.ts` puts the words on the right (process, tools), or across the foot of the frame (`c`: the gate as a title card); the rest stay left, the journey as a slim column like a side menu (a line of years across the frame was tried: too much white). The paper behind the words stays thin everywhere, he does not want white patches over the picture; small words carry a halo instead. On a phone the words are always below, so there the subjects stay on the right (`OTHER` in `lib/river.ts`). A subject is framed by where it stands, not by the camera: `STAND` in `lib/river.ts` (scrolls, garden, ema rack; the river bends round them) and `stage(kind, shot, far, x, size)` in `World.tsx` for the trees and buildings of a shot (x = -1..1 across the frame).
- The projects share one layout: they start at the same height, and a long name gets smaller (`--n`), never wider.
- A phone is too narrow for the words beside the subject: there the gaze is turned right by `LOOK` (one angle for all the projects) and a little down, and the paper behind the words is as tall as they are (`--h`).

Scroll split (`components/Film.tsx`): `PRE = 0.2` of the scroll is the prelude; inside it `HERO = 0.5` belongs to the print and the flight (`TEAR` in `lib/dragonPrint.ts` says when the sheet opens; the `h` of each `Way` in `lib/dragon3d.ts` says where the dragon is), the rest to the brush.

## Art direction (his decisions — respect them)
- Everything should look painted/printed. The first 3D props were rejected as ugly and replaced by flat paintings; in Dec 2026 he asked for the whole 3D remade, and the props are now modelled but printed (flat tones, ink line, no gloss). Keep new props in that language.
- Palette: cream paper, sumi ink, vermilion/cinnabar, indigo, sage/ochre field, red plum. References: ukiyo-e landscapes, red sun, Fuji, torii in water, pagodas, cranes, red plum branches, falling red petals.
- Rejected: a hero dragon that is not the one of the print (it must be that very drawing, rich in detail), oni masks, the ensō circle, gold cloud cartouches, the black ink flood after the dragon, too-strong smoke, the font picker.
- Fonts (`public/fonts.css`, jsDelivr @fontsource): all titles (h2/h3, index names, project links) the Japanese display face Reggae One (family `Ink`, `--title`); body text and every other line IM Fell English (family `Fell`, first in `--sans`; Japanese falls back to Shippori Mincho B1 / Zen Old Mincho `Body`), the hero name and some UI Shippori Mincho B1 (`--mincho`), small labels Zen Kaku Gothic Antique (`--mono`, family `Label`), brush Yuji Syuku (`--brush`).
- A `<Canvas>` that lies over the page needs `style={{ pointerEvents: 'none' }}` on itself: fiber gives its own div `pointer-events: auto`, and the brush canvas once swallowed every click on the project links.
- Custom cursor (vermilion dot + ring), no system arrow. Mouse ink smoke stays.
- Never embed other artists' copyrighted images (his dragon reference images were other people's art).

## Known issues / next steps
- Verify the live site on mobile (hero framing keeps the face; captions vs. props).
- If analytics are wanted again, port them from `legacy-portfolio`.

## Dev tools (only loaded when the URL asks for them)
- `?tune` — leva panel (`components/dev/Tuner.tsx`) over `lib/tune.ts`: camera height/sway/FOV, ink line, film grain, vignette, cursor smoke. "Copy values" puts JSON on the clipboard; paste the new defaults into `lib/tune.ts`.
- `?studio` — Theatre.js studio (`components/dev/theatre.ts`). Sheet "Camera", object "Offsets" (offX/offY/offZ/fovAdd/dutch). The timeline IS the film: position 0..10 s = one lap of the camera (u 0..1). Keyframe there, export the project state and save it as `lib/theatre-state.json`; when that file is non-empty the keyframes play in production too (studio UI still only with `?studio`). `@theatre/r3f` is not used: it needs fiber 8.
- `?perf` — r3f-perf meter.

## Testing
Render screenshots with Playwright (Chromium + SwiftShader: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`) against `out/` served locally; click to enter, then drive `window.__go(i)` (jump to shot i) or `window.__at(f)` (scroll fraction).
