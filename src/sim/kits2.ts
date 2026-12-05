import { DT } from './constants';
import type { Kit } from './kits';
import { triggerPassive } from './passive';
import type { Sim } from './sim';
import type { Fighter, Hazard, StatusKind } from './types';
import { datan2, dcos, dhypot, dsin } from './dmath';

/**
 * M4 kits: the 24 jobs after the first six. Same rules as kits.ts (actives can be dodged,
 * specials can't; skills never miss and can't be blocked). Text + numbers: src/data/roster.ts.
 */

const gap = (sim: Sim, f: Fighter, foe: Fighter) => sim.dist(f, foe) - foe.def.radius;
const pct = (f: Fighter, p: number) => f.maxHp * p;
const angleTo = (f: { x: number; y: number }, foe: { x: number; y: number }) => datan2(foe.y - f.y, foe.x - f.x);
const near = (a: { x: number; y: number }, b: { x: number; y: number }, r: number) => dhypot(a.x - b.x, a.y - b.y) <= r;
const inReach = (sim: Sim, f: Fighter, foe: Fighter | undefined, k = 1) => !!foe && gap(sim, f, foe) <= f.def.range * k;
const within = (sim: Sim, f: Fighter, foe: Fighter | undefined, d: number) => !!foe && sim.dist(f, foe) <= d;
const mine = (sim: Sim, f: Fighter, kind: Hazard['kind']) => sim.hazards.filter((h) => h.owner === f.idx && h.kind === kind);
// Capture the point named by the warning. Movement can evade the impact.
function delayedBlast(sim: Sim, f: Fighter, at: { x: number; y: number }, delay: number,
  radius: number, power: number, opts: Parameters<Sim['skillHit']>[3], color: number) {
  const { x, y } = at;
  sim.warnArea(f, x, y, radius, delay);
  sim.afterCast(f, delay, () => {
    if (!sim.alive(f)) return;
    sim.fx('ground-impact', f.idx, f.idx, x, y, 0, .28, color);
    for (const rival of sim.enemiesOf(f)) {
      if (near({ x, y }, rival, radius + rival.def.radius)) sim.skillHit(f, rival, power, opts);
    }
  });
}

/** a telegraphed mark: the target is only hit if it is still standing in the marked circle at impact */
const stillMarked = (at: { x: number; y: number }, r: number, foe: Fighter) => near(at, foe, r + foe.def.radius);

const clampArena = (sim: Sim, x: number, y: number, m = 40) => ({ x: Math.max(m, Math.min(sim.arenaSize - m, x)), y: Math.max(m, Math.min(sim.arenaSize - m, y)) });
/** run `fn` n times, `gapS` apart, as long as both fighters are alive */
const volley = (sim: Sim, f: Fighter, n: number, gapS: number, fn: (t: Fighter, i: number) => void, delay = 0) => {
  for (let i = 0; i < n; i++)
    sim.after(delay + i * gapS, () => {
      const t = sim.foeOf(f);
      if (t && sim.alive(f)) fn(t, i);
    });
};

// ------------------------------------------------------------------ Farmer
const farmer: Kit = {
  tick(sim, f) {
    f.kit.cropsRipe = mine(sim, f, 'crop').filter((c) => c.age >= 6).length;
    f.kit.seed = (f.kit.seed ?? 0) + DT;
    if (f.kit.seed >= (f.def.passive.cooldown ?? 8)) {
      f.kit.seed = 0;
      const crops = mine(sim, f, 'crop');
      if (crops.length >= 4) crops[0].dead = true;
      sim.spawnHazard({ kind: 'crop', owner: f.idx, x: f.x, y: f.y, vx: 0, vy: 0, r: 26, life: 60 });
    }
  },
  hazardTick(sim, h) {
    if (h.kind !== 'crop') return;
    const owner = sim.fighters[h.owner];
    const ripe = h.age >= 6;
    h.data.ripe = ripe ? 1 : 0;
    if (ripe && sim.alive(owner) && near(owner, h, h.r + owner.def.radius)) {
      h.dead = true;
      sim.emit({ type: 'hazard', action: 'trigger', id: h.id, kind: h.kind, x: h.x, y: h.y });
      sim.heal(owner, pct(owner, 0.06));
      return;
    }
    if (!ripe) for (const e of sim.enemiesOf(owner)) if (near(e, h, h.r + e.def.radius)) {
      h.dead = true; // trampled
      sim.note(e, 'TRAMPLED', 0xc9b28d);
    }
  },
  active: {
    castTime: 1.25,
    canCast: (sim, f, foe) => inReach(sim, f, foe, 1.2),
    cast(_sim, f) { f.kit.scythePulse = 0; },
  },
  castTick(sim, f, foe) {
    if (f.casting !== 'active') return;
    const pulse = f.kit.scythePulse ?? 0;
    const next = [0.22, 0.55, 0.88][pulse];
    if (next === undefined || f.stateT < next) return;
    f.kit.scythePulse = pulse + 1;
    const radius = f.def.range * 1.2 + f.def.radius;
    sim.fx('slashx', f.idx, f.idx, f.x, f.y, pulse * 2.1, .24, 0xd9e6a0, 'scythe-spin');
    for (const rival of sim.enemiesOf(f)) if (near(f, rival, radius + rival.def.radius)) {
      sim.skillHit(f, rival, .45, { dodgeable: true, knock: 0, statuses: [{ kind: 'slow', duration: 1.25, value: .3 }] });
    }
    for (const crop of mine(sim, f, 'crop')) if (crop.age >= 6 && near(f, crop, 220)) {
      crop.dead = true;
      sim.heal(f, pct(f, .06));
      // the harvested crop is flung at the rival
      if (foe && within(sim, f, foe, 450)) {
        sim.fx('shot', f.idx, foe.idx, foe.x, foe.y, 0, .2, 0xd9e6a0, 'pumpkin');
        sim.afterCast(f, .2, () => { if (sim.alive(foe)) sim.skillHit(f, foe, .3, { dodgeable: true, canCrit: false, knock: 120 }); });
      }
    }
  },
  special: {
    castTime: 0.5,
    cast(sim, f) {
      for (const c of mine(sim, f, 'crop')) c.age = Math.max(c.age, 6);
      sim.heal(f, pct(f, .09));
      volley(sim, f, 5, .32, (t) => {
        const at = { x: t.x, y: t.y };
        sim.fx('drop', f.idx, t.idx, at.x, at.y, 0, 0.35, 0xf08a24, 'pumpkin');
        delayedBlast(sim, f, at, .35, 72, .99, { knock: 135, canCrit: false }, 0xf08a24);
        // the pumpkin rolls on, bowling into a rival close to where it landed
        sim.afterCast(f, .6, () => {
          for (const rival of sim.enemiesOf(f)) if (near(at, rival, 140) && !near(at, rival, 72 + rival.def.radius))
            sim.skillHit(f, rival, .3, { knock: 160, canCrit: false });
        });
      }, 0.2);
    },
  },
};

// ------------------------------------------------------------------ Builder
const builder: Kit = {
  // Hard Hat: the first skill hit every 8 s clangs off (−60%) and stores a brick for the next Brick Wall
  skillTakenMul(sim, f) {
    if (sim.skillChip || (f.kit.hatReadyAt ?? 0) > sim.t) return 1;
    f.kit.hatReadyAt = sim.t + 8;
    f.kit.brick = 1;
    sim.note(f, 'CLANG!', 0xffd23f);
    return .4;
  },
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => within(sim, f, foe, 360) && mine(sim, f, 'wall').length < 2,
    cast(sim, f, foe) {
      if (!foe) return;
      const p = clampArena(sim, (f.x + foe.x) / 2, (f.y + foe.y) / 2, 50);
      const brick = f.kit.brick ? 1 : 0;
      f.kit.brick = 0;
      sim.spawnHazard({ kind: 'wall', owner: f.idx, x: p.x, y: p.y, vx: 0, vy: 0, r: 34, life: 6 + brick, solid: true, data: { hp: pct(f, 0.3), brick } });
    },
  },
  onSolidHit(sim, h, f, speed) {
    if (f.team === sim.fighters[h.owner].team) return;
    if (speed > 300) {
      sim.applyStun(f, h.data.brick ? 1.2 : 0.9);
      sim.note(f, 'BONK!', 0xffd23f);
    }
  },
  special: {
    castTime: 0.6,
    cast(sim, f, foe) {
      if (!foe) return;
      const at = { x: foe.x, y: foe.y };
      sim.fx('drop', f.idx, foe.idx, at.x, at.y, angleTo(f, foe), .48, 0x5a5a64, 'wreckingBall');
      delayedBlast(sim, f, at, .48, 108, 3.1, { knock: 670, statuses: [{ kind: 'armorBreak', duration: 4, value: .35 }] }, 0x5a5a64);
      sim.afterCast(f, .48, () => {
        for (const wall of mine(sim, f, 'wall')) if (sim.hazardBattlefield(wall) === sim.battlefield(f) && near(at, wall, 108 + wall.r)) wall.dead = true;
      });
    },
  },
};

