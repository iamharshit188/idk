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
