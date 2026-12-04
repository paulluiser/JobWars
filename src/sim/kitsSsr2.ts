import { datan2, dcos, dhypot, dsin, segmentDistance } from './dmath';
import type { Kit } from './kits';
import { triggerPassive } from './passive';
import type { Sim } from './sim';
import { cancelCue, expireHazard, targetLost } from './srShared';
import type { Fighter, Hazard } from './types';

/**
 * The second SSR wave (docs/SKILL_REVAMP.md "New SSR heroes"): Sigrún, Aram, Nadeesha, Wei, Maybelle, Femke, Remy,
 * Arjun, Rupert and Akosua. SSR floor: a passive with readable states, a phased active with a cancel state, a combo
 * between skills and a non-paused 4-beat special that plays its cancel state when its target is lost.
 * Kit state keys start with `s2`.
 */

type Point = { x: number; y: number };
const gap = (a: Point, b: Point) => dhypot(a.x - b.x, a.y - b.y);
const heading = (a: Point, b: Point) => datan2(b.y - a.y, b.x - a.x);
const toward = (p: Point, angle: number, d: number) => ({ x: p.x + dcos(angle) * d, y: p.y + dsin(angle) * d });
const spot = ({ x, y }: Point) => ({ x, y });
const inArea = (at: Point, rival: Fighter, r: number) => gap(at, rival) <= r + rival.def.radius * .5;
const inLane = (from: Point, to: Point, rival: Fighter, width: number) => segmentDistance(rival, from, to) <= width + rival.def.radius * .5;
function inCone(from: Point, angle: number, rival: Fighter, reach: number, half: number) {
  if (gap(from, rival) > reach + rival.def.radius) return false;
  let d = heading(from, rival) - angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d) <= half;
}

function reachable(sim: Sim, f: Fighter, foe: Fighter | undefined, reach: number) {
  return !!foe && !sim.untargetable(foe) && sim.dist(f, foe) <= reach + foe.def.radius;
}

function clampTo(sim: Sim, p: Point, margin: number) {
  return { x: Math.max(margin, Math.min(sim.arenaSize - margin, p.x)), y: Math.max(margin, Math.min(sim.arenaSize - margin, p.y)) };
}

/** Teleport or dash a fighter, unless a solid kit object is in the way. */
function moveTo(sim: Sim, f: Fighter, p: Point) {
  const q = clampTo(sim, p, f.def.radius);
  if (sim.hazards.some(h => !h.dead && h.solid && gap(q, h) < h.r + f.def.radius)) return false;
  f.x = q.x;
  f.y = q.y;
  return true;
}

function cue(sim: Sim, f: Fighter, prop: string, at: Point, dur = .3, angle = 0) {
  sim.fx('burst', f.idx, f.idx, at.x, at.y, angle, dur, f.def.accent, prop);
}

function lane(sim: Sim, f: Fighter, from: Point, to: Point, width: number, duration: number, impact = false) {
  sim.emit({ type: 'skillLane', a: f.idx, from: spot(from), to: spot(to), width, duration, impact });
}

function object(sim: Sim, f: Fighter, kind: Hazard['kind'], at: Point, r: number, life: number, data: Record<string, number> = {}) {
  return sim.spawnHazard({ kind, owner: f.idx, ...clampTo(sim, at, 16), vx: 0, vy: 0, r, life, data });
}

/**
 * A non-paused special: beat 1 plays at the cast and these later beats run on the cast's timeline. Each one checks
 * the target first; when it is lost, the remaining beats stop and the cancel state plays once.
 */
function sequence(sim: Sim, f: Fighter, target: Fighter, beats: [at: number, beat: () => void][], cancel: () => void) {
  let over = false;
  for (const [at, beat] of beats) {
    const run = () => {
      if (over || !sim.alive(f)) return;
      if (targetLost(sim, f, target)) {
        over = true;
        cancel();
        return;
      }
      beat();
    };
    if (at <= 0) run();
    else sim.afterCast(f, at, run);
  }
}

/** Half the active's recovery comes back when its cancel state plays. */
function refund(f: Fighter) {
  f.activeCd *= .5;
}

const nearest = (sim: Sim, f: Fighter, at: Point = f) =>
  sim.enemiesOf(f).filter(r => !sim.untargetable(r)).sort((a, b) => gap(at, a) - gap(at, b) || a.idx - b.idx)[0];

// ================================================================= Sigrún · Hunter
const TRACKS = 3;
const TRACK_FADE = 3.5;
const PREY_FADE = 6;
const MACHETE_SECONDS = 4;

function track(sim: Sim, f: Fighter, rival: Fighter) {
  if (!sim.alive(rival)) return;
  if (f.kit.s2TrackOn !== rival.idx + 1) {
    f.kit.s2Tracks = 0;
    f.kit.s2Prey = 0;
  }
  f.kit.s2TrackOn = rival.idx + 1;
  f.kit.s2TrackAt = sim.t;
  if (f.kit.s2Prey) return;
  f.kit.s2Tracks = Math.min(TRACKS, (f.kit.s2Tracks ?? 0) + 1);
  if (f.kit.s2Tracks >= TRACKS) {
    f.kit.s2Prey = 1;
    sim.note(rival, 'PREY', f.def.accent);
    cue(sim, f, 'ssr2-prey-mark', rival, .4);
  }
}
const isPrey = (f: Fighter, rival: Fighter) => !!f.kit.s2Prey && f.kit.s2TrackOn === rival.idx + 1;
/** Prey makes this bolt or cut a guaranteed crit and is spent. */
function takePrey(f: Fighter, rival: Fighter) {
  if (!isPrey(f, rival)) return false;
  f.kit.s2Prey = 0;
  f.kit.s2Tracks = 0;
  return true;
}
const machete = (sim: Sim, f: Fighter) => (f.kit.s2MacheteUntil ?? 0) > sim.t;
const huntHidden = (sim: Sim, f: Fighter) => (f.kit.s2HiddenUntil ?? 0) > sim.t;

function hunterBolt(sim: Sim, f: Fighter, foe: Fighter, power: number, root = 0) {
  lane(sim, f, f, foe, 16, .12, true);
  cue(sim, f, 'ssr2-crossbow-bolt', foe, .2, heading(f, foe));
  const crit = takePrey(f, foe);
  const hit = sim.skillHit(f, foe, power, { knock: 40, crit, canCrit: false, statuses: root ? [{ kind: 'root', duration: root }] : [] });
  if (hit) track(sim, f, foe);
  return hit;
}

