'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CanvasBackend } from '@/engine/draw/backend';
import { Renderer } from '@/engine/draw/render';
import { buildPoster, drawPoster, PRESETS, type Poster } from '@/engine/garden/poster';
import { ASPECTS, type AspectId, type Settings } from '@/engine/config/settings';
import { clientFonts, loadFont } from '@/lib/platform/fonts-client';
import { zip } from '@/lib/platform/zip';
import { Btn } from '@/components/ui/controls';
import { radioKeys, rovingTab } from '@/components/ui/roving';
const onRadioKeys = radioKeys();

const download = (blob: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

export function PosterView({ s, set, toast }: { s: Settings; set: (p: Partial<Settings>) => void; toast: (m: string) => void }) {
  const cv = useRef<HTMLCanvasElement>(null), P = useRef<Poster | null>(null), rend = useRef(new Renderer()), t0 = useRef(0), busy = useRef(false), exporting = useRef(false), sRef = useRef(s);
  const [status, setStatus] = useState(''), [ready, setReady] = useState(false), [working, setWorking] = useState(false);
  const gone = useRef(false), recorder = useRef<MediaRecorder | null>(null), shape = useRef('');
  useEffect(() => { gone.current = false; return () => { gone.current = true; if (recorder.current?.state === 'recording') recorder.current.stop(); }; }, []);
  sRef.current = s;
  const key = [s.posterText, s.aspect, s.preset, s.font, s.posterSeed, s.density].join('|');
  useEffect(() => { let off = false; loadFont(clientFonts, s.font).then(() => { if (off) return; P.current = buildPoster(clientFonts, sRef.current); const c = cv.current, p = P.current; if (c && p) { if (c.width !== p.W || c.height !== p.H) { c.width = p.W; c.height = p.H; } const now = performance.now(), motion = [sRef.current.aspect, sRef.current.preset, sRef.current.posterSeed].join('|'); if (motion !== shape.current) { shape.current = motion; t0.current = now; } const g = c.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, p.W, p.H); drawPoster(new CanvasBackend(g, clientFonts), rend.current, p, sRef.current, now - t0.current); } setReady(true); }); return () => { off = true; }; }, [key, s.font]);
  useEffect(() => {
    let raf = 0, last = 0; const c = cv.current; if (!c) return; const g = c.getContext('2d')!, B = new CanvasBackend(g, clientFonts); B.stillBudget = 6;
    const loop = (now: number) => { raf = requestAnimationFrame(loop); const p = P.current; if (!p || busy.current || document.hidden || now - last < 30) return; last = now; B.beginFrame(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, p.W, p.H); drawPoster(B, rend.current, p, sRef.current, now - t0.current); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, []);
  const frameAt = useCallback((c: HTMLCanvasElement, t: number) => { const p = P.current!, g = c.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, p.W, p.H); drawPoster(new CanvasBackend(g, clientFonts), rend.current, p, sRef.current, t); }, []);
  const png = async () => { const c = cv.current, p = P.current; if (!c || !p || busy.current || exporting.current) return; busy.current = true; frameAt(c, (performance.now() - t0.current) % p.T); const b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png')); busy.current = false; if (b) download(b, 'grapotapy-poster.png'); };
  const frames = async () => {
    const c = cv.current, p = P.current; if (!c || !p || busy.current || exporting.current) return; busy.current = true; setWorking(true); const fps = 30, n = Math.round((p.T / 1000) * fps), files: { name: string; data: Uint8Array }[] = [];
    try {
      for (let i = 0; i < n; i++) { if (gone.current) return; frameAt(c, (i * 1000) / fps); const b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png')); if (!b) throw new Error('encode'); files.push({ name: `frame-${String(i).padStart(4, '0')}.png`, data: new Uint8Array(await b.arrayBuffer()) }); setStatus(`Frames ${i + 1}/${n}`); }
      download(zip(files), 'grapotapy-frames.zip'); toast('PNG frames saved');
    } catch { toast('Frame export failed'); } finally { busy.current = false; setStatus(''); setWorking(false); }
  };
  const video = async () => {
    const c = cv.current, p = P.current; if (!c || !p || busy.current || exporting.current) return;
    if (typeof MediaRecorder === 'undefined' || !c.captureStream) { toast('Video export is not supported here, use PNG frames'); return; }
    const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m)); if (!mime) { toast('No video encoder available, use PNG frames'); return; }
    exporting.current = true; setWorking(true); let tracks: MediaStreamTrack[] = [];
    try {
    const stream = c.captureStream(30); tracks = stream.getTracks(); const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 }), chunks: Blob[] = [], done = new Promise(r => { rec.onstop = r; });
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.current = rec; t0.current = performance.now(); setStatus('Recording one loop'); rec.start();
    await new Promise(r => setTimeout(r, p.T + 100)); if (gone.current) return; rec.stop(); await done; if (gone.current) return;
    download(new Blob(chunks, { type: mime.split(';')[0] }), 'grapotapy-poster.' + (mime.startsWith('video/mp4') ? 'mp4' : 'webm')); toast('Video saved');
    } catch { toast('Video export failed'); } finally { tracks.forEach(t => t.stop()); exporting.current = false; recorder.current = null; setStatus(''); setWorking(false); }
  };
  const [w, h] = ASPECTS[s.aspect];
  return (
    <section className="poster" data-testid="poster">
      <div className="pstage"><canvas ref={cv} width={w} height={h} style={{ aspectRatio: `${w} / ${h}` }} aria-label={`Poster loop: ${s.posterText}`} data-testid="poster-canvas" data-ready={ready ? '1' : '0'} /></div>
      <div className="pside" data-notype>
        <fieldset className="pbody" disabled={working}>
          <label className="field"><span className="lbl">Text<b>{[...s.posterText].length}/40</b></span><input className="txt" value={s.posterText} maxLength={40} autoComplete="off" onChange={e => set({ posterText: e.target.value })} data-testid="poster-text" aria-label="Poster text" /></label>
          <div className="field"><div className="lbl" id="l-motion">Motion</div>
            <div className="plist" role="radiogroup" aria-labelledby="l-motion" onKeyDown={onRadioKeys}>{PRESETS.map((p, i) => <button key={p.id} type="button" role="radio" aria-checked={s.preset === p.id} tabIndex={rovingTab(i, PRESETS.findIndex(x => x.id === s.preset))} className={'pp' + (s.preset === p.id ? ' on' : '')} onClick={() => set({ preset: p.id })} data-testid={`preset-${p.id}`}><b>{p.label}</b><small>{p.sub.replace(' · ', ', ')}</small></button>)}</div></div>
          <div className="field"><div className="lbl" id="l-shape">Shape</div>
            <div className="chips" role="radiogroup" aria-labelledby="l-shape" onKeyDown={onRadioKeys}>{(Object.keys(ASPECTS) as AspectId[]).map((a, i, all) => <button key={a} type="button" role="radio" aria-checked={s.aspect === a} tabIndex={rovingTab(i, all.indexOf(s.aspect))} className={'chip' + (s.aspect === a ? ' on' : '')} onClick={() => set({ aspect: a })} data-testid={`aspect-${a}`}>{a}</button>)}</div></div>
          <Btn onClick={() => set({ posterSeed: Math.floor(Math.random() * 1e6) })} testid="poster-reseed">Try a new arrangement</Btn>
        </fieldset>
        <div className="pfoot">
          <Btn onClick={video} testid="poster-video" disabled={working} kind="primary" wide>Save video</Btn>
          <div className="more"><Btn onClick={png} testid="poster-png" disabled={working} kind="quiet">Save PNG</Btn><Btn onClick={frames} testid="poster-frames" disabled={working} kind="quiet">Save PNG frames</Btn></div>
          <div className="status" role="status" aria-live="polite">{status}</div>
        </div>
      </div>
    </section>
  );
}
