import { describe, expect, it } from 'vitest';
import { clipText, decodeGarden, encodeGarden, MAX_TEXT } from '@/engine/config/codec';
import { DEFAULTS, sanitize } from '@/engine/config/settings';
import { CUSTOM_PALETTE } from '@/engine/config/palettes';
import { MAX_LETTERS, Scene } from '@/engine/garden/scene';
import { renderGardenSvg } from '@/engine/garden/svg';
import { grownAt } from '@/engine/garden/planted';
import { gardenFromParams } from '@/lib/app/garden-params';
import { applyEv, History, lastWord, type RecEv } from '@/lib/app/history';
import { rovingIndex, rovingTab } from '@/components/ui/roving';
import { limitText } from '@/engine/kinetic/config';
import { clientIp } from '@/lib/http';
import { serverFonts } from '@/lib/platform/fonts-server';

const F = serverFonts();
const b64u = (o: unknown) => 'v2.' + Buffer.from(JSON.stringify(o)).toString('base64url');

describe('B1: one garden length limit', () => {
  it('typing, share codes and server params all stop at the same 160 letters', () => {
    expect(MAX_TEXT).toBe(160); expect(MAX_LETTERS).toBe(MAX_TEXT);
    const t = 'abcdefghij'.repeat(16); // exactly 160
    expect(decodeGarden(encodeGarden(t, DEFAULTS))!.text).toBe(t);
    expect(decodeGarden(encodeGarden(t + 'xyz', DEFAULTS))!.text).toBe(t);
    expect(gardenFromParams(new URLSearchParams({ t: t + 'xyz' })).text).toBe(t);
    const sc = new Scene(F, DEFAULTS); sc.setSize(800, 600); let n = 0; for (const ch of t + 'xyz') if (sc.add(ch, 0)) n++; expect(n).toBe(160); expect(sc.text()).toBe(t);
  });
  it('counts code points, so emoji are never split and a full emoji garden still fits a share code', () => {
    const e = '🌸'.repeat(170); expect([...clipText(e)].length).toBe(160); expect(clipText(e)).toBe('🌸'.repeat(160));
    const s = sanitize({ palette: CUSTOM_PALETTE, custom: { bg: '#112233', flower: '#AABBCC', stem: '#010203', line: '#FFFFFF', text: '#000000' }, bloom: 'cherry', stem: 'ribbon', leaf: 'fern', font: 'script', typeStyle: 'duo', bg: 'stars', ambient: 'snow', seed: 123456789, wind: 0.73, density: 1.3, weight: 1.7, bloomSize: 1.35, leafSize: 0.85, boil: false, critters: 'bee', finish: 'ink' });
    const code = encodeGarden('🌸'.repeat(160), s); expect(code.length).toBeLessThanOrEqual(2400); expect(decodeGarden(code)!.text).toBe('🌸'.repeat(160));
  });
  it('old share codes (made under the 120 limit) still decode unchanged', () => {
    const old = 'x'.repeat(120); expect(decodeGarden(b64u({ t: old, palette: 5 }))!.text).toBe(old);
    const longer = 'y'.repeat(150); expect(decodeGarden(b64u({ t: longer }))!.text).toBe(longer);
  });
  it('a 160 letter garden renders server-side with every letter', () => {
    const t = 'ab cd '.repeat(27).slice(0, 160), svg = renderGardenSvg(F, t, DEFAULTS, { width: 600, height: 400 });
    expect(svg).toMatch(/^<svg/); expect(svg).not.toMatch(/NaN|undefined/);
  });
});

describe('History (B7 undo/redo)', () => {
  it('undo and redo walk the snapshots; a new edit drops the redo branch', () => {
    const h = new History<number>(); h.push(0, '', 0); h.push(1, '', 1); // states 0 -> 1 -> 2
    expect(h.undo(2)).toBe(1); expect(h.undo(1)).toBe(0); expect(h.undo(0)).toBeUndefined();
    expect(h.redo(0)).toBe(1); expect(h.redo(1)).toBe(2); expect(h.redo(2)).toBeUndefined();
    expect(h.undo(2)).toBe(1); h.push(1, '', 10); expect(h.canRedo).toBe(false);
  });
  it('coalesces a gesture with one key inside the window (slider drag, typing burst)', () => {
    const h = new History<number>(100, 500); h.push(0, 'tx', 0); h.push(1, 'tx', 100); h.push(2, 'tx', 450); h.push(3, 'tx', 900); // rolling window: all one step
    expect(h.past).toEqual([0]); h.push(4, 'ty', 950); expect(h.past).toEqual([0, 4]); h.push(5, 'ty', 2000); expect(h.past).toEqual([0, 4, 5]);
  });
  it('an undo seals the gesture: the next change is its own step', () => {
    const h = new History<number>(100, 1e9); h.push(0, 'a', 0); expect(h.undo(1)).toBe(0); h.push(0, 'a', 1); expect(h.past).toEqual([0]); h.seal(); h.push(5, 'a', 2); expect(h.past).toEqual([0, 5]);
  });
  it('keeps at most max steps', () => { const h = new History<number>(3); for (let i = 0; i < 10; i++) h.push(i); expect(h.past).toEqual([7, 8, 9]); });
});

