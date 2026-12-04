import { expect, it } from 'vitest';
import { byId } from '../src/data/roster';
import { Sim } from '../src/sim/sim';
import { ACTIVE, SPECIAL } from '../src/sim/manual';

function fight(id: string, guard = 0) {
  const hero = byId(id)!;
  expect(hero, id).toBeDefined();
  const foe = { ...byId('chef')!, evasion: 0, blockChance: guard };
  const sim = new Sim([[hero], [foe]], 427, { manual: [0, 1], arenaSize: 700 });
  const [a, b] = sim.fighters;
  Object.assign(a, { x: 250, y: 350, face: 0, targetIdx: b.idx, special: 'ready', rage: 100, activeCd: 0 });
  Object.assign(b, { x: 365, y: 350, face: Math.PI });
  return { sim, a, b };
}

const step = (sim: Sim, ticks: number) => Array.from({ length: ticks }, () => sim.step()).flat();

it('dives untargetably, then emerges at the warning even if the rival leaves it', () => {
  const { sim, a, b } = fight('deep-sea-diver');
  sim.setManualInput(0, { x: 0, y: 0, buttons: ACTIVE });
  step(sim, 15);
  expect(sim.untargetable(a)).toBe(true);
  expect(sim.damage(a, 100, b.idx)).toBe(0);
  const warning = step(sim, 15).find(e => e.type === 'areaWarning');
  expect(warning?.type).toBe('areaWarning');
  b.y = 560;
  step(sim, 35);
  expect(sim.untargetable(a)).toBe(false);
  expect(a.y).toBeCloseTo(350);
  expect(b.hp).toBe(b.maxHp);
});

it.each(['deep-sea-diver', 'beekeeper', 'butcher', 'zookeeper', 'mentalist'])(
  '%s runs its special in a deterministic hold without advancing combat clocks',
  id => {
    const run = () => {
      const { sim, a, b } = fight(id);
      sim.setManualInput(0, { x: 0, y: 0, buttons: SPECIAL });
      for (let t = 0; t < 90 && !sim.cinematic; t++) sim.step();
      expect(sim.cinematic?.a).toBe(a.idx);
      const time = sim.t;
      const cooldown = b.activeCd;
      const tick = sim.tick;
      expect(step(sim, 4)).toEqual([]);
      expect(sim.tick).toBe(tick + 4);
      expect(sim.t).toBe(time);
      expect(b.activeCd).toBe(cooldown);
      step(sim, 140);
      expect(sim.cinematic).toBeNull();
      return sim.checkpoint();
    };
    expect(run()).toBe(run());
  },
);

it.each(['deep-sea-diver', 'butcher', 'mentalist'])('%s confirms on a moving target with full guard and evasion', id => {
  const { sim, a, b } = fight(id, 1);
  b.def = { ...b.def, evasion: 1 };
  sim.castSpecial(a);
  sim.setManualInput(1, { x: 0, y: 1, buttons: 0 });
  const hp = b.hp;
  const events = step(sim, 120);
  expect(events.some(e => e.type === 'cinematic')).toBe(true);
  expect(b.hp).toBeLessThan(hp);
  expect(events.some(e => e.type === 'blocked' || e.type === 'dodge')).toBe(false);
});

it('lets a rival destroy the Beekeeper hive and stops its launched swarm', () => {
  const { sim, a, b } = fight('beekeeper');
  a.kit.ssrHoney = 1;
  sim.castActive(a);
  step(sim, 33);
  const hive = sim.hazards.find(h => h.data.hp)!;
  expect(hive).toBeDefined();
  expect(a.kit.ssrHoney).toBe(0);
  Object.assign(b, { x: hive.x - 75, y: hive.y });
  b.def = { ...b.def, atk: 10000 };
  sim.startAttack(b);
  step(sim, 25);
  expect(sim.hazards.some(h => h.data.hive === hive.id)).toBe(false);
});

it('returns both Butcher blades and readies Clean Catch', () => {
  const { sim, a } = fight('butcher');
  sim.castActive(a);
  step(sim, 22);
  expect(sim.hazards).toHaveLength(2);
  expect(sim.hazards[0].data.bend).not.toBe(sim.hazards[1].data.bend);
  step(sim, 75);
  expect(a.kit.ssrCatch).toBe(1);
});

it('calls the rhino at range and a single damaging gorilla ground slam up close when the schedule does not match', () => {
  const { sim, a, b } = fight('zookeeper');
  a.kit.ssrFeeding = 1; // the gorilla is due, the rhino is called
  Object.assign(b, { x: 560 });
  sim.castActive(a);
  expect(step(sim, 70).some(e => e.type === 'hit' && e.a === a.idx && e.b === b.idx)).toBe(true);
  expect(a.kit.ssrFeeding).toBe(0);
  sim.setState(a, 'move');
  a.activeCd = 0;
  Object.assign(b, { x: 365, y: 350, vx: 0, vy: 0 });
  const hp = b.hp;
  a.kit.ssrFeeding = 0; // the rhino is due, the gorilla is called
  sim.castActive(a);
  const events = step(sim, 80);
  expect(events).toContainEqual(expect.objectContaining({ type: 'areaWarning', a: a.idx }));
  expect(events.filter(e => e.type === 'hit' && e.a === a.idx && e.b === b.idx)).toHaveLength(1);
  expect(b.hp).toBeLessThan(hp);
  expect(a.kit.ssrFeeding).toBe(1);
});

