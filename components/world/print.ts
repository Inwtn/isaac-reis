import * as THREE from 'three';
import { DAY } from '@/lib/daylight';
import { FUJI } from '@/lib/terrain';

/* One way of printing everything. Real geometry, real cast shadows, but laid down like a woodblock: three flat blocks
   of colour (light, body, shade) whose edges waver a little, wood grain in the ink, haze that eats the distance.
   Every solid thing in the world uses one of these materials, so they all belong to the same sheet. The ink line
   round them is drawn afterwards, for the whole frame at once (KeyLine.tsx). */

const lampPos = Array.from({ length: 8 }, () => new THREE.Vector3(0, -999, 0));
export const P = {
  uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uLight: { value: new THREE.Vector3(0, 1, 0) }, uLamp: { value: lampPos }, uGust: { value: 0 }, uFuji: { value: FUJI },
};
export const shared = () => ({ ...DAY, ...P });

export const NOISE = /* glsl */ `
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n2(p);p=p*2.03+7.1;a*=.5;}return v;}`;

export const SKY = /* glsl */ `
uniform vec3 uSkyTop,uSkyMid,uSkyLow;uniform float uNight;uniform vec3 uSunDir;
vec3 skyAt(float h){vec3 c=mix(uSkyLow,uSkyMid,smoothstep(-.02,.17,h));return mix(c,uSkyTop,smoothstep(.16,.62,h));}`;

export const PRINT = NOISE + SKY + /* glsl */ `
uniform float uTime,uGust;uniform vec3 uCam,uLight;uniform vec3 uLamp[8];
// base colour, normal, how much sun reaches the point (1 = all): the three blocks
vec3 printed(vec3 base,vec3 N,float sun,vec3 w){
  float l=dot(N,uLight)*.5+.5;
  float wav=(n2(w.xz*1.7+w.y*2.3)-.5)*.10+(n2(vec2(w.x+w.z,w.y*6.)*2.1)-.5)*.05;
  float t=min(l,mix(.30,1.,sun))+wav;
  float a=smoothstep(.40,.48,t),b=smoothstep(.70,.78,t);
  vec3 shade=mix(vec3(.30,.34,.50),uSkyMid*.45,.25),body=vec3(.74,.75,.80),lit=vec3(1.12,1.06,.95);
  vec3 c=base*mix(mix(shade,body,a),lit,b);
  c+=base*uSkyTop*.10*(N.y*.5+.5);                 // the sky, on what faces up
  // stone lanterns: warm pools of light once it gets dark
  if(uNight>.02){float g=0.;for(int i=0;i<8;i++){vec3 d=uLamp[i]-w;float q=dot(d,d);g+=(.35+.65*max(0.,dot(N,d)/sqrt(q)))/(1.+q*.045);}
    c+=base*vec3(1.,.50,.17)*g*7.*uNight;}
  return c;}
// aerial perspective: things far away sink into the haze of the hour
vec3 air(vec3 c,vec3 w){float d=length(w-uCam);float f=1.-exp(-pow(d/330.,1.35));vec3 hz=mix(uSkyLow,uSkyMid,.45);
  f=clamp(f+(1.-smoothstep(-2.,9.,w.y))*smoothstep(70.,330.,d)*.28,0.,.93);return mix(c,hz,f);}`;

const SHADOW_V = /* glsl */ `#include <common>
#include <shadowmap_pars_vertex>
`;
const SHADOW_F = /* glsl */ `#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
`;
export const SUN = /* glsl */ `float sunAt(vec3 w){return mix(getShadowMask(),1.,smoothstep(75.,105.,length(w.xz-uCam.xz)));}`;

