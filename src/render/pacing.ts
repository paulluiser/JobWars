/**
 * Frame pacing for the offline loop. Render-only: it changes when sim ticks run relative to the wall clock,
 * never what they compute (online fights keep following the room clock).
 */

/** Longest wall-clock step one frame may take; anything over it is paid back over the following frames. */
const MAX_STEP = 1 / 30;
/** Time owed after a hitch is dropped beyond this (a long stall shouldn't fast-forward the fight). */
const MAX_DEBT = 0.1;
/** Share of a frame's own step that may be added to repay the debt (the fight runs at most 1.25× meanwhile). */
const PAYBACK = 0.25;
/** How fast the world returns to full speed after a slow-motion beat (seconds, exponential). */
const EASE_OUT = 0.12;

export class FramePacer {
  private debt = 0;
  private scale = 1;

  /**
   * Smooth one frame's wall time. A hitch otherwise makes the fight jump forward by the whole stall in a
   * single frame (positions teleport); here the frame advances at most MAX_STEP and the rest is caught up
   * gradually, so motion stays continuous. Steady low frame rates (down to ~25 fps) still run in real time.
   */
  step(raw: number) {
    const dt = Math.min(raw, MAX_STEP);
    this.debt = Math.min(MAX_DEBT, this.debt + raw - dt);
    const pay = Math.min(this.debt, dt * PAYBACK);
    this.debt -= pay;
    return dt + pay;
  }

  /**
   * Ease the slow-motion time scale: dropping into slow motion snaps (it lands on an impact), coming back
   * to full speed ramps over ~EASE_OUT seconds instead of jumping from a crawl to full pace in one frame.
   */
  timeScale(target: number, dt: number) {
    this.scale = target <= this.scale ? target : this.scale + (target - this.scale) * (1 - Math.exp(-dt / EASE_OUT));
    if (target - this.scale < 1e-3) this.scale = target;
    return this.scale;
  }

  reset() {
    this.debt = 0;
    this.scale = 1;
  }
}
