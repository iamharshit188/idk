'use client';
import { useEffect, useMemo, useState } from 'react';
import { renderGardenSvg } from '@/engine/garden/svg';
import { DEFAULTS, sanitize, type Settings } from '@/engine/config/settings';
import { THEMES, THEME_GROUPS, themeById, themePatch, type Theme } from '@/engine/config/themes';
import { PALETTES } from '@/engine/config/palettes';
import { clientFonts, loadFont } from '@/lib/platform/fonts-client';
import { FONT_FILES } from '@/engine/core/fonts';
import type { FontId } from '@/engine/config/settings';
import { Check, Dice } from '@/components/ui/icons';

const cache = new Map<string, string>();
const thumbFor = (t: Theme) => {
  let u = cache.get(t.id);
  if (!u) { const svg = renderGardenSvg(clientFonts, 'Aa', sanitize({ ...DEFAULTS, ...themePatch(t), seed: 11 }), { width: 360, height: 230 }); u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); cache.set(t.id, u); }
  return u;
};

export function ThemePicker({ s, set, active }: { s: Settings; set: (p: Partial<Settings>) => void; active: boolean }) {
  const cur = themeById(s.theme), [group, setGroup] = useState<string>(cur?.group || 'flowers'), [tick, setTick] = useState(0), [ready, setReady] = useState(false);
  useEffect(() => { if (!active) return; let off = false; Promise.all((Object.keys(FONT_FILES) as FontId[]).map(f => loadFont(clientFonts, f))).then(() => { if (!off) setReady(true); }); return () => { off = true; }; }, [active]);
  const list = useMemo(() => THEMES.filter(t => t.group === group), [group]);
  useEffect(() => { if (!ready || !active) return; let i = 0, off = false; const step = () => { if (off) return; const t = list[i++]; if (!t) return; thumbFor(t); setTick(x => x + 1); setTimeout(step, 0); }; step(); return () => { off = true; }; }, [ready, active, list]);
  void tick;
  return (
    <div className="themes">
      <div className="trow">
        <div className="gtabs" role="tablist" aria-label="Theme categories">
          {THEME_GROUPS.map(g => <button key={g.id} role="tab" aria-selected={group === g.id} className={group === g.id ? 'on' : ''} onClick={() => setGroup(g.id)} data-testid={`tgroup-${g.id}`}>{g.label}</button>)}
        </div>
        <button className="shuffle" onClick={() => { const t = THEMES[Math.floor(Math.random() * THEMES.length)]; setGroup(t.group); set(themePatch(t)); }} aria-label="Random theme" data-testid="theme-shuffle"><Dice /></button>
      </div>
      <div className="tgrid" data-testid="theme-grid">
        {list.map(t => {
          const on = s.theme === t.id, pal = PALETTES.find(p => p.n === t.palette)!;
          return (
            <button key={t.id} className={'tcard' + (on ? ' on' : '')} onClick={() => set(themePatch(t))} aria-pressed={on} data-testid={`theme-${t.id}`} style={{ '--tbg': pal.bg } as React.CSSProperties}>
              <span className="timg">{cache.has(t.id) ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={cache.get(t.id)} alt="" draggable={false} /> : <i className="sk" />}{on && <b className="tick"><Check /></b>}</span>
              <span className="tname">{t.label}</span><span className="tdesc">{t.desc}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
