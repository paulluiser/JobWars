import { DT } from './constants';
import { datan2, dcos, dhypot, dsin, segmentDistance } from './dmath';
import type { Kit } from './kits';
import type { Sim } from './sim';
import type { Fighter, Hazard } from './types';

type Point = { x: number; y: number };
type Layer = 'ground' | 'back' | 'front';
export const SSR_ACTOR = { hive: 1, swarm: 2, queen: 3, knife: 4, cleaver: 5, rhino: 6, gorilla: 7, macaw: 8 } as const;
type Actor = typeof SSR_ACTOR[keyof typeof SSR_ACTOR];
export const GORILLA_SLAM_TIME = .48;
const GORILLA_SLAM_RADIUS = 88;
const GORILLA_CALL_RANGE = 230;
const STAMPEDE_SCALE = .6;

const cleanHit = { sure: true, canCrit: false, knock: 0 };
const BLOCK_WINDOW = 1;
const ABYSS_WINDOW = 4;
const distance = (a: Point, b: Point) => dhypot(a.x - b.x, a.y - b.y);
const heading = (a: Point, b: Point) => datan2(b.y - a.y, b.x - a.x);
const copy = ({ x, y }: Point) => ({ x, y });
const toward = (p: Point, angle: number, d: number) => ({ x: p.x + dcos(angle) * d, y: p.y + dsin(angle) * d });

function near(sim: Sim, f: Fighter, target: Fighter | undefined, reach: number) {
  return !!target && !sim.untargetable(target) && sim.dist(f, target) <= reach;
}

function bounded(sim: Sim, p: Point, margin: number) {
  return { x: Math.max(margin, Math.min(sim.arenaSize - margin, p.x)), y: Math.max(margin, Math.min(sim.arenaSize - margin, p.y)) };
}

function relocate(sim: Sim, f: Fighter, point: Point) {
  const p = bounded(sim, point, f.def.radius);
  const blocked = sim.hazards.some(h => !h.dead && h.solid && sim.hazardBattlefield(h) === sim.battlefield(f) && distance(p, h) < h.r + f.def.radius);
  if (!blocked) Object.assign(f, p);
}

function paint(sim: Sim, f: Fighter, prop: string, at: Point, size: number, duration: number, layer: Layer = 'front', extra: { angle?: number; width?: number; target?: Fighter } = {}) {
  sim.emit({ type: 'ssr-layer', a: f.idx, b: extra.target?.idx ?? f.idx, prop, ...copy(at), size, duration, layer,
    angle: extra.angle, width: extra.width, follow: extra.target !== undefined,
    sequence: !!sim.cinematic, at: sim.cinematic ? sim.tick * DT : sim.t });
}

function pose(sim: Sim, f: Fighter, index: number, seconds: number) {
  f.kit.ssrPose = index;
  f.kit.ssrPoseUntil = sim.t + seconds;
}

function expirePose(sim: Sim, f: Fighter) {
  if (f.kit.ssrPose && f.kit.ssrPoseUntil <= sim.t + 1e-9) f.kit.ssrPose = 0;
}

/** A live telegraph can be interrupted up to the moment its action is released. */
function release(sim: Sim, f: Fighter, delay: number, callback: () => void) {
  const state = f.casting;
  const began = sim.t;
  sim.afterCast(f, delay, () => {
    if (f.state === 'cast' && f.casting === state && sim.t - f.stateT <= began + DT * 2) callback();
  });
}

function lane(sim: Sim, f: Fighter, from: Point, to: Point, radius: number, duration: number) {
  sim.emit({ type: 'skillLane', a: f.idx, from, to, width: radius, duration, impact: false });
}

function startActor(sim: Sim, f: Fighter, kind: Actor, from: Point, to: Point, seconds: number, r: number, data: Record<string, number> = {}) {
  return sim.spawnHazard({
    kind: 'ssr-actor', owner: f.idx, ...copy(from), vx: 0, vy: 0, r, life: seconds,
    data: { actor: kind, fromX: from.x, fromY: from.y, toX: to.x, toY: to.y, heading: heading(from, to), ...data },
  });
}

