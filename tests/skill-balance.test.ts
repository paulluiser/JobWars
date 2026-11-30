import { expect, test } from 'vitest';
import { byId, ROSTER } from '../src/data/roster';
import { triggerPassive } from '../src/sim/passive';
import { Sim } from '../src/sim/sim';

test('all fighters have distinct recovery profiles and specials take longer than normal skills', () => {
  expect(ROSTER).toHaveLength(50);
  const profiles = ROSTER.map(({ passive, active, special }) => {
    expect(special.cooldown).toBeGreaterThan(active.cooldown);
    const timers = [passive.cooldown, active.cooldown, special.cooldown].filter(t => t !== undefined);
    expect(new Set(timers).size).toBe(timers.length);
    return timers.join('/');
  });
  expect(new Set(profiles).size).toBe(50);
});

function duel(id: string) {
  const sim = new Sim([[byId(id)!], [byId('chef')!]], 26, { manual: [0, 1], arenaSize: 1000 });
  const [fighter, rival] = sim.fighters;
  Object.assign(fighter, { x: 400, y: 400, activeCd: 0, targetIdx: 1, state: 'move', special: 'ready' });
  Object.assign(rival, { x: 530, y: 400, state: 'move' });
  return { sim, fighter, rival };
}

test('passive recovery begins on proc, and both casts consume their configured recovery', () => {
  const { sim, fighter } = duel('electrician');
  const recovery = fighter.def.passive.cooldown!;
  expect(triggerPassive(fighter, 2)).toBe(true);
  expect(triggerPassive(fighter, recovery + 1.99)).toBe(false);
  expect(triggerPassive(fighter, recovery + 2)).toBe(true);
  sim.castActive(fighter);
  expect(fighter.activeCd).toBe(fighter.def.active.cooldown);
  sim.castSpecial(fighter);
  expect(fighter.specialCd).toBe(fighter.def.special.cooldown);
});

test('Wrecking Ball hits the marked ground instead of following a rival who dodges', () => {
  const { sim, fighter, rival } = duel('builder');
  sim.castSpecial(fighter);
  Object.assign(rival, { x: 820, px: 820 });
  const hp = rival.hp;
  for (let tick = 0; tick < 70; tick++) sim.step();
  expect(rival.hp).toBe(hp);
});

test('Foundry Hammer spends heat at cast and its payoff lands after the warning', () => {
  const { sim, fighter, rival } = duel('blacksmith');
  fighter.kit.heat = 4;
  const hp = rival.hp;
  sim.castSpecial(fighter);
  expect(fighter.kit.heat).toBe(0);
  for (let tick = 0; tick < 24; tick++) sim.step();
  expect(rival.hp).toBe(hp);
  for (let tick = 0; tick < 3; tick++) sim.step();
  expect(rival.hp).toBeLessThan(hp);
});

test('Flight Corridor hits on two separate passes', () => {
  const { sim, fighter, rival } = duel('drone-operator');
  sim.castSpecial(fighter);
  const damage: number[] = [];
  for (let tick = 0; tick < 62; tick++) {
    Object.assign(rival, { x: 530, y: 400, vx: 0, vy: 0 });
    for (const e of sim.step()) {
      if (e.type === 'hit' && e.a === fighter.idx && e.b === rival.idx) damage.push(e.dmg);
    }
  }
  expect(damage).toHaveLength(2);
  expect(damage[1]).toBeGreaterThan(damage[0]);
});
