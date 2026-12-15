import { afterEach, describe, expect, it, vi } from 'vitest';
import { serverFonts } from '@/lib/platform/fonts-server';
import { K_DEFAULTS } from '@/engine/kinetic/config';
import { TEMPLATES } from '@/engine/kinetic/templates';
import { cleanK, probeJob, probeWords, renderKinetic, renderKineticSvg } from '@/engine/kinetic/render';
import { NullBackend, SvgBackend } from '@/engine/draw/backend';
import type { WordHit } from '@/engine/kinetic/kit';
import { deviceTier } from '@/lib/platform/tier';
import { runIdle } from '@/lib/platform/idle';

const F = serverFonts();
describe('word probe', () => {
  it('a backend that draws nothing records the same word boxes as the SVG backend', () => {
    for (const t of TEMPLATES) {
      const s = cleanK({ ...K_DEFAULTS, template: t.id, bpm: t.bpm, text: 'make it loud tonight', mblur: 'off', cam: 0 });
      for (const tm of [0.3, 1.7, 4.2]) {
        const a: WordHit[] = [], b: WordHit[] = [], sv = new SvgBackend(F); sv.view = [113, 200];
        renderKinetic(sv, F, s, tm, 113, 200, 0.2, { hits: a }); renderKinetic(new NullBackend(), F, s, tm, 113, 200, 0.2, { hits: b });
        expect(b, `${t.id} t=${tm}`).toEqual(a);
      }
    }
  });
  it('run in small slices, the probe gives the same answer as in one go', () => {
    for (const id of ['lines', 'aurora', 'ctos', 'karaoke']) {
      const s = cleanK({ ...K_DEFAULTS, template: id, text: 'one two three four five' }), whole = probeWords(F, s, 3), job = probeJob(F, s, 3);
      let slices = 0; while (!job.run(0)) slices++;
      expect(slices).toBeGreaterThan(10); expect(job.run(0)).toBe(true); expect(job.result()).toEqual(whole);
    }
  });
  it('the probe finds every word of a plain template', () => {
    const p = probeWords(F, cleanK({ ...K_DEFAULTS, template: 'lines', text: 'alpha beta gamma' }), 3);
    expect(p.length).toBe(3); for (const x of p) { expect(x).not.toBeNull(); expect(x!.area).toBeGreaterThan(0); expect(x!.on).toBeLessThanOrEqual(x!.t); }
  });
  it('the SVG output is unchanged by the null backend existing (sanity)', () => {
    expect(renderKineticSvg(F, cleanK({ ...K_DEFAULTS }), 1, 144, 256)).toMatch(/^<svg /);
  });
});

describe('device tier', () => {
  it('reads cores, memory and save-data', () => {
    expect(deviceTier({ cores: 2, memGB: 8 })).toBe('low'); expect(deviceTier({ cores: 8, memGB: 2 })).toBe('low'); expect(deviceTier({ cores: 8, memGB: 8, saveData: true })).toBe('low');
    expect(deviceTier({ cores: 4, memGB: 8 })).toBe('mid'); expect(deviceTier({ cores: 8, memGB: 4 })).toBe('mid');
    expect(deviceTier({ cores: 8, memGB: 8 })).toBe('high'); expect(deviceTier({ cores: 12 })).toBe('high');
  });
  it('unknown values count as capable, and a measured slow session wins', () => {
    expect(deviceTier({})).toBe('high'); expect(deviceTier({ cores: 0, memGB: undefined })).toBe('high');
    expect(deviceTier({ cores: 16, memGB: 32, measuredSlow: true })).toBe('low');
  });
});

describe('runIdle', () => {
  afterEach(() => { vi.useRealTimers(); });
  it('runs a job in slices until it reports done, then calls onDone once', () => {
    vi.useFakeTimers(); let n = 0, done = 0; const budgets: number[] = [];
    runIdle(b => { budgets.push(b); return ++n >= 5; }, () => done++);
    vi.runAllTimers(); expect(n).toBe(5); expect(done).toBe(1); expect(budgets.every(b => b > 0)).toBe(true);
  });
  it('stops when cancelled', () => {
    vi.useFakeTimers(); let n = 0, done = 0;
    const cancel = runIdle(() => { n++; return false; }, () => done++);
    vi.advanceTimersByTime(40); cancel(); const at = n; vi.advanceTimersByTime(400); expect(n).toBe(at); expect(done).toBe(0);
  });
});

