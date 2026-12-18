'use client';
import { shots } from '@/lib/content';
import { useUI } from '@/lib/store';
import type { Go } from '../Film';

// the list of shots down the right edge: where you are, where you can go
export function Index({ go }: { go: Go }) {
  const lang = useUI((s) => s.lang), shot = useUI((s) => s.shot), ready = useUI((s) => s.ready);
  return <nav className={'index' + (ready ? ' on' : '')} aria-label={lang === 'pt' ? 'Seções' : 'Sections'}>
    {shots.map((s, i) => <button key={s.id} className={i === shot ? 'on' : ''} onClick={() => go(i)} aria-current={i === shot}>
      <span className="t">{s.title[lang]}</span><span className="n">{String(i + 1).padStart(2, '0')}</span><b>{s.kanji}</b>
    </button>)}
  </nav>;
}