type Opt = { vertex?: string; varyings?: string; body: string; head?: string; uniforms?: Record<string, THREE.IUniform>; side?: THREE.Side; colors?: boolean; defines?: Record<string, string> };
/** a lit, shadow-receiving material: `body` must set gl_FragColor from vW (world), N (normal), sun */
export function printMaterial({ vertex = '', varyings = '', body, head = '', uniforms = {}, side = THREE.FrontSide, colors = false, defines }: Opt) {
  const m = new THREE.ShaderMaterial({
    lights: true, side, vertexColors: colors, defines,
    uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
    vertexShader: SHADOW_V + /* glsl */ `uniform float uTime,uGust;uniform vec3 uCam;varying vec3 vW;varying vec3 vN;${varyings}
      void main(){
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        vec3 transformed=position;vec4 wp=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp=instanceMatrix*wp;
        #endif
        wp=modelMatrix*wp;
        ${vertex}
        vW=wp.xyz;vN=(vec4(transformedNormal,0.)*viewMatrix).xyz;vec4 worldPosition=wp;vec4 mvPosition=viewMatrix*wp;
        #include <shadowmap_vertex>
        gl_Position=projectionMatrix*mvPosition;}`,
    fragmentShader: SHADOW_F + PRINT + SUN + /* glsl */ `varying vec3 vW;varying vec3 vN;${varyings}${head}
      void main(){vec3 N=normalize(vN);float sun=1.;
      ${body}}`,
  });
  Object.assign(m.uniforms, shared(), uniforms);
  return m;
}

/* ---------- solid things: colour per vertex. aK = (glow, sway, tile rows) ---------- */
let solid: THREE.ShaderMaterial | null = null;
export const solidMaterial = () => (solid ??= printMaterial({
  side: THREE.DoubleSide, colors: true, varyings: 'varying vec3 vC;varying vec3 vK;',
  vertex: `vK=aK;vC=color;
    #ifdef USE_INSTANCING_COLOR
      vC*=instanceColor;
    #endif
    float g=sin(uTime*1.3+wp.x*.21+wp.z*.17)+.5*sin(uTime*2.9+wp.x*.6);wp.xz+=vec2(.09,.06)*g*aK.y*(1.+abs(uGust)*3.);`,
  head: '',
  body: `if(!gl_FrontFacing)N=-N;vec3 b=vC;
    b*=.94+.12*n2(vec2(dot(vW.xz,vec2(.8,.6))*9.,vW.y*.9))+.06*(n2(vW.xy*3.+vW.z*3.)-.5); // the grain of the block
    if(vK.z>.001){float r=abs(fract(vK.z*1.5)-.5)*2.;b*=mix(.62,1.12,smoothstep(.18,.75,r));} // rows of round tiles
    sun=sunAt(vW);vec3 c=printed(b,N,sun,vW);
    c=mix(c,vC*(.8+uNight*2.2),vK.x);
    gl_FragColor=vec4(air(c,vW),1.);`,
}));
// the attribute the solid material needs is declared here so the shared vertex shader stays generic
const patch = (m: THREE.ShaderMaterial, decl: string) => { m.vertexShader = m.vertexShader.replace('void main(){', decl + '\nvoid main(){'); return m; };
export const solidMat = () => { const m = solidMaterial(); if (!m.vertexShader.includes('attribute vec3 aK')) patch(m, 'attribute vec3 aK;'); return m; };

/* ---------- leaves and blossom: small painted sprigs on cards; the normals are those of the whole round clump, so a tree
   is lit as soft volumes, not as confetti ---------- */
export function leafMat(map: THREE.Texture) {
  const m = patch(printMaterial({
    side: THREE.DoubleSide, colors: true, varyings: 'varying vec3 vC;varying vec2 vU;', uniforms: { uMap: { value: map } },
    vertex: `vC=color;vU=uv;float g=sin(uTime*1.1+wp.x*.16+wp.z*.13)+.6*sin(uTime*2.3+wp.x*.7+wp.y*.5);wp.xyz+=vec3(.10,.03,.08)*g*(1.+abs(uGust)*3.);`,
    head: 'uniform sampler2D uMap;',
    body: `vec4 t=texture2D(uMap,vU);if(t.a<.42)discard;
      sun=sunAt(vW);vec3 c=printed(vC*(.72+.5*t.r),N,mix(sun,1.,.35),vW);
      gl_FragColor=vec4(air(c,vW),1.);`,
  }), '');
  // lets the shadow pass cut the same shapes out
  Object.assign(m, { map, alphaTest: 0.42 });
  return m;
}