function actorTick(sim: Sim, h: Hazard) {
  const owner = sim.fighters[h.owner];
  const { actor, fromX, fromY, toX, toY, power, bend = 0 } = h.data;
  if (!sim.alive(owner)) { h.dead = true; return; }
  if (actor === SSR_ACTOR.hive || actor === SSR_ACTOR.gorilla) return;
  if (h.data.hive && !sim.hazards.some(hive => hive.id === h.data.hive && !hive.dead)) { h.dead = true; return; }
  const blade = actor === SSR_ACTOR.knife || actor === SSR_ACTOR.cleaver;
  const passed = Math.min(1, h.age / h.life);
  const returning = blade && passed >= .5;
  const previous = copy(h);
  const p = blade ? returning ? (passed - .5) * 2 : passed * 2 : passed;
  const from = returning ? { x: toX, y: toY } : { x: fromX, y: fromY };
  const end = returning ? owner : { x: toX, y: toY };
  const curve = bend * dsin(Math.PI * p);
  const angle = h.data.heading;
  h.x = from.x + (end.x - from.x) * p - dsin(angle) * curve;
  h.y = from.y + (end.y - from.y) * p + dcos(angle) * curve;
  h.data.motion = heading(previous, h);
  if (power) for (const rival of sim.enemiesOf(owner)) {
    const bit = 1 << (rival.idx + (returning ? sim.fighters.length : 0));
    const arrivedAtPrimary = h.data.primary === rival.idx && passed >= .58;
    if (((h.data.hitMask ?? 0) & bit) || (!arrivedAtPrimary && segmentDistance(rival, previous, h) > h.r + rival.def.radius)) continue;
    h.data.hitMask = (h.data.hitMask ?? 0) | bit;
    const hit = sim.skillHit(owner, rival, power, { ...cleanHit, knock: actor === SSR_ACTOR.rhino ? 245 : 35 });
    if (hit && blade) paint(sim, owner, 'steel-impact', rival, 61, .18);
    else if (hit && (actor === SSR_ACTOR.swarm || actor === SSR_ACTOR.queen)) {
      paint(sim, owner, 'smoke-sting', rival, 55, .23);
      sim.applyStatus(rival, { kind: 'slow', duration: 1.0, value: .18 }, owner.idx);
      // Royal Jelly: each sting of a jelly-fed procession heals Elspeth
      if (h.data.jelly) sim.heal(owner, owner.maxHp * .025);
    }
  }
  if (blade && returning && distance(h, owner) <= 17) {
    if (!h.data.cinema) {
      owner.kit.ssrCatch = 1;
      // Butcher's Block: catching both returning blades within 1 s readies a three-cut finish
      const mine = actor === SSR_ACTOR.knife ? 'ssrCaughtKnife' : 'ssrCaughtCleaver';
      const other = actor === SSR_ACTOR.knife ? 'ssrCaughtCleaver' : 'ssrCaughtKnife';
      owner.kit[mine] = sim.t;
      if (sim.t - (owner.kit[other] ?? -99) <= BLOCK_WINDOW && !owner.kit.ssrBlock) {
        owner.kit.ssrBlock = 1;
        owner.kit[mine] = owner.kit[other] = -99;
        sim.note(owner, "BUTCHER'S BLOCK", owner.def.accent);
      }
      paint(sim, owner, 'return-trail', owner, 60, .19);
      if (owner.state === 'cast' || owner.state === 'move') pose(sim, owner, 3, .13);
    }
    h.dead = true;
  }
}

