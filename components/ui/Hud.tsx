'use client';
import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { shots } from '@/lib/content';
import { useUI } from '@/lib/store';
import type { Go } from '../Film';

// Letterbox bars and the name of the current section. Each new section "cuts": the bars pinch in for a moment.
export function Hud({ go }: { go: Go }) {
  const lang = useUI((s) => s.lang), shot = useUI((s) => s.shot), ready = useUI((s) => s.ready);
  const top = useRef<HTMLDivElement>(null), bot = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!ready) return; gsap.timeline().to([top.current, bot.current], { scaleY: 1.45, duration: 0.18, ease: 'power2.in' }).to([top.current, bot.current], { scaleY: 1, duration: 0.7, ease: 'power3.out' }); }, [shot, ready]);
  const s = shots[shot];
  return <div className={'hud' + (ready ? ' on' : '')}>
    <div className="bar t" ref={top} />
    <div className="bar b" ref={bot} />
    <div className="slate">
      <span className="k">{s.kanji}</span>
      <span className="nm">{s.title[lang]}</span>
    </div>
    <div className="reel" aria-hidden="true"><i />{shots.map((x, i) => <button key={x.id} tabIndex={-1} style={{ left: `${x.a * 100}%` }} className={i === shot ? 'on' : ''} onClick={() => go(i)}>{x.kanji}</button>)}</div>
    <span className="rec"><i />{lang === 'pt' ? 'role para continuar' : 'scroll to continue'}</span>
  </div>;
}