const hunter: Kit = {
  tick(sim, f) {
    const since = sim.t - (f.kit.s2TrackAt ?? -99);
    if (f.kit.s2Prey ? since > PREY_FADE : since > TRACK_FADE) f.kit.s2Tracks = f.kit.s2Prey = 0;
  },
  hidden: huntHidden,
  noSwing: huntHidden,
  beforeMove(sim, f) {
    if (huntHidden(sim, f)) f.vx = f.vy = 0;
  },
  forceCrit(sim, f) {
    const foe = sim.foeOf(f);
    return !!foe && takePrey(f, foe);
  },
  rangeMul: (sim, f) => machete(sim, f) ? .6 : 1,
  strikeBonus: (sim, f) => machete(sim, f) ? 1.2 : 1,
  onLanded(sim, f, rival, blocked) {
    if (!blocked) track(sim, f, rival);
  },
  active: {
    castTime: .45,
    canCast: (sim, f, foe) => reachable(sim, f, foe, 380),
    cast(sim, f, foe) {
      if (!foe) return;
      const lost = () => {
        refund(f);
        cancelCue(sim, f, 'LOST THE TRAIL');
      };
      if (!machete(sim, f)) {
        // draw the machete: a lunge lane, then the cleaving slash
        f.kit.s2MacheteUntil = sim.t + MACHETE_SECONDS;
        lane(sim, f, f, foe, 30, .15);
        sim.afterCast(f, .15, () => {
          if (targetLost(sim, f, foe)) return lost();
          const stop = toward(foe, heading(foe, f), f.def.radius + foe.def.radius + 6);
          moveTo(sim, f, toward(f, heading(f, stop), Math.min(170, gap(f, stop))));
          f.face = heading(f, foe);
          cue(sim, f, 'ssr2-machete-arc', f, .3, f.face);
          for (const rival of sim.enemiesOf(f)) {
            if (!inCone(f, f.face, rival, 150, .7)) continue;
            const crit = takePrey(f, rival);
            if (sim.skillHit(f, rival, 1.15, { knock: 160, crit, canCrit: false })) track(sim, f, rival);
          }
        });
      } else {
        // draw the crossbow: vault back, then the pinning bolt
        f.kit.s2MacheteUntil = 0;
        sim.afterCast(f, .12, () => {
          moveTo(sim, f, toward(f, heading(foe, f), 130));
          cue(sim, f, 'ssr2-vault', f, .25);
        });
        sim.afterCast(f, .3, () => {
          if (targetLost(sim, f, foe)) return lost();
          if (hunterBolt(sim, f, foe, 1, .6)) {
            f.kit.s2PinOn = foe.idx + 1;
            f.kit.s2PinAt = sim.t;
          }
        });
      }
    },
  },
  special: {
    castTime: .5,
    cast(sim, f, foe) {
      if (!foe) return;
      // beat 1: the horn sounds and she melts into cover; the snare is marked under the rival
      f.kit.s2HiddenUntil = sim.t + 1.6;
      cue(sim, f, 'ssr2-horn-rings', f, .45);
      const at = spot(foe);
      sim.warnArea(f, at.x, at.y, 70, .45);
      object(sim, f, 'ssr2-snare', at, 70, .9);
      const reveal = () => { f.kit.s2HiddenUntil = 0; };
      sequence(sim, f, foe, [
        [.45, () => {
          // beat 2: the snare springs; a rival pinned by a bolt in the last 2.5 s is held twice as long (Quarry)
          const pinned = f.kit.s2PinOn === foe.idx + 1 && sim.t - (f.kit.s2PinAt ?? -99) <= 2.5;
          for (const rival of sim.enemiesOf(f)) {
            if (!inArea(at, rival, 70)) continue;
            const hold = rival === foe && pinned ? .9 : .45;
            if (sim.skillHit(f, rival, .35, { knock: 0, canCrit: false, statuses: [{ kind: 'root', duration: hold }] }) && hold > .5) sim.note(f, 'QUARRY', f.def.accent);
          }
        }],
        // beat 3: three crossbow bolts from cover
        [.8, () => { hunterBolt(sim, f, foe, .42); }],
        [1.05, () => { hunterBolt(sim, f, foe, .42); }],
        [1.3, () => { hunterBolt(sim, f, foe, .42); }],
        [1.6, () => {
          // beat 4: she breaks cover and dashes in for the machete finisher (a crit on Prey)
          reveal();
          moveTo(sim, f, toward(foe, heading(foe, f), f.def.radius + foe.def.radius + 6));
          f.face = heading(f, foe);
          cue(sim, f, 'ssr2-machete-arc', f, .35, f.face);
          const crit = takePrey(f, foe);
          sim.skillHit(f, foe, 1.25, { knock: 260, crit, canCrit: false });
        }],
      ], () => {
        reveal();
        const other = nearest(sim, f);
        if (other) hunterBolt(sim, f, other, .5);
        cancelCue(sim, f, 'THE TRAIL GOES COLD');
      });
    },
  },
};

// ================================================================= Aram · Sculptor
const STONE_MAX = 3;
const STONE_STEP = .8;
const STATUE_SECONDS = 2;
const statue = (sim: Sim, f: Fighter) => (f.kit.s2StatueUntil ?? 0) > sim.t;

function anchor(sim: Sim, f: Fighter) {
  f.kit.s2AnchorX = f.x;
  f.kit.s2AnchorY = f.y;
  f.kit.s2AnchorAt = sim.t;
}

function endStatue(sim: Sim, f: Fighter, stone: number) {
  f.kit.s2StatueUntil = 0;
  f.statuses = f.statuses.filter(s => !((s.kind === 'invuln' || s.kind === 'superArmor') && s.sourceIdx === f.idx));
  f.kit.s2Stone = stone;
  anchor(sim, f);
}

const sculptor: Kit = {
  init: (sim, f) => anchor(sim, f),
  tick(sim, f) {
    if (statue(sim, f)) return;
    if (f.kit.s2StatueUntil) endStatue(sim, f, STONE_MAX);
    if (gap(f, { x: f.kit.s2AnchorX, y: f.kit.s2AnchorY }) > 36) {
      // moving cracks the stone off
      if (f.kit.s2Stone) cue(sim, f, 'ssr2-stone-crack', f, .25);
      f.kit.s2Stone = 0;
      anchor(sim, f);
    } else if ((f.kit.s2Stone ?? 0) < STONE_MAX && sim.t - f.kit.s2AnchorAt >= STONE_STEP * ((f.kit.s2Stone ?? 0) + 1)) {
      f.kit.s2Stone = (f.kit.s2Stone ?? 0) + 1;
      cue(sim, f, 'ssr2-stone-pip', f, .2);
    }
  },
  defMul: (_sim, f) => 1 + .12 * (f.kit.s2Stone ?? 0),
  knockMul: (sim, f) => statue(sim, f) ? 0 : 1,
  noSwing: statue,
  beforeMove(sim, f) {
    if (statue(sim, f)) f.vx = f.vy = 0;
  },
  active: {
    castTime: .4,
    canCast: (sim, f) => sim.enemiesOf(f).some(r => !sim.untargetable(r) && sim.dist(f, r) <= 230),
    cast(sim, f, foe) {
      f.kit.s2StatueUntil = sim.t + STATUE_SECONDS;
      sim.applyStatus(f, { kind: 'invuln', duration: STATUE_SECONDS }, f.idx);
      sim.applyStatus(f, { kind: 'superArmor', duration: STATUE_SECONDS }, f.idx);
      cue(sim, f, 'ssr2-statue-form', f, .4);
      object(sim, f, 'ssr2-rubble', f, 60, STATUE_SECONDS + .1);
      const rings: [at: number, inner: number, outer: number][] = [[.5, 0, 95], [1.1, 85, 165], [1.7, 155, 235]];
      let broken = false;
      for (const [i, [at, inner, outer]] of rings.entries()) {
        sim.afterCast(f, at - .4, () => {
          if (broken || !statue(sim, f)) return;
          // cancel state: his target is gone and nobody is near, so he cracks free early with one stone pip
          if (i > 0 && foe && targetLost(sim, f, foe) && !sim.enemiesOf(f).some(r => sim.dist(f, r) <= 260)) {
            broken = true;
            endStatue(sim, f, 1);
            cancelCue(sim, f, 'CRACKS FREE');
            return;
          }
          sim.warnArea(f, f.x, f.y, outer, .4);
        });
        sim.afterCast(f, at, () => {
          if (broken || !statue(sim, f)) return;
          cue(sim, f, 'ssr2-crumble-ring', f, .35);
          for (const rival of sim.enemiesOf(f)) {
            const d = sim.dist(f, rival);
            if (d < inner - rival.def.radius * .5 || d > outer + rival.def.radius * .5) continue;
            sim.skillHit(f, rival, .5, { knock: 0, canCrit: false, statuses: [{ kind: 'slow', duration: 1.2, value: .3 }] });
          }
        });
      }
    },
  },
  special: {
    castTime: .55,
    cast(sim, f, foe) {
      if (!foe) return;
      // Masterpiece is arena-wide: blocks rise around every valid rival, wherever it stands (the primary target first).
      // Each rival is sculpted once: one chisel hit, one bust, one shatter. A lost rival's blocks crumble; when every
      // rival is lost the cancel state plays once and Patina is kept.
      const rivals = [foe, ...sim.enemiesOf(f).filter(r => r !== foe)].filter(r => !targetLost(sim, f, r));
      const marks = rivals.map(rival => {
        const at = spot(rival);
        // beat 1: marble blocks rise around the rival
        const blocks = object(sim, f, 'ssr2-blocks', at, 80, 1.6);
        sim.warnArea(f, at.x, at.y, 80, .5);
        return { rival, at, blocks, lost: false };
      });
      let over = false;
      const beat = (at: number, run: (live: typeof marks) => void) => sim.afterCast(f, at, () => {
        if (over) return;
        for (const m of marks) if (!m.lost && targetLost(sim, f, m.rival)) {
          m.lost = true;
          expireHazard(sim, m.blocks);
        }
        const live = marks.filter(m => !m.lost);
        if (!live.length) {
          over = true;
          f.kit.s2Bust = 0;
          cancelCue(sim, f, 'UNFINISHED');
          return;
        }
        run(live);
      });
      beat(.5, live => {
        // beat 2: the chisel strikes; the blocks crumble inward and pull rivals to their centre (one hit per rival)
        for (const m of live) cue(sim, f, 'ssr2-chisel-spark', m.at, .3);
        for (const rival of sim.enemiesOf(f)) {
          const m = live.find(k => inArea(k.at, rival, 80));
          if (!m) continue;
          sim.skillHit(f, rival, .7, { knock: 0, canCrit: false });
          if (!sim.armored(rival) && !sim.has(rival, 'root')) moveTo(sim, rival, toward(rival, heading(rival, m.at), Math.min(40, gap(rival, m.at))));
        }
      });
      beat(.85, live => {
        // beat 3: each rival still near its blocks is left as a marble bust
        for (const m of live) {
          if (!inArea(m.at, m.rival, 110)) continue;
          if (m.rival === foe) f.kit.s2Bust = foe.idx + 1;
          cue(sim, f, 'ssr2-marble-bust', m.rival, .5);
          sim.applyStun(m.rival, 1, f.idx);
        }
      });
      beat(1.35, live => {
        // beat 4: every bust shatters; each stone pip of Patina adds 15% to every shatter and is spent once
        const stone = f.kit.s2Stone ?? 0;
        f.kit.s2Stone = 0;
        anchor(sim, f);
        f.kit.s2Bust = 0;
        const shattered = new Set(live.map(m => m.rival));
        for (const m of live) {
          cue(sim, f, 'ssr2-marble-shards', m.rival, .4);
          sim.skillHit(f, m.rival, 1 + .15 * stone, { knock: 300, canCrit: false });
        }
        // shards hit other rivals near a bust, once each
        for (const rival of sim.enemiesOf(f)) {
          if (shattered.has(rival) || !live.some(m => inArea(m.rival, rival, 90))) continue;
          sim.skillHit(f, rival, .4, { knock: 160, canCrit: false });
        }
      });
    },
  },
};