const diver: Kit = {
  tick: expirePose,
  hidden: (_sim, f) => !!f.kit.ssrSubmerged,
  knockMul(sim, f, impulse) {
    if (impulse < 180 || (f.kit.ssrBallastAt ?? 0) > sim.t) return 1;
    f.kit.ssrBallastAt = sim.t + (f.def.passive.cooldown ?? 4.2);
    paint(sim, f, 'valve-vent', f, 76, .32, 'back');
    return .48;
  },
  beforeMove(_sim, f) {
    if (f.kit.ssrSubmerged) { f.vx = 0; f.vy = 0; }
  },
  active: {
    castTime: .87,
    canCast: (sim, f, b) => near(sim, f, b, 310),
    cast(sim, f, b) {
      if (!b) return;
      pose(sim, f, 1, .14);
      release(sim, f, .12, () => {
        f.kit.ssrSubmerged = 1;
        const submergedUntil = sim.t + .5;
        sim.after(.5, () => {
          if (f.kit.ssrSubmerged && sim.t >= submergedUntil) f.kit.ssrSubmerged = 0;
        });
        pose(sim, f, 2, .5);
        paint(sim, f, 'dive-wake', f, 123, .29, 'ground', { angle: heading(f, b) });
      });
      release(sim, f, .36, () => {
        const at = copy(b);
        paint(sim, f, 'dive-wake', at, 118, .23, 'ground', { angle: heading(f, b) });
        sim.warnArea(f, at.x, at.y, 70, .24);
        sim.after(.24, () => {
          f.kit.ssrSubmerged = 0;
          if (!sim.alive(f)) return;
          const occupied = sim.enemiesOf(f).find(rival => distance(rival, at) < rival.def.radius + f.def.radius);
          const angle = heading(at, f);
          const opening = occupied ? toward(at, angle, occupied.def.radius + f.def.radius + 4) : at;
          relocate(sim, f, opening);
          pose(sim, f, 3, .21);
          paint(sim, f, 'slam-impact', f, 163, .32);
          for (const rival of sim.enemiesOf(f)) {
            if (distance(rival, at) > 70 + rival.def.radius * .25) continue;
            const lifted = (rival.kit.ssrAbyssUntil ?? 0) > sim.t;
            sim.skillHit(f, rival, 1.44, { ...cleanHit, knock: lifted ? 0 : 165 });
            if (!lifted) continue;
            // Depth Charge: surfacing under a rival still lifted by From the Abyss slams them a second time
            rival.kit.ssrAbyssUntil = 0;
            sim.note(f, 'DEPTH CHARGE', f.def.accent);
            sim.afterCast(f, .28, () => {
              if (!sim.alive(rival) || sim.untargetable(rival) || sim.battlefield(rival) !== sim.battlefield(f)) return;
              pose(sim, f, 6, .21);
              paint(sim, f, 'slam-impact', rival, 185, .34);
              sim.skillHit(f, rival, 1.1, { ...cleanHit, knock: 260 });
            });
          }
        });
      });
    },
  },
  special: {
    castTime: .76,
    canCast: (sim, _f, b) => !!b && !sim.untargetable(b),
    cast(sim, f, b) {
      if (!b) return;
      const at = copy(b);
      const radius = 94;
      sim.warnArea(f, at.x, at.y, radius, .42);
      paint(sim, f, 'pressure-ring', at, radius * 2, .43, 'ground');
      release(sim, f, .42, () => {
        const target = b;
        if (target && sim.skillHit(f, target, .36, cleanHit) && sim.alive(target) && sim.alive(f)) {
          relocate(sim, f, toward(target, heading(target, f), f.def.radius + target.def.radius + 6));
          f.face = heading(f, target);
          pose(sim, f, 4, 1);
          sim.beginCinematic(f, target, 51);
          paint(sim, f, 'breach-column', target, 193, .68, 'back');
          paint(sim, f, 'lift-curtain', target, 151, .50);
        } else {
          pose(sim, f, 6, .28);
          paint(sim, f, 'dive-wake', at, 126, .23, 'ground');
        }
      });
    },
  },
  cinematicTick(sim, f, seq) {
    const b = sim.fighters[seq.b];
    const lift = seq.frame < 31 ? 105 * dsin(Math.PI * seq.frame / 31) : 0;
    f.kit.ssrLift = lift * .8;
    b.kit.ssrLift = lift;
    if (seq.frame === 16) pose(sim, f, 5, 1);
    if (seq.frame === 31) {
      pose(sim, f, 6, 1);
      paint(sim, f, 'slam-impact', b, 205, .36);
      sim.skillHit(f, b, 2.2, { sure: true, canCrit: false, knock: 370, stun: .43 });
    }
    if (seq.frame === seq.length) {
      f.kit.ssrPose = f.kit.ssrLift = b.kit.ssrLift = 0;
      if (sim.alive(f)) sim.setState(f, 'recover', .21);
      if (sim.alive(b)) {
        // the rival stays buoyed by the breach for a few seconds: a Sounding Dive under them is a Depth Charge
        b.kit.ssrAbyssUntil = sim.t + ABYSS_WINDOW;
        paint(sim, f, 'pressure-ring', b, 82, ABYSS_WINDOW, 'ground', { target: b });
      }
    }
  },
};

