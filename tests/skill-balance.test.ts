import { PILOT_MOVES } from '../src/sim/pilotMoves';
import { TICK_RATE } from '../src/sim/constants';
import { expect, test } from 'vitest';
import { byId, ROSTER } from '../src/data/roster';
import { triggerPassive } from '../src/sim/passive';
import { Sim } from '../src/sim/sim';

test('active skills have recovery timers while specials have none (rage alone gates them)', () => {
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

test('Wrecking Ball holds its target through the warning and lands at full evasion', () => {
  const { sim, fighter, rival } = duel('builder');
  rival.def = { ...rival.def, evasion: 1, blockChance: 1 };
  sim.castSpecial(fighter);
  const x = rival.x;
  sim.setManualInput(1, { x: 1, y: 0, buttons: 0 });
  for (let tick = 0; tick < 27; tick++) sim.step();
  expect(rival.x).toBe(x);
  const hp = rival.hp;
  for (let tick = 0; tick < 43; tick++) sim.step();
  expect(rival.hp).toBeLessThan(hp);
});

test('shared skill pacing shortens cooldowns and direct active hits bypass evasion', () => {
  const { sim, fighter, rival } = duel('chef');
  expect(fighter.def.active.cooldown).toBe(6.8);
  expect(fighter.def.passive.cooldown).toBe(3.15);
  rival.def = { ...rival.def, evasion: 1, blockChance: 1 };
  const hp = rival.hp;
  sim.castActive(fighter);
  expect(rival.hp).toBe(hp);
  for (let tick = 0; tick < Math.ceil(PILOT_MOVES.chef.contact * TICK_RATE) + 1; tick++) sim.step();
  expect(rival.hp).toBeLessThan(hp);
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

test('a long special waits for its authored impact before considering a fallback', () => {
  const { sim, fighter, rival } = duel('engineer');
  const hp = rival.hp;
  sim.castSpecial(fighter);
  for (let i = 0; i < 45; i++) sim.step();
  expect(rival.hp).toBe(hp);
  const impacts = Array.from({ length: 30 }, () => sim.step()).flat()
    .filter(e => e.type === 'hit' && e.a === fighter.idx);
  // Grand Design's three authored charges (two side charges, then the main one), and no fallback hit
  expect(impacts).toHaveLength(3);
});
