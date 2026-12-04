import { SR_FORM_KITS } from './kitsSrForms';
import { SR_SUMMON_KITS } from './kitsSrSummons';
import { SR_VESPER_KIT } from './kitsSrVesper';
import type { Kit } from './kits';
import { zoneTick } from './kits2';
import { triggerPassive } from './passive';
import { hasSig } from './signatures';
import type { Sim } from './sim';
import { DEBUFFS, type Fighter, type Hazard } from './types';
import { dcos, dsin, datan2, dhypot } from './dmath';

/**
 * S tier kits (docs/SKILL_REVAMP.md, S tier): each hero places its own objects, the three skills feed each other and
 * the specials run in 2–3 beats. Same rules as the other kits: actives can be dodged, specials can't, skills never
 * miss and can't be blocked. Texts and numbers: src/data/premium.ts.
 */

type Point = { x: number; y: number };
type Impact = Parameters<Sim['skillHit']>[3];
type Signature = 'rail' | 'lock' | 'plan' | 'light' | 'bloom' | 'gate' | 'lens' | 'glass' | 'beat' | 'clock' | 'mist'
  | 'map' | 'sound' | 'gem' | 'sugar';

const TAU = Math.PI * 2;
const direction = (a: Point, b: Point) => datan2(b.y - a.y, b.x - a.x);
const distance = (a: Point, b: Point) => dhypot(b.x - a.x, b.y - a.y);
const touches = (at: Point, b: Fighter, radius: number) => distance(at, b) <= radius + b.def.radius;
const unit = (angle: number) => ({ x: dcos(angle), y: dsin(angle) });
const clampTo = (s: Sim, p: Point, m = 40) => ({ x: Math.max(m, Math.min(s.arenaSize - m, p.x)), y: Math.max(m, Math.min(s.arenaSize - m, p.y)) });
const cue = (s: Sim, f: Fighter, b: Fighter, shape: Signature, at: Point, seconds = .34, active = false) =>
  s.fx(active ? 'premium-active' : 'premium', f.idx, b.idx, at.x, at.y, direction(f, b), seconds, f.def.accent, shape);
const stepTo = (s: Sim, f: Fighter, p: Point) => {
  const r = f.def.radius;
  f.x = f.px = Math.max(r, Math.min(s.arenaSize - r, p.x));
  f.y = f.py = Math.max(r, Math.min(s.arenaSize - r, p.y));
};
/** Step next to `b`, on the side at `angle` (seen from b). */
const besides = (s: Sim, f: Fighter, b: Fighter, angle: number) =>
  stepTo(s, f, { x: b.x + dcos(angle) * (b.def.radius + f.def.radius + 8), y: b.y + dsin(angle) * (b.def.radius + f.def.radius + 8) });
const mine = (s: Sim, f: Fighter, kind: Hazard['kind']) => s.hazards.filter((h) => h.owner === f.idx && h.kind === kind && !h.dead);
const expire = (h: Hazard) => { h.life = Math.min(h.life, h.age); };
const wrap = (a: number) => ((a % TAU) + TAU) % TAU;

/** Nearest point of segment a→b to p, with its distance and the along-segment share. */
function onSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  const q = { x: a.x + t * dx, y: a.y + t * dy };
  return { q, t, d: distance(p, q) };
}
/** Clip the infinite line through `p` at `angle` to the arena box. */
function arenaLine(s: Sim, p: Point, angle: number) {
  const u = unit(angle);
  let lo = -1e5, hi = 1e5;
  for (const [o, d] of [[p.x, u.x], [p.y, u.y]] as const) {
    if (Math.abs(d) < 1e-9) continue;
    const t1 = (0 - o) / d, t2 = (s.arenaSize - o) / d;
    lo = Math.max(lo, Math.min(t1, t2));
    hi = Math.min(hi, Math.max(t1, t2));
  }
  return { from: { x: p.x + u.x * lo, y: p.y + u.y * lo }, to: { x: p.x + u.x * hi, y: p.y + u.y * hi } };
}
function areaHit(s: Sim, f: Fighter, at: Point, radius: number, power: number, opts?: Impact) {
  return s.enemiesOf(f).filter((rival) => touches(at, rival, radius) && s.skillHit(f, rival, power, opts));
}
function laneHit(s: Sim, f: Fighter, from: Point, to: Point, width: number, power: number, opts?: Impact) {
  return s.enemiesOf(f).filter((rival) => onSegment(rival, from, to).d <= width + rival.def.radius && s.skillHit(f, rival, power, opts));
}
function coneHit(s: Sim, f: Fighter, heading: number, reach: number, power: number, opts?: Impact) {
  return s.enemiesOf(f).filter((rival) => touches(f, rival, reach) && dcos(direction(f, rival) - heading) >= .62 && s.skillHit(f, rival, power, opts));
}
const lane = (s: Sim, f: Fighter, from: Point, to: Point, width: number, duration: number, impact: boolean) =>
  s.emit({ type: 'skillLane', a: f.idx, from, to, width, duration, impact });

