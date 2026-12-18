/* Heavy canvas paintings (the countryside props, the kakejiku scrolls, the ema plaques) are queued here instead
   of being painted while the page mounts: they wait for the web fonts (some are drawn with them, so they are
   painted once, not twice), then run one job at a time in the browser's idle time, so opening never freezes.
   A job can take 50-500 ms, which is a visible hitch in a moving frame: while the reader is scrolling (and for a
   moment after) the queue waits, and only paints when the frame is still. */
import { film } from './store';

/** the renderer hooks itself in here (see Warmup in World.tsx): a freshly painted texture is sent to the GPU right
    away, inside the same still moment, instead of on the first frame that shows it (a stall in the middle of a move) */
export const gpu = { upload: (t: unknown) => { void t; } };

type Job = () => void;
const first: Job[] = [], rest: Job[] = [];
let running = false;
const STILL = 450; // ms without scrolling before a job may run

const idle = (fn: () => void) => {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 60 }); else setTimeout(fn, 16);
};

function pump() {
  if (!first.length && !rest.length) { running = false; return; }
  const wait = film.moved + STILL - performance.now();
  if (wait > 0) { setTimeout(() => idle(pump), wait + 10); return; }
  const job = (first.shift() ?? rest.shift())!;
  try { job(); } finally { idle(pump); }
}

/** how many `soon` jobs are still waiting: the loader holds its click until the scrolls are painted */
let soonSeen = 0;
export const soonLeft = () => (soonSeen ? first.length : Infinity); // nothing queued yet: the scrolls have not mounted

/** run `job` later, after the fonts are in, one job per still, idle slice; `soon` jobs (seen first) go before the rest */
export function paintLater(job: Job, soon = false) {
  (soon ? first : rest).push(job); if (soon) soonSeen++;
  if (running) return;
  running = true;
  const fonts = typeof document !== 'undefined' && document.fonts ? document.fonts.ready : Promise.resolve();
  fonts.then(() => idle(pump), () => idle(pump));
}
