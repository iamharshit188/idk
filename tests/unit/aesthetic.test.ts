import { describe, expect, it } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { renderGardenSvg } from '@/engine/garden/svg';
import { BACKGROUNDS, DEFAULTS, FINISHES, FONT_IDS, SCORES, TYPES, sanitize } from '@/engine/config/settings';
import { THEMES } from '@/engine/config/themes';
import { MELODY_HI, MELODY_LO, SCORE_DEFS, chordDegrees, degFreq, isScore, planBar, typedFreq, type ScoreKey } from '@/lib/audio/music';
import { decodeGarden, encodeGarden } from '@/engine/config/codec';

const F = serverFonts();
const KEYS = Object.keys(SCORE_DEFS) as ScoreKey[];

describe('score planner', () => {
  it('covers every score option and is deterministic', () => {
    expect(Object.keys(SCORES).filter(k => k !== 'off').sort()).toEqual([...KEYS].sort());
    for (const k of KEYS) for (let b = 0; b < 12; b++) expect(planBar(k, b, 7)).toEqual(planBar(k, b, 7));
  });
  it('plays a pad chord every bar and keeps melody inside the register and the bar', () => {
    for (const k of KEYS) {
      const def = SCORE_DEFS[k];
      for (let b = 0; b < 24; b++) {
        const ev = planBar(k, b, 3); expect(ev.filter(e => e.part === 'pad').length, k).toBe(3);
        for (const e of ev) { expect(Number.isFinite(e.f) && e.f > 20 && e.f < 4200, `${k} ${e.f}`).toBe(true); expect(e.at).toBeGreaterThanOrEqual(0); expect(e.at).toBeLessThan(def.bar); expect(e.dur).toBeGreaterThan(0); expect(e.vel).toBeGreaterThan(0); expect(e.vel).toBeLessThanOrEqual(1); }
        if (def.style === 'sparse') for (const e of ev.filter(x => x.part === 'melody')) { expect(e.f).toBeGreaterThanOrEqual(degFreq(def, MELODY_LO) - 0.01); expect(e.f).toBeLessThanOrEqual(degFreq(def, MELODY_HI) + 0.01); }
      }
    }
  });
  it('stays unhurried: at most about one note per beat (arpeggios: eight a bar), and different seeds differ', () => {
    for (const k of KEYS) { let n = 0; for (let b = 0; b < 32; b++) n += planBar(k, b, 1).filter(e => e.part === 'melody').length; expect(n / 32, k).toBeLessThan(SCORE_DEFS[k].style === 'arp' ? 9.5 : SCORE_DEFS[k].style === 'air' ? 7.5 : SCORE_DEFS[k].style === 'chords' ? 7 : 4.2); expect(n, k).toBeGreaterThan(8); }
    expect(JSON.stringify(planBar('drift', 3, 1))).not.toBe(JSON.stringify(planBar('drift', 3, 2)));
  });
  it('typed letters land on chord tones (or the 9th) and climb with the alphabet', () => {
    for (const k of KEYS) {
      const def = SCORE_DEFS[k];
      for (let b = 0; b < def.prog.length; b++) {
        const root = def.prog[b], ok = new Set([root, root + 2, root + 4, root + 6, root + 1].map(d => ((d % 7) + 7) % 7));
        let last = 0;
        for (const ch of 'abcdefghijklmnopqrstuvwxyz') {
          const f = typedFreq(k, b, ch); expect(f).toBeGreaterThanOrEqual(last); last = f;
          const semis = 12 * Math.log2(f / degFreq(def, 0)), deg = [...Array(40).keys()].map(d => d - 4).find(d => Math.abs(12 * Math.log2(degFreq(def, d) / degFreq(def, 0)) - semis) < 0.01);
          expect(deg, `${k}/${b}/${ch}`).toBeDefined(); expect(ok.has((((deg as number) % 7) + 7) % 7)).toBe(true);
        }
      }
      expect(chordDegrees(def, 0)).toHaveLength(4);
    }
    expect(isScore('off')).toBe(false); expect(isScore('drift')).toBe(true);
  });
});

describe('finishes, fonts, backgrounds', () => {
  const s = (o: object) => sanitize({ ...DEFAULTS, seed: 5, ...o });
  it('every finish renders finite, non-empty SVG that differs from flat', () => {
    const flat = renderGardenSvg(F, 'Ab', s({ finish: 'flat' }), { width: 360, height: 230 });
    for (const f of Object.keys(FINISHES)) { const out = renderGardenSvg(F, 'Ab', s({ finish: f }), { width: 360, height: 230 }); expect(out, f).not.toMatch(/NaN|Infinity|undefined/); expect(out.length).toBeGreaterThan(500); if (f !== 'flat') expect(out, f).not.toBe(flat); }
  });
  it('every font, lettering style and background renders cleanly', () => {
    for (const f of Object.keys(FONT_IDS)) { const out = renderGardenSvg(F, 'Ab', s({ font: f }), { width: 320, height: 200 }); expect(out, f).not.toMatch(/NaN|Infinity/); expect(out.length, f).toBeGreaterThan(500); }
    for (const t of Object.keys(TYPES)) expect(renderGardenSvg(F, 'Ab', s({ typeStyle: t }), { width: 320, height: 200 }), t).not.toMatch(/NaN|Infinity|undefined/);
    for (const b of Object.keys(BACKGROUNDS)) expect(renderGardenSvg(F, 'Ab', s({ bg: b }), { width: 320, height: 200 }), b).not.toMatch(/NaN|Infinity|undefined/);
  });
  it('finish travels in share codes, score does not; bad values fall back', () => {
    const st = s({ finish: 'wash', score: 'dusk' }), back = decodeGarden(encodeGarden('hi', st));
    expect(back?.settings.finish).toBe('wash'); expect(back?.settings.score).toBe('off');
    expect(sanitize({ finish: 'nope', score: 'nope' } as never)).toMatchObject({ finish: 'flat', score: 'off' });
  });
});

describe('theme catalog art direction', () => {
  it('has a print group and uses most finishes, scores, fonts and backgrounds', () => {
    expect(THEMES.filter(t => t.group === 'print' && !t.hidden).length).toBeGreaterThanOrEqual(6);
    expect(THEMES.length).toBeGreaterThanOrEqual(40);
    for (const f of ['ink', 'wash', 'cut', 'line']) expect(THEMES.some(t => t.finish === f), f).toBe(true);
    for (const k of KEYS) expect(THEMES.some(t => t.score === k), k).toBe(true);
    expect(new Set(THEMES.map(t => t.font)).size).toBeGreaterThanOrEqual(9);
    expect(new Set(THEMES.map(t => t.bg)).size).toBeGreaterThanOrEqual(10);
    expect(new Set(THEMES.map(t => t.palette)).size).toBeGreaterThanOrEqual(30);
  });
});
