/* The site's music: public/audio/flute.mp3, an original piece for bamboo flute (xiao) with a warm held harmony and a few
   words from a guqin, written and played by scripts/music/make.py. It used to be made live by the browser; a recording
   costs the computer nothing while the film runs. It starts with the first click, very softly, and goes round. */
const VOL = 0.5;

export class Flute {
  private el: HTMLAudioElement | null = null; private muted = false; private turn = 0;

  start() {
    if (this.el) return;
    const el = new Audio('audio/flute.mp3'); this.el = el; el.loop = true; el.volume = 0;
    if (!this.muted) this.play(4000);
  }
  setMuted(m: boolean) { this.muted = m; if (!this.el) return; if (m) this.fade(0, 1200); else this.play(1500); }

  private play(ms: number) { this.el!.play().then(() => this.fade(this.muted ? 0 : VOL, ms)).catch(() => { /* the browser said no: the film goes on in silence */ }); }
  private fade(to: number, ms: number) {
    const el = this.el!, from = el.volume, t0 = performance.now(), mine = ++this.turn;
    const step = () => {
      if (mine !== this.turn) return; // a newer fade took over
      const k = Math.min(1, (performance.now() - t0) / ms); el.volume = from + (to - from) * k;
      if (k < 1) requestAnimationFrame(step); else if (!to) el.pause(); // an iPhone ignores the volume, so silence is a pause
    };
    step();
  }
}
