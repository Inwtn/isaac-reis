/* A sumi brush, simulated hair by hair.
   Strokes come from two places: the KanjiVG stroke order for アイザック, and the skeleton of the name's
   letters (thinned from the rendered type, with the local thickness kept as the brush width).
   Each stroke is painted by ~26 bristles that each carry their own ink: they start loaded, pool at the
   entry, run dry at different rates (the white streaks of kasure), and the stroke leaves a faint wet halo. */

export type Stroke = { pts: [number, number][]; w: number[]; flick?: boolean };
export type BrushState = { x: number; y: number; p: number; dx: number; dy: number; down: boolean; on: boolean };

const rng = (seed: number) => { let s = seed >>> 0 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

/* ---------- strokes from type: thin the letters to a one-pixel skeleton and trace it ---------- */
export function strokesFromCanvas(src: HTMLCanvasElement, ox: number, oy: number, scale = 1): Stroke[] {
  const W = src.width, H = src.height, data = src.getContext('2d')!.getImageData(0, 0, W, H).data;
  const img = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) img[i] = data[i * 4 + 3] > 110 ? 1 : 0;
  // distance to the nearest background pixel (chamfer 3-4), used for the brush width
  const D = new Float32Array(W * H); const INF = 1e9;
  for (let i = 0; i < W * H; i++) D[i] = img[i] ? INF : 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (!img[i]) continue; D[i] = Math.min(D[i], D[i - 1] + 3, D[i - W] + 3, D[i - W - 1] + 4, D[i - W + 1] + 4); }
  for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; if (!img[i]) continue; D[i] = Math.min(D[i], D[i + 1] + 3, D[i + W] + 3, D[i + W + 1] + 4, D[i + W - 1] + 4); }
  // Zhang-Suen thinning
  const sk = img.slice(); let changed = true; const del: number[] = [];
  const nb = (i: number) => [sk[i - W], sk[i - W + 1], sk[i + 1], sk[i + W + 1], sk[i + W], sk[i + W - 1], sk[i - 1], sk[i - W - 1]];
  while (changed) { changed = false;
    for (let pass = 0; pass < 2; pass++) { del.length = 0;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (!sk[i]) continue; const p = nb(i);
        const b = p.reduce((a, v) => a + v, 0); if (b < 2 || b > 6) continue;
        let a = 0; for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) a++; if (a !== 1) continue;
        if (pass === 0 ? (p[0] * p[2] * p[4] || p[2] * p[4] * p[6]) : (p[0] * p[2] * p[6] || p[0] * p[4] * p[6])) continue; del.push(i); }
      if (del.length) { changed = true; del.forEach((i) => (sk[i] = 0)); } } }
  // trace: break the skeleton into runs between endpoints and junctions
  const deg = (i: number) => nb(i).reduce((a, v) => a + v, 0);
  const seen = new Uint8Array(W * H); const N8 = [-W, -W + 1, 1, W + 1, W, W - 1, -1, -W - 1];
  const runs: number[][] = [];
  const walk = (start: number, first: number) => { const run = [start, first]; seen[first] = 1; let prev = start, cur = first;
    while (deg(cur) === 2) { let nxt = -1; for (const d of N8) { const j = cur + d; if (sk[j] && j !== prev && !run.includes(j)) { nxt = j; break; } } if (nxt < 0 || seen[nxt]) break; seen[nxt] = 1; run.push(nxt); prev = cur; cur = nxt; }
    return run; };
  for (let i = 0; i < W * H; i++) { if (!sk[i] || deg(i) === 2) continue; seen[i] = 1; for (const d of N8) { const j = i + d; if (sk[j] && !seen[j]) runs.push(walk(i, j)); } }
  for (let i = 0; i < W * H; i++) if (sk[i] && !seen[i]) { seen[i] = 1; const j = N8.map((d) => i + d).find((q) => sk[q]); if (j !== undefined) runs.push(walk(i, j)); } // closed loops (o, a)
  // merge tiny spurs away, simplify, orient top-to-bottom / left-to-right
  const strokes: Stroke[] = [];
  for (const r of runs) {
    if (r.length < 4) continue;
    let pts = r.map((i) => [i % W, (i / W) | 0] as [number, number]);
    const ws = r.map((i) => (D[i] / 3) * 2);
    const len = pts.length; const wmax = Math.max(...ws);
    if (len < wmax * 0.9) continue; // serif nub
    let w = ws;
    const [a, b] = [pts[0], pts[len - 1]];
    if (a[1] - b[1] > 4 || (Math.abs(a[1] - b[1]) <= 4 && a[0] > b[0])) { pts = pts.reverse(); w = w.slice().reverse(); }
    // smooth a little
    const sp: [number, number][] = pts.map((p, i) => { let sx = 0, sy = 0, n = 0; for (let k = -2; k <= 2; k++) { const q = pts[Math.max(0, Math.min(len - 1, i + k))]; sx += q[0]; sy += q[1]; n++; } return [sx / n, sy / n]; });
    strokes.push({ pts: sp.map(([x, y]) => [ox + x * scale, oy + y * scale]), w: w.map((v) => Math.max(2, v * scale * 1.12)) });
  }
  // writing order: letters left to right (by the stroke's left edge, in bands), within a letter top to bottom
  const key = (s: Stroke) => { const xs = s.pts.map((p) => p[0]), ys = s.pts.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys)]; };
  const lineH = Math.max(...strokes.flatMap((s) => s.w)) * 6;
  strokes.sort((s1, s2) => { const [x1, y1] = key(s1), [x2, y2] = key(s2); const l1 = Math.floor(y1 / (lineH * 1.6)), l2 = Math.floor(y2 / (lineH * 1.6)); if (l1 !== l2) return l1 - l2; return x1 + y1 * 0.15 - (x2 + y2 * 0.15); });
  return strokes;
}

