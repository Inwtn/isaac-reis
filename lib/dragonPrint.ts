/* The hero print, brought to life in one fragment shader.
   Inputs (public/hero, made by scripts/hero_masks.py from the single flat print):
     print.jpg  the original            plate.jpg  same print with the dragon painted out
     map.png    R dragon alpha, G loose (whiskers/mane), B water
     aux-map.png    R cloud region, G depth (parallax), B position along the spine
   The dragon is drawn from the original over the plate, displaced by a field that follows its spine,
   so the background is never dragged along with the body. Every motion repeats every LOOP seconds. */

const LOOP = 24;
const IW = 1672, IH = 941;
// the spine traced in scripts/hero_masks.py (head -> tail), image pixels
const SPINE: [number, number][] = [[1050,318],[960,300],[860,255],[740,190],[610,140],[480,125],[360,150],[265,225],[228,330],[245,440],[300,535],[385,605],[490,655],[610,690],[735,725],[860,750],[990,748],[1110,722],[1240,700],[1370,700],[1480,715],[1555,770],[1590,850],[1600,945]];
const NS = 48;
const FOCUS: [number, number] = [0.585, 0.33]; // the dragon's face: kept in frame on any screen

const VS = `#version 300 es
in vec2 p; out vec2 vS; void main(){ vS = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FS = `#version 300 es
precision highp float;
in vec2 vS; out vec4 o;
uniform sampler2D uSrc, uPlate, uMap, uAux;
uniform vec2 uView, uOff, uPar; uniform float uScale, uTime, uP;
uniform vec2 uSpine[${NS}];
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