// ------------------------------------------------------------------ Reina · Train Conductor
const POST_LANE = 520, POST_WIDTH = 46;
const postEnd = (h: Hazard) => ({ x: h.x + dcos(h.data.angle) * POST_LANE, y: h.y + dsin(h.data.angle) * POST_LANE });
const inPostLane = (h: Hazard, b: Fighter, slack = 0) => onSegment(b, h, postEnd(h)).d <= POST_WIDTH + b.def.radius + slack;
const trainConductor: Kit = {
  // Timetable: the departure board counts down (passive cooldown); on departure the next clean hit blows the whistle
  onLanded(s, f, b, blocked) {
    if (blocked || !s.alive(b) || !triggerPassive(f, s.t)) return;
    const u = unit(direction(f, b));
    b.vx += u.x * 340; b.vy += u.y * 340;
    s.applyStatus(b, { kind: 'slow', value: .3, duration: hasSig(f, 'all-aboard') ? 2 : 1.5 }, f.idx);
    s.note(b, 'WHISTLE!', 0xf9bb58);
    cue(s, f, b, 'rail', b, .3, true);
  },
  active: {
    castTime: .32,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 460,
    cast(s, f, b) {
      if (!b) return;
      for (const old of mine(s, f, 'signal-post')) expire(old);
      const at = clampTo(s, { x: f.x + dcos(direction(f, b)) * 40, y: f.y + dsin(direction(f, b)) * 40 });
      cue(s, f, b, 'rail', at, .34, true);
      s.spawnHazard({ kind: 'signal-post', owner: f.idx, ...at, vx: 0, vy: 0, r: 22, life: 8,
        data: { angle: direction(at, b), breakable: 1, hp: 3, red: 0, reds: 0 } });
    },
  },
  hazardTick(s, h) {
    if (h.kind !== 'signal-post') return;
    const f = s.fighters[h.owner];
    // the light: red 2 s, green 1 s, from 0.4 s after planting
    const phase = h.age - .4;
    h.data.red = phase >= 0 && phase % 3 < 2 ? 1 : 0;
    if (!h.data.red) return;
    const turnedRed = Math.floor(phase / 3) + 1 > h.data.reds;
    if (turnedRed) h.data.reds++;
    for (const rival of s.enemiesOf(f)) {
      if (!inPostLane(h, rival)) continue;
      s.applyStatus(rival, { kind: 'slow', value: .35, duration: .3 }, f.idx);
      if (turnedRed && s.skillHit(f, rival, .45, { dodgeable: true, knock: 0, canCrit: false })) s.note(rival, 'STOP!', 0xff3b30);
    }
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      const post = mine(s, f, 'signal-post')[0];
      const onPost = !!post && inPostLane(post, b, 60);
      const angle = onPost ? post.data.angle : direction(f, b);
      const { from, to } = arenaLine(s, onPost ? post : f, angle);
      const push = unit(angle);
      lane(s, f, from, to, 56, .9, false);
      s.note(f, 'ALL ABOARD!', 0xf9bb58);
      // a rival held at a red signal is rooted on the tracks before the engine arrives
      if (onPost) s.afterCast(f, .4, () => {
        if (!post.data.red || post.dead) return;
        for (const rival of s.enemiesOf(f)) if (inPostLane(post, rival)) s.applyStatus(rival, { kind: 'root', duration: .5 }, f.idx);
      });
      s.afterCast(f, .9, () => {
        lane(s, f, from, to, 56, .25, true);
        cue(s, f, b, 'rail', b, .4);
        for (const rival of laneHit(s, f, from, to, 56, 2.8, { knock: 520, dir: push })) {
          if (hasSig(f, 'all-aboard')) rival.rage = Math.max(0, rival.rage - 15);
        }
      });
      for (const at of [1.2, 1.45]) s.afterCast(f, at, () => laneHit(s, f, from, to, 56, .6, { knock: 240, dir: push }));
    },
  },
};

// ------------------------------------------------------------------ Aya · Locksmith
const picking = (s: Sim, f: Fighter) => !!f.kit.primed || ((f.kit.picks ?? 0) > 0 && (f.kit.pickUntil ?? 0) > s.t);
function setTumbler(s: Sim, f: Fighter, b: Fighter) {
  if (f.kit.tumblerOn !== b.idx) f.kit.tumblers = 0;
  f.kit.tumblerOn = b.idx;
  f.kit.tumblers = Math.min(3, (f.kit.tumblers ?? 0) + 1);
  f.kit.tumblerT = s.t;
  s.note(b, `TUMBLER ${f.kit.tumblers}/3`, 0xf7c859);
}
const locksmith: Kit = {
  tick(s, f) { if (f.kit.tumblers && s.t - (f.kit.tumblerT ?? 0) > 6) f.kit.tumblers = 0; },
  onParryOrDodge(s, f) { if (!f.kit.primed && triggerPassive(f, s.t)) { f.kit.primed = 1; s.note(f, 'PRIMED', 0xf7c859); } },
  swingUnblockable: (s, f) => picking(s, f),
  strikeBonus: (_s, f) => f.kit.primed ? 1.3 : 1,
  onLanded(s, f, b) {
    if (!picking(s, f)) return;
    if (f.kit.primed) f.kit.primed = 0;
    else f.kit.picks--;
    setTumbler(s, f, b);
  },
  active: {
    castTime: .28,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 155,
    cast(s, f, b) {
      if (!b) return;
      besides(s, f, b, direction(b, f) + .9);
      cue(s, f, b, 'lock', b, .34, true);
      f.kit.picks = 3;
      f.kit.pickUntil = s.t + 4;
      s.afterCast(f, .12, () => {
        if (s.alive(b) && touches(f, b, 130) && s.skillHit(f, b, 1, { knock: 60, dodgeable: !hasSig(f, 'master-key') })) setTumbler(s, f, b);
      });
    },
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      const at = { x: b.x, y: b.y };
      besides(s, f, b, direction(b, f));
      s.warnArea(f, at.x, at.y, 95, .6);
      cue(s, f, b, 'lock', at, .6);
      s.afterCast(f, .6, () => {
        for (const rival of s.enemiesOf(f)) if (touches(at, rival, 95)) {
          s.applyStatus(rival, { kind: 'root', duration: 1 }, f.idx);
          s.note(rival, 'BOLTED', 0xf7c859);
        }
      });
      for (let i = 0; i < 3; i++) s.afterCast(f, .9 + i * .28, () => {
        if (!s.alive(b) || !touches(at, b, 150)) return;
        cue(s, f, b, 'lock', b, .2);
        s.skillHit(f, b, .9, { knock: 0 });
      });
      s.afterCast(f, 1.85, () => {
        const open = f.kit.tumblers >= 3 && f.kit.tumblerOn === b.idx;
        f.kit.tumblers = 0;
        if (!open || !s.alive(b) || !touches(at, b, 190)) return;
        cue(s, f, b, 'lock', b, .4);
        s.note(b, 'UNLOCKED!', 0xf7c859);
        s.skillHit(f, b, 1.1, { knock: 300, pierce: .3, statuses: [{ kind: 'armorBreak', duration: 4, value: .3 }] });
      });
    },
  },
};

