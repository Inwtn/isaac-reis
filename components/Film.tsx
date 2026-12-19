'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { EffectComposer, Noise, Vignette } from '@react-three/postprocessing';
import { BlendFunction } from 'postprocessing';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { World } from './world/World';
import { OldFilm } from './world/OldFilm';
import { film, setUI, getUI } from '@/lib/store';
import { shots, shotMid } from '@/lib/content';
import { Ink } from '@/lib/ink';
import { flute } from '@/lib/audio';
import { Hud } from './ui/Hud';
import { Captions } from './ui/Captions';
import { TopBar } from './ui/TopBar';
import { Loader } from './ui/Loader';
import { Index } from './ui/Index';
import { DragonHero } from './hero/DragonHero';
import { DevTools } from './dev/DevTools';
import { tune, flag } from '@/lib/tune';
import { useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import dynamicImport from 'next/dynamic';
const Perf = dynamicImport(() => import('r3f-perf').then((m) => m.Perf), { ssr: false });

/* post settings follow the tune store (leva can change them live) */
function PostTune({ vig, noise }: { vig: { current: unknown }; noise: { current: unknown } }) {
  useFrame(() => {
    const v = vig.current as { darkness?: number } | null; if (v && v.darkness !== tune.vignette) v.darkness = tune.vignette;
    const n = noise.current as { blendMode?: { opacity: { value: number } } } | null; if (n?.blendMode) n.blendMode.opacity.value = tune.grain;
  });
  return null;
}
/* While the loader or the opaque hero print covers the world, the world does not render at all (it was drawing every
   frame behind the dragon, the heaviest GPU work of the opening, for nothing). One frame every 2 s keeps its buffers
   on the GPU, so the take-off cut, which turns it back on under the ink, does not stall. */
function Veil() {
  const setFrameloop = useThree((s) => s.setFrameloop), invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let on: boolean | null = null, n = 0;
    const id = setInterval(() => {
      const want = !film.veiled;
      if (want !== on) { on = want; setFrameloop(want ? 'always' : 'demand'); }
      if (!want && n++ % 20 === 0) invalidate();
    }, 100);
    return () => clearInterval(id);
  }, [setFrameloop, invalidate]);
  return null;
}
import { Calligraphy } from './ui/Calligraphy';
import { InkHand } from './ui/InkHand';

export type Go = (i: number) => void;

