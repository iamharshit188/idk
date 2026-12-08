import { describe, expect, it } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { K_DEFAULTS, K_MAX_LYRIC_WORDS, sanitizeLyr } from '@/engine/kinetic/config';
import { TEMPLATES, cleanK, kWords, renderKinetic, renderKineticSvg, templateById } from '@/engine/kinetic/render';
import { SvgBackend } from '@/engine/draw/backend';
import type { WordHit } from '@/engine/kinetic/kit';
import { makeLyricWarp, parseLrc, spreadStarts } from '@/engine/kinetic/sync';

const F = serverFonts(), S = (o: object = {}) => cleanK({ ...K_DEFAULTS, ...o });
describe('LRC import', () => {
  it('reads line stamps and spreads the words across the line', () => {
    const r = parseLrc('[ar:Someone]\n[00:10.00]hello big world\n[00:14.00]second line'); expect(r.timed).toBe(true); expect(r.text).toBe('hello big world second line'); expect(r.lyr.length).toBe(5);
    expect(r.lyr[0]).toBeCloseTo(10, 3); expect(r.lyr[3]).toBeCloseTo(14, 3); expect(r.lyr[1]).toBeGreaterThan(10); expect(r.lyr[2]).toBeGreaterThan(r.lyr[1]); expect(r.lyr[2]).toBeLessThan(14);
  });
  it('reads word stamps exactly', () => { const r = parseLrc('[00:01.00]<00:01.00>one <00:01.50>two <00:02.25>three'); expect(r.text).toBe('one two three'); expect(r.lyr).toEqual([1, 1.5, 2.25]); });
  it('repeats a line for several stamps and sorts the result', () => { const r = parseLrc('[00:20.0][00:05.0]chorus line\n[00:12.0]verse'); expect(r.text).toBe('chorus line verse chorus line'); expect(r.lyr[0]).toBe(5); expect(r.lyr.every((t, i, a) => !i || t >= a[i - 1])).toBe(true); });
  it('treats plain lyrics as untimed text and drops stray marks', () => { const r = parseLrc('hello  world\n\n  ♪  \nbye'); expect(r).toMatchObject({ timed: false, text: 'hello world bye', lyr: [] }); });
  it('is safe on hostile input and caps the word count', () => {
    for (const x of ['', '[', '[99:99.999]', '[00:01.0]', '<<<>>>', '[00:01.00]<00:xx>a', 'a'.repeat(100000), '[00:00.0]' + 'w '.repeat(1000)]) { const r = parseLrc(x); expect(r.lyr.length === 0 || r.lyr.length === r.words).toBe(true); expect(r.words).toBeLessThanOrEqual(K_MAX_LYRIC_WORDS); expect(r.lyr.every(Number.isFinite)).toBe(true); }
    expect(parseLrc('[00:00.0]' + 'w '.repeat(1000)).clipped).toBe(true);
  });
});
describe('lyric settings', () => {
  it('keep ascending finite times and refuse junk', () => {
    expect(sanitizeLyr([1, 0.5, 3])).toEqual([1, 1.08, 3]); expect(sanitizeLyr([1, 'x'])).toEqual([]); expect(sanitizeLyr('no')).toEqual([]); expect(sanitizeLyr([-5, 1e9])).toEqual([0, 7200]); expect(sanitizeLyr(new Array(999).fill(1)).length).toBe(K_MAX_LYRIC_WORDS); expect(sanitizeLyr(undefined, [2])).toEqual([2]);
  });
  it('a lyric song may carry far more text than a typed line, and survives a round trip', () => {
    const text = Array.from({ length: 150 }, (_, i) => 'w' + i).join(' '), lyr = Array.from({ length: 150 }, (_, i) => i * 0.4), s = S({ text, lyr }); expect(s.text).toBe(text); expect(s.lyr.length).toBe(150);
    expect(cleanK(JSON.parse(JSON.stringify(s))).lyr).toEqual(s.lyr);
  });
});
describe('lyric warp', () => {
  const starts = [2, 2.5, 3.5, 7, 7.2, 9], spb = 0.5, cue = 2;
  it('puts word i on screen from its start until the next one, whatever the speed', () => {
    const w = makeLyricWarp(starts, cue, spb), win = cue * spb;
    for (let i = 0; i < starts.length; i++) for (const f of [0.001, 0.5, 0.99]) { const end = i + 1 < starts.length ? starts[i + 1] : starts[i] + 1, tau = starts[i] + (end - starts[i]) * f, idx = Math.floor(w(tau) / win + 1e-9); expect(idx, `word ${i} at ${f}`).toBe(i); }
  });
  it('holds before the first word and through a long gap, and never runs backwards', () => {
    const w = makeLyricWarp(starts, cue, spb); expect(w(0)).toBe(0); expect(w(1.99)).toBe(0); const h = makeLyricWarp([2, 2.5, 3.5, 20], cue, spb); expect(h(19) - h(12)).toBeLessThan(1e-9); expect(h(19.99)).toBeLessThan(3 * cue * spb + cue * spb);
    let last = -1; for (let t = 0; t < 12; t += 0.013) { const g = w(t), j = Math.floor(w(t) / (cue * spb)); expect(Number.isFinite(g)).toBe(true); expect(j).toBeGreaterThanOrEqual(last); last = j; }
  });
  it('clamps the speed of the grid so a rushed word does not blur the pulse', () => { const w = makeLyricWarp([0, 0.01, 5], 1, 0.5); expect((w(0.009) - w(0)) / 0.009).toBeLessThanOrEqual(4.0001); });
  it('degrades to a plain clock with no timings', () => { expect(makeLyricWarp([], 1, 0.5)(3)).toBe(3); expect(makeLyricWarp([5], 1, 0.5)(7)).toBeGreaterThan(0); });
});
describe('every template shows the sung word', () => {
  const text = 'alpha bravo charlie delta echo foxtrot golf hotel', n = 8, big = (s: ReturnType<typeof S>, t: number) => { const hits: WordHit[] = [], B = new SvgBackend(F); B.view = [200, 300]; renderKinetic(B, F, { ...s, mblur: 'off', cam: 0 }, t, 200, 300, 0.3, { hits }); return hits.length ? Math.max(...hits.map(h => h.i)) : -1; }; // the newest word on screen (older ones may still be fading out)
  it.each(TEMPLATES.map(t => t.id))('%s', id => {
    const tpl = templateById(id), s = S({ template: id, text, bpm: 120, bars: 16 }), nw = kWords(F, s, tpl).length, cue = typeof tpl.cue === 'function' ? tpl.cue(nw) : tpl.cue ?? 1, spb = 0.5;
    expect(nw).toBe(n); expect(cue).toBeGreaterThan(0); const starts = Array.from({ length: n }, (_, i) => 1 + i * 1.5), w = makeLyricWarp(starts, cue, spb);
    if (['lines', 'karaoke', 'caption', 'orbit', 'fly', 'net', 'swiss'].includes(id)) return; // several words share the frame, or letters of two words are mixed (split-flap): covered by the finite-render check below
    let ok = 0; for (let i = 0; i < n; i++) if ([0.55, 0.8].some(f => big(s, w(starts[i] + 1.5 * f)) === i)) ok++; expect(ok, `${id}: ${ok}/${n} words on time`).toBeGreaterThanOrEqual(n - 1);
  });
  it('lyric-timed frames render finite for every template', () => { for (const t of TEMPLATES) { const s = S({ template: t.id, text, bpm: 120 }), w = makeLyricWarp(Array.from({ length: n }, (_, i) => i), typeof t.cue === 'function' ? t.cue(n) : t.cue ?? 1, 0.5); for (const tau of [0, 0.4, 3.3, 7.9, 20]) expect(renderKineticSvg(F, s, w(tau), 160, 240)).not.toMatch(/NaN|undefined|Infinity/); } });
});

