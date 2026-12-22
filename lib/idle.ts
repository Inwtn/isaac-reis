/* Heavy canvas paintings (the countryside props, the kakejiku scrolls, the ema plaques) are queued here instead
   of being painted while the page mounts: they wait for the web fonts (some are drawn with them, so they are
   painted once, not twice), then run one job at a time in the browser's idle time, so opening never freezes.
   A job can take 50-500 ms, which is a visible hitch in a moving frame: while the reader is scrolling (and for a
   moment after) the queue waits, and only paints when the frame is still. */
import { film, getUI } from './store';

/** the renderer hooks itself in here (see Warmup in World.tsx): a freshly painted texture is sent to the GPU right
    away, inside the same still moment, instead of on the first frame that shows it (a stall in the middle of a move) */
export const gpu = { upload: (t: unknown) => { void t; } };

/* The world's geometry is computed in the browser: seconds of work in one go would freeze the page. It is cut into
   slices of a few milliseconds that run one after the other behind the loader, which waits for them. */
const slices: (() => void)[] = []; let slicing = false; const built: (() => void)[] = [];
export function build(jobs: (() => void)[], done?: () => void) {
  slices.push(...jobs); if (done) slices.push(done); if (slicing) return; slicing = true;
  const ch = new MessageChannel();
  ch.port1.onmessage = () => { const t = performance.now(); while (slices.length && performance.now() - t < 14) slices.shift()!(); if (slices.length) setTimeout(() => ch.port2.postMessage(0), 0); else { slicing = false; ch.port1.close(); built.splice(0).forEach((f) => f()); } };
  ch.port2.postMessage(0);
}
export const buildLeft = () => slices.length;
/** run once everything queued so far has been built */
export const whenBuilt = (f: () => void) => { if (slicing) built.push(f); else f(); };

type Tex = { image: unknown; needsUpdate: boolean; dispose: () => void };
type Img = { width: number; height: number };
/** put a freshly painted canvas into a texture. WebGL2 gives a texture fixed-size storage the first time it is sent to
    the GPU: if the blank placeholder (76x160) got there first, the painting (760x1600) can never be copied into it
    (INVALID_VALUE, silently) and the panel stays blank for good. So when the size changes, the old GPU texture is
    dropped and a new one of the right size is made. */
export function setImage(t: Tex, img: Img) {
  const old = t.image as Img | undefined;
  if (old && (old.width !== img.width || old.height !== img.height)) t.dispose();
  t.image = img; t.needsUpdate = true; gpu.upload(t);
}

type Job = (() => void) & { near?: () => number };
const first: Job[] = [], rest: Job[] = [];
// of the waiting jobs, the one whose thing is nearest the camera goes first (jobs without a distance keep their order)
const take = (q: Job[]) => { let b = 0; for (let i = 1; i < q.length; i++) if ((q[i].near?.() ?? Infinity) < (q[b].near?.() ?? Infinity)) b = i; return q.splice(b, 1)[0]; };
let running = false;
const STILL = 450; // ms without scrolling before a job may run

const idle = (fn: () => void) => {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 60 }); else setTimeout(fn, 16);
};

function pump() {
  if (!first.length && !rest.length) { running = false; return; }
  // the hero print animates without a pause: a 250 ms painting would make the dragon stutter, so after the click the
  // queue also waits while the print is on screen (before the click it paints freely, behind the loader)
  const wait = Math.max(film.moved + STILL - performance.now(), getUI().ready && film.veiled ? 300 : 0);
  if (wait > 0) { setTimeout(() => idle(pump), wait + 10); return; }
  const job = first.length ? take(first) : take(rest);
  try { job(); } finally { idle(pump); }
}

/** how many `soon` jobs are still waiting: the loader holds its click until the scrolls are painted */
let soonSeen = 0;
export const soonLeft = () => (soonSeen ? first.length : Infinity); // nothing queued yet: the scrolls have not mounted
/** every job still waiting (the loader holds a little longer so the heavy paintings land behind it, not on the dragon) */
export const jobsLeft = () => (soonSeen ? first.length + rest.length : Infinity);

/** run `job` later, after the fonts are in, one job per still, idle slice; `soon` jobs (seen first) go before the rest */
export function paintLater(job: () => void, soon = false, near?: () => number) {
  (job as Job).near = near;
  (soon ? first : rest).push(job); if (soon) soonSeen++;
  if (running) return;
  running = true;
  const fonts = typeof document !== 'undefined' && document.fonts ? document.fonts.ready : Promise.resolve();
  fonts.then(() => idle(pump), () => idle(pump));
}
