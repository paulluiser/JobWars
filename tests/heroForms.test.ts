import { describe, expect, it } from 'vitest';
import { byId } from '../src/data/roster';
import { redoFxShown } from '../src/render/redoKit';
import { formPoseFallback, mechPose, redoVariant, specialKitFrame, srVariant } from '../src/render/srArt';
import { Sim } from '../src/sim/sim';
import type { Fighter } from '../src/sim/types';

// The sprite a transformed hero draws comes from sim state only (src/render/srArt.ts), so a replay or a PvP client
// shows the same weapon, mount and animals as the live fight.

function duel(id: string, seed = 21) {
  const sim = new Sim([[{ ...byId(id)!, critChance: 0 }], [{ ...byId('chef')!, evasion: 0, blockChance: 0 }]], seed, { manual: [0, 1], arenaSize: 700 });
  const [hero, foe] = sim.fighters;
  Object.assign(hero, { x: 200, y: 350, vx: 0, vy: 0, targetIdx: foe.idx });
  Object.assign(foe, { x: 420, y: 350, vx: 0, vy: 0 });
  return { sim, hero, foe };
}
const hold = (sim: Sim, foe: Fighter, ticks: number) => { for (let i = 0; i < ticks; i++) { foe.attackCd = 9; foe.activeCd = 9; sim.step(); } };

describe('Aveline · Royal Guard mount', () => {
  it('mounts on Mount Up, shows the mounted form, and dismounts with a banner after 6 s', () => {
    const { sim, hero, foe } = duel('royal-guard');
    sim.setState(hero, 'move');
    hero.activeCd = 0;
    sim.castActive(hero);
    expect(hero.kit.srMounted).toBe(1);
    expect(srVariant(hero)).toBe('mounted');
    hold(sim, foe, 60 * 3);
    expect(redoVariant(hero, sim.t)).toBe('mounted');
    hold(sim, foe, 60 * 3 + 5);
    expect(hero.kit.srMounted).toBe(0);
    expect(srVariant(hero)).toBeUndefined();
    expect(sim.hazards.some(h => h.kind === 'sr-banner' && !h.dead)).toBe(true);
  });

  it('rides through the whole Royal Charge: the special strip never shows her on foot', () => {
    const { sim, hero, foe } = duel('royal-guard');
    Object.assign(hero, { special: 'ready', rage: 100 });
    sim.castSpecial(hero);
    const cells = new Set<number | undefined>();
    for (let i = 0; i < 120 && hero.state === 'cast'; i++) {
      expect(hero.kit.srMounted).toBe(1);
      const frame = Math.min(5, Math.floor(hero.stateT / Math.max(.01, hero.stateDur) * 6));
      cells.add(specialKitFrame(hero, frame));
      hold(sim, foe, 1);
    }
    // cells 0 and 1 of her strip are drawn on foot
    expect([...cells].every(cell => cell !== undefined && cell >= 2)).toBe(true);
  });

  it('a heavy stun ends the ride', () => {
    const { sim, hero, foe } = duel('royal-guard');
    sim.setState(hero, 'move');
    hero.activeCd = 0;
    sim.castActive(hero);
    hold(sim, foe, 30);
    sim.applyStun(hero, 1, foe.idx);
    hold(sim, foe, 2);
    expect(hero.kit.srMounted).toBe(0);
  });
});

describe('Tomas · Blacksmith blades', () => {
  it('Masterwork Quench plays the blade form, never the hammer strip', () => {
    const { sim, hero } = duel('blacksmith');
    Object.assign(hero, { special: 'ready', rage: 100 });
    sim.castSpecial(hero);
    expect(hero.kit.srBlade).toBe(1);
    expect(srVariant(hero)).toBe('cleaver');
    expect(specialKitFrame(hero, 2)).toBeUndefined();
    hero.kit.srBlade = 0;
    expect(specialKitFrame(hero, 2)).toBe(2);
  });

  it('a form sheet missing a cell falls back inside the form, not to the base body', () => {
    // the greatblade sheet has no hit frames; the rapier sheet has no special frames
    const greatblade = { 'stunned': 'gb-stunned', 'block': 'gb-block' };
    expect(formPoseFallback(greatblade, 'hit-light')).toBe('gb-stunned');
    const rapier = { 'charge-hold': 'r-hold', 'charge-release': 'r-release' };
    expect(formPoseFallback(rapier, 'special-ready')).toBe('r-hold');
    expect(formPoseFallback(rapier, 'special-cast')).toBe('r-release');
    expect(formPoseFallback(undefined, 'special-cast')).toBeUndefined();
  });
});

describe('Calder · Zookeeper animals are drawn once', () => {
  it('his body strip and effect strips never draw the animals the sim spawns as actors', () => {
    const { hero } = duel('zookeeper');
    expect([0, 1, 2, 3, 4, 5].map(frame => specialKitFrame(hero, frame))).toEqual([0, 1, 2, 2, 5, 5]);
    for (const name of ['active-2', 'active-3', 'active-4', 'active-5', 'special-1', 'special-2', 'special-3']) {
      expect(redoFxShown('zookeeper', name), name).toBe(false);
    }
    expect(redoFxShown('zookeeper', 'special-ground')).toBe(true);
    expect(redoFxShown('chef', 'special-1')).toBe(true);
  });
});

it('keeps Joe in suited poses from the first tick through the full six-second special', () => {
  const { sim, hero, foe } = duel('mechanic');
  hero.special = 'ready';
  sim.castSpecial(hero);
  expect(hero.kit.mechUntil - sim.t).toBe(6);
  expect(redoVariant(hero, sim.t)).toBe('mech');

  const frames = { 'idle-1': 'suit idle', 'charge-hold': 'suit braced', 'mech-in-3': 'suit revealed',
    'special-ready': 'unsuited', 'active-cast': 'unsuited', 'ko-down': 'unsuited' };
  expect(mechPose(frames, 'special-ready')).toBe('suit braced');
  expect(mechPose(frames, 'special-cast')).toBe('suit revealed');
  expect(mechPose(frames, 'active-cast')).toBe('suit idle');
  expect(mechPose(frames, 'ko-down')).toBe('suit idle');
  hold(sim, foe, 359);
  expect(redoVariant(hero, sim.t)).toBe('mech');
  hold(sim, foe, 2);
  expect(redoVariant(hero, sim.t)).toBeUndefined();
});
