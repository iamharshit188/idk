import { ASPECTS, FONT_IDS, type AspectId, type FontId } from '@/engine/config/settings';
import { clamp, own } from '@/engine/core/rng';

export const K_PATTERNS = { off: 'Silent', kick: 'Four floor', lofi: 'Lo-fi', house: 'House', techno: 'Techno', dnb: 'Drum and bass', boombap: 'Boom bap', garage: 'Garage', dembow: 'Dembow', synthwave: 'Synthwave', trap: 'Trap', halftime: 'Half-time', broken: 'Broken', ambient: 'Ambient', phonk: 'Phonk', afrobeat: 'Afrobeat', jersey: 'Jersey club', electro: 'Electro', reggae: 'Reggae', trance: 'Trance' } as const;
export const K_MOODS = { auto: 'Match genre', dark: 'Dark', dream: 'Dreamy', bright: 'Bright', dorian: 'Soulful' } as const;
export type MoodId = Exclude<keyof typeof K_MOODS, 'auto'>;
export const K_MIX = { drums: 'Drums', groove: 'Drums + bass', full: 'Full band' } as const;
export type MixId = keyof typeof K_MIX;
export const K_CASES = { auto: 'Template', upper: 'UPPER', lower: 'lower', title: 'Title' } as const;
export type CaseId = keyof typeof K_CASES;
export type PatternId = keyof typeof K_PATTERNS;
/** what the text box takes when typing; pasted lyrics may run to K_MAX_LYRIC_TEXT */
export const K_MAX_TEXT = 120;
/** a song's lyrics: far more words than a typed line, each with its own start time */
export const K_MAX_LYRIC_TEXT = 2400, K_MAX_LYRIC_WORDS = 240;
/** the text-box limit in code points (what the counter shows): a key past the limit is refused, a paste is cut at it */
export function limitText(prev: string, next: string, max: number): string {
  const n = [...next]; if (n.length <= max) return next;
  return [...prev].length >= max && n.length > [...prev].length ? prev : n.slice(0, max).join('');
}
export const K_BLUR = { off: 'Off', soft: 'Soft', heavy: 'Heavy' } as const;
export type BlurId = keyof typeof K_BLUR;
/** Palettes made for motion: a dark or light ground, a text colour, two accents (a = hero, b = alert) and a hairline colour. */
export interface KPal { n: string; bg: string; bg2: string; fg: string; a: string; b: string; line: string }
const KP = (n: string, bg: string, bg2: string, fg: string, a: string, b: string, line: string): KPal => ({ n, bg, bg2, fg, a, b, line });
export const K_PALETTES: KPal[] = [
  KP('ctOS', '#05080D', '#0A1622', '#E6F6FF', '#19E0FF', '#FFB02E', '#1B3A4E'),
  KP('Hack green', '#000A03', '#02160A', '#D2FFE2', '#19FF73', '#E6FF4F', '#0D3A1E'),
  KP('Alert', '#0B0508', '#1A070D', '#FFF1F0', '#FF2A3C', '#FFD23D', '#4A1520'),
  KP('Neon', '#0A0614', '#170A2E', '#FFF5FF', '#FF2BD6', '#2BF0FF', '#3A1B63'),
  KP('Amber CRT', '#0E0802', '#1C1004', '#FFE9C2', '#FFA21A', '#FF5A1A', '#4A2C0A'),
  KP('Cine', '#070B10', '#0F1822', '#F3EBDD', '#FF8A3D', '#2FB5C8', '#2A3946'),
  KP('Swiss', '#F2EFE8', '#E7E3D8', '#111111', '#D42A1C', '#1B4DE4', '#BDB8A8'),
  KP('Mono', '#0A0A0A', '#161616', '#F5F5F5', '#FFFFFF', '#8A8A8A', '#333333'),
  KP('Violet', '#08051A', '#140B38', '#F3EEFF', '#8B5CFF', '#FF5CA8', '#2E2160'),
  KP('Acid', '#0A0D02', '#151B04', '#F7FFE0', '#C6FF1A', '#FF3D7F', '#3A4A0A'),
  KP('Ice', '#EAF4FA', '#D6E8F3', '#0A1A26', '#0062CC', '#D61F52', '#9FBFD3'),
  KP('Sunset', '#12060E', '#2A0C1E', '#FFF0E6', '#FF6B3D', '#FFC53D', '#5C1F38')
];
/** Kinetic palettes the picker offers, in display order (indices into K_PALETTES). Never reorder or delete K_PALETTES: settings store the index. */
export const K_PICKER_PALETTES: readonly number[] = [0, 2, 5, 6, 7, 8, 11, 10];
/** still valid for saved settings, not offered in the picker */
export const HIDDEN_K_PALETTES: ReadonlySet<number> = new Set(K_PALETTES.map((_, i) => i).filter(i => !K_PICKER_PALETTES.includes(i)));
export const K_BARS = [4, 8, 16] as const;
export type KBars = (typeof K_BARS)[number];

