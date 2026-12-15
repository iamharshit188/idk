import { MOTION } from '@/engine/kinetic/tpl-motion';
import { HACK } from '@/engine/kinetic/tpl-hack';
import { EXTRA_HACK, EXTRA_MOTION } from '@/engine/kinetic/tpl-extra';
import type { KTemplate } from '@/engine/kinetic/kit';

export type { KTemplate };
/** Every template, shown and hidden: saved settings resolve against this list, so ids are never removed. */
export const TEMPLATES: KTemplate[] = [...HACK, ...EXTRA_HACK, ...MOTION, ...EXTRA_MOTION];
/** picker groups, in display order */
export const K_TEMPLATE_GROUPS = [{ id: 'Title', label: 'Title' }, { id: 'Glow', label: 'Glow' }, { id: 'Signal', label: 'Signal' }] as const;
const ORDER = ['lines', 'cine', 'swiss', 'slam', 'extrude', 'karaoke', 'marker', 'aurora', 'neon', 'pulse', 'liquid', 'ctos', 'rain', 'breach'];
/** the templates the picker offers, grouped (Title, Glow, Signal) and in display order */
export const PICKER_TEMPLATES: KTemplate[] = ORDER.map(id => TEMPLATES.find(t => t.id === id)!).filter(t => t && !t.hidden);
export const HIDDEN_TEMPLATE_IDS: ReadonlySet<string> = new Set(TEMPLATES.filter(t => t.hidden).map(t => t.id));
export const templateById = (id: string): KTemplate => TEMPLATES.find(t => t.id === id) || TEMPLATES.find(t => t.id === 'lines')!;
