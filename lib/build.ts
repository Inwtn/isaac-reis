import * as THREE from 'three';
import { rng, noise } from './terrain';

/* The props of the valley, modelled in code. A Kit gathers all the parts of one thing into a single geometry with a
   colour per vertex, so a whole pagoda is one draw call. Extra attribute aK = (glow, sway in the wind, tile rows). */

export const INK = { vermilion: '#c2331f', lacquer: '#1c1713', wood: '#5a3520', woodPale: '#8a5f3a', gold: '#c99a3c', plaster: '#e6dcc6', stone: '#8b8a84', stoneDark: '#5c5c5a', tile: '#3c4654', jade: '#2f7a66', indigo: '#26407a', straw: '#cdb27a', paper: '#f3ead6' };
type K = { glow?: number; sway?: number };
type V3 = [number, number, number];
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), NM = new THREE.Matrix3(), A = new THREE.Vector3();

export class Kit {
  p: number[] = []; n: number[] = []; c: number[] = []; k: number[] = []; i: number[] = [];
  add(g: THREE.BufferGeometry, color: string | ((x: number, y: number, z: number) => THREE.Color), pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 | number = 1, { glow = 0, sway = 0 }: K = {}) {
    const s: V3 = typeof scale === 'number' ? [scale, scale, scale] : scale;
    M.compose(new THREE.Vector3(...pos), Q.setFromEuler(E.set(...rot)), new THREE.Vector3(...s)); NM.getNormalMatrix(M);
    if (!g.attributes.normal) g.computeVertexNormals();
    const base = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, T = g.attributes.tile, flat = typeof color === 'string' ? new THREE.Color(color) : null;
    for (let v = 0; v < P.count; v++) {
      const lx = P.getX(v), ly = P.getY(v), lz = P.getZ(v); A.set(lx, ly, lz).applyMatrix4(M); this.p.push(A.x, A.y, A.z);
      A.set(N.getX(v), N.getY(v), N.getZ(v)).applyMatrix3(NM).normalize(); this.n.push(A.x, A.y, A.z);
      const c = flat ?? (color as (x: number, y: number, z: number) => THREE.Color)(lx, ly, lz); this.c.push(c.r, c.g, c.b); this.k.push(glow, sway, T ? T.getX(v) : 0);
    }
    if (g.index) for (let v = 0; v < g.index.count; v++) this.i.push(base + g.index.getX(v)); else for (let v = 0; v < P.count; v++) this.i.push(base + v);
    return this;
  }
  box(w: number, h: number, d: number, color: string, pos: V3, rot?: V3, k?: K) { return this.add(new THREE.BoxGeometry(w, h, d), color, pos, rot, 1, k); }
  cyl(r0: number, r1: number, h: number, color: string, pos: V3, rot?: V3, seg = 16, k?: K) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg), color, pos, rot, 1, k); }
  done() {
    const g = new THREE.BufferGeometry(); const f = (a: number[], s: number) => new THREE.Float32BufferAttribute(a, s);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aK', f(this.k, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

/** a beam whose ends sweep up, thicker at the tips and cut at a slant: the lintel of a torii */
export function sweptBeam(len: number, h: number, d: number, lift: number, slant = 0.35) {
  const g = new THREE.BoxGeometry(len, h, d, 36, 1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), t = Math.abs(x) / (len / 2), y = p.getY(i); p.setY(i, y * (1 + 0.25 * t * t) + Math.pow(t, 2.6) * lift); if (t > 0.999) p.setX(i, x + Math.sign(x) * (y > 0 ? slant : -slant * 0.3)); }
  g.computeVertexNormals(); return g;
}

/** a hipped roof with the hollow slope and the lifted corners of a temple. w, d: size at the eaves; ridge: length of the top */
export function curvedRoof(w: number, d: number, h: number, lift: number, ridge = 0, thick = 0.22) {
  const X = 14, Y = 7, pos: number[] = [], tile: number[] = [], idx: number[] = [];
  const sheet = (under: boolean) => { for (let side = 0; side < 4; side++) {
    const base = pos.length / 3, along = side % 2 === 0 ? w : d, across = side % 2 === 0 ? d : w, topA = side % 2 === 0 ? ridge : 0, topC = side % 2 === 0 ? 0 : ridge;
    for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) {
      const s = j / Y, t = (i / X) * 2 - 1, a = t * (along / 2 + (topA / 2 - along / 2) * s), o = across / 2 + (topC / 2 - across / 2) * s;
      const y = h * Math.pow(s, 1.45) + lift * Math.pow(Math.abs(t), 3.4) * (1 - s) ** 2 - (under ? thick * (1 - s * 0.5) : 0);
      const ang = side * Math.PI / 2, c = Math.cos(ang), n = Math.sin(ang); pos.push(a * c + o * n, y, -a * n + o * c); tile.push(under ? 0 : a + along + 0.01);
      if (i < X && j < Y) { const q = base + j * (X + 1) + i; if (under) idx.push(q, q + X + 1, q + 1, q + 1, q + X + 1, q + X + 2); else idx.push(q, q + 1, q + X + 1, q + 1, q + X + 2, q + X + 1); }
    }
  } };
  sheet(false); const half = pos.length / 3; sheet(true);
  // close the edge of the eaves
  for (let side = 0; side < 4; side++) for (let i = 0; i < X; i++) { const a = side * (X + 1) * (Y + 1) + i, b = a + half; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tile', new THREE.Float32BufferAttribute(tile, 1)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function roof(k: Kit, w: number, d: number, h: number, lift: number, ridge: number, y: number, color = INK.tile) {
  k.add(curvedRoof(w, d, h, lift, ridge), color, [0, y, 0]);
  if (ridge > 0.1) { k.add(sweptBeam(ridge + 0.9, h * 0.1 + 0.16, 0.34, 0.12), '#2a313b', [0, y + h + 0.1, 0]); [-1, 1].forEach((s) => k.box(0.3, h * 0.2 + 0.3, 0.5, INK.lacquer, [s * (ridge / 2 + 0.4), y + h + 0.22, 0])); }
  // the four hip ridges, following the hollow of the slope
  [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz]) => { const pts: THREE.Vector3[] = []; for (let j = 0; j <= 6; j++) { const s = j / 6; pts.push(new THREE.Vector3(sx * (w / 2 + (ridge / 2 - w / 2) * s), y + h * Math.pow(s, 1.45) + lift * (1 - s) ** 2 + 0.05, sz * (d / 2) * (1 - s))); } k.add(tube(pts, () => 0.09 + w * 0.006, 5), '#2a313b'); });
}

