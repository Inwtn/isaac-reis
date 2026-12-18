/* Heavy canvas paintings (the countryside props, the kakejiku scrolls, the ema plaques) are queued here instead
   of being painted while the page mounts: they wait for the web fonts (some are drawn with them, so they are
   painted once, not twice), then run one job at a time in the browser's idle time, so opening never freezes. */
type Job = () => void;
const first: Job[] = [], rest: Job[] = [];
let running = false;

const idle = (fn: () => void) => {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  // while the film renders the browser is rarely idle, so don't wait long for it: the next job runs within ~2 frames
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout: 40 }); else setTimeout(fn, 16);
};

function pump() {
  const job = first.shift() ?? rest.shift();
  if (!job) { running = false; return; }
  try { job(); } finally { idle(pump); }
}

/** run `job` later, after the fonts are in, one job per idle slice; `soon` jobs (seen first) go before the rest */
export function paintLater(job: Job, soon = false) {
  (soon ? first : rest).push(job);
  if (running) return;
  running = true;
  const fonts = typeof document !== 'undefined' && document.fonts ? document.fonts.ready : Promise.resolve();
  fonts.then(() => idle(pump), () => idle(pump));
}