// ------------------------------------------------------------------ Nika · Architect
const ROOM = 130;
const inRoom = (h: Hazard, b: Point) => Math.abs(b.x - h.x) <= ROOM && Math.abs(b.y - h.y) <= ROOM;
const roomOf = (s: Sim, f: Fighter, b: Point) => mine(s, f, 'blueprint').find((h) => inRoom(h, b));
const load = (s: Sim, f: Fighter) => (f.kit.loadUntil ?? 0) > s.t ? f.kit.load ?? 0 : 0;
const architect: Kit = {
  onBump(s, f, _b, force) {
    if (force <= 100 || !triggerPassive(f, s.t)) return;
    f.kit.load = Math.min(3, load(s, f) + 1);
    f.kit.loadUntil = s.t + 4;
  },
  defMul: (s, f) => 1 + .08 * load(s, f),
  strikeBonus: (s, f, b) => roomOf(s, f, b) ? 1.2 : 1,
  active: {
    castTime: .3,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 260,
    cast(s, f, b) {
      if (!b) return;
      for (const old of mine(s, f, 'blueprint')) expire(old);
      const at = clampTo(s, b, ROOM * .6);
      cue(s, f, b, 'plan', at, .34, true);
      s.spawnHazard({ kind: 'blueprint', owner: f.idx, ...at, vx: 0, vy: 0, r: ROOM, life: 6 });
      // the ruler snaps the first wall down on them
      s.afterCast(f, .2, () => { if (s.alive(b) && touches(f, b, 280)) s.skillHit(f, b, .9, { dodgeable: true, knock: 60 }); });
    },
  },
  hazardTick(s, h) {
    if (h.kind !== 'blueprint') return;
    const f = s.fighters[h.owner];
    for (const rival of s.enemiesOf(f)) {
      const inside = inRoom(h, rival) ? 2 : 1;
      const was = h.data[`in${rival.idx}`];
      h.data[`in${rival.idx}`] = inside;
      if (was && was !== inside) {
        s.applyStatus(rival, { kind: 'slow', value: .5, duration: 1 }, f.idx);
        s.note(rival, 'WALL!', 0x94def6);
      }
    }
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      const stacks = load(s, f);
      f.kit.load = 0;
      const sig = hasSig(f, 'load-path');
      const angle = direction(f, b);
      const from = { x: f.x, y: f.y };
      const to = clampTo(s, { x: b.x + dcos(angle) * 90, y: b.y + dsin(angle) * 90 }, 0);
      const width = sig ? 62 : 54;
      lane(s, f, from, to, width, .8, false);
      cue(s, f, b, 'plan', b, .8);
      s.afterCast(f, .8, () => {
        lane(s, f, from, to, width, .25, true);
        laneHit(s, f, from, to, width, 2.6 * (1 + .2 * stacks), { knock: 200 });
      });
      s.afterCast(f, 1.1, () => {
        for (const rival of s.enemiesOf(f)) {
          const room = roomOf(s, f, rival);
          if (!room) continue;
          expire(room);
          cue(s, f, rival, 'plan', room, .4);
          s.note(rival, 'COLLAPSE!', 0x94def6);
          s.skillHit(f, rival, .6, { knock: 0, stun: sig ? 1.3 : 1 });
        }
      });
    },
  },
};

// ------------------------------------------------------------------ Dante · Lighthouse Keeper
const SWEEP_REACH = 390, PASS = .7, PASS_STARTS = [.3, 1.25];
const lighthouse: Kit = {
  // Watch Change: a rival out past 350 is on watch; the next hit on them lands harder and Lights them (Lit = mark)
  tick(s, f) { if (!f.kit.watch && s.enemiesOf(f).some((e) => s.dist(f, e) > 350)) f.kit.watch = 1; },
  strikeBonus(_s, f, b) {
    f.kit.watchHit = 0;
    if (!f.kit.watch) return 1;
    f.kit.watch = 0;
    f.kit.watchHit = b.idx + 1;
    return 1.25;
  },
  // the Lit mark lands with the hit (a blocked or parried swing keeps the Watch)
  onLanded(s, f, b, blocked) {
    if (blocked || f.kit.watchHit !== b.idx + 1) return;
    f.kit.watchHit = 0;
    s.applyStatus(b, { kind: 'mark', duration: 2 }, f.idx);
    s.note(b, 'ON WATCH', 0xffe08d);
  },
  markBonus: 1.15,
  swingUndodgeable: (s, _f, b) => s.has(b, 'mark'),
  active: {
    castTime: .3,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 380,
    cast(s, f, b) {
      if (!b) return;
      const heading = direction(f, b);
      cue(s, f, b, 'light', b, .34, true);
      s.afterCast(f, .12, () => coneHit(s, f, heading, 380, .9, { dodgeable: true, knock: 60, statuses: [{ kind: 'mark', duration: 3.5 }] }));
    },
  },
  hazardTick(s, h) {
    if (h.kind !== 'beacon') return;
    const f = s.fighters[h.owner];
    h.x = f.x; h.y = f.y;
    const pass = PASS_STARTS.findIndex((at) => h.age >= at && h.age < at + PASS);
    h.data.sweeping = pass >= 0 ? 1 : 0;
    if (pass < 0) { h.data.beam = h.data.start; return; }
    const swept = (h.age - PASS_STARTS[pass]) / PASS * TAU;
    h.data.beam = h.data.start + swept;
    for (const rival of s.enemiesOf(f)) {
      const key = `p${pass}_${rival.idx}`;
      if (h.data[key] || !touches(h, rival, SWEEP_REACH) || wrap(direction(h, rival) - h.data.start) > swept) continue;
      h.data[key] = 1;
      const lit = s.has(rival, 'mark');
      s.skillHit(f, rival, .7 * (lit ? 2 : 1), { knock: 120, statuses: [{ kind: 'blind', duration: hasSig(f, 'fog-signal') ? 1.6 : 1 }] });
      if (lit) s.note(rival, 'LIT!', 0xffe08d);
    }
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      // the beam starts opposite the rival: the leading line shows where it comes from
      const start = direction(f, b) + Math.PI;
      s.spawnHazard({ kind: 'beacon', owner: f.idx, x: f.x, y: f.y, vx: 0, vy: 0, r: SWEEP_REACH, life: 2,
        data: { start, beam: start, sweeping: 0 } });
      cue(s, f, b, 'light', f, .5);
    },
  },
};

