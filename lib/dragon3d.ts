import * as THREE from 'three';

/* The dragon itself: a real model (scripts/dragon_model.py -> public/hero/dragon.bin) strung on a curve.
   Every vertex knows its place on the spine, so one curve moves everything: the head leads, the body runs through
   exactly the same points behind it. The curve starts as the dragon of the print (traced below), which is why the
   model can take the drawing's place on the paper, and then leaves it: at the reader, past the camera, away over the
   valley. Printed like the picture it comes from: flat indigo, cream scale rims, vermilion fins. */

const N = 160;            // samples of the spine sent to the vertex shader
const CAM = 14;           // the camera's distance from the paper (units: 100 px of the print)
type V3 = [number, number, number];
/** where the scroll (0..1.3, 1 = the brush starts) has the neck at this point of the curve; `up` is where the back looks */
type Way = { p: V3; up: V3; h?: number };

// the middle of the body as drawn, tail to neck, in pixels of the print (1672 x 941), and where its back faces
const DRAWN: [number, number, V3][] = [
  [1622, 1230, [1, .2, 0]], [1605, 1000, [1, .2, 0]], [1590, 840, [.9, .5, 0]], [1535, 725, [.5, .9, 0]], [1440, 665, [0, 1, 0]], [1320, 655, [0, 1, 0]], [1200, 695, [.1, 1, 0]],
  [1080, 745, [.1, 1, 0]], [950, 742, [0, 1, .1]], [850, 690, [.3, 1, .1]], [755, 618, [.4, 1, -.1]], [640, 562, [.3, .9, -.4]], [500, 515, [.1, .5, -.9]], [380, 450, [-.6, .1, -.8]],
  [312, 370, [-1, 0, -.3]], [295, 285, [-1, .1, 0]], [340, 205, [-.7, .7, 0]], [440, 160, [0, 1, 0]], [560, 165, [.1, 1, 0]], [680, 208, [.2, 1, .1]], [780, 240, [.2, 1, .1]],
];

export const VERT = /* glsl */ `precision highp float;precision highp int;
in vec3 position,normal,color;in vec2 uv;in float aS;in vec3 aK;
uniform mat4 viewMatrix,projectionMatrix;uniform highp sampler2D uSpine;uniform float uTime,uGrow,uWind;uniform float uBone[6];
out vec3 vN,vC,vR,vW;out vec2 vU;out float vS,vK,vG,vZ;invariant gl_Position;
const vec2 PIV[6]=vec2[6](vec2(0.),vec2(-.20,1.05),vec2(-.22,0.),vec2(-.22,0.),vec2(-.17,0.),vec2(-.17,0.));
vec4 at(int r,float f){float x=clamp(f,0.,1.)*${N - 1}.;int i=int(min(x,${N - 2}.));return mix(texelFetch(uSpine,ivec2(i,r),0),texelFetch(uSpine,ivec2(i+1,r),0),x-float(i));}
void main(){
  vec3 p=position*8.,n=normal;int b=int(aK.y+.5);
  vec2 q=PIV[b];float a=uBone[b],c=cos(a),s=sin(a);
  p.yz=mat2(c,s,-s,c)*(p.yz-q)+q;n.yz=mat2(c,s,-s,c)*n.yz;
  // hair, whiskers and fins drift in the wind of the flight
  float w=aK.z*.01,ph=uTime*2.3-uv.y*4.2+aS*38.+position.x*9.;
  p+=w*(.16+.16*uWind)*vec3(sin(ph),cos(ph*.83+position.y*7.),.4*sin(ph*.7));
  vec3 C=at(0,aS).xyz,X=normalize(at(1,aS).xyz),Y=at(2,aS).xyz;vec3 Z=normalize(cross(X,Y));Y=cross(Z,X);
  float g=smoothstep(0.,.30,uGrow*1.30-aS);          // it takes shape from the head to the tail
  vec3 o=X*p.x+Y*p.y+Z*p.z;o.z*=mix(.12,1.,g);        // first almost as flat as the paper, then round
  vec4 v=viewMatrix*vec4(C+o,1.);
  vN=X*n.x+Y*n.y+Z*n.z;vC=color;vR=p;vW=C+o;vU=uv;vS=aS;vK=aK.x;vG=g;vZ=-v.z;
  gl_Position=projectionMatrix*v;
}`;