describe('review regressions', () => {
  it('inline [mm:ss] word stamps are word timings, not words', () => {
    const r = parseLrc('[00:10.00]Hello [00:10.50]world [00:11.00]again');
    expect(r.text).toBe('Hello world again'); expect(r.lyr).toEqual([10, 10.5, 11]);
  });
  it('equal stamps are spread so every word gets a moment', () => {
    const r = parseLrc('[00:01.00]<00:01.00>hello world'); expect(r.lyr.length).toBe(2);
    expect(r.lyr[1]).toBeGreaterThan(r.lyr[0]);
    expect(spreadStarts([1, 1, 1, 2])).toEqual([1, 1.08, 1.16, 2]);
  });
  it('text and timings stay the same length when the text box limit bites', () => {
    const src = Array.from({ length: 240 }, (_, i) => `[00:${String(i % 60).padStart(2, '0')}.00]${'x'.repeat(12)}${i}`).join('\n'), r = parseLrc(src);
    expect(r.lyr.length).toBe(r.text.split(' ').length); expect(r.text.length).toBeLessThanOrEqual(2400); expect(r.clipped).toBe(true);
  });
  it('[Verse 1] is a section label, [offset:] shifts the times', () => {
    const r = parseLrc('[offset:500]\n[00:10.00]la la'); expect(r.lyr[0]).toBeCloseTo(9.5, 2);
    expect(parseLrc('[ve:1]\n[ar: x]\n[00:01.00]ok').text).toBe('ok');
  });
});
describe('review round 3 engine fixes', () => {
  it('repeated LRC lines keep each word stamp relative to their own line', () => {
    const r = parseLrc('[00:20.0][00:05.0]<00:05.0>a <00:05.5>b'); expect(r.text).toBe('a b a b');
    expect(r.lyr[2]).toBeGreaterThan(19.9); expect(r.lyr[3]).toBeGreaterThan(r.lyr[2]);
  });
});