// ------------------------------------------------------------------ Lila · Florist
const BLOOM_GROW = 1.5;
const bedAt = (s: Sim, f: Fighter, p: Point) => mine(s, f, 'greenhouse').some((h) => distance(h, p) <= h.r);
const florist: Kit = {
  onLanded(s, f, b, blocked) {
    if (blocked) return;
    f.kit.stems = (f.kit.stems ?? 0) + 1;
    if (f.kit.stems < 4) return;
    f.kit.stems = 0;
    const blooms = mine(s, f, 'bloom');
    if (blooms.length >= 3) expire(blooms[0]);
    const angle = direction(b, f) + s.rng.range(-.9, .9);
    const at = clampTo(s, { x: f.x + dcos(angle) * 45, y: f.y + dsin(angle) * 45 });
    s.spawnHazard({ kind: 'bloom', owner: f.idx, ...at, vx: 0, vy: 0, r: 30, life: 12, data: { grow: bedAt(s, f, at) ? BLOOM_GROW / 2 : BLOOM_GROW } });
  },
  active: {
    castTime: .32,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 380,
    cast(s, f, b) {
      if (!b) return;
      for (const old of mine(s, f, 'greenhouse')) expire(old);
      cue(s, f, b, 'bloom', f, .4, true);
      s.spawnHazard({ kind: 'greenhouse', owner: f.idx, x: f.x, y: f.y, vx: 0, vy: 0, r: 110, life: 5, data: { next: 0 } });
      // blooms already inside grow twice as fast
      for (const bloom of mine(s, f, 'bloom')) if (bedAt(s, f, bloom)) bloom.data.grow = Math.min(bloom.data.grow, bloom.age + BLOOM_GROW / 2);
    },
  },
  hazardTick(s, h) {
    const f = s.fighters[h.owner];
    if (h.kind === 'greenhouse' && h.age >= h.data.next) {
      h.data.next += 1;
      for (const ally of s.alliesOf(f)) if (touches(h, ally, h.r)) s.heal(ally, ally.maxHp * .025 * (hasSig(f, 'perennial') ? 1.25 : 1));
    }
    if (h.kind === 'bloom' && h.age >= h.data.grow) {
      const picker = s.alliesOf(f).find((ally) => touches(h, ally, h.r) && ally.hp < ally.maxHp);
      if (!picker) return;
      expire(h);
      s.heal(picker, picker.maxHp * .06);
      s.note(picker, 'FRESH STEMS', 0xf49abd);
    }
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      const at = { x: b.x, y: b.y };
      s.fx('shot', f.idx, b.idx, at.x, at.y, direction(f, b), .4, 0xf49abd, 'bouquet');
      s.warnArea(f, at.x, at.y, 150, .45);
      s.afterCast(f, .45, () => {
        cue(s, f, b, 'bloom', at, .35);
        for (const rival of s.enemiesOf(f)) if (touches(at, rival, 120)) s.applyStatus(rival, { kind: 'root', duration: .8 }, f.idx);
      });
      s.afterCast(f, .8, () => {
        // blooms on the floor feed the briar
        const blooms = mine(s, f, 'bloom');
        for (const bloom of blooms) { expire(bloom); s.fx('burst', f.idx, b.idx, bloom.x, bloom.y, 0, .25, 0xf49abd); }
        cue(s, f, b, 'bloom', at, .4);
        areaHit(s, f, at, 150, 2.4 + .25 * blooms.length, { knock: 160, statuses: [{ kind: 'bleed', duration: 3 }] });
      });
      s.afterCast(f, 1.1, () => {
        s.fx('burst', f.idx, b.idx, at.x, at.y, 0, .5, 0xffd6e8);
        for (const ally of s.alliesOf(f)) if (touches(at, ally, 150)) s.heal(ally, ally.maxHp * .1);
      });
    },
  },
};

// ------------------------------------------------------------------ Imani · Customs Inspector
const GATE_HALF = 90;
function recentDamage(s: Sim, f: Fighter) {
  let sum = 0;
  for (let i = 0; i < 5; i++) if (s.t - (f.kit[`dmgAt${i}`] ?? -99) < 5) sum += f.kit[`dmg${i}`] ?? 0;
  return sum;
}
const stamp = (s: Sim, f: Fighter) => {
  if ((f.kit.stamps ?? 0) >= 3) return;
  f.kit.stamps = (f.kit.stamps ?? 0) + 1;
  s.note(f, 'STAMPED', 0x8fd0ff);
};
const customs: Kit = {
  onBlock: stamp,
  onParryOrDodge: stamp,
  onDamaged(s, f, dmg) {
    const second = Math.floor(s.t), i = second % 5;
    if (f.kit[`dmgAt${i}`] !== second) { f.kit[`dmgAt${i}`] = second; f.kit[`dmg${i}`] = 0; }
    f.kit[`dmg${i}`] += dmg;
  },
  active: {
    castTime: .3,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 360,
    cast(s, f, b) {
      if (!b) return;
      for (const old of mine(s, f, 'customs-gate')) expire(old);
      s.applyStatus(f, { kind: 'shield', duration: 3, value: .05 * f.maxHp }, f.idx);
      const at = clampTo(s, { x: (f.x + b.x) / 2, y: (f.y + b.y) / 2 });
      cue(s, f, b, 'gate', at, .34, true);
      s.spawnHazard({ kind: 'customs-gate', owner: f.idx, ...at, vx: 0, vy: 0, r: GATE_HALF, life: 6, data: { angle: direction(f, b) } });
    },
  },
  hazardTick(s, h) {
    if (h.kind !== 'customs-gate') return;
    const f = s.fighters[h.owner];
    const u = unit(h.data.angle);
    for (const rival of s.enemiesOf(f)) {
      const dx = rival.x - h.x, dy = rival.y - h.y;
      const side = dx * u.x + dy * u.y >= 0 ? 1 : -1;
      const lateral = Math.abs(-dx * u.y + dy * u.x);
      const was = h.data[`s${rival.idx}`];
      h.data[`s${rival.idx}`] = side;
      if (!was || was === side || lateral > GATE_HALF + rival.def.radius || s.t < (h.data[`c${rival.idx}`] ?? 0)) continue;
      h.data[`c${rival.idx}`] = s.t + .8;
      // inspected: one buff is confiscated and handed to Imani
      const buff = rival.statuses.find((st) => !DEBUFFS.includes(st.kind) && st.kind !== 'invuln' && st.kind !== 'airborne');
      if (buff) {
        rival.statuses = rival.statuses.filter((st) => st !== buff);
        s.applyStatus(f, { kind: buff.kind, duration: buff.remaining, value: buff.value }, f.idx);
        s.note(rival, 'CONFISCATED', 0x8fd0ff);
      } else s.note(rival, 'INSPECTED', 0x8fd0ff);
      s.skillHit(f, rival, .5, { knock: 80, canCrit: false, tick: true, statuses: [{ kind: 'slow', value: .4, duration: 1 }] });
    }
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      const stamps = f.kit.stamps ?? 0;
      f.kit.stamps = 0;
      cue(s, f, b, 'gate', b, .5);
      s.note(b, 'RETURN TO SENDER', 0x8fd0ff);
      s.afterCast(f, .5, () => {
        if (!s.alive(b)) return;
        const mul = (1 + .25 * stamps) * (hasSig(f, 'duty-free') ? 1.15 : 1);
        s.fx('shot', f.idx, b.idx, b.x, b.y, direction(f, b), .25, 0xc59a5b, 'parcel');
        if (!s.skillHit(f, b, 1.3 * mul, { knock: 650 })) return;
        const returned = Math.min(.4 * recentDamage(s, f) * mul, .05 * b.maxHp);
        if (returned >= 1) s.trueDamage(f, b, returned);
      });
    },
  },
};

