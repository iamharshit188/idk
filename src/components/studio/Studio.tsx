'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { encodeGarden, type Garden } from '@/engine/config/codec';
import { grownAt } from '@/engine/garden/planted';
import { PALETTES, PICKER_PALETTES, RANDOM_PALETTE } from '@/engine/config/palettes';
import { renderGardenSvg } from '@/engine/garden/svg';
import { DEFAULTS, sanitize, type Settings } from '@/engine/config/settings';
import { resolvePalette } from '@/engine/config/theme';
import { lum } from '@/engine/core/color';
import { GardenApp, type MouseMode } from '@/lib/app/garden-app';
import { quotesFor, ZEN_DESC, ZEN_LABELS, ZEN_SETS, type ZenSet } from '@/engine/zen/quotes';
import { clientFonts, loadFont, warmParser } from '@/lib/platform/fonts-client';
import { LiveClient, randomName, type Roster } from '@/lib/live/client';
import { lastWord } from '@/lib/app/history';
import { clientTier } from '@/lib/platform/tier';
import { loadGallery, loadPlanted, loadSettings, loadText, saveGallery, savePlanted, saveSettings, saveText, type GalleryItem } from '@/lib/platform/storage';
import { Drawer, MOUSE_MODES, type Tab } from '@/components/studio/Drawer';
import { HelpDialog } from '@/components/studio/HelpDialog';
import { printPixels, svgToPrintPng, type PaperId } from '@/lib/export/print';
import { markFor, startLicense, useLicense } from '@/lib/license/client';
// the two heavy modes load on first use, so the garden opens fast
const PosterView = dynamic(() => import('@/components/studio/PosterView').then(m => m.PosterView), { ssr: false });
const KineticView = dynamic(() => import('@/components/studio/KineticView').then(m => m.KineticView), { ssr: false });
import * as Ic from '@/components/ui/icons';
import { radioKeys, rovingTab } from '@/components/ui/roving';
const onRadioKeys = radioKeys();
// the garden cannot draw letters until opentype.js has parsed the font: start its download with this script, not after hydration (the font itself is preloaded in the layout)
if (typeof window !== 'undefined') warmParser();
const PACES = [['Slow', 0.65], ['Steady', 1], ['Fast', 1.6]] as const;

type Mode = 'garden' | 'poster' | 'kinetic' | 'zen';
const SENT = '​', LIVE_DEFAULT = process.env.NEXT_PUBLIC_LIVE !== '0';
/** Zen cycles the curated dark-ground palettes only */
const ZEN_PALETTES = PICKER_PALETTES.dark;
const TOOLS: [Tab, string, string, () => React.ReactElement][] = [['themes', 'Themes', 'act-themes', Ic.Themes], ['style', 'Style', 'act-settings', Ic.Sliders], ['palette', 'Colour', 'act-colour', Ic.Drop], ['sound', 'Sound', 'act-sound', Ic.Note], ['save', 'Save', 'act-save', Ic.Download], ['share', 'Share', 'act-share', Ic.Link]];
const download = (blob: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
const typingInField = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable); };
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* blocked */ } };
declare global { interface Window { __tg?: { app: GardenApp | null; text: () => string; settings: () => Settings } } }