// ================================================================= Nadeesha · Inventor
const PARTS = 4;
export const GADGETS = ['glove', 'net', 'boots', 'coil'] as const;

function fireGadget(sim: Sim, f: Fighter, foe: Fighter, gadget: number, scale: number, warn: number) {
  const angle = heading(f, foe);
  switch (gadget) {
    case 0: { // spring boxing glove down a lane
      const to = toward(f, angle, Math.min(300, sim.dist(f, foe) + 40));
      lane(sim, f, f, to, 40, warn);
      const from = spot(f);
      sim.afterCast(f, warn, () => {
        cue(sim, f, 'ssr2-boxing-glove', to, .25, angle);
        for (const rival of sim.enemiesOf(f)) if (inLane(from, to, rival, 40)) sim.skillHit(f, rival, .95 * scale, { knock: 480 * scale, canCrit: false });
      });
      break;
    }
    case 1: { // net launcher on a marked spot
      const at = spot(foe);
      sim.warnArea(f, at.x, at.y, 60, warn);
      sim.afterCast(f, warn, () => {
        cue(sim, f, 'ssr2-net', at, .4);
        for (const rival of sim.enemiesOf(f)) {
          if (inArea(at, rival, 60)) sim.skillHit(f, rival, .45 * scale, { knock: 0, canCrit: false, statuses: [{ kind: 'root', duration: Math.min(1.2, .8 * scale) }] });
        }
      });
      break;
    }
    case 2: { // rocket boots: a dash along a lane through the rival
      const to = toward(foe, angle, f.def.radius + foe.def.radius + 4);
      lane(sim, f, f, to, 34, warn);
      sim.afterCast(f, warn, () => {
        const from = spot(f);
        moveTo(sim, f, to);
        f.face = angle;
        cue(sim, f, 'ssr2-rocket-boots', from, .3, angle);
        for (const rival of sim.enemiesOf(f)) if (inLane(from, f, rival, 40)) sim.skillHit(f, rival, .85 * scale, { knock: 220, canCrit: false });
      });
      break;
    }
    default: { // tesla coil: a zap zone on the rival's spot
      const at = spot(foe);
      sim.warnArea(f, at.x, at.y, 85, warn);
      sim.afterCast(f, warn, () => {
        object(sim, f, 'ssr2-gadget', at, 85, 3, { gadget: 3, scale, next: 0 });
      });
    }
  }
}

const inventor: Kit = {
  onLanded(sim, f, _rival, blocked) {
    if (blocked || f.kit.s2Ready) return;
    f.kit.s2Parts = Math.min(PARTS, (f.kit.s2Parts ?? 0) + 1);
    if (f.kit.s2Parts >= PARTS) {
      f.kit.s2Ready = 1;
      sim.note(f, 'BLUEPRINT READY', f.def.accent);
    }
  },
  hazardTick(sim, h) {
    if (h.kind !== 'ssr2-gadget' || h.data.gadget !== 3) return;
    const f = sim.fighters[h.owner];
    if (h.age + 1e-9 < h.data.next) return;
    h.data.next += .5;
    for (const rival of sim.enemiesOf(f)) {
      if (inArea(h, rival, h.r)) sim.skillHit(f, rival, .2 * h.data.scale, { knock: 0, canCrit: false, statuses: [{ kind: 'slow', duration: 1, value: .25 }] });
    }
  },
  active: {
    castTime: .4,
    canCast: (sim, f, foe) => reachable(sim, f, foe, 340),
    cast(sim, f, foe) {
      if (!foe) return;
      const gadget = (f.kit.s2Gadget ?? 0) % 4;
      cue(sim, f, 'ssr2-blueprint', f, .3);
      sim.afterCast(f, .2, () => {
        // cancel state: the gadget goes back on the bench, unspent
        if (targetLost(sim, f, foe)) {
          refund(f);
          cancelCue(sim, f, 'BACK TO THE DRAWING BOARD');
          return;
        }
        // Prototype: a finished invention (full gear meter) fires at 150%
        const scale = f.kit.s2Ready ? 1.5 : 1;
        if (f.kit.s2Ready) f.kit.s2Ready = f.kit.s2Parts = 0;
        f.kit.s2Gadget = gadget + 1;
        fireGadget(sim, f, foe, gadget, scale, .25);
      });
    },
  },
  special: {
    castTime: .55,
    cast(sim, f, foe) {
      if (!foe) return;
      // beat 1: blueprints unfold around her
      cue(sim, f, 'ssr2-blueprints', f, .45);
      let fired = 0;
      const shot = (gadget: number) => () => {
        fired++;
        fireGadget(sim, f, foe, gadget, .8, .2);
      };
      sequence(sim, f, foe, [
        // beat 2: she assembles the contraption
        [.4, () => { object(sim, f, 'ssr2-gadget', toward(f, f.face + Math.PI / 2, 50), 40, 1.55, { gadget: 4 }); }],
        // beat 3: it fires every gadget in turn
        [.75, shot(0)], [1, shot(1)], [1.25, shot(2)], [1.5, shot(3)],
        [1.85, () => {
          // beat 4: it bursts into spare parts that fill the gear meter
          cue(sim, f, 'ssr2-spare-parts', f, .45);
          f.kit.s2Parts = PARTS;
          f.kit.s2Ready = 1;
          sim.note(f, 'SPARE PARTS', f.def.accent);
        }],
      ], () => {
        // cancel state: the unfired gadgets come apart into parts
        f.kit.s2Parts = Math.min(PARTS, (f.kit.s2Parts ?? 0) + 4 - fired);
        if (f.kit.s2Parts >= PARTS) f.kit.s2Ready = 1;
        cancelCue(sim, f, 'BACK TO THE DRAWING BOARD');
      });
    },
  },
};

// ================================================================= Wei · Robotics Engineer
const ENERGY = 5;
const BOLT_DOWN = 8;
const suited = (sim: Sim, f: Fighter) => (f.kit.s2SuitUntil ?? 0) > sim.t;

function bolt(sim: Sim, f: Fighter) {
  return sim.hazards.find(h => h.id === f.kit.s2BoltId && !h.dead);
}

function buildBolt(sim: Sim, f: Fighter) {
  const h = object(sim, f, 'ssr2-bot', toward(f, f.face + Math.PI, 40), 16, 1e6, { breakable: 1, hp: 3, maxHp: 3 });
  f.kit.s2BoltId = h.id;
  f.kit.s2BoltAt = sim.t;
}

function eject(sim: Sim, f: Fighter, burst: boolean) {
  f.kit.s2SuitUntil = 0;
  if (!burst) return;
  cue(sim, f, 'ssr2-eject-burst', f, .35);
  for (const rival of sim.enemiesOf(f)) if (sim.dist(f, rival) <= 100 + rival.def.radius * .5) sim.skillHit(f, rival, .55, { knock: 260, canCrit: false });
}

