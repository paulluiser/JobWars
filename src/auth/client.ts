import { createClient, type User } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null;
export let authUser: User | null = null;
export let authReady = !supabase;
export let recoveryMode = false;
export function clearRecoveryMode() { recoveryMode = false; }
const listeners = new Set<() => void>();

export function onAccountChange(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function changed(user: User | null) {
  authUser = user;
  authReady = true;
  for (const listener of listeners) listener();
}

export async function startAuth() {
  if (!supabase) return;
  supabase.auth.onAuthStateChange((event, session) => {
    // Supabase callbacks must not await another Supabase request.
    if (event === 'PASSWORD_RECOVERY') recoveryMode = true;
    setTimeout(() => changed(session?.user ?? null), 0);
  });
  const { data } = await supabase.auth.getSession();
  changed(data.session?.user ?? null);
}

export async function accessToken() {
  if (!supabase || !authUser) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error || data.session?.user.id !== authUser.id) return null;
  return data.session.access_token;
}
