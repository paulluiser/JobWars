import { expect, test } from 'vitest';
import { byId } from '../src/data/roster';
import { kitOf } from '../src/sim/kits';
import { SPECIAL } from '../src/sim/manual';
import { Sim } from '../src/sim/sim';

function match(id: string, allyCount = 0, foeCount = 1, evasion = 0) {
  const other = { ...byId('chef')!, evasion, blockChance: 0, atk: 20 };
  const caster = { ...other, id, passive: { ...other.passive, cooldown: 12 } };
  const sim = new Sim([[caster, ...Array.from({ length: allyCount }, () => other)],
    Array.from({ length: foeCount }, () => other)], 13, { manual: [0, 1], arenaSize: 1000 });
  const [f, ...rest] = sim.fighters;
  const allies = rest.slice(0, allyCount);
  const foes = rest.slice(allyCount);
  Object.assign(f, { x: 300, y: 400, vx: 0, vy: 0, targetIdx: foes[0].idx });
  allies.forEach((a) => Object.assign(a, { x: 300, y: 500, vx: 0, vy: 0 }));
  foes.forEach((b) => Object.assign(b, { x: 470, y: 400, vx: 0, vy: 0 }));
  return { sim, f, allies, foes };
}

function advance(sim: Sim, ticks: number) {
  return Array.from({ length: ticks }, () => sim.step()).flat();
}

test('a scan applies temporary vulnerability without dealing damage', () => {
  const { sim, f, foes: [foe] } = match('x-ray-technician');
  expect(advance(sim, 24)).toContainEqual(expect.objectContaining({ type: 'fx', prop: 'sr-xray-skeleton', b: foe.idx }));
  expect(foe.hp).toBe(foe.maxHp);
  expect(sim.damage(foe, 100, f.idx, true)).toBeCloseTo(112);
  advance(sim, 360);
  expect(sim.damage(foe, 100, f.idx, true)).toBeCloseTo(100);
  expect(f.stats.hits).toBe(0);
});

test('the scan applies exposure even at full evasion', () => {
  const { sim, f, foes: [foe] } = match('x-ray-technician', 0, 1, 1);
  const events = advance(sim, 24);
  expect(events).not.toContainEqual(expect.objectContaining({ type: 'dodge', a: f.idx, b: foe.idx }));
  expect(events).toContainEqual(expect.objectContaining({ type: 'fx', prop: 'sr-xray-skeleton' }));
  expect(sim.damage(foe, 100, f.idx, true)).toBeCloseTo(112);
});

test('the warned X-ray beam confirms against its primary target', () => {
  const { sim, f, foes: [foe] } = match('x-ray-technician');
  f.special = 'ready';
  f.kit.passiveReadyAt = 12;
  sim.setManualInput(f.team, { x: 0, y: 0, buttons: SPECIAL });
  expect(sim.step()).toContainEqual(expect.objectContaining({ type: 'skillLane', impact: false }));
  advance(sim, 20);
  const y = foe.y;
  sim.setManualInput(foe.team, { x: 0, y: 1, buttons: 0 });
  advance(sim, 15);
  expect(foe.y).toBe(y);
  advance(sim, 45);
  expect(foe.hp).toBeLessThan(foe.maxHp);
});

test('Blessing heals the nearby ally with the lowest HP ratio and removes one debuff', () => {
  const { sim, f, allies: [ally], foes: [foe] } = match('priest', 1);
  f.hp = f.maxHp * .8;
  ally.hp = ally.maxHp * .5;
  sim.applyStatus(ally, { kind: 'poison', duration: 4 }, foe.idx);
  sim.applyStatus(ally, { kind: 'slow', duration: 3 }, foe.idx);
  f.activeCd = 0;
  sim.castActive(f);
  expect(ally.hp).toBeGreaterThan(ally.maxHp * .5);
  expect(f.hp).toBe(f.maxHp * .8);
  expect(ally.statuses.map(s => s.kind)).toEqual(['slow']);
  // a 7% Benediction is short of the 8% that earns a Resolve; the healed share carries over
  expect(f.kit.priestResolve).toBe(0);
  expect(f.kit.priestResolveProgress).toBeCloseTo(.07, 3);
});

