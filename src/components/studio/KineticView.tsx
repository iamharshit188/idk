'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasBackend } from '@/engine/draw/backend';
import { ASPECTS, FONT_IDS, type AspectId } from '@/engine/config/settings';
import { K_BARS, K_BLUR, K_CASES, K_DEFAULTS, K_MAX_TEXT, K_MIX, K_MOODS, K_PALETTES, K_PATTERNS, type KSettings } from '@/engine/kinetic/config';
import { TEMPLATES, caseOf, cleanK, recase, kFont, skipped, kPattern, kSize, loopSeconds, renderKinetic, renderKineticSvg, templateById } from '@/engine/kinetic/render';
import { Beat, PATTERNS, type Vary } from '@/lib/audio/beat';
import { clientFonts, loadFont } from '@/lib/platform/fonts-client';
import { loadKinetic, saveKinetic } from '@/lib/platform/kstorage';
import { Btn, Chips, Section, Slider } from '@/components/ui/controls';

const download = (blob: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
const BLUR_OPTS = K_BLUR as unknown as Record<string, string>;
const PATTERN_OPTS = { auto: 'Template', ...K_PATTERNS } as Record<string, string>;
const FONT_OPTS = { auto: 'Template', ...FONT_IDS } as Record<string, string>;
const BAR_OPTS = Object.fromEntries(K_BARS.map(b => [String(b), `${b} bars`])) as Record<string, string>;
const MOOD_OPTS = K_MOODS as unknown as Record<string, string>, MIX_OPTS = K_MIX as unknown as Record<string, string>, CASE_OPTS = K_CASES as unknown as Record<string, string>, PACE_OPTS: Record<string, string> = { '0.5': 'Half', '1': 'Normal', '2': 'Double' }; // keys mirror K_PACE
const vary = (s: KSettings): Vary => ({ mood: s.mood, key: s.key, mix: s.mix, seed: s.seed });
const ASPECT_OPTS = Object.fromEntries(Object.keys(ASPECTS).map(a => [a, a])) as Record<string, string>;
const PREVIEW_MAX = 900, REC_MAX = 1280, STILL = 2.3;
/** the frame an export or a still preview shows: a beat that has just landed and settled */
const settled = (t: number, bpm: number) => ((Math.floor((t * bpm) / 60 - 0.3) + 0.3) * 60) / bpm;
const fitSize = (w: number, h: number, max: number): [number, number] => { const k = Math.min(1, max / Math.max(w, h)); return [Math.round(w * k), Math.round(h * k)]; };

/** The Kinetic mode: beat-synced typographic edits. Preview runs on the beat engine's clock so picture and drums stay locked. */
export function KineticView({ toast }: { toast: (m: string) => void }) {
  const cv = useRef<HTMLCanvasElement>(null), beat = useRef<Beat | null>(null), idle0 = useRef(0), busy = useRef(false), taps = useRef<number[]>([]), alive = useRef(true), cancelRec = useRef(false), reduced = useRef(false), recCv = useRef<HTMLCanvasElement | null>(null);
  const [k, setK] = useState<KSettings>(K_DEFAULTS), [playing, setPlaying] = useState(false), [thumbs, setThumbs] = useState<Record<string, string>>({}), [ready, setReady] = useState(false), [allFonts, setAllFonts] = useState(false), [recording, setRecording] = useState(false), [prog, setProg] = useState(0);
  const kRef = useRef(k), qRef = useRef(1); kRef.current = k; const recRef = useRef(recording); recRef.current = recording; const playRef = useRef(playing); playRef.current = playing;
  const tpl = templateById(k.template), set = useCallback((p: Partial<KSettings>) => setK(prev => { const n = cleanK({ ...prev, ...p }, prev); saveKinetic(n); return n; }), []);
  const font = kFont(k, tpl);

  useEffect(() => { alive.current = true; reduced.current = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches; setK(loadKinetic()); beat.current = new Beat(); idle0.current = performance.now(); return () => { alive.current = false; beat.current?.dispose(); beat.current = null; }; }, []);
  // the other templates' fonts (thumbnails) load one per idle slot after the current one is ready, so parsing never competes with the first frames
  useEffect(() => {
    if (!ready) return; let off = false; const idle = () => new Promise<void>(r => { const w = window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }; if (w.requestIdleCallback) w.requestIdleCallback(() => r(), { timeout: 400 }); else setTimeout(r, 40); });
    (async () => { for (const f of new Set(TEMPLATES.flatMap(t => [t.font, ...(t.extra ?? [])]))) { if (off) return; await loadFont(clientFonts, f); await idle(); } if (!off) setAllFonts(true); })();
    return () => { off = true; };
  }, [ready]);
  useEffect(() => { let off = false; Promise.all([font, ...(tpl.extra ?? [])].map(f => loadFont(clientFonts, f))).then(() => { if (!off) setReady(true); }); return () => { off = true; }; }, [font, tpl]);

  const now = useCallback(() => { const b = beat.current; if (playRef.current && b?.playing) return b.time() ?? 0; if (reduced.current) return (STILL * 60) / kRef.current.bpm; return (performance.now() - idle0.current) / 1000; }, []);
  /** keep the beat position when tempo changes, so the edit does not jump */
  const retempo = useCallback((bpm: number) => {
    const cur = kRef.current, pos = (now() * cur.bpm) / 60, nt = (pos * 60) / bpm; idle0.current = performance.now() - nt * 1000;
    if (playRef.current && beat.current) beat.current.start(bpm, kPattern(cur, templateById(cur.template)), cur.volume, nt, vary(cur));
  }, [now]);

  // preview canvas: pixel size follows the displayed size (never more than needed), the governor can step it down further
  const stageEl = useRef<HTMLDivElement>(null), [avail, setAvail] = useState<[number, number] | null>(null), [res, setRes] = useState(1), vis = useRef(true), readyRef = useRef(false); readyRef.current = ready;
  useEffect(() => {
    const el = stageEl.current; if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { const w = Math.floor(el.clientWidth - 32), h = Math.floor(el.clientHeight - 28); setAvail(a => (a && a[0] === w && a[1] === h) || w < 40 || h < 40 ? a : [w, h]); }); ro.observe(el); return () => ro.disconnect();
  }, []);
  useEffect(() => { const c = cv.current; if (!c || typeof IntersectionObserver === 'undefined') return; const io = new IntersectionObserver(e => { vis.current = e[e.length - 1].isIntersecting; }); io.observe(c); return () => io.disconnect(); }, []);
  const size = useMemo(() => kSize(k), [k.aspect]), [aw, ah] = size;
  const disp = useMemo<[number, number] | null>(() => { if (!avail) return null; const f = Math.min(avail[0] / aw, avail[1] / ah); return [Math.max(40, Math.floor(aw * f)), Math.max(40, Math.floor(ah * f))]; }, [avail, aw, ah]);
  const dpr = typeof devicePixelRatio === 'number' ? Math.min(devicePixelRatio, 2) : 1;
  const [pw, ph] = fitSize(aw, ah, Math.max(160, Math.round(Math.min(PREVIEW_MAX, disp ? Math.max(disp[0], disp[1]) * dpr : PREVIEW_MAX) * res)));

  // preview loop: 30 fps cap, paused when hidden or scrolled away, a still frame is drawn once under reduced motion, quality and resolution follow the measured cost
  useEffect(() => {
    let raf = 0, last = 0, flip = false, ema = 0, gap = 0, n = 0, lo = 0, hi = 0, key: [KSettings, number, number, boolean] | null = null; const c = cv.current; if (!c) return; const g = c.getContext('2d', { alpha: false })!, B = new CanvasBackend(g, clientFonts); let iv = 0, prevTs = 0, target = 1000 / 30; // iv: the display's own frame interval, so 50/75/144 Hz screens get a whole number of vsyncs per drawn frame
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop); const d = ts - prevTs; prevTs = ts; if (d > 3 && d < 34) { iv = iv ? Math.min(iv * 1.002, d) : d; target = iv * Math.max(1, Math.round(1000 / 30 / iv - 0.1)); }
      if (!vis.current || document.hidden) { last = 0; return; }
      const dt = ts - last; if (last && dt < target - 3) return; if (recRef.current) { last = 0; if ((flip = !flip) || !recCv.current) return; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(recCv.current, 0, 0, c.width, c.height); return; }
      const s = kRef.current, t = now(); if (reduced.current && !playRef.current && key && key[0] === s && key[1] === t && key[2] === c.width && key[3] === readyRef.current) { last = ts; return; }
      if (reduced.current) key = [s, t, c.width, readyRef.current]; if (last) { const x = Math.min(dt, 2 * target); gap = gap ? gap * 0.9 + x * 0.1 : x; } last = ts;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height);
      const t0 = performance.now(); renderKinetic(B, clientFonts, s, t, c.width, c.height, qRef.current); const ms = performance.now() - t0; ema = ema ? ema * 0.9 + ms * 0.1 : ms;
      if (++n % 6 === 0) {
        const q0 = qRef.current;
        if (ema > 14 || gap > target * 1.3) { if (q0 > 0.2) qRef.current = Math.max(0.2, q0 - 0.35); else if (++lo >= 3) { lo = 0; setRes(r => Math.max(0.5, r - 0.25)); } hi = 0; }
        else if (ema < 6 && gap < target * 1.14) { qRef.current = Math.min(1, q0 + 0.05); if (qRef.current === 1 && ++hi >= 40) { hi = 0; setRes(r => Math.min(1, r + 0.25)); } }
        if (qRef.current !== q0) ema = 0;
      }
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [now, pw, ph]);

  // template thumbnails follow the text (debounced), one template per tick so typing never stalls on a 12-frame batch
  useEffect(() => {
    if (!allFonts) return; let off = false, to = 0; const todo = [...TEMPLATES], acc: Record<string, string> = {};
    const step = () => {
      if (off) return; const t = todo.shift(); if (!t) return;
      try { const s = cleanK({ ...kRef.current, template: t.id, bpm: t.bpm, palette: -1, font: 'auto', aspect: '1:1', mblur: 'off' }), url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(renderKineticSvg(clientFonts, s, (3.5 * 60) / t.bpm, 200, 200)); acc[t.id] = url; } catch { /* skip */ }
      if (!todo.length || todo.length % 4 === 0) setThumbs(o => ({ ...o, ...acc }));
      to = window.setTimeout(step, 16);
    };
    to = window.setTimeout(step, 220); return () => { off = true; clearTimeout(to); };
  }, [k.text, k.energy, k.seed, allFonts]);

  const play = () => {
    const b = beat.current; if (!b) return;
    if (playing) { b.stop(); setPlaying(false); idle0.current = performance.now(); return; }
    b.start(k.bpm, kPattern(k, tpl), k.volume, 0, vary(k)); playRef.current = true; setPlaying(true);
  };
  useEffect(() => { if (playing) beat.current?.setVolume(k.volume); }, [k.volume, playing]);
  // a different pattern or template while playing restarts the drums at the same beat position
  const restartKey = [k.pattern, k.template, k.mood, k.mix, k.key, k.seed].join('|');
  useEffect(() => { const cur = kRef.current; if (playRef.current && beat.current) beat.current.start(cur.bpm, kPattern(cur, templateById(cur.template)), cur.volume, now(), vary(cur)); }, [restartKey, now]);

  const tap = () => { const t = performance.now(), a = taps.current; if (a.length && t - a[a.length - 1] > 2200) a.length = 0; a.push(t); if (a.length > 6) a.shift(); if (a.length >= 3) { const iv = (a[a.length - 1] - a[0]) / (a.length - 1), bpm = Math.round(60000 / iv); if (bpm >= 60 && bpm <= 180) { retempo(bpm); set({ bpm }); } } };
  const shuffle = () => { const t = TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)], idx = Math.floor(Math.random() * K_PALETTES.length); retempo(t.bpm); set({ template: t.id, bpm: t.bpm, palette: Math.random() < 0.5 ? -1 : idx, pattern: 'auto', font: 'auto' }); };

  const render = async (w: number, h: number, t: number) => { await loadFont(clientFonts, font); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; renderKinetic(new CanvasBackend(g, clientFonts), clientFonts, kRef.current, t, w, h); return c; };
  const png = async () => {
    if (busy.current) return; busy.current = true;
    try { const [w, h] = kSize(k), c = await render(w, h, settled(now(), k.bpm)), b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png')); if (b) { download(b, `grapotapy-kinetic-${k.template}.png`); toast('PNG saved'); } } catch { toast('Export failed'); } finally { busy.current = false; }
  };
  const video = async () => {
    if (busy.current) return; if (typeof MediaRecorder === 'undefined') { toast('Video export is not supported here, use PNG'); return; }
    const [fw, fh] = kSize(k), [w, h] = fitSize(fw, fh, REC_MAX), c = document.createElement('canvas'); c.width = w; c.height = h; recCv.current = c; if (!c.captureStream) { toast('Video export is not supported here, use PNG'); return; }
    const b = beat.current; if (!b) return; const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(m => MediaRecorder.isTypeSupported(m)); if (!mime) { toast('No video encoder available, use PNG'); return; }
    busy.current = true; cancelRec.current = false; setProg(0); setRecording(true); let rec: MediaRecorder | null = null;
    try {
      await loadFont(clientFonts, font); if (!alive.current) return;
      const pat = kPattern(k, tpl), len = loopSeconds(k), g = c.getContext('2d')!, B = new CanvasBackend(g, clientFonts), name = `grapotapy-kinetic-${k.template}.${mime.startsWith('video/mp4') ? 'mp4' : 'webm'}`;
      b.start(k.bpm, pat, k.volume, 0, vary(k)); setPlaying(true); playRef.current = true; await b.awake(); if (!alive.current) return;
      const vs = c.captureStream(30), as = pat === 'off' ? null : b.stream(); as?.getAudioTracks().forEach(t => vs.addTrack(t));
      rec = new MediaRecorder(vs, { mimeType: mime, videoBitsPerSecond: 6e6 }); const chunks: Blob[] = []; rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); }; rec.start(250);
      let shown = -1;
      let lastR = 0; const hide = () => { if (document.hidden) cancelRec.current = true; }; document.addEventListener('visibilitychange', hide);
      try {
        await new Promise<void>(res => { const loop = (ts = 0) => { if (cancelRec.current || !alive.current) { res(); return; } if (lastR && ts - lastR < 30) { requestAnimationFrame(loop); return; } lastR = ts; const t = b.time() ?? 0; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); renderKinetic(B, clientFonts, kRef.current, t, w, h, 1); const pc = Math.min(100, Math.floor((t / len) * 100)); if (pc !== shown) { shown = pc; setProg(pc); } if (t >= len) res(); else requestAnimationFrame(loop); }; loop(); });
      } finally { document.removeEventListener('visibilitychange', hide); }
      const done = new Promise<void>(r => { rec!.onstop = () => r(); }); if (rec.state !== 'inactive') rec.stop(); await done;
      if (!alive.current) return;
      if (cancelRec.current) { toast('Recording cancelled'); return; }
      download(new Blob(chunks, { type: mime.split(';')[0] }), name); toast('Video saved');
    } catch { if (rec && rec.state !== 'inactive') { try { rec.stop(); } catch { /* ignore */ } } if (alive.current) toast('Export failed'); }
    finally { busy.current = false; recCv.current = null; b.releaseStream(); if (alive.current) { b.stop(); setPlaying(false); playRef.current = false; idle0.current = performance.now(); setRecording(false); setProg(0); } }
  };

  const lost = ready ? skipped(clientFonts, font, recase(k.text, caseOf(k, tpl))) : 0;
  return (
    <section className="poster kinetic" data-testid="kinetic">
      <div className="pstage" ref={stageEl}>
        <canvas ref={cv} width={pw} height={ph} style={disp ? { width: disp[0], height: disp[1] } : { aspectRatio: `${aw} / ${ah}` }} aria-label={`Kinetic typography: ${k.text}`} data-testid="kinetic-canvas" data-ready={ready ? '1' : '0'} />
      </div>
      <div className="pside" data-notype>
        <div className="row kbar">{recording
          ? <><div className="kprog" role="progressbar" aria-label="Recording" aria-valuemin={0} aria-valuemax={100} aria-valuenow={prog} data-testid="k-progress"><i style={{ width: prog + '%' }} /><span>Recording {prog}%</span></div><Btn onClick={() => { cancelRec.current = true; }} testid="k-cancel">Cancel</Btn></>
          : <><Btn onClick={play} on={playing} testid="k-play">{playing ? 'Stop beat' : 'Play with beat'}</Btn><Btn onClick={shuffle} testid="k-shuffle">Shuffle</Btn></>}</div>
        <div className="kctl" inert={recording}>
        <label className="field"><span className="lbl">Text<b>{[...k.text].length}/{K_MAX_TEXT}</b></span><textarea className="txt" rows={2} value={k.text} maxLength={K_MAX_TEXT} onChange={e => set({ text: e.target.value })} data-testid="k-text" aria-label="Kinetic text" />
          {lost > 0 && <span className="khint warn" role="note" data-testid="k-skipped">{lost} character{lost > 1 ? 's' : ''} not in this typeface, skipped</span>}</label>
        <div className="field"><div className="lbl">Template<b>{tpl.group}</b></div>
          <div className="ktpl" role="radiogroup" aria-label="Kinetic template">{TEMPLATES.map(t => (
            <button key={t.id} role="radio" aria-checked={k.template === t.id} className={'kt' + (k.template === t.id ? ' on' : '')} onClick={() => { retempo(t.bpm); set({ template: t.id, bpm: t.bpm }); }} data-testid={`k-tpl-${t.id}`} title={t.desc}>
              {thumbs[t.id] ? <img src={thumbs[t.id]} alt="" width={96} height={96} /> : <span className="kph" />}<b>{t.label}</b>
            </button>))}</div>
          <div className="khint">{tpl.desc}</div></div>
        <Slider label="Tempo" value={k.bpm} min={60} max={180} step={1} onChange={v => { retempo(v); set({ bpm: v }); }} fmt={v => v + ' bpm'} />
        <div className="row"><Btn onClick={tap} testid="k-tap">Tap tempo</Btn></div>
        <Chips label="Beat" value={k.pattern as string} options={PATTERN_OPTS} onChange={v => { const g = Object.hasOwn(PATTERNS, v) ? PATTERNS[v as keyof typeof PATTERNS].bpm : null; if (g) retempo(g); set({ pattern: v as KSettings['pattern'], ...(g ? { bpm: g } : {}) }); }} />
        <Slider label="Beat volume" value={k.volume} min={0} max={1} step={0.05} onChange={v => set({ volume: v })} fmt={v => Math.round(v * 100) + '%'} />
        <Slider label="Energy" value={k.energy} min={0.4} max={1.6} step={0.05} onChange={v => set({ energy: v })} fmt={v => v.toFixed(2) + 'x'} />
        <Chips label="Shape" value={k.aspect as string} options={ASPECT_OPTS} onChange={v => set({ aspect: v as AspectId })} />
        <div className="field"><div className="lbl">Colour</div>
          <div className="kpal" role="radiogroup" aria-label="Kinetic colours">
            <button role="radio" aria-checked={k.palette === -1} className={'ksw auto' + (k.palette === -1 ? ' on' : '')} onClick={() => set({ palette: -1 })} data-testid="k-pal-auto" aria-label="Template colours">Auto</button>
            {K_PALETTES.map((p, i) => <button key={p.n} role="radio" aria-checked={k.palette === i} className={'ksw' + (k.palette === i ? ' on' : '')} onClick={() => set({ palette: i })} title={p.n} aria-label={p.n} data-testid={`k-pal-${i}`} style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.a} 50%)` }} />)}
          </div></div>
        <Chips label="Motion blur" value={k.mblur} options={BLUR_OPTS} onChange={v => set({ mblur: v as KSettings['mblur'] })} />
        <Slider label="Film FX" value={k.fx} min={0} max={1.5} step={0.05} onChange={v => set({ fx: v })} fmt={v => Math.round(v * 100) + '%'} />
        <Chips label="Typeface" value={k.font as string} options={FONT_OPTS} onChange={v => set({ font: v as KSettings['font'] })} />
        <Chips label="Length" value={String(k.bars)} options={BAR_OPTS} onChange={v => set({ bars: Number(v) as KSettings['bars'] })} />
        <Section id="song" title="Song" hint="mood, band, key, variation">
          <Chips label="Mood" value={k.mood as string} options={MOOD_OPTS} onChange={v => set({ mood: v as KSettings['mood'] })} />
          <Chips label="Band" value={k.mix} options={MIX_OPTS} onChange={v => set({ mix: v as KSettings['mix'] })} />
          <Slider label="Key" value={k.key} min={-3} max={3} step={1} onChange={v => set({ key: v })} fmt={v => (v > 0 ? '+' : '') + v + ' st'} />
          <div className="row"><Btn onClick={() => set({ seed: Math.floor(Math.random() * 1e6) })} testid="k-variation">New variation</Btn></div>
        </Section>
        <Section id="layout" title="Layout" hint="size, position, tilt, case, speed, camera">
          <Slider label="Text size" value={k.tscale} min={0.5} max={1.6} step={0.05} onChange={v => set({ tscale: v })} fmt={v => Math.round(v * 100) + '%'} />
          <Slider label="Move across" value={k.tx} min={-0.4} max={0.4} step={0.02} onChange={v => set({ tx: v })} fmt={v => Math.round(v * 100) + '%'} />
          <Slider label="Move down" value={k.ty} min={-0.4} max={0.4} step={0.02} onChange={v => set({ ty: v })} fmt={v => Math.round(v * 100) + '%'} />
          <Slider label="Tilt" value={k.tilt} min={-25} max={25} step={1} onChange={v => set({ tilt: v })} fmt={v => v + ' deg'} />
          <Chips label="Case" value={k.tcase as string} options={CASE_OPTS} onChange={v => set({ tcase: v as KSettings['tcase'] })} />
          <Chips label="Speed" value={String(k.pace)} options={PACE_OPTS} onChange={v => set({ pace: Number(v) })} />
          <Slider label="Camera" value={k.cam} min={0} max={2} step={0.05} onChange={v => set({ cam: v })} fmt={v => Math.round(v * 100) + '%'} />
          <div className="row"><Btn onClick={() => set({ tscale: 1, tx: 0, ty: 0, tilt: 0, tcase: 'auto', pace: 1, cam: 1 })} testid="k-layout-reset">Reset layout</Btn></div>
        </Section>
        <div className="row"><Btn onClick={png} testid="k-png">PNG</Btn><Btn onClick={video} testid="k-video">Video</Btn></div>
        </div>
        <div className="status" role="status" aria-live="polite" data-testid="k-status">{recording ? `Recording ${k.bars} bars, ${Math.round(loopSeconds(k))} s` : ''}</div>
      </div>
    </section>
  );
}