void main(){
  vec2 s = vec2(vS.x, 1. - vS.y) * uView;          // screen px, y down
  vec2 q = (s - uOff) / uScale;                    // image px
  float T = uTime;
  // the take-off, driven by the scroll (uP 0..1): it wakes, crouches, then flies up and away past the sun
  float wake = smoothstep(0., .22, uP), fl = smoothstep(.1, .62, uP), fe = fl * fl;
  float flood = smoothstep(.5, .84, uP);           // the ink only comes once the sky is empty
  float crouch = smoothstep(.02, .3, uP) * (1. - smoothstep(.18, .42, uP));
  float sc = 1. + .5 * fl;
  vec2 C = vec2(960., 300.);
  vec2 Tr = vec2(-40., 45.) * crouch + vec2(0., -40.) * wake + vec2(1750., -1500.) * fe;
  float rot = .3 * fe;
  mat2 R = mat2(cos(rot), sin(rot), -sin(rot), cos(rot));
  vec2 qz = R * (q - C - Tr) / sc + C;            // the dragon's own coordinates under this pixel

  vec4 m = texture(uMap, q / IMG), x = texture(uAux, q / IMG);
  float dep = x.g;
  vec4 mz = texture(uMap, qz / IMG), xz = texture(uAux, qz / IMG);

  // ---- dragon: a travelling wave along the spine, pushed across the body
  float t = xz.b, live = 1. + 1.5 * wake;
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
  vec2 qd = qz - d - uPar * 9. * (1. - fl);

  // ---- behind: waves roll in layers, clouds sway, paper stays put
  vec2 db = vec2(0.);
  db += m.b * (.45 + .75 * dep) * vec2(2.4 * sin(W * T * 3. + q.y * .045 + q.x * .011) + 1.2 * sin(W * T * 4. - q.x * .028),
                                       1.1 * cos(W * T * 3. + q.x * .033));
  db.x += x.r * 7. * sin(W * T + q.y * .004 + .8);
  vec2 qb = q - db - uPar * (5. + 14. * dep);
  vec3 bg = texture(uPlate, qb / IMG).rgb;
  // where the dragon tore itself off the paper, sumi ink bleeds in, then floods the print
  float hole = textureLod(uMap, q / IMG, 3.).r;
  float field = hole * .62 + fbm(q * .005 + vec2(T * .02, 0.)) * .5;
  float th = 1.2 - 1.55 * flood;
  float cov = smoothstep(th, th + .14, field) * step(.001, flood);
  // as it leaves, its silhouette on the paper fills with ink right behind it (the painted-out plate never shows)
  float th2 = 1.15 - .8 * smoothstep(.16, .5, fl);
  cov = max(cov, smoothstep(th2, th2 + .1, hole + (fbm(q * .011 + 3.) - .5) * .28) * step(.001, fl));
  vec3 sumi = vec3(.085, .078, .072) + .05 * fbm(q * .02);
  bg = mix(bg, sumi, cov);
  bg *= 1. - .35 * (smoothstep(th - .05, th + .02, field) - smoothstep(th + .02, th + .1, field)) * step(.001, flood);

  // the dragon, smeared a little along its flight while it is fast
  vec3 dr = vec3(0.); float a = 0.;
  float blur = fl * (1. - fl) * 4.;
  vec2 trail = R * normalize(vec2(1.75, -1.5)) * 2.2 * blur / sc;
  for (int k = 0; k < 5; k++) {
    vec2 qk = qd + trail * float(k);
    float ins = step(0., qk.x) * step(0., qk.y) * step(qk.x, IMG.x) * step(qk.y, IMG.y);
    dr += texture(uSrc, qk / IMG).rgb; a += texture(uMap, qk / IMG).r * ins;
  }
  dr /= 5.; a /= 5.;
  // once it lifts off, it leaves its paper behind: only the inked body travels
  float inked = smoothstep(.07, .2, length(dr - vec3(.92, .84, .71)));
  a *= mix(1., inked, smoothstep(.2, .45, fl));
  vec3 col = mix(bg, dr, a);

  // eyes: amber warmth, brighter as it wakes
  vec2 e1 = qd - vec2(915., 275.), e2 = qd - vec2(967., 271.);
  float g = exp(-dot(e1, e1) / 42.) + exp(-dot(e2, e2) / 36.);
  col += vec3(.55, .30, .06) * g * (.10 + .05 * sin(W * T * 2.) + .22 * wake) * a;
  o = vec4(col, 1.);
}`;

export type DragonOpts = { reduced?: boolean; base?: string };

export class DragonPrint {
  gl: WebGL2RenderingContext;
  prog!: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null> = {};
  ready = false; t0 = performance.now(); last = performance.now(); time = 0;
  par = [0, 0]; want = [0, 0]; flight = 0; reduced: boolean; dirty = true;
  scale = 1; off = [0, 0];
  constructor(public cv: HTMLCanvasElement, opts: DragonOpts = {}) {
    const gl = cv.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) throw new Error('webgl2');
    this.gl = gl; this.reduced = !!opts.reduced;
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader'); return s; };
    const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    this.prog = p; gl.useProgram(p);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uSrc', 'uPlate', 'uMap', 'uAux', 'uView', 'uOff', 'uPar', 'uScale', 'uTime', 'uP', 'uSpine']) this.u[n] = gl.getUniformLocation(p, n);
    gl.uniform2fv(this.u.uSpine, resampleSpine());
    const base = opts.base ?? 'hero/';
    const files = ['print.jpg', 'plate.jpg', 'map.png', 'aux-map.png'];
    Promise.all(files.map((f) => load(base + f))).then((imgs) => {
      imgs.forEach((im, i) => {
        const tx = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tx);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        if (i === 2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
        else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.uniform1i(this.u[['uSrc', 'uPlate', 'uMap', 'uAux'][i]], i);
      });
      this.ready = true; this.dirty = true; this.cv.dispatchEvent(new Event('printready'));
    });
  }
  /** Fit the print like object-fit: cover, centred on the face as far as the edges allow. */
  resize(w: number, h: number) {
    const zoom = 1.035; // a little bleed so the parallax never shows an edge
    const sc = Math.max(w / IW, h / IH) * zoom;
    // never render more pixels than the print has (x1.25), and never more than 1.5x DPR
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 1.5, 1.25 / sc));
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    const S = sc * dpr, vw = w * dpr, vh = h * dpr;
    const ox = Math.min(0, Math.max(vw - IW * S, vw * 0.5 - FOCUS[0] * IW * S));
    const oy = Math.min(0, Math.max(vh - IH * S, vh * 0.45 - FOCUS[1] * IH * S));
    this.scale = S; this.off = [ox, oy];
    this.gl.viewport(0, 0, this.cv.width, this.cv.height); this.dirty = true;
  }
  /** mouse in -0.5..0.5 */
  pointer(x: number, y: number) { if (!this.reduced) { this.want = [x, y]; } }
  /** take-off progress 0..1 */
  setProgress(f: number) { if (Math.abs(f - this.flight) > 1e-4) { this.flight = f; this.dirty = true; } }
  /** Advance and draw. Returns false when nothing was drawn. */
  frame(now = performance.now()) {
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (!this.ready) return false;
    if (!this.reduced) {
      this.time = ((now - this.t0) / 1000) % LOOP;
      const k = 1 - Math.exp(-dt * 2.2); // critically damped feel, independent of frame rate
      this.par[0] += (this.want[0] - this.par[0]) * k; this.par[1] += (this.want[1] - this.par[1]) * k;
    } else if (!this.dirty) return false;
    const { gl, u } = this;
    gl.uniform2f(u.uView, this.cv.width, this.cv.height); gl.uniform2f(u.uOff, this.off[0], this.off[1]); gl.uniform1f(u.uScale, this.scale);
    gl.uniform2f(u.uPar, this.par[0], this.par[1]); gl.uniform1f(u.uTime, this.time); gl.uniform1f(u.uP, this.flight);
    gl.drawArrays(gl.TRIANGLES, 0, 3); this.dirty = false; return true;
  }
  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}

function load(src: string) { return new Promise<HTMLImageElement>((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; }); }

function resampleSpine() {
  const L = [0]; for (let i = 1; i < SPINE.length; i++) L.push(L[i - 1] + Math.hypot(SPINE[i][0] - SPINE[i - 1][0], SPINE[i][1] - SPINE[i - 1][1]));
  const out = new Float32Array(NS * 2); let j = 0;
  for (let k = 0; k < NS; k++) { const s = (k / (NS - 1)) * L[L.length - 1]; while (j < L.length - 2 && L[j + 1] < s) j++;
    const f = (s - L[j]) / (L[j + 1] - L[j]); out[k * 2] = SPINE[j][0] + (SPINE[j + 1][0] - SPINE[j][0]) * f; out[k * 2 + 1] = SPINE[j][1] + (SPINE[j + 1][1] - SPINE[j][1]) * f; }
  return out;
}
