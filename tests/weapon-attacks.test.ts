import { expect, test } from 'vitest';
import { byId, ROSTER } from '../src/data/roster';
import { attackStyle, rangedAttack } from '../src/data/attackStyles';
import { Sim } from '../src/sim/sim';

function encounter(id: string) {
  const opponent = { ...byId('chef')!, evasion: 0, blockChance: 0 };
  const attacker = { ...byId(id)!, accuracy: 1, critChance: 0, windup: .01 };
  const sim = new Sim([[attacker], [opponent]], 13, { manual: [0, 1], arenaSize: 1000 });
  const [a, b] = sim.fighters;
  Object.assign(a, { x: 300, y: 500, face: 0, targetIdx: 1 });
  Object.assign(b, { x: 405, y: 500 });
  return { sim, a, b };
}

test('a gunner fires even when its target is too far to hit', () => {
  const { sim, a, b } = encounter('soldier');
  b.x = 920;
  sim.startAttack(a);
  expect(sim.step()).toContainEqual({
    type: 'swing', a: 0, heavy: false, inReach: false, path: { x: 300 + a.def.range, y: 500, cover: false },
  });
  expect(b.hp).toBe(b.maxHp);
});

test('solid walls stop shots before they reach a rival', () => {
  const { sim, a, b } = encounter('soldier');
  sim.spawnHazard({ kind: 'wall', owner: 1, x: 390, y: 500, vx: 0, vy: 0, solid: true, r: 24, life: 3 });
  sim.startAttack(a);
  expect(sim.step()).toContainEqual({
    type: 'swing', a: 0, heavy: false, inReach: false, path: { x: 366, y: 500, cover: true },
  });
  expect(b.hp).toBe(b.maxHp);
});

test('unobstructed gunshots reach a rival through the same combat table as melee', () => {
  const { sim, a, b } = encounter('soldier');
  sim.startAttack(a);
  const events = sim.step();
  expect(events).toContainEqual(expect.objectContaining({ type: 'swing', inReach: true, path: expect.objectContaining({ cover: false }) }));
  expect(events).toContainEqual(expect.objectContaining({ type: 'hit', a: 0, b: 1, skill: false }));
  expect(b.hp).toBeLessThan(b.maxHp);
});

test('attack styles distinguish firearm, shield, throw, caster and melee fighters', () => {
  expect(attackStyle('soldier').style).toBe('shoot');
  expect(attackStyle('customs-inspector').style).toBe('bash');
  expect(attackStyle('waiter').style).toBe('toss');
  expect(attackStyle('lighthouse-keeper').style).toBe('cast');
  expect(attackStyle('athlete').style).toBe('kick');
  expect(rangedAttack(attackStyle('builder').style)).toBe(false);
  expect(ROSTER.filter(f => rangedAttack(attackStyle(f.id).style))).toHaveLength(42);
});

test('Soldier spends ammunition on a miss and reloads after six shots', () => {
  const { sim, a, b } = encounter('soldier');
  b.x = 920;
  for (let shot = 0; shot < 6; shot++) {
    sim.setState(a, 'move');
    sim.startAttack(a);
    sim.step();
  }
  expect(a.kit.shots).toBe(0);
  expect(a.kit.reloadUntil).toBeGreaterThan(sim.t);
  expect(b.hp).toBe(b.maxHp);
});

test('Last Stand emits seven rifle shots and a heavier finisher from Soren', () => {
  const { sim, a } = encounter('soldier');
  a.special = 'ready';
  sim.castSpecial(a);
  const events = Array.from({ length: 180 }, () => sim.step()).flat();
  const shots = events.filter(e => e.type === 'fx' && e.fx === 'shot');
  expect(shots.map(e => e.type === 'fx' && e.prop)).toEqual([
    ...Array(7).fill('rifle-volley'), 'rifle-volley-heavy',
  ]);
  expect(shots[0]).toMatchObject({ a: a.idx, x: a.x, y: a.y });
});
