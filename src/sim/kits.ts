import { PILOT_MOVES } from './pilotMoves';
import { SR2_COMPANION_KITS } from './kitsSr2Companions';
import { SR2_TERRAIN_KITS } from './kitsSr2Terrain';
import { SR2_CASTER_KITS } from './kitsSr2Casters';
import { DT } from './constants';
import { triggerPassive } from './passive';
import type { Sim } from './sim';
import type { Cinematic, Fighter, Hazard, StatusKind } from './types';
import { KITS2, zoneTick } from './kits2';
import { PREMIUM_KITS } from './kitsPremium';
import { SSR_KITS } from './kitsSsr';
import { SSR2_KITS } from './kitsSsr2';
import { datan2, dcos, dhypot, dsin } from './dmath';

/**
 * Character kits: the behaviour behind each job's passive, active skill and special.
 * The player-facing text (simple + detailed) lives with the stats in src/data/roster.ts;
 * keep the numbers there in sync with the numbers here.
 *
 * Kits define their own range and warnings. Most skills ignore guard, and
 * individual moves can opt into evasion and guard checks.
 */
export interface Kit {
  init?(sim: Sim, f: Fighter): void;
  /** passive logic every tick */
  tick?(sim: Sim, f: Fighter): void;
  /** damage multiplier for a swing that is about to connect */
  strikeBonus?(sim: Sim, a: Fighter, b: Fighter, heavy: boolean): number;
  onAttackRelease?(sim: Sim, fighter: Fighter): void;
  /** a swing connected (clean hit or blocked) */
  onLanded?(sim: Sim, a: Fighter, b: Fighter, blocked: boolean): void;
  beforeMove?(sim: Sim, f: Fighter): void;
  afterCollision?(sim: Sim, f: Fighter): void;
  onDisplaced?(sim: Sim, f: Fighter, dx: number, dy: number): void;
  knockMul?(sim: Sim, f: Fighter, impulse: number): number;
  onDodge?(sim: Sim, f: Fighter, attacker: Fighter): void;
  saveLethal?(sim: Sim, f: Fighter): boolean;
  onDamaged?(sim: Sim, f: Fighter, dmg: number): void;
  onBump?(sim: Sim, f: Fighter, other: Fighter, force: number): void;
  critBonus?(sim: Sim, f: Fighter, target?: Fighter): number;
  speedMul?(sim: Sim, f: Fighter): number;
  immune?: StatusKind[];
  atkMul?(sim: Sim, f: Fighter): number;
  defMul?(sim: Sim, f: Fighter): number;
  rhythmMul?(sim: Sim, f: Fighter): number;
  rangeMul?(sim: Sim, f: Fighter): number;
  attackTempoMul?(sim: Sim, f: Fighter): number;
  windupMul?(sim: Sim, f: Fighter): number;
  guardDamageBonus?(sim: Sim, f: Fighter): number;
  evasionBonus?(sim: Sim, f: Fighter): number;
  blockBonus?: number;
  parryMul?: number;
  /** this fighter's basic attack can't be blocked or parried (Locksmith) */
  swingUnblockable?(sim: Sim, a: Fighter, b: Fighter): boolean;
  /** this fighter's basic attack can't be dodged (Lighthouse Keeper) */
  swingUndodgeable?(sim: Sim, a: Fighter, b: Fighter): boolean;
  /** return true when one of this fighter's kit objects takes an incoming swing instead (`ranged`: a shot, not a melee swing) */
  interceptSwing?(sim: Sim, f: Fighter, attacker: Fighter, ranged: boolean): boolean;
  /** guaranteed crit on the next swing (Waiter) */
  forceCrit?(sim: Sim, f: Fighter, target?: Fighter): boolean;
  /** damage multiplier this attacker gets against a marked target */
  markBonus?: number;
  healMul?: number;
  /** share of damage dealt that heals the attacker */
  lifesteal?(sim: Sim, f: Fighter): number;
  damageTakenMul?(sim: Sim, f: Fighter): number;
  /** multiplier on skill damage this fighter takes from `from` (Teacher) */
  skillTakenMul?(sim: Sim, f: Fighter, from: Fighter): number;
  /** return true to reduce an incoming skill hit (Lawyer's Objection) */
  mitigateSkill?(sim: Sim, f: Fighter, from: Fighter): boolean;
  onEnemyCast?(sim: Sim, f: Fighter, caster: Fighter): void;
  onParryOrDodge?(sim: Sim, f: Fighter): void;
  onBlock?(sim: Sim, f: Fighter): void;
  /** burrowed / out of play: can't be hit, doesn't collide */
  hidden?(sim: Sim, f: Fighter): boolean;
  /** skip swinging this tick (reloading, burrowed…) */
  noSwing?(sim: Sim, f: Fighter): boolean;
  /** a fighter bounced off one of this kit's solid hazards */
  onSolidHit?(sim: Sim, h: Hazard, f: Fighter, speed: number): void;
  /** a swing (not a skill) of this fighter crit */
  onCrit?(sim: Sim, a: Fighter, b: Fighter): void;
  ignoresWetSlow?: boolean;
  statusesChanged?(sim: Sim, f: Fighter): void;
  hazardTick?(sim: Sim, h: Hazard): void;
  /** runs every tick while the fighter is in its 'cast' state */
  castTick?(sim: Sim, f: Fighter, foe?: Fighter): void;
  cinematicTick?(sim: Sim, f: Fighter, sequence: Cinematic): void;
  active: { castTime: number; canCast(sim: Sim, f: Fighter, foe?: Fighter): boolean; cast(sim: Sim, f: Fighter, foe?: Fighter): void };
  special: { castTime: number; canCast?(sim: Sim, f: Fighter, foe?: Fighter): boolean; cast(sim: Sim, f: Fighter, foe?: Fighter): void };
}

