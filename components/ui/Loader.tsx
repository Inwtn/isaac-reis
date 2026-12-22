'use client';
import { memo, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { site, shots, projects } from '@/lib/content';
import { useUI, film } from '@/lib/store';
import { soonLeft, jobsLeft, buildLeft } from '@/lib/idle';
import { Captions } from './Captions';

/* The first caption of each kind made the browser prepare how to draw its letters (new typefaces, words rising out of
   their masks, the red seal) in the middle of the scroll: a pause of 150-220 ms, four times. So they play once here, all together,
   on the black of the loader and too faint to be seen. It also brings their fonts in ahead of time. */
const KINDS = ['open', 'about', projects[0].id, 'process', 'journey', 'contact'].map((id) => shots.findIndex((s) => s.id === id));
const Rehearsal = memo(function Rehearsal() { return <div className="rehearsal" aria-hidden="true" inert>{KINDS.map((k) => <Captions key={k} go={() => {}} rehearse={k} />)}<div className="hanko stamped" style={{ left: '50%', top: '50%', width: 48, height: 48 }}>技</div></div>; });

// The opening card on black. When everything has loaded it waits for a click: that click starts the sound,
// the ink boils into smoke, and only then does the frame open.
export function Loader({ onEnter }: { onEnter: () => void }) {
  const [pc, setPc] = useState(0), [loaded, setLoaded] = useState(false), [show, setShow] = useState(true), [rehearsing, setRehearsing] = useState(false);
  const lang = useUI((s) => s.lang);
  useEffect(() => {
    const t0 = performance.now(); let raf = 0, fonts = false, stage = 0;
    Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 4000))]).then(() => { fonts = true; });
    const tick = () => { const k = Math.min(1, (performance.now() - t0) / 2200); setPc(Math.round(k * 100)); // the click waits for the scrolls to be painted (a 1 s paint landing on the opening would freeze the ink), at most 6 s
      // the scrolls first (at most 6 s); then, for a little longer, the rest of the paintings, so they are not left to land
      // on the dragon after the click (at most 8 s in all: past that the queue simply waits for the hero to leave)
      // and the dragon print itself: clicked before its images arrive, the opening showed the world, not the dragon
      // and the world, built, compiled and on the GPU (film.warm), so the first scroll into it does not stop
      const el = performance.now() - t0, painted = (soonLeft() === 0 || el > 6000) && (jobsLeft() === 0 || el > 8000) && (film.heroReady || el > 8000) && ((buildLeft() === 0 && film.warm) || el > 20000);
      if (!stage && fonts && (film.heroReady || el > 4000)) { stage = el; setRehearsing(true); }
      if (k < 1 || !stage || el < stage + 1300 || !painted) raf = requestAnimationFrame(tick); else { setRehearsing(false); setLoaded(true); } };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, []);
  const enter = () => { if (!loaded || !show) return; setShow(false); onEnter(); };
  useEffect(() => { if (!loaded) return; const k = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') enter(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  return <AnimatePresence>{show && <motion.div className={'loader' + (loaded ? ' ready' : '')} onClick={enter} initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.6 } }}>
    {rehearsing && <Rehearsal />}
    <div className="card">
      <motion.span className="kana" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3, duration: 1.6 }} aria-label={site.name}>{site.kana}</motion.span>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 0.6 }} transition={{ delay: 0.8 }}>{lang === 'pt' ? `uma jornada em ${shots.length} lugares` : `a journey through ${shots.length} places`}</motion.p>
      <AnimatePresence mode="wait">
        {!loaded ? <motion.span key="pc" className="pc" exit={{ opacity: 0 }}>{String(pc).padStart(3, '0')}</motion.span>
          : <motion.button key="go" className="enter" onClick={enter} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}>
              <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8 A42 42 0 1 1 18 22" /></svg>
              <b>{lang === 'pt' ? 'Clique para entrar' : 'Click to enter'}</b>
              <small>{lang === 'pt' ? 'com som, baixinho' : 'with sound, softly'}</small>
            </motion.button>}
      </AnimatePresence>
    </div>
  </motion.div>}</AnimatePresence>;
}