it('Grand Parade deploys the gorilla as an attacker', () => {
  const { sim, a } = fight('zookeeper');
  sim.castSpecial(a);
  let gorilla;
  for (let tick = 0; tick < 180 && !gorilla; tick++) {
    sim.step();
    gorilla = sim.hazards.find(h => h.owner === a.idx && h.data.actor === 7);
  }
  expect(gorilla?.data.power).toBeGreaterThan(0);
  expect(gorilla?.data.screen).toBeUndefined();
});

it('Calder spawns exactly the animals each cast calls for, and every one leaves (repeated casts, KO, replay)', () => {
  const animals = (sim: Sim, owner: number) => sim.hazards.filter(h => h.kind === 'ssr-actor' && h.owner === owner);
  const cast = (special: boolean, feeding: number, range: number) => {
    const { sim, a, b } = fight('zookeeper');
    const born = new Map<number, number>();
    const log: number[][] = [];
    // three casts in a row: no animal is spawned twice and none outlives its run
    for (let i = 0; i < 3; i++) {
      Object.assign(b, { x: 250 + range, y: 350, vx: 0, vy: 0 });
      sim.setState(a, 'move');
      a.kit.ssrFeeding = feeding;
      if (special) Object.assign(a, { special: 'ready', rage: 100 });
      else a.activeCd = 0;
      if (special) sim.castSpecial(a); else sim.castActive(a);
      const kinds: number[] = [];
      for (let t = 0; t < 240; t++) {
        b.attackCd = 9;
        sim.step();
        Object.assign(b, { x: 250 + range, y: 350 });
        for (const h of animals(sim, a.idx)) if (!born.has(h.id)) { born.set(h.id, sim.tick); kinds.push(h.data.actor); }
      }
      expect(animals(sim, a.idx).filter(h => !h.dead)).toHaveLength(0);
      log.push(kinds.sort());
    }
    return log;
  };
  // rhino 6, gorilla 7, macaw 8. Off schedule: one animal; on schedule (Stampede): it charges twice, one after the other
  expect(cast(false, 1, 330)[0]).toEqual([6]);
  expect(cast(false, 0, 330)[0]).toEqual([6, 6]);
  expect(cast(false, 0, 120)[0]).toEqual([7]);
  expect(cast(false, 1, 120)[0]).toEqual([7, 7]);
  // Grand Parade: one rhino, one macaw, one gorilla per cast, every cast
  expect(cast(true, 0, 200)).toEqual([[6, 7, 8], [6, 7, 8], [6, 7, 8]]);

  // a KO ends Calder's animals with him
  const { sim, a, b } = fight('zookeeper');
  sim.castSpecial(a);
  for (let t = 0; t < 120 && !animals(sim, a.idx).some(h => !h.dead); t++) sim.step();
  expect(animals(sim, a.idx).some(h => !h.dead)).toBe(true);
  a.hp = 1;
  sim.skillHit(b, a, 5, { sure: true });
  expect(sim.alive(a)).toBe(false);
  expect(animals(sim, a.idx).filter(h => !h.dead)).toHaveLength(0);

  // a replay re-simulates the same animals with the same ids at the same ticks
  const run = () => {
    const replay = new Sim([[byId('zookeeper')!], [byId('chef')!]], 31);
    const seen = new Map<number, string>();
    for (let t = 0; t < 60 * 30 && !replay.over; t++) {
      replay.step();
      for (const h of animals(replay, 0)) if (!seen.has(h.id)) seen.set(h.id, `${h.data.actor}@${replay.tick}`);
    }
    return [...seen];
  };
  const first = run();
  expect(first.length).toBeGreaterThan(0);
  expect(run()).toEqual(first);
});

it('uses the controlled fighter’s swing against an ally without spending their rage', () => {
  const { a, b } = fight('mentalist');
  const sim = new Sim([[a.def], [{ ...b.def, accuracy: 1 }, b.def]], 27, { manual: [0, 1], arenaSize: 700 });
  const [caster, victim, ally] = sim.fighters;
  Object.assign(caster, { x: 250, y: 350, targetIdx: victim.idx, special: 'ready', rage: 100 });
  Object.assign(victim, { x: 365, y: 350, rage: 35 });
  Object.assign(ally, { x: 505, y: 350 });
  sim.castSpecial(caster);
  for (let i = 0; i < 120 && (!sim.cinematic || sim.cinematic.frame < 23); i++) sim.step();
  expect(sim.cinematic?.frame).toBe(23);
  expect(victim.stats.swings).toBe(1);
  expect(victim.rage).toBeGreaterThanOrEqual(35);
  expect(victim.stats.specials).toBe(0);
  expect(ally.hp).toBeLessThan(ally.maxHp);
});

it('preserves knockout when a lethal Brief Override lands', () => {
  const { sim, a, b } = fight('mentalist');
  a.kit.ssrMarked = b.idx;
  a.kit.ssrMarkedUntil = 5;
  b.hp = 1;
  sim.castActive(a);
  step(sim, 45);
  expect(b.state).toBe('ko');
  expect(sim.winner).toBe(a.team);
});

it('preserves knockout when a cinematic finisher reflects lethal damage', () => {
  const { sim, a, b } = fight('deep-sea-diver');
  b.aug = { ...b.aug, reflectSkill: 1 };
  sim.castSpecial(a);
  for (let i = 0; i < 60 && !sim.cinematic; i++) sim.step();
  expect(sim.cinematic).toBeTruthy();
  a.hp = 1;
  step(sim, 60);
  expect(a.state).toBe('ko');
  expect(sim.winner).toBe(b.team);
});
