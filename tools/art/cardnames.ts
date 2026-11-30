// Grid order of the card art sheet (art/PROMPTS_CARDS.md): every card in the game's own order
// (45 general, 7 class, 30 job), then 8 card-effect sprites. 10 columns × 9 rows.
import { BASE_CARDS } from '../../src/data/cards';

export const CARD_EFFECTS = ['fx-pick', 'fx-epic', 'fx-shield', 'fx-phoenix', 'fx-parachute', 'fx-chain', 'fx-rod', 'fx-overtime'] as const;
export const CARD_ART_NAMES: string[] = [...BASE_CARDS.map((c) => c.id), ...CARD_EFFECTS];


// Fixed sheet order keeps artwork bound to card IDs if the deck is reordered.
const EXPANSION_ART_NAMES = [
  ['union-badge', 'canteen-token', 'rubber-mats', 'minute-hand', 'angle-gauge', 'flex-alley', 'welding-screen', 'punch-card', 'riveted-bracer', 'shift-change'],
  ['return-receipt', 'resin-grip', 'redline-report', 'recovery-plan', 'quota-closer', 'incident-form', 'benefit-renewal', 'opening-bell', 'load-distributor', 'standing-orders'],
  ['last-bus', 'junction-box', 'hold-the-line', 'high-voltage-signer', 'gold-medical-bag', 'one-on-one', 'ring-inspection', 'counteroffer', 'split-decision', 'closing-argument'],
  ['shared-locker', 'two-person-lift', 'split-shift', 'mutual-aid', 'staggered-shifts', 'crowd-pass', 'side-exit', 'safety-drill', 'flash-crowd', 'perimeter-crew'],
  ['sure-footed', 'quick-handoff', 'grip-break', 'fresh-treads', 'head-start', 'soft-bumper', 'wide-turn', 'pinball-route', 'follow-through', 'bounce-back'],
];

export const EXPANSION_ART_SHEETS = EXPANSION_ART_NAMES.map((names, i) => ({
  file: `expansion-0${i + 1}.png`,
  names,
  cols: 5,
  rows: 2,
}));
