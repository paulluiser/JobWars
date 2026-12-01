import { BONUS, EVOLUTIONS, FAMILY_BY_ID, PERKS, SIGNATURES, TOOLS, paired, type FamilyCard } from '../data/cardFamilies';
import type { GachaFormat } from '../data/cards';
import { Rng } from '../sim/rng';
import type { BattleSide, FighterDef } from '../sim/types';

export const REVAMP = {
  schedule: [0, 0, 12, 24, 36, 50, 70, 90, 115] as readonly number[],
  goldenPicks: [5, 7] as readonly number[],
  /** false: every draft pauses the fight (with an intro and outro); true: non-golden drafts run live */
  liveDrafts: false,
  liveWindow: 6,
  hpMul: 4.5,
  timeLimit: 150,
  overtimeAt: 100,
  offers: 3,
  rerolls: 2,
  liveRerolls: 1,
  openingPairChance: .5,
  slots: { tool: 3, perk: 3 },
  signatureCap: 2,
} as const;

export type Loadout = Record<string, number>;
export type DraftSkill = 'random' | 'smart';
type DraftJob = Pick<FighterDef, 'id' | 'role'>;
type DraftPick = { readonly team: BattleSide; readonly pick: number; readonly id: string };

function mix(...values: number[]) {
  return values.reduce((h, value) => (Math.imul(h ^ (value + 0x9e3779b9), 0x85ebca6b) ^ (h >>> 13)) >>> 0, 2166136261);
}

export function rerollsFor(pick: number, goldenPicks = REVAMP.goldenPicks) {
  return pick < 2 || goldenPicks.includes(pick) ? REVAMP.rerolls : REVAMP.liveRerolls;
}

function count(loadout: Loadout, family: FamilyCard['family']) {
  return Object.keys(loadout).filter(id => loadout[id] > 0 && FAMILY_BY_ID.get(id)?.family === family).length;
}

function evolutionAvailable(card: FamilyCard, loadout: Loadout) {
  return !!card.evolves && (loadout[card.evolves.tool] ?? 0) >= 3 &&
    (loadout[card.evolves.perk] ?? 0) > 0 && !loadout[card.id];
}

export function evolutionReady(loadout: Loadout): FamilyCard[] {
  return EVOLUTIONS.filter(card => evolutionAvailable(card, loadout));
}

function allowedInFormat(card: FamilyCard, format?: GachaFormat) {
  return !card.formats || (format !== undefined && card.formats.includes(format));
}

function eligibleSignature(card: FamilyCard, jobs: readonly DraftJob[]) {
  return jobs.some(job => card.job === job.id || card.role === job.role);
}

export function canPick(card: FamilyCard, loadout: Loadout, jobs: readonly DraftJob[], format?: GachaFormat): boolean {
  if (!allowedInFormat(card, format)) return false;
  const level = loadout[card.id] ?? 0;
  switch (card.family) {
    case 'tool':
      return !evolved(card, loadout) &&
        (level > 0 ? level < 3 : count(loadout, 'tool') + count(loadout, 'evolution') < REVAMP.slots.tool);
    case 'perk':
      return level > 0 ? level < 3 : count(loadout, 'perk') < REVAMP.slots.perk;
    case 'evolution':
      return evolutionAvailable(card, loadout);
    case 'signature':
      return !level && count(loadout, 'signature') < REVAMP.signatureCap && eligibleSignature(card, jobs);
    case 'bonus':
      return true;
  }
}

function evolved(card: FamilyCard, loadout: Loadout) {
  return EVOLUTIONS.some(evolution => evolution.evolves?.tool === card.id && loadout[evolution.id] > 0);
}

export function applyPick(loadout: Loadout, card: FamilyCard): Loadout {
  if (card.family === 'bonus') return loadout;
  if (card.family === 'evolution') {
    if (!evolutionAvailable(card, loadout)) return loadout;
    return Object.fromEntries(Object.entries(loadout).map(([id, level]) =>
      id === card.evolves?.tool ? [card.id, 1] : [id, level]));
  }
  if (card.family === 'signature') {
    return count(loadout, 'signature') < REVAMP.signatureCap ? { ...loadout, [card.id]: 1 } : loadout;
  }
  if (!canPick(card, loadout, [])) return loadout;
  return { ...loadout, [card.id]: (loadout[card.id] ?? 0) + 1 };
}

