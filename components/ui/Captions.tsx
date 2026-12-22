'use client';
import { AnimatePresence, motion, type Variants } from 'framer-motion';
import { useState } from 'react';
import { shots, projects, journey, site, type L } from '@/lib/content';
import { useUI } from '@/lib/store';
import { OTHER } from '@/lib/river';
import type { Go } from '../Film';

const ease = [0.2, 0.7, 0.2, 1] as const;
const box: Variants = { in: { transition: { staggerChildren: 0.07, delayChildren: 0.25 } }, out: { transition: { staggerChildren: 0.02, staggerDirection: -1 } } };
const rise: Variants = { from: { opacity: 0, y: 26 }, in: { opacity: 1, y: 0, transition: { duration: 0.9, ease } }, out: { opacity: 0, y: -14, transition: { duration: 0.35 } } };
const word: Variants = { from: { y: '110%', rotate: 4 }, in: { y: '0%', rotate: 0, transition: { duration: 1, ease } }, out: { y: '-110%', transition: { duration: 0.4, ease: [0.7, 0, 0.84, 0] } } };

// a headline whose words rise out of a mask one by one
const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
function Words({ text, as = 'h2', className }: { text: string; as?: 'h1' | 'h2' | 'h3'; className?: string }) {
  const Tag = motion[as];
  return <Tag className={className} variants={{ in: { transition: { staggerChildren: 0.05 } }, out: {} }} aria-label={text}>
    {text.split(' ').map((w, i, a) => <span key={i}><span className="w" aria-hidden="true"><motion.span variants={word}>{w}</motion.span></span>{i < a.length - 1 ? ' ' : ''}</span>)}
  </Tag>;
}