function hive(sim: Sim, f: Fighter, at: Point) {
  for (const h of sim.hazards) if (h.owner === f.idx && h.data.actor === SSR_ACTOR.hive) h.dead = true;
  return startActor(sim, f, SSR_ACTOR.hive, at, at, 4.2, 28, { hp: f.maxHp * .14, maxHp: f.maxHp * .14 });
}

function swarm(sim: Sim, f: Fighter, headingTo: number, special: boolean, primary?: Fighter, jelly = false) {
  const at = copy(f);
  const offset = special ? jelly ? [0, 65, -65] : [0, 65] : [0];
  if (primary && sim.alive(primary)) headingTo = heading(at, primary);
  const reach = special ? Math.max(430, primary ? distance(at, primary) : 0) : 330;
  const hiveAt = bounded(sim, toward(at, headingTo, reach), 36);
  const home = hive(sim, f, hiveAt);
  for (const [i, side] of offset.entries()) {
    const from = bounded(sim, toward(at, headingTo + Math.PI / 2, side), 16);
    const to = special ? bounded(sim, toward(hiveAt, headingTo + Math.PI / 2, side), 16) : hiveAt;
    const delay = .28 + i * .18;
    const radius = special ? 28 : 31;
    lane(sim, f, from, to, radius, delay);
    paint(sim, f, 'pollen-lane', from, 66, delay, 'ground', { angle: heading(from, to), width: distance(from, to) });
    sim.afterCast(f, delay, () => {
      if (!home.dead || (special && i === 0)) startActor(sim, f, i === 0 && special ? SSR_ACTOR.queen : SSR_ACTOR.swarm, from, to, .67, radius,
        { power: special ? i === 2 ? 1.15 : 1.7 : 1.8, ...(jelly ? { jelly: 1 } : {}), ...(i === 0 && primary ? { primary: primary.idx } : { hive: home.id }) });
    });
  }
}

const beekeeper: Kit = {
  tick: expirePose,
  hazardTick: actorTick,
  onLanded(_sim, f, _target, blocked) {
    if (!blocked) f.kit.ssrHoney = Math.min(3, (f.kit.ssrHoney ?? 0) + 1);
  },
  active: {
    castTime: .52,
    canCast: (sim, f, b) => (f.kit.ssrHoney ?? 0) > 0 && near(sim, f, b, 450),
    cast(sim, f, b) {
      if (!b || !f.kit.ssrHoney) return;
      pose(sim, f, 1, .19);
      release(sim, f, .17, () => {
        f.kit.ssrHoney--;
        pose(sim, f, 5, .28);
        swarm(sim, f, heading(f, b), false);
      });
    },
  },
  special: {
    castTime: .58,
    canCast: (_sim, _f, b) => !!b,
    cast(sim, f, b) {
      f.kit.ssrHeading = b ? heading(f, b) : f.face;
      // Royal Jelly: a full Honey store when the procession starts feeds a third swarm
      f.kit.ssrJelly = (f.kit.ssrHoney ?? 0) >= 3 ? 1 : 0;
      if (f.kit.ssrJelly) {
        f.kit.ssrHoney = 0;
        sim.note(f, 'ROYAL JELLY', f.def.accent);
      }
      release(sim, f, .28, () => {
        pose(sim, f, 1, 1);
        sim.beginCinematic(f, b ?? f, 48);
        paint(sim, f, 'hive-closed', toward(f, f.kit.ssrHeading, 73), 113, .2, 'back');
      });
    },
  },
  cinematicTick(sim, f, seq) {
    const angle = f.kit.ssrHeading;
    const at = toward(f, angle, 70);
    if (seq.frame === 10) {
      pose(sim, f, 2, 1);
      paint(sim, f, 'hive-open', at, 113, .62, 'back');
    }
    if (seq.frame === 18) {
      pose(sim, f, 3, 1);
      for (const side of [-1, 1]) paint(sim, f, 'worker-cluster', toward(at, angle + side * 1.3, 48), 81, .49, side < 0 ? 'back' : 'front', { angle: side * .4 });
    }
    if (seq.frame === 31) {
      pose(sim, f, 4, 1);
      paint(sim, f, 'queen', toward(f, angle, 45), 82, .3);
    }
    if (seq.frame === 18 && f.kit.ssrJelly) paint(sim, f, 'worker-cluster', toward(at, angle, 58), 81, .49, 'front');
    if (seq.frame === seq.length) {
      pose(sim, f, 5, .22);
      swarm(sim, f, angle, true, sim.fighters[seq.b], !!f.kit.ssrJelly);
      f.kit.ssrJelly = 0;
      sim.setState(f, 'recover', .27);
    }
  },
};