// ------------------------------------------------------------------ Celeste · Photographer
const photographer: Kit = {
  onCrit(s, f) {
    f.kit.frames = Math.min(3, (f.kit.frames ?? 0) + 1);
    if (f.activeCd > 0 && triggerPassive(f, s.t)) f.activeCd = Math.max(0, f.activeCd - 1);
  },
  forceCrit(s, f, struck) {
    if (!f.kit.prints || (struck ?? s.foeOf(f))?.idx !== f.kit.printOn) return false;
    f.kit.prints--;
    return true;
  },
  active: {
    castTime: .28,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 190,
    cast(s, f, b) {
      if (!b) return;
      const heading = direction(f, b);
      cue(s, f, b, 'lens', b, .34, true);
      s.afterCast(f, .08, () => coneHit(s, f, heading, 190, .85, { dodgeable: true, statuses: [{ kind: 'blind', duration: hasSig(f, 'golden-hour') ? 2 : 1.5 }] }));
    },
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      const at = { x: b.x, y: b.y };
      s.warnArea(f, at.x, at.y, 110, 1);
      cue(s, f, b, 'lens', at, 1);
      s.afterCast(f, 1, () => {
        s.fx('blackout', f.idx, b.idx, at.x, at.y, 0, .12, 0xffffff);
        for (const rival of s.enemiesOf(f)) {
          if (!touches(at, rival, 110)) continue;
          const blinded = s.has(rival, 'blind');
          if (!s.skillHit(f, rival, 2.4, { knock: 0, stun: blinded ? 1.2 : .8 })) continue;
          if (rival !== b) continue;
          f.kit.prints = (f.kit.frames ?? 0) >= 3 ? 3 : 2;
          f.kit.printOn = b.idx;
          f.kit.frames = 0;
          s.note(b, 'DEVELOPED', 0xffffff);
        }
      });
    },
  },
};

// ------------------------------------------------------------------ Leif · Glassblower
const bead = (s: Sim, f: Fighter, at: Point, power: number) => {
  const beads = mine(s, f, 'prism');
  if (beads.length >= 3) expire(beads[0]);
  return s.spawnHazard({ kind: 'prism', owner: f.idx, ...clampTo(s, at), vx: 0, vy: 0, r: 55, life: 8, data: { power } });
};
function shatter(s: Sim, f: Fighter, h: Hazard) {
  expire(h); // updateHazards then emits the 'expire' event
  s.fx('burst', f.idx, f.idx, h.x, h.y, 0, .25, 0xd5b7ff);
  areaHit(s, f, h, h.r, h.data.power, { knock: 90, statuses: [{ kind: 'bleed', duration: 3 }] });
}
const glassblower: Kit = {
  damageTakenMul: (_s, f) => f.state === 'cast' ? .7 : 1,
  defMul: (s, f) => 1 + .05 * mine(s, f, 'prism').length,
  tick(s, f) {
    f.kit.beads = mine(s, f, 'prism').length;
    // Tempered Glass: a fresh 5% shield after every draft round
    if (!hasSig(f, 'tempered-glass') || f.kit.glassDraft === s.surges) return;
    f.kit.glassDraft = s.surges;
    s.applyStatus(f, { kind: 'shield', duration: 10, value: .05 * f.maxHp }, f.idx);
  },
  active: {
    castTime: .28,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 285,
    cast(s, f, b) {
      if (!b) return;
      const mid = { x: (f.x + b.x) / 2, y: (f.y + b.y) / 2 };
      cue(s, f, b, 'glass', mid, .34, true);
      bead(s, f, mid, 1.1);
      if (hasSig(f, 'tempered-glass')) bead(s, f, { x: b.x + (b.x - f.x) * .25, y: b.y + (b.y - f.y) * .25 }, 1.1);
    },
  },
  hazardTick(s, h) {
    if (h.kind !== 'prism' || h.age < 1) return;
    const f = s.fighters[h.owner];
    if (s.enemiesOf(f).some((b) => touches(h, b, h.r))) shatter(s, f, h);
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      const at = { x: b.x, y: b.y };
      cue(s, f, b, 'glass', f, .5);
      s.warnArea(f, at.x, at.y, 140, .5);
      for (let i = 0; i < 3; i++) s.afterCast(f, .5 + i * .25, () => {
        const angle = direction(f, at) + i * TAU / 3;
        const burst = { x: at.x + dcos(angle) * 50, y: at.y + dsin(angle) * 50 };
        cue(s, f, b, 'glass', burst, .25);
        areaHit(s, f, burst, 85, .9, { knock: 140 });
        // beads caught in a prism burst shatter too
        for (const caught of mine(s, f, 'prism')) if (distance(caught, burst) <= 85 + caught.r) shatter(s, f, caught);
      });
    },
  },
};

// ------------------------------------------------------------------ Sia · Choreographer
function count(s: Sim, f: Fighter, b: Fighter, n: number) {
  f.kit.count = (f.kit.count ?? 0) + n;
  if (f.kit.count < 8) return;
  f.kit.count = 0;
  s.after(.15, () => {
    if (!s.alive(f) || !s.alive(b) || !touches(f, b, 180)) return;
    s.note(f, 'AND EIGHT!', 0xff7fbf);
    cue(s, f, b, 'beat', f, .3);
    s.skillHit(f, b, .8, { knock: 220, canCrit: false });
    s.applyStatus(f, { kind: 'haste', duration: 2 }, f.idx);
  });
}
const choreographer: Kit = {
  onLanded: (s, f, b) => count(s, f, b, 1),
  active: {
    castTime: .26,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 165,
    cast(s, f, b) {
      if (!b) return;
      const angle = direction(f, b);
      const from = { x: f.x, y: f.y };
      stepTo(s, f, { x: b.x + dcos(angle) * (b.def.radius + f.def.radius + 40), y: b.y + dsin(angle) * (b.def.radius + f.def.radius + 40) });
      cue(s, f, b, 'beat', from, .34, true);
      if (hasSig(f, 'encore-bow')) s.applyStatus(f, { kind: 'haste', duration: 2 }, f.idx);
      s.afterCast(f, .08, () => {
        if (s.alive(b) && touches(f, b, 150) && s.skillHit(f, b, 1.05, { knock: 120, dodgeable: true })) count(s, f, b, 2);
      });
    },
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      s.note(f, '5, 6, 7, 8!', 0xff7fbf);
      // counts 1–4: four steps that draw the rival into the dance
      for (let i = 0; i < 4; i++) s.afterCast(f, .1 + i * .2, () => {
        f.kit.count = i + 1;
        if (!s.alive(b) || !touches(f, b, 420)) return;
        const toSia = unit(direction(b, f));
        cue(s, f, b, 'beat', b, .2);
        s.skillHit(f, b, .1, { knock: 220, dir: toSia, canCrit: false, tick: true, statuses: [{ kind: 'slow', value: .4, duration: 1 }] });
      });
      // counts 5–8: four strikes
      for (let i = 0; i < 4; i++) s.afterCast(f, 1 + i * .15, () => {
        f.kit.count = 5 + i;
        if (!s.alive(b) || !touches(f, b, 230)) return;
        s.fx('slashx', f.idx, b.idx, b.x, b.y, i * 1.57, .12, 0xff7fbf);
        s.skillHit(f, b, .5, { knock: 0 });
      });
      // the final pose throws their momentum back
      s.afterCast(f, 1.8, () => {
        f.kit.count = 0;
        if (!s.alive(b) || !touches(f, b, 260)) return;
        b.vx *= -1; b.vy *= -1;
        cue(s, f, b, 'beat', b, .4);
        s.skillHit(f, b, .4, { knock: 320 });
      });
    },
  },
};

