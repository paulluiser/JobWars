import { authUser, onAccountChange, supabase } from './client';
import { guestProgress, loadProgress, mergeProgress, saveProgress, setStoryAccount } from '../modes/story';

export let storySyncError = '';
let pending = Promise.resolve();
let onChanged = () => {};

async function sync(id: string) {
  if (!supabase || authUser?.id !== id) return;
  const { data, error } = await supabase.from('story_saves').select('version,progress').eq('user_id', id).maybeSingle();
  if (error) { storySyncError = error.message; return; }
  if (data && data.version !== 1) { storySyncError = 'This cloud save uses a newer version of Job Wars.'; return; }
  if (authUser?.id !== id) return;
  const marker = `storyProgress:migrated:${id}`;
  const migrated = localStorage.getItem(marker) === '1';
  const localKey = `storyProgress:${id}`;
  const localBefore = localStorage.getItem(localKey);
  const merged = mergeProgress(data?.progress, loadProgress(), ...(migrated ? [] : [guestProgress()]));
  const { error: writeError } = await supabase.from('story_saves').upsert({ user_id: id, version: 1, progress: merged });
  if (writeError) { storySyncError = writeError.message; return; }
  if (authUser?.id !== id) return;
  storySyncError = '';
  saveProgress(localStorage.getItem(localKey) === localBefore ? merged : mergeProgress(merged, loadProgress()), false);
  if (!migrated) localStorage.setItem(marker, '1');
  onChanged();
}

function enqueue(id: string) {
  pending = pending.then(() => sync(id)).catch((error) => { storySyncError = String(error); });
}

export function startStorySync(changed: () => void = () => {}) {
  onChanged = changed;
  onAccountChange(() => {
    const id = authUser?.id ?? null;
    setStoryAccount(id, id ? () => enqueue(id) : null);
    if (id) enqueue(id);
  });
}