// ------------------------------------------------------------------ Miner
const miner: Kit = {
  atkMul: (sim, f) => 1 + 0.05 * Math.min(5, f.kit.gems ?? 0) * ((f.kit.gemT ?? 0) > sim.t ? 1 : 0),
  hidden: (_sim, f) => f.state === 'cast' && f.casting === 'active' && f.stateT < 1.0,
  noSwing: (_sim, f) => f.state === 'cast',
  onLanded(sim, a) {
    if (sim.rng.chance(0.2)) {
      const p = clampArena(sim, a.x + sim.rng.range(-80, 80), a.y + sim.rng.range(-80, 80));
      sim.spawnHazard({ kind: 'gem', owner: a.idx, x: p.x, y: p.y, vx: 0, vy: 0, r: 18, life: 10 });
    }
  },
  hazardTick(sim, h) {
    if (h.kind !== 'gem') return;
    const o = sim.fighters[h.owner];
    if (sim.alive(o) && near(o, h, h.r + o.def.radius)) {
      h.dead = true;
      sim.emit({ type: 'hazard', action: 'trigger', id: h.id, kind: h.kind, x: h.x, y: h.y });
      o.kit.gems = (o.kit.gemT ?? 0) > sim.t ? Math.min(5, (o.kit.gems ?? 0) + 1) : 1;
      o.kit.gemT = sim.t + 15;
      sim.note(o, `GEM ×${o.kit.gems}`, 0x7fe3ff);
    }
  },
  active: {
    castTime: 1.25,
    canCast: (sim, f, foe) => within(sim, f, foe, 520),
    cast(sim, f) {
      sim.fx('burst', f.idx, f.idx, f.x, f.y, 0, 0.4, 0x8a7560, 'dust');
      f.kit.popped = 0;
      f.kit.burrowMarked = 0;
    },
  },
  castTick(sim, f, foe) {
    if (f.casting !== 'active' || f.kit.popped || f.stateT < .72) return;
    if (!f.kit.burrowMarked && foe) {
      const p = clampArena(sim, foe.x, foe.y);
      f.kit.burrowX = p.x;
      f.kit.burrowY = p.y;
      f.kit.burrowMarked = 1;
      sim.warnArea(f, p.x, p.y, 110, 1 - f.stateT);
    }
    if (!f.kit.burrowMarked || f.stateT < 1) return;
    f.kit.popped = 1;
    const at = { x: f.kit.burrowX, y: f.kit.burrowY };
    const p = clampArena(sim, at.x, at.y + f.def.radius);
    f.x = p.x;
    f.y = p.y;
    f.px = f.x;
    f.py = f.y;
    sim.fx('burst', f.idx, f.idx, at.x, at.y, 0, 0.4, 0x8a7560, 'burrow-emerge');
    for (const rival of sim.enemiesOf(f)) if (near(at, rival, 110 + rival.def.radius)) {
      sim.skillHit(f, rival, 1.75, { dodgeable: true, knock: 260, dir: { x: 0, y: -1 }, stun: .6 });
    }
  },
  special: {
    castTime: 0.5,
    cast(sim, f) {
      volley(sim, f, 6, 0.3, (t) => {
        const at = { x: t.x + sim.rng.range(-30, 30), y: t.y };
        sim.fx('drop', f.idx, t.idx, at.x, at.y, 0, .3, 0x8a7560, 'boulder');
        delayedBlast(sim, f, at, .3, 55, .65, { knock: 70, canCrit: false }, 0x8a7560);
      });
      volley(sim, f, 1, 0, (t) => {
        sim.fx('drop', f.idx, t.idx, t.x, t.y, 0, 0.4, 0x5c4a3a, 'boulder');
        delayedBlast(sim, f, t, .4, 80, .95, { stun: 1.15, canCrit: false }, 0x5c4a3a);
        // a gem tumbles out of the rubble for Bram
        sim.afterCast(f, .45, () => {
          const p = clampArena(sim, t.x + sim.rng.range(-60, 60), t.y + sim.rng.range(-60, 60));
          sim.spawnHazard({ kind: 'gem', owner: f.idx, x: p.x, y: p.y, vx: 0, vy: 0, r: 18, life: 10 });
        });
      }, 2.0);
    },
  },
};

// ------------------------------------------------------------------ Welder
const welder: Kit = {
  rhythmMul: (sim, f) => ((f.kit.hotUntil ?? 0) > sim.t ? 1.15 : (f.kit.coolUntil ?? 0) > sim.t ? 0.8 : 1),
  onLanded(sim, a, b, blocked) {
    if (blocked) return; // only a swing that connects heats the torch
    const hot = (a.kit.hotUntil ?? 0) > sim.t;
    if (hot) sim.applyStatus(b, { kind: 'burn', duration: 3 }, a.idx);
    else addHeat(sim, a, 10);
  },
  active: {
    castTime: 0.5,
    canCast: (sim, f, foe) => inReach(sim, f, foe, 1.2),
    cast(sim, f, foe) {
      if (!foe) return;
      sim.fx('cone', f.idx, foe.idx, f.x, f.y, angleTo(f, foe), 0.4);
      volley(sim, f, 3, 0.12, (t) => {
        if (inReach(sim, f, t, 1.4)) sim.skillHit(f, t, 0.45, { dodgeable: true, canCrit: false, knock: 60, statuses: [
          { kind: 'burn', duration: 2.5 },
          ...((f.kit.hotUntil ?? 0) > sim.t ? [{ kind: 'armorBreak' as const, duration: 3, value: 0.2 }] : []),
        ] });
      });
      addHeat(sim, f, 25);
    },
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      sim.applyStatus(foe, { kind: 'root', duration: 1 }, f.idx);
      sim.fx('burst', f.idx, foe.idx, foe.x, foe.y, 0, .52, 0xff9a3c, 'fire');
      delayedBlast(sim, f, foe, .52, 75, 2.55, { knock: 140 }, 0xff9a3c);
      sim.after(.52, () => {
        if (sim.alive(f)) sim.applyStatus(f, { kind: 'shield', duration: 4, value: pct(f, .14) }, f.idx);
      });
    },
  },
};
function addHeat(sim: Sim, f: Fighter, n: number) {
  if ((f.kit.hotUntil ?? 0) > sim.t) return;
  f.kit.heat = (f.kit.heat ?? 0) + n;
  if (f.kit.heat >= 100) {
    f.kit.heat = 0;
    f.kit.hotUntil = sim.t + 4;
    f.kit.coolUntil = sim.t + 6;
    sim.note(f, 'OVERHEAT!', 0xff6a3a);
  }
}

// ------------------------------------------------------------------ Plumber
const plumber: Kit = {
  tick(sim, f) {
    f.kit.pipes = mine(sim, f, 'pipe').length;
    f.kit.pipeT = (f.kit.pipeT ?? 0) + DT;
    if (f.kit.pipeT >= (f.def.passive.cooldown ?? 12)) {
      f.kit.pipeT = 0;
      const pipes = mine(sim, f, 'pipe');
      if (pipes.length >= 3) pipes[0].dead = true;
      sim.spawnHazard({ kind: 'pipe', owner: f.idx, x: f.x, y: f.y, vx: 0, vy: 0, r: 24, life: 799 });
    }
  },
  hazardTick(sim, h) {
    if (h.kind !== 'pipe' || h.age < 1) return;
    const o = sim.fighters[h.owner];
    if (!sim.alive(o) || (o.kit.warpT ?? 0) > sim.t || !near(o, h, h.r + o.def.radius * 0.6)) return;
    const others = mine(sim, o, 'pipe').filter((p) => p !== h && !p.dead);
    if (!others.length) return;
    const to = others[Math.floor(sim.rng.next() * others.length)];
    o.kit.warpT = sim.t + 1.5;
    sim.emit({ type: 'hazard', action: 'trigger', id: h.id, kind: h.kind, x: h.x, y: h.y });
    o.x = to.x;
    o.y = to.y;
    o.px = o.x;
    o.py = o.y;
    sim.emit({ type: 'hazard', action: 'trigger', id: to.id, kind: to.kind, x: to.x, y: to.y });
  },
  active: {
    castTime: 0.35,
    canCast: (sim, f, foe) => within(sim, f, foe, 300),
    cast(sim, f, foe) {
      if (!foe) return;
      sim.fx('shot', f.idx, foe.idx, foe.x, foe.y, 0, 0.2, 0xd62828);
      if (sim.skillHit(f, foe, 0.75, { dodgeable: true, knock: 0, statuses: [{ kind: 'silence', duration: 1 }] })) {
        const a = angleTo(foe, f);
        foe.vx = dcos(a) * 420;
        foe.vy = dsin(a) * 420;
      }
    },
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      // beat 1: every pipe bursts in turn, spraying rivals next to it
      const pipes = mine(sim, f, 'pipe');
      pipes.forEach((pipe, i) => sim.afterCast(f, .1 + i * .12, () => {
        sim.fx('burst', f.idx, f.idx, pipe.x, pipe.y, 0, .3, 0x6fc3ff);
        for (const rival of sim.enemiesOf(f)) if (near(pipe, rival, 90 + rival.def.radius))
          sim.skillHit(f, rival, .35, { knock: 160, canCrit: false, statuses: [{ kind: 'wet', duration: 3 }] });
      }));
      // beat 2: the wave washes the rival away
      const heading = angleTo(f, foe);
      sim.afterCast(f, .15 + pipes.length * .12, () => {
        sim.fx('steam-vent', f.idx, foe.idx, f.x, f.y, heading, 0.55, 0xbad5b4);
        for (const rival of sim.enemiesOf(f)) {
          if (!within(sim, f, rival, 260) || dcos(angleTo(f, rival) - heading) < .72) continue;
          if (sim.skillHit(f, rival, 2.6, { knock: 620, statuses: [{ kind: 'wet', duration: 4 }] })) sim.dispel(rival);
        }
      });
    },
  },
};

