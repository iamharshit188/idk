'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { encodeGarden } from '@/engine/config/codec';
import { PALETTES, RANDOM_PALETTE } from '@/engine/config/palettes';
import { renderGardenSvg } from '@/engine/garden/svg';
import { DEFAULTS, sanitize, type Settings } from '@/engine/config/settings';
import { resolvePalette } from '@/engine/config/theme';
import { lum } from '@/engine/core/color';
import { GardenApp, type MouseMode } from '@/lib/app/garden-app';
import { quotesFor, ZEN_DESC, ZEN_LABELS, ZEN_SETS, type ZenSet } from '@/engine/zen/quotes';
import { clientFonts, loadFont } from '@/lib/platform/fonts-client';
import { LiveClient, randomName, type Roster } from '@/lib/live/client';
import { loadGallery, loadSettings, loadText, saveGallery, saveSettings, saveText, type GalleryItem } from '@/lib/platform/storage';
import { Drawer, MOUSE_MODES, type Tab } from '@/components/studio/Drawer';
import { HelpDialog } from '@/components/studio/HelpDialog';
import { printPixels, svgToPrintPng, type PaperId } from '@/lib/export/print';
import { markFor, startLicense, useLicense } from '@/lib/license/client';
// the two heavy modes load on first use, so the garden opens fast
const PosterView = dynamic(() => import('@/components/studio/PosterView').then(m => m.PosterView), { ssr: false });
const KineticView = dynamic(() => import('@/components/studio/KineticView').then(m => m.KineticView), { ssr: false });
import * as Ic from '@/components/ui/icons';

type Mode = 'garden' | 'poster' | 'kinetic' | 'zen';
const SENT = '​', LIVE_DEFAULT = process.env.NEXT_PUBLIC_LIVE !== '0';
const BAR_PALETTES = [0, 1, 2, 3, 4, 5, 6, 7, 9, 12, 16, 20];
const swBg = (p: { bg: string; flower: string; stem: string }): React.CSSProperties => ({ background: `radial-gradient(circle, ${p.flower} 0 36%, ${p.stem} 36% 56%, ${p.bg} 56%)` });
const ZEN_PALETTES = [0, 2, 5, 9, 12, 16, 20, 24, 33, 38, 44, 48];
const download = (blob: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
const typingInField = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable); };
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* blocked */ } };
declare global { interface Window { __tg?: { app: GardenApp | null; text: () => string; settings: () => Settings } } }