function blade(sim: Sim, f: Fighter, angle: number, broad: boolean) {
  const from = copy(f);
  const to = bounded(sim, toward(from, angle, broad ? 360 : 317), 17);
  startActor(sim, f, broad ? SSR_ACTOR.cleaver : SSR_ACTOR.knife, from, to,
    broad ? .95 : .70, broad ? 26 : 17, { bend: broad ? 65 : -25, power: broad ? .82 : .65 });
  paint(sim, f, 'outbound-trail', toward(from, angle, 42), 90, .28, 'back', { angle });
}

const butcher: Kit = {
  tick: expirePose,
  hazardTick: actorTick,
  strikeBonus(_sim, f) {
    if (!f.kit.ssrCatch) return 1;
    f.kit.ssrCatch = 0;
    return 1.26;
  },
  active: {
    castTime: .57,
    canCast: (sim, f, b) => near(sim, f, b, 385),
    cast(sim, f, b) {
      if (!b) return;
      const angle = heading(f, b);
      release(sim, f, .11, () => { pose(sim, f, 1, .15); blade(sim, f, angle, true); });
      release(sim, f, .29, () => { pose(sim, f, 4, .18); blade(sim, f, angle, false); });
    },
  },
  special: {
    castTime: .71,
    canCast: (sim, _f, b) => !!b && !sim.untargetable(b),
    cast(sim, f, b) {
      if (!b) return;
      const start = copy(f), angle = heading(start, b);
      const to = bounded(sim, toward(start, angle, Math.max(378, distance(start, b))), 15);
      lane(sim, f, start, to, 43, .38);
      release(sim, f, .38, () => {
        const target = b;
        pose(sim, f, 1, .22);
        if (target && sim.skillHit(f, target, .38, cleanHit) && sim.alive(target) && sim.alive(f)) {
          f.kit.ssrTriple = f.kit.ssrBlock ? 1 : 0;
          f.kit.ssrBlock = 0;
          sim.beginCinematic(f, target, 56);
          paint(sim, f, 'outbound-trail', target, 131, .24, 'back', { angle });
        } else {
          pose(sim, f, 6, .3);
          paint(sim, f, 'return-trail', toward(f, angle, 78), 119, .3, 'back', { angle: angle + Math.PI });
          startActor(sim, f, SSR_ACTOR.cleaver, start, to, .37, 15, { cinema: 1 });
        }
      });
    },
  },
  cinematicTick(sim, f, seq) {
    const b = sim.fighters[seq.b];
    const angle = heading(f, b);
    if (seq.frame === 7) {
      pose(sim, f, 2, 1);
      paint(sim, f, 'cleaver', b, 111, .22, 'back', { angle: angle + Math.PI, target: b });
      paint(sim, f, 'return-trail', b, 133, .26, 'back', { angle: angle + Math.PI });
    } else if (seq.frame === 16) {
      pose(sim, f, 3, 1);
      paint(sim, f, 'boning-knife', f, 76, .22, 'front', { angle });
    } else if (seq.frame === 25) {
      pose(sim, f, 4, 1);
      paint(sim, f, 'cleaver', b, 114, .29, 'front', { angle, target: b });
      paint(sim, f, 'boning-knife', b, 97, .25, 'back', { angle: angle + Math.PI, target: b });
      if (b.hp > sim.atkOf(f) * .65) sim.skillHit(f, b, .42, { canCrit: false, knock: 0 });
    } else if (seq.frame === 40) {
      relocate(sim, f, toward(b, heading(b, f), f.def.radius + b.def.radius + 8));
      f.face = heading(f, b);
      pose(sim, f, 5, 1);
      paint(sim, f, 'chopping-block', b, 135, .38, 'back');
      paint(sim, f, 'steel-impact', b, 156, .28);
      sim.skillHit(f, b, 2.25, { sure: true, canCrit: false, knock: f.kit.ssrTriple ? 0 : 260, statuses: [{ kind: 'bleed', duration: 2.5 }] });
    } else if ((seq.frame === 45 || seq.frame === 50) && f.kit.ssrTriple) {
      // Butcher's Block: the block cuts three times
      pose(sim, f, seq.frame === 45 ? 4 : 5, 1);
      paint(sim, f, 'steel-impact', b, 140, .22);
      sim.skillHit(f, b, .5, { sure: true, canCrit: false, knock: seq.frame === 50 ? 260 : 0 });
    } else if (seq.frame === seq.length) {
      f.kit.ssrTriple = 0;
      f.kit.ssrPose = 0;
      if (sim.alive(f)) sim.setState(f, 'recover', .2);
    }
  },
};

