import { expect, test } from 'vitest';
import { byId } from '../src/data/roster';
import { kitOf } from '../src/sim/kits';
import { Sim } from '../src/sim/sim';

function setup(id: string, cards: string[] = []) {
  const chef = { ...byId('chef')!, evasion: 0, blockChance: 0 };
  const sim = new Sim([[byId(id) ?? { ...chef, id }], [chef]], 26, {
    manual: [0, 1], arenaSize: 1000, cards: [cards, []],
  });
  const [owner, rival] = sim.fighters;
  Object.assign(owner, { x: 320, y: 400, activeCd: 0, state: 'move', targetIdx: 1, vx: 0, vy: 0 });
  Object.assign(rival, { x: 440, y: 400, vx: 0, vy: 0 });
  const advance = (ticks: number) => Array.from({ length: ticks }, () => sim.step()).flat();
  return { sim, owner, rival, advance };
}

test('Field Notes rotates the summoned fossil after three clean hits', () => {
  const { sim, owner, rival } = setup('paleontologist');
  const land = kitOf(owner).onLanded;
  for (let hit = 0; hit < 3; hit++) land?.(sim, owner, rival, true);
  expect(owner.kit.srFossilShape).toBe(0);
  for (let hit = 0; hit < 3; hit++) land?.(sim, owner, rival, false);
  sim.castActive(owner);
  const fossil = sim.hazards.find(h => h.kind === 'sr-fossil');
  expect(fossil?.data.shape).toBe(1);
  expect(fossil?.data.hp).toBeGreaterThan(0);
});

test('Stampede warns with three destructible fossils and hits a rival only once', () => {
  const { sim, owner, rival, advance } = setup('paleontologist');
  owner.special = 'ready';
  sim.castSpecial(owner);
  expect(sim.hazards.filter(h => h.kind === 'sr-fossil').map(h => h.data.shape)).toEqual([0, 1, 2]);
  const hits = advance(100).filter(event => event.type === 'hit' && event.a === owner.idx && event.b === rival.idx);
  expect(hits).toHaveLength(1);
});

test('Bulldog destruction permanently strengthens the Trainer and changes the special', () => {
  const { sim, owner, rival, advance } = setup('animal-trainer');
  const dog = sim.hazards.find(h => h.kind === 'sr-bulldog');
  expect(dog).toBeDefined();
  Object.assign(rival, { x: dog!.x, y: dog!.y, def: { ...rival.def, windup: .01, range: 65 } });
  dog!.data.hp = 1;
  const attack = sim.atkOf(owner);
  sim.startAttack(rival);
  advance(3);
  expect(dog!.dead).toBe(true);
  expect(owner.kit.srBulldogLost).toBe(1);
  expect(sim.atkOf(owner)).toBeCloseTo(attack * 1.18);

  rival.x = owner.x + 100;
  rival.y = owner.y;
  owner.special = 'ready';
  sim.castSpecial(owner);
  const hits = advance(70).filter(event => event.type === 'hit' && event.a === owner.idx && event.skill);
  expect(hits).toHaveLength(1);
  expect(sim.hazards.some(h => h.kind === 'sr-bulldog')).toBe(false);
});

test('Standing Eight catches the first lethal hit before a revival card', () => {
  const { sim, owner, rival } = setup('boxer', ['golden-parachute']);
  const attack = sim.atkOf(owner);
  const lethal = owner.maxHp * 5;
  sim.damage(owner, lethal, rival.idx);
  expect(owner.hp).toBe(1);
  expect(owner.augS.parachute).toBeFalsy();
  expect(sim.atkOf(owner)).toBeGreaterThan(attack * 1.28);
  expect(sim.atkOf(owner)).toBeLessThanOrEqual(attack * 1.3);
  sim.damage(owner, lethal, rival.idx);
  expect(owner.augS.parachute).toBe(1);
});

test('Slip Counter answers a dodge only once during its window', () => {
  const { sim, owner, rival, advance } = setup('boxer');
  owner.def = { ...owner.def, evasion: .45 };
  sim.castActive(owner);
  expect(sim.skillHit(rival, owner, 1, { dodgeable: true, source: 'device' })).toBe(false);
  const events = advance(20);
  expect(events.filter(event => event.type === 'hit' && event.a === owner.idx)).toHaveLength(1);
  expect(owner.kit.srSlipUntil).toBe(0);
});

test('the Boxer special can still confirm its primary target at long range', () => {
  const { sim, owner, rival, advance } = setup('boxer');
  rival.x = 800;
  owner.special = 'ready';
  sim.castSpecial(owner);
  expect(advance(70)).toContainEqual(expect.objectContaining({ type: 'hit', a: owner.idx, b: rival.idx }));
});

test('destroying an Unearth fossil during its warning cancels the attack', () => {
  const { sim, owner, rival, advance } = setup('paleontologist');
  sim.castActive(owner);
  const [fossil] = sim.hazards;
  Object.assign(owner, { x: 200, y: 400 });
  Object.assign(rival, { x: fossil.x, y: fossil.y, def: { ...rival.def, windup: .01, range: 65 } });
  fossil.data.hp = 1;
  sim.startAttack(rival);
  const events = advance(40);
  expect(fossil.dead).toBe(true);
  expect(events).not.toContainEqual(expect.objectContaining({ type: 'hit', a: owner.idx }));
});

test('the Boxer special lands all three strikes after an opener connects', () => {
  const { sim, owner, advance } = setup('boxer');
  owner.special = 'ready';
  sim.castSpecial(owner);
  const hits = advance(70).filter(event => event.type === 'hit' && event.a === owner.idx);
  expect(hits).toHaveLength(3);
});

test('the Trainer special lands both strikes with a living bulldog in reach', () => {
  const { sim, owner, rival, advance } = setup('animal-trainer');
  const dog = sim.hazards.find(h => h.kind === 'sr-bulldog')!;
  Object.assign(dog, { x: rival.x - 50, y: rival.y });
  owner.special = 'ready';
  sim.castSpecial(owner);
  const hits = advance(42).filter(event => event.type === 'hit' && event.a === owner.idx && event.skill);
  expect(hits).toHaveLength(2);
  expect(dog.dead).toBe(false);
});

test('the bulldog leads from spawn and bites without Renata using a skill', () => {
  const { sim, owner, rival, advance } = setup('animal-trainer');
  const dog = sim.hazards.find(h => h.kind === 'sr-bulldog')!;
  expect((dog.x - owner.px) * (rival.px - owner.px) + (dog.y - owner.py) * (rival.py - owner.py)).toBeGreaterThan(0);
  Object.assign(dog, { x: 380, y: 400 });
  Object.assign(rival, { x: 545, y: 400 });
  const hits = advance(90).filter(e => e.type === 'hit' && e.a === owner.idx && e.b === rival.idx);
  expect(hits.length).toBeGreaterThan(0);
  expect(owner.stats.actives).toBe(0);
  expect(owner.stats.specials).toBe(0);
});

test('the bulldog can take a melee hit while shielding Renata from the front', () => {
  const { sim, owner, rival, advance } = setup('animal-trainer');
  const dog = sim.hazards.find(h => h.kind === 'sr-bulldog')!;
  Object.assign(dog, { x: 395, y: 400, vx: 0, vy: 0 });
  rival.def = { ...rival.def, windup: .01, range: 155 };
  const hp = owner.hp;
  const dogHp = dog.data.hp;
  sim.startAttack(rival);
  advance(1);
  expect(dog.data.hp).toBeLessThan(dogHp);
  expect(owner.hp).toBe(hp);
});
