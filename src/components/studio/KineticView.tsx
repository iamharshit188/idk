'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasBackend } from '@/engine/draw/backend';
import { ASPECTS, FONT_IDS, type AspectId } from '@/engine/config/settings';
import { K_BARS, K_BEHAVIORS, K_BLUR, K_CASES, K_DEFAULTS, K_INKS, K_MAX_LYRIC_TEXT, K_MAX_TEXT, K_MAX_WORDS, K_MIX, K_MOODS, K_PALETTES, K_PATTERNS, WORD_EDIT_NONE, isNeutral, type KSettings, type WordEdit } from '@/engine/kinetic/config';
import { TEMPLATES, caseOf, cleanK, kWords, kLyr, probeWords, recase, kFont, skipped, kPattern, kSize, loopSeconds, renderKinetic, renderKineticSvg, templateById } from '@/engine/kinetic/render';
import type { WordHit } from '@/engine/kinetic/kit';
import { remapEdits } from '@/engine/kinetic/remap';
import { energyOf, levelAt, makeLyricWarp, makeWarp } from '@/engine/kinetic/sync';
import { LEVEL_HZ } from '@/lib/audio/analyze';
import { AudioPanel } from '@/components/studio/kinetic/AudioPanel';
import { LyricsPanel } from '@/components/studio/kinetic/LyricsPanel';
import { WordOverlay, type HitSet } from '@/components/studio/kinetic/WordOverlay';
import { foldBpm, loadTrack, type Track } from '@/components/studio/kinetic/track';
import { Beat, PATTERNS, type PlayId, type Vary } from '@/lib/audio/beat';
import { clientFonts, loadFont } from '@/lib/platform/fonts-client';
import { loadKinetic, saveKinetic } from '@/lib/platform/kstorage';
import { Btn, Chips, Section, Slider } from '@/components/ui/controls';
import { markFor, startLicense, useLicense } from '@/lib/license/client';
import { LicenseBox } from '@/components/ui/LicenseBox';

