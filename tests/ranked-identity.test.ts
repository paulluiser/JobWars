import { afterEach, describe, expect, it, vi } from 'vitest';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: (table: string) => ({
    select: () => ({ eq: () => ({ single: async () => ({
      data: table === 'pvp_ratings' ? { mmr: 1200 } : { display_name: 'Server Name' }, error: null,
    }) }) }),
  }) }),
}));

afterEach(() => vi.unstubAllGlobals());

describe('ranked identity', () => {
  it('uses verified Supabase claims and server owned profile data', async () => {
    const { rankedIdentity } = await import('../workers/ranked');
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const jwk = { ...await exportJWK(publicKey), kid: 'test-key', alg: 'RS256', use: 'sig' };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'content-type': 'application/json' } })));
    const env = { SUPABASE_URL: 'https://ranked-test.supabase.co', SUPABASE_SECRET_KEY: 'test-secret' };
    const sign = (issuer = env.SUPABASE_URL + '/auth/v1', audience = 'authenticated', exp = Math.floor(Date.now() / 1000) + 60) =>
      new SignJWT({ role: 'authenticated' }).setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
        .setIssuer(issuer).setAudience(audience).setSubject('5ac018c5-233e-4da6-a62a-2d5a9f450cc7').setExpirationTime(exp).sign(privateKey);
    const valid = await sign();
    expect(await rankedIdentity(valid, env)).toEqual({ userId: '5ac018c5-233e-4da6-a62a-2d5a9f450cc7', mmr: 1200, tier: 3, name: 'Server Name' });
    await expect(rankedIdentity(await sign('https://other.supabase.co/auth/v1'), env)).rejects.toThrow();
    await expect(rankedIdentity(await sign(undefined, 'anon'), env)).rejects.toThrow();
    await expect(rankedIdentity(await sign(undefined, undefined, Math.floor(Date.now() / 1000) - 10), env)).rejects.toThrow();
    const parts = valid.split('.');
    parts[2] = (parts[2][0] === 'a' ? 'b' : 'a') + parts[2].slice(1);
    await expect(rankedIdentity(parts.join('.'), env)).rejects.toThrow();
  });
});
