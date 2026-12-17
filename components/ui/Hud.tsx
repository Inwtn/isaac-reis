'use client';
import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { shots } from '@/lib/content';
import { film, useUI } from '@/lib/store';
import type { Go } from '../Film';

const RUN = 4 * 60 + 12; // the film runs 4'12" once around
// Letterbox bars, the shot slate and a running timecode. Each new shot "cuts": the bars pinch in for a moment.
export function Hud({ go }: { go: Go }) {
  const lang = useUI((s) => s.lang), shot = useUI((s) => s.shot), ready = useUI((s) => s.ready);
  const tc = useRef<HTMLSpanElement>(null), top = useRef<HTMLDivElement>(null), bot = useRef<HTMLDivElement>(null);
  useEffect(() => { let raf = 0; const f = () => { const u = ((film.u % 1) + 1) % 1, s = u * RUN; const fr = Math.floor((s % 1) * 24);
    if (tc.current) tc.current.textContent = `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}:${String(fr).padStart(2, '0')}`; raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, []);
  useEffect(() => { if (!ready) return; gsap.timeline().to([top.current, bot.current], { scaleY: 1.45, duration: 0.18, ease: 'power2.in' }).to([top.current, bot.current], { scaleY: 1, duration: 0.7, ease: 'power3.out' }); }, [shot, ready]);
  const s = shots[shot];
  return <div className={'hud' + (ready ? ' on' : '')}>
    <div className="bar t" ref={top} />
    <div className="bar b" ref={bot} />
    <div className="slate">
      <span className="k">{s.kanji}</span>
      <span className="n">{lang === 'pt' ? 'PLANO' : 'SHOT'} {String(shot + 1).padStart(2, '0')}<em>/{String(shots.length).padStart(2, '0')}</em></span>
      <span className="nm">{s.title[lang]}</span>
    </div>
    <div className="reel" aria-hidden="true"><i />{shots.map((x, i) => <button key={x.id} tabIndex={-1} style={{ left: `${x.a * 100}%` }} className={i === shot ? 'on' : ''} onClick={() => go(i)}>{x.kanji}</button>)}</div>
    <span className="tc" ref={tc}>00:00:00:00</span>
    <span className="rec"><i />{lang === 'pt' ? 'role para rodar o filme' : 'scroll to roll the film'}</span>
  </div>;
}
