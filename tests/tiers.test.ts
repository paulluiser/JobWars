import { expect, it } from 'vitest';
import { COMMON_ROSTER, ROSTER } from '../src/data/roster';
import { A_TIER_IDS, B_TIER_IDS, TIERS, tierOf } from '../src/ui/tiers';
import { emptyFilter, matchesFilter } from '../src/ui/rosterFilter';
import { LEVELS } from '../src/modes/story';

const count = (tier: string) => ROSTER.filter((fighter) => tierOf(fighter) === tier).length;

it('splits the roster into 15 B, 15 A and 20 S heroes, with SR, SSR and UR reserved', () => {
  expect(TIERS).toEqual(['B', 'A', 'S', 'SR', 'SSR', 'UR']);
  expect(count('B')).toBe(15);
  expect(count('A')).toBe(15);
  expect(count('S')).toBe(20);
  for (const tier of ['SR', 'SSR', 'UR']) expect(count(tier), tier).toBe(0);
});

it('names every standard hero in exactly one of the B and A lists', () => {
  const standard = COMMON_ROSTER.map((fighter) => fighter.id).sort();
  const listed = [...B_TIER_IDS, ...A_TIER_IDS].sort();
  expect(listed).toEqual(standard);
  expect([...B_TIER_IDS].filter((id) => A_TIER_IDS.has(id))).toEqual([]);
});

it('makes every former premium hero S tier', () => {
  for (const fighter of ROSTER.filter((d) => d.premium)) expect(tierOf(fighter), fighter.id).toBe('S');
});

it('starts Story with B tier heroes and recruits only B tier in chapter 1', () => {
  const chapter1 = LEVELS.filter((level) => level.chapter === 1).flatMap((level) => level.unlocks);
  for (const id of ['chef', 'firefighter', 'nurse', ...chapter1]) expect(B_TIER_IDS.has(id), id).toBe(true);
});

it('combines tier and role filters', () => {
  const filter = { ...emptyFilter(), tier: 'S' as const, role: 'Mage' as const };
  const shown = ROSTER.filter((fighter) => matchesFilter(fighter, filter));
  expect(shown.length).toBeGreaterThan(0);
  for (const fighter of shown) {
    expect(tierOf(fighter)).toBe('S');
    expect(fighter.role).toBe('Mage');
  }
  expect(ROSTER.filter((fighter) => matchesFilter(fighter, emptyFilter()))).toHaveLength(ROSTER.length);
});
