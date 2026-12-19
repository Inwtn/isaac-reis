import * as THREE from 'three';
import { at, right, spot } from './path';
import { shots, shotMid } from './content';

/* A river that keeps the camera company: it runs beside the path all the way round the loop, on the right-hand
   side (the side kept clear of the shot subjects that stand close to the path), swinging nearer and further and
   narrowing and widening as it goes. Beside it, under the camera, a trodden path of earth and stepping stones.
   Both are painted into one top-down mask the ground shader reads: red = water, green = the path. */

export const EXTENT = 900; // the ground plane spans -EXTENT..EXTENT in x and z
const N = 720;
const base = (u: number) => 15 + Math.sin(u * Math.PI * 6) * 4 + Math.sin(u * Math.PI * 14 + 1) * 1.5;
const half = (u: number) => 5 + Math.sin(u * Math.PI * 10 + 1) * 1.8 + Math.sin(u * Math.PI * 4) * 1.2;

// the things that stand beside the path (as placed in components/world/World.tsx): the river bends round them
const sideOf = (i: number) => (shots[i].side === 'l' ? 1 : -1);
const things: { x: number; z: number; r: number }[] = [];
shots.forEach((s, i) => {
  const m = shotMid(i), sd = sideOf(i);
  const add = (q: { x: number; z: number }, r: number) => things.push({ x: q.x, z: q.z, r });
  if (s.id === 'process') add(spot(m, sd * 16, 0.014), 15);
  else if (s.id === 'tools') add(spot(m, sd * 22, 0.024), 12);
  else if (s.id === 'journey') for (let k = 0; k < 4; k++) add(spot(s.a + (s.b - s.a) * (0.15 + k * 0.24), (k % 2 ? -1 : 1) * 7.5, 0.004), 3);
  else if (!['open', 'about', 'gate', 'contact'].includes(s.id)) add(spot(m, sd * 10, 0.01), 6);
});
/** river centreline and half width, sampled round the loop */
const raw = Array.from({ length: N }, (_, i) => {
  const u = i / N, p = at(u), r = right(u), w = half(u); let o = base(u);
  // move out, a step at a time, until nothing stands in the water
  for (let k = 0; k < 40 && things.some((t) => Math.hypot(p.x + r.x * o - t.x, p.z + r.z * o - t.z) < t.r + w + 2); k++) o += 1;
  return { o, p, r, w };
});
// smooth the bends so the detours are gentle curves, not kinks
export const river = raw.map((_, i) => {
  let o = 0, n = 0; for (let k = -18; k <= 18; k++) { const q = raw[(i + k + N) % N]; const wt = 19 - Math.abs(k); o += Math.max(q.o, raw[i].o * 0.999) * wt; n += wt; }
  const { p, r, w } = raw[i]; o /= n; return { x: p.x + r.x * o, z: p.z + r.z * o, w };
});

/** how far a ground point lies outside the water (negative = in the river) */
export function riverGap(x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i < N; i += 2) { const q = river[i]; const d = Math.hypot(q.x - x, q.z - z) - q.w; if (d < best) best = d; }
  return best;
}

/** the top-down mask: red = water (soft edged), green = the trodden path under the camera */
export function groundMask() {
  const S = 2048, k = S / (EXTENT * 2), c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
  x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; x.lineJoin = 'round';
  const P = (px: number, pz: number): [number, number] => [(px + EXTENT) * k, (pz + EXTENT) * k];
  // the river, one short stroke per sample so its width can change. The strokes are drawn sharp and the banks are
  // feathered afterwards with ONE blur of the finished layer: a canvas filter set while stroking re-blurs the whole
  // canvas for every stroke (720 of them took ~2 s on the main thread and froze the opening)
  const w = document.createElement('canvas'); w.width = w.height = S; const wx = w.getContext('2d')!;
  wx.lineCap = 'round'; wx.lineJoin = 'round'; wx.strokeStyle = 'rgb(255,0,0)';
  for (let i = 0; i < N; i++) { const a = river[i], b = river[(i + 1) % N]; wx.lineWidth = (a.w + b.w) * k; wx.beginPath(); wx.moveTo(...P(a.x, a.z)); wx.lineTo(...P(b.x, b.z)); wx.stroke(); }
  x.filter = 'blur(2px)'; x.drawImage(w, 0, 0);
  // the path: the camera's own track, about 4 units wide (one stroke, so its own blur costs one pass)
  x.filter = 'blur(1px)'; x.strokeStyle = 'rgb(0,255,0)'; x.lineWidth = 4.2 * k; x.beginPath();
  for (let i = 0; i <= N; i++) { const p = at(i / N); const [px, pz] = P(p.x, p.z); if (i) x.lineTo(px, pz); else x.moveTo(px, pz); }
  x.stroke(); x.filter = 'none'; w.width = w.height = 0;
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8;
  return t;
}