// ------------------------------------------------------------------ Mechanic
const mechanic: Kit = {
  atkMul: (sim, f) => ((f.kit.mechUntil ?? 0) > sim.t ? 1.45 : 1),
  onBlock: (sim, f) => scrap(sim, f),
  onParryOrDodge: (sim, f) => scrap(sim, f),
  onDamaged(sim, f) {
    if (sim.rng.chance(0.25)) scrap(sim, f);
  },
  active: {
    castTime: 0.5,
    canCast: (sim, f) => mine(sim, f, 'turret').length === 0,
    cast(sim, f) {
      sim.spawnHazard({ kind: 'turret', owner: f.idx, x: f.x, y: f.y, vx: 0, vy: 0, r: 24, life: 9 });
    },
  },
  hazardTick(sim, h) {
    if (h.kind !== 'turret') return;
    h.data.cd = (h.data.cd ?? 0.4) - DT;
    if (h.data.cd > 0) return;
    h.data.cd = .65;
    const o = sim.fighters[h.owner];
    const t = sim.foeOf(o);
    if (!t || !sim.alive(o) || !near(h, t, 380)) return;
    sim.fx('shot', o.idx, t.idx, h.x, h.y - 30, 0, 0.12, 0xffd23f);
    if (sim.skillHit(o, t, .27 * (1 + .25 * ((h.data.level ?? 1) - 1)), { canCrit: false, knock: 40, tick: true })) {
      const s = sim.status(t, 'slow');
      sim.applyStatus(t, { kind: 'slow', duration: 3, value: Math.min(0.3, (s?.value ?? 0) + 0.05) }, o.idx);
    }
  },
  special: {
    castTime: 0.6,
    cast(sim, f) {
      f.kit.mechUntil = sim.t + 6;
      sim.applyStatus(f, { kind: 'fortify', duration: 6 }, f.idx);
      sim.applyStatus(f, { kind: 'superArmor', duration: 6 }, f.idx);
      sim.fx('burst', f.idx, f.idx, f.x, f.y, 0, 0.6, 0x9aa3ad);
    },
  },
};
function scrap(sim: Sim, f: Fighter) {
  // scrap upgrades a standing turret first (up to level 3), then goes to repairs
  const turret = mine(sim, f, 'turret')[0];
  if (turret && (turret.data.level ?? 1) < 3) {
    turret.data.level = (turret.data.level ?? 1) + 1;
    sim.note(f, `TURRET LV${turret.data.level}`, 0xffd23f);
    return;
  }
  f.kit.scrap = (f.kit.scrap ?? 0) + 1;
  if (f.kit.scrap >= 4 && triggerPassive(f, sim.t)) {
    f.kit.scrap = 0;
    const allies = sim.alliesOf(f);
    const low = allies.reduce((m, a) => (a.hp / a.maxHp < m.hp / m.maxHp ? a : m), f);
    sim.note(low, 'REPAIRED', 0x9aa3ad);
    sim.heal(low, pct(low, 0.06));
  }
}

// ------------------------------------------------------------------ Engineer
const engineer: Kit = {
  markBonus: 1.25,
  onLanded(sim, a, b) {
    a.kit.measure = (a.kit.measure ?? 0) + 1;
    if (a.kit.measure >= 3) {
      a.kit.measure = 0;
      sim.applyStatus(b, { kind: 'mark', duration: 4 }, a.idx);
    }
  },
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => within(sim, f, foe, 420),
    cast(sim, f, foe) {
      if (!foe) return;
      // the beam lands where the foe IS now; the bounce decides if it's still there in 0.8 s
      const spot = { x: foe.x, y: foe.y };
      sim.spawnHazard({ kind: 'beam', owner: f.idx, x: spot.x, y: spot.y, vx: 0, vy: 0, r: 64, life: 0.8 });
    },
  },
  hazardTick(sim, h) {
    if (h.kind !== 'beam' || h.data.landed || h.age + DT < h.life) return;
    const o = sim.fighters[h.owner];
    sim.fx('drop', o.idx, o.idx, h.x, h.y, 0, 0.01, 0x9aa3ad, 'dust');
    let hit = false;
    for (const e of sim.enemiesOf(o)) if (near(e, h, h.r + e.def.radius * 0.5)) {
      hit = true;
      sim.skillHit(o, e, 2.35, { stun: 1, knock: 100, dir: { x: 0, y: 1 } });
      sim.applyStatus(e, { kind: 'mark', duration: 4 }, o.idx);
    }
    // a beam that lands on nothing stays put as a solid girder for 4 s
    if (!hit) {
      h.data.landed = 1;
      h.solid = true;
      h.r = 40;
      h.life = h.age + 4;
    }
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      sim.applyStatus(foe, { kind: 'slow', duration: .85, value: .35 }, f.idx);
      sim.fx('burst', f.idx, foe.idx, foe.x, foe.y, 0, .85, 0x3a86ff);
      // three marked charges blow in sequence
      const at = { x: foe.x, y: foe.y };
      delayedBlast(sim, f, clampArena(sim, at.x - 60, at.y), .85, 80, .9, { pierce: .5, knock: 120, canCrit: false }, 0x3a86ff);
      delayedBlast(sim, f, clampArena(sim, at.x + 60, at.y), 1, 80, .9, { pierce: .5, knock: 120, canCrit: false }, 0x3a86ff);
      delayedBlast(sim, f, at, 1.15, 110, 1.9, { pierce: .5, knock: 400 }, 0x3a86ff);
    },
  },
};

// ------------------------------------------------------------------ Pilot
const pilot: Kit = {
  tick(sim, f) {
    f.kit.calm = (f.kit.calm ?? 0) + DT;
    if (f.kit.calm >= (f.def.passive.cooldown ?? 7) && !sim.has(f, 'airborne')) sim.applyStatus(f, { kind: 'airborne', duration: 99 }, f.idx);
  },
  onDamaged(_sim, f) {
    f.kit.calm = 0;
  },
  active: {
    castTime: 0.5,
    canCast: (sim, f, foe) => within(sim, f, foe, 460),
    cast(sim, f) {
      volley(sim, f, 3, 0.15, (t) => {
        sim.fx('shot', f.idx, t.idx, t.x, t.y, 0, 0.18, 0xffb347, 'fire');
        sim.skillHit(f, t, 0.78, { dodgeable: true, knock: 90, statuses: [{ kind: 'blind', duration: 1.5 }] });
      });
    },
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      const dir = foe.x > sim.arenaSize / 2 ? -1 : 1;
      sim.fx('truck', f.idx, foe.idx, foe.x, foe.y - 220, dir > 0 ? 0 : Math.PI, 1.2, 0x7b4a2a);
      const y = foe.y;
      const start = foe.x;
      for (const [i, offset] of [-110, 0, 110].entries()) {
        const p = clampArena(sim, start + dir * offset, y);
        const delay = .32 + i * .24;
        sim.fx('drop', f.idx, foe.idx, p.x, p.y, 0, delay, 0xff8a2a, 'bomb');
        delayedBlast(sim, f, p, delay, 70, i === 1 ? 1.6 : 1.1, {
          knock: 85, canCrit: false, statuses: [{ kind: 'burn', duration: 3 }],
        }, 0xff8a2a);
      }
    },
  },
};

