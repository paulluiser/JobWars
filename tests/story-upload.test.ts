import { afterEach, expect, it, vi } from 'vitest';
import { saveProgress, setStoryAccount } from '../src/modes/story';

const state = vi.hoisted(() => ({
  user: null as { id: string } | null,
  listener: () => {},
  fail: true,
  uploads: 0,
  holdUpload: null as null | (() => Promise<{ error: null }>),
  uploaded: [] as unknown[],
}));

vi.mock('../src/auth/client', () => ({
  get authUser() { return state.user; },
  onAccountChange: (listener: () => void) => { state.listener = listener; },
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
      upsert: async (value: unknown) => {
        state.uploads++;
        state.uploaded.push(value);
        return state.holdUpload ? state.holdUpload() : { error: state.fail ? { message: 'offline' } : null };
      },
    }),
  },
}));

afterEach(() => {
  setStoryAccount(null);
  state.user = null;
  state.fail = true;
  state.uploads = 0;
  state.uploaded = [];
  state.holdUpload = null;
  vi.unstubAllGlobals();
});

it('marks guest migration complete only after upload succeeds', async () => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } });
  saveProgress({ stars: { '1-1': 2 }, best: {}, unlocked: ['chef'] });
  const { startStorySync } = await import('../src/auth/storySync');
  startStorySync();
  state.user = { id: 'alice' };
  state.listener();
  await vi.waitFor(() => expect(state.uploads).toBe(1));
  expect(values.has('storyProgress:migrated:alice')).toBe(false);
  state.fail = false;
  saveProgress({ stars: {}, best: {}, unlocked: ['chef'] });
  await vi.waitFor(() => expect(values.get('storyProgress:migrated:alice')).toBe('1'));
  expect(JSON.parse(values.get('storyProgress:alice')!).stars).toEqual({ '1-1': 2 });
});

it('keeps a newer local save made during an upload and sends it to the cloud', async () => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  });
  let finishUpload!: () => void;
  state.fail = false;
  state.holdUpload = () => new Promise((resolve) => {
    finishUpload = () => resolve({ error: null });
  });
  const { startStorySync } = await import('../src/auth/storySync');
  startStorySync();
  state.user = { id: 'alice' };
  state.listener();
  await vi.waitFor(() => expect(state.uploads).toBe(1));

  saveProgress({ stars: { '1-1': 3 }, best: { '1-1': 20 }, unlocked: ['chef'] });
  finishUpload();
  await vi.waitFor(() => expect(state.uploads).toBe(2));
  expect(JSON.parse(values.get('storyProgress:alice')!).stars).toEqual({ '1-1': 3 });
  expect(JSON.parse(values.get('storyProgress:alice')!).best).toEqual({ '1-1': 20 });
  expect((state.uploaded[1] as { progress: { stars: Record<string, number> } }).progress.stars).toEqual({ '1-1': 3 });
  state.holdUpload = null;
  finishUpload();
});
