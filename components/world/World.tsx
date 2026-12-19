'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { film } from '@/lib/store';
import { tune, timeline } from '@/lib/tune';
import { at, tangent, right, spot } from '@/lib/path';
import { shots, shotMid, projects, stack } from '@/lib/content';
import { rangeMaterial, groundMaterial, outlineMaterial, NOISE, PAPER, SKY_GLSL } from './materials';
import { DAY, day, setHour } from '@/lib/daylight';
import { groundMask, riverGap } from '@/lib/river';
import { mountedScroll, scrollPlaceholder, emaArt, sunArt, PAL } from '@/lib/textures';
import { paintTree } from '@/lib/paintedTrees';
import { paintLater, gpu, setImage } from '@/lib/idle';
import { paintPagoda, paintHall, paintBamboo, paintSusuki, paintCrane, paintBloom } from '@/lib/paintedScene';

const v = () => new THREE.Vector3();
const idx = (id: string) => shots.findIndex((s) => s.id === id);
const sideOf = (i: number) => (shots[i].side === 'l' ? 1 : -1); // text on the left -> subject on the right

/* where each shot's subject stands; the camera turns toward it as it passes */
export const subjects: THREE.Vector3[] = shots.map((s, i) => {
  const m = shotMid(i);
  if (s.id === 'gate') return at(m + 0.024).setY(6); // far enough ahead that the whole torii fits a level view
  if (s.id === 'process') return spot(m, sideOf(i) * 16, 0.014, 1.5);
  if (s.id === 'contact') return at(m + 0.05).add(tangent(m).multiplyScalar(560)).setY(60);
  if (s.id === 'open' || s.id === 'about') return at(m + 0.03).add(right(m).multiplyScalar(sideOf(i) * 40)).setY(14);
  if (s.id === 'tools') return spot(m, sideOf(i) * 26, 0.024, 7);
  return spot(m, sideOf(i) * 10, 0.01, 7);
});

/* ---------- camera ---------- */
function Rig() {
  const { camera, size } = useThree();
  const p = useMemo(v, []), ah = useMemo(v, []), lk = useMemo(v, []), sm = useMemo(v, []);
  const roll = useRef(0);
  const rgt = useMemo(v, []), sub = useMemo(v, []);
  useFrame((_, dt) => {
    const cam = camera as THREE.PerspectiveCamera, u = film.u;
    timeline.onU?.(u);
    // the gaze runs along the path ahead, always at eye height: no nodding up at a gate or down at the ground
    at(u, p); at(u + 0.02, ah); ah.y = p.y + tune.camHeight - 0.5;
    let best = 0, w = 0;
    shots.forEach((s, i) => { const m = shotMid(i), half = (s.b - s.a) / 2; const d = Math.abs(((u - m + 1.5) % 1) - 0.5) / half; const k = Math.max(0, 1 - d * d); if (k > w) { w = k; best = i; } });
    // only turn toward a subject that is still ahead; as the camera reaches and passes it (the gate), let go smoothly
    const tg = tangent(u), toS = subjects[best].clone().sub(p); const dist = toS.length(); toS.normalize();
    const ahead = Math.max(0, Math.min(1, (toS.dot(tg) - 0.25) / 0.45)) * Math.min(1, dist / 18);
    // it turns toward the shot's subject only sideways (the subject's height is ignored), and only partly
    sub.set(subjects[best].x, ah.y, subjects[best].z);
    lk.copy(ah).lerp(sub, w * tune.lookPull * ahead);
    sm.lerp(lk, 1 - Math.exp(-dt * tune.lookLag));
    right(u, rgt);
    cam.position.set(p.x + film.mx * tune.camSway + rgt.x * tune.offX, p.y + tune.camHeight + tune.offY - film.my * 1.2, p.z + rgt.z * tune.offX);
    cam.position.addScaledVector(tangent(u), tune.offZ);
    cam.lookAt(sm);
    roll.current += (-film.vel * tune.roll - roll.current) * (1 - Math.exp(-dt * 4)); cam.rotateZ(roll.current + tune.dutch);
    const fov = (size.width < 820 ? tune.fovPhone : tune.fovDesk) + tune.fovAdd; if (Math.abs(cam.fov - fov) > 0.1) { cam.fov = fov; cam.updateProjectionMatrix(); }
  });
  useEffect(() => { sm.copy(subjects[0]); }, [sm]);
  return null;
}

