import { DT } from './constants';
import { hasSig } from './signatures';
import { datan2, dcos, dhypot, dsin } from './dmath';
import type { Kit } from './kits';
import { triggerPassive } from './passive';
import { cancelCue, targetLost } from './srShared';
import type { Sim } from './sim';
import type { Fighter, Hazard } from './types';

type Point = { x: number; y: number };
type SummonKind = 'pursuit-drone' | 'puppet';

const SUMMON_CAP = 2;
const DRONE_RADIUS = 20;
const DRONE_LIFE = 8.5;
const DRONE_RANGE = 145;
const RECALL_RANGE = 220;
const PUPPET_RADIUS = 28;
const PUPPET_REACH = 150;
const FINALE_RADIUS = 125;
const FINALE_DELAY = .55;
const MIMIC_SHARE = .5;
const ENCORE_LIFE = 3;

const distance = (a: Point, b: Point) => dhypot(b.x - a.x, b.y - a.y);
const direction = (a: Point, b: Point) => datan2(b.y - a.y, b.x - a.x);

function clampPoint(s: Sim, at: Point, radius: number): Point {
  return {
    x: Math.max(radius, Math.min(s.arenaSize - radius, at.x)),
    y: Math.max(radius, Math.min(s.arenaSize - radius, at.y)),
  };
}

function summons(s: Sim, f: Fighter, kind: SummonKind) {
  return s.hazards.filter(h => !h.dead && h.kind === kind && h.owner === f.idx && s.hazardBattlefield(h) === s.battlefield(f));
}

function retire(s: Sim, h: Hazard) {
  if (h.dead) return;
  h.dead = true;
  s.emit({ type: 'hazard', action: 'expire', id: h.id, kind: h.kind, x: h.x, y: h.y });
}

function targets(s: Sim, f: Fighter, at: Point, priority: (rival: Fighter) => boolean, range = Infinity) {
  return s.enemiesOf(f)
    .filter(rival => !s.untargetable(rival) && distance(at, rival) <= range + rival.def.radius)
    .sort((a, b) => Number(priority(b)) - Number(priority(a)) || distance(at, a) - distance(at, b) || a.idx - b.idx);
}

function flightTargets(s: Sim, f: Fighter) {
  return targets(s, f, f, rival => rival.idx === f.kit.lastFlightTarget);
}

function launchDrone(s: Sim, f: Fighter, target: Fighter, flank: number, twin: boolean) {
  const lock: Record<string, number> = twin ? { lock: target.idx } : {};
  const heading = direction(f, target) + (flank ? -.9 : .9);
  const at = clampPoint(s, { x: f.x + dcos(heading) * 36, y: f.y + dsin(heading) * 36 }, DRONE_RADIUS);
  s.spawnHazard({
    kind: 'pursuit-drone', owner: f.idx, ...at, vx: 0, vy: 0, r: DRONE_RADIUS, life: DRONE_LIFE,
    data: { flank, twin: Number(twin), nextShot: s.t + .35 + flank * .25, ...lock },
  });
  s.fx(twin ? 'premium' : 'premium-active', f.idx, target.idx, at.x, at.y, heading, .35, f.def.accent, 'sr-drone-launch');
}

