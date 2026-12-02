import { afterEach, describe, expect, it, vi } from 'vitest';
import { guestProgress, loadProgress, mergeProgress, saveProgress, setStoryAccount } from '../src/modes/story';

afterEach(() => { setStoryAccount(null); vi.unstubAllGlobals(); });

describe('story save migration', () => {
  it('merges only valid progress using best stars and fastest time', () => {
    expect(mergeProgress(
      { stars: { '1-1': 2, unknown: 3, '1-2': 9 }, best: { '1-1': 40, '1-2': -1 }, unlocked: ['courier', 'bogus'] },
      { stars: { '1-1': 3 }, best: { '1-1': 35, '1-2': Infinity }, unlocked: ['waiter'] },
    )).toEqual({ stars: { '1-1': 3 }, best: { '1-1': 35 }, unlocked: ['chef', 'firefighter', 'nurse', 'courier', 'waiter'] });
  });

  it('keeps guest data separate from each account cache', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } });
    saveProgress({ stars: { '1-1': 2 }, best: {}, unlocked: ['chef'] });
    setStoryAccount('alice');
    expect(loadProgress().stars).toEqual({});
    saveProgress({ stars: { '1-1': 3 }, best: {}, unlocked: ['chef'] });
    setStoryAccount('bob');
    expect(loadProgress().stars).toEqual({});
    expect(guestProgress().stars).toEqual({ '1-1': 2 });
    setStoryAccount('alice');
    expect(loadProgress().stars).toEqual({ '1-1': 3 });
  });
});
