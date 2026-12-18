/* Live-tunable values of the film. Defaults are the shipped look.
   - ?tune   opens a leva panel to change them while watching (and copy the result)
   - ?studio opens the Theatre.js studio: keyframe camera offsets along the film (timeline = the scroll)
   - ?perf   shows r3f-perf
   The panels are dev tools: they are only loaded when their query flag is in the URL. */
export const tune = {
  // camera
  camHeight: 1.2, camSway: 2.2, lookPull: 0.62, lookLag: 3.2, fovDesk: 44, fovPhone: 62, roll: 0.06,
  // keyframed per position by Theatre (0 = no change)
  offX: 0, offY: 0, offZ: 0, fovAdd: 0, dutch: 0,
  // atmosphere
  fogNear: 110, fogFar: 600, fogColor: '#eadcc3',
  // print / post
  film: 1, vignette: 0.5, grain: 0.2,
  // woodblock print over the whole world (components/world/Woodblock.tsx): strength, keyblock line width, line darkness
  print: 1, printLine: 1, printInk: 0.85,
  // ink smoke left by the cursor (lower = lingers longer)
  smoke: 0.44,
};
export type Tune = typeof tune;
/** set by the Theatre bridge: called every frame with the camera's position on the loop (0..1) */
export const timeline: { onU: ((u: number) => void) | null } = { onU: null };
export const flag = (name: string) => typeof location !== 'undefined' && new URLSearchParams(location.search).has(name);