/* ---------- grass: colour runs from the soil to the tip, bends with the wind, sinks away with distance ---------- */
export const grassMat = () => patch(printMaterial({
  side: THREE.DoubleSide, colors: true, varyings: 'varying vec3 vC;varying float vH;',
  vertex: `vH=aH;vC=color;
    #ifdef USE_INSTANCING_COLOR
      vC=mix(vC,vC*instanceColor,.85);
    #endif
    vec3 root=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;float far=smoothstep(70.,125.,length(root.xz-uCam.xz));wp.xyz=mix(wp.xyz,root,far);
    float g=sin(uTime*1.5+root.x*.12+root.z*.09)*.6+sin(uTime*3.1+root.x*.5)*.25+uGust*1.2;wp.xz+=vec2(.8,.5)*g*aH*aH*.32;`,
  body: `N=normalize(mix(vec3(0.,1.,0.),N,.25));sun=sunAt(vW);vec3 c=printed(vC,N,sun,vW);gl_FragColor=vec4(air(c,vW),1.);`,
}), 'attribute float aH;');

/* ---------- the valley floor ---------- */
export const groundMat = () => patch(printMaterial({
  varyings: 'varying vec3 vD;', vertex: 'vD=aD;',
  body: `vec2 p=vW.xz;float slope=1.-N.y,big=fbm(p*.012),mid=fbm(p*.07+4.),fine=fbm(p*.6);
    // washes of green laid over each other, ochre where the ground dries out
    vec3 c=mix(vec3(.155,.235,.085),vec3(.30,.36,.13),smoothstep(.32,.66,mid));
    c=mix(c,vec3(.47,.38,.16),smoothstep(.50,.70,big)*.75);
    c=mix(c,vec3(.10,.17,.09),smoothstep(.62,.78,fbm(p*.03+9.))*.6);
    c*=.86+.28*fine;
    // short strokes of the brush
    c*=1.-smoothstep(.62,.80,n2(vec2(p.x*2.6,p.y*.55)+big*6.))*.20;
    // damp sand and pebbles at the water, dark mud under it
    float wet=smoothstep(3.6,.6,vD.y+(mid-.5)*2.4);vec3 sand=mix(vec3(.50,.42,.28),vec3(.36,.30,.21),fine);
    float peb=smoothstep(.62,.70,n2(p*2.4));sand=mix(sand,vec3(.46,.46,.45),peb*.7);
    c=mix(c,sand,wet);c=mix(c,vec3(.10,.12,.12),smoothstep(-.6,-3.,vD.y));
    // the trodden path, its edges eaten by the grass
    float path=smoothstep(2.9,1.9,vD.x+(fbm(p*.45)-.5)*2.2);
    vec3 earth=mix(vec3(.50,.38,.23),vec3(.38,.28,.17),fbm(p*.8));earth*=.88+.24*n2(p*4.);
    c=mix(c,earth,path*.92);
    c*=1.-vD.z*.42*smoothstep(60.,110.,length(p-uCam.xz)); // far trees keep a soft shadow where the shadow map ends
    sun=sunAt(vW);c=printed(c,normalize(N+vec3((fine-.5)*.25,0.,(mid-.5)*.25)),sun,vW);
    gl_FragColor=vec4(air(c,vW),1.);`,
}), 'attribute vec3 aD;');