/** a tapering tube through points, for trunks, ropes and rails */
export function tube(pts: THREE.Vector3[], rad: (t: number) => number, seg = 6) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], T = new THREE.Vector3(), U = new THREE.Vector3(0.31, 0.2, 0.93), B = new THREE.Vector3(), C = new THREE.Vector3();
  pts.forEach((p, i) => { T.copy(pts[Math.min(pts.length - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); B.crossVectors(T, U).normalize(); U.crossVectors(B, T).normalize(); const r = rad(i / (pts.length - 1));
    for (let s = 0; s <= seg; s++) { const a = (s / seg) * Math.PI * 2; C.copy(B).multiplyScalar(Math.cos(a)).addScaledVector(U, Math.sin(a)); pos.push(p.x + C.x * r, p.y + C.y * r, p.z + C.z * r); nor.push(C.x, C.y, C.z); if (i < pts.length - 1 && s < seg) { const q = i * (seg + 1) + s; idx.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** a round profile spun on its axis; seg 6 or 8 gives the faceted stone lanterns */
const lathe = (pts: [number, number][], seg: number) => { const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg); if (seg > 10) return g; const f = g.toNonIndexed(); f.computeVertexNormals(); return f; };

/** a rock: a sphere pushed about by noise and cut by a few flat planes */
export function rock(seed: number, detail = 4, w: V3 = [1, 1, 1]) {
  const r = rng(seed * 97 + 13), g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, cuts = Array.from({ length: 9 }, () => ({ n: new THREE.Vector3(r() - 0.5, r() * 0.8 - 0.1, r() - 0.5).normalize(), d: 0.62 + r() * 0.28 }));
  for (let i = 0; i < p.count; i++) { A.fromBufferAttribute(p, i); cuts.forEach((c) => { const o = A.dot(c.n) - c.d; if (o > 0) A.addScaledVector(c.n, -o * 0.92); });
    A.multiplyScalar(1 + (noise(A.x * 3 + seed, A.y * 3 + A.z * 2.3) - 0.5) * 0.16); p.setXYZ(i, A.x * w[0], Math.max(-0.25, A.y) * w[1], A.z * w[2]); }
  g.computeVertexNormals(); return g;
}
const mossy = (seed: number) => { const a = new THREE.Color('#77756f'), b = new THREE.Color('#55713a'), o = new THREE.Color(); return (x: number, y: number, z: number) => o.copy(a).lerp(b, Math.min(1, Math.max(0, (noise(x * 4 + seed, z * 4) - 0.45) * 3 + (y - 0.6) * 0.8))); };

/* ---------- the great gate ---------- */
export function torii(grand = true) {
  const k = new Kit(), red = INK.vermilion, lean = 0.028;
  [-1, 1].forEach((s) => {
    k.add(new THREE.CylinderGeometry(0.5, 0.64, 11.9, 26, 1), red, [s * 5.62, 6.5, 0], [0, 0, s * lean]);
    k.cyl(0.74, 0.8, 1.7, INK.lacquer, [s * 5.79, 1.0, 0], [0, 0, s * lean], 26); k.cyl(1.15, 1.35, 0.42, INK.stone, [s * 5.8, 0.12, 0], undefined, 26);
    k.cyl(0.68, 0.68, 0.3, INK.lacquer, [s * 5.47, 12.05, 0], undefined, 26);
    k.box(0.95, 0.24, 1.0, INK.lacquer, [s * 5.55, 10.1, 0], [0, 0, s * 0.1]);
  });
  k.box(14.6, 0.72, 0.62, red, [0, 9.62, 0]); k.add(sweptBeam(16.4, 0.62, 1.05, 0.62), red, [0, 12.5, 0]);
  k.add(sweptBeam(17.8, 0.55, 1.42, 0.86), red, [0, 13.05, 0]); k.add(sweptBeam(18.6, 0.36, 1.95, 1.0, 0.5), INK.lacquer, [0, 13.5, 0]);
  if (!grand) return k.done();
  k.box(1.9, 2.75, 0.3, INK.gold, [0, 11.0, 0]); k.box(1.6, 2.45, 0.42, INK.lacquer, [0, 11.0, 0]);
  // shimenawa: a thick straw rope with paper streamers, slung between the posts
  const rope = (o: number) => Array.from({ length: 60 }, (_, i) => { const t = i / 59, x = -5.1 + t * 10.2, sag = 8.75 - Math.sin(t * Math.PI) * 1.15, a = t * 46 + o, r = 0.12 + 0.13 * Math.sin(t * Math.PI); return new THREE.Vector3(x, sag + Math.cos(a) * r, 0.75 + Math.sin(a) * r); });
  [0, Math.PI].forEach((o) => k.add(tube(rope(o), (t) => 0.1 + 0.17 * Math.sin(t * Math.PI), 7), INK.straw));
  [-3.3, -1.1, 1.1, 3.3].forEach((x) => { const y = 8.75 - Math.sin(((x + 5.1) / 10.2) * Math.PI) * 1.15; for (let j = 0; j < 4; j++) k.box(0.42, 0.52, 0.03, INK.paper, [x + (j % 2 ? 0.2 : -0.06), y - 0.5 - j * 0.42, 0.78], [0.05, 0, j % 2 ? 0.28 : -0.28], { sway: 0.5 + j * 0.3 }); });
  [-2.2, 0, 2.2].forEach((x) => { const y = 8.75 - Math.sin(((x + 5.1) / 10.2) * Math.PI) * 1.15; k.add(new THREE.ConeGeometry(0.3, 1.25, 9), INK.straw, [x, y - 0.75, 0.75], undefined, 1, { sway: 0.6 }); });
  return k.done();
}

/* ---------- stone lantern (kasuga-dōrō): hexagonal, with a burning paper window ---------- */
export function lantern() {
  const k = new Kit(), st = INK.stone, dk = INK.stoneDark, H = 6;
  k.add(lathe([[0, 0], [1.75, 0], [1.75, 0.34], [1.5, 0.4], [1.42, 0.72], [0.95, 0.98], [0.62, 1.12]], H), dk);
  k.add(lathe([[0.55, 1.1], [0.5, 2.1], [0.62, 2.2], [0.66, 2.42], [0.5, 2.54], [0.5, 3.6], [0.66, 3.72]], 18), st);
  k.add(lathe([[0.6, 3.68], [0.95, 3.8], [1.45, 4.22], [1.5, 4.55], [1.1, 4.6], [0, 4.6]], H), dk);
  // the fire box: six posts, paper between them
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, b = a + Math.PI / 6; k.box(0.24, 1.35, 0.24, st, [Math.sin(a) * 0.98, 5.25, Math.cos(a) * 0.98], [0, a, 0]); k.box(0.78, 0.98, 0.05, '#ffb152', [Math.sin(b) * 0.78, 5.25, Math.cos(b) * 0.78], [0, b, 0], { glow: 1 }); k.box(0.06, 1, 0.08, dk, [Math.sin(b) * 0.81, 5.25, Math.cos(b) * 0.81], [0, b, 0]); k.box(0.8, 0.06, 0.08, dk, [Math.sin(b) * 0.81, 5.25, Math.cos(b) * 0.81], [0, b, 0]); }
  k.add(lathe([[0, 5.9], [1.1, 5.9], [2.05, 5.98], [2.15, 6.16], [1.5, 6.46], [0.85, 6.9], [0.42, 7.28], [0, 7.3]], H), dk);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.add(new THREE.TorusGeometry(0.2, 0.09, 6, 10, 4.2), dk, [Math.sin(a) * 2.12, 6.3, Math.cos(a) * 2.12], [0, a - Math.PI / 2, 0.4]); }
  k.add(lathe([[0.36, 7.2], [0.5, 7.36], [0.3, 7.5], [0.42, 7.7], [0.36, 7.98], [0.1, 8.3], [0, 8.42]], 14), st);
  return k.done();
}

/* ---------- buildings ---------- */
export function pagoda(floors = 5) {
  const k = new Kit(); k.box(9.6, 0.9, 9.6, INK.stone, [0, 0.45, 0]); k.box(8.4, 0.5, 8.4, INK.stoneDark, [0, 1.1, 0]); let y = 1.3;
  for (let f = 0; f < floors; f++) {
    const s = 1 - f * 0.115, w = 6 * s, h = 2.9 * (1 - f * 0.05); k.box(w, h, w, INK.plaster, [0, y + h / 2, 0]);
    for (let e = 0; e < 4; e++) { const a = e * Math.PI / 2, c = Math.cos(a), n = Math.sin(a), at = (x: number, yy: number, o: number): V3 => [x * c + (w / 2 + o) * n, yy, -x * n + (w / 2 + o) * c];
      for (let j = 0; j < 4; j++) k.box(0.34 * s, h, 0.3, INK.vermilion, at((j / 3 - 0.5) * (w - 0.1), y + h / 2, 0), [0, a, 0]);
      k.box(w + 0.2, 0.26, 0.3, INK.vermilion, at(0, y + h - 0.12, 0.04), [0, a, 0]); k.box(w + 0.2, 0.2, 0.3, INK.vermilion, at(0, y + 0.15, 0.04), [0, a, 0]);
      k.box(w * 0.27, h * 0.66, 0.1, INK.wood, at(0, y + h * 0.42, 0.06), [0, a, 0]); [-1, 1].forEach((q) => k.box(w * 0.2, h * 0.36, 0.08, '#ffc070', at(q * w * 0.31, y + h * 0.52, 0.05), [0, a, 0], { glow: 0.55 }));
      // the balcony rail
      if (f) { k.box(w + 1.5, 0.12, 0.12, INK.vermilion, at(0, y + 0.72, 0.74), [0, a, 0]); k.box(w + 1.5, 0.08, 0.08, INK.vermilion, at(0, y + 0.42, 0.74), [0, a, 0]); for (let j = 0; j <= 6; j++) k.box(0.09, 0.75, 0.09, INK.vermilion, at((j / 6 - 0.5) * (w + 1.4), y + 0.38, 0.74), [0, a, 0]); }
      for (let j = 0; j < 5; j++) k.box(0.22, 0.4, 1.3, INK.wood, at((j / 4 - 0.5) * (w - 0.3), y + h + 0.12, 0.5), [0, a, 0]);
    }
    if (f) k.box(w + 1.7, 0.16, w + 1.7, INK.wood, [0, y + 0.02, 0]);
    y += h + 0.1; roof(k, w + 5.4 * s + 0.6, w + 5.4 * s + 0.6, 1.9, 0.85, f === floors - 1 ? 0 : 0.01, y); y += 1.15;
  }
  // sōrin: the bronze mast with its nine rings
  y += 0.7; k.cyl(0.08, 0.12, 6.4, INK.gold, [0, y + 3.2, 0], undefined, 8); k.box(0.8, 0.4, 0.8, INK.gold, [0, y + 0.1, 0]); for (let j = 0; j < 9; j++) k.add(new THREE.TorusGeometry(0.44 - j * 0.022, 0.06, 6, 16), INK.gold, [0, y + 1.2 + j * 0.36, 0], [Math.PI / 2, 0, 0]); k.add(new THREE.SphereGeometry(0.2, 10, 8), INK.gold, [0, y + 6.3, 0]);
  return k.done();
}
export function hall(seed: number) {
  const r = rng(seed * 31 + 7), k = new Kit(), w = 13 + r() * 4, d = 8.5, h = 4.2, y = 1.5;
  k.box(w + 3.4, 0.24, d + 3.4, INK.woodPale, [0, y - 0.12, 0]); for (let i = 0; i <= 6; i++) for (let j = -1; j <= 1; j += 2) { k.cyl(0.18, 0.2, y, INK.wood, [(i / 6 - 0.5) * (w + 2.8), y / 2 - 0.1, j * (d / 2 + 1.4)], undefined, 8); }
  k.box(w, h, d, INK.plaster, [0, y + h / 2, 0]); const n = 6;
  for (const s of [-1, 1]) { for (let i = 0; i <= n; i++) k.cyl(0.21, 0.21, h, INK.vermilion, [(i / n - 0.5) * w, y + h / 2, s * d / 2], undefined, 10);
    for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * w, ww = w / n - 0.6; k.box(ww, h * 0.6, 0.12, i === 2 || i === 3 ? INK.wood : '#ffc777', [x, y + h * 0.42, s * (d / 2 + 0.03)], undefined, { glow: i === 2 || i === 3 ? 0 : 0.5 }); if (i !== 2 && i !== 3) { for (let q = 1; q < 4; q++) k.box(0.06, h * 0.6, 0.16, INK.wood, [x - ww / 2 + (q / 4) * ww, y + h * 0.42, s * (d / 2 + 0.05)]); for (let q = 1; q < 4; q++) k.box(ww, 0.06, 0.16, INK.wood, [x, y + h * 0.12 + q * h * 0.15, s * (d / 2 + 0.05)]); } }
    k.box(w + 0.6, 0.34, 0.4, INK.vermilion, [0, y + h - 0.2, s * d / 2]); k.box(w + 3.2, 0.12, 0.12, INK.vermilion, [0, y + 0.95, s * (d / 2 + 1.6)]); for (let i = 0; i <= 12; i++) k.box(0.1, 0.95, 0.1, INK.vermilion, [(i / 12 - 0.5) * (w + 3.1), y + 0.48, s * (d / 2 + 1.6)]); }
  for (let i = 0; i < 4; i++) k.box(3.4, 0.3, 0.55, INK.stone, [0, y - 0.3 - i * 0.36, d / 2 + 2.0 + i * 0.5]);
  roof(k, w + 5.2, d + 5.2, 4.6, 1.0, w * 0.56, y + h + 0.1);
  return k.done();
}
/** the arched vermilion bridge */
export function bridge(span: number) {
  const k = new Kit(), W = 3.4, rise = span * 0.17, Y = (t: number) => 0.35 + Math.sin(t * Math.PI) * rise, n = 26;
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = Math.atan2(Math.cos(t * Math.PI) * Math.PI * rise, span); k.box(span / n + 0.03, 0.16, W, i % 2 ? '#8d6240' : INK.woodPale, [(t - 0.5) * span, Y(t), 0], [0, 0, a]); }
  for (const s of [-1, 1]) {
    const arc = (dy: number) => Array.from({ length: 25 }, (_, i) => new THREE.Vector3((i / 24 - 0.5) * span, Y(i / 24) + dy, s * (W / 2 + 0.05)));
    k.add(tube(arc(1.25), () => 0.13, 8), INK.vermilion); k.add(tube(arc(0.68), () => 0.085, 6), INK.vermilion); k.add(tube(arc(-0.16), () => 0.24, 6), INK.vermilion);
    for (let i = 0; i <= 8; i++) { const t = i / 8, end = i % 4 === 0; k.cyl(end ? 0.17 : 0.1, end ? 0.17 : 0.1, end ? 1.75 : 1.25, INK.vermilion, [(t - 0.5) * span, Y(t) + (end ? 0.8 : 0.62), s * (W / 2 + 0.05)], undefined, 10); if (end) { k.add(new THREE.SphereGeometry(0.23, 12, 8), INK.gold, [(t - 0.5) * span, Y(t) + 1.82, s * (W / 2 + 0.05)], undefined, [1, 1.25, 1]); } }
    for (const q of [0.3, 0.7]) k.cyl(0.2, 0.22, rise + 3.2, INK.vermilion, [(q - 0.5) * span, Y(q) - (rise + 3.2) / 2, s * (W / 2 - 0.3)], undefined, 10);
  }
  return k.done();
}
/** the frame a project's scroll hangs in: posts on stone feet, a tie beam, a small tiled roof */
export function scrollFrame() {
  const k = new Kit();
  for (const s of [-1, 1]) { k.box(0.5, 13.4, 0.5, INK.wood, [s * 3.75, 7, 0]); k.add(rock(s + 5, 2, [0.85, 0.7, 0.85]), INK.stone, [s * 3.75, 0.1, 0]); k.box(0.22, 1.7, 0.22, INK.wood, [s * 3.1, 12.75, 0], [0, 0, s * 0.85]); k.box(0.6, 0.18, 0.6, INK.gold, [s * 3.75, 12.6, 0]); k.box(0.3, 0.3, 2.0, INK.wood, [s * 3.75, 13.75, 0]); }
  k.box(8.9, 0.46, 0.42, INK.wood, [0, 13.35, 0]); k.box(7.6, 0.22, 0.3, INK.wood, [0, 12.75, 0]); roof(k, 10.6, 3.5, 1.35, 0.42, 7.4, 13.9);
  k.box(8.2, 0.3, 1.2, INK.stoneDark, [0, 0.02, 0]);
  return k.done();
}
/** the shrine rack the ema plaques hang on: four across and three down, with a last bar for the omamori */
export function emaRack() {
  const k = new Kit();
  for (const x of [-7.3, 7.3]) { k.box(0.52, 13.6, 0.52, INK.vermilion, [x, 6.8, 0]); k.box(0.7, 1.1, 0.7, INK.lacquer, [x, 0.55, 0]); k.cyl(0.8, 0.95, 0.35, INK.stone, [x, 0.05, 0]); k.box(0.34, 0.34, 2.6, INK.vermilion, [x, 13.3, 0]); }
  for (const y of [12.35, 9.35, 6.35, 3.35]) { k.box(15.2, 0.26, 0.3, INK.wood, [0, y, 0]); for (const x of [-7.3, 7.3]) k.box(0.7, 0.4, 0.42, INK.lacquer, [x, y, 0]); }
  k.box(0.22, 12.4, 0.22, INK.wood, [0, 6.4, -0.16]);
  roof(k, 18, 5, 1.8, 0.7, 13.6, 13.5); return k.done();
}
/** one ema: a five sided board, 3.2 wide, thick enough to catch the light; its face carries the painted name */
export function emaBoard() { const s = new THREE.Shape(); s.moveTo(-1.6, -1.15); s.lineTo(1.6, -1.15); s.lineTo(1.6, 0.55); s.lineTo(0, 1.05); s.lineTo(-1.6, 0.55); s.closePath(); const k = new Kit(); k.add(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }), '#a98556', [0, 0, -0.06]); [-0.35, 0.35].forEach((x) => k.cyl(0.03, 0.03, 0.75, INK.vermilion, [x * 0.6, 1.1, 0.03], [0, 0, x], 5)); return k.done(); }
export function omamori(color: string) {
  const s = new THREE.Shape(); s.moveTo(-0.45, -0.7); s.lineTo(0.45, -0.7); s.lineTo(0.45, 0.4); s.lineTo(0.24, 0.66); s.lineTo(-0.24, 0.66); s.lineTo(-0.45, 0.4); s.closePath(); const k = new Kit();
  k.add(new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2 }), color, [0, -0.95, -0.07]); k.box(0.3, 0.86, 0.03, INK.paper, [0, -1.02, 0.14]); k.box(0.92, 0.1, 0.3, INK.gold, [0, -0.55, 0]);
  k.add(new THREE.TorusGeometry(0.13, 0.045, 6, 12), INK.gold, [0.12, -0.32, 0.08]); k.add(new THREE.TorusGeometry(0.13, 0.045, 6, 12), INK.gold, [-0.12, -0.32, 0.08]); k.cyl(0.025, 0.025, 0.4, INK.gold, [0, -0.1, 0], undefined, 5); return k.done();
}
/** three stones of the garden, growing with each step, and their sign posts */
export function gardenStones(stones: number[][]) {
  const k = new Kit(); stones.forEach(([x, z, h, w], i) => { k.add(rock(i * 7 + 3, 4, [w, h, w * 0.86]), mossy(i), [x, 0, z], [0, i * 1.3, 0]); k.add(rock(i * 5 + 40, 3, [w * 0.5, h * 0.36, w * 0.45]), mossy(i + 3), [x + w * 0.95, 0, z + w * 0.35], [0, i, 0]);
    k.box(0.16, 1.5, 0.16, INK.wood, [x, 0.7, z + w + 1.6]); k.box(1.32, 1.62, 0.12, INK.wood, [x, 1.9, z + w + 1.6]); });
  for (const s of [-1, 1]) { k.box(27.6, 0.34, 0.5, INK.wood, [0, 0.05, s * 7.6]); k.box(0.5, 0.34, 15.6, INK.wood, [s * 13.6, 0.05, 0]); } return k.done();
}
export function crane() {
  const k = new Kit(), w = '#f4f0e6', b = INK.lacquer; const bodyPts = [[0, 0, -1.1], [0, 0.06, -0.5], [0, 0.04, 0.2], [0, 0.02, 0.8], [0, 0.12, 1.5], [0, 0.2, 2.1]].map((p) => new THREE.Vector3(...(p as V3)));
  k.add(tube(bodyPts, (t) => [0.05, 0.3, 0.34, 0.16, 0.09, 0.07][Math.round(t * 5)], 8), w); k.add(new THREE.ConeGeometry(0.05, 0.6, 5), '#6a6350', [0, 0.18, 2.4], [Math.PI / 2, 0, 0]); k.add(new THREE.SphereGeometry(0.09, 6, 5), INK.vermilion, [0, 0.27, 2.05]); [-0.08, 0.08].forEach((x) => k.cyl(0.025, 0.02, 1.7, b, [x, -0.02, -1.9], [Math.PI / 2, 0, 0], 4));
  // wings: a plate from the shoulder to black tips; `sway` holds the distance from the body, which the shader flaps
  for (const s of [-1, 1]) { const X = 8, pos: number[] = [], idx: number[] = []; for (let i = 0; i <= X; i++) { const t = i / X, x = s * (0.15 + t * 3.3), c = 0.95 * (1 - t * 0.55), o = 0.25 - t * t * 0.9; pos.push(x, 0.12, o + c * 0.5, x, 0.12, o - c * 0.6); if (i < X) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const W = new THREE.Color(w), B = new THREE.Color(b); k.add(g, (x, _y, z) => (Math.abs(x) > 2.4 || z < -0.35 ? B : W)); }
  return k.done();
}

/* ---------- trees ---------- */
export type Species = 'sakura' | 'plum' | 'maple' | 'pine' | 'bamboo';
const LOOK: Record<Exclude<Species, 'bamboo'>, { bark: string; leaf: string[]; pad: number; squash: number; cards: number; size: number; spread: number; rise: number }> = {
  sakura: { bark: '#3d2a26', leaf: ['#e58ba0', '#f3b3c0', '#fbd9dc'], pad: 2.5, squash: 0.72, cards: 74, size: 1.55, spread: 0.95, rise: 0.42 },
  plum: { bark: '#2c1f1f', leaf: ['#b3263c', '#d8455a', '#ef8896'], pad: 1.7, squash: 0.8, cards: 40, size: 1.15, spread: 0.85, rise: 0.6 },
  maple: { bark: '#33241c', leaf: ['#a82414', '#d0401c', '#e87b2c'], pad: 2.4, squash: 0.62, cards: 70, size: 1.5, spread: 1.05, rise: 0.36 },
  pine: { bark: '#4a3022', leaf: ['#1d3a2c', '#2c5638', '#4f7a48'], pad: 2.7, squash: 0.26, cards: 72, size: 1.5, spread: 1.05, rise: 0.22 },
};
/** a tree about 13 units tall: the trunk forks and forks again, and the last twigs carry round clumps of painted sprigs */
export function tree(kind: Exclude<Species, 'bamboo'>, seed: number) {
  const L = LOOK[kind], r = rng(seed * 131 + 17), wood = new Kit(), pads: { c: THREE.Vector3; s: number }[] = [], X = new THREE.Vector3();
  const limb = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, lvl: number) => {
    const pts = [from.clone()], d = dir.clone(), n = lvl === 0 ? 8 : 5, twist = (lvl === 0 ? 0.34 : 0.3) * (kind === 'pine' ? 1.35 : 1);
    for (let i = 0; i < n; i++) { d.x += (r() - 0.5) * twist; d.z += (r() - 0.5) * twist; d.y += lvl === 0 ? 0.05 : (r() - 0.45) * 0.14; d.normalize(); pts.push(pts[i].clone().addScaledVector(d, len / n)); }
    const end = lvl === 3 ? 0.35 : 0.62; wood.add(tube(pts, (t) => rad * (1 - t * (1 - end)) * (lvl === 0 ? 1 + 1.1 * Math.pow(1 - t, 6) : 1), lvl === 0 ? 10 : lvl === 1 ? 7 : 4), L.bark);
    const tip = pts[n];
    if (lvl >= 2 || (kind === 'pine' && lvl === 1)) pads.push({ c: tip, s: 0.75 + r() * 0.5 });
    if (lvl === 2 && kind !== 'plum' && r() < 0.5) pads.push({ c: pts[3], s: 0.6 + r() * 0.3 });
    if (lvl >= (kind === 'plum' ? 3 : 2)) return;
    const kids = lvl === 0 ? 4 + Math.floor(r() * 2) : 2 + Math.floor(r() * 2), off = r() * 6.28;
    for (let i = 0; i < kids; i++) {
      const start = lvl === 0 ? pts[Math.min(n, (kind === 'pine' ? 3 : 4) + Math.floor((i / kids) * 5))] : pts[i ? n : 3], a = off + (i / kids) * 6.28 + (r() - 0.5) * 0.7;
      X.set(Math.cos(a) * L.spread, L.rise + r() * 0.35, Math.sin(a) * L.spread); if (lvl) X.multiplyScalar(0.8).add(dir); X.normalize();
      limb(start, X.clone(), len * (lvl === 0 ? 0.62 : 0.66) * (0.8 + r() * 0.4), rad * (lvl === 0 ? 0.46 : 0.55), lvl + 1);
    }
    if (lvl === 0) { X.copy(d); limb(tip, X.clone(), len * 0.42, rad * 0.55, 1); }
  };
  limb(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5).normalize(), 6.4 + r() * 1.6, 0.52, 0);
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], mid = new THREE.Vector3(); pads.forEach((p) => mid.addScaledVector(p.c, 1 / pads.length)); mid.y -= 1.5;
  const C = L.leaf.map((h) => new THREE.Color(h)), n = new THREE.Vector3(), q = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), nn = new THREE.Vector3(), cc = new THREE.Color();
  pads.forEach((p) => { const R = L.pad * p.s, m = Math.round(L.cards * p.s);
    for (let i = 0; i < m; i++) {
      n.set(r() - 0.5, r() - 0.42, r() - 0.5).normalize(); const deep = 0.55 + 0.45 * Math.sqrt(r()); q.copy(n).multiplyScalar(R * deep); q.y *= L.squash; q.add(p.c);
      u.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize(); v.crossVectors(n, u); if (kind === 'pine') { v.set((r() - 0.5) * 0.7, 1, (r() - 0.5) * 0.7).normalize(); u.crossVectors(v, n).normalize(); }
      u.addScaledVector(n, (r() - 0.5) * 0.9).normalize(); const s = L.size * (0.6 + r() * 0.55) * 0.5; nn.copy(n).multiplyScalar(0.62).add(X.copy(q).sub(mid).normalize().multiplyScalar(0.5)); nn.y += 0.12; nn.normalize();
      const t = Math.min(1, Math.max(0, n.y * 0.42 + 0.42 + (r() - 0.5) * 0.5)); if (t < 0.5) cc.copy(C[0]).lerp(C[1], t * 2); else cc.copy(C[1]).lerp(C[2], t * 2 - 1); cc.multiplyScalar(0.72 + 0.28 * deep);
      const b = pos.length / 3; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, e]) => { pos.push(q.x + u.x * a * s + v.x * e * s, q.y + u.y * a * s + v.y * e * s, q.z + u.z * a * s + v.z * e * s); nor.push(nn.x, nn.y, nn.z); col.push(cc.r, cc.g, cc.b); uv.push((a + 1) / 2, (e + 1) / 2); }); idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    } });
  return { wood: wood.done(), leaf: leafGeo(pos, nor, col, uv, idx) };
}
const leafGeo = (pos: number[], nor: number[], col: number[], uv: number[], idx: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere(); return g; };
/** a stand of bamboo: jointed culms that lean out, long leaves in drooping sprays */
export function bamboo(seed: number) {
  const r = rng(seed * 71 + 5), wood = new Kit(), pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], C = [new THREE.Color('#2f5a2c'), new THREE.Color('#6f9a45')], cc = new THREE.Color(), green = ['#5d8a3f', '#7a9c4a', '#4c7a3c'];
  for (let s = 0; s < 15; s++) { const a = r() * 6.28, d = Math.sqrt(r()) * 3.4, bx = Math.cos(a) * d, bz = Math.sin(a) * d, H = 12 + r() * 6, lx = Math.cos(a) * (0.6 + r() * 2), lz = Math.sin(a) * (0.6 + r() * 2), P = (t: number) => new THREE.Vector3(bx + lx * t * t, -0.3 + H * t, bz + lz * t * t), rad = 0.13 + r() * 0.07;
    wood.add(tube(Array.from({ length: 9 }, (_, i) => P(i / 8)), (t) => rad * (1 - t * 0.7), 6), green[s % 3]); for (let j = 1; j < 11; j++) { const p = P(j / 12); wood.add(new THREE.CylinderGeometry(1, 1, 0.07, 6), '#c9cf9a', [p.x, p.y, p.z], undefined, [rad * (1.16 - j * 0.06), 1, rad * (1.16 - j * 0.06)]); }
    for (let i = 0; i < 26; i++) { const t = 0.42 + r() * 0.58, p = P(t), b = r() * 6.28, o = 0.3 + r() * 1.5 * (1.25 - t), n = new THREE.Vector3(Math.cos(b), 0.35, Math.sin(b)).normalize(), u = new THREE.Vector3(-n.z, 0, n.x).normalize(), v = new THREE.Vector3(n.x * 0.5, -0.85, n.z * 0.5).normalize(), sz = 0.7 + r() * 0.5; p.addScaledVector(n, o);
      cc.copy(C[0]).lerp(C[1], r()); const q = pos.length / 3; [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, e]) => { pos.push(p.x + u.x * x * sz + v.x * e * sz, p.y + u.y * x * sz + v.y * e * sz, p.z + u.z * x * sz + v.z * e * sz); nor.push(n.x, n.y + 0.4, n.z); col.push(cc.r, cc.g, cc.b); uv.push((x + 1) / 2, (e + 1) / 2); }); idx.push(q, q + 1, q + 2, q, q + 2, q + 3); } }
  return { wood: wood.done(), leaf: leafGeo(pos, nor, col, uv, idx) };
}
/** a cedar for the far slopes: stacked skirts, cheap enough for hundreds */
export function cedar() { const k = new Kit(), lo = new THREE.Color('#142a20'), hi = new THREE.Color('#3b5f3c'), o = new THREE.Color(); k.cyl(0.18, 0.3, 2, '#3a2820', [0, 0.8, 0], undefined, 5); for (let i = 0; i < 5; i++) { const g = new THREE.ConeGeometry(2.5 - i * 0.43, 3.4, 8, 2), p = g.attributes.position; for (let v = 0; v < p.count; v++) { const a = Math.atan2(p.getZ(v), p.getX(v)), e = 0.5 - p.getY(v) / 3.4; const m = 1 + 0.16 * Math.sin(a * 4 + i * 1.7) * e; p.setXYZ(v, p.getX(v) * m, p.getY(v) - (m - 1) * 1.4, p.getZ(v) * m); } g.computeVertexNormals(); k.add(g, (_x, y) => o.copy(lo).lerp(hi, y / 3.4 + 0.5), [0, 2.6 + i * 1.85, 0], [0, i * 0.8, 0]); } return k.done(); }

