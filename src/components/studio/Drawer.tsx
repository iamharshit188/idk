'use client';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AMBIENCES, AMBIENTS, BACKGROUNDS, BLOOM_GROUPS, CRITTERS, FINISHES, FONT_IDS, HABITS, INSTRUMENTS, LEAVES, MIX_IDS, PICKER_AMBIENTS, PICKER_BACKGROUNDS, PICKER_BLOOM_GROUPS, PICKER_FONTS, PICKER_TYPES, SCALES, SCORES, STEMS, TYPES, type BloomId, type Settings } from '@/engine/config/settings';
import { CUSTOM_PALETTE, PALETTES, PICKER_PALETTES, RANDOM_PALETTE, type Palette } from '@/engine/config/palettes';
import { resolvePalette } from '@/engine/config/theme';
import type { GalleryItem } from '@/lib/platform/storage';
import { Btn, Chips, Group, Section, Slider, Toggle } from '@/components/ui/controls';
import type { MouseMode } from '@/lib/app/garden-app';
import { ThemePicker } from '@/components/studio/ThemePicker';
import { bloomThumb, bloomThumbCached } from '@/components/studio/bloomThumb';
import { runIdle } from '@/lib/platform/idle';
import { clientFonts } from '@/lib/platform/fonts-client';
import { Close, Dice } from '@/components/ui/icons';
import { LicenseBox } from '@/components/ui/LicenseBox';
import { PAPERS, type PaperId } from '@/lib/export/print';
import { radioKeys, rovingTab } from '@/components/ui/roving';
const onRadioKeys = radioKeys();
const FOCUSABLE = 'button:not([disabled]),a[href],input:not([disabled]),select,textarea,summary,[tabindex]:not([tabindex="-1"])';
const PAPER_OPTS = Object.fromEntries(Object.entries(PAPERS).map(([k, v]) => [k, v.label])) as Record<PaperId, string>;
const MIXES = new Set<string>(MIX_IDS);

export type Tab = 'themes' | 'style' | 'palette' | 'sound' | 'save' | 'share';
const TABS: [Tab, string][] = [['themes', 'Themes'], ['style', 'Style'], ['palette', 'Colour'], ['sound', 'Sound'], ['save', 'Save'], ['share', 'Share']];
export const MOUSE_MODES: Record<MouseMode, string> = { play: 'Visitors', draw: 'Draw flowers', off: 'Off' };
export interface LiveState { on: boolean; connected: boolean; peers: { id: string; n: string; c: string }[]; room: string; name: string; shareTyping: boolean }
export interface DrawerProps {
  open: boolean; tab: Tab; setTab: (t: Tab) => void; onClose: () => void;
  s: Settings; set: (p: Partial<Settings>) => void; reseed: () => void; preview: () => void; dice: () => void; exportSvg: () => void; exportPng: () => void; exportPrint: (paper: PaperId) => void;
  gallery: GalleryItem[]; saveCurrent: () => void; openItem: (g: GalleryItem) => void; removeItem: (id: string) => void; copyItem: (g: GalleryItem) => void;
  /** the gallery item just deleted (offered back), and the undo */ deleted: GalleryItem | null; undoDelete: () => void;
  /** a shared garden that is not saved on this device yet, and the way to keep it */ shared: boolean; keepShared: () => void;
  links: { page: string; svg: string; png: string } | null; copy: (s: string) => void;
  live: LiveState; setLive: (p: Partial<{ on: boolean; room: string; name: string; shareTyping: boolean }>) => void; canSave: boolean;
  mouse: MouseMode; setMouse: (m: MouseMode) => void; saver: boolean; setSaver: (v: boolean) => void;
}
/** a palette as a tiny plate: its ground, a bloom and a stem */
const plate = (p: Pick<Palette, 'bg' | 'flower' | 'stem'>): React.CSSProperties => ({ background: `radial-gradient(circle at 36% 58%, ${p.flower} 0 8px, transparent 8.5px), radial-gradient(circle at 60% 40%, ${p.stem} 0 5px, transparent 5.5px), ${p.bg}` });

