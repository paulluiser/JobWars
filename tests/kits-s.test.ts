import { describe, expect, it } from 'vitest';
import { byId } from '../src/data/roster';
import { Sim } from '../src/sim/sim';
import type { FighterDef } from '../src/sim/types';

const S_TIER = ['train-conductor', 'locksmith', 'architect', 'lighthouse-keeper', 'florist', 'customs-inspector', 'photographer',
  'glassblower', 'choreographer', 'clockmaker', 'perfumer', 'cartographer', 'sound-engineer', 'jeweler', 'pastry-sculptor'];

function duel(id: string, foe: Partial<FighterDef> = {}, gap = 120) {
  const hero = { ...byId(id)!, critChance: 0, accuracy: 1 };
  const rival = { ...byId('chef')!, evasion: 0, blockChance: 0, critChance: 0, ...foe };
  const sim = new Sim([[hero], [rival]], 7, { manual: [0, 1], arenaSize: 900 });
  const [f, b] = sim.fighters;
  Object.assign(f, { x: 300, y: 400, vx: 0, vy: 0, targetIdx: 1, activeCd: 0, attackCd: 99, state: 'move' });
  Object.assign(b, { x: 300 + gap, y: 400, vx: 0, vy: 0, attackCd: 99, activeCd: 99 });
  return { sim, f, b };
}
const run = (sim: Sim, seconds: number) => Array.from({ length: Math.round(seconds * 60) }, () => sim.step()).flat();
const special = (sim: Sim, f: Sim['fighters'][number]) => { sim.setState(f, 'move'); f.special = 'ready'; sim.castSpecial(f); };

describe('S tier kits', () => {
  it.each(S_TIER)('%s: the special lands on a rival standing still', (id) => {
    const { sim, f, b } = duel(id);
    special(sim, f);
    run(sim, 2.5);
    expect(b.hp).toBeLessThan(b.maxHp);
  });

  it.each(S_TIER)('%s: the active does something visible', (id) => {
    const { sim, f, b } = duel(id);
    sim.castActive(f);
    run(sim, .5);
    const placed = sim.hazards.some((h) => h.owner === f.idx);
    const buffed = f.statuses.length > 0;
    run(sim, 2.5);
    const acted = b.hp < b.maxHp || placed || buffed;
    expect(acted).toBe(true);
  });

  it('Signal Post: a red light slows rivals in its lane, and Night Express roots them at the signal', () => {
    const { sim, f, b } = duel('train-conductor', {}, 200);
    sim.castActive(f);
    run(sim, .6);
    expect(sim.has(b, 'slow')).toBe(true);
    special(sim, f);
    run(sim, .5);
    expect(sim.has(b, 'root')).toBe(true);
  });

  it('Pick the Lock: the next swings can’t be blocked and set tumblers', () => {
    const { sim, f, b } = duel('locksmith', { blockChance: 1 });
    sim.castActive(f);
    run(sim, .3);
    const events = [0, 1].flatMap(() => { sim.setState(f, 'move'); sim.forcedSwing(f, b); return run(sim, .25); });
    expect(events.some((e) => e.type === 'blocked' || e.type === 'parry')).toBe(false);
    expect(f.kit.tumblers).toBe(3);
  });

  it('Fog Lamp: a Lit rival can’t dodge Dante’s basic attacks', () => {
    const { sim, f, b } = duel('lighthouse-keeper', { evasion: 1 });
    sim.applyStatus(b, { kind: 'mark', duration: 5 }, f.idx);
    sim.forcedSwing(f, b);
    expect(b.hp).toBeLessThan(b.maxHp);
  });

  it('Floor Plan: crossing the wall slows; Cantilever collapses the room into a stun', () => {
    const { sim, f, b } = duel('architect');
    sim.castActive(f);
    run(sim, .1);
    b.x += 200; // walk out through a wall
    run(sim, .05);
    expect(sim.has(b, 'slow')).toBe(true);
    b.x -= 200;
    run(sim, 1.2);
    special(sim, f);
    run(sim, 1.15);
    expect(b.state).toBe('stun');
  });

  it('Inspection Gate: a rival crossing it loses a buff to Imani', () => {
    const { sim, f, b } = duel('customs-inspector', {}, 240);
    sim.applyStatus(b, { kind: 'haste', duration: 6 }, b.idx);
    sim.castActive(f);
    run(sim, .1);
    b.x = f.x + 60; // walks through the gate
    run(sim, .05);
    expect(sim.has(b, 'haste')).toBe(false);
    expect(sim.has(f, 'haste')).toBe(true);
  });

  it('Wind the Spring: the key unwinds after 2.5 s and staggers', () => {
    const { sim, f, b } = duel('clockmaker');
    sim.castActive(f);
    run(sim, 2.4);
    expect(b.hp).toBe(b.maxHp);
    const events = run(sim, .2);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(events).toContainEqual(expect.objectContaining({ type: 'note', text: 'SPRUNG!' }));
  });

  it('Feedback Loop: breaking a speaker cuts the loop short', () => {
    const full = duel('sound-engineer');
    special(full.sim, full.f);
    run(full.sim, 2.5);
    const cut = duel('sound-engineer');
    special(cut.sim, cut.f);
    run(cut.sim, .7);
    cut.sim.hazards.find((h) => h.kind === 'speaker')!.data.hp = 0;
    run(cut.sim, 1.8);
    expect(cut.b.hp).toBeGreaterThan(full.b.hp);
  });

  it('Photo Finish develops a print: the next basic hits crit', () => {
    const { sim, f, b } = duel('photographer');
    special(sim, f);
    run(sim, 1.1);
    expect(f.kit.prints).toBe(2);
    sim.setState(f, 'move');
    sim.forcedSwing(f, b);
    expect(f.kit.prints).toBe(1);
  });
});