/* ---------- small growing things: aH = height along the blade, for the wind and the colour ---------- */
function blades(n: number, spread: number, h: [number, number], w: number, lean: number, lo: string, hi: string, seed: number, seg = 2, extra?: (add: (p: number[], c: THREE.Color, t: number) => number, idx: number[], tip: THREE.Vector3, r: () => number) => void) {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], col: number[] = [], H: number[] = [], idx: number[] = [], a = new THREE.Color(lo), b = new THREE.Color(hi), c = new THREE.Color();
  const add = (p: number[], cc: THREE.Color, t: number) => { pos.push(...p); nor.push(0, 1, 0); col.push(cc.r, cc.g, cc.b); H.push(t); return pos.length / 3 - 1; };
  for (let i = 0; i < n; i++) { const an = r() * 6.28, d = Math.sqrt(r()) * spread, x = Math.cos(an) * d, z = Math.sin(an) * d, hh = h[0] + r() * (h[1] - h[0]), f = r() * 6.28, dx = Math.cos(f), dz = Math.sin(f), l = lean * (0.4 + r()), g = r() * 6.28, ux = Math.cos(g), uz = Math.sin(g); let prev = -1;
    for (let s = 0; s <= seg; s++) { const t = s / seg, ww = w * (1 - t * 0.98), px = x + dx * l * t * t, pz = z + dz * l * t * t, py = hh * t * (1 - 0.18 * l * t) - 0.05; c.copy(a).lerp(b, t); const q = add([px - ux * ww, py, pz - uz * ww], c, t * hh); add([px + ux * ww, py, pz + uz * ww], c, t * hh); if (prev >= 0) idx.push(prev, prev + 1, q, prev + 1, q + 1, q); prev = q; }
    extra?.(add, idx, new THREE.Vector3(x + dx * l, hh * (1 - 0.18 * l), z + dz * l), r); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(H, 1)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
export const grassTuft = () => blades(9, 0.5, [0.35, 0.85], 0.036, 0.34, '#2f4a1c', '#93a848', 5);
export const pampas = () => blades(13, 0.42, [1.5, 2.9], 0.035, 0.85, '#4b5a2a', '#b7a862', 9, 4, (add, idx, tip, r) => {
  if (r() < 0.45) return; const lo = new THREE.Color('#b98f5a'), hi = new THREE.Color('#f1e2c0'), c = new THREE.Color(), a = r() * 6.28, dx = Math.cos(a), dz = Math.sin(a);
  // the plume: a few thin plaits that leave the stem together and droop to one side
  for (let i = 0; i < 6; i++) { const l = 0.85 + r() * 0.4, o = (i - 2.5) * 0.05; let prev = -1; for (let s = 0; s <= 3; s++) { const t = s / 3, w = 0.026 * Math.sin((0.15 + t * 0.85) * Math.PI) + 0.004, x = tip.x + (dx * 0.42 * t * t - dz * o * t) , y = tip.y - 0.12 + l * (t - 0.42 * t * t), z = tip.z + (dz * 0.42 * t * t + dx * o * t); c.copy(lo).lerp(hi, t); const q = add([x + dz * w, y, z - dx * w], c, tip.y + t * 0.4); add([x - dz * w, y, z + dx * w], c, tip.y + t * 0.4); if (prev >= 0) idx.push(prev, prev + 1, q, prev + 1, q + 1, q); prev = q; } }
});
/** higanbana, the red spider lily that grows on river banks */
export const lily = () => blades(3, 0.3, [0.75, 1.2], 0.02, 0.1, '#35562a', '#5f7f3a', 12, 1, (add, idx, tip, r) => { const hi = new THREE.Color('#e2402a'), lo = new THREE.Color('#a3170f');
  // a crown of narrow petals that rise and curl back, and long stamens arching past them
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.28 + r() * 0.3, x = Math.cos(a), z = Math.sin(a), st = i % 3 === 0, w = st ? 0.007 : 0.022, R = st ? 0.3 : 0.17 + r() * 0.05, up = st ? 0.3 : 0.2; let prev = -1; for (let s = 0; s <= 3; s++) { const t = s / 3, d = R * Math.sin(t * 1.9), y = tip.y + up * Math.sin(t * 2.5), ww = w * (1 - t * 0.7), q = add([tip.x + x * d - z * ww, y, tip.z + z * d + x * ww], t > 0.4 ? hi : lo, tip.y); add([tip.x + x * d + z * ww, y, tip.z + z * d - x * ww], t > 0.4 ? hi : lo, tip.y); if (prev >= 0) idx.push(prev, prev + 1, q, prev + 1, q + 1, q); prev = q; } } });

