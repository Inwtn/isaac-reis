'use client';
import { forwardRef, useMemo } from 'react';
import { Effect, EffectAttribute } from 'postprocessing';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { tune } from '@/lib/tune';
import { DAY } from '@/lib/daylight';

/* The keyblock: one ink line round everything, found in the depth of the finished frame instead of drawn as a second
   copy of every model. 1/z is linear in screen space over any flat surface, so its second difference is zero on the
   ground and on walls and jumps only where one thing ends and another begins. Far lines thin out into indigo. */
const frag = /* glsl */ `
uniform float uW,uInk;uniform vec3 uFar;
float kh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float kn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(kh(i),kh(i+vec2(1,0)),f.x),mix(kh(i+vec2(0,1)),kh(i+vec2(1,1)),f.x),f.y);}
float iz(vec2 uv){return -1./getViewZ(readDepth(uv));}
void mainImage(const in vec4 inputColor,const in vec2 uv,const in float depth,out vec4 outputColor){
  float c=-1./getViewZ(depth);vec2 px=uv*resolution;
  vec2 w=texelSize*uW*(.75+.6*kn(px*.035));
  float l=iz(uv-vec2(w.x,0.)),r=iz(uv+vec2(w.x,0.)),t=iz(uv+vec2(0.,w.y)),b=iz(uv-vec2(0.,w.y));
  float m=max(c,max(max(l,r),max(t,b)));                       // the nearest thing in reach
  float e=max(abs(l+r-2.*c),abs(t+b-2.*c))/m;
  float z=1./m,far=smoothstep(50.,420.,z);
  float k=smoothstep(.07,.20,e)*(.82+.18*kn(px*.5))*mix(1.,.42,far)*mix(.45,1.,smoothstep(5.,17.,z))*(1.-smoothstep(900.,1300.,z));
  vec3 ink=mix(vec3(.012,.011,.014),uFar*.22,far);
  outputColor=vec4(mix(inputColor.rgb,ink,k*uInk),inputColor.a);}`;
class KeyLineImpl extends Effect {
  constructor() { super('KeyLine', frag, { attributes: EffectAttribute.DEPTH, uniforms: new Map<string, THREE.Uniform>([['uW', new THREE.Uniform(1)], ['uInk', new THREE.Uniform(0.85)], ['uFar', new THREE.Uniform(DAY.uSkyTop.value)]]) }); }
}
export const KeyLine = forwardRef<KeyLineImpl>(function KeyLine(_, ref) {
  const effect = useMemo(() => new KeyLineImpl(), []);
  useFrame(({ gl }) => { effect.uniforms.get('uW')!.value = tune.printLine * gl.getPixelRatio(); effect.uniforms.get('uInk')!.value = tune.printInk; });
  return <primitive ref={ref} object={effect} dispose={null} />;
});
