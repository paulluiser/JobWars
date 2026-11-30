import type { Kit } from './kits';
import { triggerPassive } from './passive';
import type { Sim } from './sim';
import type { Fighter, Hazard } from './types';
import { dcos, dsin, datan2, dhypot } from './dmath';

type Point = { x: number; y: number };
type Impact = Parameters<Sim['skillHit']>[3];
type Cast = (sim: Sim, fighter: Fighter, target: Fighter) => void;
type Signature = 'rail' | 'forge' | 'lock' | 'plan' | 'light' | 'bloom' | 'illusion' | 'gate' | 'flight' | 'lens'
  | 'glass' | 'beat' | 'clock' | 'mist' | 'map' | 'strings' | 'sound' | 'gem' | 'sugar' | 'star';

const direction = (a: Point, b: Point) => datan2(b.y - a.y, b.x - a.x);
const within = (a: Point, b: Fighter, distance: number) => dhypot(b.x - a.x, b.y - a.y) <= distance + b.def.radius;
const cue = (s: Sim, f: Fighter, b: Fighter, shape: Signature, at: Point, seconds = 0.34, active = false) =>
  s.fx(active ? 'premium-active' : 'premium', f.idx, b.idx, at.x, at.y, direction(f, b), seconds, f.def.accent, shape);
const stepTo = (s: Sim, f: Fighter, p: Point) => {
  const r = f.def.radius;
  f.x = f.px = Math.max(r, Math.min(s.arenaSize - r, p.x));
  f.y = f.py = Math.max(r, Math.min(s.arenaSize - r, p.y));
};
const stepToward = (s: Sim, f: Fighter, b: Fighter, distance: number, angle = direction(f, b)) =>
  stepTo(s, f, { x: f.x + dcos(angle) * distance, y: f.y + dsin(angle) * distance });
const impulseToward = (b: Fighter, p: Point) => {
  const a = direction(b, p);
  return { x: dcos(a), y: dsin(a) };
};

function positionHit(s: Sim, f: Fighter, at: Point, radius: number, power: number, opts?: Impact) {
  for (const rival of s.enemiesOf(f)) if (within(at, rival, radius)) s.skillHit(f, rival, power, opts);
}
function lineHit(s: Sim, f: Fighter, start: Point, end: Point, width: number, power: number, pull = false) {
  const dx = end.x - start.x, dy = end.y - start.y;
  const length2 = dx * dx + dy * dy || 1;
  for (const rival of s.enemiesOf(f)) {
    const t = Math.max(0, Math.min(1, ((rival.x - start.x) * dx + (rival.y - start.y) * dy) / length2));
    if (within({ x: start.x + t * dx, y: start.y + t * dy }, rival, width)) {
      s.skillHit(f, rival, power, { knock: 460, dir: pull ? impulseToward(rival, { x: start.x + dx / 2, y: start.y + dy / 2 }) : undefined });
    }
  }
}
function coneHit(s: Sim, f: Fighter, heading: number, distance: number, power: number, opts?: Impact) {
  for (const rival of s.enemiesOf(f)) {
    if (within(f, rival, distance) && dcos(direction(f, rival) - heading) >= 0.62) s.skillHit(f, rival, power, opts);
  }
}
const warnPoint = (shape: Signature, delay: number, radius: number, power: number, opts?: Impact): Cast =>
  (s, f, b) => {
    const at = { x: b.x, y: b.y };
    const active = f.casting === 'active';
    s.warnArea(f, at.x, at.y, radius, delay);
    s.after(delay, () => {
      if (!s.alive(f)) return;
      cue(s, f, b, shape, at, .26, active);
      positionHit(s, f, at, radius, power, opts);
    });
  };

function kit(shape: Signature, reach: number, active: Cast, special: Cast, passive: Partial<Kit>, castTime = .28): Kit {
  return {
    ...passive,
    active: {
      castTime, canCast: (_s, f, b) => !!b && within(f, b, reach),
      cast(s, f, b) {
        if (!b) return;
        // These kits emit their own effects at the actual mark or decoy.
        if (shape !== 'illusion' && shape !== 'flight' && shape !== 'star') {
          const at = shape === 'glass' ? { x: (f.x + b.x) / 2, y: (f.y + b.y) / 2 }
            : shape === 'bloom' || shape === 'gate' || shape === 'mist' || shape === 'sugar' ? f : b;
          cue(s, f, b, shape, at, .34, true);
        }
        active(s, f, b);
      },
    },
    special: {
      castTime: .48,
      cast(s, f, b) { if (b) special(s, f, b); },
    },
  };
}

