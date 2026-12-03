/** Pentatonic note per key (WebAudio, created lazily on first user gesture). */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
export class Sound {
  private ctx: AudioContext | null = null; on = false;
  private ensure() { if (!this.ctx) { const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!AC) return null; this.ctx = new AC(); } if (this.ctx.state === 'suspended') void this.ctx.resume(); return this.ctx; }
  note(ch: string) {
    if (!this.on) return; const c = this.ensure(); if (!c) return;
    const n = SCALE[(ch.codePointAt(0) || 0) % SCALE.length], f = 261.63 * Math.pow(2, n / 12), t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.75);
  }
  soft() { if (!this.on) return; const c = this.ensure(); if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.18); g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.22); }
}
