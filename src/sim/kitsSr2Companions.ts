import { DT } from './constants';
import { hasSig } from './signatures';
import { datan2, dcos, dhypot, dsin } from './dmath';
import type { Kit } from './kits';
import type { Sim } from './sim';
import { cancelCue, targetLost } from './srShared';
import type { Fighter, Hazard } from './types';

type Point = { x: number; y: number };

const distance = (a: Point, b: Point) => dhypot(b.x - a.x, b.y - a.y);
const angle = (a: Point, b: Point) => datan2(b.y - a.y, b.x - a.x);
const offset = (a: Point, heading: number, length: number) => ({
  x: a.x + dcos(heading) * length, y: a.y + dsin(heading) * length,
});

function clampPoint(s: Sim, pt: Point, radius: number): Point {
  return {
    x: Math.max(radius, Math.min(s.arenaSize - radius, pt.x)),
    y: Math.max(radius, Math.min(s.arenaSize - radius, pt.y)),
  };
}

function retire(s: Sim, h: Hazard) {
  h.dead = true;
  s.emit({ type: 'hazard', action: 'expire', id: h.id, kind: h.kind, x: h.x, y: h.y });
}

function targetOf(s: Sim, f: Fighter, preferred?: Fighter) {
  if (preferred && preferred.team !== f.team && s.alive(preferred) && !s.untargetable(preferred)) return preferred;
  return s.enemiesOf(f).filter(rival => !s.untargetable(rival))
    .sort((a, b) => distance(f, a) - distance(f, b) || a.idx - b.idx)[0];
}

const FOSSILS = [
  { name: 'JAW', prop: 'sr-fossil-jaw', reach: 114, knock: 155, power: 1.55, near: 65, stampede: 80 },
  { name: 'TAIL', prop: 'sr-fossil-tail', reach: 93, knock: 285, power: 1.32, near: 50, stampede: 68 },
  { name: 'CLAW', prop: 'sr-fossil-claw', reach: 158, knock: 195, power: 1.44, near: 95, stampede: 111 },
];
const FOSSIL_RADIUS = 27;
const CLAW_WIDTH = 28;
const JAW_CONE = .64;

function fossilReaches(h: Hazard, rival: Fighter) {
  const shape = h.data.shape;
  const v = offset({ x: 0, y: 0 }, h.data.heading, 1);
  const dx = rival.x - h.x, dy = rival.y - h.y;
  const forward = dx * v.x + dy * v.y;
  const reach = FOSSILS[shape].reach + rival.def.radius;
  if (shape === 2) return forward >= 0 && forward <= reach && Math.abs(dx * v.y - dy * v.x) <= CLAW_WIDTH + rival.def.radius;
  const gap = distance(h, rival);
  return gap <= reach && (shape === 1 || forward >= gap * JAW_CONE);
}

