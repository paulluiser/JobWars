import { describe, expect, it } from 'vitest';
import { ROSTER, byId } from '../src/data/roster';
import { followUpFor, HERO_FOLLOW_UPS } from '../src/sim/heroMoves';
import { ATTACK, CHARGE } from '../src/sim/manual';
import { PILOT_MOVES } from '../src/sim/pilotMoves';
import { Sim } from '../src/sim/sim';
import type { SimEvent } from '../src/sim/types';

describe('hero movesets', () => {
  it('gives every remaining hero a unique, bounded follow-up', () => {
    const ids = ROSTER.map(f => f.id).filter(id => !(id in PILOT_MOVES)).sort();
    expect(Object.keys(HERO_FOLLOW_UPS).sort()).toEqual(ids);
    const moves = ids.map(id => followUpFor(id)!);
    expect(new Set(moves.map(move => move.name)).size).toBe(72);
    for (const move of moves) {
      expect(move.hits).toBeGreaterThan(0);
      expect(move.delay).toBeGreaterThanOrEqual(.13);
      expect(move.power).toBeLessThanOrEqual(.6);
    }
  });

  function play(interrupt = false) {
    const def = byId('boxer')!;
    const target = byId('doctor')!;
    const sim = new Sim([[{ ...def, accuracy: 1 }], [{ ...target, evasion: 0, blockChance: 0 }]], 42, { manual: [0, 1] });
    const [a, b] = sim.fighters;
    a.targetIdx = b.idx;
    a.attackCd = 0;
    const move = followUpFor(a.def.id)!;
    const log: SimEvent[] = [];
    a.kit.followUpCount = move.hits - 1;
    a.kit.followUpChainTarget = b.idx + 1;
    a.kit.followUpChainUntil = 12;
    for (let tick = 0; tick < 110; tick++) {
      Object.assign(a, { x: 200, y: 200, vx: 0, vy: 0 });
      Object.assign(b, { x: 245, y: 200, vx: 0, vy: 0 });
      if (tick === 0) sim.setManualInput(a.team, { x: 0, y: 0, buttons: ATTACK });
      const events = sim.step();
      log.push(...events);
      if (interrupt && events.some(e => e.type === 'hit' && e.a === a.idx)) sim.setState(a, 'stun', 1);
    }
    return { log, checkpoint: sim.checkpoint(), move };
  }

  it('uses the normal basic-attack path, emits one follow-up and replays deterministically', () => {
    const { log, move, checkpoint } = play();
    expect(log.filter(e => e.type === 'swing' && e.a === 0)).toHaveLength(2);
    expect(log.filter(e => e.type === 'hit' && e.a === 0)).toHaveLength(2);
    expect(log).toContainEqual(expect.objectContaining({ type: 'note', b: 0, text: move.name }));
    expect(play().checkpoint).toBe(checkpoint);
    expect(play(true).log.filter(e => e.type === 'swing' && e.a === 0)).toHaveLength(1);
  });

  it.each(Object.keys(HERO_FOLLOW_UPS))('%s earns the authored release through combat', (id) => {
    const move = followUpFor(id)!;
    const def = byId(id)!;
    const target = byId('doctor')!;
    const guarding = move.trigger === 'blocked';
    const sim = new Sim([[{ ...def, accuracy: 1 }], [{
      ...target, hp: 100_000, evasion: 0, blockChance: guarding ? 1 : 0, parryShare: 0,
    }]], 42, { manual: [0, 1] });
    const [a, b] = sim.fighters;
    a.targetIdx = b.idx;
    let queuedAt: number | undefined;
    for (let tick = 0; tick < 1000; tick++) {
      Object.assign(a, { x: 200, y: 200, vx: 0, vy: 0 });
      Object.assign(b, { x: 245, y: 200, vx: 0, vy: 0 });
      if (a.state === 'move' && a.attackCd === 0) {
        sim.setManualInput(a.team, { x: 0, y: 0, buttons: move.trigger === 'charged' ? CHARGE : ATTACK });
      }
      const events = sim.step();
      if (a.kit.followUpPhase === 1) queuedAt ??= sim.t;
      if (events.some(e => e.type === 'note' && e.b === a.idx && e.text === move.name)) {
        expect(queuedAt).toBeDefined();
        expect(sim.t - queuedAt!).toBeCloseTo(move.delay, 1);
        expect(a.stateDur).toBe(move.recovery);
        expect(events).toContainEqual(expect.objectContaining({ type: 'swing', a: a.idx, inReach: true }));
        return;
      }
    }
    throw new Error(`${move.name} did not release`);
  });
});