// ------------------------------------------------------------------ Aurel · Clockmaker
const keyOn = (s: Sim, f: Fighter, b: Fighter) => mine(s, f, 'wind-key').find((h) => h.data.target === b.idx);
const clockmaker: Kit = {
  onLanded(s, f, b, blocked) {
    if (blocked) return;
    if ((f.kit.gears ?? 0) < 4) {
      f.kit.gears = (f.kit.gears ?? 0) + 1;
      if (f.activeCd > 0) f.activeCd = Math.max(0, f.activeCd - .35);
    }
    const key = keyOn(s, f, b);
    if (key && key.data.winds < 3) {
      key.data.winds++;
      s.note(b, 'WOUND TIGHTER', 0xd9b36c);
    }
  },
  active: {
    castTime: .3,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 260 && !keyOn(s, f, b),
    cast(s, f, b) {
      if (!b) return;
      const gears = f.kit.gears ?? 0;
      f.kit.gears = 0;
      cue(s, f, b, 'clock', b, .34, true);
      s.spawnHazard({ kind: 'wind-key', owner: f.idx, x: b.x, y: b.y, vx: 0, vy: 0, r: 20, life: 2.5,
        data: { target: b.idx, power: 1.1 * (1 + .1 * gears), winds: 0 } });
    },
  },
  hazardTick(s, h) {
    const f = s.fighters[h.owner];
    if (h.kind === 'clock-face') {
      if (h.age < 1.2) return;
      for (const rival of s.enemiesOf(f)) if (touches(h, rival, h.r)) s.applyStatus(rival, { kind: 'slow', value: .6, duration: .3 }, f.idx);
      return;
    }
    if (h.kind !== 'wind-key') return;
    const b = s.fighters[h.data.target];
    if (!s.alive(b)) { expire(h); return; }
    h.x = b.x; h.y = b.y;
    if (h.age + 1e-9 < h.life) return;
    expire(h);
    s.note(b, 'SPRUNG!', 0xd9b36c);
    cue(s, f, b, 'clock', b, .3);
    if (s.skillHit(f, b, h.data.power * (1 + .2 * h.data.winds), { knock: 160 })) s.stagger(b, .6, f.idx);
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      const at = { x: b.x, y: b.y };
      s.warnArea(f, at.x, at.y, 130, 1.2);
      s.spawnHazard({ kind: 'clock-face', owner: f.idx, ...at, vx: 0, vy: 0, r: 130, life: 2.4 });
      for (let i = 0; i < 3; i++) s.afterCast(f, 1.2 + i * .3, () => {
        cue(s, f, b, 'clock', at, .25);
        areaHit(s, f, at, 130, .7, { knock: 0 });
      });
      s.afterCast(f, 2.1, () => {
        cue(s, f, b, 'clock', at, .4);
        areaHit(s, f, at, 130, .8, { knock: 200, stun: .8 });
      });
    },
  },
};

// ------------------------------------------------------------------ Nour · Perfumer
const perfumer: Kit = {
  onDamaged(s, f) {
    if (!triggerPassive(f, s.t)) return;
    s.fx('burst', f.idx, f.idx, f.x, f.y, 0, .3, 0xd8b4ff);
    for (const ally of s.alliesOf(f)) if (touches(f, ally, 120)) s.applyStatus(ally, { kind: 'haste', duration: 1 }, f.idx);
    if (f.activeCd > 0) f.activeCd = Math.max(0, f.activeCd - .9);
  },
  tick(s, f) {
    if ((f.kit.sillageUntil ?? 0) <= s.t || s.t < (f.kit.sillageNext ?? 0)) return;
    f.kit.sillageNext = s.t + .25;
    s.spawnHazard({ kind: 'scent', owner: f.idx, x: f.x, y: f.y, vx: 0, vy: 0, r: 48, life: 2.2, data: { cloud: 0 } });
  },
  active: {
    castTime: .28,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 315,
    cast(s, f, b) {
      if (!b) return;
      cue(s, f, b, 'mist', f, .4, true);
      f.kit.sillageUntil = s.t + 3;
      f.kit.sillageNext = s.t;
      if (hasSig(f, 'top-note')) for (const ally of s.alliesOf(f)) if (touches(f, ally, 120)) s.heal(ally, ally.maxHp * .03);
    },
  },
  hazardTick(s, h) {
    if (h.kind !== 'scent') return;
    const f = s.fighters[h.owner];
    if (!h.data.cloud) {
      for (const ally of s.alliesOf(f)) if (touches(h, ally, h.r)) s.applyStatus(ally, { kind: 'haste', duration: 1 }, f.idx);
      return;
    }
    // base note: the cloud lingers, cleansing allies once and healing them while they stand in it
    if (h.age < (h.data.next ?? 0)) return;
    h.data.next = h.age + .5;
    for (const ally of s.alliesOf(f)) {
      if (!touches(h, ally, h.r)) continue;
      if (!h.data[`c${ally.idx}`]) { h.data[`c${ally.idx}`] = 1; s.cleanse(ally); }
      s.heal(ally, ally.maxHp * .011);
    }
    for (const rival of s.enemiesOf(f)) if (touches(h, rival, h.r)) s.applyStatus(rival, { kind: 'weaken', duration: .6 }, f.idx);
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      // top note: a spray at the rival
      s.afterCast(f, .1, () => {
        s.fx('stream', f.idx, b.idx, f.x, f.y, direction(f, b), .3, 0xd8b4ff);
        if (s.alive(b) && touches(f, b, 380)) s.skillHit(f, b, .9, { knock: 60 });
      });
      // heart note: the cloud blooms between them
      s.afterCast(f, .5, () => {
        const at = s.dist(f, b) < 320 ? { x: (f.x + b.x) / 2, y: (f.y + b.y) / 2 } : { x: b.x, y: b.y };
        cue(s, f, b, 'mist', at, .4);
        areaHit(s, f, at, 160, 1.2, { knock: 0, statuses: [{ kind: 'weaken', duration: 3 }] });
        s.spawnHazard({ kind: 'scent', owner: f.idx, ...at, vx: 0, vy: 0, r: 160, life: 3.5, data: { cloud: 1, next: .25 } });
      });
    },
  },
};

