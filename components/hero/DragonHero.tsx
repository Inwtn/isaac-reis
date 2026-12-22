'use client';
import { useEffect, useRef, useState } from 'react';
import { film, getUI } from '@/lib/store';
import { DragonPrint } from '@/lib/dragonPrint';
import { VERSION } from '@/lib/heroFiles';

/* The opening plate: the dragon print, alive. It sits under the ink overlay (the mouse smoke still drifts over it).
   When the reader scrolls, the dragon rises off the paper as a real 3D body, comes at the camera, passes it and flies
   away over the valley, while the sheet it left tears open onto the film. All of it follows the scroll, both ways.
   Rendering stops while the loader is up, while the tab is hidden and once the dragon is out of sight. */
export const HERO = 0.5; // share of the prelude scroll that belongs to the print; the brush starts after it
const OUT = 1.2;         // by then all of the dragon has climbed out of the frame (`ways` in lib/dragon3d.ts), over the first strokes of the brush
const progOf = (w: number) => Math.min(1.3, Math.max(0, w / HERO));

export function DragonHero() {
  const cv = useRef<HTMLCanvasElement>(null), img = useRef<HTMLImageElement>(null);
  const [still, setStill] = useState(false);
  useEffect(() => {
    const c = cv.current!; let dp: DragonPrint | null = null;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    try { dp = new DragonPrint(c, { reduced: mq.matches, base: 'hero/' }); } catch { film.heroReady = film.warm = true; setStill(true); return; } // no WebGL: nothing to wait for
    c.addEventListener('printready', () => { film.heroReady = true; }, { once: true });
    const onMq = () => { if (dp) { dp.reduced = mq.matches; dp.time = 0; dp.par = [0, 0]; dp.want = [0, 0]; dp.dirty = true; } };
    mq.addEventListener('change', onMq);
    const fit = () => dp?.resize(innerWidth, innerHeight); fit();
    let rz = 0; const onR = () => { clearTimeout(rz); rz = window.setTimeout(fit, 120); }; addEventListener('resize', onR);
    let raf = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const h = progOf(film.write), here = getUI().shot === 0, shown = here && h < OUT;
      // the opaque sheet hides the world, which does not render until shortly before the sheet tears (see Veil in Film)
      film.veiled = here && h < 0.3 && !!dp?.ready;
      c.style.opacity = shown ? '1' : '0';
      document.documentElement.classList.toggle('hero-on', getUI().ready && here && h < 0.94);
      if (!dp || document.hidden || !getUI().ready || !shown) { if (dp) dp.last = now; return; }
      dp.pointer(film.mx, film.my); dp.setProgress(h); dp.frame(now);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); clearTimeout(rz); removeEventListener('resize', onR); mq.removeEventListener('change', onMq); dp?.dispose(); document.documentElement.classList.remove('hero-on'); };
  }, []);
  // without WebGL2 the print stays still and simply fades
  useEffect(() => {
    if (!still) return; let raf = 0; film.veiled = false;
    const loop = () => { raf = requestAnimationFrame(loop); const f = progOf(film.write);
      if (img.current) img.current.style.opacity = f < 0.5 ? '1' : '0';
      document.documentElement.classList.toggle('hero-on', getUI().ready && getUI().shot === 0 && f < 0.5); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [still]);
  return still ? <img ref={img} className="hero-print" src={`hero/print.webp?v=${VERSION}`} alt="" /> : <canvas ref={cv} className="hero-print" aria-hidden="true" />;
}

