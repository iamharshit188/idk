'use client';
import { useEffect, useRef, useState } from 'react';
import { Btn, Chips, Toggle } from '@/components/ui/controls';
import type { Track } from '@/components/studio/kinetic/track';

const BAR_OPTS: Record<string, string> = { '0': '1st beat', '1': '2nd beat', '2': '3rd beat', '3': '4th beat' };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** waveform with the detected beats (bar starts brighter) and a moving playhead */
function Wave({ track, nudge, head }: { track: Track; nudge: number; head: () => number | null }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current; if (!c) return; const g = c.getContext('2d')!; let raf = 0; const css = getComputedStyle(c), fg = css.getPropertyValue('--fg').trim() || '#fff', acc = css.getPropertyValue('--accent').trim() || '#e5484d';
    const draw = () => {
      const W = c.width, H = c.height, d = track.a.duration; g.clearRect(0, 0, W, H); const P = track.peaks, mid = H / 2;
      g.globalAlpha = 0.5; g.fillStyle = fg; for (let x = 0; x < W; x++) { const v = P[Math.min(P.length - 1, Math.floor((x / W) * P.length))] * mid * 0.92; g.fillRect(x, mid - v, 1, Math.max(1, v * 2)); }
      const shift = (track.a.downbeat + nudge) % 4; g.globalAlpha = 1;
      track.a.beats.forEach((b, k) => { const x = Math.round((b / d) * W), bar = (k - shift + 400) % 4 === 0; g.fillStyle = bar ? acc : fg; g.globalAlpha = bar ? 0.95 : 0.28; g.fillRect(x, bar ? 0 : H * 0.3, 1, bar ? H : H * 0.4); });
      const h = head(); if (h !== null) { g.globalAlpha = 1; g.fillStyle = acc; g.fillRect(Math.round((h / d) * W) - 1, 0, 2, H); }
      g.globalAlpha = 1;
    };
    // only drawn while it can be seen: not on another tab of the panel, in another mode, or in a background browser tab
    let stale = false; const shown = () => !document.hidden && c.getClientRects().length > 0;
    draw(); const loop = () => { if (!shown()) { stale = true; raf = 0; return; } draw(); stale = false; raf = head() !== null ? requestAnimationFrame(loop) : 0; }; if (head() !== null) raf = requestAnimationFrame(loop);
    const id = setInterval(() => { if (raf || !shown()) return; if (head() !== null) raf = requestAnimationFrame(loop); else if (stale) { draw(); stale = false; } }, 400); return () => { cancelAnimationFrame(raf); clearInterval(id); };
  }, [track, nudge, head]);
  return <canvas ref={cv} className="kwave" width={720} height={72} role="img" aria-label={`Waveform of ${track.name} with ${track.a.beats.length} detected beats`} data-testid="k-wave" />;
}

export function AudioPanel({ track, use, busy, progress, error, abar, onFile, onClear, onUse, onAbar, head }: {
  track: Track | null; use: boolean; busy: boolean; progress: number; error: string; abar: number;
  onFile: (f: File) => void; onClear: () => void; onUse: (v: boolean) => void; onAbar: (n: number) => void; head: () => number | null;
}) {
  const input = useRef<HTMLInputElement>(null), [over, setOver] = useState(false);
  return (
    <div className="kaudio" data-testid="k-audio">
      <input ref={input} type="file" aria-label="Choose an audio file" accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus" hidden onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} data-testid="k-audio-input" />
      {!track && <div className={'kdrop' + (over ? ' over' : '')} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) onFile(f); }}>
        <b>{busy ? `Listening to your track ${Math.round(progress * 100)}%` : 'Sync to your own song'}</b>
        <span>{busy ? 'finding the beats' : 'Drop an audio file here, or choose one. It stays on this device. Then paste lyrics and each word lands when it is sung.'}</span>
        {busy ? <div className="kprog" role="progressbar" aria-label="Analysing" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}><i style={{ width: progress * 100 + '%' }} /></div> : <Btn onClick={() => input.current?.click()} testid="k-audio-pick">Choose audio</Btn>}
      </div>}
      {error && <div className="khint warn" role="alert" data-testid="k-audio-error">{error}</div>}
      {track && <>
        <div className="ktrack"><b title={track.name}>{track.name}</b><span data-testid="k-audio-info">{mmss(track.a.duration)} / {Math.round(track.a.bpm)} bpm / {track.a.beats.length} beats</span></div>
        {!track.a.confident && <div className="khint warn" role="note" data-testid="k-audio-weak">No steady pulse found, so words follow a plain 120 bpm grid. Try a track with clearer drums.</div>}
        <Wave track={track} nudge={abar} head={head} />
        <Toggle label="Use my track" value={use} onChange={onUse} hint="words land on its beats; the generated drums step aside" />
        <Chips label="Bars start on" value={String(abar)} options={BAR_OPTS} onChange={v => onAbar(Number(v))} />
        <div className="khint">Bright lines are bar starts. If big moments land a beat early or late, pick another beat.</div>
        <div className="row"><Btn onClick={() => input.current?.click()} testid="k-audio-change">Change track</Btn><Btn onClick={onClear} testid="k-audio-clear">Remove</Btn></div>
      </>}
    </div>
  );
}
