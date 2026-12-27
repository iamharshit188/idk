import type { Pt } from '@/engine/core/geom';
export type Layer = 0 | 1;
export interface Seg { u0: number; u1: number; layer: Layer }
export interface StemEl { k: 'stem'; id: number; pts: Pt[]; segs: Seg[]; d0: number; dur: number; w: number; thorns: { u: number; s: number }[] }
export interface LeafEl { k: 'leaf'; id: number; x: number; y: number; a: number; L: number; bend: number; layer: Layer; d0: number; kr: number }
export interface BloomEl { k: 'bloom'; id: number; kr: number; x: number; y: number; R: number; rot: number; ph1: number; ph2: number; turns: number; n: number; layer: Layer; d0: number }
export type El = StemEl | LeafEl | BloomEl;
export interface Letter {
  ch: string; id: number; idx: number; birth: number; tb: number; ws: number; wi: number; prev: Letter | null;
  els: El[]; endEls: El[] | null; tend: StemEl[];
  x: number; y: number; tx: number; ty: number; tw: number; line: number;
  dead: number | null; cut: number | null; /** end flowers are withering since this time */ endDead?: number | null; /** another letter followed: the tendril draws back since this time */ tendCut?: number | null; lean: [number, number];
  b?: number; d?: number; cutRel?: number | null;
}
export const newLetter = (ch: string, id: number, idx: number, birth = 0): Letter => ({ ch, id, idx, birth, tb: birth, ws: 0, wi: 0, prev: null, els: [], endEls: null, tend: [], x: NaN, y: NaN, tx: 0, ty: 0, tw: 0, line: 0, dead: null, cut: null, lean: [0, 0] });
