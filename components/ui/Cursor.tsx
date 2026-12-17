'use client';
import { useEffect, useRef } from 'react';

// The arrow is hidden; a drop of vermilion and a thin ink ring take its place. Over anything clickable the ring opens.
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia('(pointer: coarse)').matches) return;
    document.documentElement.classList.add('nocursor');
    let x = -100, y = -100, rx = -100, ry = -100, raf = 0;
    const mv = (e: PointerEvent) => { x = e.clientX; y = e.clientY; const t = e.target as HTMLElement; ring.current?.classList.toggle('hot', !!t.closest('a,button,[role=button]')); };
    const dn = () => ring.current?.classList.add('down'), up = () => ring.current?.classList.remove('down');
    const f = () => { rx += (x - rx) * 0.18; ry += (y - ry) * 0.18;
      if (dot.current) dot.current.style.transform = `translate(${x}px,${y}px)`; if (ring.current) ring.current.style.transform = `translate(${rx}px,${ry}px)`; raf = requestAnimationFrame(f); };
    addEventListener('pointermove', mv); addEventListener('pointerdown', dn); addEventListener('pointerup', up); raf = requestAnimationFrame(f);
    return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', mv); removeEventListener('pointerdown', dn); removeEventListener('pointerup', up); document.documentElement.classList.remove('nocursor'); };
  }, []);
  return <><div ref={ring} className="cur-ring" aria-hidden="true"><i /></div><div ref={dot} className="cur-dot" aria-hidden="true" /></>;
}
