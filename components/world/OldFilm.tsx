'use client';
import { forwardRef, useMemo } from 'react';
import { Effect } from 'postprocessing';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { tune } from '@/lib/tune';
import { day } from '@/lib/daylight';

// An old print: warm silver tone, gate weave, flicker, dust, hairline scratches, uneven exposure at the edges.
const frag = /* glsl */ `
uniform float uTime, uAmt, uNight;
uniform vec3 uGrade;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void mainUv(inout vec2 uv){
  float fr=floor(uTime*18.);
  uv+=vec2(h(vec2(fr,1.))-.5,h(vec2(fr,2.))-.5)*.0016*uAmt;          // gate weave: the frame never sits still
}
void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
  float fr=floor(uTime*18.);
  vec3 c=inputColor.rgb;
  float l=dot(c,vec3(.299,.587,.114));
  c=mix(c,vec3(l)*vec3(1.03,1.,.94),.14);                              // faded silver print, a little warm
  // the light of the hour (lib/daylight): a multiply over the whole frame; at night the lights themselves (lantern
  // fire, the moon, fireflies) keep their brightness so they glow in the dark
  float lum=dot(c,vec3(.299,.587,.114));
  float lit=max(smoothstep(.8,.95,c.r)*smoothstep(.3,.45,c.g)*smoothstep(.25,.4,c.r-c.b),smoothstep(.95,.99,lum))*uNight;
  c=mix(c*uGrade,c,lit);
  c*=1.+(h(vec2(fr,7.))-.5)*.06*uAmt;                                   // exposure flicker
  // dust: a few dark specks per frame
  for(int i=0;i<3;i++){vec2 p=vec2(h(vec2(fr,float(i)*3.1)),h(vec2(fr,float(i)*5.7)));float r=.0015+h(vec2(fr,float(i)))*.004;
    float d=length((uv-p)*vec2(1.6,1.));c*=1.-smoothstep(r,r*.4,d)*.55*step(.45,h(vec2(fr,float(i)*9.)))*uAmt;}
  // scratches: thin vertical lines that wander and come and go
  for(int i=0;i<2;i++){float x=h(vec2(floor(uTime*1.3+float(i)*7.),float(i)))+sin(uTime*2.+float(i))*.01;
    float on=step(.55,h(vec2(floor(uTime*3.+float(i)*13.),4.)));float s=smoothstep(.0011,0.,abs(uv.x-x))*(.6+.4*n(vec2(uv.y*40.,uTime*10.)));
    c=mix(c,c*.55,s*on*uAmt);}
  // burn at the edges of the frame
  vec2 q=uv-.5;c*=1.-pow(dot(q,q)*1.6,1.6)*.6;
  outputColor=vec4(c,inputColor.a);
}`;

class OldFilmImpl extends Effect {
  constructor() {
    super('OldFilm', frag, { uniforms: new Map<string, THREE.Uniform>([['uTime', new THREE.Uniform(0)], ['uAmt', new THREE.Uniform(1)], ['uNight', new THREE.Uniform(0)], ['uGrade', new THREE.Uniform(new THREE.Color(1, 1, 1))]]) });
  }
}
export const OldFilm = forwardRef<OldFilmImpl, { amount?: number }>(function OldFilm({ amount = 1 }, ref) {
  const effect = useMemo(() => new OldFilmImpl(), []);
  useFrame(({ clock }) => { effect.uniforms.get('uTime')!.value = clock.elapsedTime; effect.uniforms.get('uAmt')!.value = amount * tune.film;
    (effect.uniforms.get('uGrade')!.value as THREE.Color).copy(day.grade); effect.uniforms.get('uNight')!.value = day.night; });
  return <primitive ref={ref} object={effect} dispose={null} />;
});
