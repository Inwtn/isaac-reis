// @ts-nocheck
/* Trees painted, not modelled: the trunk and limbs are laid down by the bristle brush (lib/brush.ts),
   then the sakura gets blossoms as watercolour dabs, and the bonsai gets cloud pads of green made of
   short side-brush strokes over a soft wash. The result is a canvas used as a painted panel in the scene. */
import { Painter, type Stroke } from './brush';

const rng = (seed: number) => { let s = seed >>> 0 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

export function limbs(kind: 'sakura' | 'bonsai', W: number, H: number, r: () => number) {
  const strokes: Stroke[] = []; const tips: [number, number, number][] = [];
  const grow = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
    const pts: [number, number][] = [[x, y]], ws: number[] = [w]; let a = ang, px = x, py = y; const n = 14;
    for (let i = 1; i <= n; i++) { a += (r() - 0.5) * (kind === 'bonsai' ? 0.5 : 0.28); px += Math.cos(a) * len / n; py += Math.sin(a) * len / n; pts.push([px, py]); ws.push(w * (1 - (i / n) * 0.55)); }
    strokes.push({ pts, w: ws });
    if (depth === 0) { tips.push([px, py, w]); return; }
    const kids = kind === 'sakura' ? 2 + (r() < 0.45 ? 1 : 0) : 2;
    for (let k = 0; k < kids; k++) { const spread = kind === 'sakura' ? 0.62 : 1.0; const na = a + (k - (kids - 1) / 2) * spread + (r() - 0.5) * 0.4;
      grow(px, py, kind === 'bonsai' ? na * 0.6 + (na > -Math.PI / 2 ? 0.25 : -0.25) : na, len * (0.66 + r() * 0.12), w * 0.6, depth - 1); }
  };
  if (kind === 'sakura') grow(W * 0.5, H * 0.98, -Math.PI / 2 + (r() - 0.5) * 0.2, H * 0.25, W * 0.055, 4);
  else { // the bonsai trunk leans out and turns back, low and twisted
    grow(W * 0.56, H * 0.95, -Math.PI / 2 - 0.32, H * 0.22, W * 0.065, 3); }
  // fit the whole tree (with room for blossoms or pads) inside the panel
  const xs = strokes.flatMap((st) => st.pts.map((q) => q[0])), ys = strokes.flatMap((st) => st.pts.map((q) => q[1]));
  const m = 95, minX = Math.min(...xs) - m, maxX = Math.max(...xs) + m, minY = Math.min(...ys) - m * 0.9, maxY = Math.max(...ys);
  const k = Math.min(1, (W * 0.98) / (maxX - minX), (H * 0.97) / (maxY - minY)); const ox = W / 2 - ((minX + maxX) / 2) * k, oy = H * 0.98 - maxY * k;
  strokes.forEach((st) => { st.pts = st.pts.map(([px, py]) => [px * k + ox, py * k + oy]); st.w = st.w.map((v) => v * Math.max(0.7, k)); });
  tips.forEach((t) => { t[0] = t[0] * k + ox; t[1] = t[1] * k + oy; });
  return { strokes, tips };
}

export function paintTree(kind: 'sakura' | 'bonsai', seed: number) {
  const W = 640, H = 760; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); const r = rng(seed);
  const { strokes, tips } = limbs(kind, W, H, r);
  // ground wash under the tree
  x.save(); x.translate(W * 0.5, H * 0.97); x.scale(1, 0.18); const gg = x.createRadialGradient(0, 0, 4, 0, 0, W * 0.32); gg.addColorStop(0, 'rgba(60,55,45,.22)'); gg.addColorStop(1, 'rgba(60,55,45,0)'); x.fillStyle = gg; x.beginPath(); x.arc(0, 0, W * 0.32, 0, 7); x.fill(); x.restore();
  if (kind === 'bonsai') { // foliage pads behind the limbs first: soft wash, then needle strokes
    tips.forEach(([tx, ty], k) => { const pw = 70 + r() * 50, ph = 26 + r() * 14;
      x.fillStyle = `rgba(${60 + k * 3},${110 + r() * 20},${90},0.28)`; x.beginPath(); x.ellipse(tx, ty - 6, pw, ph, (r() - 0.5) * 0.2, 0, 7); x.fill();
      for (let n = 0; n < 160; n++) { const a = r() * Math.PI * 2, rr = Math.sqrt(r()); const nx = tx + Math.cos(a) * pw * rr, ny = ty - 6 + Math.sin(a) * ph * rr;
        x.strokeStyle = `rgba(${25 + r() * 30},${70 + r() * 50},${55 + r() * 20},${0.35 + r() * 0.4})`; x.lineWidth = 1.5 + r() * 1.8; x.beginPath(); x.moveTo(nx, ny); x.lineTo(nx + (r() - 0.3) * 10, ny - 5 - r() * 7); x.stroke(); } }); }
  // trunk and limbs, painted by the bristle brush
  const p = new Painter(c, strokes, seed); p.render(1);
  if (kind === 'sakura') { // blossoms: pale pink washes, then deeper dabs and a few petals
    tips.forEach(([tx, ty]) => { for (let n = 0; n < 5; n++) { const bx = tx + (r() - 0.5) * 90, by = ty + (r() - 0.6) * 70, R = 30 + r() * 40;
      const g = x.createRadialGradient(bx, by, 2, bx, by, R); g.addColorStop(0, 'rgba(242,176,192,.55)'); g.addColorStop(1, 'rgba(242,176,192,0)'); x.fillStyle = g; x.beginPath(); x.arc(bx, by, R, 0, 7); x.fill(); }
      for (let n = 0; n < 70; n++) { const a = r() * 7, rr = r() * 70; const bx = tx + Math.cos(a) * rr, by = ty + Math.sin(a) * rr * 0.8 - 10;
        x.fillStyle = r() < 0.18 ? 'rgba(255,245,247,.95)' : `rgba(${220 + r() * 25},${120 + r() * 50},${145 + r() * 40},${0.55 + r() * 0.4})`; x.beginPath(); x.arc(bx, by, 3 + r() * 5, 0, 7); x.fill();
        if (r() < 0.25) { x.fillStyle = 'rgba(160,40,70,.7)'; x.beginPath(); x.arc(bx, by, 1.2, 0, 7); x.fill(); } } });
    for (let n = 0; n < 24; n++) { x.fillStyle = 'rgba(236,150,170,.7)'; x.beginPath(); x.ellipse(r() * W, H * 0.6 + r() * H * 0.4, 3, 1.8, r() * 3, 0, 7); x.fill(); }
  } else { // a second pass of pads over the limbs, so the foliage sits in front of some branches
    tips.forEach(([tx, ty]) => { for (let n = 0; n < 70; n++) { const a = r() * Math.PI * 2, rr = Math.sqrt(r()); const nx = tx + Math.cos(a) * 60 * rr, ny = ty - 10 + Math.sin(a) * 20 * rr;
      x.strokeStyle = `rgba(${40 + r() * 30},${100 + r() * 50},${70 + r() * 20},${0.45 + r() * 0.4})`; x.lineWidth = 1.6 + r() * 1.6; x.beginPath(); x.moveTo(nx, ny); x.lineTo(nx + (r() - 0.3) * 9, ny - 6 - r() * 6); x.stroke(); } }); }
  return c;
}