function unearth(s: Sim, owner: Fighter, target: Fighter, shape: number, at: Point, delay: number, stampede?: Set<number>) {
  const point = clampPoint(s, at, FOSSIL_RADIUS);
  const heading = angle(point, target);
  const hp = Math.max(1, Math.round(owner.maxHp * (stampede ? .12 : .16)));
  const fossil = s.spawnHazard({
    kind: 'sr-fossil', owner: owner.idx, ...point, vx: 0, vy: 0, r: FOSSIL_RADIUS, life: delay + DT,
    data: { shape, heading, hp, maxHp: hp },
  });
  const { reach, knock, power, prop } = FOSSILS[shape];
  const lane = { type: 'skillLane', a: owner.idx, from: point, to: offset(point, heading, reach), width: CLAW_WIDTH } as const;
  if (shape === 2) s.emit({ ...lane, duration: delay, impact: false });
  if (shape === 0) s.fx('premium-active', owner.idx, target.idx, point.x, point.y, heading, delay, owner.def.accent, 'sr-fossil-jaw-warning');
  if (shape === 1) s.warnArea(owner, point.x, point.y, reach, delay);
  s.fx('premium-active', owner.idx, target.idx, point.x, point.y, heading, delay, owner.def.accent, 'sr-fossil-rise');
  s.after(delay, () => {
    if (fossil.dead) return;
    if (!s.alive(owner) || s.hazardBattlefield(fossil) !== s.battlefield(owner)) { retire(s, fossil); return; }
    // cancel state: the Stampede's target is lost, so the fossil crumbles into the dig site and counts for the skeleton
    if (stampede && targetLost(s, owner, target) && !s.enemiesOf(owner).some(rival => !s.untargetable(rival) && fossilReaches(fossil, rival))) {
      owner.kit.srBones |= 1 << shape;
      if (!owner.kit.srCrumbleAt || owner.kit.srCrumbleAt < s.t - 1) cancelCue(s, owner, 'BACK TO THE DIG');
      owner.kit.srCrumbleAt = s.t;
      s.fx('premium-active', owner.idx, owner.idx, point.x, point.y, heading, .3, owner.def.accent, 'sr-fossil-crumble');
      retire(s, fossil);
      return;
    }
    if (shape === 2) s.emit({ ...lane, duration: .25, impact: true });
    s.fx(stampede ? 'premium' : 'premium-active', owner.idx, target.idx, point.x, point.y, heading, .34, owner.def.accent, prop);
    s.emit({ type: 'hazard', action: 'trigger', id: fossil.id, kind: fossil.kind, x: fossil.x, y: fossil.y });
    for (const rival of s.enemiesOf(owner)) {
      if (stampede?.has(rival.idx) || !fossilReaches(fossil, rival)) continue;
      const dir = offset({ x: 0, y: 0 }, angle(fossil, rival), 1);
      if (s.skillHit(owner, rival, stampede ? 2.85 * (hasSig(owner, 'field-season') ? 1.15 : 1) : power, { dodgeable: !stampede, knock, dir })) {
        stampede?.add(rival.idx);
        if (!(owner.kit.srBones & (1 << shape))) {
          owner.kit.srBones |= 1 << shape;
          if (owner.kit.srBones === ALL_BONES) s.note(owner, 'SKELETON COMPLETE', owner.def.accent);
        }
      }
    }
    retire(s, fossil);
  });
}

const ALL_BONES = 7;
const SKELETON_REACH = 320;
const SKELETON_WIDTH = 42;
const SKELETON_DELAY = .5;
const SKELETON_SPEED = 900;

/** Complete Skeleton: after a jaw, tail and claw have each struck, Unearth raises a full skeleton that charges. */
function raiseSkeleton(s: Sim, f: Fighter, target: Fighter) {
  f.kit.srBones = 0;
  const heading = angle(f, target);
  const from = clampPoint(s, offset(f, heading, f.def.radius + 10), FOSSIL_RADIUS);
  const to = clampPoint(s, offset(from, heading, SKELETON_REACH), FOSSIL_RADIUS);
  const length = distance(from, to);
  s.emit({ type: 'skillLane', a: f.idx, from, to, width: SKELETON_WIDTH, duration: SKELETON_DELAY, impact: false });
  s.note(f, 'FULL SKELETON', f.def.accent);
  const skeleton = s.spawnHazard({
    kind: 'sr-skeleton', owner: f.idx, ...from, vx: 0, vy: 0, r: 34, life: SKELETON_DELAY + length / SKELETON_SPEED + .3,
    data: { heading, chargeAt: SKELETON_DELAY, x2: to.x, y2: to.y, hit: 0 },
  });
  s.fx('premium-active', f.idx, target.idx, from.x, from.y, heading, SKELETON_DELAY, f.def.accent, 'sr-skeleton-rise');
  return skeleton;
}

function skeletonTick(s: Sim, h: Hazard) {
  const owner = s.fighters[h.owner];
  if (!s.alive(owner)) { retire(s, h); return; }
  if (h.age + 1e-9 < h.data.chargeAt) return;
  const to = { x: h.data.x2, y: h.data.y2 };
  const gap = distance(h, to);
  if (gap <= 2) { h.vx = h.vy = 0; return; }
  const v = offset({ x: 0, y: 0 }, angle(h, to), Math.min(SKELETON_SPEED, gap / DT));
  h.vx = v.x;
  h.vy = v.y;
  for (const rival of s.enemiesOf(owner)) {
    const bit = 1 << rival.idx;
    if ((h.data.hit & bit) || distance(h, rival) > h.r + SKELETON_WIDTH * .5 + rival.def.radius) continue;
    h.data.hit |= bit;
    const dir = offset({ x: 0, y: 0 }, h.data.heading, 1);
    s.skillHit(owner, rival, 1.9, { dodgeable: true, knock: 380, dir });
  }
}

