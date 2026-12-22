import { at, right, spot } from './path';
import { shots, shotMid } from './content';

/* A river that keeps the camera company: it runs beside the path all the way round the loop, on the right-hand
   side (the side kept clear of the shot subjects that stand close to the path), swinging nearer and further and
   narrowing and widening as it goes. Beside it, under the camera, a trodden path of earth and stepping stones.
   The land is carved from this curve (lib/terrain.ts), which also says how far any point is from the water. */

const N = 720;
const base = (u: number) => 15 + Math.sin(u * Math.PI * 6) * 4 + Math.sin(u * Math.PI * 14 + 1) * 1.5;
const half = (u: number) => 5 + Math.sin(u * Math.PI * 10 + 1) * 1.8 + Math.sin(u * Math.PI * 4) * 1.2;

// the things that stand beside the path (as placed in components/world/World.tsx): the river bends round them
/** where the subject of a shot stands: to the right of the path, and how far ahead (in u) of the middle of its shot. The
    words are always on the left of the frame and the subject always on the right, at the same place from one to the next */
export const STAND: Record<'work' | 'process' | 'tools', [side: number, ahead: number]> = { work: [8.5, 0.0175], process: [14.8, 0.033], tools: [13.5, 0.027] };
export const things: { x: number; z: number; r: number }[] = [];
shots.forEach((s, i) => {
  const m = shotMid(i);
  const add = (q: { x: number; z: number }, r: number) => things.push({ x: q.x, z: q.z, r });
  if (s.id === 'process') add(spot(m, ...STAND.process), 13);
  else if (s.id === 'tools') add(spot(m, ...STAND.tools), 12);
  else if (s.id === 'journey') for (let k = 0; k < 4; k++) add(spot(s.a + (s.b - s.a) * (0.15 + k * 0.24), (k % 2 ? -1 : 1) * 7.5, 0.004), 3);
  else if (!['open', 'about', 'gate', 'contact'].includes(s.id)) add(spot(m, ...STAND.work), 6);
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
