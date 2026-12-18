/* The site's music, played by the browser itself, in the manner of Chinese meditation music: a guqin (the
   seven-string zither of the scholars) plucked slowly in free time, its notes sliding after the pluck the way
   a qin player's left hand moves along the string, with clear harmonics (fanyin) now and then; a xiao (the low,
   breathy end-blown bamboo flute) answering in long phrases; a singing bowl struck every so often; and under it
   all a faint held drone so the music never drops to silence. Yu mode on D (D F G A C, the five-note scale,
   no half steps). A long temple reverb. Quiet by design.
   If you add your own recording at /public/audio/flute.mp3, that file plays instead. */

const D = 146.83; // D3
const PENTA = [0, 3, 5, 7, 10]; // yu mode, in semitones from D
const hz = (deg: number, base = D) => { const o = Math.floor(deg / 5), k = ((deg % 5) + 5) % 5; return base * Math.pow(2, o + PENTA[k] / 12); };
const pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];

const VOL = 0.22;

export class Flute {
  ctx: AudioContext | null = null; master: GainNode | null = null; rev: ConvolverNode | null = null; dry: GainNode | null = null;
  timer = 0; on = false; muted = false; el: HTMLAudioElement | null = null;
  private qinAt = 0; private xiaoAt = 0; private bowlAt = 0; private qinDeg = 5; private xiaoDeg = 2; private turn = 0;
  private strings = new Map<number, AudioBuffer>(); private warm: number[] = [];