export default function Studio({ initial }: { initial?: { text: string; settings: Settings } }) {
  const stage = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), ta = useRef<HTMLTextAreaElement>(null), appRef = useRef<GardenApp | null>(null);
  const [s, setS] = useState<Settings>(initial ? initial.settings : DEFAULTS), sRef = useRef(s);
  const [mode, setMode] = useState<Mode>('garden'), modeRef = useRef<Mode>('garden');
  const [drawer, setDrawer] = useState(false), [tab, setTab] = useState<Tab>('themes'), [help, setHelp] = useState(false), [mouse, setMouseState] = useState<MouseMode>('play'), [saver, setSaverState] = useState(false);
  const [zen, setZenState] = useState<{ set: ZenSet; pace: number; q: { text: string; by?: string; n: number } | null }>({ set: 'calm', pace: 1, q: null });
  const [text, setText] = useState(''), [ready, setReady] = useState(false), [toastMsg, setToast] = useState(''), [canReplay, setCanReplay] = useState(false), [replaying, setReplaying] = useState(false), [coarse, setCoarse] = useState(false);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [live, setLiveState] = useState({ on: LIVE_DEFAULT, room: 'garden', name: 'Poppy', shareTyping: false }), [peers, setPeers] = useState<Roster>({}), [connected, setConnected] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null), persist = useRef(!initial), zenIdx = useRef(0);
  sRef.current = s; modeRef.current = mode;
  useEffect(() => { const a = appRef.current; if (!a) return; a.sound.mute(mode === 'kinetic'); if (mode === 'poster' || mode === 'kinetic') a.suspend(); else a.start(); }, [mode]);
  const setMouse = useCallback((m: MouseMode) => { setMouseState(m); lsSet('tgn.mouse', m); const a = appRef.current; if (a) { a.mouse = m; if (m === 'off') a.leave(); } }, []);
  const setSaver = useCallback((v: boolean) => { setSaverState(v); lsSet('tgn.saver', v ? '1' : '0'); if (appRef.current) appRef.current.saver = v; }, []);

  const toast = useCallback((m: string) => { setToast(m); if (toastTimer.current) clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), 2600); }, []);
  const set = useCallback((p: Partial<Settings>, keep = true) => {
    const next = sanitize({ ...sRef.current, ...p }, sRef.current); sRef.current = next; setS(next);
    if (keep) { persist.current = true; saveSettings(next); }
    appRef.current?.update(next);
  }, []);

  // ---- boot ----
  useEffect(() => {
    const canvas = cv.current!; let cancelled = false, ro: ResizeObserver | null = null;
    const base = initial ? initial.settings : loadSettings(); setS(base); sRef.current = base;
    const app = new GardenApp(canvas, clientFonts, base, { change: () => { setText(app.text()); setCanReplay(app.rec.length > 0); if (persist.current && modeRef.current === 'garden') saveText(app.text()); }, toast });
    appRef.current = app; window.__tg = { app, text: () => app.text(), settings: () => app.s };
    { const m = lsGet('tgn.mouse'); if (m === 'play' || m === 'draw' || m === 'off') { app.mouse = m; setMouseState(m); } if (lsGet('tgn.saver') === '1') { app.saver = true; setSaverState(true); } const zs = lsGet('tgn.zen'); if (zs && (ZEN_SETS as readonly string[]).includes(zs)) setZenState(z => ({ ...z, set: zs as ZenSet })); }
    setGallery(loadGallery()); const nm = lsGet('tgn.name') || randomName(); setLiveState(l => ({ ...l, name: nm, room: lsGet('tgn.room') || 'garden', on: lsGet('tgn.live') ? lsGet('tgn.live') === '1' : LIVE_DEFAULT, shareTyping: lsGet('tgn.share') === '1' }));
    const size = () => { const st = stage.current!; app.resize(st.clientWidth, st.clientHeight, Math.min(2, window.devicePixelRatio || 1)); };
    size(); ro = new ResizeObserver(size); ro.observe(stage.current!);
    loadFont(clientFonts, base.font).then(() => { if (cancelled) return; size(); app.setText(initial ? initial.text : loadText(), true); app.start(); setReady(true); });
    const vv = window.visualViewport, root = document.documentElement; const onVv = () => { if (vv) { if (Math.abs(vv.scale - 1) > 0.01) { root.classList.remove('kb'); return; } /* pinch-zoomed: leave the layout alone */ root.style.setProperty('--vvh', vv.height + 'px'); root.style.setProperty('--vvt', vv.offsetTop + 'px'); root.classList.toggle('kb', window.innerHeight - vv.height > 140); } };
    vv?.addEventListener('resize', onVv); vv?.addEventListener('scroll', onVv); onVv();
    const mq = window.matchMedia('(pointer:coarse)'); setCoarse(mq.matches);
    const unlock = () => appRef.current?.sound.unlock(); window.addEventListener('pointerdown', unlock, { capture: true, once: true }); window.addEventListener('keydown', unlock, { capture: true, once: true });
    return () => { cancelled = true; ro?.disconnect(); vv?.removeEventListener('resize', onVv); vv?.removeEventListener('scroll', onVv); root.classList.remove('kb'); window.removeEventListener('pointerdown', unlock, true); window.removeEventListener('keydown', unlock, true); app.stop(); appRef.current = null; };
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
  const dark = lum(pal.bg) < 0.5;
  const cssVars = { '--bg': pal.bg, '--fg': dark ? '#fff' : '#161313', '--accent': pal.flower, '--panel': dark ? 'rgba(18,20,24,.92)' : 'rgba(255,255,255,.94)', '--line': dark ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.16)', '--muted': dark ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.6)', '--accent-fg': lum(pal.flower) > 0.55 ? '#111' : '#fff' } as React.CSSProperties;
  useEffect(() => { document.documentElement.style.background = pal.bg; const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', pal.bg); }, [pal.bg]);

  // return focus to the typing sink when the panel closes, so keys keep working
  useEffect(() => { if (!drawer && ready) { const a = document.activeElement as HTMLElement | null; if (a && a !== document.body && a.closest?.('[data-notype]')) a.blur(); if (modeRef.current === 'garden') ta.current?.focus({ preventScroll: true }); } }, [drawer, ready]);

  // on touch, opening the panel dismisses the on-screen keyboard so the sheet has room
  useEffect(() => { if (drawer && coarse) ta.current?.blur(); }, [drawer, coarse]);

  // ---- keyboard ----
  useEffect(() => {
    const typable = (t: EventTarget | null) => { const el = t as HTMLElement | null; if (!el) return true; if (el === ta.current) return true; if (el.closest?.('[data-notype]')) return false; return !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable; };
    const down = (e: KeyboardEvent) => {
      const app = appRef.current; if (!app) return; const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'F2') { e.preventDefault(); setDrawer(d => !d); return; }
      if (e.key === '?' && !mod && !typingInField(e.target) && modeRef.current !== 'garden') { e.preventDefault(); setHelp(true); return; }
      if (e.key === 'Escape') { if (modeRef.current === 'zen') exitZen(); else if (drawer) setDrawer(false); return; }
      if (mod && e.key.toLowerCase() === 's') { if (modeRef.current === 'poster' || modeRef.current === 'kinetic') return; e.preventDefault(); if (e.shiftKey) saveSvg(); else savePng(); return; }
      if (mod && e.key.toLowerCase() === 'z' && modeRef.current === 'garden' && typable(e.target)) { e.preventDefault(); if (app.undo()) toast('Restored'); return; }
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
  const lastTap = useRef(0);
  const onPointerDown = (e: React.PointerEvent) => {
    if (modeRef.current === 'poster' || modeRef.current === 'kinetic') return; const app = appRef.current; if (!app) return; const [x, y] = xy(e);
    if (e.pointerType === 'touch') { app.point(x, y); if (modeRef.current === 'garden') e.preventDefault(); } // keeps the tap from stealing focus back from the typing sink
    const now = performance.now(), dbl = now - lastTap.current < 320; lastTap.current = now;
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
    try { await new Promise(r => setTimeout(r, 40)); const [w, h] = printPixels(paper), svg = renderGardenSvg(clientFonts, app.text(), sRef.current, { width: w, height: h }); download(await svgToPrintPng(svg, w, h, markFor(licRef.current)), `grapotapy-${paper}-300dpi.png`); toast('Print file saved'); } catch { toast('Print export failed'); } finally { printing.current = false; }
  };
  const saveSvg = () => { const app = appRef.current; if (!app || !app.text().trim()) { toast('Type something first'); return; } const svg = renderGardenSvg(clientFonts, app.text(), sRef.current, { width: Math.round(app.W), height: Math.round(app.H) }); download(new Blob([svg], { type: 'image/svg+xml' }), 'grapotapy.svg'); toast('SVG saved'); };
  const linkFor = (t: string, st: Settings) => `${location.origin}/g/${encodeGarden(t, st)}`;
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { window.prompt('Copy this link', url); } };
  const share = () => { const t = appRef.current?.text() || ''; if (!t.trim()) { toast('Type something first'); return; } void copy(linkFor(t, sRef.current)); };
  const saveCurrent = () => { const app = appRef.current; if (!app || !app.text().trim()) return; const item: GalleryItem = { id: Date.now().toString(36), text: app.text(), settings: sRef.current, thumb: app.thumb(), at: Date.now() }; const g = [item, ...gallery].slice(0, 40); setGallery(g); saveGallery(g); toast('Saved to gallery'); };
  const openItem = (g: GalleryItem) => { set(g.settings); appRef.current?.setText(g.text, false); setDrawer(false); };
  const removeItem = (id: string) => { const g = gallery.filter(x => x.id !== id); setGallery(g); saveGallery(g); };
  const doReplay = () => { const app = appRef.current; if (!app || app.replaying) return; setReplaying(true); app.replay(() => setReplaying(false)); };
  const zenSave = useRef<{ s: Settings; text: string } | null>(null);
  const exitZen = () => { appRef.current?.zen(false); setMode('garden'); setZenState(z => ({ ...z, q: null })); const app = appRef.current, z = zenSave.current; zenSave.current = null; if (z) set(z.s, false); if (app) app.setText(z ? z.text : loadText(), true); };
  const startZen = (set_: ZenSet, pace: number) => { const app = appRef.current; if (!app) return; app.zen(true, (i, qt) => { zenIdx.current = i; setZenState(z => ({ ...z, q: { text: qt.text, by: qt.by, n: i + 1 } })); set({ palette: ZEN_PALETTES[i % ZEN_PALETTES.length] }, false); }, { quotes: quotesFor(set_, zenSeed.current), pace }); };
  const zenSeed = useRef(Math.floor(Math.random() * 1e6));
  const enterZen = () => { const app = appRef.current; if (!app) return; zenSave.current = { s: { ...sRef.current }, text: app.text() }; setDrawer(false); setMode('zen'); if (sRef.current.bg !== 'voxel') set({ bg: 'voxel', finish: 'cut' }, false); startZen(zen.set, zen.pace); };
  const setZen = (p: Partial<{ set: ZenSet; pace: number }>) => { const n = { ...zen, ...p }; setZenState(z => ({ ...z, ...p })); if (p.set) lsSet('tgn.zen', p.set); if (modeRef.current === 'zen') startZen(n.set, n.pace); };
  const preview = () => { const a = appRef.current; if (a && sRef.current.sound) { a.sound.unlock(); a.sound.event('preview'); } };
  const reseed = () => set({ seed: Math.floor(Math.random() * 1e6) });
  const openTab = (t: Tab) => { if (drawer && tab === t) setDrawer(false); else { setTab(t); setDrawer(true); } };
  const typeNow = () => { setDrawer(false); ta.current?.focus({ preventScroll: true }); };
  const switchMode = (m: Mode) => { if (m === modeRef.current) return; if (modeRef.current === 'zen') exitZen(); if (m === 'zen') { enterZen(); return; } if (m === 'kinetic') setDrawer(false); setMode(m); if (m === 'garden') requestAnimationFrame(() => ta.current?.focus({ preventScroll: true })); };
  const dice = () => set({ palette: RANDOM_PALETTE, randomSeed: Math.floor(Math.random() * 1e6) });

  return (
    <div className={'studio mode-' + mode + (drawer && mode !== 'zen' ? ' has-drawer' : '')} style={cssVars} data-testid="studio" data-ready={ready ? '1' : '0'}>
      <div className="stage" ref={stage} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onPointerLeave={() => appRef.current?.leave()} style={{ visibility: mode === 'poster' || mode === 'kinetic' ? 'hidden' : 'visible' }}>
        <canvas ref={cv} className="garden" data-testid="garden-canvas" aria-label="Garden canvas" role="img" data-text={text} />
        <textarea ref={ta} className="sink" defaultValue={SENT} onInput={onInput} onCompositionEnd={onCompEnd} aria-label="Type here to grow your garden" data-testid="input" autoCapitalize="off" autoCorrect="off" spellCheck={false} onFocus={resetTa} enterKeyHint="done" />
        {ready && !text && mode === 'garden' && s.hints && <div className="hint" data-testid="hint" aria-hidden="true"><b>{coarse ? 'tap and type' : 'type something'}</b><span>{coarse ? 'double-tap plants a rose' : 'space cuts the stems · backspace withers · enter clears'}</span><em className="made">Harshit Tiwari × Claude</em></div>}
        {ready && !text && mode === 'garden' && s.hints && <button className="newhere" onClick={e => { e.stopPropagation(); setHelp(true); }} data-testid="new-here">New here? How it works</button>}
      </div>
      {mode === 'poster' && <PosterView s={s} set={set} toast={toast} />}
      {mode === 'kinetic' && <KineticView toast={toast} />}
      <div className="sr" aria-live="polite" data-testid="live-text">{text}</div>

      <header className="top">
        <span className="brand"><Ic.Mark /><span>Grapotapy</span></span>
        <nav className="modes" aria-label="Mode">
          {(['garden', 'poster', 'kinetic', 'zen'] as Mode[]).map(m => <button key={m} className={mode === m ? 'on' : ''} aria-pressed={mode === m} onClick={() => switchMode(m)} data-testid={`mode-${m}`}>{m[0].toUpperCase() + m.slice(1)}</button>)}
        </nav>
        {mode !== 'zen' && live.on && <span className="peers-badge" title={connected ? 'Relay connected' : 'Relay offline'} data-testid="peer-count" data-connected={connected ? '1' : '0'}>{Object.keys(peers).length + 1}<span className="here"> here</span></span>}
        {mode === 'zen' && <button className="exit" onClick={exitZen} aria-label="Exit zen" data-testid="zen-exit">Exit<span className="xl"> zen</span></button>}
        {mode !== 'zen' && <button className="helpbtn" onClick={() => setHelp(true)} aria-label="Help and keys" title="How it works (?)" data-testid="act-help">?</button>}
      </header>
      {(mode === 'garden' || mode === 'zen') && (
        <div className={'ptr' + (mode === 'zen' ? ' zen' : '')} role="radiogroup" aria-label="What the pointer does" data-notype data-testid="pointer">
          {(Object.keys(MOUSE_MODES) as MouseMode[]).map(m => <button key={m} role="radio" aria-checked={mouse === m} className={mouse === m ? 'on' : ''} onClick={() => setMouse(m)} title={m === 'play' ? 'Click for visitors, double-click to plant a rose' : m === 'draw' ? 'Drag to paint flowers' : 'Pointer does nothing'} data-testid={`ptr-${m}`}>{m === 'play' ? 'Visitors' : m === 'draw' ? 'Draw' : 'Off'}</button>)}
        </div>
      )}
      {mode === 'zen' && (
        <div className="zenui" data-notype>
          <div className="zq" aria-live="polite" data-testid="zen-caption">{zen.q ? <><span>{zen.q.text}</span>{zen.q.by ? <em>{zen.q.by}</em> : null}</> : null}</div>
          <div className="zset" role="radiogroup" aria-label="Quote set">{ZEN_SETS.map(k => <button key={k} role="radio" aria-checked={zen.set === k} className={zen.set === k ? 'on' : ''} onClick={() => setZen({ set: k })} title={ZEN_DESC[k]} data-testid={`zen-set-${k}`}>{ZEN_LABELS[k]}</button>)}</div>
          <div className="zset" role="radiogroup" aria-label="Pace">{([['Slow', 0.65], ['Steady', 1], ['Fast', 1.6]] as const).map(([l, v]) => <button key={l} role="radio" aria-checked={zen.pace === v} className={zen.pace === v ? 'on' : ''} onClick={() => setZen({ pace: v })} data-testid={`zen-pace-${l.toLowerCase()}`}>{l}</button>)}</div>
          <div className="zset"><button role="switch" aria-checked={s.sound} className={s.sound ? 'on' : ''} onClick={() => { const on = !s.sound; set(on ? { sound: true, music: true, score: s.score === 'off' ? 'overworld' : s.score } : { sound: false }); if (on) appRef.current?.sound.unlock(); }} data-testid="zen-sound">{s.sound ? 'Sound on' : 'Sound off'}</button></div>
        </div>
      )}
      <HelpDialog open={help} onClose={() => setHelp(false)} />

      {mode === 'garden' && (
        <footer className="bar" data-notype>
          <div className="swatches" role="radiogroup" aria-label="Palette">
            <div className="sws">
            <button className="sw cur on" role="radio" aria-checked="true" title={`Current: ${s.palette === 100 ? 'Custom' : s.palette === 101 ? 'Random' : PALETTES[s.palette]?.n}`} aria-label="Current palette" onClick={() => openTab('palette')} style={swBg(pal)} data-testid="swatch-current" />
            <i className="sep" aria-hidden="true" />
            {BAR_PALETTES.filter(i => i !== s.palette).map(i => <button key={i} role="radio" aria-checked="false" className="sw" title={PALETTES[i].n} aria-label={PALETTES[i].n} onClick={() => set({ palette: i })} style={swBg(PALETTES[i])} data-testid={`swatch-${i}`} />)}
            </div>
            <i className="sep" aria-hidden="true" />
            <button className="sw util" title="Random palette" aria-label="Random palette" onClick={dice} data-testid="dice"><Ic.Dice /></button>
            <button className="sw util" title="All palettes" aria-label="All palettes" onClick={() => openTab('palette')} data-testid="swatch-more"><Ic.More /></button>
          </div>
          <div className="dock" role="toolbar" aria-label="Tools">
            <button onClick={() => openTab('themes')} aria-expanded={drawer && tab === 'themes'} className={'ic' + (drawer && tab === 'themes' ? ' on' : '')} aria-label="Themes" title="Themes" data-testid="act-themes"><Ic.Themes /><em>Themes</em></button>
            <button onClick={() => openTab('style')} aria-expanded={drawer && tab !== 'themes'} className={'ic' + (drawer && tab !== 'themes' ? ' on' : '')} aria-label="Settings" title="Settings" data-testid="act-settings"><Ic.Sliders /><em>Style</em></button>
            <button onClick={() => { set({ sound: !s.sound }); if (!s.sound) setTimeout(preview, 60); }} aria-pressed={s.sound} className={'ic' + (s.sound ? ' on' : '')} aria-label="Sound" title="Sound" data-testid="act-sound"><Ic.Speaker on={s.sound} /><em>Sound</em></button>
            <button onClick={doReplay} disabled={!canReplay || replaying} className="ic" aria-label="Replay" title="Replay" data-testid="act-replay"><Ic.Replay /><em>{replaying ? 'Playing' : 'Replay'}</em></button>
            <button onClick={share} className="ic" aria-label="Share link" title="Share link" data-testid="act-share"><Ic.Share /><em>Share</em></button>
            <button onClick={savePng} className="ic" aria-label="Save PNG" title="Save PNG" data-testid="act-png"><Ic.Download /><em>PNG</em></button>
            <button onClick={saveSvg} className="ic wide-only" aria-label="Save SVG" title="Save SVG" data-testid="act-svg"><Ic.Download /><em>SVG</em></button>
            {coarse && <button onClick={typeNow} className="ic" aria-label="Open keyboard" title="Type" data-testid="act-type"><Ic.Keyboard /><em>Type</em></button>}
          </div>
        </footer>
      )}
      {mode === 'poster' && <button className="gear" onClick={() => { setTab('palette'); setDrawer(d => !d); }} data-testid="act-settings" aria-label="Settings">Style</button>}
      <div className={'scrim' + (drawer && mode !== 'zen' ? ' on' : '')} onClick={() => setDrawer(false)} aria-hidden="true" data-testid="scrim" />

      <Drawer open={drawer && mode !== 'zen'} tab={tab} setTab={setTab} onClose={() => setDrawer(false)} s={s} set={set} reseed={reseed} preview={preview} exportPng={() => void savePng()} exportSvg={saveSvg} exportPrint={p => void savePrint(p)}
        links={drawer && tab === 'share' && text.trim() ? (() => { const code = encodeGarden(text, s), o = location.origin; return { page: `${o}/g/${code}`, svg: `${o}/api/garden?code=${code}`, png: `${o}/api/og?code=${code}` }; })() : null} copy={u => void copy(u)}
        gallery={gallery} saveCurrent={saveCurrent} openItem={openItem} removeItem={removeItem} copyItem={g => void copy(linkFor(g.text, g.settings))} canSave={!!text.trim()}
        live={{ ...live, connected, peers: Object.entries(peers).map(([id, v]) => ({ id, ...v })) }} setLive={setLive} mouse={mouse} setMouse={setMouse} saver={saver} setSaver={setSaver} />
      <div className={'toast' + (toastMsg ? ' show' : '')} role="status" aria-live="polite" data-testid="toast">{toastMsg}</div>
      {mode === 'zen' && <div className="zen-hint" aria-hidden="true">Esc to leave</div>}
    </div>
  );
}
