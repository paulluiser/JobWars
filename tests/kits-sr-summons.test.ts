import { expect, test } from 'vitest';
import { byId } from '../src/data/roster';
import { Sim } from '../src/sim/sim';

function setup(id: string) {
  const sim = new Sim([[byId(id)!], [byId('chef')!]], 26, { manual: [0, 1], arenaSize: 1000 });
  const [owner, rival] = sim.fighters;
  Object.assign(owner, { x: 320, y: 400, activeCd: 0, state: 'move', targetIdx: 1, vx: 0, vy: 0 });
  Object.assign(rival, { x: 530, y: 400, vx: 0, vy: 0 });
  return { sim, owner, rival };
}

test('Pursuit Drone refreshes a live drone at cap', () => {
  const { sim, owner } = setup('drone-operator');
  const cast = () => {
    Object.assign(owner, { state: 'move', activeCd: 0 });
    sim.castActive(owner);
    for (let tick = 0; tick < 35; tick++) sim.step();
  };
  cast();
  const first = sim.hazards[0];
  expect(first).toMatchObject({ kind: 'pursuit-drone', life: 8.5 });
  cast();
  const second = sim.hazards[1];
  const age = first.age;
  cast();
  expect(sim.hazards.map(h => h.id)).toEqual([first.id, second.id]);
  expect(first.age).toBeLessThan(age);
});

test('Final Act removes both existing puppets after their warning', () => {
  const { sim, owner } = setup('puppeteer');
  sim.castActive(owner);
  Object.assign(owner, { state: 'move', activeCd: 0 });
  sim.castActive(owner);
  expect(sim.hazards.map(h => h.kind)).toEqual(['puppet', 'puppet']);
  owner.special = 'ready';
  sim.castSpecial(owner);
  expect(sim.hazards).toHaveLength(2);
  const damage = Array.from({ length: 40 }, () => sim.step()).flat()
    .filter(event => event.type === 'hit' && event.skill);
  expect(damage).toHaveLength(1);
  expect(sim.hazards).toHaveLength(0);
});

test('destroying a puppet during Final Act cancels its tug while the primary hit confirms', () => {
  const { sim, owner, rival } = setup('puppeteer');
  sim.castActive(owner);
  const [puppet] = sim.hazards;
  puppet.data.hp = 1;
  owner.special = 'ready';
  sim.castSpecial(owner);
  sim.startAttack(rival);

  const events = Array.from({ length: 40 }, () => sim.step()).flat();
  expect(events).toContainEqual(expect.objectContaining({
    type: 'hazard', action: 'expire', id: puppet.id,
  }));
  expect(events).not.toContainEqual(expect.objectContaining({ type: 'fx', prop: 'sr-puppet-snap' }));
  expect(events).toContainEqual(expect.objectContaining({ type: 'hit', a: owner.idx, skill: true }));
});

test('a third Take Your Mark replaces the oldest live puppet', () => {
  const { sim, owner } = setup('puppeteer');
  const cast = () => {
    Object.assign(owner, { state: 'move', activeCd: 0 });
    sim.castActive(owner);
  };
  cast();
  const [first] = sim.hazards;
  cast();
  const second = sim.hazards[1];
  cast();
  expect(first.dead).toBe(true);
  expect(sim.hazards.filter(h => !h.dead)).toMatchObject([{ id: second.id }, { id: 3 }]);
});