const download = (blob: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
const BLUR_OPTS = K_BLUR as unknown as Record<string, string>;
const PATTERN_OPTS = { auto: 'Template', ...K_PATTERNS } as Record<string, string>;
const FONT_OPTS = { auto: 'Template', ...FONT_IDS } as Record<string, string>;
const MOOD_OPTS = K_MOODS as unknown as Record<string, string>, MIX_OPTS = K_MIX as unknown as Record<string, string>, CASE_OPTS = K_CASES as unknown as Record<string, string>, PACE_OPTS: Record<string, string> = { '0.5': 'Half', '1': 'Normal', '2': 'Double' }, PACE_ORDER = ['0.5', '1', '2']; // keys mirror K_PACE
const vary = (s: KSettings): Vary => ({ mood: s.mood, key: s.key, mix: s.mix, seed: s.seed });
const ASPECT_OPTS = Object.fromEntries(Object.keys(ASPECTS).map(a => [a, a])) as Record<string, string>;
const PREVIEW_MAX = 900, REC_MAX = 1280, STILL = 2.3, REC_TRACK_MAX = 90, EXPORT_FPS = 30, EXPORT_TRACK_MAX = 180;
const RES_OPTS: Record<string, string> = { '720': '720p', '1080': '1080p' };
const KTABS = [['style', 'Style'], ['look', 'Look'], ['sound', 'Sound'], ['audio', 'My song'], ['words', 'Words'], ['export', 'Export']] as const;
type KTab = (typeof KTABS)[number][0];
const GROUP_OPTS: Record<string, string> = { all: 'All', Hack: 'Hack', Motion: 'Motion' };
const BEHAVIOR_OPTS = K_BEHAVIORS as unknown as Record<string, string>, INK_OPTS = K_INKS as unknown as Record<string, string>;
/** the frame an export or a still preview shows: a beat that has just landed and settled */
const settled = (t: number, bpm: number) => ((Math.floor((t * bpm) / 60 - 0.3) + 0.3) * 60) / bpm;
const fitSize = (w: number, h: number, max: number): [number, number] => { const k = Math.min(1, max / Math.max(w, h)); return [Math.round(w * k), Math.round(h * k)]; };

/** The Kinetic mode: beat-synced typographic edits. Preview runs on the beat engine's clock so picture and drums stay locked. */
export function KineticView({ toast }: { toast: (m: string) => void }) {
  const cv = useRef<HTMLCanvasElement>(null), beat = useRef<Beat | null>(null), idle0 = useRef(0), busy = useRef(false), starting = useRef(false), taps = useRef<number[]>([]), alive = useRef(true), cancelRec = useRef(false), reduced = useRef(false), recCv = useRef<HTMLCanvasElement | null>(null);
  const [k, setK] = useState<KSettings>(K_DEFAULTS), [playing, setPlaying] = useState(false), [thumbs, setThumbs] = useState<Record<string, string>>({}), [ready, setReady] = useState(false), [allFonts, setAllFonts] = useState(false), [recording, setRecording] = useState(false), [live, setLive] = useState(false), [prog, setProg] = useState(0), [vq, setVq] = useState('1080');
  const lic = useLicense(), licRef = useRef(lic); licRef.current = lic;
  const [tab, setTabRaw] = useState<KTab>('style'), [group, setGroup] = useState('all'), [coach, setCoach] = useState(false), panelEl = useRef<HTMLDivElement>(null);
  const setTab = useCallback((t: KTab) => { setTabRaw(t); try { sessionStorage.setItem('tgn.ktab', t); } catch { /* private mode */ } }, []);
  useEffect(() => { try { setCoach(!localStorage.getItem('tgn.kcoach')); const t = sessionStorage.getItem('tgn.ktab'); if (KTABS.some(x => x[0] === t)) setTabRaw(t as KTab); } catch { setCoach(false); } }, []);
  useEffect(() => { panelEl.current?.scrollTo({ top: 0 }); }, [tab]);
  const kTabKey = (e: React.KeyboardEvent) => { const i = KTABS.findIndex(t => t[0] === tab), map: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: KTABS.length - 1 }; if (!(e.key in map)) return; const n = map[e.key]; e.preventDefault(); const t = KTABS[(n + KTABS.length) % KTABS.length][0]; setTab(t); document.getElementById(`ktab-${t}`)?.focus(); };
  const [trk, setTrk] = useState<Track | null>(null), [useTrk, setUseTrk] = useState(true), [trkBusy, setTrkBusy] = useState(false), [trkProg, setTrkProg] = useState(0), [trkErr, setTrkErr] = useState('');
  const [edit, setEdit] = useState(false), [sel, setSel] = useState<number | null>(null), [probe, setProbe] = useState<({ t: number; area: number } | null)[]>([]), [hitSet, setHitSet] = useState<HitSet | null>(null), editT = useRef(0), editRef = useRef(false), selRef = useRef<number | null>(null), hitsRef = useRef<HitSet | null>(null);
  editRef.current = edit; selRef.current = sel;
  const tracked = !!trk && useTrk, trkRef = useRef<Track | null>(null), warpRef = useRef<((t: number) => number) | null>(null), trackedRef = useRef(false);
  const kRef = useRef(k), qRef = useRef(1); kRef.current = k; const recRef = useRef(recording); recRef.current = recording; const playRef = useRef(playing); playRef.current = playing;
  const tpl = templateById(k.template), set = useCallback((p: Partial<KSettings>, persist = true) => setK(prev => { const n = cleanK({ ...prev, ...p }, prev); if (persist) saveKinetic(n); return n; }), []);
  const font = kFont(k, tpl);
  trkRef.current = trk; trackedRef.current = tracked; 

  useEffect(() => { startLicense(); }, []);
  useEffect(() => { alive.current = true; reduced.current = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches; setK(loadKinetic()); beat.current = new Beat(); idle0.current = performance.now(); return () => { alive.current = false; beat.current?.dispose(); beat.current = null; }; }, []);
  // the other templates' fonts (thumbnails) load one per idle slot after the current one is ready, so parsing never competes with the first frames
  useEffect(() => {
    if (!ready) return; let off = false; const idle = () => new Promise<void>(r => { const w = window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }; if (w.requestIdleCallback) w.requestIdleCallback(() => r(), { timeout: 400 }); else setTimeout(r, 40); });
    (async () => { for (const f of new Set(TEMPLATES.flatMap(t => [t.font, ...(t.extra ?? [])]))) { if (off) return; await loadFont(clientFonts, f); await idle(); } if (!off) setAllFonts(true); })();
    return () => { off = true; };
  }, [ready]);
  useEffect(() => { let off = false; Promise.all([font, ...(tpl.extra ?? [])].map(f => loadFont(clientFonts, f))).then(() => { if (!off) setReady(true); }); return () => { off = true; }; }, [font, tpl]);

  const now = useCallback(() => { const b = beat.current; if (playRef.current && b?.playing) { const x = b.time() ?? 0, w = warpRef.current; return w ? w(x) : x; } if (reduced.current) return (STILL * 60) / kRef.current.bpm; return (performance.now() - idle0.current) / 1000; }, []);
  /** loudness-driven energy while a track plays, 1 otherwise */
  const lvNow = useCallback(() => { const b = beat.current, T = trkRef.current; if (!trackedRef.current || !T || !playRef.current || !b?.playing) return 1; return energyOf(levelAt(T.a.level, LEVEL_HZ, b.time() ?? 0)); }, []);
  /** playhead position in the track for the waveform (null when not playing it) */
  const head = useCallback(() => { const b = beat.current; return trackedRef.current && playRef.current && b?.playing ? b.time() : null; }, []);
  /** keep the beat position when tempo changes, so the edit does not jump */
  const retempo = useCallback((bpm: number) => {
    const cur = kRef.current, pos = (now() * cur.bpm) / 60, nt = (pos * 60) / bpm; idle0.current = performance.now() - nt * 1000;
    if (playRef.current && beat.current && !trackedRef.current) beat.current.start(bpm, kPattern(cur, templateById(cur.template)), cur.volume, nt, vary(cur));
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
    let raf = 0, last = 0, flip = false, ema = 0, gap = 0, n = 0, lo = 0, hi = 0, key: [KSettings, number, number, boolean] | null = null, ekey: [KSettings, number, number, boolean] | null = null; const c = cv.current; if (!c) return; const g = c.getContext('2d', { alpha: false })!, B = new CanvasBackend(g, clientFonts); let iv = 0, prevTs = 0, target = 1000 / 30; // iv: the display's own frame interval, so 50/75/144 Hz screens get a whole number of vsyncs per drawn frame
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop); const d = ts - prevTs; prevTs = ts; if (d > 3 && d < 34) { iv = iv ? Math.min(iv * 1.002, d) : d; target = iv * Math.max(1, Math.round(1000 / 30 / iv - 0.1)); }
      if (!vis.current || document.hidden) { last = 0; return; }
      const idle = !playRef.current && !reduced.current && !editRef.current, dt = ts - last; if (last && dt < (idle ? target * 2 : target) - 3) return;
      // not playing: half the frame rate and no motion blur, the picture only needs to feel alive
      if (recRef.current) { last = 0; if ((flip = !flip) || !recCv.current) return; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(recCv.current, 0, 0, c.width, c.height); return; }
      if (editRef.current && !playRef.current) { // editing: a frozen frame, redrawn only when something changed, with every word's box collected for the overlay
        const s = kRef.current, et = editT.current; if (ekey && ekey[0] === s && ekey[1] === et && ekey[2] === c.width && ekey[3] === readyRef.current) { last = ts; return; }
        ekey = [s, et, c.width, readyRef.current]; last = ts; const hits: WordHit[] = []; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height);
        renderKinetic(B, clientFonts, { ...s, cam: 0, mblur: 'off' }, et, c.width, c.height, 1, { hits }); const hs = { w: c.width, h: c.height, list: hits }; hitsRef.current = hs; setHitSet(hs); return;
      }
      ekey = null;
      const s = kRef.current, t = now(); if (reduced.current && !playRef.current && key && key[0] === s && key[1] === t && key[2] === c.width && key[3] === readyRef.current) { last = ts; return; }
      if (reduced.current) key = [s, t, c.width, readyRef.current]; if (idle) gap = 0; else if (last) { const x = Math.min(dt, 2 * target); gap = gap ? gap * 0.9 + x * 0.1 : x; } last = ts;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height);
      const t0 = performance.now(); renderKinetic(B, clientFonts, s, t, c.width, c.height, idle ? 0 : qRef.current, { lv: lvNow() }); const ms = performance.now() - t0; if (!idle) ema = ema ? ema * 0.9 + ms * 0.1 : ms;
      if (!idle && ++n % 6 === 0) {
        const q0 = qRef.current;
        if (ema > 14 || gap > target * 1.3) { if (q0 > 0.2) qRef.current = Math.max(0.2, q0 - 0.35); else if (++lo >= 3) { lo = 0; setRes(r => Math.max(0.5, r - 0.25)); } hi = 0; }
        else if (ema < 6 && gap < target * 1.14) { qRef.current = Math.min(1, q0 + 0.05); if (qRef.current === 1 && ++hi >= 40) { hi = 0; setRes(r => Math.min(1, r + 0.25)); } }
        if (qRef.current !== q0) ema = 0;
      }
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [now, lvNow, pw, ph]);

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
    b.track = tracked ? trk!.buffer : null; setEdit(false); setSel(null); b.start(k.bpm, kPattern(k, tpl), k.volume, 0, vary(k)); playRef.current = true; setPlaying(true);
  };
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
  useEffect(() => {
    if (!edit || !ready) return; const id = window.setTimeout(() => { try { setProbe(probeWords(clientFonts, kRef.current, 3)); } catch { setProbe([]); } }, 120); return () => clearTimeout(id);
  }, [edit, ready, k.text, k.template, k.font, k.tcase, k.bars, k.bpm, k.pace, k.aspect]);
  const pickWord = (i: number | null) => { setSel(i); if (i === null) return; let pb = probe; if (!pb.length) { try { pb = probeWords(clientFonts, kRef.current, 3); setProbe(pb); } catch { pb = []; } } const pr = pb[i]; if (pr) goBeat(Math.round(((pr.t / spbE) * 1000)) / 1000); };
  const patchWord = useCallback((i: number, p: Partial<WordEdit>, persist: boolean) => { const cur = kRef.current.edits; set({ edits: { ...cur, [i]: { ...(cur[i] ?? WORD_EDIT_NONE), ...p } } }, persist); }, [set]);
  const toggleEdit = () => { if (edit) { setEdit(false); setSel(null); return; } const b = beat.current; if (playRef.current && b) { b.stop(); setPlaying(false); playRef.current = false; idle0.current = performance.now(); } setTab('words'); setEdit(true); };
  const E = (i: number) => k.edits[i] ?? WORD_EDIT_NONE, edited = Object.keys(k.edits).length;

  const [lrcDraft, setLrcDraft] = useState(''), [tapMsg, setTapMsg] = useState(''), tapT = useRef(0);
  const tap = () => { const t = performance.now(), a = taps.current; if (a.length && t - a[a.length - 1] > 2200) a.length = 0; a.push(t); if (a.length > 6) a.shift(); window.clearTimeout(tapT.current); tapT.current = window.setTimeout(() => setTapMsg(''), 1800);
    if (a.length < 3) { setTapMsg(`Keep tapping, ${3 - a.length} more`); return; }
    const iv = (a[a.length - 1] - a[0]) / (a.length - 1), bpm = Math.round(60000 / iv); if (bpm >= 60 && bpm <= 180) { retempo(bpm); set({ bpm }); setTapMsg(`Tempo set: ${bpm} bpm`); } else { a.length = 0; setTapMsg(''); toast('Tempo must be 60 to 180 bpm, tap again'); } };
  const shuffle = () => { const t = TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)], idx = Math.floor(Math.random() * K_PALETTES.length); retempo(t.bpm); set({ template: t.id, bpm: t.bpm, palette: Math.random() < 0.5 ? -1 : idx, pattern: 'auto', font: 'auto' }); };

  const render = async (w: number, h: number, t: number) => { await loadFont(clientFonts, font); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; renderKinetic(new CanvasBackend(g, clientFonts), clientFonts, kRef.current, t, w, h, 1, { mark: markFor(licRef.current) }); return c; };
  const png = async () => {
    if (busy.current) return; busy.current = true;
    try { const [w, h] = kSize(k), c = await render(w, h, editRef.current ? editT.current : settled(now(), k.bpm)), b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png')); if (b) { download(b, `grapotapy-kinetic-${k.template}.png`); toast('PNG saved'); } } catch { toast('Export failed'); } finally { busy.current = false; }
  };
  const videoLive = async () => {
    if (busy.current) return; if (typeof MediaRecorder === 'undefined') { toast('Video export is not supported here, use PNG'); return; }
    const [fw, fh] = kSize(k), [w, h] = fitSize(fw, fh, REC_MAX), c = document.createElement('canvas'); c.width = w; c.height = h; recCv.current = c; if (!c.captureStream) { toast('Video export is not supported here, use PNG'); return; }
    const b = beat.current; if (!b) return; const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(m => MediaRecorder.isTypeSupported(m)); if (!mime) { toast('No video encoder available, use PNG'); return; }
    if (vq === '1080') toast('Real-time recording is capped at 720p on this browser'); busy.current = true; cancelRec.current = false; setProg(0); setLive(true); setRecording(true); let rec: MediaRecorder | null = null, capTracks: MediaStreamTrack[] = [];
    try {
      await loadFont(clientFonts, font); if (!alive.current) return;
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
        if (T) { const g = ctx.createGain(), cp = ctx.createDynamicsCompressor(), s = ctx.createBufferSource(); cp.threshold.value = -3; cp.knee.value = 8; cp.ratio.value = 2; cp.attack.value = 0.002; cp.release.value = 0.2; g.gain.value = vol * 0.9; s.buffer = T.buffer; s.connect(g).connect(cp).connect(ctx.destination); s.start(0); }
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
  return (
    <section className="poster kinetic" data-testid="kinetic">
      <div className="pstage" ref={stageEl}>
        <div className="kwrap" style={disp ? { width: disp[0], height: disp[1] } : { aspectRatio: `${aw} / ${ah}` }}>
          <canvas ref={cv} width={pw} height={ph} style={disp ? { width: disp[0], height: disp[1] } : { aspectRatio: `${aw} / ${ah}` }} aria-label={`Kinetic typography: ${k.text}`} data-testid="kinetic-canvas" data-ready={ready ? '1' : '0'} />
          {edit && <WordOverlay hits={hitSet} sel={sel} edits={k.edits} onSelect={setSel} onPatch={patchWord} />}
          {edit && <div className="kedithint" aria-hidden="true">Drag a word. Square resizes, dot turns. Delete hides.</div>}
        </div>
      </div>
      <div className="pside kside" data-notype>
        <div className="row kbar">{recording
          ? <><div className="kprog" role="progressbar" aria-label={live ? 'Recording' : 'Rendering video'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={prog} data-testid="k-progress"><i style={{ width: prog + '%' }} /><span>{live ? 'Recording' : 'Rendering'} {prog}%</span></div><Btn onClick={() => { cancelRec.current = true; }} testid="k-cancel">Cancel</Btn></>
          : <><Btn onClick={play} on={playing} testid="k-play">{playing ? 'Stop beat' : 'Play with beat'}</Btn><Btn onClick={shuffle} testid="k-shuffle" disabled={edit} title={edit ? 'Finish editing words first' : undefined}>Shuffle</Btn><Btn onClick={toggleEdit} on={edit} testid="k-edit-toggle">{edit ? 'Done editing' : 'Edit words'}</Btn></>}</div>
        <div className="ktabs" role="tablist" aria-label="Controls" onKeyDown={kTabKey}>{KTABS.map(([id, label]) => <button key={id} role="tab" id={`ktab-${id}`} aria-selected={tab === id} aria-controls={`kpanel-${id}`} tabIndex={tab === id ? 0 : -1} className={'ktab' + (tab === id ? ' on' : '')} onClick={() => setTab(id)} data-testid={`ktab-${id}`}>{label}{id === 'words' && edit ? <><i className="kdot" aria-hidden="true" /><span className="sr"> (editing)</span></> : null}</button>)}</div>
        <div className="kpanel" inert={recording} ref={panelEl}>
        <div role="tabpanel" id="kpanel-style" aria-labelledby="ktab-style" hidden={tab !== 'style'} data-ktab="style">
          {coach && <div className="kcoach" role="note" data-testid="k-coach"><span><b>1</b> Type</span><span><b>2</b> Pick a style</span><span><b>3</b> Play</span><span><b>4</b> Save video</span><button type="button" className="kx" onClick={() => { setCoach(false); try { localStorage.setItem('tgn.kcoach', '1'); } catch { /* private mode */ } }} aria-label="Hide the steps" data-testid="k-coach-ok">&times;</button></div>}
        <label className="field kfield-text"><span className="lbl">Text<b>{[...k.text].length}/{lyrBox ? K_MAX_LYRIC_TEXT : K_MAX_TEXT}</b></span><textarea className="txt" rows={2} value={k.text} maxLength={lyrBox ? K_MAX_LYRIC_TEXT : K_MAX_TEXT} onChange={e => { const t = e.target.value, c = kRef.current; set({ text: t, edits: remapEdits(c.text, t, c.edits) }); }} onPaste={e => { const n = [...e.clipboardData.getData('text')].length; if (!lyrBox && n > K_MAX_TEXT) toast('Long text? Paste lyrics under My song'); }} data-testid="k-text" aria-label="Kinetic text" />
          {lost > 0 && <span className="khint warn" role="note" data-testid="k-skipped">{lost} character{lost > 1 ? 's' : ''} not in this typeface, skipped</span>}</label>
          <Chips label="Shape" value={k.aspect as string} options={ASPECT_OPTS} onChange={v => set({ aspect: v as AspectId })} />
        <div className="field kstyle"><div className="lbl">Style<b>{tpl.label}, {tpl.group}</b></div>
          <Chips label="Group" value={group} options={GROUP_OPTS} onChange={setGroup} />
          <div className="ktpl" role="radiogroup" aria-label="Kinetic template">{TEMPLATES.filter(t => group === 'all' || t.group === group).map(t => (
            <button key={t.id} role="radio" aria-checked={k.template === t.id} className={'kt' + (k.template === t.id ? ' on' : '')} onClick={() => { retempo(t.bpm); set({ template: t.id, bpm: t.bpm }); }} data-testid={`k-tpl-${t.id}`} title={t.desc}>
              {thumbs[t.id] ? <img src={thumbs[t.id]} alt="" width={96} height={96} /> : <span className="kph" />}<b>{t.label}</b>
            </button>))}</div>
          <div className="khint">{tpl.desc}</div></div>
        </div>
        <div role="tabpanel" id="kpanel-look" aria-labelledby="ktab-look" hidden={tab !== 'look'} data-ktab="look">
          <div className="field"><div className="lbl">Colour</div>
            <div className="kpal" role="radiogroup" aria-label="Kinetic colours">
              <button role="radio" aria-checked={k.palette === -1} className={'ksw auto' + (k.palette === -1 ? ' on' : '')} onClick={() => set({ palette: -1 })} data-testid="k-pal-auto" aria-label="Auto (template colours)">Auto</button>
            {K_PALETTES.map((p, i) => <button key={p.n} role="radio" aria-checked={k.palette === i} className={'ksw' + (k.palette === i ? ' on' : '')} onClick={() => set({ palette: i })} title={p.n} aria-label={p.n} data-testid={`k-pal-${i}`} style={{ background: `linear-gradient(135deg, ${p.bg} 50%, ${p.a} 50%)` }} />)}
            </div></div>
          <Chips label="Typeface" value={k.font as string} options={FONT_OPTS} onChange={v => set({ font: v as KSettings['font'] })} />
          <Chips label="Motion blur" value={k.mblur} options={BLUR_OPTS} onChange={v => set({ mblur: v as KSettings['mblur'] })} />
          <Slider label="Grain and glow" value={k.fx} min={0} max={1.5} step={0.05} onChange={v => set({ fx: v })} fmt={v => Math.round(v * 100) + '%'} />
          <Section id="layout" title="Layout" hint="size, position, tilt, case, speed, camera">
          <Slider label="Text size" value={k.tscale} min={0.5} max={1.6} step={0.05} onChange={v => set({ tscale: v })} fmt={v => Math.round(v * 100) + '%'} />
          <Slider label="Move across" value={k.tx} min={-0.4} max={0.4} step={0.02} onChange={v => set({ tx: v })} fmt={v => Math.round(v * 100) + '%'} />
          <Slider label="Move down" value={k.ty} min={-0.4} max={0.4} step={0.02} onChange={v => set({ ty: v })} fmt={v => Math.round(v * 100) + '%'} />
          <Slider label="Tilt" value={k.tilt} min={-25} max={25} step={1} onChange={v => set({ tilt: v })} fmt={v => v + ' deg'} />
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
          <Slider label="Intensity" value={k.energy} min={0.4} max={1.6} step={0.05} onChange={v => set({ energy: v })} fmt={v => v.toFixed(2) + 'x'} />
          {tracked && trk
            ? <div className="khint" data-testid="k-song-length">Video length follows your song: {Math.round(Math.min(trk.a.duration, EXPORT_TRACK_MAX))} s{trk.a.duration > EXPORT_TRACK_MAX ? ` (max ${EXPORT_TRACK_MAX / 60} min)` : ''}. Drum settings are off while it plays.</div>
            : <>
          <Chips label="Length" value={String(k.bars)} options={Object.fromEntries(K_BARS.map(b => [String(b), `${b} bars, ${Math.round((b * 240) / k.bpm)} s`]))} onChange={v => set({ bars: Number(v) as KSettings['bars'] })} />
          <Section id="song" title="Music feel" hint="mood, band, key, variation">
          <Chips label="Mood" value={k.mood as string} options={MOOD_OPTS} onChange={v => set({ mood: v as KSettings['mood'] })} />
          <Chips label="Band" value={k.mix} options={MIX_OPTS} onChange={v => set({ mix: v as KSettings['mix'] })} />
          <Slider label="Key" value={k.key} min={-3} max={3} step={1} onChange={v => set({ key: v })} fmt={v => (v > 0 ? '+' : '') + v + ' st'} />
          <div className="row"><Btn onClick={() => set({ seed: Math.floor(Math.random() * 1e6) })} testid="k-variation">New variation</Btn></div>
          </Section>
            </>}
        </div>
        <div role="tabpanel" id="kpanel-audio" aria-labelledby="ktab-audio" hidden={tab !== 'audio'} data-ktab="audio">
          <AudioPanel track={trk} use={useTrk} busy={trkBusy} progress={trkProg} error={trkErr} abar={k.abar} onFile={onFile} onClear={clearTrack} onUse={setUseTrk} onAbar={n => set({ abar: n })} head={head} />
          {tracked && trk ? <LyricsPanel words={words} lyr={k.lyr} draft={lrcDraft} onDraft={setLrcDraft} playing={playing} clock={() => beat.current?.time() ?? null} onApply={(text, lyr) => set({ text, lyr, edits: remapEdits(kRef.current.text, text, kRef.current.edits) })} onClear={() => set({ lyr: [] })} onStart={() => { const b = beat.current; if (!b || !trk) return; if (playRef.current) b.stop(); b.track = trk.buffer; setEdit(false); setSel(null); b.start(k.bpm, kPattern(k, tpl), k.volume, 0, vary(k)); playRef.current = true; setPlaying(true); }} onStop={() => { const b = beat.current; if (b && playRef.current) { b.stop(); setPlaying(false); playRef.current = false; idle0.current = performance.now(); } }} /> : null}
        </div>
        <div role="tabpanel" id="kpanel-words" aria-labelledby="ktab-words" hidden={tab !== 'words'} data-ktab="words">
          {!edit && <div className="kempty"><b>Move, resize and turn single words.</b><span>Freeze the picture, then drag any word on it. Edits ride on top of the template and follow the music.</span><Btn onClick={toggleEdit} testid="k-edit-start">Start editing words</Btn></div>}
          {edited > 0 && <div className="row"><Btn onClick={() => { set({ edits: {} }); }} testid="k-edit-reset-all">Reset all ({edited})</Btn></div>}
          {edit && <>
            <div className="field"><div className="lbl">Words<b>{words.length}</b></div>
              <div className="kwords" role="radiogroup" aria-label="Words">{words.slice(0, K_MAX_WORDS).map((w, i) => (
                <button key={i} role="radio" aria-checked={sel === i} className={'chip' + (sel === i ? ' on' : '') + (k.edits[i] ? ' edited' : '')} onClick={() => pickWord(sel === i ? null : i)} data-testid={`k-word-${i}`}>{w}{k.edits[i]?.h ? ' (hidden)' : ''}{probe.length > 0 && !probe[i] ? ' *' : ''}</button>))}</div>
              {probe.length > 0 && probe.some(x => !x) && <div className="khint">* not on screen within this loop. Use Length 16 bars, or scrub the moment below.</div>}</div>
            <Slider label="Moment" value={moment} min={0} max={k.bars * 4} step={0.05} onChange={goBeat} fmt={v => (v * spbE).toFixed(1) + ' s'} />
            {sel !== null && sel < words.length ? <div className="kinsp" data-testid="k-inspector" role="group" aria-label={`Edit the word ${words[sel]}`}>
              <div className="lbl">{words[sel]}<b>{k.edits[sel] ? 'edited' : 'as template'}</b></div>
              <div className="kpair">
                <Slider label="Word size" value={E(sel).s} min={0.25} max={4} step={0.05} onChange={v => patchWord(sel, { s: v }, true)} fmt={v => Math.round(v * 100) + '%'} />
                <Slider label="Word tilt" value={E(sel).r} min={-180} max={180} step={1} onChange={v => patchWord(sel, { r: v }, true)} fmt={v => v + '\u00b0'} />
                <Slider label="Left/right" value={E(sel).dx} min={-0.5} max={0.5} step={0.005} onChange={v => patchWord(sel, { dx: v }, true)} fmt={v => Math.round(v * 100) + '%'} />
                <Slider label="Up/down" value={E(sel).dy} min={-0.5} max={0.5} step={0.005} onChange={v => patchWord(sel, { dy: v }, true)} fmt={v => Math.round(v * 100) + '%'} />
              </div>
              <Chips label="Behaviour" value={E(sel).b} options={BEHAVIOR_OPTS as Record<WordEdit['b'], string>} onChange={v => patchWord(sel, { b: v }, true)} />
              <Chips label="Word colour" value={E(sel).c} options={INK_OPTS as Record<WordEdit['c'], string>} onChange={v => patchWord(sel, { c: v }, true)} />
              <div className="row"><Btn onClick={() => patchWord(sel, { h: !E(sel).h }, true)} on={E(sel).h} testid="k-word-hide">{E(sel).h ? 'Show word' : 'Hide word'}</Btn><Btn onClick={() => { const n = { ...k.edits }; delete n[sel]; set({ edits: n }); }} disabled={!k.edits[sel] || isNeutral(E(sel))} testid="k-word-reset">Reset word</Btn></div>
            </div> : <div className="khint">Pick a word above, or click one on the picture.</div>}
          </>}
        </div>
        <div role="tabpanel" id="kpanel-export" aria-labelledby="ktab-export" hidden={tab !== 'export'} data-ktab="export">
          <div className="khint">{lic.ok ? 'Licensed: your files come out clean.' : 'Free: videos and PNGs carry a small Made with Grapotapy mark.'}</div>
          <Chips label="Video quality" value={vq} options={RES_OPTS} onChange={setVq} />
          <LicenseBox what="your videos and PNGs" />
        </div>
        </div>
        <div className="row kexport"><Btn onClick={png} testid="k-png" disabled={recording}>Save PNG</Btn><Btn onClick={video} testid="k-video" disabled={recording}>Save video</Btn></div>
        <div className="status" role="status" aria-live="polite" data-testid="k-status">{recording ? (live ? 'Recording in real time, keep this tab open. ' : 'Rendering faster than real time. ') + (tracked && trk ? `${Math.round(Math.min(trk.a.duration, EXPORT_TRACK_MAX))} s of ${trk.name}` : `${k.bars} bars, ${Math.round(loopSeconds(k))} s`) : ''}</div>
      </div>
    </section>
  );
}