function animal(sim: Sim, f: Fighter, kind: Actor, angle: number, offset = 0, primary?: Fighter, scale = 1) {
  const start = bounded(sim, toward(f, angle + Math.PI / 2, offset), 26);
  const rhino = kind === SSR_ACTOR.rhino;
  if (primary && sim.alive(primary)) angle = heading(start, primary);
  const reach = Math.max(rhino ? 450 : 395, primary ? distance(start, primary) : 0);
  const to = bounded(sim, toward(start, angle, reach), 15);
  const r = rhino ? 50 : 21;
  const delay = rhino ? .27 : .45;
  lane(sim, f, start, to, r, delay);
  paint(sim, f, rhino ? 'charge-lane' : 'feather-wake', start, 65, delay, 'ground',
    { angle: heading(start, to), width: distance(start, to) });
  sim.afterCast(f, delay, () => startActor(sim, f, kind, start, to, rhino ? .63 : .59, r, { power: (rhino ? 1.57 : 1.18) * scale, ...(primary ? { primary: primary.idx } : {}) }));
}

function gorillaSlam(sim: Sim, f: Fighter, target: Fighter, scale = 1) {
  const at = bounded(sim, target, 18);
  const angle = heading(f, at);
  const start = bounded(sim, toward(f, angle, -38), 18);
  const impact = startActor(sim, f, SSR_ACTOR.gorilla, start, at, .98, GORILLA_SLAM_RADIUS, { power: 1.62 * scale });
  sim.warnArea(f, at.x, at.y, impact.r, GORILLA_SLAM_TIME);
}

