import { ATTACK, CHARGE } from '../sim/manual';

export const CHARGE_HOLD_MS = 600;

export class AttackHold {
  private started: number | null = null;
  private fired = false;

  get active() { return this.started !== null; }

  start(now: number) {
    if (this.started !== null) return;
    this.started = now;
    this.fired = false;
  }

  progress(now: number) {
    return this.started === null ? 0 : Math.min(1, (now - this.started) / CHARGE_HOLD_MS);
  }

  update(now: number) {
    if (this.fired || this.progress(now) < 1) return 0;
    this.fired = true;
    return CHARGE;
  }

  release(now: number) {
    if (this.started === null) return 0;
    const command = this.fired ? 0 : this.update(now) || ATTACK;
    this.cancel();
    return command;
  }

  cancel() {
    this.started = null;
    this.fired = false;
  }
}
