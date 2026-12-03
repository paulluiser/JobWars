import { describe, expect, it } from 'vitest';
import { byId } from '../src/data/roster';
import { kitOf } from '../src/sim/kits';
import { Sim } from '../src/sim/sim';
import type { Fighter, SimEvent } from '../src/sim/types';

function fight(id: string, extras = false) {
  const def = byId(id) ?? byId('chef')!;
  const hero = { ...def, id, critChance: 0, speed: 170, passive: { ...def.passive, cooldown: def.passive.cooldown ?? 5.5 } };
  const chef = { ...byId('chef')!, evasion: 0, critChance: 0 };
  const sim = new Sim([[hero], [chef], ...(extras ? [[chef]] : [])], 42, {
    manual: [0, 1, 2], arenaSize: 700, royale: extras,
  });
  const [owner, rival, other] = sim.fighters;
  Object.assign(owner, { x: 160, y: 320, vx: 0, vy: 0, targetIdx: rival.idx });
  Object.assign(rival, { x: 270, y: 320, vx: 0, vy: 0 });
  if (other) Object.assign(other, { x: 535, y: 520, vx: 0, vy: 0 });
  return { sim, owner, rival, other };
}

function active(sim: Sim, f: Fighter) {
  sim.setState(f, 'move');
  f.activeCd = 0;
  sim.castActive(f);
}

function special(sim: Sim, f: Fighter) {
  f.special = 'ready';
  sim.castSpecial(f);
}

function stepFor(sim: Sim, seconds: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let tick = 0; tick < Math.round(seconds * 60); tick++) events.push(...sim.step());
  return events;
}

describe('Meteorologist', () => {
  it('cycles from a local wind push to a wet rain lane and a fixed lightning warning', () => {
    const { sim, owner, rival } = fight('meteorologist');
    active(sim, owner);
    expect(rival.vx).toBeGreaterThan(100);

    active(sim, owner);
    Object.assign(rival, { x: 270, y: 320, vx: 0, vy: 0 });
    sim.step();
    expect(sim.has(rival, 'wet')).toBe(true);

    const hp = rival.hp;
    owner.kit.srLastWeatherAt = -99; // outside a Front, so the bolt does not chain through the rain
    active(sim, owner);
    rival.y += 145;
    stepFor(sim, .7);
    expect(rival.hp).toBe(hp);
    expect(owner.kit.srForecast).toBe(1);
  });

  it('carries a special wind front away from its origin', () => {
    const { sim, owner } = fight('meteorologist');
    special(sim, owner);
    const front = sim.hazards.find(h => h.kind === 'sr-weather')!;
    expect(front).toBeDefined();
    const x = front.x;
    stepFor(sim, .35);
    expect(front.x).toBeGreaterThan(x + 30);
  });
});

describe('Royal Guard', () => {
  it('builds reach while mounted and loses it after a heavy stagger', () => {
    const { sim, owner, rival } = fight('royal-guard');
    const reach = sim.reachOf(owner);
    active(sim, owner);
    expect(sim.reachOf(owner)).toBeGreaterThan(reach);
    for (let i = 0; i < 62; i++) {
      sim.setManualInput(0, { x: 1, y: 0, buttons: 0 });
      rival.y = 600;
      sim.step();
    }
    expect(owner.vx).toBeGreaterThan(owner.def.speed * 1.2);
    const straightMomentum = owner.kit.srMountMomentum;
    for (let i = 0; i < 8; i++) {
      sim.setManualInput(0, { x: 0, y: 1, buttons: 0 });
      sim.step();
    }
    expect(owner.kit.srMountMomentum).toBeLessThan(straightMomentum);
    sim.stagger(owner, .4);
    sim.step();
    expect(sim.reachOf(owner)).toBe(reach);
  });

  it('cancels the gallop if a strong hit displaces the guard during the warning', () => {
    const { sim, owner, rival } = fight('royal-guard');
    special(sim, owner);
    sim.skillHit(rival, owner, 1, { knock: 430 });
    const events = stepFor(sim, 1);
    expect(events).not.toContainEqual(expect.objectContaining({ type: 'hit', a: owner.idx }));
    expect(owner.x).toBeLessThan(160);
  });

  it('gallops down the lane and confirms its primary target', () => {
    const { sim, owner, rival, other } = fight('royal-guard', true);
    Object.assign(other, { x: 360, y: 320 });
    special(sim, owner);
    rival.y = 495;
    const charged = stepFor(sim, 1.5).filter(e => e.type === 'hit' && e.a === owner.idx);
    expect(charged).toHaveLength(2);
    expect(charged.map(e => 'b' in e && e.b)).toEqual([other.idx, rival.idx]);
    expect(owner.x).toBeGreaterThan(350);
  });
});

