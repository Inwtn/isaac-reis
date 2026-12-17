'use client';
import { useEffect, useRef, useState } from 'react';
import { film, useUI, getUI } from '@/lib/store';
import { DragonPrint } from '@/lib/dragonPrint';

/* The opening plate: the dragon print, alive. It sits under the ink overlay (the mouse smoke still drifts
   over it). A beat after the film opens (or as soon as the reader scrolls) the dragon wakes, tears itself off
   the paper and flies up and away past the sun; its silhouette fills with ink, then sumi floods the print, the film's ink cut takes over and the brush prelude begins.
   Rendering stops while the loader is up, while the tab is hidden and once the print has washed away. */
export const HERO = 0.4; // share of the prelude scroll that belongs to the print
export const TAKEOFF_END = 0.78; // take-off progress where the ink floods the frame and cuts to the film
const LEAVE = TAKEOFF_END;
const progOf = (w: number) => Math.min(1, Math.max(0, w / HERO));
const fadeOf = progOf;

export function DragonHero({ cover, reveal }: { cover: () => boolean; reveal: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null), img = useRef<HTMLImageElement>(null);
  const [still, setStill] = useState(false);
  useEffect(() => {
    const c = cv.current!; let dp: DragonPrint | null = null;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    try { dp = new DragonPrint(c, { reduced: mq.matches, base: 'hero/' }); } catch { setStill(true); return; }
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
    if (!still) return; let raf = 0;
    const loop = () => { raf = requestAnimationFrame(loop); const f = fadeOf(film.write);
      if (img.current) img.current.style.opacity = f < LEAVE ? '1' : '0';
      document.documentElement.classList.toggle('hero-on', getUI().ready && getUI().shot === 0 && f < LEAVE); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [still]);
  return still ? <img ref={img} className="hero-print" src="hero/print.jpg" alt="" /> : <canvas ref={cv} className="hero-print" aria-hidden="true" />;
}

/** The only words on the print: bottom left, over the waves, never over the dragon's face. */
export function HeroCaption() {
  const cap = useRef<HTMLDivElement>(null);
  const ready = useUI((s) => s.ready), lang = useUI((s) => s.lang);
  useEffect(() => {
    let raf = 0;
    const loop = () => { raf = requestAnimationFrame(loop); const el = cap.current; if (!el) return;
      const o = getUI().shot === 0 ? Math.max(0, 1 - fadeOf(film.write) * 4) : 0; const v = o.toFixed(3); if (el.style.opacity !== v) el.style.opacity = v; };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, []);
  return <div ref={cap} className={'hero-cap' + (ready ? ' on' : '')}>
    <p className="hero-who">Isaac Almeida</p>
    <p className="hero-line">{lang === 'pt' ? 'Um filme em quinze planos. Role para começar.' : 'A film in fifteen shots. Scroll to begin.'}</p>
  </div>;
}
