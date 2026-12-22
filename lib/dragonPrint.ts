import * as THREE from 'three';
import { Dragon3D } from './dragon3d';

/* The hero print, brought to life.
   Inputs (public/hero, made by scripts/hero_masks.py from the single flat print):
     print.jpg  the original            plate.jpg  same print with the dragon painted out
     map.png    R dragon alpha, G loose (whiskers/mane), B water
     aux-map.png    R cloud region, G depth (parallax), B position along the spine
   At rest one fragment shader moves the flat print: the dragon is drawn from the original over the plate, displaced by
   a field that follows its spine, so the background is never dragged along. Every motion repeats every LOOP seconds.
   With the scroll the drawn dragon hands over to the model (lib/dragon3d.ts), in the same pose: it leaves blank paper
   where it was printed, casts its shadow on the sheet, and the sheet tears open from that blank onto the world behind. */

const LOOP = 24;
const IW = 1672, IH = 941;
// the spine traced in scripts/hero_masks.py (head -> tail), image pixels
const SPINE: [number, number][] = [[1050,318],[960,300],[860,255],[740,190],[610,140],[480,125],[360,150],[265,225],[228,330],[245,440],[300,535],[385,605],[490,655],[610,690],[735,725],[860,750],[990,748],[1110,722],[1240,700],[1370,700],[1480,715],[1555,770],[1590,850],[1600,945]];
const NS = 48;
const TEAR = [0.34, 0.66]; // when the sheet tears open
const FOCUS: [number, number] = [0.585, 0.33]; // the dragon's face: kept in frame on any screen

const VS = `in vec3 position; out vec2 vS; void main(){ vS = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

const FS = `precision highp float;
in vec2 vS; out vec4 o;
uniform sampler2D uSrc, uPlate, uMap, uAux;
uniform vec2 uView, uOff, uPar; uniform float uScale, uTime, uP;
uniform vec2 uSpine[${NS}];
uniform sampler2D uDrg; uniform highp sampler2D uDep; uniform vec3 uRT; uniform float uGrow, uTear, uLab; uniform vec2 uNF; // the model, drawn beforehand
const vec2 IMG = vec2(${IW}., ${IH}.);
const float TAU = 6.2831853, W = TAU / ${LOOP}.;

vec2 spineNormal(float t){
  float f = clamp(t, 0., 1.) * ${NS - 1}.; int i = int(min(f, ${NS - 2}.));
  vec2 a = uSpine[max(i - 1, 0)], b = uSpine[min(i + 2, ${NS - 1})];
  vec2 tg = normalize(b - a); return vec2(-tg.y, tg.x);
}
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int k = 0; k < 5; k++){ s += a * n2(p); p *= 2.03; a *= .5; } return s; }