export default function Studio({ initial }: { initial?: Garden }) {
  const stage = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), ta = useRef<HTMLTextAreaElement>(null), appRef = useRef<GardenApp | null>(null);
  const [s, setS] = useState<Settings>(initial ? initial.settings : DEFAULTS), sRef = useRef(s);
  const [mode, setMode] = useState<Mode>('garden'), modeRef = useRef<Mode>('garden');
  /** Kinetic stays mounted once opened, so leaving the mode keeps an uploaded song and a running export */
  const [kSeen, setKSeen] = useState(false); if (mode === 'kinetic' && !kSeen) setKSeen(true);
  const [drawer, setDrawer] = useState(false), [tab, setTab] = useState<Tab>('themes'), [help, setHelp] = useState(false), [mouse, setMouseState] = useState<MouseMode>('play'), [saver, setSaverState] = useState(false);
  const [zen, setZenState] = useState<{ set: ZenSet; pace: number; q: { text: string; by?: string; n: number } | null }>({ set: 'calm', pace: 1, q: null });
  const [text, setText] = useState(''), [ready, setReady] = useState(false), [toastMsg, setToast] = useState(''), [toastOn, setToastOn] = useState(false), [canReplay, setCanReplay] = useState(false), [replaying, setReplaying] = useState(false), [coarse, setCoarse] = useState(false);
  const [gallery, setGallery] = useState<GalleryItem[]>([]), [deleted, setDeleted] = useState<{ item: GalleryItem; at: number } | null>(null);
  /** a shared /g/ page: nothing is written over the visitor's own garden until they choose Keep */
  const [shared, setShared] = useState(false), sharedWarned = useRef(false);
  /** what the screen reader hears: the word just typed, after a pause, never the whole garden */
  const [said, setSaid] = useState(''), sayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [live, setLiveState] = useState({ on: LIVE_DEFAULT, room: 'garden', name: 'Poppy', shareTyping: false }), [peers, setPeers] = useState<Roster>({}), [connected, setConnected] = useState(false);
  const [plantV, setPlantV] = useState(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null), persist = useRef(!initial), zenIdx = useRef(0);
  /** while Zen runs: the look and text to go back to; setting changes made in Zen (sound) are saved onto this, never the Zen look */
  const zenSave = useRef<{ s: Settings; text: string } | null>(null);
  sRef.current = s; modeRef.current = mode;
  useEffect(() => { const a = appRef.current; if (!a) return; a.sound.mute(mode === 'kinetic'); if (mode === 'poster' || mode === 'kinetic') a.suspend(); else a.start(); }, [mode]);
  const setMouse = useCallback((m: MouseMode) => { setMouseState(m); lsSet('tgn.mouse', m); const a = appRef.current; if (a) { a.mouse = m; if (m === 'off') a.leave(); } }, []);
  const setSaver = useCallback((v: boolean) => { setSaverState(v); lsSet('tgn.saver', v ? '1' : '0'); if (appRef.current) { appRef.current.saver = v; appRef.current.saverChosen = true; } }, []);

  const toast = useCallback((m: string) => { setToast(m); setToastOn(true); if (toastTimer.current) clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => { setToastOn(false); toastTimer.current = setTimeout(() => setToast(''), 300); }, 2600); }, []);
  /** on a shared page that is not kept, say once that edits stay on this page */
  const sharedNote = useCallback(() => { if (persist.current || sharedWarned.current) return; sharedWarned.current = true; toast('Shared garden: changes are not saved here. To keep it, open Save and choose Keep this garden'); }, [toast]);
  const set = useCallback((p: Partial<Settings>, keep = true) => {
    const next = sanitize({ ...sRef.current, ...p }, sRef.current); sRef.current = next; setS(next);
    if (keep) {
      const z = zenSave.current;
      if (modeRef.current === 'zen' && z) { z.s = sanitize({ ...z.s, ...p }, z.s); if (persist.current) saveSettings(z.s); } // Zen's look is borrowed: keep only the change itself
      else if (persist.current) saveSettings(next); else sharedNote();
    }
    appRef.current?.update(next);
  }, [sharedNote]);

  // ---- boot ----
  useEffect(() => {
    const canvas = cv.current!; let cancelled = false, ro: ResizeObserver | null = null;
    const base = initial ? initial.settings : loadSettings(); setS(base); sRef.current = base;
    const tier = clientTier();
    if (initial && !lsGet('tgn.text') && !lsGet('tgn.settings') && !loadPlanted().length) persist.current = true; // nothing of the visitor's own to lose
    setShared(!persist.current);
    let lastSaid = '';
    const app = new GardenApp(canvas, clientFonts, base, { change: () => {
      const t = app.text(); setText(t); setCanReplay(app.rec.length > 0);
      if (modeRef.current === 'garden' && !app.replaying) { if (persist.current) saveText(t); else if (t !== (initial?.text ?? '')) sharedNote(); }
      if (sayTimer.current) clearTimeout(sayTimer.current); sayTimer.current = setTimeout(() => { const w = modeRef.current === 'garden' ? lastWord(t) : ''; if (w !== lastSaid) { lastSaid = w; setSaid(w); } }, 700);
    }, toast, planted: () => { setPlantV(v => v + 1); if (persist.current) savePlanted(app.plantedRel()); else sharedNote(); } });
    appRef.current = app; window.__tg = { app, text: () => app.text(), settings: () => app.s };
    { const m = lsGet('tgn.mouse'); if (m === 'play' || m === 'draw' || m === 'off') { app.mouse = m; setMouseState(m); } const sv = lsGet('tgn.saver'); app.saverChosen = sv === '1' || sv === '0'; if (sv === '1' || (sv === null && tier === 'low')) { app.saver = true; setSaverState(true); } /* a weak device starts with the saver on; a stored choice always wins */ const zs = lsGet('tgn.zen'); if (zs && (ZEN_SETS as readonly string[]).includes(zs)) setZenState(z => ({ ...z, set: zs as ZenSet })); }
    setGallery(loadGallery()); const nm = lsGet('tgn.name') || randomName(); setLiveState(l => ({ ...l, name: nm, room: lsGet('tgn.room') || 'garden', on: lsGet('tgn.live') ? lsGet('tgn.live') === '1' : LIVE_DEFAULT, shareTyping: lsGet('tgn.share') === '1' }));
    const size = () => { const st = stage.current!; app.resize(st.clientWidth, st.clientHeight, Math.min(2, window.devicePixelRatio || 1)); };
    size(); if (tier === 'low') app.startLow(); ro = new ResizeObserver(size); ro.observe(stage.current!);
    loadFont(clientFonts, base.font).then(() => { if (cancelled) return; size(); app.setText(initial ? initial.text : loadText(), true); if (!initial) app.setPlanted(loadPlanted()); else if (persist.current) app.setPlanted(initial.planted ?? []); else app.planted = grownAt(initial.planted, app.W, app.H); app.start(); setReady(true); });
    const vv = window.visualViewport, root = document.documentElement; const onVv = () => { if (vv) { if (Math.abs(vv.scale - 1) > 0.01) { root.classList.remove('kb'); return; } /* pinch-zoomed: leave the layout alone */ root.style.setProperty('--vvh', vv.height + 'px'); root.style.setProperty('--vvt', vv.offsetTop + 'px'); root.classList.toggle('kb', window.innerHeight - vv.height > 140); } };
    vv?.addEventListener('resize', onVv); vv?.addEventListener('scroll', onVv); onVv();
    const mq = window.matchMedia('(pointer:coarse)'); setCoarse(mq.matches);
    const unlock = () => appRef.current?.sound.unlock(); window.addEventListener('pointerdown', unlock, { capture: true, once: true }); window.addEventListener('keydown', unlock, { capture: true, once: true });
    return () => { cancelled = true; if (sayTimer.current) clearTimeout(sayTimer.current); ro?.disconnect(); vv?.removeEventListener('resize', onVv); vv?.removeEventListener('scroll', onVv); root.classList.remove('kb'); window.removeEventListener('pointerdown', unlock, true); window.removeEventListener('keydown', unlock, true); app.stop(); appRef.current = null; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- live ----
  useEffect(() => {
    const app = appRef.current; if (!app || !ready) return;
    if (!live.on) { app.live?.close(); app.live = null; app.peers.clear(); setPeers({}); setConnected(false); return; }
    const color = resolvePalette(sRef.current).flower;
    const lc = new LiveClient(live.room, live.name, color, { msg: m => app.onLive(m), roster: setPeers, status: setConnected }); app.live = lc;
    return () => { lc.close(); if (app.live === lc) app.live = null; };
  }, [live.on, live.room, live.name, ready]);
  useEffect(() => { if (appRef.current) appRef.current.shareTyping = live.shareTyping; }, [live.shareTyping, ready]);
  const setLive = useCallback((p: Partial<{ on: boolean; room: string; name: string; shareTyping: boolean }>) => {
    setLiveState(l => ({ ...l, ...p, room: p.room ? p.room.trim() || 'garden' : l.room, name: p.name ? p.name.trim() || l.name : l.name }));
    if (p.on != null) lsSet('tgn.live', p.on ? '1' : '0'); if (p.room) lsSet('tgn.room', p.room.trim()); if (p.name) lsSet('tgn.name', p.name.trim()); if (p.shareTyping != null) lsSet('tgn.share', p.shareTyping ? '1' : '0');
  }, []);

  // ---- theme vars ----
  const pal = useMemo(() => resolvePalette(s), [s]);
  /** the artwork palette reaches only the canvas plate (its ground and the ink of text laid over it); the interface keeps its own fixed colours */
  const plateVars = { '--canvas-bg': pal.bg, '--ink': lum(pal.bg) < 0.5 ? '#F4F5EF' : '#1B201D' } as React.CSSProperties;

  // return focus to the typing sink when the panel closes, so keys keep working
  // (a keyboard user who opened it from a control gets focus back on that control: the drawer restores it, and it is left alone here)
  useEffect(() => { if (!drawer && ready) { const a = document.activeElement as HTMLElement | null; if (a && a !== document.body && !a.closest?.('[data-testid=drawer]') && a.matches?.(':focus-visible')) return; if (a && a !== document.body && a.closest?.('[data-notype]')) a.blur(); if (modeRef.current === 'garden') ta.current?.focus({ preventScroll: true }); } }, [drawer, ready]);

  // on touch, opening the panel dismisses the on-screen keyboard so the sheet has room
  useEffect(() => { if (drawer && coarse) ta.current?.blur(); }, [drawer, coarse]);

  // ---- keyboard ----
  useEffect(() => {
    const typable = (t: EventTarget | null) => { const el = t as HTMLElement | null; if (!el) return true; if (el === ta.current) return true; if (el.closest?.('[data-notype]')) return false; return !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable; };
    const down = (e: KeyboardEvent) => {
      const app = appRef.current; if (!app) return; const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'F2') { e.preventDefault(); if (modeRef.current !== 'zen') setDrawer(d => !d); return; }
      // ? is a letter in a garden with text; on an empty garden (and in the other modes) it opens help
      if (e.key === '?' && !mod && !e.altKey && (e.target === ta.current || !typingInField(e.target)) && (modeRef.current !== 'garden' || !app.text())) { e.preventDefault(); setHelp(true); return; }
      if (e.key === 'Escape') { if (app.replaying) app.stopReplay(); else if (modeRef.current === 'zen') exitZen(); else if (drawer) setDrawer(false); return; }
      if (mod && e.key.toLowerCase() === 's') { if (modeRef.current === 'poster' || modeRef.current === 'kinetic') return; e.preventDefault(); if (e.shiftKey) saveSvg(); else savePng(); return; }
      if (mod && !e.altKey && (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y') && modeRef.current === 'garden' && typable(e.target)) { e.preventDefault(); const redo = e.key.toLowerCase() === 'y' || e.shiftKey; if (redo ? app.redo() : app.undo()) toast(redo ? 'Redone' : 'Undone'); else toast(redo ? 'Nothing to redo' : 'Nothing to undo'); return; }
      if ((e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement | null)?.closest?.('button,a,[role=button],[role=tab],[role=radio]')) return; // activate the focused control, never type or clear
      if (modeRef.current !== 'garden' || !typable(e.target) || mod || e.altKey || app.replaying) return;
      if (e.key === 'Backspace') { e.preventDefault(); app.backspace(); }
      else if (e.key === 'Enter') { e.preventDefault(); app.clear(); }
      else if (e.key.length === 1 || (e.key.length === 2 && /\p{Extended_Pictographic}/u.test(e.key))) { e.preventDefault(); app.type(e.key); }
    };
    window.addEventListener('keydown', down); return () => window.removeEventListener('keydown', down);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawer]);
  const resetTa = () => { const t = ta.current; if (t) { t.value = SENT; t.setSelectionRange(1, 1); } };
  const onInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const app = appRef.current, t = ta.current; if (!app || !t || (e.nativeEvent as InputEvent).isComposing || modeRef.current !== 'garden' || app.replaying) { return; }
    const v = t.value; if (!v.length) app.backspace(); else for (const ch of [...v.replace(SENT, '')]) { if (ch === '\n') app.clear(); else if (!/[\u0000-\u001f\u007f]/.test(ch)) app.type(ch); }
    resetTa();
  };
  const onCompEnd = (e: React.CompositionEvent<HTMLTextAreaElement>) => { const app = appRef.current; if (app && modeRef.current === 'garden') for (const ch of [...e.data]) if (!/[\u0000-\u001f\u007f]/.test(ch)) app.type(ch); resetTa(); };

  // ---- pointer ----
  const xy = (e: React.PointerEvent) => { const st = stage.current!, r = st.getBoundingClientRect(), k = r.width ? st.clientWidth / r.width : 1; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k] as const; };
  const lastTap = useRef({ t: -1e9, x: 0, y: 0 });
  const onPointerDown = (e: React.PointerEvent) => {
    if (modeRef.current === 'poster' || modeRef.current === 'kinetic') return; const app = appRef.current; if (!app) return; const [x, y] = xy(e);
    if (e.pointerType === 'touch') { app.point(x, y); if (modeRef.current === 'garden') e.preventDefault(); } // keeps the tap from stealing focus back from the typing sink
    const now = performance.now(), l = lastTap.current, dbl = now - l.t < 320 && Math.hypot(x - l.x, y - l.y) < 40; lastTap.current = { t: now, x, y };
    app.press(x, y, dbl);
    if (modeRef.current === 'garden') { ta.current?.focus({ preventScroll: true }); setDrawer(false); }
  };
  const onPointerMove = (e: React.PointerEvent) => { const app = appRef.current; if (!app) return; const [x, y] = xy(e); app.point(x, y); };
  const onPointerUp = () => appRef.current?.release();

  // ---- actions ----
  const savePng = async () => { const app = appRef.current; if (!app) return; const b = await app.png(2); if (b) { download(b, 'grapotapy.png'); toast('PNG saved'); } };
  const lic = useLicense(), licRef = useRef(lic), printing = useRef(false); licRef.current = lic; useEffect(() => { startLicense(); }, []);
  const savePrint = async (paper: PaperId) => {
    const app = appRef.current; if (!app || !app.text().trim()) { toast('Type something first'); return; } if (printing.current) return; printing.current = true; toast('Rendering the print file');
    try { await new Promise(r => setTimeout(r, 40)); const [w, h] = printPixels(paper), svg = renderGardenSvg(clientFonts, app.text(), sRef.current, { width: w, height: h, planted: app.plantedRel() }); download(await svgToPrintPng(svg, w, h, markFor(licRef.current)), `grapotapy-${paper}-300dpi.png`); toast('Print file saved'); } catch { toast('Print export failed'); } finally { printing.current = false; }
  };
  const saveSvg = () => { const app = appRef.current; if (!app || !app.text().trim()) { toast('Type something first'); return; } const svg = renderGardenSvg(clientFonts, app.text(), sRef.current, { width: Math.round(app.W), height: Math.round(app.H), planted: app.plantedRel() }); download(new Blob([svg], { type: 'image/svg+xml' }), 'grapotapy.svg'); toast('SVG saved'); };
  const linkFor = (t: string, st: Settings, planted = appRef.current?.plantedRel()) => `${location.origin}/g/${encodeGarden(t, st, planted)}`;
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { window.prompt('Copy this link', url); } };
  const saveCurrent = () => { const app = appRef.current; if (!app || !app.text().trim()) return; const item: GalleryItem = { id: Date.now().toString(36), text: app.text(), settings: sRef.current, thumb: app.thumb(), at: Date.now(), planted: app.plantedRel() }; const g = [item, ...gallery].slice(0, 40); if (!saveGallery(g)) { toast('Not saved: this browser\'s storage is full. Delete a saved garden and try again'); return; } setGallery(g); toast('Saved to gallery'); };
  const openItem = (g: GalleryItem) => { const app = appRef.current; set(g.settings); const had = app ? app.load(g.text, false, g.planted) : false; setDrawer(false); toast(had ? 'Opened. Ctrl+Z brings back your text' : 'Opened'); };
  const removeItem = (id: string) => { const item = gallery.find(x => x.id === id); const g = gallery.filter(x => x.id !== id); setGallery(g); saveGallery(g); if (item) { setDeleted({ item, at: gallery.indexOf(item) }); toast('Deleted. Undo is in the gallery'); } };
  const undoDelete = () => { const d = deleted; if (!d) return; const g = [...gallery]; g.splice(Math.min(d.at, g.length), 0, d.item); if (!saveGallery(g.slice(0, 40))) { toast('Could not restore: storage is full'); return; } setGallery(g.slice(0, 40)); setDeleted(null); toast('Restored to gallery'); };
  const keepShared = () => { const app = appRef.current; persist.current = true; setShared(false); saveSettings(sRef.current); if (app) { saveText(app.text()); savePlanted(app.plantedRel()); } toast('Kept: this garden is now yours on this device'); };
  const doReplay = () => { const app = appRef.current; if (!app || app.replaying) return; setReplaying(true); app.replay(() => setReplaying(false)); };
  const exitZen = () => { appRef.current?.zen(false); setMode('garden'); setZenState(z => ({ ...z, q: null })); const app = appRef.current, z = zenSave.current; zenSave.current = null; if (z) set(z.s, false); if (app) app.setText(z ? z.text : loadText(), true); requestAnimationFrame(() => ta.current?.focus({ preventScroll: true })); };
  const startZen = (set_: ZenSet, pace: number) => { const app = appRef.current; if (!app) return; app.zen(true, (i, qt) => { zenIdx.current = i; setZenState(z => ({ ...z, q: { text: qt.text, by: qt.by, n: i + 1 } })); set({ palette: ZEN_PALETTES[i % ZEN_PALETTES.length] }, false); }, { quotes: quotesFor(set_, zenSeed.current), pace }); };
  const zenSeed = useRef(Math.floor(Math.random() * 1e6));
  const enterZen = () => { const app = appRef.current; if (!app) return; zenSave.current = { s: { ...sRef.current }, text: app.text() }; setDrawer(false); setMode('zen'); modeRef.current = 'zen'; if (sRef.current.bg !== 'voxel') set({ bg: 'voxel', finish: 'cut' }, false); startZen(zen.set, zen.pace); };
  const setZen = (p: Partial<{ set: ZenSet; pace: number }>) => { const n = { ...zen, ...p }; setZenState(z => ({ ...z, ...p })); if (p.set) lsSet('tgn.zen', p.set); if (modeRef.current === 'zen') startZen(n.set, n.pace); };
  const preview = () => { const a = appRef.current; if (a && sRef.current.sound) { a.sound.unlock(); a.sound.event('preview'); } };
  const reseed = () => set({ seed: Math.floor(Math.random() * 1e6) });
  const openTab = (t: Tab) => { if (drawer && tab === t) setDrawer(false); else { setTab(t); setDrawer(true); } };
  const typeNow = () => { setDrawer(false); ta.current?.focus({ preventScroll: true }); };
  const switchMode = (m: Mode) => { if (m === modeRef.current) return; if (modeRef.current === 'zen') exitZen(); if (m === 'zen') { enterZen(); return; } if (m === 'kinetic') setDrawer(false); setMode(m); if (m === 'garden') requestAnimationFrame(() => ta.current?.focus({ preventScroll: true })); };
  const dice = () => set({ palette: RANDOM_PALETTE, randomSeed: Math.floor(Math.random() * 1e6) });
  const toggleSound = () => { const on = !sRef.current.sound; set({ sound: on }); if (on) setTimeout(preview, 60); };

  const shownTab = drawer && mode !== 'zen' ? tab : null;
  // the drawer is memoised: its handlers are stable wrappers over the latest closures, and its data props only change when they really do, so typing in the garden does not re-render it
  const latest = useRef({ savePng, saveSvg, savePrint, copy, saveCurrent, openItem, removeItem, undoDelete, keepShared, reseed, preview, dice, linkFor });
  latest.current = { savePng, saveSvg, savePrint, copy, saveCurrent, openItem, removeItem, undoDelete, keepShared, reseed, preview, dice, linkFor };
  const dh = useMemo(() => { const L = latest; return {
    onClose: () => setDrawer(false), reseed: () => L.current.reseed(), preview: () => L.current.preview(), dice: () => L.current.dice(),
    exportPng: () => void L.current.savePng(), exportSvg: () => L.current.saveSvg(), exportPrint: (p: PaperId) => void L.current.savePrint(p), copy: (u: string) => void L.current.copy(u),
    saveCurrent: () => L.current.saveCurrent(), openItem: (g: GalleryItem) => L.current.openItem(g), removeItem: (id: string) => L.current.removeItem(id), undoDelete: () => L.current.undoDelete(), keepShared: () => L.current.keepShared(),
    copyItem: (g: GalleryItem) => void L.current.copy(L.current.linkFor(g.text, g.settings, g.planted ?? []))
  }; }, []);
  const hasText = !!text.trim();
  const links = useMemo(() => { if (shownTab !== 'share' || !hasText) return null; const code = encodeGarden(text, s, appRef.current?.plantedRel()), o = location.origin; return { page: `${o}/g/${code}`, svg: `${o}/api/garden?code=${code}`, png: `${o}/api/og?code=${code}` }; }, [shownTab, hasText, text, s, plantV]);
  const liveView = useMemo(() => ({ ...live, connected, peers: Object.entries(peers).map(([id, v]) => ({ id, ...v })) }), [live, connected, peers]);
  return (
    <div className={'studio mode-' + mode + (shownTab ? ' has-drawer' : '')} data-testid="studio" data-ready={ready ? '1' : '0'}>
      <header className="top">
        <span className="brand" translate="no"><Ic.Mark /><span>Grapotapy</span></span>
        <nav className="modes" aria-label="Mode">
          {(['garden', 'poster', 'kinetic', 'zen'] as Mode[]).map(m => <button key={m} className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => switchMode(m)} data-testid={`mode-${m}`}>{m[0].toUpperCase() + m.slice(1)}</button>)}
        </nav>
        <div className="top-end">
          {mode === 'garden' && live.on && <span className="peers-badge" title={connected ? 'Relay connected' : 'Relay offline: only tabs in this browser'} data-testid="peer-count" data-connected={connected ? '1' : '0'}>{Object.keys(peers).length + 1} here</span>}
          {mode === 'poster' && <button className="topbtn" onClick={() => openTab('palette')} aria-expanded={shownTab === 'palette'} aria-label="Colours" data-testid="act-settings"><Ic.Drop /><span className="bl">Colours</span></button>}
          {mode === 'zen'
            ? <button key="zen-exit" className="topbtn" onClick={exitZen} data-testid="zen-exit">Exit zen</button>
            : <button key="help" className="iconbtn helpbtn" onClick={() => setHelp(true)} aria-label="Help and keys" title="How it works (?)" data-testid="act-help">?</button>}
        </div>
      </header>

      <div className="stage" ref={stage} style={{ ...plateVars, touchAction: mouse === 'draw' ? 'none' : undefined, visibility: mode === 'poster' || mode === 'kinetic' ? 'hidden' : 'visible' }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={() => appRef.current?.leave()}>
        <canvas ref={cv} className="garden" data-testid="garden-canvas" aria-label="Garden canvas" role="img" data-text={text} />
        <textarea ref={ta} className="sink" defaultValue={SENT} onInput={onInput} onCompositionEnd={onCompEnd} aria-label="Type here to grow your garden" data-testid="input" autoCapitalize="off" autoCorrect="off" spellCheck={false} onFocus={resetTa} enterKeyHint="done" />
        {ready && !text && mode === 'garden' && s.hints && <div className="hint" data-testid="hint" aria-hidden="true"><b>{coarse ? 'Tap and type' : 'Type something'}</b><span>{coarse ? 'Each letter grows a flower. Double-tap to plant a rose.' : 'Each letter grows a flower. Space starts a new word, Backspace withers, Enter clears.'}</span></div>}
        {ready && !text && mode === 'garden' && s.hints && <button className="newhere" onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); setHelp(true); }} data-testid="new-here">See how it works</button>}
        {ready && mode === 'garden' && <div className="swatches" role="group" aria-label="Colourways" data-notype data-testid="swatches" onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.preventDefault()}>
          {PALETTES.slice(0, 10).map((q, i) => <button key={q.n} type="button" aria-label={q.n} title={q.n} aria-pressed={s.palette === i} style={{ background: q.bg }} onClick={() => set({ palette: i })}><i style={{ background: q.flower }} /></button>)}
        </div>}
      </div>
      {mode === 'poster' && <PosterView s={s} set={set} toast={toast} />}
      {kSeen && <KineticView toast={toast} active={mode === 'kinetic'} />}
      <div className="sr" aria-live="polite" data-testid="live-text">{said}</div>

      {mode === 'garden' && (
        <footer className="bar" data-notype onMouseDown={e => e.preventDefault()}>
          <div className="bar-start">
            <div className="seg" role="radiogroup" aria-label="What the pointer does" data-testid="pointer" onKeyDown={onRadioKeys}>
              {(Object.keys(MOUSE_MODES) as MouseMode[]).map((m, i, all) => <button key={m} role="radio" aria-checked={mouse === m} tabIndex={rovingTab(i, all.indexOf(mouse))} className={mouse === m ? 'on' : ''} onClick={() => setMouse(m)} title={m === 'play' ? 'Click for visitors, double-click to plant a rose' : m === 'draw' ? 'Drag to paint flowers' : 'The pointer does nothing'} data-testid={`ptr-${m}`}>{m === 'play' ? 'Visitors' : m === 'draw' ? 'Draw' : 'Off'}</button>)}
            </div>
          </div>
          <div className="tools" role="toolbar" aria-label="Panels">
            {TOOLS.map(([t, label, id, Icon]) => <button key={t} className={'tool' + (shownTab === t ? ' on' : '')} onClick={() => openTab(t)} aria-expanded={shownTab === t} aria-controls="drawer-panel" data-testid={id}><Icon /><em>{label}</em></button>)}
          </div>
          <div className="bar-end">
            <button className="act round" onClick={toggleSound} aria-pressed={!s.sound} aria-label={s.sound ? 'Mute sound' : 'Turn sound on'} title={s.sound ? 'Mute sound' : 'Turn sound on'} data-testid="act-mute"><Ic.Speaker on={s.sound} /></button>
            <button className="act" onClick={doReplay} disabled={!canReplay || replaying} aria-label="Replay your typing" title="Replay your typing" data-testid="act-replay"><Ic.Replay /><em>{replaying ? 'Replaying' : 'Replay'}</em></button>
            {coarse && <button className="act" onClick={typeNow} aria-label="Open the keyboard" data-testid="act-type"><Ic.Keyboard /><em>Type</em></button>}
          </div>
        </footer>
      )}
      {mode === 'zen' && (
        <footer className="zenbar" data-notype>
          <div className="sr" aria-live="polite" data-testid="zen-caption">{zen.q ? `${zen.q.text}${zen.q.by ? `, ${zen.q.by}` : ''}` : ''}</div>
          <div className="seg" role="radiogroup" aria-label="Quote set" onKeyDown={onRadioKeys}>{ZEN_SETS.map((k, i) => <button key={k} role="radio" aria-checked={zen.set === k} tabIndex={rovingTab(i, ZEN_SETS.indexOf(zen.set))} className={zen.set === k ? 'on' : ''} onClick={() => setZen({ set: k })} title={ZEN_DESC[k]} data-testid={`zen-set-${k}`}>{ZEN_LABELS[k]}</button>)}</div>
          <div className="seg" role="radiogroup" aria-label="Pace" onKeyDown={onRadioKeys}>{PACES.map(([l, v], i) => <button key={l} role="radio" aria-checked={zen.pace === v} tabIndex={rovingTab(i, PACES.findIndex(x => x[1] === zen.pace))} className={zen.pace === v ? 'on' : ''} onClick={() => setZen({ pace: v })} data-testid={`zen-pace-${l.toLowerCase()}`}>{l}</button>)}</div>
          <button className="act round" role="switch" aria-checked={s.sound} aria-label="Sound" title={s.sound ? 'Turn sound off' : 'Turn sound on'} onClick={() => { const on = !s.sound; set({ sound: on }); /* the score is only borrowed for Zen, like its look: never saved over the listener's choice */ if (on) { set({ music: true, score: s.score === 'off' ? 'overworld' : s.score }, false); appRef.current?.sound.unlock(); } }} data-testid="zen-sound"><Ic.Speaker on={s.sound} /></button>
        </footer>
      )}
      <HelpDialog open={help} onClose={() => setHelp(false)} />
      <div className={'scrim' + (shownTab ? ' on' : '')} onClick={() => setDrawer(false)} aria-hidden="true" data-testid="scrim" />

      <Drawer open={!!shownTab} tab={tab} setTab={setTab} s={s} set={set} links={links} gallery={gallery} deleted={deleted?.item ?? null} shared={shared} canSave={hasText}
        live={liveView} setLive={setLive} mouse={mouse} setMouse={setMouse} saver={saver} setSaver={setSaver} {...dh} />
      <div className={'toast' + (toastOn ? ' show' : '')} role="status" aria-live="polite" data-testid="toast">{toastMsg}</div>
    </div>
  );
}
