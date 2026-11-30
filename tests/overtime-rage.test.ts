import { expect, test } from 'vitest';
import { byId } from '../src/data/roster';
import { DT, RAGE, TICK_RATE } from '../src/sim/constants';
import { Sim } from '../src/sim/sim';

const fighter = byId('chef')!;
const duel = (overtimeAt?: number) => new Sim([[fighter], [fighter]], 12, { manual: [0, 1], overtimeAt });
const advance = (sim: Sim, ticks: number) => {
  for (let i = 0; i < ticks; i++) sim.step();
};

test('rage comes from elapsed combat time and attacks dealt or received', () => {
  const sim = duel();
  const [a, b] = sim.fighters;
  advance(sim, TICK_RATE);
  expect(a.rage).toBeCloseTo(RAGE.passive);

  sim.skillHit(a, b, 1, { canCrit: false, knock: 0 });
  const lost = b.maxHp - b.hp;
  expect(a.rage).toBeCloseTo(RAGE.passive + lost / b.maxHp * RAGE.dealt);
  expect(b.rage).toBeCloseTo(RAGE.passive + lost / b.maxHp * RAGE.taken);
  const rage = b.rage;
  sim.damage(b, 10, -1);
  expect(b.rage).toBe(rage);
});

test('overtime drains 1% of each living fighter’s max HP every full combat second', () => {
  const sim = duel(DT);
  const [a, b] = sim.fighters;
  sim.applyStatus(b, { kind: 'shield', duration: 10, value: 100 }, b.idx);
  expect(sim.step()).toContainEqual({ type: 'overtime' });
  advance(sim, TICK_RATE - 1);
  expect(a.hp).toBe(a.maxHp);
  expect(b.hp).toBe(b.maxHp);
  sim.step();
  expect(a.hp).toBeCloseTo(a.maxHp * .99);
  expect(b.hp).toBeCloseTo(b.maxHp * .99);
  expect(sim.status(b, 'shield')?.value).toBe(100);
  expect(b.rage).toBeCloseTo((1 + DT) * RAGE.passive);
  advance(sim, TICK_RATE);
  expect(a.hp).toBeCloseTo(a.maxHp * .98);
});

test('overtime knocks every fighter out before deciding a simultaneous draw', () => {
  const sim = duel(DT);
  for (const f of sim.fighters) f.hp = 1;
  sim.step();
  advance(sim, TICK_RATE);
  expect(sim.over).toBe(true);
  expect(sim.winner).toBe(-1);
  expect(sim.fighters.every(f => f.state === 'ko')).toBe(true);
});
