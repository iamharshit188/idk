import { chordDegrees, degFreq, degreeFor, freqFor, isScore, OCTAVE_MUL, planBar, ROOT_HZ, SCALE_STEPS, SCORE_DEFS, taper, typedFreq, type ScoreKey } from '@/lib/audio/music';
import type { AmbienceId, InstrumentId, ScaleId, ScoreId } from '@/engine/config/settings';

export interface SoundCfg { sound: boolean; volume: number; instrument: InstrumentId; scale: ScaleId; ambience: AmbienceId; sfx: boolean; score: ScoreId; /** a note for every key (default on) */ typing?: boolean; /** the score plays (default on); false pauses it without losing the choice */ music?: boolean }
type Ctx = BaseAudioContext;
const AMB_LEVEL: Partial<Record<AmbienceId, number>> = { drone: 0.4, birds: 2.4, night: 2.4 };
const rand = (a: number, b: number) => a + Math.random() * (b - a);
interface Running { id: string; stop: () => void }
interface ScoreRun extends Running { id: ScoreKey; bar: number; next: number; chords: { t: number; bar: number }[] }

/**
 * Typing instruments, event sounds, a generative score and looping ambience, all synthesised (no audio files). Browser only.
 * Signal path: voices -> master -> soft low-pass -> compressor; voices also feed a generated hall reverb whose return is high-passed.
 * Pass a context factory to drive it from an OfflineAudioContext (used by the audio verification script).
 */
