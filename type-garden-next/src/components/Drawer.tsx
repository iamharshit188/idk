'use client';
import { useState } from 'react';
import { AMBIENTS, BACKGROUNDS, BLOOMS, CRITTERS, FONT_IDS, LEAVES, STEMS, TYPES, type Settings } from '@/engine/settings';
import { CUSTOM_PALETTE, PALETTES } from '@/engine/palettes';
import { resolvePalette } from '@/engine/theme';
import type { GalleryItem } from '@/lib/storage';
import { Btn, Chips, Slider, Toggle } from './ui';

export type Tab = 'style' | 'motion' | 'palette' | 'gallery' | 'share' | 'live' | 'keys';
const TABS: [Tab, string][] = [['style', 'Style'], ['motion', 'Motion'], ['palette', 'Palette'], ['gallery', 'Gallery'], ['share', 'Share'], ['live', 'Live'], ['keys', 'Keys']];
export interface LiveState { on: boolean; connected: boolean; peers: { id: string; n: string; c: string }[]; room: string; name: string; shareTyping: boolean }
export interface DrawerProps {
  open: boolean; tab: Tab; setTab: (t: Tab) => void; onClose: () => void;
  s: Settings; set: (p: Partial<Settings>) => void; reseed: () => void;
  gallery: GalleryItem[]; saveCurrent: () => void; openItem: (g: GalleryItem) => void; removeItem: (id: string) => void; copyItem: (g: GalleryItem) => void;
  links: { page: string; svg: string; png: string } | null; copy: (s: string) => void;
  live: LiveState; setLive: (p: Partial<{ on: boolean; room: string; name: string; shareTyping: boolean }>) => void; canSave: boolean;
}
const sw = (i: number, s: Settings) => { const p = i === CUSTOM_PALETTE ? { ...s.custom } : PALETTES[i]; return { background: `linear-gradient(135deg, ${p.bg} 0 45%, ${p.flower} 45% 70%, ${p.stem} 70%)` }; };

