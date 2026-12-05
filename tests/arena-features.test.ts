import { describe, expect, it } from 'vitest';
import { byId } from '../src/data/roster';
import { Sim } from '../src/sim/sim';
import { ARENA_TRAITS } from '../src/data/arenaTraits';
import type { ArenaId } from '../src/data/arenas';
import type { Fighter } from '../src/sim/types';
import { arenaFeaturesAt, type ArenaFeature } from '../src/sim/arenaFeatures';
import { featureDirection } from '../src/render/arenaFeatures';

const chef = byId('chef')!;
function start(arena?: ArenaId) {
  const sim = new Sim([[chef], [chef]], 42, { arena, manual: [0, 1], arenaSize: 600 });
  const [a, b] = sim.fighters;
  Object.assign(a, { x: 150, y: 150, vx: 0, vy: 0 });
  Object.assign(b, { x: 450, y: 450, vx: 0, vy: 0 });
  return { sim, a, b };
}

function goUntil(sim: Sim, kind: string, phase: string) {
  for (let i = 0; i < 780; i++) {
    const feature = sim.arenaFeatures.find(f => f.kind === kind && f.phase === phase);
    if (feature) return feature;
    sim.step();
  }
  throw new Error('Missing arena phase: ' + kind + ' ' + phase);
}

function setAt(f: Fighter, point: { x: number; y: number }) {
  Object.assign(f, { x: point.x, y: point.y, vx: 0, vy: 0 });
}

describe('interactive arenas', () => {
  it.each([
    ['market', 'crate'], ['downtown', 'spray'], ['construction', 'barrier'], ['hospital', 'heal'],
    ['city-hall', 'bollard'], ['farm-harbour', 'bale'], ['theatre', 'spotlight'], ['orbit-deck', 'lift'],
  ] as const)('activates the imported %s mechanic after warning', (arena, kind) => {
    const { sim } = start(arena);
    expect(goUntil(sim, kind, 'warning').progress).toBe(0);
    expect(goUntil(sim, kind, 'active').progress).toBe(0);
  });

  it('heals nearby fighters at the recovery station and applies airborne in low gravity', () => {
    const hospital = start('hospital');
    const station = goUntil(hospital.sim, 'heal', 'warning');
    setAt(hospital.a, station);
    hospital.a.hp -= 150;
    const injured = hospital.a.hp;
    goUntil(hospital.sim, 'heal', 'active');
    for (let frame = 0; frame < 90; frame++) hospital.sim.step();
    expect(hospital.a.hp).toBeGreaterThan(injured);

    const orbit = start('orbit-deck');
    setAt(orbit.a, goUntil(orbit.sim, 'lift', 'warning'));
    goUntil(orbit.sim, 'lift', 'active');
    expect(orbit.sim.has(orbit.a, 'airborne')).toBe(true);
  });
  it('publishes eighteen distinct deterministic traits with a warning and an active phase', () => {
    expect(Object.keys(ARENA_TRAITS)).toHaveLength(18);
    const kinds = new Set();
    for (const arena of Object.keys(ARENA_TRAITS) as ArenaId[]) {
      const { sim } = start(arena);
      const { sim: second } = start(arena);
      for (let i = 0; i < 600; i++) {
        sim.step();
        second.step();
        expect(sim.arenaFeatures).toEqual(second.arenaFeatures);
        for (const feature of sim.arenaFeatures) {
          expect(feature.x).toBeGreaterThanOrEqual(0);
          expect(feature.x).toBeLessThanOrEqual(sim.arenaSize);
          expect(feature.progress).toBeGreaterThanOrEqual(0);
          expect(feature.progress).toBeLessThanOrEqual(1);
          kinds.add(feature.kind);
        }
      }
      expect(sim.checkpoint()).toBe(second.checkpoint());
    }
    expect(kinds.size).toBe(18);
  });

  it('modifies fighter power by role without changing a legacy arena', () => {
    const { sim, a } = start('meteor-basin');
    const trait = ARENA_TRAITS['meteor-basin']!;
    a.def = { ...a.def, role: trait.favored! };
    expect(sim.atkOf(a, 100)).toBeCloseTo(108);
    a.def = { ...a.def, role: trait.hindered! };
    expect(sim.atkOf(a, 100)).toBeCloseTo(92);
    const market = start('market');
    market.a.def = { ...market.a.def, role: trait.hindered! };
    expect(market.sim.atkOf(market.a, 100)).toBe(100);
    expect(market.sim.arenaFeatures).toEqual([]);
  });

  it('hits fighters once inside a meteor marker and leaves outsiders unharmed', () => {
    const { sim, a, b } = start('meteor-basin');
    const target = goUntil(sim, 'meteor', 'warning');
    setAt(a, target);
    setAt(b, { x: 40, y: 555 });
    const hp = a.hp;
    goUntil(sim, 'meteor', 'active');
    expect(a.hp).toBeLessThan(hp);
    const after = a.hp;
    for (let i = 0; i < 10; i++) sim.step();
    expect(a.hp).toBe(after);
    expect(b.hp).toBe(b.maxHp);
  });

  it('turns a cracked glass patch into impassable terrain', () => {
    const { sim, a } = start('glassworks');
    const fracture = goUntil(sim, 'fracture', 'active');
    setAt(a, fracture);
    sim.step();
    expect(Math.hypot(a.x - fracture.x, a.y - fracture.y)).toBeGreaterThanOrEqual(fracture.radius + a.def.radius - 0.001);
  });

  it('slows movement on tidal flats relative to the normal floor', () => {
    const { sim, a } = start('tidal-docks');
    const flats = goUntil(sim, 'sticky', 'active');
    const legacy = start();
    setAt(a, flats);
    setAt(legacy.a, flats);
    sim.setManualInput(0, { x: 1, y: 0, buttons: 0 });
    legacy.sim.setManualInput(0, { x: 1, y: 0, buttons: 0 });
    for (let i = 0; i < 10; i++) {
      sim.step();
      legacy.sim.step();
    }
    expect(a.x).toBeLessThan(legacy.a.x);
  });
});

