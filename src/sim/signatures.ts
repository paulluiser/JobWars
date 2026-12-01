import type { Fighter } from './types';

/**
 * Signature cards (Gacha) that change how a hero's own kit behaves. Their stat parts live in the card's
 * `aug`; the kit-specific parts are checked here by each kit. A signature only exists in a fighter's
 * loadout when the draft offered it to that job, so a kit only ever sees its own cards.
 */
export const hasSig = (f: Fighter, id: string) => (f.loadout?.[id] ?? 0) > 0;