// ------------------------------------------------------------------ Inez · Cartographer
const nearEdge = (s: Sim, p: Point, m: number) => Math.min(p.x, p.y, s.arenaSize - p.x, s.arenaSize - p.y) < m;
const staked = (s: Sim, f: Fighter, b: Fighter) => mine(s, f, 'survey-stake').some((h) => touches(h, b, 150));
function slideTo(s: Sim, rival: Fighter, from: Point, to: Point, share: number) {
  const { q } = onSegment(rival, from, to);
  rival.x = Math.max(rival.def.radius, Math.min(s.arenaSize - rival.def.radius, rival.x + (q.x - rival.x) * share));
  rival.y = Math.max(rival.def.radius, Math.min(s.arenaSize - rival.def.radius, rival.y + (q.y - rival.y) * share));
}
const cartographer: Kit = {
  tick(s, f) { f.kit.stakes = mine(s, f, 'survey-stake').length; },
  strikeBonus: (s, f, b) => staked(s, f, b) ? 1.12 : 1,
  onLanded(s, f, b, blocked) {
    if (blocked) return;
    if (nearEdge(s, b, 110) && !mine(s, f, 'survey-stake').some((h) => distance(h, b) < 80)) {
      const stakes = mine(s, f, 'survey-stake');
      if (stakes.length >= 3) expire(stakes[0]);
      s.spawnHazard({ kind: 'survey-stake', owner: f.idx, ...clampTo(s, b, 20), vx: 0, vy: 0, r: 16, life: 12 });
    }
    if (staked(s, f, b)) {
      const u = unit(direction(f, b));
      b.vx += u.x * 260; b.vy += u.y * 260;
    }
  },
  active: {
    castTime: .3,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 295,
    cast(s, f, b) {
      if (!b) return;
      cue(s, f, b, 'map', b, .34, true);
      s.afterCast(f, .12, () => {
        if (!s.alive(b)) return;
        const pins = mine(s, f, 'map-pin');
        if (pins.length >= 2) expire(pins[0]);
        const pin = s.spawnHazard({ kind: 'map-pin', owner: f.idx, ...clampTo(s, b, 20), vx: 0, vy: 0, r: 18, life: 7, data: { rope: 0 } });
        if (pins.length >= 1) pin.data.rope = 3;
        const centre = { x: s.arenaSize / 2, y: s.arenaSize / 2 };
        s.skillHit(f, b, 1, { dodgeable: true, knock: 420, dir: unit(direction(b, centre)) });
      });
    },
  },
  hazardTick(s, h) {
    if (h.kind !== 'map-pin' || h.age >= h.data.rope) return;
    const f = s.fighters[h.owner];
    const other = mine(s, f, 'map-pin').find((p) => p !== h);
    if (!other) return;
    // the rope between the two pins: rivals can't cross it
    const ux = h.x - other.x, uy = h.y - other.y;
    const side = (p: Point) => Math.sign(ux * (p.y - other.y) - uy * (p.x - other.x));
    for (const rival of s.enemiesOf(f)) {
      const { t } = onSegment(rival, other, h);
      if (t <= 0 || t >= 1) continue;
      const before = side({ x: rival.px, y: rival.py }), now = side(rival);
      if (!before || before === now) continue;
      rival.x = rival.px; rival.y = rival.py;
      rival.vx *= -.3; rival.vy *= -.3;
    }
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      const pins = mine(s, f, 'map-pin');
      const width = hasSig(f, 'legend-key') ? 84 : 70;
      let from: Point, to: Point;
      if (pins.length >= 2) ({ from, to } = arenaLine(s, pins[0], direction(pins[0], pins[1])));
      else {
        const angle = direction(f, b);
        from = { x: f.x, y: f.y };
        to = clampTo(s, { x: b.x + dcos(angle) * 220, y: b.y + dsin(angle) * 220 }, 0);
      }
      lane(s, f, from, to, width, .6, false);
      s.note(f, 'FOLD!', 0xe9d8a6);
      // the map folds: rivals near the crease slide onto it
      for (let i = 0; i < 6; i++) s.afterCast(f, .6 + i * .05, () => {
        for (const rival of s.enemiesOf(f)) if (onSegment(rival, from, to).d <= 220) slideTo(s, rival, from, to, 1 / (6 - i));
      });
      s.afterCast(f, .65, () => laneHit(s, f, from, to, 220, .5, { knock: 0 }));
      // the crease snaps shut
      s.afterCast(f, 1, () => {
        lane(s, f, from, to, width, .25, true);
        cue(s, f, b, 'map', b, .4);
        laneHit(s, f, from, to, width, 2.4, { knock: 120, stun: .6 });
      });
    },
  },
};

// ------------------------------------------------------------------ Nori · Sound Engineer
function pulse(s: Sim, f: Fighter, speaker: Hazard, radius: number, power: number, opts: Impact) {
  s.fx('shockwave', f.idx, f.idx, speaker.x, speaker.y, 0, .3, 0x6ee7ff);
  return areaHit(s, f, speaker, radius, power, opts);
}
const speaker = (s: Sim, f: Fighter, at: Point, life: number, data: Record<string, number> = {}) =>
  s.spawnHazard({ kind: 'speaker', owner: f.idx, ...clampTo(s, at), vx: 0, vy: 0, r: 24, life, data: { breakable: 1, hp: 2, ...data } });