it('moves the train through the lane and damages a fighter only once per pass', () => {
  const { sim, a, b } = start('rail-yard');
  const marker = goUntil(sim, 'rail', 'warning');
  setAt(a, { x: sim.arenaSize / 2, y: marker.y });
  setAt(b, { x: 500, y: marker.y + 130 });
  goUntil(sim, 'rail', 'active');
  expect(a.hp).toBe(a.maxHp);
  for (let i = 0; i < 45; i++) sim.step();
  expect(a.hp).toBe(a.maxHp - Math.round(a.maxHp * .1));
  expect(b.hp).toBe(b.maxHp);
});

it('keeps all terrain timing paused during a cinematic, then resumes it', () => {
  const duel = start('kilnworks');
  const warning = goUntil(duel.sim, 'steam', 'warning');
  duel.sim.beginCinematic(duel.a, duel.b, 8);
  for (let i = 0; i < 8; i++) duel.sim.step();
  expect(duel.sim.arenaFeatures[0]).toEqual(warning);
  duel.sim.step();
  expect(duel.sim.arenaFeatures[0].progress).toBeGreaterThan(warning.progress);
});

it('points the Job Fair crate warning where the crate travels', () => {
  for (let seed = 1; seed < 40; seed++) {
    let warning: ArenaFeature | undefined;
    for (let tick = 0; tick < 2000 && !warning; tick++)
      warning = arenaFeaturesAt('market', seed, tick, 600).find(f => f.phase === 'warning');
    const id = warning!.id;
    let rest: ArenaFeature | undefined;
    for (let tick = 0; tick < 3000; tick++) {
      const f = arenaFeaturesAt('market', seed, tick, 600).find(f => f.id === id && f.phase === 'active' && f.progress >= .2);
      if (f) { rest = f; break; }
    }
    expect(Math.sign(rest!.x - warning!.x)).toBe(featureDirection(warning!));
  }
});

it('places solid map objects clear of hero turrets and moves new hero objects off active ones', () => {
  const { sim } = start('quarry');
  const preview = goUntil(sim, 'rubble', 'warning');
  // a fresh match with a turret parked on the first rockfall site
  const second = start('quarry');
  second.sim.spawnHazard({ kind: 'turret', owner: 0, x: preview.x, y: preview.y, vx: 0, vy: 0, r: 30, life: 99, solid: true });
  const moved = goUntil(second.sim, 'rubble', 'warning');
  const turret = second.sim.hazards[0];
  expect(Math.hypot(moved.x - turret.x, moved.y - turret.y)).toBeGreaterThanOrEqual(moved.radius + turret.r);

  const glass = start('glassworks');
  const crack = goUntil(glass.sim, 'fracture', 'active');
  const wall = glass.sim.spawnHazard({ kind: 'wall', owner: 0, x: crack.x, y: crack.y, vx: 0, vy: 0, r: 20, life: 5, solid: true });
  expect(Math.hypot(wall.x - crack.x, wall.y - crack.y)).toBeGreaterThanOrEqual(crack.radius + wall.r - 1e-6);
});

it('checks the entire rolling-crate lane and skips a cycle with no clear route', () => {
  const normal = start('market');
  const warning = goUntil(normal.sim, 'crate', 'warning');
  const calls: { x: number; y: number }[] = [];
  const placement = {
    chosen: new Map<number, number>(),
    clear: (_point: { x: number; y: number }, _radius: number, from?: { x: number; y: number }) => {
      if (from) calls.push(from);
      return false;
    },
  };
  expect(arenaFeaturesAt('market', normal.sim.seed, normal.sim.combatTick, normal.sim.arenaSize, placement)).toEqual([]);
  expect(calls).toHaveLength(7);
  expect(calls[0].x).toBeCloseTo(warning.x);
});