const gap = (sim: Sim, f: Fighter, foe: Fighter) => sim.dist(f, foe) - foe.def.radius;
const pct = (f: Fighter, p: number) => f.maxHp * p;
const angleTo = (f: Fighter, foe: Fighter) => datan2(foe.y - f.y, foe.x - f.x);

// ---------------------------------------------------------------- Chef
const CHEF_BUFFS: StatusKind[] = ['spicy', 'hearty', 'light'];
const chef: Kit = {
  onLanded(sim, a) {
    a.kit.ingredients = (a.kit.ingredients ?? 0) + 1;
    if (a.kit.ingredients >= 4 && triggerPassive(a, sim.t)) {
      a.kit.ingredients = 0;
      const buff = CHEF_BUFFS[Math.floor(sim.rng.next() * 3)];
      sim.fx('feast', a.idx, a.idx, a.x, a.y);
      sim.heal(a, pct(a, 0.06));
      sim.applyStatus(a, { kind: buff, duration: 6 }, a.idx);
    }
  },
  active: {
    castTime: PILOT_MOVES.chef.duration,
    canCast: (sim, f, foe) => !!foe && gap(sim, f, foe) <= f.def.range * 1.25,
    cast(sim, f, foe) {
      if (!foe) return;
      const move = PILOT_MOVES.chef;
      const reaches = () => f.state === 'cast' && f.casting === 'active' && sim.alive(foe) &&
        sim.battlefield(f) === sim.battlefield(foe) && gap(sim, f, foe) <= f.def.range * 1.25;
      sim.afterCast(f, move.contact, () => {
        if (f.state !== 'cast' || f.casting !== 'active') return;
        sim.fx('cone', f.idx, foe.idx, f.x, f.y, angleTo(f, foe), .24);
        if (!reaches()) return;
        const chained = sim.has(foe, 'burn');
        const hit = sim.skillHit(f, foe, chained ? .82 : 1.25, {
          dodgeable: true, knock: chained ? 0 : 260, statuses: [{ kind: 'burn', duration: 2.5 }],
        });
        if (!chained || !hit) return;
        sim.afterCast(f, move.follow - move.contact, () => {
          if (!reaches()) return;
          sim.note(foe, 'FLARE-UP', 0xff6a3a);
          sim.fx('burst', f.idx, foe.idx, foe.x, foe.y, 0, .2, 0xff6a3a);
          sim.skillHit(f, foe, .55, { dodgeable: true, canCrit: false, knock: 560 });
        });
      });
    },
  },
  special: {
    castTime: 0.6,
    // Full Course: a covered platter slams onto the rival, then Luca eats the meal
    cast(sim, f, foe) {
      if (foe && gap(sim, f, foe) <= f.def.range * 1.8) {
        sim.fx('feast', f.idx, foe.idx, foe.x, foe.y, 0, .6);
        sim.afterCast(f, .15, () => {
          if (sim.alive(f) && sim.alive(foe)) sim.skillHit(f, foe, 1.5, { knock: 420, canCrit: false });
        });
      }
      sim.after(.35, () => {
        if (!sim.alive(f)) return;
        sim.fx('feast', f.idx, f.idx, f.x, f.y, 0, 1);
        sim.heal(f, pct(f, .12));
        for (const b of CHEF_BUFFS) sim.applyStatus(f, { kind: b, duration: 5 }, f.idx);
      });
    },
  },
};

