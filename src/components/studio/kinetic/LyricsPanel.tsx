'use client';
import { useEffect, useRef, useState } from 'react';
import { Btn } from '@/components/ui/controls';
import { parseLrc, spreadStarts } from '@/engine/kinetic/sync';

const REACT = 0.1; // a person taps about a tenth of a second after hearing the word
/** Lyrics for an uploaded song: paste LRC for exact timing, or plain words and tap along to time them. */
export function LyricsPanel({ words, lyr, draft, onDraft, playing, onApply, onClear, onStart, onStop, clock }: {
  words: string[]; lyr: number[]; draft: string; onDraft: (s: string) => void; playing: boolean; onApply: (text: string, lyr: number[]) => void; onClear: () => void; onStart: () => void; onStop: () => void; clock: () => number | null;
}) {
  const raw = draft, setRaw = onDraft, [msg, setMsg] = useState(''), [tapping, setTapping] = useState(false), [marks, setMarks] = useState<number[]>([]), marksRef = useRef<number[]>([]), tapBtn = useRef<HTMLButtonElement>(null), tappedAt = useRef(0);
  useEffect(() => () => { marksRef.current = []; }, []);
  useEffect(() => { if (tapping && !playing) { setTapping(false); setMsg('Playback stopped. Start tapping again.'); } }, [tapping, playing]);
  const use = () => {
    const r = parseLrc(raw); if (!r.words) { setMsg('Nothing to use. Paste lyrics, with [mm:ss.xx] stamps if you have them.'); return; }
    onApply(r.text, r.lyr); setMsg(r.timed ? `${r.words} words timed from your LRC${r.clipped ? ' (extra words dropped)' : ''}. Your text on the Style tab was replaced.` : `${r.words} words set${r.clipped ? ' (extra words dropped)' : ''}. Press Tap to time to place them. Your text on the Style tab was replaced.`);
  };
  const begin = () => { marksRef.current = []; setMarks([]); setTapping(true); setMsg(''); onStart(); setTimeout(() => tapBtn.current?.focus(), 60); };
  const end = (save: boolean) => { setTapping(false); onStop(); if (save && marksRef.current.length === words.length && words.length) { onApply(words.join(' '), spreadStarts(marksRef.current)); setMsg(`${words.length} words timed`); } else if (save) setMsg('Not saved: tap every word'); };
  const tap = () => {
    const t = clock(); if (t === null) return; const a = marksRef.current; const wall = performance.now() / 1000, since = wall - tappedAt.current; tappedAt.current = wall;
    // the song position should have moved on by about as long as we waited; far less means it wrapped around
    if (a.length && t - a[a.length - 1] < since - REACT - 1.5) { setTapping(false); onStop(); setMsg('The song looped. Start again.'); return; } const v = Math.max(a.length ? a[a.length - 1] : 0, Math.max(0, t - REACT)); a.push(Math.round(v * 1000) / 1000); setMarks([...a]);
    if (a.length >= words.length) end(true);
  };
  const undo = () => { marksRef.current.pop(); setMarks([...marksRef.current]); };
  const next = words[marks.length];
  return (
    <div className="klyr" data-testid="k-lyrics">
      <div className="lbl">Lyrics<b>{lyr.length ? `${lyr.length} words timed` : 'not timed'}</b></div>
      {tapping ? (
        <div className="ktap" role="group" aria-label="Tap along">
          <div className="khint" aria-live="polite">Tap the button as each word is sung. {marks.length}/{words.length}</div>
          <div className="ktapword" data-testid="k-tap-word">{next ?? 'done'}</div>
          <div className="row"><button ref={tapBtn} type="button" className="btn wide" onClick={tap} data-testid="k-tap">Tap</button><Btn onClick={undo} testid="k-tap-undo" disabled={!marks.length}>Undo</Btn><Btn onClick={() => end(false)} testid="k-tap-cancel">Cancel</Btn></div>
        </div>
      ) : (
        <>
          <textarea className="txt" rows={4} value={raw} maxLength={20000} placeholder={'Paste lyrics here.\n[00:12.40]With time stamps (LRC) they are exact.'} onChange={e => setRaw(e.target.value)} aria-label="Lyrics or LRC" data-testid="k-lrc-text" />
          <div className="row"><Btn onClick={use} testid="k-lrc-use" disabled={!raw.trim()}>Use lyrics</Btn><Btn onClick={begin} testid="k-tap-start" disabled={!words.length}>Tap to time</Btn>{lyr.length > 0 && <Btn onClick={() => { onClear(); setMsg('Timing removed, words follow the beat'); }} testid="k-lyr-clear">Clear timing</Btn>}</div>
        </>
      )}
      {msg && <div className="khint" role="status" data-testid="k-lyr-msg">{msg}</div>}
      {lyr.length > 0 && !tapping && words.length !== lyr.length && <div className="khint warn" role="note" data-testid="k-lyr-mismatch">The text has {words.length} words but {lyr.length} timings. Words past the last timing never appear.</div>}
    </div>
  );
}
