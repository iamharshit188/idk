import { CanvasBackend } from '@/engine/draw/backend';
import { Ambient, Fauna } from '@/engine/draw/fauna';
import { drawBackground, Renderer, STATIC_BG } from '@/engine/draw/render';
import { MAX_LETTERS, Scene } from '@/engine/garden/scene';
import { drawPlanted, grownAt, type Planted, type PlantedRel } from '@/engine/garden/planted';
import { resolvePalette } from '@/engine/config/theme';
import type { FontStore } from '@/engine/core/fonts';
import type { Settings } from '@/engine/config/settings';
import { Sound } from '@/lib/audio/sound';
import { loadFont } from '@/lib/platform/fonts-client';
import type { LiveClient, LiveMsg } from '@/lib/live/client';
import type { ZenQuote } from '@/engine/zen/quotes';
import { applyEv, History, type RecEv } from '@/lib/app/history';
import { noteSlow } from '@/lib/platform/tier';

export type { Planted, RecEv };
/** lowest backing scale, as a fraction of CSS pixels, when frames are late but script is cheap (raster-bound, e.g. a software canvas) */
export const SCALE_FLOOR = 0.75;
/**
 * One step of the garden's frame governor (pure, so it can be tested), run about once a second.
 * Script-bound (over 11 ms of script a frame): resolution steps down to CSS pixels at most, since fewer pixels barely help script.
 * Raster-bound (frames arrive 1.4x later than the rate allows while script is cheap): it may go a little below CSS pixels.
 * Fast (under 4.5 ms and on time): steps back up. While capped, 1.2x late already counts as raster-bound. Three heavy checks at the floor (over 14 ms, or late) ask for the 30 fps cap; cheap frames (under 7 ms, on time) release it.
 */
export function govern(g: { scale: number; dpr: number; ms: number; gap: number; slowN: number; capped?: boolean }): { scale: number; slowN: number; cap: boolean; release: boolean } {
  // capped (saver or measured slow): a third of frames a vsync late (gap 1.2) already counts, so a resolution raised in a cheap moment comes back down (to CSS pixels; below them only past 1.4)
  const css = Math.min(1, 1 / (g.dpr || 1)), slowJs = g.ms > 11, slowRaster = !slowJs && g.gap > (g.capped ? 1.2 : 1.4), slow = slowJs || slowRaster, floor = slowRaster && g.gap > 1.4 ? css * SCALE_FLOOR : css;
  let scale = g.scale, slowN = g.slowN;
  if (slow && scale > floor + 1e-6) scale = Math.max(floor, scale - 0.25);
  else if (g.ms < 4.5 && g.gap < 1.12 && scale < 1) scale = Math.min(1, scale + 0.125);
  const heavy = g.ms > 14 || g.gap > 1.4; if (heavy && g.scale <= floor + 1e-6) slowN++; else if (!heavy) slowN = 0;
  return { scale, slowN, cap: slowN >= 3, release: !slow && g.ms < 7 && g.gap < 1.15 };
}
/**
 * Minimum ms between drawn frames (pure, so it can be tested). Busy: 12 (every vsync up to about 80 fps). Capped (battery saver, or slow even at the lowest
 * resolution): 30. Quiet (no input for 3 s, nothing moving but the wind): 30, then 46 after 20 s. Quiet and capped: 46, then 66 after 20 s, so an idle weak device
 * draws the slow sway at 15-20 fps instead of spending most of a core on it.
 */
export function frameGate(quiet: boolean, capped: boolean, idleMs: number): number {
  const long = idleMs > 20000;
  if (quiet && capped) return long ? 66 : 46;
  return quiet || capped ? (long ? 46 : 30) : 12;
}
/** what the mouse does on the canvas: summon visitors and plant roses, draw a trail of flowers, or nothing at all */
export type MouseMode = 'play' | 'draw' | 'off';
export interface Peer { x: number; y: number; hidden: boolean; seen: number; ox: number; oy: number }
export interface AppHooks { change?: () => void; toast?: (m: string) => void; /** the planted or drawn flowers changed (never fired by Zen or a replay, whose flowers are borrowed) */ planted?: () => void }

export const QUOTES = ['grow something', 'slow is smooth', 'bloom where you type', 'small things, tended', 'wild and gentle', 'be a garden', 'rooted and reaching', 'soft power', 'make room for spring', 'every word a seed'];

