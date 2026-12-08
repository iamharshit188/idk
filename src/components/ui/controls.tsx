'use client';
import type { ReactNode } from 'react';

export function Chips<T extends string>({ label, value, options, onChange, order }: { label: string; value: T; options: Record<T, string>; onChange: (v: T) => void; order?: T[] }) {
  return (
    <div className="field">
      <div className="lbl" id={'l-' + label.replace(/\s+/g, '-')}>{label}</div>
      <div className="chips" role="radiogroup" aria-labelledby={'l-' + label.replace(/\s+/g, '-')}>
        {(order ?? (Object.keys(options) as T[])).map(k => (
          <button key={k} type="button" role="radio" aria-checked={value === k} className={'chip' + (value === k ? ' on' : '')} onClick={() => onChange(k)} data-testid={`${label.toLowerCase()}-${k}`}>{options[k]}</button>
        ))}
      </div>
    </div>
  );
}
export function ChipGroups<T extends string>({ label, value, groups, onChange }: { label: string; value: T; groups: readonly { id: string; label: string; items: Record<string, string> }[]; onChange: (v: T) => void }) {
  return (
    <div className="field">
      <div className="lbl" id={'l-' + label.replace(/\s+/g, '-')}>{label}</div>
      <div role="radiogroup" aria-labelledby={'l-' + label.replace(/\s+/g, '-')}>
        {groups.map(g => (
          <div key={g.id} className="cgroup"><div className="sub">{g.label}</div>
            <div className="chips">{Object.keys(g.items).map(k => <button key={k} type="button" role="radio" aria-checked={value === k} className={'chip' + (value === k ? ' on' : '')} onClick={() => onChange(k as T)} data-testid={`${label.toLowerCase()}-${k}`}>{g.items[k]}</button>)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
export function Slider({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <label className="field slider">
      <span className="lbl">{label}<b>{fmt ? fmt(value) : value}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} aria-label={label} data-testid={`slider-${label.toLowerCase().replace(/\s+/g, '-')}`} />
    </label>
  );
}
export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="field toggle">
      <span className="lbl">{label}{hint ? <small>{hint}</small> : null}</span>
      <input type="checkbox" role="switch" checked={value} onChange={e => onChange(e.target.checked)} aria-label={label} data-testid={`toggle-${label.toLowerCase().replace(/\s+/g, '-')}`} />
    </label>
  );
}
export function Btn({ children, onClick, title, on, testid, disabled, wide }: { children: ReactNode; onClick: () => void; title?: string; on?: boolean; testid?: string; disabled?: boolean; wide?: boolean }) {
  return <button type="button" className={'btn' + (on ? ' on' : '') + (wide ? ' wide' : '')} onClick={onClick} title={title} aria-label={title} data-testid={testid} disabled={disabled}>{children}</button>;
}

/** A collapsible group of controls: keeps a long panel scannable. Stays in the DOM when closed so state and tests keep working. */
export function Section({ id, title, hint, open, children }: { id: string; title: string; hint?: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="sec" open={open} data-testid={`sec-${id}`}>
      <summary><span>{title}</span>{hint ? <small>{hint}</small> : null}</summary>
      <div className="secbody">{children}</div>
    </details>
  );
}