const roboticsEngineer: Kit = {
  init: buildBolt,
  tick(sim, f) {
    if (f.kit.s2SuitUntil && !suited(sim, f)) eject(sim, f, true);
    const bot = bolt(sim, f);
    if (!bot) {
      // Bolt was broken: it is rebuilt after 8 s
      if (!f.kit.s2BoltDownAt) {
        f.kit.s2BoltDownAt = sim.t;
        sim.note(f, 'BOLT DOWN', f.def.accent);
      } else if (sim.t - f.kit.s2BoltDownAt >= BOLT_DOWN) {
        f.kit.s2BoltDownAt = 0;
        buildBolt(sim, f);
      }
      return;
    }
    if (suited(sim, f) || sim.t - f.kit.s2BoltAt < 2) return;
    // every 2 s Bolt repairs the suit (1% max HP) and charges one energy pip
    f.kit.s2BoltAt = sim.t;
    f.kit.s2Energy = Math.min(ENERGY, (f.kit.s2Energy ?? 0) + 1);
    if (f.hp < f.maxHp) sim.heal(f, f.maxHp * .01);
  },
  hazardTick(sim, h) {
    if (h.kind !== 'ssr2-bot') return;
    const f = sim.fighters[h.owner];
    const home = clampTo(sim, toward(f, f.face + Math.PI * .8, 44), 16);
    h.x += (home.x - h.x) * .2;
    h.y += (home.y - h.y) * .2;
  },
  atkMul: (sim, f) => suited(sim, f) ? 1.2 : 1,
  defMul: (sim, f) => suited(sim, f) ? 1.2 : 1,
  knockMul: (sim, f) => suited(sim, f) ? .5 : 1,
  active: {
    castTime: .45,
    canCast: (sim, f, foe) => reachable(sim, f, foe, 300) && !suited(sim, f),
    cast(sim, f, foe) {
      if (!foe) return;
      // the suit lasts 2 s plus 0.8 s per energy pip (6 s with a full charge)
      const pips = f.kit.s2Energy ?? 0;
      f.kit.s2Energy = 0;
      f.kit.s2SuitUntil = sim.t + 2 + .8 * pips;
      cue(sim, f, 'ssr2-suit-drop', f, .35);
      const to = toward(f, heading(f, foe), Math.min(320, sim.dist(f, foe) + 60));
      lane(sim, f, f, to, 34, .3);
      const from = spot(f);
      sim.afterCast(f, .3, () => {
        if (targetLost(sim, f, foe)) {
          // cancel state: the rocket fist docks unfired and powers the suit for 1 s longer
          f.kit.s2SuitUntil += 1;
          cancelCue(sim, f, 'FIST DOCKED');
          return;
        }
        cue(sim, f, 'ssr2-rocket-fist', to, .3, heading(from, to));
        for (const rival of sim.enemiesOf(f)) if (inLane(from, to, rival, 34)) sim.skillHit(f, rival, 1, { knock: 320, canCrit: false });
      });
    },
  },
  special: {
    castTime: .5,
    cast(sim, f, foe) {
      if (!foe) return;
      // beat 1: the suit overclocks (it drops in if Wei is not wearing it)
      const wasSuited = suited(sim, f);
      f.kit.s2SuitUntil = Math.max(f.kit.s2SuitUntil ?? 0, sim.t + 1.6);
      sim.applyStatus(f, { kind: 'superArmor', duration: 1.5 }, f.idx);
      cue(sim, f, 'ssr2-steam-vents', f, .4);
      const fist = () => {
        lane(sim, f, f, foe, 18, .1, true);
        cue(sim, f, 'ssr2-rocket-fist', foe, .2, heading(f, foe));
        sim.skillHit(f, foe, .35, { knock: 60, canCrit: false });
      };
      sequence(sim, f, foe, [
        // beat 2: a rocket-fist barrage; the last fist marks the missile's lane
        [.4, fist], [.6, fist],
        [.8, () => {
          fist();
          lane(sim, f, f, toward(f, heading(f, foe), sim.dist(f, foe) + 80), 40, .3);
        }],
        [1.1, () => {
          // beat 3: the suit launches itself like a missile while Wei ejects backward
          const angle = heading(f, foe);
          const from = spot(f);
          const to = toward(f, angle, sim.dist(f, foe) + 80);
          cue(sim, f, 'ssr2-suit-missile', to, .35, angle);
          for (const rival of sim.enemiesOf(f)) if (inLane(from, to, rival, 40)) sim.skillHit(f, rival, 1.2 * (wasSuited ? 1.3 : 1), { knock: 380, canCrit: false });
          eject(sim, f, false);
          moveTo(sim, f, toward(f, angle + Math.PI, 90));
        }],
        [1.5, () => {
          // beat 4: Wei lands and the suit reassembles with full energy
          f.kit.s2Energy = ENERGY;
          cue(sim, f, 'ssr2-suit-reassemble', f, .4);
        }],
      ], () => {
        eject(sim, f, false);
        f.kit.s2Energy = Math.min(ENERGY, (f.kit.s2Energy ?? 0) + 2);
        cancelCue(sim, f, 'SUIT RECALLED');
      });
    },
  },
};

// ================================================================= Maybelle · Gunsmith
const CYLINDER = 4;
export const ROUNDS = ['incendiary', 'armour-piercing', 'ricochet'] as const;
const INCENDIARY = 1, ARMOUR_PIERCING = 2, RICOCHET = 3;

/** One hit that carries a custom round's effect (`round` 0 = a plain bullet). */
function roundHit(sim: Sim, f: Fighter, rival: Fighter, power: number, knock: number, round: number, pierce = 0) {
  const hit = sim.skillHit(f, rival, power, { knock, canCrit: false, pierce: round === ARMOUR_PIERCING ? Math.max(pierce, .5) : pierce });
  if (!hit || !sim.alive(f)) return hit;
  if (round === INCENDIARY) sim.applyStatus(rival, { kind: 'burn', duration: 2.5 }, f.idx);
  if (round === RICOCHET) ricochet(sim, f, rival);
  return hit;
}

function ricochet(sim: Sim, f: Fighter, from: Fighter) {
  const next = sim.enemiesOf(f).filter(r => r !== from && !sim.untargetable(r) && sim.dist(from, r) <= 220)
    .sort((a, b) => sim.dist(from, a) - sim.dist(from, b) || a.idx - b.idx)[0] ?? from;
  lane(sim, f, from, next, 10, .12, true);
  sim.skillHit(f, next, .35, { knock: 40, canCrit: false });
}

/** Takes the loaded custom round for this shot (0 when none is loaded). */
function takeRound(f: Fighter) {
  if (!f.kit.s2Loaded) return 0;
  f.kit.s2Loaded = 0;
  return f.kit.s2Round;
}

function fireGun(sim: Sim, f: Fighter, foe: Fighter, gun: number, scale: number, round: number) {
  const angle = heading(f, foe);
  if (gun === 0) {
    // revolver: a fast fan of four shots
    for (let i = 0; i < 4; i++) {
      sim.afterCast(f, i * .08, () => {
        if (targetLost(sim, f, foe)) return;
        lane(sim, f, f, foe, 10, .1, true);
        cue(sim, f, 'ssr2-revolver-fan', f, .15, heading(f, foe) + (i - 1.5) * .08);
        roundHit(sim, f, foe, .3 * scale, 50, i === 0 ? round : 0);
      });
    }
  } else if (gun === 1) {
    // shotgun: a cone that knocks back
    cue(sim, f, 'ssr2-shotgun-cone', f, .25, angle);
    for (const rival of sim.enemiesOf(f)) if (inCone(f, angle, rival, 200, .45)) roundHit(sim, f, rival, 1 * scale, 340, round);
  } else {
    // long rifle: a piercing line through every rival in it
    const from = spot(f);
    const to = toward(f, angle, 560);
    lane(sim, f, from, to, 22, .12, true);
    cue(sim, f, 'ssr2-rifle-line', to, .25, angle);
    for (const rival of sim.enemiesOf(f)) if (inLane(from, to, rival, 22)) roundHit(sim, f, rival, 1.3 * scale, 140, round, .3);
  }
}

