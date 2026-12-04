/** Global game-feel state: hit-stop, trauma shake, zoom punch, slow-mo. Render-only. */
export class Juice {
  enabled = true;
  reduceShake = false;
  trauma = 0;
  punch = 0;
  hitstop = 0;
  slowmoT = 0;
  slowmoScale = 1;
  shakeX = 0;
  shakeY = 0;
  shakeRot = 0;
  /** directional camera kick along the hit (springs back) */
  kickX = 0;
  kickY = 0;
  private kickVX = 0;
  private kickVY = 0;
  /** last hit direction: trauma shake leans onto this axis for a moment after a kick */
  private dirX = 1;
  private dirY = 0;
  private dirW = 0;
  private t = 0;

  addTrauma(v: number) {
    if (!this.enabled) return;
    this.trauma = Math.min(1, this.trauma + v);
  }
  addPunch(v: number) {
    if (!this.enabled) return;
    this.punch = Math.max(this.punch, v);
  }
  addHitstop(sec: number) {
    if (!this.enabled) return;
    this.hitstop = Math.max(this.hitstop, sec);
  }
  /** push the camera along a hit direction; `px` is the peak offset in world pixels */
  kick(dx: number, dy: number, px: number) {
    if (!this.enabled) return;
    const len = Math.hypot(dx, dy) || 1;
    const k = px * (this.reduceShake ? 0.35 : 1) * 80; // peak offset ≈ px with this spring
    this.dirX = dx / len;
    this.dirY = dy / len;
    this.dirW = 0.7;
    this.kickVX += (dx / len) * k;
    this.kickVY += (dy / len) * k * 0.6;
  }
  slowmo(scale: number, sec: number) {
    if (!this.enabled) return;
    this.slowmoScale = scale;
    this.slowmoT = sec;
  }

  get timeScale() {
    return this.slowmoT > 0 ? this.slowmoScale : 1;
  }

  update(dt: number) {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - 1.5 * dt);
    this.punch = Math.max(0, this.punch - 0.25 * dt * 4);
    if (this.slowmoT > 0) this.slowmoT -= dt;
    const amt = this.trauma * this.trauma * (this.reduceShake ? 0.35 : 1);
    const n = (f: number, o: number) => Math.sin(this.t * f + o) * 0.6 + Math.sin(this.t * f * 2.3 + o * 1.7) * 0.4;
    // directional: right after a hit the shake rattles along the knock-back line, then relaxes to omni noise
    const w = this.dirW, along = n(33, 1.3) * 1.25;
    this.dirW *= Math.exp(-dt * 3.5);
    this.shakeX = amt * 16 * ((1 - w) * n(37, 0) + w * this.dirX * along);
    this.shakeY = amt * 16 * ((1 - w) * n(41, 2.1) + w * this.dirY * along * 0.6);
    this.shakeRot = amt * 0.026 * n(29, 4.2);
    // critically damped spring back to centre
    const steps = Math.max(1, Math.ceil(dt * 120));
    for (let i = 0; i < steps; i++) {
      const h = dt / steps;
      this.kickVX += (-this.kickX * 900 - this.kickVX * 52) * h;
      this.kickVY += (-this.kickY * 900 - this.kickVY * 52) * h;
      this.kickX += this.kickVX * h;
      this.kickY += this.kickVY * h;
    }
  }
}
