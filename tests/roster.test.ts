import { expect, it } from 'vitest';
import { attackStyle, rangedAttack } from '../src/data/attackStyles';
import { byId, COMMON_ROSTER, ROSTER } from '../src/data/roster';
import { tierOf } from '../src/ui/tiers';

it('gives every job a unique personal display name', () => {
  const names = ROSTER.map((fighter) => {
    expect(fighter.displayName, fighter.id).toEqual(expect.stringMatching(/\S/));
    expect(fighter.displayName, fighter.id).not.toBe(fighter.name);
    return fighter.displayName.toLowerCase();
  });
  expect(new Set(names).size).toBe(ROSTER.length);
});

it('gives no special a cooldown: specials are ready whenever rage is full', () => {
  for (const fighter of ROSTER) expect(fighter.special, fighter.id).not.toHaveProperty('cooldown');
});

it('includes 30 expanded-roster jobs with 90 skill names distinct from the original roster', () => {
  const premium = ROSTER.filter((fighter) => fighter.premium);
  const names = (fighters: typeof ROSTER) => fighters.flatMap((fighter) =>
    [fighter.passive.name, fighter.active.name, fighter.special.name].map((name) => name.toLowerCase()));
  expect(premium).toHaveLength(30);
  expect(COMMON_ROSTER).toHaveLength(30);
  expect(new Set(names(premium)).size).toBe(90);
  const standardNames = new Set(names(COMMON_ROSTER));
  expect(names(premium).filter((name) => standardNames.has(name))).toEqual([]);
});

it.each([
  ['deep-sea-diver', 'Tank', false],
  ['beekeeper', 'Controller', true],
  ['butcher', 'Marksman', true],
  ['zookeeper', 'Support', false],
  ['mentalist', 'Controller', true],
] as const)('includes %s as an SSR %s with the intended basic attack range', (id, role, ranged) => {
  const fighter = byId(id);
  expect(fighter).toBeDefined();
  expect(fighter!.role).toBe(role);
  expect(tierOf(fighter!)).toBe('SSR');
  expect(rangedAttack(attackStyle(id).style)).toBe(ranged);
});
