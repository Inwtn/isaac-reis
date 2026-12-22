'use client';
import { useSyncExternalStore } from 'react';

// Frame-rate state: read every frame by the 3D world, never triggers React renders.
export const film = {
  u: 0,          // where the camera is on its loop, 0..1, smoothed
  target: 0,     // where the scroll wants it
  vel: 0,        // scroll velocity, for motion blur and sway
  mx: 0, my: 0,  // pointer, -0.5..0.5
  narrow: false,
  write: 0,      // the brush prelude, 0..1
  moved: 0,      // when the scroll last moved (performance.now()), so heavy work can wait for a still moment
  heroReady: false, // the hero print's images are on the GPU (the loader waits for it, or the world shows through the empty canvas)
  warm: false,   // the world's shaders are compiled and its models are on the GPU: until then it draws nothing (see Warmup in World.tsx)
  veiled: true,  // the 3D world is hidden (loader, hero print on top): it does not need to render, and heavy work must not stall the print
};

// where the calligraphy brush is (screen px), written by the prelude, read by the 3D brush
export const brushState = { x: 0, y: 0, p: 0, dx: 0, dy: 1, down: false, on: false };

// UI state: few changes, React components subscribe to it.
type UI = { shot: number; lang: 'en' | 'pt'; ready: boolean; writing: boolean; sound: boolean };
let ui: UI = { shot: 0, lang: 'en', ready: false, writing: true, sound: true };
const subs = new Set<() => void>();
export const setUI = (p: Partial<UI>) => { ui = { ...ui, ...p }; subs.forEach((f) => f()); };
export const getUI = () => ui;
export function useUI<T>(sel: (s: UI) => T): T {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => sel(ui), () => sel(ui));
}
