import { DT, COMBAT } from './constants';
import { hasSig } from './signatures';
import { datan2, dcos, dhypot, dsin } from './dmath';
import type { Kit } from './kits';
import { triggerPassive } from './passive';
import type { Sim } from './sim';
import { cancelCue, expireHazard, targetLost } from './srShared';
import type { Fighter, Hazard } from './types';

type Point = { x: number; y: number };

const WIND = 1;
const RAIN = 2;
const LIGHTNING = 3;
const FORECAST_NAMES = ['WIND', 'RAIN', 'LIGHTNING'];

function heading(f: Fighter, foe?: Fighter) {
  if (foe) {
    const x = foe.x - f.x;
    const y = foe.y - f.y;
    const distance = dhypot(x, y);
    if (distance) return { x: x / distance, y: y / distance };
  }
  return { x: dcos(f.face), y: dsin(f.face) };
}

function inRadius(center: Point, target: Fighter, radius: number) {
  return dhypot(target.x - center.x, target.y - center.y) <= radius + target.def.radius;
}

function clampPoint(sim: Sim, at: Point, margin = 0) {
  return {
    x: Math.max(margin, Math.min(sim.arenaSize - margin, at.x)),
    y: Math.max(margin, Math.min(sim.arenaSize - margin, at.y)),
  };
}

function alongSegment(start: Point, end: Point, target: Fighter, halfWidth: number) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSq = dx * dx + dy * dy;
  const ratio = lengthSq ? ((target.x - start.x) * dx + (target.y - start.y) * dy) / lengthSq : 0;
  const fraction = Math.max(0, Math.min(1, ratio));
  return inRadius({ x: start.x + dx * fraction, y: start.y + dy * fraction }, target, halfWidth);
}

const FRONT_WINDOW = 4;

/** Front: a weather cast within 4 s of the one before it combines with it (wind → rain, rain → lightning). */
export function frontOpen(sim: Sim, f: Fighter) {
  return !!f.kit.srLastWeather && sim.t - (f.kit.srLastWeatherAt ?? -99) <= FRONT_WINDOW;
}

function weatherCast(sim: Sim, f: Fighter, foe: Fighter | undefined, special: boolean) {
  const weather = f.kit.srForecast;
  const front = frontOpen(sim, f) && f.kit.srLastWeather % 3 + 1 === weather && weather !== WIND;
  f.kit.srLastWeather = weather;
  f.kit.srLastWeatherAt = sim.t;
  f.kit.srForecast = weather % 3 + 1;
  sim.note(f, FORECAST_NAMES[f.kit.srForecast - 1], f.def.accent);
  if (front) {
    sim.note(f, 'FRONT!', f.def.accent);
    sim.fx('burst', f.idx, foe?.idx ?? f.idx, f.x, f.y, f.face, .35, f.def.accent, weather === RAIN ? 'sr-front-squall' : 'sr-front-storm');
  }

  const dir = heading(f, foe);
  if (weather === WIND) {
    const angle = datan2(dir.y, dir.x);
    sim.fx(special ? 'premium' : 'premium-active', f.idx, foe?.idx ?? f.idx, f.x, f.y, angle, .35, f.def.accent, 'sr-gust');
    if (special) {
      sim.spawnHazard({
        kind: 'sr-weather', owner: f.idx, x: f.x, y: f.y, vx: dir.x * 330, vy: dir.y * 330,
        r: 86, life: 1.3, data: { weather, power: 2.8, special: 1 },
      });
    } else {
      for (const rival of sim.enemiesOf(f)) {
        if (!inRadius(f, rival, 135)) continue;
        const push = heading(f, rival);
        sim.skillHit(f, rival, .9, { dodgeable: true, knock: 365, dir: push });
      }
    }
    return;
  }

  if (weather === RAIN) {
    const length = special ? 360 : 205;
    const end = laneEnd(sim, f, dir, length);
    sim.spawnHazard({
      kind: 'sr-weather', owner: f.idx, x: f.x, y: f.y, vx: 0, vy: 0,
      r: special ? 64 : 37, life: (special ? 4.2 : 2.8) + (hasSig(f, 'front-line') ? 2 : 0),
      data: {
        weather, power: special ? 2.45 : .86, special: Number(special), x2: end.x, y2: end.y,
        // wind then rain: the gust drives the puddle toward the rival
        ...(front && foe ? { drift: 1, chase: foe.idx } : {}),
      },
    });
    return;
  }

  const center = foe ?? clampPoint(sim, { x: f.x + dir.x * 160, y: f.y + dir.y * 160 });
  const marks = special ? [
    { offset: -92, delay: .44, power: 1.15 },
    { offset: 0, delay: .73, power: 1.7 },
    { offset: 92, delay: 1.02, power: 1.15 },
  ] : [{ offset: 0, delay: .44, power: 1.28 }];
  for (const { offset, delay, power } of marks) {
    const { x, y } = clampPoint(sim, { x: center.x - dir.y * offset, y: center.y + dir.x * offset });
    const r = special ? 62 : 49;
    sim.spawnHazard({
      kind: 'sr-weather', owner: f.idx, x, y, vx: 0, vy: 0, r, life: delay + .22,
      data: { weather, power, fireAt: delay, special: Number(special), front: Number(front), target: special && foe ? foe.idx : -1 },
    });
    sim.warnArea(f, x, y, r, delay);
  }
}

