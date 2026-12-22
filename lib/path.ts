import * as THREE from 'three';

// The camera's loop: one long closed take through the valley. u in 0..1 goes once around.
const pts: THREE.Vector3[] = [];
const K = 28;
for (let i = 0; i < K; i++) {
  const a = (i / K) * Math.PI * 2;
  const r = 230 + Math.sin(a * 3) * 38 + Math.cos(a * 5) * 14;
  pts.push(new THREE.Vector3(Math.cos(a) * r, 3 + Math.sin(a * 4) * 2.4 + Math.cos(a * 2) * 1.5, Math.sin(a) * r));
}
export const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
export const LENGTH = curve.getLength();

const wrap = (u: number) => ((u % 1) + 1) % 1;
export const at = (u: number, out = new THREE.Vector3()) => curve.getPointAt(wrap(u), out);
export const tangent = (u: number, out = new THREE.Vector3()) => curve.getTangentAt(wrap(u), out);
const UP = new THREE.Vector3(0, 1, 0);
// right-hand side of the path at u
export const right = (u: number, out = new THREE.Vector3()) => tangent(u, out).cross(UP).normalize();

const A = new THREE.Vector3(), B = new THREE.Vector3();
// a spot beside the path: ahead by `ahead` (in u), to the side by `side` units, at height y
export function spot(u: number, side: number, ahead = 0.012, y = 0) {
  const t = curve.getUtoTmapping(wrap(u + ahead), null!), p = curve.getPoint(t, A), r = curve.getTangent(t, B).cross(UP).normalize(); // the length along the curve is looked up once for both
  return new THREE.Vector3(p.x + r.x * side, y, p.z + r.z * side);
}
