import { MOTION } from '@/engine/kinetic/tpl-motion';
import { HACK } from '@/engine/kinetic/tpl-hack';
import type { KTemplate } from '@/engine/kinetic/kit';

export type { KTemplate };
/** Two families: "Hack" (ctOS-style surveillance HUDs, glitches, code) and "Motion" (After Effects style title work). */
export const TEMPLATES: KTemplate[] = [...HACK, ...MOTION];
export const templateById = (id: string): KTemplate => TEMPLATES.find(t => t.id === id) || TEMPLATES[HACK.length];
