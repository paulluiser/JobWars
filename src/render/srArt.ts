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
  if ((kit.s2MacheteUntil ?? 0) > now) return 'machete';
  if ((kit.s2SuitUntil ?? 0) > now) return 'suit';
  if (f.def.id === 'gunsmith' && f.state === 'cast' && f.casting === 'active' && f.stateT >= .15) {
    return ['', 'shotgun', 'rifle'][Math.max(0, (kit.s2Gun ?? 1) - 1)] || undefined;
  }
  return srVariant(f);
}

/**
 * A form sheet that lost a cell falls back to a nearby frame of the same form, so a transformed hero never flashes
 * back to the base body (Tomas's greatblade has no hit frames; his rapier has no special frames). Used for the SR forms
 * (srVariant: Aveline's mount, Tomas's blades, Zahara's acts).
 */
const FORM_FALLBACKS: Record<string, readonly string[]> = {
  'hit-light': ['hit-heavy', 'stunned', 'block'], 'hit-heavy': ['hit-light', 'stunned', 'block'],
  'special-ready': ['special-cast', 'charge-hold', 'attack-windup'], 'special-cast': ['special-ready', 'charge-release', 'attack-strike'],
  'active-ready': ['active-cast', 'charge-hold', 'attack-windup'], 'active-cast': ['active-ready', 'attack-strike'],
};

export function formPoseFallback<T>(frames: Record<string, T> | undefined, pose: string): T | undefined {
  if (!frames) return;
  for (const name of FORM_FALLBACKS[pose] ?? []) if (frames[name]) return frames[name];
}

/**
 * Which cell of the kit's six-frame special strip plays, or undefined when the hero's form frames should play instead.
 * Tomas's strip shows the hammer, but Masterwork Quench always strikes with a forged blade. Aveline mounts as Royal
 * Charge starts, so the strip's two on-foot cells (0, 1) are skipped. Calder's animals are actors, not body cells.
 */
export function specialKitFrame(f: Fighter, frame: number): number | undefined {
  if (f.def.id === 'blacksmith' && f.kit.srBlade) return undefined;
  if (f.def.id === 'royal-guard' && f.kit.srMounted) return frame < 4 ? 2 + (frame >> 1) : frame;
  // Calder's cells 3 and 4 draw the rhino, macaw and gorilla, which the parade spawns as real actors: hold the open
  // gate (2), then his recovery (5)
  if (f.def.id === 'zookeeper' && (frame === 3 || frame === 4)) return frame === 3 ? 2 : 5;
  return frame;
}

/**
 * Form sheets whose skill cells were drawn out of the form: Joe's mech sheet shows him unsuited in the active, special,
 * victory, intro and KO cells, so while the suit is on those poses play suited cells instead.
 */
const FORM_POSE_REMAP: Record<string, Readonly<Record<string, string>>> = {
  mech: {
    'active-ready': 'attack-windup', 'active-cast': 'attack-strike', 'special-ready': 'charge-hold',
    'special-cast': 'mech-in-3', victory: 'idle-1', intro: 'idle-1',
    'ko-fall': 'hit-heavy', 'ko-down': 'knockdown',
  },
};
export const formPose = (form: string | undefined, pose: string) => (form && FORM_POSE_REMAP[form]?.[pose]) ?? pose;


/** While Mech Suit is active, even a missing pose stays inside Joe’s suit atlas. */
export function mechPose<T>(frames: Record<string, T> | undefined, pose: string): T | undefined {
  return frames?.[formPose('mech', pose)] ?? frames?.['idle-1'] ?? frames?.['mech-in-3'];
}
