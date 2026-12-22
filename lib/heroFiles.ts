/* The files of the hero print. VERSION is written by scripts/dragon/web.cjs from their contents: it goes in the address,
   so they are cached for good (next.config.mjs) and a new drawing never meets an old model. */
export const VERSION = '249554929d';
/** print, plate, map, aux, dragon skin, dragon model */
export const FILES = ['print.webp', 'plate.webp', 'map.webp', 'aux-map.webp', 'dragon.webp', 'dragon.bin'];
/** phones get the two big drawings at half the size (a quarter of the memory) */
export const PHONE = { 'print.webp': 'print-phone.webp', 'dragon.webp': 'dragon-phone.webp' } as Record<string, string>;

/* Runs in the page's <head>: the downloads start with the page instead of waiting for the scripts to arrive and run. */
export const EARLY = `(function(){var p=Math.min(screen.width,screen.height)<600,s=${JSON.stringify(PHONE)},h=window.__hero={};${JSON.stringify(FILES)}.forEach(function(f){var u='hero/'+(p&&s[f]||f)+'?v=${VERSION}';h[f]=fetch(u,{priority:'low'}).then(function(r){if(!r.ok)throw Error(u);return r});h[f].catch(function(){})})})()`;
type Early = { __hero?: Record<string, Promise<Response> | undefined> };
/** one of FILES: the download the page already started, or a new one */
export async function heroFile(f: string, base = 'hero/'): Promise<Response> {
  const w = globalThis as Early, early = w.__hero?.[f]; if (early) { w.__hero![f] = undefined; try { return await early; } catch { /* again, below */ } }
  const phone = Math.min(screen.width, screen.height) < 600, r = await fetch(`${base}${(phone && PHONE[f]) || f}?v=${VERSION}`); if (!r.ok) throw new Error(f); return r;
}