const gunsmith: Kit = {
  init(_sim, f) {
    f.kit.s2Round = INCENDIARY;
    f.kit.s2Loaded = 1;
    f.kit.s2Shots = 0;
  },
  onAttackRelease(sim, f) {
    f.kit.s2Firing = takeRound(f);
    f.kit.s2Shots = (f.kit.s2Shots ?? 0) + 1;
    if (f.kit.s2Shots >= CYLINDER) {
      // the reload loads the next custom round in order: incendiary, armour-piercing, ricochet
      f.kit.s2Shots = 0;
      f.kit.s2Round = f.kit.s2Round % 3 + 1;
      f.kit.s2Loaded = 1;
      cue(sim, f, 'ssr2-reload', f, .2);
    }
  },
  strikeBonus: (_sim, f) => f.kit.s2Firing === ARMOUR_PIERCING ? 1.3 : 1,
  onLanded(sim, f, rival, blocked) {
    const round = f.kit.s2Firing;
    f.kit.s2Firing = 0;
    if (blocked || !round) return;
    if (round === INCENDIARY) sim.applyStatus(rival, { kind: 'burn', duration: 2.5 }, f.idx);
    if (round === RICOCHET) ricochet(sim, f, rival);
  },
  active: {
    castTime: .45,
    canCast: (sim, f, foe) => reachable(sim, f, foe, 420),
    cast(sim, f, foe) {
      if (!foe) return;
      const gun = (f.kit.s2Gun ?? 0) % 3;
      const warn = gun === 2 ? .3 : .15;
      cue(sim, f, 'ssr2-gun-rack', f, .3);
      if (gun === 2) lane(sim, f, f, toward(f, heading(f, foe), 560), 22, warn);
      sim.afterCast(f, warn, () => {
        // cancel state: the gun goes back on the rack and the round stays loaded
        if (targetLost(sim, f, foe)) {
          refund(f);
          cancelCue(sim, f, 'BACK ON THE RACK');
          return;
        }
        f.kit.s2Gun = gun + 1;
        fireGun(sim, f, foe, gun, 1, takeRound(f));
      });
    },
  },
  special: {
    castTime: .5,
    cast(sim, f, foe) {
      if (!foe) return;
      // beat 1: she kicks open the gun crate
      cue(sim, f, 'ssr2-gun-crate', f, .35);
      sequence(sim, f, foe, [
        // beat 2: each gun in turn; the rifle's line is marked first
        [.35, () => { fireGun(sim, f, foe, 0, .9, 0); }],
        [.65, () => {
          fireGun(sim, f, foe, 1, .8, 0);
          lane(sim, f, f, toward(f, heading(f, foe), 560), 22, .35);
        }],
        [1, () => { fireGun(sim, f, foe, 2, .8, 0); }],
        [1.3, () => {
          // beat 3: she tosses the empty guns
          cue(sim, f, 'ssr2-tossed-guns', foe, .3);
          sim.skillHit(f, foe, .3, { knock: 120, canCrit: false });
        }],
        [1.65, () => {
          // beat 4: her custom round explodes on the rival; a loaded round is spent for +40%
          const loaded = !!f.kit.s2Loaded;
          const round = f.kit.s2Round;
          f.kit.s2Loaded = 0;
          cue(sim, f, 'ssr2-custom-round', foe, .4);
          const at = spot(foe);
          for (const rival of sim.enemiesOf(f)) if (inArea(at, rival, 90)) roundHit(sim, f, rival, 1.1 * (loaded ? 1.4 : 1), 220, round);
        }],
      ], () => cancelCue(sim, f, 'CRATE CLOSED'));
    },
  },
};

// ================================================================= Femke · Epidemiologist
const SPREAD_RANGE = 130;
const infection = (f: Fighter, rival: Fighter) => rival.statuses.find(s => s.kind === 'poison' && s.sourceIdx === f.idx)?.stacks ?? 0;

/** One poison stack of hers, only while the rival carries fewer than `cap`; at the cap it just refreshes. */
function infect(sim: Sim, f: Fighter, rival: Fighter, duration: number, cap: number) {
  const stacks = infection(f, rival);
  sim.applyStatus(rival, { kind: 'poison', duration, stacks: stacks && stacks >= cap ? 0 : 1 }, f.idx);
}

function placeTile(sim: Sim, f: Fighter, at: Point) {
  object(sim, f, 'ssr2-tile', at, 50, 2.6, { next: 0 });
}

const epidemiologist: Kit = {
  onLanded(sim, f, rival, blocked) {
    if (!blocked && triggerPassive(f, sim.t)) infect(sim, f, rival, 2.5, 1);
  },
  tick(sim, f) {
    f.kit.s2Spores = Math.max(0, ...sim.enemiesOf(f).map(r => infection(f, r)));
    // Patient Zero: once a second, every infected rival infects the other rivals near it
    if (sim.t - (f.kit.s2SpreadAt ?? 0) < 1) return;
    f.kit.s2SpreadAt = sim.t;
    const rivals = sim.enemiesOf(f);
    const sick = rivals.filter(r => infection(f, r) > 0);
    for (const carrier of sick) {
      for (const other of rivals) {
        if (other === carrier || sim.untargetable(other) || sim.dist(carrier, other) > SPREAD_RANGE) continue;
        lane(sim, f, carrier, other, 8, .2);
        infect(sim, f, other, 3, 1);
      }
    }
  },
  hazardTick(sim, h) {
    if (h.kind !== 'ssr2-tile') return;
    const f = sim.fighters[h.owner];
    if (h.age + 1e-9 < h.data.next) return;
    const first = h.data.next === 0;
    h.data.next += .5;
    for (const rival of sim.enemiesOf(f)) {
      if (!inArea(h, rival, h.r)) continue;
      if (first) sim.skillHit(f, rival, .3, { knock: 0, canCrit: false });
      // a tile adds a stack (up to 2) at most once a second per rival
      const key = `s2TileAt${rival.idx}`;
      if (sim.t - (f.kit[key] ?? -99) >= 1 - 1e-9) {
        f.kit[key] = sim.t;
        infect(sim, f, rival, 3, 2);
      }
      sim.applyStatus(rival, { kind: 'weaken', duration: 1.5, value: .2 }, f.idx);
    }
  },
  active: {
    castTime: .45,
    canCast: (sim, f, foe) => reachable(sim, f, foe, 420),
    cast(sim, f, foe) {
      if (!foe) return;
      cue(sim, f, 'ssr2-outbreak-map', f, .3);
      // five tiles infected one after another, each 85 units on from the last toward the rival
      let last = toward(f, heading(f, foe), 60);
      sim.warnArea(f, last.x, last.y, 50, .2);
      for (let i = 0; i < 5; i++) {
        sim.afterCast(f, .2 + .3 * i, () => {
          if (targetLost(sim, f, foe)) {
            // cancel state: the outbreak stops where it is
            if (i === 0) refund(f);
            if (i === 0) cancelCue(sim, f, 'NO CASES');
            return;
          }
          if (i > 0) {
            const d = Math.min(85, gap(last, foe));
            last = toward(last, heading(last, foe), d);
          }
          placeTile(sim, f, last);
          if (i < 4) {
            const next = toward(last, heading(last, foe), Math.min(85, gap(last, foe)));
            sim.warnArea(f, next.x, next.y, 50, .3);
          }
        });
      }
    },
  },
  special: {
    castTime: .5,
    cast(sim, f, foe) {
      if (!foe) return;
      // beat 1: the infection curve climbs over the arena
      cue(sim, f, 'ssr2-infection-curve', f, .45);
      let worst = foe;
      const vaccinate = () => {
        cue(sim, f, 'ssr2-vaccine', f, .4);
        for (const ally of sim.alliesOf(f)) {
          sim.cleanse(ally);
          sim.applyStatus(ally, { kind: 'superArmor', duration: 1.5 }, f.idx);
        }
      };
      sequence(sim, f, foe, [
        [.45, () => {
          // beat 2: every infected rival's spores burst for 35% plus 22% per stack, spending the stacks
          let most = 0;
          for (const rival of sim.enemiesOf(f)) {
            const stacks = infection(f, rival);
            if (!stacks) continue;
            if (stacks > most || (stacks === most && rival === foe)) { most = stacks; worst = rival; }
            rival.statuses = rival.statuses.filter(s => !(s.kind === 'poison' && s.sourceIdx === f.idx));
            cue(sim, f, 'ssr2-spore-burst', rival, .3);
            sim.skillHit(f, rival, .35 + .22 * stacks, { knock: 60, canCrit: false });
          }
          if (!most) sim.skillHit(f, foe, .35, { knock: 60, canCrit: false });
        }],
        [.85, () => {
          // beat 3: quarantine tape cordons the most infected rival
          const target = sim.alive(worst) && !sim.untargetable(worst) ? worst : foe;
          cue(sim, f, 'ssr2-quarantine-tape', target, .6);
          sim.skillHit(f, target, .4, { knock: 0, canCrit: false, statuses: [{ kind: 'root', duration: 1 }] });
        }],
        // beat 4: she vaccinates her side
        [1.3, vaccinate],
      ], () => {
        vaccinate();
        cancelCue(sim, f, 'CASE CLOSED');
      });
    },
  },
};

