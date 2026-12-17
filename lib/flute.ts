/* A shakuhachi played by the browser itself: breathy bamboo tone, the miyako-bushi scale,
   long notes that bend into pitch, a low drone and a big hall of reverb. Quiet by design.
   If you add your own recording at /public/audio/flute.mp3, that file plays instead. */

const SCALE = [196.0, 220.0, 293.66, 311.13, 392.0, 440.0, 466.16, 587.33, 622.25]; // G3 A3 D4 Eb4 G4 A4 Bb4 D5 Eb5
const VOL = 0.17;

export class Flute {
  ctx: AudioContext | null = null; master: GainNode | null = null; rev: ConvolverNode | null = null; dry: GainNode | null = null;
  timer = 0; nextAt = 0; deg = 2; on = false; muted = false; el: HTMLAudioElement | null = null;

  async start() {
    if (this.on) return; this.on = true;
    try { const r = await fetch('audio/flute.mp3', { method: 'HEAD' }); if (r.ok) { this.el = new Audio('audio/flute.mp3'); this.el.loop = true; this.el.volume = 0; await this.el.play(); this.fadeEl(0.28); return; } } catch { /* no recording: synthesize */ }
    const ctx = new AudioContext(); this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    this.master.gain.linearRampToValueAtTime(VOL, ctx.currentTime + 4);
    // a long, dark hall
    this.rev = ctx.createConvolver(); const len = ctx.sampleRate * 5, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.rev.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.85; this.rev.connect(wet).connect(this.master);
    this.dry = ctx.createGain(); this.dry.gain.value = 0.45; this.dry.connect(this.master);
    this.drone(); this.wind();
    this.nextAt = ctx.currentTime + 1.5; this.timer = window.setInterval(() => this.schedule(), 400);
  }
  fadeEl(to: number) { const el = this.el; if (!el) return; const from = el.volume, t0 = performance.now(); const f = () => { const k = Math.min(1, (performance.now() - t0) / 2500); el.volume = from + (to - from) * k; if (k < 1) requestAnimationFrame(f); }; f(); }
  setMuted(m: boolean) { this.muted = m; if (this.el) { this.fadeEl(m ? 0 : 0.28); return; } if (!this.ctx || !this.master) return; const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setValueAtTime(this.master.gain.value, t); this.master.gain.linearRampToValueAtTime(m ? 0 : VOL, t + 1.2); }

  private out(n: AudioNode) { n.connect(this.dry!); n.connect(this.rev!); }
  private drone() { const ctx = this.ctx!; const g = ctx.createGain(); g.gain.value = 0.05; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    [73.42, 110, 146.83].forEach((f, i) => { const o = ctx.createOscillator(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = i === 2 ? 0.25 : 0.6; o.connect(og).connect(lp); o.start(); });
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.05; lg.gain.value = 0.025; lfo.connect(lg).connect(g.gain); lfo.start();
    lp.connect(g); this.out(g); }
  private noise(sec: number) { const ctx = this.ctx!; const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ctx.createBufferSource(); s.buffer = b; return s; }
  private wind() { const ctx = this.ctx!; const s = this.noise(4); s.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6; const g = ctx.createGain(); g.gain.value = 0.012;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.08; lg.gain.value = 0.01; lfo.connect(lg).connect(g.gain); lfo.start();
    const lfo2 = ctx.createOscillator(), lg2 = ctx.createGain(); lfo2.frequency.value = 0.031; lg2.gain.value = 260; lfo2.connect(lg2).connect(bp.frequency); lfo2.start();
    s.connect(bp).connect(g); this.out(g); s.start(); }

  // one breathed note: rises in flat (meri), swells, gains vibrato late, falls away with breath
  private note(freq: number, t: number, dur: number, loud = 1) {
    const ctx = this.ctx!; const g = ctx.createGain(); g.gain.value = 0;
    const peak = 0.22 * loud; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak * 0.7, t + 0.35); g.gain.linearRampToValueAtTime(peak, t + dur * 0.55); g.gain.linearRampToValueAtTime(peak * 0.8, t + dur * 0.85); g.gain.linearRampToValueAtTime(0, t + dur + 0.6);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(freq * 2.2, t); lp.frequency.linearRampToValueAtTime(freq * 4, t + dur * 0.6);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'sine'; o2.type = 'triangle';
    const bend = Math.random() < 0.6 ? 0.955 : 1; [o1, o2].forEach((o, i) => { const f = freq * (i ? 2 : 1); o.frequency.setValueAtTime(f * bend, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.32); });
    const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 4.6 + Math.random(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(freq * 0.007, t + dur * 0.9);
    vib.connect(vg); vg.connect(o1.frequency); vg.connect(o2.frequency);
    const o2g = ctx.createGain(); o2g.gain.value = 0.12;
    // breath: noise tuned around the note, strongest at the attack
    const br = this.noise(dur + 1), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq * 2; bp.Q.value = 1.4; const bg = ctx.createGain();
    bg.gain.setValueAtTime(0, t); bg.gain.linearRampToValueAtTime(0.5 * loud, t + 0.12); bg.gain.linearRampToValueAtTime(0.16 * loud, t + 0.6); bg.gain.linearRampToValueAtTime(0, t + dur + 0.5);
    o1.connect(lp); o2.connect(o2g).connect(lp); lp.connect(g); br.connect(bp).connect(bg).connect(g); this.out(g);
    [o1, o2, vib].forEach((o) => { o.start(t); o.stop(t + dur + 0.8); }); br.start(t); br.stop(t + dur + 0.8);
  }
  // phrases: a few notes walking the scale, ending on a held tone, then silence
  private schedule() {
    const ctx = this.ctx; if (!ctx || this.muted) { if (ctx) this.nextAt = Math.max(this.nextAt, ctx.currentTime + 1); return; }
    if (this.nextAt > ctx.currentTime + 2) return;
    let t = Math.max(this.nextAt, ctx.currentTime + 0.1); const n = 3 + ((Math.random() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const step = [-2, -1, -1, 1, 1, 2][(Math.random() * 6) | 0]; this.deg = Math.max(0, Math.min(SCALE.length - 1, this.deg + step));
      const last = i === n - 1; if (last) this.deg = [2, 5, 7][(Math.random() * 3) | 0];
      const dur = last ? 3 + Math.random() * 2.5 : 0.9 + Math.random() * 1.8;
      this.note(SCALE[this.deg], t, dur, last ? 0.9 : 0.75 + Math.random() * 0.3); t += dur + (last ? 0 : 0.15 + Math.random() * 0.35);
    }
    this.nextAt = t + 3 + Math.random() * 4;
  }
}
