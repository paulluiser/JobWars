import { expect, it } from 'vitest';
import { followUpFallback, IDLE_BEAT, IDLE_SPEED, redoPose, type RedoCue } from '../src/render/motionPose';

const cue = (o: Partial<RedoCue>): RedoCue => ({
  state: 'move', elapsed: 0, duration: 0, casting: null, speed: 0, dashSpeed: 500, stride: 0, time: 0,
  heavyRelease: false, heavyHit: false, dodging: false, blocking: false, knocked: false, gettingUp: false,
  celebrating: false, intro: false, ...o,
});

it('picks a drawn frame for every fighter state and view event', () => {
  expect(redoPose(cue({}))).toBe('idle-1');
  expect(redoPose(cue({ time: .8 }))).toBe('idle-2');
  expect(redoPose(cue({ speed: 200, stride: Math.PI }))).toBe('run-3');
  expect(redoPose(cue({ speed: 900 }))).toBe('dash');
  expect(redoPose(cue({ state: 'windup' }))).toBe('attack-windup');
  expect(redoPose(cue({ state: 'recover', elapsed: .05 }))).toBe('attack-strike');
  expect(redoPose(cue({ state: 'recover', elapsed: .12 }))).toBe('attack-follow');
  expect(redoPose(cue({ state: 'recover', elapsed: .1, heavyRelease: true }))).toBe('charge-release');
  expect(redoPose(cue({ state: 'charge' }))).toBe('charge-hold');
  expect(redoPose(cue({ state: 'stagger', heavyHit: true }))).toBe('hit-heavy');
  expect(redoPose(cue({ state: 'stagger' }))).toBe('hit-light');
  expect(redoPose(cue({ state: 'stun' }))).toBe('stunned');
  expect(redoPose(cue({ state: 'cast', casting: 'special', elapsed: .1, duration: 1 }))).toBe('special-ready');
  expect(redoPose(cue({ state: 'cast', casting: 'active', elapsed: .9, duration: 1 }))).toBe('active-cast');
  expect(redoPose(cue({ dodging: true }))).toBe('dodge');
  expect(redoPose(cue({ blocking: true }))).toBe('block');
  expect(redoPose(cue({ knocked: true }))).toBe('knockdown');
  expect(redoPose(cue({ gettingUp: true }))).toBe('get-up');
  expect(redoPose(cue({ celebrating: true }))).toBe('victory');
  expect(redoPose(cue({ intro: true }))).toBe('intro');
});

it('shows the opening strike, the second wind-up, then the follow-up release', () => {
  expect(redoPose(cue({ state: 'recover', elapsed: .03, duration: .18, followUpPhase: 1 }))).toBe('attack-strike');
  expect(redoPose(cue({ state: 'recover', elapsed: .11, duration: .18, followUpPhase: 1 }))).toBe('attack-windup');
  expect(redoPose(cue({ state: 'recover', elapsed: .11, duration: .28, heavyRelease: true, followUpPhase: 1 }))).toBe('charge-hold');
  expect(redoPose(cue({ state: 'recover', elapsed: .03, duration: .18, followUpPhase: 2 }))).toBe('attack-strike');
  expect(redoPose(cue({ state: 'recover', elapsed: .03, duration: .25, followUpPhase: 2, heavyRelease: true }))).toBe('charge-release');
  expect(redoPose(cue({ state: 'recover', elapsed: .17, duration: .18, followUpPhase: 2 }))).toBe('attack-recover');
});

it('uses a drawn sibling for a rejected follow-up frame', () => {
  const frames = { 'attack-follow': 'follow', 'attack-recover': 'recover', 'charge-hold': 'charge' };
  expect(followUpFallback(frames, 'attack-windup')).toBe('charge');
  expect(followUpFallback(frames, 'attack-strike')).toBe('follow');
  expect(followUpFallback(frames, 'charge-release')).toBe('follow');
});

it('starts the idle loop on its first drawing and keeps idle the lowest priority', () => {
  expect(redoPose(cue({ time: .8, idleT: 0 }))).toBe('idle-1');
  expect(redoPose(cue({ time: .1, idleT: IDLE_BEAT + .01 }))).toBe('idle-2');
  expect(redoPose(cue({ speed: IDLE_SPEED, stride: 0, idleT: 1 }))).toBe('run-1');
  for (const o of [{ celebrating: true }, { intro: true }, { dodging: true }, { blocking: true }, { knocked: true },
    { state: 'stagger' as const }, { state: 'windup' as const }, { state: 'cast' as const, casting: 'special' as const }, { state: 'ko' as const }])
    expect(redoPose(cue({ idleT: 0, ...o }))).not.toMatch(/^idle-/);
});