/** Framework-free controller: owns the canvas loop, the scene, input, effects, recording and live peers. */
export class GardenApp {
  scene: Scene; rend = new Renderer(); fauna = new Fauna(); amb = new Ambient(); sound = new Sound();
  W = 0; H = 0; dpr = 1; private g: CanvasRenderingContext2D; private B: CanvasBackend; private raf = 0; private last = 0; private running = false;
  pointer: { x: number; y: number } | null = null; planted: Planted[] = []; peers = new Map<string, Peer>(); live: LiveClient | null = null;
  /** the replay log and the text it starts from (so a replay ends on the garden it began with) */
  rec: RecEv[] = []; private recT0 = 0; private recBase = ''; replaying = false; private replayTimers: ReturnType<typeof setTimeout>[] = [];
  /** text undo/redo: letters of one word, a run of backspaces, a clear, a whole-text replace are one step each */
  hist = new History<string>(100, 60000);
  /** the flowers that go with the text on the other side of the last clear or open, so undoing it brings them back too */
  private swap: { from: string; to: string; p: PlantedRel[] } | null = null;
  private zenKept: PlantedRel[] = [];
  private keyAt = -1e9; private lastSend = 0; zenOn = false; private zenTimer: ReturnType<typeof setTimeout> | null = null; private zenQ = 0;
  reduced = false; frames = 0; shareTyping = false;
  mouse: MouseMode = 'play'; saver = false; private scale = 1;
  /** the person turned the battery saver on or off themselves: the measured cap below never applies then */
  saverChosen = false;
  /** frames stayed slow even at the lowest backing scale: cap at the saver's rate until they get cheap again (never when saverChosen) */
  autoCap = false; private slowN = 0; private ema = 0; private lastAct = 0; private lastDraw = 0; private drawLast: [number, number] | null = null;
  constructor(private canvas: HTMLCanvasElement, public fonts: FontStore, public s: Settings, private hooks: AppHooks = {}) {
    this.g = canvas.getContext('2d', { alpha: true })!; this.B = new CanvasBackend(this.g, fonts); this.B.budget = 7; this.scene = new Scene(fonts, s);
    this.reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.applySound(s);
  }
  private applySound(s: Settings) { this.sound.configure({ sound: s.sound, volume: s.volume, instrument: s.instrument, scale: s.scale, ambience: s.ambience, sfx: s.sfx, score: s.score, typing: s.typing, music: s.music }); }
  now() { return performance.now(); }
  text() { return this.scene.text(); }
  /** replace settings; regenerates plants when the seed/density/font changes (they are baked at birth) */
  update(next: Settings) {
    const prev = this.s, shown = this.scene.s.font, regrow = prev.seed !== next.seed || prev.density !== next.density || prev.habit !== next.habit;
    this.s = next; this.applySound(next);
    // a typeface still downloading has no outlines yet: keep drawing with the one on screen until it arrives
    if (!this.fonts.has(next.font)) {
      this.scene.s = { ...next, font: shown }; if (regrow) this.regrow(true);
      void loadFont(this.fonts, next.font).then(() => { if (this.s.font === next.font && this.fonts.has(next.font)) { this.scene.s = this.s; this.regrow(true); } });
      return;
    }
    this.scene.s = next;
    if (regrow || next.font !== shown) this.regrow(true);
  }
  /** rebuild the garden from its text (same text => same plants); instant=true skips the growth animation */
  regrow(instant = false) {
    const t = this.text(), now = this.now(); this.scene.clear();
    for (const ch of [...t]) this.scene.add(ch, instant ? now - 4000 : now);
    this.scene.relayout(true); this.hooks.change?.();
  }
  setText(t: string, instant = true) { this.scene.clear(); const now = this.now(); for (const ch of [...t].slice(0, MAX_LETTERS)) this.scene.add(ch, instant ? now - 4000 : now); this.scene.relayout(true); this.hooks.change?.(); }
  /** replace the whole garden as one undoable step (opening a saved garden); returns whether there was text to restore */
  load(t: string, instant = false, planted?: readonly PlantedRel[]) {
    const had = this.text(), flowers = this.plantedRel();
    if (had !== t) { this.hist.push(had); this.record({ t: this.now(), k: 's', ch: t }, had); }
    if (planted || flowers.length) { this.swap = { from: t, to: had, p: flowers }; this.setPlanted(planted ?? []); }
    this.setText(t, instant); return !!had.trim() && had !== t;
  }
  /** replace the planted and drawn flowers with saved ones, fully grown */
  setPlanted(list: readonly PlantedRel[]) { this.planted = grownAt(list, this.W || 1, this.H || 1); this.plantedChanged(); }
  private plantedChanged() { if (!this.replaying && !this.zenOn) this.hooks.planted?.(); }
  resize(w: number, h: number, dpr: number) {
    const oW = this.W, oH = this.H;
    this.W = Math.max(1, Math.floor(w)); this.H = Math.max(1, Math.floor(h)); this.dpr = dpr;
    // planted and drawn flowers keep their place in the frame
    if (oW > 1 && oH > 1 && (oW !== this.W || oH !== this.H)) for (const p of this.planted) { p.x *= this.W / oW; p.y *= this.H / oH; }
    this.scene.setSize(this.W, this.H);
    // setting canvas.width wipes it, so redraw before the browser paints
    if (this.fit() && this.running) this.frame(this.now());
  }
  /** backing-store size: device pixel ratio times the adaptive scale (drops when frames run slow, recovers when they get cheap) */
  private fit() { const e = this.dpr * this.scale, w = Math.round(this.W * e), h = Math.round(this.H * e); if (this.canvas.width === w && this.canvas.height === h) return false; this.canvas.width = w; this.canvas.height = h; return true; }
  /** call on any input: the loop runs at full rate for a few seconds after, then relaxes to 30 fps while nothing happens */
  wake() { this.lastAct = this.now(); }
  start() {
    if (this.running) return; this.running = true; this.last = this.now(); this.lastAct = this.last;
    let prevTs = 0;
    const loop = (t: number) => {
      if (!this.running) return; this.raf = requestAnimationFrame(loop);
      const d = t - prevTs; prevTs = t; if (d > 3 && d < 34) this.iv = this.iv ? Math.min(this.iv * 1.002, d) : d; // the display's own frame interval
      const gate = frameGate(this.quiet(t), this.capped, t - this.lastAct); if (t - this.lastDraw < gate) return;
      // how late this frame is against the rate the gate allows: on a software canvas the drawing cost lands in raster after frame() returns, so JS time alone misses it
      const since = t - this.lastDraw, want = this.iv ? this.iv * Math.max(1, Math.ceil((gate - 1) / this.iv)) : gate; if (this.lastDraw && since < 250) this.gap = this.gap * 0.9 + Math.min(3, since / want) * 0.1;
      this.lastDraw = t; const c0 = performance.now(); this.frame(t); this.tune(performance.now() - c0);
    };
    this.raf = requestAnimationFrame(loop);
  }
  /** stop drawing without tearing anything down (another mode is on screen); start() resumes */
  suspend() { this.running = false; cancelAnimationFrame(this.raf); }
  get active() { return this.running; }
  /** a peer whose pointer moved in the last 3 s keeps the loop at full rate; quiet or hidden peers do not */
  private peerLive(t: number) { for (const p of this.peers.values()) if (!p.hidden && (t - p.seen < 3000 || Math.abs(p.x - p.ox) + Math.abs(p.y - p.oy) > 0.5)) return true; return false; }
  private quiet(t: number) { return t - this.lastAct > 3000 && !this.fauna.critters.length && !this.replaying && !this.zenOn && !this.peerLive(t) && !this.planted.some(p => t - p.born < 2600); }
  /** battery saver on, or frames stayed slow at the lowest resolution: 30 fps cap and the lite drawing (leaves without the art finish, sparser ferns) */
  get capped() { return this.saver || (this.autoCap && !this.saverChosen); }
  /** display frame interval (ms) and how late drawn frames arrive against the gate's rate (1 = on time), both measured in the loop */
  private iv = 0; private gap = 1;
  /** backing-scale governor: steps down when frames cost too much script time or arrive late, up when both are comfortably cheap */
  private tune(ms: number) {
    this.ema = this.ema ? this.ema * 0.92 + ms * 0.08 : ms; if (this.frames % 30) return;
    const r = govern({ scale: this.scale, dpr: this.dpr, ms: this.ema, gap: this.gap, slowN: this.slowN, capped: this.capped });
    if (r.scale !== this.scale) { this.scale = r.scale; this.gap = 1; } // applied by the next frame(), which redraws right after resizing
    this.slowN = r.slowN;
    if (r.cap && !this.autoCap) { this.autoCap = true; if (this.ema > 14 || this.gap > 1.4) noteSlow(); } else if (r.release) this.autoCap = false;
  }
  /** a weak device starts at the lowest backing scale (CSS pixels) instead of stepping down to it over the first slow frames; it still steps up when frames are cheap */
  startLow() { this.scale = Math.min(1, 1 / (this.dpr || 1)); this.fit(); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.clearTimers(); this.live?.close(); this.sound.dispose(); }
  private clearTimers() { this.replayTimers.forEach(clearTimeout); this.replayTimers = []; if (this.zenTimer) clearTimeout(this.zenTimer); this.zenTimer = null; }