/** Blooms as thumbnails drawn by the real bloom code. A saved hidden bloom joins its group so it still shows as selected. */
function BloomPicker({ s, onChange, active }: { s: Settings; onChange: (b: BloomId) => void; active: boolean }) {
  const C = useMemo(() => resolvePalette(s), [s]), real = s.finish === 'real', [, setDrawn] = useState(0);
  const list = useMemo(() => {
    const out: [BloomId, string][] = [];
    for (const g of BLOOM_GROUPS) { const shown = PICKER_BLOOM_GROUPS.find(x => x.id === g.id)?.items ?? {}; for (const [k, l] of Object.entries(g.items) as [BloomId, string][]) if (k in shown || k === s.bloom) out.push([k, l]); }
    return out;
  }, [s.bloom]);
  // thumbnails draw after the panel has painted, in idle slices (a few per slice), and show together once all are ready
  useEffect(() => {
    if (!active || list.every(([k]) => bloomThumbCached(k, C, real))) return; let i = 0;
    return runIdle(budget => { const t0 = performance.now(); while (i < list.length) { const [k] = list[i++]; bloomThumb(clientFonts, k, C, MIXES.has(k), real); if (performance.now() - t0 >= budget) break; } return i >= list.length; }, () => setDrawn(n => n + 1), { maxSlice: 10 });
  }, [active, list, C, real]);
  const show = list.every(([k]) => bloomThumbCached(k, C, real));
  const cur = list.findIndex(([k]) => k === s.bloom);
  return (
    <div className="bgrid" role="radiogroup" aria-label="Blooms" onKeyDown={onRadioKeys}>
      {list.map(([k, l], i) => <button key={k} type="button" role="radio" aria-checked={s.bloom === k} tabIndex={rovingTab(i, cur)} className={'bcard' + (s.bloom === k ? ' on' : '')} onClick={() => onChange(k)} data-testid={`blooms-${k}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {show ? <img src={bloomThumbCached(k, C, real)} alt="" width={64} height={48} draggable={false} /> : <img alt="" width={64} height={48} src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" />}
        <span>{l}</span></button>)}
    </div>
  );
}

/** memoised: Studio re-renders on every garden keystroke, the drawer only when its own props change */
export const Drawer = memo(function Drawer(p: DrawerProps) {
  const { s, set } = p; const [paper, setPaper] = useState<PaperId>('a4'), [room, setRoom] = useState(p.live.room), [name, setName] = useState(p.live.name);
  useEffect(() => { setRoom(p.live.room); setName(p.live.name); }, [p.live.room, p.live.name]); // the stored values arrive after the first render
  const bodyRef = useRef<HTMLDivElement>(null), el = useRef<HTMLElement>(null), drag = useRef<{ y: number; id: number } | null>(null);
  const rnd = resolvePalette({ ...s, palette: RANDOM_PALETTE });
  // bottom-sheet drag: pull the handle down to dismiss
  const down = (e: React.PointerEvent) => { drag.current = { y: e.clientY, id: e.pointerId }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); el.current?.classList.add('dragging'); };
  const move = (e: React.PointerEvent) => { const d = drag.current; if (!d || !el.current) return; el.current.style.setProperty('--dy', Math.max(0, e.clientY - d.y) + 'px'); };
  const up = (e: React.PointerEvent) => { const d = drag.current; if (!d || !el.current) return; drag.current = null; const dy = e.clientY - d.y; el.current.classList.remove('dragging'); el.current.style.removeProperty('--dy'); if (dy > 80) p.onClose(); };
  const pick = (patch: Partial<Settings>) => { set(patch); p.preview(); };
  // a modal sheet: focus moves in on open (to the selected tab), Tab stays inside, and on close a keyboard user lands back on the control that opened it
  const from = useRef<HTMLElement | null>(null), tabRef = useRef(p.tab); tabRef.current = p.tab;
  useEffect(() => {
    const box = el.current; if (!p.open || !box) return;
    const a = document.activeElement as HTMLElement | null; from.current = a && a !== document.body && !box.contains(a) ? a : null;
    const kb = !!from.current && (() => { try { return from.current!.matches(':focus-visible'); } catch { return false; } })();
    const id = requestAnimationFrame(() => { if (!box.contains(document.activeElement)) document.getElementById('tab-' + tabRef.current)?.focus({ preventScroll: true }); });
    return () => { cancelAnimationFrame(id); const f = from.current; from.current = null; if (kb && f?.isConnected && (!document.activeElement || document.activeElement === document.body || box.contains(document.activeElement))) f.focus({ preventScroll: true }); };
  }, [p.open]);
  // the panel can be switched from the toolbar while open: a focus ring left on the old tab moves to the new one
  useEffect(() => { bodyRef.current?.scrollTo({ top: 0 }); }, [p.tab]);
  useEffect(() => { const a = document.activeElement; if (p.open && a?.getAttribute('role') === 'tab' && el.current?.contains(a) && a.id !== 'tab-' + p.tab) document.getElementById('tab-' + p.tab)?.focus({ preventScroll: true }); }, [p.tab, p.open]);
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !el.current) return; const f = [...el.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(x => x.tabIndex >= 0 && x.getClientRects().length > 0 && !x.closest('[inert]')); if (!f.length) return;
    const first = f[0], last = f[f.length - 1], a = document.activeElement;
    if (e.shiftKey && (a === first || !el.current.contains(a))) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  };
  const mouseKeys = Object.keys(MOUSE_MODES) as MouseMode[];
  // the colour picker: curated swatches by ground; a saved palette that is not offered any more shows first, selected
  const hiddenPal = s.palette >= 0 && s.palette < PALETTES.length && !PICKER_PALETTES.dark.includes(s.palette as never) && !PICKER_PALETTES.light.includes(s.palette as never) ? s.palette : null;
  const palOrder = [...(hiddenPal !== null ? [hiddenPal] : []), ...PICKER_PALETTES.dark, ...PICKER_PALETTES.light, CUSTOM_PALETTE, RANDOM_PALETTE], palCur = palOrder.indexOf(s.palette);
  const swatch = (i: number) => <button key={i} type="button" role="radio" aria-checked={s.palette === i} tabIndex={rovingTab(palOrder.indexOf(i), palCur)} className={'pcard' + (s.palette === i ? ' on' : '')} onClick={() => set({ palette: i })} data-testid={`palette-${i}`}><i style={plate(PALETTES[i])} /><span>{PALETTES[i].n}</span></button>;
  const go = (t: Tab) => { p.setTab(t); bodyRef.current?.scrollTo({ top: 0 }); };
  return (
    <aside ref={el} className={'drawer' + (p.open ? ' open' : '')} role="dialog" aria-modal={p.open ? 'true' : undefined} aria-label="Settings" aria-hidden={!p.open} data-testid="drawer" data-notype inert={!p.open} onKeyDown={trap}>
      <div className="grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-hidden="true"><i /></div>
      <header>
        <div className="tabs" role="tablist" aria-label="Settings sections" onKeyDown={e => { const i = TABS.findIndex(t => t[0] === p.tab), n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1; if (n < 0) return; e.preventDefault(); const t = TABS[(n + TABS.length) % TABS.length][0]; go(t); requestAnimationFrame(() => document.getElementById('tab-' + t)?.focus()); }}>{TABS.map(([k, l]) => <button key={k} id={'tab-' + k} role="tab" aria-selected={p.tab === k} aria-controls="drawer-panel" tabIndex={p.tab === k ? 0 : -1} className={p.tab === k ? 'on' : ''} onClick={() => go(k)} data-testid={`tab-${k}`}>{l}</button>)}</div>
        <button className="x" onClick={p.onClose} aria-label="Close settings" data-testid="drawer-close"><Close /></button>
      </header>
      <div className="body" ref={bodyRef} id="drawer-panel" role="tabpanel" aria-labelledby={'tab-' + p.tab} tabIndex={-1}>
        {p.tab === 'themes' && <ThemePicker s={s} set={pick} active={p.open && p.tab === 'themes'} />}
        {p.tab === 'style' && <>
          <Group title="Blooms"><BloomPicker s={s} onChange={v => set({ bloom: v })} active={p.open} /></Group>
          <Chips label="Finish" value={s.finish} options={FINISHES} onChange={v => set({ finish: v })} />
          <Chips label="Growth" value={s.habit} options={HABITS} onChange={v => set({ habit: v })} />
          <Chips label="Font" value={s.font} options={PICKER_FONTS} all={FONT_IDS} onChange={v => set({ font: v })} />
          <Chips label="Lettering" value={s.typeStyle} options={PICKER_TYPES} all={TYPES} onChange={v => set({ typeStyle: v })} />
          <Chips label="Background" value={s.bg} options={PICKER_BACKGROUNDS} all={BACKGROUNDS} onChange={v => set({ bg: v })} />
          <Chips label="Weather" value={s.ambient} options={PICKER_AMBIENTS} all={AMBIENTS} onChange={v => set({ ambient: v })} />
          <Section id="advanced" title="Advanced" hint="Stems, leaves, motion, pointer">
            <Slider label="Bloom size" value={s.bloomSize} min={0.6} max={1.7} step={0.05} onChange={v => set({ bloomSize: v })} fmt={v => v.toFixed(2) + '×'} />
            <Chips label="Stems" value={s.stem} options={STEMS} onChange={v => set({ stem: v })} />
            <Chips label="Leaves" value={s.leaf} options={LEAVES} onChange={v => set({ leaf: v })} />
            <Slider label="Leaf size" value={s.leafSize} min={0.6} max={1.7} step={0.05} onChange={v => set({ leafSize: v })} fmt={v => v.toFixed(2) + '×'} />
            <Chips label="Visitors" value={s.critters} options={CRITTERS} onChange={v => set({ critters: v })} />
            <Slider label="Wind" value={s.wind} min={0} max={1} step={0.05} onChange={v => set({ wind: v })} fmt={v => v.toFixed(2)} />
            <Slider label="Growth speed" value={s.speed} min={0.4} max={2.5} step={0.1} onChange={v => set({ speed: v })} fmt={v => v.toFixed(1) + '×'} />
            <Slider label="Stem weight" value={s.weight} min={0.5} max={2.5} step={0.1} onChange={v => set({ weight: v })} fmt={v => v.toFixed(1) + '×'} />
            <Slider label="Density" value={s.density} min={0.5} max={1.6} step={0.1} onChange={v => set({ density: v })} fmt={v => v.toFixed(1) + '×'} />
            <Slider label="Recoil" value={s.recoil} min={0} max={80} step={2} onChange={v => set({ recoil: v })} fmt={v => String(v)} />
            <Toggle label="Hand-drawn boil" value={s.boil} onChange={v => set({ boil: v })} hint="A gentle line wobble" />
            <div className="field"><div className="lbl">Seed<b data-testid="seed-val">{s.seed}</b></div><Btn onClick={p.reseed} testid="reseed" wide>Regrow with a new seed</Btn></div>
            <div className="field"><div className="lbl" id="l-mouse">Pointer</div>
              <div className="chips" role="radiogroup" aria-labelledby="l-mouse" onKeyDown={onRadioKeys}>{mouseKeys.map((m, i) => <button key={m} type="button" role="radio" aria-checked={p.mouse === m} tabIndex={rovingTab(i, mouseKeys.indexOf(p.mouse))} className={'chip' + (p.mouse === m ? ' on' : '')} onClick={() => p.setMouse(m)} data-testid={`pointer-${m}`}>{MOUSE_MODES[m]}</button>)}</div>
              <p className="muted">{p.mouse === 'play' ? 'Click for a visitor, double-click to plant a flower.' : p.mouse === 'draw' ? 'Press and drag to paint a trail of flowers.' : 'The pointer is free: nothing spawns, nothing leans.'}</p></div>
            <Toggle label="Lean toward pointer" value={s.lean} onChange={v => set({ lean: v })} hint="Flowers turn to face the cursor" />
            <Toggle label="Show hints" value={s.hints} onChange={v => set({ hints: v })} />
            <Toggle label="Battery saver" value={p.saver} onChange={p.setSaver} hint="30 fps, slower when idle, plainer leaves. Exports are unchanged" />
          </Section>
        </>}
        {p.tab === 'palette' && <div role="radiogroup" aria-label="Palettes" onKeyDown={onRadioKeys}>
          {hiddenPal !== null && <Group title="Current"><div className="pgrid">{swatch(hiddenPal)}</div></Group>}
          <Group title="Dark ground" aside={<button type="button" className="shuffle" onClick={p.dice} data-testid="dice"><Dice />Surprise me</button>}><div className="pgrid">{PICKER_PALETTES.dark.map(swatch)}</div></Group>
          <Group title="Light ground"><div className="pgrid">{PICKER_PALETTES.light.map(swatch)}</div></Group>
          <Group title="Your own">
            <div className="pgrid">
              <button type="button" role="radio" aria-checked={s.palette === CUSTOM_PALETTE} tabIndex={rovingTab(palOrder.indexOf(CUSTOM_PALETTE), palCur)} className={'pcard' + (s.palette === CUSTOM_PALETTE ? ' on' : '')} onClick={() => set({ palette: CUSTOM_PALETTE })} data-testid="palette-custom"><i style={plate(s.custom)} /><span>Custom</span></button>
              <button type="button" role="radio" aria-checked={s.palette === RANDOM_PALETTE} tabIndex={rovingTab(palOrder.indexOf(RANDOM_PALETTE), palCur)} className={'pcard' + (s.palette === RANDOM_PALETTE ? ' on' : '')} onClick={() => set({ palette: RANDOM_PALETTE, randomSeed: Math.floor(Math.random() * 1e6) })} data-testid="palette-random"><i style={plate(rnd)} /><span>Random</span></button>
            </div>
            <div className="lbl" style={{ marginTop: 16 }}>Custom colours</div>
            <div className="colors">
              {(['bg', 'flower', 'stem', 'line', 'text'] as const).map(k => (
                <label key={k}><span>{({ bg: 'Ground', flower: 'Bloom', stem: 'Stem', line: 'Detail', text: 'Type' })[k]}</span>
                  <input type="color" value={s.custom[k]} onChange={e => set({ palette: CUSTOM_PALETTE, custom: { ...s.custom, [k]: e.target.value.toUpperCase() } })} aria-label={`Custom ${({ bg: 'ground', flower: 'bloom', stem: 'stem', line: 'detail', text: 'type' })[k]} colour`} data-testid={`color-${k}`} /></label>
              ))}
            </div>
          </Group>
        </div>}
        {p.tab === 'sound' && <>
          <Toggle label="Sound" value={s.sound} onChange={v => { set({ sound: v }); if (v) setTimeout(p.preview, 60); }} hint="Everything below plays only while this is on" />
          <div className={'soundset' + (s.sound ? '' : ' dim')}>
            <Toggle label="Typing notes" value={s.typing} onChange={v => { set({ typing: v, sound: v || s.sound }); if (v) setTimeout(p.preview, 60); }} hint="A soft note for every key" />
            <Toggle label="Music" value={s.music && s.score !== 'off'} onChange={v => set(v ? { music: true, score: s.score === 'off' ? 'meadow' : s.score, sound: true } : { music: false })} hint="A slow score under the typing" />
            <Chips label="Track" value={s.score} options={SCORES} onChange={v => set({ score: v, music: v !== 'off', sound: true })} />
            <Slider label="Volume" value={s.volume} min={0} max={1} step={0.05} onChange={v => set({ volume: v })} fmt={v => Math.round(v * 100) + '%'} />
            <Section id="soundmore" title="Instrument and ambience" hint="Scale, effects">
              <Chips label="Instrument" value={s.instrument} options={INSTRUMENTS} onChange={v => pick({ instrument: v, sound: true })} />
              <Chips label="Scale" value={s.scale} options={SCALES} onChange={v => pick({ scale: v, sound: true })} />
              <Chips label="Ambience" value={s.ambience} options={AMBIENCES} onChange={v => set({ ambience: v, sound: true })} />
              <Toggle label="Event sounds" value={s.sfx} onChange={v => set({ sfx: v })} hint="Wither, clear, plant, visitors" />
              <Btn onClick={p.preview} testid="sound-preview" wide>Play a phrase</Btn>
            </Section>
          </div>
        </>}
        {p.tab === 'save' && <>
          {p.shared && <div className="notice"><p>You opened someone&rsquo;s link. Your own garden is untouched, and changes here are not saved until you keep this one.</p><Btn onClick={p.keepShared} testid="keep-shared" kind="primary" wide>Keep this garden</Btn></div>}
          <Group title="Image">
            <div className="row"><Btn onClick={p.exportPng} testid="lib-png" disabled={!p.canSave} kind="primary">Save PNG</Btn><Btn onClick={p.exportSvg} testid="lib-svg" disabled={!p.canSave}>Save SVG</Btn></div>
            <Toggle label="Transparent background" value={s.transparent} onChange={v => set({ transparent: v })} hint="PNG and SVG without the ground colour" />
            {!p.canSave && <p className="muted">Type something first.</p>}
          </Group>
          <Group title="Print">
            <Chips label="Paper" value={paper} options={PAPER_OPTS} onChange={setPaper} />
            <Btn onClick={() => p.exportPrint(paper)} testid="lib-print" disabled={!p.canSave} wide>Save print file (300 dpi)</Btn>
            <div style={{ marginTop: 16 }}><LicenseBox what="prints" /></div>
          </Group>
          <Group title="Gallery" aside={<small>Kept in this browser</small>}>
            <Btn onClick={p.saveCurrent} disabled={!p.canSave} testid="gallery-save" wide>Save to gallery</Btn>
            {p.deleted && <div className="row" data-testid="gallery-deleted" style={{ marginTop: 10, alignItems: 'center' }}><span className="muted" style={{ flex: 1, margin: 0 }}>Deleted {p.deleted.text ? `“${p.deleted.text.slice(0, 24)}”` : 'a garden'}.</span><Btn onClick={p.undoDelete} testid="gallery-undo">Undo</Btn></div>}
            {!p.gallery.length && <p className="muted">Saved gardens appear here.</p>}
            <div className="ggrid" data-testid="gallery">
              {p.gallery.map(g => (
                <div key={g.id} className="gitem" data-testid="gallery-item">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <button onClick={() => p.openItem(g)} aria-label={`Open ${g.text}`}><img src={g.thumb} alt={g.text} /></button>
                  <div><span title={g.text}>{g.text || 'Empty'}</span><button onClick={() => p.copyItem(g)} aria-label={`Copy a link to ${g.text}`}>Copy link</button><button onClick={() => p.removeItem(g.id)} aria-label={`Delete ${g.text}`}>Delete</button></div>
                </div>
              ))}
            </div>
          </Group>
        </>}
        {p.tab === 'share' && <>
          <Group title="Link">
            {p.links ? <>
              <div className="field"><div className="copyrow"><input className="txt" readOnly value={p.links.page} onFocus={e => e.currentTarget.select()} aria-label="Page link" data-testid="share-page" /><Btn onClick={() => p.copy(p.links!.page)} testid="share-copy-page" kind="primary">Copy link</Btn></div>
                <p className="muted">Anyone with the link sees this exact garden grow.</p></div>
              <Section id="embed" title="Images and embed" hint="For sites and posts">
                {([['SVG image', 'svg', p.links.svg], ['PNG image, 1200 × 630', 'png', p.links.png], ['HTML embed', 'embed', `<img src="${p.links.svg}" alt="Grapotapy" width="600">`]] as const).map(([l, k, v]) => (
                  <div className="field" key={k}><div className="lbl">{l}</div><div className="copyrow"><input className="txt" readOnly value={v} onFocus={e => e.currentTarget.select()} aria-label={l} data-testid={`share-${k}`} /><Btn onClick={() => p.copy(v)} testid={`share-copy-${k}`}>Copy</Btn></div></div>
                ))}
                <p className="muted">The server draws these from the text and style, so they always match.</p>
              </Section>
            </> : <p className="muted">Type something to get a link.</p>}
          </Group>
          <Group title="Garden together">
            <Toggle label="Live gardeners" value={p.live.on} onChange={v => p.setLive({ on: v })} hint={p.live.on ? (p.live.connected ? 'Connected' : 'Relay offline: only tabs in this browser') : 'Off'} />
            <label className="field"><span className="lbl">Your name</span><input className="txt" value={name} maxLength={20} autoComplete="off" spellCheck={false} onChange={e => setName(e.target.value)} onBlur={() => { if (name.trim() && name.trim() !== p.live.name) p.setLive({ name }); }} data-testid="live-name" /></label>
            <label className="field"><span className="lbl">Room</span><input className="txt" value={room} maxLength={24} autoComplete="off" spellCheck={false} onChange={e => setRoom(e.target.value.replace(/[^\w.\- ]/g, ''))} onBlur={() => { if (room.trim() && room.trim() !== p.live.room) p.setLive({ room }); }} onKeyDown={e => { if (e.key === 'Enter') p.setLive({ room }); }} data-testid="live-room" /></label>
            <Toggle label="Share typing" value={p.live.shareTyping} onChange={v => p.setLive({ shareTyping: v })} hint="Everyone in the room sees your letters, and you see theirs" />
            <div className="lbl" style={{ marginTop: 12 }}>In the room<b>{p.live.peers.length + 1}</b></div>
            <ul className="peers" data-testid="peers"><li><i style={{ background: 'var(--pollen)' }} />{p.live.name} (you)</li>{p.live.peers.map(x => <li key={x.id} data-testid="peer"><i style={{ background: x.c }} />{x.n}</li>)}</ul>
            <p className="muted">Cursors and planted roses are always shared with the room.</p>
          </Group>
        </>}
      </div>
    </aside>
  );
});
