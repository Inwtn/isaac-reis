import * as THREE from 'three';

export const PAPER = new THREE.Color('#ece7dd');
export const NOISE = /* glsl */ `
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n2(p);p*=2.03;a*=.5;}return v;}
float ridge(float x,float s){float v=0.,a=1.,m=0.,f=1.;for(int i=0;i<5;i++){float r=1.-abs(n2(vec2(x*f+float(i)*13.7,s))*2.-1.);v+=a*r*r;m+=a;a*=.5;f*=2.1;}return v/m;}`;

// a range of mountains painted in one wash: ink pooled at the ridge, falling away into mist
export function rangeMaterial(seed: number, amp: number, freq: number, tone: number) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uS: { value: seed }, uA: { value: amp }, uF: { value: freq }, uT: { value: tone }, uCam: { value: new THREE.Vector3() }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vU;varying vec3 vW;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: NOISE + /* glsl */ `uniform float uS,uA,uF,uT,uTime;uniform vec3 uCam;varying vec2 vU;varying vec3 vW;
      void main(){float x=vU.x*uF;float top=.34+uA*pow(ridge(x,uS),1.25);float y=vU.y;if(y>top)discard;float d=top-y;
       float wash=exp(-d*12.)*.8+exp(-d*3.5)*.18;float cun=fbm(vec2(x*1.2+uS,y*2.))*.6+fbm(vec2(x*4.,y*5.))*.4;wash*=.55+.8*cun;
       float edge=smoothstep(.012,0.,d)*.85;float dry=step(.76,n2(vec2(x*8.,y*180.)))*smoothstep(0.,.04,d)*smoothstep(.2,.05,d)*.5;
       float a=clamp(max(wash,edge)-dry,0.,1.);a*=1.-smoothstep(.01,.34,d)*.78;
       a*=smoothstep(0.,.14,vU.x)*smoothstep(1.,.86,vU.x);
       float dist=length(vW-uCam);float far=smoothstep(60.,700.,dist);a*=min(1.,uT*1.35)*(1.-far*.4)*smoothstep(14.,60.,dist);
       a*=1.-fbm(vec2(vW.x*.02+uTime*.01,vW.y*.08))*.35*smoothstep(0.,.15,d);
       vec3 col=mix(vec3(.07,.11,.21),vec3(.40,.49,.62),far);col=mix(col,vec3(.30,.40,.54),smoothstep(.0,.3,d)*.5);
       gl_FragColor=vec4(col,a);}`,
  });
}

// ground: paper with faint ink washes and the trodden path, fading into fog
// the valley floor: a painted field of sage and ochre, rice paddies with their banks, ink washes and
// still ponds that catch the sky; it fades into the paper with distance like the prints do
export function groundMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uCam: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: NOISE + /* glsl */ `uniform vec3 uCam;varying vec3 vW;
      void main(){vec2 p=vW.xz;float d=length(p-uCam.xz);
       float n=fbm(p*.006),m=fbm(p*.03+7.),f=fbm(p*.22);
       vec3 meadow=mix(vec3(.68,.66,.45),vec3(.5,.56,.37),m);
       // paddies: tilted cells of slightly different greens and golds, with dark earth banks
       vec2 cs=vec2(24.,16.);vec2 cl=floor(p/cs);float h=fract(sin(dot(cl,vec2(12.9898,78.233)))*43758.5453);
       vec2 g=abs(fract(p/cs)-.5);float bank=smoothstep(.46,.5,max(g.x,g.y));
       float zone=smoothstep(.52,.6,fbm(p*.0035+3.));
       vec3 paddy=mix(vec3(.5,.61,.4),vec3(.76,.68,.4),h);paddy=mix(paddy,vec3(.38,.37,.3),bank*.55);
       vec3 c=mix(meadow,paddy,zone);
       // grass: short ink flicks and a darker wash in the hollows
       c*=1.-smoothstep(.62,.9,fbm(vec2(p.x*.6,p.y*.09)))*.18;
       c=mix(c,vec3(.3,.31,.26),smoothstep(.6,.82,n)*.28);
       c+= (f-.5)*.05;
       // ponds: indigo water with pale streaks, a thin ink edge
       float pond=smoothstep(.3,.27,n);float edge=smoothstep(.315,.3,n)-pond;
       vec3 water=mix(vec3(.24,.32,.43),vec3(.55,.6,.66),smoothstep(.62,.85,fbm(vec2(p.x*.03,p.y*.5))));
       // printed water: rows of cut wave lines that swell and break into pale foam, like the print's sea
       float wv=p.y*.42+sin(p.x*.09+fbm(p*.02)*6.)*1.6+fbm(p*.05)*3.;
       float row=fract(wv),crest=smoothstep(.62,.9,fbm(vec2(p.x*.05,floor(wv)*3.1)));
       float wl=smoothstep(.1,0.,abs(row-.5)-.02);
       water=mix(water,vec3(.13,.2,.32),wl*.85);
       water=mix(water,vec3(.93,.9,.82),smoothstep(.75,.95,row)*crest*.9);
       c=mix(c,water,pond);c=mix(c,vec3(.16,.15,.14),edge*.7);
       // into the paper and the haze with distance
       vec3 paper=vec3(.92,.87,.77);c=mix(c,paper,smoothstep(110.,480.,d)*.9);
       float a=smoothstep(2.,10.,d)*.98+.02;
       gl_FragColor=vec4(c,a);}`,
  });
}

// solid things are cel-shaded in greys, with a little fibre grain, and drawn with an ink outline
export function inkSolid(dark = '#1d1a16', light = '#8a8378') {
  return new THREE.ShaderMaterial({
    uniforms: { uA: { value: new THREE.Color(light) }, uB: { value: new THREE.Color(dark) }, uFog: { value: PAPER }, uCam: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `varying vec3 vN;varying vec3 vW;void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: NOISE + /* glsl */ `uniform vec3 uA,uB,uFog,uCam;varying vec3 vN;varying vec3 vW;
      void main(){float l=dot(normalize(vN),normalize(vec3(-.5,.8,.6)));float k=smoothstep(.1,.3,l);float g=fbm(vW.xy*3.+vW.z)*.25;
       vec3 c=mix(uB,uA,k*.5+g*.3);float f=1.-exp(-length(vW-uCam)/260.);gl_FragColor=vec4(mix(c,uFog,f*.85),1.);}`,
  });
}
export const outlineMaterial = (w = 0.06) =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { uW: { value: w } },
    vertexShader: /* glsl */ `uniform float uW;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normal*uW,1.);}`,
    fragmentShader: /* glsl */ `void main(){gl_FragColor=vec4(.07,.065,.055,1.);}`,
  });