// ------------------------------------------------------------------ Merchant
const merchant: Kit = {
  onLanded: (sim, a) => earn(sim, a),
  onDamaged: (sim, f) => earn(sim, f),
  active: {
    castTime: 0.35,
    canCast: (sim, f, foe) => inReach(sim, f, foe, 1.5),
    cast(sim, f, foe) {
      if (!foe) return;
      const heads = sim.rng.chance(0.5);
      sim.note(f, heads ? 'HEADS!' : 'TAILS', 0xffd23f);
      sim.fx('shot', f.idx, foe.idx, foe.x, foe.y, 0, 0.2, 0xffd23f, 'coins');
      if (heads) sim.skillHit(f, foe, 2.15, { dodgeable: true });
      else if (sim.skillHit(f, foe, 1.1, { dodgeable: true })) {
        const buff = foe.statuses.find((s) => ['spicy', 'hearty', 'light', 'shield', 'haste', 'empower', 'fortify'].includes(s.kind));
        if (buff) {
          foe.statuses = foe.statuses.filter((s) => s !== buff);
          f.statuses.push({ ...buff, sourceIdx: f.idx });
          sim.note(f, 'STOLEN!', 0xffd23f);
        }
      }
    },
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      const gold = Math.min(20, Math.max(8, f.kit.gold ?? 0));
      f.kit.gold = 0;
      // coins rain on the rival: one hit per ~2.5 coins, the same total as one big hit
      const n = Math.min(8, Math.max(3, Math.round(gold / 2.5)));
      volley(sim, f, n, .12, (t, i) => {
        sim.fx('shot', f.idx, t.idx, t.x, t.y, 0, .12, 0xffd23f, 'coins');
        sim.skillHit(f, t, .16 * gold / n, { knock: i === n - 1 ? 300 : 40, canCrit: false });
      });
      sim.after(.12 * n, () => {
        if (!sim.alive(f)) return;
        sim.fx('burst', f.idx, f.idx, f.x, f.y, 0, .6, 0x6dff9a, 'potion');
        sim.heal(f, pct(f, .07 + .004 * gold));
      });
    },
  },
};
function earn(sim: Sim, f: Fighter) {
  f.kit.gold = (f.kit.gold ?? 0) + 1;
  f.kit.bank = (f.kit.bank ?? 0) + 1;
  if (f.kit.bank < 10 || !sim.alive(f)) return;
  f.kit.bank = 0;
  const roll = sim.rng.next();
  const foe = sim.foeOf(f);
  if (roll < 0.34) {
    sim.note(f, 'BOUGHT: POTION', 0x6dff9a);
    sim.fx('burst', f.idx, f.idx, f.x, f.y, 0, 0.6, 0x6dff9a, 'potion');
    sim.heal(f, pct(f, 0.08));
  } else if (roll < 0.67 && foe) {
    sim.note(f, 'BOUGHT: BOMB', 0xff8a2a);
    sim.fx('bomb', f.idx, foe.idx, foe.x, foe.y);
    sim.skillHit(f, foe, 1.2, { knock: 200, canCrit: false });
  } else {
    sim.note(f, 'BOUGHT: WHETSTONE', 0xd8e0ea);
    sim.applyStatus(f, { kind: 'empower', duration: 6, value: 0.15 }, f.idx);
  }
}

// ------------------------------------------------------------------ Waiter
const waiter: Kit = {
  evasionBonus: () => 0.1,
  onParryOrDodge(_sim, f) {
    f.kit.crit = 1;
  },
  forceCrit(_sim, f) {
    if (!f.kit.crit) return false;
    f.kit.crit = 0;
    return true;
  },
  active: {
    castTime: 0.3,
    canCast: (sim, f, foe) => within(sim, f, foe, 480),
    cast(sim, f, foe) {
      if (!foe) return;
      const a = angleTo(f, foe);
      sim.spawnHazard({ kind: 'tray', owner: f.idx, x: f.x, y: f.y, vx: dcos(a) * 700, vy: dsin(a) * 700, r: 20, life: 2.5, data: { bounces: 3, hits: 3 } });
    },
  },
  hazardTick(sim, h) {
    if (h.kind !== 'tray') return;
    // each wall bounce speeds the tray up 15%
    if (h.x < h.r || h.x > sim.arenaSize - h.r) { h.vx = -h.vx * 1.15; h.vy *= 1.15; h.x = Math.max(h.r, Math.min(sim.arenaSize - h.r, h.x)); h.data.bounces--; }
    if (h.y < h.r || h.y > sim.arenaSize - h.r) { h.vy = -h.vy * 1.15; h.vx *= 1.15; h.y = Math.max(h.r, Math.min(sim.arenaSize - h.r, h.y)); h.data.bounces--; }
    if (h.data.bounces < 0 || h.data.hits <= 0) { h.dead = true; return; }
    const o = sim.fighters[h.owner];
    if ((h.data.cool ?? 0) > h.age) return;
    for (const e of sim.enemiesOf(o)) if (near(e, h, h.r + e.def.radius)) {
      h.data.cool = h.age + 0.3;
      h.data.hits--;
      sim.skillHit(o, e, 0.75, { dodgeable: true, knock: 150, statuses: [{ kind: 'slow', duration: 1.5, value: 0.15 }] });
      // ricochet off the target toward its other side
      h.vx = -h.vx;
      h.vy = -h.vy;
    }
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      // the plate tower is stacked over the rival first (warning), then topples
      if (foe) sim.warnArea(f, foe.x, foe.y, 70, .4);
      volley(sim, f, 6, .22, (t, i) => {
        sim.fx('shot', f.idx, t.idx, t.x, t.y, 0, 0.15, 0xffffff, i === 5 ? 'potion' : 'tray');
        if (within(sim, f, t, 295)) sim.skillHit(f, t, i === 5 ? 1.25 : .51, {
          knock: i === 5 ? 200 : 40, canCrit: false, statuses: i === 5 ? [{ kind: 'burn', duration: 3 }] : [],
        });
      }, 0.4);
    },
  },
};

// ------------------------------------------------------------------ Cleaner
const cleaner: Kit = {
  tick(sim, f) {
    f.kit.tidy = (f.kit.tidy ?? 0) + DT;
    if (f.kit.tidy >= (f.def.passive.cooldown ?? 6)) {
      f.kit.tidy = 0;
      const d = f.statuses.find((s) => ['poison', 'burn', 'bleed', 'slow', 'wet', 'blind', 'root', 'silence', 'disarm', 'weaken', 'armorBreak', 'confuse', 'charm', 'glitch', 'mark'].includes(s.kind));
      if (d) {
        f.statuses = f.statuses.filter((s) => s !== d);
        sim.emit({ type: 'cleanse', b: f.idx });
        // the mop leaves a small wet patch where she stood
        sim.spawnHazard({ kind: 'zone', owner: f.idx, x: f.x, y: f.y, vx: 0, vy: 0, r: 55, life: 2, data: { type: 5 } });
      }
    }
  },
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => within(sim, f, foe, 300),
    cast(sim, f) {
      sim.spawnHazard({ kind: 'zone', owner: f.idx, x: f.x, y: f.y, vx: 0, vy: 0, r: 115, life: 5.5, data: { type: 0 } });
    },
  },
  hazardTick(sim, h) {
    if (h.kind !== 'zone') return;
    zoneTick(sim, h);
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      sim.cleanse(f);
      if (!foe) return;
      sim.fx('stream', f.idx, foe.idx, f.x, f.y, angleTo(f, foe), 0.4);
      if (within(sim, f, foe, 260) && sim.skillHit(f, foe, 1.6, { knock: 120, canCrit: false,
        statuses: [{ kind: 'poison', duration: 4, stacks: 3 }] })) {
        sim.dispel(foe);
        // a slippery bleach slick where the spray landed
        sim.spawnHazard({ kind: 'zone', owner: f.idx, x: foe.x, y: foe.y, vx: 0, vy: 0, r: 80, life: 3, data: { type: 0 } });
      }
    },
  },
};

