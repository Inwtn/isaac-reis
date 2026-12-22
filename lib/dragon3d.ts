import * as THREE from 'three';

/* The dragon of the print, in the round. Nothing here is drawn anew: every part was cut out of the print itself
   (scripts/dragon/), its lines redrawn four times larger, and lifted into relief. dragon.webp holds the drawing,
   dragon.bin the shapes. The body is a tube along one curve; the curve starts as the body on the paper, so the
   dragon can take the drawing's place without anyone noticing, and then it leaves.
   The head was drawn from the side and is at its best from there: it turns towards the reader, never face on. */

const N = 220;            // samples of the spine sent to the vertex shader
const CAM = 14;           // the camera's distance from the paper (units: 100 px of the print)
type V3 = [number, number, number];
/** where the scroll (0..1.3, 1 = the brush starts) has the neck at this point of the curve; `up` is where the back looks */
type Way = { p: V3; up: V3; h?: number };
const BONE = { spine: 0, head: 1, jaw: 2, mane: 3, limb: 4, hung: 8 };

export const VERT = /* glsl */ `precision highp float;precision highp int;
in vec3 position,normal,aO,aB;in vec2 uv;in float aS;in vec3 aK;
uniform mat4 viewMatrix,projectionMatrix,uHead,uMane,uLimb[4];uniform highp sampler2D uSpine;uniform float uTime,uGrow,uWind,uJaw,uTie;
out vec3 vN,vW,vB;out vec2 vU,vP;out float vS,vG,vZ;flat out int vK;
vec4 at(int r,float f){float x=clamp(f,0.,1.)*${N - 1}.;int i=int(min(x,${N - 2}.));return mix(texelFetch(uSpine,ivec2(i,r),0),texelFetch(uSpine,ivec2(i+1,r),0),x-float(i));}
void main(){
  int b=int(aK.x+.5),k=int(aK.y+.5);float w=aK.z*.01;vec3 p=position,n=normal,q=aO;
  float g=smoothstep(0.,.30,uGrow*1.30-(b>=4?.35:aS)),z=mix(.10,1.,g);   // it takes shape from the head to the tail
  vec3 C=at(0,aS).xyz,X=normalize(at(1,aS).xyz),Y=at(2,aS).xyz;vec3 Z=normalize(cross(X,Y));Y=cross(Z,X);
  float ph=uTime*2.1-aS*46.+position.y*.9,am=w*(.05+.17*uWind);          // hair, whiskers and fins in the wind of the flight
  vec3 air=vec3(cos(ph*.83+position.x*.7),sin(ph),.35*sin(ph*.7+1.));
  if(k==5){float t=uTime*1.7-w*5.;air=vec3(sin(t*.8+1.),sin(t),sin(t*1.3))*(1.+w);}
  vec3 o;
  if(b==0){
    if(k==14){float r=max(length(q.yz)-.75,-.1);r/=1.+.30*max(r,0.);float a=atan(q.y,-q.z)*.36+.2;q=mix(q,vec3(sign(q.x)*mix(.12,.78,smoothstep(.0,1.3,r))+.4*q.x*smoothstep(.0,.7,r),.12+r*sin(a),-r*cos(a)/(1.+.10*r)),uWind);} // the plume leaves the paper and streams back
    q+=air*am*(k==2?vec3(1.9,.35,.5):vec3(1.));o=X*q.x+Y*q.y+Z*q.z;o.z*=z;vN=X*n.x+Y*n.y+Z*n.z;o+=C;
  }else if(b<4){
    if(b==2){vec2 h=vec2(.19,1.405);float c=cos(uJaw),s=sin(uJaw);p.xy=mat2(c,-s,s,c)*(p.xy-h)+h;}
    if(k==12){vec2 r=p.xy-vec2(-.4,2.3);p.xy+=r*.16*g;q.xy*=1.+.16*g;}
    p.z*=z;o=(uHead*vec4(p,1.)).xyz;vN=mat3(uHead)*n;
    if(b==3){ // it swings after the head, not with it
      o=mix(o,(uMane*vec4(p,1.)).xyz,smoothstep(-.7,-2.4,p.x));
      vec3 e=X*q.x+Y*q.y+Z*q.z;e.z*=z;o=mix(o,C+e,uTie*smoothstep(.0,.13,aS));
    }
    if(k==5)o+=mat3(uHead)*air*am*1.7;else o+=(X*air.x+Y*air.y*1.3+Z*air.z*.5)*am;
  }else{p.z*=z;o=(uLimb[b-4]*vec4(p,1.)).xyz;vN=mat3(uLimb[b-4])*n;}
  vec4 v=viewMatrix*vec4(o,1.);vW=o;vB=aB;vU=uv;vP=position.xy;vS=aS;vK=k;vG=g;vZ=-v.z;gl_Position=projectionMatrix*v;
}`;