const droneOperator: Kit = {
  // Recall: a drone near Tiago flies into an incoming shot and is spent
  interceptSwing(s, f, attacker, ranged) {
    if (!ranged) return false;
    const guard = summons(s, f, 'pursuit-drone')
      .filter(h => distance(h, f) <= RECALL_RANGE)
      .sort((a, b) => distance(a, f) - distance(b, f) || a.id - b.id)[0];
    if (!guard) return false;
    s.fx('burst', f.idx, attacker.idx, guard.x, guard.y, direction(guard, attacker), .3, f.def.accent, 'sr-drone-intercept');
    s.note(f, 'RECALL', f.def.accent);
    retire(s, guard);
    return true;
  },
  onLanded(s, f, rival, blocked) {
    if (blocked) return;
    const previous = f.kit.lastFlightTarget;
    if (previous !== undefined && previous !== rival.idx && f.activeCd > 0 && triggerPassive(f, s.t)) {
      f.activeCd = Math.max(0, f.activeCd - .7);
    }
    f.kit.lastFlightTarget = rival.idx;
  },
  active: {
    castTime: .4,
    canCast: (s, f) => s.enemiesOf(f).some(rival => distance(f, rival) <= 340 + rival.def.radius && !s.untargetable(rival)),
    cast(s, f) {
      const [target] = flightTargets(s, f);
      if (!target) return;
      const live = summons(s, f, 'pursuit-drone');
      if (live.length < SUMMON_CAP + (hasSig(f, 'spare-rotor') ? 1 : 0)) {
        launchDrone(s, f, target, live.length >= SUMMON_CAP ? 1 : 0, false);
        return;
      }
      const oldest = live.reduce((a, b) => a.age >= b.age ? a : b);
      oldest.age = Math.max(0, oldest.age - 4);
      oldest.data.flank = 0;
      s.fx('premium-active', f.idx, target.idx, oldest.x, oldest.y, direction(oldest, target), .35, f.def.accent, 'sr-drone-launch');
    },
  },
  special: {
    castTime: .48,
    cast(s, f) {
      const [primary, secondary = primary] = flightTargets(s, f);
      if (!primary) return;
      for (const drone of summons(s, f, 'pursuit-drone')) retire(s, drone);
      launchDrone(s, f, primary, 0, true);
      launchDrone(s, f, secondary, 1, true);
    },
  },
  hazardTick(s, h) {
    if (h.kind !== 'pursuit-drone') return;
    const owner = s.fighters[h.owner];
    if (!s.alive(owner)) { retire(s, h); return; }
    // cancel state: an Overwatch twin whose target is lost returns to guard Tiago (ready to Recall)
    if (h.data.lock !== undefined && !h.data.guard && targetLost(s, owner, s.fighters[h.data.lock])) {
      h.data.guard = 1;
      cancelCue(s, owner, 'RETURN TO BASE');
    }
    const rivals = flightTargets(s, owner);
    const target = h.data.guard ? undefined : rivals[h.data.flank] ?? rivals[0];
    if (!target) {
      // hover beside Tiago
      const home = clampPoint(s, { x: owner.x + (h.data.flank ? 46 : -46), y: owner.y - 30 }, h.r);
      const gap = distance(h, home);
      const speed = Math.min(310, gap / DT);
      const heading = direction(h, home);
      h.vx = gap > 1 ? dcos(heading) * speed : 0;
      h.vy = gap > 1 ? dsin(heading) * speed : 0;
      return;
    }

    const gap = distance(h, target);
    const heading = direction(h, target);
    const speed = Math.min(310, Math.max(0, (gap - 94) / DT));
    const next = clampPoint(s, { x: h.x + dcos(heading) * speed * DT, y: h.y + dsin(heading) * speed * DT }, h.r);
    h.vx = (next.x - h.x) / DT;
    h.vy = (next.y - h.y) / DT;
    if (gap > DRONE_RANGE + target.def.radius || s.t + 1e-9 < h.data.nextShot) return;
    h.data.nextShot = s.t + 1.2;
    s.fx('shot', owner.idx, target.idx, h.x, h.y, heading, .12, owner.def.accent, h.data.flank ? 'sr-drone-bolt-amber' : 'sr-drone-bolt');
    if (s.skillHit(owner, target, (h.data.twin ? .16 : .12) * (hasSig(owner, 'spare-rotor') ? 1.1 : 1), { canCrit: false, dodgeable: true, knock: 30 })) {
      s.fx('burst', owner.idx, target.idx, target.x, target.y, heading, .15, owner.def.accent,
        h.data.flank ? 'sr-drone-hit-amber' : 'sr-drone-hit');
    }
  },
};

function puppetTargets(s: Sim, f: Fighter, at: Point, range?: number) {
  return targets(s, f, at, rival => s.has(rival, 'mark') && (f.kit[`threadUntil${rival.idx}`] ?? 0) > s.t, range);
}

function placePuppet(s: Sim, f: Fighter, target: Fighter, slot: number, weakened = false) {
  const toOwner = direction(target, f) + (slot ? .9 : -.35);
  const at = clampPoint(s, { x: target.x + dcos(toOwner) * 68, y: target.y + dsin(toOwner) * 68 }, PUPPET_RADIUS);
  const hp = Math.round(f.maxHp * (weakened ? .12 : .22) * (hasSig(f, 'reinforced-strings') ? 1.35 : 1));
  return s.spawnHazard({
    kind: 'puppet', owner: f.idx, ...at, vx: 0, vy: 0, r: PUPPET_RADIUS, life: 7,
    data: { hp, maxHp: hp, slot, nextPulse: s.t + .45 },
  });
}

function puppetPull(s: Sim, owner: Fighter, h: Hazard, rival: Fighter, power: number, knock: number, dodgeable = true) {
  const heading = direction(rival, h);
  s.fx(dodgeable ? 'premium-active' : 'premium', owner.idx, rival.idx, h.x, h.y, heading, .26, owner.def.accent, dodgeable ? 'sr-puppet-whip' : 'sr-puppet-snap');
  s.skillHit(owner, rival, power, { canCrit: !dodgeable, dodgeable, knock, dir: { x: dcos(heading), y: dsin(heading) } });
}

