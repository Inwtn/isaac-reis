'use client';
import { forwardRef, useMemo } from 'react';
import { Effect, EffectAttribute } from 'postprocessing';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { tune } from '@/lib/tune';

// The whole world in the hero print's language: aged cream paper, one indigo laid in graded washes (pale in the
// distance, deep in the shadows, like ink wash fading into mist), vermilion as the only warm colour, and a fine
// black keyblock line. The paper is old: stained, worn where the ink did not take, with a faint horizontal grain.
const frag = /* glsl */ `
uniform float uAmt, uLine, uInk;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n(p)*.55+n(p*2.03+5.)*.3+n(p*4.1+9.)*.15;}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
float L(vec2 uv){return lum(texture2D(inputBuffer,uv).rgb);}

const vec3 PAPER=vec3(.93,.87,.73), TAN=vec3(.82,.73,.56), INK=vec3(.07,.08,.11),
           VERM=vec3(.79,.33,.21), DEEPRED=vec3(.55,.17,.11);
// the indigo ramp of the print: paper -> pale blue-grey -> indigo -> deep indigo -> night navy
vec3 indigo(float t){
  vec3 a=vec3(.93,.87,.73), b=vec3(.67,.71,.72), c=vec3(.36,.46,.58), d=vec3(.15,.23,.37), e=vec3(.07,.10,.17);
  return t>.75?mix(b,a,(t-.75)/.25):t>.5?mix(c,b,(t-.5)/.25):t>.25?mix(d,c,(t-.25)/.25):mix(e,d,t/.25);
}

void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
  vec3 src=inputColor.rgb; float l=lum(src);
  vec2 px=uv*resolution;
  float sat=max(src.r,max(src.g,src.b))-min(src.r,min(src.g,src.b));

  // ---- indigo washes: graded, gently banded like the print's blocks, blooming unevenly like wet ink
  float t=pow(smoothstep(.08,.93,l),1.6);
  t+=(fbm(px*.005)-.5)*.10;
  float f=clamp(t,0.,1.)*5.;
  float band=(floor(f)+smoothstep(.25,.75,fract(f)))/5.;
  t=mix(t,band,.45);
  vec3 c=indigo(clamp(t,0.,1.));
  // warm mid tones (wood, sand, the dragon's belly in the print) print as tan, not blue
  float warm=smoothstep(.03,.12,src.r-src.b)*smoothstep(.3,.55,l)*(1.-smoothstep(.85,.95,l));
  c=mix(c,mix(TAN*.75,TAN,smoothstep(.35,.7,l)),warm*.85);
  // pale, colourless areas (sky, mist) are the bare paper
  c=mix(c,PAPER,smoothstep(.86,.95,l)*(1.-smoothstep(.08,.18,sat)));

  // ---- vermilion: the sun, the gates, petals, maples
  float red=smoothstep(.05,.15,src.r-max(src.g,src.b))*smoothstep(.15,.32,src.r);
  vec3 rc=mix(DEEPRED,VERM,smoothstep(.15,.45,l));
  c=mix(c,rc,red);

  // ---- keyblock line: fine, crisp, a little irregular like a cut line
  vec2 wob=(vec2(n(px*.06),n(px*.06+7.))-.5)*1.2;
  vec2 tx=texelSize*(1.+uLine*.5), q=uv+wob*texelSize;
  float tl=L(q+tx*vec2(-1,1)),tc=L(q+tx*vec2(0,1)),tr=L(q+tx*vec2(1,1)),
        ml=L(q+tx*vec2(-1,0)),mr=L(q+tx*vec2(1,0)),
        bl=L(q+tx*vec2(-1,-1)),bc=L(q+tx*vec2(0,-1)),br=L(q+tx*vec2(1,-1));
  float edge=length(vec2((tr+2.*mr+br)-(tl+2.*ml+bl),(tl+2.*tc+tr)-(bl+2.*bc+br)));
  float line=smoothstep(.09,.20,edge)*(.8+.2*n(px*.4));
  line*=1.-smoothstep(.94,.99,l);
  c=mix(c,INK,line*uInk);

  // ---- old paper: stains, fibres, horizontal grain, worn ink showing the paper beneath
  float stain=fbm(px*.0025+11.);
  c*=1.-smoothstep(.45,.85,stain)*.10;                               // tea-coloured blotches
  c=mix(c,c*vec3(1.,.95,.84),smoothstep(.3,.8,fbm(px*.004+3.))*.35); // yellowed areas
  float fib=n(px*vec2(.9,.12))*.6+n(px*vec2(.12,.9))*.4;
  float grain=n(vec2(px.x*.01,px.y*.9));                              // the print's horizontal grain
  c*=1.-(fib-.5)*.06-(grain-.5)*.07;
  float worn=smoothstep(.72,.95,n(px*vec2(.35,.9)+4.))*smoothstep(.4,.8,fbm(px*.01))*(1.-lum(c))*.30;    // ink rubbed off the darks
  c=mix(c,PAPER,worn);
  float speck=step(.993,h(floor(px)))*.5;                             // paper specks
  c=mix(c,PAPER,speck*(1.-lum(c)));
  // darkened, worn edges of the sheet
  vec2 e=abs(uv-.5)*2.; c*=1.-smoothstep(.75,1.,max(e.x,e.y))*.10*(.6+.4*fbm(px*.01));

  outputColor=vec4(mix(src,c,uAmt),inputColor.a);}`;

class WoodblockImpl extends Effect {
  constructor() {
    super('Woodblock', frag, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map<string, THREE.Uniform>([['uAmt', new THREE.Uniform(1)], ['uLine', new THREE.Uniform(1)], ['uInk', new THREE.Uniform(0.85)]]) });
  }
}
export const Woodblock = forwardRef<WoodblockImpl>(function Woodblock(_, ref) {
  const effect = useMemo(() => new WoodblockImpl(), []);  useFrame(() => { effect.uniforms.get('uAmt')!.value = tune.print; effect.uniforms.get('uLine')!.value = tune.printLine; effect.uniforms.get('uInk')!.value = tune.printInk; });
  return <primitive ref={ref} object={effect} dispose={null} />;
});
