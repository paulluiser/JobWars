import { DT } from './constants';
import { hasSig } from './signatures';
import { datan2, dcos, dhypot, dsin } from './dmath';
import type { Kit } from './kits';
import { triggerPassive } from './passive';
import type { Sim } from './sim';
import { DEBUFFS, type Fighter, type Hazard } from './types';

interface Point { x: number; y: number }
interface Lane { from: Point; to: Point; width: number }

function inArea(point: Point, f: Fighter, radius: number) {
  return dhypot(point.x - f.x, point.y - f.y) <= radius + f.def.radius;
}

function aim(f: Fighter, target: Fighter) {
  const dx = target.x - f.x;
  const dy = target.y - f.y;
  const distance = dhypot(dx, dy);
  return distance > 0
    ? { x: dx / distance, y: dy / distance }
    : { x: dcos(f.face), y: dsin(f.face) };
}

function line(sim: Sim, f: Fighter, target: Fighter, reach: number, width: number): Lane {
  const direction = aim(f, target);
  const edgeDistance = (position: number, delta: number) =>
    delta === 0 ? Infinity : ((delta > 0 ? sim.arenaSize : 0) - position) / delta;
  const length = Math.min(reach, edgeDistance(f.x, direction.x), edgeDistance(f.y, direction.y));
  return {
    from: { x: f.x, y: f.y },
    to: { x: f.x + direction.x * length, y: f.y + direction.y * length },
    width,
  };
}

function inLine(lane: Lane, target: Fighter) {
  const dx = lane.to.x - lane.from.x;
  const dy = lane.to.y - lane.from.y;
  const offsetX = target.x - lane.from.x;
  const offsetY = target.y - lane.from.y;
  const distanceSq = dx * dx + dy * dy || 1;
  const along = Math.max(0, Math.min(1, (offsetX * dx + offsetY * dy) / distanceSq));
  return dhypot(offsetX - dx * along, offsetY - dy * along) <= lane.width + target.def.radius;
}

function showLane(sim: Sim, f: Fighter, lane: Lane, duration: number, impact = false) {
  sim.emit({ type: 'skillLane', a: f.idx, ...lane, duration, impact });
}

function cue(sim: Sim, f: Fighter, target: Fighter, prop: string, duration: number, point: Point = target) {
  sim.fx('premium-active', f.idx, target.idx, point.x, point.y, datan2(target.y - f.y, target.x - f.x), duration, f.def.accent, prop);
}

function laneCue(sim: Sim, f: Fighter, target: Fighter, lane: Lane, prop: string, duration: number) {
  const { from, to } = lane;
  sim.fx('premium-active', f.idx, target.idx, from.x, from.y, datan2(to.y - from.y, to.x - from.x), duration, f.def.accent, prop);
}

function hasDebuff(f: Fighter) {
  return f.statuses.some(s => DEBUFFS.includes(s.kind));
}

function cleanseOne(sim: Sim, f: Fighter) {
  const index = f.statuses.findIndex(s => DEBUFFS.includes(s.kind));
  if (index < 0) return;
  const [removed] = f.statuses.splice(index, 1);
  if (removed.kind === 'sleep' && f.state === 'stun') sim.setState(f, 'move');
  sim.emit({ type: 'cleanse', b: f.idx });
}

const SCAN_DURATION = 4;
const SCAN_RANGE = 350;

function scanned(sim: Sim, f: Fighter, rival: Fighter) {
  return (f.kit[`xrayScanUntil${rival.idx}`] ?? 0) > sim.t;
}

function scan(sim: Sim, f: Fighter, lane: Lane, extra = 0) {
  for (const rival of sim.enemiesOf(f)) {
    if (!inLine(lane, rival) || sim.untargetable(rival) || sim.skillDodged(f, rival)) continue;
    f.kit[`xrayScanUntil${rival.idx}`] = sim.t + SCAN_DURATION + extra;
    rival.kit.srXrayUntil = sim.t + SCAN_DURATION + extra;
    cue(sim, f, rival, 'sr-xray-skeleton', SCAN_DURATION + extra);
  }
}

