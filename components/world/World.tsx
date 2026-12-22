'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { film } from '@/lib/store';
import { tune, timeline } from '@/lib/tune';
import { at, tangent, right, spot } from '@/lib/path';
import { shots, shotMid, projects, stack } from '@/lib/content';
import { P, NOISE, printMaterial, solidMat, leafMat, grassMat, groundMat, waterMat, mountainMat, skyMat } from './print';
import { DAY, day, setHour } from '@/lib/daylight';
import { heightAt, groundSectors, riverGeometry, mountainWedge, SECTORS, WEDGES, pathGap, waterGap, noise, rng, GROUND } from '@/lib/terrain';
import { river, things, STAND, OTHER, yearAt } from '@/lib/river';
import * as B from '@/lib/build';
import { mountedScroll, scrollPlaceholder, emaArt, sunArt, PAL } from '@/lib/textures';
import { paintLater, gpu, setImage, build, buildLeft } from '@/lib/idle';

const v = () => new THREE.Vector3();
const idx = (id: string) => shots.findIndex((s) => s.id === id);

/* ---------- camera: a dolly on rails ----------
   It keeps one height and one level gaze straight down the path. Nothing makes it nod, swing or lean: not the subject of
   a shot (the subject is placed where that gaze frames it, beside the words), not the speed of the scroll. On a phone
   the frame is too narrow for that, so there the gaze is turned to the right by LOOK, the same for every project, and a
   little lower all the way, which lifts the subject clear of the words below it. */
const LOOK: Record<string, number> = { open: 7, about: 12, gate: 4, process: 20, journey: 12, tools: 19, contact: 9 }, WORK = 20; // degrees, at the middle of each shot
/** a value for each shot, reached in the middle of it and changing gently from one to the next; `seam` where the loop closes */
const along = (seam: number, of: (id: string) => number) => { const K = [[0, seam], ...shots.map((s, i) => [shotMid(i), of(s.id)]), [1, seam]];
  return (u: number) => { u = ((u % 1) + 1) % 1; let i = 0; while (u > K[i + 1][0]) i++; const [a, p] = K[i], [b, q] = K[i + 1], t = (u - a) / (b - a); return p + (q - p) * t * t * (3 - 2 * t); }; };
const lookAside = along(0, (id) => (LOOK[id] ?? WORK) * (id === 'process' || id === 'tools' ? Math.sign(STAND[id][0]) : 1));
/** the sun keeps to the gap between the words and the subject, so it crosses over when they do */
const sunAside = along(1, (id) => (id === 'process' ? (OTHER > 0 ? 1 : -1.9) : id === 'journey' ? (OTHER > 0 ? 1 : 0.1) : id === 'tools' ? OTHER : 1));
function Rig() {
  const { camera, size } = useThree();
  const p = useMemo(v, []), tg = useMemo(v, []), rgt = useMemo(v, []), hand = useRef(0);
  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera, u = film.u, narrow = size.width < 820;
    timeline.onU?.(u);
    at(u, p); tangent(u, tg); right(u, rgt); hand.current += (film.mx - hand.current) * (1 - Math.exp(-dt * 4)); // the mouse only slides it a little sideways
    cam.position.copy(p).addScaledVector(rgt, hand.current * tune.camSway + tune.offX).addScaledVector(tg, tune.offZ); cam.position.y += tune.camHeight + tune.offY;
    const aside = narrow ? lookAside(u) * Math.PI / 180 : 0;
    cam.rotation.set(narrow ? -0.075 : -0.017, Math.atan2(-tg.x, -tg.z) - aside, tune.dutch, 'YXZ');
    const fov = (narrow ? tune.fovPhone : tune.fovDesk) + tune.fovAdd; if (Math.abs(cam.fov - fov) > 0.1) { cam.fov = fov; cam.updateProjectionMatrix(); }
  });
  return null;
}

