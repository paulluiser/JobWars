import { afterEach, describe, expect, it, vi } from 'vitest';
import { isRankedPvp, loadProfile, recordResult, roomMatchId } from '../src/modes/mmr';

afterEach(() => vi.unstubAllGlobals());

describe('match rating receipts', () => {
  it('reports the applied change when a loss reaches the rating floor', () => {
    let stored = JSON.stringify({ mmr: 4, wins: 0, losses: 0, draws: 0, peak: 4, history: [] });
    vi.stubGlobal('localStorage', { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } });
    expect(recordResult(0, 0, 'classic1')).toEqual({ before: 4, after: 0 });
    expect(loadProfile().history[0].delta).toBe(-4);
  });
});

describe('ranked result idempotency', () => {
  const stubStore = () => {
    let stored: string | null = null;
    vi.stubGlobal('localStorage', { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } });
  };

  it('applies a match once, however often its result arrives', () => {
    stubStore();
    const id = roomMatchId('ABCD', 3, 777);
    const first = recordResult(1000, 1, 'classic1', id);
    expect(first.before).toBe(1000);
    expect(first.after).toBeGreaterThan(1000);
    // a repeated result message, a reconnect that replays the result phase, a re-rendered report
    expect(recordResult(1000, 1, 'classic1', id)).toEqual(first);
    expect(recordResult(1200, 0, 'classic1', id)).toEqual(first);
    const profile = loadProfile();
    expect(profile.mmr).toBe(first.after);
    expect(profile.wins).toBe(1);
    expect(profile.losses).toBe(0);
    expect(profile.history).toHaveLength(1);
  });

  it('applies the next match of the same room separately', () => {
    stubStore();
    const a = recordResult(1000, 1, 'classic1', roomMatchId('ABCD', 1, 11));
    const b = recordResult(1000, 0, 'classic1', roomMatchId('ABCD', 2, 12));
    expect(b.before).toBe(a.after);
    expect(loadProfile()).toMatchObject({ wins: 1, losses: 1, mmr: b.after });
  });

  it('keeps ranked and unranked modes apart', () => {
    expect(isRankedPvp('classic1')).toBe(true);
    expect(isRankedPvp('gacha2')).toBe(true);
    expect(isRankedPvp('royaleClassic')).toBe(false);
    expect(isRankedPvp('manual1')).toBe(false);
  });
});