/* ---------- strokes from KanjiVG paths ---------- */
export function strokesFromPaths(paths: string[], ox: number, oy: number, size: number): Stroke[] {
  const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute'; document.body.appendChild(svg);
  const k = size / 109, out: Stroke[] = [];
  for (const d of paths) {
    const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.appendChild(p);
    const L = p.getTotalLength(), n = Math.max(8, Math.ceil((L * k) / 1.6)); const pts: [number, number][] = []; const w: number[] = [];
    for (let i = 0; i <= n; i++) { const q = p.getPointAtLength((L * i) / n); pts.push([ox + q.x * k, oy + q.y * k]); }
    // brush profile: a pressed entry (irikomi), a steady body, and an ending that sweeps away (harai) when the stroke runs down-left, or stops (tome)
    const e = pts[n], e0 = pts[Math.max(0, n - 4)]; const harai = (e[0] - e0[0]) < -0.5 && (e[1] - e0[1]) > 0.2 || L < 14;
    const base = size * 0.115;
    for (let i = 0; i <= n; i++) { const t = i / n; let f = 0.75 + 0.35 * Math.min(1, t / 0.08) * (t < 0.08 ? 1 : 1) - (t < 0.04 ? -0.25 : 0);
      if (harai) f *= t > 0.55 ? Math.max(0.08, 1 - Math.pow((t - 0.55) / 0.45, 1.4)) : 1; else f *= t > 0.92 ? 1.08 : 1;
      w.push(base * f * (0.92 + 0.08 * Math.sin(t * 9))); }
    out.push({ pts, w, flick: harai });
  }
  svg.remove(); return out;
}