const zookeeper: Kit = {
  tick: expirePose,
  hazardTick(sim, h) {
    if (h.data.actor !== SSR_ACTOR.gorilla) { actorTick(sim, h); return; }
    const owner = sim.fighters[h.owner];
    if (!sim.alive(owner)) { h.dead = true; return; }
    const { fromX, fromY, toX, toY, heading: direction } = h.data;
    const p = Math.min(1, h.age / GORILLA_SLAM_TIME);
    const at = { x: toX, y: toY };
    const feet = bounded(sim, toward(at, direction, -35), 18);
    const exit = Math.max(0, (h.age - .73) / (h.life - .73));
    const spot = bounded(sim, toward(feet, direction, exit * 100), 18);
    h.x = fromX + (spot.x - fromX) * p;
    h.y = fromY + (spot.y - fromY) * p;
    if (p < 1 || h.data.slammed) return;
    h.data.slammed = 1;
    paint(sim, owner, 'stampede-dust', at, h.r * 1.8, .29, 'ground', { angle: direction });
    paint(sim, owner, 'crook-impact', at, 112, .19);
    for (const b of sim.enemiesOf(owner)) {
      if (distance(b, at) <= h.r + b.def.radius)
        sim.skillHit(owner, b, h.data.power, { ...cleanHit, knock: 230, stun: .32 });
    }
  },
  active: {
    castTime: .56,
    canCast: (sim, f, b) => near(sim, f, b, 410),
    cast(sim, f, b) {
      if (!b) return;
      pose(sim, f, 1, .18);
      release(sim, f, .16, () => {
        // he calls the gorilla up close and the rhino at range; the Feeding Schedule announces whose turn it is
        const gorilla = sim.dist(f, b) <= GORILLA_CALL_RANGE;
        const stampede = gorilla === !!f.kit.ssrFeeding;
        f.kit.ssrFeeding = f.kit.ssrFeeding ? 0 : 1;
        pose(sim, f, gorilla ? 5 : 3, .28);
        if (gorilla) gorillaSlam(sim, f, b);
        else animal(sim, f, SSR_ACTOR.rhino, heading(f, b));
        if (!stampede) return;
        // Stampede: the called animal matches the announced one, so it charges twice
        sim.note(f, 'STAMPEDE!', f.def.accent);
        const angle = heading(f, b);
        sim.afterCast(f, gorilla ? .55 : .35, () => {
          if (!sim.alive(b) || sim.untargetable(b) || sim.battlefield(b) !== sim.battlefield(f)) return;
          if (gorilla) gorillaSlam(sim, f, b, STAMPEDE_SCALE);
          else animal(sim, f, SSR_ACTOR.rhino, angle, 0, undefined, STAMPEDE_SCALE);
        });
      });
    },
  },
  special: {
    castTime: .69,
    canCast: (_sim, _f, b) => !!b,
    cast(sim, f, b) {
      f.kit.ssrHeading = b ? heading(f, b) : f.face;
      pose(sim, f, 1, .23);
      release(sim, f, .27, () => {
        const at = toward(f, f.kit.ssrHeading, -58);
        pose(sim, f, 2, 1);
        sim.beginCinematic(f, b ?? f, 44);
        paint(sim, f, 'gate-closed', at, 229, .31, 'back');
      });
    },
  },
  cinematicTick(sim, f, seq) {
    const angle = f.kit.ssrHeading;
    if (seq.frame === 12) {
      paint(sim, f, 'gate-open', toward(f, angle, -58), 235, .7, 'back');
      paint(sim, f, 'stampede-dust', toward(f, angle, -43), 123, .52, 'ground', { angle });
      paint(sim, f, 'rhino-ready', toward(f, angle, 55), 109, .42, 'front', { angle });
      pose(sim, f, 3, 1);
    }
    if (seq.frame === 27) {
      pose(sim, f, 4, 1);
      paint(sim, f, 'macaw-launch', toward(f, angle, 69), 82, .33, 'front', { angle });
    }
    if (seq.frame === 36) {
      pose(sim, f, 5, 1);
      paint(sim, f, 'gorilla-ready', toward(f, angle, 51), 177, .20, 'back', { angle });
    }
    if (seq.frame === seq.length) {
      animal(sim, f, SSR_ACTOR.rhino, angle, 0, sim.fighters[seq.b]);
      animal(sim, f, SSR_ACTOR.macaw, angle, 86);
      sim.afterCast(f, .46, () => {
        const target = sim.alive(sim.fighters[seq.b]) ? sim.fighters[seq.b] : sim.foeOf(f);
        if (!target || sim.battlefield(target) !== sim.battlefield(f)) return;
        pose(sim, f, 5, .23);
        gorillaSlam(sim, f, target);
      });
      pose(sim, f, 6, .23);
      sim.setState(f, 'recover', .29);
    }
  },
};

function linkWarning(sim: Sim, f: Fighter, b: Fighter, seconds: number, width: number) {
  const from = copy(f), to = bounded(sim, toward(from, heading(f, b), Math.max(365, distance(f, b))), 15);
  lane(sim, f, from, to, width, seconds);
  paint(sim, f, 'suggestion', b, 78, seconds, 'front', { target: b });
  return { from, to };
}

function tether(sim: Sim, f: Fighter, b: Fighter, duration: number) {
  const middle = { x: (f.x + b.x) / 2, y: (f.y + b.y) / 2 };
  paint(sim, f, 'tether', middle, 42, duration, 'front', { angle: heading(f, b), width: distance(f, b), target: b });
  paint(sim, f, 'override-overlay', b, 123, duration, 'front', { target: b });
}

