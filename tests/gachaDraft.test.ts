import { expect, test } from 'vitest';
import { byId, ROSTER } from '../src/data/roster';
import { BONUS, EVOLUTIONS, FAMILY_BY_ID, FAMILY_CARDS, PERKS, SIGNATURES, TOOLS, paired } from '../src/data/cardFamilies';
import { replayGacha, runGacha } from '../src/modes/gacha';
import { REVAMP, applyPick, canPick, cpuPick, evolutionReady, loadoutOf, offersFor } from '../src/modes/gachaDraft';

const jobs = [byId('chef')!];
const card = (id: string) => FAMILY_BY_ID.get(id)!;

test('headless Gacha picks and replays once when the apply tick starts a cinematic', () => {
  const previous = REVAMP.liveDrafts;
  Reflect.set(REVAMP, 'liveDrafts', true);
  try {
    const keeper = byId('zookeeper')!;
    const teams = [[keeper], [keeper]];
    // With this seed the first Grand Parade starts at tick 1847, six combat seconds after the draft opens.
    const opts = { draftRules: { schedule: [0, 0, 24.7833], goldenPicks: [] } };
    const { sim, log } = runGacha(teams, 2, undefined, opts);
    expect(log.filter(p => p.pick === 2)).toHaveLength(2);
    const held = replayGacha(teams, 2, log, 1848, opts);
    expect(held.cinematic?.frame).toBe(1);
    expect(held.pendingDraft?.pick).toBe(2);
    expect(replayGacha(teams, 2, log, Infinity, opts).checkpoint()).toBe(sim.checkpoint());
  } finally {
    Reflect.set(REVAMP, 'liveDrafts', previous);
  }
});

test('all 75 jobs and seven roles have signatures, with paired tools and capped timers', () => {
  expect([TOOLS.length, PERKS.length, EVOLUTIONS.length, SIGNATURES.length, BONUS.length]).toEqual([12, 18, 12, 82, 6]);
  expect(new Set(FAMILY_CARDS.map(c => c.id)).size).toBe(FAMILY_CARDS.length);
  expect(SIGNATURES.flatMap(c => c.job ?? []).sort()).toEqual(ROSTER.map(c => c.id).sort());
  expect(SIGNATURES.filter(c => c.role)).toHaveLength(7);
  expect(EVOLUTIONS.map(c => c.evolves?.tool).sort()).toEqual(TOOLS.map(c => c.id).sort());
  for (const tool of TOOLS) expect(paired(tool)?.family).toBe('perk');
  for (const perk of PERKS) expect(perk.levels).toHaveLength(3);
  for (const tool of [...TOOLS, ...EVOLUTIONS]) expect(tool.tool?.periods.every(seconds => seconds > 0 && seconds <= 12)).toBe(true);
});

test('the opening always has 3 distinct tools followed by perks, with about half showing the pair', () => {
  let pairedOffers = 0;
  for (let seed = 1; seed <= 10000; seed++) {
    const opening = offersFor(seed, 0, 0, 0, jobs, {});
    if (seed < 50) expect(new Set(opening.map(c => c.id)).size === 3 && opening.every(c => c.family === 'tool')).toBe(true);
    const owned = applyPick({}, opening[0]);
    const perks = offersFor(seed, 0, 1, 0, jobs, owned);
    if (seed < 50) expect(new Set(perks.map(c => c.id)).size === 3 && perks.every(c => c.family === 'perk')).toBe(true);
    if (perks.some(c => c === paired(opening[0]))) pairedOffers++;
  }
  expect(pairedOffers / 10000).toBeGreaterThan(.47);
  expect(pairedOffers / 10000).toBeLessThan(.53);
});