  // ---- input ----
  /** silent: Zen, Replay and relayed input; it is not recorded, not undoable and never broadcast */
  type(ch: string, remote = false, silent = false) {
    if (!ch) return; const now = this.now(), before = this.text();
    if (ch === ' ' && !before.trim()) return; this.wake();
    if (!this.scene.add(ch, now)) { if (!remote) this.hooks.toast?.(`Garden is full (${MAX_LETTERS} characters)`); return; }
    this.keyAt = now; if (!remote && !silent && !this.fonts.covers(this.scene.s.font, ch)) this.hooks.toast?.(`This typeface cannot draw "${ch}"`); if (!silent) { this.hist.push(before, 'a' + (before.match(/ /g)?.length ?? 0), now); this.record({ t: now, k: 'a', ch }, before); } this.sound.note(ch);
    if (this.broadcasts(remote, silent)) this.live?.send('t', { k: 'a', ch }); this.hooks.change?.();
  }
  backspace(remote = false, silent = false) { this.wake(); const now = this.now(); if (!this.scene.active().length) return; const before = this.text(); this.scene.wither(now); this.keyAt = now; if (!silent) { this.hist.push(before, 'b', now); this.record({ t: now, k: 'b' }, before); } this.sound.event('wither'); if (this.broadcasts(remote, silent)) this.live?.send('t', { k: 'b' }); this.hooks.change?.(); }
  clear(remote = false, silent = false) {
    if (!remote) this.sound.event('clear'); const had = this.text();
    const flowers = this.plantedRel();
    if ((had || flowers.length) && (!silent || remote)) { this.hist.push(had); if (flowers.length) this.swap = { from: '', to: had, p: flowers }; this.hooks.toast?.(remote ? 'Cleared by someone in the room. Ctrl+Z restores' : 'Cleared. Ctrl+Z restores'); }
    if (this.reduced || !this.running) this.scene.clear(); else this.scene.witherAll(this.now()); this.planted = []; this.plantedChanged(); this.fauna.clear(); if (!silent) this.record({ t: this.now(), k: 'x' }, had); if (this.broadcasts(remote, silent)) this.live?.send('t', { k: 'x' }); this.hooks.change?.();
  }
  /** only our own, real keystrokes reach the room: never Zen's quotes, a replay, or letters a peer sent us */
  private broadcasts(remote: boolean, silent: boolean) { return !remote && !silent && this.shareTyping && !this.zenOn && !this.replaying; }
  private record(e: RecEv, before: string) {
    if (this.replaying || this.zenOn) return; if (!this.rec.length) { this.recT0 = e.t; this.recBase = before; }
    this.rec.push({ ...e, t: e.t - this.recT0 }); if (this.rec.length > 600) { const old = this.rec.shift()!; this.recBase = applyEv(this.recBase, old); }
  }
  point(x: number, y: number) {
    if (this.mouse === 'off') { this.leave(); return; } this.wake();
    this.pointer = { x, y }; const n = this.now(); if (n - this.lastSend > 60) { this.lastSend = n; this.live?.send('p', { x: x / this.W, y: y / this.H }); }
    if (this.drawLast) this.drawTo(x, y);
  }
  leave() { this.drawLast = null; if (this.pointer) { this.pointer = null; this.live?.send('p', { h: 1 }); } }
  click(x: number, y: number) { if (this.mouse !== 'play') return; this.wake(); this.sound.event('visitor'); this.fauna.spawn(this.s.critters, x, y, this.W, this.H, this.rend.perch, this.now()); }
  /** primary press: in draw mode it starts a trail, in play mode a double press plants a rose */
  press(x: number, y: number, double: boolean) {
    this.wake(); if (this.mouse === 'off' || this.replaying) return;
    if (this.mouse === 'draw') { this.drawLast = [x, y]; this.sprout(x, y); return; }
    if (double) this.plant(x, y); else this.click(x, y);
  }
  release() { this.drawLast = null; }
  /** drawing: a small flower every few pixels along the drag */
  private drawTo(x: number, y: number) { const l = this.drawLast; if (!l) return; if (Math.hypot(x - l[0], y - l[1]) < Math.max(26, (this.scene.Sd || 100) * 0.11)) return; this.drawLast = [x, y]; this.sprout(x, y); }
  private sprout(x: number, y: number) { this.sound.event('plant'); if (this.planted.length >= 48) this.planted.shift(); const seed = (Math.random() * 1e9) | 0; this.planted.push({ x, y, s: seed, born: this.now(), k: 0.42 + (seed % 100) / 100 * 0.18 }); this.plantedChanged(); }
  plant(x: number, y: number, seed = (Math.random() * 1e9) | 0, remote = false) {
    this.wake(); this.sound.event('plant'); if (this.planted.length >= 40) this.planted.shift(); this.planted.push({ x, y, s: seed, born: this.now() }); this.plantedChanged();
    if (!remote) this.live?.send('r', { x: x / this.W, y: y / this.H, s: seed });
  }
  /** apply a relayed live message */
  onLive(m: LiveMsg & { from: string }) {
    const d = m.d, now = this.now();
    if (m.ev === 'p') { const id = String(d.i || m.from); if (d.h) { const p = this.peers.get(id); if (p) p.hidden = true; return; } const x = Number(d.x) * this.W, y = Number(d.y) * this.H; if (!Number.isFinite(x) || !Number.isFinite(y)) return; const p = this.peers.get(id); if (p) { p.x = x; p.y = y; p.hidden = false; p.seen = now; } else this.peers.set(id, { x, y, ox: x, oy: y, hidden: false, seen: now }); }
    else if (m.ev === 'r') { const x = Number(d.x) * this.W, y = Number(d.y) * this.H; if (Number.isFinite(x) && Number.isFinite(y)) this.plant(x, y, Number(d.s) | 0, true); }
    else if (m.ev === 't') { if (!this.shareTyping || this.zenOn || this.replaying) return; if (d.k === 'a' && typeof d.ch === 'string') this.type(d.ch, true, true); else if (d.k === 'b') this.backspace(true, true); else if (d.k === 'x') this.clear(true, true); }
  }