// ---------------------------------------------------------------- Firefighter
const firefighter: Kit = {
  immune: ['burn'],
  ignoresWetSlow: true,
  defMul: (sim, f) => (sim.has(f, 'wet') ? 1.08 : 1), // soaked gear
  active: {
    castTime: PILOT_MOVES.firefighter.duration,
    canCast: (sim, f, foe) => !!foe && gap(sim, f, foe) <= 330,
    cast(_sim, f) {
      f.kit.hoseTicks = 0;
      f.statuses = f.statuses.filter((s) => s.kind !== 'burn');
    },
  },
  castTick(sim, f, foe) {
    if (f.casting !== 'active') return;
    const pulses = PILOT_MOVES.firefighter.pulses;
    const index = f.kit.hoseTicks ?? 0;
    if (index >= pulses.length || f.stateT + 1e-9 < pulses[index]) return;
    f.kit.hoseTicks = index + 1;
    const finisher = index === pulses.length - 1;
    if (!foe) return;
    const inRange = gap(sim, f, foe) <= 380;
    const hit = inRange && sim.skillHit(f, foe, finisher ? .46 : .34, {
      canCrit: false, knock: finisher ? 260 : 125, statuses: [{ kind: 'wet', duration: 4 }],
    });
    sim.fx('stream', f.idx, foe.idx, f.x, f.y, angleTo(f, foe), 0.25, undefined, hit ? 'contact' : inRange ? 'miss' : 'short');
    // the last burst leaves a puddle that soaks rivals who step in
    if (finisher && inRange) sim.spawnHazard({ kind: 'zone', owner: f.idx, x: foe.x, y: foe.y, vx: 0, vy: 0, r: 55, life: 2, data: { type: 5 } });
  },
  hazardTick(sim, h) {
    if (h.kind === 'zone') zoneTick(sim, h);
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      const { x, y } = foe;
      // the door flies first, then the fireball follows
      if (sim.dist(f, foe) <= 520) {
        sim.fx('shot', f.idx, foe.idx, foe.x, foe.y, 0, .2, 0xc98b5a);
        sim.afterCast(f, .15, () => {
          if (sim.alive(f) && sim.alive(foe)) sim.skillHit(f, foe, .5, { knock: 200, canCrit: false });
        });
      }
      sim.warnArea(f, x, y, 95, .4);
      sim.afterCast(f, .4, () => {
        if (!sim.alive(f)) return;
        sim.fx('explosion', f.idx, f.idx, x, y, 0, .6);
        for (const rival of sim.enemiesOf(f)) {
          if (dhypot(rival.x - x, rival.y - y) > 95 + rival.def.radius) continue;
          const wet = sim.has(rival, 'wet');
          if (sim.skillHit(f, rival, wet ? 3.35 : 2.6, { knock: 630, statuses: [{ kind: 'burn', duration: 4 }] })) {
            rival.statuses = rival.statuses.filter((status) => status.kind !== 'wet');
          }
        }
      });
    },
  },
};