export class Sound {
  on = false; volume = 0.6; instrument: InstrumentId = 'keys'; scale: ScaleId = 'penta'; ambience: AmbienceId = 'off'; sfx = true; score: ScoreId = 'off'; typing = true; music = true;
  private ctx: Ctx | null = null; private master!: GainNode; private send!: GainNode; private ambBus!: GainNode; private scoreBus!: GainNode; private echo!: GainNode; private noise: AudioBuffer | null = null;
  private amb: Running | null = null; private sc: ScoreRun | null = null; private last = 0; private seed = 1 + Math.floor(Math.random() * 9999);
  /** reverb send of each score run, so fading a run also fades what it feeds the hall */
  private sends = new WeakMap<AudioNode, AudioNode>();
  private muted = false; private nap: ReturnType<typeof setTimeout> | null = null;
  /** a context that has nothing to play is suspended after its reverb tail has died, and woken by ensure() */
  private rest() { if (this.nap) { clearTimeout(this.nap); this.nap = null; } if (this.active || !this.ctx || this.factory) return; this.nap = setTimeout(() => { if (!this.active && this.ctx instanceof AudioContext && this.ctx.state === 'running') void this.ctx.suspend(); }, 4500); }
  constructor(private factory?: () => Ctx) {}
  private get active() { return this.on && !this.muted; }
  private level() { return this.active ? 0.85 * taper(this.volume, 0.6) : 0; }
  /** silence everything (used while another mode, like Kinetic, owns the speakers); settings are kept */
  mute(m: boolean) { if (m === this.muted) return; this.muted = m; if (this.ctx) { this.master.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.05); if (this.active) this.ensure(); this.syncAmbience(); this.syncScore(); this.rest(); } }
  configure(c: SoundCfg) {
    const was = this.on; this.on = c.sound; this.volume = c.volume; this.instrument = c.instrument; this.scale = c.scale; this.ambience = c.ambience; this.sfx = c.sfx; this.score = c.score; this.typing = c.typing ?? true; this.music = c.music ?? true;
    if (this.ctx) { this.master.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.05); if (this.active) this.ensure(); this.syncAmbience(); this.syncScore(); this.rest(); }
    else if (this.on && !was) this.ensure();
  }
  private ensure(): Ctx | null {
    if (!this.ctx) {
      let c: Ctx;
      if (this.factory) c = this.factory();
      else {
        if (typeof window === 'undefined') return null;
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!AC) return null;
        c = new AC();
      }
      this.master = c.createGain(); this.master.gain.value = this.level();
      const tone = c.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 8200; tone.Q.value = 0.4;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -22; comp.knee.value = 18; comp.ratio.value = 6; comp.attack.value = 0.012; comp.release.value = 0.35;
      this.master.connect(tone).connect(comp).connect(c.destination);
      const conv = c.createConvolver(); conv.buffer = this.hall(c); this.send = c.createGain(); this.send.gain.value = 0.42;
      const wetHp = c.createBiquadFilter(); wetHp.type = 'highpass'; wetHp.frequency.value = 200; const wet = c.createGain(); wet.gain.value = 0.9;
      this.send.connect(conv).connect(wetHp).connect(wet).connect(this.master);
      this.ambBus = c.createGain(); this.ambBus.gain.value = 0.5; this.ambBus.connect(this.master);
      this.scoreBus = c.createGain(); this.scoreBus.gain.value = 0.55; this.scoreBus.connect(this.master);
      // slow tape-style echo for the score: delay -> dark filter -> feedback, returned to the mix and the hall
      this.echo = c.createGain(); this.echo.gain.value = 0; const dl = c.createDelay(2), fb = c.createGain(), elp = this.lp(c, 2300, 0.3); dl.delayTime.value = 0.54; fb.gain.value = 0.38;
      this.scoreBus.connect(this.echo).connect(dl).connect(elp); elp.connect(fb).connect(dl); elp.connect(this.master); elp.connect(this.send);
      this.ctx = c;
    }
    if (!this.factory && this.ctx instanceof AudioContext && this.ctx.state === 'suspended') void this.ctx.resume().then(() => { this.syncAmbience(); this.syncScore(); }, () => { /* blocked until a gesture */ });
    return this.ctx;
  }
  /** generated hall: 22 ms pre-delay, ~4 s tail that darkens as it decays, decorrelated left/right */
  private hall(c: Ctx) {
    const sr = c.sampleRate, len = Math.floor(sr * 4), pre = Math.floor(sr * 0.022), ir = c.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = pre; i < len; i++) {
        const t = (i - pre) / sr, env = Math.exp(-t * 1.5) * (1 - Math.exp(-t * 45)), a = 0.5 - 0.44 * Math.min(1, t / 2.2);
        lp += ((Math.random() * 2 - 1) - lp) * a; d[i] = lp * env * 1.6;
      }
    }
    return ir;
  }
  /** call from a user gesture so saved sound settings can start (browsers block audio before one) */
  unlock() { if (this.active) { this.ensure(); this.syncAmbience(); this.syncScore(); } }
  private out(c: Ctx, g: AudioNode, wet = 1, bus: AudioNode = this.master) { g.connect(bus); if (wet) { const s = c.createGain(); s.gain.value = wet; g.connect(s).connect(this.sends.get(bus) ?? this.send); } }
  private env(c: Ctx, t: number, a: number, peak: number, d: number) { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return g; }
  private osc(c: Ctx, type: OscillatorType, f: number, t: number, dur: number) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); o.stop(t + dur); return o; }
  private noiseBuf(c: Ctx) { if (!this.noise || this.noise.sampleRate !== c.sampleRate) { const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = b; } return this.noise; }
  private lp(c: Ctx, f: number, q = 0.5) { const n = c.createBiquadFilter(); n.type = 'lowpass'; n.frequency.value = f; n.Q.value = q; return n; }
  /** a short soft tick, the felt/finger sound under a struck or plucked tone */
  private tick(c: Ctx, t: number, level: number, cutoff: number, bus: AudioNode) {
    const s = c.createBufferSource(); s.buffer = this.noiseBuf(c); const g = this.env(c, t, 0.002, level, 0.035); s.connect(this.lp(c, cutoff)).connect(g).connect(bus); s.start(t, Math.random()); s.stop(t + 0.06);
  }

  /** one note of the chosen instrument; delay is seconds from now */
  voice(f: number, inst: InstrumentId = this.instrument, delay = 0, gain = 1, bus: AudioNode = this.master) {
    const c = this.ensure(); if (!c || !this.active) return; this.voiceAt(c, f, inst, c.currentTime + delay, gain, bus);
  }
  private voiceAt(c: Ctx, f: number, inst: InstrumentId, t: number, gain: number, bus: AudioNode) {
    switch (inst) {
      case 'keys': { // felt piano: soft attack, partials that die at different rates, a filter that closes as the note rings
        const lp = this.lp(c, Math.min(5200, 900 + f * 4)); lp.frequency.setValueAtTime(Math.min(5200, 900 + f * 4), t); lp.frequency.exponentialRampToValueAtTime(Math.max(500, f * 1.6), t + 1.6);
        const sum = c.createGain(); sum.gain.value = 1; lp.connect(sum);
        const parts: [number, number, number, OscillatorType, number][] = [[1, 0.22, 3.4, 'sine', 0], [1, 0.12, 3, 'triangle', 5], [2, 0.075, 1.7, 'sine', 0], [3, 0.026, 0.8, 'sine', 3], [0.5, 0.03, 1.4, 'sine', 0]];
        for (const [m, a, d, ty, det] of parts) { const e = this.env(c, t, 0.007, a * gain, d), o = this.osc(c, ty, f * m, t, d + 0.1); o.detune.value = det; o.connect(e).connect(lp); }
        this.tick(c, t, 0.05 * gain, 380, sum); this.out(c, sum, 0.85, bus); break;
      }
      case 'marimba': { const g = this.env(c, t, 0.004, 0.34 * gain, 0.55), h = this.env(c, t, 0.002, 0.1 * gain, 0.1), s = c.createGain(); this.osc(c, 'sine', f, t, 0.7).connect(g).connect(s); this.osc(c, 'sine', f * 4, t, 0.2).connect(h).connect(s); this.tick(c, t, 0.06 * gain, 900, s); this.out(c, s, 0.55, bus); break; }
      case 'harp': { const g = this.env(c, t, 0.004, 0.32 * gain, 2), lp = this.lp(c, Math.min(6000, f * 5)); lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 1.2), t + 1.1); const s = c.createGain(); this.osc(c, 'triangle', f, t, 2.1).connect(lp).connect(g).connect(s); const h = this.env(c, t, 0.003, 0.08 * gain, 0.9); this.osc(c, 'sine', f * 2, t, 1).connect(h).connect(s); this.tick(c, t, 0.04 * gain, 1800, s); this.out(c, s, 0.9, bus); break; }
      case 'bells': { const g = this.env(c, t, 0.004, 0.2 * gain, 3), m = this.osc(c, 'sine', f * 2, t, 3.1), mg = c.createGain(); mg.gain.setValueAtTime(f * 0.9, t); mg.gain.exponentialRampToValueAtTime(0.01, t + 1.2); const car = this.osc(c, 'sine', f, t, 3.1); m.connect(mg).connect(car.frequency); car.connect(g); this.out(c, g, 1.2, bus); break; }
      case 'music': { const g = this.env(c, t, 0.003, 0.2 * gain, 1.5), h = this.env(c, t, 0.002, 0.07 * gain, 0.22), s = c.createGain(); this.osc(c, 'sine', f, t, 1.6).connect(g).connect(s); this.osc(c, 'sine', f * 2.76, t, 0.3).connect(h).connect(s); this.tick(c, t, 0.025 * gain, 3500, s); this.out(c, s, 1, bus); break; }
      case 'kalimba': { const g = this.env(c, t, 0.003, 0.3 * gain, 1.5), h = this.env(c, t, 0.002, 0.1 * gain, 0.16), s = c.createGain(); this.osc(c, 'sine', f, t, 1.6).connect(g).connect(s); this.osc(c, 'sine', f * 5.4, t, 0.2).connect(h).connect(s); this.tick(c, t, 0.07 * gain, 700, s); this.out(c, s, 0.8, bus); break; }
      case 'glass': { // glass harmonica: slow bloom, long release, faint vibrato
        const g = this.env(c, t, 0.22, 0.17 * gain, 2.6), s = c.createGain(); const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 4.6; vg.gain.value = f * 0.0035; v.start(t); v.stop(t + 3.1);
        for (const [m, a] of [[1, 1], [2, 0.28], [3, 0.08]] as const) { const o = this.osc(c, 'sine', f * m, t, 3.1), ga = c.createGain(); ga.gain.value = a; vg.connect(o.frequency); o.connect(ga).connect(g); }
        g.connect(s); this.out(c, s, 1.3, bus); break;
      }
      case 'pad': this.padAt(c, f, t, 2.4, gain, bus); break;
      case 'drops': { const g = this.env(c, t, 0.003, 0.26 * gain, 0.34), o = this.osc(c, 'sine', f * 0.7, t, 0.45); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.1); o.connect(g); this.out(c, g, 1, bus); break; }
    }
  }
  /** slow chord layer: two detuned voices through a dark filter */
  private padAt(c: Ctx, f: number, t: number, dur: number, gain: number, bus: AudioNode) {
    const g = c.createGain(), peak = 0.042 * gain, att = Math.min(1.8, dur * 0.45); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + att); g.gain.setValueAtTime(peak, t + Math.max(att, dur - 1.6)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.6);
    const lp = this.lp(c, 820, 0.3); for (const [ty, m, det] of [['sine', 1, 0], ['triangle', 1, 6], ['triangle', 1, -6], ['sine', 2, 0]] as const) { const o = this.osc(c, ty, f * m, t, dur + 0.7); o.detune.value = det; const ga = c.createGain(); ga.gain.value = m === 2 ? 0.25 : 1; o.connect(ga).connect(lp); }
    lp.connect(g); this.out(c, g, 1.5, bus);
  }
  private bassAt(c: Ctx, f: number, t: number, dur: number, gain: number, bus: AudioNode) { const g = this.env(c, t, 0.08, 0.11 * gain, dur); this.osc(c, 'sine', f, t, dur + 0.2).connect(g); this.out(c, g, 0.3, bus); }

  private activeScore(): ScoreRun | null { return this.active && this.sc ? this.sc : null; }
  private barNow(): number { const s = this.sc, c = this.ctx; if (!s || !c) return 0; let b = s.chords.length ? s.chords[0].bar : 0; for (const k of s.chords) if (k.t <= c.currentTime + 0.05) b = k.bar; return b; }
  /** note for a typed character; fast typing is gently thinned so it stays musical */
  note(ch: string) {
    if (!this.active || !this.typing) return; const now = performance.now(); if (now - this.last < 28) return; this.last = now;
    if (ch === ' ') { if (this.sfx) this.chime(); return; }
    const sc = this.activeScore();
    if (sc) this.voice(typedFreq(sc.id, this.barNow(), ch) * OCTAVE_MUL[this.instrument] / 2);
    else this.voice(freqFor(this.scale, degreeFor(ch, this.scale)) * OCTAVE_MUL[this.instrument]);
  }
  /** two soft bell tones for a space; in a score they are tones of the current chord */
  private chime() {
    const sc = this.activeScore();
    if (sc) { const def = SCORE_DEFS[sc.id], d = chordDegrees(def, this.barNow()).map(x => ((x % 7) + 7) % 7 + 14); this.voice(degFreq(def, d[0]), 'bells', 0, 0.55); this.voice(degFreq(def, d[2]), 'bells', 0.08, 0.4); return; }
    const r = ROOT_HZ * 4, st = SCALE_STEPS[this.scale]; this.voice(r, 'bells', 0, 0.6); this.voice(r * Math.pow(2, (st[Math.min(2, st.length - 1)] + 7) / 12) / 1.5, 'bells', 0.08, 0.4);
  }
  /** an ascending run of the current chord (or a plain triad when there is no score) */
  private arp(): number[] {
    const sc = this.activeScore(); if (sc) { const def = SCORE_DEFS[sc.id]; return chordDegrees(def, this.barNow()).map(x => ((x % 7) + 7) % 7 + 7).sort((a, b) => a - b).concat(0).slice(0, 4).map((d, i) => degFreq(def, i === 3 ? d + 14 : d)); }
    return [0, 4, 7, 12].map(s => ROOT_HZ * 2 * Math.pow(2, s / 12));
  }
  /** event sounds: soft, short, never louder than the music */
  event(kind: 'wither' | 'clear' | 'plant' | 'visitor' | 'preview') {
    if (!this.active) return; const c = this.ensure(); if (!c) return;
    if (kind === 'preview') { const m = OCTAVE_MUL[this.instrument]; [0, 2, 4].forEach((d, i) => this.voice(freqFor(this.scale, d + 3) * m, this.instrument, i * 0.16)); return; }
    if (!this.sfx) return; const t = c.currentTime;
    if (kind === 'wither') { const g = this.env(c, t, 0.01, 0.1, 0.4), o = this.osc(c, 'sine', 392, t, 0.5); o.frequency.exponentialRampToValueAtTime(196, t + 0.35); o.connect(this.lp(c, 900)).connect(g); this.out(c, g, 0.7); }
    else if (kind === 'clear') { const g = this.env(c, t, 0.04, 0.09, 1), s = c.createBufferSource(); s.buffer = this.noiseBuf(c); const f = this.lp(c, 2400, 0.7); f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(180, t + 0.95); s.connect(f).connect(g); s.start(t, Math.random()); s.stop(t + 1.1); this.out(c, g, 0.9); }
    else if (kind === 'plant') this.arp().forEach((f, i) => this.voice(f, 'harp', i * 0.07, 0.75));
    else { const a = this.arp(); this.voice(a[1] * 2, 'bells', 0, 0.45); this.voice(a[2] * 2, 'bells', 0.1, 0.32); }
  }

  // ---- generative score ----
  /** schedule `bars` bars of a score starting at absolute time t0 (used by the player and by offline rendering) */
  schedulePlan(id: ScoreKey, from: number, bars: number, t0: number, bus?: AudioNode): number {
    const c = this.ensure(); if (!c) return t0; const def = SCORE_DEFS[id], out = bus ?? this.scoreBus; let t = t0;
    for (let b = from; b < from + bars; b++) {
      for (const e of planBar(id, b, this.seed)) {
        const at = t + e.at;
        if (e.part === 'pad') this.padAt(c, e.f, at, e.dur, def.pad, out);
        else if (e.part === 'bass') this.bassAt(c, e.f, at, e.dur, 1, out);
        else this.voiceAt(c, e.f, def.voice, at, e.vel * 0.9, out);
      }
      this.sc?.chords.push({ t, bar: b }); t += def.bar;
    }
    if (this.sc) while (this.sc.chords.length > 8) this.sc.chords.shift();
    return t;
  }
  private syncScore() {
    const want: ScoreKey | null = this.active && this.music && isScore(this.score) ? this.score : null;
    if (this.sc && this.sc.id === want) return;
    if (this.sc) { this.sc.stop(); this.sc = null; }
    if (!want || !this.ctx || (!this.factory && (this.ctx as AudioContext).state !== 'running')) return;
    // each run has its own bus: a stopped run stays silent for good, even the notes it had already scheduled
    const c = this.ctx, bus = c.createGain(), wet = c.createGain(); bus.connect(this.scoreBus); wet.connect(this.send); this.sends.set(bus, wet);
    const run: ScoreRun = { id: want, bar: 0, next: c.currentTime + 0.5, chords: [], stop: () => { clearInterval(timer); const t = c.currentTime; for (const g of [bus, wet]) { this.hold(g.gain, t); g.gain.setTargetAtTime(0.0001, t, 0.4); } this.echo.gain.setTargetAtTime(0, t, 0.3); setTimeout(() => { bus.disconnect(); wet.disconnect(); }, 3000); } };
    this.sc = run; this.echo.gain.setTargetAtTime(SCORE_DEFS[want].echo, c.currentTime, 0.4);
    for (const g of [bus, wet]) { g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.setTargetAtTime(1, c.currentTime + 0.2, 1.2); }
    const pump = () => { if (this.sc !== run) return; while (run.next < c.currentTime + 2.5) { run.next = this.schedulePlan(run.id, run.bar, 1, run.next, bus); run.bar++; } };
    const timer = setInterval(pump, 400); pump();
  }

  /** drop what is scheduled on a level but stay at the value it has reached */
  private hold(p: AudioParam, t: number) { if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); } }

  // ---- ambience ----
  private syncAmbience() {
    const want = this.active ? this.ambience : 'off';
    if (this.amb && this.amb.id === want) return;
    if (this.amb) { this.amb.stop(); this.amb = null; }
    if (want === 'off' || !this.ctx || (!this.factory && (this.ctx as AudioContext).state !== 'running')) return;
    this.amb = this.startAmbience(this.ctx, want);
  }
  private startAmbience(c: Ctx, id: AmbienceId): Running {
    const bus = c.createGain(), nodes: AudioScheduledSourceNode[] = [], timers: ReturnType<typeof setInterval>[] = [], t0 = c.currentTime;
    bus.gain.setValueAtTime(0.0001, t0); bus.gain.exponentialRampToValueAtTime(AMB_LEVEL[id] ?? 1, t0 + 2.5); bus.connect(this.ambBus);
    const noise = (): AudioBufferSourceNode => { const s = c.createBufferSource(); s.buffer = this.noiseBuf(c); s.loop = true; s.start(); nodes.push(s); return s; };
    const lfo = (rate: number, depth: number, target: AudioParam) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g).connect(target); o.start(); nodes.push(o); };
    const bed = (freq: number, q: number, level: number, type: BiquadFilterType = 'bandpass') => { const f = c.createBiquadFilter(), g = c.createGain(); f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = level; noise().connect(f).connect(g).connect(bus); return g; };
    const blip = (f: number, d: number, lvl: number, sweep = 1.25) => { const t = c.currentTime, g = this.env(c, t, 0.006, lvl, d), o = this.osc(c, 'sine', f, t, d + 0.05); o.frequency.exponentialRampToValueAtTime(f * sweep, t + d); o.connect(g).connect(bus); };
    if (id === 'breeze') { const g = bed(480, 0.5, 0.26); lfo(0.09, 0.13, g.gain); }
    else if (id === 'rain') { bed(1300, 0.3, 0.2, 'highpass'); bed(4600, 0.4, 0.07); timers.push(setInterval(() => blip(rand(1200, 2600), 0.06, 0.028, 0.7), 150)); }
    else if (id === 'birds') {
      const g = bed(480, 0.5, 0.09); lfo(0.08, 0.04, g.gain);
      const phrase = () => { const base = rand(2200, 3800), n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) setTimeout(() => { if (this.amb) blip(base * rand(0.9, 1.15), rand(0.06, 0.12), 0.035, rand(1.1, 1.45)); }, i * rand(100, 170)); };
      timers.push(setInterval(() => { if (Math.random() < 0.55) phrase(); }, 2100));
    }
    else if (id === 'night') {
      const g = bed(400, 0.5, 0.06); lfo(0.06, 0.025, g.gain);
      for (const [f, r] of [[4300, 17], [4650, 21]] as const) { const o = c.createOscillator(), a = c.createGain(), m = c.createOscillator(), md = c.createGain(); o.frequency.value = f; a.gain.value = 0.009; m.type = 'square'; m.frequency.value = r; md.gain.value = 0.009; m.connect(md).connect(a.gain); o.connect(a).connect(bus); o.start(); m.start(); nodes.push(o, m); }
    }
    else if (id === 'sea') { const g = bed(600, 0.4, 0.26, 'lowpass'); lfo(0.12, 0.17, g.gain); bed(2400, 0.3, 0.022, 'highpass'); }
    else if (id === 'drone') {
      const lp = this.lp(c, 560, 0.3); const g = c.createGain(); g.gain.value = 0.2; lp.connect(g).connect(bus); lfo(0.07, 0.07, g.gain);
      for (const [m, ty, d] of [[1, 'sine', 0], [1.498, 'triangle', 4], [2, 'sine', -5], [3.0, 'sine', 3]] as const) { const o = c.createOscillator(); o.type = ty; o.frequency.value = ROOT_HZ * m; o.detune.value = d; o.connect(lp); o.start(); nodes.push(o); }
    }
    return { id, stop: () => { const t = c.currentTime; this.hold(bus.gain, t); bus.gain.setTargetAtTime(0.0001, t, 0.5); timers.forEach(clearInterval); setTimeout(() => { nodes.forEach(n => { try { n.stop(); } catch { /* already stopped */ } }); bus.disconnect(); }, 2500); } };
  }
  dispose() { this.amb?.stop(); this.amb = null; this.sc?.stop(); this.sc = null; if (this.ctx && 'close' in this.ctx) void (this.ctx as AudioContext).close(); this.ctx = null; }
}