  // ---- replay & zen ----
  /** re-type the recorded session from the text it started on; ends on the garden it began with. Nothing is saved, recorded or sent meanwhile. */
  replay(onDone?: () => void) {
    if (!this.rec.length || this.replaying) return; const ev = this.rec.slice(), end = this.text(), kept = this.planted; this.replaying = true; this.hist.seal(); this.planted = []; this.setText(this.recBase, true);
    const done = () => { this.clearTimers(); this.replayStop = null; this.replaying = false; this.planted = kept; if (this.text() !== end) this.setText(end, true); else this.hooks.change?.(); onDone?.(); };
    this.replayStop = done;
    let at = 250, prev = 0; // the person's rhythm, with long pauses shortened
    for (const e of ev) { at += Math.min(700, Math.max(0, e.t - prev)); prev = e.t; this.replayTimers.push(setTimeout(() => { if (e.k === 'a') this.type(e.ch!, false, true); else if (e.k === 'b') this.backspace(false, true); else if (e.k === 's') this.setText(e.ch ?? '', false); else this.clear(false, true); }, at)); }
    this.replayTimers.push(setTimeout(done, at + 1500));
  }
  private replayStop: (() => void) | null = null;
  /** end a running replay at once, on the garden it began with */
  stopReplay() { this.replayStop?.(); }
  /** step the text back (or forward) one undo step; false when there is none */
  undo() { if (this.replaying || this.zenOn) return false; const t = this.hist.undo(this.text()); if (t === undefined) return false; this.restore(t); return true; }
  redo() { if (this.replaying || this.zenOn) return false; const t = this.hist.redo(this.text()); if (t === undefined) return false; this.restore(t); return true; }
  /** go to a text from the history: grow or wither the difference when one is a prefix of the other, otherwise regrow it */
  private restore(t: string) {
    const cur = this.text(), now = this.now(), a = [...cur], b = [...t]; this.record({ t: now, k: 's', ch: t }, cur); this.wake(); this.keyAt = now;
    const w = this.swap; if (w && w.from === cur && w.to === t) { this.swap = { from: t, to: cur, p: this.plantedRel() }; this.setPlanted(w.p); }
    if (t.startsWith(cur)) { const n = b.length - a.length; for (const ch of b.slice(a.length)) this.scene.add(ch, n > 1 ? now - 600 : now); if (n > 1) this.scene.settle(a.length); this.hooks.change?.(); }
    else if (cur.startsWith(t)) { for (let i = b.length; i < a.length; i++) this.scene.wither(now); this.hooks.change?.(); }
    else this.setText(t, false);
  }
  zen(on: boolean, onQuote?: (i: number, q: ZenQuote) => void, o: { quotes?: ZenQuote[]; pace?: number } = {}) {
    // the visitor's own flowers step aside while Zen runs, and come back when it ends
    if (on && !this.zenOn) this.zenKept = this.plantedRel();
    const leaving = !on && this.zenOn;
    this.zenOn = on; if (this.zenTimer) clearTimeout(this.zenTimer); this.zenTimer = null;
    if (leaving) this.planted = grownAt(this.zenKept, this.W || 1, this.H || 1);
    if (!on) return;
    this.scene.clear(); this.planted = []; this.zenQ = 0; const list = o.quotes?.length ? o.quotes : [{ text: QUOTES[0] }], pace = Math.max(0.4, Math.min(3, o.pace ?? 1));
    const run = () => {
      if (!this.zenOn) return; const quote = list[this.zenQ % list.length], q = [...quote.text]; onQuote?.(this.zenQ++, quote); let i = 0;
      const typeNext = () => {
        if (!this.zenOn) return;
        if (i < q.length) { this.type(q[i++], false, true); this.zenTimer = setTimeout(typeNext, (150 + Math.random() * 120) / pace); }
        else this.zenTimer = setTimeout(() => { this.fauna.spawn(this.s.critters, this.W * (0.3 + Math.random() * 0.4), this.H * 0.4, this.W, this.H, this.rend.perch, this.now()); this.zenTimer = setTimeout(eraseNext, 6500 / pace); }, 700 / pace);
      };
      const eraseNext = () => { if (!this.zenOn) return; if (this.scene.active().length) { this.backspace(false, true); this.zenTimer = setTimeout(eraseNext, 55 / pace); } else this.zenTimer = setTimeout(run, 600 / pace); };
      typeNext();
    };
    run();
  }

