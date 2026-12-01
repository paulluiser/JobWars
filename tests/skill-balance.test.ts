import { expect, test } from 'vitest';
import { byId, ROSTER } from '../src/data/roster';
import { triggerPassive } from '../src/sim/passive';
import { Sim } from '../src/sim/sim';

test('active skills have recovery timers while specials have none (rage alone gates them)', () => {
  expect(ROSTER).toHaveLength(60);
  for (const { id, active, special } of ROSTER) {
    expect(active.cooldown, id).toBeGreaterThan(0);
    expect(special, id).not.toHaveProperty('cooldown');
  }
});

function duel(id: string) {
  const sim = new Sim([[byId(id)!], [byId('chef')!]], 26, { manual: [0, 1], arenaSize: 1000 });
  const [fighter, rival] = sim.fighters;
  Object.assign(fighter, { x: 400, y: 400, activeCd: 0, targetIdx: 1, state: 'move', special: 'ready' });
  Object.assign(rival, { x: 530, y: 400, state: 'move' });
  return { sim, fighter, rival };
}

test('passive recovery begins on proc, the active uses its recovery and the special spends rage', () => {
  const { sim, fighter } = duel('electrician');
  const recovery = fighter.def.passive.cooldown!;
  expect(triggerPassive(fighter, 2)).toBe(true);
  expect(triggerPassive(fighter, recovery + 1.99)).toBe(false);
  expect(triggerPassive(fighter, recovery + 2)).toBe(true);
  sim.castActive(fighter);
  expect(fighter.activeCd).toBe(fighter.def.active.cooldown);
  sim.castSpecial(fighter);
  expect(fighter.special).toBe('locked');
  expect(fighter.rage).toBe(0);
});

test('Wrecking Ball hits the marked ground instead of following a rival who dodges', () => {
  const { sim, fighter, rival } = duel('builder');
  sim.castSpecial(fighter);
  Object.assign(rival, { x: 820, px: 820 });
  const hp = rival.hp;
  for (let tick = 0; tick < 70; tick++) sim.step();
  expect(rival.hp).toBe(hp);
});

test('Masterwork Quench spends heat at cast and its payoff lands after the warning', () => {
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
