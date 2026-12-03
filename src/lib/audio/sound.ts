import { degreeFor, freqFor, OCTAVE_MUL, ROOT_HZ, SCALE_STEPS } from '@/lib/audio/music';
import type { AmbienceId, InstrumentId, ScaleId } from '@/engine/config/settings';

export interface SoundCfg { sound: boolean; volume: number; instrument: InstrumentId; scale: ScaleId; ambience: AmbienceId; sfx: boolean }
type Ctx = AudioContext;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Typing instruments, event sounds and looping ambience, all synthesised (no audio files). Browser only. */
export class Sound {
  on = false; volume = 0.6; instrument: InstrumentId = 'keys'; scale: ScaleId = 'penta'; ambience: AmbienceId = 'off'; sfx = true;
  private ctx: Ctx | null = null; private master!: GainNode; private send!: GainNode; private ambBus!: GainNode; private noise: AudioBuffer | null = null;
  private amb: { id: AmbienceId; stop: () => void } | null = null; private last = 0;
  configure(c: SoundCfg) {
    const was = this.on; this.on = c.sound; this.volume = c.volume; this.instrument = c.instrument; this.scale = c.scale; this.ambience = c.ambience; this.sfx = c.sfx;
    if (this.ctx) { this.master.gain.setTargetAtTime(this.on ? 0.9 * this.volume : 0, this.ctx.currentTime, 0.05); this.syncAmbience(); }
    else if (this.on && !was) this.ensure();
  }
  private ensure(): Ctx | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!AC) return null;
      const c = new AC(), comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
      this.master = c.createGain(); this.master.gain.value = this.on ? 0.9 * this.volume : 0; this.master.connect(comp).connect(c.destination);
      const conv = c.createConvolver(), len = Math.floor(c.sampleRate * 1.9), ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
      conv.buffer = ir; this.send = c.createGain(); this.send.gain.value = 0.3; this.send.connect(conv).connect(this.master);
      this.ambBus = c.createGain(); this.ambBus.gain.value = 0.5; this.ambBus.connect(this.master);
      this.ctx = c;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }
  /** call from a user gesture so saved sound settings can start (browsers block audio before one) */
  unlock() { if (this.on) { this.ensure(); this.syncAmbience(); } }
  private out(c: Ctx, g: AudioNode, wet = 1) { g.connect(this.master); if (wet) { const s = c.createGain(); s.gain.value = wet; g.connect(s).connect(this.send); } }
  private env(c: Ctx, t: number, a: number, peak: number, d: number) { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return g; }
  private osc(c: Ctx, type: OscillatorType, f: number, t: number, dur: number) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); o.stop(t + dur); return o; }

  /** one note of the chosen instrument */
  voice(f: number, inst: InstrumentId = this.instrument, delay = 0, gain = 1) {
    const c = this.ensure(); if (!c || !this.on) return; const t = c.currentTime + delay;
    switch (inst) {
      case 'marimba': { const g = this.env(c, t, 0.004, 0.32 * gain, 0.42); this.osc(c, 'sine', f, t, 0.5).connect(g); const h = this.env(c, t, 0.002, 0.12 * gain, 0.09); this.osc(c, 'sine', f * 4, t, 0.2).connect(h); this.out(c, g, 0.5); this.out(c, h, 0.2); break; }
      case 'harp': { const g = this.env(c, t, 0.003, 0.3 * gain, 1.3), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(8000, f * 7), t); lp.frequency.exponentialRampToValueAtTime(f * 1.4, t + 0.6); this.osc(c, 'sawtooth', f, t, 1.4).connect(lp).connect(g); this.out(c, g, 0.9); break; }
      case 'bells': { const g = this.env(c, t, 0.004, 0.2 * gain, 2.3), m = this.osc(c, 'sine', f * 3.5, t, 2.4), mg = c.createGain(); mg.gain.setValueAtTime(f * 1.3, t); mg.gain.exponentialRampToValueAtTime(0.01, t + 1.6); const car = this.osc(c, 'sine', f, t, 2.4); m.connect(mg).connect(car.frequency); car.connect(g); this.out(c, g, 1.2); break; }
      case 'music': { const g = this.env(c, t, 0.003, 0.2 * gain, 1.1), h = this.env(c, t, 0.002, 0.08 * gain, 0.18); this.osc(c, 'sine', f, t, 1.2).connect(g); this.osc(c, 'sine', f * 2.76, t, 0.3).connect(h); this.out(c, g, 0.9); this.out(c, h, 0.5); break; }
      case 'pad': { const g = this.env(c, t, 0.16, 0.13 * gain, 1.7), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; for (const d of [-7, 7]) { const o = this.osc(c, 'sawtooth', f, t, 2); o.detune.value = d; o.connect(lp); } lp.connect(g); this.out(c, g, 1.4); break; }
      case 'drops': { const g = this.env(c, t, 0.003, 0.28 * gain, 0.3), o = this.osc(c, 'sine', f * 0.7, t, 0.4); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.1); o.connect(g); this.out(c, g, 1); break; }
      default: { const g = this.env(c, t, 0.008, 0.26 * gain, 0.95); this.osc(c, 'triangle', f, t, 1.1).connect(g); const h = this.env(c, t, 0.01, 0.07 * gain, 0.5); this.osc(c, 'sine', f * 2, t, 0.6).connect(h); this.out(c, g, 0.7); this.out(c, h, 0.5); }
    }
  }
  /** note for a typed character; fast typing is gently thinned so it stays musical */
  note(ch: string) {
    if (!this.on) return; const now = performance.now(); if (now - this.last < 28) return; this.last = now;
    if (ch === ' ') { if (this.sfx) this.chime(); return; }
    this.voice(freqFor(this.scale, degreeFor(ch, this.scale)) * OCTAVE_MUL[this.instrument]);
  }
  private chime() { const r = ROOT_HZ * 4, st = SCALE_STEPS[this.scale]; this.voice(r, 'bells', 0, 0.8); this.voice(r * Math.pow(2, (st[Math.min(2, st.length - 1)] + 7) / 12) / 1.5, 'bells', 0.07, 0.5); }
  /** event sounds */
  event(kind: 'wither' | 'clear' | 'plant' | 'visitor' | 'preview') {
    if (!this.on) return; const c = this.ensure(); if (!c) return;
    if (kind === 'preview') { const st = SCALE_STEPS[this.scale], m = OCTAVE_MUL[this.instrument]; [0, 2, 4].forEach((d, i) => this.voice(freqFor(this.scale, Math.min(d + 3, st.length * 3)) * m, this.instrument, i * 0.11)); return; }
    if (!this.sfx) return; const t = c.currentTime;
    if (kind === 'wither') { const g = this.env(c, t, 0.005, 0.12, 0.22), o = this.osc(c, 'sine', 420, t, 0.3); o.frequency.exponentialRampToValueAtTime(140, t + 0.2); o.connect(g); this.out(c, g, 0.5); }
    else if (kind === 'clear') { const g = this.env(c, t, 0.01, 0.1, 0.7), o = this.osc(c, 'triangle', 700, t, 0.8); o.frequency.exponentialRampToValueAtTime(110, t + 0.6); o.connect(g); this.out(c, g, 0.8); }
    else if (kind === 'plant') { [0, 4, 7, 12].forEach((s, i) => this.voice(ROOT_HZ * 4 * Math.pow(2, s / 12), 'harp', i * 0.06, 0.9)); }
    else { this.voice(ROOT_HZ * 8, 'bells', 0, 0.55); this.voice(ROOT_HZ * 8 * 1.498, 'bells', 0.09, 0.4); }
  }

  // ---- ambience ----
  private noiseBuf(c: Ctx) { if (!this.noise) { const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = b; } return this.noise; }
  private syncAmbience() {
    const want = this.on ? this.ambience : 'off';
    if (this.amb && this.amb.id === want) return;
    if (this.amb) { this.amb.stop(); this.amb = null; }
    if (want === 'off' || !this.ctx || this.ctx.state !== 'running') return;
    this.amb = this.startAmbience(this.ctx, want);
  }
  private startAmbience(c: Ctx, id: AmbienceId) {
    const bus = c.createGain(), nodes: AudioScheduledSourceNode[] = [], timers: ReturnType<typeof setInterval>[] = [], t0 = c.currentTime;
    bus.gain.setValueAtTime(0.0001, t0); bus.gain.exponentialRampToValueAtTime(1, t0 + 2); bus.connect(this.ambBus);
    const noise = (): AudioBufferSourceNode => { const s = c.createBufferSource(); s.buffer = this.noiseBuf(c); s.loop = true; s.start(); nodes.push(s); return s; };
    const lfo = (rate: number, depth: number, target: AudioParam) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(target); o.start(); nodes.push(o); };
    const bed = (freq: number, q: number, level: number, type: BiquadFilterType = 'bandpass') => { const f = c.createBiquadFilter(), g = c.createGain(); f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = level; noise().connect(f).connect(g).connect(bus); return g; };
    const blip = (f: number, d: number, lvl: number, sweep = 1.25) => { const t = c.currentTime, g = this.env(c, t, 0.006, lvl, d), o = this.osc(c, 'sine', f, t, d + 0.05); o.frequency.exponentialRampToValueAtTime(f * sweep, t + d); o.connect(g).connect(bus); };
    if (id === 'breeze') { const g = bed(520, 0.5, 0.3); lfo(0.11, 0.16, g.gain); }
    else if (id === 'rain') { bed(1400, 0.3, 0.26, 'highpass'); bed(5200, 0.4, 0.1); timers.push(setInterval(() => blip(rand(1400, 3000), 0.05, 0.035, 0.7), 140)); }
    else if (id === 'birds') {
      const g = bed(500, 0.5, 0.1); lfo(0.09, 0.05, g.gain);
      const phrase = () => { const base = rand(2300, 4300), n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) setTimeout(() => { if (this.amb) blip(base * rand(0.9, 1.15), rand(0.05, 0.11), 0.045, rand(1.1, 1.5)); }, i * rand(90, 150)); };
      timers.push(setInterval(() => { if (Math.random() < 0.6) phrase(); }, 1700));
    }
    else if (id === 'night') {
      const g = bed(420, 0.5, 0.07); lfo(0.07, 0.03, g.gain);
      for (const [f, r] of [[4300, 17], [4650, 21]] as const) { const o = c.createOscillator(), a = c.createGain(), m = c.createOscillator(), md = c.createGain(); o.frequency.value = f; a.gain.value = 0.012; m.type = 'square'; m.frequency.value = r; md.gain.value = 0.012; m.connect(md).connect(a.gain); o.connect(a).connect(bus); o.start(); m.start(); nodes.push(o, m); }
    }
    else if (id === 'sea') { const g = bed(650, 0.4, 0.3, 'lowpass'); lfo(0.14, 0.2, g.gain); bed(2600, 0.3, 0.03, 'highpass'); }
    else if (id === 'drone') {
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 650; const g = c.createGain(); g.gain.value = 0.22; lp.connect(g).connect(bus); lfo(0.08, 0.08, g.gain);
      for (const [m, ty, d] of [[1, 'sine', 0], [1.498, 'triangle', 4], [2, 'sine', -5], [3.0, 'triangle', 3]] as const) { const o = c.createOscillator(); o.type = ty; o.frequency.value = ROOT_HZ * m; o.detune.value = d; o.connect(lp); o.start(); nodes.push(o); }
    }
    return { id, stop: () => { const t = c.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setTargetAtTime(0.0001, t, 0.4); timers.forEach(clearInterval); setTimeout(() => { nodes.forEach(n => { try { n.stop(); } catch { /* already stopped */ } }); bus.disconnect(); }, 2000); } };
  }
  dispose() { this.amb?.stop(); this.amb = null; void this.ctx?.close(); this.ctx = null; }
}
