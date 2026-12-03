import type { Fighter } from '../sim/types';

const forms = ['mirror', 'ember', 'silk'];
const blades = ['cleaver', 'rapier', 'greatblade'];

/** Visual variant names also match the processed motion sheets. */
export function srVariant(f: Fighter) {
  if (f.kit.srMounted) return 'mounted';
  if (f.kit.srForm) return forms[f.kit.srForm - 1];
  if (f.kit.srBlade) return blades[f.kit.srBlade - 1];
}

/** The existing kit state also drives the sprite redo's additional transformations. */
export function redoVariant(f: Fighter, now: number) {
  const kit = f.kit;
  if ((kit.mechUntil ?? 0) > now) return 'mech';
  if ((kit.hydeUntil ?? 0) > now) return 'monster';
  if ((kit.s2MacheteUntil ?? 0) > now) return 'machete';
  if ((kit.s2SuitUntil ?? 0) > now) return 'suit';
  if (f.def.id === 'gunsmith' && f.state === 'cast' && f.casting === 'active' && f.stateT >= .15) {
    return ['', 'shotgun', 'rifle'][Math.max(0, (kit.s2Gun ?? 1) - 1)] || undefined;
  }
  return srVariant(f);
}
