// @ts-nocheck
/* Living ink: a stable-fluids simulation in WebGL2, drawn as transparent sumi over whatever is below.
   The pointer stirs it, clicks drop ink, and shot changes are cut with an ink wipe. */
const VS = `#version 300 es
in vec2 aP;out vec2 vU,vL,vR,vT,vB;uniform vec2 tx;
void main(){vU=aP*.5+.5;vL=vU-vec2(tx.x,0.);vR=vU+vec2(tx.x,0.);vT=vU+vec2(0.,tx.y);vB=vU-vec2(0.,tx.y);gl_Position=vec4(aP,0.,1.);}`;
const H = `#version 300 es
precision highp float;precision highp sampler2D;in vec2 vU,vL,vR,vT,vB;out vec4 o;`;
const NZ = `float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 q){return n(q)*.5+n(q*2.3)*.3+n(q*5.1)*.2;}`;
const FS = {
  splat: H + `uniform sampler2D uT;uniform float asp,rad;uniform vec3 col;uniform vec2 pt;
    void main(){vec2 p=vU-pt;p.x*=asp;o=vec4(texture(uT,vU).xyz+exp(-dot(p,p)/rad)*col,1.);}`,
  adv: H + `uniform sampler2D uV,uS;uniform vec2 stx;uniform float dt,dis;
    void main(){vec2 c=vU-dt*texture(uV,vU).xy*stx;o=texture(uS,c)/(1.+dis*dt);o.a=1.;}`,
  div: H + `uniform sampler2D uV;void main(){float L=texture(uV,vL).x,R=texture(uV,vR).x,T=texture(uV,vT).y,B=texture(uV,vB).y;vec2 C=texture(uV,vU).xy;
    if(vL.x<0.)L=-C.x;if(vR.x>1.)R=-C.x;if(vT.y>1.)T=-C.y;if(vB.y<0.)B=-C.y;o=vec4(.5*(R-L+T-B),0.,0.,1.);}`,
  curl: H + `uniform sampler2D uV;void main(){o=vec4(.5*(texture(uV,vR).y-texture(uV,vL).y-texture(uV,vT).x+texture(uV,vB).x),0.,0.,1.);}`,
  vort: H + `uniform sampler2D uV,uC;uniform float k,dt;void main(){float L=texture(uC,vL).x,R=texture(uC,vR).x,T=texture(uC,vT).x,B=texture(uC,vB).x,C=texture(uC,vU).x;
    vec2 f=.5*vec2(abs(T)-abs(B),abs(R)-abs(L));f/=length(f)+1e-4;f*=k*C;f.y*=-1.;o=vec4(clamp(texture(uV,vU).xy+f*dt,-1000.,1000.),0.,1.);}`,
  pres: H + `uniform sampler2D uP,uD;void main(){o=vec4((texture(uP,vL).x+texture(uP,vR).x+texture(uP,vB).x+texture(uP,vT).x-texture(uD,vU).x)*.25,0.,0.,1.);}`,
  grad: H + `uniform sampler2D uP,uV;void main(){o=vec4(texture(uV,vU).xy-vec2(texture(uP,vR).x-texture(uP,vL).x,texture(uP,vT).x-texture(uP,vB).x),0.,1.);}`,
  mul: H + `uniform sampler2D uT;uniform float m;void main(){o=vec4(texture(uT,vU).xyz*m,1.);}`,
  fill: H + `uniform float v;void main(){o=vec4(v,0.,0.,1.);}`,
  cover: H + NZ + `uniform sampler2D uT;uniform float p,asp,amt;uniform int kind;
    void main(){float e;
     if(kind==0){e=vU.x*1.15+(fb(vec2(vU.y*6.,p*2.))-.5)*.35+(n(vec2(vU.y*40.,1.))-.5)*.06-p*1.5;}
     else if(kind==1){vec2 d=vU-.5;d.x*=asp;float a=atan(d.y,d.x);e=length(d)+(fb(vec2(a*3.,p*3.))-.5)*.28-p*1.25;}
     else{float drip=pow(fb(vec2(vU.x*9.,.5)),2.)*.55;e=(1.-vU.y)-drip+(n(vec2(vU.x*60.,2.))-.5)*.05-p*1.6;}
     float m=smoothstep(.04,-.04,e);o=vec4(max(texture(uT,vU).r,amt*m),0.,0.,1.);}`,
  show: H + NZ + `uniform sampler2D uD,uName;uniform vec2 res;uniform vec3 inkc;uniform float uNA,uNP,t;
    void main(){float d=max(texture(uD,vU).r,0.);
     float g=length(vec2(texture(uD,vR).r-texture(uD,vL).r,texture(uD,vT).r-texture(uD,vB).r));
     vec2 px=vU*res;float gran=n(px*.35)*.5+n(px*1.1)*.5;
     float a=1.-exp(-d*(1.35+gran*.5));a=clamp(a+min(g*2.2,.35)*smoothstep(.02,.3,d),0.,1.);
     vec3 ink=inkc+vec3(.02,.016,.012)*gran;
     // the name: solid ink letters with live smoke turning inside them, revealed from the bottom up
     float mk=texture(uName,vec2(vU.x,1.-vU.y)).a;
     float rev=smoothstep(uNP-.06,uNP,1.-vU.y+(n(vec2(vU.x*30.,t))-.5)*.03);mk*=uNA*(1.-rev);
     vec3 smoke=mix(ink,vec3(.46,.43,.39),smoothstep(.3,2.2,d)*.8+g*.4);
     o=vec4(mix(ink,smoke,mk),max(a,mk));}`,
};