// ================================================================= Remy · Tattoo Artist
const INK = 5;
const SERPENT = 0, DRAGON = 1;

function ink(sim: Sim, f: Fighter, n: number) {
  const before = f.kit.s2Ink ?? 0;
  f.kit.s2Ink = Math.min(INK, before + n);
  if (before < INK && f.kit.s2Ink >= INK) sim.note(f, 'INK BOND', f.def.accent);
}

function inkBack(sim: Sim, f: Fighter) {
  ink(sim, f, 2);
  cancelCue(sim, f, 'BACK TO THE SKIN');
}

const tattooArtist: Kit = {
  onLanded(sim, f, _rival, blocked) {
    if (!blocked) ink(sim, f, 1);
  },
  hazardTick(sim, h) {
    if (h.kind !== 'ssr2-ink' || h.data.type !== SERPENT || h.data.show) return;
    const f = sim.fighters[h.owner];
    const target = sim.fighters[h.data.target];
    if (targetLost(sim, f, target)) {
      // cancel state: the serpent slithers back into his skin
      expireHazard(sim, h);
      inkBack(sim, f);
      return;
    }
    const d = gap(h, target);
    const step = Math.min(d, 300 / 60);
    const a = heading(h, target);
    h.x += dcos(a) * step;
    h.y += dsin(a) * step;
    h.data.heading = a;
    if (d > h.r + target.def.radius) return;
    // the bite and the coil
    const power = h.data.power;
    expireHazard(sim, h);
    cue(sim, f, 'ssr2-serpent-coil', target, .45);
    if (sim.skillHit(f, target, .7 * power, { knock: 0, canCrit: false, statuses: [{ kind: 'root', duration: power > 1 ? .9 : .6 }, { kind: 'poison', duration: 3, stacks: 2 }] })) ink(sim, f, 1);
  },
  active: {
    castTime: .4,
    canCast: (sim, f, foe) => reachable(sim, f, foe, 320),
    cast(sim, f, foe) {
      if (!foe) return;
      const creature = (f.kit.s2Next ?? 0) % 2;
      f.kit.s2Next = creature + 1;
      // Ink Bond: a full ink meter powers this tattoo up (150% damage, a longer coil, a wider cone)
      const power = (f.kit.s2Ink ?? 0) >= INK ? 1.5 : 1;
      if (power > 1) f.kit.s2Ink = 0;
      cue(sim, f, 'ssr2-ink-peel', f, .3);
      if (creature === SERPENT) {
        object(sim, f, 'ssr2-ink', toward(f, heading(f, foe), 30), 16, 2.4, { type: SERPENT, target: foe.idx, power, heading: heading(f, foe) });
        return;
      }
      const angle = heading(f, foe);
      const half = power > 1 ? .65 : .5;
      object(sim, f, 'ssr2-ink', toward(f, angle, 40), 24, .9, { type: DRAGON, show: 1, heading: angle, power });
      lane(sim, f, f, toward(f, angle, 230), 70 * power, .4);
      sim.afterCast(f, .4, () => {
        if (targetLost(sim, f, foe)) return inkBack(sim, f);
        cue(sim, f, 'ssr2-ink-fire-cone', f, .35, angle);
        for (const rival of sim.enemiesOf(f)) {
          if (inCone(f, angle, rival, 230, half) && sim.skillHit(f, rival, .95 * power, { knock: 120, canCrit: false, statuses: [{ kind: 'burn', duration: 2 }] })) ink(sim, f, 1);
        }
      });
    },
  },
  special: {
    castTime: .5,
    cast(sim, f, foe) {
      if (!foe) return;
      // beat 1: every tattoo glows and his skin goes bare
      cue(sim, f, 'ssr2-bare-skin-glow', f, .4);
      const beasts: Hazard[] = [];
      let dive = spot(foe);
      const back = () => { for (const h of beasts) expireHazard(sim, h); };
      sequence(sim, f, foe, [
        [.4, () => {
          // beat 2: the dragon and the serpent burst out at full size
          const a = heading(f, foe);
          beasts.push(object(sim, f, 'ssr2-ink', toward(foe, a + Math.PI / 2, 60), 26, 1.2, { type: SERPENT, show: 1, heading: a }));
          beasts.push(object(sim, f, 'ssr2-ink', toward(f, a, 50), 30, 1.2, { type: DRAGON, show: 1, heading: a }));
        }],
        [.8, () => {
          // beat 3: the serpent coils the rival and the dragon's dive is marked on it
          cue(sim, f, 'ssr2-serpent-coil', foe, .45);
          sim.skillHit(f, foe, .5, { knock: 0, canCrit: false, statuses: [{ kind: 'root', duration: .8 }] });
          dive = spot(foe);
          sim.warnArea(f, dive.x, dive.y, 85, .3);
        }],
        [1.1, () => {
          cue(sim, f, 'ssr2-dragon-dive', dive, .4);
          for (const rival of sim.enemiesOf(f)) {
            if (inArea(dive, rival, 85)) sim.skillHit(f, rival, 1.3 * (sim.has(rival, 'root') ? 1.3 : 1), { knock: 220, canCrit: false });
          }
        }],
        [1.5, () => {
          // beat 4: both return to his skin in a splash of ink, and the meter is full
          back();
          cue(sim, f, 'ssr2-ink-splash', f, .4);
          for (const rival of sim.enemiesOf(f)) if (sim.dist(f, rival) <= 110 + rival.def.radius * .5) sim.skillHit(f, rival, .35, { knock: 180, canCrit: false });
          ink(sim, f, INK);
        }],
      ], () => {
        back();
        ink(sim, f, INK);
        cancelCue(sim, f, 'BACK TO THE SKIN');
      });
    },
  },
};

// ================================================================= Arjun · Botanist
const SEEDLING = 0, FLYTRAP = 1, ALOE = 2;
const GROW = 3;
const SPECIMEN_CAP = 3;

function sprout(sim: Sim, f: Fighter, at: Point) {
  const mine = sim.hazards.filter(h => !h.dead && h.owner === f.idx && h.kind === 'ssr2-plant' && h.data.plant === SEEDLING);
  if (mine.length >= SPECIMEN_CAP) expireHazard(sim, mine[0]);
  object(sim, f, 'ssr2-plant', at, 18, 10, { plant: SEEDLING });
}

function mend(sim: Sim, f: Fighter, ally: Fighter, amount: number) {
  sim.heal(ally, ally.maxHp * amount);
  sprout(sim, f, toward(ally, f.face + Math.PI, 30));
}

const grown = (sim: Sim, f: Fighter) => sim.hazards.filter(h => !h.dead && h.owner === f.idx && h.kind === 'ssr2-plant' && h.data.plant === SEEDLING && h.age >= GROW);
const hurtAlly = (sim: Sim, f: Fighter) => sim.alliesOf(f).filter(a => a.hp < a.maxHp * .6).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.idx - b.idx)[0];

