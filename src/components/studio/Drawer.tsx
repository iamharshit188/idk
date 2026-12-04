'use client';
import { useRef, useState } from 'react';
import { AMBIENTS, AMBIENCES, BACKGROUNDS, BLOOM_GROUPS, CRITTERS, FINISHES, FONT_IDS, INSTRUMENTS, LEAVES, SCALES, SCORES, STEMS, TYPES, type Settings } from '@/engine/config/settings';
import { CUSTOM_PALETTE, PALETTES, RANDOM_PALETTE } from '@/engine/config/palettes';
import { resolvePalette } from '@/engine/config/theme';
import type { GalleryItem } from '@/lib/platform/storage';
import { Btn, ChipGroups, Chips, Slider, Toggle } from '@/components/ui/controls';
import { ThemePicker } from '@/components/studio/ThemePicker';
import { Close, GitHub, Spark } from '@/components/ui/icons';

export type Tab = 'themes' | 'style' | 'palette' | 'motion' | 'sound' | 'library' | 'live';
const TABS: [Tab, string][] = [['themes', 'Themes'], ['style', 'Style'], ['palette', 'Colour'], ['motion', 'Motion'], ['sound', 'Sound'], ['library', 'Library'], ['live', 'Live']];
export interface LiveState { on: boolean; connected: boolean; peers: { id: string; n: string; c: string }[]; room: string; name: string; shareTyping: boolean }
export interface DrawerProps {
  open: boolean; tab: Tab; setTab: (t: Tab) => void; onClose: () => void;
  s: Settings; set: (p: Partial<Settings>) => void; reseed: () => void; preview: () => void; exportSvg: () => void; exportPng: () => void;
  gallery: GalleryItem[]; saveCurrent: () => void; openItem: (g: GalleryItem) => void; removeItem: (id: string) => void; copyItem: (g: GalleryItem) => void;
  links: { page: string; svg: string; png: string } | null; copy: (s: string) => void;
  live: LiveState; setLive: (p: Partial<{ on: boolean; room: string; name: string; shareTyping: boolean }>) => void; canSave: boolean;
}
const sw = (i: number, s: Settings) => { const p = i === CUSTOM_PALETTE ? { ...s.custom } : PALETTES[i]; return { background: `linear-gradient(135deg, ${p.bg} 0 45%, ${p.flower} 45% 70%, ${p.stem} 70%)` }; };

