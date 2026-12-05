// Portrait video camera: fits the arena width (Scene.fit in portrait), follows the fighters, pushes in on the KO.
import type { Sim } from '../sim/sim';

export function portraitFocus(sim: Sim): { x: number; y: number; zoomMul: number } {
  const alive = sim.fighters.filter(f => f.state !== 'ko' && sim.battlefield(f) === 0);
  if (sim.over) {
    const loser = sim.fighters.find(f => f.state === 'ko') ?? sim.fighters[0];
    return { x: loser.x, y: loser.y - 60, zoomMul: 1.35 };
  }
  const group = alive.length ? alive : sim.fighters;
  const x = group.reduce((s, f) => s + f.x, 0) / group.length;
  const y = group.reduce((s, f) => s + f.y, 0) / group.length;
  // closer when the fighters are close together
  const spread = Math.max(...group.map(f => Math.hypot(f.x - x, f.y - y)), 0);
  return { x, y: y - 40, zoomMul: Math.max(1, Math.min(1.25, 1.25 - spread / 1200)) };
}