const botanist: Kit = {
  tick(sim, f) {
    f.kit.s2Specimens = grown(sim, f).length;
  },
  onLanded(sim, f, _rival, blocked) {
    if (blocked || !triggerPassive(f, sim.t)) return;
    // a clean hit mends the most hurt ally nearby (or Arjun) and sprouts a seedling there
    const ally = sim.alliesOf(f).filter(a => sim.dist(f, a) <= 300).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.idx - b.idx)[0] ?? f;
    mend(sim, f, ally, .015);
  },
  hazardTick(sim, h) {
    if (h.kind !== 'ssr2-plant') return;
    const f = sim.fighters[h.owner];
    if (h.data.plant === SEEDLING) {
      if (h.age < GROW) {
        // rivals trample seedlings that have not grown yet
        if (sim.enemiesOf(f).some(r => gap(h, r) <= h.r + r.def.radius * .6)) {
          cue(sim, f, 'ssr2-trampled', h, .2);
          expireHazard(sim, h);
        }
        return;
      }
      // a grown specimen: allies within 90 regenerate 0.3% max HP every 0.5 s (specimens don't stack on one ally)
      if (h.age + 1e-9 < (h.data.next ?? GROW)) return;
      h.data.next = (h.data.next ?? GROW) + .5;
      for (const ally of sim.alliesOf(f)) {
        const key = `s2RegenAt${ally.idx}`;
        if (gap(h, ally) > 90 + ally.def.radius * .5 || sim.t - (f.kit[key] ?? -99) < .5 - 1e-9) continue;
        f.kit[key] = sim.t;
        sim.heal(ally, ally.maxHp * .003);
      }
      return;
    }
    if (h.age + 1e-9 < (h.data.next ?? 0)) return;
    if (h.data.plant === ALOE) {
      h.data.next = (h.data.next ?? 0) + 1;
      if (h.age < .5) return;
      for (const ally of sim.alliesOf(f)) if (gap(h, ally) <= h.r + ally.def.radius * .5) sim.heal(ally, ally.maxHp * .012);
      return;
    }
    // the flytrap snaps at the nearest rival in its reach every 0.9 s
    h.data.next = (h.data.next ?? 0) + .9;
    if (h.age < .5) return;
    const prey = nearest(sim, f, h);
    if (prey && gap(h, prey) <= h.r + prey.def.radius * .5) {
      cue(sim, f, 'ssr2-flytrap-snap', prey, .2);
      sim.skillHit(f, prey, .5, { knock: 40, canCrit: false, statuses: [{ kind: 'slow', duration: 1, value: .3 }] });
    } else if (targetLost(sim, f, sim.fighters[h.data.target])) {
      // cancel state: its rival is gone, so the flytrap wilts back into a seedling
      expireHazard(sim, h);
      sprout(sim, f, h);
      cancelCue(sim, f, 'WILTS TO SEED');
    }
  },
  active: {
    castTime: .45,
    canCast: (sim, f, foe) => !!hurtAlly(sim, f) || reachable(sim, f, foe, 320),
    cast(sim, f, foe) {
      const hurt = hurtAlly(sim, f);
      if (hurt) {
        // a healing aloe for an ally below 60% HP: 6% at once, then 1.2% max HP a second to allies in it for 4 s
        object(sim, f, 'ssr2-plant', hurt, 80, 4.05, { plant: ALOE, next: 0 });
        mend(sim, f, hurt, .06);
        return;
      }
      if (!foe) return;
      const at = toward(foe, heading(foe, f), 40);
      object(sim, f, 'ssr2-plant', gap(f, at) > 300 ? toward(f, heading(f, at), 300) : at, 95, 4.5, { plant: FLYTRAP, next: 0, target: foe.idx });
    },
  },
  special: {
    castTime: .5,
    cast(sim, f, foe) {
      if (!foe) return;
      const at = spot(foe);
      // beat 1: roots crack the floor in a ring
      sim.warnArea(f, at.x, at.y, 130, .45);
      cue(sim, f, 'ssr2-root-ring', at, .45);
      const spores = (from: Point) => {
        // healing spores: 6% max HP, +1.5% for each grown specimen of his (up to 3)
        const bonus = .015 * Math.min(SPECIMEN_CAP, grown(sim, f).length);
        for (const ally of sim.alliesOf(f)) if (gap(from, ally) <= 220 || ally === f) sim.heal(ally, ally.maxHp * (.06 + bonus));
      };
      sequence(sim, f, foe, [
        [.45, () => {
          // beat 2: strangler vines grab the rivals in the ring
          cue(sim, f, 'ssr2-strangler-vines', at, .4);
          for (const rival of sim.enemiesOf(f)) if (inArea(at, rival, 130)) sim.skillHit(f, rival, .5, { knock: 0, canCrit: false, statuses: [{ kind: 'root', duration: .8 }] });
        }],
        [.9, () => {
          // beat 3: the corpse flower blooms: toxic pollen on rivals, healing spores on his side
          cue(sim, f, 'ssr2-corpse-flower', at, .5);
          for (const rival of sim.enemiesOf(f)) if (inArea(at, rival, 130)) sim.skillHit(f, rival, .7, { knock: 80, canCrit: false, statuses: [{ kind: 'poison', duration: 4, stacks: 2 }] });
          spores(at);
        }],
        [1.4, () => {
          // beat 4: the vines wither into three seedlings
          for (let i = 0; i < 3; i++) sprout(sim, f, toward(at, i * Math.PI * 2 / 3, 100));
        }],
      ], () => {
        for (let i = 0; i < 3; i++) sprout(sim, f, toward(f, i * Math.PI * 2 / 3, 70));
        spores(f);
        cancelCue(sim, f, 'BACK TO SEED');
      });
    },
  },
};

// ================================================================= Rupert · Professional Gambler
const CHIPS = 5;

function chips(f: Fighter, n: number) {
  f.kit.s2Chips = Math.max(0, Math.min(CHIPS, (f.kit.s2Chips ?? 0) + n));
}

const gambler: Kit = {
  init(_sim, f) {
    f.kit.s2SeenMisses = 0;
  },
  tick(_sim, f) {
    // House Edge: each missed swing adds a chip to the pot
    const misses = f.stats.misses - (f.kit.s2SeenMisses ?? 0);
    if (misses > 0) chips(f, misses);
    f.kit.s2SeenMisses = f.stats.misses;
  },
  strikeBonus(_sim, f) {
    // the next swing that connects cashes the pot: +15% damage per chip
    const pot = f.kit.s2Chips ?? 0;
    f.kit.s2Chips = 0;
    return 1 + .15 * pot;
  },
  onCrit(_sim, f) {
    f.kit.s2Crit = 1;
  },
  onLanded(sim, f, rival, blocked) {
    // critical hits deal ×3 instead of ×1.5: the crit's damage lands again
    if (!f.kit.s2Crit) return;
    f.kit.s2Crit = 0;
    if (!blocked && f.kit.lastSwingAt === sim.t) {
      sim.note(f, 'HIGH ROLLER', f.def.accent);
      sim.trueDamage(f, rival, f.kit.lastSwingDmg);
    }
  },
  saveLethal(sim, f) {
    // the lucky rabbit's foot: once per fight, a coin flip saves him from a knockout
    if (f.kit.s2Foot) return false;
    f.kit.s2Foot = 1;
    const heads = sim.rng.chance(.5);
    cue(sim, f, 'ssr2-coin-flip', f, .4);
    sim.note(f, heads ? 'HEADS: LUCKY' : 'TAILS', f.def.accent);
    if (!heads) return false;
    f.hp = 1;
    sim.applyStatus(f, { kind: 'invuln', duration: .8 }, f.idx);
    return true;
  },
  active: {
    castTime: .45,
    canCast: (sim, f, foe) => reachable(sim, f, foe, 300),
    cast(sim, f, foe) {
      if (!foe) return;
      const throwDice = (rolls: number, delay: number) => {
        const at = spot(foe);
        sim.warnArea(f, at.x, at.y, 65, delay);
        lane(sim, f, f, at, 14, delay);
        sim.afterCast(f, delay, () => {
          if (targetLost(sim, f, foe)) {
            // cancel state: the dice roll back and the house keeps a chip for him
            chips(f, 1);
            if (rolls === 0) refund(f);
            cancelCue(sim, f, 'HOUSE KEEPS IT');
            return;
          }
          const a = 1 + Math.floor(sim.rng.next() * 6);
          const b = 1 + Math.floor(sim.rng.next() * 6);
          cue(sim, f, 'ssr2-giant-dice', at, .4);
          chips(f, (a === 6 ? 1 : 0) + (b === 6 ? 1 : 0));
          if (a === 1 && b === 1) {
            // snake eyes stings him instead
            sim.note(f, 'SNAKE EYES', f.def.accent);
            sim.damage(f, f.maxHp * .05, f.idx);
            return;
          }
          const sum = a + b;
          sim.note(f, sum === 7 ? 'JACKPOT 7' : `${a} + ${b}`, f.def.accent);
          for (const rival of sim.enemiesOf(f)) if (inArea(at, rival, 65)) sim.skillHit(f, rival, sum === 7 ? 2 : sum * .12, { knock: 150, canCrit: false });
          // doubles roll again (twice at most)
          if (a === b && rolls < 2) throwDice(rolls + 1, .3);
        });
      };
      throwDice(0, .35);
    },
  },
  special: {
    castTime: .5,
    cast(sim, f, foe) {
      if (!foe) return;
      // beat 1: he pushes every chip in
      const stake = f.kit.s2Chips ?? 0;
      f.kit.s2Chips = 0;
      f.kit.s2Stake = stake;
      cue(sim, f, 'ssr2-chip-push', f, .35);
      let at = spot(foe);
      sequence(sim, f, foe, [
        [.35, () => {
          // beat 2: the roulette wheel spins under the rival
          at = spot(foe);
          object(sim, f, 'ssr2-wheel', at, 90, 1.15);
          sim.warnArea(f, at.x, at.y, 90, .65);
        }],
        [1, () => {
          // beat 3: the ball lands: red (18 in 37) huge damage, black (18 in 37) a long stun, green zero (1 in 37) both
          const pocket = Math.floor(sim.rng.next() * 37);
          const red = pocket >= 1 && pocket <= 18;
          const black = pocket > 18;
          sim.note(f, red ? 'RED' : black ? 'BLACK' : 'GREEN ZERO', f.def.accent);
          for (const rival of sim.enemiesOf(f)) {
            if (!inArea(at, rival, 90)) continue;
            if (!black) sim.skillHit(f, rival, 1.5 * (1 + .15 * stake), { knock: 260, canCrit: false });
            if (!red) {
              sim.skillHit(f, rival, .4, { knock: 0, canCrit: false });
              sim.applyStun(rival, 1.5, f.idx);
            }
          }
        }],
        [1.4, () => {
          // beat 4: chips rain down, refunding half the stake
          cue(sim, f, 'ssr2-chip-rain', f, .4);
          chips(f, Math.floor(stake / 2));
          f.kit.s2Stake = 0;
        }],
      ], () => {
        chips(f, stake);
        f.kit.s2Stake = 0;
        cancelCue(sim, f, 'CASHED OUT');
      });
    },
  },
};

