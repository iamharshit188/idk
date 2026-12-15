import { SvgBackend } from '@/engine/draw/backend';
import { Renderer, drawBackground } from '@/engine/draw/render';
import { Scene } from '@/engine/garden/scene';
import { resolvePalette } from '@/engine/config/theme';
import { buildPoster, drawPoster } from '@/engine/garden/poster';
import type { FontStore } from '@/engine/core/fonts';
import type { Settings } from '@/engine/config/settings';
import { MAX_TEXT } from '@/engine/config/codec';
import { drawPlanted, grownAt, type PlantedRel } from '@/engine/garden/planted';

const GROWN = -1e5; // birth time that makes every plant fully grown at t=0
export interface StaticOpts { width: number; height: number; title?: string; /** planted and drawn flowers, frame-relative */ planted?: readonly PlantedRel[] }
/** A finished garden as vector art. Pure function: same text + settings + size -> identical SVG (used by exports, /api/garden and OG images). */
export function renderGardenSvg(fonts: FontStore, text: string, s: Settings, o: StaticOpts): string {
  const scene = new Scene(fonts, s); scene.setSize(o.width, o.height);
  for (const ch of [...text].slice(0, MAX_TEXT)) scene.add(ch, GROWN);
  scene.relayout(true);
  const B = new SvgBackend(fonts), rend = new Renderer(), C = resolvePalette(s);
  drawBackground(B, s.bg, C, o.width, o.height, 0, s.transparent);
  rend.render(B, 0, scene.opts({ face: false, wind: 0 }));
  if (o.planted?.length) drawPlanted(B, grownAt(o.planted, o.width, o.height), 0, scene.Sd || Math.min(o.width, o.height) * 0.1, s, C);
  return B.done(o.width, o.height, o.title || text.slice(0, 60) || 'Grapotapy');
}
/** One frame of a poster loop as SVG. */
export function renderPosterSvg(fonts: FontStore, s: Settings, t: number): string {
  const P = buildPoster(fonts, s), B = new SvgBackend(fonts); drawPoster(B, new Renderer(), P, s, t);
  return B.done(P.W, P.H, s.posterText);
}
