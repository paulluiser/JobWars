import { expect, test } from 'vitest';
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
  expect(pulses).toHaveLength(2);
  for (const pulse of pulses) expect(pulse).toMatchObject({ prop: 'short' });
  expect(rival.hp).toBe(rival.maxHp);
});

test('a supplemental cast pose follows the real release and clears on interruption', () => {
  const sim = new Sim([[byId('firefighter')!], [byId('chef')!]], 48);
  const [fighter] = sim.fighters;
  Object.assign(fighter, { state: 'move', activeCd: 0 });
  expect(skillPose(fighter, 0, 0, 0)).toBeUndefined();
  sim.castActive(fighter);
  expect(skillPose(fighter, 0, 0, 0)).toBe('hose-start');
  fighter.stateT = .23;
  expect(skillPose(fighter, .23, 0, 0)).toBe('hose-recoil');
  sim.applyStun(fighter, .6);
  expect(skillPose(fighter, .23, 0, 0)).toBeUndefined();
});
