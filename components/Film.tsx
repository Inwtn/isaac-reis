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
import { KeyLine } from './world/KeyLine';
import { film, setUI, getUI } from '@/lib/store';
import { gpu } from '@/lib/idle';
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
/* While the loader or the opaque hero print covers the world, the world does not render at all: it is the heaviest work
   of the page, for nothing. Until it is warm (Warmup in World.tsx) it must not even draw one frame: that frame would
   compile every shader in one go and freeze the loader for seconds. */
type Loop = 'never' | 'demand' | 'always';
function useVeil() {
  const [loop, set] = useState<Loop>('never');
  useEffect(() => { const id = setInterval(() => set(!film.warm ? 'never' : film.veiled ? 'demand' : 'always'), 80); return () => clearInterval(id); }, []);
  return loop;
}
/* The resolution follows the machine, by the median frame of the world itself (frames behind the veil do not count, nor the
   short while the world and the dragon are drawn together, unless that crawls). Slower than 43 fps it goes down a step;
   steady at full speed it climbs back one. A step it fell from twice is not tried again, and if two steps down change
   nothing (a screen or a battery saver that runs at 30) it goes back up and stays: the resolution was not the problem.
   Changing it rebuilds every buffer, a small pause, so it takes two slow measures in a row to do it. */
const MAX_DPR = () => Math.min(window.devicePixelRatio || 1, 1.5), START_DPR = () => Math.min(MAX_DPR(), 1.25);
function Pace({ set }: { set: (d: number) => void }) {
  const q = useRef({ t: [] as number[], good: 0, bad: 0, falls: 0, cap: 9, was: 0, idle: 0, from: 0, now: START_DPR(), off: false }).current;
  useFrame((_, dt) => {
    if (q.off) return;
    if (film.veiled || document.hidden || dt > 0.25) { q.t.length = 0; return; }
    if (q.t.push(dt * 1000) < 45) return;
    const ms = q.t.sort((a, b) => a - b)[22], both = film.write < 0.6; q.t.length = 0; if (both && ms < 40) return;
    const top = MAX_DPR(), steps = [0.7, 0.85, 1, 1.25, 1.5].filter((s) => s < top - 0.02).concat(top), k = steps.findIndex((s) => s > q.now - 0.02), go = (d: number) => { q.now = d; q.good = q.bad = 0; set(d); };
    if (q.was) { q.idle = ms > q.was * 0.94 ? q.idle + 1 : 0; q.was = 0; if (q.idle > 1) { q.off = true; go(q.from); return; } }
    if (ms > 23) { q.good = 0; if (++q.bad < 2 || k < 1) return; if (!q.idle) q.from = q.now; q.was = ms; if (++q.falls > 1) q.cap = steps[k - 1]; go(steps[k - 1]); }
    else { q.bad = 0; if (ms < 17.5 && k + 1 < steps.length && steps[k + 1] <= q.cap) { if (++q.good > 4) go(steps[k + 1]); } else q.good = 0; }
  });
  return null;
}
import { Calligraphy } from './ui/Calligraphy';
import { InkHand } from './ui/InkHand';

export type Go = (i: number) => void;

// The scroll is split in two: a prelude where the brush writes (camera still), then the film itself.
const PRE = 0.2;
const toScroll = (u: number) => PRE + u * (1 - PRE);         // camera position -> scroll fraction
const wrap = (x: number) => ((x % 1) + 1) % 1;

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
  // resolution follows the machine (see Pace): it starts modest, a slow GPU drops down to 0.7x instead of choking, a fast one climbs
  const [dpr, setDpr] = useState(START_DPR), loop = useVeil();
  // smooth edges on 1x screens only (denser ones do not need it), decided once: a machine that is asked to slow down must not get more work
  const [msaa] = useState(() => ((window.devicePixelRatio || 1) > 1 ? 0 : 4));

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
      const ink = inkRef.current; if (ink) { ink.dis = tune.smoke; ink.frame(now); }
    };
    void loopBase;
    gsap.ticker.add(follow);

    const onMove = (e: PointerEvent) => {
      film.mx = e.clientX / innerWidth - 0.5; film.my = e.clientY / innerHeight - 0.5;
      const p = inkRef.current?.ptr; if (p) { p.x = e.clientX / innerWidth; p.y = 1 - e.clientY / innerHeight; p.moved = true; }
    };
    const onDown = (e: PointerEvent) => { if (!getUI().ready || (e.target as HTMLElement).closest('a,button,.loader')) return; inkRef.current?.burst(e.clientX / innerWidth, 1 - e.clientY / innerHeight); };
    const onResize = () => { film.narrow = innerWidth <= 820; inkRef.current?.resize(); ScrollTrigger.refresh(); };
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
  const enter = useCallback(() => {
    // the opening must play smoothly: the background painting waits until the ink has parted onto the dragon
    film.moved = performance.now() + 3500;
    flute?.start(); setUI({ ready: true });
    const ink = inkRef.current;
    if (ink?.ok) { ink.churn(1500); setTimeout(() => ink.open(), 1500); }
    setTimeout(() => lenisRef.current?.start(), ink?.ok ? 1700 : 200);
  }, []);

  return <>
    <div className="stage" aria-hidden="true">
      <Canvas frameloop={loop} dpr={dpr} shadows="percentage" gl={{ antialias: false, stencil: false, powerPreference: 'high-performance' }} camera={{ fov: 44, near: 0.5, far: 3000, position: [0, 4, 0] }} flat>
        <Pace set={setDpr} />
        <World />
        <PostTune vig={vigRef} noise={noiseRef} />
        {perf && <Perf position="top-left" minimal style={{ top: "10vh", left: 8 }} />}
        <EffectComposer ref={(c: unknown) => { gpu.composer = c as typeof gpu.composer; }} multisampling={msaa}>
          <KeyLine />
          <OldFilm />
          <Vignette ref={vigRef} eskil={false} offset={0.22} darkness={tune.vignette} />
          <Noise ref={noiseRef} premultiply={false} blendFunction={BlendFunction.MULTIPLY} opacity={tune.grain} />
        </EffectComposer>
      </Canvas>
      <DragonHero />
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
