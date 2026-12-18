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
A film: infinite camera on a closed CatmullRom loop (`lib/path.ts`) through a painted Japanese countryside, letterbox bars, old-film post effect, bilingual EN/PT (EN default), responsive. Scroll is infinite (Lenis), snaps to shot mids after the reader stops.

Flow:
1. Black loader, site starts only on click (`components/ui/Loader.tsx`). Music: WebAudio synth in `lib/flute.ts`, Chinese meditation style: guqin plucks with slides and harmonics, a xiao flute answering, a singing bowl, a faint drone, D yu-mode pentatonic (uses `public/audio/flute.mp3` if present).
2. Smoke churn, ink opens (`lib/ink.ts`, WebGL2 fluid; also the cursor smoke and the click burst).
3. **Hero print** (`components/hero/DragonHero.tsx`, `lib/dragonPrint.ts`): the dragon print animates (spine wave, head, whiskers, waves, clouds, parallax). On scroll the dragon wakes and flies at the camera, sumi floods in, then the film's normal ink cut (`ink.cover` + `wash`) opens the world. Layers come from ONE flat image via `scripts/hero_masks.py` (see `components/hero/README.md`). The image is a modern ukiyo-e-style illustration the user supplied (not Hokusai) — don't credit Hokusai.
4. Brush prelude (`components/ui/Calligraphy.tsx`, `lib/brush.ts` bristle painter, `Brush3D.tsx` 3D fude): paints "Isaac Almeida", then アイザック (KanjiVG strokes, CC BY-SA 3.0 — keep attribution in `lib/kana.ts`), then stamps the hanko. Driven by scroll, reversible.
5. Film: 15 shots (`lib/content.ts`): open, about, gate (torii), 8 projects on kakejiku scrolls, process (zen garden), journey (lanterns), tools (ema rack), contact (Fuji).
6. Time of day (`lib/daylight.ts`): one lap of the camera is one day: dawn at the open, day through the projects, golden/sunset at process/journey, night (moon, stars, fireflies, lantern halos) at tools/contact, dawn again at the loop seam. `setHour(film.u)` runs in `Sky`; sky, clouds, mist, mountains, ground water and fog read the `DAY` uniforms, and OldFilm multiplies the frame by `day.grade` (lights keep their glow at night). Edit the KEYS there to retune.
7. Ground (`lib/river.ts` + `groundMaterial`): a river on the right of the path that bends round the shot props, a trodden path with stepping stones, flooded paddies; all mirror the sky. Countryside billboards keep out of the river via `riverGap`. Mountains are layered sage → indigo → pale blue with dark ridge tops.

Scroll split (`components/Film.tsx`): `PRE = 0.2` of the scroll is the prelude; inside it `HERO = 0.4` belongs to the print (take-off cut at 0.72 of that), the rest to the brush.

## Art direction (his decisions — respect them)
- Everything should look painted/printed. 3D props were rejected as ugly: trees, dragon, masks were all replaced by painted canvas billboards (`lib/paintedTrees.ts`, `lib/paintedScene.ts`: sakura, bonsai, plum, maple, bamboo, susuki, hall, pagoda, cranes). Keep new props in that language.
- Palette: cream paper, sumi ink, vermilion/cinnabar, indigo, sage/ochre field, red plum. References: ukiyo-e landscapes, red sun, Fuji, torii in water, pagodas, cranes, red plum branches, falling red petals.
- Rejected: oni masks, the ensō circle, gold cloud cartouches, 3D trees, 3D dragon, too-strong smoke, the font picker.
- Fonts (`public/fonts.css`, jsDelivr @fontsource): all titles (h2/h3, index names, project links) the Japanese display face Reggae One (family `Ink`, `--title`); body text and every other line IM Fell English (family `Fell`, first in `--sans`; Japanese falls back to Shippori Mincho B1 / Zen Old Mincho `Body`), the hero name and some UI Shippori Mincho B1 (`--mincho`), small labels Zen Kaku Gothic Antique (`--mono`, family `Label`), brush Yuji Syuku (`--brush`).
- Custom cursor (vermilion dot + ring), no system arrow. Mouse ink smoke stays.
- Never embed other artists' copyrighted images (his dragon reference images were other people's art).

## Known issues / next steps
- Verify the live site on mobile (hero framing keeps the face; captions vs. props).
- Possible: torii, lanterns and ema rack drawn as paintings too (offered, not requested yet).
- If analytics are wanted again, port them from `legacy-portfolio`.

## Dev tools (only loaded when the URL asks for them)
- `?tune` — leva panel (`components/dev/Tuner.tsx`) over `lib/tune.ts`: camera height/sway/look pull/lag/FOV/roll, fog, film grain, vignette, cursor smoke. "Copy values" puts JSON on the clipboard; paste the new defaults into `lib/tune.ts`.
- `?studio` — Theatre.js studio (`components/dev/theatre.ts`). Sheet "Camera", object "Offsets" (offX/offY/offZ/fovAdd/dutch). The timeline IS the film: position 0..10 s = one lap of the camera (u 0..1). Keyframe there, export the project state and save it as `lib/theatre-state.json`; when that file is non-empty the keyframes play in production too (studio UI still only with `?studio`). `@theatre/r3f` is not used: it needs fiber 8.
- `?perf` — r3f-perf meter.

## Testing
Render screenshots with Playwright (Chromium + SwiftShader: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`) against `out/` served locally; click to enter, then drive `window.__go(i)` (jump to shot i) or `window.__at(f)` (scroll fraction); `window.__nosnap = true` disables snapping.