// 1/distance is linear over any flat surface: its second difference is an outline (as in KeyLine.tsx)
float iz(vec2 u){ float d = texture(uDep, u).r * 2. - 1.; return (uNF.y + uNF.x - d * (uNF.y - uNF.x)) / (2. * uNF.x * uNF.y); }
vec4 model(){
  vec2 w = uRT.xy * uRT.z * (.8 + .5 * n2(gl_FragCoord.xy * .03)), dx = vec2(w.x, 0.), dy = vec2(0., w.y);
  float e0 = iz(vS), l = iz(vS - dx), r = iz(vS + dx), t = iz(vS + dy), b = iz(vS - dy);
  float m = max(e0, max(max(l, r), max(t, b)));
  if (m < 1.01 / uNF.y) return vec4(0.);             // nothing of the dragon here
  vec4 c = texture(uDrg, vS); float e = max(abs(l + r - 2. * e0), abs(t + b - 2. * e0)) / m;
  if (e < .035) return c;
  float near = max(c.a, max(max(texture(uDrg, vS - dx).a, texture(uDrg, vS + dx).a), max(texture(uDrg, vS - dy).a, texture(uDrg, vS + dy).a)));
  float k = smoothstep(.035, .11, e) * near * mix(.92, .35, smoothstep(20., 120., 1. / m));
  return vec4(mix(c.rgb, vec3(.07, .064, .068) * near, k), max(c.a, k));
}
void main(){
  vec4 mdl = uGrow > .001 ? model() : vec4(0.);
  if (uLab > .5) { o = vec4(mix(vec3(.93, .86, .72), mdl.rgb / max(mdl.a, .001), mdl.a), 1.); return; }
  if (uTear >= 1. || mdl.a > .996) { o = mdl; return; }              // the sheet is gone: only the dragon, over the world
  vec2 s = vec2(vS.x, 1. - vS.y) * uView;          // screen px, y down
  vec2 q = (s - uOff) / uScale;                    // image px
  float T = uTime;
  float wake = smoothstep(0., .14, uP);
  q = (q - vec2(836., 470.)) / (1. + .16 * uTear * uTear) + vec2(836., 470.); // the torn sheet comes a little closer
  vec2 qz = q;
  vec4 m = texture(uMap, q / IMG), x = texture(uAux, q / IMG);
  float dep = x.g;
  vec4 mz = texture(uMap, qz / IMG), xz = texture(uAux, qz / IMG);

  // ---- dragon: a travelling wave along the spine, pushed across the body
  float t = xz.b, live = 1. + 2.6 * wake;
  float amp = 7. * live * smoothstep(.04, .3, t) * (.55 + .7 * t);
  vec2 d = spineNormal(t) * amp * sin(TAU * t * 1.35 - W * T * 2. - uP * 9.);
  d += vec2(.4, 1.5) * sin(W * T * 2. + t * 2.5);                        // breath
  vec2 hc = vec2(930., 300.), piv = vec2(700., 230.), r = qz - piv;
  float hw = 1. - smoothstep(140., 340., length(qz - hc));
  float ang = .0085 * sin(W * T * 2. + .6) + .0045 * sin(W * T * 3. + 2.1) - .03 * wake;    // it raises its head
  d += hw * (vec2(-r.y, r.x) * ang + vec2(1.4 * sin(W * T * 4. + .5), .9 * sin(W * T * 3.)));
  float inner = smoothstep(.5, .95, textureLod(uMap, qz / IMG, 4.5).r);
  d *= mix(.35, 1., inner);
  d += mz.g * vec2(sin(W * T * 3. - qz.x * .011 - qz.y * .007 - uP * 14.), .8 * cos(W * T * 4. - qz.y * .012 + qz.x * .005)) * 6. * (1. + 1.5 * wake);
  vec2 qd = qz - d - uPar * 9.;

  // ---- behind: waves roll in layers, clouds sway, paper stays put
  vec2 db = vec2(0.);
  db += m.b * (.45 + .75 * dep) * vec2(2.4 * sin(W * T * 3. + q.y * .045 + q.x * .011) + 1.2 * sin(W * T * 4. - q.x * .028),
                                       1.1 * cos(W * T * 3. + q.x * .033));
  db.x += x.r * 7. * sin(W * T + q.y * .004 + .8);
  vec2 qb = q - db - uPar * (5. + 14. * dep);
  vec3 bg = texture(uPlate, qb / IMG).rgb;
  // where it was printed the sheet is blank: no ink, only paper, a little pressed at the edge
  float left = smoothstep(0., .30, uGrow * 1.30 - x.b), hole = textureLod(uMap, q / IMG, 2.5).r;
  if (uGrow > .001) {
    vec3 blank = vec3(.915, .830, .675) * (.95 + .09 * fbm(q * .012) + .05 * (n2(q * .55) - .5));
    float k = smoothstep(.10, .34, hole) * left;
    bg = mix(bg, blank, k); bg *= 1. - .16 * smoothstep(.04, .2, hole) * (1. - smoothstep(.2, .55, hole)) * left;
  }
  vec3 dr = texture(uSrc, qd / IMG).rgb; vec2 ins = step(vec2(0.), qd) * step(qd, IMG);
  float a = texture(uMap, qd / IMG).r * ins.x * ins.y * (1. - smoothstep(.45, .85, smoothstep(0., .30, uGrow * 1.30 - xz.b)));
  vec3 col = mix(bg, dr, a);

  // eyes: amber warmth, brighter as it wakes
  vec2 e1 = qd - vec2(915., 275.), e2 = qd - vec2(967., 271.);
  float g = exp(-dot(e1, e1) / 42.) + exp(-dot(e2, e2) / 36.);
  col += vec3(.55, .30, .06) * g * (.10 + .05 * sin(W * T * 2.) + .22 * wake) * a;
  // the model's shadow on the sheet: soft, and further off the higher it flies
  if (uGrow > .001) { float sh = 0.; float far = .3 + uP * 2.4;
    for (int i = 0; i < 9; i++) { vec2 j = vec2(float(i % 3) - 1., float(i / 3) - 1.) * .008 * far; sh += texture(uDrg, vS + vec2(-.010, .024) * far + j).a; }
    col *= mix(vec3(1.), vec3(.50, .46, .50), sh / 9. * .75 * smoothstep(.05, .3, uGrow)); }
  // the sheet tears open, first where the dragon was
  float open = 0., lip = 0.;
  if (uTear > .0) {
    float field = textureLod(uMap, q / IMG, 5.).r * .50 + fbm(q * .0042 + 3.) * .55 + fbm(q * .03) * .10, th = 1.02 - 1.12 * uTear;
    float fib = (n2(q * .35) - .5) * .02;
    open = smoothstep(th, th + .006, field); lip = smoothstep(th - .035 + fib, th - .028 + fib, field);
    col = mix(col, vec3(.97, .93, .85) * (.90 + .14 * n2(q * .5)), lip * .92);              // white fibre along the tear
    col *= 1. - .22 * smoothstep(th - .13, th - .035, field) * (1. - lip);                  // the sheet bends up to it
    float dim = (1. - smoothstep(th, th + .13, field)) * open * .55;                       // and shades what is behind
    o = vec4(mix(col, vec3(.10, .07, .07) * dim, open), mix(1., dim, open));
  } else o = vec4(col, 1.);
  o = vec4(o.rgb * (1. - mdl.a) + mdl.rgb, o.a * (1. - mdl.a) + mdl.a);
}`;

export type DragonOpts = { reduced?: boolean; base?: string };

export class DragonPrint {
  r: THREE.WebGLRenderer; dragon = new Dragon3D(); hasModel = false;
  private rt = new THREE.WebGLRenderTarget(4, 4, { samples: (globalThis.devicePixelRatio || 1) > 1 ? 2 : 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType), generateMipmaps: false });
  private air = new THREE.Scene(); private sheet = new THREE.Scene(); private flat = new THREE.Camera(); private u: Record<string, THREE.IUniform>;
  ready = false; t0 = performance.now(); last = performance.now(); time = 0;
  par = [0, 0]; want = [0, 0]; flight = 0; reduced: boolean; dirty = true;
  scale = 1; off = [0, 0];
  constructor(public cv: HTMLCanvasElement, opts: DragonOpts = {}) {
    this.r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.setClearColor(0, 0); this.r.autoClear = true; // colours are the print's own, no conversion
    this.reduced = !!opts.reduced;
    const v = <T,>(value: T) => ({ value });
    this.u = { uSrc: v(null), uPlate: v(null), uMap: v(null), uAux: v(null), uView: v(new THREE.Vector2()), uOff: v(new THREE.Vector2()), uPar: v(new THREE.Vector2()), uScale: v(1), uTime: v(0), uP: v(0), uSpine: v(resampleSpine()),
      uDrg: v(this.rt.texture), uDep: v(this.rt.depthTexture), uRT: v(new THREE.Vector3()), uGrow: v(0), uTear: v(0), uLab: v(0), uNF: v(new THREE.Vector2(this.dragon.cam.near, this.dragon.cam.far)) };
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const m = new THREE.Mesh(tri, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: this.u, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
    m.frustumCulled = false; this.sheet.add(m);
    const base = opts.base ?? 'hero/';
    const imgs = Promise.all(['print.jpg', 'plate.jpg', 'map.png', 'aux-map.png'].map((f) => load(base + f))).then((all) => all.forEach((im, i) => {
      const tx = new THREE.Texture(im); tx.flipY = false; tx.colorSpace = THREE.NoColorSpace; tx.generateMipmaps = i === 2; tx.minFilter = i === 2 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; tx.needsUpdate = true;
      this.r.initTexture(tx); this.u[['uSrc', 'uPlate', 'uMap', 'uAux'][i]].value = tx;
    }));
    // without the model the print still works: the sheet simply tears open
    const model = this.dragon.load(base + 'dragon.bin').then((mesh) => { this.air.add(mesh); this.hasModel = true; }).catch((e) => console.warn('dragon', e));
    Promise.all([imgs, model]).then(async () => {
      // the driver compiles the shaders on its own threads meanwhile, so the page does not stop for them
      await Promise.all([this.r.compileAsync(this.air, this.dragon.cam), this.r.compileAsync(this.sheet, this.flat)]).catch(() => {});
      // both programs and the geometry go to the GPU now, behind the loader, not on the first scroll
      this.ready = true; this.dirty = true; const f = this.flight; this.flight = 0.3; this.draw(); this.flight = f; this.draw();
      this.cv.dispatchEvent(new Event('printready'));
    });
  }
  /** Fit the print like object-fit: cover, centred on the face as far as the edges allow. */
  resize(w: number, h: number) {
    const zoom = 1.035; // a little bleed so the parallax never shows an edge
    const sc = Math.max(w / IW, h / IH) * zoom;
    // never render more pixels than the print has (x1.25), and never more than 1.5x DPR
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 1.5, 1.25 / sc));
    this.r.setPixelRatio(1); this.r.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
    const S = sc * dpr, vw = w * dpr, vh = h * dpr;
    const ox = Math.min(0, Math.max(vw - IW * S, vw * 0.5 - FOCUS[0] * IW * S));
    const oy = Math.min(0, Math.max(vh - IH * S, vh * 0.45 - FOCUS[1] * IH * S));
    this.scale = S; this.off = [ox, oy];
    this.rt.setSize(this.cv.width, this.cv.height); this.u.uRT.value.set(1 / this.cv.width, 1 / this.cv.height, dpr * 1.05);
    this.dragon.frame((vw / 2 - ox) / S, (vh / 2 - oy) / S, vh / S, vw / vh); this.dirty = true;
  }
  /** mouse in -0.5..0.5 */
  pointer(x: number, y: number) { if (!this.reduced) { this.want = [x, y]; } }
  /** scroll progress: 0 the print at rest, 1 the brush starts, 1.3 the dragon is out of sight */
  setProgress(f: number) { if (Math.abs(f - this.flight) > 1e-4) { this.flight = f; this.dirty = true; } }
  /** Advance and draw. Returns false when nothing was drawn. */
  frame(now = performance.now()) {
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (!this.ready) return false;
    if (!this.reduced) {
      this.time = (now - this.t0) / 1000;
      const k = 1 - Math.exp(-dt * 2.2); // critically damped feel, independent of frame rate
      this.par[0] += (this.want[0] - this.par[0]) * k; this.par[1] += (this.want[1] - this.par[1]) * k;
    } else if (!this.dirty) return false;
    this.draw(); this.dirty = false; return true;
  }
  private draw() {
    const { u, dragon } = this, f = this.flight, tear = Math.max(0, Math.min(1, (f - TEAR[0]) / (TEAR[1] - TEAR[0])));
    u.uView.value.set(this.cv.width, this.cv.height); u.uOff.value.set(this.off[0], this.off[1]); u.uScale.value = this.scale;
    u.uPar.value.set(this.par[0], this.par[1]); u.uTime.value = this.time % LOOP; u.uP.value = f; u.uTear.value = tear; u.uGrow.value = 0;
    if (this.hasModel && f > 0.03) { // at rest only the sheet is drawn
      dragon.pose(f, this.time); u.uGrow.value = dragon.u.uGrow.value;
      this.r.setRenderTarget(this.rt); this.r.render(this.air, dragon.cam); this.r.setRenderTarget(null);
    }
    this.r.render(this.sheet, this.flat);
  }
  dispose() { this.rt.dispose(); this.r.dispose(); this.r.forceContextLoss(); }
}

function load(src: string) { return new Promise<HTMLImageElement>((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; }); }

function resampleSpine() {
  const L = [0]; for (let i = 1; i < SPINE.length; i++) L.push(L[i - 1] + Math.hypot(SPINE[i][0] - SPINE[i - 1][0], SPINE[i][1] - SPINE[i - 1][1]));
  const out = new Float32Array(NS * 2); let j = 0;
  for (let k = 0; k < NS; k++) { const s = (k / (NS - 1)) * L[L.length - 1]; while (j < L.length - 2 && L[j + 1] < s) j++;
    const f = (s - L[j]) / (L[j + 1] - L[j]); out[k * 2] = SPINE[j][0] + (SPINE[j + 1][0] - SPINE[j][0]) * f; out[k * 2 + 1] = SPINE[j][1] + (SPINE[j + 1][1] - SPINE[j][1]) * f; }
  return out;
}
