import { expect, it } from 'vitest';
import { ROSTER } from '../src/data/roster';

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
  const standard = ROSTER.filter((fighter) => !fighter.premium);
  const names = (fighters: typeof ROSTER) => fighters.flatMap((fighter) =>
    [fighter.passive.name, fighter.active.name, fighter.special.name].map((name) => name.toLowerCase()));
  expect(premium).toHaveLength(30);
  expect(standard).toHaveLength(30);
  expect(new Set(names(premium)).size).toBe(90);
  const standardNames = new Set(names(standard));
  expect(names(premium).filter((name) => standardNames.has(name))).toEqual([]);
});
