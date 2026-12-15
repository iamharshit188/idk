'use client';
import type { ReactNode } from 'react';
import { radioKeys, rovingTab } from '@/components/ui/roving';
const onRadioKeys = radioKeys();
const idOf = (label: string) => 'l-' + label.replace(/\s+/g, '-');

/**
 * The keys a picker shows: the curated ones, plus the current value when it is a hidden option
 * (a saved setting or share link), so the selection is always visible and can be changed back.
 */
export function shownKeys<T extends string>(options: Partial<Record<T, string>>, value: T, all?: Partial<Record<T, string>>, order?: T[]): T[] {
  const keys = order ?? (Object.keys(options) as T[]);
  return !keys.includes(value) && all && all[value] != null ? [...keys, value] : keys;
}

/** A single-choice group as one tab stop. `all` names hidden options so a saved hidden value still shows as selected. */
export function Chips<T extends string>({ label, value, options, onChange, order, all, hint }: { label: string; value: T; options: Partial<Record<T, string>>; onChange: (v: T) => void; order?: T[]; all?: Partial<Record<T, string>>; hint?: string }) {
  const keys = shownKeys(options, value, all, order), cur = keys.indexOf(value);
  return (
    <div className="field">
      <div className="lbl" id={idOf(label)}>{label}{hint ? <small>{hint}</small> : null}</div>
      <div className="chips" role="radiogroup" aria-labelledby={idOf(label)} onKeyDown={onRadioKeys}>
        {keys.map((k, i) => (
          <button key={k} type="button" role="radio" aria-checked={value === k} tabIndex={rovingTab(i, cur)} className={'chip' + (value === k ? ' on' : '')} onClick={() => onChange(k)} data-testid={`${label.toLowerCase()}-${k}`}>{options[k] ?? all?.[k]}</button>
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
/** kind: primary is the one main action of a view (pollen), quiet is a text-weight secondary */
export function Btn({ children, onClick, title, on, testid, disabled, wide, kind }: { children: ReactNode; onClick: () => void; title?: string; on?: boolean; testid?: string; disabled?: boolean; wide?: boolean; kind?: 'primary' | 'quiet' }) {
  return <button type="button" className={'btn' + (kind ? ' ' + kind : '') + (on ? ' on' : '') + (wide ? ' wide' : '')} onClick={onClick} title={title} aria-label={title} data-testid={testid} disabled={disabled}>{children}</button>;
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

/** A heading for a group of fields inside a panel */
export function Group({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return <section className="grp"><h3 className="grp-h">{title}{aside}</h3>{children}</section>;
}
