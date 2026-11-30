import type { Fighter } from './types';

/** Consume an internal cooldown only when a passive's payload can actually fire. */
export function triggerPassive(fighter: Fighter, time: number): boolean {
  if ((fighter.kit.passiveReadyAt ?? 0) > time) return false;
  fighter.kit.passiveReadyAt = time + (fighter.def.passive.cooldown ?? 0);
  return true;
}
