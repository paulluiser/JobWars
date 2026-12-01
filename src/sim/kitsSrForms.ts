import { datan2, dcos, dhypot, dsin } from './dmath';
import { hasSig } from './signatures';
import type { Kit } from './kits';
import type { Sim, SkillHitOpts } from './sim';
import type { Fighter } from './types';

type Point = { x: number; y: number };
type Shape = { reach: number; cone: number } | { reach: number; width: number };
type Strike = Shape & { power: number; signature: string; impact?: SkillHitOpts };

const MIRROR = 1, EMBER = 2, SILK = 3;
const CLEAVER = 1, RAPIER = 2, GREATBLADE = 3;
const TELEGRAPH = .44;
const FORGED_SWINGS = 4;
const FORGED_SECONDS = 8;

const QUICK_CHANGE: Strike[] = [
  { signature: 'sr-mirror', reach: 205, cone: .78, power: 1 },
  { signature: 'sr-ember', reach: 130, cone: .28, power: 1.25, impact: { statuses: [{ kind: 'burn', duration: 1.6 }] } },
  { signature: 'sr-silk', reach: 295, width: 32, power: .9, impact: { statuses: [{ kind: 'slow', value: .3, duration: 1.5 }] } },
];
const GRAND_ILLUSION: Strike[] = [
  { signature: 'sr-mirror', reach: 245, cone: .67, power: 2.6, impact: { statuses: [{ kind: 'blind', duration: 1.2 }] } },
  { signature: 'sr-ember', reach: 180, cone: .22, power: 2.9, impact: { statuses: [{ kind: 'burn', duration: 3 }] } },
  { signature: 'sr-silk', reach: 350, width: 43, power: 2.55, impact: { statuses: [{ kind: 'slow', value: .5, duration: 2 }] } },
];
const MASTERWORK: Strike[] = [
  { signature: 'sr-cleaver', reach: 142, cone: .82, power: 2.9, impact: { knock: 380 } },
  { signature: 'sr-rapier', reach: 265, width: 27, power: 2.7, impact: { knock: 340 } },
  { signature: 'sr-greatblade', reach: 188, cone: .25, power: 2.8, impact: { knock: 510 } },
];
const warnings = Object.fromEntries([...GRAND_ILLUSION, ...MASTERWORK].map((strike) => [`${strike.signature}-warning`, strike]));
export const srStrikeWarning = (prop?: string): Shape | undefined => prop ? warnings[prop] : undefined;

const BLADE_NAMES = ['CLEAVER', 'RAPIER', 'GREATBLADE'];
const FORM_NAMES = ['MIRROR', 'EMBER', 'SILK'];

function inShape(origin: Point, heading: number, target: Fighter, shape: Shape) {
  const dx = target.x - origin.x, dy = target.y - origin.y;
  const ux = dcos(heading), uy = dsin(heading);
  const ahead = dx * ux + dy * uy;
  if ('width' in shape) {
    return ahead >= 0 && ahead <= shape.reach + target.def.radius && Math.abs(dx * uy - dy * ux) <= shape.width + target.def.radius;
  }
  const distance = dhypot(dx, dy);
  return distance <= shape.reach + target.def.radius && ahead >= distance * shape.cone;
}

function castStrike(sim: Sim, f: Fighter, foe: Fighter | undefined, strike: Strike, special: boolean, extraPower = 0) {
  const origin = { x: f.x, y: f.y };
  const heading = foe ? datan2(foe.y - f.y, foe.x - f.x) : f.face;
  const hit = () => {
    if (!sim.alive(f)) return;
    sim.fx(special ? 'premium' : 'premium-active', f.idx, foe?.idx ?? f.idx, origin.x, origin.y, heading, .33, f.def.accent, strike.signature);
    for (const rival of sim.enemiesOf(f)) {
      if (!inShape(origin, heading, rival, strike)) continue;
      sim.skillHit(f, rival, strike.power + extraPower, { dodgeable: !special, ...strike.impact });
    }
  };
  if (special) {
    sim.fx('premium', f.idx, foe?.idx ?? f.idx, origin.x, origin.y, heading, TELEGRAPH, f.def.accent, `${strike.signature}-warning`);
    sim.afterCast(f, TELEGRAPH, hit);
  } else hit();
}

function rollForm(sim: Sim, f: Fighter) {
  const form = 1 + Math.floor(sim.rng.next() * FORM_NAMES.length);
  f.kit.srForm = form;
  const secondAct = hasSig(f, 'second-act');
  f.kit.srFormUntil = sim.t + 7 + (secondAct ? 2 : 0);
  f.kit.srEncore = 1;
  f.kit.srMirrorUntil = 0;
  if (secondAct) sim.applyStatus(f, { kind: 'haste', duration: 1.5 }, f.idx);
  sim.note(f, FORM_NAMES[form - 1], f.def.accent);
  return form;
}