/* ---------- the hour: sky, sun, moon, and the light that casts the shadows ---------- */
function Sky() {
  const { camera } = useThree();
  const dome = useMemo(() => skyMat(), []);
  const moonMat = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { ...DAY },
    vertexShader: `varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: NOISE + `uniform float uNight;varying vec2 vU;void main(){vec2 q=vU-.5;float r=length(q);
      float disc=smoothstep(.152,.146,r);float halo=exp(-r*8.)*.55*smoothstep(.5,.3,r);vec3 c=mix(vec3(.55,.66,1.),vec3(1.1,1.05,.92)*(1.-smoothstep(.45,.62,fbm(q*11.+4.))*.16),disc);
      gl_FragColor=vec4(c,(disc+halo*(1.-disc))*uNight);}` }), []);
  const sunTex = useMemo(() => { const t = new THREE.CanvasTexture(sunArt()); t.colorSpace = THREE.SRGBColorSpace; return t; }, []);
  const sun = useRef<THREE.Mesh>(null!), moon = useRef<THREE.Mesh>(null!), domeRef = useRef<THREE.Mesh>(null!), sunMat = useRef<THREE.MeshBasicMaterial>(null!), light = useRef<THREE.DirectionalLight>(null!);
  const o = useMemo(() => ({ sd: v(), md: v(), f: v(), g: v(), r: v(), t: v(), x: v(), y: v() }), []);
  useEffect(() => {
    const l = light.current, c = l.shadow.camera, S = 78; l.shadow.mapSize.set(2048, 2048); c.left = -S; c.right = S; c.top = S; c.bottom = -S; c.near = 1; c.far = 420; c.updateProjectionMatrix(); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.12; l.shadow.radius = 2.2;
  }, []);
  const tickN = useRef(0);
  useFrame(({ clock, gl }) => {
    // the shadow map is redrawn every other frame: half the cost, and the eye does not see it
    gl.shadowMap.autoUpdate = false; if (tickN.current++ % 2 === 0) gl.shadowMap.needsUpdate = true;
    setHour(film.u); P.uTime.value = clock.elapsedTime; P.uCam.value.copy(camera.position); P.uGust.value += (film.vel - P.uGust.value) * 0.06;
    domeRef.current.position.copy(camera.position);
    // the sun and the moon keep ahead of the traveller, behind the mountains, a little to one side of the way: in the clear, between the words and the subject
    tangent(film.u, o.f).setY(0).normalize(); right(film.u, o.r); const c = camera.position;
    camera.getWorldDirection(o.g).setY(0).normalize(); o.g.multiplyScalar(0.7).addScaledVector(o.f, 0.3).normalize(); // partly with the gaze, so a turn of the head does not lose it
    sun.current.position.copy(c).addScaledVector(o.g, 1290).addScaledVector(o.r, 140 * sunAside(film.u)).setY(day.sun); sun.current.lookAt(c); sun.current.visible = day.sun > -120; if (sunMat.current) sunMat.current.opacity = 1 - day.night * 0.5;
    moon.current.position.copy(c).addScaledVector(o.f, 1290).addScaledVector(o.r, 170).setY(455); moon.current.lookAt(c); moon.current.visible = day.night > 0.01;
    o.sd.copy(sun.current.position).sub(c).normalize(); o.md.copy(moon.current.position).sub(c).normalize(); DAY.uSunDir.value.copy(o.sd).lerp(o.md, Math.min(1, day.night * 1.4)).normalize();
    // the light comes from the sun's side, a little lower at the ends of the day so the shadows stretch
    const low = 1 - Math.min(1, Math.max(0, (day.sun - 90) / 200));
    P.uLight.value.copy(o.r).multiplyScalar(-0.86 + 1.5 * Math.min(1, Math.max(0, day.night * 1.6 - 0.5))).addScaledVector(o.f, 0.12).setY(0.78 - low * 0.26).normalize();
    // the shadow map follows the camera in whole texels, or every edge would crawl
    const l = light.current, L = P.uLight.value, step = 156 / 2048; o.t.copy(c).addScaledVector(o.f, 46).setY(0);
    o.x.set(0, 1, 0).cross(L).normalize(); o.y.crossVectors(L, o.x); const a = o.t.dot(o.x), b = o.t.dot(o.y); o.t.addScaledVector(o.x, Math.round(a / step) * step - a).addScaledVector(o.y, Math.round(b / step) * step - b);
    l.target.position.copy(o.t); l.position.copy(o.t).addScaledVector(L, 200); l.target.updateMatrixWorld();
  });
  return <>
    <directionalLight ref={light} castShadow intensity={1} />
    <mesh ref={domeRef} material={dome} renderOrder={-10} frustumCulled={false}><sphereGeometry args={[1900, 32, 20]} /></mesh>
    <mesh ref={sun} renderOrder={-7}><planeGeometry args={[240, 240]} /><meshBasicMaterial ref={sunMat} map={sunTex} transparent depthWrite={false} fog={false} toneMapped={false} /></mesh>
    <mesh ref={moon} material={moonMat} renderOrder={-7}><planeGeometry args={[560, 560]} /></mesh>
  </>;
}

/* ---------- where everything grows ---------- */
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
type Spot = { k: string; p: THREE.Vector3; s: number; ry: number };
const setPieces: Spot[] = [];
const put = (k: string, u: number, side: number, s: number, ry?: number) => { const p = spot(u, side, 0, 0); p.y = heightAt(p.x, p.z); setPieces.push({ k, p, s, ry: ry ?? Math.atan2(at(u - 0.03).x - p.x, at(u - 0.03).z - p.z) }); };
const mid = (id: string) => shotMid(idx(id));
/* the hero props, placed by hand for the frames they appear in: `far` units ahead of the camera in the middle of the shot,
   at `x` across the frame (-1 left edge, 1 right edge; the words cover -0.8..0, or 0..0.7 when they are on the right), stepping aside if that is the path or the river */
const stage = (k: string, id: string, far: number, x: number, s: number) => {
  const u = mid(id), p = at(u), r = right(u), q = v(); let o = x * 0.718 * far;
  for (let n = 0; n < 40; n++, o += Math.sign(x) * 1.5) { q.copy(p).addScaledVector(tangent(u), far).addScaledVector(r, o); if (pathGap(q.x, q.z) > 13 && waterGap(q.x, q.z) > 4) break; }
  q.y = heightAt(q.x, q.z); setPieces.push({ k, p: q, s, ry: Math.atan2(p.x - q.x, p.z - q.z) });
};
stage('pagoda', 'open', 150, 0.62, 1.15); stage('maple0', 'open', 74, 0.78, 1.25); stage('sakura1', 'open', 92, 0.42, 1.25);
stage('hall', 'about', 105, 0.62, 1.1); stage('maple0', 'about', 62, 0.8, 1.2); stage('sakura0', 'about', 88, 0.34, 1.2);
stage('sakura2', 'gate', 56, -0.95, 1.2); stage('sakura0', 'gate', 60, 0.9, 1.2); stage('pagoda', 'gate', 150, 0.5, 1.1);
stage('maple2', 'process', 92, 0.35 * OTHER, 1.25); stage('sakura1', 'process', 100, 0.8 * OTHER, 1.2);
stage('hall', 'journey', OTHER > 0 ? 115 : 98, 0.44, 1.1); stage('maple0', 'journey', 60, -0.95, 1.15); stage('pagoda', 'journey', OTHER > 0 ? 150 : 190, 0.64, 1.2);
stage('sakura1', 'tools', 74, -0.8, 1.2); stage('bamboo1', 'tools', 84, 0.95 * OTHER, 1.1);
put('sakura2', mid('contact') + 0.028, 34, 1.25); put('pine0', mid('contact') + 0.022, -30, 1.2); put('hall', mid('contact') + 0.07, 60, 1);
const bridges = [mid('about') + 0.03, 0.5, mid('process') + 0.052, mid('contact') + 0.034].map((u) => { // over the river, square to it
  const p = at(u); let b = 0, d = Infinity; river.forEach((q, i) => { const e = Math.hypot(q.x - p.x, q.z - p.z); if (e < d) { d = e; b = i; } }); const q = river[b], n = river[(b + 3) % river.length], o = river[(b - 3 + river.length) % river.length];
  return { p: new THREE.Vector3(q.x, GROUND - 0.1, q.z), ry: Math.atan2(n.x - o.x, n.z - o.z), span: q.w * 2 + 7 }; });
// the opening: the brush writes the name in black over the left of the frame, so nothing dark may stand there
const page = range(18).flatMap((i) => range(7).map((j) => spot(-0.012 + i * 0.006, -14 - j * 9, 0, 0)));
const blank = (x: number, z: number) => page.every((p) => Math.hypot(p.x - x, p.z - z) > 11);
const free = (x: number, z: number, near: number, wet: number) => pathGap(x, z) > near && waterGap(x, z) > wet && things.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + 5) && bridges.every((b) => Math.hypot(b.p.x - x, b.p.z - z) > b.span / 2 + 3);
const groves: Spot[] = (() => {
  const r = rng(4711), out: Spot[] = [...setPieces]; const kinds: [string, number, number, [number, number], [number, number]][] = [
    // kind, how many, nearest to the path, distance to the side, size
    ['sakura', 40, 19, [19, 120], [0.85, 1.35]], ['maple', 36, 19, [19, 130], [0.8, 1.3]], ['plum', 22, 18, [18, 90], [0.7, 0.95]], ['pine', 46, 20, [20, 160], [0.9, 1.5]], ['bamboo', 22, 24, [24, 110], [0.9, 1.35]], ['hall', 7, 62, [62, 120], [0.9, 1.15]]];
  kinds.forEach(([k, n, near, sd, sz]) => { let c = 0, t = 0; while (c < n && t++ < n * 40) {
    // things grow in groves: most of them near where one of their kind already stands
    const kin = out.filter((o) => o.k.startsWith(k)), base = k !== 'hall' && kin.length && r() < 0.55 ? kin[Math.floor(r() * kin.length)].p : null;
    const p = base ? new THREE.Vector3(base.x + (r() - 0.5) * 34, 0, base.z + (r() - 0.5) * 34) : spot(r(), (r() < 0.5 ? -1 : 1) * (sd[0] + Math.pow(r(), 1.4) * (sd[1] - sd[0])), 0, 0);
    const gap = k === 'hall' ? 34 : 7.5; if (!free(p.x, p.z, near, k === 'hall' ? 14 : 3.5) || !blank(p.x, p.z) || out.some((o, i) => Math.hypot(o.p.x - p.x, o.p.z - p.z) < (o.k === 'pagoda' || o.k === 'hall' ? 17 : i < setPieces.length ? 14 : gap))) continue;
    p.y = heightAt(p.x, p.z); out.push({ k: k === 'hall' ? k : k + Math.floor(r() * 3), p, s: sz[0] + r() * (sz[1] - sz[0]), ry: r() * 6.28 }); c++; } });
  return out;
})();
/** how much a point on the ground is shaded by what stands on it (for the distance, where the shadow map has ended) */
const CELL = 20, shadeCells = new Map<number, Spot[]>(), cell = (i: number, j: number) => (i + 500) * 1000 + j + 500;
groves.forEach((g) => { const R = 14 * g.s, x0 = Math.floor((g.p.x - R) / CELL), x1 = Math.floor((g.p.x + R) / CELL), z0 = Math.floor((g.p.z - R) / CELL), z1 = Math.floor((g.p.z + R) / CELL); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = cell(i, j), q = shadeCells.get(k); if (q) q.push(g); else shadeCells.set(k, [g]); } });
const shadeAt = (x: number, z: number) => { const near = shadeCells.get(cell(Math.floor(x / CELL), Math.floor(z / CELL))); if (!near) return 0; let s = 0; for (const g of near) { const R = (g.k === 'pagoda' || g.k === 'hall' ? 11 : 6) * g.s, dx = g.p.x - x, dz = g.p.z - z; if (Math.abs(dx) < R && Math.abs(dz) < R) s = Math.max(s, 1 - Math.hypot(dx, dz) / R); } return Math.min(1, s * 1.5); };

/** a group filled piece by piece behind the loader (see build in lib/idle) */
function useBuilt(jobs: (g: THREE.Group) => (() => void)[]) {
  const g = useMemo(() => new THREE.Group(), []); const did = useRef(false);
  useEffect(() => { if (did.current) return; did.current = true; build(jobs(g)); }, [g]); // eslint-disable-line react-hooks/exhaustive-deps
  return g;
}
function Land() {
  const g = useBuilt((g) => { const ground = groundSectors(shadeAt), hill = mountainWedge(), gm = groundMat(), hm = mountainMat();
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, rec = true) => { const o = new THREE.Mesh(geo, m); o.receiveShadow = rec; g.add(o); };
    return [() => add(riverGeometry(), waterMat()), ...range(SECTORS).map((i) => () => add(ground(i), gm)), ...range(WEDGES).map((i) => () => add(hill(i), hm, false))]; });
  return <primitive object={g} />;
}

const SPECIES = ['sakura', 'plum', 'maple', 'pine', 'bamboo'] as const;
/** trees and buildings are separate meshes that share their geometry, so the ones out of the frame are never drawn */
function Groves() {
  const g = useBuilt((g) => {
    const sm = solidMat(), lms: Record<string, THREE.ShaderMaterial> = {};
    const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, p: THREE.Vector3, ry: number, s: number) => { const o = new THREE.Mesh(geo, m); o.position.copy(p); o.rotation.y = ry; o.scale.setScalar(s); o.castShadow = o.receiveShadow = true; o.updateMatrix(); o.matrixAutoUpdate = false; g.add(o); };
    const stand = (k: string, wood: THREE.BufferGeometry, leaf?: THREE.BufferGeometry, lm?: THREE.Material) => groves.filter((s) => s.k === k).forEach((s) => { mesh(wood, sm, s.p, s.ry, s.s); if (leaf && lm) mesh(leaf, lm, s.p, s.ry, s.s); });
    return [() => stand('pagoda', B.pagoda()), () => stand('hall', B.hall(3)), ...bridges.map((b) => () => mesh(B.bridge(b.span), sm, b.p, b.ry, 1)),
      ...SPECIES.flatMap((k, i) => [() => { lms[k] = leafMat(B.sprig(k)); }, ...[0, 1, 2].map((j) => () => { const t = k === 'bamboo' ? B.bamboo(j + 2) : B.tree(k, i * 9 + j + 2); stand(k + j, t.wood, t.leaf, lms[k]); })])];
  });
  return <primitive object={g} />;
}

/* ---------- grass, pampas, red lilies, stones, cedars: instanced by stretch of the way, and only the near stretches drawn ---------- */
const BEDS = 60;
function Meadow() {
  const { camera } = useThree();
  const d = useRef<{ m: THREE.InstancedMesh; p: THREE.Vector3; far: number }[]>([]);
  const g = useBuilt((group) => {
    const r = rng(90210), gm = grassMat(), sm = solidMat(), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(), out = d.current, jobs: (() => void)[] = [];
    const geos = { grass: B.grassTuft(), pampas: B.pampas(), lily: B.lily() }, stones = [0, 1, 2].map((i) => { const k = new B.Kit(); k.add(B.rock(i + 21, 2, [1, 0.62, 0.86]), i === 1 ? '#6e7176' : '#85827a'); return k.done(); }), slab = (() => { const k = new B.Kit(); const g = B.rock(77, 2, [1, 0.16, 0.8]); k.add(g, '#9b968a'); return k.done(); })();
    const plant = (g: THREE.BufferGeometry, m: THREE.Material, list: { p: THREE.Vector3; s: number; y?: number; c?: THREE.Color }[], ctr: THREE.Vector3, far: number, cast = false) => { if (!list.length) return; const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((o, i) => { q.setFromAxisAngle(up, (i * 2.399) % 6.283); im.setMatrixAt(i, M4.compose(o.p, q, new THREE.Vector3(o.s, o.y ?? o.s, o.s))); if (o.c) im.setColorAt(i, o.c); }); im.computeBoundingSphere(); im.receiveShadow = true; im.castShadow = cast; out.push({ m: im, p: ctr, far }); group.add(im); };
    for (let b = 0; b < BEDS; b++) jobs.push(() => {
      const u0 = b / BEDS, ctr = at(u0 + 0.5 / BEDS), grass: { p: THREE.Vector3; s: number; y?: number; c?: THREE.Color }[] = [], pam: typeof grass = [], lil: typeof grass = [], st: (typeof grass)[] = [[], [], []], sl: typeof grass = [];
      const pick = (max: number, pow: number) => { const p = spot(u0 + r() / BEDS, (r() < 0.5 ? -1 : 1) * (1.6 + Math.pow(r(), pow) * max), 0, 0); return p; };
      const garden = (p: THREE.Vector3) => things.some((t) => t.r > 11 && Math.hypot(t.x - p.x, t.z - p.z) < t.r + 1);
      for (let i = 0; i < 1500; i++) { const p = pick(46, 1.5), w = waterGap(p.x, p.z), g = pathGap(p.x, p.z), n = noise(p.x * 0.16, p.z * 0.16); if (w < 1.4 || g < 1.9 + n || garden(p) || n < r() * 0.5) continue; p.y = heightAt(p.x, p.z, g, w); const dry = noise(p.x * 0.03 + 5, p.z * 0.03); grass.push({ p, s: 0.8 + r() * 0.5, y: (0.55 + n * 0.9) * (0.75 + r() * 0.5), c: c.setRGB(0.75 + dry * 0.75, 0.85 + dry * 0.3, 0.6 + dry * 0.35).clone() }); }
      for (let i = 0; i < 60; i++) { const p = pick(44, 1), w = waterGap(p.x, p.z), n = noise(p.x * 0.09 + 40, p.z * 0.09); if (w < 0.7 || pathGap(p.x, p.z) < 5 || garden(p) || (n < 0.62 && !(w < 3 && n > 0.45))) continue; p.y = heightAt(p.x, p.z); pam.push({ p, s: 0.85 + r() * 0.5 }); }
      for (let i = 0; i < 80; i++) { const p = pick(26, 1), w = waterGap(p.x, p.z), n = noise(p.x * 0.12 + 80, p.z * 0.12); if (w < 1 || pathGap(p.x, p.z) < 2.6 || garden(p) || n < 0.7 + r() * 0.12) continue; p.y = heightAt(p.x, p.z); lil.push({ p, s: 0.62 + r() * 0.4 }); }
      for (let i = 0; i < 70; i++) { const p = pick(30, 1), w = waterGap(p.x, p.z); if (Math.abs(w) > 2.2 || pathGap(p.x, p.z) < 3) { if (r() > 0.05 || pathGap(p.x, p.z) < 4 || w < 0) continue; } p.y = heightAt(p.x, p.z) + 0.02; const s = 0.25 + Math.pow(r(), 3) * 1.3; st[i % 3].push({ p, s }); }
      for (let i = 0; i < 13; i++) { const p = spot(u0 + (i + 0.3 + r() * 0.3) / 13 / BEDS, (i % 2 ? 0.55 : -0.55) + (r() - 0.5) * 0.5, 0, 0); p.y = heightAt(p.x, p.z) + 0.02; sl.push({ p, s: 0.52 + r() * 0.24, y: 0.7 }); }
      plant(geos.grass, gm, grass, ctr, 118); plant(geos.pampas, gm, pam, ctr, 130, true); plant(geos.lily, gm, lil, ctr, 95); st.forEach((l, i) => plant(stones[i], sm, l, ctr, 130)); plant(slab, sm, sl, ctr, 130);
    });
    // cedars on the hills between the fields and the mountains, in twelve wedges
    const ced = B.cedar(), wedge: { p: THREE.Vector3; s: number; c?: THREE.Color }[][] = Array.from({ length: 12 }, () => []);
    for (let q = 0; q < 13; q++) jobs.push(() => { for (let i = 0; i < 400; i++) { const a = r() * 6.283, rad = r() < 0.72 ? 335 + r() * 125 : r() * 125, x = Math.cos(a) * rad, z = Math.sin(a) * rad; if (noise(x * 0.018 + 9, z * 0.018) < 0.44 + r() * 0.12 || !free(x, z, 58, 14)) continue; if (groves.some((g) => Math.hypot(g.p.x - x, g.p.z - z) < 11)) continue; const s = 0.85 + r() * 0.75, k = 0.8 + r() * 0.5; wedge[Math.floor(a / 6.284 * 12)].push({ p: new THREE.Vector3(x, heightAt(x, z) - 0.3, z), s, c: new THREE.Color(k, k, k * 0.95) }); } });
    jobs.push(() => wedge.forEach((w) => plant(ced, sm, w, new THREE.Vector3(), 1e9)));
    return jobs;
  });
  useFrame(() => d.current.forEach((o) => { o.m.visible = o.far > 1e8 || Math.hypot(o.p.x - camera.position.x, o.p.z - camera.position.z) < o.far; }));
  return <primitive object={g} />;
}

const facing = (u: number) => { const t = tangent(u); return Math.atan2(t.x, t.z); };
const boardTex = (w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!, t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const go = () => { draw(x); t.needsUpdate = true; }; go(); document.fonts.ready.then(go); return t; };
/** a painted face (canvas) printed with the same light as the rest */
const faceMat = (map: THREE.Texture, glow = 0) => printMaterial({ side: THREE.DoubleSide, varyings: 'varying vec2 vU;', vertex: 'vU=uv;', head: 'uniform sampler2D uMap;uniform float uGlow;', uniforms: { uMap: { value: map }, uGlow: { value: glow } },
  body: `vec4 t=texture2D(uMap,vU);if(t.a<.5)discard;if(!gl_FrontFacing)N=-N;sun=sunAt(vW);vec3 c=mix(printed(t.rgb,N,sun,vW),t.rgb*(1.+uNight*.35),uGlow);gl_FragColor=vec4(air(c,vW),1.);` });

/* ---------- the gate, and the smaller gates that follow it down the path ---------- */
function Torii() {
  const u = mid('gate') + 0.024, p = at(u), sm = solidMat();
  const d = useMemo(() => ({ grand: B.torii(), small: B.torii(false), plaque: faceMat(boardTex(128, 200, (x) => { x.fillStyle = '#17130f'; x.fillRect(0, 0, 128, 200); x.fillStyle = '#d9a840'; x.font = '400 78px Brush, serif'; x.textAlign = 'center'; x.fillText('縁', 64, 88); x.fillText('道', 64, 174); }), 0.6) }), []);
  const row = useMemo(() => Array.from({ length: 5 }, (_, i) => { const w = u + 0.0085 + i * 0.0036, q = at(w); return { q, ry: facing(w), s: 0.8 }; }), [u]);
  return <>
    <group position={[p.x, GROUND, p.z]} rotation={[0, facing(u) + Math.PI, 0]}><mesh geometry={d.grand} material={sm} castShadow receiveShadow /><mesh material={d.plaque} position={[0, 11, 0.23]}><planeGeometry args={[1.42, 2.25]} /></mesh></group>
    {row.map((t, i) => <mesh key={i} geometry={d.small} material={sm} position={[t.q.x, GROUND, t.q.z]} rotation={[0, t.ry, 0]} scale={t.s} castShadow receiveShadow />)}
  </>;
}

/* ---------- a hanging scroll in its brocade mount, under a little roof, for each project ---------- */
let scrollGeo: { frame: THREE.BufferGeometry; sheet: THREE.BufferGeometry; rods: THREE.BufferGeometry } | null = null; // the eight frames are one model
function Kakejiku({ pi }: { pi: number }) {
  const pr = projects[pi], i = idx(pr.id), m = shotMid(i);
  const pos = spot(m, ...STAND.work, 0), look = at(m), ry = Math.atan2(look.x - pos.x, look.z - pos.z);
  const texture = useMemo(() => { const t = new THREE.CanvasTexture(scrollPlaceholder(pi)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }, []);
  const { camera } = useThree();
  // first a quick scroll (the character straight from the brush font) so it is never blank, then the full ink
  // painting when the frame is still, nearest scroll first
  // stage: 0 the blank placeholder, 1 the quick scroll, 2 the full painting (never stepped back)
  const stage = useRef(0), here = useMemo(() => new THREE.Vector3(pos.x, 0, pos.z), []); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (quick: boolean) => { const s = quick ? 1 : 2; if (stage.current >= s) return; stage.current = s;
    setImage(texture, mountedScroll(pr.kanji, pr.name.en, 11 + pi * 7, pi, quick)); };
  useEffect(() => {
    paintLater(() => put(true), true);
    paintLater(() => put(false), false, () => camera.position.distanceTo(here) - 1000);
  }, [pr, pi, texture]); // eslint-disable-line react-hooks/exhaustive-deps
  // the queue waits for the fonts, for a still frame and for the hero to leave: a reader who goes straight to a scroll
  // could reach it still blank. If it is close and still blank, the quick scroll is set right now (a short hitch is
  // better than a plaque without its name)
  useFrame(() => { if (stage.current === 0 && camera.position.distanceTo(here) < 140) put(true); });
  const paper = useMemo(() => faceMat(texture, 0.55), [texture]), sm = solidMat();
  const g = useMemo(() => scrollGeo ??= (() => {
    // the sheet hangs with a slight belly and a curl near the roller; the two ends are lacquer rods with gilt knobs
    const s = new THREE.PlaneGeometry(5.4, 11.4, 12, 24), a = s.attributes.position; for (let k = 0; k < a.count; k++) { const x = a.getX(k) / 2.7, y = a.getY(k) / 5.7; a.setZ(k, Math.cos(x * Math.PI * 0.5) * 0.14 + Math.sin(y * 2.6) * 0.1 + Math.pow(Math.max(0, -y - 0.7), 2) * 1.2); } s.computeVertexNormals();
    const rods = new B.Kit(); rods.cyl(0.13, 0.13, 5.8, B.INK.lacquer, [0, -0.55, 0], [0, 0, Math.PI / 2]); rods.cyl(0.2, 0.2, 5.9, B.INK.lacquer, [0, -12.05, 0.08], [0, 0, Math.PI / 2], 18); [-1, 1].forEach((e) => { rods.cyl(0.29, 0.25, 0.42, B.INK.gold, [e * 3.12, -12.05, 0.08], [0, 0, -e * Math.PI / 2], 18); rods.cyl(0.03, 0.03, 1.55, B.INK.vermilion, [e * 0.72, -0.2, 0], [0, 0, e * 1.12], 5);
      rods.cyl(0.02, 0.02, 0.8, B.INK.vermilion, [e * 3.12, -12.6, 0.08], undefined, 5, { sway: 0.4 }); rods.add(new THREE.ConeGeometry(0.16, 0.8, 8), B.INK.vermilion, [e * 3.12, -13.2, 0.08], undefined, 1, { sway: 0.8 }); });
    return { frame: B.scrollFrame(), sheet: s, rods: rods.done() }; })(), []);
  const sway = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => { if (sway.current) { sway.current.rotation.y = Math.sin(clock.elapsedTime * 0.6 + pi) * 0.05 + film.vel * 0.12; sway.current.rotation.x = Math.sin(clock.elapsedTime * 0.7 + pi * 1.3) * 0.012; sway.current.rotation.z = Math.sin(clock.elapsedTime * 0.8 + pi * 2) * 0.01; } });
  return <group position={[pos.x, GROUND, pos.z]} rotation={[0, ry, 0]}>
    <mesh geometry={g.frame} material={sm} castShadow receiveShadow />
    <group ref={sway} position={[0, 13.1, 0.35]}><mesh geometry={g.rods} material={sm} castShadow /><mesh geometry={g.sheet} material={paper} position={[0, -6.3, 0]} castShadow receiveShadow /></group>
  </group>;
}

/* ---------- the process as a karesansui: raked sand and three stones, one for each step ---------- */
function Garden() {
  const m = mid('process'), pos = spot(m, ...STAND.process, 0), ry = facing(m + STAND.process[1]) + Math.PI; // square to the path
  const d = useMemo(() => { const stones = [[-6, 0, 1.7, 1.25], [0, -1.5, 2.7, 1.75], [6.4, 0.3, 3.9, 2.3]]; return { stones, geo: B.gardenStones(stones),
    sand: printMaterial({ varyings: 'varying vec2 vP;', vertex: 'vP=position.xy;', head: 'uniform vec3 uS[3];', uniforms: { uS: { value: stones.map((s) => new THREE.Vector3(s[0], s[1], s[3] + 0.7)) } },
      body: `vec2 p=vec2(vP.x,-vP.y);float d=1e9;vec2 g=vec2(0.,1.);for(int k=0;k<3;k++){vec2 o=p-uS[k].xy;float q=length(o)-uS[k].z;if(q<d){d=q;g=normalize(o);}}
        // rings round the stones, straight furrows elsewhere; the furrows are real slopes to the light
        float ring=1.-smoothstep(3.6,3.9,d);float ph=mix(p.y+sin(p.x*.35)*.25,d,ring)*6.2832/.62;vec2 dir=mix(vec2(0.,1.),g,ring);float s=cos(ph);
        vec3 Nf=normalize(vec3(dir.x*s*.75,1.,dir.y*s*.75));N=normalize(N+(Nf-vec3(0.,1.,0.)));
        vec3 b=vec3(.74,.70,.60)*(.90+.12*sin(ph))*(.95+.1*n2(vP*9.));sun=sunAt(vW);gl_FragColor=vec4(air(printed(b,N,sun,vW),vW),1.);` }),
    tags: ['一', '二', '三'].map((ch) => faceMat(boardTex(128, 160, (x) => { x.fillStyle = '#e9dcc0'; x.fillRect(0, 0, 128, 160); x.fillStyle = '#141210'; x.font = '400 104px Brush, serif'; x.textAlign = 'center'; x.fillText(ch, 64, 116); }), 0.35)) }; }, []);
  return <group position={[pos.x, GROUND + 0.05, pos.z]} rotation={[0, ry, 0]} scale={0.86}>
    <mesh material={d.sand} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.08, 0]} receiveShadow><planeGeometry args={[27, 15]} /></mesh>
    <mesh geometry={d.geo} material={solidMat()} castShadow receiveShadow />
    {d.stones.map(([x, z, , w], k) => <mesh key={k} material={d.tags[k]} position={[x, 1.9, z + w + 1.67]}><planeGeometry args={[1.14, 1.42]} /></mesh>)}
  </group>;
}

/* ---------- stone lanterns with warm light: four mark the years, four more light the way through the night ---------- */
function Lanterns() {
  const s = shots[idx('journey')];
  const at8 = useMemo(() => [...[0, 1, 2, 3].map((k) => ({ u: yearAt(s, k), d: k % 2 ? -7.5 : 7.5 })), ...(OTHER > 0 ? [{ u: mid('tools') + 0.014, d: -6.5 }, { u: mid('tools') + 0.042, d: 5.5 }] : [{ u: mid('tools') + 0.036, d: 5 }, { u: mid('tools') + 0.042, d: -5.5 }]), { u: mid('contact') + 0.013, d: -6.2 }, { u: mid('contact') + 0.026, d: 6 }].map(({ u, d }) => { const p = spot(u, d, 0, 0); p.y = heightAt(p.x, p.z) - 0.05; return { p, ry: facing(u) + 0.25 }; }), [s]);
  useEffect(() => at8.forEach((l, i) => P.uLamp.value[i].copy(l.p).add(new THREE.Vector3(0, 5.25, 0))), [at8]);
  const geo = useMemo(() => B.lantern(), []);
  const halo = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...DAY, uTime: P.uTime },
    vertexShader: `varying vec2 vU;void main(){vU=uv;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy;gl_Position=projectionMatrix*c;}`,
    fragmentShader: `uniform float uNight,uTime;varying vec2 vU;void main(){float r=length(vU-.5);float a=exp(-r*8.)*smoothstep(.5,.25,r)*(.04+uNight*.75)*(.94+.06*sin(uTime*7.));gl_FragColor=vec4(vec3(1.,.48,.16)*a,a);}` }), []);
  return <>{at8.map((l, k) => <group key={k} position={l.p} rotation={[0, l.ry, 0]}><mesh geometry={geo} material={solidMat()} castShadow receiveShadow /><mesh material={halo} position={[0, 5.25, 0]} renderOrder={2}><planeGeometry args={[13, 13]} /></mesh></group>)}</>;
}

/* ---------- the tools, written on ema plaques on a shrine rack, with omamori below ---------- */
function Ema() {
  const m = mid('tools'), pos = spot(m, ...STAND.tools, 0), look = at(m), ry = Math.atan2(look.x - pos.x, look.z - pos.z), sm = solidMat();
  const mats = useMemo(() => stack.map(() => { const t = new THREE.CanvasTexture(document.createElement('canvas')); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { t, m: faceMat(t, 0.7) }; }), []);
  useEffect(() => mats.forEach((mm, k) => paintLater(() => setImage(mm.t, emaArt(stack[k], 50 + k)))), [mats]);
  const g = useMemo(() => ({ rack: B.emaRack(), board: B.emaBoard(), charms: [PAL.jade, PAL.indigo, PAL.vermilion, PAL.sakura, PAL.gold, PAL.jade, PAL.vermilion].map((c) => B.omamori(c)) }), []);
  const refs = useRef<THREE.Object3D[]>([]);
  useFrame(({ clock }) => refs.current.forEach((r, k) => { if (r) { r.rotation.z = Math.sin(clock.elapsedTime * 1.1 + k) * 0.035 + film.vel * 0.2; r.rotation.x = Math.sin(clock.elapsedTime * 0.8 + k * 1.7) * 0.04; } }));
  return <group position={[pos.x, GROUND, pos.z]} rotation={[0, ry, 0]}>
    <mesh geometry={g.rack} material={sm} castShadow receiveShadow />
    {stack.map((_, k) => { const row = Math.floor(k / 4), col = k % 4; return <group key={k} ref={(e) => { if (e) refs.current[k] = e; }} position={[-5.25 + col * 3.5, 12.3 - row * 3, 0.3]}>
      <mesh geometry={g.board} material={sm} position={[0, -1.62, 0]} castShadow receiveShadow /><mesh material={mats[k].m} position={[0, -1.67, 0.075]}><planeGeometry args={[3.18, 2.18]} /></mesh></group>; })}
    {g.charms.map((c, k) => <group key={'o' + k} ref={(e) => { if (e) refs.current[20 + k] = e; }} position={[-6 + k * 2, 3.3, 0.25]}><mesh geometry={c} material={sm} castShadow /></group>)}
  </group>;
}

/* ---------- air: sakura petals, ash, and a few hitodama, the soft blue spirit flames of folklore ---------- */
function Air() {
  const { camera, gl } = useThree();
  const PN = 900;
  const pts = useMemo(() => { const g = new THREE.BufferGeometry(), p = new Float32Array(PN * 3), s = new Float32Array(PN); let q = 5; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < PN; i++) { p[i * 3] = (r() - 0.5) * 160; p[i * 3 + 1] = r() * 40; p[i * 3 + 2] = (r() - 0.5) * 160; s[i] = r(); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 1)); return g; }, []);
  const pm = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uPR: { value: 1 }, ...DAY },
    vertexShader: `attribute float s;uniform float uTime,uPR;uniform vec3 uCam;varying float vA;varying float vS;void main(){vec3 p=position;vS=s;
      p.xz=uCam.xz+mod(p.xz-uCam.xz+80.,160.)-80.;p.x+=sin(uTime*.4+s*40.)*3.;p.y=mod(p.y-uTime*(.6+s*.9),40.)-6.;
      vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;float d=-mv.z;gl_PointSize=min(uPR*(s>.45?2.8:1.)*(1.+s*3.)*(70./d),uPR*20.);vA=smoothstep(120.,15.,d)*smoothstep(1.,6.,d)*(s>.45?.85:.35+s*.5);}`,
    fragmentShader: `uniform float uNight,uTime;varying float vA;varying float vS;void main(){vec2 q=gl_PointCoord-.5;
      if(vS>.45){float h=fract(vS*53.7);float an=h*6.283;q=mat2(cos(an),-sin(an),sin(an),cos(an))*q;float r=length(q*vec2(1.,1.7));if(r>.42)discard;vec3 c=h<.34?vec3(.96,.55,.64):h<.56?vec3(.88,.20,.14):h<.72?vec3(.78,.16,.38):h<.86?vec3(.98,.76,.80):vec3(.93,.62,.18);c=mix(c*1.08,c*.82,smoothstep(.0,.42,r));gl_FragColor=vec4(c,min(1.,vA*1.5)*smoothstep(.42,.34,r)*(1.-uNight*.7));return;}
      // by day a fleck of ash; at night a firefly, blinking slowly
      float r=length(q);if(r>.5)discard;float blink=.35+.65*smoothstep(-.2,.9,sin(uTime*(1.3+vS*2.)+vS*60.));
      vec3 col=mix(vec3(.1),vec3(1.,.9,.45),uNight);float al=mix(vA*.8*smoothstep(.5,.2,r),min(1.,vA*2.2)*smoothstep(.5,.0,r)*blink,uNight);
      gl_FragColor=vec4(col,al);}` }), []);
  // spirit flames drift near the lanterns and the gate
  const wisps = useMemo(() => [idx('journey'), idx('gate'), idx('process')].flatMap((si, k) => [0, 1].map((j) => ({ base: spot(shotMid(si) + 0.006 * j, (j ? -1 : 1) * (6 + k * 2), 0.01, 5 + j * 2), ph: k * 2 + j }))), []);
  const wm = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vU;void main(){vec2 q=vU-vec2(.5,.38);q.y*=q.y>0.?.45:1.;float r=length(q);float a=smoothstep(.5,0.,r)*.3;gl_FragColor=vec4(vec3(.45,.85,.95)*a,a);}` }), []);
  const wref = useRef<THREE.Mesh[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime; pm.uniforms.uTime.value = t; pm.uniforms.uCam.value.copy(camera.position); pm.uniforms.uPR.value = gl.getPixelRatio();
    wisps.forEach((w, i) => { const m = wref.current[i]; if (!m) return; m.position.set(w.base.x + Math.sin(t * 0.5 + w.ph) * 1.5, w.base.y + Math.sin(t * 1.3 + w.ph) * 0.8, w.base.z + Math.cos(t * 0.4 + w.ph) * 1.5); m.lookAt(camera.position); m.scale.setScalar(1 + Math.sin(t * 3 + w.ph) * 0.08); });
  });
  return <><points geometry={pts} material={pm} />{wisps.map((_, i) => <mesh key={i} ref={(e) => { if (e) wref.current[i] = e; }} material={wm}><planeGeometry args={[1.6, 2.4]} /></mesh>)}</>;
}