function weatherTick(sim: Sim, h: Hazard) {
  const owner = sim.fighters[h.owner];
  if (!sim.alive(owner) || sim.hazardBattlefield(h) !== sim.battlefield(owner)) return;
  const { weather, power, fireAt } = h.data;
  if (weather === LIGHTNING) {
    if (h.age + 1e-9 < fireAt || h.data.fired) return;
    h.data.fired = 1;
    // cancel state: the storm's target is lost and no rival stands under this mark, so the storm holds its lightning
    if (h.data.target >= 0 && targetLost(sim, owner, sim.fighters[h.data.target]) &&
      !sim.enemiesOf(owner).some(rival => !sim.untargetable(rival) && inRadius(h, rival, h.r))) {
      owner.kit.srForecast = LIGHTNING;
      if ((owner.kit.srStormHeldAt ?? -1) < sim.t - .5) cancelCue(sim, owner, 'STORM HOLDS');
      owner.kit.srStormHeldAt = sim.t;
      expireHazard(sim, h);
      return;
    }
    sim.fx('bolt', owner.idx, owner.idx, h.x, h.y, 0, .22, owner.def.accent, 'sr-lightning');
    const struck = new Set<number>();
    for (const rival of sim.enemiesOf(owner)) {
      if (inRadius(h, rival, h.r)) {
        struck.add(rival.idx);
        sim.skillHit(owner, rival, power, { dodgeable: !h.data.special, knock: 125, stun: h.data.special ? .24 : 0 });
      }
    }
    // rain then lightning: the bolt chains through Mira's rain to every rival standing in it or still wet
    if (h.data.front) {
      for (const rival of sim.enemiesOf(owner)) {
        if (struck.has(rival.idx) || sim.untargetable(rival) || !inRain(sim, owner, rival)) continue;
        sim.fx('zap', owner.idx, rival.idx, rival.x, rival.y, 0, .2, owner.def.accent, 'sr-lightning-chain');
        sim.skillHit(owner, rival, power * .5, { dodgeable: !h.data.special, canCrit: false, knock: 60 });
      }
    }
    return;
  }

  if (weather === RAIN && h.data.drift) {
    const chase = sim.fighters[h.data.chase];
    if (chase && !targetLost(sim, owner, chase)) {
      const mx = (h.x + h.data.x2) / 2, my = (h.y + h.data.y2) / 2;
      const gap = dhypot(chase.x - mx, chase.y - my);
      const speed = Math.min(DRIFT_SPEED, gap / DT);
      const vx = gap > 1 ? (chase.x - mx) / gap * speed : 0;
      const vy = gap > 1 ? (chase.y - my) / gap * speed : 0;
      h.vx = vx;
      h.vy = vy;
      h.data.x2 += vx * DT;
      h.data.y2 += vy * DT;
    } else h.vx = h.vy = 0;
  }

  for (const rival of sim.enemiesOf(owner)) {
    const hitKey = `hit${rival.idx}`;
    if (sim.untargetable(rival)) continue;
    if (weather === WIND) {
      if (!h.data[hitKey] && inRadius(h, rival, h.r)) {
        h.data[hitKey] = 1;
        sim.skillHit(owner, rival, power, { knock: 530, dir: { x: h.vx / 330, y: h.vy / 330 } });
      }
    } else if (alongSegment(h, { x: h.data.x2, y: h.data.y2 }, rival, h.r)) {
      if (!h.data[hitKey]) {
        h.data[hitKey] = 1;
        sim.skillHit(owner, rival, power, { dodgeable: !h.data.special, knock: 45 });
      }
      rival.kit.srRainUntil = sim.t + .22;
      const wetKey = `wet${rival.idx}`;
      if (sim.alive(rival) && h.age + 1e-9 >= (h.data[wetKey] ?? 0)) {
        h.data[wetKey] = h.age + .65;
        sim.applyStatus(rival, { kind: 'wet', duration: 1.1 }, owner.idx);
        sim.applyStatus(rival, { kind: 'slow', value: .2, duration: .72 }, owner.idx);
      }
    }
  }
}