const zahara: Kit = {
  init(_sim, f) { f.kit.srForm = 0; },
  tick(sim, f) {
    if (f.kit.srForm && sim.t + 1e-9 >= f.kit.srFormUntil) f.kit.srForm = 0;
  },
  onLanded(sim, f, foe, blocked) {
    if (blocked || !f.kit.srForm || !f.kit.srEncore) return;
    f.kit.srEncore = 0;
    if (f.kit.srForm === MIRROR) f.kit.srMirrorUntil = sim.t + 1.6;
    if (f.kit.srForm === EMBER) sim.applyStatus(foe, { kind: 'burn', duration: 2.5 }, f.idx);
    if (f.kit.srForm === SILK) sim.applyStatus(foe, { kind: 'slow', value: .3, duration: 1.8 }, f.idx);
  },
  rangeMul(_sim, f) { return [1, 1, .78, 1.14][f.kit.srForm ?? 0] ?? 1; },
  evasionBonus(sim, f) { return (f.kit.srMirrorUntil ?? 0) > sim.t ? .14 : 0; },
  active: {
    castTime: .28,
    canCast: (sim, f, foe) => !!foe && sim.dist(f, foe) <= 205 + foe.def.radius,
    cast(sim, f, foe) {
      const form = rollForm(sim, f);
      sim.fx('burst', f.idx, f.idx, f.x, f.y, f.face, .25, f.def.accent, 'sr-transform');
      castStrike(sim, f, foe, QUICK_CHANGE[form - 1], false);
    },
  },
  special: {
    castTime: .48,
    cast(sim, f, foe) {
      const form = rollForm(sim, f);
      sim.fx('burst', f.idx, f.idx, f.x, f.y, f.face, .25, f.def.accent, 'sr-transform');
      castStrike(sim, f, foe, GRAND_ILLUSION[form - 1], true);
    },
  },
};

function forgeBlade(sim: Sim, f: Fighter) {
  const blade = (f.kit.srLastBlade ?? 0) % BLADE_NAMES.length + 1;
  f.kit.srLastBlade = f.kit.srBlade = blade;
  f.kit.srBladeUntil = sim.t + FORGED_SECONDS + (hasSig(f, 'tempered-edge') ? 2 : 0);
  f.kit.srBladeSwings = FORGED_SWINGS;
  sim.note(f, BLADE_NAMES[blade - 1], f.def.accent);
  return blade;
}

const tomas: Kit = {
  init(_sim, f) { f.kit.srBlade = 0; },
  tick(sim, f) {
    if (f.kit.srBlade && (sim.t + 1e-9 >= f.kit.srBladeUntil || f.kit.srBladeSwings <= 0)) f.kit.srBlade = 0;
  },
  rangeMul(_sim, f) {
    if (f.kit.srBlade === CLEAVER) return .83;
    if (f.kit.srBlade === RAPIER) return 1.22;
    if (f.kit.srBlade === GREATBLADE) return 1.1;
    return 1;
  },
  attackTempoMul(_sim, f) { return f.kit.srBlade === RAPIER ? 1.26 : 1; },
  windupMul(_sim, f) { return f.kit.srBlade === GREATBLADE ? 1.25 : 1; },
  guardDamageBonus(_sim, f) { return f.kit.srBlade === CLEAVER ? 8 : 0; },
  onAttackRelease(_sim, f) {
    if (f.kit.srBlade) f.kit.srBladeSwings--;
  },
  strikeBonus(_sim, f, _foe, heavy) {
    if (!heavy) return 1;
    const heat = f.kit.heat ?? 0;
    f.kit.heat = 0;
    return 1 + .15 * heat;
  },
  onLanded(sim, f, foe, blocked) {
    if (blocked) return;
    if (f.kit.weaponRelease === 1) f.kit.heat = Math.min(4, (f.kit.heat ?? 0) + 1);
    if (f.kit.srBlade !== GREATBLADE) return;
    const heading = datan2(foe.y - f.y, foe.x - f.x);
    const sweep = { reach: f.def.range * 1.1, cone: .25 };
    for (const rival of sim.enemiesOf(f)) {
      if (rival !== foe && inShape(f, heading, rival, sweep)) sim.skillHit(f, rival, .48, { canCrit: false, knock: 130 });
    }
  },
  active: {
    castTime: .28,
    canCast: (_sim, _f, foe) => !!foe,
    cast(sim, f) {
      forgeBlade(sim, f);
      sim.fx('premium-active', f.idx, f.idx, f.x, f.y, f.face, .3, f.def.accent, 'sr-anvil');
      sim.fx('burst', f.idx, f.idx, f.x, f.y, f.face, .25, f.def.accent, 'sr-forge-sparks');
    },
  },
  special: {
    castTime: .48,
    cast(sim, f, foe) {
      const blade = f.kit.srBlade || forgeBlade(sim, f);
      const heat = f.kit.heat ?? 0;
      f.kit.heat = 0;
      const strike = MASTERWORK[blade - 1];
      castStrike(sim, f, foe, strike, true, .22 * heat + (hasSig(f, 'tempered-edge') ? strike.power * .15 : 0));
    },
  },
};

export const SR_FORM_KITS = { 'stage-magician': zahara, blacksmith: tomas };