describe('static garden backgrounds', () => {
  it('the backgrounds a live view caches draw the same at any time; the moving ones do not', async () => {
    const { drawBackground, STATIC_BG } = await import('@/engine/draw/render');
    const { BACKGROUNDS, DEFAULTS } = await import('@/engine/config/settings'); const { resolvePalette } = await import('@/engine/config/theme');
    const C = resolvePalette(DEFAULTS), svg = (k: string, now: number) => { const B = new SvgBackend(F); drawBackground(B, k as never, C, 640, 400, now, false); return B.done(640, 400); };
    for (const k of Object.keys(BACKGROUNDS)) { const same = svg(k, 0) === svg(k, 7777) && svg(k, 0) === svg(k, 123456); if (STATIC_BG.has(k as never)) expect(same, k).toBe(true); }
    for (const k of ['waves', 'bokeh', 'stars', 'voxel']) expect(svg(k, 0) === svg(k, 7777), k).toBe(false);
  });
});

describe('garden frame governor', () => {
  it('capable frames change nothing', async () => {
    const { govern } = await import('@/lib/app/garden-app');
    expect(govern({ scale: 1, dpr: 1, ms: 3, gap: 1, slowN: 0 })).toEqual({ scale: 1, slowN: 0, cap: false, release: true });
    expect(govern({ scale: 1, dpr: 1, ms: 3, gap: 1.25, slowN: 0 }).scale).toBe(1); // a little late is not slow
  });
  it('script-bound frames step down to CSS pixels at most, then ask for the cap', async () => {
    const { govern } = await import('@/lib/app/garden-app');
    expect(govern({ scale: 1, dpr: 1, ms: 13, gap: 1, slowN: 0 }).scale).toBe(1); // already CSS pixels on a 1x screen
    let g = { scale: 1, dpr: 2, ms: 20, gap: 2, slowN: 0 }, cap = false;
    for (let i = 0; i < 6; i++) { const r = govern(g); g = { ...g, scale: r.scale, slowN: r.slowN }; cap ||= r.cap; }
    expect(g.scale).toBe(0.5); expect(cap).toBe(true);
  });
  it('raster-bound frames (late, cheap script) may go below CSS pixels', async () => {
    const { govern, SCALE_FLOOR } = await import('@/lib/app/garden-app');
    expect(govern({ scale: 1, dpr: 1, ms: 3, gap: 1.8, slowN: 0 }).scale).toBe(SCALE_FLOOR);
    expect(govern({ scale: SCALE_FLOOR, dpr: 1, ms: 3, gap: 1.8, slowN: 0 }).scale).toBe(SCALE_FLOOR);
  });
  it('recovers in small steps when frames are cheap, and cheap frames release the cap', async () => {
    const { govern } = await import('@/lib/app/garden-app');
    expect(govern({ scale: 0.5, dpr: 2, ms: 3, gap: 1.05, slowN: 2 })).toEqual({ scale: 0.625, slowN: 0, cap: false, release: true });
    const hold = govern({ scale: 0.5, dpr: 2, ms: 8, gap: 1.05, slowN: 0 }); expect(hold.scale).toBe(0.5); expect(hold.release).toBe(false);
  });
});
describe('garden frame cap threshold', () => {
  it('borderline script time (11-14 ms) lowers resolution but never caps the frame rate', async () => {
    const { govern } = await import('@/lib/app/garden-app');
    let g = { scale: 1, dpr: 2, ms: 12, gap: 1, slowN: 0 }, cap = false;
    for (let i = 0; i < 8; i++) { const r = govern(g); g = { ...g, scale: r.scale, slowN: r.slowN }; cap ||= r.cap; }
    expect(g.scale).toBe(0.5); expect(cap).toBe(false);
  });
});
describe('garden frame gate', () => {
  it('busy frames run at full rate; quiet or capped at about 30 fps; quiet and capped at 15-20 fps', async () => {
    const { frameGate } = await import('@/lib/app/garden-app');
    expect(frameGate(false, false, 0)).toBe(12); expect(frameGate(false, false, 60000)).toBe(12);
    expect(frameGate(true, false, 5000)).toBe(30); expect(frameGate(false, true, 5000)).toBe(30);
    expect(frameGate(true, false, 25000)).toBe(46); expect(frameGate(false, true, 25000)).toBe(46);
    expect(frameGate(true, true, 5000)).toBe(46); expect(frameGate(true, true, 25000)).toBe(66);
  });
});
describe('garden governor while capped', () => {
  it('a capped loop steps resolution down at 1.2x late; an uncapped one waits for 1.4x', async () => {
    const { govern } = await import('@/lib/app/garden-app');
    expect(govern({ scale: 0.75, dpr: 2, ms: 6, gap: 1.3, slowN: 0 }).scale).toBe(0.75);
    expect(govern({ scale: 0.75, dpr: 2, ms: 6, gap: 1.3, slowN: 0, capped: true }).scale).toBe(0.5);
  });
});
describe('lite garden drawing (live view on slow devices only)', () => {
  it('draws fewer shapes than the full look, and only when asked (exports and the SVG renderer never pass it)', async () => {
    const { Scene } = await import('@/engine/garden/scene'); const { Renderer } = await import('@/engine/draw/render'); const { DEFAULTS, sanitize } = await import('@/engine/config/settings');
    const s = sanitize({ ...DEFAULTS, leaf: 'fern', finish: 'cut', bloom: 'hibiscus' }), sc = new Scene(F, s); sc.setSize(800, 500); for (const ch of 'grow slowly') sc.add(ch, -1e5); sc.relayout(true);
    const draw = (lite?: boolean) => { const B = new SvgBackend(F); new Renderer().render(B, 0, sc.opts({ face: false, wind: 0, lite })); return B.parts.length; };
    const full = draw(), lite = draw(true); expect(draw(false)).toBe(full); expect(lite).toBeLessThan(full * 0.8); expect(lite).toBeGreaterThan(full * 0.2);
  });
  it('a capped governor drops below CSS pixels only when frames are more than 1.4x late', async () => {
    const { govern, SCALE_FLOOR } = await import('@/lib/app/garden-app');
    expect(govern({ scale: 0.5, dpr: 2, ms: 6, gap: 1.3, slowN: 0, capped: true }).scale).toBe(0.5);
    expect(govern({ scale: 0.5, dpr: 2, ms: 6, gap: 1.6, slowN: 0, capped: true }).scale).toBe(0.5 * SCALE_FLOOR);
  });
});
describe('trace without temporary arrays', () => {
  it('emits exactly the commands of the midpoint form it replaced', async () => {
    const { trace } = await import('@/engine/core/geom'); type P = [number, number];
    const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const old = (p: P[], closed: boolean) => { const o: number[][] = [], n = p.length; if (n < 2) return o; if (closed) { const s = mid(p[n - 1], p[0]); o.push([s[0], s[1]]); for (let i = 0; i < n; i++) { const q = mid(p[i], p[(i + 1) % n]); o.push([p[i][0], p[i][1], q[0], q[1]]); } o.push([]); } else { o.push([p[0][0], p[0][1]]); for (let i = 1; i < n - 1; i++) { const q = mid(p[i], p[i + 1]); o.push([p[i][0], p[i][1], q[0], q[1]]); } o.push([p[n - 1][0], p[n - 1][1]]); } return o; };
    const rec = (p: P[], closed: boolean) => { const o: number[][] = []; trace({ moveTo: (x, y) => o.push([x, y]), lineTo: (x, y) => o.push([x, y]), quadraticCurveTo: (a, b, x, y) => o.push([a, b, x, y]), closePath: () => o.push([]) }, p, closed); return o; };
    let seed = 3; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 900 - 300;
    for (let n = 0; n < 30; n++) { const p: P[] = Array.from({ length: n }, () => [r(), r()]); for (const c of [true, false]) expect(rec(p, c)).toEqual(old(p, c)); }
  });
});