test('Blessing can cleanse a full-health ally without earning Resolve', () => {
  const { sim, f, allies: [ally], foes: [foe] } = match('priest', 1);
  sim.applyStatus(ally, { kind: 'blind', duration: 3 }, foe.idx);
  expect(kitOf(f).active.canCast(sim, f, foe)).toBe(true);
  f.activeCd = 0;
  sim.castActive(f);
  expect(sim.has(ally, 'blind')).toBe(false);
  expect(f.kit.priestResolve).toBe(0);
});

test('Duel Resolve uses the reduced amount actually healed in overtime', () => {
  const { sim, f } = match('priest');
  sim.opts.overtimeAt = 0;
  f.hp = f.maxHp * .5;
  advance(sim, 1);
  expect(sim.overtime).toBe(true);
  f.activeCd = 0;
  sim.castActive(f);
  expect(f.stats.healing).toBe(Math.round(f.maxHp * .028));
  expect(f.kit.priestResolve).toBe(0);
});

test('a stunned Priest loses the remaining Sanctuary pulses', () => {
  const { sim, f, foes: [foe] } = match('priest');
  f.hp = f.maxHp * .5;
  f.special = 'ready';
  foe.x = 400;
  sim.castSpecial(f);
  expect(foe.vx).toBeGreaterThan(0);
  expect(advance(sim, 34)).toContainEqual(expect.objectContaining({ type: 'heal', b: f.idx }));
  sim.applyStun(f, 2);
  expect(advance(sim, 100)).not.toContainEqual(expect.objectContaining({ type: 'heal', b: f.idx }));
});

test('Pharmacist only spends a full antidote meter once and removes one debuff', () => {
  const { sim, f, foes: [foe] } = match('pharmacist');
  for (const kind of ['poison', 'bleed', 'slow', 'weaken'] as const) {
    sim.applyStatus(f, { kind, duration: 4 }, foe.idx);
  }
  advance(sim, 1);
  expect(f.kit.pharmacistAntidote).toBe(3);
  f.hp *= .5;
  f.activeCd = 0;
  sim.castActive(f);
  expect(f.kit.pharmacistAntidote).toBe(0);
  expect(f.hp).toBeGreaterThan(f.maxHp * .5);
  expect(f.statuses).toHaveLength(3);
  advance(sim, 10);
  expect(f.kit.pharmacistAntidote).toBe(0);
});

test('reagent patches hit once per pulse and only their intersection gains the reaction', () => {
  const { sim, f, foes: [overlap, outside] } = match('pharmacist', 0, 2);
  outside.y = 400 + 110;
  f.special = 'ready';
  sim.castSpecial(f);
  expect(sim.hazards).toHaveLength(2);
  const events = advance(sim, 50);
  expect(events.filter(e => e.type === 'hit' && e.a === f.idx && e.b === overlap.idx)).toHaveLength(1);
  expect(events.filter(e => e.type === 'hit' && e.a === f.idx && e.b === outside.idx)).toHaveLength(1);
  expect(sim.has(overlap, 'poison')).toBe(true);
  expect(sim.has(outside, 'poison')).toBe(false);
});

test('Author loses writing time after a hard hit and uses six pages in one barrage', () => {
  const { sim, f, foes: [foe] } = match('author');
  advance(sim, 70);
  expect(f.kit.authorPages).toBe(1);
  sim.trueDamage(foe, f, f.maxHp * .09);
  advance(sim, 58);
  expect(f.kit.authorPages).toBe(1);
  advance(sim, 420);
  expect(f.kit.authorPages).toBe(6);
  foe.x = 780;
  expect(kitOf(f).active.canCast(sim, f, foe)).toBe(false);
  foe.x = 470;
  f.activeCd = 0;
  sim.castActive(f);
  expect(f.kit.authorPages).toBe(0);
  expect(advance(sim, 45).filter(e => e.type === 'hit' && e.a === f.idx)).toHaveLength(3);
});

test('Author can hit the same opponent at most once in each finale burst', () => {
  const { sim, f } = match('author');
  f.special = 'ready';
  sim.castSpecial(f);
  const hits = advance(sim, 120).filter(e => e.type === 'hit' && e.a === f.idx);
  expect(hits).toHaveLength(2);
});