/** what a word can do on top of its template, one behaviour per word */
export const K_BEHAVIORS = { none: 'As template', pulse: 'Pulse', bounce: 'Bounce', shake: 'Shake', float: 'Float', wave: 'Wave', spin: 'Spin', jitter: 'Jitter', glitch: 'Glitch' } as const;
export type BehaviorId = keyof typeof K_BEHAVIORS;
export const K_INKS = { auto: 'Auto', fg: 'Text', a: 'Accent', b: 'Highlight' } as const;
export type InkId = keyof typeof K_INKS;
/** per-word overrides, keyed by the word's index in the text: offset (fraction of the frame), size factor, rotation (degrees), behaviour, ink, hidden */
export interface WordEdit { dx: number; dy: number; s: number; r: number; b: BehaviorId; c: InkId; h: boolean }
export const WORD_EDIT_NONE: WordEdit = { dx: 0, dy: 0, s: 1, r: 0, b: 'none', c: 'auto', h: false };
export const K_MAX_WORDS = 40;
export const isNeutral = (e: WordEdit) => e.dx === 0 && e.dy === 0 && e.s === 1 && e.r === 0 && e.b === 'none' && e.c === 'auto' && !e.h;
/** Everything a kinetic edit needs. `palette` -1 and `font`/`pattern` 'auto' mean "whatever the template ships with". */
export interface KSettings { template: string; text: string; bpm: number; aspect: AspectId; palette: number; font: FontId | 'auto'; pattern: PatternId | 'auto'; energy: number; bars: KBars; volume: number; seed: number; mblur: BlurId; fx: number;
  /** song feel */ mood: MoodId | 'auto'; mix: MixId; key: number;
  /** layout: text size, offset (fraction of the frame), tilt (degrees), letter case, animation speed, camera strength */ tscale: number; tx: number; ty: number; tilt: number; tcase: CaseId; pace: number; cam: number;
  /** word-by-word edits (size, place, tilt, behaviour) */ edits: Record<string, WordEdit>;
  /** uploaded track: which of the four beats is the bar start (0..3 nudge on top of the detected one) */ abar: number;
  /** lyric timing: the second each word starts on the uploaded track (ascending, one per word); empty = words follow the beat */ lyr: number[] }
export const K_DEFAULTS: KSettings = { template: 'lines', text: 'make it loud', bpm: 98, aspect: '9:16', palette: -1, font: 'auto', pattern: 'auto', energy: 1, bars: 8, volume: 0.7, seed: 7, mblur: 'soft', fx: 1, mood: 'auto', mix: 'full', key: 0, tscale: 1, tx: 0, ty: 0, tilt: 0, tcase: 'auto', pace: 1, cam: 1, edits: {}, abar: 0, lyr: [] };

