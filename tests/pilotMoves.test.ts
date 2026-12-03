import { expect, it } from 'vitest';
import { byId } from '../src/data/roster';
import { pilotCastPose, PILOT_MOVES } from '../src/sim/pilotMoves';
import { Sim } from '../src/sim/sim';

it('aligns each pilot pose with its gameplay contact time', () => {
  expect(pilotCastPose('chef', .12)).toBe('active-ready');
  expect(pilotCastPose('chef', PILOT_MOVES.chef.contact)).toBe('active-cast');
  expect(pilotCastPose('firefighter', PILOT_MOVES.firefighter.pulses[0])).toBe('hose-hold');
  expect(pilotCastPose('firefighter', PILOT_MOVES.firefighter.pulses.at(-1)!)).toBe('hose-finish');
  expect(pilotCastPose('stage-magician', PILOT_MOVES['stage-magician'].contact)).toBe('active-cast');
});

it('resolves Chef’s flare-up as a distinct second hit with time to interrupt it', () => {
  const chef = { ...byId('chef')!, accuracy: 1 };
  const foe = { ...byId('doctor')!, evasion: 0 };
  const run = (interrupt: boolean) => {
    const sim = new Sim([[chef], [foe]], 7, { manual: [0, 1] });
    const [a, b] = sim.fighters;
    a.x = 210; b.x = 290; a.y = b.y = 260;
    sim.setState(b, 'stun', 3);
    sim.applyStatus(b, { kind: 'burn', duration: 2 }, a.idx);
    const hits: number[] = [];
    a.activeCd = 0;
    a.targetIdx = b.idx;
    sim.castActive(a);
    for (let i = 0; i < 50; i++) {
      for (const event of sim.step()) if (event.type === 'hit' && event.a === a.idx && event.skill) hits.push(sim.t);
      if (interrupt && hits.length === 1) sim.setState(a, 'stun', 1);
    }
    return hits;
  };
  const clean = run(false);
  expect(clean).toHaveLength(2);
  expect(clean[1] - clean[0]).toBeCloseTo(PILOT_MOVES.chef.follow - PILOT_MOVES.chef.contact, 1);
  expect(run(true)).toHaveLength(1);
});

it.each(['firefighter', 'stage-magician'] as const)('emits %s’s authored combat beats', id => {
  const sim = new Sim([[byId(id)!], [byId('doctor')!]], 8, { manual: [0, 1] });
  const [a, b] = sim.fighters;
  a.x = 210; b.x = 290; a.y = b.y = 260;
  a.activeCd = 0;
  sim.castActive(a);
  const beats: number[] = [];
  for (let tick = 0; tick < 85; tick++) for (const e of sim.step()) {
    if (e.type === 'fx' && e.a === a.idx &&
        (id === 'firefighter' ? e.fx === 'stream' : e.fx === 'premium-active')) beats.push(sim.t);
  }
  if (id === 'firefighter') {
    expect(beats).toHaveLength(6);
    expect(beats[5] - beats[0]).toBeCloseTo(1.04, 1);
  } else {
    expect(beats).toHaveLength(2);
    expect(beats[1] - beats[0]).toBeCloseTo(.16, 1);
  }
});
