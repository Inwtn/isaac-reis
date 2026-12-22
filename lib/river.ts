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
/** the garden and the ema rack change sides with their words (`side` in lib/content.ts). A phone has its words below, not
    beside, so there everything stays on the right and the gaze never has to cross the path */
export const OTHER = typeof innerWidth !== 'undefined' && innerWidth <= 820 ? 1 : -1;
/** a squarer screen sees less to the sides: what stands on the left goes that much further away, and is whole again */
const AWAY = typeof innerWidth !== 'undefined' ? Math.min(1.45, Math.max(1, 1.77 / (innerWidth / innerHeight))) : 1;
/** where the subject of a shot stands: beside the path (+ is right), and how far ahead (in u) of the middle of its shot.
    The projects are all alike: words on the left of the frame, scroll on the right, at the same place from one to the next */
export const STAND: Record<'work' | 'process' | 'tools', [side: number, ahead: number]> = { work: [8.5, 0.0175], process: OTHER > 0 ? [14.8, 0.033] : [-19.5, 0.028 * AWAY], tools: OTHER > 0 ? [11.6, 0.0232] : [-14.4, 0.0245 * AWAY] };
/** the lanterns that mark the years, left and right of the path (in the middle of the shot none is right behind the words) */
export const yearAt = (s: { a: number; b: number }, k: number) => s.a + (s.b - s.a) * ((OTHER > 0 ? 0.15 : 0.03) + k * 0.24) + 0.004;
export const things: { x: number; z: number; r: number }[] = [];
shots.forEach((s, i) => {
  const m = shotMid(i);
  const add = (q: { x: number; z: number }, r: number) => things.push({ x: q.x, z: q.z, r });
  if (s.id === 'process') add(spot(m, ...STAND.process), 13);
  else if (s.id === 'tools') add(spot(m, ...STAND.tools), 10);
  else if (s.id === 'journey') for (let k = 0; k < 4; k++) add(spot(yearAt(s, k), k % 2 ? -7.5 : 7.5, 0), 3);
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
