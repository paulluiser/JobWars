import { describe, expect, it } from 'vitest';
import { byId } from '../src/data/roster';
import { Sim } from '../src/sim/sim';

function fight(id: string, seed = 42) {
  const hero = { ...byId(id)!, accuracy: 2, critChance: 0 };
  const rival = { ...byId('chef')!, evasion: 0, blockChance: 0 };
  const sim = new Sim([[hero], [rival]], seed, { manual: [0, 1] });
  const [fighter, foe] = sim.fighters;
  Object.assign(fighter, { x: 100, y: 260, targetIdx: foe.idx });
  Object.assign(foe, { x: 225, y: 260, targetIdx: fighter.idx });
  return { sim, fighter, foe };
}

function attack(sim: Sim, fighter: Sim['fighters'][number]) {
  sim.setState(fighter, 'move');
  sim.startAttack(fighter);
  stepFor(sim, fighter.stateDur + .1);
}

function stepFor(sim: Sim, seconds: number) {
  const until = sim.t + seconds;
  while (sim.t < until && !sim.over) sim.step();
}

describe('Zahara form changes', () => {
  it('rolls Quick Change and Grand Illusion independently with repeat forms allowed', () => {
    const rollPair = (seed: number) => {
      const { sim, fighter } = fight('stage-magician', seed);
      fighter.activeCd = 0;
      sim.castActive(fighter);
      const active = fighter.kit.srForm;
      fighter.special = 'ready';
      sim.castSpecial(fighter);
      return [active, fighter.kit.srForm];
    };
    const pairs = Array.from({ length: 18 }, (_, i) => rollPair(i + 1));
    expect(pairs).toEqual(Array.from({ length: 18 }, (_, i) => rollPair(i + 1)));
    expect(new Set(pairs.flat())).toEqual(new Set([1, 2, 3]));
    expect(pairs.some(([active, special]) => active === special)).toBe(true);
    expect(pairs.some(([active, special]) => active !== special)).toBe(true);
  });

  it('primes Mirror evasion on the first clean swing after a roll', () => {
    const seeds = Array.from({ length: 18 }, (_, i) => fight('stage-magician', i + 1));
    const mirror = seeds.find(({ sim, fighter }) => {
      fighter.activeCd = 0;
      sim.castActive(fighter);
      return fighter.kit.srForm === 1;
    })!;
    const { sim, fighter, foe } = mirror;
    const evasion = sim.evasionOf(fighter);
    Object.assign(foe, { x: 225, y: 260, vx: 0, vy: 0 });
    Object.assign(fighter, { vx: 0, vy: 0 });
    attack(sim, fighter);
    expect(sim.evasionOf(fighter)).toBeCloseTo(evasion + .14);
    stepFor(sim, 1.7);
    expect(sim.evasionOf(fighter)).toBeCloseTo(evasion);
    Object.assign(foe, { x: 225, y: 260, vx: 0, vy: 0 });
    attack(sim, fighter);
    expect(sim.evasionOf(fighter)).toBeCloseTo(evasion);
  });

  it('returns to base after the seven-second form expires', () => {
    const { sim, fighter } = fight('stage-magician');
    fighter.activeCd = 0;
    sim.castActive(fighter);
    stepFor(sim, 6.9);
    expect(fighter.kit.srForm).toBeGreaterThan(0);
    stepFor(sim, 0.2);
    expect(fighter.kit.srForm).toBe(0);
  });
});

describe('Tomas forged blades', () => {
  it('cycles Cleaver, Rapier, Greatblade and back to Cleaver', () => {
    const { sim, fighter } = fight('blacksmith');
    const blades: number[] = [];
    for (let i = 0; i < 4; i++) {
      sim.setState(fighter, 'move');
      fighter.activeCd = 0;
      sim.castActive(fighter);
      blades.push(fighter.kit.srBlade);
    }
    expect(blades).toEqual([1, 2, 3, 1]);
  });

  it('keeps a blade for four releases, including swings that miss', () => {
    const { sim, fighter, foe } = fight('blacksmith');
    foe.x = 470;
    fighter.activeCd = 0;
    sim.castActive(fighter);
    for (let i = 0; i < 3; i++) {
      attack(sim, fighter);
      expect(fighter.kit.srBlade).toBe(1);
    }
    attack(sim, fighter);
    // the fourth swing keeps the blade through its own recovery, then he is back on the hammer
    while (fighter.state === 'recover') sim.step();
    sim.step();
    expect(fighter.kit.srBlade).toBe(0);
    expect(foe.hp).toBe(foe.maxHp);
  });

  it('draws the spending swing with its blade: the blade lasts through the fourth recovery, then the hammer returns', () => {
    for (const forged of [1, 2, 3]) {
      const { sim, fighter, foe } = fight('blacksmith');
      foe.x = 470;
      for (let i = 0; i < forged; i++) {
        sim.setState(fighter, 'move');
        fighter.activeCd = 0;
        sim.castActive(fighter);
      }
      expect(fighter.kit.srBlade).toBe(forged);
      for (let i = 0; i < 4; i++) attack(sim, fighter);
      expect(fighter.kit.srBladeSwings).toBe(0);
      expect(fighter.state).toBe('recover');
      expect(fighter.kit.srBlade).toBe(forged);
      while (fighter.state === 'recover') sim.step();
      sim.step();
      expect(fighter.kit.srBlade).toBe(0);
      // the next Field Forge still follows the cycle
      sim.setState(fighter, 'move');
      fighter.activeCd = 0;
      sim.castActive(fighter);
      expect(fighter.kit.srBlade).toBe(forged % 3 + 1);
    }
  });

  it('replays the blade cycle identically from the same seed', () => {
    const run = () => {
      const sim = new Sim([[byId('blacksmith')!], [byId('chef')!]], 17);
      const trace: number[] = [];
      for (let i = 0; i < 60 * 40 && !sim.over; i++) {
        sim.step();
        trace.push(sim.fighters[0].kit.srBlade ?? 0);
      }
      return { trace, check: sim.checkpoint() };
    };
    const a = run(), b = run();
    expect(a.trace).toEqual(b.trace);
    expect(new Set(a.trace)).toEqual(new Set([0, 1, 2, 3]));
    expect(a.check).toEqual(b.check);
  });

  it('uses a short Cleaver and a longer Rapier through normal swing reach', () => {
    const { sim, fighter, foe } = fight('blacksmith');
    foe.x = fighter.x + fighter.def.range + foe.def.radius;
    fighter.activeCd = 0;
    sim.castActive(fighter);
    expect(sim.targetInReach(fighter)).toBe(false);
    sim.setState(fighter, 'move');
    fighter.activeCd = 0;
    sim.castActive(fighter);
    expect(sim.targetInReach(fighter)).toBe(true);
  });

  it('forges the next blade for Masterwork Quench when the held blade expires', () => {
    const { sim, fighter } = fight('blacksmith');
    fighter.activeCd = 0;
    sim.castActive(fighter);
    stepFor(sim, 9);
    expect(fighter.kit.srBlade).toBe(0);
    fighter.special = 'ready';
    sim.castSpecial(fighter);
    expect(fighter.kit.srBlade).toBe(2);
  });
});
