import { describe, expect, it } from 'vitest';
import { byId } from '../src/data/roster';
import { DEFAULT_ARENA, INTERACTIVE_ARENAS, SELECTABLE_ARENAS, randomArena, resolveMatchArena } from '../src/data/arenas';
import { simulate } from '../src/modes/tournament';
import { roomSimulation } from '../src/net/roomSim';

const lineups = [['chef'], ['nurse']];

describe('interactive arena match construction', () => {
  it('randomizes across exactly the selectable pack and keeps unmarked links neutral', () => {
    const jobs = lineups.flat();
    const seeds = Array.from({ length: 100 }, (_, i) => i + 1);
    const draws = seeds.map(seed => randomArena(seed));
    const interactive = new Set<string>(INTERACTIVE_ARENAS);
    expect(draws).toEqual(seeds.map(seed => randomArena(seed)));
    expect(draws.some(id => interactive.has(id))).toBe(true);
    expect(draws.every(id => interactive.has(id))).toBe(true);
    expect(new Set(draws).size).toBe(11);
    expect(resolveMatchArena(undefined, jobs, 3)).toBe(DEFAULT_ARENA);
    for (const retired of ['glassworks', 'rail-yard', 'sky-garden', 'meteor-basin', 'frost-vault', 'clockwork-court', 'fungal-grotto'] as const) {
      expect(SELECTABLE_ARENAS.map(([id]) => id)).not.toContain(retired);
      expect(draws).not.toContain(retired);
      expect(resolveMatchArena(retired, jobs, 3)).toBe(DEFAULT_ARENA);
    }
  });

  it('carries the room arena into authoritative and browser room simulations', () => {
    const match = { seed: 3, mode: 'classic1' as const, arena: 'meteor-basin' as const, lineups, log: [] };
    const first = roomSimulation(match);
    const second = roomSimulation(match);
    expect(first.opts.arena).toBe('meteor-basin');
    for (let i = 0; i < 300; i++) {
      first.step();
      second.step();
    }
    expect(first.checkpoint()).toBe(second.checkpoint());
  });

  it('simulates a skipped tournament match on the selected arena', () => {
    const match = { a: lineups[0], b: lineups[1], winner: null, seed: 3 };
    expect(simulate(match, id => byId(id)!, 'tidal-docks').opts.arena).toBe('tidal-docks');
  });
});