// The scroll is split in two: a prelude where the brush writes (camera still), then the film itself.
const PRE = 0.2;
const toScroll = (u: number) => PRE + u * (1 - PRE);         // camera position -> scroll fraction
const wrap = (x: number) => ((x % 1) + 1) % 1;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export default function Film() {
  const track = useRef<HTMLDivElement>(null);
  const inkCv = useRef<HTMLCanvasElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const inkRef = useRef<Ink | null>(null);
  const snapping = useRef(false);
  const kind = useRef(0);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const vigRef = useRef<any>(null), noiseRef = useRef<any>(null);
  const perf = typeof window !== 'undefined' && flag('perf');
  // resolution follows the machine: a slow GPU (a 4K screen, a laptop on battery) drops to 1x instead of choking
  const [dpr, setDpr] = useState(() => Math.min(1.5, window.devicePixelRatio || 1));

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    // the film always starts at the dragon: the browser must not put the scroll back where the last visit left it
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    film.narrow = innerWidth <= 820;
    const lenis = new Lenis({ infinite: true, syncTouch: true, lerp: 0.08, wheelMultiplier: 0.75, touchMultiplier: 1.3 });
    lenisRef.current = lenis;
    lenis.on('scroll', () => { film.moved = performance.now(); ScrollTrigger.update(); });
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick); gsap.ticker.lagSmoothing(0);

    const reel = gsap.fromTo('.reel i', { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { trigger: track.current, start: 0, end: () => lenis.limit, scrub: true } });

    // after the reader stops, settle on a composed frame: the next shot if they pushed past the middle, else this one
    let lastMove = 0, dir = 1;
    lenis.on('scroll', (l: Lenis) => { if (snapping.current) return; if (Math.abs(l.velocity) > 0.05) { lastMove = performance.now(); dir = Math.sign(l.velocity) || dir; } });
    const settle = () => {
      if ((window as unknown as { __nosnap?: boolean }).__nosnap || snapping.current || !lenis.limit || performance.now() - lastMove < 180 || Math.abs(lenis.velocity) > 0.3 || lenis.isStopped) return;
      const f = wrap(lenis.animatedScroll / lenis.limit);
      if (f < PRE) return; // inside the brush prelude the reader holds the brush: no snapping
      const u = (f - PRE) / (1 - PRE); const i = shots.findIndex((s) => u >= s.a && u < s.b); if (i < 0) return;
      const m = shotMid(i); let target = m;
      if (Math.abs(u - m) > 0.004) target = dir > 0 ? (u > m ? shotMid((i + 1) % shots.length) + (i + 1 >= shots.length ? 1 : 0) : m) : (u < m ? (i === 0 ? -1 : shotMid(i - 1)) : m);
      if (target === -1) { snapTo(PRE * 0.999, f); return; }
      if (Math.abs(target - u) < 0.0015) return;
      snapTo(toScroll(target), f);
    };
    const snapTo = (to: number, f: number) => {
      let d = to - f; if (d > 0.5) d -= 1; if (d < -0.5) d += 1;
      snapping.current = true;
      lenis.scrollTo(lenis.animatedScroll + d * lenis.limit, { duration: Math.min(2.6, 1.1 + Math.abs(d) * 16), easing: ease, onComplete: () => { snapping.current = false; } });
      setTimeout(() => { snapping.current = false; }, 3000);
    };

    // the camera and the brush follow the scroll with a little lag, like a dolly on rails
    let last = performance.now(), loopBase = 0, written = false, prevRaw = 0;
    const follow = () => {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (lenis.limit > 0) {
        let raw = lenis.animatedScroll / lenis.limit;
        // the prelude (hero print + brush) plays once. Coming round the loop from the last shot, the reader would
        // land in it again, on an empty frame with a caption about a brush that has already written: skip it and
        // carry on straight into the opening shot (the camera is in the same place, so the jump does not show)
        if (written && raw > prevRaw && Math.floor(raw) > Math.floor(prevRaw) && raw - Math.floor(raw) < PRE) {
          const skip = (Math.floor(raw) + PRE + 0.002 - raw) * lenis.limit;
          lenis.scrollTo(lenis.targetScroll + skip, { immediate: true, force: true });
          raw = lenis.animatedScroll / lenis.limit;
        }
        prevRaw = raw;
        const lap = Math.floor(raw), f = raw - lap;
        if (f >= PRE) written = true;
        const wantW = f < PRE ? f / PRE : 1, wantU = lap + (f < PRE ? 0 : (f - PRE) / (1 - PRE));
        film.write += (wantW - film.write) * (1 - Math.exp(-dt * 6));
        if (Math.abs(wantU - film.u) > 0.5) film.u = wantU; // crossed the seam of the loop
        film.target = wantU; film.u += (wantU - film.u) * (1 - Math.exp(-dt * 3));
        loopBase = lap;
        const writing = f < PRE * 0.985; if (writing !== getUI().writing) setUI({ writing });
        // the caption follows the camera itself (not separate scroll triggers), so the two never disagree,
        // also across the seam of the loop and while the prelude plays again after the last shot
        const cu = film.u - Math.floor(film.u);
        let shot = f < PRE ? 0 : shots.findIndex((s) => cu >= s.a && cu < s.b);
        if (shot < 0) shot = shots.length - 1;
        if (shot !== getUI().shot) setUI({ shot });
      }
      film.vel += ((lenis.velocity || 0) / 80 - film.vel) * (1 - Math.exp(-dt * 5)); film.vel = Math.max(-1, Math.min(1, film.vel));
      settle();
      const ink = inkRef.current; if (ink) { ink.nameOn = false; ink.dis = tune.smoke; ink.frame(now); }
    };
    void loopBase;
    gsap.ticker.add(follow);

    const onMove = (e: PointerEvent) => {
      film.mx = e.clientX / innerWidth - 0.5; film.my = e.clientY / innerHeight - 0.5;
      const p = inkRef.current?.ptr; if (p) { p.x = e.clientX / innerWidth; p.y = 1 - e.clientY / innerHeight; p.moved = true; }
    };
    const onDown = (e: PointerEvent) => { if (!getUI().ready || (e.target as HTMLElement).closest('a,button,.loader')) return; inkRef.current?.burst(e.clientX / innerWidth, 1 - e.clientY / innerHeight); };
    const onResize = () => { film.narrow = innerWidth <= 820; inkRef.current?.resize(); ScrollTrigger.refresh(); setTimeout(placeName, 300); };
    const onKey = (e: KeyboardEvent) => { if (!getUI().ready) return; if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); go(getUI().shot + 1); } if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); go(getUI().shot - 1); } };
    addEventListener('pointermove', onMove); addEventListener('pointerdown', onDown); addEventListener('resize', onResize); addEventListener('keydown', onKey);
    lenis.stop();
    (window as unknown as { __at: (f: number) => void }).__at = (f: number) => lenis.scrollTo(f * lenis.limit, { immediate: true, force: true });
    return () => {
      gsap.ticker.remove(tick); gsap.ticker.remove(follow); reel.scrollTrigger?.kill(); lenis.destroy();
      removeEventListener('pointermove', onMove); removeEventListener('pointerdown', onDown); removeEventListener('resize', onResize); removeEventListener('keydown', onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (inkCv.current) inkRef.current = new Ink(inkCv.current); if (inkRef.current?.ok) inkRef.current.fill(3.2); }, []);

  const nameEl = useCallback(() => document.querySelector<HTMLElement>('.cap.open h1'), []);
  const placeName = useCallback(() => { inkRef.current?.setName(nameEl()); }, [nameEl]);

  // jumping to another shot is a hard cut: ink floods the frame, the camera moves beneath it, the ink pulls back
  const go: Go = useCallback((i: number) => {
    const lenis = lenisRef.current; if (!lenis || !lenis.limit) return;
    const n = (i + shots.length) % shots.length, ink = inkRef.current, k = kind.current++ % 3;
    const cut = () => {
      const f = wrap(lenis.animatedScroll / lenis.limit), to = n === 0 ? toScroll(shotMid(0)) : toScroll(shotMid(n));
      let d = to - f; if (d > 0.5) d -= 1; if (d < -0.5) d += 1;
      snapping.current = true; lenis.scrollTo(lenis.animatedScroll + d * lenis.limit, { immediate: true, force: true });
      film.write = n === 0 ? 1 : film.write; const raw = lenis.animatedScroll / lenis.limit; film.u = film.target = Math.floor(raw) + (wrap(raw) - PRE) / (1 - PRE);
      setTimeout(() => { snapping.current = false; }, 400);
      ink?.wash(1300, 0.01);
    };
    if (ink?.ok) { ink.cover(k, 650); setTimeout(cut, 700); } else cut();
  }, []);
  useEffect(() => { (window as unknown as { __go: Go }).__go = go; }, [go]);

  // the click that opens the film: sound starts, the ink boils into smoke, then parts
  const heroCover = useCallback(() => { const ink = inkRef.current; if (!ink?.ok) return false; ink.cover(1, 650); return true; }, []);
  const heroReveal = useCallback(() => { const ink = inkRef.current; if (ink?.ok) { ink.wash(1300, 0.01); ink.open(); } }, []);
  const enter = useCallback(() => {
    // the opening must play smoothly: the background painting waits until the ink has parted onto the dragon
    film.moved = performance.now() + 3500;
    flute?.start(); setUI({ ready: true });
    const ink = inkRef.current;
    setTimeout(placeName, 120);
    if (ink?.ok) { ink.churn(1500); setTimeout(() => ink.open(), 1500); }
    setTimeout(() => lenisRef.current?.start(), ink?.ok ? 1700 : 200);
  }, [placeName]);
  useEffect(() => { const t = setTimeout(placeName, 200); return () => clearTimeout(t); });

  return <>
    <div className="stage" aria-hidden="true">
      <Canvas dpr={dpr} gl={{ antialias: true, powerPreference: 'high-performance' }} camera={{ fov: 44, near: 0.5, far: 2400, position: [0, 4, 0] }} flat>
        <PerformanceMonitor bounds={() => [40, 58]} flipflops={3} onDecline={() => setDpr(1)} onIncline={() => setDpr(Math.min(1.5, window.devicePixelRatio || 1))} onFallback={() => setDpr(1)} />
        <Veil />
        <World />
        <PostTune vig={vigRef} noise={noiseRef} />
        {perf && <Perf position="top-left" minimal style={{ top: "10vh", left: 8 }} />}
        <EffectComposer multisampling={0}>
          <OldFilm />
          <Vignette ref={vigRef} eskil={false} offset={0.22} darkness={0.5} />
          <Noise ref={noiseRef} premultiply={false} blendFunction={BlendFunction.MULTIPLY} opacity={0.2} />
        </EffectComposer>
      </Canvas>
      <DragonHero cover={heroCover} reveal={heroReveal} />
      <canvas ref={inkCv} className="ink" />
    </div>
    <div className="track" ref={track} style={{ height: `${shots.length * 120}vh` }} />
    <Calligraphy nameEl={nameEl} />
    <InkHand />
    <TopBar go={go} />
    <Captions go={go} />
    <Index go={go} />
    <Hud go={go} />
    <Loader onEnter={enter} />
    <DevTools />
  </>;
}