const DRIFT_SPEED = 70;

function inRain(sim: Sim, owner: Fighter, rival: Fighter) {
  return sim.has(rival, 'wet') || sim.hazards.some(h => !h.dead && h.owner === owner.idx && h.kind === 'sr-weather' &&
    h.data.weather === RAIN && alongSegment(h, { x: h.data.x2, y: h.data.y2 }, rival, h.r));
}

const meteorologist: Kit = {
  init(_sim, f) { f.kit.srForecast = WIND; },
  hazardTick: weatherTick,
  active: {
    castTime: .33,
    canCast: (sim, f, foe) => !!foe && sim.dist(f, foe) <= (f.kit.srForecast === WIND ? 135 : 230) + foe.def.radius,
    cast: (sim, f, foe) => weatherCast(sim, f, foe, false),
  },
  special: {
    castTime: .52,
    cast: (sim, f, foe) => weatherCast(sim, f, foe, true),
  },
};

const RUSH_BREAK_KNOCK = 350;
const MOUNT_DURATION = 6;
const GALLOP_WARNING = .45;
const GALLOP_SPEED = 520;
const GALLOP_REACH = 330;
const GALLOP_WIDTH = 40;
const GALLOP_RECOVERY = .48;
const LEAP_WARNING = .34;
const LEAP_RECOVERY = .24;
const LEAP_SPEED = 500;
const LEAP_REACH = 195;
const LEAP_RADIUS = 75;
const ORBIT_WARNING = .55;
const ORBIT_DURATION = 4.5;
const ORBIT_RADIUS = 170;

const BANNER_RADIUS = 150;
const BANNER_LIFE = 4;

/** Banner: dismounting plants the royal banner; allies near it are Fortified for 4 s. */
function plantBanner(sim: Sim, f: Fighter) {
  for (const h of sim.hazards) if (h.kind === 'sr-banner' && h.owner === f.idx) expireHazard(sim, h);
  const at = clampPoint(sim, { x: f.x, y: f.y }, 20);
  sim.spawnHazard({ kind: 'sr-banner', owner: f.idx, ...at, vx: 0, vy: 0, r: BANNER_RADIUS, life: BANNER_LIFE });
  sim.fx('premium-active', f.idx, f.idx, at.x, at.y, 0, .4, f.def.accent, 'sr-royal-banner');
  for (const ally of sim.alliesOf(f)) {
    if (inRadius(at, ally, BANNER_RADIUS)) sim.applyStatus(ally, { kind: 'fortify', duration: BANNER_LIFE }, f.idx);
  }
}

function stopMount(sim: Sim, f: Fighter) {
  f.kit.srMounted = 0;
  f.kit.srMountMomentum = 0;
  sim.note(f, 'DISMOUNTED', f.def.accent);
  if (sim.alive(f)) plantBanner(sim, f);
}

function heavilyStaggered(f: Fighter) {
  return f.state === 'stun' || (f.state === 'stagger' && f.stateDur >= COMBAT.heavyFlinch);
}

function mount(sim: Sim, f: Fighter) {
  f.kit.srMounted = 1;
  f.kit.srMountUntil = sim.t + MOUNT_DURATION;
  f.kit.srMountMomentum = 0;
  f.kit.srMountVx = f.vx;
  f.kit.srMountVy = f.vy;
  sim.note(f, 'MOUNTED', f.def.accent);
}

function mountedMomentum(f: Fighter) {
  const kit = f.kit;
  const speed = dhypot(f.vx, f.vy);
  const oldSpeed = dhypot(kit.srMountVx, kit.srMountVy);
  const straight = speed > 35 && oldSpeed > 35 &&
    (f.vx * kit.srMountVx + f.vy * kit.srMountVy) / (speed * oldSpeed) > .975;
  kit.srMountMomentum = Math.max(0, Math.min(1, kit.srMountMomentum + DT * (straight ? 1.6 : -5.5)));
  kit.srMountVx = f.vx;
  kit.srMountVy = f.vy;
}

