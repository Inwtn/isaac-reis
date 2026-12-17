import { getProject, types } from '@theatre/core';
import { tune, timeline } from '@/lib/tune';
import state from '@/lib/theatre-state.json';

/* Theatre.js bridge. One sheet, "Camera", whose sequence IS the film: position 0..10 on the timeline
   maps to one lap of the camera (u 0..1), so a keyframe at 3.2 s acts around 32% of the loop.
   Export the state from the studio (Project > Export) into lib/theatre-state.json to ship it. */
export const LEN = 10;
export function startTheatre() {
  const has = Object.keys(state as object).length > 0;
  const project = getProject('Isaac Film', has ? { state: state as never } : undefined);
  const sheet = project.sheet('Camera');
  const obj = sheet.object('Offsets', {
    offX: types.number(0, { range: [-30, 30], nudgeMultiplier: 0.1 }),
    offY: types.number(0, { range: [-10, 30], nudgeMultiplier: 0.1 }),
    offZ: types.number(0, { range: [-30, 30], nudgeMultiplier: 0.1 }),
    fovAdd: types.number(0, { range: [-20, 30], nudgeMultiplier: 0.1 }),
    dutch: types.number(0, { range: [-0.35, 0.35], nudgeMultiplier: 0.005 }),
  });
  obj.onValuesChange((v) => Object.assign(tune, v));
  timeline.onU = (u) => { sheet.sequence.position = (((u % 1) + 1) % 1) * LEN; };
  return project;
}
export const hasShippedKeyframes = () => Object.keys(state as object).length > 0;