export const FRAG = /* glsl */ `precision highp float;
in vec3 vN,vC,vR,vW;in vec2 vU;in float vS,vK,vG,vZ;out vec4 o;
uniform vec3 uEye,uLight,uHaze;uniform float uWake,uFade;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
const vec3 CREAM=vec3(.925,.845,.685),INK=vec3(.075,.068,.072);
// overlapping scales, tips to the tail. x: 0 on the rim .. 1 at the root, y: a tone of its own for each scale
vec2 scales(vec2 p){float r0=floor(p.y);for(float k=-1.;k<2.;k++){float r=r0+k;float o=mod(r,2.)*.5;float cx=floor(p.x-o)+.5+o;vec2 q=vec2(p.x-cx,p.y-r);q.y*=.80;float d=length(q);
  if(d<.70&&q.y>-.56)return vec2((.70-d)/.70,h(vec2(cx*3.1,r)));}return vec2(0.,.5);}
void main(){
  vec3 N=normalize(vN),V=normalize(uEye-vW);if(!gl_FrontFacing)N=-N;
  int k=int(vK+.5);vec3 c=vC;float ink=0.,sh=0.;float fw=fwidth(vU.x)+fwidth(vU.y);
  float fine=1.-smoothstep(9.,34.,vZ);                              // fine drawing fades out before it can shimmer
  if(k==0){                                                          // the body: scales on the back, plates on the belly
    float a=abs(vU.x*2.-1.);float len=vS*37.;float edge=.70;          // a: 0 the back .. 1 the belly
    float e=smoothstep(edge-.012,edge+.012,a);
    float g=mix(26.,18.,smoothstep(.5,.85,vS));vec2 sp=vec2(vU.x*g,len*3.7);vec2 s=scales(sp);float w=fwidth(sp.y)*1.2+.02;
    float rim=1.-smoothstep(.075,.075+w,s.x);
    vec3 b=mix(c*.80,c*1.16,s.y);b=mix(b*1.22,b*.72,smoothstep(.1,.9,s.x));b=mix(b,CREAM*.93,rim*.88*fine);b=mix(b,c*.55,(1.-smoothstep(.0,.35,a))*.35);
    float y=len*1.9+(a-1.)*(a-1.)*4.;float f=fract(y);vec3 pl=mix(CREAM*1.02,vec3(.80,.68,.50),smoothstep(.45,1.,f)*.75);
    float ln=(1.-smoothstep(.0,.05+fwidth(y),min(f,1.-f)));
    c=mix(b,pl,e);ink=max(e*ln,(1.-smoothstep(.0,.014+fwidth(a),abs(a-edge))))*.85*mix(.25,1.,fine);
  }else if(k==1){                                                    // skin of the head and the legs
    vec3 m=abs(N);vec2 sp=(abs(vR.x)>.62?vec2(vR.z,-vR.y):vec2(vR.x+.013,-vR.z))*vec2(7.5,6.5);float blue=smoothstep(.02,.14,c.b-c.r);
    vec2 s=scales(sp);float w=fwidth(sp.x)+fwidth(sp.y)+.02;
    c=mix(c,mix(c*1.12,c*.80,s.x),blue);c=mix(c,CREAM*.85,(1.-smoothstep(.06,.06+w,s.x))*blue*.50*fine);
    c+=blue*.05*(n2(vR.zy*9.)-.5);
    vec2 d=vU-.5,dw=fwidth(vU)+.001;if(vU.x+vU.y>.0){             // painted with hard edges: cream, then red or black, an ink line between
      float cr=smoothstep(-dw.y,dw.y,d.y),hot=smoothstep(-dw.x,dw.x,d.x);
      c=mix(c,CREAM*mix(1.,.86,smoothstep(.0,.25,d.y)),cr);ink=max(ink,(1.-smoothstep(.006,.006+dw.y*1.5,abs(d.y)))*.75);
      c=mix(c,vR.y<.12?vec3(.62,.19,.13):vR.z>2.7?INK:vec3(.76,.27,.17),hot);ink=max(ink,(1.-smoothstep(.008,.008+dw.x*1.5,abs(d.x)))*.85);}
  }else if(k==2||k==3){                                              // hair and fins: inked edges, lines along the lock
    float x=abs(vU.x*2.-1.),t=vU.y;float w=fwidth(x);
    ink=smoothstep(1.-.17-w,1.-.10,x)*.9*mix(.55,1.,fine);
    float n=k==3?4.:3.;float l=abs(fract(vU.x*n+.5*sin(t*5.))-.5);float lw=fwidth(vU.x*n);
    float hair=(1.-smoothstep(.06,.10+lw,l))*smoothstep(.95,.3,t)*fine;
    if(k==3){c=mix(c,CREAM,hair*.55);c*=mix(.80,1.10,t);}else{ink=max(ink,hair*.55);c*=mix(.86,1.05,t);}
  }else if(k==4){float r=.5+.5*sin(vU.y*70.+3.*n2(vU*vec2(6.,30.)));c*=.86+.16*r;c*=1.-.35*smoothstep(.62,.8,n2(vU*vec2(9.,60.)));}
  else if(k==5){c=mix(c,CREAM,(1.-smoothstep(.0,.05,abs(vU.x-.25)))*.35);}
  else if(k==8)c=mix(c,vec3(.22,.30,.38),smoothstep(.60,.72,abs(fract(vU.y*26.)-.5)*2.));
  // three flat blocks of colour, their edges a little uneven, and hatching where the shade begins
  float l=dot(N,uLight)*.5+.5+(n2(vR.xy*6.+vR.z*4.+vS*200.)-.5)*.10;
  float A=smoothstep(.30,.36,l),B=smoothstep(.68,.74,l);
  if(k==7){c*=mix(.8,1.,A);if(c.r>.7&&c.b<.4)c+=vec3(.25,.12,.0)*uWake;}
  else{vec3 low=k==1||k==0?vec3(.46,.52,.66):vec3(.66,.62,.66);c*=mix(mix(low,vec3(.92),A),vec3(1.10,1.09,1.05),B);
    float ha=abs(fract((vR.y+vR.z*.6+vS*37.)*9.)-.5);float hw=fwidth((vR.y+vR.z*.6+vS*37.)*9.);
    if(k==1)c=mix(c,INK,(1.-smoothstep(.07,.10+hw,ha))*smoothstep(.52,.36,l)*.42*fine);}
  // the outline drawn by the form itself, thin and only on solid parts
  float rim=1.-abs(dot(N,V));if(k!=2&&k!=3&&k!=7)ink=max(ink,smoothstep(.80,.93,rim)*.75);
  c=mix(c,INK,ink);
  // the paper shows through the ink here and there
  vec2 gp=vR.xy*17.+vR.z*13.+vS*430.;float sp=n2(gp)*.6+n2(gp*2.7)*.4;c=mix(c,CREAM,smoothstep(.76,.84,sp)*.22*fine);
  c=mix(c,uHaze,smoothstep(26.,170.,vZ)*.80);
  o=vec4(c,1.)*smoothstep(0.,.35,vG)*uFade;
}`;