/* ---------- the river: it mirrors the sky and a dark band of far bank, and carries printed current lines ---------- */
export const waterMat = () => printMaterial({ side: THREE.DoubleSide,
  varyings: 'varying vec2 vU;', vertex: 'vU=uv;',
  body: `vec2 q=vec2(vU.x,vU.y);float e=abs(q.x);
    vec3 V=normalize(vW-uCam);vec2 rip=vec2(n2(vW.xz*.55+uTime*.35),n2(vW.zx*.6-uTime*.3))-.5;
    vec3 n=normalize(vec3(rip.x*.16,1.,rip.y*.16));vec3 R=reflect(V,n);R.y=abs(R.y);
    vec3 sky=skyAt(R.y);
    float hills=smoothstep(.13,.08,R.y+(fbm(vec2(atan(R.z,R.x)*7.,1.))-.5)*.12);sky=mix(sky,mix(uSkyMid,vec3(.12,.17,.26),.5),hills*.7);
    float fres=.22+.78*pow(1.-max(0.,-V.y),3.);
    vec3 deep=mix(vec3(.030,.105,.170),vec3(.10,.26,.29),smoothstep(.45,1.02,e));
    sun=sunAt(vW);vec3 c=mix(deep*mix(.6,1.,sun),sky,fres*mix(.72,1.,sun));
    // current: long pale lines that split and close, as they are cut in the prints
    float fl=q.x*3.4+sin(q.y*.13+q.x)*.6+fbm(vec2(q.x*1.6,q.y*.09-uTime*.10))*3.2;
    float ln=smoothstep(.10,.03,abs(fract(fl)-.5))*smoothstep(.42,.62,n2(vec2(floor(fl)*5.1,q.y*.12-uTime*.22)));
    c=mix(c,mix(vec3(.80,.86,.84),sky*1.1,.35),ln*.55);
    // foam that breathes along the banks
    float ed=e+(fbm(vec2(q.y*.45,uTime*.18))-.5)*.30;float foam=smoothstep(.90,.96,ed)*(1.-smoothstep(1.02,1.10,ed));
    c=mix(c,vec3(.90,.92,.88)*mix(.75,1.,sun),foam*.8);
    float g=pow(max(0.,dot(R,normalize(uSunDir))),mix(90.,260.,uNight));
    c+=mix(vec3(1.,.42,.20),vec3(.85,.88,1.),uNight)*g*smoothstep(.40,.62,n2(vec2(vW.x*.7,vW.z*2.)+uTime*.5))*1.6;
    if(uNight>.02){float w=0.;for(int i=0;i<8;i++){vec3 d=uLamp[i]-vW;w+=pow(max(0.,dot(R,normalize(d))),60.)*1.5+.6/(1.+dot(d,d)*.05);}c+=vec3(1.,.5,.17)*w*uNight*1.4;}
    gl_FragColor=vec4(air(c,vW),1.);`,
});