const puppeteer: Kit = {
  onLanded(s, f, rival, blocked) {
    if (blocked) return;
    f.kit.knots = (f.kit.knots ?? 0) + 1;
    if (f.kit.knots % 4 === 0 && triggerPassive(f, s.t)) {
      f.kit[`threadUntil${rival.idx}`] = s.t + 2.4;
      s.applyStatus(rival, { kind: 'mark', duration: 2.4 }, f.idx);
    }
  },
  active: {
    castTime: .38,
    canCast: (s, f) => !!puppetTargets(s, f, f, 252)[0],
    cast(s, f) {
      const live = summons(s, f, 'puppet');
      const [target] = puppetTargets(s, f, f, 252);
      if (!target) return;
      if (live.length >= SUMMON_CAP) retire(s, live.shift()!);
      const slot = live.some(puppet => puppet.data.slot === 0) ? 1 : 0;
      const puppet = placePuppet(s, f, target, slot);
      s.fx('premium-active', f.idx, target.idx, puppet.x, puppet.y, direction(f, target), .34, f.def.accent, 'sr-puppet-mark');
    },
  },
  special: {
    castTime: .48,
    cast(s, f) {
      const live = summons(s, f, 'puppet');
      const fallback = live.length === 0;
      if (fallback) {
        const [target] = puppetTargets(s, f, f);
        if (!target) return;
        live.push(placePuppet(s, f, target, 0, true));
      }
      const radius = FINALE_RADIUS * (hasSig(f, 'reinforced-strings') ? 1.1 : 1);
      for (const h of live) {
        h.data.finalAct = 1;
        h.life = Math.max(h.life, h.age + FINALE_DELAY + DT);
        s.warnArea(f, h.x, h.y, radius, FINALE_DELAY);
      }
      s.afterCast(f, FINALE_DELAY, () => {
        if (!s.alive(f)) return;
        const caught = new Set<number>();
        const standing = live.filter(h => !h.dead);
        // cancel state: no rival left in reach when the strings snap, so the puppets take a bow and stay on stage
        if (standing.length && !standing.some(h => puppetTargets(s, f, h, radius).length)) {
          for (const h of standing) {
            h.data.finalAct = 0;
            h.data.nextPulse = s.t + .45;
            h.life = h.age + ENCORE_LIFE;
          }
          cancelCue(s, f, 'CURTAIN CALL');
          return;
        }
        for (const h of standing) {
          for (const rival of puppetTargets(s, f, h, radius)) {
            if (caught.has(rival.idx)) continue;
            caught.add(rival.idx);
            puppetPull(s, f, h, rival, fallback ? .95 : 1.45, fallback ? 260 : 435, false);
          }
          s.fx('premium-active', f.idx, f.idx, h.x, h.y, 0, .3, f.def.accent,
            h.data.slot ? 'sr-puppet-blue-collapse' : 'sr-puppet-red-collapse');
          retire(s, h);
        }
      });
    },
  },
  hazardTick(s, h) {
    if (h.kind !== 'puppet') return;
    const owner = s.fighters[h.owner];
    if (!s.alive(owner)) { retire(s, h); return; }
    if (h.data.finalAct || s.t + 1e-9 < h.data.nextPulse) return;
    const [target] = puppetTargets(s, owner, h, PUPPET_REACH);
    if (!target) return;
    h.data.nextPulse = s.t + 1.25;
    // Mimic: a puppet repeats the last basic attack its marked rival made, at half strength
    const threaded = s.has(target, 'mark') && (owner.kit[`threadUntil${target.idx}`] ?? 0) > s.t;
    const swingAt = target.kit.lastSwingAt ?? -1;
    if (threaded && swingAt > (h.data.mimicAt ?? -1) && s.t - swingAt <= 3 && (target.kit.lastSwingDmg ?? 0) > 0) {
      h.data.mimicAt = swingAt;
      s.fx('premium-active', owner.idx, target.idx, h.x, h.y, direction(h, target), .3, owner.def.accent, 'sr-puppet-mimic');
      s.note(target, 'MIMIC', owner.def.accent);
      s.trueDamage(owner, target, target.kit.lastSwingDmg * MIMIC_SHARE);
      return;
    }
    puppetPull(s, owner, h, target, .55, 150);
  },
};

export const SR_SUMMON_KITS: Record<string, Kit> = {
  'drone-operator': droneOperator,
  puppeteer,
};