const hits = (s: Sim, f: Fighter, b: Fighter, power: number, opts: Impact = {}) =>
  s.skillHit(f, b, power, { knock: 120, dodgeable: true, ...opts });
const lockedBead = (s: Sim, f: Fighter, at: Point, power: number) =>
  s.spawnHazard({ kind: 'prism', owner: f.idx, ...at, vx: 0, vy: 0, r: 55, life: 3.1, data: { power } });

export const PREMIUM_KITS: Record<string, Kit> = {
  'train-conductor': kit('rail', 245,
    (s, f, b) => hits(s, f, b, .95, { statuses: [{ kind: 'slow', value: .25, duration: 2 }] }),
    (s, f, b) => {
      const start = { x: 0, y: b.y }, end = { x: s.arenaSize, y: b.y };
      s.fx('premium-lane', f.idx, b.idx, end.x, end.y, 0, .65, f.def.accent);
      s.after(.65, () => {
        lineHit(s, f, start, end, 54, 3.55);
      });
    }, { strikeBonus(s, f, b, heavy) { if (heavy && s.alive(b) && triggerPassive(f, s.t)) b.guard = Math.max(0, b.guard - 10); return 1; } }),
  blacksmith: kit('forge', 145,
    (s, f, b) => {
      if (!within(f, b, 145) || !hits(s, f, b, .58, { knock: 0, statuses: [{ kind: 'slow', duration: .55, value: .25 }] })) return;
      s.after(.24, () => {
        if (!within(f, b, 145) || !s.alive(f)) return;
        cue(s, f, b, 'forge', b, .24, true);
        hits(s, f, b, .95, { statuses: [{ kind: 'armorBreak', duration: 2.6 }] });
      });
    },
    (s, f, b) => {
      const at = { x: f.x, y: f.y };
      const heat = f.kit.heat ?? 0;
      f.kit.heat = 0;
      s.warnArea(f, at.x, at.y, 154, .42);
      s.after(.42, () => {
        if (!s.alive(f)) return;
        cue(s, f, b, 'forge', at);
        positionHit(s, f, at, 154, 2.3 + .3 * heat, { knock: 515 });
      });
    },
    {
      onLanded(_s, a, _b, blocked) { if (!blocked) a.kit.heat = Math.min(4, (a.kit.heat ?? 0) + 1); },
      strikeBonus(_s, a, _b, heavy) {
        const heat = a.kit.heat ?? 0;
        if (heavy) a.kit.heat = 0;
        return heavy ? 1 + .15 * heat : 1;
      },
    }),
  locksmith: kit('lock', 155,
    (s, f, b) => { stepToward(s, f, b, 74, direction(f, b) + .6); if (within(f, b, 130)) hits(s, f, b, 1.15, { pierce: .2 }); },
    (s, f, b) => {
      const a = direction(f, b);
      stepTo(s, f, { x: b.x + dcos(a) * (b.def.radius + f.def.radius + 8), y: b.y + dsin(a) * (b.def.radius + f.def.radius + 8) });
      cue(s, f, b, 'lock', b);
      if (!s.skillHit(f, b, .85, { knock: 0, statuses: [{ kind: 'mark', duration: 1.2 }] })) return;
      s.after(.25, () => {
        if (!within(f, b, 155) || !s.alive(f) || !s.alive(b)) return;
        cue(s, f, b, 'lock', b);
        s.skillHit(f, b, 1.6, { pierce: .45 });
      });
    }, { onParryOrDodge(s, f) { if (!f.kit.key && triggerPassive(f, s.t)) f.kit.key = 1; }, strikeBonus(_s, f) { const bonus = f.kit.key ? 1.25 : 1; f.kit.key = 0; return bonus; } }),
  architect: kit('plan', 235,
    (s, f, b) => { const a = direction(f, b) + Math.PI / 2; hits(s, f, b, 1.1, { dir: { x: dcos(a), y: dsin(a) }, knock: 315 }); },
    warnPoint('plan', .48, 122, 2.85, { statuses: [{ kind: 'root', duration: 1.15 }] }),
    { onBump(s, f, _b, force) { if (force > 100 && triggerPassive(f, s.t)) { s.applyStatus(f, { kind: 'fortify', duration: 2.4 }, f.idx); } } }),
  'lighthouse-keeper': kit('light', 305,
    (s, f, b) => coneHit(s, f, direction(f, b), 305, 1.08, { dodgeable: true, knock: 80, statuses: [{ kind: 'mark', duration: 3 }] }),
    (s, f, b) => { const a = direction(f, b); cue(s, f, b, 'light', b, .48); s.after(.48, () => coneHit(s, f, a, 365, 3.2, { knock: 280 })); },
    { strikeBonus(s, f, b) { return s.dist(f, b) > 160 ? 1.18 : 1; } }),
  florist: kit('bloom', 380,
    (s, f, b) => {
      const at = { x: f.x, y: f.y };
      for (const time of [0, .55, 1.1, 1.65]) s.after(time, () => {
        cue(s, f, b, 'bloom', at, .5, true);
        for (const ally of s.alliesOf(f)) if (within(at, ally, 100)) s.heal(ally, ally.maxHp * .023);
      });
    },
    (s, f, b) => {
      const at = { x: f.x, y: f.y };
      s.warnArea(f, at.x, at.y, 145, .35);
      s.after(.35, () => {
        if (!s.alive(f)) return;
        cue(s, f, b, 'bloom', at);
        positionHit(s, f, at, 145, 2.25, { statuses: [{ kind: 'bleed', duration: 3 }] });
        for (const ally of s.alliesOf(f)) if (within(at, ally, 145)) s.heal(ally, ally.maxHp * .1);
      });
    },
    { onLanded(s, f, _b, blocked) { if (!blocked) { f.kit.stems = Math.min(3, (f.kit.stems ?? 0) + 1); if (f.kit.stems === 3 && f.hp < f.maxHp && triggerPassive(f, s.t)) { f.kit.stems = 0; s.heal(f, f.maxHp * .035); } } } }),
  'stage-magician': kit('illusion', 320,
    (s, f, b) => {
      f.kit.cloneX = f.x; f.kit.cloneY = f.y; f.kit.cloneUntil = s.t + 5;
      s.fx('clone', f.idx, f.idx, f.x, f.y, 0, 5, f.def.accent);
      stepToward(s, f, b, -58);
    },
    (s, f, b) => {
      const from = { x: f.x, y: f.y };
      const hasDecoy = (f.kit.cloneUntil ?? 0) > s.t;
      if (hasDecoy) {
        s.fx('premium', f.idx, b.idx, from.x, from.y, 0, .32, f.def.accent, 'curtain-entry');
        stepTo(s, f, { x: f.kit.cloneX, y: f.kit.cloneY });
        f.kit.cloneUntil = 0;
      }
      cue(s, f, b, 'illusion', f);
      for (const rival of s.enemiesOf(f)) {
        if (within(from, rival, 137) || within(f, rival, 137)) s.skillHit(f, rival, hasDecoy ? 3.15 : 2.65, {
          statuses: [{ kind: 'blind', duration: 1.2 }],
        });
      }
    }, { onParryOrDodge(s, f) {
      const b = s.foeOf(f);
      if (b && triggerPassive(f, s.t)) { s.applyStatus(b, { kind: 'blind', duration: 1.3 }, f.idx); }
    } }),
  'customs-inspector': kit('gate', 310,
    (s, f, b) => {
      s.applyStatus(f, { kind: 'shield', duration: 3, value: .12 * f.maxHp }, f.idx);
      if (within(f, b, 120)) hits(s, f, b, .72, { knock: 225 });
    },
    (s, f, b) => {
      const at = { x: f.x, y: f.y };
      const stamps = f.kit.stamps ?? 0;
      f.kit.stamps = 0;
      s.warnArea(f, at.x, at.y, 164, .38);
      s.after(.38, () => {
        if (!s.alive(f)) return;
        cue(s, f, b, 'gate', at);
        positionHit(s, f, at, 164, 2.05 + .25 * stamps, { knock: 650 });
      });
    },
    { onBlock(_s, f) { f.kit.stamps = Math.min(4, (f.kit.stamps ?? 0) + 1); } }),
  'drone-operator': kit('flight', 340,
    warnPoint('flight', .37, 72, 1.27, { dodgeable: true, statuses: [{ kind: 'mark', duration: 2 }] }),
    (s, f, b) => {
      const start = { x: f.x, y: f.y }; const end = { x: b.x, y: b.y };
      const lane = { type: 'skillLane', a: f.idx, from: start, to: end } as const;
      s.emit({ ...lane, width: 53, duration: .48, impact: false });
      s.after(.48, () => {
        if (!s.alive(f)) return;
        s.emit({ ...lane, width: 53, duration: .2, impact: true });
        s.emit({ ...lane, width: 75, duration: .4, impact: false });
        lineHit(s, f, start, end, 53, 1.05);
      });
      s.after(.88, () => {
        if (!s.alive(f)) return;
        s.emit({ ...lane, width: 75, duration: .24, impact: true });
        lineHit(s, f, start, end, 75, 1.85);
      });
    }, { onLanded(s, f, b, blocked) {
      if (!blocked && f.kit.lastFlightTarget !== b.idx && f.activeCd > 0 && triggerPassive(f, s.t)) f.activeCd = Math.max(0, f.activeCd - .7);
      f.kit.lastFlightTarget = b.idx;
    } }),
  photographer: kit('lens', 190,
    (s, f, b) => coneHit(s, f, direction(f, b), 190, .85, { dodgeable: true, statuses: [{ kind: 'blind', duration: 1.5 }] }),
    warnPoint('lens', .63, 123, 3.15, { statuses: [{ kind: 'mark', duration: 2 }] }),
    { onCrit(s, f) { if (f.activeCd > 0 && triggerPassive(f, s.t)) f.activeCd = Math.max(0, f.activeCd - 1); } }),
  glassblower: kit('glass', 285,
    (s, f, b) => lockedBead(s, f, { x: (f.x + b.x) / 2, y: (f.y + b.y) / 2 }, 1.3),
    (s, f, b) => {
      const x = b.x, y = b.y;
      cue(s, f, b, 'glass', b, .5);
      for (const [n, offset] of [-48, 0, 48].entries()) s.after(n * .2, () => s.alive(f) && lockedBead(s, f, { x: x + offset, y }, n === 1 ? 1.45 : 1.05));
    }, {
      damageTakenMul: (_s, f) => f.state === 'cast' ? .82 : 1,
      hazardTick(s, h: Hazard) {
        if (h.kind !== 'prism' || h.age < .35) return;
        const f = s.fighters[h.owner];
        if (!s.enemiesOf(f).some((b) => within(h, b, h.r))) return;
        h.dead = true;
        positionHit(s, f, h, h.r, h.data.power);
      },
    }),
  choreographer: kit('beat', 165,
    (s, f, b) => { stepToward(s, f, b, 82, direction(f, b) + .4); if (within(f, b, 140)) hits(s, f, b, 1.05); },
    (s, f, b) => {
      if (!within(f, b, 180)) return;
      cue(s, f, b, 'beat', b);
      if (!s.skillHit(f, b, .85, { knock: 0 })) return;
      b.vx *= -1; b.vy *= -1;
      s.after(.28, () => {
        if (!within(f, b, 165) || !s.alive(f) || !s.alive(b)) return;
        cue(s, f, b, 'beat', b);
        s.skillHit(f, b, 1.8, { knock: 310 });
      });
    },
    { strikeBonus(s, f, _b, heavy) { if (heavy && triggerPassive(f, s.t)) s.applyStatus(f, { kind: 'haste', duration: 2 }, f.idx); return 1; } }),
  clockmaker: kit('clock', 240,
    (s, f, b) => hits(s, f, b, 1.05, { statuses: [{ kind: 'slow', value: .3, duration: 2.1 }] }),
    warnPoint('clock', .76, 108, 3.45, { stun: .7 }),
    { onLanded(s, f, _b, blocked) { if (!blocked && f.activeCd > 0 && triggerPassive(f, s.t)) f.activeCd = Math.max(0, f.activeCd - .65); } }),
  perfumer: kit('mist', 315,
    (s, f, b) => {
      const at = { x: f.x, y: f.y };
      for (const delay of [0, .52]) s.after(delay, () => {
        if (!s.alive(f)) return;
        cue(s, f, b, 'mist', at, .4, true);
        for (const ally of s.alliesOf(f)) if (within(at, ally, 105)) s.applyStatus(ally, { kind: 'haste', duration: 2.5 }, f.idx);
      });
    },
    (s, f, b) => {
      cue(s, f, b, 'mist', f);
      for (const ally of s.alliesOf(f)) if (within(f, ally, 155)) { s.cleanse(ally); s.heal(ally, ally.maxHp * .07); }
      positionHit(s, f, f, 155, 2.5, { statuses: [{ kind: 'weaken', duration: 2 }] });
    }, { onDamaged(s, f) { if (f.activeCd > 0 && triggerPassive(f, s.t)) f.activeCd = Math.max(0, f.activeCd - .9); } }),
  cartographer: kit('map', 295,
    (s, f, b) => hits(s, f, b, 1, { knock: 420, dir: impulseToward(b, { x: s.arenaSize / 2, y: s.arenaSize / 2 }) }),
    (s, f, b) => {
      const start = { x: f.x, y: f.y }; const end = { x: b.x, y: b.y };
      const lane = { type: 'skillLane', a: f.idx, from: start, to: end, width: 62 } as const;
      s.emit({ ...lane, duration: .55, impact: false });
      s.after(.55, () => {
        if (!s.alive(f)) return;
        s.emit({ ...lane, duration: .28, impact: true });
        lineHit(s, f, start, end, 62, 3.05, true);
      });
    }, { strikeBonus(s, _f, b) { return Math.min(b.x, b.y, s.arenaSize - b.x, s.arenaSize - b.y) < 84 ? 1.17 : 1; } }),
  puppeteer: kit('strings', 252,
    (s, f, b) => hits(s, f, b, .95, { statuses: [{ kind: 'root', duration: .65 }] }),
    (s, f, b) => {
      const p = { x: b.x, y: b.y };
      s.warnArea(f, p.x, p.y, 137, .38);
      s.after(.38, () => {
        if (!s.alive(f)) return;
        cue(s, f, b, 'strings', p);
        for (const rival of s.enemiesOf(f)) if (within(p, rival, 137)) {
          s.skillHit(f, rival, 2.95, { knock: 430, dir: impulseToward(rival, p) });
        }
      });
    },
    { onLanded(s, f, b, blocked) { if (!blocked) { f.kit.knots = (f.kit.knots ?? 0) + 1; if (f.kit.knots % 4 === 0 && triggerPassive(f, s.t)) s.applyStatus(b, { kind: 'mark', duration: 2.4 }, f.idx); } } }),
  'sound-engineer': kit('sound', 250,
    (s, f, b) => hits(s, f, b, .9, { statuses: [{ kind: 'silence', duration: 1.1 }] }),
    (s, f, b) => {
      const start = { x: f.x, y: f.y };
      for (const [delay, radius, power] of [[.08, 125, .65], [.34, 160, .8], [.66, 197, 1.55]]) s.after(delay, () => {
        cue(s, f, b, 'sound', start); positionHit(s, f, start, radius, power, { knock: 40 });
      });
    }, { onCrit(s, f) { if (triggerPassive(f, s.t)) s.applyStatus(f, { kind: 'fortify', duration: 1.8 }, f.idx); } }),
  jeweler: kit('gem', 147,
    (s, f, b) => { stepToward(s, f, b, 60); hits(s, f, b, 1.05, { pierce: .35 }); },
    (s, f, b) => {
      cue(s, f, b, 'gem', b);
      for (const [i, power] of [.68, .85, 1.4].entries()) s.after(i * .12, () => {
        if (!within(f, b, 176) || !s.alive(f) || !s.alive(b)) return;
        cue(s, f, b, 'gem', b, .2);
        s.skillHit(f, b, power, { knock: i === 2 ? 290 : 0, pierce: i === 2 ? .55 : .15 });
      });
    }, { critBonus(s, f) { const b = s.foeOf(f); return b && s.dist(f, b) <= 86 ? .08 : 0; } }),
  'pastry-sculptor': kit('sugar', 230,
    (s, f) => {
      s.applyStatus(f, { kind: 'fortify', duration: 3 }, f.idx);
      s.heal(f, f.maxHp * .06);
      s.applyStatus(f, { kind: 'shield', duration: 1.3, value: .045 * f.maxHp }, f.idx);
    },
    (s, f, b) => {
      const at = { x: f.x, y: f.y };
      cue(s, f, b, 'sugar', at, .5);
      s.after(.5, () => positionHit(s, f, at, 137, 3.05, { knock: 580 }));
    }, { strikeBonus(s, f, _b, heavy) { if (heavy && f.guard < 100 && triggerPassive(f, s.t)) f.guard = Math.min(100, f.guard + 14); return 1; } }),
  'observatory-keeper': kit('star', 335,
    warnPoint('star', .45, 70, 1.35, { dodgeable: true }),
    warnPoint('star', .88, 130, 3.65, { knock: 320 }),
    { onDamaged(s, f) { f.kit.darkSince = s.t; }, evasionBonus(s, f) { return s.t - (f.kit.darkSince ?? 0) > (f.def.passive.cooldown ?? 3) ? .07 : 0; } }),
};
