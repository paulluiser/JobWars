import { stripFrameIndex } from './playback';
import type { MotifShape } from './skillMotifs';
import { IMPACT_COLORS, type ImpactKind } from './feel';
import { Container, Graphics, Sprite, Text, Texture, type Renderer } from 'pixi.js';
import { DEPTH } from './depth';
import { propTex } from './art';
import { laneArtFacesLeft, laneArtScale } from './vehicleArt';

interface Particle {
  s: Sprite;
  vx: number;
  vy: number;
  life: number;
  max: number;
  grav: number;
  drag: number;
  s0: number;
  s1: number;
  a0: number;
  stretch: number;
  spin: number;
}

/** Where a damage number came from; each gets its own colour (docs/BUGFIX_PLAN_2026-12.md A3). */
export type DamageSource = 'basic' | 'skill' | 'special' | 'burn' | 'poison' | 'bleed' | 'dot' | 'blocked' | 'impact';
export const DAMAGE_SOURCES: readonly DamageSource[] = ['basic', 'skill', 'special', 'burn', 'poison', 'bleed', 'dot', 'blocked', 'impact'];
export const DAMAGE_COLORS: Record<DamageSource, number> = {
  basic: 0xffffff, skill: 0x6fd3ff, special: 0xc58bff, burn: 0xff8a2a, poison: 0x9be15d, bleed: 0xff4d5e,
  dot: 0xe0a0ff, blocked: 0xa9b4c2, impact: 0xd8c3a5,
};
export const CRIT_COLOR = 0xffd23f;
export const damageColor = (source: DamageSource, critical: boolean) => critical ? CRIT_COLOR : DAMAGE_COLORS[source];

interface DamageLabel { label: Text; timer: Timed; amount: number; critical: boolean }

interface Timed {
  obj: Container;
  life: number;
  max: number;
  simulationTimed?: boolean;
  update: (p: number, obj: any, dt: number) => void;
}

export const FONT = '"Lilita One", "Arial Black", system-ui, sans-serif';

/** Particles, slash trails, rings, afterimages, floating text. All render-only. */
export class Fx {
  private particles: Particle[] = [];
  private pool: Sprite[] = [];
  private timed: Timed[] = [];
  private damageLabels = new Map<string, DamageLabel>();
  private circle: Texture;
  private square: Texture;
  constructor(renderer: Renderer, readonly under: Container, readonly over: Container) {
    this.circle = renderer.generateTexture(new Graphics().circle(16, 16, 16).fill(0xffffff));
    this.square = renderer.generateTexture(new Graphics().rect(0, 0, 16, 16).fill(0xffffff));
  }

  private spawn(opts: {
    x: number; y: number; vx: number; vy: number; life: number; color: number;
    size: number; endSize?: number; grav?: number; drag?: number; alpha?: number;
    add?: boolean; stretch?: number; square?: boolean; layer?: 'under' | 'over'; spin?: number;
  }) {
    const s = this.pool.pop() ?? new Sprite();
    s.texture = opts.square ? this.square : this.circle;
    s.anchor.set(0.5);
    s.tint = opts.color;
    s.blendMode = opts.add ? 'add' : 'normal';
    s.position.set(opts.x, opts.y);
    s.rotation = 0;
    s.alpha = opts.alpha ?? 1;
    (opts.layer === 'under' ? this.under : this.over).addChild(s);
    this.particles.push({
      s, vx: opts.vx, vy: opts.vy, life: opts.life, max: opts.life,
      grav: opts.grav ?? 0, drag: opts.drag ?? 2, s0: opts.size / 32, s1: (opts.endSize ?? 0) / 32,
      a0: opts.alpha ?? 1, stretch: opts.stretch ?? 0, spin: opts.spin ?? 0,
    });
  }