function laneEnd(sim: Sim, from: Fighter, dir: Point, reach: number) {
  const lo = from.def.radius;
  const hi = sim.arenaSize - lo;
  const xLimit = dir.x > 0 ? (hi - from.x) / dir.x : dir.x < 0 ? (lo - from.x) / dir.x : Infinity;
  const yLimit = dir.y > 0 ? (hi - from.y) / dir.y : dir.y < 0 ? (lo - from.y) / dir.y : Infinity;
  const length = Math.max(0, Math.min(reach, xLimit, yLimit));
  return { x: from.x + dir.x * length, y: from.y + dir.y * length, length };
}

function liveRush(sim: Sim, f: Fighter, cast: 'active' | 'special') {
  return f.state === 'cast' && f.casting === cast && !sim.has(f, 'root') && !sim.has(f, 'charm');
}

function rushVelocity(f: Fighter, dir: Point, end: Point, speed: number) {
  const remaining = (end.x - f.x) * dir.x + (end.y - f.y) * dir.y;
  const velocity = Math.max(0, Math.min(speed, remaining / DT));
  f.face = datan2(dir.y, dir.x);
  f.vx = dir.x * velocity;
  f.vy = dir.y * velocity;
}

function finishGallop(sim: Sim, f: Fighter) {
  f.kit.srGallop = 0;
  if (f.state === 'cast' && f.casting === 'special') sim.setState(f, 'recover', GALLOP_RECOVERY);
}

const royalGuard: Kit = {
  tick(sim, f) {
    if (f.kit.srMounted && (heavilyStaggered(f) || sim.t + 1e-9 >= f.kit.srMountUntil)) stopMount(sim, f);
    if (f.kit.srGallop && !liveRush(sim, f, 'special')) finishGallop(sim, f);
  },
  speedMul(_sim, f) { return f.kit.srMounted ? 1.12 + .36 * f.kit.srMountMomentum : 1; },
  rangeMul(_sim, f) { return f.kit.srMounted ? 1.25 : 1; },
  defMul(_sim, f) { return f.kit.srMounted && hasSig(f, 'standard-bearer') ? 1.15 : 1; },
  onDisplaced(sim, f, dx, dy) {
    if (f.kit.srGallop && dhypot(dx, dy) * f.def.weight >= RUSH_BREAK_KNOCK) finishGallop(sim, f);
  },
  beforeMove(sim, f) {
    const kit = f.kit;
    if (kit.srMounted) mountedMomentum(f);
    if (!kit.srGallop || !liveRush(sim, f, 'special')) return;
    if (sim.t + 1e-9 < kit.srGallopAt) {
      f.vx = f.vy = 0;
      return;
    }
    rushVelocity(f, { x: kit.srGallopDx, y: kit.srGallopDy }, { x: kit.srGallopX2, y: kit.srGallopY2 }, GALLOP_SPEED);
  },
  afterCollision(sim, f) {
    const kit = f.kit;
    if (!kit.srGallop || sim.t + 1e-9 < kit.srGallopAt || !liveRush(sim, f, 'special')) return;
    const dx = kit.srGallopDx;
    const dy = kit.srGallopDy;
    const traveled = (f.x - kit.srGallopX) * dx + (f.y - kit.srGallopY) * dy;
    const progress = kit.srGallopProgress;
    const reach = Math.max(progress, Math.min(kit.srGallopLength, traveled));
    const start = { x: kit.srGallopX + dx * progress, y: kit.srGallopY + dy * progress };
    const end = { x: kit.srGallopX + dx * reach, y: kit.srGallopY + dy * reach };
    for (const rival of sim.enemiesOf(f)) {
      const bit = 1 << rival.idx;
      if ((kit.srGallopHit & bit) || sim.untargetable(rival) || !alongSegment(start, end, rival, GALLOP_WIDTH)) continue;
      kit.srGallopHit |= bit;
      sim.skillHit(f, rival, 3.05, { knock: 465 * (hasSig(f, 'standard-bearer') ? 1.2 : 1), dir: { x: dx, y: dy } });
    }
    const stalled = traveled <= progress + .05;
    kit.srGallopProgress = reach;
    if (stalled || traveled + .05 >= kit.srGallopLength) finishGallop(sim, f);
  },
  active: {
    castTime: .28,
    canCast: (_sim, _f, foe) => !!foe,
    cast: mount,
  },
  special: {
    castTime: GALLOP_WARNING + GALLOP_REACH / GALLOP_SPEED + .2,
    cast(sim, f, foe) {
      const dir = heading(f, foe);
      const from = { x: f.x, y: f.y };
      const end = laneEnd(sim, f, dir, GALLOP_REACH);
      const to = { x: end.x, y: end.y };
      const lane = { type: 'skillLane', a: f.idx, from, to, width: GALLOP_WIDTH } as const;
      mount(sim, f);
      Object.assign(f.kit, {
        srGallop: 1, srGallopAt: sim.t + GALLOP_WARNING, srGallopX: from.x, srGallopY: from.y,
        srGallopDx: dir.x, srGallopDy: dir.y, srGallopX2: to.x, srGallopY2: to.y,
        srGallopLength: end.length, srGallopProgress: 0, srGallopHit: 0,
      });
      sim.emit({ ...lane, duration: GALLOP_WARNING, impact: false });
      sim.after(GALLOP_WARNING, () => {
        if (!sim.alive(f) || !f.kit.srGallop || !liveRush(sim, f, 'special')) return;
        // cancel state: the target is lost before the gallop, so Aveline reins in and keeps the horse at full stride
        if (foe && targetLost(sim, f, foe) && !sim.enemiesOf(f).some(rival => !sim.untargetable(rival) && alongSegment(from, to, rival, GALLOP_WIDTH))) {
          finishGallop(sim, f);
          f.kit.srMountMomentum = 1;
          f.kit.srMountUntil = sim.t + MOUNT_DURATION;
          cancelCue(sim, f, 'REIN IN');
          return;
        }
        sim.emit({ ...lane, duration: end.length / GALLOP_SPEED, impact: true });
        sim.fx('premium-lane', f.idx, f.idx, from.x, from.y, datan2(dir.y, dir.x), end.length / GALLOP_SPEED, f.def.accent, 'sr-gallop');
      });
    },
  },
};

