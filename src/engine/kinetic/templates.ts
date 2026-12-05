import { MOTION } from '@/engine/kinetic/tpl-motion';
import { HACK } from '@/engine/kinetic/tpl-hack';
import { EXTRA_HACK, EXTRA_MOTION } from '@/engine/kinetic/tpl-extra';
import type { KTemplate } from '@/engine/kinetic/kit';

export type { KTemplate };
/** Two families: "Hack" (ctOS-style surveillance HUDs, glitches, code) and "Motion" (After Effects style title work). */
export const TEMPLATES: KTemplate[] = [...HACK, ...EXTRA_HACK, ...MOTION, ...EXTRA_MOTION];
export const templateById = (id: string): KTemplate => TEMPLATES.find(t => t.id === id) || TEMPLATES.find(t => t.id === 'slam')!;
