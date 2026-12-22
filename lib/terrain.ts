import * as THREE from 'three';
import { at, tangent } from './path';
import { river, things } from './river';

/* The land itself, as real geometry. One height function (heightAt) says how high the ground is anywhere in the valley:
   flat along the path and under the shot props, carved down where the river runs, rolling up into hills away from them.
   Everything that stands on the ground asks it, so nothing floats. Beyond the hills a second height field makes the
   mountains, with Mount Fuji standing where both the opening and the last shot look. */

export const GROUND = -1.6, WATER = -2.3;
const TAU = Math.PI * 2, N = river.length;

export const rng = (seed: number) => { let s = seed % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const hash = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export const fbm = (x: number, y: number, oct = 4) => { let v = 0, a = 0.5, m = 0; for (let i = 0; i < oct; i++) { v += a * noise(x, y); m += a; x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; a *= 0.5; } return v / m; };
export const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// the path and the river are both closed curves round the origin: the nearest stretch is found from the angle
type P = { x: number; z: number; w: number };
const rail: P[] = Array.from({ length: N }, (_, i) => { const p = at(i / N); return { x: p.x, z: p.z, w: 0 }; });
const lut = (pts: P[]) => { const t = new Int16Array(1024); for (let k = 0; k < 1024; k++) { const a = (k / 1024) * TAU, cx = Math.cos(a), cz = Math.sin(a); let b = -2, bi = 0; pts.forEach((p, i) => { const d = (p.x * cx + p.z * cz) / Math.hypot(p.x, p.z); if (d > b) { b = d; bi = i; } }); t[k] = bi; } return t; };
const railLut = lut(rail), riverLut = lut(river);
/** distance to the curve minus its half width there (negative: inside) */
function gap(pts: P[], table: Int16Array, x: number, z: number) {
  const a = (Math.atan2(z, x) / TAU + 1) % 1, i0 = table[Math.floor(a * 1024) & 1023]; let best = Infinity, bi = 0;
  for (let k = -36; k <= 36; k += 2) { const i = (i0 + k + N) % N, p = pts[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; bi = i; } }
  let out = Infinity;
  for (let k = -2; k < 2; k++) {
    const p = pts[(bi + k + N) % N], q = pts[(bi + k + 1 + N) % N], ex = q.x - p.x, ez = q.z - p.z;
    const t = Math.min(1, Math.max(0, ((x - p.x) * ex + (z - p.z) * ez) / (ex * ex + ez * ez || 1)));
    out = Math.min(out, Math.hypot(p.x + ex * t - x, p.z + ez * t - z) - mix(p.w, q.w, t));
  }
  return out;
}
export const pathGap = (x: number, z: number) => gap(rail, railLut, x, z);
export const waterGap = (x: number, z: number) => gap(river, riverLut, x, z);

/** ground height; `out` receives the distance to the path and to the water, which the ground shader also needs */
export function heightAt(x: number, z: number, out?: { p: number; r: number }) {
  const p = pathGap(x, z), r = waterGap(x, z); if (out) { out.p = p; out.r = r; }
  let flat = 1; for (const t of things) { const d = Math.hypot(t.x - x, t.z - z); if (d < t.r + 16) flat = Math.min(flat, sstep(t.r + 2, t.r + 16, d)); }
  const away = sstep(26, 105, p) * sstep(5, 45, r) * flat;
  let h = GROUND + (fbm(x * 0.045, z * 0.045, 3) - 0.5) * 1.5 * sstep(3, 16, p) * flat;
  h += away * Math.pow(fbm(x * 0.0085 + 3, z * 0.0085 + 8), 1.7) * 34;
  h -= 0.1 * (1 - sstep(1.2, 2.6, p));
  return mix(h, WATER - 1.3, sstep(2.6, -2.4, r));
}

/* ---------- the valley floor: rings round the origin, dense where the camera travels, in sectors so that only the ones in view are drawn ---------- */
export const SECTORS = 40;
export function groundSectors(shade: (x: number, z: number) => number) {
  const rad: number[] = []; for (let r = 4; r < 132; r += 14) rad.push(r); for (let r = 132; r < 312; r += 1.7) rad.push(r); for (let r = 312; r <= 470; r += 9) rad.push(r);
  const A = 24, total = SECTORS * A, R = rad.length, H = new Float32Array(total * R), D = new Float32Array(total * R * 3), have = new Uint8Array(total), o = { p: 0, r: 0 };
  const column = (q: number) => { const a = (q + total) % total; if (have[a]) return a; have[a] = 1; const c = Math.cos((a / total) * TAU), s = Math.sin((a / total) * TAU);
    for (let j = 0; j < R; j++) { const x = c * rad[j], z = s * rad[j], k = a * R + j; H[k] = heightAt(x, z, o); D[k * 3] = o.p; D[k * 3 + 1] = o.r; D[k * 3 + 2] = shade(x, z); } return a; };
  const P = (a: number, j: number, v: THREE.Vector3) => { const aa = column(a), t = (aa / total) * TAU; return v.set(Math.cos(t) * rad[j], H[aa * R + j], Math.sin(t) * rad[j]); };
  const n = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
  return (s: number) => {
    const V = (A + 1) * R, pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), d = new Float32Array(V * 3), idx: number[] = [];
    for (let i = 0; i <= A; i++) for (let j = 0; j < R; j++) {
      const a = s * A + i, k = i * R + j; P(a, j, v1).toArray(pos, k * 3); const src = ((a % total) * R + j) * 3;
      P(a + 1, j, v1); P(a - 1, j, v2); P(a, Math.min(R - 1, j + 1), v3); P(a, Math.max(0, j - 1), v4);
      n.crossVectors(v1.sub(v2), v3.sub(v4)).normalize(); if (n.y < 0) n.negate(); n.toArray(nor, k * 3);
      d[k * 3] = D[src]; d[k * 3 + 1] = D[src + 1]; d[k * 3 + 2] = D[src + 2];
      if (i < A && j < R - 1) idx.push(k, k + R, k + 1, k + 1, k + R, k + R + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aD', new THREE.BufferAttribute(d, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
  };
}

/** the water: a ribbon along the river, a little wider than its bed. uv = across (-1..1), along (world units) */
export function riverGeometry() {
  const X = 6, pos: number[] = [], uv: number[] = [], idx: number[] = []; let run = 0;
  for (let i = 0; i <= N; i++) {
    const p = river[i % N], q = river[(i + 1) % N], o = river[(i - 1 + N) % N]; let tx = q.x - o.x, tz = q.z - o.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    if (i) { const b = river[i - 1]; run += Math.hypot(p.x - b.x, p.z - b.z); }
    for (let k = 0; k <= X; k++) { const s = (k / X) * 2 - 1, w = p.w + 2.4; pos.push(p.x - tz * s * w, WATER, p.z + tx * s * w); uv.push(s * w / p.w, run); if (i < N && k < X) { const a = i * (X + 1) + k; idx.push(a, a + X + 1, a + 1, a + 1, a + X + 1, a + X + 2); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

/* ---------- the mountains ---------- */
const f0 = at(0), ft = tangent(0);
export const FUJI = new THREE.Vector3(f0.x + ft.x * 790, 0, f0.z + ft.z * 790);
function peak(x: number, z: number) {
  const r = Math.hypot(x, z), fd = Math.hypot(x - FUJI.x, z - FUJI.z);
  // ridges: folded noise, sharp at the crest, each octave only roughening the high ground of the one before
  let v = 0, a = 0.55, w = 1, px = x * 0.0052 + 7, pz = z * 0.0052 + 2; const wx = fbm(x * 0.004, z * 0.004, 2) - 0.5; px += wx * 1.4; pz -= wx * 1.1;
  for (let i = 0; i < 6; i++) { let n = 1 - Math.abs(noise(px, pz) * 2 - 1); n *= n; v += n * a * w; w = Math.min(1, n * 1.5); a *= 0.5; px = px * 2.07 + 3.1; pz = pz * 2.07 + 1.7; }
  const big = 0.55 + 0.75 * fbm(x * 0.0028 + 20, z * 0.0028, 2);
  const m = sstep(415, 690, r) * mix(0.16, 1, sstep(190, 520, fd));
  let h = -6 + sstep(400, 520, r) * 12 + m * v * big * 175; if (h > 84) h = 84 + (h - 84) * 0.42; // no needles
  // Fuji: the long concave slope, a small broken crater on top, shallow gullies down the sides
  const t = Math.max(0, 1 - fd / 430), ang = Math.atan2(z - FUJI.z, x - FUJI.x);
  let c = 292 * Math.pow(t, 2.15); const crater = 214 + noise(ang * 3 + 9, 1) * 9; c = Math.min(c, crater) + (Math.abs(noise(ang * 9, fd * 0.006) * 2 - 1) - 0.5) * 9 * Math.min(1, t * 3) * sstep(10, 60, fd);
  if (t > 0) h = Math.max(h, c - 4) ;
  return h;
}
export const WEDGES = 36;
export function mountainWedge() {
  const A = 1080, rad: number[] = []; for (let r = 400; r < 760; r += 8.5) rad.push(r); for (let r = 760; r <= 1240; r += 13) rad.push(r);
  const R = rad.length, per = A / WEDGES, cols: (Float32Array | undefined)[] = [];
  const col = (q: number) => { const a = (q + A) % A; if (cols[a]) return cols[a]!; const t = (a / A) * TAU, c = Math.cos(t), s = Math.sin(t), h = new Float32Array(R); for (let j = 0; j < R; j++) h[j] = peak(c * rad[j], s * rad[j]); return (cols[a] = h); };
  const P = (a: number, j: number, v: THREE.Vector3) => { const t = (((a + A) % A) / A) * TAU; return v.set(Math.cos(t) * rad[j], col(a)[j], Math.sin(t) * rad[j]); };
  const n = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
  return (w: number) => {
    const pos = new Float32Array((per + 1) * R * 3), nor = new Float32Array((per + 1) * R * 3), idx: number[] = [];
    for (let i = 0; i <= per; i++) for (let j = 0; j < R; j++) { const a = w * per + i, k = i * R + j; P(a, j, v1).toArray(pos, k * 3); P(a + 1, j, v1); P(a - 1, j, v2); P(a, Math.min(R - 1, j + 1), v3); P(a, Math.max(0, j - 1), v4); n.crossVectors(v1.sub(v2), v3.sub(v4)).normalize(); if (n.y < 0) n.negate(); n.toArray(nor, k * 3); if (i < per && j < R - 1) idx.push(k, k + R, k + 1, k + 1, k + R, k + R + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g; };
}