const xRayTechnician: Kit = {
  tick(sim, f) {
    const target = sim.foeOf(f);
    if (!sim.actionable(f) || !target || sim.untargetable(target) || !inArea(f, target, SCAN_RANGE)) return;
    if (!triggerPassive(f, sim.t)) return;
    const lane = line(sim, f, target, SCAN_RANGE, 18);
    showLane(sim, f, lane, .25);
    laneCue(sim, f, target, lane, 'sr-xray-scan', .25);
    sim.afterCast(f, .25, () => {
      if (!sim.alive(f)) return;
      showLane(sim, f, lane, .18, true);
      scan(sim, f, lane);
    });
  },

  active: {
    castTime: .33,
    canCast: (sim, f, target) => !!target && !sim.untargetable(target) && inArea(f, target, 335),
    cast(sim, f, target) {
      if (!target || !inArea(f, target, 335)) return;
      const lane = line(sim, f, target, 335, 25);
      showLane(sim, f, lane, .18);
      sim.afterCast(f, .18, () => {
        if (!sim.alive(f)) return;
        showLane(sim, f, lane, .18, true);
        laneCue(sim, f, target, lane, 'sr-xray-shot', .23);
        for (const rival of sim.enemiesOf(f)) {
          if (inLine(lane, rival)) {
            sim.skillHit(f, rival, scanned(sim, f, rival) ? 2.05 : 1.45, { dodgeable: true, knock: 110 });
          }
        }
      });
    },
  },

  special: {
    castTime: .86,
    cast(sim, f, target) {
      if (!target) return;
      const wide = line(sim, f, target, sim.arenaSize * 1.42, 75);
      const beam = { ...wide, width: 47 };
      showLane(sim, f, wide, .26);
      laneCue(sim, f, target, wide, 'sr-xray-wide', .26);
      sim.afterCast(f, .26, () => {
        if (!sim.alive(f)) return;
        showLane(sim, f, wide, .22, true);
        scan(sim, f, wide, hasSig(f, 'contrast-dye') ? 1.5 : 0);
        showLane(sim, f, beam, .52);
      });
      sim.afterCast(f, .78, () => {
        if (!sim.alive(f)) return;
        showLane(sim, f, beam, .24, true);
        laneCue(sim, f, target, beam, 'sr-xray-beam', .32);
        for (const rival of sim.enemiesOf(f)) {
          if (inLine(beam, rival)) {
            sim.skillHit(f, rival, scanned(sim, f, rival) ? 3.25 : 2.75, { dodgeable: true, knock: 270 });
          }
        }
      });
    },
  },
};

const RESOLVE_CAP = 3;
const RESOLVE_PER = .08;
const SANCTUARY_RADIUS = 175;
const PULSE_INTERVAL = .52;

function bless(sim: Sim, f: Fighter, ally: Fighter, amount: number) {
  const before = ally.hp;
  sim.heal(ally, ally.maxHp * amount);
  if (ally.hp <= before || f.kit.priestResolve >= RESOLVE_CAP) return;
  f.kit.priestResolveProgress += (ally.hp - before) / ally.maxHp;
  const gained = Math.floor(f.kit.priestResolveProgress / RESOLVE_PER);
  if (!gained) return;
  f.kit.priestResolve = Math.min(RESOLVE_CAP, f.kit.priestResolve + gained);
  f.kit.priestResolveProgress = f.kit.priestResolve === RESOLVE_CAP
    ? 0
    : f.kit.priestResolveProgress - gained * RESOLVE_PER;
}

function blessingTarget(sim: Sim, f: Fighter) {
  return sim.alliesOf(f)
    .filter(ally => inArea(f, ally, 225) && (ally.hp < ally.maxHp || hasDebuff(ally)))
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
}

const priest: Kit = {
  init(_sim, f) {
    f.kit.priestResolve = 0;
    f.kit.priestResolveProgress = 0;
  },

  speedMul(_sim, f) {
    return f.casting === 'special' ? .45 : 1;
  },

  onDamaged(sim, f, damage) {
    if (f.casting !== 'special' || damage < f.maxHp * .07) return;
    sim.stagger(f, .28);
    if (f.casting !== 'special') sim.note(f, 'SANCTUARY INTERRUPTED', f.def.accent);
  },

  active: {
    castTime: .33,
    canCast: (sim, f) => !!blessingTarget(sim, f),
    cast(sim, f) {
      const ally = blessingTarget(sim, f);
      if (!ally) return;
      cue(sim, f, ally, 'sr-priest-blessing', .4);
      bless(sim, f, ally, .11);
      cleanseOne(sim, ally);
    },
  },

  special: {
    castTime: 1.6,
    cast(sim, f) {
      f.kit.sanctuaryBattlefield = sim.battlefield(f);
      f.kit.sanctuaryX = f.x;
      f.kit.sanctuaryY = f.y;
      f.kit.sanctuaryPulse = 0;
      f.kit.sanctuaryHeal = (.035 + .005 * f.kit.priestResolve) * (hasSig(f, 'sanctuary') ? 1.2 : 1);
      f.kit.priestResolve = 0;
      sim.warnArea(f, f.x, f.y, SANCTUARY_RADIUS, .5);
      cue(sim, f, f, 'sr-priest-sanctuary', 1.6);
      for (const rival of sim.enemiesOf(f)) {
        if (inArea(f, rival, 120)) sim.skillHit(f, rival, .62, { canCrit: false, knock: 350 });
      }
    },
  },

  castTick(sim, f) {
    if (f.casting !== 'special') return;
    if (sim.has(f, 'silence') || f.kit.sanctuaryBattlefield !== sim.battlefield(f)) {
      sim.setState(f, 'move');
      sim.note(f, 'SANCTUARY INTERRUPTED', f.def.accent);
      return;
    }
    const pulse = Math.floor((f.stateT + 1e-9) / PULSE_INTERVAL);
    if (pulse <= f.kit.sanctuaryPulse || pulse > 3) return;
    f.kit.sanctuaryPulse = pulse;
    const point = { x: f.kit.sanctuaryX, y: f.kit.sanctuaryY };
    cue(sim, f, f, 'sr-priest-pulse', .45, point);
    for (const ally of sim.alliesOf(f)) {
      if (!inArea(point, ally, SANCTUARY_RADIUS)) continue;
      bless(sim, f, ally, f.kit.sanctuaryHeal);
      if (pulse === 1 && hasSig(f, 'sanctuary')) cleanseOne(sim, ally);
    }
  },
};

