import { ACTIVE, ATTACK, SPECIAL, type ManualInput } from '../sim/manual';
import { AttackHold, CHARGE_HOLD_MS } from './attackHold';
import { skillIcon } from './skillArt';
import type { Fighter } from '../sim/types';

const directions: Record<string, [number, number]> = {
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
};
const actions: Record<string, number> = { KeyQ: ACTIVE, KeyE: SPECIAL };

export class ManualControls {
  private root = document.createElement('div');
  private stick: HTMLDivElement;
  private keys = new Set<string>();
  private pointer: number | null = null;
  private axis = { x: 0, y: 0 };
  private buttons = 0;
  private origin: { x: number; y: number } | null = null;
  private hold = new AttackHold();
  private attackPointer: number | null = null;
  private attackKey = false;
  private attack: HTMLButtonElement;
  private chargeCue: HTMLElement;
  private outcomeCue: HTMLElement;
  private outcomeUntil = 0;
  private releasedUntil = 0;
  private job = '';
  private enabled = false;
  private active: HTMLButtonElement;
  private special: HTMLButtonElement;

  constructor(stage: HTMLElement) {
    this.root.id = 'manual-controls';
    this.root.hidden = true;
    this.root.innerHTML = `
      <span class="manual-spectator" role="status">Eliminated · Spectating</span>
      <output class="manual-outcome" hidden></output>
      <div class="move-stick" aria-hidden="true"><i></i></div>
      <div class="manual-actions" role="group" aria-label="Combat actions">
        <div class="attack-charge" hidden></div>
        <button type="button" data-command="${ACTIVE}" aria-label="Active skill (Q)"><span class="action-icon"></span><small></small></button>
        <button type="button" data-command="${SPECIAL}" aria-label="Special move (E)"><span class="action-icon"></span><small></small></button>
        <button type="button" class="primary" data-command="${ATTACK}" aria-label="Attack. Hold to charge (Space)" title="Attack · hold to charge (Space)">
          <img class="attack-icon" src="${import.meta.env.BASE_URL}art/ui/mode-pvp.webp" alt="">
        </button>
      </div>`;
    this.stick = this.root.querySelector('.move-stick')!;
    this.active = this.root.querySelector(`[data-command="${ACTIVE}"]`)!;
    this.special = this.root.querySelector(`[data-command="${SPECIAL}"]`)!;
    this.attack = this.root.querySelector(`[data-command="${ATTACK}"]`)!;
    this.chargeCue = this.root.querySelector('.attack-charge')!;
    this.outcomeCue = this.root.querySelector('.manual-outcome')!;
    stage.append(this.root);

    stage.addEventListener('pointermove', (event) => {
      if (event.pointerId !== this.pointer || !this.origin) return;
      const radius = this.stick.offsetWidth * 0.35;
      this.axis.x = (event.clientX - this.origin.x) / radius;
      this.axis.y = (event.clientY - this.origin.y) / radius;
      const magnitude = Math.hypot(this.axis.x, this.axis.y);
      const scale = magnitude < 0.12 ? 0 : 1 / Math.max(1, magnitude);
      this.axis.x *= scale;
      this.axis.y *= scale;
      this.drawStick();
    });
    stage.addEventListener('pointerdown', (event) => {
      if (!this.enabled || this.pointer !== null || event.button !== 0 ||
        !(event.target instanceof Element) || event.target.closest('button, #panel, #controls, #pvp-chat')) return;
      const bounds = stage.getBoundingClientRect();
      const touch = event.pointerType === 'touch';
      if (touch ? event.clientX >= bounds.left + bounds.width / 2 : !this.stick.contains(event.target)) return;
      event.preventDefault();
      this.pointer = event.pointerId;
      if (touch) {
        const controls = this.root.getBoundingClientRect();
        this.origin = { x: event.clientX, y: event.clientY };
        this.stick.style.left = `${event.clientX - controls.left}px`;
        this.stick.style.top = `${event.clientY - controls.top}px`;
        this.stick.classList.add('floating');
      } else {
        const box = this.stick.getBoundingClientRect();
        this.origin = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      }
      stage.setPointerCapture(event.pointerId);
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      stage.addEventListener(name, (event) => {
        if (event.pointerId === this.pointer) this.releaseStick();
      });
    }

    for (const button of [this.active, this.special]) {
      const press = () => { if (this.enabled) this.buttons |= Number(button.dataset.command); };
      button.onpointerdown = (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        press();
      };
      button.onclick = (event) => { if (!event.detail) press(); };
    }
    this.attack.onpointerdown = (event) => {
      if (!this.enabled || event.button !== 0 || this.attackPointer !== null || this.attackKey) return;
      event.preventDefault();
      this.attackPointer = event.pointerId;
      this.attack.setPointerCapture(event.pointerId);
      this.hold.start(performance.now());
    };
    this.attack.onpointerup = (event) => {
      if (event.pointerId !== this.attackPointer) return;
      this.attackPointer = null;
      this.buttons |= this.hold.release(performance.now());
    };
    this.attack.onpointercancel = this.attack.onlostpointercapture = (event) => {
      if (event.pointerId !== this.attackPointer) return;
      this.attackPointer = null;
      this.hold.cancel();
    };
    this.attack.onclick = (event) => {
      if (this.enabled && !event.detail && !this.attackKey) this.buttons |= ATTACK;
    };
    window.addEventListener('blur', () => this.reset());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
  }

  key(event: KeyboardEvent, down: boolean): boolean {
    const direction = directions[event.code];
    const action = actions[event.code];
    if (event.code === 'Space') {
      if (!down && this.attackKey) {
        this.attackKey = false;
        this.buttons |= this.hold.release(performance.now());
        return true;
      }
      if (!down || !this.enabled || this.attackPointer !== null) return false;
      const target = event.target instanceof Element ? event.target.closest('button, summary') : null;
      if (target && target !== this.attack) return false;
      if (!event.repeat) {
        this.attackKey = true;
        this.hold.start(performance.now());
      }
      return true;
    }
    if ((!direction && !action) || (down && !this.enabled)) return false;
    if (direction) {
      if (down) this.keys.add(event.code);
      else this.keys.delete(event.code);
      this.drawStick();
    }
    if (action && down && !event.repeat) this.buttons |= action;
    return true;
  }

  show(visible: boolean, enabled = visible, spectating = false) {
    this.root.classList.toggle('spectating', spectating);
    if (this.root.hidden === visible) this.root.hidden = !visible;
    const inert = !enabled && !spectating;
    if (this.root.inert !== inert) this.root.inert = inert;
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) this.reset();
  }

