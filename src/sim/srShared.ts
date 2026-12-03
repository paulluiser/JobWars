import type { Sim } from './sim';
import type { Fighter, Hazard } from './types';

/**
 * Shared helpers for the SR cancel states (docs/SKILL_REVAMP.md, SR tier): a special whose target is lost mid-sequence
 * (knocked out, untargetable, or gone to another battlefield) stops its remaining beats and plays its cancel state.
 */
export function targetLost(sim: Sim, f: Fighter, target?: Fighter) {
  return !target || !sim.alive(target) || sim.untargetable(target) || sim.battlefield(target) !== sim.battlefield(f);
}

/** The cancel state's visible beat: a callout over the hero and a small burst in its colour. */
export function cancelCue(sim: Sim, f: Fighter, text: string) {
  sim.note(f, text, f.def.accent);
  sim.fx('burst', f.idx, f.idx, f.x, f.y, f.face, .3, f.def.accent, 'sr-cancel');
}

export function expireHazard(sim: Sim, h: Hazard) {
  if (h.dead) return;
  h.dead = true;
  sim.emit({ type: 'hazard', action: 'expire', id: h.id, kind: h.kind, x: h.x, y: h.y });
}
