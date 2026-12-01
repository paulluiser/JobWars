import type { Fighter } from '../sim/types';

const forms = ['mirror', 'ember', 'silk'];
const blades = ['cleaver', 'rapier', 'greatblade'];

/** Visual variant names also match the processed motion sheets. */
export function srVariant(f: Fighter) {
  if (f.kit.srMounted) return 'mounted';
  if (f.kit.srForm) return forms[f.kit.srForm - 1];
  if (f.kit.srBlade) return blades[f.kit.srBlade - 1];
}