export const FRAG = /* glsl */ `precision highp float;precision highp int;
in vec3 vN,vW,vB;in vec2 vU,vP;in float vS,vG,vZ;flat in int vK;out vec4 o;
uniform sampler2D uSkin,uSrc;uniform vec3 uEye,uLight,uHaze;uniform float uWake,uDrawn;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec4 t=texture(uSkin,vU);float a=t.a;if(vK>2&&vK!=5&&vK!=7||vK==2){float w=max(fwidth(a),.02);a=clamp((a-.5)/w+.5,0.,1.);}else a=1.;
  if(a<.04)discard;
  vec3 c=t.rgb,N=normalize(vN),V=normalize(uEye-vW);if(dot(N,V)<0.)N=-N;
  // on the paper the body still wears its own drawing; the skin takes over in one sweep, from the bend behind the waves outwards
  if(vB.z>.01&&uDrawn>.001){float k=smoothstep(0.,.035,abs(vS-.27)*1.37+.12-n2(vB.xy*vec2(120.,68.))*.07-(1.-uDrawn)*1.2);c=mix(c,texture(uSrc,vB.xy).rgb,k*smoothstep(.3,.8,vB.z));}
  // two edges of shade, a little uneven like the block that prints them
  float l=dot(N,uLight)*.5+.5+(n2(vP*5.+vS*170.)-.5)*.07;
  float A=smoothstep(.26,.40,l),B=smoothstep(.62,.78,l);float ind=smoothstep(-.06,.10,c.b-c.r);vec3 sh=mix(mix(mix(vec3(.74,.64,.56),vec3(.56,.60,.72),ind),mix(vec3(.94,.90,.86),vec3(.90,.91,.94),ind),A),vec3(1.05,1.04,1.02),B);
  if(vK==3||vK==4||vK==12)sh=mix(sh,vec3(1.),.35);if(vK==12)sh*=.86;
  c*=mix(vec3(1.),sh,vG);
  // the outline: a line of ink where the form turns away
  float nv=abs(dot(N,V)),px=.5*nv/max(fwidth(nv),1e-4),ln=clamp(46./vZ,1.1,5.5);if(vK<2||vK==3||vK==6)c=mix(c,vec3(.075,.068,.072),vG*(1.-smoothstep(ln-.6,ln+.6,px))*(1.-smoothstep(.30,.42,nv))*(vK<2?1.:.7));
  if(vK==3){vec2 e=vP-vec2(.79,1.955),f=vP-vec2(1.31,1.995);float g=exp(-dot(e,e)*190.)+.7*exp(-dot(f,f)*260.);c+=vec3(.62,.30,.04)*g*uWake*(.55+.45*c.r);}
  c=mix(c,uHaze,smoothstep(26.,170.,vZ)*.80);
  o=vec4(c*a,a)*smoothstep(0.,.30,vG);
}`;

