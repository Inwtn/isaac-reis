import * as THREE from 'three';

/* The hour of the day along the film. One lap of the camera is one day: dawn at the opening, full day through
   the projects, a golden hour over the process, sunset and dusk on the journey, night (lanterns, fireflies, a
   moon) over the tools and the contact. Every value is keyed on the camera's position on the loop (0..1).
   The shaders read the shared uniforms below, so one update per frame recolours the whole world. */

type Key = {
  u: number;
  top: string; mid: string; low: string; // the sky dome, from zenith to horizon
  fog: string;                           // haze the far things dissolve into
  grade: string;                         // the light over everything (a multiply in the film pass)
  sun: number;                           // sun height (world units)
  night: number;                         // 0 day .. 1 night: moon, stars, fireflies, lit lanterns
};

const KEYS: Key[] = [
  { u: 0.0, top: '#c9c4cc', mid: '#efd9cc', low: '#f6c9a9', fog: '#efd6c2', grade: '#fff2ea', sun: 70, night: 0 },     // dawn
  { u: 0.17, top: '#d8d3c7', mid: '#f0e4cf', low: '#f7dcb6', fog: '#eadcc3', grade: '#ffffff', sun: 150, night: 0 },   // morning
  { u: 0.6, top: '#cfd6d8', mid: '#eee6d4', low: '#f4e2c2', fog: '#e8dcc6', grade: '#fffdf8', sun: 180, night: 0 },    // day
  { u: 0.72, top: '#d6c5b0', mid: '#f2cf9e', low: '#f6b06e', fog: '#efc796', grade: '#fff0d6', sun: 90, night: 0 },    // golden hour
  { u: 0.8, top: '#5e5a7a', mid: '#c98a78', low: '#ec8452', fog: '#c08a7c', grade: '#e8c3b0', sun: 18, night: 0.35 }, // sunset
  { u: 0.86, top: '#1d2343', mid: '#3a3c62', low: '#7a5a6c', fog: '#4a4a66', grade: '#6c6c96', sun: -40, night: 0.85 }, // dusk
  { u: 0.9, top: '#0e1430', mid: '#1b2347', low: '#2e3558', fog: '#2b3150', grade: '#3e4670', sun: -60, night: 1 },    // night
  { u: 0.985, top: '#0e1430', mid: '#1b2347', low: '#2e3558', fog: '#2b3150', grade: '#3e4670', sun: -60, night: 1 },
  { u: 1.0, top: '#c9c4cc', mid: '#efd9cc', low: '#f6c9a9', fog: '#efd6c2', grade: '#fff2ea', sun: 70, night: 0 },     // dawn again
];
// shaders here write their colours as they are (no colour management), so their colours are kept as raw 0..1 values;
// the fog feeds three's own materials, which do manage colour, so it is parsed the normal way
const raw = (h: string) => new THREE.Color().setRGB(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, THREE.LinearSRGBColorSpace);
const C = KEYS.map((k) => ({ top: raw(k.top), mid: raw(k.mid), low: raw(k.low), fog: new THREE.Color(k.fog), grade: raw(k.grade) }));

/** shared by every shader that changes with the hour */
export const DAY = {
  uSkyTop: { value: new THREE.Color() },
  uSkyMid: { value: new THREE.Color() },
  uSkyLow: { value: new THREE.Color() },
  uNight: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 0.2, 1) },
};
export const day = { fog: new THREE.Color(), grade: new THREE.Color(1, 1, 1), sun: 150, night: 0 };

const S = (x: number) => x * x * (3 - 2 * x);
/** set the hour for a camera position on the loop */
export function setHour(u: number) {
  const f = ((u % 1) + 1) % 1;
  let i = 0; while (i < KEYS.length - 2 && f > KEYS[i + 1].u) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = S(Math.min(1, Math.max(0, (f - a.u) / (b.u - a.u || 1))));
  DAY.uSkyTop.value.copy(C[i].top).lerp(C[i + 1].top, t);
  DAY.uSkyMid.value.copy(C[i].mid).lerp(C[i + 1].mid, t);
  DAY.uSkyLow.value.copy(C[i].low).lerp(C[i + 1].low, t);
  day.fog.copy(C[i].fog).lerp(C[i + 1].fog, t);
  day.grade.copy(C[i].grade).lerp(C[i + 1].grade, t);
  day.sun = a.sun + (b.sun - a.sun) * t;
  day.night = a.night + (b.night - a.night) * t; DAY.uNight.value = day.night;
}
