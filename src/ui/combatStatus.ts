import { DEBUFFS, type Fighter, type StatusKind } from '../sim/types';

type Effect = StatusKind | 'stun';
const icons: Record<Effect, readonly [label: string, path: string]> = {
  poison: ['Poison', 'M8 2c2 3 4 5 4 8a4 4 0 0 1-8 0c0-3 2-5 4-8Zm-1 9h2'],
  burn: ['Burn', 'M9 2c1 5 5 5 5 8a6 6 0 0 1-12 0c0-3 2-4 3-5l1 3 3-6Zm-3 11 2-4 2 4'],
  bleed: ['Bleed', 'M8 2c1 3 4 6 4 9a4 4 0 0 1-8 0c0-3 3-6 4-9Z'],
  slow: ['Slowed', 'M3 7h10l-2 4H5L3 7Zm4-4 2 2m-6 8h10'],
  wet: ['Wet', 'M4 2c1 2 3 4 3 6a3 3 0 0 1-6 0c0-2 2-4 3-6Zm7 4c1 2 3 4 3 6a3 3 0 0 1-6 0c0-2 2-4 3-6Z'],
  blind: ['Blinded', 'M1 8s3-4 7-4 7 4 7 4-3 4-7 4-7-4-7-4Zm2-5 10 10'],
  root: ['Rooted', 'M3 2v6l5 3 5-3V2M8 3v11m-5 0 5-3 5 3'],
  silence: ['Silenced', 'M2 6h3l4-3v10l-4-3H2V6Zm9 0 4 4m0-4-4 4'],
  disarm: ['Disarmed', 'm3 13 7-7m-5 1 4 4m2-8 2 2m-2 0 2-2M2 2l12 12'],
  weaken: ['Weakened', 'M8 2v11m-4-4 4 4 4-4M3 3h2m6 0h2'],
  armorBreak: ['Armor break', 'M8 2l6 2v4c0 3-2 5-6 7-4-2-6-4-6-7V4l6-2Zm1 1-3 5 4 1-2 5'],
  sleep: ['Asleep', 'M3 3h7L3 9h7m0 1h4l-4 4h4'],
  confuse: ['Confused', 'M5 5a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3h.1'],
  charm: ['Charmed', 'M8 14 2 8C-1 4 5 1 8 5c3-4 9-1 6 3Z'],
  glitch: ['Glitched', 'M2 2h5v5H2zm7 2h5v5H9zm-3 6h5v4H6z'],
  mark: ['Marked', 'M8 2v3m0 6v3M2 8h3m6 0h3M5 5h6v6H5z'],
  stun: ['Stunned', 'm8 1 2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z'],
  spicy: ['Spicy', 'M12 2c1 1 1 2 0 3M4 12c5 2 10-2 8-7-3-3-4 1-4 2s-1 3-4 5Z'],
  hearty: ['Hearty', 'M8 14 2 8C-1 4 5 1 8 5c3-4 9-1 6 3ZM6 8h4m-2-2v4'],
  light: ['Light', 'M2 14 12 3m2-1C8 1 4 5 5 11c6 1 10-3 9-9ZM5 11l5-1'],
  lifeSupport: ['Life support', 'M5 2h6l3 3v8H2V5l3-3Zm0 6h6m-3-3v6'],
  shield: ['Shield', 'M8 2l6 2v4c0 3-2 5-6 7-4-2-6-4-6-7V4l6-2Z'],
  haste: ['Haste', 'm2 4 4 4-4 4m6-8 4 4-4 4'],
  empower: ['Power up', 'M8 14V3M4 7l4-4 4 4M3 13h2m6 0h2'],
  fortify: ['Fortified', 'M2 3h12v10H2zM2 8h12M6 3v5m4 0v5'],
  superArmor: ['Super armor', 'm5 3-3 3 2 3 2-1v6h4V8l2 1 2-3-3-3-3 2-3-2Z'],
  invuln: ['Invulnerable', 'm8 1 6 7-6 7-6-7Zm0 4v6m-3-3h6'],
  airborne: ['Airborne', 'M8 2v11M5 5l3-3 3 3M1 9l4 2m10-2-4 2'],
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
      return `<span class="status-badge ${tone}" role="img" aria-label="${labels[i]}" title="${labels[i]}"><svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>${stacks > 1 ? `<b>${stacks}</b>` : ''}</span>`;
    }).join('') + (ordered.length > limit ? `<span class="status-more" title="${labels.slice(limit).join(', ')}">+${ordered.length - limit}</span>` : ''),
  };
}