/** Floor zones: 0 wet floor (Cleaner), 1 acid (Scientist), 2–4 paint red/blue/yellow (Artist), 5 puddle (soaks), 6 skid mark (slows), 7 hardening caramel (Pastry Sculptor, slows harder). */
export function zoneTick(sim: Sim, h: Hazard) {
  const o = sim.fighters[h.owner];
  h.data.tick = (h.data.tick ?? 0) - DT;
  const pulse = h.data.tick <= 0;
  if (pulse) h.data.tick = 0.5;
  for (const e of sim.enemiesOf(o)) {
    if (!near(e, h, h.r)) continue;
    switch (h.data.type) {
      case 0:
        sim.applyStatus(e, { kind: 'slow', duration: 0.6, value: 0.3 }, o.idx);
        if (pulse && sim.rng.chance(0.3)) {
          sim.note(e, 'SLIP!', 0x6fc3ff);
          sim.applyStun(e, 0.5);
        }
        break;
      case 5:
        sim.applyStatus(e, { kind: 'wet', duration: 2 }, o.idx);
        break;
      case 6:
        sim.applyStatus(e, { kind: 'slow', duration: 0.6, value: 0.3 }, o.idx);
        break;
      case 7:
        sim.applyStatus(e, { kind: 'slow', duration: 0.6, value: 0.45 }, o.idx);
        break;
      case 1:
        sim.applyStatus(e, { kind: 'armorBreak', duration: 0.6, value: 0.25 }, o.idx);
        if (pulse) sim.applyStatus(e, { kind: 'poison', duration: 4 }, o.idx);
        break;
      default:
        if (!pulse) break;
        sim.skillHit(o, e, 0.27, { canCrit: false, knock: 30, tick: true });
        if (h.data.type === 2) sim.applyStatus(e, { kind: 'burn', duration: 2 }, o.idx);
        if (h.data.type === 3) sim.applyStatus(e, { kind: 'slow', duration: 1, value: 0.2 }, o.idx);
        if (h.data.type === 4) sim.stagger(e, 0.2);
    }
  }
}

// ------------------------------------------------------------------ Tailor
const tailor: Kit = {
  onLanded: (sim, a, b) => thread(sim, a, b, 1),
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => within(sim, f, foe, 420),
    cast(sim, f) {
      volley(sim, f, 5, 0.08, (t) => {
        sim.fx('shot', f.idx, t.idx, t.x, t.y, 0, 0.12, 0xdfe6ee, 'needle');
        if (sim.skillHit(f, t, 0.36, { dodgeable: true, canCrit: false, knock: 30, statuses: [{ kind: 'bleed', duration: 3.25 }] })) thread(sim, f, t, 1);
      });
    },
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      sim.applyStatus(foe, { kind: 'root', duration: 1.25 }, f.idx);
      // beat 1: four stitches pin the rival to the floor
      for (let i = 0; i < 4; i++) sim.afterCast(f, .1 + i * .12, () => {
        sim.fx('slashx', f.idx, foe.idx, foe.x, foe.y, i * 1.57, .1, 0xffca3a);
        if (within(sim, f, foe, 235)) sim.skillHit(f, foe, .15, { knock: 0, canCrit: false, tick: true });
      });
      // beat 2: snip
      sim.after(0.6, () => {
        if (within(sim, f, foe, 235)) sim.skillHit(f, foe, 1.8, { knock: 235, statuses: [{ kind: 'silence', duration: 1.4 }] });
      });
    },
  },
};
function thread(sim: Sim, a: Fighter, b: Fighter, n: number) {
  b.kit.thread = (b.kit.thread ?? 0) + n;
  a.kit.lastThread = Math.min(5, b.kit.thread);
  if (b.kit.thread >= 5) {
    b.kit.thread = 0;
    sim.note(b, 'TIED UP', 0xffca3a);
    sim.applyStatus(b, { kind: 'root', duration: 1 }, a.idx);
  }
}

// ------------------------------------------------------------------ Barber
const barber: Kit = {
  critBonus: (sim, f) => ((f.kit.comboT ?? 0) > sim.t ? 0.05 * Math.min(6, f.kit.combo ?? 0) : 0),
  onLanded(sim, a, _b, blocked) {
    if (blocked) return;
    a.kit.combo = (a.kit.comboT ?? 0) > sim.t ? (a.kit.combo ?? 0) + 1 : 1;
    a.kit.comboT = sim.t + 2;
  },
  onCrit(sim, a, b) {
    sim.applyStatus(b, { kind: 'bleed', duration: 3 }, a.idx);
  },
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => inReach(sim, f, foe, 1.3),
    cast(sim, f, foe) {
      if (!foe) return;
      sim.fx('stream', f.idx, foe.idx, f.x, f.y, angleTo(f, foe), 0.4);
      foe.statuses = foe.statuses.filter((s) => s.kind !== 'shield');
      sim.skillHit(f, foe, 1.1, { dodgeable: true, knock: 520 });
    },
  },
  special: {
    castTime: 0.5,
    cast(sim, f) {
      volley(sim, f, 5, 0.14, (t, i) => {
        sim.fx('slashx', f.idx, t.idx, t.x, t.y, i * 0.8, 0.15, 0xffffff);
        if (!within(sim, f, t, 195) || !sim.skillHit(f, t, i === 4 ? 1.2 : .6, { knock: 30, canCrit: false })) return;
        if (i === 4) {
          sim.note(t, 'BAD HAIR DAY', 0xe63946);
          sim.applyStatus(t, { kind: 'blind', duration: 2 }, f.idx);
          sim.applyStatus(t, { kind: 'weaken', duration: 5, value: .25 }, f.idx);
        }
      });
    },
  },
};

// ------------------------------------------------------------------ Doctor
const doctor: Kit = {
  healMul: 1.15,
  strikeBonus: (_sim, a, b) => (b.kit.diagnosedBy === a.idx + 1 ? 1.1 : 1),
  onLanded(sim, a, b, blocked) {
    if (blocked) return;
    a.kit.dx = (a.kit.dx ?? 0) + 1;
    if (a.kit.dx % 3 !== 0) return;
    // a red X on the weak spot: the next hit on it is a guaranteed crit
    a.kit.dxReady = 1;
    b.kit.diagnosedBy = a.idx + 1;
    sim.note(b, 'DIAGNOSED', 0x4ea8de);
  },
  forceCrit(_sim, f) {
    if (!f.kit.dxReady) return false;
    f.kit.dxReady = 0;
    return true;
  },
  active: {
    castTime: 0.35,
    canCast: (sim, f, foe) => inReach(sim, f, foe, 1.2),
    cast(sim, f, foe) {
      if (!foe) return;
      sim.fx('shot', f.idx, foe.idx, foe.x, foe.y, 0, 0.22, 0x9fd8ff, 'needle');
      if (sim.skillHit(f, foe, 0.75, { dodgeable: true, knock: 60 }))
        sim.applyStatus(foe, { kind: 'sleep', duration: foe.kit.diagnosedBy === f.idx + 1 ? 1.4 : 1 }, f.idx);
    },
  },
  special: {
    castTime: 0.6,
    // Precision Surgery: three incision points are marked, then three scalpel cuts, each healing the Doctor
    cast(sim, f, foe) {
      if (!foe) return;
      sim.warnArea(f, foe.x, foe.y, 60, .5);
      sim.note(foe, 'INCISION', 0x4ea8de);
      sim.applyStatus(f, { kind: 'invuln', duration: .75 }, f.idx); // scrubbed in: focused on the operation
      volley(sim, f, 3, .25, (t, i) => {
        sim.fx('slashx', f.idx, t.idx, t.x, t.y, i * 1.1, .15, 0x9fd8ff);
        if (within(sim, f, t, 280) && sim.skillHit(f, t, 1.15, { knock: 40, canCrit: false, statuses: [{ kind: 'bleed', duration: 3 }] }))
          sim.heal(f, pct(f, .05));
      }, .5);
    },
  },
};

// ------------------------------------------------------------------ Scientist
const HYPO: StatusKind[] = ['poison', 'slow', 'weaken'];
const MONSTER_RADIUS = 28;
const MONSTER_REACH = 47;
const MONSTER_WINDUP = .3;
const hasMonster = (sim: Sim, f: Fighter) =>
  sim.hazards.some(h => h.kind === 'scientist-monster' && h.owner === f.idx && !h.dead);

