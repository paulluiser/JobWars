import { expect, it } from 'vitest';
import { specialPresentation } from '../src/ui/cutscene';

it('shows a full first special, a short repeat, and a short cue during live play', () => {
  expect(specialPresentation('full', 1, false)).toBe('full');
  expect(specialPresentation('full', 2, false)).toBe('short');
  expect(specialPresentation('full', 1, true)).toBe('short');
  expect(specialPresentation('short', 1, false)).toBe('short');
  expect(specialPresentation('off', 1, true)).toBe('off');
});