const mentalist: Kit = {
  tick: expirePose,
  onLanded(sim, f, b, blocked) {
    if (blocked) return;
    f.kit.ssrMarked = b.idx;
    f.kit.ssrMarkedUntil = sim.t + 5;
    paint(sim, f, 'suggestion', b, 37, 5, 'front', { target: b });
  },
  active: {
    castTime: .55,
    canCast: (sim, f, b) => near(sim, f, b, 350) && f.kit.ssrMarked === b!.idx && f.kit.ssrMarkedUntil > sim.t,
    cast(sim, f, b) {
      if (!b || f.kit.ssrMarked !== b.idx || f.kit.ssrMarkedUntil <= sim.t) return;
      const { from, to } = linkWarning(sim, f, b, .3, 36);
      pose(sim, f, 1, .23);
      release(sim, f, .3, () => {
        if (!sim.enemiesOf(f).includes(b) || segmentDistance(b, from, to) > 36 + b.def.radius ||
          !sim.skillHit(f, b, 1.2, cleanHit)) { pose(sim, f, 6, .19); f.kit.ssrStrings = 0; return; }
        f.kit.ssrMarkedUntil = 0;
        pose(sim, f, 3, .18);
        if (sim.alive(b) && sim.alive(f) && !sim.armored(b) && !sim.has(b, 'root')) {
          // Puppet Strings: the second step on command in a row links the rival longer and turns its swing on an ally
          f.kit.ssrStrings = f.kit.ssrStringsOn === b.idx ? (f.kit.ssrStrings ?? 0) + 1 : 1;
          f.kit.ssrStringsOn = b.idx;
          const strings = f.kit.ssrStrings >= 2;
          tether(sim, f, b, strings ? .5 : .22);
          const angle = heading(b, f) + Math.PI / 2;
          b.vx = dcos(angle) * 350;
          b.vy = dsin(angle) * 350;
          sim.setState(b, 'stagger', strings ? .5 : .19);
          if (strings) {
            f.kit.ssrStrings = 0;
            sim.note(b, 'PUPPET STRINGS', f.def.accent);
            const ally = sim.alliesOf(b).filter(o => o !== b && !sim.untargetable(o)).sort((p, q) => distance(p, b) - distance(q, b))[0];
            if (ally) sim.afterCast(f, .22, () => {
              if (!sim.alive(b) || !sim.alive(ally)) return;
              b.face = heading(b, ally);
              sim.forcedSwing(b, ally);
            });
          }
        } else {
          tether(sim, f, b, .22);
          f.kit.ssrStrings = 0;
        }
      });
    },
  },
  special: {
    castTime: .72,
    canCast: (sim, _f, b) => !!b && !sim.untargetable(b),
    cast(sim, f, b) {
      if (!b) return;
      const { from, to } = linkWarning(sim, f, b, .40, 41);
      pose(sim, f, 1, .23);
      release(sim, f, .40, () => {
        const target = b;
        if (!target || !sim.skillHit(f, target, .35, cleanHit) || !sim.alive(target) || !sim.alive(f)) {
          pose(sim, f, 6, .2);
          paint(sim, f, 'snap-burst', toward(f, heading(from, to), 67), 97, .28);
          return;
        }
        pose(sim, f, 2, 1);
        const ally = sim.alliesOf(target).filter(o => o !== target && !sim.untargetable(o)).sort((a, b) => distance(a, target) - distance(b, target))[0];
        f.kit.ssrForcedAim = ally?.idx ?? -1;
        const angle = ally ? heading(target, ally) : heading(f, target) + Math.PI / 2;
        f.kit.ssrHeading = angle;
        sim.beginCinematic(f, target, 49);
        tether(sim, f, target, .63);
        paint(sim, f, 'projection-rings', target, 151, .63, 'back', { target });
      });
    },
  },
  cinematicTick(sim, f, seq) {
    const b = sim.fighters[seq.b];
    const ally = sim.fighters[f.kit.ssrForcedAim];
    if (seq.frame === 9) {
      pose(sim, f, 3, 1);
      if (!sim.has(b, 'root')) { b.face = f.kit.ssrHeading; sim.setState(b, 'move'); }
    }
    if (seq.frame >= 9 && seq.frame < 22 && !sim.has(b, 'root')) {
      relocate(sim, b, toward(b, f.kit.ssrHeading, 4));
    }
    if (seq.frame === 23) {
      pose(sim, f, 4, 1);
      sim.forcedSwing(b, ally && sim.alive(ally) ? ally : undefined);
    }
    if (seq.frame === 34) {
      pose(sim, f, 5, 1);
      paint(sim, f, 'snap-burst', b, 177, .28, 'front', { target: b });
      sim.skillHit(f, b, ally ? 1.5 : 2.45, { sure: true, canCrit: false, knock: 125, statuses: [{ kind: 'glitch', duration: 1.5 }] });
    }
    if (seq.frame === seq.length) {
      f.kit.ssrPose = 0;
      if (sim.alive(f)) sim.setState(f, 'recover', .2);
    }
  },
};

export const SSR_KITS: Record<string, Kit> = {
  'deep-sea-diver': diver, beekeeper, butcher, zookeeper, mentalist,
};