/* ---------- strokes for the name: hand-drawn letter paths, pressed harder on the downstrokes ---------- */
export function strokesFromLatin(items: { d: string; ox: number; oy: number; u: number }[]): Stroke[] {
  const ns = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute'; document.body.appendChild(svg);
  const out: Stroke[] = [];
  for (const it of items) {
    const p = document.createElementNS(ns, 'path'); p.setAttribute('d', it.d); svg.appendChild(p);
    const L = p.getTotalLength(), n = Math.max(6, Math.ceil((L * it.u) / 1.5)); const pts: [number, number][] = [], raw: [number, number][] = [];
    for (let i = 0; i <= n; i++) { const q = p.getPointAtLength((L * i) / n); raw.push([q.x, q.y]); pts.push([it.ox + q.x * it.u, it.oy + q.y * it.u]); }
    const base = 100 * it.u * 0.112, endsLow = raw[n][1] > 74, w: number[] = [];
    for (let i = 0; i <= n; i++) { const a = raw[Math.max(0, i - 1)], b = raw[Math.min(n, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const t = i / n; let f = 0.3 + 0.92 * Math.max(0, dy) + 0.1 * Math.abs(dx);
      if (t < 0.07) f *= 1.1 + (0.07 - t) * 3; if (!endsLow && t > 0.72) f *= Math.max(0.12, 1 - Math.pow((t - 0.72) / 0.28, 1.3)); if (L < 12) f = 0.9;
      w.push(base * f); }
    // smooth the width so pressure changes like a hand, not a ruler
    const ws = w.map((_, i) => { let s = 0, c = 0; for (let k = -3; k <= 3; k++) { const v = w[i + k]; if (v !== undefined) { s += v; c++; } } return s / c; });
    out.push({ pts, w: ws, flick: !endsLow && L > 20 });
  }
  svg.remove(); return out;
}

/* ---------- the painter ---------- */
type Seg = { s: Stroke; len: number; cum: number[] };
export class Painter {
  segs: Seg[] = []; total = 0; done = 0; doneSteps: { seg: number; i: number } = { seg: 0, i: 0 };
  snaps: { at: number; img: ImageBitmap | HTMLCanvasElement }[] = [];
  x: CanvasRenderingContext2D; bristles: { o: number; dry: number; ink: number; px: number; py: number }[] = [];
  state: BrushState = { x: 0, y: 0, p: 0, dx: 0, dy: 1, down: false, on: false };
  constructor(public cv: HTMLCanvasElement, strokes: Stroke[], public seed = 3) {
    this.x = cv.getContext('2d')!;
    const LIFT = 70; // air travel between strokes counts as distance, so the brush keeps a steady pace
    let acc = 0;
    strokes.forEach((s, k) => { const cum = [0]; for (let i = 1; i < s.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]));
      if (k) acc += LIFT; this.segs.push({ s, len: cum[cum.length - 1], cum: cum.map((c) => c + acc) }); acc += cum[cum.length - 1]; });
    this.total = acc;
  }
  private load(si: number) {
    const r = rng(this.seed * 977 + si * 131); const K = 26;
    this.bristles = Array.from({ length: K }, (_, k) => ({ o: (k / (K - 1)) * 2 - 1 + (r() - 0.5) * 0.06, dry: 0.0009 + r() * r() * 0.0055, ink: 0.92 + r() * 0.08, px: NaN, py: NaN }));
  }
  private paintSeg(si: number, from: number, to: number) {
    const { s } = this.segs[si]; const x = this.x; const r = rng(this.seed * 31 + si * 7 + from);
    if (from === 0) this.load(si);
    for (let i = Math.max(1, from); i < to; i++) {
      const [ax, ay] = s.pts[i - 1], [bx, by] = s.pts[i]; let dx = bx - ax, dy = by - ay; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const nx = -dy, ny = dx, hw = s.w[i] / 2;
      const tt = i / (s.pts.length - 1);
      // the entry pools ink
      if (i < 3) { x.globalAlpha = 0.3; x.fillStyle = '#100e0c'; x.beginPath(); x.ellipse(bx, by, hw * 0.92, hw * 0.8, Math.atan2(dy, dx), 0, 7); x.fill(); }
      // body: a solid core that fades as the brush runs dry
      const mean = this.bristles.reduce((a, b) => a + b.ink, 0) / this.bristles.length;
      if (mean > 0.6) { x.globalAlpha = Math.min(0.85, (mean - 0.6) * 2.6); x.fillStyle = '#121010'; x.beginPath(); x.arc(bx, by, hw * 0.62, 0, 7); x.fill(); }
      // each hair
      x.lineCap = 'round';
      for (const b of this.bristles) {
        b.ink = Math.max(0, b.ink - b.dry * d * (s.flick && tt > 0.6 ? 2.6 : 1));
        const wob = (r() - 0.5) * 0.08; const qx = bx + nx * (b.o + wob) * hw, qy = by + ny * (b.o + wob) * hw;
        if (isNaN(b.px)) { b.px = qx; b.py = qy; continue; }
        const dryness = 1 - b.ink; const skip = r() < Math.pow(Math.max(0, dryness - 0.22) / 0.78, 1.1);
        if (!skip) { x.globalAlpha = Math.min(1, 0.25 + b.ink * 0.85); x.strokeStyle = b.ink > 0.6 ? '#0f0d0b' : '#1d1915'; x.lineWidth = Math.max(0.7, (hw * 2.1) / this.bristles.length * (0.8 + b.ink)); x.beginPath(); x.moveTo(b.px, b.py); x.lineTo(qx, qy); x.stroke(); }
        b.px = qx; b.py = qy;
      }
      // nijimi: ink bleeding into the fibres
      if (i % 4 === 0 && mean > 0.55 && i > 6) { x.globalAlpha = 0.03; x.fillStyle = '#1a1612'; x.beginPath(); x.arc(bx + (r() - 0.5) * hw * 0.4, by + (r() - 0.5) * hw * 0.4, hw * (1.08 + r() * 0.18), 0, 7); x.fill(); }
    }
    // a flicked ending throws a few drops
    if (to >= s.pts.length && s.flick) { const e = s.pts[s.pts.length - 1], p0 = s.pts[Math.max(0, s.pts.length - 5)]; let dx = e[0] - p0[0], dy = e[1] - p0[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      x.fillStyle = '#121010'; for (let k = 0; k < 6; k++) { const t = 6 + r() * 26, w = s.w[0] * (0.04 + r() * 0.07); x.globalAlpha = 0.85; x.beginPath(); x.arc(e[0] + dx * t + (r() - 0.5) * 8, e[1] + dy * t + (r() - 0.5) * 8, w, 0, 7); x.fill(); } }
    x.globalAlpha = 1;
  }
  // index of the point reached at distance L along the whole piece
  private locate(L: number) { for (let si = 0; si < this.segs.length; si++) { const sg = this.segs[si], c = sg.cum; if (L < c[0]) return { si, i: 0, air: true }; if (L <= c[c.length - 1]) { let lo = 0, hi = c.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (c[m] <= L) lo = m; else hi = m - 1; } return { si, i: lo + 1, air: false }; } } return { si: this.segs.length - 1, i: this.segs[this.segs.length - 1].s.pts.length, air: false }; }
  render(prog: number) {
    const L = Math.max(0, Math.min(1, prog)) * this.total;
    if (L < this.done - 0.5) { // going back: restore the latest snapshot before L and repaint forward
      while (this.snaps.length && this.snaps[this.snaps.length - 1].at > L) this.snaps.pop();
      this.x.clearRect(0, 0, this.cv.width, this.cv.height); this.done = 0; this.doneSteps = { seg: 0, i: 0 };
      const sn = this.snaps[this.snaps.length - 1]; if (sn) { this.x.drawImage(sn.img as CanvasImageSource, 0, 0); this.done = sn.at; const p = this.locate(sn.at); this.doneSteps = { seg: p.si, i: p.i }; if (p.i > 0) this.replayLoad(p.si, p.i); }
    }
    const tgt = this.locate(L);
    let { seg, i } = this.doneSteps;
    while (seg < tgt.si || (seg === tgt.si && i < tgt.i)) {
      const end = seg < tgt.si ? this.segs[seg].s.pts.length : tgt.i;
      if (end > i) this.paintSeg(seg, i, end);
      if (seg < tgt.si) { seg++; i = 0; } else i = end;
    }
    this.doneSteps = { seg, i }; const prevDone = this.done; this.done = L;
    // keep a snapshot every ~8% so scrolling back stays cheap
    const step = this.total * 0.08; if (Math.floor(L / step) > Math.floor(prevDone / step) && L > prevDone) { const c = document.createElement('canvas'); c.width = this.cv.width; c.height = this.cv.height; c.getContext('2d')!.drawImage(this.cv, 0, 0); this.snaps.push({ at: L, img: c }); }
    // where the brush is
    const sg = this.segs[tgt.si], s = sg.s, k = Math.max(1, Math.min(s.pts.length - 1, tgt.i));
    const a = s.pts[k - 1], b = s.pts[k]; let dx = b[0] - a[0], dy = b[1] - a[1]; const dd = Math.hypot(dx, dy) || 1;
    if (tgt.air) { // travelling between strokes: glide from the last end to the next start
      const prev = this.segs[tgt.si - 1]?.s, from = prev ? prev.pts[prev.pts.length - 1] : s.pts[0], to = s.pts[0]; const t = 1 - (sg.cum[0] - L) / 70;
      this.state = { x: from[0] + (to[0] - from[0]) * t, y: from[1] + (to[1] - from[1]) * t, p: 0, dx: to[0] - from[0], dy: to[1] - from[1], down: false, on: prog > 0 && prog < 1 };
    } else this.state = { x: b[0], y: b[1], p: Math.min(1, s.w[k] / (Math.max(...s.w) || 1)), dx: dx / dd, dy: dy / dd, down: true, on: prog > 0 && prog < 1 };
    return this.state;
  }
  private replayLoad(si: number, upto: number) { // rebuild the bristles' ink as it was at this point of the stroke
    this.load(si); const s = this.segs[si].s; for (let i = 1; i < upto; i++) { const d = Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]); this.bristles.forEach((b) => (b.ink = Math.max(0, b.ink - b.dry * d))); }
    this.bristles.forEach((b) => (b.px = NaN));
  }
}