const scientist: Kit = {
  init(sim, f) { f.kit.nextHypo = Math.floor(sim.rng.next() * 3) + 1; },
  onLanded(sim, a, b) {
    const k = (a.kit.nextHypo ?? 1) - 1;
    a.kit.nextHypo = Math.floor(sim.rng.next() * 3) + 1;
    const confirmed = a.kit.lastHypo === k + 1;
    a.kit.lastHypo = k + 1;
    const dur = confirmed ? 6 : 3;
    if (confirmed) sim.note(b, 'CONFIRMED!', 0x80ffdb);
    sim.applyStatus(b, { kind: HYPO[k], duration: dur, value: HYPO[k] === 'slow' ? 0.2 : 0.15 }, a.idx);
  },
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => within(sim, f, foe, 420),
    cast(sim, f, foe) {
      if (!foe) return;
      const { x, y } = foe;
      sim.fx('drop', f.idx, foe.idx, x, y, 0, .3, 0x80ff9a, 'flask');
      sim.afterCast(f, .3, () => {
        sim.spawnHazard({ kind: 'zone', owner: f.idx, x, y, vx: 0, vy: 0, r: 108, life: 4.5, data: { type: 1 } });
      });
    },
  },
  hazardTick(sim, h) {
    if (h.kind === 'zone') zoneTick(sim, h);
    if (h.kind !== 'scientist-monster' || h.age >= h.life) return;
    const owner = sim.fighters[h.owner];
    const enemies = sim.enemiesOf(owner).filter(rival => !sim.untargetable(rival));
    h.vx = h.vy = 0;
    if (h.data.hitAt) {
      if (sim.t < h.data.hitAt) return;
      h.data.hitAt = 0;
      h.data.strikeUntil = sim.t + .22;
      const target = enemies.find(rival => rival.idx === h.data.target);
      if (target && near(h, target, MONSTER_REACH + target.def.radius)) {
        sim.skillHit(owner, target, 1, { from: h, summonAttack: h.data.attack, canCrit: false, knock: 60 });
      }
      return;
    }
    if (h.age < .3 || sim.t < h.data.strikeUntil) return;
    let target: Fighter | undefined;
    let distance = Infinity;
    for (const rival of enemies) {
      const gap = dhypot(rival.x - h.x, rival.y - h.y);
      if (gap < distance || (gap === distance && target && rival.idx < target.idx)) {
        target = rival;
        distance = gap;
      }
    }
    if (!target) return;
    const heading = angleTo(h, target);
    h.data.heading = heading;
    const reach = MONSTER_REACH + target.def.radius;
    if (distance <= reach + 1) {
      if (sim.t >= h.data.nextSwing) {
        h.data.hitAt = sim.t + MONSTER_WINDUP;
        h.data.nextSwing = sim.t + 1.15;
        h.data.target = target.idx;
      }
      return;
    }
    const speed = Math.min(355, (distance - reach) / DT);
    const next = clampArena(sim, h.x + dcos(heading) * speed * DT, h.y + dsin(heading) * speed * DT, h.r);
    h.vx = (next.x - h.x) / DT;
    h.vy = (next.y - h.y) / DT;
  },
  special: {
    castTime: 0.7,
    canCast: (sim, f) => !hasMonster(sim, f),
    cast(sim, f, foe) {
      if (hasMonster(sim, f)) return;
      const heading = foe ? angleTo(f, foe) : 0;
      const at = clampArena(sim, f.x - dsin(heading) * 64, f.y + dcos(heading) * 64, MONSTER_RADIUS);
      const hp = f.maxHp * .25;
      sim.spawnHazard({
        kind: 'scientist-monster', owner: f.idx, ...at, vx: 0, vy: 0, r: MONSTER_RADIUS, life: 7,
        data: { heading, hp, maxHp: hp, attack: sim.atkOf(f), hitAt: 0, strikeUntil: 0, nextSwing: sim.t + .3 },
      });
      sim.fx('burst', f.idx, f.idx, at.x, at.y, 0, .45, 0x80ff9a);
      sim.note(f, 'IT LIVES!', 0x80ff9a);
    },
  },
};

// ------------------------------------------------------------------ Teacher
const teacher: Kit = {
  skillTakenMul(_sim, f, from) {
    // learns each opponent's skills: 10% less per time hit by them, max 30%
    const key = `learn${from.idx}`;
    const n = f.kit[key] ?? 0;
    f.kit[key] = Math.min(3, n + 1);
    f.kit.notes = Math.max(f.kit.notes ?? 0, f.kit[key]);
    return 1 - 0.1 * n;
  },
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => within(sim, f, foe, 420),
    cast(sim, f, foe) {
      if (!foe) return;
      sim.fx('shot', f.idx, foe.idx, foe.x, foe.y, 0, 0.2, 0xffffff);
      if (!sim.skillHit(f, foe, 1.05, { dodgeable: true, knock: 120 })) return;
      // a quiz card: the rival is confused unless it answers by landing a hit on Elias within 1 s
      sim.note(foe, 'POP QUIZ!', 0xffffff);
      f.kit.quizOn = foe.idx + 1;
      f.kit.quizT = sim.t + 1;
      f.kit.quizHp = f.hp;
    },
  },
  tick(sim, f) {
    if (!f.kit.quizOn) return;
    if (f.hp < (f.kit.quizHp ?? f.hp)) { // answered
      f.kit.quizOn = 0;
      return;
    }
    if (sim.t < (f.kit.quizT ?? 0)) return;
    const foe = sim.fighters[f.kit.quizOn - 1];
    f.kit.quizOn = 0;
    if (foe && sim.alive(foe)) {
      sim.note(foe, 'WRONG ANSWER', 0xffffff);
      sim.applyStatus(foe, { kind: 'confuse', duration: 1.65 }, f.idx);
    }
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      // beat 1: a desk and chalkboard drop around the rival; beat 2: locked in place
      sim.fx('drop', f.idx, foe.idx, foe.x, foe.y, 0, 0.3, 0x2a9d8f);
      const at = { x: foe.x, y: foe.y };
      sim.warnArea(f, at.x, at.y, 70, .3);
      sim.afterCast(f, .3, () => {
        if (!sim.alive(foe) || !stillMarked(at, 70, foe)) return;
        sim.applyStatus(foe, { kind: 'root', duration: 3 }, f.idx);
        sim.applyStatus(foe, { kind: 'silence', duration: 3 }, f.idx);
        foe.activeCd = Math.max(foe.activeCd, 4.5);
        sim.note(foe, 'DETENTION', 0x2a9d8f);
      });
    },
  },
};

// ------------------------------------------------------------------ Programmer
const programmer: Kit = {
  tick(_sim, f) {
    // remember HP for the rewind (sampled every 0.25 s, keep 2 s)
    f.kit.histT = (f.kit.histT ?? 0) + DT;
    if (f.kit.histT >= 0.25) {
      f.kit.histT = 0;
      for (let i = 7; i > 0; i--) f.kit[`h${i}`] = f.kit[`h${i - 1}`] ?? f.hp;
      f.kit.h0 = f.hp;
    }
  },
  onDamaged(sim, f, dmg) {
    if (dmg <= f.maxHp * 0.1 || (f.kit.undoT ?? -99) > sim.t - (f.def.passive.cooldown ?? 30) || f.hp <= 0) return;
    f.kit.undoT = sim.t;
    const back = f.kit.h7 ?? f.maxHp;
    if (back > f.hp) {
      sim.fx('rewind', f.idx, f.idx, f.x, f.y, 0, 0.6, 0x4cc9f0);
      sim.note(f, 'CTRL+Z', 0x4cc9f0);
      f.hp = Math.min(f.maxHp, back);
    }
  },
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => within(sim, f, foe, 420),
    cast(sim, f, foe) {
      if (!foe) return;
      // the bug crawls to the rival before it bites
      sim.fx('shot', f.idx, foe.idx, foe.x, foe.y, 0, 0.35, 0x4cc9f0);
      sim.afterCast(f, .3, () => {
        if (!sim.alive(foe) || !within(sim, f, foe, 520)) return;
        if (sim.skillHit(f, foe, 1.25, { dodgeable: true, knock: 80 })) {
          foe.activeCd += 2;
          sim.applyStatus(foe, { kind: 'glitch', duration: 3.4 }, f.idx);
        }
      });
    },
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      sim.fx('burst', f.idx, foe.idx, foe.x, foe.y, 0, 0.6, 0x3a86ff);
      sim.note(foe, 'BLUE SCREEN', 0x3a86ff);
      sim.dispel(foe);
      sim.applyStun(foe, 1.35);
      // beat 2: Theo reboots with a speed boost
      sim.after(.5, () => { if (sim.alive(f)) sim.applyStatus(f, { kind: 'haste', duration: 3.5 }, f.idx); });
    },
  },
};

