'use client';
import { useEffect, useMemo, useState } from 'react';
import { renderGardenSvg } from '@/engine/garden/svg';
import { DEFAULTS, HABITS, sanitize, type HabitId, type Settings } from '@/engine/config/settings';
import { PICKER_THEMES, THEME_GROUPS, themeById, themePatch, type Theme } from '@/engine/config/themes';
import { PALETTES } from '@/engine/config/palettes';
import { clientFonts, loadFont } from '@/lib/platform/fonts-client';
import { Check, Dice } from '@/components/ui/icons';
import { idle } from '@/lib/platform/idle';

const cache = new Map<string, string>();
const thumbFor = (t: Theme) => {
  let u = cache.get(t.id);
  if (!u) { const svg = renderGardenSvg(clientFonts, 'Aa', sanitize({ ...DEFAULTS, ...themePatch(t), seed: 11 }), { width: 360, height: 230 }); u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); cache.set(t.id, u); }
  return u;
};

export function ThemePicker({ s, set, active }: { s: Settings; set: (p: Partial<Settings>) => void; active: boolean }) {
  const cur = themeById(s.theme), [group, setGroup] = useState<string>(cur && THEME_GROUPS.some(g => g.id === cur.group) ? cur.group : THEME_GROUPS[0].id), [tick, setTick] = useState(0);
  const list = useMemo(() => PICKER_THEMES.filter(t => t.group === group), [group]);
  /** a saved look that is no longer offered still shows, selected, so it can be seen and changed */
  const hiddenCur = cur && cur.hidden ? cur : null;
  const draw = useMemo(() => (hiddenCur ? [hiddenCur, ...list] : list), [hiddenCur, list]);
  // thumbnails for the open group only: each idle slot either fetches one missing font (only fonts these themes use) or draws one thumbnail
  useEffect(() => {
    if (!active) return; let off = false;
    (async () => {
      for (const t of draw) {
        if (cache.has(t.id)) continue;
        if (!clientFonts.has(t.font)) { await idle(); if (off) return; await loadFont(clientFonts, t.font); if (off) return; }
        await idle(); if (off) return; thumbFor(t); setTick(x => x + 1);
      }
    })();
    return () => { off = true; };
  }, [active, draw]);
  void tick;
  const card = (t: Theme) => {
    const on = s.theme === t.id, pal = PALETTES.find(p => p.n === t.palette) ?? PALETTES[0];
    return (
      <button key={t.id} className={'tcard' + (on ? ' on' : '')} onClick={() => set(themePatch(t))} aria-pressed={on} data-testid={`theme-${t.id}`} style={{ '--tbg': pal.bg } as React.CSSProperties}>
        <span className="timg">{cache.has(t.id) ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={cache.get(t.id)} alt="" draggable={false} /> : <i className="sk" />}{on && <b className="tick"><Check /></b>}</span>
        <span className="tname">{t.label}</span><span className="tdesc">{t.desc}</span>
      </button>
    );
  };
  return (
    <div className="themes">
      <div className="trow">
        <div className="gtabs" role="tablist" aria-label="Theme categories">
          {THEME_GROUPS.map(g => <button key={g.id} role="tab" aria-selected={group === g.id} className={group === g.id ? 'on' : ''} onClick={() => setGroup(g.id)} data-testid={`tgroup-${g.id}`}>{g.label}</button>)}
        </div>
        <button className="shuffle" onClick={() => { const t = PICKER_THEMES[Math.floor(Math.random() * PICKER_THEMES.length)]; setGroup(t.group); set(themePatch(t)); }} aria-label="Surprise me with a theme" title="Surprise me" data-testid="theme-shuffle"><Dice /></button>

      </div>
      {cur && <button type="button" className="shuffle vary" data-testid="theme-vary" onClick={() => {
        // same look, other plants: a new seed and, for the lifelike themes, another way of growing
        const hs = (Object.keys(HABITS) as HabitId[]).filter(h => h !== s.habit); set({ seed: Math.floor(Math.random() * 1e6), ...(s.finish === 'real' ? { habit: hs[Math.floor(Math.random() * hs.length)] } : {}) });
      }}>New variation of {cur.label}</button>}
      {hiddenCur && <div className="tgrid tcur" data-testid="theme-current">{card(hiddenCur)}</div>}
      <div className="tgrid" data-testid="theme-grid">{list.map(card)}</div>
    </div>
  );
}
