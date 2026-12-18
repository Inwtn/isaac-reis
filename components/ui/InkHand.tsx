'use client';
import { useEffect, useRef } from 'react';
import { getUI } from '@/lib/store';

/*
  Hold the mouse down and write on the screen with a sumi brush.
  The stroke is ~18 bristles, each with its own ink: fast strokes are thin, slow ones fat; the brush runs dry
  as it travels (the white streaks of kasure) and is loaded again on every press.
  A few seconds after the last stroke the ink soaks away, so the page never stays scribbled on.
*/

const N = 18;

export function InkHand() {
  const cv = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (matchMedia('(pointer: coarse)').matches) return; // on touch, dragging is scrolling
    const c = cv.current!, g = c.getContext('2d')!;
    let W = 0, H = 0, dpr = 1;
    const size = () => {
      const old = document.createElement('canvas'); old.width = c.width; old.height = c.height; if (c.width) old.getContext('2d')!.drawImage(c, 0, 0);
      dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; c.width = W * dpr; c.height = H * dpr;
      if (old.width && old.height && c.width && c.height) g.drawImage(old, 0, 0, c.width, c.height); // a zero-size window (minimized) has nothing to keep
    };
    size(); addEventListener('resize', size);

    type Hair = { o: number; w: number; load: number; dry: number; px: number; py: number };
    let hairs: Hair[] = [], down = false, x = 0, y = 0, r = 8, last = 0, travelled = 0, fading = 0, raf = 0, id = -1;

    const press = (e: PointerEvent) => {
      if (e.button !== 0 || !getUI().ready || getUI().writing) return;
      if ((e.target as HTMLElement).closest('a,button,input,textarea,select,[role=button],.loader,.shots,.top,.index,.hud .reel')) return;
      e.preventDefault(); // no text selection while writing
      down = true; id = e.pointerId; x = e.clientX; y = e.clientY; travelled = 0; fading = 0; last = performance.now();
      r = 3; // the tip touches first, then the brush presses down
      hairs = Array.from({ length: N }, (_, i) => {
        const o = (i / (N - 1)) * 2 - 1 + (Math.random() - 0.5) * 0.08;
        return { o, w: 0.5 + Math.random() * 0.6, load: 0.75 + Math.random() * 0.25, dry: (0.0006 + Math.random() * 0.0014) * (1 + Math.abs(o) * 1.6), px: x, py: y };
      });
      document.documentElement.classList.add('inking');
    };

    const move = (e: PointerEvent) => {
      if (!down || e.pointerId !== id) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of evs.length ? evs : [e]) stroke(ev.clientX, ev.clientY, ev.timeStamp || performance.now(), ev.pressure);
    };

    const stroke = (nx: number, ny: number, t: number, pressure: number) => {
      const dx = nx - x, dy = ny - y, d = Math.hypot(dx, dy); if (d < 0.8) return;
      const dt = Math.max(4, t - last), speed = d / dt; // px per ms
      const pen = pressure && pressure !== 0.5 ? pressure : 0;
      const want = pen ? 3 + pen * 22 : Math.max(1.8, Math.min(11, 11 - speed * 5));
      r += (want - r) * Math.min(1, 0.03 * d);
      const nxv = -dy / d, nyv = dx / d;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalCompositeOperation = 'source-over'; g.lineCap = 'butt'; g.lineJoin = 'round'; g.strokeStyle = '#141210';
      for (const h of hairs) {
        h.load = Math.max(0, h.load - h.dry * d);
        const tx = nx + nxv * h.o * r, ty = ny + nyv * h.o * r;
        // solid ink while the hair is wet; once it runs dry it only touches the paper now and then (kasure)
        if (h.load > 0.25 || Math.random() < h.load * 3) {
          g.lineWidth = Math.max(0.7, (r * 2 / N) * 1.7 * h.w * (0.55 + h.load * 0.6));
          g.beginPath(); g.moveTo(h.px, h.py); g.lineTo(tx, ty); g.stroke();
        }
        h.px = tx; h.py = ty;
      }
      x = nx; y = ny; last = t; travelled += d;
    };

    const lift = (e: PointerEvent) => {
      if (!down || e.pointerId !== id) return;
      down = false; last = performance.now(); document.documentElement.classList.remove('inking');
    };

    // the ink soaks into the paper and disappears a while after the last stroke
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (down) return;
      const idle = performance.now() - last;
      if (idle < 3500 || fading > 90) return;
      fading++;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out';
      g.fillStyle = `rgba(0,0,0,${fading < 90 ? 0.06 : 1})`; g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-over';
      if (fading === 90) { g.clearRect(0, 0, c.width, c.height); fading = 91; }
    };
    raf = requestAnimationFrame(tick);

    addEventListener('pointerdown', press); addEventListener('pointermove', move); addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
    return () => {
      cancelAnimationFrame(raf); removeEventListener('resize', size);
      removeEventListener('pointerdown', press); removeEventListener('pointermove', move); removeEventListener('pointerup', lift); removeEventListener('pointercancel', lift);
    };
  }, []);

  return <canvas ref={cv} className="inkhand" aria-hidden="true" />;
}
