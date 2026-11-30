import { expect, test, vi } from 'vitest';
import { skillPose } from '../src/render/skillSheet';
import { byId } from '../src/data/roster';
import { Sim } from '../src/sim/sim';

test('Scythe Sweep pulses only while Rowan is still casting', () => {
  const make = () => {
    const sim = new Sim([[byId('farmer')!], [byId('chef')!]], 26, { manual: [0, 1], arenaSize: 1000 });
    const [rowan, rival] = sim.fighters;
    Object.assign(rowan, { x: 400, y: 400, activeCd: 0, state: 'move', vx: 0, vy: 0 });
    Object.assign(rival, { x: 515, y: 400, state: 'move', vx: 0, vy: 0 });
    sim.castActive(rowan);
    return { sim, rowan };
  };
  const play = ({ sim }: ReturnType<typeof make>) => Array.from({length: 90}, () => sim.step()).flat()
    .filter(e => e.type === 'fx' && e.prop === 'scythe-spin');
  expect(play(make())).toHaveLength(3);
  const interrupted = make();
  interrupted.sim.applyStun(interrupted.rowan, .6);
  expect(play(interrupted)).toHaveLength(0);
});

test('Hook & Reel sends the lure only after the cast windup', () => {
  const sim = new Sim([[byId('fisher')!], [byId('chef')!]], 36, { manual: [0, 1], arenaSize: 1000 });
  const [finn, rival] = sim.fighters;
  Object.assign(finn, { x: 400, y: 400, activeCd: 0, state: 'move', vx: 0, vy: 0 });
  Object.assign(rival, { x: 700, y: 400, state: 'move', vx: 0, vy: 0 });
  sim.castActive(finn);
  expect(sim.hazards).toHaveLength(0);
  for (let tick = 0; tick < 4; tick++) sim.step();
  expect(sim.hazards).toHaveLength(0);
  for (let tick = 0; tick < 6; tick++) sim.step();
  expect(sim.hazards.filter(h => h.kind === 'hook')).toHaveLength(1);
});

test('High-Pressure Hose flags an out-of-range pulse as falling short', () => {
  const sim = new Sim([[byId('firefighter')!], [byId('chef')!]], 36, { manual: [0, 1], arenaSize: 1000 });
  const [rafa, rival] = sim.fighters;
  Object.assign(rafa, { x: 220, y: 400, activeCd: 0, state: 'move', vx: 0, vy: 0 });
  Object.assign(rival, { x: 760, y: 400, state: 'move', vx: 0, vy: 0 });
  sim.castActive(rafa);
  const pulses = Array.from({ length: 25 }, () => sim.step()).flat().filter(e => e.type === 'fx' && e.fx === 'stream');
  expect(pulses).toHaveLength(1);
  expect(pulses[0]).toMatchObject({ prop: 'short' });
  expect(rival.hp).toBe(rival.maxHp);
});

test('a supplemental cast pose follows the real release and clears on interruption', () => {
  const sim = new Sim([[byId('blacksmith')!], [byId('chef')!]], 48);
  const [tomas] = sim.fighters;
  Object.assign(tomas, { state: 'move', activeCd: 0 });
  expect(skillPose(tomas, 0, 0, 0)).toBeUndefined();
  sim.castActive(tomas);
  expect(skillPose(tomas, 0, 0, 0)).toBe('active-ready');
  tomas.stateT = .22;
  expect(skillPose(tomas, .22, 0, 0)).toBe('active-release');
  sim.applyStun(tomas, .6);
  expect(skillPose(tomas, .22, 0, 0)).toBeUndefined();
});

test('Flight Corridor keeps both warning and sweep aligned to the captured lane', () => {
  const sim = new Sim([[byId('drone-operator')!], [byId('chef')!]], 19, { manual: [0, 1], arenaSize: 1000 });
  const [tiago, rival] = sim.fighters;
  Object.assign(tiago, { x: 300, y: 400, targetIdx: 1, special: 'ready' });
  Object.assign(rival, { x: 520, y: 400 });
  const emitted = vi.spyOn(sim, 'emit');
  sim.castSpecial(tiago);
  expect(emitted).toHaveBeenCalledWith({
    type: 'skillLane', a: 0, from: { x: 300, y: 400 }, to: { x: 520, y: 400 },
    width: 53, duration: .48, impact: false,
  });
  Object.assign(rival, { x: 540, y: 700 });
  const events = Array.from({ length: 60 }, () => sim.step()).flat();
  const sweeps = events.filter(e => e.type === 'skillLane' && e.impact);
  expect(sweeps).toMatchObject([
    { from: { x: 300, y: 400 }, to: { x: 520, y: 400 }, width: 53 },
    { from: { x: 300, y: 400 }, to: { x: 520, y: 400 }, width: 75 },
  ]);
  expect(rival.hp).toBe(rival.maxHp);
});