/* ---------- sky: a dome coloured by the hour, a vermilion sun that sets, a moon and stars at night, printed clouds ---------- */
function Sky() {
  const { camera } = useThree();
  const dome = useMemo(() => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...DAY, uT: { value: 0 } },
    vertexShader: `varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: NOISE + SKY_GLSL + `uniform float uT;varying vec3 vP;void main(){float h=vP.y;vec3 c=skyAt(h);c+=(fbm(vP.xz*6.+vP.y*3.)-.5)*.025;
      // stars come out with the night, a few of them twinkling
      if(uNight>.01){vec2 st=vec2(atan(vP.z,vP.x)*90.,vP.y*180.);vec2 ci=floor(st);float hs=h1(ci);float star=step(.982,hs)*smoothstep(.16,.02,length(fract(st)-.5))*smoothstep(.03,.3,h);
        c+=vec3(.92,.92,1.)*star*uNight*(.6+.4*sin(uT*1.7+hs*91.));}
      gl_FragColor=vec4(c,1.);}` }), []);
  const moonMat = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { ...DAY },
    vertexShader: `varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: NOISE + `uniform float uNight;varying vec2 vU;void main(){vec2 q=vU-.5;float r=length(q);
      float disc=smoothstep(.2,.19,r);float halo=exp(-r*9.)*.45;vec3 c=vec3(1.,.98,.9)*(1.-fbm(q*9.+4.)*.18*disc);
      gl_FragColor=vec4(c,(disc+halo*(1.-disc))*uNight);}` }), []);
  const moon = useRef<THREE.Mesh>(null!);
  const sunMat = useRef<THREE.MeshBasicMaterial>(null!);
  const sunTex = useMemo(() => { const t = new THREE.CanvasTexture(sunArt()); t.colorSpace = THREE.SRGBColorSpace; return t; }, []);
  const sun = useRef<THREE.Mesh>(null!), domeRef = useRef<THREE.Mesh>(null!);
  const cloudMat = (seed: number) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uSeed: { value: seed }, uT: { value: 0 }, ...DAY },
    vertexShader: `varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: NOISE + SKY_GLSL + `uniform float uSeed,uT;varying vec2 vU;void main(){vec2 p=vU*vec2(4.,1.6)+vec2(uSeed*7.1+uT*.01,uSeed);
      float base=fbm(p)*.65+fbm(p*2.3+3.)*.35;vec2 q=(vU-.5)*vec2(1.,2.2);float fall=1.-smoothstep(.15,.5,length(q)+(fbm(p*1.5)-.5)*.25);
      // printed clouds: a flat cream shape cut with a hard edge, an ink outline and curling contour lines inside
      float f=base*fall+fall*.35;if(f<.42)discard;
      float outl=smoothstep(.47,.44,f);
      float k=f*3.2;float curl=smoothstep(.06,.0,.5-abs(fract(k)-.5))*step(.56,f);
      vec3 c=mix(vec3(.95,.93,.88),vec3(.88,.86,.81),smoothstep(.5,.9,1.-vU.y)*.6);
      c=mix(c,uSkyMid*1.05,.35+uNight*.4);c=mix(c,vec3(.12,.14,.2),max(outl,curl*.75));gl_FragColor=vec4(c,1.);}` });
  const clouds = useMemo(() => Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2 + i * 0.37;
    return { m: cloudMat(i * 1.37 + 0.5), pos: new THREE.Vector3(Math.cos(a) * (330 + (i % 3) * 70), 42 + (i % 5) * 14, Math.sin(a) * (330 + (i % 3) * 70)), s: 170 + (i % 4) * 50 }; }), []);
  const cref = useRef<THREE.Mesh[]>([]);
  const sd = useMemo(() => new THREE.Vector3(), []), md = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    setHour(film.u); dome.uniforms.uT.value = clock.elapsedTime;
    domeRef.current.position.copy(camera.position);
    const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
    // the sun sinks with the hour (behind the ranges at sunset); the moon rises on the other side of the view
    sun.current.position.set(camera.position.x + f.x * 700 + f.z * 220, day.sun, camera.position.z + f.z * 700 - f.x * 220); sun.current.lookAt(camera.position);
    sun.current.visible = day.sun > -30; if (sunMat.current) sunMat.current.opacity = 1 - day.night * 0.8;
    moon.current.position.set(camera.position.x + f.x * 700 - f.z * 260, 135, camera.position.z + f.z * 700 + f.x * 260); moon.current.lookAt(camera.position); moon.current.visible = day.night > 0.01;
    // the light the water mirrors: the sun by day, the moon by night
    sd.copy(sun.current.position).sub(camera.position).normalize(); md.copy(moon.current.position).sub(camera.position).normalize();
    DAY.uSunDir.value.copy(sd).lerp(md, Math.min(1, day.night * 1.4)).normalize();
    cref.current.forEach((m) => m && m.lookAt(camera.position.x, m.position.y, camera.position.z)); clouds.forEach((c) => (c.m.uniforms.uT.value = performance.now() / 1000));
  });
  return <>
    <mesh ref={domeRef} material={dome} renderOrder={-10}><sphereGeometry args={[1500, 32, 16]} /></mesh>
    <mesh ref={sun} renderOrder={-7}><planeGeometry args={[150, 150]} /><meshBasicMaterial ref={sunMat} map={sunTex} transparent depthWrite={false} fog={false} toneMapped={false} /></mesh>
    <mesh ref={moon} material={moonMat} renderOrder={-7}><planeGeometry args={[120, 120]} /></mesh>
    {clouds.map((c, i) => <mesh key={i} ref={(e) => { if (e) cref.current[i] = e; }} material={c.m} position={c.pos} scale={[c.s, c.s * 0.34, 1]} renderOrder={-8}><planeGeometry args={[1, 1]} /></mesh>)}
  </>;
}

/* ---------- mountains: layered ranges with atmospheric colour, pines on the near ridges, mist bands ---------- */
function Mountains() {
  const { camera } = useThree();
  const items = useMemo(() => {
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const out: { m: THREE.ShaderMaterial; pos: THREE.Vector3; sc: THREE.Vector3 }[] = [];
    // all of them out on the horizon, beyond the camera's loop (radius 180-280): ranges set inside the valley stood
    // right beside the path and covered the view
    for (let i = 0; i < 70; i++) {
      const a = r() * Math.PI * 2, rad = 500 + r() * 360; // the panels turn to face the camera: far enough out that their ends never swing near it
      const w = 380 + r() * 420, h = 170 + r() * 170; // bigger, as they stand further out
      out.push({ m: rangeMaterial(r() * 90, 0.3 + r() * 0.28, 2 + r() * 2.6, 0.45 + r() * 0.45, w / h), pos: new THREE.Vector3(Math.cos(a) * rad, -h * 0.3 - 3 + r() * 4, Math.sin(a) * rad), sc: new THREE.Vector3(w, h, 1) });
    }
    return out;
  }, []);
  const mist = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, ...DAY },
    vertexShader: `varying vec2 vU;varying vec3 vW;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: NOISE + SKY_GLSL + `uniform float uT;varying vec2 vU;varying vec3 vW;void main(){float a=smoothstep(0.,.35,vU.y)*smoothstep(1.,.45,vU.y)*smoothstep(0.,.2,vU.x)*smoothstep(1.,.8,vU.x);
      a*=.35+.65*fbm(vec2(vW.x*.01+uT*.01,vW.z*.01));gl_FragColor=vec4(mix(vec3(.97,.95,.92),uSkyLow*1.25,max(uNight,.25)),a*.55);}` }), []);
  const mists = useMemo(() => { let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; return Array.from({ length: 26 }, () => { const a = r() * Math.PI * 2, rad = 120 + r() * 380; return new THREE.Vector3(Math.cos(a) * rad, 2 + r() * 10, Math.sin(a) * rad); }); }, []);
  const refs = useRef<THREE.Mesh[]>([]), prefs = useRef<THREE.Mesh[]>([]), mrefs = useRef<THREE.Mesh[]>([]);
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), []);
  useFrame(({ clock }) => {
    const c = camera.position;
    items.forEach((it, i) => { const m = refs.current[i]; if (!m) return; m.lookAt(c.x, m.position.y, c.z); it.m.uniforms.uCam.value.copy(c); it.m.uniforms.uTime.value = clock.elapsedTime; });
    prefs.current.forEach((m) => m && m.lookAt(c.x, m.position.y, c.z)); mrefs.current.forEach((m) => m && m.lookAt(c.x, m.position.y, c.z)); mist.uniforms.uT.value = clock.elapsedTime;
  });
  return <group>
    {items.map((it, i) => <mesh key={i} ref={(e) => { if (e) refs.current[i] = e; }} geometry={geo} material={it.m} position={it.pos} scale={it.sc} renderOrder={-9} />)}
    {mists.map((p, i) => <mesh key={'m' + i} ref={(e) => { if (e) mrefs.current[i] = e; }} material={mist} position={p} scale={[160, 24, 1]} renderOrder={-1}><planeGeometry args={[1, 1]} /></mesh>)}
  </group>;
}