const paleontologist: Kit = {
  init(_s, f) {
    f.kit.srFossilShape = 0;
    f.kit.srFieldNotes = 0;
    f.kit.srBones = 0;
  },
  hazardTick(s, h) { if (h.kind === 'sr-skeleton') skeletonTick(s, h); },
  onLanded(s, f, _rival, blocked) {
    if (blocked) return;
    f.kit.srFieldNotes = (f.kit.srFieldNotes + 1) % 3;
    if (f.kit.srFieldNotes !== 0) return;
    f.kit.srFossilShape = (f.kit.srFossilShape + 1) % FOSSILS.length;
    s.note(f, FOSSILS[f.kit.srFossilShape].name, f.def.accent);
  },
  active: {
    castTime: .32,
    canCast: (s, f, foe) => !!foe && !s.untargetable(foe) && distance(f, foe) <= 300 + foe.def.radius,
    cast(s, f, foe) {
      const target = targetOf(s, f, foe);
      if (!target) return;
      if (f.kit.srBones === ALL_BONES) { raiseSkeleton(s, f, target); return; }
      const shape = f.kit.srFossilShape;
      unearth(s, f, target, shape, offset(target, angle(target, f), FOSSILS[shape].near), .46);
      if (hasSig(f, 'field-season')) {
        // a second fossil of the next shape rises on the far side of the rival
        const next = (shape + 1) % FOSSILS.length;
        unearth(s, f, target, next, offset(target, angle(target, f) + Math.PI, FOSSILS[next].near), .6);
      }
    },
  },
  special: {
    castTime: .62,
    cast(s, f, foe) {
      const target = targetOf(s, f, foe);
      if (!target) return;
      const caught = new Set<number>();
      const heading = angle(target, f);
      for (let i = 0; i < FOSSILS.length; i++) {
        const shape = (f.kit.srFossilShape + i) % FOSSILS.length;
        const at = offset(target, heading + (i - 1) * 1.9, FOSSILS[shape].stampede);
        unearth(s, f, target, shape, at, .52 + i * .28, caught);
      }
    },
  },
};

const DOG_RADIUS = 23;
const DOG_ATTACK_REACH = 82;
const DOG_BITE_REACH = 46;
const DOG_BITE_WINDUP = .24;
const DOG_BITE_RECOVERY = .3;
const DOG_BITE_INTERVAL = 1.05;
const DOG_SHARE = .5;
const TRICK_BITES = 3;

/** Trick: after three bites the bulldog does a spinning leap that knocks the rival down. */
function trick(s: Sim, owner: Fighter, dog: Hazard, rival: Fighter) {
  owner.kit.srBites = 0;
  const dir = offset({ x: 0, y: 0 }, angle(dog, rival), 1);
  s.fx('premium-active', owner.idx, rival.idx, rival.x, rival.y, dog.data.heading, .4, owner.def.accent, 'sr-bulldog-trick');
  s.note(owner, 'TRICK!', owner.def.accent);
  if (s.skillHit(owner, rival, .9, { dodgeable: true, canCrit: false, knock: 140, dir }) && s.alive(rival)) s.applyStun(rival, .6, owner.idx);
}

function countBite(s: Sim, owner: Fighter) {
  owner.kit.srBites = Math.min(TRICK_BITES, (owner.kit.srBites ?? 0) + 1);
  if (owner.kit.srBites === TRICK_BITES) s.note(owner, 'TRICK READY', owner.def.accent);
}

function dogRival(s: Sim, owner: Fighter, from: Point) {
  let rival: Fighter | undefined;
  let closest = Infinity;
  for (const candidate of s.enemiesOf(owner)) {
    if (s.untargetable(candidate)) continue;
    const gap = distance(from, candidate);
    if (gap < closest) {
      closest = gap;
      rival = candidate;
    }
  }
  return rival;
}

function bulldog(s: Sim, f: Fighter) {
  return s.hazards.find(h => h.kind === 'sr-bulldog' && h.owner === f.idx && !h.dead);
}

function commandDog(s: Sim, dog: Hazard, target: Fighter, delay: number) {
  dog.data.target = target.idx;
  dog.data.biteAt = 0;
  dog.data.nextBite = s.t + delay + DOG_BITE_RECOVERY;
  dog.data.lungeAt = s.t + delay * .7;
  dog.data.commandUntil = s.t + delay;
  dog.data.heading = angle(dog, target);
}

