'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasBackend } from '@/engine/draw/backend';
import { ASPECTS, FONT_IDS, type AspectId } from '@/engine/config/settings';
import { PALETTES } from '@/engine/config/palettes';
import { K_BARS, K_DEFAULTS, K_MAX_TEXT, K_PATTERNS, type KSettings } from '@/engine/kinetic/config';
import { TEMPLATES, cleanK, kFont, kPattern, kSize, loopSeconds, renderKinetic, renderKineticSvg, templateById } from '@/engine/kinetic/render';
import { Beat } from '@/lib/audio/beat';
import { clientFonts, loadFont } from '@/lib/platform/fonts-client';
import { loadKinetic, saveKinetic } from '@/lib/platform/storage';
import { Btn, Chips, Slider } from '@/components/ui/controls';

const download = (blob: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
const SWATCHES = ['Rose noir', 'Riso', 'Cut-out', 'Night market', 'Cyanotype', 'Nebula', 'Sunset', 'Poppy field', 'Retro print', 'Cotton', 'Moon garden', 'Sunflower', 'Velvet', 'Aster'];
const PATTERN_OPTS = { auto: 'Template', ...K_PATTERNS } as Record<string, string>;
const FONT_OPTS = { auto: 'Template', ...FONT_IDS } as Record<string, string>;
const BAR_OPTS = Object.fromEntries(K_BARS.map(b => [String(b), `${b} bars`])) as Record<string, string>;
const ASPECT_OPTS = Object.fromEntries(Object.keys(ASPECTS).map(a => [a, a])) as Record<string, string>;
const PREVIEW_MAX = 900, REC_MAX = 1280;
const fitSize = (w: number, h: number, max: number): [number, number] => { const k = Math.min(1, max / Math.max(w, h)); return [Math.round(w * k), Math.round(h * k)]; };

/** The Kinetic mode: beat-synced typographic edits. Preview runs on the beat engine's clock so picture and drums stay locked. */
export function KineticView({ toast }: { toast: (m: string) => void }) {
  const cv = useRef<HTMLCanvasElement>(null), beat = useRef<Beat | null>(null), idle0 = useRef(0), busy = useRef(false), dots = useRef<(HTMLSpanElement | null)[]>([]), taps = useRef<number[]>([]);
  const [k, setK] = useState<KSettings>(K_DEFAULTS), [playing, setPlaying] = useState(false), [status, setStatus] = useState(''), [thumbs, setThumbs] = useState<Record<string, string>>({}), [ready, setReady] = useState(false);
  const kRef = useRef(k); kRef.current = k; const playRef = useRef(playing); playRef.current = playing;
  const tpl = templateById(k.template), set = useCallback((p: Partial<KSettings>) => setK(prev => { const n = cleanK({ ...prev, ...p }, prev); saveKinetic(n); return n; }), []);
  const font = kFont(k, tpl);

  useEffect(() => { setK(loadKinetic()); beat.current = new Beat(); idle0.current = performance.now(); return () => { beat.current?.dispose(); beat.current = null; }; }, []);
  useEffect(() => { let off = false; Promise.all([...new Set(TEMPLATES.map(t => t.font))].map(f => loadFont(clientFonts, f))).then(() => { if (!off) setReady(true); }); return () => { off = true; }; }, []);
  useEffect(() => { let off = false; loadFont(clientFonts, font).then(() => { if (!off) setReady(true); }); return () => { off = true; }; }, [font]);

  const now = useCallback(() => { const b = beat.current; if (playRef.current && b?.playing) return b.time() ?? 0; return (performance.now() - idle0.current) / 1000; }, []);
  /** keep the beat position when tempo changes, so the edit does not jump */
  const retempo = useCallback((bpm: number) => {
    const cur = kRef.current, pos = (now() * cur.bpm) / 60, nt = (pos * 60) / bpm; idle0.current = performance.now() - nt * 1000;
    if (playRef.current && beat.current) beat.current.start(bpm, kPattern(cur, templateById(cur.template)), cur.volume, nt);
  }, [now]);

  // preview loop
  const size = useMemo(() => kSize(k), [k]), [pw, ph] = fitSize(size[0], size[1], PREVIEW_MAX);
  useEffect(() => {
    let raf = 0; const c = cv.current; if (!c) return; const g = c.getContext('2d')!, B = new CanvasBackend(g, clientFonts);
    const loop = () => {
      raf = requestAnimationFrame(loop); if (busy.current) return; const s = kRef.current, t = now(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height);
      renderKinetic(B, clientFonts, s, t, c.width, c.height);
      const step = Math.floor((t * s.bpm) / 60); dots.current.forEach((d, i) => { if (d) d.dataset.on = i === ((step % 4) + 4) % 4 ? '1' : '0'; });
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [now, pw, ph]);

  // template thumbnails follow the text (debounced)
  useEffect(() => {
    if (!ready) return; const id = setTimeout(() => { const o: Record<string, string> = {}; for (const t of TEMPLATES) { try { const s = cleanK({ ...kRef.current, template: t.id, bpm: t.bpm, palette: -1, font: 'auto', aspect: '1:1' }); o[t.id] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(renderKineticSvg(clientFonts, s, (2.3 * 60) / t.bpm, 200, 200)); } catch { /* skip */ } } setThumbs(o); }, 220);
    return () => clearTimeout(id);
  }, [k.text, k.energy, k.seed, ready]);

  const play = () => {
    const b = beat.current; if (!b) return;
    if (playing) { b.stop(); setPlaying(false); idle0.current = performance.now(); return; }
    b.start(k.bpm, kPattern(k, tpl), k.volume, 0); playRef.current = true; setPlaying(true);
  };
  useEffect(() => { if (playing) beat.current?.setVolume(k.volume); }, [k.volume, playing]);
  // a different pattern or template while playing restarts the drums at the same beat position
  const restartKey = k.pattern + '|' + k.template;
  useEffect(() => { const cur = kRef.current; if (playRef.current && beat.current) beat.current.start(cur.bpm, kPattern(cur, templateById(cur.template)), cur.volume, now()); }, [restartKey, now]);

  const tap = () => { const t = performance.now(), a = taps.current; if (a.length && t - a[a.length - 1] > 2200) a.length = 0; a.push(t); if (a.length > 6) a.shift(); if (a.length >= 3) { const iv = (a[a.length - 1] - a[0]) / (a.length - 1), bpm = Math.round(60000 / iv); if (bpm >= 60 && bpm <= 180) { retempo(bpm); set({ bpm }); } } };
  const shuffle = () => { const t = TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)], p = SWATCHES[Math.floor(Math.random() * SWATCHES.length)]; const idx = PALETTES.findIndex(q => q.n === p); retempo(t.bpm); set({ template: t.id, bpm: t.bpm, palette: Math.random() < 0.5 ? -1 : idx, pattern: 'auto', font: 'auto' }); };

  const render = async (w: number, h: number, t: number) => { await loadFont(clientFonts, font); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; renderKinetic(new CanvasBackend(g, clientFonts), clientFonts, kRef.current, t, w, h); return c; };
  const png = async () => {
    if (busy.current) return; busy.current = true;
    try { const [w, h] = kSize(k), c = await render(w, h, now()), b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png')); if (b) { download(b, `grapotapy-kinetic-${k.template}.png`); toast('PNG saved'); } } catch { toast('Export failed'); } finally { busy.current = false; }
  };
  const video = async () => {
    if (busy.current) return; if (typeof MediaRecorder === 'undefined') { toast('Video export is not supported here, use PNG'); return; }
    const [fw, fh] = kSize(k), [w, h] = fitSize(fw, fh, REC_MAX), c = document.createElement('canvas'); c.width = w; c.height = h; if (!c.captureStream) { toast('Video export is not supported here, use PNG'); return; }
    const b = beat.current; if (!b) return; busy.current = true; await loadFont(clientFonts, font);
    const pat = kPattern(k, tpl), len = loopSeconds(k), g = c.getContext('2d')!, B = new CanvasBackend(g, clientFonts);
    b.start(k.bpm, pat, k.volume, 0); setPlaying(true); playRef.current = true;
    const vs = c.captureStream(30), as = pat === 'off' ? null : b.stream(); as?.getAudioTracks().forEach(t => vs.addTrack(t));
    const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(m => MediaRecorder.isTypeSupported(m)); if (!mime) { busy.current = false; toast('No video encoder available, use PNG'); return; }
    const rec = new MediaRecorder(vs, { mimeType: mime, videoBitsPerSecond: 6e6 }), chunks: Blob[] = []; rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    setStatus(`Recording ${k.bars} bars (${Math.round(len)} s)`); rec.start(250);
    await new Promise<void>(res => { const loop = () => { const t = b.time() ?? 0; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); renderKinetic(B, clientFonts, kRef.current, t, w, h); if (t >= len) res(); else requestAnimationFrame(loop); }; loop(); });
    const done = new Promise<void>(r => { rec.onstop = () => r(); }); rec.stop(); await done;
    b.stop(); setPlaying(false); playRef.current = false; idle0.current = performance.now(); busy.current = false; setStatus('');
    download(new Blob(chunks, { type: mime.split(';')[0] }), `grapotapy-kinetic-${k.template}.${mime.startsWith('video/mp4') ? 'mp4' : 'webm'}`); toast('Video saved');
  };

  const [aw, ah] = size;
  return (
    <section className="poster kinetic" data-testid="kinetic">
      <div className="pstage">
        <canvas ref={cv} width={pw} height={ph} style={{ aspectRatio: `${aw} / ${ah}` }} aria-label={`Kinetic typography: ${k.text}`} data-testid="kinetic-canvas" data-ready={ready ? '1' : '0'} />
        <div className="kdots" aria-hidden="true">{[0, 1, 2, 3].map(i => <span key={i} ref={el => { dots.current[i] = el; }} data-on="0" />)}</div>
      </div>
      <div className="pside" data-notype>
        <div className="row kbar"><Btn onClick={play} on={playing} testid="k-play">{playing ? 'Stop beat' : 'Play with beat'}</Btn><Btn onClick={shuffle} testid="k-shuffle">Shuffle</Btn></div>
        <label className="field"><span className="lbl">Text<b>{[...k.text].length}/{K_MAX_TEXT}</b></span><textarea className="txt" rows={2} value={k.text} maxLength={K_MAX_TEXT} onChange={e => set({ text: e.target.value })} data-testid="k-text" aria-label="Kinetic text" /></label>
        <div className="field"><div className="lbl">Template<b>{tpl.group}</b></div>
          <div className="ktpl" role="radiogroup" aria-label="Kinetic template">{TEMPLATES.map(t => (
            <button key={t.id} role="radio" aria-checked={k.template === t.id} className={'kt' + (k.template === t.id ? ' on' : '')} onClick={() => { retempo(t.bpm); set({ template: t.id, bpm: t.bpm }); }} data-testid={`k-tpl-${t.id}`} title={t.desc}>
              {thumbs[t.id] ? <img src={thumbs[t.id]} alt="" width={96} height={96} /> : <span className="kph" />}<b>{t.label}</b>
            </button>))}</div>
          <div className="khint">{tpl.desc}</div></div>
        <Slider label="Tempo" value={k.bpm} min={60} max={180} step={1} onChange={v => { retempo(v); set({ bpm: v }); }} fmt={v => v + ' bpm'} />
        <div className="row"><Btn onClick={tap} testid="k-tap">Tap tempo</Btn></div>
        <Chips label="Beat" value={k.pattern as string} options={PATTERN_OPTS} onChange={v => set({ pattern: v as KSettings['pattern'] })} />
        <Slider label="Beat volume" value={k.volume} min={0} max={1} step={0.05} onChange={v => set({ volume: v })} fmt={v => Math.round(v * 100) + '%'} />
        <Slider label="Energy" value={k.energy} min={0.4} max={1.6} step={0.05} onChange={v => set({ energy: v })} fmt={v => v.toFixed(2) + 'x'} />
        <Chips label="Shape" value={k.aspect as string} options={ASPECT_OPTS} onChange={v => set({ aspect: v as AspectId })} />
        <div className="field"><div className="lbl">Colour</div>
          <div className="kpal" role="radiogroup" aria-label="Kinetic colours">
            <button role="radio" aria-checked={k.palette === -1} className={'ksw auto' + (k.palette === -1 ? ' on' : '')} onClick={() => set({ palette: -1 })} data-testid="k-pal-auto" aria-label="Template colours">Auto</button>
            {SWATCHES.map(n => { const i = PALETTES.findIndex(q => q.n === n), p = PALETTES[i]; return <button key={n} role="radio" aria-checked={k.palette === i} className={'ksw' + (k.palette === i ? ' on' : '')} onClick={() => set({ palette: i })} title={n} aria-label={n} data-testid={`k-pal-${i}`} style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.flower} 50%)` }} />; })}
          </div></div>
        <Chips label="Typeface" value={k.font as string} options={FONT_OPTS} onChange={v => set({ font: v as KSettings['font'] })} />
        <Chips label="Length" value={String(k.bars)} options={BAR_OPTS} onChange={v => set({ bars: Number(v) as KSettings['bars'] })} />
        <div className="row"><Btn onClick={png} testid="k-png">PNG</Btn><Btn onClick={video} testid="k-video">Video</Btn></div>
        <div className="status" role="status" aria-live="polite" data-testid="k-status">{status}</div>
      </div>
    </section>
  );
}