// ---------------------------------------------------------------- Electrician
const electrician: Kit = {
  strikeBonus(sim, a) {
    a.kit.armed = ((a.kit.landed ?? 0) + 1) % 4 === 0 && (a.kit.passiveReadyAt ?? 0) <= sim.t ? 1 : 0;
    return a.kit.armed ? 1.6 : 1;
  },
  onLanded(sim, a, b, blocked) {
    if (blocked) return;
    a.kit.landed = (a.kit.landed ?? 0) + 1;
    if (!a.kit.armed) return;
    a.kit.armed = 0;
    if (!triggerPassive(a, sim.t)) return;
    sim.fx('zap', a.idx, b.idx, b.x, b.y);
    sim.note(b, 'SHOCK', 0xfff27a);
    if (sim.has(b, 'wet')) sim.applyStun(b, 1);
    else sim.stagger(b, 0.25);
  },
  active: {
    castTime: 0.3,
    canCast: (sim, f) => sim.hazards.filter((h) => h.owner === f.idx && h.kind === 'trap').length < 2,
    cast(sim, f) {
      sim.spawnHazard({ kind: 'trap', owner: f.idx, x: f.x, y: f.y, vx: 0, vy: 0, r: 44, life: 9 });
    },
  },
  hazardTick(sim, h) {
    if (h.kind !== 'trap' || h.age < 0.6) return;
    const owner = sim.fighters[h.owner];
    // two armed traps link with a live wire; rivals crossing it are zapped (once a second each)
    const pair = sim.hazards.filter((o) => o.owner === h.owner && o.kind === 'trap' && !o.dead && o.age >= 0.6);
    if (pair.length === 2 && pair[0] === h) {
      const [p, q] = pair;
      const lx = q.x - p.x, ly = q.y - p.y, l2 = lx * lx + ly * ly || 1;
      for (const e of sim.enemiesOf(owner)) {
        const u = Math.max(0, Math.min(1, ((e.x - p.x) * lx + (e.y - p.y) * ly) / l2));
        if (dhypot(e.x - (p.x + lx * u), e.y - (p.y + ly * u)) > e.def.radius + 8) continue;
        if ((h.data[`w${e.idx}`] ?? 0) > h.age) continue;
        h.data[`w${e.idx}`] = h.age + 1;
        sim.fx('zap', owner.idx, e.idx, e.x, e.y);
        sim.skillHit(owner, e, .5, { canCrit: false, knock: 60 });
      }
    }
    for (const e of sim.enemiesOf(owner)) {
      if (dhypot(e.x - h.x, e.y - h.y) > h.r + e.def.radius) continue;
      h.dead = true;
      sim.emit({ type: 'hazard', action: 'trigger', id: h.id, kind: h.kind, x: h.x, y: h.y });
      sim.fx('zap', owner.idx, e.idx, e.x, e.y);
      const d = dhypot(e.x - h.x, e.y - h.y) || 1;
      sim.skillHit(owner, e, 2.05, { canCrit: false, knock: 200, dir: { x: (e.x - h.x) / d, y: (e.y - h.y) / d }, stun: sim.has(e, 'wet') ? 2 : 1 });
      return;
    }
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      sim.fx('blackout', f.idx, foe.idx, foe.x, foe.y, 0, 4);
      sim.applyStatus(foe, { kind: 'blind', duration: 4 }, f.idx);
      for (let i = 0; i < 5; i++) {
        sim.after(0.4 + i * 0.6, () => {
          const t = sim.foeOf(f);
          if (!t || !sim.alive(f)) return;
          if (sim.dist(f, t) > 330) return;
          sim.fx('bolt', f.idx, t.idx, t.x, t.y);
          if (!sim.skillHit(f, t, i === 4 ? 1.1 : .61, { knock: 100, canCrit: false })) return;
          if (sim.has(t, 'wet')) {
            sim.applyStun(t, 0.6);
            // the strike chains off a wet rival to the nearest other rival
            const next = sim.enemiesOf(f).filter((e) => e !== t && sim.alive(e) && sim.dist(e, t) <= 260)
              .sort((p, q) => sim.dist(p, t) - sim.dist(q, t))[0];
            if (next) {
              sim.fx('bolt', f.idx, next.idx, next.x, next.y);
              sim.skillHit(f, next, .45, { knock: 80, canCrit: false });
            }
          } else sim.stagger(t, 0.25);
        });
      }
    },
  },
};