const ANTIDOTE_CAP = 3;
const PATCH_RADIUS = 78;
const PATCH_DELAY = .56;
const PATCH_INTERVAL = .64;
const PATCH_LIFE = 2.52;

function closePatch(sim: Sim, h: Hazard) {
  h.dead = true;
  sim.emit({ type: 'hazard', action: 'expire', id: h.id, kind: h.kind, x: h.x, y: h.y });
}

const pharmacist: Kit = {
  init(_sim, f) {
    f.kit.pharmacistAntidote = 0;
  },

  tick(_sim, f) {
    let gained = 0;
    for (const kind of DEBUFFS) {
      const key = `pharmacistRead${kind}`;
      const stacks = f.statuses.find(status => status.kind === kind)?.stacks ?? 0;
      gained += Math.max(0, stacks - (f.kit[key] ?? 0));
      f.kit[key] = stacks;
    }
    f.kit.pharmacistAntidote = Math.min(ANTIDOTE_CAP, f.kit.pharmacistAntidote + gained);
  },

  active: {
    castTime: .34,
    canCast: (sim, f, target) => f.kit.pharmacistAntidote === ANTIDOTE_CAP &&
      (f.hp < f.maxHp || hasDebuff(f)) ||
      !!target && !sim.untargetable(target) && inArea(f, target, 300),
    cast(sim, f, target) {
      if (f.kit.pharmacistAntidote === ANTIDOTE_CAP &&
          (f.hp < f.maxHp || hasDebuff(f))) {
        f.kit.pharmacistAntidote = 0;
        cue(sim, f, f, 'sr-pharmacist-antidote', .48);
        sim.heal(f, f.maxHp * .09);
        cleanseOne(sim, f);
      }
      if (!target || !inArea(f, target, 300)) return;
      cue(sim, f, target, 'sr-pharmacist-vial', .35);
      sim.skillHit(f, target, 1.25, {
        dodgeable: true, knock: 90, statuses: [{ kind: 'slow', value: .30, duration: 2 }],
      });
    },
  },

  special: {
    castTime: .50,
    cast(sim, f, target) {
      if (!target) return;
      const direction = aim(f, target);
      const sideX = direction.y * 48;
      const sideY = direction.x * 48;
      const clamp = (v: number) => Math.max(0, Math.min(sim.arenaSize, v));
      const x = Math.max(24, Math.min(sim.arenaSize - 24, target.x));
      const y = Math.max(24, Math.min(sim.arenaSize - 24, target.y));
      const first = sim.spawnHazard({
        kind: 'sr-remedy', owner: f.idx, x: clamp(x - sideX), y: clamp(y + sideY),
        vx: 0, vy: 0, r: PATCH_RADIUS, life: PATCH_LIFE, data: { patch: 0, pulse: -1 },
      });
      const second = sim.spawnHazard({
        kind: 'sr-remedy', owner: f.idx, x: clamp(x + sideX), y: clamp(y - sideY),
        vx: 0, vy: 0, r: PATCH_RADIUS, life: PATCH_LIFE, data: { patch: 1 },
      });
      first.data.partner = second.id;
      for (const h of [first, second]) sim.warnArea(f, h.x, h.y, h.r, PATCH_DELAY);
    },
  },

  hazardTick(sim, h) {
    if (h.kind !== 'sr-remedy') return;
    const f = sim.fighters[h.owner];
    if (!sim.alive(f)) {
      closePatch(sim, h);
      return;
    }
    if (h.data.patch !== 0) return;
    const pulse = Math.floor((h.age - PATCH_DELAY + 1e-9) / PATCH_INTERVAL);
    if (pulse <= h.data.pulse || pulse >= 4) return;
    h.data.pulse = pulse;
    const other = sim.hazards.find(candidate => candidate.id === h.data.partner && !candidate.dead);
    for (const rival of sim.enemiesOf(f)) {
      const first = inArea(h, rival, h.r);
      const second = !!other && inArea(other, rival, other.r);
      if (!first && !second) continue;
      const overlap = first && second;
      const hit = sim.skillHit(f, rival, (overlap ? .83 : .47) * (hasSig(f, 'extended-release') ? 1.15 : 1), {
        canCrit: false,
        knock: 25,
        statuses: overlap
          ? [{ kind: 'slow', duration: .95, value: .30 }, { kind: 'poison', duration: 2 }]
          : [{ kind: 'slow', duration: .80, value: .18 }],
      });
      if (hit && overlap) cue(sim, f, rival, 'sr-pharmacist-reaction', .4);
    }
  },
};

