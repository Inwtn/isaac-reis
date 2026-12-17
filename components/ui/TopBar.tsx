'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { shots } from '@/lib/content';
import { setUI, useUI } from '@/lib/store';
import type { Go } from '../Film';
import { flute } from '@/lib/audio';

export function TopBar({ go }: { go: Go }) {
  const lang = useUI((s) => s.lang), shot = useUI((s) => s.shot), ready = useUI((s) => s.ready), sound = useUI((s) => s.sound);
  const [open, setOpen] = useState(false);
  const L = (l: { en: string; pt: string }) => l[lang];
  return <>
    <header className={'top' + (ready ? ' on' : '')}>
      <button className="mark" onClick={() => go(0)} aria-label="Isaac Almeida"><i>技</i><span>Isaac Almeida</span></button>
      <div className="right">
        <div className="lang" role="group" aria-label="Language">
          {(['en', 'pt'] as const).map((l) => <button key={l} className={lang === l ? 'on' : ''} onClick={() => { setUI({ lang: l }); document.documentElement.lang = l === 'pt' ? 'pt-BR' : 'en'; }}>{l.toUpperCase()}</button>)}
        </div>
        <button className={'sound' + (sound ? ' on' : '')} onClick={() => { const v = !sound; setUI({ sound: v }); flute?.setMuted(!v); }} aria-label={sound ? (lang === 'pt' ? 'Desligar som' : 'Sound off') : (lang === 'pt' ? 'Ligar som' : 'Sound on')} aria-pressed={sound}>
          <span className="eq"><i /><i /><i /><i /></span>{lang === 'pt' ? 'Som' : 'Sound'}</button>
        <button className="menu" onClick={() => setOpen(true)}>{lang === 'pt' ? 'Planos' : 'Shots'}<i /></button>
      </div>
    </header>
    <AnimatePresence>{open && <motion.nav className="shots" initial={{ clipPath: 'inset(0 0 100% 0)' }} animate={{ clipPath: 'inset(0 0 0% 0)' }} exit={{ clipPath: 'inset(100% 0 0% 0)' }} transition={{ duration: 0.7, ease: [0.7, 0, 0.2, 1] }} aria-label={lang === 'pt' ? 'Planos do filme' : 'Shots of the film'}>
      <button className="close" onClick={() => setOpen(false)}>{lang === 'pt' ? 'Fechar' : 'Close'}</button>
      <ol>{shots.map((s, i) => <motion.li key={s.id} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.03, duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }}>
        <button className={i === shot ? 'on' : ''} onClick={() => { setOpen(false); setTimeout(() => go(i), 350); }}><b>{s.kanji}</b><span className="n">{String(i + 1).padStart(2, '0')}</span><span className="t">{L(s.title)}</span></button>
      </motion.li>)}</ol>
    </motion.nav>}</AnimatePresence>
  </>;
}