export function Drawer(p: DrawerProps) {
  const { s, set } = p; const [room, setRoom] = useState(p.live.room), [name, setName] = useState(p.live.name);
  return (
    <aside className={'drawer' + (p.open ? ' open' : '')} role="dialog" aria-label="Settings" aria-hidden={!p.open} data-testid="drawer" data-notype inert={!p.open}>
      <header>
        <div className="tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={p.tab === k} className={p.tab === k ? 'on' : ''} onClick={() => p.setTab(k)} data-testid={`tab-${k}`}>{l}</button>)}</div>
        <button className="x" onClick={p.onClose} aria-label="Close settings" data-testid="drawer-close">×</button>
      </header>
      <div className="body">
        {p.tab === 'style' && <>
          <Chips label="Blooms" value={s.bloom} options={BLOOMS} onChange={v => set({ bloom: v })} />
          <Chips label="Stems" value={s.stem} options={STEMS} onChange={v => set({ stem: v })} />
          <Chips label="Leaves" value={s.leaf} options={LEAVES} onChange={v => set({ leaf: v })} />
          <Chips label="Font" value={s.font} options={FONT_IDS} onChange={v => set({ font: v })} />
          <Chips label="Lettering" value={s.typeStyle} options={TYPES} onChange={v => set({ typeStyle: v })} />
          <Chips label="Background" value={s.bg} options={BACKGROUNDS} onChange={v => set({ bg: v })} />
          <Chips label="Weather" value={s.ambient} options={AMBIENTS} onChange={v => set({ ambient: v })} />
          <Chips label="Visitors" value={s.critters} options={CRITTERS} onChange={v => set({ critters: v })} />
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
          <Toggle label="Sound" value={s.sound} onChange={v => set({ sound: v })} hint="pentatonic note per key" />
          <Toggle label="Transparent export" value={s.transparent} onChange={v => set({ transparent: v })} hint="PNG and SVG without background" />
          <div className="field"><div className="lbl">Seed<b data-testid="seed-val">{s.seed}</b></div><Btn onClick={p.reseed} testid="reseed" wide>Regrow with a new seed</Btn></div>
        </>}
        {p.tab === 'palette' && <>
          <div className="pgrid" role="radiogroup" aria-label="Palettes">
            {PALETTES.map((pl, i) => <button key={pl.n + i} role="radio" aria-checked={s.palette === i} className={'pcard' + (s.palette === i ? ' on' : '')} onClick={() => set({ palette: i })} data-testid={`palette-${i}`}><i style={sw(i, s)} /><span>{pl.n}</span></button>)}
            <button role="radio" aria-checked={s.palette === CUSTOM_PALETTE} className={'pcard' + (s.palette === CUSTOM_PALETTE ? ' on' : '')} onClick={() => set({ palette: CUSTOM_PALETTE })} data-testid="palette-custom"><i style={sw(CUSTOM_PALETTE, s)} /><span>Custom</span></button>
            <button role="radio" aria-checked={s.palette === CUSTOM_PALETTE + 1} className={'pcard' + (s.palette === CUSTOM_PALETTE + 1 ? ' on' : '')} onClick={() => set({ palette: CUSTOM_PALETTE + 1, randomSeed: Math.floor(Math.random() * 1e6) })} data-testid="palette-random"><i style={{ background: `linear-gradient(135deg, ${resolvePalette({ ...s, palette: CUSTOM_PALETTE + 1 }).bg} 0 45%, ${resolvePalette({ ...s, palette: CUSTOM_PALETTE + 1 }).flower} 45%)` }} /><span>Random</span></button>
          </div>
          <div className="lbl" style={{ marginTop: 14 }}>Custom colours</div>
          <div className="colors">
            {(['bg', 'flower', 'stem', 'line', 'text'] as const).map(k => (
              <label key={k}><span>{({ bg: 'Ground', flower: 'Bloom', stem: 'Stem', line: 'Detail', text: 'Type' })[k]}</span>
                <input type="color" value={s.custom[k]} onChange={e => set({ palette: CUSTOM_PALETTE, custom: { ...s.custom, [k]: e.target.value.toUpperCase() } })} aria-label={`Custom ${k} colour`} data-testid={`color-${k}`} /></label>
            ))}
          </div>
        </>}
        {p.tab === 'gallery' && <>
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
        {p.tab === 'share' && (p.links ? <>
          {([['Page link', 'page', p.links.page], ['SVG image', 'svg', p.links.svg], ['PNG image (1200x630)', 'png', p.links.png], ['HTML embed', 'embed', `<img src="${p.links.svg}" alt="Type Garden" width="600">`]] as const).map(([l, k, v]) => (
            <div className="field" key={k}><div className="lbl">{l}</div><div className="copyrow"><input className="txt" readOnly value={v} onFocus={e => e.currentTarget.select()} aria-label={l} data-testid={`share-${k}`} /><Btn onClick={() => p.copy(v)} testid={`share-copy-${k}`}>Copy</Btn></div></div>
          ))}
          <p className="muted">Images are rendered by the server from the exact text and style, so they never go stale and need no account.</p>
        </> : <p className="muted">Type something to get share links.</p>)}
        {p.tab === 'live' && <>
          <Toggle label="Live gardeners" value={p.live.on} onChange={v => p.setLive({ on: v })} hint={p.live.on ? (p.live.connected ? 'connected to relay' : 'relay offline, same-browser tabs only') : 'off'} />
          <label className="field"><span className="lbl">Your name</span><input className="txt" value={name} maxLength={20} onChange={e => setName(e.target.value)} onBlur={() => p.setLive({ name })} data-testid="live-name" /></label>
          <label className="field"><span className="lbl">Room</span><input className="txt" value={room} maxLength={24} onChange={e => setRoom(e.target.value.replace(/[^\w.\- ]/g, ''))} onBlur={() => p.setLive({ room })} onKeyDown={e => { if (e.key === 'Enter') p.setLive({ room }); }} data-testid="live-room" /></label>
          <Toggle label="Share typing" value={p.live.shareTyping} onChange={v => p.setLive({ shareTyping: v })} hint="everyone in the room sees your letters, and you see theirs" />
          <div className="lbl" style={{ marginTop: 12 }}>In the room ({p.live.peers.length + 1})</div>
          <ul className="peers" data-testid="peers"><li><i style={{ background: 'var(--accent)' }} />{p.live.name} (you)</li>{p.live.peers.map(x => <li key={x.id} data-testid="peer"><i style={{ background: x.c }} />{x.n}</li>)}</ul>
          <p className="muted">Cursors and planted roses (double-click) are always shared with the room.</p>
        </>}
        {p.tab === 'keys' && <table className="keys"><tbody>
          {[['letters', 'grow a plant from each letter'], ['space', 'cut the stems, new word'], ['backspace', 'wither the last letter'], ['enter', 'clear (Ctrl+Z restores)'], ['click', 'butterfly or bee drops by'], ['double-click', 'plant a rose for everyone'], ['Ctrl+S', 'save PNG'], ['Ctrl+Shift+S', 'save SVG'], ['F2', 'settings'], ['Esc', 'close panel, leave zen']].map(([k, v]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{v}</td></tr>)}
        </tbody></table>}
      </div>
    </aside>
  );
}