export class Dragon3D {
  mesh: THREE.Group | null = null;
  cam = new THREE.PerspectiveCamera(36, 1, 0.12, 700);
  L = 37;
  private tex: THREE.DataTexture; private data = new Float32Array(N * 3 * 4);
  private curve!: THREE.CatmullRomCurve3; private ways: Way[] = []; private len: number[] = []; private keys: [number, number][] = [];
  u: Record<string, THREE.IUniform>;
  constructor() {
    this.tex = new THREE.DataTexture(this.data, N, 3, THREE.RGBAFormat, THREE.FloatType);
    this.u = { uSpine: { value: this.tex }, uTime: { value: 0 }, uGrow: { value: 0 }, uWind: { value: 0 }, uBone: { value: [0, 0, 0, 0, 0, 0] }, uEye: { value: this.cam.position },
      uLight: { value: new THREE.Vector3(-0.42, 0.72, 0.55).normalize() }, uHaze: { value: new THREE.Color(0.86, 0.74, 0.70) }, uWake: { value: 0 }, uFade: { value: 1 } };
  }
  async load(url: string) {
    const raw = await fetch(url).then((r) => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); }), m = new Uint8Array(raw);
    // gzip inside the file (hosts do not compress .bin); a server that unpacked it on the way is fine too
    const b = m[0] === 0x1f && m[1] === 0x8b ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw;
    const dv = new DataView(b), n = dv.getUint32(4, true), ni = dv.getUint32(8, true); this.L = dv.getFloat32(12, true);
    const g = new THREE.BufferGeometry(); let o = 16;
    // each column holds steps from one vertex to the next, split into low and high bytes (see enc() in the script)
    const dec = <T extends Int16Array | Uint16Array | Int8Array | Uint8Array | Uint32Array>(out: T, c: number): T => {
      const N = out.length, n = N / c, w = out.BYTES_PER_ELEMENT, src = new Uint8Array(b, o, N * w); o += N * w;
      for (let k = 0; k < c; k++) { let v = 0; for (let i = 0; i < n; i++) { const at = k * n + i; let d = 0; for (let q = 0; q < w; q++) d |= src[q * N + at] << (8 * q); v = (v + d) | 0; out[i * c + k] = v; } }
      return out;
    };
    const attr = (name: string, a: THREE.TypedArray, c: number, unit = true) => g.setAttribute(name, new THREE.BufferAttribute(a, c, unit));
    attr('position', dec(new Int16Array(n * 3), 3), 3); attr('uv', dec(new Uint16Array(n * 2), 2), 2); attr('aS', dec(new Uint16Array(n), 1), 1);
    attr('normal', dec(new Int8Array(n * 3), 3), 3); attr('color', dec(new Uint8Array(n * 3), 3), 3); attr('aK', dec(new Uint8Array(n * 3), 3), 3, false);
    g.setIndex(new THREE.BufferAttribute(dec(new Uint32Array(ni), 3), 1));
    const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, side: THREE.DoubleSide, blending: THREE.NoBlending, depthFunc: THREE.EqualDepth, depthWrite: false });
    // depth first, colour second: the locks of hair overlap many times, but every pixel is painted only once
    const deep = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: 'precision lowp float;out vec4 o;void main(){o=vec4(0.);}', uniforms: this.u, side: THREE.DoubleSide, colorWrite: false });
    this.mesh = new THREE.Group(); [deep, mat].forEach((m, i) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = i; this.mesh!.add(q); }); return this.mesh;
  }
  /** Frame the paper exactly like the flat print does. cx, cy: the print pixel in the middle of the screen; vh: print pixels from top to bottom. */
  frame(cx: number, cy: number, vh: number, aspect: number) {
    const X = (cx - 836) / 100, Y = (470.5 - cy) / 100, half = vh / 200, tan = half / CAM;
    this.cam.position.set(X, Y, CAM); this.cam.aspect = aspect; this.cam.fov = Math.atan(tan) * 2 * 180 / Math.PI; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    // a place on the screen (-1..1) at a depth z; a narrow screen keeps its own proportions
    const at = (x: number, y: number, z: number): V3 => [X + x * (CAM - z) * tan * aspect, Y + y * (CAM - z) * tan, z];
    const up: V3 = [0, 1, 0];
    this.ways = [
      ...DRAWN.map(([x, y, u]): Way => ({ p: [(x - 836) / 100, (470.5 - y) / 100, 0], up: u })),
      { p: at(0.30, 0.16, 2.4), up, h: 0.25 },
      { p: at(0.52, 0.12, 5.6), up: [-.15, 1, 0], h: 0.36 },
      { p: at(0.12, -0.02, 8.7), up, h: 0.47 },                     // face to face with the reader
      { p: [X - 4.0, Y + 0.5, 13.0], up: [.35, 1, 0], h: 0.545 },    // and past the camera
      { p: [X - 6.0, Y + 5.0, 18], up: [.8, .6, 0], h: 0.59 },
      { p: [X + 1.0, Y + 7.2, 17], up: [.3, 1, 0], h: 0.635 },
      { p: [X + 4.2, Y + 4.6, 8], up: [-.4, 1, 0], h: 0.68 },
      { p: at(0.42, 0.30, -6), up: [-.3, 1, 0], h: 0.76 },
      { p: at(-0.15, 0.10, -24), up: [.3, 1, 0], h: 0.87 },
      { p: at(-0.42, 0.42, -52), up, h: 1.0 },
      { p: at(0.10, 0.60, -110), up, h: 1.1 },
      { p: at(0.05, 0.92, -260), up, h: 1.3 },
    ];
    this.curve = new THREE.CatmullRomCurve3(this.ways.map((w) => new THREE.Vector3(...w.p)), false, 'centripetal');
    this.ways[DRAWN.length - 1].h = 0.10;
    const M = 40, k = this.ways.length - 1, a = new THREE.Vector3(), b = new THREE.Vector3(); this.len = [0]; this.curve.getPoint(0, a);
    for (let i = 1; i <= k * M; i++) { this.curve.getPoint(i / (k * M), b); this.len.push(this.len[i - 1] + a.distanceTo(b)); a.copy(b); }
    this.keys = this.ways.flatMap((w, i) => (w.h === undefined ? [] : [[w.h, this.len[i * M]] as [number, number]]));
  }
  private head(h: number) { // distance flown by the neck, smooth and never backwards (monotone cubic through the keys)
    const K = this.keys; if (h <= K[0][0]) return K[0][1]; const n = K.length - 1; if (h >= K[n][0]) return K[n][1];
    let i = 0; while (h > K[i + 1][0]) i++;
    const sl = (j: number) => (K[j + 1][1] - K[j][1]) / (K[j + 1][0] - K[j][0]);
    const tn = (j: number) => { if (j === 0) return 0; if (j === n) return sl(n - 1); const a = sl(j - 1), b = sl(j); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
    const d = K[i + 1][0] - K[i][0], t = (h - K[i][0]) / d, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * K[i][1] + (t3 - 2 * t2 + t) * d * tn(i) + (-2 * t3 + 3 * t2) * K[i + 1][1] + (t3 - t2) * d * tn(i + 1);
  }
  private P = Array.from({ length: N + 1 }, () => new THREE.Vector3()); private U = Array.from({ length: N + 1 }, () => new THREE.Vector3());
  private where(d: number, p: THREE.Vector3, u: THREE.Vector3) {
    const L = this.len, n = L.length - 1, over = Math.max(0, -d); d = Math.max(0, Math.min(L[n], d));
    let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= d) a = m; else b = m; }
    const t = (a + (d - L[a]) / Math.max(1e-6, L[b] - L[a])) / n; this.curve.getPoint(t, p); if (over) p.y -= over;
    const f = t * (this.ways.length - 1), i = Math.min(this.ways.length - 2, Math.floor(f)), q = f - i, s = q * q * (3 - 2 * q), A = this.ways[i].up, B = this.ways[i + 1].up;
    u.set(A[0] + (B[0] - A[0]) * s, A[1] + (B[1] - A[1]) * s, A[2] + (B[2] - A[2]) * s);
  }
  /** h: scroll progress of the print (1 = the brush starts, goes on to 1.3); t: seconds, for what never stops moving */
  pose(h: number, t: number) {
    const D = this.head(h), P = this.P, U = this.U, T = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3();
    const st = (a: number, b: number) => { const x = Math.max(0, Math.min(1, (h - a) / (b - a))); return x * x * (3 - 2 * x); };
    const free = st(0.10, 0.30), away = st(0.58, 0.80); // away: it swims in wide curves once it is past the camera
    for (let i = 0; i <= N; i++) {
      const s = i / (N - 1); this.where(D - s * this.L, P[i], U[i]);
    }
    // the swim: a wave that runs down the body, nothing at the neck
    const off: THREE.Vector3[] = [];
    for (let i = 0; i <= N; i++) {
      const s = i / (N - 1); T.subVectors(P[Math.max(0, i - 1)], P[Math.min(N, i + 1)]).normalize(); X.crossVectors(U[i], T).normalize(); Y.crossVectors(T, X);
      const w = s * 19 - t * 1.5 - D * 0.10, am = free * Math.min(1, s * 5), big = 1 + 3.4 * away;
      off.push(new THREE.Vector3().addScaledVector(X, Math.sin(w) * 0.34 * am * big).addScaledVector(Y, Math.cos(w * 0.8) * 0.26 * am * big + Math.sin(t * 1.1) * 0.07 * free));
    }
    for (let i = 0; i <= N; i++) P[i].add(off[i]);
    const d = this.data;
    for (let i = 0; i < N; i++) {
      T.subVectors(P[Math.max(0, i - 1)], P[Math.min(N, i + (i < 3 ? 3 : 1))]).normalize(); X.crossVectors(U[i], T).normalize(); Y.crossVectors(T, X);
      d.set([P[i].x, P[i].y, P[i].z, 0], i * 4); d.set([X.x, X.y, X.z, 0], (N + i) * 4); d.set([Y.x, Y.y, Y.z, 0], (2 * N + i) * 4);
    }
    this.tex.needsUpdate = true;
    const u = this.u; u.uTime.value = t; u.uGrow.value = st(0.03, 0.15); u.uWind.value = free; u.uWake.value = st(0, 0.2); u.uFade.value = 1 - st(1.06, 1.18);
    // the jaw hangs open as drawn, opens wide in the reader's face; the legs row through the air
    const roar = st(0.30, 0.44) * (1 - st(0.52, 0.60)), row = Math.sin(t * 1.5 + D * 0.12), ro2 = Math.sin(t * 1.5 + D * 0.12 + 2.2);
    u.uBone.value = [0, 0.40 + 0.05 * Math.sin(t * 1.3) + 0.24 * roar, free * (-0.25 + 0.28 * row) - 0.55 * roar, free * (0.1 - 0.28 * row) - 0.55 * roar, free * 0.28 * ro2, -free * 0.28 * ro2];
  }
}