const soundEngineer: Kit = {
  onCrit(s, f) {
    if ((f.kit.signal ?? 0) >= 3) return;
    f.kit.signal = (f.kit.signal ?? 0) + 1;
    if (f.kit.signal < 3) return;
    s.note(f, 'CLEAN SIGNAL', 0x6ee7ff);
    s.applyStatus(f, { kind: 'fortify', duration: 2.5 }, f.idx);
  },
  active: {
    castTime: .28,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 250,
    cast(s, f, b) {
      if (!b) return;
      for (const old of mine(s, f, 'speaker')) if (old.data.phase) expire(old);
      const full = (f.kit.signal ?? 0) >= 3;
      f.kit.signal = full ? 0 : f.kit.signal;
      const silence = (hasSig(f, 'gain-staging') ? 1.4 : 1.1) + (full ? .5 : 0);
      const at = { x: (f.x + b.x) / 2, y: (f.y + b.y) / 2 };
      cue(s, f, b, 'sound', at, .34, true);
      speaker(s, f, at, 8, { phase: 1, pulseAt: .3, silence });
    },
  },
  hazardTick(s, h) {
    if (h.kind !== 'speaker' || !h.data.pulseAt || h.age < h.data.pulseAt) return;
    h.data.pulseAt = 0;
    pulse(s, s.fighters[h.owner], h, 150, .9,
      { dodgeable: true, knock: 60, statuses: [{ kind: 'silence', duration: h.data.silence }] });
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      const at = { x: b.x, y: b.y };
      // the Phase Cancel speaker, if one stands nearby, becomes one corner of the triangle
      const kept = mine(s, f, 'speaker').find((h) => h.data.phase && distance(h, at) <= 400);
      const base = kept ? direction(at, kept) : direction(at, f);
      const loop: Hazard[] = [];
      if (kept) { kept.life = Math.max(kept.life, kept.age + 2.6); kept.data.pulseAt = 0; loop.push(kept); }
      for (let i = loop.length; i < 3; i++) {
        const angle = base + i * TAU / 3;
        loop.push(speaker(s, f, { x: at.x + dcos(angle) * 150, y: at.y + dsin(angle) * 150 }, 2.6));
      }
      cue(s, f, b, 'sound', at, .5);
      const gain = hasSig(f, 'gain-staging') ? 1.2 : 1;
      // six pulses ping-pong around the triangle, each stronger; a broken speaker cuts the loop short
      for (let k = 0; k < 6; k++) s.afterCast(f, .6 + k * .3, () => {
        if (loop.some((h) => h.dead || h.data.hp <= 0)) return;
        pulse(s, f, loop[k % 3], 175, (.35 + .05 * k) * gain, { knock: 40 });
      });
    },
  },
};

// ------------------------------------------------------------------ Esmé · Jeweler
function facet(f: Fighter, b: Fighter) {
  if (f.kit.facetOn !== b.idx) f.kit.facets = 0;
  f.kit.facetOn = b.idx;
  if ((f.kit.facets ?? 0) < 3) f.kit.facets = (f.kit.facets ?? 0) + 1;
}
const jeweler: Kit = {
  critBonus(s, f, target) {
    const b = target ?? s.foeOf(f);
    return b ? .12 * Math.max(0, Math.min(1, (200 - s.dist(f, b)) / 114)) : 0;
  },
  onCrit: (_s, f, b) => facet(f, b),
  active: {
    castTime: .26,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 147,
    cast(s, f, b) {
      if (!b) return;
      besides(s, f, b, direction(b, f));
      cue(s, f, b, 'gem', b, .34, true);
      s.afterCast(f, .08, () => {
        if (s.alive(b) && touches(f, b, 130) && s.skillHit(f, b, 1.05, { pierce: .35, knock: 120, dodgeable: true })) facet(f, b);
      });
    },
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      besides(s, f, b, direction(b, f));
      for (let i = 0; i < 3; i++) s.afterCast(f, .25 + i * .25, () => {
        if (!s.alive(b) || !touches(f, b, 200)) return;
        s.fx('slashx', f.idx, b.idx, b.x, b.y, i * 1.05, .15, 0x9ff3ff);
        s.skillHit(f, b, .6, { knock: 0, pierce: .2 });
      });
      s.afterCast(f, 1.1, () => {
        const facets = f.kit.facetOn === b.idx ? f.kit.facets ?? 0 : 0;
        f.kit.facets = 0;
        if (!s.alive(b) || !touches(f, b, 220)) return;
        cue(s, f, b, 'gem', b, .4);
        s.note(b, 'BRILLIANT CUT', 0x9ff3ff);
        s.skillHit(f, b, .9 * (1 + .2 * facets), { knock: 290, pierce: .5, statuses: [{ kind: 'armorBreak', duration: 4, value: .3 }] });
      });
    },
  },
};

// ------------------------------------------------------------------ Bastien · Pastry Sculptor
const pastry: Kit = {
  strikeBonus(s, f, _b, heavy) {
    if (heavy && triggerPassive(f, s.t)) {
      f.kit.sugar = Math.min(3, (f.kit.sugar ?? 0) + 1);
      f.guard = Math.min(100, f.guard + 14);
    }
    return 1;
  },
  hazardTick: (s, h) => { if (h.kind === 'zone') zoneTick(s, h); },
  tick(s, f) {
    // the shell broke before it ran out: it shatters into shards
    if (!f.kit.shellUntil || f.kit.shellUntil <= s.t) { f.kit.shellUntil = 0; return; }
    if (s.has(f, 'shield')) return;
    f.kit.shellUntil = 0;
    s.note(f, 'SHATTER!', 0xffc7d9);
    s.fx('burst', f.idx, f.idx, f.x, f.y, 0, .3, 0xffc7d9);
    areaHit(s, f, f, 125, .9, { knock: 220, canCrit: false, statuses: [{ kind: 'bleed', duration: 2 }] });
  },
  active: {
    castTime: .3,
    canCast: (s, f, b) => !!b && s.dist(f, b) <= 230,
    cast(s, f, b) {
      if (!b) return;
      const thick = (f.kit.sugar ?? 0) >= 3;
      if (thick) f.kit.sugar = 0;
      cue(s, f, b, 'sugar', f, .34, true);
      s.applyStatus(f, { kind: 'fortify', duration: 1.5 }, f.idx);
      s.heal(f, f.maxHp * .03);
      s.applyStatus(f, { kind: 'shield', duration: 4, value: .07 * f.maxHp * (thick ? 1.5 : 1) * (hasSig(f, 'fondant-layer') ? 1.25 : 1) }, f.idx);
      f.kit.shellUntil = s.t + 4;
    },
  },
  special: {
    castTime: .48,
    cast(s, f, b) {
      if (!b) return;
      const at = { x: f.x, y: f.y };
      s.warnArea(f, at.x, at.y, 150, .6);
      cue(s, f, b, 'sugar', at, .6);
      s.afterCast(f, .6, () => {
        cue(s, f, b, 'sugar', at, .3);
        areaHit(s, f, at, 150, 2.6, { knock: 380, statuses: [{ kind: 'slow', value: .5, duration: 2.5 }] });
        s.spawnHazard({ kind: 'zone', owner: f.idx, ...at, vx: 0, vy: 0, r: 150, life: 3, data: { type: 7 } });
      });
    },
  },
};

export const PREMIUM_KITS: Record<string, Kit> = {
  ...SR_FORM_KITS,
  ...SR_SUMMON_KITS,
  'observatory-keeper': SR_VESPER_KIT,
  'train-conductor': trainConductor,
  locksmith,
  architect,
  'lighthouse-keeper': lighthouse,
  florist,
  'customs-inspector': customs,
  photographer,
  glassblower,
  choreographer,
  clockmaker,
  perfumer,
  cartographer,
  'sound-engineer': soundEngineer,
  jeweler,
  'pastry-sculptor': pastry,
};