  private movement() {
    if (this.pointer !== null) return this.axis;
    let x = 0, y = 0;
    for (const key of this.keys) {
      x += directions[key][0];
      y += directions[key][1];
    }
    const scale = Math.max(1, Math.hypot(x, y));
    return { x: x / scale, y: y / scale };
  }

  sample(): ManualInput {
    const now = performance.now();
    this.buttons |= this.hold.update(now);
    const progress = this.hold.progress(now);
    this.attack.style.setProperty('--hold', `${Math.round(progress * 360)}deg`);
    this.attack.classList.toggle('holding', progress > 0);
    const { x, y } = this.movement();
    return { x: Math.round(x * 7) / 7, y: Math.round(y * 7) / 7, buttons: this.buttons };
  }

  get aimingAttack() { return this.hold.active; }

  consume() { this.buttons = 0; }

  outcome(label: string, tone: 'hit' | 'miss' | 'guard', damage?: number) {
    this.outcomeCue.textContent = damage ? `${label} · ${damage}` : label;
    this.outcomeCue.dataset.tone = tone;
    this.outcomeUntil = performance.now() + 760;
    this.outcomeCue.hidden = false;
  }

  chargeReleased() { this.releasedUntil = performance.now() + 350; }

  update(fighter: Fighter, inRange: boolean) {
    const now = performance.now();
    if (now >= this.outcomeUntil) this.outcomeCue.hidden = true;
    const progress = this.hold.progress(now);
    const charging = fighter.state === 'charge';
    const seconds = charging ? Math.max(0, fighter.stateDur - fighter.stateT) : (1 - progress) * CHARGE_HOLD_MS / 1000;
    const ready = charging && seconds <= 0;
    const released = performance.now() < this.releasedUntil;
    const label = released ? 'Heavy strike' : ready ? inRange ? 'Strike!' : 'Charged · close in'
      : charging ? `Windup ${(Math.ceil(seconds * 10) / 10).toFixed(1)}s`
      : progress === 1 ? 'Charge input sent'
      : progress > 0.12 ? `Hold ${(Math.ceil(seconds * 10) / 10).toFixed(1)}s` : '';
    this.chargeCue.hidden = !label;
    if (this.chargeCue.textContent !== label) this.chargeCue.textContent = label;
    this.chargeCue.classList.toggle('ready', ready || released);
    this.attack.classList.toggle('charge-windup', charging);
    if (charging) this.attack.style.setProperty('--windup', `${Math.min(1, fighter.stateT / fighter.stateDur) * 360}deg`);
    if (this.job !== fighter.def.id) {
      this.job = fighter.def.id;
      for (const [button, kind, key] of [[this.active, 'active', 'Q'], [this.special, 'special', 'E']] as const) {
        button.querySelector('.action-icon')!.innerHTML = skillIcon(fighter.def.id, kind);
        button.title = `${fighter.def[kind].name} (${key})`;
        button.setAttribute('aria-label', button.title);
      }
    }
    const skill = fighter.activeCd > 0 ? `${Math.ceil(fighter.activeCd)}s` : '';
    const special = fighter.special === 'ready' ? '' : fighter.specialCd > 0
      ? `${Math.ceil(fighter.specialCd)}s` : `${Math.floor(fighter.rage)}%`;
    for (const [button, label] of [[this.active, skill], [this.special, special]] as const) {
      const status = button.querySelector('small')!;
      if (status.textContent !== label) status.textContent = label;
      button.classList.toggle('cooldown', !!label);
    }
  }

  private drawStick() {
    const { x, y } = this.movement();
    this.stick.style.setProperty('--stick-x', `${x * 90}%`);
    this.stick.style.setProperty('--stick-y', `${y * 90}%`);
  }

  private releaseStick() {
    this.pointer = null;
    this.origin = null;
    this.stick.classList.remove('floating');
    this.axis = { x: 0, y: 0 };
    this.drawStick();
  }

  reset() {
    this.keys.clear();
    this.attackKey = false;
    this.attackPointer = null;
    this.hold.cancel();
    this.attack.classList.remove('holding', 'charge-windup');
    this.chargeCue.hidden = true;
    this.outcomeCue.hidden = true;
    this.outcomeUntil = 0;
    this.releasedUntil = 0;
    this.releaseStick();
    this.consume();
  }
}