const PAGE_CAP = 6;
const PAGE_TIME = 1.05;

const author: Kit = {
  init(_sim, f) {
    f.kit.authorPages = 0;
    f.kit.authorProgress = 0;
    f.kit.authorPausedUntil = 0;
  },

  tick(sim, f) {
    if (f.kit.authorPages >= PAGE_CAP || sim.t < f.kit.authorPausedUntil) return;
    if (f.state !== 'move' && f.state !== 'recover') return;
    const speedLimit = f.def.speed * (sim.opts.manual?.includes(f.team) ? .65 : 1.08);
    if (dhypot(f.vx, f.vy) > speedLimit) return;
    f.kit.authorProgress += DT;
    if (f.kit.authorProgress + 1e-9 < PAGE_TIME) return;
    f.kit.authorProgress = 0;
    f.kit.authorPages++;
    if (f.kit.authorPages === PAGE_CAP) sim.note(f, 'MANUSCRIPT COMPLETE', f.def.accent);
  },

  onDamaged(sim, f, damage) {
    if (damage >= f.maxHp * .07) f.kit.authorPausedUntil = sim.t + 1.1;
  },

  active: {
    castTime: .47,
    canCast: (sim, f, target) => !!target && !sim.untargetable(target) && inArea(f, target, 310),
    cast(sim, f, target) {
      if (!target || !inArea(f, target, 310)) return;
      const full = f.kit.authorPages === PAGE_CAP;
      const lane = line(sim, f, target, 310, full ? 34 : 25);
      if (full) {
        f.kit.authorPages = 0;
        f.kit.authorProgress = 0;
      }
      const powers = full ? [.68, .76, .86] : [1.15];
      showLane(sim, f, lane, .15);
      for (const [i, power] of powers.entries()) {
        sim.afterCast(f, .15 + i * .13, () => {
          if (!sim.alive(f)) return;
          showLane(sim, f, lane, .16, true);
          laneCue(sim, f, target, lane, full ? 'sr-author-letter' : 'sr-author-ink', .29);
          for (const rival of sim.enemiesOf(f)) {
            if (inLine(lane, rival)) {
              sim.skillHit(f, rival, power, { dodgeable: true, canCrit: !full, knock: full ? 34 : 105 });
            }
          }
        });
      }
    },
  },

  special: {
    castTime: .59,
    cast(sim, f, target) {
      if (!target) return;
      f.kit.authorPages = 0;
      f.kit.authorProgress = 0;
      for (const [i, power] of [1.55, 1.75].entries()) {
        const warn = () => {
          if (!sim.alive(f)) return;
          const aim = sim.alive(target) ? target : sim.foeOf(f);
          if (!aim) return;
          const point = { x: aim.x, y: aim.y };
          const radius = i === 0 ? 90 : 108;
          sim.warnArea(f, point.x, point.y, radius, .39);
          sim.afterCast(f, .39, () => {
            if (!sim.alive(f)) return;
            cue(sim, f, aim, 'sr-author-finale', .43, point);
            for (const rival of sim.enemiesOf(f)) {
              if (inArea(point, rival, radius)) {
                sim.skillHit(f, rival, power * (hasSig(f, 'plot-twist') ? 1.15 : 1), { canCrit: false, knock: i === 0 ? 90 : 230 });
              }
            }
          });
        };
        if (i === 0) warn();
        else sim.afterCast(f, .51, warn);
      }
    },
  },
};

export const SR2_CASTER_KITS: Record<string, Kit> = {
  'x-ray-technician': xRayTechnician,
  priest,
  pharmacist,
  author,
};