// ================================================================= Akosua · Quantum Physicist
const COPY = 0, CLOUD = 1;
const LINK_SECONDS = 4;

function copyOf(sim: Sim, f: Fighter) {
  return sim.hazards.find(h => h.id === f.kit.s2CopyId && !h.dead);
}

function spawnCopy(sim: Sim, f: Fighter) {
  f.kit.s2CopyId = object(sim, f, 'ssr2-quantum', toward(f, f.face + Math.PI, 55), 20, 1e6, { type: COPY }).id;
}

const linked = (sim: Sim, f: Fighter) => {
  const rival = f.kit.s2LinkOn ? sim.fighters[f.kit.s2LinkOn - 1] : undefined;
  return rival && (f.kit.s2LinkUntil ?? 0) > sim.t && sim.alive(rival) ? rival : undefined;
};

const quantumPhysicist: Kit = {
  init: spawnCopy,
  tick(sim, f) {
    if (!copyOf(sim, f)) spawnCopy(sim, f);
    const rival = linked(sim, f);
    if (!rival) {
      f.kit.s2LinkOn = 0;
      return;
    }
    // entanglement: the next damage the rival takes echoes on it for 40% more
    const lost = (f.kit.s2LinkHp ?? rival.hp) - rival.hp;
    if (lost > .5) {
      f.kit.s2LinkOn = 0;
      cue(sim, f, 'ssr2-entangle-snap', rival, .3);
      sim.trueDamage(f, rival, lost * .4);
    } else f.kit.s2LinkHp = rival.hp;
  },
  onDamaged(sim, f, dmg) {
    // entanglement: the next damage Akosua takes is shared: half of it passes to the linked rival
    const rival = linked(sim, f);
    if (!rival || dmg <= 0) return;
    f.kit.s2LinkOn = 0;
    f.hp += dmg * .5;
    cue(sim, f, 'ssr2-entangle-snap', f, .3);
    sim.trueDamage(f, rival, dmg * .5);
  },
  hazardTick(sim, h) {
    if (h.kind !== 'ssr2-quantum' || h.data.type !== COPY) return;
    const f = sim.fighters[h.owner];
    const home = clampTo(sim, toward(f, f.face + Math.PI, 55), 16);
    h.x += (home.x - h.x) * .06;
    h.y += (home.y - h.y) * .06;
  },
  interceptSwing(sim, f) {
    // Superposition: while ready, a swing has a 30% chance to land on the copy; she collapses into its spot
    const copy = copyOf(sim, f);
    if (!copy || (f.kit.passiveReadyAt ?? 0) > sim.t || !sim.rng.chance(.3)) return false;
    triggerPassive(f, sim.t);
    const from = spot(f);
    if (!moveTo(sim, f, copy)) return false;
    copy.x = from.x;
    copy.y = from.y;
    cue(sim, f, 'ssr2-wave-collapse', f, .3);
    sim.note(f, 'SUPERPOSED', f.def.accent);
    return true;
  },
  active: {
    castTime: .4,
    canCast: (sim, f, foe) => reachable(sim, f, foe, 300),
    cast(sim, f, foe) {
      if (!foe) return;
      const exit = toward(foe, heading(f, foe), foe.def.radius + f.def.radius + 50);
      lane(sim, f, f, exit, 26, .2);
      sim.afterCast(f, .2, () => {
        if (targetLost(sim, f, foe)) {
          // cancel state: the tunnel decoheres and she phases back to her copy
          const copy = copyOf(sim, f);
          if (copy) moveTo(sim, f, copy);
          refund(f);
          cancelCue(sim, f, 'DECOHERED');
          return;
        }
        const from = spot(f);
        const out = toward(foe, heading(from, foe), foe.def.radius + f.def.radius + 50);
        moveTo(sim, f, out);
        f.face = heading(f, foe);
        cue(sim, f, 'ssr2-phase-trail', from, .3, heading(from, out));
        for (const rival of sim.enemiesOf(f)) if (inLane(from, f, rival, 26)) sim.skillHit(f, rival, .9, { knock: 0, canCrit: false });
        f.kit.s2LinkOn = foe.idx + 1;
        f.kit.s2LinkUntil = sim.t + LINK_SECONDS;
        f.kit.s2LinkHp = foe.hp;
      });
    },
  },
  special: {
    castTime: .5,
    cast(sim, f, foe) {
      if (!foe) return;
      // beat 1: probability clouds fill the space around the rival
      const turn = sim.rng.next() * Math.PI * 2;
      const clouds = [0, 1, 2].map(i => clampTo(sim, toward(foe, turn + i * Math.PI * 2 / 3, 120), foe.def.radius));
      const shown = clouds.map(c => object(sim, f, 'ssr2-quantum', c, 40, 1, { type: CLOUD }));
      let at = spot(foe);
      sequence(sim, f, foe, [
        [.5, () => {
          // beat 2: she observes and the rival collapses into one cloud; the beam is marked there
          const pick = clouds[Math.floor(sim.rng.next() * 3)];
          if (!sim.armored(foe)) moveTo(sim, foe, pick);
          at = spot(foe);
          for (const c of shown) expireHazard(sim, c);
          cue(sim, f, 'ssr2-wave-collapse', at, .3);
          sim.warnArea(f, at.x, at.y, 60, .4);
        }],
        [.9, () => {
          // beat 3: the particle beam strikes that spot
          cue(sim, f, 'ssr2-particle-beam', at, .35);
          for (const rival of sim.enemiesOf(f)) if (inArea(at, rival, 60)) sim.skillHit(f, rival, 1.25, { knock: 120, canCrit: false });
        }],
        [1.35, () => {
          // beat 4: the sealed box: 50/50 a 1 s stun or double damage; an entangled rival gets both
          const both = linked(sim, f) === foe;
          const double = sim.rng.chance(.5);
          cue(sim, f, 'ssr2-sealed-box', foe, .45);
          sim.note(f, both ? 'BOTH STATES' : double ? 'DOUBLE' : 'STUNNED', f.def.accent);
          sim.skillHit(f, foe, .7 * (double || both ? 2 : 1), { knock: 140, canCrit: false });
          if (!double || both) sim.applyStun(foe, 1, f.idx);
        }],
      ], () => {
        for (const c of shown) expireHazard(sim, c);
        sim.applyStatus(f, { kind: 'shield', duration: 3, value: f.maxHp * .08 }, f.idx);
        cancelCue(sim, f, 'UNOBSERVED');
      });
    },
  },
};

export const SSR2_KITS: Record<string, Kit> = {
  hunter,
  sculptor,
  inventor,
  'robotics-engineer': roboticsEngineer,
  gunsmith,
  epidemiologist,
  'tattoo-artist': tattooArtist,
  botanist,
  gambler,
  'quantum-physicist': quantumPhysicist,
};
