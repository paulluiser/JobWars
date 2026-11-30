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

it('gives every special a distinct positive charge time', () => {
  const times = ROSTER.map((fighter) => fighter.special.cooldown);
  expect(Math.min(...times)).toBeGreaterThan(0);
  expect(new Set(times).size).toBe(ROSTER.length);
});

it('adds 20 premium jobs with 60 skill names distinct from the original roster', () => {
  const premium = ROSTER.filter((fighter) => fighter.premium);
  const standard = ROSTER.filter((fighter) => !fighter.premium);
  const names = (fighters: typeof ROSTER) => fighters.flatMap((fighter) =>
    [fighter.passive.name, fighter.active.name, fighter.special.name].map((name) => name.toLowerCase()));
  expect(premium).toHaveLength(20);
  expect(standard).toHaveLength(30);
  expect(new Set(names(premium)).size).toBe(60);
  const standardNames = new Set(names(standard));
  expect(names(premium).filter((name) => standardNames.has(name))).toEqual([]);
});