function drive(f: Fighter, target: Fighter, speed: number) {
  const heading = angle(f, target);
  const velocity = offset({ x: 0, y: 0 }, heading, speed);
  f.vx = velocity.x;
  f.vy = velocity.y;
}

const animalTrainer: Kit = {
  init(s, f) {
    const rival = dogRival(s, f, f);
    const heading = rival ? angle(f, rival) : f.face;
    const at = clampPoint(s, offset(f, heading, f.def.radius + DOG_RADIUS + 22), DOG_RADIUS);
    // the bulldog has half of Renata's health and bites for half of her attack
    const hp = Math.max(1, Math.round(f.maxHp * DOG_SHARE));
    s.spawnHazard({
      kind: 'sr-bulldog', owner: f.idx, ...at, vx: 0, vy: 0, r: DOG_RADIUS, life: Number.MAX_SAFE_INTEGER,
      data: { hp, maxHp: hp, heading, target: -1, lungeAt: 0, commandUntil: 0, nextBite: .32 },
    });
  },
  tick(s, f) {
    if (f.kit.srBulldogLost || bulldog(s, f)) return;
    f.kit.srBulldogLost = 1;
    s.note(f, 'GOING SOLO', f.def.accent);
  },
  atkMul(s, f) { return bulldog(s, f) ? 1 : 1.18; },
  speedMul(s, f) { return bulldog(s, f) ? 1 : 1.15; },
  hazardTick(s, h) {
    if (h.kind !== 'sr-bulldog') return;
    const owner = s.fighters[h.owner];
    if (!s.alive(owner)) { retire(s, h); return; }
    const commanded = h.data.commandUntil > s.t;
    const windingUp = (h.data.biteAt ?? 0) > 0;
    let rival = commanded || windingUp ? s.fighters[h.data.target] : dogRival(s, owner, h);
    if (rival && (!s.alive(rival) || s.untargetable(rival) || s.battlefield(rival) !== s.battlefield(owner))) rival = undefined;
    if (windingUp && s.t + 1e-9 >= h.data.biteAt) {
      h.data.biteAt = 0;
      h.data.lungeAt = s.t;
      h.data.recoverUntil = s.t + DOG_BITE_RECOVERY;
      h.data.nextBite = s.t + DOG_BITE_INTERVAL;
      if (rival && distance(h, rival) <= DOG_BITE_REACH + rival.def.radius) {
        const dir = offset({ x: 0, y: 0 }, angle(h, rival), 1);
        if (owner.kit.srBites >= TRICK_BITES) trick(s, owner, h, rival);
        else if (s.skillHit(owner, rival, DOG_SHARE * owner.def.atk / (owner.def.skillAtk ?? owner.def.atk) * (hasSig(owner, 'good-boy') ? 1.2 : 1), { dodgeable: true, canCrit: false, knock: 88, dir })) {
          s.fx('premium-active', owner.idx, rival.idx, rival.x, rival.y, h.data.heading, .18, owner.def.accent, 'sr-bulldog-bite');
          countBite(s, owner);
        }
      }
    }
    if (!commanded && (h.data.recoverUntil ?? 0) > s.t) {
      h.vx = h.vy = 0;
      return;
    }

    let destination = offset(owner, owner.face, owner.def.radius + DOG_RADIUS + 22);
    if (rival) {
      const towardDog = angle(rival, h);
      destination = commanded
        ? s.t < h.data.lungeAt ? offset(rival, angle(rival, owner) + 1.95, 86) : rival
        : offset(rival, towardDog, rival.def.radius + h.r - 4);
      if (!commanded && !windingUp && s.t + 1e-9 >= h.data.nextBite && distance(h, rival) <= DOG_BITE_REACH + rival.def.radius) {
        h.data.target = rival.idx;
        h.data.biteAt = s.t + DOG_BITE_WINDUP;
      }
      h.data.heading = angle(h, rival);
    }
    destination = clampPoint(s, destination, h.r);
    const heading = angle(h, destination);
    const gap = distance(h, destination);
    const step = Math.min(gap, DT * (commanded ? 740 : 445));
    const next = offset(h, heading, step);
    h.vx = (next.x - h.x) / DT;
    h.vy = (next.y - h.y) / DT;
    if (!rival && gap > 2) h.data.heading = heading;
  },
  active: {
    castTime: .42,
    canCast(s, f, foe) {
      const dog = bulldog(s, f);
      return !!foe && !s.untargetable(foe) && distance(dog ?? f, foe) <= (dog ? 280 : 176) + foe.def.radius;
    },
    cast(s, f, foe) {
      const target = targetOf(s, f, foe);
      if (!target) return;
      const dog = bulldog(s, f);
      const delay = dog ? .46 : .22;
      if (dog) commandDog(s, dog, target, delay);
      else drive(f, target, 620);
      const origin = dog ?? f;
      s.fx('premium-active', f.idx, target.idx, origin.x, origin.y, angle(origin, target), delay, f.def.accent,
        dog ? 'sr-bulldog-lunge' : 'sr-trainer-solo');
      s.afterCast(f, delay, () => {
        if (dog?.dead || distance(origin, target) > DOG_ATTACK_REACH + target.def.radius) return;
        if (s.skillHit(f, target, dog ? 1.25 * (hasSig(f, 'good-boy') ? 1.2 : 1) : 1.32, { dodgeable: true, knock: 170 }) && dog) countBite(s, f);
      });
    },
  },
  special: {
    castTime: .76,
    cast(s, f, foe) {
      const target = targetOf(s, f, foe);
      if (!target) return;
      const dog = bulldog(s, f);
      const strike = { x: target.x, y: target.y };
      const radius = dog ? 108 : 122;
      const delay = dog ? .56 : .68;
      if (dog) commandDog(s, dog, target, delay);
      s.warnArea(f, strike.x, strike.y, radius, delay);
      s.afterCast(f, delay, () => {
        if (!s.alive(f)) return;
        // cancel state: the target is lost, so the bulldog comes back to heel with its trick ready
        if (targetLost(s, f, target)) {
          if (dog && !dog.dead) {
            dog.data.commandUntil = 0;
            f.kit.srBites = TRICK_BITES;
          } else s.applyStatus(f, { kind: 'haste', duration: 2 }, f.idx);
          cancelCue(s, f, 'HEEL!');
          return;
        }
        s.fx('premium', f.idx, target.idx, strike.x, strike.y, angle(f, strike), .38, f.def.accent,
          dog && !dog.dead ? 'sr-trainer-duo' : 'sr-trainer-solo');
        if (distance(strike, target) > radius + target.def.radius) return;
        s.skillHit(f, target, dog ? 1.45 : 2.6, { canCrit: false, knock: dog ? 95 : 355 });
        if (dog && !dog.dead && distance(dog, target) <= DOG_ATTACK_REACH + target.def.radius) {
          s.skillHit(f, target, 1.45 * (hasSig(f, 'good-boy') ? 1.2 : 1), { canCrit: false, knock: 255, dir: offset({ x: 0, y: 0 }, angle(dog, target), 1) });
        }
      });
    },
  },
};

