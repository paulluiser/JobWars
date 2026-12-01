import { expect, test } from 'vitest';
import { byId } from '../src/data/roster';
import { Sim } from '../src/sim/sim';

function duel() {
  const vesper = { ...byId('observatory-keeper')!, atk: 1, accuracy: 2 };
  const rival = { ...byId('chef')!, evasion: 0, blockChance: 0 };
  const sim = new Sim([[vesper], [rival]], 13, { manual: [0, 1], arenaSize: 1000 });
  const [keeper, target] = sim.fighters;
  Object.assign(keeper, { x: 340, y: 400, targetIdx: target.idx });
  Object.assign(target, { x: 440, y: 400, vx: 0, vy: 0 });
  return { sim, keeper, target };
}

function advance(sim: Sim, ticks: number) {
  return Array.from({ length: ticks }, () => sim.step()).flat();
}

test('Star Ledger stores one star every three basic hits and stops at three', () => {
  const { sim, keeper, target } = duel();
  const counts = [];
  for (let attack = 1; attack <= 12; attack++) {
    Object.assign(keeper, { x: 340, y: 400, vx: 0, vy: 0, state: 'move', attackCd: 0 });
    Object.assign(target, { x: 390, y: 400, vx: 0, vy: 0, state: 'move' });
    sim.startAttack(keeper);
    const events = advance(sim, 30);
    expect(events).toContainEqual(expect.objectContaining({ type: 'hit', a: keeper.idx, skill: false }));
    if (attack % 3 === 0) counts.push(keeper.kit.vesperStars);
  }
  expect(counts).toEqual([1, 2, 3, 3]);
});

test('escaping the Falling Star mark avoids damage and leaves a core at the warned point', () => {
  const { sim, keeper, target } = duel();
  keeper.activeCd = 0;
  keeper.kit.vesperStars = 2;
  sim.castActive(keeper);
  expect(keeper.kit.vesperStars).toBe(0);
  expect(sim.hazards).toHaveLength(0);
  target.x = 760;
  advance(sim, 60);
  expect(target.hp).toBe(target.maxHp);
  expect(sim.hazards).toContainEqual(expect.objectContaining({
    kind: 'stellar-core', owner: keeper.idx, x: 440, y: 400,
  }));
});

test('Event Horizon consumes the newest owned core and damages a nearby enemy once', () => {
  const { sim, keeper, target } = duel();
  const own = { kind: 'stellar-core', owner: keeper.idx, x: 300, y: 600, vx: 0, vy: 0, r: 26, life: 14 } as const;
  const oldCore = sim.spawnHazard(own);
  const latestCore = sim.spawnHazard({ ...own, x: 430, y: 390 });
  const rivalCore = sim.spawnHazard({ ...own, owner: target.idx, x: 440, y: 400 });
  keeper.special = 'ready';
  sim.castSpecial(keeper);
  expect(latestCore.dead).toBe(true);
  expect(oldCore.dead).toBe(false);
  expect(rivalCore.dead).toBe(false);
  expect(sim.hazards).toContainEqual(expect.objectContaining({
    kind: 'gravity-well', owner: keeper.idx, x: 430, y: 390,
  }));
  const events = advance(sim, 110);
  expect(events.filter(e => e.type === 'hit' && e.skill && e.a === keeper.idx)).toHaveLength(1);
  expect(sim.hazards.some(h => h.kind === 'gravity-well')).toBe(false);
});

test('an Event Horizon well disappears without an implosion when Vesper is knocked out', () => {
  const { keeper, target } = duel();
  const sim = new Sim([[keeper.def, target.def], [target.def]], 13, { manual: [0, 1], arenaSize: 1000 });
  const [caster, , enemy] = sim.fighters;
  Object.assign(caster, { special: 'ready', targetIdx: enemy.idx });
  sim.castSpecial(caster);
  expect(sim.hazards.some(h => h.kind === 'gravity-well')).toBe(true);
  sim.trueDamage(enemy, caster, caster.maxHp);
  const events = advance(sim, 110);
  expect(events.some(e => e.type === 'hit' && e.skill && e.a === caster.idx)).toBe(false);
  expect(sim.hazards.some(h => h.kind === 'gravity-well')).toBe(false);
});

test('the fallback well pulls nearby rivals without dragging distant rivals or allies', () => {
  const { keeper, target } = duel();
  const sim = new Sim([[keeper.def, target.def], [target.def, target.def]], 13, { manual: [0, 1], arenaSize: 1000 });
  const [caster, ally, near, far] = sim.fighters;
  Object.assign(caster, { x: 250, y: 400, vx: 0, vy: 0, special: 'ready', targetIdx: near.idx });
  Object.assign(ally, { x: 500, y: 450, vx: 0, vy: 0 });
  Object.assign(near, { x: 500, y: 400, vx: 0, vy: 0 });
  Object.assign(far, { x: 650, y: 400, vx: 0, vy: 0 });
  sim.castSpecial(caster);
  near.x = 560;

  advance(sim, 30);

  expect(near.x).toBeLessThan(560);
  expect(far.x).toBe(650);
  expect(ally.y).toBe(450);
  expect(near.hp).toBe(near.maxHp);
});
