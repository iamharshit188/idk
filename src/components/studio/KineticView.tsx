'use client';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CanvasBackend } from '@/engine/draw/backend';
import { ASPECTS, FONT_IDS, PICKER_FONTS, type AspectId } from '@/engine/config/settings';
import { K_BARS, K_BEHAVIORS, K_BLUR, K_CASES, K_DEFAULTS, K_INKS, K_MAX_LYRIC_TEXT, K_MAX_TEXT, K_MAX_WORDS, K_MIX, K_MOODS, K_PALETTES, K_PATTERNS, K_PICKER_PALETTES, WORD_EDIT_NONE, isNeutral, limitText, type KSettings, type WordEdit } from '@/engine/kinetic/config';
import { K_TEMPLATE_GROUPS, PICKER_TEMPLATES } from '@/engine/kinetic/templates';
import { type Probe, TEMPLATES, caseOf, cleanK, kWords, kLyr, probeJob, probeKey, probeWords, recase, kFont, skipped, kPattern, kSize, loopSeconds, renderKinetic, renderKineticSvg, templateById } from '@/engine/kinetic/render';
import type { WordHit } from '@/engine/kinetic/kit';
import { remapEdits } from '@/engine/kinetic/remap';
import { energyOf, levelAt, makeLyricWarp, makeWarp } from '@/engine/kinetic/sync';
import { LEVEL_HZ } from '@/lib/audio/analyze';
import { AudioPanel } from '@/components/studio/kinetic/AudioPanel';
import { LyricsPanel } from '@/components/studio/kinetic/LyricsPanel';
import { WordOverlay, type HitSet } from '@/components/studio/kinetic/WordOverlay';
import { foldBpm, loadTrack, type Track } from '@/components/studio/kinetic/track';
import { Beat, PATTERNS, type PlayId, type Vary } from '@/lib/audio/beat';
import { taper } from '@/lib/audio/music';
import { clientFonts, loadFont } from '@/lib/platform/fonts-client';
import { loadKinetic, saveKinetic } from '@/lib/platform/kstorage';
import { Btn, Chips, Section, Slider } from '@/components/ui/controls';
import { markFor, startLicense, useLicense } from '@/lib/license/client';
import { LicenseBox } from '@/components/ui/LicenseBox';
import { History } from '@/lib/app/history';
import { idle, runIdle } from '@/lib/platform/idle';
import { clientTier } from '@/lib/platform/tier';
import { radioKeys, rovingTab } from '@/components/ui/roving';
import * as Ic from '@/components/ui/icons';
import type { KTemplate } from '@/engine/kinetic/kit';
const onRadioKeys = radioKeys();