/* ---------- a skein of cranes crossing the valley, wings beating slowly ---------- */
function Cranes() {
  const { camera } = useThree();
  const d = useMemo(() => { const n = 9, m = printMaterial({ side: THREE.DoubleSide, colors: true, varyings: 'varying vec3 vC;', vertex: `vC=color;float ph=instanceMatrix[3].x*.35+instanceMatrix[3].z*.2,x=abs(position.x);wp.y+=(sin(uTime*3.1+ph-x*.35)*.55+.12)*x*2.1;`, body: `if(!gl_FrontFacing)N=-N;gl_FragColor=vec4(air(printed(vC,N,1.,vW),vW),1.);` });
    const im = new THREE.InstancedMesh(B.crane(), m, n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { const k = Math.ceil(i / 2); o.position.set((i % 2 ? 1 : -1) * k * 6.5, Math.sin(i * 2.1) * 1.6, -k * 6); o.scale.setScalar(2.1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.frustumCulled = false; return im; }, []);
  // they keep a slow circle of their own, a little ahead of the traveller, crossing from side to side
  useFrame(({ clock }) => { const t = clock.elapsedTime * 0.05, a = film.u * 6.283 + 0.62 + Math.sin(t) * 0.35, rad = 232 + Math.cos(t * 1.3) * 75, w = Math.sign(Math.cos(t)) || 1; void w;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad; const px = d.userData.x ?? x, pz = d.userData.z ?? z; d.userData.x = x; d.userData.z = z; d.position.set(x, 50 + Math.sin(t * 2.1) * 6, z);
    const dx = x - px, dz = z - pz; if (Math.hypot(dx, dz) > 1e-3) { const want = Math.atan2(dx, dz); let e = want - d.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); d.rotation.y += e * 0.02; } void camera; });
  return <primitive object={d} />;
}

/* Everything the world needs from the GPU, got behind the loader, or each new kind of object would stop the film for a few
   hundred ms on the first frame it is seen. In three steps, none of which holds the page:
   1. the shaders, handed to the driver while the models are still being built: it compiles them on its own threads. A
      program depends on where it draws (the colour space), so they are compiled for the composer's buffer, not the screen;
   2. every model, a few at a time, drawn once into a tiny target, also the ones the camera does not see yet;
   3. one quick lap of the camera, with shadows and post effects: the driver finishes each thing the first time it is really
      drawn, and that is a pause of 150-300 ms. Then `film.warm` lets the loader open. */
function Warmup() {
  const { gl, scene, camera, advance } = useThree();
  useEffect(() => {
    let dead = false; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: (window.devicePixelRatio || 1) > 1 ? 0 : 4 });
    gpu.upload = (t) => gl.initTexture(t as THREE.Texture);
    gl.debug.checkShaderErrors = process.env.NODE_ENV !== 'production'; gl.capabilities.getMaxAnisotropy(); // both questions make the page wait for the driver: never, and before it is given work
    const into = <T,>(t: THREE.WebGLRenderTarget | null, f: () => T) => { gl.setRenderTarget(t); try { return f(); } finally { gl.setRenderTarget(null); } };
    // the post effects too, each for where it draws. Asked again it costs nothing: what is compiled is kept
    const compile = () => { gpu.composer?.passes.forEach((p) => { if (p.scene && p.scene !== scene && p.camera) into(p.renderToScreen ? null : rt, () => gl.compile(p.scene as THREE.Scene, p.camera as THREE.Camera)); }); return into(rt, () => gl.compileAsync(scene, camera)); };
    const models = async () => {
      const L = 5, eye = camera.clone(), all: THREE.Object3D[] = [], lights: THREE.Object3D[] = []; eye.layers.set(L); // a layer of its own: only the batch is drawn
      scene.traverse((o) => { if ((o as THREE.Light).isLight) lights.push(o); else if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) all.push(o); });
      lights.forEach((o) => o.layers.enable(L)); gl.shadowMap.autoUpdate = false;
      for (let i = 0; i < all.length && !dead; i += 24) {
        const batch = all.slice(i, i + 24).map((o) => ({ o, v: o.visible, c: o.frustumCulled })); batch.forEach(({ o }) => { o.layers.enable(L); o.visible = true; o.frustumCulled = false; });
        try { into(rt, () => gl.render(scene, eye)); } finally { batch.forEach(({ o, v, c }) => { o.layers.disable(L); o.visible = v; o.frustumCulled = c; }); }
        await wait(0);
      }
      lights.forEach((o) => o.layers.disable(L));
    };
    (async () => {
      await wait(0); for (let k = 0; !dead && buildLeft(); k++) { if (k % 12 === 0) void compile(); await wait(30); } if (dead) return;
      await compile(); if (dead) return; await models();
      const LAP = 8; for (let k = LAP; k >= 0 && !dead; k--) { film.u = (k % LAP) / LAP; advance(performance.now()); await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 60); }); } // (a hidden tab has no animation frames)
    })().catch((e) => console.warn('warmup', e)).finally(() => { rt.dispose(); if (!dead) film.warm = true; });
    return () => { dead = true; film.warm = false; gpu.upload = () => {}; };
  }, [gl, scene, camera, advance]);
  return null;
}

export function World() {
  return <>
    <Rig />
    <Sky />
    <Land />
    <Meadow />
    <Groves />
    <Torii />
    {projects.map((_, i) => <Kakejiku key={i} pi={i} />)}
    <Garden />
    <Lanterns />
    <Ema />
    <Cranes />
    <Air />
    <Warmup />
  </>;
}
