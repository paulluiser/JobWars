import { expect, it } from 'vitest';
import { LIVE_GAP, nextLiveCue, specialPresentation } from '../src/ui/cutscene';

it('shows a full first special, a short repeat, and a short cue during live play', () => {
  expect(specialPresentation('full', 1, false)).toBe('full');
  expect(specialPresentation('full', 2, false)).toBe('short');
  expect(specialPresentation('full', 1, true)).toBe('short');
  expect(specialPresentation('short', 1, false)).toBe('short');
  expect(specialPresentation('off', 1, true)).toBe('off');
});

it('plays queued live cues in order and drops ones that waited too long', () => {
  const queue = [{ at: 0, n: 1 }, { at: 1, n: 2 }, { at: 3, n: 3 }];
  expect(nextLiveCue(queue, 3)?.n).toBe(2); // the first waited 3 s: dropped
  expect(nextLiveCue(queue, 3 + LIVE_GAP)?.n).toBe(3);
  expect(nextLiveCue(queue, 4)).toBeUndefined();
});