function Atmosphere() {
  const { scene } = useThree(); const c = useMemo(() => new THREE.Color(), []);
  useFrame(() => { const f = scene.fog as THREE.Fog | null; if (!f) return; f.near = tune.fogNear; f.far = tune.fogFar; f.color.copy(day.fog); void c; });
  return null;
}

function Ground() {
  const { camera } = useThree(); const m = useMemo(() => groundMaterial(groundMask()), []);
  useFrame(({ clock }) => { m.uniforms.uCam.value.copy(camera.position); m.uniforms.uT.value = clock.elapsedTime; });
  return <mesh material={m} rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.6, 0]} renderOrder={-3}><planeGeometry args={[1800, 1800]} /></mesh>;
}

/* ---------- materials for solid things: soft toon light, ink outline ---------- */
const toon = (color: string, emissive = '#000000') => new THREE.MeshToonMaterial({ color, emissive });
function Inked({ geo, mat, w = 0.06, ...p }: { geo: THREE.BufferGeometry; mat: THREE.Material; w?: number } & Record<string, unknown>) {
  const o = useMemo(() => outlineMaterial(w), [w]);
  return <group {...p}><mesh geometry={geo} material={mat} /><mesh geometry={geo} material={o} /></group>;
}
const facing = (u: number) => { const t = tangent(u); return Math.atan2(t.x, t.z); };

// a beam whose ends sweep upward, like the kasagi of a torii or the eaves of a roof
function sweptBeam(len: number, h: number, d: number, lift: number) {
  const g = new THREE.BoxGeometry(len, h, d, 40, 2, 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (len / 2); p.setY(i, p.getY(i) + Math.pow(Math.abs(x), 3.2) * lift); }
  g.computeVertexNormals(); return g;
}