function orbitTick(sim: Sim, h: Hazard) {
  const owner = sim.fighters[h.owner];
  if (!h.data.resolved && h.age + 1e-9 >= h.data.liftAt) {
    h.data.resolved = 1;
    if (sim.alive(owner) && inRadius(h, owner, h.r)) {
      const orbit = owner.kit.srOrbit || h.id;
      h.data.lifted = Number(orbit === h.id);
      const caught: Fighter[] = [];
      // Low Orbit always lands on its target: the rival it was cast at is caught even outside the ring
      const target = h.data.target >= 0 ? sim.fighters[h.data.target] : undefined;
      // cancel state: the target is lost and no rival is in the ring, so the launch is scrubbed and the thruster refuelled
      if (target && targetLost(sim, owner, target) && !sim.enemiesOf(owner).some(rival => !sim.untargetable(rival) && inRadius(h, rival, h.r))) {
        h.data.lifted = 0;
        owner.kit.passiveReadyAt = 0;
        sim.gainRage(owner, 30);
        cancelCue(sim, owner, 'LAUNCH SCRUBBED');
        expireHazard(sim, h);
        return;
      }
      sim.fx('premium', owner.idx, owner.idx, h.x, h.y, 0, .35, owner.def.accent, 'sr-orbit-launch');
      for (const rival of sim.enemiesOf(owner)) {
        if (!inRadius(h, rival, h.r) && rival !== target) continue;
        if (sim.skillHit(owner, rival, 2.8, { knock: 235, sure: true }) && sim.alive(rival) && !rival.kit.srOrbit) {
          caught.push(rival);
        }
      }
      owner.kit.srOrbit = orbit;
      for (const rival of caught) rival.kit.srOrbit = orbit;
    }
  }

  if (h.age + 1e-9 >= h.life && h.data.lifted) {
    h.data.lifted = 0;
    for (const fighter of sim.fighters) if (fighter.kit.srOrbit === h.id) fighter.kit.srOrbit = 0;
    sim.fx('premium', owner.idx, owner.idx, h.x, h.y, 0, .3, owner.def.accent, 'sr-orbit-return');
  }
}

const FLOAT_TIME = .35;
const FLOAT_GAP = 1.2;