  // ---- frame ----
  private drawPlanted(now: number, C: ReturnType<typeof resolvePalette>) { drawPlanted(this.B, this.planted, now, this.scene.Sd || 100, this.s, C); }
  /** planted and drawn flowers relative to the frame, for exports of another size */
  plantedRel(): PlantedRel[] { const W = this.W || 1, H = this.H || 1; return this.planted.map(p => ({ u: p.x / W, v: p.y / H, s: p.s, k: p.k })); }
  private drawPeers(now: number, C: ReturnType<typeof resolvePalette>) {
    const g = this.g;
    for (const [id, p] of this.peers) {
      const idle = now - p.seen; if (p.hidden || idle > 45000) { if (idle > 45000) this.peers.delete(id); continue; }
      p.ox += (p.x - p.ox) * 0.25; p.oy += (p.y - p.oy) * 0.25;
      g.save(); g.globalAlpha = idle > 8000 ? Math.max(0.15, 1 - (idle - 8000) / 8000) : 1; g.fillStyle = C.flower; g.strokeStyle = C.bg; g.lineWidth = 2;
      g.beginPath(); g.arc(p.ox, p.oy, 6, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
    }
  }
  frame(t: number) {
    const dt = Math.max(0, Math.min(64, t - (this.last || t))); this.last = t; this.frames++; if (this.W) this.fit();
    const s = this.s, g = this.g, B = this.B, sc = this.scene; if (!this.W) return;
    const e = this.dpr * this.scale; g.setTransform(e, 0, 0, e, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, this.W, this.H); B.beginFrame();
    // painting a finished flower costs about what drawing it does, once: give it a third of a usual frame, so a slow device is not left drawing paths for seconds
    B.stillBudget = Math.max(10, this.ema * 0.35);
    sc.step(t, dt); const C = resolvePalette(s);
    if (!s.transparent && STATIC_BG.has(s.bg)) this.drawStaticBg(C, e); else drawBackground(B, s.bg, C, this.W, this.H, t, s.transparent);
    const near = s.lean && this.mouse !== 'off' && !this.reduced && this.pointer ? (() => { const p = this.pointer!; return [p.x, p.y] as [number, number]; }) : undefined;
    this.rend.render(B, t, sc.opts({ face: s.lean && !this.reduced, wind: this.reduced ? 0 : s.wind, boil: s.boil && !this.reduced, near, perchOn: true, lite: this.capped }));
    this.drawPlanted(t, C);
    this.fauna.draw(B, t, sc.Sd, C, this.W, this.H, this.rend.perch, s.finish === 'real');
    if (!this.reduced) { this.amb.update(s.ambient, dt, this.W, this.H, this.rend.perch, t); this.amb.draw(B, s.ambient, C, t, s.finish === 'real'); }
    this.drawPeers(t, C);
    if (!this.zenOn) this.drawCaret(g, sc, C, t);
  }
  /** a background that does not move is painted once into a canvas of the backing size and copied 1:1 each frame (same pixels, a fraction of the work: linen alone is hundreds of strokes) */
  private bg: { key: string; c: HTMLCanvasElement } | null = null;
  private drawStaticBg(C: ReturnType<typeof resolvePalette>, e: number) {
    const cv = this.canvas, g = this.g, key = [this.s.bg, C.bg, C.bg2, C.flower, C.stem, C.line, C.text, this.W, this.H, cv.width, cv.height, e].join('|');
    if (!this.bg || this.bg.key !== key) {
      const c = this.bg?.c ?? document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d');
      if (!x) { drawBackground(this.B, this.s.bg, C, this.W, this.H, 0, false); return; }
      x.setTransform(e, 0, 0, e, 0, 0); drawBackground(new CanvasBackend(x, this.fonts), this.s.bg, C, this.W, this.H, 0, false); this.bg = { key, c };
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.bg.c, 0, 0); g.restore();
  }
  /** soft insertion caret: eased breathing, kicks and stretches on each key, glides with the text */
  private drawCaret(g: CanvasRenderingContext2D, sc: Scene, C: { text: string; flower: string }, t: number) {
    const empty = !this.scene.active().length, kt = t - this.keyAt, calm = this.reduced;
    const kick = calm ? 0 : Math.max(0, 1 - kt / 240), breath = calm || kt < 650 ? 1 : 0.5 + 0.5 * Math.cos((t / 1200) * Math.PI * 2);
    const base = empty ? Math.min(sc.Sd * 0.5, this.H * 0.1) : sc.Sd * 0.72, h = base * (1 + 0.1 * kick), w = Math.max(3.5, sc.Sd * 0.02) * (1 + 0.9 * kick);
    const x = sc.cx - w / 2, y = sc.cy - h / 2;
    g.save(); g.globalAlpha = 0.3 + 0.7 * breath; g.shadowColor = C.flower; g.shadowBlur = 12 + 12 * kick;
    g.fillStyle = C.flower; g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, w / 2); else g.rect(x, y, w, h); g.fill();
    g.shadowBlur = 0; g.globalAlpha = (0.3 + 0.7 * breath) * 0.55; g.fillStyle = C.text; g.beginPath(); if (g.roundRect) g.roundRect(sc.cx - w * 0.2, y + h * 0.08, w * 0.4, h * 0.84, w * 0.2); else g.rect(sc.cx - w * 0.2, y + h * 0.08, w * 0.4, h * 0.84); g.fill(); g.restore();
  }
  /** composite for export: PNG blob at the current size x scale */
  async png(scale = 2): Promise<Blob | null> {
    const c = document.createElement('canvas'); c.width = Math.round(this.W * scale); c.height = Math.round(this.H * scale);
    const g = c.getContext('2d')!, B = new CanvasBackend(g, this.fonts), s = this.s, C = resolvePalette(s), now = this.now();
    g.scale(scale, scale); drawBackground(B, s.bg, C, this.W, this.H, now, s.transparent);
    this.rend.render(B, now, this.scene.opts({ face: false, wind: 0, near: undefined }));
    drawPlanted(B, this.planted.map(p => ({ ...p, born: -1e5 })), now, this.scene.Sd || 100, s, C);
    return new Promise(r => c.toBlob(r, 'image/png'));
  }
  thumb(w = 240): string {
    const h = Math.round((w * this.H) / this.W), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d')!; g.drawImage(this.canvas, 0, 0, w, h); return c.toDataURL('image/jpeg', 0.7);
  }
}