// ------------------------------------------------------------------ Accountant
const accountant: Kit = {
  onDamaged(_sim, f, dmg) {
    f.kit.debt = (f.kit.debt ?? 0) + dmg * 0.15;
  },
  tick(sim, f) {
    f.kit.payT = (f.kit.payT ?? 0) + DT;
    if (f.kit.payT < (f.def.passive.cooldown ?? 6)) return;
    f.kit.payT = 0;
    const foe = sim.foeOf(f);
    const owed = (f.kit.debt ?? 0) * 1.5;
    if (!foe || owed < 1) return;
    f.kit.debt = 0;
    sim.fx('shot', f.idx, foe.idx, foe.x, foe.y, 0, 0.2, 0x43aa8b, 'coins');
    sim.note(foe, 'INTEREST DUE', 0x43aa8b);
    sim.trueDamage(f, foe, owed);
  },
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => within(sim, f, foe, 420),
    cast(sim, f, foe) {
      if (!foe) return;
      const buffs = foe.statuses.filter((s) => ['spicy', 'hearty', 'light', 'shield', 'haste', 'empower', 'fortify', 'lifeSupport'].includes(s.kind));
      foe.statuses = foe.statuses.filter((s) => !buffs.includes(s));
      if (buffs.length) sim.note(foe, `TAXED ×${buffs.length}`, 0x43aa8b);
      sim.fx('shot', f.idx, foe.idx, foe.x, foe.y, 0, 0.2, 0x43aa8b);
      sim.skillHit(f, foe, 1.08 + 0.6 * buffs.length, { dodgeable: true });
    },
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      // beat 1: the FORECLOSED stamp; beat 2: the calculator slams down, scaled by the debt
      const debt = f.kit.debt ?? 0;
      f.kit.debt = 0;
      sim.note(foe, 'FORECLOSED', 0x43aa8b);
      const at = { x: foe.x, y: foe.y };
      sim.warnArea(f, at.x, at.y, 60, .4);
      sim.afterCast(f, .4, () => {
        if (!sim.alive(foe) || !stillMarked(at, 60, foe)) return;
        const amount = Math.min(foe.maxHp * .32, (foe.maxHp - foe.hp) * .22 + debt * 2);
        sim.fx('explosion', f.idx, foe.idx, foe.x, foe.y, 0, 0.6, 0x43aa8b);
        sim.trueDamage(f, foe, amount);
      });
    },
  },
};

// ------------------------------------------------------------------ Lawyer
const lawyer: Kit = {
  tick(sim, f) {
    if ((f.kit.objT ?? 0) <= sim.t && !f.kit.objReady) f.kit.objReady = 1;
  },
  mitigateSkill(sim, f, from) {
    if (!f.kit.objReady) return false;
    f.kit.objReady = 0;
    f.kit.objT = sim.t + (f.def.passive.cooldown ?? 12);
    sim.note(f, 'OBJECTION!', 0xe9c46a);
    sim.applyStatus(from, { kind: 'silence', duration: 1 }, f.idx);
    return true;
  },
  onEnemyCast(sim, f, caster) {
    if ((f.kit.contemptUntil ?? 0) > sim.t && f.kit.contemptOn === caster.idx + 1) {
      f.kit.contemptUntil = 0;
      sim.note(caster, 'CONTEMPT!', 0xe9c46a);
      sim.skillHit(f, caster, 2.25, { knock: 200 });
    }
  },
  active: {
    castTime: 0.35,
    canCast: (sim, f, foe) => inReach(sim, f, foe, 1.3),
    cast(sim, f, foe) {
      if (!foe) return;
      sim.fx('slashx', f.idx, foe.idx, foe.x, foe.y, datan2(foe.y - f.y, foe.x - f.x), 0, 0xe9c46a);
      sim.fx('drop', f.idx, foe.idx, foe.x, foe.y, 0, 0.02, 0x8a5a2b, 'gavel');
      if (sim.skillHit(f, foe, 1.7, { dodgeable: true })) {
        f.kit.contemptUntil = sim.t + 4.5;
        f.kit.contemptOn = foe.idx + 1;
        sim.note(foe, 'ON TRIAL', 0xe9c46a);
      }
    },
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      const at = { x: foe.x, y: foe.y };
      const countDebuffs = () => foe.statuses.filter((s) => ['poison', 'burn', 'bleed', 'slow', 'wet', 'blind', 'root', 'silence', 'disarm', 'weaken', 'armorBreak', 'confuse', 'glitch', 'mark'].includes(s.kind)).length;
      sim.fx('drop', f.idx, foe.idx, at.x, at.y, 0, 0.3, 0x8a5a33, 'gavel');
      sim.warnArea(f, at.x, at.y, 60, .3);
      sim.after(0.3, () => {
        if (sim.alive(f) && stillMarked(at, 60, foe)) sim.skillHit(f, foe, 2 + .4 * Math.min(4, countDebuffs()), { stun: 1.1, knock: 200 });
      });
    },
  },
};

// ------------------------------------------------------------------ Police
const police: Kit = {
  blockBonus: 0.1,
  parryMul: 2,
  onBlock(_sim, f) { f.kit.bash = 1; },
  onParryOrDodge(_sim, f) { f.kit.bash = 1; },
  strikeBonus: (sim, a, b) => (b.kit.cuffedBy === a.idx + 1 && (b.kit.cuffT ?? 0) > sim.t ? 1.3 : 1),
  onLanded(sim, a, b, blocked) {
    if (blocked) return;
    if (b.kit.cuffedBy === a.idx + 1) b.kit.cuffT = 0; // the cuff mark is spent
    if (!a.kit.bash) return;
    a.kit.bash = 0;
    sim.note(b, 'SHIELD BASH', 0xc0c7d0);
    sim.stagger(b, .3, a.idx);
  },
  active: {
    castTime: 0.35,
    canCast: (sim, f, foe) => within(sim, f, foe, 320),
    cast(sim, f, foe) {
      if (!foe) return;
      sim.fx('shot', f.idx, foe.idx, foe.x, foe.y, 0, 0.2, 0xc0c7d0);
      if (sim.skillHit(f, foe, 0.9, { dodgeable: true, knock: 0 })) {
        sim.applyStatus(foe, { kind: 'root', duration: 1.5 }, f.idx);
        sim.applyStatus(foe, { kind: 'disarm', duration: 2 }, f.idx);
        foe.kit.cuffedBy = f.idx + 1;
        foe.kit.cuffT = sim.t + 5;
      }
    },
  },
  special: {
    castTime: 0.5,
    cast(sim, f) {
      sim.applyStatus(f, { kind: 'shield', duration: 6, value: pct(f, 0.2) }, f.idx);
      // a siren, then two officers rush in from both sides
      volley(sim, f, 2, 0.35, (t, i) => {
        sim.fx('ram', f.idx, t.idx, t.x, t.y, i ? 0 : Math.PI, 0.3);
        if (within(sim, f, t, 235)) sim.skillHit(f, t, i ? 1.45 : 1.25, {
          knock: i ? 380 : 160, dir: { x: i ? -1 : 1, y: 0 }, canCrit: false, stun: i ? 1.25 : 0,
        });
      }, 0.3);
    },
  },
};

// ------------------------------------------------------------------ Soldier
const soldier: Kit = {
  defMul: (_sim, f) => (f.hp / f.maxHp < 0.5 ? 1.2 : 1),
  damageTakenMul: (sim, f) => ((f.kit.sandbagUntil ?? 0) > sim.t ? .7 : 1),
  noSwing: (sim, f) => (f.kit.reloadUntil ?? 0) > sim.t,
  onAttackRelease(sim, a) {
    a.kit.shots = (a.kit.shots ?? 0) + 1;
    if (a.kit.shots >= 6) {
      a.kit.shots = 0;
      a.kit.reloadUntil = sim.t + 1.2;
      sim.note(a, 'RELOADING', 0xcfd8b0);
    }
  },
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => within(sim, f, foe, 420),
    cast(sim, f, foe) {
      if (!foe) return;
      const a = angleTo(f, foe);
      sim.spawnHazard({ kind: 'grenade', owner: f.idx, x: f.x, y: f.y, vx: dcos(a) * sim.dist(f, foe) / 0.6, vy: dsin(a) * sim.dist(f, foe) / 0.6, r: 98, life: 0.6 });
    },
  },
  hazardTick(sim, h) {
    if (h.kind !== 'grenade' || h.age + DT < h.life) return;
    const o = sim.fighters[h.owner];
    sim.fx('explosion', o.idx, o.idx, h.x, h.y, 0, 0.5, 0xff8a2a, 'fire');
    for (const e of sim.enemiesOf(o)) if (near(e, h, h.r + e.def.radius)) {
      const d = dhypot(e.x - h.x, e.y - h.y) || 1;
      sim.skillHit(o, e, 2.25, { knock: 520, dir: { x: (e.x - h.x) / d, y: (e.y - h.y) / d }, statuses: [{ kind: 'bleed', duration: 3.5 }] });
    }
  },
  special: {
    castTime: 0.5,
    cast(sim, f) {
      f.kit.shots = 0;
      f.kit.reloadUntil = 0;
      f.kit.sandbagUntil = sim.t + 3.3; // sandbags drop in front while he unloads
      sim.applyStatus(f, { kind: 'superArmor', duration: 4 }, f.idx);
      volley(sim, f, 8, .36, (t, i) => {
        f.kit.rifleVolleyUntil = sim.t + .14;
        sim.fx('shot', f.idx, t.idx, f.x, f.y, angleTo(f, t), .13, i === 7 ? 0xff9a3c : 0xfff1a8, i === 7 ? 'rifle-volley-heavy' : 'rifle-volley');
        if (within(sim, f, t, 310)) sim.skillHit(f, t, i === 7 ? 1.2 : .48, { knock: i === 7 ? 255 : 45, canCrit: false });
      }, 0.1);
    },
  },
};

