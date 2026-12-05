import { DEBUFFS, type Fighter, type StatusKind } from '../sim/types';

type Effect = StatusKind | 'stun';
const icons: Record<Effect, readonly [label: string, path: string, description?: string]> = {
  poison: ['Poison', 'M8 2c2 3 4 5 4 8a4 4 0 0 1-8 0c0-3 2-5 4-8Zm-1 9h2', 'Loses 1.5% max HP per second per stack (up to 5 stacks).'],
  burn: ['Burn', 'M9 2c1 5 5 5 5 8a6 6 0 0 1-12 0c0-3 2-4 3-5l1 3 3-6Zm-3 11 2-4 2 4', 'Loses 2% max HP per second and receives 30% less healing. Water puts it out.'],
  bleed: ['Bleed', 'M8 2c1 3 4 6 4 9a4 4 0 0 1-8 0c0-3 3-6 4-9Z', 'Loses 1.2% max HP per second per stack (up to 3 stacks).'],
  slow: ['Slowed', 'M3 7h10l-2 4H5L3 7Zm4-4 2 2m-6 8h10', 'Moves slower.'],
  wet: ['Wet', 'M4 2c1 2 3 4 3 6a3 3 0 0 1-6 0c0-2 2-4 3-6Zm7 4c1 2 3 4 3 6a3 3 0 0 1-6 0c0-2 2-4 3-6Z', 'Moves 15% slower and can be chained by electric skills. Puts out burns.'],
  blind: ['Blinded', 'M1 8s3-4 7-4 7 4 7 4-3 4-7 4-7-4-7-4Zm2-5 10 10', 'Basic attacks miss far more often.'],
  root: ['Rooted', 'M3 2v6l5 3 5-3V2M8 3v11m-5 0 5-3 5 3', 'Stuck in place: can barely move and cannot be knocked back.'],
  silence: ['Silenced', 'M2 6h3l4-3v10l-4-3H2V6Zm9 0 4 4m0-4-4 4', 'Cannot use skills or the special.'],
  disarm: ['Disarmed', 'm3 13 7-7m-5 1 4 4m2-8 2 2m-2 0 2-2M2 2l12 12', 'Cannot make basic attacks.'],
  weaken: ['Weakened', 'M8 2v11m-4-4 4 4 4-4M3 3h2m6 0h2', 'Deals less damage.'],
  armorBreak: ['Armor break', 'M8 2l6 2v4c0 3-2 5-6 7-4-2-6-4-6-7V4l6-2Zm1 1-3 5 4 1-2 5', 'Defense is reduced, so every hit lands harder.'],
  sleep: ['Asleep', 'M3 3h7L3 9h7m0 1h4l-4 4h4', 'Cannot act. The next hit wakes them and deals 50% extra damage.'],
  confuse: ['Confused', 'M5 5a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3h.1', 'Attacks miss more often and movement jerks in random directions.'],
  charm: ['Charmed', 'M8 14 2 8C-1 4 5 1 8 5c3-4 9-1 6 3Z', 'Drifts toward the caster and cannot make basic attacks.'],
  glitch: ['Glitched', 'M2 2h5v5H2zm7 2h5v5H9zm-3 6h5v4H6z', 'Attacks 30% slower.'],
  mark: ['Marked', 'M8 2v3m0 6v3M2 8h3m6 0h3M5 5h6v6H5z', 'Takes extra damage from the hero who marked them.'],
  stun: ['Stunned', 'm8 1 2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z', 'Cannot move or act until it wears off.'],
  spicy: ['Spicy', 'M12 2c1 1 1 2 0 3M4 12c5 2 10-2 8-7-3-3-4 1-4 2s-1 3-4 5Z', 'Deals 20% more damage.'],
  hearty: ['Hearty', 'M8 14 2 8C-1 4 5 1 8 5c3-4 9-1 6 3ZM6 8h4m-2-2v4', 'Defense is raised by 20%.'],
  light: ['Light', 'M2 14 12 3m2-1C8 1 4 5 5 11c6 1 10-3 9-9ZM5 11l5-1', 'Moves and attacks 20% faster.'],
  lifeSupport: ['Life support', 'M5 2h6l3 3v8H2V5l3-3Zm0 6h6m-3-3v6', 'Cannot drop below 1 HP while it lasts.'],
  shield: ['Shield', 'M8 2l6 2v4c0 3-2 5-6 7-4-2-6-4-6-7V4l6-2Z', 'Absorbs incoming damage before HP is lost.'],
  haste: ['Haste', 'm2 4 4 4-4 4m6-8 4 4-4 4', 'Attacks 30% faster.'],
  empower: ['Power up', 'M8 14V3M4 7l4-4 4 4M3 13h2m6 0h2', 'Deals more damage.'],
  fortify: ['Fortified', 'M2 3h12v10H2zM2 8h12M6 3v5m4 0v5', 'Defense is raised by 50%.'],
  superArmor: ['Super armor', 'm5 3-3 3 2 3 2-1v6h4V8l2 1 2-3-3-3-3 2-3-2Z', 'Cannot be staggered, stunned by hits, or knocked back.'],
  invuln: ['Invulnerable', 'm8 1 6 7-6 7-6-7Zm0 4v6m-3-3h6', 'Takes no damage.'],
  airborne: ['Airborne', 'M8 2v11M5 5l3-3 3 3M1 9l4 2m10-2-4 2', 'Up in the air: the next basic attack against them misses.'],
};

export function statusBadges(fighter: Fighter, limit: number) {
  const statuses = fighter.statuses.map(({ kind, stacks }) => ({ kind: kind as Effect, stacks }));
  if (fighter.state === 'stun') statuses.unshift({ kind: 'stun', stacks: 1 });
  const harmful = ({ kind }: { kind: Effect }) => kind === 'stun' || DEBUFFS.includes(kind);
  const debuffs = statuses.filter(harmful);
  const buffs = statuses.filter(status => !harmful(status));
  // Keep a helpful effect visible even when two or more debuffs fill the compact row.
  const ordered = limit >= 2 && buffs.length && debuffs.length >= limit
    ? [...debuffs.slice(0, limit - 1), buffs[0], ...debuffs.slice(limit - 1), ...buffs.slice(1)]
    : [...debuffs, ...buffs];
  const labels = ordered.map(({ kind, stacks }) => icons[kind][0] + (stacks > 1 ? ` ×${stacks}` : ''));
  return {
    html: ordered.slice(0, limit).map(({ kind, stacks }, i) => {
      const [, path] = icons[kind];
      const tone = harmful({ kind }) ? 'harmful' : 'helpful';
      return `<button type="button" class="status-badge ${tone}" data-status="${kind}" aria-label="${labels[i]}" title="${labels[i]}"><svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>${stacks > 1 ? `<b>${stacks}</b>` : ''}</button>`;
    }).join('') + (ordered.length > limit ? `<button type="button" class="status-more" data-status-more="${ordered.slice(limit).map(s => s.kind).join(' ')}" title="${labels.slice(limit).join(', ')}">+${ordered.length - limit}</button>` : ''),
  };
}

export type StatusEffect = Effect;
export const isHarmful = (kind: Effect) => kind === 'stun' || DEBUFFS.includes(kind);

/** Name, plain description and icon of a buff or debuff, for the tap-to-explain panel. */
export function statusInfo(kind: Effect) {
  const [label, path, description = ''] = icons[kind];
  return {
    label, description, harmful: isHarmful(kind),
    icon: `<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`,
    path,
  };
}

export const STATUS_EFFECTS = Object.keys(icons) as Effect[];
