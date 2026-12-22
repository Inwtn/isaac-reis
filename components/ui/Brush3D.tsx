'use client';
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { brushState } from '@/lib/store';

/* A fude, modelled: bamboo handle with nodes, lacquered ferrule and cap with a red cord, and a tuft of hair
   whose tip is soaked black. The tuft bends against the direction of travel and flattens under pressure;
   between strokes the brush lifts off the paper and its shadow separates. */
const TIP = 70; // tuft length in px at scale 1
const live = { vis: 0 };

/* its shaders are compiled behind the loader, on the driver's own threads, not on the first stroke */
function Warm() {
  const { gl, scene, camera } = useThree();
  useEffect(() => { gl.debug.checkShaderErrors = process.env.NODE_ENV !== 'production'; gl.compileAsync(scene, camera).catch(() => {}); }, [gl, scene, camera]);
  return null;
}
/* the canvas renders on demand: only while the brush writes or is still fading in or out */
function Waker() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => { let r = 0; const t = () => { r = requestAnimationFrame(t); if (brushState.on || live.vis > 0.02) invalidate(); }; r = requestAnimationFrame(t); return () => cancelAnimationFrame(r); }, [invalidate]);
  return null;
}

function bambooTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, '#7d5b2c'); g.addColorStop(0.35, '#c79c5c'); g.addColorStop(0.55, '#d8b06d'); g.addColorStop(1, '#6e4f24'); x.fillStyle = g; x.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 140; i++) { x.strokeStyle = `rgba(${Math.random() < 0.5 ? '70,45,15' : '240,215,160'},${0.05 + Math.random() * 0.12})`; x.lineWidth = 0.6 + Math.random() * 1.6; const xx = Math.random() * 256; x.beginPath(); x.moveTo(xx, 0); x.lineTo(xx + (Math.random() - 0.5) * 6, 512); x.stroke(); }
  for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(60,35,10,${0.08 + Math.random() * 0.12})`; x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 512, 2 + Math.random() * 6, 1 + Math.random() * 2, 0, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

function Fude() {
  const { size } = useThree();
  const grp = useRef<THREE.Group>(null!), tilt = useRef<THREE.Group>(null!), shadow = useRef<THREE.Mesh>(null!);
  const tuft = useMemo(() => {
    const prof = [[0, 0], [2.5, 2], [5.5, 7], [8.5, 15], [10.8, 26], [12, 38], [12, 50], [11, 60], [10.2, TIP]].map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(prof, 40); const pos = g.attributes.position; const col = new Float32Array(pos.count * 3);
    const ink = new THREE.Color('#0b0908'), wet = new THREE.Color('#2a221b'), hair = new THREE.Color('#efe5d2');
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / TIP; const c = y < 0.42 ? ink.clone().lerp(wet, y / 0.42) : wet.clone().lerp(hair, Math.min(1, (y - 0.42) / 0.25)); col.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.userData.base = Float32Array.from(pos.array as Float32Array); return g;
  }, []);
  const mats = useMemo(() => ({
    hair: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 }),
    bamboo: new THREE.MeshStandardMaterial({ map: bambooTexture(), roughness: 0.55 }),
    lacquer: new THREE.MeshStandardMaterial({ color: '#1a0f0b', roughness: 0.22, metalness: 0.15 }),
    red: new THREE.MeshStandardMaterial({ color: '#b3342a', roughness: 0.6 }),
    node: new THREE.MeshStandardMaterial({ color: '#6b4a22', roughness: 0.6 }),
  }), []);
  const shadowTex = useMemo(() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; const g = x.createRadialGradient(64, 64, 2, 64, 64, 62); g.addColorStop(0, 'rgba(20,15,10,.55)'); g.addColorStop(1, 'rgba(20,15,10,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }, []);
  const S = useRef({ x: -400, y: -400, lift: 1, vis: 0, bx: 0, by: 0, press: 0 });
  useFrame(({ clock }, dt) => {
    const b = brushState, s = S.current, W = size.width, H = size.height;
    const k = 1 - Math.exp(-dt * 22);
    s.vis += ((b.on ? 1 : 0) - s.vis) * (1 - Math.exp(-Math.min(dt, 0.05) * 5)); live.vis = s.vis;
    if (s.vis < 0.02 && b.on) { s.x = b.x + 220; s.y = b.y - 260; }
    s.x += (b.x - s.x) * k; s.y += (b.y - s.y) * k;
    s.lift += ((b.down ? 0 : 1) - s.lift) * (1 - Math.exp(-dt * 10));
    s.press += ((b.down ? b.p : 0) - s.press) * (1 - Math.exp(-dt * 14));
    // the hair trails behind the motion
    const len = Math.hypot(b.dx, b.dy) || 1; s.bx += (-(b.dx / len) - s.bx) * 0.2; s.by += ((b.dy / len) - s.by) * 0.2;
    const scale = Math.min(W, H * 1.4) / 900;
    const lift = s.lift * 26 * scale;
    grp.current.position.set(s.x - W / 2, H / 2 - s.y + lift, 0);
    grp.current.scale.setScalar(scale * (0.6 + 0.4 * s.vis));
    grp.current.visible = s.vis > 0.02;
    const idle = Math.sin(clock.elapsedTime * 1.3) * 0.02;
    tilt.current.rotation.set(-0.62 + idle - s.by * 0.12, 0, -0.2 + s.bx * 0.3 * (1 - s.lift));
    // bend and flatten the tuft
    const pos = tuft.attributes.position, base = tuft.userData.base as Float32Array; const P = s.press * (1 - s.lift);
    for (let i = 0; i < pos.count; i++) { const bx = base[i * 3], by = base[i * 3 + 1], bz = base[i * 3 + 2]; const t = 1 - by / TIP; const tt = t * t;
      const spread = 1 + P * 0.45 * t; pos.setXYZ(i, bx * spread + s.bx * P * 18 * tt, by * (1 - P * 0.28 * t) , bz * spread + s.by * P * 12 * tt); }
    pos.needsUpdate = true; tuft.computeVertexNormals();
    // shadow on the paper, separating as the brush lifts
    shadow.current.position.set(s.x - W / 2 + 14 * scale + s.lift * 30 * scale, H / 2 - s.y - 10 * scale - s.lift * 22 * scale, -40);
    shadow.current.scale.setScalar(scale * (1 + s.lift * 0.8)); (shadow.current.material as THREE.MeshBasicMaterial).opacity = s.vis * (0.75 - s.lift * 0.4);
  });
  return <>
    <mesh ref={shadow} rotation={[0, 0, -0.5]}><planeGeometry args={[46, 110]} /><meshBasicMaterial map={shadowTex} transparent depthWrite={false} /></mesh>
    <group ref={grp}><group ref={tilt}>
      <mesh geometry={tuft} material={mats.hair} />
      <mesh material={mats.lacquer} position={[0, TIP + 8, 0]}><cylinderGeometry args={[10.6, 10.4, 16, 40]} /></mesh>
      <mesh material={mats.bamboo} position={[0, TIP + 16 + 120, 0]}><cylinderGeometry args={[9.4, 10, 240, 40, 1, true]} /></mesh>
      {[60, 150, 225].map((y) => <mesh key={y} material={mats.node} position={[0, TIP + 16 + y, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[9.9, 1.4, 10, 40]} /></mesh>)}
      <mesh material={mats.lacquer} position={[0, TIP + 16 + 240 + 7, 0]}><cylinderGeometry args={[10, 10, 14, 40]} /></mesh>
      <mesh material={mats.red} position={[0, TIP + 16 + 240 + 20, 0]} rotation={[0, 0, 0]}><torusGeometry args={[7, 1.3, 10, 32]} /></mesh>
    </group></group>
  </>;
}

export default function Brush3D() {
  return <div className="brush3d" aria-hidden="true">
    <Canvas orthographic style={{ pointerEvents: 'none' }} frameloop="demand" dpr={[1, 1.5]} gl={{ alpha: true, antialias: true }} camera={{ position: [0, 0, 600], near: 1, far: 2000, zoom: 1 }}>
      <ambientLight intensity={0.75} />
      <hemisphereLight args={['#fff4e0', '#5a4632', 0.6]} />
      <directionalLight position={[-300, 500, 600]} intensity={1.6} color="#fff1dc" />
      <directionalLight position={[400, -200, 300]} intensity={0.35} color="#c9d4ff" />
      <Fude />
      <Waker />
      <Warm />
    </Canvas>
  </div>;
}