const download = (blob: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
const BLUR_OPTS = K_BLUR as unknown as Record<string, string>;
const PATTERN_OPTS = { auto: 'Template', ...K_PATTERNS } as Record<string, string>;
const FONT_OPTS = { auto: 'Template', ...PICKER_FONTS } as Record<string, string>, FONT_ALL = { auto: 'Template', ...FONT_IDS } as Record<string, string>;
const MOOD_OPTS = K_MOODS as unknown as Record<string, string>, MIX_OPTS = K_MIX as unknown as Record<string, string>, CASE_OPTS = K_CASES as unknown as Record<string, string>, PACE_OPTS: Record<string, string> = { '0.5': 'Half', '1': 'Normal', '2': 'Double' }, PACE_ORDER = ['0.5', '1', '2']; // keys mirror K_PACE
const vary = (s: KSettings): Vary => ({ mood: s.mood, key: s.key, mix: s.mix, seed: s.seed });
const ASPECT_OPTS = Object.fromEntries(Object.keys(ASPECTS).map(a => [a, a])) as Record<string, string>;
const PREVIEW_MAX = 900, REC_MAX = 1280, STILL = 2.3, REC_TRACK_MAX = 90, EXPORT_FPS = 30, EXPORT_TRACK_MAX = 180;
const RES_OPTS: Record<string, string> = { '720': '720p', '1080': '1080p' };
const KTABS = [['style', 'Style'], ['look', 'Look'], ['sound', 'Sound'], ['audio', 'My song'], ['words', 'Words'], ['export', 'Export']] as const;
/** three columns (templates, stage, controls) need this much room; below it the templates move into the Style tab */
const WIDE_Q = '(min-width: 1080px) and (min-height: 600px)';
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
type KTab = (typeof KTABS)[number][0];
const BEHAVIOR_OPTS = K_BEHAVIORS as unknown as Record<string, string>, INK_OPTS = K_INKS as unknown as Record<string, string>;
/** the frame an export or a still preview shows: a beat that has just landed and settled */
const settled = (t: number, bpm: number) => ((Math.floor((t * bpm) / 60 - 0.3) + 0.3) * 60) / bpm;
const fitSize = (w: number, h: number, max: number): [number, number] => { const k = Math.min(1, max / Math.max(w, h)); return [Math.round(w * k), Math.round(h * k)]; };

/** The Kinetic mode: beat-synced typographic edits. Preview runs on the beat engine's clock so picture and drums stay locked. */
/** active=false: another mode is on screen. The view stays mounted so an uploaded song and a running export survive; the preview stops. */
/** memoised: it stays mounted under the garden, which re-renders Studio on every keystroke */
export const KineticView = memo(function KineticView({ toast, active = true }: { toast: (m: string) => void; active?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null), beat = useRef<Beat | null>(null), idle0 = useRef(0), busy = useRef(false), starting = useRef(false), taps = useRef<number[]>([]), alive = useRef(true), cancelRec = useRef(false), reduced = useRef(false), recCv = useRef<HTMLCanvasElement | null>(null);
  const [k, setK] = useState<KSettings>(K_DEFAULTS), [playing, setPlaying] = useState(false), [thumbs, setThumbs] = useState<Record<string, string>>({}), [ready, setReady] = useState(false), [allFonts, setAllFonts] = useState(false), [recording, setRecording] = useState(false), [live, setLive] = useState(false), [prog, setProg] = useState(0), [vq, setVq] = useState('1080');
  const lic = useLicense(), licRef = useRef(lic); licRef.current = lic;
  const [tab, setTabRaw] = useState<KTab>('style'), [coach, setCoach] = useState(false), panelEl = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(WIDE_Q).matches);
  useEffect(() => { const mq = matchMedia(WIDE_Q), on = () => setWide(mq.matches); on(); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on); }, []);
  /** the picker's templates, plus a saved template that is no longer offered (shown selected in its group) */
  const shownTpls = useMemo<KTemplate[]>(() => { const cur = templateById(k.template); return PICKER_TEMPLATES.some(t => t.id === cur.id) ? PICKER_TEMPLATES : [...PICKER_TEMPLATES, cur]; }, [k.template]);
  const setTab = useCallback((t: KTab) => { setTabRaw(t); try { sessionStorage.setItem('tgn.ktab', t); } catch { /* private mode */ } }, []);
  useEffect(() => { try { setCoach(!localStorage.getItem('tgn.kcoach')); const t = sessionStorage.getItem('tgn.ktab'); if (KTABS.some(x => x[0] === t)) setTabRaw(t as KTab); } catch { setCoach(false); } }, []);
  useEffect(() => { panelEl.current?.scrollTo({ top: 0 }); }, [tab]);
  const kTabKey = (e: React.KeyboardEvent) => { const i = KTABS.findIndex(t => t[0] === tab), map: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: KTABS.length - 1 }; if (!(e.key in map)) return; const n = map[e.key]; e.preventDefault(); const t = KTABS[(n + KTABS.length) % KTABS.length][0]; setTab(t); document.getElementById(`ktab-${t}`)?.focus(); };
  const [trk, setTrk] = useState<Track | null>(null), [useTrk, setUseTrk] = useState(true), [trkBusy, setTrkBusy] = useState(false), [trkProg, setTrkProg] = useState(0), [trkErr, setTrkErr] = useState('');
  const [edit, setEdit] = useState(false), [sel, setSel] = useState<number | null>(null), [probeSt, setProbe] = useState<{ key: string; p: Probe }>({ key: '', p: [] }), [hitSet, setHitSet] = useState<HitSet | null>(null), editT = useRef(0), editRef = useRef(false), selRef = useRef<number | null>(null), hitsRef = useRef<HitSet | null>(null);
  editRef.current = edit; selRef.current = sel;
  const tracked = !!trk && useTrk, trkRef = useRef<Track | null>(null), warpRef = useRef<((t: number) => number) | null>(null), trackedRef = useRef(false);
  /** a weak device starts the preview at its cheapest motion blur and a lower resolution; the governor raises both when frames are cheap. Exports always render at full quality. */
  const [lowStart] = useState(() => clientTier() === 'low');
  const kRef = useRef(k), qRef = useRef(lowStart ? 0.2 : 1); kRef.current = k; const recRef = useRef(recording); recRef.current = recording; const playRef = useRef(playing); playRef.current = playing;
  /** undo/redo of every setting; a slider drag, a burst of typing or one word's drag is one step */
  const hist = useRef(new History<KSettings>(100, 1000));
  const tpl = templateById(k.template), set = useCallback((p: Partial<KSettings>, persist = true, hkey?: string) => {
    const prev = kRef.current, same = (Object.keys(p) as (keyof KSettings)[]).every(key => Object.is(prev[key], p[key]));
    if (same) { if (persist) saveKinetic(prev); return; }
    const n = cleanK({ ...prev, ...p }, prev); hist.current.push(prev, hkey ?? Object.keys(p).sort().join(',')); kRef.current = n; setK(n); if (persist) saveKinetic(n);
  }, []);
  const font = kFont(k, tpl);
  trkRef.current = trk; trackedRef.current = tracked; 

  useEffect(() => { startLicense(); }, []);
  useEffect(() => { alive.current = true; reduced.current = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches; setK(loadKinetic()); beat.current = new Beat(); idle0.current = performance.now(); return () => { alive.current = false; beat.current?.dispose(); beat.current = null; }; }, []);
  // the other templates' fonts (thumbnails) load one per idle slot after the current one is ready, so parsing never competes with the first frames
  useEffect(() => {
    if (!ready) return; let off = false;
    (async () => { for (const f of new Set(TEMPLATES.flatMap(t => [t.font, ...(t.extra ?? [])]))) { if (off) return; await loadFont(clientFonts, f); await idle(); } if (!off) setAllFonts(true); })();
    return () => { off = true; };
  }, [ready]);
  useEffect(() => { let off = false; Promise.all([font, ...(tpl.extra ?? [])].map(f => loadFont(clientFonts, f))).then(() => { if (!off) setReady(true); }); return () => { off = true; }; }, [font, tpl]);

  const now = useCallback(() => { const b = beat.current; if (playRef.current && b?.playing) { const x = b.time() ?? 0, w = warpRef.current; return w ? w(x) : x; } if (reduced.current) return (STILL * 60) / kRef.current.bpm; return (performance.now() - idle0.current) / 1000; }, []);
  /** loudness-driven energy while a track plays, 1 otherwise */
  const lvNow = useCallback(() => { const b = beat.current, T = trkRef.current; if (!trackedRef.current || !T || !playRef.current || !b?.playing) return 1; return energyOf(levelAt(T.a.level, LEVEL_HZ, b.time() ?? 0)); }, []);
  /** playhead position in the track for the waveform (null when not playing it) */
  const head = useCallback(() => { const b = beat.current; return trackedRef.current && playRef.current && b?.playing ? b.time() : null; }, []);
  const retimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** keep the beat position when tempo changes, so the edit does not jump */
  const retempo = useCallback((bpm: number) => {
    const cur = kRef.current, pos = (now() * cur.bpm) / 60, nt = (pos * 60) / bpm; idle0.current = performance.now() - nt * 1000;
    // restart the drums once the slider rests, not on every step of a drag (each restart cuts the sound)
    if (retimer.current) clearTimeout(retimer.current);
    const at = performance.now();
    retimer.current = setTimeout(() => { const k = kRef.current; if (playRef.current && beat.current && !trackedRef.current) beat.current.start(bpm, kPattern(k, templateById(k.template)), k.volume, nt + (performance.now() - at) / 1000, vary(k)); }, 160);
  }, [now]);

  // preview canvas: pixel size follows the displayed size (never more than needed), the governor can step it down further
  const stageEl = useRef<HTMLDivElement>(null), [avail, setAvail] = useState<[number, number] | null>(null), [res, setRes] = useState(lowStart ? 0.75 : 1), vis = useRef(true), readyRef = useRef(false); readyRef.current = ready;
  useEffect(() => {
    const el = stageEl.current; if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { const cs = getComputedStyle(el), w = Math.floor(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), h = Math.floor(el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)); /* the padding differs per layout (phone, landscape) */ setAvail(a => (a && a[0] === w && a[1] === h) || w < 40 || h < 40 ? a : [w, h]); }); ro.observe(el); return () => ro.disconnect();
  }, []);
  useEffect(() => { const c = cv.current; if (!c || typeof IntersectionObserver === 'undefined') return; const io = new IntersectionObserver(e => { vis.current = e[e.length - 1].isIntersecting; }); io.observe(c); return () => io.disconnect(); }, []);
  const size = useMemo(() => kSize(k), [k.aspect]), [aw, ah] = size;
  const disp = useMemo<[number, number] | null>(() => { if (!avail) return null; const f = Math.min(avail[0] / aw, avail[1] / ah); return [Math.max(40, Math.floor(aw * f)), Math.max(40, Math.floor(ah * f))]; }, [avail, aw, ah]);
  const dpr = typeof devicePixelRatio === 'number' ? Math.min(devicePixelRatio, 2) : 1;
  const [pw, ph] = fitSize(aw, ah, Math.max(160, Math.round(Math.min(PREVIEW_MAX, disp ? Math.max(disp[0], disp[1]) * dpr : PREVIEW_MAX) * res)));

  /** transport readout and timeline playhead, written straight to the DOM from the preview loop (no re-render per frame) */
  const headEl = useRef<HTMLDivElement>(null), timeEl = useRef<HTMLSpanElement>(null), spanRef = useRef(0);
  const hud = useCallback((t: number) => {
    const s = kRef.current, L = (s.bars * 4 * 60) / s.bpm / Math.max(0.01, s.pace), pos = ((t % L) + L) % L, T = trackedRef.current ? trkRef.current : null, S = spanRef.current || L;
    const h = headEl.current; if (h) h.style.transform = `translateX(${((((t % S) + S) % S) / S) * 100}%)`;
    const tm = timeEl.current; if (tm) { const raw = T && playRef.current ? beat.current?.time() ?? 0 : pos, txt = `${mmss(raw)} / ${mmss(T && playRef.current ? T.a.duration : L)}`; if (tm.textContent !== txt) tm.textContent = txt; }
  }, []);
  useLayoutEffect(() => {
    const c = cv.current, g = c?.getContext('2d', { alpha: false }); if (!active || !c || !g || !readyRef.current || recRef.current || editRef.current) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; renderKinetic(new CanvasBackend(g, clientFonts), clientFonts, kRef.current, now(), c.width, c.height, 0, { lv: lvNow() });
  }, [pw, ph]); // eslint-disable-line react-hooks/exhaustive-deps
  // preview loop: 30 fps cap, paused when hidden or scrolled away, a still frame is drawn once under reduced motion, quality and resolution follow the measured cost
  useEffect(() => {
    if (!active) return; let raf = 0, last = 0, flip = false, ema = 0, gap = 0, n = 0, lo = 0, hi = 0, key: [KSettings, number, number, boolean] | null = null, ekey: [KSettings, number, number, boolean] | null = null; const c = cv.current; if (!c) return; const g = c.getContext('2d', { alpha: false })!, B = new CanvasBackend(g, clientFonts); let iv = 0, prevTs = 0, target = 1000 / 30; // iv: the display's own frame interval, so 50/75/144 Hz screens get a whole number of vsyncs per drawn frame
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop); const d = ts - prevTs; prevTs = ts; if (d > 3 && d < 34) { iv = iv ? Math.min(iv * 1.002, d) : d; target = iv * Math.max(1, Math.round(1000 / 30 / iv - 0.1)); }
      if (!vis.current || document.hidden) { last = 0; return; }
      const idle = !playRef.current && !reduced.current && !editRef.current, dt = ts - last; if (last && dt < (idle ? target * 2 : target) - 3) return;
      // not playing: half the frame rate and no motion blur, the picture only needs to feel alive
      if (recRef.current) { last = 0; if ((flip = !flip) || !recCv.current) return; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(recCv.current, 0, 0, c.width, c.height); return; }
      if (editRef.current && !playRef.current) { // editing: a frozen frame, redrawn only when something changed, with every word's box collected for the overlay
        const s = kRef.current, et = editT.current; if (ekey && ekey[0] === s && ekey[1] === et && ekey[2] === c.width && ekey[3] === readyRef.current) { last = ts; return; }
        ekey = [s, et, c.width, readyRef.current]; last = ts; const hits: WordHit[] = []; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height);
        renderKinetic(B, clientFonts, { ...s, cam: 0, mblur: 'off' }, et, c.width, c.height, 1, { hits }); const hs = { w: c.width, h: c.height, list: hits }; hitsRef.current = hs; setHitSet(hs); hud(et); return;
      }
      ekey = null;
      const s = kRef.current, t = now(); if (reduced.current && !playRef.current && key && key[0] === s && key[1] === t && key[2] === c.width && key[3] === readyRef.current) { last = ts; return; }
      if (reduced.current) key = [s, t, c.width, readyRef.current]; if (idle) gap = 0; else if (last) { const x = Math.min(dt, 2 * target); gap = gap ? gap * 0.9 + x * 0.1 : x; } last = ts;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height);
      const t0 = performance.now(); renderKinetic(B, clientFonts, s, t, c.width, c.height, idle ? 0 : qRef.current, { lv: lvNow() }); const ms = performance.now() - t0; hud(t); if (!idle) ema = ema ? ema * 0.9 + ms * 0.1 : ms;
      if (!idle && ++n % 6 === 0) {
        const q0 = qRef.current;
        if (ema > 14 || gap > target * 1.3) { if (q0 > 0.2) qRef.current = Math.max(0.2, q0 - 0.35); else if (++lo >= 3) { lo = 0; setRes(r => Math.max(0.5, r - 0.25)); } hi = 0; }
        else if (ema < 6 && gap < target * 1.14) { qRef.current = Math.min(1, q0 + 0.05); if (qRef.current === 1 && ++hi >= 40) { hi = 0; setRes(r => Math.min(1, r + 0.25)); } }
        if (qRef.current !== q0) ema = 0;
      }
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [now, lvNow, hud, pw, ph, active]);

  // template thumbnails follow the text (debounced), one template per tick so typing never stalls on a 12-frame batch
  useEffect(() => {
    if (!allFonts) return; let off = false, to = 0; const todo = [...shownTpls], acc: Record<string, string> = {};
    const step = () => {
      if (off) return; const t = todo.shift(); if (!t) return;
      try { const s = cleanK({ ...kRef.current, template: t.id, bpm: t.bpm, palette: -1, font: 'auto', aspect: '9:16', mblur: 'off' }), url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(renderKineticSvg(clientFonts, s, (3.5 * 60) / t.bpm, 144, 256)); acc[t.id] = url; } catch { /* skip */ }
      if (!todo.length || todo.length % 4 === 0) setThumbs(o => ({ ...o, ...acc }));
      to = window.setTimeout(step, 16);
    };
    to = window.setTimeout(step, 220); return () => { off = true; clearTimeout(to); };
  }, [k.text, k.energy, k.seed, allFonts, shownTpls]);

  const play = () => {
    const b = beat.current; if (!b) return;
    if (playing) { b.stop(); setPlaying(false); idle0.current = performance.now(); return; }
    b.track = tracked ? trk!.buffer : null; setEdit(false); setSel(null); b.start(k.bpm, kPattern(k, tpl), k.volume, 0, vary(k)); playRef.current = true; setPlaying(true);
  };
  // leaving the mode: the beat stops (an export keeps going and says so), the song and settings stay for when you come back
  useEffect(() => {
    if (active) return; if (recRef.current) toast('Your video keeps rendering. Back in Kinetic you can follow or cancel it');
    else if (playRef.current && beat.current) { beat.current.stop(); setPlaying(false); playRef.current = false; idle0.current = performance.now(); }
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  // turning the uploaded track off or on while playing stops the transport so the two sources never overlap
  useEffect(() => { if (playRef.current && beat.current) { beat.current.stop(); setPlaying(false); playRef.current = false; idle0.current = performance.now(); } }, [tracked]);
  useEffect(() => { if (playing) beat.current?.setVolume(k.volume); }, [k.volume, playing]);
  // a different pattern or template while playing restarts the drums at the same beat position
  const restartKey = [k.pattern, k.template, k.mood, k.mix, k.key, k.seed].join('|');
  useEffect(() => { const cur = kRef.current; if (playRef.current && beat.current && !trackedRef.current) beat.current.start(cur.bpm, kPattern(cur, templateById(cur.template)), cur.volume, now(), vary(cur)); }, [restartKey, now]);

  /** an uploaded song: decode, find the beats, adopt its tempo */
  const onFile = async (f: File) => {
    const b = beat.current; if (!b || trkBusy) return; setTrkErr(''); setTrkBusy(true); setTrkProg(0);
    try { if (playRef.current) { b.stop(); setPlaying(false); playRef.current = false; idle0.current = performance.now(); } const t = await loadTrack(b, f, setTrkProg); if (!alive.current) return; setTrk(t); setUseTrk(true); let lyrSong = ''; try { lyrSong = localStorage.getItem('tgn.klyrsong') || ''; } catch { /* private mode */ } const sameSong = trk ? trk.name === t.name : lyrSong === t.name; set(!sameSong && kRef.current.lyr.length ? { bpm: foldBpm(t.a.bpm), abar: 0, lyr: [] } : { bpm: foldBpm(t.a.bpm), abar: 0 }); toast(t.a.confident ? `Synced to ${Math.round(t.a.bpm)} bpm` : 'No steady pulse found'); }
    catch (e) { if (alive.current) setTrkErr(e instanceof Error ? e.message : 'Could not read that file'); } finally { if (alive.current) setTrkBusy(false); }
  };
  useEffect(() => { try { if (trk && k.lyr.length) localStorage.setItem('tgn.klyrsong', trk.name); } catch { /* private mode */ } }, [trk, k.lyr.length]);
  const clearTrack = () => { const b = beat.current; if (playRef.current && b) { b.stop(); setPlaying(false); playRef.current = false; idle0.current = performance.now(); } if (b) b.track = null; setTrk(null); setTrkErr(''); };

  // word editor: a frozen frame with a box on every word; the probe says where in the loop each word is clearest
  const words = useMemo(() => (ready ? kWords(clientFonts, k, tpl) : []), [ready, k.text, k.template, k.font, k.tcase]); // eslint-disable-line react-hooks/exhaustive-deps
  const warp = useMemo(() => { if (!tracked || !trk) return null; if (k.lyr.length) { const c = typeof tpl.cue === 'function' ? tpl.cue(words.length || 8) : tpl.cue ?? 1, ly = kLyr(clientFonts, k, tpl); return makeLyricWarp(ly.length ? ly : k.lyr, c, 60 / k.bpm / k.pace); } return makeWarp(trk.a.beats, trk.a.downbeat, k.abar, 60 / k.bpm); }, [tracked, trk, k.lyr, k.text, k.font, k.tcase, ready, k.abar, k.bpm, k.pace, k.template, words.length]); // eslint-disable-line react-hooks/exhaustive-deps
  warpRef.current = warp;
  const [moment, setMoment] = useState(3.55), spbE = 60 / k.bpm / Math.max(0.01, k.pace);
  const goBeat = (beatPos: number) => { setMoment(beatPos); editT.current = beatPos * spbE; };
  useEffect(() => { editT.current = moment * spbE; }, [moment, spbE]);
  /** the probe of the current text and template; null while it is being worked out (an older one would put words at the wrong moments) */
  const pk = probeKey(k), probe: Probe | null = probeSt.key === pk ? probeSt.p : null;
  /** the timeline keeps the last positions while a new probe is worked out, so its chips do not vanish and come back on every edit */
  const tlProbe = probe ?? (probeSt.key ? probeSt.p : null);
  useEffect(() => {
    // spread over idle slices: a long loop on a slow device would otherwise block a frame for 100 ms or more
    if (!ready || !active) return; let cancel = () => {}; const id = window.setTimeout(() => { const key = probeKey(kRef.current); let job: ReturnType<typeof probeJob> | null = null; try { job = probeJob(clientFonts, kRef.current, 3); } catch { setProbe({ key, p: [] }); return; } cancel = runIdle(b => { try { return job!.run(b); } catch { job = null; return true; } }, () => setProbe({ key, p: job ? job.result() : [] })); }, edit ? 120 : 450); return () => { clearTimeout(id); cancel(); };
  }, [edit, ready, active, pk]);
  const pickWord = (i: number | null) => { setSel(i); if (i === null) return; let pb = probe; if (!pb) { try { pb = probeWords(clientFonts, kRef.current, 3); } catch { pb = []; } setProbe({ key: probeKey(kRef.current), p: pb }); } const pr = pb[i]; if (pr) goBeat(Math.round(((pr.t / spbE) * 1000)) / 1000); };
  const patchWord = useCallback((i: number, p: Partial<WordEdit>, persist: boolean) => { const cur = kRef.current.edits; set({ edits: { ...cur, [i]: { ...(cur[i] ?? WORD_EDIT_NONE), ...p } } }, persist, `edit:${i}:${Object.keys(p).sort().join(',')}`); }, [set]);
  const undoK = useCallback((redo: boolean) => {
    if (recRef.current) return; const h = hist.current, cur = kRef.current, n = redo ? h.redo(cur) : h.undo(cur);
    if (!n) { toast(redo ? 'Nothing to redo' : 'Nothing to undo'); return; }
    if (n.bpm !== cur.bpm) retempo(n.bpm); kRef.current = n; setK(n); saveKinetic(n); toast(redo ? 'Redone' : 'Undone');
  }, [toast, retempo]);
  // Ctrl/Cmd+Z undoes, Shift+Ctrl/Cmd+Z or Ctrl+Y redoes; other text fields (lyrics, licence) keep their own undo
  useEffect(() => {
    if (!active) return;
    const key = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey, kz = e.key.toLowerCase(); if (!mod || e.altKey || (kz !== 'z' && kz !== 'y') || e.defaultPrevented) return;
      const el = e.target as HTMLElement | null, field = !!el && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(range|checkbox|radio|button|color|file)$/i.test((el as HTMLInputElement).type)));
      if (field && el?.dataset.testid !== 'k-text') return; if (el?.closest?.('[role=dialog]')) return;
      e.preventDefault(); undoK(kz === 'y' || e.shiftKey);
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [active, undoK]);
  const toggleEdit = () => { if (edit) { setEdit(false); setSel(null); return; } const b = beat.current; if (playRef.current && b) { b.stop(); setPlaying(false); playRef.current = false; idle0.current = performance.now(); } setTab('words'); setEdit(true); };
  const E = (i: number) => k.edits[i] ?? WORD_EDIT_NONE, edited = Object.keys(k.edits).length;

  const [lrcDraft, setLrcDraft] = useState(''), [tapMsg, setTapMsg] = useState(''), tapT = useRef(0);
  const tap = () => { const t = performance.now(), a = taps.current; if (a.length && t - a[a.length - 1] > 2200) a.length = 0; a.push(t); if (a.length > 6) a.shift(); window.clearTimeout(tapT.current); tapT.current = window.setTimeout(() => setTapMsg(''), 1800);
    if (a.length < 3) { setTapMsg(`Keep tapping, ${3 - a.length} more`); return; }
    const iv = (a[a.length - 1] - a[0]) / (a.length - 1), bpm = Math.round(60000 / iv); if (bpm >= 60 && bpm <= 180) { retempo(bpm); set({ bpm }); setTapMsg(`Tempo set: ${bpm} bpm`); } else { a.length = 0; setTapMsg(''); toast('Tempo must be 60 to 180 bpm, tap again'); } };
  const shuffle = () => { const t = PICKER_TEMPLATES[Math.floor(Math.random() * PICKER_TEMPLATES.length)], idx = K_PICKER_PALETTES[Math.floor(Math.random() * K_PICKER_PALETTES.length)]; retempo(t.bpm); set({ template: t.id, bpm: t.bpm, palette: Math.random() < 0.5 ? -1 : idx, pattern: 'auto', font: 'auto' }); };

  /** fonts a finished frame needs: the template's, and the mono face of the free-export mark (else the mark would be an empty pill) */
  const exportFonts = (mark: string | undefined) => Promise.all([font, ...(tpl.extra ?? []), ...(mark ? ['mono' as const] : [])].map(f => loadFont(clientFonts, f)));
  /** the settled moment of the word on screen at time t (the plain landed beat while the probe is not ready) */
  const stillAt = (t: number) => {
    const cur = kRef.current, L = (cur.bars * 4 * 60) / cur.bpm / Math.max(0.01, cur.pace), pos = ((t % L) + L) % L;
    let best: number | null = null; for (const p of probeSt.key === probeKey(cur) ? probeSt.p : []) if (p && (best === null || Math.abs(p.t - pos) < Math.abs(best - pos))) best = p.t;
    if (best !== null) return t - pos + best;
    const spb = 60 / cur.bpm / Math.max(0.01, cur.pace), rest = templateById(cur.template).still;
    return rest ? rest(t / spb) * spb : settled(t, cur.bpm);
  };
  const render = async (w: number, h: number, t: number) => { const mark = markFor(licRef.current); await exportFonts(mark); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; renderKinetic(new CanvasBackend(g, clientFonts), clientFonts, { ...kRef.current, mblur: 'off' }, t, w, h, 1, { mark }); return c; };
  const png = async () => {
    if (busy.current) return; busy.current = true;
    try { const [w, h] = kSize(k), c = await render(w, h, editRef.current ? editT.current : stillAt(now())), b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png')); if (b) { download(b, `grapotapy-kinetic-${k.template}.png`); toast('PNG saved'); } } catch { toast('Export failed'); } finally { busy.current = false; }
  };
  const videoLive = async () => {
    if (busy.current) return; if (typeof MediaRecorder === 'undefined') { toast('Video export is not supported here, use PNG'); return; }
    const [fw, fh] = kSize(k), [w, h] = fitSize(fw, fh, REC_MAX), c = document.createElement('canvas'); c.width = w; c.height = h; recCv.current = c; if (!c.captureStream) { toast('Video export is not supported here, use PNG'); return; }
    const b = beat.current; if (!b) return; const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(m => MediaRecorder.isTypeSupported(m)); if (!mime) { toast('No video encoder available, use PNG'); return; }
    if (vq === '1080') toast('Real-time recording is capped at 720p on this browser'); busy.current = true; cancelRec.current = false; setProg(0); setLive(true); setRecording(true); let rec: MediaRecorder | null = null, capTracks: MediaStreamTrack[] = [];
    try {
      await exportFonts(markFor(licRef.current)); if (!alive.current) return;
      const T = trackedRef.current ? trkRef.current : null, pat = kPattern(k, tpl), len = T ? Math.min(T.a.duration, REC_TRACK_MAX) : loopSeconds(k), g = c.getContext('2d')!, B = new CanvasBackend(g, clientFonts), name = `grapotapy-kinetic-${k.template}.${mime.startsWith('video/mp4') ? 'mp4' : 'webm'}`;
      b.track = T ? T.buffer : null; setEdit(false); setSel(null); b.start(k.bpm, pat, k.volume, 0, vary(k)); setPlaying(true); playRef.current = true; await b.awake(); if (!alive.current) return;
      const vs = c.captureStream(30); capTracks = vs.getTracks(); const as = pat === 'off' && !T ? null : b.stream(); as?.getAudioTracks().forEach(t => vs.addTrack(t));
      rec = new MediaRecorder(vs, { mimeType: mime, videoBitsPerSecond: 6e6 }); const chunks: Blob[] = [], stopped = new Promise<void>(r => { rec!.onstop = () => r(); rec!.onerror = () => r(); }), recDead = () => rec!.state === 'inactive'; rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); }; rec.start(250);
      let shown = -1, prevRaw = 0;
      let lastR = 0; const hide = () => { if (document.hidden) cancelRec.current = true; }; document.addEventListener('visibilitychange', hide);
      try {
        await new Promise<void>(res => { const loop = (ts = 0) => { if (cancelRec.current || !alive.current || recDead()) { res(); return; } if (lastR && ts - lastR < 30) { requestAnimationFrame(loop); return; } lastR = ts; const raw = b.time() ?? 0; if (raw < prevRaw - 0.5) { res(); return; } prevRaw = raw; const wp = warpRef.current, t = wp ? wp(raw) : raw; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); renderKinetic(B, clientFonts, kRef.current, t, w, h, 1, { lv: lvNow(), mark: markFor(licRef.current) }); const pc = Math.min(100, Math.floor((raw / len) * 100)); if (pc !== shown) { shown = pc; setProg(pc); } if (raw >= len) res(); else requestAnimationFrame(loop); }; loop(); });
      } finally { document.removeEventListener('visibilitychange', hide); }
      if (rec.state !== 'inactive') rec.stop(); await Promise.race([stopped, new Promise<void>(r => setTimeout(r, 4000))]);
      if (!alive.current) return;
      if (cancelRec.current) { toast('Recording cancelled'); return; }
      download(new Blob(chunks, { type: mime.split(';')[0] }), name); toast('Video saved');
    } catch { if (rec && rec.state !== 'inactive') { try { rec.stop(); } catch { /* ignore */ } } if (alive.current) toast('Export failed'); }
    finally { busy.current = false; recCv.current = null; b.releaseStream(); capTracks.forEach(t => t.stop()); if (alive.current) { b.stop(); setPlaying(false); playRef.current = false; idle0.current = performance.now(); setRecording(false); setProg(0); } }
  };

  /** offline export: every frame rendered at its exact time, H.264 + AAC in MP4 (or VP9 + Opus in WebM). Resolves false when this browser cannot, so the caller records live instead. */
  const videoFast = async (): Promise<boolean> => {
    const b = beat.current; if (!b) return true;
    const { encodeVideo, exportBudget, exportSize, planExport, renderAudio } = await import('@/lib/export/encode'); // the muxers load on the first export, not with the page
    const [fw, fh] = kSize(k), [w, h] = exportSize(fw, fh, vq === '1080' ? 1920 : REC_MAX), T = trackedRef.current ? trkRef.current : null, pat = kPattern(k, tpl), len0 = T ? Math.min(T.a.duration, EXPORT_TRACK_MAX) : loopSeconds(k), wantAudio = !!T || pat !== 'off';
    const plan = await planExport(w, h, EXPORT_FPS, wantAudio); if (!plan || (wantAudio && !plan.audio)) return false;
    const bud = exportBudget(len0, plan.bitrate), len = bud.ok ? len0 : bud.maxSeconds; if (!bud.ok) toast(`Too long for this device at this quality: saving the first ${len} s.`);
    busy.current = true; cancelRec.current = false; setProg(0); setLive(false); setRecording(true); setEdit(false); setSel(null); b.stop(); setPlaying(false); playRef.current = false;
    try {
      const ks = kRef.current, wp = warpRef.current, mark = markFor(licRef.current), vol = ks.volume;
      await Promise.all([font, 'mono' as const, ...(tpl.extra ?? [])].map(f => loadFont(clientFonts, f))); if (!alive.current) return true;
      const steps: { at: number; run: () => void }[] = [], audio = !wantAudio ? null : await renderAudio(len, ctx => {
        if (T) { const g = ctx.createGain(), cp = ctx.createDynamicsCompressor(), s = ctx.createBufferSource(); cp.threshold.value = -3; cp.knee.value = 8; cp.ratio.value = 2; cp.attack.value = 0.002; cp.release.value = 0.2; g.gain.value = taper(vol, 0.7) * 0.9; s.buffer = T.buffer; s.connect(g).connect(cp).connect(ctx.destination); s.start(0); }
        else { const ob = new Beat(() => ctx), id = pat as PlayId; if (ob.prepare(ks.bpm, vol, vary(ks))) { ob.renderSteps(id, ks.bpm, 0, Math.min(32, ks.bars * 16), 0); for (let b = 1; b < ks.bars; b++) steps.push({ at: ob.stepAt(id, ks.bpm, b * 16, 0), run: () => ob.renderSteps(id, ks.bpm, (b + 1) * 16, Math.min(ks.bars * 16, (b + 2) * 16), 0) }); } }
      }, { steps, onProgress: p => { if (alive.current) setProg(Math.floor(p * 35)); }, cancelled: () => cancelRec.current || !alive.current });
      if (wantAudio && !audio) { if (alive.current) toast('Export cancelled'); return true; }
      const c = document.createElement('canvas'); c.width = plan.width; c.height = plan.height; const g = c.getContext('2d', { alpha: false })!, B = new CanvasBackend(g, clientFonts);
      const r = await encodeVideo({
        plan, seconds: len, source: c, audio, cancelled: () => cancelRec.current || !alive.current, onProgress: p => { if (alive.current) setProg(Math.floor((wantAudio ? 35 : 0) + p * (wantAudio ? 65 : 100))); },
        draw: (_i, raw) => { const t = wp ? wp(raw) : raw; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, plan.width, plan.height); renderKinetic(B, clientFonts, ks, t, plan.width, plan.height, 1, { lv: T ? energyOf(levelAt(T.a.level, LEVEL_HZ, raw)) : 1, mark }); }
      });
      if (!alive.current) return true; if (!r) { toast('Export cancelled'); return true; }
      download(r.blob, `grapotapy-kinetic-${ks.template}.${r.container}`); toast(r.container === 'mp4' ? 'MP4 saved' : 'WebM saved');
    } catch { if (alive.current) toast('Export failed'); }
    finally { busy.current = false; if (alive.current) { idle0.current = performance.now(); setRecording(false); setProg(0); } }
    return true;
  };
  const video = async () => { if (busy.current || starting.current) return; starting.current = true; try { let done = false; try { done = await videoFast(); } catch { done = false; } if (!done) await videoLive(); } finally { starting.current = false; } };

  const lyrBox = k.lyr.length > 0 || [...k.text].length > K_MAX_TEXT; // pasted lyrics keep their room; typed text stays short
  const lost = ready ? skipped(clientFonts, font, recase(k.text, caseOf(k, tpl))) : 0;
  const loopLen = (k.bars * 4 * 60) / k.bpm / Math.max(0.01, k.pace);
  /** the timeline shows one pass of the phrase: from the start to a beat after the last word lands (templates repeat it through the loop) */
  const tlSpan = useMemo(() => { const ons = (tlProbe ?? []).flatMap(x => (x ? [x.on] : [])); if (!ons.length) return loopLen; const last = Math.max(...ons); return last < spbE * 0.5 ? loopLen : Math.min(loopLen, last + spbE); }, [tlProbe, loopLen, spbE]);
  spanRef.current = tlSpan;
  const pickTpl = (t: KTemplate) => { retempo(t.bpm); set({ template: t.id, bpm: t.bpm }); };
  const timelinePick = (i: number) => { if (!edit) { const b = beat.current; if (playRef.current && b) { b.stop(); setPlaying(false); playRef.current = false; idle0.current = performance.now(); } setTab('words'); setEdit(true); } pickWord(i); };
  /** templates: a grouped column on wide screens, one scrolling strip at the top of the Style tab otherwise */
  const tplCur = shownTpls.findIndex(t => t.id === k.template);
  const tplButton = (t: KTemplate) => (
    <button key={t.id} type="button" role="radio" aria-checked={k.template === t.id} tabIndex={rovingTab(shownTpls.indexOf(t), tplCur)} className={'kt' + (k.template === t.id ? ' on' : '')} onClick={() => pickTpl(t)} data-testid={`k-tpl-${t.id}`} title={t.desc}>
      {thumbs[t.id] ? <img src={thumbs[t.id]} alt="" width={72} height={128} draggable={false} /> : <span className="kph" />}<b>{t.label}</b>
    </button>);
  const groupOf = (t: KTemplate) => (K_TEMPLATE_GROUPS.some(g => g.id === t.group) ? t.group : K_TEMPLATE_GROUPS[0].id);
  const picker = wide
    ? <div className="ktpls" role="radiogroup" aria-label="Kinetic template" onKeyDown={onRadioKeys}>{K_TEMPLATE_GROUPS.map(g => <section key={g.id} className="grp"><h3 className="grp-h">{g.label}</h3><div className="ktpl">{shownTpls.filter(t => groupOf(t) === g.id).map(tplButton)}</div></section>)}</div>
    : <div className="kstrip"><div className="lbl">Template<b>{tpl.label}</b></div><div className="ktpl" role="radiogroup" aria-label="Kinetic template" onKeyDown={onRadioKeys}>{K_TEMPLATE_GROUPS.flatMap(g => shownTpls.filter(t => groupOf(t) === g.id)).map(tplButton)}</div></div>;
  const kPals = K_PICKER_PALETTES.includes(k.palette) || k.palette < 0 ? K_PICKER_PALETTES : [...K_PICKER_PALETTES, k.palette], palCur = k.palette < 0 ? 0 : kPals.indexOf(k.palette) + 1;
  const tabLabel = (id: KTab, label: string) => (id === 'style' && wide ? 'Text' : label);
  return (
    <section className="kinetic" data-layout={wide ? 'wide' : 'narrow'} data-testid="kinetic" hidden={!active} style={active ? undefined : { display: 'none' }}>
      {wide && <aside className="kcol" data-notype aria-label="Templates" inert={recording}>{picker}</aside>}
      <div className="kmain">
        <div className="pstage" ref={stageEl}>
          <div className="kwrap" style={disp ? { width: disp[0], height: disp[1] } : { aspectRatio: `${aw} / ${ah}` }}>
            <canvas ref={cv} width={pw} height={ph} style={disp ? { width: disp[0], height: disp[1] } : { aspectRatio: `${aw} / ${ah}` }} aria-label={`Kinetic typography: ${k.text}`} data-testid="kinetic-canvas" data-ready={ready ? '1' : '0'} />
            {edit && <WordOverlay hits={hitSet} sel={sel} edits={k.edits} onSelect={setSel} onPatch={patchWord} />}
            {edit && <div className="kedithint" aria-hidden="true">Drag a word to move it. Corner resizes, dot turns, Delete hides.</div>}
          </div>
        </div>
        <div className="ktransport" data-notype>{recording
          ? <><div className="kprog" role="progressbar" aria-label={live ? 'Recording' : 'Rendering video'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={prog} data-testid="k-progress"><i style={{ transform: `scaleX(${prog / 100})` }} /><span>{live ? 'Recording' : 'Rendering'} {prog}%</span></div><Btn onClick={() => { cancelRec.current = true; }} testid="k-cancel">Cancel</Btn></>
          : <>
            <button type="button" className={'btn kplay' + (playing ? ' on' : '')} onClick={play} data-testid="k-play">{playing ? <Ic.Stop /> : <Ic.Play />}<span>{playing ? 'Stop' : 'Play'}<span className="kmore">{playing ? ' beat' : ' with beat'}</span></span></button>
            <span className="ktime" aria-hidden="true"><span ref={timeEl} data-testid="k-time">0:00 / {mmss(loopLen)}</span><b>{k.bpm} bpm</b></span>
            <button type="button" className="btn quiet" onClick={shuffle} disabled={edit} title={edit ? 'Finish editing words first' : 'Pick a random template and colours'} aria-label="Shuffle" data-testid="k-shuffle"><Ic.Shuffle /><span className="bl">Shuffle</span></button>
            <button type="button" className={'btn' + (edit ? ' on' : '')} onClick={toggleEdit} data-testid="k-edit-toggle"><Ic.Pen />{edit ? 'Done editing' : 'Edit words'}</button>
          </>}</div>
        {words.length > 0 && <WordTimeline words={words.slice(0, K_MAX_WORDS)} probe={tlProbe} loop={tlSpan} edits={k.edits} sel={edit ? sel : null} editing={edit} busy={recording} stale={!probe} onPick={timelinePick} onScrub={f => goBeat(Math.round(((f * tlSpan) / spbE) * 1000) / 1000)} headRef={headEl} />}
      </div>
      <div className="pside kside" data-notype>
        <div className="ktabs" role="tablist" aria-label="Controls" onKeyDown={kTabKey}>{KTABS.map(([id, label]) => <button key={id} role="tab" id={`ktab-${id}`} aria-selected={tab === id} aria-controls={`kpanel-${id}`} tabIndex={tab === id ? 0 : -1} className={'ktab' + (tab === id ? ' on' : '')} onClick={() => setTab(id)} data-testid={`ktab-${id}`}>{tabLabel(id, label)}{id === 'words' && edit ? <><i className="kdot" aria-hidden="true" /><span className="sr"> (editing)</span></> : null}</button>)}</div>
        <div className="kpanel" inert={recording} ref={panelEl}>
        <div role="tabpanel" id="kpanel-style" aria-labelledby="ktab-style" hidden={tab !== 'style'} data-ktab="style">
          {coach && <div className="kcoach" role="note" data-testid="k-coach"><span>Type your words, pick a template, press Play, then save the video.</span><button type="button" className="kx" onClick={() => { setCoach(false); try { localStorage.setItem('tgn.kcoach', '1'); } catch { /* private mode */ } }} aria-label="Hide this tip" data-testid="k-coach-ok"><Ic.Close /></button></div>}
          {!wide && picker}
          <label className="field kfield-text"><span className="lbl">Text<b>{[...k.text].length}/{lyrBox ? K_MAX_LYRIC_TEXT : K_MAX_TEXT}</b></span><textarea className="txt" rows={2} value={k.text} autoComplete="off" onChange={e => { const c = kRef.current, t = limitText(c.text, e.target.value, lyrBox ? K_MAX_LYRIC_TEXT : K_MAX_TEXT); if (t === c.text) return; set({ text: t, edits: remapEdits(c.text, t, c.edits) }); }} onPaste={e => { const n = [...e.clipboardData.getData('text')].length; if (!lyrBox && n > K_MAX_TEXT) toast('Long text? Paste lyrics under My song'); }} data-testid="k-text" aria-label="Kinetic text" />
            {lost > 0 && <span className="khint warn" role="note" data-testid="k-skipped">{lost} character{lost > 1 ? 's' : ''} not in this typeface, skipped</span>}</label>
          <Chips label="Shape" value={k.aspect as string} options={ASPECT_OPTS} onChange={v => set({ aspect: v as AspectId })} />
          <p className="khint">{tpl.label}: {tpl.desc}</p>
        </div>
        <div role="tabpanel" id="kpanel-look" aria-labelledby="ktab-look" hidden={tab !== 'look'} data-ktab="look">
          <div className="field"><div className="lbl">Colour<b>{k.palette < 0 ? 'Template' : K_PALETTES[k.palette]?.n}</b></div>
            <div className="kpal" role="radiogroup" aria-label="Kinetic colours" onKeyDown={onRadioKeys}>
              <button role="radio" aria-checked={k.palette === -1} tabIndex={rovingTab(0, palCur)} className={'ksw auto' + (k.palette === -1 ? ' on' : '')} onClick={() => set({ palette: -1 })} data-testid="k-pal-auto" aria-label="Template colours">Template</button>
            {kPals.map((i, n) => { const p = K_PALETTES[i]; return <button key={p.n} role="radio" aria-checked={k.palette === i} tabIndex={rovingTab(n + 1, palCur)} className={'ksw' + (k.palette === i ? ' on' : '')} onClick={() => set({ palette: i })} title={p.n} aria-label={p.n} data-testid={`k-pal-${i}`} style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.a} 50%)` }} />; })}
            </div></div>
          <Chips label="Typeface" value={k.font as string} options={FONT_OPTS} all={FONT_ALL} onChange={v => set({ font: v as KSettings['font'] })} />
          <Chips label="Motion blur" value={k.mblur} options={BLUR_OPTS} onChange={v => set({ mblur: v as KSettings['mblur'] })} />
          <Slider label="Grain and glow" value={k.fx} min={0} max={1.5} step={0.05} onChange={v => set({ fx: v })} fmt={v => Math.round(v * 100) + '%'} />
          <Section id="layout" title="Layout" hint="Size, position, tilt, speed">
          <Slider label="Text size" value={k.tscale} min={0.5} max={1.6} step={0.05} onChange={v => set({ tscale: v })} fmt={v => Math.round(v * 100) + '%'} />
          <Slider label="Move across" value={k.tx} min={-0.4} max={0.4} step={0.02} onChange={v => set({ tx: v })} fmt={v => Math.round(v * 100) + '%'} />
          <Slider label="Move down" value={k.ty} min={-0.4} max={0.4} step={0.02} onChange={v => set({ ty: v })} fmt={v => Math.round(v * 100) + '%'} />
          <Slider label="Tilt" value={k.tilt} min={-25} max={25} step={1} onChange={v => set({ tilt: v })} fmt={v => v + '\u00b0'} />
          <Chips label="Case" value={k.tcase as string} options={CASE_OPTS} onChange={v => set({ tcase: v as KSettings['tcase'] })} />
          <Chips label="Speed" value={String(k.pace)} options={PACE_OPTS} order={PACE_ORDER} onChange={v => set({ pace: Number(v) })} />
          <Slider label="Camera" value={k.cam} min={0} max={2} step={0.05} onChange={v => set({ cam: v })} fmt={v => Math.round(v * 100) + '%'} />
          <div className="row"><Btn onClick={() => set({ tscale: 1, tx: 0, ty: 0, tilt: 0, tcase: 'auto', pace: 1, cam: 1 })} testid="k-layout-reset">Reset layout</Btn></div>
          </Section>
        </div>
        <div role="tabpanel" id="kpanel-sound" aria-labelledby="ktab-sound" hidden={tab !== 'sound'} data-ktab="sound">
          {tracked
            ? <Slider label="Track volume" value={k.volume} min={0} max={1} step={0.05} onChange={v => set({ volume: v })} fmt={v => Math.round(v * 100) + '%'} />
            : <>
          <Slider label="Tempo" value={k.bpm} min={60} max={180} step={1} onChange={v => { retempo(v); set({ bpm: v }); }} fmt={v => v + ' bpm'} />
          <div className="row"><Btn onClick={tap} testid="k-tempo-tap">{tapMsg || 'Tap tempo'}</Btn></div>
          <Chips label="Beat" value={k.pattern as string} options={PATTERN_OPTS} onChange={v => { const g = Object.hasOwn(PATTERNS, v) ? PATTERNS[v as keyof typeof PATTERNS].bpm : null; if (g) retempo(g); set({ pattern: v as KSettings['pattern'], ...(g ? { bpm: g } : {}) }); }} />
          <Slider label="Beat volume" value={k.volume} min={0} max={1} step={0.05} onChange={v => set({ volume: v })} fmt={v => Math.round(v * 100) + '%'} /></>}
          <Slider label="Intensity" value={k.energy} min={0.4} max={1.6} step={0.05} onChange={v => set({ energy: v })} fmt={v => v.toFixed(2) + '×'} />
          {tracked && trk
            ? <div className="khint" data-testid="k-song-length">Video length follows your song: {Math.round(Math.min(trk.a.duration, EXPORT_TRACK_MAX))} s{trk.a.duration > EXPORT_TRACK_MAX ? ` (max ${EXPORT_TRACK_MAX / 60} min)` : ''}. Drum settings are off while it plays.</div>
            : <>
          <Chips label="Length" value={String(k.bars)} options={Object.fromEntries(K_BARS.map(b => [String(b), `${b} bars, ${Math.round((b * 240) / k.bpm)} s`]))} onChange={v => set({ bars: Number(v) as KSettings['bars'] })} />
          <Section id="song" title="Music feel" hint="Mood, band, key">
          <Chips label="Mood" value={k.mood as string} options={MOOD_OPTS} onChange={v => set({ mood: v as KSettings['mood'] })} />
          <Chips label="Band" value={k.mix} options={MIX_OPTS} onChange={v => set({ mix: v as KSettings['mix'] })} />
          <Slider label="Key" value={k.key} min={-3} max={3} step={1} onChange={v => set({ key: v })} fmt={v => (v > 0 ? '+' : '') + v + ' st'} />
          <div className="row"><Btn onClick={() => set({ seed: Math.floor(Math.random() * 1e6) })} testid="k-variation">Make a new variation</Btn></div>
          </Section>
            </>}
        </div>
        <div role="tabpanel" id="kpanel-audio" aria-labelledby="ktab-audio" hidden={tab !== 'audio'} data-ktab="audio">
          <AudioPanel track={trk} use={useTrk} busy={trkBusy} progress={trkProg} error={trkErr} abar={k.abar} onFile={onFile} onClear={clearTrack} onUse={setUseTrk} onAbar={n => set({ abar: n })} head={head} />
          {tracked && trk ? <LyricsPanel words={words} lyr={k.lyr} draft={lrcDraft} onDraft={setLrcDraft} playing={playing} clock={() => beat.current?.time() ?? null} onApply={(text, lyr) => set({ text, lyr, edits: remapEdits(kRef.current.text, text, kRef.current.edits) })} onClear={() => set({ lyr: [] })} onStart={() => { const b = beat.current; if (!b || !trk) return; if (playRef.current) b.stop(); b.track = trk.buffer; setEdit(false); setSel(null); b.start(k.bpm, kPattern(k, tpl), k.volume, 0, vary(k)); playRef.current = true; setPlaying(true); }} onStop={() => { const b = beat.current; if (b && playRef.current) { b.stop(); setPlaying(false); playRef.current = false; idle0.current = performance.now(); } }} /> : null}
        </div>
        <div role="tabpanel" id="kpanel-words" aria-labelledby="ktab-words" hidden={tab !== 'words'} data-ktab="words">
          {!edit && <div className="kempty"><b>Move, resize and turn single words</b><span>The picture freezes so you can drag any word on it. Edits ride on top of the template and follow the music.</span><Btn onClick={toggleEdit} testid="k-edit-start">Start editing words</Btn></div>}
          {edited > 0 && <div className="row" style={{ marginTop: edit ? 0 : 12 }}><Btn onClick={() => { set({ edits: {} }); }} testid="k-edit-reset-all" kind="quiet">{edited === 1 ? 'Reset the edited word' : `Reset all ${edited} edited words`}</Btn></div>}
          {edit && <>
            <div className="field"><div className="lbl">Words<b>{words.length}</b></div>
              <div className="kwords" role="radiogroup" aria-label="Words" onKeyDown={onRadioKeys}>{words.slice(0, K_MAX_WORDS).map((w, i) => (
                <button key={i} role="radio" aria-checked={sel === i} tabIndex={rovingTab(i, sel ?? -1)} className={'chip' + (sel === i ? ' on' : '') + (k.edits[i] ? ' edited' : '')} onClick={() => pickWord(sel === i ? null : i)} data-testid={`k-word-${i}`}>{w}{k.edits[i]?.h ? ' (hidden)' : ''}{probe?.length && !probe[i] ? ' *' : ''}</button>))}</div>
              {!!probe?.length && probe.some(x => !x) && <div className="khint">* Not on screen within this loop. Choose a longer length, or move the moment below.</div>}</div>
            <Slider label="Moment" value={moment} min={0} max={k.bars * 4} step={0.05} onChange={goBeat} fmt={v => (v * spbE).toFixed(1) + ' s'} />
            {sel !== null && sel < words.length ? <div className="kinsp" data-testid="k-inspector" role="group" aria-label={`Edit the word ${words[sel]}`}>
              <div className="lbl">{words[sel]}<b>{k.edits[sel] ? 'Edited' : 'As template'}</b></div>
              <div className="kpair">
                <Slider label="Word size" value={E(sel).s} min={0.25} max={4} step={0.05} onChange={v => patchWord(sel, { s: v }, true)} fmt={v => Math.round(v * 100) + '%'} />
                <Slider label="Word tilt" value={E(sel).r} min={-180} max={180} step={1} onChange={v => patchWord(sel, { r: v }, true)} fmt={v => v + '\u00b0'} />
                <Slider label="Left/right" value={E(sel).dx} min={-0.5} max={0.5} step={0.005} onChange={v => patchWord(sel, { dx: v }, true)} fmt={v => Math.round(v * 100) + '%'} />
                <Slider label="Up/down" value={E(sel).dy} min={-0.5} max={0.5} step={0.005} onChange={v => patchWord(sel, { dy: v }, true)} fmt={v => Math.round(v * 100) + '%'} />
              </div>
              <Chips label="Behaviour" value={E(sel).b} options={BEHAVIOR_OPTS as Record<WordEdit['b'], string>} onChange={v => patchWord(sel, { b: v }, true)} />
              <Chips label="Word colour" value={E(sel).c} options={INK_OPTS as Record<WordEdit['c'], string>} onChange={v => patchWord(sel, { c: v }, true)} />
              <div className="row"><Btn onClick={() => patchWord(sel, { h: !E(sel).h }, true)} on={E(sel).h} testid="k-word-hide">{E(sel).h ? 'Show word' : 'Hide word'}</Btn><Btn onClick={() => { const n = { ...k.edits }; delete n[sel]; set({ edits: n }); }} disabled={!k.edits[sel] || isNeutral(E(sel))} testid="k-word-reset">Reset word</Btn></div>
            </div> : <div className="khint">Pick a word above, on the timeline, or on the picture.</div>}
          </>}
        </div>
        <div role="tabpanel" id="kpanel-export" aria-labelledby="ktab-export" hidden={tab !== 'export'} data-ktab="export">
          <p className="khint">{lic.ok ? 'Licensed: your files come out clean.' : 'Free exports carry a small “Made with Grapotapy” mark.'}</p>
          <Chips label="Video quality" value={vq} options={RES_OPTS} onChange={setVq} />
          {active && <LicenseBox what="your videos and PNGs" />}
        </div>
        </div>
        <div className="kexport"><Btn onClick={png} testid="k-png" disabled={recording}>Save PNG</Btn><Btn onClick={video} testid="k-video" disabled={recording} kind="primary">Save video</Btn></div>
        <div className="status" role="status" aria-live="polite" data-testid="k-status">{recording ? (live ? 'Recording in real time, keep this tab open. ' : 'Rendering faster than real time. ') + (tracked && trk ? `${Math.round(Math.min(trk.a.duration, EXPORT_TRACK_MAX))} s of ${trk.name}` : `${k.bars} bars, ${Math.round(loopSeconds(k))} s`) : ''}</div>
      </div>
    </section>
  );
});

/** Where each word lands in the loop. Click a word to edit it; while editing, click the track to move the frozen moment. */
function WordTimeline({ words, probe, loop, edits, sel, editing, busy, stale, onPick, onScrub, headRef }: { words: string[]; probe: Probe | null; loop: number; edits: Record<string, WordEdit>; sel: number | null; editing: boolean; busy: boolean; stale: boolean; onPick: (i: number) => void; onScrub: (f: number) => void; headRef: React.RefObject<HTMLDivElement | null> }) {
  const track = useRef<HTMLDivElement>(null), [w, setW] = useState(0);
  /** chips are taller under a finger (44px, see globals.css), so their rows are further apart */
  const [chipH] = useState(() => (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 44 : 28));
  useEffect(() => { const el = track.current; if (!el || typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect(); }, []);
  const { list, rows } = useMemo(() => {
    const ends: number[] = [], out: { i: number; wd: string; px: number; r: number; off: boolean }[] = [];
    const order = words.map((wd, i) => ({ i, wd, t: probe?.[i]?.on })).sort((a, b) => (a.t ?? Infinity) - (b.t ?? Infinity));
    for (const x of order) {
      const off = x.t == null, f = off ? 1 : (((x.t! % loop) + loop) % loop) / loop, ww = Math.min(120, 26 + [...x.wd].length * 7.2), px = Math.max(0, Math.min(f * w, w - ww));
      let r = ends.findIndex(e => e <= px - 4); if (r < 0) r = ends.length < 3 ? ends.length : ends.indexOf(Math.min(...ends)); ends[r] = px + ww; out.push({ i: x.i, wd: x.wd, px, r, off });
    }
    return { list: out, rows: Math.max(1, ends.length) };
  }, [words, probe, loop, w]);
  return (
    <div className="ktl" role="group" aria-label="Word timeline" data-testid="k-timeline" data-stale={stale || undefined} inert={busy}>
      <div className={'ktl-track' + (editing ? ' scrub' : '')} ref={track} style={{ height: rows * (chipH + 6) - 6 }} onPointerDown={editing ? e => { if (e.target !== e.currentTarget) return; const r = e.currentTarget.getBoundingClientRect(); onScrub(Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1)))); } : undefined}>
        {w > 0 && probe && list.map(x => <button key={x.i} type="button" className={'ktl-w' + (sel === x.i ? ' on' : '') + (edits[x.i]?.h ? ' hid' : '') + (x.off ? ' off' : '')} style={{ left: x.px, top: x.r * (chipH + 6) }} onClick={() => onPick(x.i)} aria-pressed={sel === x.i} aria-label={`Edit the word ${x.wd}`} title={x.off ? 'Not on screen in this loop' : undefined} data-testid={`k-tl-${x.i}`}>{x.wd}</button>)}
        <div className="ktl-head" ref={headRef} aria-hidden="true" />
      </div>
    </div>
  );
}
