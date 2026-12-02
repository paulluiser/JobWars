import { authUser, onAccountChange, supabase } from './client';
import { loadProfile, type Profile } from '../modes/mmr';

const baseline = (): Profile => ({ mmr: 1000, peak: 1000, wins: 0, losses: 0, draws: 0, history: [] });
let accountProfile: Profile | null = null;
export let ratingError = '';
const listeners = new Set<() => void>();
export function onRatingChange(listener: () => void) { listeners.add(listener); }

export function currentProfile(): Profile {
  return authUser ? accountProfile ?? baseline() : loadProfile();
}

export async function refreshRating() {
  const id = authUser?.id;
  if (!supabase || !id) return;
  const [rating, matches] = await Promise.all([
    supabase.from('pvp_ratings').select('mmr,peak,wins,losses,draws').eq('user_id', id).single(),
    supabase.from('pvp_match_participants').select('before_mmr,after_mmr,opponent_mmr,result,created_at,pvp_matches(mode)').eq('user_id', id).order('created_at', { ascending: false }).limit(30),
  ]);
  if (authUser?.id !== id) return;
  if (rating.error || matches.error) { ratingError = rating.error?.message ?? matches.error?.message ?? 'Could not load rating.'; return; }
  ratingError = '';
  const r = rating.data;
  accountProfile = {
    mmr: r.mmr, peak: r.peak, wins: r.wins, losses: r.losses, draws: r.draws,
    history: (matches.data ?? []).map((m) => {
      const match = m.pvp_matches as { mode: string } | { mode: string }[] | null;
      return {
        at: new Date(m.created_at).getTime(), mode: (Array.isArray(match) ? match[0]?.mode : match?.mode) ?? 'classic1',
        result: m.result as 'W' | 'L' | 'D', delta: m.after_mmr - m.before_mmr, opp: m.opponent_mmr,
      };
    }),
  };
  for (const listener of listeners) listener();
}

export function startRating() {
  onAccountChange(() => {
    accountProfile = null;
    ratingError = '';
    void refreshRating();
  });
}
