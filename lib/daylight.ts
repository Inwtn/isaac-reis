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
  { u: 0.0, top: '#6f9cc0', mid: '#f0cfc2', low: '#fbb088', fog: '#e6c3ac', grade: '#fff8f2', sun: 300, night: 0 },     // dawn
  { u: 0.17, top: '#3f86b4', mid: '#c2dcdf', low: '#f8dfb2', fog: '#dfd9c4', grade: '#ffffff', sun: 290, night: 0 },   // morning
  { u: 0.6, top: '#2f7bb0', mid: '#b4d8e0', low: '#f6e8c2', fog: '#d8dcca', grade: '#ffffff', sun: 290, night: 0 },    // day
  { u: 0.72, top: '#7891a3', mid: '#efc98f', low: '#f5a458', fog: '#e6b47c', grade: '#fff2dc', sun: 215, night: 0 },   // golden hour
  { u: 0.8, top: '#3d4470', mid: '#c77f70', low: '#ee7a42', fog: '#b0716a', grade: '#f0cdbb', sun: 95, night: 0.4 },   // sunset
  { u: 0.86, top: '#1a2450', mid: '#46507f', low: '#9a6b7c', fog: '#4c4f78', grade: '#aaa9cf', sun: -60, night: 0.85 }, // dusk
  { u: 0.9, top: '#0f1a42', mid: '#26386c', low: '#4a5f94', fog: '#2f3f70', grade: '#8d98c8', sun: -160, night: 1 },    // night
  { u: 0.985, top: '#0f1a42', mid: '#26386c', low: '#4a5f94', fog: '#2f3f70', grade: '#8d98c8', sun: -160, night: 1 },
  { u: 1.0, top: '#6f9cc0', mid: '#f0cfc2', low: '#fbb088', fog: '#e6c3ac', grade: '#fff8f2', sun: 300, night: 0 },     // dawn again
];
// every colour is parsed the normal way (sRGB in, linear for the shaders); only the grade is a plain multiplier
const raw = (h: string) => new THREE.Color().setRGB(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, THREE.LinearSRGBColorSpace);
const lin = (h: string) => new THREE.Color(h);
const C = KEYS.map((k) => ({ top: lin(k.top), mid: lin(k.mid), low: lin(k.low), fog: new THREE.Color(k.fog), grade: raw(k.grade) }));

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