// ---------------------------------------------------------------- Nurse
const nurse: Kit = {
  // Bandage Wrap: when Mina or an ally loses 8%+ max HP in one blow, she wraps it: 35% of that hit heals back over 3 s
  tick(sim, f) {
    for (const a of sim.alliesOf(f)) {
      if (!sim.alive(a)) continue;
      const key = `hp${a.idx}`;
      const before = f.kit[key] ?? a.hp;
      const lost = before - a.hp;
      f.kit[key] = a.hp;
      if (lost >= a.maxHp * .08 && triggerPassive(f, sim.t)) {
        f.kit[`wrap${a.idx}`] = lost * .35 / 3;
        f.kit[`wrapT${a.idx}`] = sim.t + 3;
        sim.note(a, 'BANDAGED', 0x6dff9a);
        sim.fx('heartbeat', a.idx, a.idx, a.x, a.y, 0, .4);
      }
      if ((f.kit[`wrapT${a.idx}`] ?? 0) > sim.t) sim.heal(a, (f.kit[`wrap${a.idx}`] ?? 0) * DT);
    }
  },
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => !!foe && gap(sim, f, foe) <= f.def.range * 1.1,
    cast(sim, f, foe) {
      if (!foe) return;
      sim.fx('zap', f.idx, foe.idx, foe.x, foe.y);
      sim.skillHit(f, foe, 1.65, { dodgeable: true, stun: 0.9, knock: 160 });
      sim.heal(f, pct(f, 0.05));
    },
  },
  special: {
    castTime: 0.5,
    cast(sim, f) {
      sim.fx('heartbeat', f.idx, f.idx, f.x, f.y, 0, 5);
      sim.applyStatus(f, { kind: 'lifeSupport', duration: 5 }, f.idx);
      sim.after(5, () => {
        if (!sim.alive(f)) return;
        sim.fx('heartbeat', f.idx, f.idx, f.x, f.y, 0, 0.6);
        sim.heal(f, pct(f, .12));
      });
    },
  },
};

// ---------------------------------------------------------------- Courier
const courier: Kit = {
  tick(_sim, f) {
    const sp = dhypot(f.vx, f.vy);
    if (sp >= f.def.speed * 0.9 && (f.state === 'move' || f.state === 'windup' || f.state === 'recover')) {
      f.kit.momT = (f.kit.momT ?? 0) + DT;
      if (f.kit.momT >= 0.5) {
        f.kit.momT -= 0.5;
        f.kit.momentum = Math.min(8, (f.kit.momentum ?? 0) + 1);
      }
    }
  },
  strikeBonus: (_sim, a) => 1 + 0.1 * (a.kit.momentum ?? 0),
  onLanded(_sim, a, _b, blocked) {
    if (!blocked) a.kit.momentum = 0;
  },
  speedMul: (_sim, f) => (f.state === 'cast' && f.casting === 'active' ? 2.6 : 1),
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => !!foe && sim.dist(f, foe) < 430,
    cast(sim, f, foe) {
      if (!foe) return;
      const a = angleTo(f, foe);
      f.vx = dcos(a) * 950;
      f.vy = dsin(a) * 950;
      f.kit.rammed = 0;
      sim.fx('ram', f.idx, foe.idx, f.x, f.y, a, 0.4);
    },
  },
  castTick(sim, f, foe) {
    if (f.casting !== 'active' || f.kit.rammed || !foe) return;
    if (sim.dist(f, foe) > f.def.radius + foe.def.radius + 14) return;
    f.kit.rammed = 1;
    const mult = 1 + 0.1 * (f.kit.momentum ?? 0);
    f.kit.momentum = 0;
    sim.skillHit(f, foe, 1.25 * mult, { dodgeable: true, knock: 480 });
    // the scooter recoils off the rival
    const back = angleTo(foe, f);
    f.vx = dcos(back) * 320;
    f.vy = dsin(back) * 320;
    // the scooter leaves a skid mark that slows rivals
    sim.spawnHazard({ kind: 'zone', owner: f.idx, x: foe.x, y: foe.y, vx: 0, vy: 0, r: 60, life: 2, data: { type: 6 } });
  },
  hazardTick(sim, h) {
    if (h.kind === 'zone') zoneTick(sim, h);
  },
  special: {
    castTime: 0.4,
    cast(sim, f, foe) {
      // a horn honks and the rival's spot is marked before the truck arrives
      if (foe) sim.warnArea(f, foe.x, foe.y, 70, .3);
      for (let i = 0; i < 3; i++) {
        sim.after(0.3 + i * 0.55, () => {
          const t = sim.foeOf(f);
          if (!t || !sim.alive(f)) return;
          const dir = i % 2 === 0 ? 1 : -1;
          sim.fx('truck', f.idx, t.idx, t.x, t.y, dir > 0 ? 0 : Math.PI, 0.45);
          sim.skillHit(f, t, .95, { knock: 355, dir: { x: dir, y: 0 }, canCrit: false });
        });
      }
      sim.after(2, () => {
        const t = sim.foeOf(f);
        if (!t || !sim.alive(f)) return;
        sim.fx('bomb', f.idx, t.idx, t.x, t.y);
        sim.skillHit(f, t, 1.25, { stun: .85, knock: 175, canCrit: false });
      });
    },
  },
};

