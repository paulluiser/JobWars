import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadProfile, recordResult } from '../src/modes/mmr';

afterEach(() => vi.unstubAllGlobals());

describe('match rating receipts', () => {
  it('reports the applied change when a loss reaches the rating floor', () => {
    let stored = JSON.stringify({ mmr: 4, wins: 0, losses: 0, draws: 0, peak: 4, history: [] });
    vi.stubGlobal('localStorage', { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } });
    expect(recordResult(0, 0, 'classic1')).toEqual({ before: 4, after: 0 });
    expect(loadProfile().history[0].delta).toBe(-4);
  });
});
