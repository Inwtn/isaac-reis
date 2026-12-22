// @ts-nocheck
import { paint } from './inkword';

const rng = (seed: number) => { let s = seed >>> 0 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

export function washi(w: number, h: number, seed = 3, tone = '#ece6da') {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const r = rng(seed);
  x.fillStyle = tone; x.fillRect(0, 0, w, h);
  // fibres: thousands of specks, batched into a few paths by colour and strength (one fill each, not one per speck)
  const B = 6, specks: Path2D[] = Array.from({ length: B * 2 }, () => new Path2D());
  for (let i = 0; i < (w * h) / 90; i++) { const dark = r() < 0.5, k = Math.min(B - 1, Math.floor(r() * B)); specks[(dark ? 0 : B) + k].rect(r() * w, r() * h, 1 + r() * 1.5, 1 + r() * 1.5); }
  specks.forEach((p, j) => { x.fillStyle = `rgba(${j < B ? '95,82,62' : '255,252,244'},${(0.03 + (((j % B) + 0.5) / B) * 0.06).toFixed(3)})`; x.fill(p); });
  for (let i = 0; i < (w * h) / 2600; i++) { x.strokeStyle = `rgba(110,96,72,${(0.05 + r() * 0.1).toFixed(3)})`; x.lineWidth = 0.4 + r() * 0.7; x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (r() - 0.5) * 40; py += (r() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); }
  return { c, x, r };
}

function seal(x, cx, cy, s, ch) {
  x.save(); x.fillStyle = '#a8322a'; x.globalAlpha = 0.92; x.fillRect(cx - s / 2, cy - s / 2, s, s);
  x.globalCompositeOperation = 'destination-out'; x.font = `400 ${s * 0.7}px Brush, serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, cx, cy + s * 0.04);
  x.restore();
}

// a hanging scroll: the project's character in big shodo, its name written down the side, a red seal.
// quick: the character set straight from the brush font (a few ms) instead of painted stroke by stroke (1-2 s), so a
// scroll is never blank while its full painting waits for a still moment
export function scrollArt(kanji: string, name: string, seed: number, quick = false) {
  const W = 640, H = 1280; const { c, x, r } = washi(W, H, seed);
  if (quick) { x.save(); x.fillStyle = '#16130f'; x.font = "400 430px Boku, 'Yuji Syuku', serif"; x.textAlign = 'center'; x.textBaseline = 'middle'; x.translate(W / 2, 110 + 230); x.rotate(-0.5 * Math.PI / 180); x.fillText(kanji, 0, 0); x.restore(); }
  else { const k = paint(kanji, { size: 430, font: 'Boku', thick: 0.035, blur: 0.012, seed, angle: -0.5, dpr: 1 }); x.drawImage(k.canvas, (W - k.w) / 2, 110); }
  // splatter
  x.fillStyle = '#16130f';
  for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = 120 + r() * 220; x.beginPath(); x.arc(W / 2 + Math.cos(a) * d * 0.8, 380 + Math.sin(a) * d * 0.6, 1 + r() * 5 * r(), 0, 7); x.fill(); }
  // the name, vertical
  x.font = '400 44px Mincho, serif'; x.textAlign = 'center'; x.fillStyle = '#1b1814';
  const letters = [...name.toUpperCase()]; let y = 760; const step = Math.min(50, 440 / Math.max(1, letters.length));
  x.save(); x.translate(W / 2, 0); letters.forEach((ch) => { x.fillText(ch === ' ' ? '' : ch, 0, y); y += ch === ' ' ? step * 0.6 : step; }); x.restore();
  seal(x, W - 110, H - 120, 64, '技');
  return c;
}

// a wooden ema plaque with one tool written on it, or two, one under the other: long names have to be read from the path
export function emaArt(text: string, seed: number) {
  const W = 512, H = 352; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); const r = rng(seed);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#cdbb9c'); g.addColorStop(1, '#b8a483'); x.fillStyle = g;
  x.beginPath(); x.moveTo(0, 80); x.lineTo(W / 2, 0); x.lineTo(W, 80); x.lineTo(W, H); x.lineTo(0, H); x.closePath(); x.fill();
  for (let i = 0; i < 60; i++) { x.strokeStyle = `rgba(90,70,45,${0.05 + r() * 0.1})`; x.lineWidth = 1 + r() * 2; const yy = r() * H; x.beginPath(); x.moveTo(0, yy); x.bezierCurveTo(W * 0.3, yy + (r() - 0.5) * 10, W * 0.7, yy + (r() - 0.5) * 10, W, yy); x.stroke(); }
  const lines = text.split(', ');
  lines.forEach((line, k) => {
    const t = paint(line, { size: 100, font: 'Ink', thick: 0.02, seed: seed + k * 20, dpr: 1 }), sc = Math.min(lines.length > 1 ? 0.88 : 1, (W - 24) / t.w), y = lines.length > 1 ? 142 + k * 116 : 200;
    x.drawImage(t.canvas, (W - t.w * sc) / 2, y - t.h * sc * 0.45, t.w * sc, t.h * sc);
  });
  return c;
}

// the opening title card, painted onto a long banner
export function bannerArt(lines: string[], kana: string) {
  const W = 1400, H = 520; const { c, x } = washi(W, H, 41, '#efe9de');
  x.fillStyle = '#15120f'; x.textBaseline = 'alphabetic';
  x.font = '800 150px Mincho, serif'; x.fillText(lines[0], 80, 210); x.fillText(lines[1], 250, 380);
  x.font = '400 28px Mincho, serif'; x.fillText(kana, 84, 460);
  seal(x, W - 120, H - 110, 70, '技');
  return c;
}

/* ---------- v3: colour, mounts, clouds, pines ---------- */
export const PAL = { vermilion: '#c8372d', jade: '#2f8a76', indigo: '#2b3b7a', gold: '#c9a24f', sakura: '#e9a7b4', ink: '#141210', paper: '#ece6da' };

// brocade with a small repeating pattern: seigaiha waves or kikkō hexagons
function brocade(x, w, h, base, line, kind = 0) {
  x.fillStyle = base; x.fillRect(0, 0, w, h); x.strokeStyle = line; x.lineWidth = 1.2; x.globalAlpha = 0.55;
  // the whole pattern is one path and one stroke (tens of thousands of separate strokes froze the page on load)
  x.beginPath();
  if (kind === 0) { const R = 14; for (let yy = -R; yy < h + R; yy += R * 0.5) for (let xx = ((yy / (R * 0.5)) % 2) * R; xx < w + R * 2; xx += R * 2) for (let k = 3; k > 0; k--) { const rr = (R * k) / 3; x.moveTo(xx - rr, yy); x.arc(xx, yy, rr, Math.PI, 0); } }
  else { const R = 10, H2 = R * Math.sqrt(3); for (let yy = 0; yy < h + H2; yy += H2) for (let xx = 0; xx < w + R * 3; xx += R * 3) [[0, 0], [R * 1.5, H2 / 2]].forEach(([ox, oy]) => { for (let a = 0; a < 7; a++) { const t = (a / 6) * Math.PI * 2, px = xx + ox + Math.cos(t) * R, py = yy + oy + Math.sin(t) * R; if (a) x.lineTo(px, py); else x.moveTo(px, py); } }); }
  x.stroke();
  x.globalAlpha = 1;
}
// a kakejiku in its full mount: brocade surround, gold ichimonji strips, the painting, two hanging futai
export function mountedScroll(kanji: string, name: string, seed: number, tone = 0, quick = false) {
  const W = 760, H = 1600; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const bases = [['#2b3b7a', '#c9a24f'], ['#2f6e5f', '#d8c48a'], ['#6e2a2a', '#d4a85a']][tone % 3];
  const bc = document.createElement('canvas'); bc.width = W; bc.height = H; const bx = bc.getContext('2d'); brocade(bx, W, H, bases[0], bases[1], seed % 2); x.drawImage(bc, 0, 0);
  // jōge (top and bottom) in plain silk
  x.fillStyle = '#d9ccb0'; x.fillRect(0, 0, W, 170); x.fillRect(0, H - 150, W, 150);
  // gold ichimonji
  const art = scrollArt(kanji, name, seed, quick); const aw = 560, ah = (art.height / art.width) * aw, ax = (W - aw) / 2, ay = 230;
  const gold = x.createLinearGradient(0, 0, W, 0); gold.addColorStop(0, '#a8843c'); gold.addColorStop(0.5, '#e2c27a'); gold.addColorStop(1, '#a8843c');
  x.fillStyle = gold; x.fillRect(ax - 6, ay - 34, aw + 12, 30); x.fillRect(ax - 6, ay + ah + 4, aw + 12, 26);
  x.drawImage(art, ax, ay, aw, ah);
  x.strokeStyle = 'rgba(40,30,20,.35)'; x.lineWidth = 2; x.strokeRect(ax, ay, aw, ah);
  // futai: two strips hanging from the top
  [W * 0.36, W * 0.64].forEach((fx) => { x.fillStyle = bases[0]; x.fillRect(fx - 14, 0, 28, 230); x.fillStyle = gold; x.fillRect(fx - 14, 0, 28, 6); x.fillRect(fx - 14, 224, 28, 6); });
  return c;
}
// decorative clouds in the yamato-e manner: lobes with a gold outline, a spiral at the end
export function cloudArt(seed: number) {
  const W = 512, H = 200; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lobes = []; let cx = 40; while (cx < W - 60) { const R = 26 + r() * 30; lobes.push([cx, H * 0.62 - r() * 30, R]); cx += R * 1.25; }
  x.fillStyle = 'rgba(248,241,226,.92)'; lobes.forEach(([a, b, R]) => { x.beginPath(); x.arc(a, b, R, 0, 7); x.fill(); }); x.fillRect(30, H * 0.62, W - 70, 40);
  x.strokeStyle = '#c9a24f'; x.lineWidth = 3; lobes.forEach(([a, b, R]) => { x.beginPath(); x.arc(a, b, R, Math.PI * 1.05, Math.PI * 1.95); x.stroke(); });
  x.beginPath(); x.moveTo(30, H * 0.62 + 40); x.lineTo(W - 40, H * 0.62 + 40); x.stroke();
  const [lx, ly, LR] = lobes[lobes.length - 1]; x.beginPath(); for (let t = 0; t < 10; t += 0.1) { const rr = LR * 0.75 * (1 - t / 11); x.lineTo(lx + Math.cos(t) * rr, ly + Math.sin(t) * rr); } x.stroke();
  return c;
}
// a pine on a ridge, painted in a few strokes
export function pineArt(seed: number) {
  // a pine in the sumi manner: a twisting trunk, then flat clouds of needles laid on with the side of the brush
  const W = 256, H = 320; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  x.lineCap = 'round'; x.strokeStyle = 'rgba(28,26,32,.9)'; let px = W / 2, py = H; const trunk = [[px, py]];
  for (let i = 0; i < 7; i++) { px += (r() - 0.5) * 34; py -= 38; trunk.push([px, py]); }
  for (let i = 1; i < trunk.length; i++) { x.lineWidth = 10 - i; x.beginPath(); x.moveTo(trunk[i - 1][0], trunk[i - 1][1]); x.lineTo(trunk[i][0], trunk[i][1]); x.stroke(); }
  for (let i = 0; i < 5; i++) { const [tx, ty] = trunk[2 + i] || trunk[trunk.length - 1]; const dir = i % 2 ? 1 : -1, len = 40 + r() * 50; const ex = tx + dir * len, ey = ty - 10 - r() * 20;
    x.lineWidth = 3; x.beginPath(); x.moveTo(tx, ty); x.quadraticCurveTo((tx + ex) / 2, ty - 18, ex, ey); x.stroke();
    for (let k = 0; k < 120; k++) { const a = r() * Math.PI, rr = r(); const nx = ex + Math.cos(a) * (28 + rr * 22) * (r() - 0.5) * 2, ny = ey - Math.sin(a) * (6 + rr * 10) + 6;
      x.strokeStyle = `rgba(${22 + i * 5},${34 + i * 4},${40 + i * 3},${0.25 + r() * 0.35})`; x.lineWidth = 1.2; x.beginPath(); x.moveTo(nx, ny); x.lineTo(nx + (r() - 0.5) * 6, ny - 4 - r() * 6); x.stroke(); } }
  return c;
}
export function sunArt() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  // a printed sun: one flat disc of vermilion with the block's horizontal grain showing through
  x.fillStyle = 'rgb(190,62,42)'; x.beginPath(); x.arc(128, 128, 118, 0, Math.PI * 2); x.fill();
  x.save(); x.clip();
  let s = 3; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 10; y < 246; y += 2 + r() * 3) {
    x.strokeStyle = r() < 0.5 ? 'rgba(236,200,170,.22)' : 'rgba(120,30,20,.18)'; x.lineWidth = 0.6 + r() * 1.4;
    x.beginPath(); let px = 0; x.moveTo(0, y); while (px < 256) { px += 6 + r() * 30; x.lineTo(px, y + (r() - 0.5) * 1.2); } x.stroke();
  }
  x.restore(); return c;
}

/* what a kakejiku shows until its real painting is ready (it is painted in idle time, see lib/idle):
   the same mount in flat colours, silk and blank paper, so a scroll is never a black slab */
export function scrollPlaceholder(tone = 0) {
  const W = 76, H = 160, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
  x.fillStyle = ['#2b3b7a', '#2f6e5f', '#6e2a2a'][tone % 3]; x.fillRect(0, 0, W, H);
  x.fillStyle = '#d9ccb0'; x.fillRect(0, 0, W, 17); x.fillRect(0, H - 15, W, 15);
  x.fillStyle = '#c9a65a'; x.fillRect(9, 20, W - 18, 3);
  x.fillStyle = '#ece6da'; x.fillRect(10, 23, W - 20, H - 52);
  return c;
}
