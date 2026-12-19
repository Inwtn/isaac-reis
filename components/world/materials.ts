import * as THREE from 'three';
import { DAY } from '@/lib/daylight';
import { EXTENT } from '@/lib/river';

export const PAPER = new THREE.Color('#ece7dd');
export const NOISE = /* glsl */ `
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n2(p);p*=2.03;a*=.5;}return v;}
float ridge(float x,float s){float v=0.,a=1.,m=0.,f=1.;for(int i=0;i<5;i++){float r=1.-abs(n2(vec2(x*f+float(i)*13.7,s))*2.-1.);v+=a*r*r;m+=a;a*=.5;f*=2.1;}return v/m;}`;

// a range of real-looking mountains on one panel that turns to face the camera: a craggy ridgeline, rock cut by
// ridges and eroded gullies (ridged noise), lit by the sun of the hour from the side, forest on the lower slopes,
// snow on the high ones, and blue haze that thickens with distance (aerial perspective) and pools at the foot
export function rangeMaterial(seed: number, amp: number, freq: number, tone: number, asp = 3) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, side: THREE.DoubleSide,
    uniforms: { uS: { value: seed }, uA: { value: amp }, uF: { value: freq }, uT: { value: tone }, uAsp: { value: asp }, uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, ...DAY },
    vertexShader: /* glsl */ `varying vec2 vU;varying vec3 vW;varying vec3 vR;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vR=normalize(mat3(modelMatrix)*vec3(1.,0.,0.));gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: NOISE + SKY_GLSL + /* glsl */ `uniform float uS,uA,uF,uT,uAsp,uTime;uniform vec3 uCam;varying vec2 vU;varying vec3 vW;varying vec3 vR;
      float rid(vec2 p){return 1.-abs(n2(p)*2.-1.);}
      // the rock face: sharp ridges and creases at every scale, plus long gullies running down the slope
      float H(vec2 p){float h=0.,a=.5,f=1.;for(int i=0;i<4;i++){float r=rid(p*f+float(i)*7.3);h+=a*r*r;f*=2.17;a*=.5;}
        return h+.22*rid(vec2(p.x*6.,p.y*1.3+p.x*.7));}
      void main(){float x=vU.x*uF;
       // the silhouette slopes down to the ground at both sides, so the range ends like a hill, not cut by its panel
       float taper=smoothstep(0.,.2,vU.x)*smoothstep(1.,.8,vU.x);
       float top=(.34+uA*pow(ridge(x,uS),1.25))*(.25+.75*taper)-(1.-taper)*.25+(n2(vec2(x*38.,uS))-.5)*.012;
       float y=vU.y;if(y>top||vW.y<-1.6)discard;float d=top-y,rel=clamp(y/max(top,.05),0.,1.);
       vec2 P=vec2(vU.x*uAsp,y)*3.2+vec2(uS*1.7,uS);
       // a normal from the rock height field, lit by the sun (or moon) of the hour from the side it stands on
       float e=.006,h0=H(P);vec3 n=normalize(vec3(-(H(P+vec2(e,0.))-h0)/e*.13,-(H(P+vec2(0.,e))-h0)/e*.13+.2,1.));
       vec3 L=normalize(vec3(dot(uSunDir,vR)*1.4,max(uSunDir.y,.2)+.35,.55));
       float diff=max(0.,dot(n,L)),slope=1.-n.z;
       // rock, forest below the tree line, snow above the snow line (higher on the paler, lower ranges)
       vec3 rock=mix(vec3(.26,.27,.30),vec3(.45,.40,.34),n2(P*3.1))*(.82+.36*fbm(vec2(P.x*2.,P.y*9.)));
       float tree=smoothstep(.52,.3,rel+(n2(P*5.)-.5)*.25)*smoothstep(.9,.45,slope);
       vec3 col=mix(rock,vec3(.16,.24,.15)*(.75+.5*n2(P*14.)),tree*.95);
       float snow=smoothstep(.1,.03,d+(fbm(P*4.)-.5)*.08)*smoothstep(.45,.6,top)*smoothstep(.85,.4,slope)*step(.6,uT); // only the high peaks
       col=mix(col,vec3(.94,.95,.98),snow);
       col*=.38+.78*diff;col=mix(col*vec3(.8,.86,1.04),col,smoothstep(.0,.5,diff)); // blue in the shadows
       // aerial perspective: far ranges melt into the haze of the hour, and mist gathers at every foot
       float dist=length(vW-uCam);float far=smoothstep(350.,1000.,dist);
       vec3 haze=mix(uSkyLow,uSkyMid,.35);
       col=mix(col,haze,far*.38);
       col=mix(col,haze,smoothstep(.22,.0,y)*.5);
       float a=clamp(d/max(fwidth(d),1e-4),0.,1.);
       gl_FragColor=vec4(col,a);}`,
  });
}

// the valley floor: a painted field of sage and ochre, terraced rice paddies (some flooded, holding the sky), a
// river running beside the path with printed wave lines and the sky and sun mirrored in it, and the trodden path
// with its stepping stones. It fades into the paper with distance like the prints do. The sky colours come from
// the hour of the day (lib/daylight), so the water turns gold at sunset and indigo at night.
export const SKY_GLSL = /* glsl */ `
uniform vec3 uSkyTop,uSkyMid,uSkyLow;uniform float uNight;uniform vec3 uSunDir;
vec3 skyAt(float h){vec3 c=mix(uSkyLow,uSkyMid,smoothstep(-.02,.16,h));return mix(c,uSkyTop,smoothstep(.2,.7,h));}`;

export function groundMaterial(mask: THREE.Texture) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uCam: { value: new THREE.Vector3() }, uMask: { value: mask }, uT: { value: 0 }, ...DAY },
    vertexShader: /* glsl */ `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: NOISE + SKY_GLSL + /* glsl */ `uniform vec3 uCam;uniform sampler2D uMask;uniform float uT;varying vec3 vW;
      // still water: the sky seen in it (a flat mirror), the sun or moon as a broken streak, printed wave lines
      vec3 water(vec2 p,float calm){
        vec3 V=normalize(vW-uCam);vec3 R=vec3(V.x,-V.y,V.z);
        vec2 wob=vec2(fbm(p*.08+uT*.05),fbm(p*.08-uT*.04))-.5;R.xz+=wob*.12*(1.-calm*.6);R=normalize(R);
        vec3 c=skyAt(R.y)*.9;
        float g=pow(max(0.,dot(R,normalize(uSunDir))),mix(60.,220.,uNight));
        float brk=smoothstep(.35,.75,fbm(vec2(p.x*.4,p.y*1.6)+uT*.1));
        c+=mix(vec3(1.,.72,.42),vec3(.95,.93,.85),uNight)*g*brk*1.4;
        float wv=p.y*.42+sin(p.x*.09+fbm(p*.02)*6.)*1.6+fbm(p*.05)*3.+uT*.15;
        float row=fract(wv),crest=smoothstep(.62,.9,fbm(vec2(p.x*.05,floor(wv)*3.1)));
        float wl=smoothstep(.1,0.,abs(row-.5)-.02)*(1.-calm);
        c=mix(c,c*.55+vec3(.02,.04,.08),wl*.55);
        c=mix(c,vec3(.93,.9,.82)*mix(1.,.45,uNight),smoothstep(.78,.95,row)*crest*.6*(1.-calm));
        return c;}
      void main(){vec2 p=vW.xz;float d=length(p-uCam.xz);
       vec4 mk=texture2D(uMask,(p+${EXTENT.toFixed(1)})/${(EXTENT * 2).toFixed(1)});
       float n=fbm(p*.006),m=fbm(p*.03+7.),f=fbm(p*.22);
       vec3 meadow=mix(vec3(.66,.66,.43),vec3(.47,.56,.36),m);
       // terraced paddies: cells following gentle contour bands, dark earth banks, some of them flooded
       float band=p.x*.7+p.y*.3+fbm(p*.01)*60.;
       vec2 cs=vec2(22.,13.);vec2 q=vec2(p.x*.95+p.y*.3,band);vec2 cl=floor(q/cs);float h=fract(sin(dot(cl,vec2(12.9898,78.233)))*43758.5453);
       vec2 gg=abs(fract(q/cs)-.5);float bank=smoothstep(.45,.5,max(gg.x,gg.y));
       float zone=smoothstep(.44,.54,fbm(p*.0035+3.));
       vec3 paddy=mix(vec3(.48,.62,.38),vec3(.78,.69,.38),h);
       float flooded=step(.62,h)*zone;
       paddy=mix(paddy,water(p,.85)*.92+vec3(.02,.03,.0),flooded*(1.-bank)*.8);
       paddy=mix(paddy,vec3(.36,.33,.26),bank*.7);
       vec3 c=mix(meadow,paddy,zone);
       // grass: short ink flicks and a darker wash in the hollows
       c*=1.-smoothstep(.62,.9,fbm(vec2(p.x*.6,p.y*.09)))*.16*(1.-flooded);
       c=mix(c,vec3(.3,.31,.26),smoothstep(.6,.82,n)*.25);
       c+=(f-.5)*.05;
       // little ponds in the hollows
       float pond=smoothstep(.3,.27,n);float pedge=smoothstep(.315,.3,n)-pond;
       c=mix(c,water(p,.3),pond);c=mix(c,vec3(.16,.15,.14),pedge*.7);
       // the river: a damp bank of reeds and pebbles, then the water itself with an ink edge
       float wet=smoothstep(.04,.35,mk.r),riv=smoothstep(.42,.6,mk.r);
       c=mix(c,mix(vec3(.42,.43,.32),vec3(.55,.52,.42),n2(p*.9)),wet*(1.-riv)*.8);
       c=mix(c,water(p,0.),riv);
       c=mix(c,vec3(.12,.12,.13),(smoothstep(.36,.46,mk.r)-smoothstep(.46,.58,mk.r))*.75);
       // the trodden path: packed earth with flat stepping stones, each with an ink outline
       float path=smoothstep(.25,.6,mk.g);
       vec3 earth=mix(vec3(.66,.58,.44),vec3(.58,.5,.38),fbm(p*.4));
       vec2 sp=p*.5;vec2 sc=floor(sp);vec2 jit=vec2(fract(sin(dot(sc,vec2(41.3,17.9)))*9e3),fract(sin(dot(sc,vec2(23.1,61.7)))*9e3))-.5;
       float sd=length(fract(sp)-.5+jit*.25)*(1.+.25*n2(sp*3.));
       float keep=step(.5,fract(sin(dot(sc,vec2(7.7,3.1)))*4e3))*step(.6,mk.g);
       float stone=smoothstep(.3,.26,sd)*keep;float sline=smoothstep(.33,.3,sd)*keep-stone;
       earth=mix(earth,mix(vec3(.6,.59,.55),vec3(.48,.48,.46),n2(sp*5.)),stone);earth=mix(earth,vec3(.22,.21,.19),sline*.7);
       c=mix(c,earth,path*.85*(1.-riv));
       // into the paper and the haze with distance; the far haze takes the colour of the low sky
       vec3 paper=mix(vec3(.92,.87,.77),uSkyLow,.55+uNight*.45);c=mix(c,paper,smoothstep(130.,520.,d)*.9);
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
