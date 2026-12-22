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
// flat arrays: this is asked about a million times while the valley is built
const col3 = (pts: P[], table: Int16Array) => ({ x: Float64Array.from(pts, (p) => p.x), z: Float64Array.from(pts, (p) => p.z), w: Float64Array.from(pts, (p) => p.w), table });
type Curve = ReturnType<typeof col3>;
const railC = col3(rail, lut(rail)), riverC = col3(river, lut(river));
/** distance to the curve minus its half width there (negative: inside) */
function gap(c: Curve, x: number, z: number) {
  const X = c.x, Z = c.z, W = c.w, a = (Math.atan2(z, x) / TAU + 1) % 1; let best = Infinity, bi = 0, i = c.table[Math.floor(a * 1024) & 1023] - 36; if (i < 0) i += N;
  for (let k = 0; k < 37; k++) { const dx = X[i] - x, dz = Z[i] - z, d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } i += 2; if (i >= N) i -= N; }
  let out = Infinity, p = bi - 2; if (p < 0) p += N;
  for (let k = 0; k < 4; k++) {
    const q = p + 1 === N ? 0 : p + 1, px = X[p], pz = Z[p], ex = X[q] - px, ez = Z[q] - pz; let t = ((x - px) * ex + (z - pz) * ez) / (ex * ex + ez * ez || 1); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = px + ex * t - x, dz = pz + ez * t - z, d = Math.sqrt(dx * dx + dz * dz) - (W[p] + (W[q] - W[p]) * t); if (d < out) out = d; p = q;
  }
  return out;
}
export const pathGap = (x: number, z: number) => gap(railC, x, z);
export const waterGap = (x: number, z: number) => gap(riverC, x, z);

/** ground height, from the distance to the path (p) and to the water (r) when the caller already knows them */
export function heightAt(x: number, z: number, p = pathGap(x, z), r = waterGap(x, z)) {
  let flat = 1; for (const t of things) { const dx = Math.abs(t.x - x), dz = Math.abs(t.z - z), R = t.r + 16; if (dx < R && dz < R) { const d = Math.sqrt(dx * dx + dz * dz); if (d < R) flat = Math.min(flat, sstep(t.r + 2, R, d)); } }
  const away = sstep(26, 105, p) * sstep(5, 45, r) * flat;
  let h = GROUND + (fbm(x * 0.045, z * 0.045, 3) - 0.5) * 1.5 * sstep(3, 16, p) * flat;
  h += away * Math.pow(fbm(x * 0.0085 + 3, z * 0.0085 + 8), 1.7) * 34;
  h -= 0.1 * (1 - sstep(1.2, 2.6, p));
  return mix(h, WATER - 1.3, sstep(2.6, -2.4, r));
}

/** cosines and sines of a whole turn cut in n */
const turn = (n: number) => [Float64Array.from({ length: n }, (_, a) => Math.cos((a / n) * TAU)), Float64Array.from({ length: n }, (_, a) => Math.sin((a / n) * TAU))];
/** the triangles of a strip of a x r points: every sector is the same net, so they all share one (also on the GPU) */
function grid(a: number, r: number) {
  const o = new Uint16Array(a * (r - 1) * 6); let n = 0; for (let i = 0; i < a; i++) for (let j = 0; j < r - 1; j++) { const k = i * r + j; o[n++] = k; o[n++] = k + r; o[n++] = k + 1; o[n++] = k + 1; o[n++] = k + r; o[n++] = k + r + 1; }
  return new THREE.BufferAttribute(o, 1);
}

/* ---------- the valley floor: rings round the origin, dense where the camera travels, in sectors so that only the ones in view are drawn ---------- */
export const SECTORS = 40;
export function groundSectors(shade: (x: number, z: number) => number) {
  const rad: number[] = []; for (let r = 4; r < 132; r += 14) rad.push(r); for (let r = 132; r < 312; r += 1.7) rad.push(r); for (let r = 312; r <= 470; r += 9) rad.push(r);
  const A = 24, total = SECTORS * A, R = rad.length, H = new Float32Array(total * R), D = new Float32Array(total * R * 3), have = new Uint8Array(total), [C, S] = turn(total), index = grid(A, R);
  const column = (q: number) => { const a = (q + total) % total; if (have[a]) return a; have[a] = 1; const c = C[a], s = S[a];
    for (let j = 0; j < R; j++) { const x = c * rad[j], z = s * rad[j], k = a * R + j, p = pathGap(x, z), r = waterGap(x, z); H[k] = heightAt(x, z, p, r); D[k * 3] = p; D[k * 3 + 1] = r; D[k * 3 + 2] = shade(x, z); } return a; };
  const P = (a: number, j: number, v: THREE.Vector3) => { const aa = column(a); return v.set(C[aa] * rad[j], H[aa * R + j], S[aa] * rad[j]); };
  const n = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
  return (s: number) => {
    const V = (A + 1) * R, pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), d = new Float32Array(V * 3);
    for (let i = 0; i <= A; i++) for (let j = 0; j < R; j++) {
      const a = s * A + i, k = i * R + j; P(a, j, v1).toArray(pos, k * 3); const src = ((a % total) * R + j) * 3;
      P(a + 1, j, v1); P(a - 1, j, v2); P(a, Math.min(R - 1, j + 1), v3); P(a, Math.max(0, j - 1), v4);
      n.crossVectors(v1.sub(v2), v3.sub(v4)).normalize(); if (n.y < 0) n.negate(); n.toArray(nor, k * 3);
      d[k * 3] = D[src]; d[k * 3 + 1] = D[src + 1]; d[k * 3 + 2] = D[src + 2];
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aD', new THREE.BufferAttribute(d, 3)); g.setIndex(index); g.computeBoundingSphere(); return g;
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
// a little to the left of the way the opening looks, so that it is still in the frame at the tools and the contact
const fd0 = Math.atan2(ft.x, ft.z) + 0.1;
export const FUJI = new THREE.Vector3(f0.x + Math.sin(fd0) * 790, 0, f0.z + Math.cos(fd0) * 790);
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
  const R = rad.length, per = A / WEDGES, cols: (Float32Array | undefined)[] = [], [C, S] = turn(A), index = grid(per, R);
  const col = (q: number) => { const a = (q + A) % A; if (cols[a]) return cols[a]!; const c = C[a], s = S[a], h = new Float32Array(R); for (let j = 0; j < R; j++) h[j] = peak(c * rad[j], s * rad[j]); return (cols[a] = h); };
  const P = (a: number, j: number, v: THREE.Vector3) => { const q = (a + A) % A; return v.set(C[q] * rad[j], col(a)[j], S[q] * rad[j]); };
  const n = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
  return (w: number) => {
    const pos = new Float32Array((per + 1) * R * 3), nor = new Float32Array((per + 1) * R * 3);
    for (let i = 0; i <= per; i++) for (let j = 0; j < R; j++) { const a = w * per + i, k = i * R + j; P(a, j, v1).toArray(pos, k * 3); P(a + 1, j, v1); P(a - 1, j, v2); P(a, Math.min(R - 1, j + 1), v3); P(a, Math.max(0, j - 1), v4); n.crossVectors(v1.sub(v2), v3.sub(v4)).normalize(); if (n.y < 0) n.negate(); n.toArray(nor, k * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(index); g.computeBoundingSphere(); return g; };
}