export class Ink {
  ok = false; gl; P = {}; quad; vel; dye; dv; cu; pre; dis = 0.44; clearUntil = 0; clearLen = 1; clearTo = 0.01; cov = null; last = 0; raf = 0; alive = true;
  ptr = { x: 0.5, y: 0.5, px: 0.5, py: 0.5, moved: false };
  nameTex = null; nameA = 0; nameP = 0; nameOn = false; namePts: number[][] = []; lastStir = 0; churnUntil = 0; busy = 0; asleep = false; faded = false;
  constructor(public cv: HTMLCanvasElement) {
    const gl = cv.getContext('webgl2', { alpha: true, depth: false, stencil: false, antialias: false, premultipliedAlpha: false });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) return;
    gl.getExtension('OES_texture_float_linear');
    this.gl = gl;
    try {
      for (const k in FS) this.P[k] = this.prog(FS[k]);
      this.quad = gl.createVertexArray(); gl.bindVertexArray(this.quad); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.resize(); this.ok = true;
    } catch (e) { console.warn('ink', e); }
  }
  sh(t, s) { const gl = this.gl, x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(x); return x; }
  prog(fs) { const gl = this.gl, p = gl.createProgram(); gl.attachShader(p, this.sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, this.sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'aP'); gl.linkProgram(p);
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; }
  fbo(w, h) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT); return { t, f, w, h, tx: [1 / w, 1 / h] }; }
  dbl(w, h) { let a = this.fbo(w, h), b = this.fbo(w, h); return { tx: a.tx, get r() { return a; }, get wr() { return b; }, swap() { [a, b] = [b, a]; } }; }
  resize() { const narrow = innerWidth <= 820, d = Math.min(devicePixelRatio || 1, narrow ? 1.5 : 1.25);
    this.cv.width = Math.round(innerWidth * d); this.cv.height = Math.round(innerHeight * d);
    const asp = this.cv.width / this.cv.height, s = narrow ? 96 : 128, dd = narrow ? 512 : 768; // dye: 768 rows look the same as 1024 for soft smoke and cost ~45% less
    const [SW, SH, DW, DH] = asp > 1 ? [Math.round(s * asp), s, Math.round(dd * asp), dd] : [s, Math.round(s / asp), dd, Math.round(dd / asp)];
    this.vel = this.dbl(SW, SH); this.dye = this.dbl(DW, DH); this.dv = this.fbo(SW, SH); this.cu = this.fbo(SW, SH); this.pre = this.dbl(SW, SH); }
  bind(t, u) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t.t); return u; }
  draw(tg) { const gl = this.gl; if (tg) { gl.viewport(0, 0, tg.w, tg.h); gl.bindFramebuffer(gl.FRAMEBUFFER, tg.f); } else { gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.bindFramebuffer(gl.FRAMEBUFFER, null); } gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  use(n, tx) { const q = this.P[n]; this.gl.useProgram(q.p); if (q.u.tx) this.gl.uniform2f(q.u.tx, tx[0], tx[1]); return q.u; }
  get asp() { return this.cv.width / this.cv.height; }
  splat(x, y, dx, dy, ink = 0, r = 0.035) { if (!this.ok) return; const gl = this.gl; this.busy = performance.now();
    let u = this.use('splat', this.vel.tx); gl.uniform1i(u.uT, this.bind(this.vel.r, 0)); gl.uniform1f(u.asp, this.asp); gl.uniform2f(u.pt, x, y); gl.uniform3f(u.col, dx, dy, 0); gl.uniform1f(u.rad, r / 100); this.draw(this.vel.wr); this.vel.swap();
    if (ink) { u = this.use('splat', this.dye.tx); gl.uniform1i(u.uT, this.bind(this.dye.r, 0)); gl.uniform1f(u.asp, this.asp); gl.uniform2f(u.pt, x, y); gl.uniform3f(u.col, ink, 0, 0); gl.uniform1f(u.rad, r / 100); this.draw(this.dye.wr); this.dye.swap(); } }
  burst(x, y, big = 2.2) { this.splat(x, y, 0, 0, big, 0.06); for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283; this.splat(x + Math.cos(a) * 0.01, y + Math.sin(a) * 0.01, Math.cos(a) * 900, Math.sin(a) * 900, 0, 0.02); } }
  fill(v) { if (!this.ok) return; const u = this.use('fill', this.dye.tx); this.gl.uniform1f(u.v, v); this.draw(this.dye.wr); this.dye.swap(); }
  wash(ms, to = 0.01) { this.clearUntil = performance.now() + ms; this.clearLen = ms; this.clearTo = to; }
  // letters of the name become a window of live ink: draw them where the (invisible) heading sits
  setName(el: HTMLElement | null) { if (!this.ok || !el) return; const gl = this.gl, c = document.createElement('canvas'); c.width = this.cv.width; c.height = this.cv.height; const x = c.getContext('2d');
    const k = this.cv.width / innerWidth, cs = getComputedStyle(el), fs = parseFloat(cs.fontSize);
    x.font = `800 ${fs * k}px Mincho, serif`; x.fillStyle = '#000'; x.textBaseline = 'alphabetic'; x.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : `${parseFloat(cs.letterSpacing) * k}px`;
    const mt = x.measureText('Hg'), asc = mt.fontBoundingBoxAscent || fs * k * 0.9, des = mt.fontBoundingBoxDescent || fs * k * 0.25, lh = (parseFloat(cs.lineHeight) || fs) * k;
    el.querySelectorAll(':scope .line').forEach((ln: Element) => { const r = (ln as HTMLElement).getBoundingClientRect(); x.fillText((ln.textContent || '').trim(), r.left * k, r.top * k + (lh - (asc + des)) / 2 + asc); });
    const d = x.getImageData(0, 0, c.width, c.height).data; this.namePts = []; const st = Math.max(4, Math.round(10 * k));
    for (let y = 0; y < c.height; y += st) for (let i = 0; i < c.width; i += st) if (d[(y * c.width + i) * 4 + 3] > 200) this.namePts.push([i / c.width, 1 - y / c.height]);
    if (!this.nameTex) this.nameTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.nameTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); }
  // the ink boils in place: smoke patterns before the frame opens
  churn(ms = 1500) { this.churnUntil = performance.now() + ms; this.wash(ms, 0.45); }
  // flood the frame along a noisy front (0 brush sweep, 1 bursting drop, 2 poured from above)
  cover(kind, ms = 700) { this.cov = { kind, t0: performance.now(), ms }; }
  open() { for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; this.splat(0.5 + (Math.cos(a) * 0.04) / this.asp, 0.5 + Math.sin(a) * 0.04, Math.cos(a) * 1700, Math.sin(a) * 1700, 0, 0.12); } this.wash(2000); }
  step(dt) { const gl = this.gl; let u;
    u = this.use('curl', this.vel.tx); gl.uniform1i(u.uV, this.bind(this.vel.r, 0)); this.draw(this.cu);
    u = this.use('vort', this.vel.tx); gl.uniform1i(u.uV, this.bind(this.vel.r, 0)); gl.uniform1i(u.uC, this.bind(this.cu, 1)); gl.uniform1f(u.k, 12); gl.uniform1f(u.dt, dt); this.draw(this.vel.wr); this.vel.swap();
    u = this.use('div', this.vel.tx); gl.uniform1i(u.uV, this.bind(this.vel.r, 0)); this.draw(this.dv);
    u = this.use('mul', this.pre.tx); gl.uniform1i(u.uT, this.bind(this.pre.r, 0)); gl.uniform1f(u.m, 0.8); this.draw(this.pre.wr); this.pre.swap();
    u = this.use('pres', this.pre.tx); gl.uniform1i(u.uD, this.bind(this.dv, 1)); for (let i = 0; i < 18; i++) { gl.uniform1i(u.uP, this.bind(this.pre.r, 0)); this.draw(this.pre.wr); this.pre.swap(); }
    u = this.use('grad', this.vel.tx); gl.uniform1i(u.uP, this.bind(this.pre.r, 0)); gl.uniform1i(u.uV, this.bind(this.vel.r, 1)); this.draw(this.vel.wr); this.vel.swap();
    u = this.use('adv', this.vel.tx); gl.uniform2f(u.stx, this.vel.tx[0], this.vel.tx[1]); gl.uniform1i(u.uV, this.bind(this.vel.r, 0)); gl.uniform1i(u.uS, this.bind(this.vel.r, 0)); gl.uniform1f(u.dt, dt); gl.uniform1f(u.dis, 0.35); this.draw(this.vel.wr); this.vel.swap();
    u = this.use('adv', this.dye.tx); gl.uniform2f(u.stx, this.vel.tx[0], this.vel.tx[1]); gl.uniform1i(u.uV, this.bind(this.vel.r, 0)); gl.uniform1i(u.uS, this.bind(this.dye.r, 1)); gl.uniform1f(u.dt, dt); gl.uniform1f(u.dis, this.dis); this.draw(this.dye.wr); this.dye.swap(); }
  frame(now) { if (!this.ok) return;
    // nothing has stirred the ink for a while: let what is left soak away, then stop simulating and drawing until it is stirred again
    if (this.cov || now < this.churnUntil || this.nameOn || this.nameA > 0.01 || this.ptr.moved) this.busy = now;
    if (now - this.busy > 3500) {
      if (!this.faded) { this.faded = true; this.wash(900, 0.002); }
      else if (now >= this.clearUntil && !this.asleep) { this.fill(0); const u = this.use('show', this.dye.tx); this.gl.uniform1i(u.uD, this.bind(this.dye.r, 0)); this.gl.uniform1f(u.uNA, 0); this.draw(null); this.asleep = true; }
      if (this.asleep) { this.last = now; return; }
    } else { this.asleep = false; this.faded = false; }
    const dtw = Math.min((now - (this.last || now)) / 1000, 1), dt = Math.min(dtw, 1 / 30); this.last = now; const gl = this.gl;
    const p = this.ptr; if (p.moved) { const dx = (p.x - p.px) * innerWidth, dy = (p.y - p.py) * innerHeight; if (Math.abs(dx) + Math.abs(dy) > 0.5) this.splat(p.x, p.y, dx * 10, dy * 10, 0.065, 0.04); p.px = p.x; p.py = p.y; p.moved = false; }
    if (this.cov) { let q = Math.min(1, (now - this.cov.t0) / this.cov.ms); q = 1 - Math.pow(1 - q, 2);
      const u = this.use('cover', this.dye.tx); gl.uniform1i(u.uT, this.bind(this.dye.r, 0)); gl.uniform1f(u.p, q); gl.uniform1f(u.asp, this.asp); gl.uniform1f(u.amt, 3.4); gl.uniform1i(u.kind, this.cov.kind); this.draw(this.dye.wr); this.dye.swap();
      for (let j = 0; j < 3; j++) { const r = Math.random(); const k = this.cov.kind;
        if (k === 0) this.splat(q * 1.3 - 0.1, r, 1400, (Math.random() - 0.5) * 900, 0, 0.04);
        else if (k === 1) { const a = r * 6.283, R = q * 0.75; this.splat(0.5 + (Math.cos(a) * R) / this.asp, 0.5 + Math.sin(a) * R, Math.cos(a) * 1500, Math.sin(a) * 1500, 0, 0.04); }
        else this.splat(r, 1 - q * 1.4, (Math.random() - 0.5) * 600, -1500, 0, 0.04); }
      if (q >= 1) this.cov = null; }
    if (now < this.churnUntil) for (let j = 0; j < 4; j++) { const a = Math.random() * 6.283; this.splat(Math.random(), Math.random(), Math.cos(a) * 1100, Math.sin(a) * 1100, 0, 0.05); }
    { const want = this.nameOn ? 1 : 0; this.nameA += (want - this.nameA) * (1 - Math.exp(-dtw * (want ? 2.2 : 9))); this.nameP += ((want ? 1.05 : 0) - this.nameP) * (1 - Math.exp(-dtw * (want ? 1.5 : 8)));
      if (this.namePts.length && this.nameA > 0.3 && now - this.lastStir > 70) { this.lastStir = now; for (let k = 0; k < 2; k++) { const p = this.namePts[(Math.random() * this.namePts.length) | 0], a = Math.random() * 6.283; this.splat(p[0], p[1], Math.cos(a) * 260, Math.sin(a) * 260, 0.1, 0.008); } } }
    this.step(dt);
    if (now < this.clearUntil) { const u = this.use('mul', this.dye.tx); gl.uniform1i(u.uT, this.bind(this.dye.r, 0)); gl.uniform1f(u.m, Math.pow(this.clearTo, dtw / (this.clearLen / 1000))); this.draw(this.dye.wr); this.dye.swap(); }
    const u = this.use('show', this.dye.tx); gl.uniform1i(u.uD, this.bind(this.dye.r, 0)); if (this.nameTex) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.nameTex); gl.uniform1i(u.uName, 1); } gl.uniform1f(u.uNA, this.nameTex ? this.nameA : 0); gl.uniform1f(u.uNP, this.nameP); gl.uniform1f(u.t, (now / 1000) % 10); gl.uniform2f(u.res, this.cv.width, this.cv.height); gl.uniform3f(u.inkc, 0.075, 0.07, 0.066); this.draw(null); }
}