const astronaut: Kit = {
  // Low Gravity: on the Moon, Ari's clean hits launch rivals higher, leaving them floating helplessly
  onLanded(sim, f, rival, blocked) {
    if (blocked || !f.kit.srOrbit || rival.kit.srOrbit !== f.kit.srOrbit || !sim.alive(rival)) return;
    const key = `srFloatAt${rival.idx}`;
    if (sim.t - (f.kit[key] ?? -99) < FLOAT_GAP) return;
    f.kit[key] = sim.t;
    sim.fx('premium-active', f.idx, rival.idx, rival.x, rival.y, 0, FLOAT_TIME + .1, f.def.accent, 'sr-moon-float');
    sim.stagger(rival, FLOAT_TIME, f.idx);
  },
  atkMul: (_sim, f) => f.kit.srOrbit ? 1.25 : 1,
  speedMul: (_sim, f) => f.kit.srOrbit ? 1.18 : 1,
  onDisplaced(sim, f, dx, dy) {
    if ((f.kit.srTetherUntil ?? 0) > sim.t) {
      // +15% weight: shed the matching share of the knockback
      f.vx -= dx * (1 - 1 / 1.15);
      f.vy -= dy * (1 - 1 / 1.15);
    }
    let force = dhypot(dx, dy);
    if (force >= 135 && triggerPassive(f, sim.t)) {
      f.vx -= dx * .52;
      f.vy -= dy * .52;
      force *= .48;
      sim.fx('burst', f.idx, f.idx, f.x, f.y, datan2(dy, dx), .28, f.def.accent, 'sr-thruster');
    }
    if (f.kit.srLeapAt && liveRush(sim, f, 'active') && force * f.def.weight >= RUSH_BREAK_KNOCK) {
      f.kit.srLeapAt = 0;
      sim.setState(f, 'recover', LEAP_RECOVERY);
    }
  },
  beforeMove(sim, f) {
    const kit = f.kit;
    if (!kit.srLeapAt || !liveRush(sim, f, 'active')) return;
    if (sim.t + 1e-9 < kit.srLeapAt) {
      f.vx = f.vy = 0;
      return;
    }
    rushVelocity(f, { x: kit.srLeapDx, y: kit.srLeapDy }, { x: kit.srLeapX, y: kit.srLeapY }, LEAP_SPEED);
  },
  afterCollision(sim, f) {
    const kit = f.kit;
    if (!kit.srLeapAt || sim.t + 1e-9 < kit.srLeapAt || !liveRush(sim, f, 'active')) return;
    const landing = { x: kit.srLeapX, y: kit.srLeapY };
    const remaining = (landing.x - f.x) * kit.srLeapDx + (landing.y - f.y) * kit.srLeapDy;
    if (remaining > 1) return;
    kit.srLeapAt = 0;
    f.vx = f.vy = 0;
    if (hasSig(f, 'tether-line')) kit.srTetherUntil = sim.t + 2;
    sim.fx('premium-active', f.idx, f.idx, landing.x, landing.y, 0, .26, f.def.accent, 'sr-leap');
    for (const rival of sim.enemiesOf(f)) {
      if (inRadius(landing, rival, LEAP_RADIUS)) {
        sim.skillHit(f, rival, 1.22, { dodgeable: true, knock: 430, dir: heading(f, rival) });
      }
    }
    if (liveRush(sim, f, 'active')) sim.setState(f, 'recover', LEAP_RECOVERY);
  },
  hazardTick: orbitTick,
  active: {
    castTime: LEAP_WARNING + LEAP_REACH / LEAP_SPEED + .12,
    canCast: (sim, f, foe) => !!foe && sim.dist(f, foe) <= LEAP_REACH + LEAP_RADIUS,
    cast(sim, f, foe) {
      const dir = heading(f, foe);
      const reach = foe ? Math.min(LEAP_REACH, Math.max(0, sim.dist(f, foe) - f.def.radius - foe.def.radius)) : LEAP_REACH;
      const end = laneEnd(sim, f, dir, reach);
      Object.assign(f.kit, { srLeapAt: sim.t + LEAP_WARNING, srLeapDx: dir.x, srLeapDy: dir.y, srLeapX: end.x, srLeapY: end.y });
      sim.warnArea(f, end.x, end.y, LEAP_RADIUS, LEAP_WARNING + end.length / LEAP_SPEED);
    },
  },
  special: {
    castTime: ORBIT_WARNING,
    cast(sim, f, foe) {
      sim.warnArea(f, f.x, f.y, ORBIT_RADIUS, ORBIT_WARNING);
      sim.spawnHazard({
        kind: 'sr-orbit', owner: f.idx, x: f.x, y: f.y, vx: 0, vy: 0, r: ORBIT_RADIUS,
        life: ORBIT_WARNING + ORBIT_DURATION, data: { liftAt: ORBIT_WARNING, target: foe?.idx ?? -1 },
      });
    },
  },
};

export const SR2_TERRAIN_KITS: Record<string, Kit> = {
  meteorologist,
  'royal-guard': royalGuard,
  astronaut,
};