export function Drawer(p: DrawerProps) {
  const { s, set } = p; const [room, setRoom] = useState(p.live.room), [name, setName] = useState(p.live.name);
  const bodyRef = useRef<HTMLDivElement>(null), el = useRef<HTMLElement>(null), drag = useRef<{ y: number; id: number } | null>(null);
  const rnd = resolvePalette({ ...s, palette: RANDOM_PALETTE });
  // bottom-sheet drag: pull the handle down to dismiss
  const down = (e: React.PointerEvent) => { drag.current = { y: e.clientY, id: e.pointerId }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); el.current?.classList.add('dragging'); };
  const move = (e: React.PointerEvent) => { const d = drag.current; if (!d || !el.current) return; el.current.style.setProperty('--dy', Math.max(0, e.clientY - d.y) + 'px'); };
  const up = (e: React.PointerEvent) => { const d = drag.current; if (!d || !el.current) return; drag.current = null; const dy = e.clientY - d.y; el.current.classList.remove('dragging'); el.current.style.removeProperty('--dy'); if (dy > 80) p.onClose(); };
  const pick = (patch: Partial<Settings>) => { set(patch); p.preview(); };
  return (
    <aside ref={el} className={'drawer' + (p.open ? ' open' : '')} role="dialog" aria-label="Settings" aria-hidden={!p.open} data-testid="drawer" data-notype inert={!p.open}>
      <div className="grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-hidden="true"><i /></div>
      <header>
        <div className="tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={p.tab === k} className={p.tab === k ? 'on' : ''} onClick={() => { p.setTab(k); bodyRef.current?.scrollTo({ top: 0 }); }} data-testid={`tab-${k}`}>{l}</button>)}</div>
        <button className="x" onClick={p.onClose} aria-label="Close settings" data-testid="drawer-close"><Close /></button>
      </header>
      <div className="body" ref={bodyRef}>
        {p.tab === 'themes' && <ThemePicker s={s} set={pick} active={p.open && p.tab === 'themes'} />}
        {p.tab === 'style' && <>
          <ChipGroups label="Blooms" value={s.bloom} groups={BLOOM_GROUPS} onChange={v => set({ bloom: v })} />
          <Slider label="Bloom size" value={s.bloomSize} min={0.6} max={1.7} step={0.05} onChange={v => set({ bloomSize: v })} fmt={v => v.toFixed(2) + 'x'} />
          <Chips label="Stems" value={s.stem} options={STEMS} onChange={v => set({ stem: v })} />
          <Chips label="Leaves" value={s.leaf} options={LEAVES} onChange={v => set({ leaf: v })} />
          <Slider label="Leaf size" value={s.leafSize} min={0.6} max={1.7} step={0.05} onChange={v => set({ leafSize: v })} fmt={v => v.toFixed(2) + 'x'} />
          <Chips label="Font" value={s.font} options={FONT_IDS} onChange={v => set({ font: v })} />
          <Chips label="Lettering" value={s.typeStyle} options={TYPES} onChange={v => set({ typeStyle: v })} />
          <Chips label="Background" value={s.bg} options={BACKGROUNDS} onChange={v => set({ bg: v })} />
          <Chips label="Finish" value={s.finish} options={FINISHES} onChange={v => set({ finish: v })} />
          <Chips label="Weather" value={s.ambient} options={AMBIENTS} onChange={v => set({ ambient: v })} />
          <Chips label="Visitors" value={s.critters} options={CRITTERS} onChange={v => set({ critters: v })} />
        </>}
        {p.tab === 'palette' && <>
          <div className="pgrid" role="radiogroup" aria-label="Palettes">
            {PALETTES.map((pl, i) => <button key={pl.n + i} role="radio" aria-checked={s.palette === i} className={'pcard' + (s.palette === i ? ' on' : '')} onClick={() => set({ palette: i })} data-testid={`palette-${i}`}><i style={sw(i, s)} /><span>{pl.n}</span></button>)}
            <button role="radio" aria-checked={s.palette === CUSTOM_PALETTE} className={'pcard' + (s.palette === CUSTOM_PALETTE ? ' on' : '')} onClick={() => set({ palette: CUSTOM_PALETTE })} data-testid="palette-custom"><i style={sw(CUSTOM_PALETTE, s)} /><span>Custom</span></button>
            <button role="radio" aria-checked={s.palette === RANDOM_PALETTE} className={'pcard' + (s.palette === RANDOM_PALETTE ? ' on' : '')} onClick={() => set({ palette: RANDOM_PALETTE, randomSeed: Math.floor(Math.random() * 1e6) })} data-testid="palette-random"><i style={{ background: `linear-gradient(135deg, ${rnd.bg} 0 45%, ${rnd.flower} 45% 70%, ${rnd.stem} 70%)` }} /><span>Random</span></button>
          </div>
          <div className="lbl" style={{ marginTop: 16 }}>Custom colours</div>
          <div className="colors">
            {(['bg', 'flower', 'stem', 'line', 'text'] as const).map(k => (
              <label key={k}><span>{({ bg: 'Ground', flower: 'Bloom', stem: 'Stem', line: 'Detail', text: 'Type' })[k]}</span>
                <input type="color" value={s.custom[k]} onChange={e => set({ palette: CUSTOM_PALETTE, custom: { ...s.custom, [k]: e.target.value.toUpperCase() } })} aria-label={`Custom ${k} colour`} data-testid={`color-${k}`} /></label>
            ))}
          </div>
        </>}
        {p.tab === 'motion' && <>
          <Slider label="Wind" value={s.wind} min={0} max={1} step={0.05} onChange={v => set({ wind: v })} fmt={v => v.toFixed(2)} />
          <Slider label="Growth speed" value={s.speed} min={0.4} max={2.5} step={0.1} onChange={v => set({ speed: v })} fmt={v => v.toFixed(1) + 'x'} />
          <Slider label="Stem weight" value={s.weight} min={0.5} max={2.5} step={0.1} onChange={v => set({ weight: v })} fmt={v => v.toFixed(1) + 'x'} />
          <Slider label="Density" value={s.density} min={0.5} max={1.6} step={0.1} onChange={v => set({ density: v })} fmt={v => v.toFixed(1) + 'x'} />
          <Slider label="Recoil" value={s.recoil} min={0} max={80} step={2} onChange={v => set({ recoil: v })} fmt={v => String(v)} />
          <Toggle label="Hand-drawn boil" value={s.boil} onChange={v => set({ boil: v })} />
          <Toggle label="Lean toward pointer" value={s.lean} onChange={v => set({ lean: v })} />
          <Toggle label="Show hints" value={s.hints} onChange={v => set({ hints: v })} />
          <Toggle label="Transparent export" value={s.transparent} onChange={v => set({ transparent: v })} hint="PNG and SVG without background" />
          <div className="field"><div className="lbl">Seed<b data-testid="seed-val">{s.seed}</b></div><Btn onClick={p.reseed} testid="reseed" wide>Regrow with a new seed</Btn></div>
        </>}
        {p.tab === 'sound' && <>
          <Toggle label="Sound" value={s.sound} onChange={v => { set({ sound: v }); if (v) setTimeout(p.preview, 60); }} hint="every letter plays a note" />
          <div className={'soundset' + (s.sound ? '' : ' dim')}>
            <Slider label="Volume" value={s.volume} min={0} max={1} step={0.05} onChange={v => set({ volume: v })} fmt={v => Math.round(v * 100) + '%'} />
            <Chips label="Music" value={s.score} options={SCORES} onChange={v => set({ score: v, sound: true })} />
            <Chips label="Instrument" value={s.instrument} options={INSTRUMENTS} onChange={v => pick({ instrument: v, sound: true })} />
            <Chips label="Scale" value={s.scale} options={SCALES} onChange={v => pick({ scale: v, sound: true })} />
            <Chips label="Ambience" value={s.ambience} options={AMBIENCES} onChange={v => set({ ambience: v, sound: true })} />
            <Toggle label="Event sounds" value={s.sfx} onChange={v => set({ sfx: v })} hint="wither, clear, plant, visitors, space chime" />
            <Btn onClick={p.preview} testid="sound-preview" wide>Play a phrase</Btn>
          </div>
        </>}
        {p.tab === 'library' && <>
          <div className="lbl">Export</div>
          <div className="row"><Btn onClick={p.exportPng} testid="lib-png" disabled={!p.canSave}>PNG</Btn><Btn onClick={p.exportSvg} testid="lib-svg" disabled={!p.canSave}>SVG</Btn></div>
          <div className="lbl" style={{ marginTop: 14 }}>Share</div>
          {p.links ? <>
            {([['Page link', 'page', p.links.page], ['SVG image', 'svg', p.links.svg], ['PNG image (1200x630)', 'png', p.links.png], ['HTML embed', 'embed', `<img src="${p.links.svg}" alt="Grapotapy" width="600">`]] as const).map(([l, k, v]) => (
              <div className="field" key={k}><div className="lbl">{l}</div><div className="copyrow"><input className="txt" readOnly value={v} onFocus={e => e.currentTarget.select()} aria-label={l} data-testid={`share-${k}`} /><Btn onClick={() => p.copy(v)} testid={`share-copy-${k}`}>Copy</Btn></div></div>
            ))}
            <p className="muted">Images are rendered by the server from the exact text and style, so they never go stale.</p>
          </> : <p className="muted">Type something to get share links.</p>}
          <div className="lbl" style={{ marginTop: 14 }}>Gallery</div>
          <Btn onClick={p.saveCurrent} disabled={!p.canSave} testid="gallery-save" wide>Save this garden</Btn>
          {!p.gallery.length && <p className="muted">Saved gardens appear here. They live in this browser only.</p>}
          <div className="ggrid" data-testid="gallery">
            {p.gallery.map(g => (
              <div key={g.id} className="gitem" data-testid="gallery-item">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <button onClick={() => p.openItem(g)} aria-label={`Open ${g.text}`}><img src={g.thumb} alt={g.text} /></button>
                <div><span title={g.text}>{g.text || '(empty)'}</span><button onClick={() => p.copyItem(g)} aria-label="Copy link">link</button><button onClick={() => p.removeItem(g.id)} aria-label={`Delete ${g.text}`}>delete</button></div>
              </div>
            ))}
          </div>
        </>}
        {p.tab === 'live' && <>
          <Toggle label="Live gardeners" value={p.live.on} onChange={v => p.setLive({ on: v })} hint={p.live.on ? (p.live.connected ? 'connected to relay' : 'relay offline, same-browser tabs only') : 'off'} />
          <label className="field"><span className="lbl">Your name</span><input className="txt" value={name} maxLength={20} onChange={e => setName(e.target.value)} onBlur={() => p.setLive({ name })} data-testid="live-name" /></label>
          <label className="field"><span className="lbl">Room</span><input className="txt" value={room} maxLength={24} onChange={e => setRoom(e.target.value.replace(/[^\w.\- ]/g, ''))} onBlur={() => p.setLive({ room })} onKeyDown={e => { if (e.key === 'Enter') p.setLive({ room }); }} data-testid="live-room" /></label>
          <Toggle label="Share typing" value={p.live.shareTyping} onChange={v => p.setLive({ shareTyping: v })} hint="everyone in the room sees your letters, and you see theirs" />
          <div className="lbl" style={{ marginTop: 12 }}>In the room ({p.live.peers.length + 1})</div>
          <ul className="peers" data-testid="peers"><li><i style={{ background: 'var(--accent)' }} />{p.live.name} (you)</li>{p.live.peers.map(x => <li key={x.id} data-testid="peer"><i style={{ background: x.c }} />{x.n}</li>)}</ul>
          <p className="muted">Cursors and planted roses (double-tap) are always shared with the room.</p>
          <div className="lbl" style={{ marginTop: 16 }}>Keys</div>
          <table className="keys" data-testid="keys"><tbody>
            {[['letters', 'grow a plant from each letter'], ['space', 'cut the stems, new word'], ['backspace', 'wither the last letter'], ['enter', 'clear (Ctrl+Z restores)'], ['tap', 'butterfly or bee drops by'], ['double-tap', 'plant a rose for everyone'], ['Ctrl+S', 'save PNG'], ['Ctrl+Shift+S', 'save SVG'], ['F2', 'settings'], ['Esc', 'close panel, leave zen']].map(([k, v]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{v}</td></tr>)}
          </tbody></table>
        </>}
      </div>
      <footer className="about" data-testid="about">
        <span className="by"><b>Harshit Tiwari</b><i aria-hidden="true">×</i><span className="claude"><Spark size={15} />Claude</span></span>
        <a href="https://github.com/iamharshit188" target="_blank" rel="noopener noreferrer" data-testid="about-github"><GitHub />iamharshit188</a>
      </footer>
    </aside>
  );
}