// ------------------------------------------------------------------ Artist
const PAINT: StatusKind[] = ['burn', 'slow', 'burn'];
const artist: Kit = {
  onLanded(sim, a, b) {
    const c = (a.kit.color ?? 0) % 3;
    a.kit.color = c + 1;
    if (c === 0) sim.applyStatus(b, { kind: PAINT[0], duration: 2 }, a.idx);
    if (c === 1) sim.applyStatus(b, { kind: 'slow', duration: 2, value: 0.2 }, a.idx);
    if (c === 2) sim.stagger(b, 0.2);
    b.kit[`paint${c}`] = sim.t + 5;
    if ([0, 1, 2].every((i) => (b.kit[`paint${i}`] ?? 0) > sim.t)) {
      for (const i of [0, 1, 2]) b.kit[`paint${i}`] = 0;
      sim.note(b, 'MASTERPIECE!', 0xffd23f);
      sim.fx('burst', a.idx, b.idx, b.x, b.y, 0, 0.6, 0xe63946);
      sim.skillHit(a, b, 1.5, { knock: 220 });
    }
    // Living Canvas: the painted clone repeats each connecting swing at half power
    if ((a.kit.cloneUntil ?? 0) > sim.t && (a.kit.cloneFrom ?? 0) <= sim.t && !a.kit.echoing) {
      a.kit.echoing = 1;
      sim.after(0.2, () => {
        a.kit.echoing = 0;
        if (sim.alive(a) && sim.alive(b) && within(sim, a, b, 295)) {
          sim.fx('clone', a.idx, b.idx, a.x, a.y, 0, .3, 0xe63946);
          sim.skillHit(a, b, .65, { canCrit: false, knock: 60, tick: true });
        }
      });
    }
  },
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => within(sim, f, foe, 300),
    cast(sim, f) {
      const c = (f.kit.color ?? 0) % 3;
      sim.spawnHazard({ kind: 'zone', owner: f.idx, x: f.x, y: f.y, vx: 0, vy: 0, r: 100, life: 3.5, data: { type: 2 + c } });
    },
  },
  hazardTick(sim, h) {
    if (h.kind === 'zone') zoneTick(sim, h);
  },
  special: {
    castTime: 0.6,
    cast(sim, f) {
      // beat 1: painted stroke by stroke (0.5 s); beat 2: the copy fights for 6 s
      f.kit.cloneFrom = sim.t + .5;
      f.kit.cloneUntil = sim.t + 6.5;
      sim.fx('clone', f.idx, f.idx, f.x, f.y, 0, 6.5, 0xe63946);
      sim.note(f, 'LIVING CANVAS', 0xe63946);
    },
  },
};

// ------------------------------------------------------------------ Musician
const BEAT = 0.5;
const onBeat = (sim: Sim) => {
  const ph = sim.t % BEAT;
  return ph < 0.12 || ph > BEAT - 0.12;
};
const musician: Kit = {
  strikeBonus: (sim) => (onBeat(sim) ? 1.3 : 1),
  tick(sim, f) {
    const beat = Math.floor(sim.t / BEAT);
    if (beat === f.kit.lastBeat) return;
    f.kit.lastBeat = beat;
    if (beat % Math.round((f.def.passive.cooldown ?? 4) / BEAT) === 0) {
      for (const a of sim.alliesOf(f)) sim.heal(a, pct(a, 0.04));
      sim.fx('shockwave', f.idx, f.idx, f.x, f.y, 0, 0.3, 0x6dff9a);
    }
    if ((f.kit.encoreUntil ?? 0) > sim.t) {
      const accent = beat % 4 === 0;
      if (accent) sim.fx('shockwave', f.idx, f.idx, f.x, f.y, 0, .3, 0xef233c);
      for (const rival of sim.enemiesOf(f)) {
        if (!within(sim, f, rival, accent ? 230 : 175)) continue;
        if (!accent) sim.fx('shot', f.idx, rival.idx, rival.x, rival.y, 0, .12, 0xef233c);
        sim.skillHit(f, rival, accent ? .58 : .19, { knock: accent ? 120 : 20, canCrit: false, tick: true });
      }
    }
  },
  active: {
    castTime: 0.4,
    canCast: (sim, f, foe) => within(sim, f, foe, 260),
    cast(sim, f) {
      sim.fx('shockwave', f.idx, f.idx, f.x, f.y, 0, 0.5, 0xef233c);
      for (const rival of sim.enemiesOf(f)) if (within(sim, f, rival, 280)) sim.skillHit(f, rival, 1.55, { dodgeable: true, knock: 480, statuses: [{ kind: 'silence', duration: 1.1 }] });
    },
  },
  special: {
    castTime: 0.5,
    cast(sim, f, foe) {
      if (!foe) return;
      sim.applyStatus(foe, { kind: 'charm', duration: 2 }, f.idx);
      f.kit.encoreUntil = sim.t + 6;
      sim.note(f, 'ENCORE!', 0xef233c);
      // the dance ends on a final chord that blasts the rival back
      sim.after(2, () => {
        if (!sim.alive(f)) return;
        sim.fx('shockwave', f.idx, f.idx, f.x, f.y, 0, .4, 0xef233c);
        for (const rival of sim.enemiesOf(f)) if (within(sim, f, rival, 260)) sim.skillHit(f, rival, .6, { knock: 480, canCrit: false });
      });
    },
  },
};

// ------------------------------------------------------------------ Athlete
const athlete: Kit = {
  rhythmMul: (sim, f) => 1 + 0.05 * ((f.kit.warmT ?? 0) > sim.t ? Math.min(6, f.kit.warm ?? 0) : 0),
  onLanded(sim, a, _b, blocked) {
    if (blocked) return;
    a.kit.warm = (a.kit.warmT ?? 0) > sim.t ? (a.kit.warm ?? 0) + 1 : 1;
    a.kit.warmT = sim.t + 3;
  },
  active: {
    castTime: 0.3,
    canCast: (sim, f, foe) => within(sim, f, foe, 480),
    cast(sim, f, foe) {
      if (!foe) return;
      const a = angleTo(f, foe);
      const streak = (f.kit.warmT ?? 0) > sim.t ? Math.min(2, Math.floor((f.kit.warm ?? 0) / 3)) : 0;
      sim.spawnHazard({ kind: 'ball', owner: f.idx, x: f.x, y: f.y, vx: dcos(a) * 820, vy: dsin(a) * 820, r: 16, life: 2.5 + streak * .6, data: { bounces: 2 + streak, hits: 2 + streak } });
    },
  },
  hazardTick(sim, h) {
    if (h.kind !== 'ball') return;
    if (h.x < h.r || h.x > sim.arenaSize - h.r) { h.vx = -h.vx; h.x = Math.max(h.r, Math.min(sim.arenaSize - h.r, h.x)); h.data.bounces--; }
    if (h.y < h.r || h.y > sim.arenaSize - h.r) { h.vy = -h.vy; h.y = Math.max(h.r, Math.min(sim.arenaSize - h.r, h.y)); h.data.bounces--; }
    if (h.data.bounces < 0 || h.data.hits <= 0) { h.dead = true; return; }
    const o = sim.fighters[h.owner];
    if ((h.data.cool ?? 0) > h.age) return;
    for (const e of sim.enemiesOf(o)) if (near(e, h, h.r + e.def.radius)) {
      h.data.cool = h.age + 0.3;
      h.data.hits--;
      const d = dhypot(h.vx, h.vy) || 1;
      sim.skillHit(o, e, 0.85, { dodgeable: true, knock: 400, dir: { x: h.vx / d, y: h.vy / d } });
      h.vx = -h.vx;
      h.vy = -h.vy;
    }
  },
  special: {
    castTime: 0.5,
    cast(sim, f) {
      volley(sim, f, 3, 0.45, (t, i) => {
        sim.fx('shot', f.idx, t.idx, t.x, t.y, 0, 0.18, 0xffffff, 'ball');
        if (within(sim, f, t, 265) && sim.skillHit(f, t, i === 2 ? 2 : .95, {
          knock: i === 2 ? 325 : 110, canCrit: false, dir: { x: 0, y: -1 },
        }) && i === 2) sim.applyStun(t, .6, f.idx);
      }, 0.1);
    },
  },
};

export const KITS2: Record<string, Kit> = {
  farmer, builder, miner, welder, plumber, mechanic, engineer, pilot, merchant, waiter, cleaner, tailor,
  barber, doctor, scientist, teacher, programmer, accountant, lawyer, police, soldier, artist, musician, athlete,
};
