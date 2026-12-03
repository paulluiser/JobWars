import { expect, it } from 'vitest';
import { FrameBlend, nextOfflineSpeed, playbackRate, stripFrameIndex } from '../src/render/playback';
import { availableRedoPose } from '../src/render/motionPose';

it('holds the snapped position until simulation advances, then resumes interpolation', () => {
  const blend = new FrameBlend();
  expect(blend.local(12, .3, true)).toBe(1);
  expect(blend.local(12, .2, false)).toBe(1);
  expect(blend.local(13, .2, false)).toBe(.2);
});

it('keeps the authored time slots of missing strip cells', () => {
  const slots = [true, false, true, true];
  expect(stripFrameIndex(slots, .30)).toBe(0);
  expect(stripFrameIndex(slots, .60)).toBe(2);
  expect(stripFrameIndex(slots, .85)).toBe(3);
  expect(stripFrameIndex([false, true], 0)).toBe(1);
});

it('keeps missing cast art in the same action', () => {
  expect(availableRedoPose({ 'active-ready': 'ready' }, 'active-cast')).toBe('ready');
});

it('cycles offline speeds and keeps synchronized play at normal playback', () => {
  expect(nextOfflineSpeed(1)).toBe(.85);
  expect(nextOfflineSpeed(.85)).toBe(.7);
  expect(playbackRate(.7, true, false)).toBe(1);
  expect(playbackRate(.7, false, false)).toBe(.7);
  expect(playbackRate(.7, false, true)).toBe(.4);
});
