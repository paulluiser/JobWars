import { expect, test } from 'vitest';
import { byId } from '../src/data/roster';
import { BUFFS, DEBUFFS } from '../src/sim/types';
import { Sim } from '../src/sim/sim';
import { statusBadges } from '../src/ui/combatStatus';

test('every combat status has an icon and crowded markers prioritize harmful effects', () => {
  const job = byId('chef')!;
  const [fighter] = new Sim([[job], [job]], 21).fighters;
  fighter.statuses = [...BUFFS, ...DEBUFFS].map(kind => ({ kind, stacks: 1, remaining: 2, sourceIdx: 0, tickTimer: 0, value: 1 }));
  fighter.state = 'stun';
  const all = statusBadges(fighter, Infinity).html;
  expect(all.match(/<svg /g)).toHaveLength(BUFFS.length + DEBUFFS.length + 1);
  const compact = statusBadges(fighter, 2).html;
  expect(compact.match(/<svg /g)).toHaveLength(2);
  expect(compact).toContain('aria-label="Stunned"');
  expect(compact).toContain('aria-label="Spicy"');
  expect(compact).toContain(`+${BUFFS.length + DEBUFFS.length - 1}`);
  expect(compact).not.toContain('aria-label="Poison"');
});