// ---------------------------------------------------------------- Fisher
const fisher: Kit = {
  tick(_sim, f) {
    f.kit.calm = (f.kit.calm ?? 0) + DT;
  },
  onDamaged(_sim, f) {
    f.kit.calm = 0;
  },
  critBonus: (_sim, f) => Math.min(0.4, 0.04 * Math.floor(f.kit.calm ?? 0)),
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => !!foe && sim.dist(f, foe) > 170 && sim.dist(f, foe) < 470,
    cast(_sim, f) { f.kit.hookReleased = 0; },
  },
  castTick(sim, f, foe) {
    if (f.casting !== 'active' || f.stateT < .1 || f.kit.hookReleased) return;
    f.kit.hookReleased = 1;
    if (!foe) return;
    const a = angleTo(f, foe);
    sim.spawnHazard({ kind: 'hook', owner: f.idx, x: f.x, y: f.y, vx: dcos(a) * 1000, vy: dsin(a) * 1000, r: 22, life: 0.55 });
  },
  hazardTick(sim, h) {
    if (h.kind !== 'hook') return;
    const owner = sim.fighters[h.owner];
    const foe = sim.foeOf(owner);
    if (!foe || !sim.alive(owner)) {
      h.dead = true;
      return;
    }
    if (dhypot(foe.x - h.x, foe.y - h.y) > h.r + foe.def.radius) return;
    h.dead = true;
    sim.emit({ type: 'hazard', action: 'trigger', id: h.id, kind: h.kind, x: h.x, y: h.y });
    if (sim.skillHit(owner, foe, 1.2, { dodgeable: true, knock: 0 })) {
      const a = datan2(owner.y - foe.y, owner.x - foe.x);
      foe.vx = dcos(a) * 700;
      foe.vy = dsin(a) * 700;
      owner.kit.reelUntil = sim.t + .36;
      sim.fx('pull', owner.idx, foe.idx, foe.x, foe.y, a, 0.4);
      sim.applyStun(foe, 0.35);
      sim.applyStatus(foe, { kind: 'wet', duration: 3 }, owner.idx);
    }
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      const { x, y } = foe;
      sim.fx('fish', f.idx, foe.idx, x, y, 0, .6);
      sim.warnArea(f, x, y, 115, .6);
      sim.afterCast(f, .6, () => {
        sim.fx('splash', f.idx, f.idx, x, y);
        for (const rival of sim.enemiesOf(f)) {
          if (dhypot(rival.x - x, rival.y - y) > 115 + rival.def.radius) continue;
          sim.skillHit(f, rival, 3.2, { knock: 280, stun: .85, statuses: [{ kind: 'wet', duration: 4 }] });
        }
      });
    },
  },
};

const NONE: Kit = {
  active: { castTime: 0, canCast: () => false, cast: () => {} },
  special: { castTime: 0, cast: () => {} },
};

export const KITS: Record<string, Kit> = { chef, firefighter, electrician, nurse, courier, fisher, ...KITS2, ...PREMIUM_KITS, ...SSR_KITS, ...SSR2_KITS };

export function kitOf(f: Fighter): Kit {
  return SR2_COMPANION_KITS[f.def.id] ?? SR2_TERRAIN_KITS[f.def.id] ?? SR2_CASTER_KITS[f.def.id] ?? KITS[f.def.id] ?? NONE;
}
