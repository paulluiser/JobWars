import type { FighterDef } from '../sim/types';

/**
 * Hero tiers are a rarity label for presentation and collection only: they never change stats or
 * balance. They live in the UI layer on purpose, so they stay out of the room rules fingerprint
 * (tools/room-version.mjs hashes src/sim, src/data and src/ai).
 *
 * Ladder, lowest to highest: B, A, S, SR, SSR, UR. S is the lineup that will become paid heroes in
 * future releases (`premium` in the data). The first SSR wave has five heroes, the second ten. UR is reserved.
 */
export type Tier = 'B' | 'A' | 'S' | 'SR' | 'SSR' | 'UR';
export const TIERS: readonly Tier[] = ['B', 'A', 'S', 'SR', 'SSR', 'UR'];

/** standard heroes with straightforward kits; the Story starters and chapter 1 recruits are all B */
const B_TIER = new Set([
  'chef', 'firefighter', 'nurse', 'courier', 'waiter', 'police', 'merchant', 'cleaner',
  'athlete', 'soldier', 'fisher', 'welder', 'electrician', 'barber', 'doctor',
]);

/** standard heroes with arena-changing or trickier mechanics */
const A_TIER = new Set([
  'builder', 'plumber', 'miner', 'farmer', 'mechanic', 'engineer', 'pilot', 'tailor',
  'scientist', 'teacher', 'programmer', 'accountant', 'lawyer', 'artist', 'musician',
]);

export const SR_TIER_IDS: ReadonlySet<string> = new Set([
  'stage-magician', 'drone-operator', 'puppeteer', 'observatory-keeper', 'blacksmith',
  'paleontologist', 'meteorologist', 'royal-guard', 'astronaut', 'boxer',
  'animal-trainer', 'x-ray-technician', 'priest', 'pharmacist', 'author',
]);

export const SSR_TIER_IDS: ReadonlySet<string> = new Set([
  'deep-sea-diver', 'beekeeper', 'butcher', 'zookeeper', 'mentalist',
  'hunter', 'sculptor', 'inventor', 'robotics-engineer', 'gunsmith',
  'epidemiologist', 'tattoo-artist', 'botanist', 'gambler', 'quantum-physicist',
]);

export function tierOf(fighter: FighterDef): Tier {
  if (SSR_TIER_IDS.has(fighter.id)) return 'SSR';
  if (SR_TIER_IDS.has(fighter.id)) return 'SR';
  if (fighter.premium) return 'S';
  if (A_TIER.has(fighter.id)) return 'A';
  if (B_TIER.has(fighter.id)) return 'B';
  return 'B';
}

export const B_TIER_IDS: ReadonlySet<string> = B_TIER;
export const A_TIER_IDS: ReadonlySet<string> = A_TIER;

/** the tier letter: plain styled text laid over the avatar (or beside the role in the spotlight), no box */
export const tierBadge = (fighter: FighterDef, cls = 'tier-mark') => {
  const tier = tierOf(fighter);
  return `<b class="${cls} tier-${tier.toLowerCase()}" title="${tier} tier" aria-hidden="true">${tier}</b>`;
};