export const K_PACE = [0.5, 1, 2] as const;
const nearest = (a: readonly number[], v: number) => a.reduce((p, c) => (Math.abs(c - v) < Math.abs(p - v) ? c : p));
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d);
/** Accepts anything (localStorage) and returns valid settings; `templates` is the list of known template ids. */
export function sanitizeK(raw: unknown, templates: string[], base: KSettings = K_DEFAULTS): KSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const bars = K_BARS.includes(r.bars as KBars) ? (r.bars as KBars) : base.bars;
  const pal = typeof r.palette === 'number' && Number.isInteger(r.palette) && (r.palette === -1 || (r.palette >= 0 && r.palette < K_PALETTES.length)) ? r.palette : base.palette;
  const lyr = sanitizeLyr(r.lyr, base.lyr);
  return {
    template: typeof r.template === 'string' && templates.includes(r.template) ? r.template : base.template,
    text: typeof r.text === 'string' ? r.text.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, K_MAX_LYRIC_TEXT) : base.text,
    bpm: Math.round(num(r.bpm, base.bpm, 60, 180)), aspect: own(ASPECTS, r.aspect) ? (r.aspect as AspectId) : base.aspect, palette: pal,
    font: r.font === 'auto' || own(FONT_IDS, r.font) ? (r.font as FontId | 'auto') : base.font,
    pattern: r.pattern === 'auto' || own(K_PATTERNS, r.pattern) ? (r.pattern as PatternId | 'auto') : base.pattern,
    energy: num(r.energy, base.energy, 0.4, 1.6), bars, volume: num(r.volume, base.volume, 0, 1), seed: Math.floor(num(r.seed, base.seed, -1e9, 1e9)),
    mblur: own(K_BLUR, r.mblur) ? (r.mblur as BlurId) : base.mblur, fx: num(r.fx, base.fx, 0, 1.5),
    mood: own(K_MOODS, r.mood) ? (r.mood as KSettings['mood']) : base.mood, mix: own(K_MIX, r.mix) ? (r.mix as MixId) : base.mix, key: Math.round(num(r.key, base.key, -3, 3)),
    edits: sanitizeEdits(r.edits, base.edits), abar: Math.round(num(r.abar, base.abar, 0, 3)), lyr,
    tscale: num(r.tscale, base.tscale, 0.5, 1.6), tx: num(r.tx, base.tx, -0.4, 0.4), ty: num(r.ty, base.ty, -0.4, 0.4), tilt: num(r.tilt, base.tilt, -25, 25), tcase: own(K_CASES, r.tcase) ? (r.tcase as CaseId) : base.tcase, pace: nearest(K_PACE, num(r.pace, base.pace, 0.5, 2)), cam: num(r.cam, base.cam, 0, 2)
  };
}

/** Accepts anything and returns at most K_MAX_WORDS valid, non-neutral word edits. */
export function sanitizeEdits(raw: unknown, base: Record<string, WordEdit> = {}): Record<string, WordEdit> {
  if (raw === undefined) return base; const out: Record<string, WordEdit> = {}; if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{1,2}$/.test(key) || Number(key) >= K_MAX_WORDS || !v || typeof v !== 'object') continue; const r = v as Record<string, unknown>;
    const e: WordEdit = { dx: round(num(r.dx, 0, -1, 1)), dy: round(num(r.dy, 0, -1, 1)), s: round(num(r.s, 1, 0.25, 4)), r: Math.round(num(r.r, 0, -180, 180)), b: own(K_BEHAVIORS, r.b) ? (r.b as BehaviorId) : 'none', c: own(K_INKS, r.c) ? (r.c as InkId) : 'auto', h: r.h === true };
    if (!isNeutral(e)) out[String(Number(key))] = e;
  }
  return out;
}
const round = (v: number) => Math.round(v * 1000) / 1000;

/** Accepts anything and returns up to K_MAX_LYRIC_WORDS word start times (seconds, 0..7200, never going backwards). */
export function sanitizeLyr(raw: unknown, base: number[] = []): number[] {
  if (raw === undefined) return base; if (!Array.isArray(raw)) return []; const out: number[] = [];
  for (const v of raw.slice(0, K_MAX_LYRIC_WORDS)) { if (typeof v !== 'number' || !Number.isFinite(v)) return []; const t = Math.round(clamp(v, 0, 7200) * 1000) / 1000; out.push(out.length ? Math.max(t, out[out.length - 1]) : t); }
  for (let i = 1; i < out.length; i++) out[i] = Math.round(Math.max(out[i], out[i - 1] + 0.08) * 1000) / 1000; // ties get a moment each (the lyric warp only shows the last of a tie)
  return out;
}