  sparks(x: number, y: number, dx: number, dy: number, n: number, color: number, speed = 700) {
    const base = Math.atan2(dy, dx);
    for (let i = 0; i < n; i++) {
      const a = base + (Math.random() - 0.5) * 1.6;
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.18 + Math.random() * 0.2, color, size: 7 + Math.random() * 5, endSize: 1, drag: 6, grav: 900, add: true, stretch: 0.012 });
    }
  }

  burstRing(x: number, y: number, n: number, color: number, speed = 400, size = 10) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      const sp = speed * (0.6 + Math.random() * 0.6);
      this.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, life: 0.3 + Math.random() * 0.2, color, size, endSize: 0, drag: 5, add: true });
    }
  }

  dust(x: number, y: number, n: number, dirx = 0, diry = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 160;
      this.spawn({ x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 8, vx: Math.cos(a) * sp + dirx * 200, vy: Math.sin(a) * sp * 0.4 + diry * 100 - 20, life: 0.4 + Math.random() * 0.35, color: 0xcbb89a, size: 14 + Math.random() * 10, endSize: 34, drag: 4, alpha: 0.55, layer: 'under' });
    }
  }

  shards(x: number, y: number, color: number, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 250 + Math.random() * 450;
      this.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 200, life: 0.5 + Math.random() * 0.3, color, size: 9 + Math.random() * 7, endSize: 4, drag: 2.5, grav: 1400, square: true, spin: (Math.random() - 0.5) * 30 });
    }
  }

  bubble(x: number, y: number, color: number) {
    this.spawn({ x: x + (Math.random() - 0.5) * 40, y, vx: (Math.random() - 0.5) * 20, vy: -60 - Math.random() * 50, life: 0.7 + Math.random() * 0.4, color, size: 6 + Math.random() * 6, endSize: 10, drag: 1, alpha: 0.85 });
  }

  drip(x: number, y: number) {
    this.spawn({ x: x + (Math.random() - 0.5) * 40, y, vx: (Math.random() - 0.5) * 20, vy: 40 + Math.random() * 40, life: 0.5, color: 0x6fc3ff, size: 7, endSize: 4, grav: 600, drag: 1, alpha: 0.9 });
  }

  sparkle(x: number, y: number, color: number) {
    this.spawn({ x: x + (Math.random() - 0.5) * 50, y: y + (Math.random() - 0.5) * 30, vx: 0, vy: -60 - Math.random() * 40, life: 0.6, color, size: 9, endSize: 0, drag: 1, add: true, square: true, spin: 6 });
  }

  ember(x: number, y: number) {
    this.spawn({ x: x + (Math.random() - 0.5) * 44, y, vx: (Math.random() - 0.5) * 50, vy: -90 - Math.random() * 90, life: 0.5 + Math.random() * 0.4, color: Math.random() < 0.5 ? 0xff9a3c : 0xffd25a, size: 6 + Math.random() * 4, endSize: 0, drag: 1.5, add: true });
  }

  /** Expanding ellipse ring (shockwave). */
  ring(x: number, y: number, color: number, radius: number, dur: number, width = 6, flat = 0.55) {
    const g = new Graphics();
    g.position.set(x, y);
    g.blendMode = 'add';
    this.over.addChild(g);
    this.timed.push({
      obj: g, life: dur, max: dur,
      update: (p, o: Graphics) => {
        const e = 1 - Math.pow(1 - p, 3);
        o.clear().ellipse(0, 0, radius * (0.2 + 0.8 * e), radius * flat * (0.2 + 0.8 * e)).stroke({ width: width * (1 - p) + 1, color, alpha: 1 - p });
      },
    });
  }

  areaWarning(x: number, y: number, radius: number, duration: number, color: number) {
    this.timedGfx(duration, this.under, (p, g) => {
      g.clear().circle(x, y, radius)
        .fill({ color, alpha: .07 + .1 * p })
        .stroke({ color: 0x231913, alpha: .55, width: 5 })
        .stroke({ color, alpha: .85, width: 2.5 });
      g.circle(x, y, radius * p).fill({ color, alpha: .13 });
    }, false, true);
  }

  directionWarning(x: number, y: number, heading: number, shape: { reach: number; cone: number } | { reach: number; width: number }, duration: number, color: number) {
    this.timedGfx(duration, this.under, (p, g) => {
      g.clear().position.set(x, y);
      g.rotation = heading;
      if ('cone' in shape) {
        const angle = Math.acos(shape.cone);
        g.moveTo(0, 0).lineTo(Math.cos(angle) * shape.reach, -Math.sin(angle) * shape.reach)
          .arc(0, 0, shape.reach, -angle, angle).closePath();
      } else g.rect(0, -shape.width, shape.reach, shape.width * 2);
      g.fill({ color, alpha: .10 + p * .13 }).stroke({ color: 0x231913, width: 5, alpha: .55 })
        .stroke({ color, width: 2.5, alpha: .87 });
    }, false, true);
  }

  skillLane(from: { x: number; y: number }, to: { x: number; y: number }, width: number, duration: number, color: number, art?: string) {
    this.timedGfx(duration, this.under, (p, g) => {
      g.clear().moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({
        color, alpha: art ? .3 * (1 - p) : .13 + .16 * p, width: width * 2, cap: 'round',
      });
      if (!art) g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color, alpha: .6, width: 2, cap: 'round' });
    }, false, true);
    const texture = art && propTex(art);
    if (!texture) return;
    const sprite = new Sprite(texture);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const scale = (width * 2.1 * laneArtScale(art)) / Math.max(texture.width, texture.height);
    sprite.anchor.set(.5);
    // keep the vehicle upright on leftward lanes, nose first (art drawn facing left is mirrored)
    const upright = Math.cos(angle) < 0 ? -1 : 1;
    sprite.scale.set(scale * (laneArtFacesLeft(art) ? -1 : 1), scale / DEPTH.k * upright);
    sprite.rotation = angle;
    this.over.addChild(sprite);
    this.timed.push({ obj: sprite, life: duration, max: duration, simulationTimed: true, update: (p) => {
      sprite.position.set(from.x + (to.x - from.x) * p, from.y + (to.y - from.y) * p - 16);
      sprite.alpha = Math.min(1, (1 - p) * 5);
    } });
  }

  trainLane(y: number, width: number, duration: number, color: number, paintedTrain?: string) {
    const texture = propTex(paintedTrain);
    const vehicle = texture && new Sprite(texture);
    const size = texture ? 168 / texture.width : 0;
    if (vehicle) {
      vehicle.anchor.set(0.5, 0.8);
      vehicle.scale.set(size, size / DEPTH.k);
      vehicle.visible = false;
    }
    const graphic = new Graphics();
    graphic.position.set(0, y);
    if (vehicle) graphic.addChild(vehicle);
    this.under.addChild(graphic);
    this.timed.push({ obj: graphic, life: duration + .22, max: duration + .22, update: (p) => {
      const elapsed = p * (duration + .22);
      const warning = elapsed < duration;
      graphic.clear().rect(0, -38, width, 76).fill({ color, alpha: warning ? .15 + p * .16 : .28 * (1 - p) });
      for (const rail of [-33, 33]) graphic.moveTo(0, rail).lineTo(width, rail).stroke({ width: 4, color, alpha: .78 * (1 - p) });
      if (!warning) {
        const travel = (elapsed - duration) / .22;
        if (vehicle) {
          vehicle.visible = true;
          vehicle.x = travel * (width + 168) - 84;
          vehicle.alpha = Math.min(1, travel * 10, (1 - travel) * 10);
          return;
        }
        const x = travel * (width + 96) - 96;
        graphic.roundRect(x, -31, Math.min(96, width - x), 62, 8).fill({ color: 0x392b27, alpha: .85 })
          .stroke({ width: 4, color, alpha: .86 });
      }
    } });
  }

  skillMotif(x: number, y: number, color: number, shape: MotifShape, size: number, count: number, duration: number, heading = 0) {
    const graphic = new Graphics();
    graphic.position.set(x, y);
    this.under.addChild(graphic);
    this.timed.push({ obj: graphic, life: duration, max: duration, update: (p) => {
      const radius = size * (0.68 + p * 0.32);
      const style = { width: 3.2, color, alpha: Math.min(.8, (1 - p) * 1.4) };
      graphic.clear();
      if (shape === 'ripple') {
        for (let i = 1; i <= count; i++) graphic.circle(0, 0, radius * i / count).stroke(style);
      } else if (shape === 'grid' || shape === 'diamond') {
        for (let i = 1; i <= count; i++) {
          const r = radius * i / count;
          if (shape === 'diamond') graphic.poly([0, -r, r, 0, 0, r, -r, 0]).stroke(style);
          else graphic.rect(-r, -r, r * 2, r * 2).stroke(style);
        }
      } else {
        for (let i = 0; i < count; i++) {
          const angle = heading + (shape === 'fan' ? (i / (count - 1) - .5) * 1.2 : i * Math.PI * 2 / count);
          const c = Math.cos(angle), sn = Math.sin(angle);
          if (shape === 'arc' || shape === 'spiral') {
            const start = angle + p * (shape === 'spiral' ? 1.7 : .45);
            graphic.arc(0, 0, radius * (shape === 'spiral' ? .6 + i / (count * 2) : .88), start, start + .63).stroke(style);
          } else if (shape === 'rail') {
            const offset = (i - (count - 1) / 2) * 12;
            graphic.moveTo(-radius * Math.cos(heading) - offset * Math.sin(heading), -radius * Math.sin(heading) + offset * Math.cos(heading))
              .lineTo(radius * Math.cos(heading) - offset * Math.sin(heading), radius * Math.sin(heading) + offset * Math.cos(heading)).stroke(style);
          } else graphic.moveTo(c * radius * .42, sn * radius * .42).lineTo(c * radius, sn * radius).stroke(style);
        }
      }
    } });
  }

  /** Weapon slash arc in front of the attacker. */
  slash(x: number, y: number, face: number, radius: number, color: number, heavy: boolean, strength = 1) {
    const g = new Graphics();
    g.position.set(x, y);
    g.blendMode = 'add';
    this.over.addChild(g);
    const sweep = heavy ? 1.5 : 1.15;
    const dur = heavy ? 0.22 : 0.14;
    const dir = Math.cos(face) >= 0 ? 1 : -1;
    this.timed.push({
      obj: g, life: dur, max: dur,
      update: (p, o: Graphics) => {
        o.clear();
        const start = face - sweep * dir;
        const end = face + sweep * dir * (0.3 + 0.7 * Math.min(1, p * 3));
        const r = radius * (1 + p * 0.15);
        const a0 = Math.min(start, end), a1 = Math.max(start, end);
        for (let i = 0; i < 3; i++) {
          o.arc(0, 0, r - i * (heavy ? 9 : 6), a0, a1).stroke({ width: (heavy ? 16 : 10) - i * 4, color: i === 0 ? color : 0xffffff, alpha: (1 - p) * (i === 0 ? 0.7 : 0.9) * strength });
        }
        o.scale.set(1, 0.65);
      },
    });
  }

  /** Full-arena tinted flash (impact frame). */
  afterimage(draw: (g: Graphics) => void, x: number, y: number, color: number, flip: number) {
    const g = new Graphics();
    draw(g);
    g.tint = color;
    g.alpha = 0.45;
    g.position.set(x, y);
    g.scale.x = flip;
    this.under.addChild(g);
    this.timed.push({ obj: g, life: 0.22, max: 0.22, update: (p, o) => { o.alpha = 0.45 * (1 - p); } });
  }

  /** Floating combat text with pop + arc toss. */
  text(x: number, y: number, str: string, opts: { color: number; size: number; stroke?: number; dur?: number; toss?: boolean; weight?: number }) {
    const t = new Text({
      text: str,
      style: {
        fontFamily: FONT,
        fontSize: opts.size,
        fill: opts.color,
        stroke: { color: opts.stroke ?? 0x1d140d, width: Math.max(4, opts.size * 0.16), join: 'round' },
        letterSpacing: 1,
      },
      resolution: 2,
    });
    t.anchor.set(0.5);
    t.position.set(x + (Math.random() - 0.5) * 30, y);
    this.over.addChild(t);
    const dur = opts.dur ?? 0.85;
    let vx = opts.toss === false ? 0 : (Math.random() - 0.5) * 140;
    let vy = opts.toss === false ? -40 : -300;
    this.timed.push({
      obj: t, life: dur, max: dur,
      update: (p, o: Text, dt) => {
        vy += (opts.toss === false ? 0 : 750) * dt;
        o.x += vx * dt;
        o.y += vy * dt;
        const pop = p < 0.12 ? 1.5 - (p / 0.12) * 0.5 : 1;
        o.scale.set(pop, pop / DEPTH.k);
        o.alpha = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
      },
    });
  }

  /**
   * A buff or debuff just landed: its icon pops over the head (overshoot, then settles and rises), with the name
   * under it, a coloured ring at the feet and sparks (falling red for debuffs, rising green for buffs).
   */
  statusPop(at: () => { x: number; y: number }, feet: { x: number; y: number }, label: string, iconPath: string, harmful: boolean) {
    const color = harmful ? 0xff5a3a : 0x5fe08a;
    const box = new Container();
    const badge = new Graphics().roundRect(-17, -17, 34, 34, 9)
      .fill({ color: harmful ? 0xffe1ca : 0xd9eed7 }).stroke({ color, width: 3 });
    const icon = new Graphics().svg(`<svg viewBox="0 0 16 16"><path d="${iconPath}" fill="none" stroke="#${(harmful ? 0x812e17 : 0x28533c).toString(16).padStart(6, '0')}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
    icon.scale.set(1.6);
    icon.position.set(-12.8, -12.8);
    const name = new Text({
      text: label.toUpperCase(), resolution: 2,
      style: { fontFamily: FONT, fontSize: 15, fill: color, stroke: { color: 0x1d140d, width: 4, join: 'round' }, letterSpacing: 1 },
    });
    name.anchor.set(0.5, 0);
    name.position.set(0, 20);
    box.addChild(badge, icon, name);
    this.over.addChild(box);
    const dur = 1.1;
    this.timed.push({
      obj: box, life: dur, max: dur, update: (p, o: Container) => {
        const point = at();
        const pop = p < .12 ? .4 + p / .12 * 1.0 : p < .22 ? 1.4 - (p - .12) / .1 * .4 : 1;
        o.position.set(point.x, point.y - (70 + 26 * p) / DEPTH.k);
        o.scale.set(pop, pop / DEPTH.k);
        o.alpha = p > .75 ? 1 - (p - .75) / .25 : 1;
      },
    });
    this.ring(feet.x, feet.y, color, 46, .45, 5);
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      this.spawn({
        x: feet.x + Math.cos(a) * 26, y: feet.y - 40 - Math.random() * 60, vx: Math.cos(a) * 30,
        vy: harmful ? 60 + Math.random() * 60 : -110 - Math.random() * 80, life: .6, color, size: 9, endSize: 2,
        grav: harmful ? 300 : -60, add: !harmful,
      });
    }
  }

  /** A short group of hits shares one readout per target, including blocked and lingering damage. */
  damage(target: number, at: () => { x: number; y: number }, amount: number, critical = false, source: DamageSource = 'basic') {
    if (amount <= 0) return;
    const duration = 0.65;
    // one readout per target and source, so a skill hit never merges into the basic-attack number
    const key = `${target}:${source}`;
    const slot = DAMAGE_SOURCES.indexOf(source);
    let entry = this.damageLabels.get(key);
    if (!entry || entry.label.destroyed) {
      const label = new Text({
        text: '', resolution: 2,
        style: { fontFamily: FONT, fontSize: 36, stroke: { color: 0x1d140d, width: 5, join: 'round' } },
      });
      label.anchor.set(0.5);
      this.over.addChild(label);
      const side = slot === 0 ? 0 : (slot % 2 ? 1 : -1) * (14 + 10 * Math.floor(slot / 2));
      const timer: Timed = {
        obj: label, life: duration, max: duration, update: (p, o: Text) => {
          const point = at();
          const big = entry!.critical ? 1.3 : 1;
          const pop = p < .1 ? 1 + (1 - p / .1) * .35 : 1;
          o.position.set(point.x + side, point.y - (8 + 38 * p + Math.abs(side) * .6) / DEPTH.k);
          o.scale.set(big * pop, big * pop / DEPTH.k);
          o.alpha = Math.min(1, (1 - p) * 4);
        },
      };
      entry = { label, timer, amount: 0, critical: false };
      this.damageLabels.set(key, entry);
      this.timed.push(timer);
    }
    if (duration - entry.timer.life >= 0.28) {
      entry.amount = 0;
      entry.critical = false;
      entry.timer.life = duration;
    }
    entry.amount += amount;
    entry.critical ||= critical;
    entry.label.text = `${Math.round(entry.amount)}${entry.critical ? '!' : ''}`;
    entry.label.style.fill = damageColor(source, entry.critical);
  }

  // ---------------- skill visuals ----------------

  private timedGfx(dur: number, layer: Container, update: (p: number, g: Graphics, dt: number) => void, add = false, simulationTimed = false) {
    const g = new Graphics();
    if (add) g.blendMode = 'add';
    layer.addChild(g);
    this.timed.push({ obj: g, life: dur, max: dur, update, simulationTimed });
    return g;
  }

  /**
   * Weapon-specific impact (game-feel pass): blunt hits burst outward in chunks, blades leave a bright
   * cut across the target, piercing hits spray along the line of attack and energy hits ring and sparkle.
   * Every kind starts with a hot white core pop so the contact frame reads instantly.
   */
  impact(kind: ImpactKind, x: number, y: number, dx: number, dy: number, heavy: boolean, crit: boolean) {
    const [core, rim] = IMPACT_COLORS[kind];
    const a = Math.atan2(dy || 0, dx || 1);
    const big = heavy || crit;
    this.timedGfx(big ? 0.11 : 0.08, this.over, (p, g) => {
      g.clear().circle(x, y, (big ? 30 : 20) + p * (big ? 26 : 16)).fill({ color: core, alpha: 1 - p });
    }, true);
    switch (kind) {
      case 'blunt':
        this.burstRing(x, y, big ? 14 : 8, rim, big ? 540 : 380, big ? 13 : 10);
        this.ring(x, y, core, big ? 120 : 80, 0.24, big ? 9 : 6);
        this.sparks(x, y, dx, dy, big ? 8 : 4, rim, 620);
        break;
      case 'slash': {
        const cut = a + Math.PI / 2 + (Math.random() - 0.5) * 0.7;
        const len = big ? 120 : 84;
        this.timedGfx(big ? 0.22 : 0.16, this.over, (p, g) => {
          g.clear();
          const l = len * Math.min(1, p * 4);
          const ex = Math.cos(cut) * l, ey = Math.sin(cut) * l * 0.7;
          g.moveTo(x - ex, y - ey).lineTo(x + ex, y + ey).stroke({ width: (big ? 14 : 9) * (1 - p) + 1, color: rim, alpha: 1 - p });
          g.moveTo(x - ex, y - ey).lineTo(x + ex, y + ey).stroke({ width: (big ? 5 : 3) * (1 - p) + 1, color: core, alpha: 1 - p });
        }, true);
        this.sparks(x, y, dx, dy, big ? 9 : 5, rim, 700);
        break;
      }
      case 'pierce':
        this.streaks(x, y, a + Math.PI, rim);
        this.ring(x, y, core, big ? 90 : 60, 0.2, 5);
        break;
      case 'energy':
        this.ring(x, y, rim, big ? 130 : 86, 0.28, big ? 8 : 5, 0.7);
        this.ring(x, y, core, big ? 70 : 46, 0.18, 4, 0.7);
        for (let i = 0; i < (big ? 6 : 3); i++) this.sparkle(x + (Math.random() - 0.5) * 50, y + (Math.random() - 0.5) * 40, rim);
        break;
    }
  }

  /**
   * Impact frame for a landed special: the arena drops to near-black for a couple of frames while white
   * speed lines burst from the hit, then everything snaps back. Kept short so it never hides the fight.
   */
  impactFrame(x: number, y: number, color: number) {
    this.timedGfx(0.07, this.over, (p, g) => {
      g.clear().rect(x - 3000, y - 3000, 6000, 6000).fill({ color: 0x0b0710, alpha: 0.62 * (1 - p * p) });
      g.circle(x, y, 70 + 40 * p).fill({ color: 0xffffff, alpha: 0.95 * (1 - p) });
    });
    const lines = Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI * 2 + Math.random() * 0.2);
    this.timedGfx(0.2, this.over, (p, g) => {
      g.clear();
      for (const a of lines) {
        const r0 = 60 + 380 * p, r1 = r0 + 140 * (1 - p);
        g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * 0.7).lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1 * 0.7)
          .stroke({ width: 6 * (1 - p) + 1, color: 0xffffff, alpha: 0.85 * (1 - p) });
      }
      g.circle(x, y, 40 + 120 * p).stroke({ width: 10 * (1 - p) + 2, color, alpha: 1 - p });
    }, true);
  }

  /** Wok fire: a fan of flames in the facing direction. */
  cone(x: number, y: number, angle: number) {
    this.propPop('fire', x + Math.cos(angle) * 60, y + Math.sin(angle) * 30, 110, 0.45, { flip: Math.cos(angle) >= 0 ? 1 : -1 });
    for (let i = 0; i < 34; i++) {
      const a = angle + (Math.random() - 0.5) * 0.9;
      const sp = 380 + Math.random() * 420;
      this.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7 - 40, life: 0.35 + Math.random() * 0.25, color: Math.random() < 0.5 ? 0xff7a1a : 0xffd25a, size: 16 + Math.random() * 12, endSize: 4, drag: 3, add: true });
    }
  }

  paintedStream(name: string, origin: () => { x: number; y: number }, end: () => { x: number; y: number }, duration: number, live: () => boolean) {
    const texture = propTex(name);
    const beam = texture ? new Sprite(texture) : new Graphics();
    if (beam instanceof Sprite) beam.anchor.set(0, .5);
    this.over.addChild(beam);
    this.timed.push({ obj: beam, life: duration, max: duration, update: (p) => {
      beam.visible = live();
      if (!beam.visible) return;
      const a = origin(), b = end();
      beam.position.set(a.x, a.y);
      beam.rotation = Math.atan2(b.y - a.y, b.x - a.x);
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (beam instanceof Sprite) {
        beam.width = length;
        beam.height = (13 + 4 * Math.sin(p * Math.PI)) / DEPTH.k;
        beam.alpha = .9;
      } else beam.clear().moveTo(0, 0).lineTo(length, 0).stroke({ width: 3, color: 0xf6e5a0, alpha: .8 });
    } });
  }

  /** Hose: a jet of droplets from a to b. */
  stream(x0: number, y0: number, x1: number, y1: number) {
    this.propPop('water', x1, y1, 80, 0.35);
    const a = Math.atan2(y1 - y0, x1 - x0);
    const d = Math.hypot(x1 - x0, y1 - y0);
    for (let i = 0; i < 14; i++) {
      const sp = d * 3 * (0.8 + Math.random() * 0.4);
      const j = (Math.random() - 0.5) * 0.18;
      this.spawn({ x: x0, y: y0, vx: Math.cos(a + j) * sp, vy: Math.sin(a + j) * sp, life: 0.3, color: Math.random() < 0.5 ? 0x7fd0ff : 0xe6f7ff, size: 10 + Math.random() * 6, endSize: 5, drag: 1.5, alpha: 0.9 });
    }
    for (let i = 0; i < 6; i++) this.drip(x1, y1);
  }

  private jagged(x0: number, y0: number, x1: number, y1: number, segs: number, amp: number) {
    const pts: number[] = [x0, y0];
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const nx = -(y1 - y0), ny = x1 - x0;
      const l = Math.hypot(nx, ny) || 1;
      const o = (Math.random() - 0.5) * amp;
      pts.push(x0 + (x1 - x0) * t + (nx / l) * o, y0 + (y1 - y0) * t + (ny / l) * o);
    }
    pts.push(x1, y1);
    return pts;
  }

  /** Electric arc between two points. */
  zap(x0: number, y0: number, x1: number, y1: number) {
    this.propPop('lightning', x1, y1, 70, 0.3);
    const pts = this.jagged(x0, y0, x1, y1, 9, 40);
    this.timedGfx(0.18, this.over, (p, g) => {
      g.clear().poly(pts, false).stroke({ width: 10 * (1 - p) + 2, color: 0xfff27a, alpha: 1 - p });
      g.poly(pts, false).stroke({ width: 3, color: 0xffffff, alpha: 1 - p });
    }, true);
    this.burstRing(x1, y1, 10, 0xfff27a, 380, 8);
  }

  /** Lightning from the sky. */
  bolt(x: number, y: number) {
    this.propPop('lightning', x, y - 50, 150, 0.35);
    const pts = this.jagged(x + (Math.random() - 0.5) * 120, y - 700, x, y, 12, 70);
    this.timedGfx(0.25, this.over, (p, g) => {
      g.clear().poly(pts, false).stroke({ width: 18 * (1 - p) + 3, color: 0xbfe0ff, alpha: 1 - p });
      g.poly(pts, false).stroke({ width: 5, color: 0xffffff, alpha: 1 - p });
    }, true);
    this.ring(x, y + 40, 0xbfe0ff, 120, 0.35, 8);
    this.sparks(x, y, 0, 1, 14, 0xfff27a, 500);
  }

  /** Delivery truck sweeping across the arena at height y. */
  truck(arenaW: number, y: number, dir: number, dur: number, art = 'truck') {
    const c = new Container();
    const tex = propTex(art);
    if (tex) {
      const sp = new Sprite(tex);
      sp.anchor.set(0.5, 0.9);
      sp.scale.set(230 / tex.width, 230 / tex.width / DEPTH.k);
      c.addChild(sp);
    }
    const g = new Graphics();
    if (tex) g.visible = false;
    const W = 220, H = 96;
    g.roundRect(-W / 2, -H, W * 0.68, H, 10).fill(0xf08a24).stroke({ width: 5, color: 0x2a1d14 });
    g.roundRect(-W / 2 + W * 0.7, -H * 0.8, W * 0.3, H * 0.8, 12).fill(0xd06f12).stroke({ width: 5, color: 0x2a1d14 });
    g.roundRect(-W / 2 + W * 0.74, -H * 0.72, W * 0.2, H * 0.3, 6).fill(0xbfe8ff).stroke({ width: 3, color: 0x2a1d14 });
    g.roundRect(-W / 2 + 20, -H * 0.7, W * 0.4, H * 0.32, 4).fill(0xffffff);
    g.circle(-W / 2 + 40, 0, 18).circle(W / 2 - 40, 0, 18).fill(0x2a1d14);
    g.circle(-W / 2 + 40, 0, 7).circle(W / 2 - 40, 0, 7).fill(0x9aa3ad);
    c.addChild(g);
    c.scale.set(dir, 1 / DEPTH.k);
    c.position.set(dir > 0 ? -260 : arenaW + 260, y + 30);
    this.over.addChild(c);
    const x0 = c.x, x1 = dir > 0 ? arenaW + 260 : -260;
    this.timed.push({
      obj: c, life: dur, max: dur,
      update: (p, o: Container) => {
        o.x = x0 + (x1 - x0) * p;
        o.y = y + 30 + Math.sin(p * 40) * 2;
        if (Math.random() < 0.5) this.dust(o.x - dir * 100, y + 34, 1, -dir, 0);
      },
    });
  }

  /** Shadow under the target, then (via splash) the fish leaps. */
  fishShadow(x: number, y: number, dur: number) {
    this.timedGfx(dur, this.under, (p, g) => {
      g.clear().ellipse(x, y, 30 + 90 * p, 12 + 34 * p).fill({ color: 0x0b2a3a, alpha: 0.25 + 0.45 * p });
    });
  }

  splash(x: number, y: number, fish = 'fish') {
    const c = new Container();
    const fishTex = propTex(fish) ?? propTex('fish');
    if (fishTex) {
      const sp = new Sprite(fishTex);
      sp.anchor.set(0.5);
      sp.scale.set(190 / fishTex.width);
      c.addChild(sp);
    }
    this.propPop('water', x, y - 30, 170, 0.6, { layer: 'over' });
    const g = new Graphics();
    if (fishTex) g.visible = false;
    g.ellipse(0, 0, 90, 42).fill(0x4f7fa0).stroke({ width: 6, color: 0x2a1d14 });
    g.poly([80, 0, 140, -40, 140, 40]).fill(0x3f6a88).stroke({ width: 6, color: 0x2a1d14 });
    g.ellipse(-10, 14, 70, 18).fill(0xc9dce8);
    g.circle(-54, -10, 9).fill(0xffffff).stroke({ width: 3, color: 0x2a1d14 });
    g.circle(-56, -10, 4).fill(0x2a1d14);
    g.moveTo(-88, 8).quadraticCurveTo(-74, 18, -62, 10).stroke({ width: 4, color: 0x2a1d14 });
    c.addChild(g);
    this.over.addChild(c);
    this.timed.push({
      obj: c, life: 0.8, max: 0.8,
      update: (p, o: Container) => {
        o.position.set(x, y - Math.sin(p * Math.PI) * 220);
        o.scale.set(1, 1 / DEPTH.k);
        o.rotation = -0.9 + p * 1.8;
        o.alpha = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
      },
    });
    for (let i = 0; i < 40; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const sp = 300 + Math.random() * 500;
      this.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.6 + Math.random() * 0.3, color: Math.random() < 0.5 ? 0x7fd0ff : 0xe6f7ff, size: 10 + Math.random() * 8, endSize: 4, grav: 1400, drag: 1 });
    }
    this.ring(x, y, 0x7fd0ff, 170, 0.5, 10);
  }

  /** Arena-wide darkness for the Blackout special. */
  darkness(x0: number, y0: number, w: number, h: number, dur: number) {
    this.timedGfx(dur, this.over, (p, g) => {
      const a = p < 0.08 ? p / 0.08 : p > 0.9 ? (1 - p) / 0.1 : 1;
      g.clear().rect(x0, y0, w, h).fill({ color: 0x05060c, alpha: 0.72 * a });
    });
  }

  explosion(x: number, y: number, color = 0xff8a2a, scale = 1) {
    this.propPop('fire', x, y, 170 * scale, 0.5, { rise: 30 });
    this.ring(x, y, color, 220 * scale, 0.45, 14);
    this.ring(x, y, 0xffffff, 140 * scale, 0.3, 8);
    for (let i = 0; i < 40 * scale; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 250 + Math.random() * 600;
      this.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7 - 120, life: 0.4 + Math.random() * 0.4, color: Math.random() < 0.5 ? color : 0xffd25a, size: 18 + Math.random() * 16, endSize: 2, drag: 3, add: true });
    }
    this.dust(x, y + 30, 10);
  }

  /** Chef eats: plate pop + golden sparkles. */
  feast(x: number, y: number, big: boolean) {
    if (this.propPop('dish', x, y - 30, big ? 90 : 64, big ? 1.1 : 0.8, { rise: 30 })) {
      for (let i = 0; i < (big ? 30 : 14); i++) this.sparkle(x, y + 60, i % 2 ? 0xffd23f : 0x6dff9a);
      return;
    }
    this.timedGfx(big ? 1 : 0.7, this.over, (p, g) => {
      const k = p < 0.2 ? p / 0.2 : 1;
      // a dish pops up above the head, bobbing, then fades
      const yy = y - 26 - p * 30 + Math.sin(p * Math.PI * 4) * 3;
      g.clear().ellipse(x, yy, 34 * k, 12 * k).fill({ color: 0xffffff, alpha: 1 - p }).stroke({ width: 3, color: 0x2a1d14, alpha: 1 - p });
      g.circle(x, yy - 8, 14 * k).fill({ color: 0xff9a3c, alpha: 1 - p });
      g.circle(x - 6 * k, yy - 13, 4 * k).fill({ color: 0x6dbf4a, alpha: 1 - p });
    });
    for (let i = 0; i < (big ? 30 : 14); i++) this.sparkle(x, y + 60, i % 2 ? 0xffd23f : 0x6dff9a);
  }

  heartbeat(x: number, y: number) {
    this.ring(x, y, 0x6dff9a, 120, 0.5, 8, 1);
    this.ring(x, y, 0xffffff, 80, 0.35, 5, 1);
    // ECG blip drawn across the chest
    this.timedGfx(0.6, this.over, (p, g) => {
      const w = 90, pts = [-w, 0, -30, 0, -18, -26, -6, 30, 6, -46, 18, 0, w, 0];
      g.clear().poly(pts.map((v, i) => (i % 2 ? y + v : x + v)), false).stroke({ width: 5, color: 0x6dff9a, alpha: 1 - p });
    }, true);
  }

  /** Ram / pull: speed streaks along an angle. */
  streaks(x: number, y: number, angle: number, color: number) {
    for (let i = 0; i < 12; i++) {
      const a = angle + Math.PI + (Math.random() - 0.5) * 0.5;
      const sp = 500 + Math.random() * 400;
      this.spawn({ x: x + (Math.random() - 0.5) * 40, y: y + (Math.random() - 0.5) * 40, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.25, color, size: 8, endSize: 2, drag: 2, add: true, stretch: 0.02 });
    }
  }

  // ---------------- painted props (from the props sheet) ----------------

  /** A painted prop that pops in, holds and fades. Returns false when there's no art (caller draws a fallback). */
  /** Play a drawn strip on one sprite so neighbouring frames never stack or repop. */
  propStrip(names: string[], x: number, y: number, size: number, duration: number, flip: number, layer: 'over' | 'under' = 'over', simulationTimed = false) {
    const frames = names.map(propTex);
    const available = frames.filter(texture => texture !== undefined);
    if (!available.length || duration <= 0) return false;
    const slots = frames.map(Boolean);
    const sprite = new Sprite(available[0]);
    const scale = size / Math.max(...available.map(texture => Math.max(texture.width, texture.height)));
    sprite.anchor.set(.5);
    sprite.position.set(x, y);
    sprite.scale.set(scale * flip, scale / DEPTH.k);
    (layer === 'under' ? this.under : this.over).addChild(sprite);
    this.timed.push({
      obj: sprite, life: duration, max: duration, simulationTimed,
      update: (progress) => {
        sprite.texture = frames[stripFrameIndex(slots, progress)] ?? available[0];
      },
    });
    return true;
  }

  propPop(name: string | undefined, x: number, y: number, size: number, dur: number, opts: { rise?: number; spin?: number; flip?: number; angle?: number; alpha?: number; delay?: number; visibleWhile?: () => boolean; layer?: 'over' | 'under'; additive?: boolean } = {}) {
    const tex = propTex(name);
    if (!tex) return false;
    const sp = new Sprite(tex);
    sp.anchor.set(0.5);
    const k = size / Math.max(tex.width, tex.height);
    if (opts.additive) sp.blendMode = 'add';
    const delay = opts.delay ?? 0;
    sp.visible = false;
    (opts.layer === 'under' ? this.under : this.over).addChild(sp);
    this.timed.push({
      obj: sp, life: dur + delay, max: dur + delay,
      update: (progress, o: Sprite) => {
        const elapsed = progress * (dur + delay) - delay;
        if (elapsed < 0) return;
        o.visible = opts.visibleWhile?.() ?? true;
        if (!o.visible) return;
        const p = elapsed / dur;
        const pop = p < 0.15 ? 0.6 + (p / 0.15) * 0.55 : p < 0.25 ? 1.15 - ((p - 0.15) / 0.1) * 0.15 : 1;
        o.scale.set(k * pop * (opts.flip ?? 1), (k * pop) / DEPTH.k);
        o.position.set(x, y - (opts.rise ?? 0) * p);
        o.rotation = (opts.angle ?? 0) + (opts.spin ?? 0) * p;
        o.alpha = (opts.alpha ?? 1) * (p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1);
      },
    });
    return true;
  }

  // ---------------- M4 generic cues ----------------

  /** Projectile tracer from (x0,y0) to (x1,y1): a bright streak that travels, then a pop. */
  /** clock for the Gacha device spark budget */
  private clock = 0;
  private deviceSparkTimes: number[] = [];

  /**
   * A Gacha device shot (turret nail, drone bolt, bumper spark): a slim tracer from the device's own
   * muzzle, a small muzzle flash, and an impact puff. Impact puffs are capped (at most 6 in any
   * 0.35 s) so several turrets and drones at once in Tag or Royale never fog the fighters.
   */
  deviceShot(x0: number, y0: number, x1: number, y1: number, color: number, dur = 0.12, flash = false) {
    this.timedGfx(dur + 0.06, this.over, (p, g) => {
      const t = Math.min(1, p * 1.3);
      const hx = x0 + (x1 - x0) * t, hy = y0 + (y1 - y0) * t;
      const tx = x0 + (x1 - x0) * Math.max(0, t - 0.3), ty = y0 + (y1 - y0) * Math.max(0, t - 0.3);
      g.clear().moveTo(tx, ty).lineTo(hx, hy).stroke({ width: 3.5, color, alpha: 0.85 * (1 - p * 0.5) });
      g.moveTo(tx, ty).lineTo(hx, hy).stroke({ width: 1.5, color: 0xffffff, alpha: 1 - p * 0.5 });
      g.circle(hx, hy, 3.5).fill({ color: 0xffffff, alpha: 1 - p * 0.3 });
      if (flash && p < 0.4) g.circle(x0, y0, 3 + 8 * (1 - p / 0.4)).fill({ color: 0xfff1b8, alpha: 0.9 * (1 - p / 0.4) });
    }, true);
    this.deviceSparkTimes = this.deviceSparkTimes.filter(at => at > this.clock - 0.35);
    if (this.deviceSparkTimes.length >= 6) return;
    this.deviceSparkTimes.push(this.clock);
    this.burstRing(x1, y1, 3, color, 220, 6);
  }

  tracer(x0: number, y0: number, x1: number, y1: number, color: number, dur = 0.15, prop?: string, straight = false) {
    const tex = propTex(prop);
    if (tex) {
      // the painted object itself flies along the path, spinning, with a short trail
      const sp = new Sprite(tex);
      sp.anchor.set(0.5);
      const k = 34 / Math.max(tex.width, tex.height);
      this.over.addChild(sp);
      const fly = Math.max(0.12, dur * 1.3);
      this.timed.push({ obj: sp, life: fly, max: fly, update: (p, o: Sprite) => {
        o.position.set(x0 + (x1 - x0) * p, y0 + (y1 - y0) * p - (straight ? 0 : Math.sin(p * Math.PI) * 18));
        o.scale.set(k, k / DEPTH.k);
        o.rotation = straight ? Math.atan2(y1 - y0, x1 - x0) : p * 9;
      } });
      this.timedGfx(fly, this.over, (p, g) => {
        const t = p, tx = x0 + (x1 - x0) * Math.max(0, t - 0.25), ty = y0 + (y1 - y0) * Math.max(0, t - 0.25);
        g.clear().moveTo(tx, ty).lineTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t).stroke({ width: 4, color, alpha: 0.6 });
      }, true);
      this.timed.push({ obj: new Container(), life: fly, max: fly, update: (p) => { if (p > 0.97) this.burstRing(x1, y1, 6, color, 260, 7); } });
      return;
    }
    this.timedGfx(dur + 0.08, this.over, (p, g) => {
      const t = Math.min(1, p * 1.4);
      const hx = x0 + (x1 - x0) * t, hy = y0 + (y1 - y0) * t;
      const tx = x0 + (x1 - x0) * Math.max(0, t - 0.35), ty = y0 + (y1 - y0) * Math.max(0, t - 0.35);
      g.clear().moveTo(tx, ty).lineTo(hx, hy).stroke({ width: 7, color, alpha: 0.9 * (1 - p * 0.5) });
      g.moveTo(tx, ty).lineTo(hx, hy).stroke({ width: 2.5, color: 0xffffff, alpha: 1 - p * 0.5 });
      g.circle(hx, hy, 7).fill({ color: 0xffffff, alpha: 1 - p * 0.3 });
    }, true);
    this.burstRing(x1, y1, 6, color, 260, 7);
  }

  /** Something falls from the sky onto (x,y): shadow grows, object drops, dust on landing. */
  dropObj(x: number, y: number, color: number, dur: number, prop?: string, size?: number) {
    const fall = Math.max(0.05, dur);
    this.timedGfx(fall, this.under, (p, g) => {
      g.clear().ellipse(x, y, 16 + 30 * p, 6 + 12 * p).fill({ color: 0x000000, alpha: 0.2 + 0.3 * p });
    });
    const tex = propTex(prop);
    if (tex) {
      const sp = new Sprite(tex);
      sp.anchor.set(0.5, 0.85);
      const k = (size ?? (prop === 'wreckingBall' || prop === 'boulder' ? 96 : 66)) / Math.max(tex.width, tex.height);
      this.over.addChild(sp);
      this.timed.push({ obj: sp, life: fall + 0.25, max: fall + 0.25, update: (q, o: Sprite) => {
        const p = Math.min(1, (q * (fall + 0.25)) / fall);
        o.position.set(x, y - (420 * (1 - p * p)) / DEPTH.k);
        const sq = p >= 1 ? 1 + Math.sin(((q * (fall + 0.25) - fall) / 0.25) * Math.PI) * 0.15 : 1;
        o.scale.set(k * sq, (k / sq) / DEPTH.k);
        o.alpha = q > 0.85 ? 1 - (q - 0.85) / 0.15 : 1;
      } });
    } else {
      this.timedGfx(fall, this.over, (p, g) => {
        const yy = y - 420 * (1 - p * p) - 30;
        g.clear().circle(x, yy, 26).fill(color).stroke({ width: 4, color: 0x2a1d14 });
        g.circle(x - 8, yy - 8, 7).fill({ color: 0xffffff, alpha: 0.35 });
      });
    }
    const land = () => {
      this.dust(x, y, 8);
      this.ring(x, y, 0xffffff, 90, 0.3, 6);
      this.propPop('dust', x, y - 20, 90, 0.5, { rise: 20 });
    };
    this.timed.push({ obj: new Container(), life: fall, max: fall, update: (p) => { if (p > 0.97) land(); } });
  }

  shockwave(x: number, y: number, color: number) {
    this.ring(x, y, color, 280, 0.5, 14);
    this.ring(x, y, 0xffffff, 200, 0.35, 6);
    this.burstRing(x, y - 40, 16, color, 520, 9);
  }

  burstAt(x: number, y: number, color: number, n = 24) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 150 + Math.random() * 420;
      this.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: 0.5 + Math.random() * 0.3, color, size: 10 + Math.random() * 10, endSize: 2, grav: 700, drag: 2, square: Math.random() < 0.5, spin: 10 });
    }
    this.ring(x, y, color, 110, 0.35, 7);
  }

  /** Crossed slash marks over a target (scythe, shears, snips). */
  crossSlash(x: number, y: number, angle: number, color: number) {
    this.timedGfx(0.25, this.over, (p, g) => {
      g.clear();
      for (const k of [-1, 1]) {
        const a = angle + k * 0.8;
        const l = 70 * Math.min(1, p * 3);
        g.moveTo(x - Math.cos(a) * l, y - Math.sin(a) * l).lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
          .stroke({ width: 9 * (1 - p) + 2, color, alpha: 1 - p });
      }
    }, true);
  }

  /** Programmer's undo: a clock-face sweep counter-clockwise. */
  rewind(x: number, y: number, color: number) {
    this.timedGfx(0.6, this.over, (p, g) => {
      g.clear().circle(x, y, 46).stroke({ width: 4, color, alpha: 1 - p });
      g.arc(x, y, 46, -Math.PI / 2, -Math.PI / 2 - Math.PI * 2 * p, true).stroke({ width: 10, color: 0xffffff, alpha: 0.8 * (1 - p) });
    }, true);
  }

  /** Airstrike plane silhouette crossing over (x, y). */
  plane(arenaW: number, y: number, dir: number, dur: number, color: number) {
    const tex = propTex('plane');
    if (tex) {
      const sp = new Sprite(tex);
      sp.anchor.set(0.5);
      const k = 200 / tex.width;
      this.over.addChild(sp);
      const x0 = dir > 0 ? -200 : arenaW + 200, x1 = dir > 0 ? arenaW + 200 : -200;
      this.timed.push({ obj: sp, life: dur, max: dur, update: (p, o: Sprite) => {
        o.position.set(x0 + (x1 - x0) * p, y + Math.sin(p * 12) * 6);
        o.scale.set(k * dir, k / DEPTH.k);
      } });
      return;
    }
    const g = new Graphics();
    g.poly([-90, 0, 70, -10, 100, 0, 70, 10]).fill(color).stroke({ width: 4, color: 0x2a1d14 });
    g.poly([-10, -6, 20, -70, 40, -70, 30, -6]).fill(color).stroke({ width: 4, color: 0x2a1d14 });
    g.poly([-10, 6, 20, 70, 40, 70, 30, 6]).fill(color).stroke({ width: 4, color: 0x2a1d14 });
    g.poly([-90, 0, -70, -30, -60, -30, -70, 0]).fill(color).stroke({ width: 3, color: 0x2a1d14 });
    g.scale.set(dir, 1);
    this.over.addChild(g);
    const x0 = dir > 0 ? -200 : arenaW + 200, x1 = dir > 0 ? arenaW + 200 : -200;
    this.timed.push({ obj: g, life: dur, max: dur, update: (p, o: Graphics) => { o.position.set(x0 + (x1 - x0) * p, y); } });
  }

  /** victory confetti over the arena in the winners' colour, gold and white */
  confetti(color: number) {
    const cols = [color, 0xffd23f, 0xffffff, color, 0x6dff9a];
    for (let i = 0; i < 120; i++) {
      this.spawn({
        x: -40 + Math.random() * 600, y: -260 - Math.random() * 200,
        vx: (Math.random() - 0.5) * 160, vy: 80 + Math.random() * 220,
        life: 2.2 + Math.random() * 1.4, color: cols[i % cols.length],
        size: 9 + Math.random() * 7, endSize: 8, grav: 260, drag: 1.2, square: true, spin: (Math.random() - 0.5) * 14,
      });
    }
  }

  // ---------------- cast indicators ----------------

  /** Lock-on reticle that follows the skill's target for a moment. */
  reticle(at: () => { x: number; y: number }, color: number, dur = 0.7) {
    this.timedGfx(dur, this.under, (p, g) => {
      const a = at();
      const r = 70 - 26 * Math.min(1, p * 4);
      const al = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
      g.clear();
      g.circle(a.x, a.y, r).stroke({ width: 10, color: 0xffffff, alpha: 0.55 * al });
      g.circle(a.x, a.y, r).stroke({ width: 5, color, alpha: 0.95 * al });
      for (let i = 0; i < 4; i++) {
        const ang = i * (Math.PI / 2) + p * 2.5;
        const cx = Math.cos(ang), cy = Math.sin(ang);
        g.moveTo(a.x + cx * (r + 4), a.y + cy * (r + 4)).lineTo(a.x + cx * (r + 22), a.y + cy * (r + 22)).stroke({ width: 11, color: 0xffffff, alpha: 0.6 * al });
        g.moveTo(a.x + cx * (r + 4), a.y + cy * (r + 4)).lineTo(a.x + cx * (r + 22), a.y + cy * (r + 22)).stroke({ width: 6, color, alpha: al });
      }
      g.circle(a.x, a.y, r * 0.35).fill({ color, alpha: 0.25 * al });
    });
  }

  /** A quick ground line from caster to target: who is aiming at whom. */
  telegraph(from: () => { x: number; y: number }, to: () => { x: number; y: number }, color: number, dur = 0.4) {
    this.timedGfx(dur, this.under, (p, g) => {
      const a = from(), b = to();
      const al = (1 - p) * 0.8;
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      g.clear();
      // dashes marching toward the target
      for (let d = ((p * 160) % 32); d < len - 30; d += 32)
        g.moveTo(a.x + ux * d, a.y + uy * d).lineTo(a.x + ux * (d + 16), a.y + uy * (d + 16)).stroke({ width: 11, color: 0xffffff, alpha: al * 0.5 }).moveTo(a.x + ux * d, a.y + uy * d).lineTo(a.x + ux * (d + 16), a.y + uy * (d + 16)).stroke({ width: 6, color, alpha: al });
      const hx = b.x - ux * 30, hy = b.y - uy * 30;
      g.poly([hx + ux * 22, hy + uy * 22, hx - uy * 14, hy + ux * 14, hx + uy * 14, hy - ux * 14]).fill({ color, alpha: al });
    });
  }

  /** Flash of rays behind the caster at the moment it fires a skill. */
  castBurst(x: number, y: number, color: number, special: boolean) {
    const n = special ? 14 : 9;
    this.timedGfx(special ? 0.5 : 0.35, this.over, (p, g) => {
      g.clear();
      const r0 = 20 + 60 * p, r1 = (special ? 130 : 95) * (0.5 + p * 0.7);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + p * 0.6;
        const w = 0.09;
        g.poly([x + Math.cos(a - w) * r0, y + Math.sin(a - w) * r0, x + Math.cos(a) * r1, y + Math.sin(a) * r1, x + Math.cos(a + w) * r0, y + Math.sin(a + w) * r0])
          .fill({ color, alpha: 0.75 * (1 - p) });
      }
      g.circle(x, y, 26 * (1 - p)).fill({ color: 0xffffff, alpha: 0.8 * (1 - p) });
    }, true);
  }

  update(dt: number, simDt = dt) {
    this.clock += dt;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.s.removeFromParent();
        this.pool.push(p.s);
        this.particles.splice(i, 1);
        continue;
      }
      const k = 1 - p.life / p.max;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr;
      p.vy = p.vy * dr + p.grav * dt;
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      const sc = p.s0 + (p.s1 - p.s0) * k;
      if (p.stretch) {
        const sp = Math.hypot(p.vx, p.vy);
        p.s.rotation = Math.atan2(p.vy, p.vx);
        p.s.scale.set(sc * (1 + sp * p.stretch), sc * 0.6);
      } else {
        p.s.scale.set(sc);
        p.s.rotation += p.spin * dt;
      }
      p.s.alpha = p.a0 * (k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1);
    }
    for (let i = this.timed.length - 1; i >= 0; i--) {
      const t = this.timed[i];
      const elapsed = t.simulationTimed ? simDt : dt;
      t.life -= elapsed;
      if (t.life <= 0) {
        t.obj.destroy({ children: true });
        this.timed.splice(i, 1);
        continue;
      }
      t.update(1 - t.life / t.max, t.obj, elapsed);
    }
  }

  clear() {
    for (const p of this.particles) p.s.removeFromParent();
    this.particles = [];
    for (const t of this.timed) t.obj.destroy({ children: true });
    this.timed = [];
    this.damageLabels.clear();
  }
}
