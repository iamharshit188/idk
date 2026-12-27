import { mix } from '@/engine/core/rng';
import { layoutCore } from '@/engine/core/layout';
import { genEnd, genLetter, type GenCtx } from '@/engine/garden/plant';
import { newLetter, type Letter } from '@/engine/core/types';
import { resolvePalette } from '@/engine/config/theme';
import type { FontStore } from '@/engine/core/fonts';
import type { RenderOpts } from '@/engine/draw/render';
import type { Settings } from '@/engine/config/settings';
import { MAX_TEXT } from '@/engine/config/codec';

export const MAX_LETTERS = MAX_TEXT;
/** The typed garden: letters, layout and the smoothed animation state. DOM-free. */
export class Scene {
  letters: Letter[] = []; uid = 1; wrapped = false; W = 0; H = 0;
  Sd = 0; St = 0; cx = 0; cy = 0; tcx = 0; tcy = 0;
  constructor(public fonts: FontStore, public s: Settings) {}
  width = (ch: string) => this.fonts.width(this.s.font, ch);
  private ctx(): GenCtx { return { width: this.width, density: this.s.density, habit: this.s.habit }; }
  active() { return this.letters.filter(l => l.dead == null); }
  text() { return this.active().map(l => l.ch).join(''); }
  add(ch: string, now: number): boolean {
    const A = this.active(), last = A[A.length - 1];
    if (A.length >= MAX_LETTERS) return false;
    if (ch === ' ') {
      if (last && last.ch !== ' ') { last.cut = now; last.endDead = null; genEnd(last, now - last.birth, this.s.seed, this.ctx()); }
      this.letters.push(newLetter(' ', this.uid++, A.length, now)); this.relayout(); return true;
    }
    const same = !!last && last.ch !== ' ', l = newLetter(ch, this.uid++, A.length, now);
    if (same) last!.tendCut = now;
    l.ws = same ? last!.ws : mix(this.s.seed, A.length, 11); l.wi = same ? last!.wi + 1 : 0; l.prev = same ? last! : null;
    genLetter(l, this.s.seed, this.ctx()); this.letters.push(l); this.relayout(); return true;
  }
  wither(now: number) {
    const A = this.active(), last = A[A.length - 1]; if (!last) return;
    last.dead = now; const pv = A[A.length - 2];
    if (pv && pv.ch !== ' ') { pv.cut = null; pv.tendCut = null; if (pv.endEls) pv.endDead = now; pv.tb = now; }
    this.relayout();
  }
  clear() { this.letters = []; this.relayout(); }
  /** every letter withers away together (step() drops them once gone) */
  witherAll(now: number) { for (const l of this.letters) if (l.dead == null) l.dead = now; this.relayout(); }
  /** put the letters from index `from` straight on their places (several added at once must not ease out of a pile) */
  settle(from: number) { this.active().slice(from).forEach(l => { l.x = l.tx; l.y = l.ty; }); }
  setSize(W: number, H: number) { this.W = W; this.H = H; this.relayout(true); }
  relayout(snap = false) {
    if (!this.W) return;
    const A = this.active(), res = layoutCore(A, this.W, this.H, this.wrapped, this.width); this.wrapped = res.wrapped;
    // a new letter appears beside the one before it as that one is drawn now (still easing), not at its final place on top of it
    const k = this.Sd && res.S ? this.Sd / res.S : 1;
    A.forEach((l, i) => { if (!Number.isNaN(l.x)) return; const p = A[i - 1]; if (!snap && p && p.line === l.line && !Number.isNaN(p.x)) { l.x = p.x + (l.tx - p.tx) * k; l.y = p.y + (l.ty - p.ty) * k; } else { l.x = l.tx; l.y = l.ty; } });
    const last = A[A.length - 1]; this.St = res.S;
    this.tcx = last ? last.tx + last.tw / 2 + 0.1 * res.S : this.W / 2; this.tcy = last ? last.ty - 0.33 * res.S : this.H / 2;
    if (snap || !this.Sd) { this.Sd = res.S; this.cx = this.tcx; this.cy = this.tcy; A.forEach(l => { l.x = l.tx; l.y = l.ty; }); }
  }
  /** ease sizes/positions toward their targets and drop letters that finished withering */
  step(now: number, dt: number) {
    const k = 1 - Math.exp(-dt / 80);
    this.Sd += (this.St - this.Sd) * k; this.cx += (this.tcx - this.cx) * k; this.cy += (this.tcy - this.cy) * k;
    for (const l of this.letters) if (l.dead == null) { l.x += (l.tx - l.x) * k; l.y += (l.ty - l.y) * k; }
    for (const l of this.letters) if (l.endDead != null && now - l.endDead > 300) { l.endEls = null; l.endDead = null; }
    this.letters = this.letters.filter(l => !(l.dead != null && now - l.dead > 300));
  }
  opts(over: Partial<RenderOpts> = {}): RenderOpts {
    const s = this.s;
    return { letters: this.letters, S: this.Sd, C: resolvePalette(s), font: s.font, bloom: s.bloom, stem: s.stem, leaf: s.leaf, typeStyle: s.typeStyle, boil: s.boil, recoil: s.recoil, speed: s.speed, wither: 260, face: s.lean, wind: s.wind, weight: s.weight, bloomSize: s.bloomSize, leafSize: s.leafSize, finish: s.finish, ...over };
  }
}