describe('Astronaut', () => {
  it('uses a thruster only once when successive hits displace the astronaut', () => {
    const { sim, owner, rival } = fight('astronaut');
    sim.skillHit(rival, owner, .8, { knock: 340 });
    const first = owner.vx;
    owner.vx = owner.vy = 0;
    sim.skillHit(rival, owner, .8, { knock: 340 });
    expect(Math.abs(first)).toBeLessThan(Math.abs(owner.vx));
  });

  it('leaps toward a marked landing and ejects enemies near the landing', () => {
    const { sim, owner, rival } = fight('astronaut');
    Object.assign(rival, { x: 350, y: 320 });
    active(sim, owner);
    const before = stepFor(sim, .3);
    expect(before).not.toContainEqual(expect.objectContaining({ type: 'hit', a: owner.idx }));
    let hit = false;
    for (let i = 0; i < 30 && !hit; i++) {
      hit = sim.step().some(e => e.type === 'hit' && e.a === owner.idx && e.b === rival.idx);
    }
    expect(owner.x).toBeGreaterThan(260);
    expect(hit).toBe(true);
    expect(rival.vx).toBeGreaterThan(300);
  });

  it('lands after a minor sideways collision during a leap', () => {
    const { sim, owner, rival, other } = fight('astronaut', true);
    Object.assign(rival, { x: 350, y: 320 });
    Object.assign(other, { x: 230, y: 345 });
    active(sim, owner);
    const hits = stepFor(sim, 1).filter(e => e.type === 'hit' && e.a === owner.idx);
    expect(hits).toContainEqual(expect.objectContaining({ b: rival.idx, skill: true }));
  });

  it('keeps a ground strike from following its caster into the lunar layer', () => {
    const { sim, owner, rival } = fight('firefighter');
    special(sim, owner);
    owner.kit.srOrbit = rival.kit.srOrbit = 99;
    const events = stepFor(sim, .6);
    expect(events.some(e => e.type === 'hit' && e.a === owner.idx)).toBe(false);
    expect(rival.hp).toBe(rival.maxHp);
  });

  it('returns the astronaut and caught enemies together while distant fighters stay grounded', () => {
    const { sim, owner, rival, other } = fight('astronaut', true);
    special(sim, owner);
    stepFor(sim, .8);
    expect(owner.kit.srOrbit).toBeGreaterThan(0);
    expect(rival.kit.srOrbit).toBe(owner.kit.srOrbit);
    expect(other.kit.srOrbit ?? 0).toBe(0);
    expect(sim.enemiesOf(owner)).toContain(rival);
    expect(sim.enemiesOf(owner)).not.toContain(other);
    expect(sim.skillHit(other, owner, 2)).toBe(false);
    const x = other.x, y = other.y;
    stepFor(sim, 4.2);
    expect(owner.kit.srOrbit).toBeGreaterThan(0);
    expect(rival.kit.srOrbit).toBe(owner.kit.srOrbit);
    stepFor(sim, .1);
    expect(owner.kit.srOrbit).toBe(0);
    expect(rival.kit.srOrbit).toBe(0);
    expect(other).toMatchObject({ x, y });
  });

  it('resolves the orbital launch only at the warning deadline', () => {
    const { sim, owner, rival } = fight('astronaut');
    special(sim, owner);
    owner.y += 225;
    stepFor(sim, .7);
    owner.y -= 225;
    stepFor(sim, .3);
    expect(owner.kit.srOrbit ?? 0).toBe(0);
    expect(rival.hp).toBe(rival.maxHp);
  });
});

it('gives Ari a damage and movement advantage for the duration of the Moon phase', () => {
  const { sim, owner, rival } = fight('astronaut');
  const attack = sim.atkOf(owner), rivalAttack = sim.atkOf(rival);
  const speedMul = () => kitOf(owner).speedMul!(sim, owner);
  special(sim, owner);
  stepFor(sim, .8);
  expect(owner.kit.srOrbit).toBeGreaterThan(0);
  expect(sim.atkOf(owner)).toBeCloseTo(attack * 1.25);
  expect(sim.atkOf(rival)).toBeCloseTo(rivalAttack);
  expect(speedMul()).toBeCloseTo(1.18);
  stepFor(sim, 4.3);
  expect(sim.atkOf(owner)).toBeCloseTo(attack);
  expect(speedMul()).toBe(1);
});