/* ---------- the gate: vermilion torii with a black swept kasagi, two oni masks keep watch ---------- */
function Torii() {
  const i = idx('gate'), u = shotMid(i) + 0.024, p = at(u), ry = facing(u);
  const red = useMemo(() => toon(PAL.vermilion), []), black = useMemo(() => toon('#17130f'), []), gold = useMemo(() => toon(PAL.gold), []);
  const g = useMemo(() => ({ post: new THREE.CylinderGeometry(0.5, 0.6, 12, 28), kasagi: sweptBeam(19, 0.85, 1.6, 1.3), shimaki: new THREE.BoxGeometry(16.2, 0.7, 1.25), nuki: new THREE.BoxGeometry(15, 0.6, 0.75), gakuzuka: new THREE.BoxGeometry(0.6, 1.6, 0.6), base: new THREE.CylinderGeometry(0.85, 0.95, 1.6, 28), kusabi: new THREE.BoxGeometry(0.3, 0.8, 0.95) }), []);
  const plaque = useMemo(() => { const c = document.createElement('canvas'); c.width = 128; c.height = 200; const x = c.getContext('2d')!; x.fillStyle = '#17130f'; x.fillRect(0, 0, 128, 200); x.strokeStyle = PAL.gold; x.lineWidth = 8; x.strokeRect(6, 6, 116, 188);
    const draw = () => { x.fillStyle = '#17130f'; x.fillRect(14, 14, 100, 172); x.fillStyle = PAL.gold; x.font = '400 72px Brush, serif'; x.textAlign = 'center'; x.fillText('縁', 64, 90); x.fillText('道', 64, 170); t.needsUpdate = true; };
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; draw(); document.fonts.ready.then(draw); return t; }, []);
  return <group position={[p.x, -1.6, p.z]} rotation={[0, ry, 0]}>
    {[-5.6, 5.6].map((x) => <group key={x}><Inked geo={g.post} mat={red} position={[x, 6.8, 0]} /><Inked geo={g.base} mat={black} position={[x, 0.8, 0]} /><Inked geo={g.kusabi} mat={red} position={[x + (x > 0 ? -0.7 : 0.7), 9.6, 0]} /></group>)}
    <Inked geo={g.nuki} mat={red} position={[0, 9.6, 0]} />
    <Inked geo={g.gakuzuka} mat={red} position={[0, 10.7, 0]} />
    <Inked geo={g.shimaki} mat={red} position={[0, 11.9, 0]} />
    <Inked geo={g.kasagi} mat={black} position={[0, 12.65, 0]} />
    <mesh position={[0, 10.75, 0.4]}><planeGeometry args={[1.5, 2.3]} /><meshBasicMaterial map={plaque} toneMapped={false} /></mesh>
    <mesh position={[0, 10.75, 0.38]}><boxGeometry args={[1.7, 2.5, 0.05]} /><meshToonMaterial color={PAL.gold} /></mesh>
    <mesh material={gold} position={[0, 0.1, 0]} visible={false}><boxGeometry args={[1, 1, 1]} /></mesh>
  </group>;
}

/* ---------- a hanging scroll in its brocade mount, under a little roof, for each project ---------- */
function Kakejiku({ pi }: { pi: number }) {
  const pr = projects[pi], i = idx(pr.id), m = shotMid(i), side = sideOf(i);
  const pos = spot(m, side * 10, 0.01, 0), look = at(m), ry = Math.atan2(look.x - pos.x, look.z - pos.z);
  const wood = useMemo(() => toon('#5b3a22'), []), black = useMemo(() => toon('#17130f'), []), gold = useMemo(() => toon(PAL.gold), []), red = useMemo(() => toon(PAL.vermilion), []);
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
  const paper = useMemo(() => new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, toneMapped: false }), [texture]);
  const g = useMemo(() => ({ post: new THREE.BoxGeometry(0.42, 14, 0.42), beam: new THREE.BoxGeometry(7.8, 0.4, 0.5), roof: sweptBeam(9.4, 0.45, 2.2, 0.55), roller: new THREE.CylinderGeometry(0.17, 0.17, 5.8, 16).rotateZ(Math.PI / 2), knob: new THREE.CylinderGeometry(0.26, 0.26, 0.5, 16).rotateZ(Math.PI / 2),
    sheet: (() => { const s = new THREE.PlaneGeometry(5.4, 11.4, 24, 1); const a = s.attributes.position; for (let k = 0; k < a.count; k++) a.setZ(k, Math.cos((a.getX(k) / 2.7) * Math.PI * 0.5) * 0.2); s.computeVertexNormals(); return s; })() }), []);
  const sway = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => { if (sway.current) { sway.current.rotation.y = Math.sin(clock.elapsedTime * 0.6 + pi) * 0.06 + film.vel * 0.15; sway.current.rotation.z = Math.sin(clock.elapsedTime * 0.8 + pi * 2) * 0.012; } });
  return <group position={[pos.x, -1.6, pos.z]} rotation={[0, ry, 0]}>
    <Inked geo={g.post} mat={wood} position={[-3.7, 7, 0]} /><Inked geo={g.post} mat={wood} position={[3.7, 7, 0]} />
    <Inked geo={g.beam} mat={wood} position={[0, 13.4, 0]} />
    <Inked geo={g.roof} mat={black} position={[0, 14.3, 0]} />
    <mesh position={[0, 13.95, 0.3]}><boxGeometry args={[0.6, 0.6, 0.1]} /><meshToonMaterial color={PAL.gold} /></mesh>
    <group ref={sway} position={[0, 13.1, 0.35]}>
      <mesh position={[0, -0.25, 0]}><cylinderGeometry args={[0.03, 0.03, 0.6, 6]} /><meshToonMaterial color={PAL.vermilion} /></mesh>
      <Inked geo={g.roller} mat={black} position={[0, -0.55, 0]} w={0.03} />
      <mesh geometry={g.sheet} material={paper} position={[0, -6.3, 0]} />
      <Inked geo={g.roller} mat={black} position={[0, -12.05, 0.05]} w={0.03} />
      <mesh geometry={g.knob} material={gold} position={[-3.1, -12.05, 0.05]} /><mesh geometry={g.knob} material={gold} position={[3.1, -12.05, 0.05]} />
      <mesh material={red} position={[2.2, -13.0, 0.1]}><sphereGeometry args={[0.18, 10, 8]} /></mesh>
    </group>
  </group>;
}

