'use client';
import { useEffect, useRef, useState } from 'react';
import { film, getUI } from '@/lib/store';
import { DragonPrint } from '@/lib/dragonPrint';

/* The opening plate: the dragon print, alive. It sits under the ink overlay (the mouse smoke still drifts
   over it). When the reader starts to scroll the dragon wakes, tears itself off the paper and rushes at the
   camera; sumi floods in behind it, the film's ink cut takes over and the brush prelude begins.
   Rendering stops while the loader is up, while the tab is hidden and once the print has washed away. */
export const HERO = 0.4; // share of the prelude scroll that belongs to the print
const LEAVE = 0.72;      // take-off progress where the ink floods the frame and cuts to the film
const progOf = (w: number) => Math.min(1, Math.max(0, w / HERO));
const fadeOf = progOf;

export function DragonHero({ cover, reveal }: { cover: () => boolean; reveal: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null), img = useRef<HTMLImageElement>(null);
  const [still, setStill] = useState(false);
  useEffect(() => {
    const c = cv.current!; let dp: DragonPrint | null = null;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    try { dp = new DragonPrint(c, { reduced: mq.matches, base: 'hero/' }); } catch { film.heroReady = true; setStill(true); return; }
    c.addEventListener('printready', () => { film.heroReady = true; }, { once: true });
    const onMq = () => { if (dp) { dp.reduced = mq.matches; dp.time = 0; dp.par = [0, 0]; dp.want = [0, 0]; dp.dirty = true; } };
    mq.addEventListener('change', onMq);
    const fit = () => dp?.resize(innerWidth, innerHeight); fit();
    let rz = 0; const onR = () => { clearTimeout(rz); rz = window.setTimeout(fit, 120); }; addEventListener('resize', onR);
    let raf = 0, gone = false, leaving = false, tm = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const h = progOf(film.write);
      // the cut is the film's usual one: ink floods the frame, then washes off onto the next scene
      if (h < 0.6 && (gone || leaving)) { gone = leaving = false; clearTimeout(tm); }
      if (h >= LEAVE && !gone && !leaving && getUI().ready) {
        leaving = true;
        const inked = cover();
        tm = window.setTimeout(() => { gone = true; leaving = false; reveal(); }, inked ? 700 : 0);
      }
      const shown = getUI().shot === 0 && !gone;
      // the opaque print hides the world: the world stops rendering until the take-off cut starts (see Veil in Film)
      film.veiled = shown && !leaving && !!dp?.ready;
      c.style.opacity = shown ? '1' : '0';
      document.documentElement.classList.toggle('hero-on', getUI().ready && shown);
      if (!dp || document.hidden || !getUI().ready || !shown) { if (dp) dp.last = now; return; }
      dp.pointer(film.mx, film.my); dp.setProgress(h); dp.frame(now);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); clearTimeout(tm); removeEventListener('resize', onR); mq.removeEventListener('change', onMq); dp?.dispose(); document.documentElement.classList.remove('hero-on'); };
  }, []);
  // without WebGL2 the print stays still and simply fades
  useEffect(() => {
    if (!still) return; let raf = 0; film.veiled = false;
    const loop = () => { raf = requestAnimationFrame(loop); const f = fadeOf(film.write);
      if (img.current) img.current.style.opacity = f < LEAVE ? '1' : '0';
      document.documentElement.classList.toggle('hero-on', getUI().ready && getUI().shot === 0 && f < LEAVE); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [still]);
  return still ? <img ref={img} className="hero-print" src="hero/print.jpg" alt="" /> : <canvas ref={cv} className="hero-print" aria-hidden="true" />;
}

