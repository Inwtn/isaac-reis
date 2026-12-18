// @ts-nocheck -- dev-only panel; leva's option types don't model onChange+transient well
'use client';
import { Leva, useControls, folder, button } from 'leva';
import { tune } from '@/lib/tune';

/* leva panel (?tune): every change is written straight into `tune`, which the scene reads each frame. */
export default function Tuner() {
  const set = (k: keyof typeof tune) => ({ onChange: (v: never) => { (tune as Record<string, unknown>)[k] = v; }, transient: false });
  useControls({
    Camera: folder({
      camHeight: { value: tune.camHeight, min: -2, max: 12, step: 0.1, ...set('camHeight') },
      camSway: { value: tune.camSway, min: 0, max: 8, step: 0.1, ...set('camSway') },
      lookPull: { value: tune.lookPull, min: 0, max: 1, step: 0.01, ...set('lookPull') },
      lookLag: { value: tune.lookLag, min: 0.5, max: 10, step: 0.1, ...set('lookLag') },
      fovDesk: { value: tune.fovDesk, min: 25, max: 80, step: 1, ...set('fovDesk') },
      fovPhone: { value: tune.fovPhone, min: 35, max: 90, step: 1, ...set('fovPhone') },
      roll: { value: tune.roll, min: 0, max: 0.3, step: 0.005, ...set('roll') },
    }),
    Atmosphere: folder({
      fogNear: { value: tune.fogNear, min: 0, max: 600, step: 5, ...set('fogNear') },
      fogFar: { value: tune.fogFar, min: 100, max: 2000, step: 10, ...set('fogFar') },
      fogColor: { value: tune.fogColor, ...set('fogColor') },
    }),
    Print: folder({
      print: { value: tune.print, min: 0, max: 1, step: 0.01, ...set('print') },
      printLine: { value: tune.printLine, min: 0, max: 3, step: 0.05, ...set('printLine') },
      printInk: { value: tune.printInk, min: 0, max: 1, step: 0.01, ...set('printInk') },
      film: { value: tune.film, min: 0, max: 2, step: 0.05, ...set('film') },
      vignette: { value: tune.vignette, min: 0, max: 1, step: 0.01, ...set('vignette') },
      grain: { value: tune.grain, min: 0, max: 0.6, step: 0.01, ...set('grain') },
      smoke: { value: tune.smoke, min: 0.05, max: 2, step: 0.01, ...set('smoke') },
    }),
    'Copy values': button(() => { navigator.clipboard?.writeText(JSON.stringify(tune, null, 2)); }),
  });
  return <Leva collapsed={false} titleBar={{ title: 'Film tune' }} />;
}
