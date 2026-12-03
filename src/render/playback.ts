export const OFFLINE_SPEEDS = [1, .85, .7, 2] as const;
export type OfflineSpeed = typeof OFFLINE_SPEEDS[number];

export function nextOfflineSpeed(speed: OfflineSpeed): OfflineSpeed {
  return OFFLINE_SPEEDS[(OFFLINE_SPEEDS.indexOf(speed) + 1) % OFFLINE_SPEEDS.length];
}

export function playbackRate(speed: OfflineSpeed, synchronized: boolean, replaying: boolean) {
  return synchronized ? 1 : replaying ? .4 : speed;
}

/** A held frame has already shown this tick's endpoint. Never return to its start. */
export class FrameBlend {
  private snappedTick: number | undefined;

  local(tick: number, alpha: number, frozen: boolean) {
    if (frozen) this.snappedTick = tick;
    return this.snappedTick === tick ? 1 : alpha;
  }

  reset() { this.snappedTick = undefined; }
}

export function stripFrameIndex(slots: readonly boolean[], progress: number) {
  const index = Math.min(slots.length - 1, Math.max(0, Math.floor(progress * slots.length)));
  for (let i = index; i >= 0; i--) if (slots[i]) return i;
  return slots.indexOf(true);
}