/** `rehearse`: the caption of that shot, shown now whatever the film is doing (see Rehearsal in Loader) */
export function Captions({ go, rehearse }: { go: Go; rehearse?: number }) {
  const lang = useUI((s) => s.lang), playing = useUI((s) => s.shot), on = useUI((s) => s.ready), pen = useUI((s) => s.writing);
  const mock = rehearse !== undefined, shot = mock ? rehearse : playing, ready = mock || on, writing = !mock && pen;
  const s = shots[shot]; const T = (l: L) => l[lang];
  const pi = projects.findIndex((p) => p.id === s.id);
  const [copied, setCopied] = useState(false);
  let body: React.ReactNode = null;
  if (s.id === 'open') body = <>
    <motion.span className="kick" variants={rise}>{writing ? (lang === 'pt' ? '序, o prólogo' : '序, the prologue') : site.kana}</motion.span>
    {/* the letters are drawn by the brush and then filled with live ink; this heading only holds their place */}
    <h1 className="name" aria-label={site.name}><span className="line">Isaac</span><span className="line">Almeida</span></h1>
    <motion.p className="lede" animate={{ opacity: writing ? 0 : 1, y: writing ? 14 : 0 }} transition={{ duration: 0.8 }}>{T(site.role)}</motion.p>
    <motion.p className="cue" animate={{ opacity: 1 }} initial={{ opacity: 0 }}><i />{writing ? (lang === 'pt' ? 'Role a página: o pincel escreve.' : 'Scroll: the brush writes.') : (lang === 'pt' ? 'Continue rolando para entrar no mundo. Clique para pingar tinta.' : 'Keep scrolling to enter the world. Click to drop ink.')}</motion.p>
  </>;
  else if (s.id === 'about') body = <>
    <motion.span className="kick" variants={rise}>{lang === 'pt' ? '初めまして, prazer' : '初めまして, nice to meet you'}</motion.span>
    <Words text={lang === 'pt' ? 'Construir também é uma forma de pensar.' : 'Building is also a way of thinking.'} />
    <motion.p className="lede" variants={rise}>{lang === 'pt' ? 'Sou engenheiro de software na 3D Lab. Construo módulos de ERP, integrações e automações.' : 'I’m a software engineer at 3D Lab. I build ERP modules, integrations and automation.'}</motion.p>
    <motion.p variants={rise}>{lang === 'pt' ? 'Antes do código, foram quatro anos fechando o mês no financeiro. Foi ali que aprendi quanto custa uma conciliação que não fecha, e por isso começo pelo processo antes da primeira linha.' : 'Before code, I spent four years closing the books in finance. That’s where I learned what an unreconciled account costs, and why I start with the process before the first line.'}</motion.p>
  </>;
  else if (s.id === 'gate') body = <>
    <motion.span className="kick" variants={rise}>{lang === 'pt' ? '門, o portal' : '門, the gate'}</motion.span>
    <Words text={lang === 'pt' ? 'Oito trabalhos depois do portal.' : 'Eight works beyond the gate.'} />
    <motion.p className="lede" variants={rise}>{lang === 'pt' ? 'Além do portal, cada lugar guarda um projeto. Role para passar de um ao outro.' : 'Past the gate, each place holds a project. Scroll to pass from one to the next.'}</motion.p>
  </>;
  else if (pi >= 0) { const p = projects[pi]; body = <>
    <motion.div className="meta" variants={rise}><span className="no"><b aria-hidden="true">{NUM[pi]}</b>{lang === 'pt' ? 'Trabalho' : 'Work'} {String(pi + 1).padStart(2, '0')}<i>/</i>{String(projects.length).padStart(2, '0')}{p.year ? <em>{p.year}</em> : null}</span><span className="kind">{T(p.kind)}</span></motion.div>
    <div className="ptitle" style={{ '--n': Math.max(...T(p.name).split(' ').map((w) => w.length)), '--l': T(p.name).includes(' ') ? 2 : 1 } as React.CSSProperties}><span className="wm" aria-hidden="true">{p.kanji}</span><Words as="h3" text={T(p.name)} /></div>
    <motion.p className="lede" variants={rise}>{T(p.lede)}</motion.p>
    <motion.div className="cols" variants={rise}>
      <div><h4><span>仕組</span>{lang === 'pt' ? 'Como funciona' : 'How it works'}</h4><ul className="notes">{p.notes.map((n, k) => <li key={k}><b>{NUM[k]}</b>{T(n)}</li>)}</ul></div>
      <div><h4><span>担当</span>{lang === 'pt' ? 'Minha parte' : 'My part'}</h4><p className="role">{p.role ? T(p.role) : ''}</p>
        <h4><span>道具</span>Stack</h4><div className="chips">{p.stack.split(',').map((x) => <span key={x}>{x.trim()}</span>)}</div></div>
    </motion.div>
    {p.links.length > 0 && <motion.div className="links" variants={rise}>{p.links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noopener">{T(l.label)}<i aria-hidden="true">→</i></a>)}</motion.div>}
  </>; }
  else if (s.id === 'process') body = <>
    <motion.span className="kick" variants={rise}>{lang === 'pt' ? '道, o caminho' : '道, the way'}</motion.span>
    <Words text={lang === 'pt' ? 'Do primeiro traço à experiência final.' : 'From the first stroke to the finished experience.'} />
    <motion.ol className="steps" variants={rise}>{[['一', 'Investigate', 'Investigar', 'Understand the context, the people and the problem.', 'Entender o contexto, as pessoas e o problema.'], ['二', 'Structure', 'Estruturar', 'Design the flows, the architecture and the options.', 'Desenhar fluxos, arquitetura e possibilidades.'], ['三', 'Build', 'Construir', 'Develop, test and refine every detail.', 'Desenvolver, testar e refinar cada detalhe.']].map((x) =>
      <li key={x[0]}><b>{x[0]}</b><span><strong>{lang === 'pt' ? x[2] : x[1]}</strong>{lang === 'pt' ? x[4] : x[3]}</span></li>)}</motion.ol>
  </>;
  else if (s.id === 'journey') body = <>
    <motion.span className="kick" variants={rise}>{lang === 'pt' ? '歩み, a trajetória' : '歩み, the path so far'}</motion.span>
    <Words text={lang === 'pt' ? 'Do fechamento do mês ao código.' : 'From closing the books to writing the software.'} />
    <motion.ol className="time" variants={rise}>{journey.map((j, k) => <li key={k}><span>{T(j.when)}</span><strong>{T(j.what)}</strong>{T(j.text) && <em>{T(j.text)}</em>}</li>)}</motion.ol>
  </>;
  else if (s.id === 'tools') body = <>
    <motion.span className="kick" variants={rise}>{lang === 'pt' ? '道具, as ferramentas' : '道具, the tools'}</motion.span>
    <Words text={lang === 'pt' ? 'O que uso para dar forma.' : 'What I use to give things shape.'} />
    <motion.p className="lede" variants={rise}>{lang === 'pt' ? 'Escritas nas plaquinhas ema penduradas ao lado: as ferramentas de todo dia.' : 'Written on the ema plaques hanging beside you: the everyday tools.'}</motion.p>
  </>;
  else if (s.id === 'contact') body = <>
    <motion.span className="kick" variants={rise}>{lang === 'pt' ? '縁, um encontro' : '縁, a meeting'}</motion.span>
    <Words text={lang === 'pt' ? 'Uma boa ideia merece ganhar forma.' : 'A good idea deserves to take shape.'} />
    <motion.a className="mail" variants={rise} href={`mailto:${site.email}`}>{site.email}</motion.a>
    <motion.div className="links" variants={rise}>
      <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(site.email); } catch {} setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? (lang === 'pt' ? 'E-mail copiado' : 'Email copied') : (lang === 'pt' ? 'Copiar e-mail' : 'Copy email')}</button>
      <a href={site.github} target="_blank" rel="noopener">GitHub</a><a href={site.linkedin} target="_blank" rel="noopener">LinkedIn</a>
    </motion.div>
    <motion.p className="fin" variants={rise}>{lang === 'pt' ? '終. Continue rolando: o caminho recomeça.' : '終. Keep scrolling: the path starts again.'}</motion.p>
  </>;
  // the side goes on the words themselves: the ones that are leaving stay where they were. On a phone turned on its side the subject is still on the right (OTHER)
  const side = s.side === 'r' && OTHER > 0 ? 'l' : s.side ?? 'l';
  return <div className={'captions shot-' + s.id + ' ' + side + (ready ? ' on' : '')}>
    <i className="wash" aria-hidden="true" />
    <AnimatePresence mode="wait">
      {ready && <motion.div key={s.id + lang} ref={(e: HTMLDivElement | null) => { e?.parentElement?.style.setProperty('--h', e.offsetHeight + 'px'); }} className={'cap ' + s.id + ' ' + side + (pi >= 0 ? ' work' : '')} variants={box} initial="from" animate="in" exit="out">
        <motion.span className="vk" variants={rise} aria-hidden="true">{s.kanji}</motion.span>
        <div className="body">{body}</div>
      </motion.div>}
    </AnimatePresence>
  </div>;
}
