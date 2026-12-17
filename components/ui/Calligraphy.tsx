'use client';
import { useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { film, useUI, getUI, brushState } from '@/lib/store';
import { Painter, strokesFromLatin, strokesFromPaths, type Stroke } from '@/lib/brush';
import { layoutName } from '@/lib/latin';
import { KANA } from '@/lib/kana';
import { HERO } from '../hero/DragonHero';

const Brush3D = dynamic(() => import('./Brush3D'), { ssr: false });

/* The prelude, driven by the scroll: a brush paints the name stroke by stroke, then アイザック in the stroke
   order of a calligrapher, and stamps the seal. film.write goes 0..1 with the scroll; scrolling back unpaints. */
export function Calligraphy({ nameEl }: { nameEl: () => HTMLElement | null }) {
  const cv = useRef<HTMLCanvasElement>(null), seal = useRef<HTMLDivElement>(null);
  const ready = useUI((s) => s.ready);
  useEffect(() => {
    if (!ready) return; const c = cv.current!; let painter: Painter | null = null, raf = 0, last = -1;
    const dpr = Math.min(devicePixelRatio || 1, 1.75);
    const build = () => {
      const W = innerWidth, H = innerHeight; c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px';
      const h = nameEl(); const narrow = W <= 820;
      let nx = W * 0.07, ny = H * 0.2, fs = Math.min(W * 0.105, 200);
      if (h) { const r = h.getBoundingClientRect(); nx = r.left; ny = r.top - fs * 0.02; fs = parseFloat(getComputedStyle(h).fontSize); }
      const name = strokesFromLatin(layoutName(['Isaac', 'Almeida'], nx, ny, fs * 0.98, 0.42));
      const ks = narrow ? W * 0.16 : Math.min(H * 0.118, W * 0.075); const kx = narrow ? W * 0.74 : W * 0.66, ky = narrow ? H * 0.12 : H * 0.12;
      const kana: Stroke[] = []; [...'アイザック'].forEach((ch, i) => kana.push(...strokesFromPaths(KANA[ch], kx - ks / 2, ky + i * ks * 0.92, ks)));
      const scale = (s: Stroke): Stroke => ({ ...s, pts: s.pts.map(([x, y]) => [x * dpr, y * dpr]), w: s.w.map((v) => v * dpr) });
      painter = new Painter(c, [...name, ...kana].map(scale), 5); last = -1;
      if (seal.current) { seal.current.style.left = kx - ks * 0.22 + 'px'; seal.current.style.top = ky + 5 * ks * 0.92 + ks * 0.15 + 'px'; seal.current.style.width = seal.current.style.height = ks * 0.44 + 'px'; seal.current.style.fontSize = ks * 0.3 + 'px'; }
    };
    build();
    const frame = () => {
      const w = Math.max(0, (film.write - HERO) / (1 - HERO)), prog = Math.min(1, w / 0.9);
      if (painter && Math.abs(prog - last) > 0.0004) { last = prog; const st = painter.render(prog);
        Object.assign(brushState, { x: st.x / dpr, y: st.y / dpr, p: st.p, dx: st.dx, dy: st.dy, down: st.down, on: getUI().shot === 0 && prog > 0.0005 && prog < 0.9995 }); }
      else if (getUI().shot !== 0) brushState.on = false;
      seal.current?.classList.toggle('stamped', w > 0.94 && getUI().shot === 0);
      const vis = getUI().shot === 0 ? '1' : '0'; if (c.style.opacity !== vis) c.style.opacity = vis;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    let rz = 0; const onR = () => { clearTimeout(rz); rz = window.setTimeout(build, 300); }; addEventListener('resize', onR);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', onR); };
  }, [ready, nameEl]);
  return <>
    <canvas ref={cv} className="calli" aria-hidden="true" />
    <div ref={seal} className="hanko" aria-hidden="true">技</div>
    {ready && <Brush3D />}
  </>;
}