/* ---------- the painted sprigs on the leaf cards: red channel = light and dark inside the sprig, alpha = its shape ---------- */
export function sprig(kind: Species) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true })!, r = rng({ sakura: 3, plum: 5, maple: 7, pine: 11, bamboo: 13 }[kind]);
  const g = (v: number) => `rgb(${v},${v},${v})`;
  const flower = (cx: number, cy: number, R: number, v: number) => { x.save(); x.translate(cx, cy); x.rotate(r() * 6.28); x.scale(1, 0.65 + r() * 0.35); for (let i = 0; i < 5; i++) { x.rotate(6.283 / 5); x.fillStyle = g(v - r() * 26); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-R * 0.62, -R * 0.4, -R * 0.42, -R, 0, -R * 0.86); x.bezierCurveTo(R * 0.42, -R, R * 0.62, -R * 0.4, 0, 0); x.fill(); } x.fillStyle = g(70); x.beginPath(); x.arc(0, 0, R * 0.17, 0, 7); x.fill(); x.restore(); };
  const leaf = (cx: number, cy: number, R: number, v: number) => { x.save(); x.translate(cx, cy); x.rotate(r() * 6.28); x.scale(1, 0.7 + r() * 0.3); x.fillStyle = g(v); for (let i = -3; i <= 3; i++) { const a = i * 0.6, l = R * (1 - Math.abs(i) * 0.14); x.save(); x.rotate(a); x.beginPath(); x.moveTo(0, R * 0.12); x.quadraticCurveTo(-R * 0.17, -l * 0.45, 0, -l); x.quadraticCurveTo(R * 0.17, -l * 0.45, 0, R * 0.12); x.fill(); x.restore(); } x.restore(); };
  if (kind === 'pine') for (let i = 0; i < 26; i++) { const px = 40 + r() * 176, py = 110 + r() * 110; x.lineCap = 'round'; for (let k = 0; k < 20; k++) { const a = -Math.PI / 2 + (r() - 0.5) * 2.5, l = 40 + r() * 34; x.strokeStyle = g(90 + r() * 150); x.lineWidth = 3.4; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); } }
  else if (kind === 'bamboo') for (let i = 0; i < 24; i++) { const px = 60 + r() * 136, py = 180 + r() * 50, a = Math.PI / 2 + (r() - 0.5) * 1.9, l = 90 + r() * 75; x.save(); x.translate(px, py - 90 + r() * 30); x.rotate(-a); x.fillStyle = g(110 + r() * 145); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.4, -11, l, 0); x.quadraticCurveTo(l * 0.4, 11, 0, 0); x.fill(); x.restore(); }
  else for (let i = 0; i < (kind === 'maple' ? 34 : 30); i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 92, v = 130 + (i / 30) * 110; if (kind === 'maple') leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 26 + r() * 14, Math.min(250, v)); else flower(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 22 + r() * 11, Math.min(255, v)); }
  // fill the clear pixels with the mean tone, so mipmaps do not darken the rims
  const im = x.getImageData(0, 0, S, S), dt = im.data; for (let i = 0; i < dt.length; i += 4) if (dt[i + 3] < 8) { dt[i] = dt[i + 1] = dt[i + 2] = 190; dt[i + 3] = 1; } x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}