/* ---------- the process as a karesansui: raked sand and three stones, one for each step ---------- */
function Garden() {
  const i = idx('process'), m = shotMid(i), side = sideOf(i);
  const pos = spot(m, side * 16, 0.014, 0), look = at(m), ry = Math.atan2(look.x - pos.x, look.z - pos.z);
  const stones = [[-6, 0, 1.6, 1.1], [0, -1.5, 2.3, 1.6], [6.2, 0.5, 3.2, 2.3]]; // x, z, height, width: the stones grow with each step
  const sand = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uS: { value: stones.map((s) => new THREE.Vector3(s[0], s[1], s[3] + 1)) } },
    vertexShader: `varying vec2 vP;varying vec2 vU;void main(){vU=uv;vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: NOISE + `uniform vec3 uS[3];varying vec2 vP;varying vec2 vU;void main(){
      vec2 p=vec2(vP.x,-vP.y);float d=1e9;float ring=0.;
      for(int k=0;k<3;k++){float dd=length(p-uS[k].xy)-uS[k].z;if(dd<d){d=dd;}}
      float lines=d<4.5?sin(d*6.2832/0.7):sin(p.y*6.2832/0.7);           // concentric around stones, straight elsewhere
      float groove=smoothstep(.2,.9,lines);vec3 c=mix(vec3(.82,.79,.72),vec3(.93,.91,.86),groove)-n2(vP*3.)*.03;
      float edge=smoothstep(.5,.46,max(abs(vU.x-.5),abs(vU.y-.5)));gl_FragColor=vec4(c,edge*.96);}` }), []);
  const rock = useMemo(() => { const g = new THREE.IcosahedronGeometry(1, 3); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); const n = 1 + Math.sin(x * 3.1 + z * 2.3) * 0.12 + Math.sin(y * 5.7 + x) * 0.07; p.setXYZ(k, x * n, Math.max(-0.2, y) * n, z * n); } g.computeVertexNormals(); return g; }, []);
  const stone = useMemo(() => toon('#6f6c66'), []), moss = useMemo(() => toon('#4f7f4e'), []), wood = useMemo(() => toon('#5b3a22'), []);
  const tags = useMemo(() => ['一', '二', '三'].map((ch) => { const c = document.createElement('canvas'); c.width = 128; c.height = 160; const x = c.getContext('2d')!; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const draw = () => { x.fillStyle = '#e9dcc0'; x.fillRect(0, 0, 128, 160); x.strokeStyle = '#5b3a22'; x.lineWidth = 8; x.strokeRect(4, 4, 120, 152); x.fillStyle = '#141210'; x.font = '400 96px Brush, serif'; x.textAlign = 'center'; x.fillText(ch, 64, 112); t.needsUpdate = true; }; draw(); document.fonts.ready.then(draw); return t; }), []);
  return <group position={[pos.x, -1.55, pos.z]} rotation={[0, ry, 0]}>
    <mesh material={sand} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[26, 14, 1, 1]} /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}><planeGeometry args={[27.5, 15.5]} /><meshToonMaterial color="#5b3a22" /></mesh>
    {stones.map(([x, z, h, w], k) => <group key={k} position={[x, 0, z]}>
      <Inked geo={rock} mat={stone} scale={[w, h, w * 0.85]} w={0.03} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}><ringGeometry args={[w * 0.95, w * 1.25, 32]} /><primitive object={moss} attach="material" /></mesh>
      <group position={[0, 0, w + 1.6]}>
        <mesh material={wood} position={[0, 0.6, 0]}><boxGeometry args={[0.12, 1.2, 0.12]} /></mesh>
        <mesh position={[0, 1.55, 0.05]}><planeGeometry args={[1.1, 1.4]} /><meshBasicMaterial map={tags[k]} toneMapped={false} /></mesh>
      </group>
    </group>)}
  </group>;
}

/* ---------- stone lanterns with warm light, marking the years ---------- */
function Lanterns() {
  const i = idx('journey'), s = shots[i];
  const stone = useMemo(() => toon('#8d877c'), []), dark = useMemo(() => toon('#4b463f'), []);
  const glow = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffbe73', toneMapped: false }), []);
  const halo = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...DAY },
    vertexShader: `varying vec2 vU;void main(){vU=uv;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy;gl_Position=projectionMatrix*c;}`,
    fragmentShader: `uniform float uNight;varying vec2 vU;void main(){float r=length(vU-.5);float a=exp(-r*7.)*(.15+uNight*.85);gl_FragColor=vec4(vec3(1.,.72,.38)*a,a);}` }), []);
  const g = useMemo(() => ({ base: new THREE.CylinderGeometry(1.1, 1.4, 0.8, 8), shaft: new THREE.CylinderGeometry(0.45, 0.55, 3, 8), table: new THREE.BoxGeometry(2.2, 0.5, 2.2), fire: new THREE.BoxGeometry(1.6, 1.6, 1.6), roof: new THREE.ConeGeometry(2.3, 1.4, 4), jewel: new THREE.SphereGeometry(0.35, 10, 8) }), []);
  return <group>{[0, 1, 2, 3].map((k) => { const u = s.a + (s.b - s.a) * (0.15 + k * 0.24); const pos = spot(u, (k % 2 ? -1 : 1) * 7.5, 0.004, 0); const ry = facing(u) + Math.PI / 4;
    return <group key={k} position={[pos.x, -1.6, pos.z]} rotation={[0, ry, 0]}>
      <Inked geo={g.base} mat={dark} position={[0, 0.4, 0]} /><Inked geo={g.shaft} mat={stone} position={[0, 2.3, 0]} /><Inked geo={g.table} mat={stone} position={[0, 4, 0]} />
      <Inked geo={g.fire} mat={stone} position={[0, 5, 0]} /><mesh material={glow} position={[0, 5, 0]}><boxGeometry args={[1.65, 0.85, 0.9]} /></mesh><mesh material={glow} position={[0, 5, 0]}><boxGeometry args={[0.9, 0.85, 1.65]} /></mesh>
      <Inked geo={g.roof} mat={dark} position={[0, 6.5, 0]} rotation={[0, Math.PI / 4, 0]} /><Inked geo={g.jewel} mat={dark} position={[0, 7.35, 0]} />
      <pointLight color="#ffb05a" intensity={18} distance={14} position={[0, 5, 0]} />
      <mesh material={halo} position={[0, 5, 0]} renderOrder={2}><planeGeometry args={[9, 9]} /></mesh>
    </group>; })}</group>;
}

/* ---------- the tools, written on ema plaques on a little shrine rack, with omamori and kitsune masks ---------- */
function Ema() {
  const i = idx('tools'), m = shotMid(i), side = sideOf(i);
  const pos = spot(m, side * 22, 0.024, 0), look = at(m), ry = Math.atan2(look.x - pos.x, look.z - pos.z);
  const wood = useMemo(() => toon('#5b3a22'), []), black = useMemo(() => toon('#17130f'), []);
  const mats = useMemo(() => stack.map(() => { const t = new THREE.CanvasTexture(document.createElement('canvas')); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, transparent: true, toneMapped: false }); }), []);
  useEffect(() => mats.forEach((mm, k) => paintLater(() => setImage(mm.map!, emaArt(stack[k], 50 + k)))), [mats]);
  const omamori = [PAL.jade, PAL.indigo, PAL.vermilion, PAL.sakura, PAL.gold];
  const refs = useRef<THREE.Object3D[]>([]);
  useFrame(({ clock }) => refs.current.forEach((r, k) => { if (r) r.rotation.z = Math.sin(clock.elapsedTime * 1.1 + k) * 0.05 + film.vel * 0.2; }));
  const post = useMemo(() => new THREE.BoxGeometry(0.45, 12, 0.45), []), beam = useMemo(() => new THREE.BoxGeometry(18, 0.3, 0.3), []), roof = useMemo(() => sweptBeam(20, 0.5, 2.4, 0.9), []);
  return <group position={[pos.x, -1.6, pos.z]} rotation={[0, ry, 0]}>
    <Inked geo={post} mat={wood} position={[-9, 6, 0]} /><Inked geo={post} mat={wood} position={[9, 6, 0]} />
    <Inked geo={roof} mat={black} position={[0, 12.2, 0]} />
    <Inked geo={beam} mat={wood} position={[0, 10.4, 0]} /><Inked geo={beam} mat={wood} position={[0, 6.4, 0]} />
    {stack.map((_, k) => { const row = k < 6 ? 0 : 1, col = k % 6; return <group key={k} ref={(e) => { if (e) refs.current[k] = e; }} position={[-6.9 + col * 2.75, row ? 6.15 : 10.15, 0.25]}>
      <mesh material={mats[k]} position={[0, -1.05, 0]}><planeGeometry args={[2.5, 1.8]} /></mesh></group>; })}
    {omamori.map((c, k) => <group key={'o' + k} ref={(e) => { if (e) refs.current[20 + k] = e; }} position={[-6 + k * 3, 2.9, 0.3]}>
      <mesh position={[0, -0.9, 0]}><boxGeometry args={[0.8, 1.2, 0.2]} /><meshToonMaterial color={c} /></mesh>
      <mesh position={[0, -0.35, 0.11]}><boxGeometry args={[0.8, 0.12, 0.02]} /><meshToonMaterial color={PAL.gold} /></mesh>
      <mesh position={[0, 0.05, 0]}><torusGeometry args={[0.18, 0.05, 8, 16]} /><meshToonMaterial color={PAL.gold} /></mesh></group>)}
  </group>;
}

/* ---------- the last view: a snow-capped mountain ---------- */
function Fuji() {
  const pos = subjects[idx('contact')]; const { camera } = useThree();
  const mat = useMemo(() => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uShow: { value: 1 } },
    vertexShader: `varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: NOISE + `uniform float uShow;varying vec2 vU;void main(){float u=(vU.x-.5)*2.;float au=abs(u);
      float top=.8-pow(au,.72)*.64+(n2(vec2(vU.x*40.,1.))-.5)*.008;top=min(top,.76+(n2(vec2(vU.x*90.,3.))-.5)*.01);
      float y=vU.y;if(y>top)discard;float d=top-y;
      float sl=top-.14-abs(sin(u*23.))*.05*(1.-au)-n2(vec2(u*14.,2.))*.05;float snow=step(sl,y)*step(au,.42);
      float wash=(exp(-d*9.)*.55+.2)*(.7+fbm(vec2(vU.x*30.,y*3.))*.5);float a=wash*(1.-smoothstep(.05,.6,d)*.92);a=mix(a,0.,snow);
      a=max(a,smoothstep(.006,0.,d)*.9);a*=smoothstep(.95,.35,au)*smoothstep(0.,.3,y);
      vec3 col=mix(vec3(.17,.22,.36),vec3(.08,.08,.1),smoothstep(.0,.3,d));
      gl_FragColor=vec4(col,a*.85*uShow);}` }), []);
  const ref = useRef<THREE.Mesh>(null!);
  useFrame(() => { if (!ref.current) return; ref.current.lookAt(camera.position.x, ref.current.position.y, camera.position.z);
    // it belongs to the last shots: elsewhere this huge backdrop showed one slope of its ink outline as a thin
    // diagonal line across the sky (at the start of the film it cut right through the sun). It rises in over the
    // last shots and is gone before the loop comes round to the opening again.
    const f = ((film.u % 1) + 1) % 1, S = THREE.MathUtils.smoothstep;
    mat.uniforms.uShow.value = S(f, 0.78, 0.88) * (1 - S(f, 0.985, 0.999));
    ref.current.visible = mat.uniforms.uShow.value > 0.001; });
  return <mesh ref={ref} material={mat} position={[pos.x, 70, pos.z]} renderOrder={-1}><planeGeometry args={[900, 270]} /></mesh>;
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
      vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;float d=-mv.z;gl_PointSize=uPR*(s>.45?2.8:1.)*(1.+s*3.)*(70./d);vA=smoothstep(120.,15.,d)*smoothstep(1.,6.,d)*(s>.45?.85:.35+s*.5);}`,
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

/* ---------- the countryside, painted: trees, bamboo, pampas grass, halls and pagodas ----------
   Every prop is a painted canvas on a panel that turns to face the camera (only around the vertical axis).
   Nothing stands closer to the camera's rails than `near`, and nothing crowds a shot's subject. */
type Kind = 'sakura' | 'bonsai' | 'plum' | 'maple' | 'bamboo' | 'susuki' | 'hall' | 'pagoda';
const PLAN: { k: Kind; n: number; sd: [number, number]; h: [number, number]; vars: number; near: number }[] = [
  { k: 'susuki', n: 150, sd: [9, 46], h: [2.2, 3.8], vars: 4, near: 8 },
  { k: 'sakura', n: 34, sd: [26, 95], h: [11, 18], vars: 5, near: 22 },
  { k: 'plum', n: 30, sd: [26, 95], h: [9, 14], vars: 4, near: 22 },
  { k: 'maple', n: 30, sd: [26, 105], h: [10, 16], vars: 4, near: 22 },
  { k: 'bonsai', n: 8, sd: [30, 70], h: [6, 8.5], vars: 3, near: 26 },
  { k: 'bamboo', n: 22, sd: [30, 95], h: [17, 25], vars: 4, near: 26 },
  { k: 'hall', n: 9, sd: [70, 150], h: [16, 22], vars: 3, near: 60 },
  { k: 'pagoda', n: 6, sd: [95, 190], h: [42, 58], vars: 2, near: 80 },
];
function paintKind(k: Kind, seed: number) {
  if (k === 'sakura' || k === 'bonsai') return { c: paintTree(k, seed), a: 640 / 760 };
  if (k === 'plum' || k === 'maple') return paintBloom(k, seed);
  if (k === 'bamboo') return paintBamboo(seed);
  if (k === 'susuki') return paintSusuki(seed);
  if (k === 'hall') return paintHall(seed);
  return paintPagoda(seed);
}
function Countryside() {
  const { camera } = useThree();
  const data = useMemo(() => {
    let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const rail = Array.from({ length: 480 }, (_, i) => at(i / 480));
    const clear = (p: THREE.Vector3, near: number) => rail.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > near) && subjects.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 14);
    // each variant is painted later, in idle time (see lib/idle): until then its panel is an empty, invisible canvas
    type Variant = { m: THREE.MeshBasicMaterial; a: number; k: Kind; seed: number };
    const variants: Variant[] = [];
    const out: { v: Variant; pos: THREE.Vector3; sign: number; h: number }[] = [];
    PLAN.forEach((pl, pi) => {
      const mats = Array.from({ length: pl.vars }, (_, j) => {
        const t = new THREE.CanvasTexture(document.createElement('canvas')); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        const v: Variant = { m: new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.04, depthWrite: false, fog: true, side: THREE.DoubleSide }), a: 1, k: pl.k, seed: 11 + pi * 31 + j * 14 };
        variants.push(v); return v; });
      let placed = 0, tries = 0;
      while (placed < pl.n && tries++ < pl.n * 40) {
        const u = r(), sd = (r() < 0.5 ? -1 : 1) * (pl.sd[0] + Math.pow(r(), 0.8) * (pl.sd[1] - pl.sd[0])), p = spot(u, sd, 0, 0);
        if (!clear(p, pl.near)) continue;
        if (riverGap(p.x, p.z) < (pl.k === 'susuki' ? 0.5 : pl.k === 'hall' || pl.k === 'pagoda' ? 12 : 5)) continue;
        const v0 = mats[placed % pl.vars], h = pl.h[0] + r() * (pl.h[1] - pl.h[0]);
        out.push({ v: v0, pos: new THREE.Vector3(p.x, -1.6 + h / 2, p.z), sign: r() < 0.5 ? -1 : 1, h }); placed++;
      }
    });
    return { out, variants };
  }, []);
  const refs = useRef<THREE.Mesh[]>([]);
  useEffect(() => data.variants.forEach((v) => paintLater(() => {
    const art = paintKind(v.k, v.seed); setImage(v.m.map!, art.c); v.a = art.a;
    data.out.forEach((o, i) => { if (o.v === v && refs.current[i]) refs.current[i].scale.x = o.h * v.a * o.sign; });
  }, true)), [data]);
  useFrame(() => refs.current.forEach((m) => m && m.lookAt(camera.position.x, m.position.y, camera.position.z)));
  return <group>{data.out.map((t, i) => <mesh key={i} ref={(e) => { if (e) refs.current[i] = e; }} material={t.v.m} position={t.pos} scale={[t.h * t.v.a * t.sign, t.h, 1]}><planeGeometry args={[1, 1]} /></mesh>)}</group>;
}

/* ---------- a skein of cranes crossing the sky, wings beating slowly ---------- */
function Cranes() {
  const { camera } = useThree();
  const mat = useMemo(() => { const art = paintCrane(3); const t = new THREE.CanvasTexture(art.c); t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }); }, []);
  const birds = useMemo(() => Array.from({ length: 7 }, (_, i) => ({ off: new THREE.Vector3(-i * 7 - (i % 2) * 3, (i % 2 ? 1 : -1) * (i * 1.6), (i % 3) * 4 - 4), ph: i * 0.9 })), []);
  const refs = useRef<THREE.Mesh[]>([]);
  const R = new THREE.Vector3(), F = new THREE.Vector3(), P = new THREE.Vector3(), V = new THREE.Vector3();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // the skein rides a slow circle around the valley, high up, crossing the camera's view now and then
    const a = t * 0.035, rad = 260;
    const lead = P.set(Math.cos(a) * rad, 44 + Math.sin(t * 0.2) * 4, Math.sin(a) * rad);
    const dir = V.set(-Math.sin(a), 0, Math.cos(a));
    camera.getWorldDirection(F); R.crossVectors(F, camera.up).normalize();
    const facing = Math.sign(dir.dot(R)) || 1;
    birds.forEach((b, i) => { const m = refs.current[i]; if (!m) return;
      m.position.copy(lead).addScaledVector(dir, b.off.x).add(new THREE.Vector3(0, b.off.y, 0)).addScaledVector(new THREE.Vector3(dir.z, 0, -dir.x), b.off.z);
      m.lookAt(camera.position); const flap = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.6 + b.ph));
      m.scale.set(9 * facing, 5.1 * flap, 1); });
  });
  return <group>{birds.map((_, i) => <mesh key={i} ref={(e) => { if (e) refs.current[i] = e; }} material={mat} renderOrder={-6}><planeGeometry args={[1, 1]} /></mesh>)}</group>;
}

/* compile every shader once, up front, and let painted textures go straight to the GPU: otherwise each new kind of
   object compiles its program on the first frame it is seen, a pause of a few hundred ms in the middle of a move */
function Warmup() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    gpu.upload = (t) => gl.initTexture(t as THREE.Texture);
    const id = requestAnimationFrame(() => { gl.compileAsync(scene, camera).catch(() => gl.compile(scene, camera)); });
    return () => { cancelAnimationFrame(id); gpu.upload = () => {}; };
  }, [gl, scene, camera]);
  return null;
}

export function World() {
  return <>
    <Warmup />
    <color attach="background" args={[PAPER]} />
    <fog attach="fog" args={['#eadcc3', 110, 600]} />
    <ambientLight intensity={1.1} color="#fff3e2" />
    <directionalLight position={[-60, 90, 40]} intensity={1.6} color="#fff1dc" />
    <hemisphereLight args={['#f6efe2', '#4a4a5a', 0.6]} />
    <Rig />
    <Atmosphere />
    <Sky />
    <Ground />
    <Mountains />
    <Torii />
    {projects.map((_, i) => <Kakejiku key={i} pi={i} />)}
    <Garden />
    <Lanterns />
    <Countryside />
    <Cranes />
    <Ema />
    <Fuji />
    <Air />
  </>;
}
