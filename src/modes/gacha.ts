import { FAMILY_BY_ID } from '../data/cardFamilies';
import { GACHA, CARD_BY_ID, mergeAugs, type GachaFormat } from '../data/cardsLegacy';
import { GACHA_BALANCE } from '../data/gachaBalance';
import { TICK_RATE } from '../sim/constants';
import { Sim, type SimOpts } from '../sim/sim';
import type { BattleSide, FighterDef } from '../sim/types';
import { REVAMP, applyPick, cpuPick, offersFor, type Loadout } from './gachaDraft';

export { gachaFormat, replayGachaLegacy, type Pick } from './gachaLegacy';
import { gachaFormat, type Pick } from './gachaLegacy';
export { cpuPick, offersFor, loadoutOf, evolutionReady } from './gachaDraft';

export interface DraftRules {
  schedule: readonly number[];
  goldenPicks: readonly number[];
}
export const draftTick = (pick: number, rules: DraftRules = REVAMP) =>
  Math.round((rules.schedule[pick] ?? Infinity) * TICK_RATE);
export const liveApplyTick = (pick: number, rules: DraftRules = REVAMP) =>
  draftTick(pick, rules) + REVAMP.liveWindow * TICK_RATE;
export const goldenDraft = (pick: number, rules: DraftRules = REVAMP) => rules.goldenPicks.includes(pick);

export function gachaOpts(cards: readonly (readonly string[])[], format?: GachaFormat, rules: DraftRules = REVAMP): SimOpts {
  return {
    cards, gachaFormat: format, hpMul: GACHA.hpMul, timeLimit: GACHA.timeLimit,
    overtimeAt: GACHA.overtimeAt, draftRules: rules, balance: GACHA_BALANCE,
  };
}

export function loadoutFromCards(ids: readonly string[]): Loadout {
  return ids.reduce<Loadout>((loadout, id) => {
    const card = FAMILY_BY_ID.get(id);
    return card ? applyPick(loadout, card) : loadout;
  }, {});
}

export function augFromLoadout(loadout: Loadout, fighter: FighterDef, format?: GachaFormat) {
  return mergeAugs(Object.entries(loadout).flatMap(([id, level]) => {
    const card = FAMILY_BY_ID.get(id);
    if (!card || card.job && card.job !== fighter.id || card.role && card.role !== fighter.role) return [];
    return [card.levels?.[level - 1] ?? card.aug];
  }), format);
}

export function runGacha(
  teams: FighterDef[][],
  seed: number,
  choose: (team: BattleSide, pick: number, offers: ReturnType<typeof offersFor>, loadout: Loadout) => ReturnType<typeof cpuPick> =
    (team, pick, offers, loadout) => cpuPick(seed, team, pick, offers, loadout),
  extra: SimOpts = {},
) {
  const format = extra.gachaFormat ?? gachaFormat({ tag: teams.every(team => team.length > 1), royale: teams.length > 2, manual: !!extra.manual });
  const log: Pick[] = [];
  const cards: string[][] = teams.map((_, side) => [...(extra.cards?.[side] ?? [])]);
  const rules = extra.draftRules ?? REVAMP;
  const pickFor = (sides: readonly BattleSide[], pick: number) => {
    for (const team of sides) {
      const loadout = loadoutFromCards(cards[team]);
      const offers = offersFor(seed, team, pick, 0, teams[team], loadout, format, rules.goldenPicks);
      const card = choose(team, pick, offers, loadout);
      if (!card) continue;
      cards[team].push(card.id);
      log.push({ team, pick, id: card.id });
    }
  };
  const sides = teams.flatMap((jobs, index) => jobs.length ? [index as BattleSide] : []);
  pickFor(sides, 0);
  pickFor(sides, 1);
  const sim = new Sim(teams, seed, { ...gachaOpts(cards, format, rules), ...extra, cards, royale: extra.royale ?? teams.length > 2 });
  while (!sim.over) {
    const pending = sim.pendingDraft;
    if (!sim.cinematic && pending && sim.tick >= pending.applyAt) {
      pickFor(pending.sides, pending.pick);
      sim.resolveDraft(log);
    }
    sim.step();
  }
  return { sim, log };
}

export function replayGacha(teams: FighterDef[][], seed: number, log: Pick[], stopAt = Infinity, extra: SimOpts = {}) {
  const format = extra.gachaFormat ?? gachaFormat({ tag: teams.every(team => team.length > 1), royale: teams.length > 2, manual: !!extra.manual });
  const cards = teams.map((_, side) => [...(extra.cards?.[side] ?? []), ...log.filter(p => p.team === side && p.pick < 2).map(p => p.id)]);
  const sim = new Sim(teams, seed, { ...gachaOpts(cards, format), ...extra, cards, royale: extra.royale ?? teams.length > 2 });
  while (!sim.over && sim.tick < stopAt) {
    if (!sim.cinematic && sim.pendingDraft && sim.tick >= sim.pendingDraft.applyAt && !sim.resolveDraft(log)) break;
    sim.step();
  }
  return sim;
}

export const cardName = (id: string) => FAMILY_BY_ID.get(id)?.name ?? CARD_BY_ID.get(id)?.name ?? id;