test('picks level up in-place, evolve in the same slot, and leave perks in the loadout', () => {
  const log = [
    { team: 0, pick: 0, id: 'pursuit-drone' }, { team: 0, pick: 1, id: 'steady-hands' },
    { team: 1, pick: 0, id: 'thermos-buddy' }, { team: 0, pick: 2, id: 'pursuit-drone' },
    { team: 0, pick: 3, id: 'pursuit-drone' }, { team: 0, pick: 4, id: 'pursuit-drone' },
    { team: 0, pick: 5, id: 'escort-squadron' }, { team: 0, pick: 6, id: 'donut-box' },
  ] as const;
  expect(loadoutOf(log, 0)).toEqual({ 'steady-hands': 1, 'escort-squadron': 1 });
  expect(loadoutOf(log, 1)).toEqual({ 'thermos-buddy': 1 });
  expect(canPick(card('pursuit-drone'), loadoutOf(log, 0), jobs)).toBe(false);

  const full = { 'nail-turret': 1, 'pursuit-drone': 3, 'junction-box': 2,
    'steady-hands': 1, 'sharp-eye': 3, 'health-plan': 3, 'brawlers-blood': 1, 'secret-recipe': 1 };
  expect(canPick(card('wall-clock'), full, jobs)).toBe(false);
  expect(canPick(card('grip-tape'), full, jobs)).toBe(false);
  expect(canPick(card('junction-box'), full, jobs)).toBe(true);
  expect(canPick(card('night-nurse'), {}, jobs)).toBe(false);
  expect(canPick(card('secret-recipe'), { 'brawlers-blood': 1, 'night-nurse': 1 }, jobs)).toBe(false);
  expect(canPick(card('escort-squadron'), full, jobs)).toBe(true);
  expect(evolutionReady(full)).toEqual([card('escort-squadron')]);
});

test('live drafts contain an available level-up, at most one signature, and no evolution', () => {
  const loadout = { 'pursuit-drone': 3, 'steady-hands': 1 };
  for (let seed = 1; seed <= 50; seed++) {
    for (const pick of [2, 3, 4, 6, 8]) {
      for (const reroll of [0, 1]) {
        const offers = offersFor(seed, 0, pick, reroll, jobs, loadout);
        expect(new Set(offers.map(c => c.id)).size).toBe(REVAMP.offers);
        expect(offers).toContain(card('steady-hands'));
        expect(offers.filter(c => c.family === 'signature').length).toBeLessThanOrEqual(1);
        expect(offers.every(c => c.family !== 'evolution' && canPick(c, loadout, jobs))).toBe(true);
      }
    }
  }
});

test('opening rerolls avoid all previous cards and can be reproduced from the seed', () => {
  const first = offersFor(23, 1, 0, 0, jobs, {});
  const second = offersFor(23, 1, 0, 1, jobs, {});
  expect(second.some(c => first.includes(c))).toBe(false);
  expect(offersFor(23, 1, 0, 1, jobs, {})).toEqual(second);
});

test('golden drafts pin evolutions, or the first catch-up piece and last Bonus', () => {
  const seed = 345;
  const ready = { 'pursuit-drone': 3, 'steady-hands': 1, 'wall-clock': 3, 'punch-card': 2 };
  for (const reroll of [0, 1, 2]) {
    const offers = offersFor(seed, 1, 5, reroll, jobs, ready);
    expect(offers.slice(0, 2)).toEqual([card('escort-squadron'), card('overtime-clock')]);
    expect(offersFor(seed, 1, 5, reroll, jobs, { 'pursuit-drone': 3 })[0]).toBe(card('steady-hands'));
    expect(offersFor(seed, 1, 5, reroll, jobs, { 'wall-clock': 2, 'punch-card': 1 })[0]).toBe(card('wall-clock'));
    expect(offersFor(seed, 1, 5, reroll, jobs, { 'wall-clock': 1, 'pursuit-drone': 2 })[0]).toBe(card('pursuit-drone'));
    expect(offersFor(seed, 1, 7, reroll, jobs, { 'wall-clock': 2 }).some(c => c.family === 'bonus')).toBe(true);
  }
});

test('smart CPU takes a missing pair over a signature and Easy CPU passes on the pairing priority', () => {
  const offers = [card('steady-hands'), card('secret-recipe'), card('running-shoes')];
  const owned = { 'pursuit-drone': 3 };
  expect(cpuPick(11, 0, 5, offers, owned)).toBe(card('steady-hands'));
  expect(cpuPick(11, 0, 5, offers, owned, 'random')).toBe(card('secret-recipe'));
  const ready = { ...owned, 'steady-hands': 1 };
  const golden = [card('secret-recipe'), card('escort-squadron'), card('running-shoes')];
  expect(cpuPick(11, 0, 5, golden, ready)).toBe(card('escort-squadron'));
});