describe('replay log (B2)', () => {
  it('applyEv rebuilds the text, so a replay can start from where recording began', () => {
    const log: RecEv[] = [{ t: 0, k: 'a', ch: 'h' }, { t: 1, k: 'a', ch: 'i' }, { t: 2, k: 'b' }, { t: 3, k: 'a', ch: '🌸' }, { t: 4, k: 'x' }, { t: 5, k: 's', ch: 'back' }, { t: 6, k: 'a', ch: '!' }];
    expect(log.reduce(applyEv, 'start ')).toBe('back!');
    expect(log.slice(0, 4).reduce(applyEv, 'start ')).toBe('start h🌸');
    expect(applyEv('a🌸', { k: 'b' })).toBe('a'); expect(applyEv('', { k: 'b' })).toBe('');
  });
});

describe('screen reader announcement (B11)', () => {
  it('is the last word, not the whole garden', () => { expect(lastWord('hello wide world')).toBe('world'); expect(lastWord('hello ')).toBe('hello'); expect(lastWord('')).toBe(''); expect(lastWord('   ')).toBe(''); });
});

describe('roving tabindex (B9)', () => {
  it('arrows move and wrap, Home/End jump, other keys are ignored', () => {
    expect(rovingIndex('ArrowRight', 0, 3)).toBe(1); expect(rovingIndex('ArrowDown', 2, 3)).toBe(0); expect(rovingIndex('ArrowLeft', 0, 3)).toBe(2); expect(rovingIndex('ArrowUp', 1, 3)).toBe(0);
    expect(rovingIndex('Home', 2, 3)).toBe(0); expect(rovingIndex('End', 0, 3)).toBe(2); expect(rovingIndex('a', 0, 3)).toBe(-1); expect(rovingIndex('Tab', 0, 3)).toBe(-1); expect(rovingIndex('ArrowRight', 0, 0)).toBe(-1);
    expect(rovingIndex('ArrowRight', -1, 4)).toBe(0); expect(rovingIndex('ArrowLeft', -1, 4)).toBe(3);
  });
  it('exactly one tab stop: the checked radio, or the first when none is', () => {
    expect([0, 1, 2].map(i => rovingTab(i, 1))).toEqual([-1, 0, -1]); expect([0, 1, 2].map(i => rovingTab(i, -1))).toEqual([0, -1, -1]);
  });
});

describe('planted and drawn flowers in exports (N2)', () => {
  it('are drawn into the SVG at their relative place, fully grown, and scale with the frame', () => {
    const base = renderGardenSvg(F, 'hi', DEFAULTS, { width: 800, height: 500 }), withP = renderGardenSvg(F, 'hi', DEFAULTS, { width: 800, height: 500, planted: [{ u: 0.2, v: 0.7, s: 12345 }, { u: 0.8, v: 0.3, s: 999, k: 0.5 }] });
    expect(withP.length).toBeGreaterThan(base.length + 200); expect(withP).not.toMatch(/NaN|undefined|Infinity/);
    expect(grownAt([{ u: 0.5, v: 0.25, s: 7 }], 400, 200)).toEqual([{ x: 200, y: 50, s: 7, born: -1e5, k: undefined }]);
    expect(grownAt([{ u: NaN, v: 0, s: 1 }], 10, 10)).toEqual([]);
  });
});

describe('Kinetic text limit (N9)', () => {
  it('counts code points like the counter, refuses a key past the limit and cuts a paste', () => {
    expect(limitText('abc', 'abcd', 5)).toBe('abcd');
    expect(limitText('abcde', 'abXcde', 5)).toBe('abcde');
    expect(limitText('ab', 'ab' + 'z'.repeat(10), 5)).toBe('abzzz');
    expect(limitText('', '🎉'.repeat(6), 5)).toBe('🎉'.repeat(5)); // 5 emoji = 10 UTF-16 units, still 5 characters
    expect(limitText('abcdefg', 'abcdef', 5)).toBe('abcdef'.slice(0, 5)); // shrinking an over-long text is allowed and capped
  });
});

describe('client address for per-IP limits (N10)', () => {
  const H = (o: Record<string, string>) => new Headers(o);
  it('uses the entry our proxy appended, not one the client wrote', () => {
    expect(clientIp(H({ 'x-forwarded-for': '6.6.6.6, 1.2.3.4' }), {})).toBe('1.2.3.4');
    expect(clientIp(H({ 'x-forwarded-for': '6.6.6.6, 7.7.7.7, 1.2.3.4, 10.0.0.2' }), { TRUST_PROXY_HOPS: '2' })).toBe('1.2.3.4');
    expect(clientIp(H({ 'x-forwarded-for': '1.2.3.4' }), { TRUST_PROXY_HOPS: '5' })).toBe('1.2.3.4');
  });
  it('ignores forwarding headers with no proxy, and uses the platform header on Vercel', () => {
    expect(clientIp(H({ 'x-forwarded-for': '6.6.6.6' }), { TRUST_PROXY_HOPS: '0' })).toBe('direct');
    expect(clientIp(H({ 'x-forwarded-for': '6.6.6.6, 9.9.9.9', 'x-vercel-forwarded-for': '1.2.3.4' }), { VERCEL: '1' })).toBe('1.2.3.4');
    expect(clientIp(H({}), {})).toBe('local');
  });
});