export function loadoutOf(log: readonly DraftPick[], team: BattleSide): Loadout {
  let loadout: Loadout = {};
  for (const pick of log.filter(pick => pick.team === team).sort((a, b) => a.pick - b.pick)) {
    const card = FAMILY_BY_ID.get(pick.id);
    if (card) loadout = applyPick(loadout, card);
  }
  return loadout;
}

function weighted<T>(rng: Rng, items: readonly T[], weight: (item: T) => number): T {
  let roll = rng.next() * items.reduce((total, item) => total + weight(item), 0);
  for (const item of items) {
    roll -= weight(item);
    if (roll < 0) return item;
  }
  return items[items.length - 1];
}

function draw(rng: Rng, pool: readonly FamilyCard[], previous: readonly FamilyCard[], selected: readonly FamilyCard[],
  weight: (card: FamilyCard) => number = () => 1): FamilyCard | undefined {
  const available = pool.filter(card => !selected.includes(card));
  const fresh = available.filter(card => !previous.includes(card));
  const choices = fresh.length ? fresh : available;
  return choices.length ? weighted(rng, choices, weight) : undefined;
}

function pairingWeight(card: FamilyCard, loadout: Loadout) {
  const pair = paired(card);
  return pair && loadout[pair.id] > 0 ? 1.5 : 1;
}

function openingOffers(rng: Rng, pick: number, attempt: number, loadout: Loadout, tools: FamilyCard[], perks: FamilyCard[],
  previous: FamilyCard[]) {
  const offers: FamilyCard[] = [];
  let pool = pick === 0 ? tools : perks;
  if (pick === 1 && attempt === 0) {
    const openingTool = TOOLS.find(card => loadout[card.id] > 0);
    const pair = openingTool && paired(openingTool);
    if (pair && pool.includes(pair)) {
      if (rng.chance(REVAMP.openingPairChance)) offers.push(pair);
      pool = pool.filter(card => card !== pair);
    }
  }
  while (offers.length < REVAMP.offers) {
    const next = draw(rng, pool, previous, offers);
    if (!next) break;
    offers.push(next);
  }
  return offers;
}

function missingPiece(loadout: Loadout, tools: FamilyCard[], perks: FamilyCard[]) {
  const ownedTools = TOOLS.filter(card => loadout[card.id] > 0);
  for (const tool of ownedTools) {
    const pair = paired(tool);
    if (loadout[tool.id] === 3 && pair && perks.includes(pair) && !loadout[pair.id]) return pair;
  }
  for (const tool of ownedTools) {
    const pair = paired(tool);
    if (loadout[tool.id] === 2 && pair && loadout[pair.id] > 0) return tool;
  }
  return tools.filter(card => loadout[card.id] > 0).sort((a, b) => loadout[b.id] - loadout[a.id])[0];
}

function goldenOffers(rng: Rng, first: boolean, loadout: Loadout, tools: FamilyCard[], perks: FamilyCard[],
  signatures: FamilyCard[], previous: FamilyCard[], bonuses: FamilyCard[]) {
  const offers = evolutionReady(loadout).slice(0, 2);
  if (!offers.length && first) {
    const missing = missingPiece(loadout, tools, perks);
    if (missing) offers.push(missing);
  }
  const bonusSlot = !first && offers.length === 0;
  const levels = [...tools, ...perks].filter(card => loadout[card.id] > 0);
  while (offers.length < REVAMP.offers - Number(bonusSlot)) {
    const unused = levels.filter(card => !offers.includes(card));
    const fresh = unused.filter(card => !previous.includes(card));
    const options = fresh.length ? fresh : unused;
    const preferred = options.filter(card => card.family === 'tool' && loadout[card.id] === 2);
    const upgrade = draw(rng, preferred.length ? preferred : options, previous, offers, card => pairingWeight(card, loadout));
    const signature = offers.some(card => card.family === 'signature') ? undefined : draw(rng, signatures, previous, offers);
    const next = upgrade ?? signature ?? draw(rng, bonuses, previous, offers);
    if (!next) break;
    offers.push(next);
  }
  if (bonusSlot) {
    const bonus = draw(rng, bonuses, previous, offers);
    if (bonus) offers.push(bonus);
  }
  return offers;
}