/* ---------- mountains: rock cut by gullies, forest on the skirts, snow above ---------- */
export const mountainMat = () => new THREE.ShaderMaterial({
  uniforms: shared(),
  vertexShader: `varying vec3 vW;varying vec3 vN;void main(){vW=position;vN=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: PRINT + /* glsl */ `varying vec3 vW;varying vec3 vN;uniform vec3 uFuji;
    float rg(vec2 p){return 1.-abs(n2(p)*2.-1.);}
    float rock(vec2 p){return rg(p)*.5+rg(p*2.3+3.)*.28+rg(p*5.1+8.)*.16+n2(p*13.)*.08;}
    void main(){vec3 N=normalize(vN);vec2 p=vW.xz*.045;float e=.03,r0=rock(p);
      N=normalize(N-vec3(rock(p+vec2(e,0.))-r0,0.,rock(p+vec2(0.,e))-r0)/e*.34);
      float up=N.y,y=vW.y,fd=length(vW.xz-uFuji.xz),fuji=smoothstep(330.,250.,fd);
      vec3 stone=mix(vec3(.155,.165,.205),vec3(.30,.265,.235),n2(p*.7+y*.03));
      stone=mix(stone,vec3(.13,.19,.31),fuji*.8);
      float tree=smoothstep(62.,26.,y+(n2(p*2.)-.5)*30.)*smoothstep(.45,.7,up);
      vec3 c=mix(stone,vec3(.075,.135,.095)*(.8+.5*n2(vW.xz*.35)),tree*(1.-fuji*.4));
      // snow lies on what is flat enough to hold it, and runs down the gullies in tongues
      float line=mix(84.,118.,fuji)+(r0-.5)*mix(46.,70.,fuji);
      float snow=smoothstep(line-5.,line+5.,y)*smoothstep(mix(.42,.2,fuji),mix(.62,.35,fuji),up);
      c=mix(c,vec3(.90,.92,.95),snow);
      float l=dot(N,normalize(uLight+vec3(0.,-.15,0.)))*.5+.5+(n2(p*3.)-.5)*.06;
      float a=smoothstep(.44,.54,l),b=smoothstep(.70,.80,l);
      c*=mix(mix(vec3(.34,.42,.66),vec3(.72,.76,.86),a),vec3(1.10,1.05,.97),b);
      float d=length(vW-uCam);vec3 hz=mix(uSkyLow,uSkyMid,.55);
      float f=(1.-exp(-pow(d/980.,1.5)));f=max(f,(1.-smoothstep(-4.,46.,y))*.86);
      c=mix(c,hz,clamp(f,0.,.92));gl_FragColor=vec4(c,1.);}`,
});

/* ---------- the sky: graded like a wiped block (bokashi), heaped clouds with lit tops, stars ---------- */
export const skyMat = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: shared(),
  vertexShader: `varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: NOISE + SKY + /* glsl */ `uniform float uTime;varying vec3 vP;
    float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
    float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float heap(vec3 q){float v=0.,a=.52;for(int i=0;i<5;i++){v+=a*(1.-abs(n3(q)*2.-1.));q=q*2.02+3.7;a*=.48;}return v;}
    void main(){vec3 d=normalize(vP);float h=d.y;vec3 c=skyAt(h);
      c*=1.+(n2(vec2(atan(d.z,d.x)*6.,h*220.))-.5)*.045;                                    // the grain of the block, wiped sideways
      if(uNight>.01){vec2 st=vec2(atan(d.z,d.x)*90.,h*150.),ci=floor(st);float hs=h1(ci),s=step(.965,hs)*smoothstep(.17,.02,length(fract(st)-.5))*smoothstep(.06,.3,h);
        c+=vec3(.8,.85,1.)*s*uNight*(.7+.5*sin(uTime*1.7+hs*91.));}
      if(h>-.02&&h<.75){
        vec3 q=vec3(d.xz/length(d.xz)*3.1,h*8.5)+vec3(uTime*.004,0.,0.);
        float bank=smoothstep(.02,.13,h)*(1.-smoothstep(.20,.46,h)),far=n3(vec3(q.xy*.55,2.));
        float cov=mix(1.02,.60,bank*smoothstep(.36,.68,far)),v=heap(q)*.92,k=v-cov*.92;
        if(k>0.){vec3 L=vec3(normalize(uSunDir.xz+1e-4)*.10,.34);float v2=heap(q+L)*.92;float lit=smoothstep(-.05,.10,v-v2);
          vec3 cl=mix(mix(uSkyMid,uSkyTop,.55)*.86,mix(vec3(1.,.97,.91),uSkyLow*1.15,.35),lit*.75+.25*smoothstep(.0,.25,k));
          cl=mix(cl,uSkyTop*1.9+.02,uNight*.75);
          c=mix(c,cl,smoothstep(0.,.035,k)*.92);}
        // thin bars of mist, the way they cross a printed sky
        float bar=smoothstep(.60,.74,n2(vec2(atan(d.z,d.x)*2.4+4.,h*34.)))*smoothstep(.0,.05,h)*(1.-smoothstep(.10,.24,h));c=mix(c,uSkyLow*1.04,bar*.5);
      }
      gl_FragColor=vec4(c,1.);}`,
});
