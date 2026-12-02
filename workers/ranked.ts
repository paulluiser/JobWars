import { createClient } from '@supabase/supabase-js';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { normalizeDisplayName } from '../src/net/roomWire';
import { tierOf } from '../src/modes/ranks';

export interface RankedEnv { SUPABASE_URL: string; SUPABASE_SECRET_KEY: string }
export interface RankedIdentity { userId: string; mmr: number; tier: number; name?: string }
const keySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

export function admin(env: RankedEnv) {
  return createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function rankedIdentity(token: string, env: RankedEnv): Promise<RankedIdentity> {
  const issuer = env.SUPABASE_URL.replace(/\/$/, '') + '/auth/v1';
  let jwks = keySets.get(issuer);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks.json'));
    keySets.set(issuer, jwks);
  }
  const { payload } = await jwtVerify(token, jwks, { issuer, audience: 'authenticated' });
  if (payload.role !== 'authenticated' || typeof payload.exp !== 'number' ||
    typeof payload.sub !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(payload.sub)) throw new Error('Invalid account token.');
  const db = admin(env);
  const [rating, profile] = await Promise.all([
    db.from('pvp_ratings').select('mmr').eq('user_id', payload.sub).single(),
    db.from('profiles').select('display_name').eq('user_id', payload.sub).single(),
  ]);
  if (rating.error || profile.error || !Number.isSafeInteger(rating.data?.mmr)) throw new Error('Account rating unavailable.');
  const mmr = rating.data!.mmr as number;
  const name = normalizeDisplayName(profile.data?.display_name) ?? undefined;
  return { userId: payload.sub, mmr, tier: tierOf(mmr), name };
}