const sm = (a: number, b: number, h: number) => { const x = Math.max(0, Math.min(1, (h - a) / (b - a))); return x * x * (3 - 2 * x); };
/** smooth through the keys, never past them (monotone cubic) */
function through(K: [number, number][], h: number) {
  const n = K.length - 1; if (h <= K[0][0]) return K[0][1]; if (h >= K[n][0]) return K[n][1];
  let i = 0; while (h > K[i + 1][0]) i++;
  const sl = (j: number) => (K[j + 1][1] - K[j][1]) / (K[j + 1][0] - K[j][0]);
  const tn = (j: number) => { if (j === 0 || j === n) return 0; const a = sl(j - 1), b = sl(j); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const d = K[i + 1][0] - K[i][0], t = (h - K[i][0]) / d, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * K[i][1] + (t3 - 2 * t2 + t) * d * tn(i) + (-2 * t3 + 3 * t2) * K[i + 1][1] + (t3 - t2) * d * tn(i + 1);
}
// how the head turns while it is near: scroll, towards the reader, nose up, over to the side (radians)
const TURN: [number, number, number, number][] = [[.08, 0, 0, 0], [.20, .22, .10, 0], [.31, .42, .06, .06], [.40, .36, .0, .07], [.48, .22, .02, .04], [.56, -.10, .08, 0]];
const turn = (k: 1 | 2 | 3) => TURN.map((r) => [r[0], r[k]] as [number, number]), YAW = turn(1), PITCH = turn(2), TILT = turn(3);

export class Dragon3D {
  mesh: THREE.Mesh | null = null;
  cam = new THREE.PerspectiveCamera(36, 1, 0.12, 700);
  L = 31;
  private tex: THREE.DataTexture; private data = new Float32Array(N * 3 * 4);
  private curve!: THREE.CatmullRomCurve3; private ways: Way[] = []; private len: number[] = []; private keys: [number, number][] = [];
  private drawn: Way[] = []; private view: [number, number, number, number] = [836, 470, 941, 1.77];
  private bind: { p: THREE.Vector3; r: THREE.Matrix4; shoulder: THREE.Vector3 } | null = null;
  u: Record<string, THREE.IUniform>;
  constructor() {
    this.tex = new THREE.DataTexture(this.data, N, 3, THREE.RGBAFormat, THREE.FloatType); const v = <T,>(value: T) => ({ value });
    this.u = { uSpine: v(this.tex), uTime: v(0), uGrow: v(0), uWind: v(0), uJaw: v(0), uTie: v(1), uHead: v(new THREE.Matrix4()), uMane: v(new THREE.Matrix4()), uLimb: v(Array.from({ length: 4 }, () => new THREE.Matrix4())), uEye: v(this.cam.position),
      uSkin: v(null), uSrc: v(null), uDrawn: v(1), uLight: v(new THREE.Vector3(-0.34, 0.66, 0.67).normalize()), uHaze: v(new THREE.Color(0.86, 0.74, 0.70)), uWake: v(0) };
  }
  async load(file: Promise<Response>) {
    const raw = await (await file).arrayBuffer(), m = new Uint8Array(raw);
    // gzip inside the file (hosts do not compress .bin); a server that unpacked it on the way is fine too
    const b = m[0] === 0x1f && m[1] === 0x8b ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw;
    const dv = new DataView(b), n = dv.getUint32(4, true), ni = dv.getUint32(8, true), nj = dv.getUint32(12, true); let o = 20;
    const info = JSON.parse(new TextDecoder().decode(new Uint8Array(b, o, nj))) as { spine: number[][]; shoulder: [number, number]; len: number }; o += nj;
    // each column holds steps from one vertex to the next, split into low and high bytes (see enc() in scripts/dragon/mesh.py)
    const dec = <T extends Int16Array | Uint16Array | Int8Array | Uint8Array | Uint32Array>(out: T, c: number): T => {
      const N = out.length, n = N / c, w = out.BYTES_PER_ELEMENT, src = new Uint8Array(b, o, N * w); o += N * w;
      for (let k = 0; k < c; k++) { let v = 0; for (let i = 0; i < n; i++) { const at = k * n + i; let d = 0; for (let q = 0; q < w; q++) d |= src[q * N + at] << (8 * q); v = (v + d) | 0; out[i * c + k] = v; } }
      return out;
    };
    const P = Float32Array.from(dec(new Int16Array(n * 3), 3), (v) => v / 1900), U = dec(new Uint16Array(n * 2), 2), S = dec(new Uint16Array(n), 1), Q = Float32Array.from(dec(new Int8Array(n * 3), 3), (v) => v / 127), K = dec(new Uint8Array(n * 3), 3), I = dec(new Uint32Array(ni), 3), clean = new Uint8Array(b, o, 209 * 117);
    // the curve on the paper, tail to neck, and one step further so that its end is the same on every screen
    const px = (x: number, y: number): V3 => [(x - 836) / 100, (470.5 - y) / 100, 0]; this.L = info.len;
    this.drawn = info.spine.slice().reverse().map((r) => ({ p: px(r[0], r[1]), up: [r[2], r[3], r[4]] as V3 })); this.drawn.push({ p: px(846, 292), up: [.2, 1, .1] });
    this.frame(...this.view); this.string(0, 0, true);
    // hang everything on it: where is each vertex, seen from its place on the spine?
    const D = this.data, O = new Float32Array(n * 3), B = new Float32Array(n * 3), c = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), v = new THREE.Vector3();
    const at = (s: number) => { const f = Math.min(1, s) * (N - 1), i = Math.min(N - 2, Math.floor(f)), t = f - i, g = (r: number, w: THREE.Vector3) => { const a = (r * N + i) * 4; return w.set(D[a] + (D[a + 4] - D[a]) * t, D[a + 1] + (D[a + 5] - D[a + 1]) * t, D[a + 2] + (D[a + 6] - D[a + 2]) * t); };
      g(0, c); g(1, x).normalize(); g(2, y); z.crossVectors(x, y).normalize(); y.crossVectors(z, x); };
    for (let i = 0; i < n; i++) {
      const j = i * 3, k = K[j]; if (k > 0 && (k < 4 || k === BONE.hung)) { P[j] -= 8.36; P[j + 1] += 4.705; }
      if (k === BONE.mane || k === BONE.hung) { at(S[i] / 65535); v.set(P[j], P[j + 1], P[j + 2]).sub(c); O[j] = v.dot(x); O[j + 1] = v.dot(y); O[j + 2] = v.dot(z);
        if (k === BONE.hung) { v.set(Q[j], Q[j + 1], Q[j + 2]); Q[j] = v.dot(x); Q[j + 1] = v.dot(y); Q[j + 2] = v.dot(z); K[j] = 0; } }
      else if (k === 0) { O[j] = P[j]; O[j + 1] = P[j + 1]; O[j + 2] = P[j + 2];
        if (K[j + 1] < 2) { at(S[i] / 65535); const X = c.x + x.x * O[j] + y.x * O[j + 1], Y = c.y + x.y * O[j] + y.y * O[j + 1], Z = x.z * O[j] + y.z * O[j + 1], gx = Math.round((X * 100 + 836) / 8 - .5), gy = Math.round((470.5 - Y * 100) / 8 - .5);
          B[j] = (X * 100 + 836) / 1672; B[j + 1] = (470.5 - Y * 100) / 941; B[j + 2] = Z > -.05 && gx >= 0 && gy >= 0 && gx < 209 && gy < 117 ? clean[gy * 209 + gx] / 255 : 0; } }
    }
    at(0); const s0 = new THREE.Vector3(...px(...info.shoulder)); this.bind = { p: c.clone(), r: new THREE.Matrix4().makeBasis(x, y, z), shoulder: s0 };
    const g = new THREE.BufferGeometry(), attr = (name: string, a: THREE.TypedArray, c: number, unit = false) => g.setAttribute(name, new THREE.BufferAttribute(a, c, unit));
    attr('position', P, 3); attr('normal', Q, 3); attr('uv', U, 2, true); attr('aS', S, 1, true); attr('aO', O, 3); attr('aB', B, 3); attr('aK', K, 3); g.setIndex(new THREE.BufferAttribute(I, 1));
    const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, side: THREE.DoubleSide, blending: THREE.NoBlending, alphaToCoverage: true });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; return this.mesh;
  }
  /** Frame the paper exactly like the flat print does. cx, cy: the print pixel in the middle of the screen; vh: print pixels from top to bottom. */
  frame(cx: number, cy: number, vh: number, aspect: number) {
    this.view = [cx, cy, vh, aspect];
    const X = (cx - 836) / 100, Y = (470.5 - cy) / 100, half = vh / 200, tan = half / CAM;
    this.cam.position.set(X, Y, CAM); this.cam.aspect = aspect; this.cam.fov = Math.atan(tan) * 2 * 180 / Math.PI; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    if (!this.drawn.length) return;
    // a place on the screen (-1..1) at a depth z; a narrow screen keeps its own proportions
    const at = (x: number, y: number, z: number): V3 => [X + x * (CAM - z) * tan * aspect, Y + y * (CAM - z) * tan, z];
    const up: V3 = [0, 1, 0], tall = Math.max(0, Math.min(1, (1.25 - aspect) / .7)), near = (a: V3, b: V3) => at(...(a.map((v, i) => v + (b[i] - v) * tall) as V3)); // on a tall screen he keeps his distance, or the face would not fit
    this.ways = [
      ...this.drawn,
      { p: near([0.06, 0.40, 2.2], [-0.50, 0.40, 1.2]), up, h: 0.20 },
      { p: near([-0.16, 0.26, 5.0], [-0.80, 0.32, 2.2]), up, h: 0.31 },
      { p: near([-0.40, 0.31, 7.1], [-1.00, 0.36, 3.6]), up, h: 0.40 },                      // close to the reader, turned to them
      { p: near([-0.10, 0.06, 9.2], [-0.60, 0.20, 7.6]), up, h: 0.47 },                      // and past them, eye to eye
      { p: at(1.10, 0.10, 10.2), up, h: 0.53 },
      { p: [X + 4.4, Y + 1.4, 13.4], up: [-.3, 1, 0], h: 0.57 },
      { p: [X + 0.6, Y + 3.4, 16.6], up: [0, 1, .3], h: 0.62 },      // round behind them
      { p: [X - 4.8, Y + 2.8, 13.0], up: [.3, 1, 0], h: 0.66 },
      { p: at(-1.20, 0.42, 3.5), up, h: 0.70 },
      { p: at(-0.20, 0.10, -5), up: [.1, 1, 0], h: 0.77 },           // out over the valley in wide curves
      { p: at(0.52, 0.34, -17), up: [-.3, 1, 0], h: 0.84 },
      { p: at(0.06, 0.48, -32), up: [.1, 1, 0], h: 0.92 },
      { p: at(-0.23, 0.20, -38), up: [.1, 1, 0], h: 0.96 },          // he sweeps low in front of Fuji and turns straight up:
      { p: at(-0.37, 0.33, -41), up: [.9, .8, .1], h: 0.987 },       // he climbs out of the top of the sky, and all of him follows
      { p: at(-0.31, 0.66, -43), up: [1, .1, .3], h: 1.02 },
      { p: at(-0.12, 1.10, -45), up: [1, -.3, .3], h: 1.06 },
      { p: at(0.02, 1.70, -47), up: [1, 0, .3], h: 1.105 },
      { p: at(0.02, 3.10, -49), up: [1, 0, .3], h: 1.19 },
    ];
    this.curve = new THREE.CatmullRomCurve3(this.ways.map((w) => new THREE.Vector3(...w.p)), false, 'centripetal');
    this.ways[this.drawn.length - 2].h = 0.08;
    const M = 24, k = this.ways.length - 1, a = new THREE.Vector3(), b = new THREE.Vector3(); this.len = [0]; this.curve.getPoint(0, a);
    for (let i = 1; i <= k * M; i++) { this.curve.getPoint(i / (k * M), b); this.len.push(this.len[i - 1] + a.distanceTo(b)); a.copy(b); }
    this.keys = this.ways.flatMap((w, i) => (w.h === undefined ? [] : [[w.h, this.len[i * M]] as [number, number]]));
  }
  private P = Array.from({ length: N + 1 }, () => new THREE.Vector3()); private U = Array.from({ length: N + 1 }, () => new THREE.Vector3());
  private where(d: number, p: THREE.Vector3, u: THREE.Vector3) {
    const L = this.len, n = L.length - 1, over = Math.max(0, -d); d = Math.max(0, Math.min(L[n], d));
    let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= d) a = m; else b = m; }
    const t = (a + (d - L[a]) / Math.max(1e-6, L[b] - L[a])) / n; this.curve.getPoint(t, p); if (over) p.x -= over;
    const f = t * (this.ways.length - 1), i = Math.min(this.ways.length - 2, Math.floor(f)), q = f - i, s = q * q * (3 - 2 * q), A = this.ways[i].up, B = this.ways[i + 1].up;
    u.set(A[0] + (B[0] - A[0]) * s, A[1] + (B[1] - A[1]) * s, A[2] + (B[2] - A[2]) * s);
  }
  /** lays the spine along the curve; the neck is at the place the scroll gives it */
  private string(h: number, t: number, still = false) {
    const D = through(this.keys, h), P = this.P, U = this.U, T = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), free = sm(0.08, 0.30, h), away = sm(0.58, 0.80, h);
    for (let i = 0; i <= N; i++) this.where(D - i / (N - 1) * this.L, P[i], U[i]);
    if (!still && free > 0) { // the swim: a wave that runs down the body, nothing at the neck
      const off: THREE.Vector3[] = [], big = 1 + 2.1 * away;
      for (let i = 0; i <= N; i++) {
        const s = i / (N - 1); T.subVectors(P[Math.max(0, i - 1)], P[Math.min(N, i + 1)]).normalize(); X.crossVectors(U[i], T).normalize(); Y.crossVectors(T, X);
        const w = s * 17 - t * 1.4 - D * 0.10, am = free * Math.min(1, s * 5);
        off.push(new THREE.Vector3().addScaledVector(X, Math.sin(w) * 0.32 * am * big).addScaledVector(Y, Math.cos(w * 0.8) * 0.26 * am * big + Math.sin(t * 1.1) * 0.05 * free));
      }
      for (let i = 0; i <= N; i++) P[i].add(off[i]);
    }
    const d = this.data;
    for (let i = 0; i < N; i++) {
      T.subVectors(P[Math.max(0, i - 1)], P[Math.min(N, i + (i < 3 ? 3 : 1))]).normalize(); X.crossVectors(U[i], T).normalize(); Y.crossVectors(T, X);
      d.set([P[i].x, P[i].y, P[i].z, 0], i * 4); d.set([X.x, X.y, X.z, 0], (N + i) * 4); d.set([Y.x, Y.y, Y.z, 0], (2 * N + i) * 4);
    }
    this.tex.needsUpdate = true; return D;
  }
  private basis(s: number, c: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3) {
    const i = Math.round(Math.min(1, s) * (N - 1)), d = this.data; c.set(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); x.set(d[(N + i) * 4], d[(N + i) * 4 + 1], d[(N + i) * 4 + 2]); y.set(d[(2 * N + i) * 4], d[(2 * N + i) * 4 + 1], d[(2 * N + i) * 4 + 2]); z.crossVectors(x, y);
  }
  /** h: scroll progress of the print (1 = the brush starts, goes on to 1.3); t: seconds, for what never stops moving */
  pose(h: number, t: number) {
    const D = this.string(h, t), u = this.u, bind = this.bind!, free = sm(0.08, 0.30, h);
    u.uTime.value = t; u.uGrow.value = sm(0.03, 0.15, h); u.uDrawn.value = 1 - sm(0.05, 0.19, h); u.uWind.value = free; u.uWake.value = sm(0.02, 0.2, h);
    const c = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), M = new THREE.Matrix4(), R = new THREE.Matrix4();
    // the head: near the reader it turns as TURN says, far away it follows the neck, but never shows itself end on
    this.basis(0, c, x, y, z); const eye = this.cam.position, sight = new THREE.Vector3().subVectors(c, eye).normalize();
    const near = new THREE.Quaternion().setFromEuler(new THREE.Euler(through(TILT, h) + .03 * Math.sin(t * .9) * free, -through(YAW, h) - .05 * Math.sin(t * .7) * free, through(PITCH, h) + .035 * Math.sin(t * 1.1) * free, 'YXZ'));
    const dep = z.dot(sight), side = z.clone().addScaledVector(sight, -dep), len = side.length(); if (len < 1e-3) side.set(1, 0, 0); else side.divideScalar(len);
    const lim = Math.max(-.62, Math.min(.62, dep)), f = side.multiplyScalar(Math.sqrt(1 - lim * lim)).addScaledVector(sight, lim), up = new THREE.Vector3(0, 1, 0).lerp(y, .4), sx = new THREE.Vector3().crossVectors(up, f).normalize(), sy = new THREE.Vector3().crossVectors(f, sx);
    const far = new THREE.Quaternion().setFromRotationMatrix(R.makeBasis(sx, sy, f).multiply(bind.r.clone().transpose())), away = sm(0.56, 0.62, h);
    const face = new THREE.Vector3(1, -.45, 0).normalize().applyQuaternion(near.slerp(far, away)); u.uTie.value = sm(.62, .93, face.dot(z)); // the mane follows the neck only while the neck follows the head
    (u.uHead.value as THREE.Matrix4).makeRotationFromQuaternion(near).setPosition(c).multiply(M.makeTranslation(-bind.p.x, -bind.p.y, -bind.p.z));
    (u.uMane.value as THREE.Matrix4).makeRotationFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -through(YAW, h) * .12 + .05 * Math.sin(t * .7 - .8) * free, through(PITCH, h) * .5 + .05 * Math.sin(t * 1.1 - .9) * free)).slerp(far, away)).setPosition(c).multiply(M);
    // the jaw hangs open as drawn, opens wide in the reader's face
    const roar = sm(0.24, 0.38, h) * (1 - sm(0.50, 0.58, h)); u.uJaw.value = free * (.05 * Math.sin(t * 1.3) - .02) + .20 * roar;
    // the legs row through the air; the first one is the arm of the print
    const own = sm(0.12, 0.34, h), one = new THREE.Vector3(1, 1, 1), q = new THREE.Quaternion(), p = new THREE.Vector3(), id = new THREE.Quaternion();
    [[.43, 1, .86], [.41, -1, .86], [.70, 1, .74], [.72, -1, .74]].forEach(([s, sd, size], i) => {
      this.basis(s, c, x, y, z); const w = (x.z >= 0 ? 1 : -1) * sd, a = -.70 + .40 * Math.sin(t * 1.4 + D * .12 + i * 1.7), ca = Math.cos(a), sa = Math.sin(a);
      // it reaches ahead and down; its flat side, the drawn one, keeps turning to the reader
      const f = z.clone().multiplyScalar(ca).addScaledVector(y, sa).addScaledVector(x, w * .28), see = new THREE.Vector3().subVectors(eye, c).normalize(); f.addScaledVector(see, -.8 * f.dot(see)).normalize(); const k = x.dot(see), r = x.clone().addScaledVector(see, 2.2 * k / (Math.abs(k) + .2)); r.addScaledVector(f, -r.dot(f)).normalize();
      const v = new THREE.Vector3().crossVectors(r, f), flip = v.dot(y) < 0; if (flip) v.negate(); r.crossVectors(f, v);
      q.setFromRotationMatrix(R.makeBasis(f, v, r)); p.copy(c).addScaledVector(x, w * .50 * size).addScaledVector(y, -.20);
      if (i === 0) { q.copy(id.identity().slerp(q, own)); p.lerpVectors(bind.shoulder, p, own); }
      (u.uLimb.value as THREE.Matrix4[])[i].compose(p, q, one.setScalar(i === 0 ? 1 + (size - 1) * own : Math.max(.001, own * size)));
      if (r.dot(x) * w < 0) (u.uLimb.value as THREE.Matrix4[])[i].scale(new THREE.Vector3(1, 1, -1));
    });
  }
}
