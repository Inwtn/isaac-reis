// @ts-nocheck
/* The countryside, painted rather than modelled: every prop is a canvas painted once (ink line, colour
   wash, a little paper bleed) and stood up in the scene as a panel that turns to face the camera.
   Same language as lib/paintedTrees.ts. Each painter returns { c: canvas, a: width / height }. */
import { Painter } from './brush';
import { limbs } from './paintedTrees';

const rng = (seed: number) => { let s = seed >>> 0 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const canvas = (W: number, H: number) => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')] as const; };
const INK = 'rgba(28,24,22,', VERM = '#b8382b', VERM2 = '#8f2a22';

function groundWash(x, W, H, k = 0.36, a = 0.2) {
  x.save(); x.translate(W * 0.5, H * 0.975); x.scale(1, 0.16); const g = x.createRadialGradient(0, 0, 4, 0, 0, W * k);
  g.addColorStop(0, `rgba(60,55,45,${a})`); g.addColorStop(1, 'rgba(60,55,45,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, W * k, 0, 7); x.fill(); x.restore();
}
// a mist band that eats the bottom of distant buildings, as in the prints
function mistFoot(x, W, H, from = 0.78) {
  x.save(); x.globalCompositeOperation = 'destination-out'; const g = x.createLinearGradient(0, H * from, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.85)'); x.fillStyle = g; x.fillRect(0, H * from, W, H); x.restore();
}
// a curved temple roof: eaves that sweep up at the tips
function roof(x, cx, y, half, h, r, ink = 0.92) {
  const lift = h * (0.7 + r() * 0.2);
  x.beginPath(); x.moveTo(cx - half, y - lift);
  x.quadraticCurveTo(cx - half * 0.62, y - h * 0.1, cx - half * 0.4, y - h * 0.55); x.lineTo(cx - half * 0.3, y - h);
  x.lineTo(cx + half * 0.3, y - h); x.lineTo(cx + half * 0.4, y - h * 0.55);
  x.quadraticCurveTo(cx + half * 0.62, y - h * 0.1, cx + half, y - lift); x.quadraticCurveTo(cx, y + h * 0.28, cx - half, y - lift); x.closePath();
  const g = x.createLinearGradient(0, y - h, 0, y + h * 0.2); g.addColorStop(0, `${INK}${ink})`); g.addColorStop(1, `rgba(52,48,50,${ink})`);
  x.fillStyle = g; x.fill();
  x.strokeStyle = 'rgba(210,200,185,.25)'; x.lineWidth = 1; for (let k = 1; k < 6; k++) { x.beginPath(); x.moveTo(cx - half * (0.2 + k * 0.13), y - h * 0.05 - k * 1.5); x.quadraticCurveTo(cx, y + h * 0.1, cx + half * (0.2 + k * 0.13), y - h * 0.05 - k * 1.5); x.stroke(); }
}

export function paintPagoda(seed: number) {
  const W = 420, H = 1000, [c, x] = canvas(W, H), r = rng(seed), cx = W / 2;
  const tiers = 5; let y = H * 0.93, bw = W * 0.34;
  x.fillStyle = '#9a948a'; x.fillRect(cx - bw * 1.25, y, bw * 2.5, H * 0.04); // stone base
  for (let i = 0; i < tiers; i++) {
    const bh = 70 - i * 6; x.fillStyle = VERM; x.fillRect(cx - bw, y - bh, bw * 2, bh);
    x.fillStyle = 'rgba(240,230,210,.85)'; x.fillRect(cx - bw * 0.62, y - bh * 0.78, bw * 1.24, bh * 0.38);
    x.strokeStyle = VERM2; x.lineWidth = 3; for (let k = -2; k <= 2; k++) { x.beginPath(); x.moveTo(cx + k * bw * 0.45, y); x.lineTo(cx + k * bw * 0.45, y - bh); x.stroke(); }
    x.fillStyle = 'rgba(20,18,16,.75)'; x.fillRect(cx - bw * 1.08, y - bh - 4, bw * 2.16, 8); // railing / balcony
    y -= bh; roof(x, cx, y, bw * 1.95, 44 - i * 3, r); y -= 30 - i * 2; bw *= 0.84;
  }
  // sorin: the spire with its nine rings
  x.strokeStyle = `${INK}.95)`; x.lineWidth = 6; x.beginPath(); x.moveTo(cx, y + 20); x.lineTo(cx, y - 170); x.stroke();
  for (let k = 0; k < 9; k++) { x.lineWidth = 3; x.beginPath(); x.moveTo(cx - 13 + k * 0.6, y - 20 - k * 14); x.lineTo(cx + 13 - k * 0.6, y - 20 - k * 14); x.stroke(); }
  x.fillStyle = '#c9a45a'; x.beginPath(); x.arc(cx, y - 178, 8, 0, 7); x.fill();
  mistFoot(x, W, H, 0.8); return { c, a: W / H };
}

export function paintHall(seed: number) {
  const W = 760, H = 460, [c, x] = canvas(W, H), r = rng(seed), cx = W / 2;
  groundWash(x, W, H, 0.5, 0.18);
  x.fillStyle = '#8f8a80'; x.fillRect(W * 0.16, H * 0.86, W * 0.68, H * 0.06); // stone plinth
  x.fillStyle = 'rgba(244,236,220,.96)'; x.fillRect(W * 0.2, H * 0.5, W * 0.6, H * 0.36);
  x.fillStyle = VERM; for (let k = 0; k <= 6; k++) x.fillRect(W * 0.2 + k * W * 0.1 - 6, H * 0.5, 12, H * 0.36);
  x.fillStyle = VERM2; x.fillRect(W * 0.2, H * 0.5, W * 0.6, 10); x.fillRect(W * 0.2, H * 0.72, W * 0.6, 6);
  x.fillStyle = 'rgba(30,26,22,.55)'; x.fillRect(W * 0.44, H * 0.62, W * 0.12, H * 0.24); // the open door
  roof(x, cx, H * 0.52, W * 0.46, H * 0.3, r);
  x.fillStyle = `${INK}.95)`; x.fillRect(cx - W * 0.16, H * 0.52 - H * 0.3 - 6, W * 0.32, 9); // ridge
  return { c, a: W / H };
}

export function paintBamboo(seed: number) {
  const W = 460, H = 1000, [c, x] = canvas(W, H), r = rng(seed);
  groundWash(x, W, H, 0.4, 0.16);
  const culms = 5 + Math.floor(r() * 4);
  for (let i = 0; i < culms; i++) {
    const bx = W * (0.2 + r() * 0.6), lean = (r() - 0.5) * 0.18, w = 9 + r() * 7, top = H * (0.02 + r() * 0.18);
    const tone = 70 + r() * 40; x.strokeStyle = `rgba(${tone * 0.6},${tone},${tone * 0.65},${0.75 + r() * 0.2})`; x.lineCap = 'butt';
    let yy = H * 0.97; const seg = 70 + r() * 30;
    while (yy > top) { const y2 = Math.max(top, yy - seg); const x1 = bx + (H - yy) * lean, x2 = bx + (H - y2) * lean;
      x.lineWidth = w; x.beginPath(); x.moveTo(x1, yy - 3); x.lineTo(x2, y2 + 3); x.stroke();
      x.strokeStyle = `${INK}.8)`; x.lineWidth = 2.2; x.beginPath(); x.moveTo(x2 - w * 0.7, y2 + 1); x.quadraticCurveTo(x2, y2 - 3, x2 + w * 0.7, y2 + 1); x.stroke();
      x.strokeStyle = `rgba(${tone * 0.6},${tone},${tone * 0.65},${0.75 + r() * 0.2})`; yy = y2; }
  }
  // leaves: tapered side-brush strokes in clusters, hanging down
  for (let n = 0; n < 34; n++) { const lx = W * (0.08 + r() * 0.84), ly = H * (0.04 + r() * 0.6), k = 3 + Math.floor(r() * 4), dark = r() < 0.5;
    for (let j = 0; j < k; j++) { const a = Math.PI * (0.25 + r() * 0.5) + (r() < 0.5 ? 0 : Math.PI * 0.35) - 0.2, L = 40 + r() * 40;
      x.fillStyle = dark ? `rgba(24,40,28,${0.75 + r() * 0.2})` : `rgba(60,92,60,${0.6 + r() * 0.3})`;
      x.save(); x.translate(lx, ly); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(L * 0.4, -L * 0.12, L, 0); x.quadraticCurveTo(L * 0.4, L * 0.12, 0, 0); x.fill(); x.restore(); } }
  return { c, a: W / H };
}

export function paintSusuki(seed: number) {
  const W = 520, H = 420, [c, x] = canvas(W, H), r = rng(seed);
  for (let n = 0; n < 70; n++) { const bx = W * (0.3 + r() * 0.4), L = H * (0.45 + r() * 0.5), bend = (r() - 0.5) * W * 0.7, plume = r() < 0.35;
    const ex = bx + bend, ey = H * 0.98 - L;
    x.strokeStyle = plume ? `rgba(150,128,82,${0.6 + r() * 0.3})` : `rgba(${80 + r() * 50},${100 + r() * 40},${60 + r() * 20},${0.5 + r() * 0.4})`;
    x.lineWidth = 1.2 + r() * 2; x.beginPath(); x.moveTo(bx, H * 0.98); x.quadraticCurveTo(bx + bend * 0.1, ey + L * 0.3, ex, ey); x.stroke();
    if (plume) for (let j = 0; j < 14; j++) { const t = j / 14; const px = ex - bend * 0.12 * t, py = ey + L * 0.18 * t;
      x.strokeStyle = `rgba(226,206,160,${0.5 + r() * 0.4})`; x.lineWidth = 1.4; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (bend > 0 ? 1 : -1) * (8 + r() * 10), py + 6 + r() * 8); x.stroke(); } }
  return { c, a: W / H };
}

export function paintCrane(seed: number) {
  const W = 420, H = 240, [c, x] = canvas(W, H), r = rng(seed);
  const cy = H * 0.52;
  // wings, spread, with the black primaries at the tips
  for (const s of [-1, 1]) { x.save(); x.translate(W * 0.5, cy); x.scale(1, s);
    x.fillStyle = 'rgba(250,246,238,.98)'; x.beginPath(); x.moveTo(-30, 0); x.quadraticCurveTo(-10, -70, 40, -100); x.quadraticCurveTo(60, -60, 40, 0); x.closePath(); x.fill();
    x.strokeStyle = `${INK}.7)`; x.lineWidth = 2; x.stroke();
    x.fillStyle = `${INK}.92)`; x.beginPath(); x.moveTo(20, -78); x.quadraticCurveTo(38, -112, 62, -110); x.quadraticCurveTo(54, -84, 42, -60); x.closePath(); x.fill(); x.restore(); }
  // body, long neck forward, legs trailing behind
  x.fillStyle = 'rgba(252,248,240,1)'; x.beginPath(); x.ellipse(W * 0.5, cy, 70, 20, 0, 0, 7); x.fill(); x.strokeStyle = `${INK}.75)`; x.lineWidth = 2; x.stroke();
  x.strokeStyle = `${INK}.92)`; x.lineWidth = 7; x.beginPath(); x.moveTo(W * 0.5 + 60, cy - 4); x.quadraticCurveTo(W * 0.5 + 110, cy - 10, W * 0.5 + 150, cy - 8); x.stroke();
  x.fillStyle = '#c0332a'; x.beginPath(); x.arc(W * 0.5 + 150, cy - 12, 5, 0, 7); x.fill();
  x.strokeStyle = '#6d6255'; x.lineWidth = 3; x.beginPath(); x.moveTo(W * 0.5 + 152, cy - 7); x.lineTo(W * 0.5 + 180, cy - 2); x.stroke();
  x.strokeStyle = `${INK}.85)`; x.lineWidth = 2.5; x.beginPath(); x.moveTo(W * 0.5 - 60, cy + 4); x.lineTo(W * 0.5 - 150, cy + 10); x.moveTo(W * 0.5 - 60, cy + 8); x.lineTo(W * 0.5 - 148, cy + 16); x.stroke();
  x.fillStyle = `${INK}.9)`; x.beginPath(); x.moveTo(W * 0.5 - 62, cy - 6); x.quadraticCurveTo(W * 0.5 - 92, cy, W * 0.5 - 66, cy + 12); x.fill(); // black tail plumes
  void r; return { c, a: W / H };
}

/* flowering and autumn trees with the bristle brush: plum (red blossoms) and maple (red-orange crowns) */
export function paintBloom(kind: 'plum' | 'maple', seed: number) {
  const W = 640, H = 760, [c, x] = canvas(W, H), r = rng(seed);
  const { strokes, tips } = limbs('sakura', W, H, r);
  groundWash(x, W, H);
  if (kind === 'maple') tips.forEach(([tx, ty]) => { for (let n = 0; n < 4; n++) { const bx = tx + (r() - 0.5) * 80, by = ty + (r() - 0.6) * 60, R = 26 + r() * 26;
    const g = x.createRadialGradient(bx, by, 2, bx, by, R); g.addColorStop(0, 'rgba(196,70,40,.32)'); g.addColorStop(1, 'rgba(196,70,40,0)'); x.fillStyle = g; x.beginPath(); x.arc(bx, by, R, 0, 7); x.fill(); } });
  new Painter(c, strokes, seed).render(1);
  tips.forEach(([tx, ty]) => {
    const N = kind === 'plum' ? 26 : 90;
    for (let n = 0; n < N; n++) { const a = r() * 7, rr = r() * (kind === 'plum' ? 60 : 80); const bx = tx + Math.cos(a) * rr, by = ty + Math.sin(a) * rr * 0.8 - 8;
      if (kind === 'plum') { const R = 5 + r() * 7; x.fillStyle = `rgba(${190 + r() * 30},${30 + r() * 30},${35 + r() * 20},${0.75 + r() * 0.2})`;
        for (let p = 0; p < 5; p++) { const pa = (p / 5) * 6.283 + r(); x.beginPath(); x.arc(bx + Math.cos(pa) * R * 0.55, by + Math.sin(pa) * R * 0.55, R * 0.55, 0, 7); x.fill(); }
        x.fillStyle = 'rgba(250,225,150,.9)'; x.beginPath(); x.arc(bx, by, 1.6, 0, 7); x.fill(); }
      else { x.fillStyle = `rgba(${170 + r() * 50},${40 + r() * 60},${25 + r() * 20},${0.55 + r() * 0.35})`; const R = 4 + r() * 6;
        x.save(); x.translate(bx, by); x.rotate(r() * 6); x.beginPath(); for (let p = 0; p < 5; p++) { const pa = (p / 5) * 6.283; x.lineTo(Math.cos(pa) * R, Math.sin(pa) * R); x.lineTo(Math.cos(pa + 0.63) * R * 0.4, Math.sin(pa + 0.63) * R * 0.4); } x.fill(); x.restore(); } } });
  for (let n = 0; n < 18; n++) { x.fillStyle = kind === 'plum' ? 'rgba(190,40,45,.7)' : 'rgba(190,80,40,.7)'; x.beginPath(); x.ellipse(r() * W, H * 0.7 + r() * H * 0.3, 3.5, 2, r() * 3, 0, 7); x.fill(); }
  return { c, a: W / H };
}
