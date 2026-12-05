import { describe, expect, it } from 'vitest';
import { STATUS_EFFECTS, statusInfo, statusBadges } from '../src/ui/combatStatus';
import { DAMAGE_SOURCES, damageColor, CRIT_COLOR } from '../src/render/fx';

describe('combat readability', () => {
  it('every buff and debuff explains itself', () => {
    for (const kind of STATUS_EFFECTS) {
      const info = statusInfo(kind);
      expect(info.description.length, kind).toBeGreaterThan(10);
      expect(info.label, kind).toBeTruthy();
    }
  });

  it('status badges are tappable buttons that name their effect', () => {
    const { html } = statusBadges({ statuses: [{ kind: 'burn', stacks: 1 }, { kind: 'haste', stacks: 1 }], state: 'move' } as never, 4);
    expect(html).toContain('data-status="burn"');
    expect(html).toContain('<button');
  });

  it('each damage source has its own colour and crits are gold', () => {
    const colors = DAMAGE_SOURCES.map(s => damageColor(s, false));
    expect(new Set(colors).size).toBe(colors.length);
    expect(colors).not.toContain(CRIT_COLOR);
    for (const s of DAMAGE_SOURCES) expect(damageColor(s, true)).toBe(CRIT_COLOR);
  });
});