const SLIP_WINDOW = .9;
const SLIP_REACH = 148;
const OPENER_REACH = 112;
const CROWD_CAP = 4;
const COMBO_GAP = 1.5;

/** Crowd: landed combos fill the crowd meter. */
function cheer(s: Sim, f: Fighter, amount = 1) {
  const before = f.kit.srCrowd ?? 0;
  f.kit.srCrowd = Math.min(CROWD_CAP, before + amount);
  if (before < CROWD_CAP && f.kit.srCrowd === CROWD_CAP) s.note(f, 'CROWD ON ITS FEET', f.def.accent);
}

const boxer: Kit = {
  saveLethal(s, f) {
    if (f.kit.srStandingEightUsed) return false;
    f.kit.srStandingEightUsed = 1;
    f.hp = 1;
    s.note(f, 'STANDING EIGHT', f.def.accent);
    s.fx('burst', f.idx, f.idx, f.x, f.y, f.face, .55, f.def.accent, 'sr-boxer-standing-eight');
    return true;
  },
  atkMul(_s, f) {
    return 1 + .3 * Math.max(0, Math.min(1, 1 - 2 * f.hp / f.maxHp));
  },
  tick(s, f) {
    if (!hasSig(f, 'corner-man') || f.kit.srCornerUsed || !s.alive(f) || f.hp > f.maxHp * .3) return;
    f.kit.srCornerUsed = 1;
    s.heal(f, f.maxHp * .1);
    s.note(f, 'CORNER MAN', f.def.accent);
  },
  evasionBonus(s, f) { return (f.kit.srSlipUntil ?? 0) > s.t ? .55 : 0; },
  onLanded(s, f, _rival, blocked) {
    // three clean basic hits, each within 1.5 s of the last, are a combo
    if (blocked) { f.kit.srChain = 0; return; }
    f.kit.srChain = s.t - (f.kit.srChainAt ?? -99) <= COMBO_GAP ? (f.kit.srChain ?? 0) + 1 : 1;
    f.kit.srChainAt = s.t;
    if (f.kit.srChain >= 3) { f.kit.srChain = 0; cheer(s, f); }
  },
  onDodge(s, f, attacker) {
    if ((f.kit.srSlipUntil ?? 0) <= s.t || f.team === attacker.team || distance(f, attacker) > SLIP_REACH + attacker.def.radius) return;
    f.kit.srSlipUntil = 0;
    s.afterCast(f, .12, () => {
      if (!s.alive(f) || distance(f, attacker) > SLIP_REACH + attacker.def.radius) return;
      s.fx('premium-active', f.idx, attacker.idx, f.x, f.y, angle(f, attacker), .28, f.def.accent, 'sr-boxer-counter');
      if (s.skillHit(f, attacker, 1.5, { dodgeable: true, knock: 215 })) cheer(s, f);
    });
  },
  active: {
    castTime: .14,
    canCast: (s, f, foe) => !!foe && !s.untargetable(foe) && distance(f, foe) <= SLIP_REACH + foe.def.radius,
    cast(s, f) {
      f.kit.srSlipUntil = s.t + SLIP_WINDOW + (hasSig(f, 'corner-man') ? .1 : 0);
      s.fx('premium-active', f.idx, f.idx, f.x, f.y, f.face, SLIP_WINDOW, f.def.accent, 'sr-boxer-slip');
    },
  },
  special: {
    castTime: .8,
    canCast: (s, f, foe) => !!foe && !s.untargetable(foe) && distance(f, foe) <= OPENER_REACH + foe.def.radius,
    cast(s, f, foe) {
      const target = targetOf(s, f, foe);
      if (!target) return;
      const inCombo = () => s.alive(f) && f.state === 'cast' && f.casting === 'special';
      // a full crowd turns this Final Round's uppercut into a knockdown
      const knockdown = (f.kit.srCrowd ?? 0) >= CROWD_CAP;
      if (knockdown) f.kit.srCrowd = 0;
      let played = false;
      // cancel state: the rival slips away mid-combo, so Malik plays to the crowd
      const lost = () => {
        if (played || !s.alive(f) || !targetLost(s, f, target)) return;
        played = true;
        cheer(s, f, 2);
        cancelCue(s, f, 'PLAYS TO THE CROWD');
      };
      s.fx('premium', f.idx, target.idx, f.x, f.y, angle(f, target), .22, f.def.accent, 'sr-boxer-opener');
      s.afterCast(f, .22, () => {
        if (!inCombo()) return;
        if (targetLost(s, f, target)) { lost(); return; }
        if (distance(f, target) > OPENER_REACH + target.def.radius) return;
        if (!s.skillHit(f, target, .72, { canCrit: false, knock: 8 })) return;
        s.afterCast(f, .15, () => {
          if (!inCombo()) return;
          if (targetLost(s, f, target)) { lost(); return; }
          s.fx('premium', f.idx, target.idx, f.x, f.y, angle(f, target), .23, f.def.accent, 'sr-boxer-cross');
          s.skillHit(f, target, .87, { canCrit: false, knock: 15 });
        });
        s.afterCast(f, .32, () => {
          if (!inCombo()) return;
          if (targetLost(s, f, target)) { lost(); return; }
          s.fx('premium', f.idx, target.idx, f.x, f.y, angle(f, target), .34, f.def.accent, knockdown ? 'sr-boxer-knockdown' : 'sr-boxer-uppercut');
          if (s.skillHit(f, target, 1.48, { canCrit: false, knock: 395 }) && knockdown && s.alive(target)) {
            s.applyStun(target, 1, f.idx);
            s.note(target, 'KNOCKDOWN', f.def.accent);
          }
        });
      });
    },
  },
};

export const SR2_COMPANION_KITS: Record<string, Kit> = {
  paleontologist,
  'animal-trainer': animalTrainer,
  boxer,
};