function liveOffers(rng: Rng, pick: number, loadout: Loadout, tools: FamilyCard[], perks: FamilyCard[],
  signatures: FamilyCard[], previous: FamilyCard[], bonuses: FamilyCard[]) {
  const levelUps = [...tools, ...perks].filter(card => loadout[card.id] > 0);
  const groups = [
    { cards: tools.filter(card => !loadout[card.id]), weight: pick <= 4 ? 25 : 15 },
    { cards: perks.filter(card => !loadout[card.id]), weight: pick <= 4 ? 25 : 15 },
    { cards: levelUps, weight: pick <= 4 ? 40 : 50 },
    { cards: signatures, weight: pick <= 4 ? 10 : 20 },
  ];
  const offers: FamilyCard[] = [];
  const upgrade = draw(rng, levelUps, previous, offers, card => pairingWeight(card, loadout));
  if (upgrade) offers.push(upgrade);
  while (offers.length < REVAMP.offers) {
    const hasSignature = offers.some(card => card.family === 'signature');
    const available = groups.map(({ cards, weight }) => ({
      cards: cards.filter(card => !offers.includes(card) && (!hasSignature || card.family !== 'signature')), weight,
    })).filter(group => group.cards.length > 0);
    const fresh = available.map(({ cards, weight }) => ({
      cards: cards.filter(card => !previous.includes(card)), weight,
    })).filter(group => group.cards.length > 0);
    const options = fresh.length ? fresh : available;
    const next = options.length
      ? weighted(rng, weighted(rng, options, group => group.weight).cards, card => pairingWeight(card, loadout))
      : draw(rng, bonuses, previous, offers);
    if (!next) break;
    offers.push(next);
  }
  return offers;
}

export function offersFor(seed: number, team: BattleSide, pick: number, reroll: number, jobs: readonly DraftJob[],
  loadout: Loadout, format?: GachaFormat, goldenPicks = REVAMP.goldenPicks): FamilyCard[] {
  const legal = (card: FamilyCard) => canPick(card, loadout, jobs, format);
  const tools = TOOLS.filter(legal);
  const perks = PERKS.filter(legal);
  const signatures = SIGNATURES.filter(legal);
  const bonuses = BONUS.filter(legal);
  let previous: FamilyCard[] = [];
  const lastAttempt = Math.max(0, Math.min(rerollsFor(pick, goldenPicks), Math.floor(reroll)));
  for (let attempt = 0; attempt <= lastAttempt; attempt++) {
    const rng = new Rng(mix(seed, team, pick, attempt));
    if (pick < 2) previous = openingOffers(rng, pick, attempt, loadout, tools, perks, previous);
    else if (goldenPicks.includes(pick)) previous = goldenOffers(rng, pick === goldenPicks[0] && goldenPicks.length > 1,
      loadout, tools, perks, signatures, previous, bonuses);
    else previous = liveOffers(rng, pick, loadout, tools, perks, signatures, previous, bonuses);
    while (previous.length < REVAMP.offers) {
      const filler = draw(rng, bonuses, [], previous);
      if (!filler) break;
      previous.push(filler);
    }
  }
  return previous;
}

export function cpuPick(seed: number, team: BattleSide, pick: number, offers: readonly FamilyCard[],
  loadout: Loadout, skill: DraftSkill = 'smart'): FamilyCard {
  const rng = new Rng(mix(seed, team, pick, 77));
  const evolutions = offers.filter(card => card.family === 'evolution');
  if (evolutions.length) return weighted(rng, evolutions, () => 1);
  if (skill === 'smart') {
    const nearEvolution = offers.filter(card => {
      const pair = paired(card);
      return card.family === 'tool' && loadout[card.id] === 2 && !!pair && loadout[pair.id] > 0;
    });
    if (nearEvolution.length) return weighted(rng, nearEvolution, () => 1);
    const pairPerks = offers.filter(card => {
      const pair = paired(card);
      return card.family === 'perk' && !loadout[card.id] && !!pair && loadout[pair.id] >= 2;
    });
    if (pairPerks.length) return weighted(rng, pairPerks, card => loadout[paired(card)!.id]);
  }
  const signatures = offers.filter(card => card.family === 'signature');
  if (signatures.length) return weighted(rng, signatures, () => 1);
  return weighted(rng, offers, card => {
    if (skill === 'random') return 1;
    const synergy = pairingWeight(card, loadout);
    return card.family === 'tool' && loadout[card.id] > 0 ? 2 * synergy : synergy;
  });
}