  async start() {
    if (this.on) return; this.on = true;
    try { const r = await fetch('audio/flute.mp3', { method: 'HEAD' }); if (r.ok) { this.el = new Audio('audio/flute.mp3'); this.el.loop = true; this.el.volume = 0; await this.el.play(); this.fadeEl(0.28); return; } } catch { /* no recording: synthesize */ }
    const ctx = new AudioContext(); this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    this.master.gain.linearRampToValueAtTime(VOL, ctx.currentTime + 5);
    // a long, dark temple reverb: the notes hang in the air
    this.rev = ctx.createConvolver(); const len = ctx.sampleRate * 6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.35; d[i] = lp * Math.pow(1 - i / len, 2.8); } }
    this.rev.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.85; this.rev.connect(wet).connect(this.master);
    this.dry = ctx.createGain(); this.dry.gain.value = 0.6; this.dry.connect(this.master);
    this.drone();
    // the qin strings are rendered a few at a time in the gaps, not all at once on the click
    for (let d = -3; d <= 10; d++) this.warm.push(hz(d, D / 2));
    const t = ctx.currentTime; this.bowlAt = t + 0.6; this.qinAt = t + 4; this.xiaoAt = t + 12;
    this.timer = window.setInterval(() => this.schedule(), 200);
  }
  fadeEl(to: number) { const el = this.el; if (!el) return; const from = el.volume, t0 = performance.now(); const f = () => { const k = Math.min(1, (performance.now() - t0) / 2500); el.volume = from + (to - from) * k; if (k < 1) requestAnimationFrame(f); }; f(); }
  setMuted(m: boolean) { this.muted = m; if (this.el) { this.fadeEl(m ? 0 : 0.28); return; } if (!this.ctx || !this.master) return; const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setValueAtTime(this.master.gain.value, t); this.master.gain.linearRampToValueAtTime(m ? 0 : VOL, t + 1.2); }

  private out(n: AudioNode, wet = 1) { n.connect(this.dry!); const g = this.ctx!.createGain(); g.gain.value = wet; n.connect(g).connect(this.rev!); }
  private noise(sec: number) { const ctx = this.ctx!; const b = ctx.createBuffer(1, Math.max(1, ctx.sampleRate * sec) | 0, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(); s.buffer = b; return s; }

  /* ---------- the ground: a very soft low D and A, like the hum of a hall, slowly breathing ---------- */
  private drone() {
    const ctx = this.ctx!; const g = ctx.createGain(); g.gain.value = 0.03;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 0.3;
    [[73.42, 0.7], [110, 0.35], [146.83, 0.2]].forEach(([f, v], i) => {
      [-1, 1].forEach((det) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * (1 + det * 0.0009 * (i + 1)); const og = ctx.createGain(); og.gain.value = v * 0.5; o.connect(og).connect(lp); o.start(); });
    });
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.05; lg.gain.value = 0.012; lfo.connect(lg).connect(g.gain); lfo.start();
    lp.connect(g); this.out(g, 0.6);
  }

  /* ---------- guqin: a long silk string (Karplus-Strong, dark and slow to die), rendered once per pitch ---------- */
  private string(freq: number) {
    const key = Math.round(freq * 10); const hit = this.strings.get(key); if (hit) return hit;
    const ctx = this.ctx!, sr = ctx.sampleRate, n = (sr * 6) | 0, b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    const P = Math.max(2, Math.round(sr / freq)), line = new Float32Array(P);
    for (let i = 0; i < P; i++) line[i] = Math.random() * 2 - 1;
    for (let k = 0; k < 4; k++) for (let i = P - 1; i > 0; i--) line[i] = (line[i] + line[i - 1]) * 0.5; // the flesh of the finger: a round, woody attack
    const decay = 0.9985 - Math.min(0.002, freq / 300000);
    let idx = 0;
    for (let i = 0; i < n; i++) { const cur = line[idx], nxt = line[(idx + 1) % P]; line[idx] = (cur * 0.55 + nxt * 0.45) * decay; d[i] = cur; idx = (idx + 1) % P; }
    this.strings.set(key, b); return b;
  }
  /* one plucked note; `slide` (in scale degrees) bends the string after the pluck, `wobble` is the qin's slow vibrato (yin/nao) */
  private qin(deg: number, t: number, loud = 1, slide = 0, wobble = false) {
    const ctx = this.ctx!; const freq = hz(deg, D / 2); const s = ctx.createBufferSource(); s.buffer = this.string(freq);
    if (slide) { const r = hz(deg + slide, D / 2) / freq; const t1 = t + 0.35 + Math.random() * 0.3; s.playbackRate.setValueAtTime(1, t1); s.playbackRate.exponentialRampToValueAtTime(r, t1 + 0.45 + Math.random() * 0.3); }
    if (wobble) { const v = ctx.createOscillator(), vg = ctx.createGain(); v.frequency.value = 2.2 + Math.random(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(0.012, t + 1.2); v.connect(vg).connect(s.playbackRate); v.start(t); v.stop(t + 6); }
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 180; body.Q.value = 0.8; body.gain.value = 5;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(700, t + 3);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32 * loud, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 5.9);
    s.connect(body).connect(lp).connect(g); this.out(g, 0.9); s.start(t); s.stop(t + 6);
  }
  /* a harmonic (fanyin): the finger touches the string lightly, a pure bell-like tone */
  private fanyin(deg: number, t: number, loud = 1) {
    const ctx = this.ctx!; const f = hz(deg, D);
    [[1, 1], [2, 0.18], [3, 0.06]].forEach(([m, v]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * m; const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * v * loud, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5 / m);
      o.connect(g); this.out(g, 1); o.start(t); o.stop(t + 4.6);
    });
  }

  /* ---------- xiao: a low end-blown bamboo flute, mostly breath and a soft round tone ---------- */
  private xiao(freq: number, t: number, dur: number, loud = 1) {
    const ctx = this.ctx!; const g = ctx.createGain(); const peak = 0.1 * loud;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak * 0.7, t + 0.6); g.gain.linearRampToValueAtTime(peak, t + dur * 0.55); g.gain.linearRampToValueAtTime(0, t + dur + 0.9);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = freq * 3.2; lp.Q.value = 0.2;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'sine'; o2.type = 'triangle';
    const from = Math.random() < 0.5 ? 0.97 : 1; // the player often scoops up into the note
    [o1, o2].forEach((o, i) => { const f = freq * (i + 1); o.frequency.setValueAtTime(f * from, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.5); });
    const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 4 + Math.random() * 0.8; vg.gain.setValueAtTime(0, t); vg.gain.setValueAtTime(0, t + dur * 0.5); vg.gain.linearRampToValueAtTime(freq * 0.007, t + dur);
    vib.connect(vg); vg.connect(o1.frequency); vg.connect(o2.frequency);
    const g2 = ctx.createGain(); g2.gain.value = 0.12;
    // breath: the xiao is airy; a hiss band around the tone, strongest at the start of each note
    const br = this.noise(dur + 1), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq * 2; bp.Q.value = 0.9; const bg = ctx.createGain();
    bg.gain.setValueAtTime(0, t); bg.gain.linearRampToValueAtTime(0.16 * loud, t + 0.3); bg.gain.linearRampToValueAtTime(0.07 * loud, t + 1); bg.gain.linearRampToValueAtTime(0, t + dur + 0.8);
    o1.connect(lp); o2.connect(g2).connect(lp); lp.connect(g); br.connect(bp).connect(bg).connect(g); this.out(g, 1);
    [o1, o2, vib].forEach((o) => { o.start(t); o.stop(t + dur + 1); }); br.start(t); br.stop(t + dur + 1);
  }

  /* ---------- singing bowl: a few inharmonic partials, slowly beating, ringing for a long time ---------- */
  private bowl(t: number) {
    const ctx = this.ctx!; const f = hz(pick([0, 5]), D);
    [[1, 1, 14], [2.71, 0.45, 9], [5.15, 0.18, 5], [8.4, 0.06, 3]].forEach(([m, v, len]) => {
      [-1, 1].forEach((det) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * m * (1 + det * 0.0018); const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035 * v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(g); this.out(g, 0.8); o.start(t); o.stop(t + len + 0.1);
      });
    });
  }

  private schedule() {
    const ctx = this.ctx; if (!ctx) return; const now = ctx.currentTime;
    const w = this.warm.shift(); if (w) this.string(w);
    if (this.muted) { this.qinAt = Math.max(this.qinAt, now + 1); this.xiaoAt = Math.max(this.xiaoAt, now + 3); this.bowlAt = Math.max(this.bowlAt, now + 2); return; }
    const ahead = now + 1.5;
    if (this.bowlAt < ahead) { this.bowl(this.bowlAt); this.bowlAt += 28 + Math.random() * 20; }
    // guqin: a phrase of a few notes in free time, then it waits and lets the xiao speak; they take turns
    if (this.qinAt < ahead) {
      let t = Math.max(this.qinAt, now + 0.05); const n = 3 + ((Math.random() * 4) | 0);
      for (let i = 0; i < n; i++) {
        const last = i === n - 1;
        this.qinDeg = Math.max(2, Math.min(10, this.qinDeg + pick([-2, -1, -1, 1, 1, 2, 0])));
        if (last) this.qinDeg = pick([5, 5, 3, 7]); // phrases come home to D or A
        const r = Math.random();
        if (r < 0.14) this.fanyin(this.qinDeg + 5, t, 0.9);
        else {
          this.qin(this.qinDeg, t, i === 0 ? 1 : 0.75 + Math.random() * 0.2, !last && r < 0.4 ? pick([1, -1]) : 0, last || r > 0.8);
          if (i === 0 && Math.random() < 0.5) this.qin(this.qinDeg - 5, t + 0.02, 0.55); // an open low string under the first note
        }
        if (!last) t += pick([0.9, 1.3, 1.6, 2.2, 2.8]);
      }
      this.turn++;
      // every other phrase the xiao answers while the qin rests
      const answer = this.turn % 2 === 0;
      if (answer) this.xiaoAt = Math.min(this.xiaoAt, t + 2.5);
      this.qinAt = t + (answer ? 14 + Math.random() * 6 : 5 + Math.random() * 3);
    }
    // xiao: a slow phrase of long notes, moving by step, ending on a held tone
    if (this.xiaoAt < ahead) {
      let t = Math.max(this.xiaoAt, now + 0.05); const n = 2 + ((Math.random() * 3) | 0);
      for (let i = 0; i < n; i++) {
        const last = i === n - 1;
        this.xiaoDeg = Math.max(0, Math.min(7, this.xiaoDeg + pick([-1, -1, 1, 1, -2, 2])));
        if (last) this.xiaoDeg = pick([0, 2, 5]);
        const dur = last ? 5 + Math.random() * 3 : pick([1.6, 2.4, 3.2]);
        this.xiao(hz(this.xiaoDeg, 2 * D), t, dur, last ? 0.9 : 0.8); t += dur + (last ? 0 : 0.15);
      }
      this.xiaoAt = t + 30 + Math.random() * 15; // the qin usually calls it back before this
    }
  }
}
