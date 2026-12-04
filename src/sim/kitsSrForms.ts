import { PILOT_MOVES } from './pilotMoves';
import { datan2, dcos, dhypot, dsin } from './dmath';
import { hasSig } from './signatures';
import { cancelCue, expireHazard, targetLost } from './srShared';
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

/**
 * A form or blade strike. A special telegraphs first; if its target is lost during the telegraph and no other rival
 * stands in the marked shape, the strike is called off and `onLost` plays the hero's cancel state instead.
 */
function castStrike(sim: Sim, f: Fighter, foe: Fighter | undefined, strike: Strike, special: boolean, extraPower = 0,
  onLost?: () => void, onStrike?: (origin: Point, heading: number) => void) {
  const origin = { x: f.x, y: f.y };
  const heading = foe ? datan2(foe.y - f.y, foe.x - f.x) : f.face;
  const hit = () => {
    if (!sim.alive(f)) return;
    if (special && onLost && targetLost(sim, f, foe) && !sim.enemiesOf(f).some((rival) => !sim.untargetable(rival) && inShape(origin, heading, rival, strike))) {
      onLost();
      return;
    }
    onStrike?.(origin, heading);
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

const DECOY_LIFE = 3;
const DECOY_EVASION = .1;
const RING_RADIUS = 120;
const ENCORE_DELAY = .3;

function decoys(sim: Sim, f: Fighter) {
  return sim.hazards.filter((h) => !h.dead && h.kind === 'sr-decoy' && h.owner === f.idx);
}

/** Encore: the same form rolled twice in a row performs its encore on top of the form's attack. */
function encore(sim: Sim, f: Fighter, foe: Fighter | undefined, form: number, special: boolean) {
  sim.note(f, 'ENCORE!', f.def.accent);
  if (form === MIRROR) {
    for (const h of decoys(sim, f)) expireHazard(sim, h);
    for (const side of [-1, 1]) {
      const angle = f.face + side * Math.PI / 2;
      const x = Math.max(30, Math.min(sim.arenaSize - 30, f.x + dcos(angle) * 70));
      const y = Math.max(30, Math.min(sim.arenaSize - 30, f.y + dsin(angle) * 70));
      sim.spawnHazard({ kind: 'sr-decoy', owner: f.idx, x, y, vx: 0, vy: 0, r: 30, life: DECOY_LIFE });
    }
    sim.fx('clone', f.idx, f.idx, f.x, f.y, f.face, .4, f.def.accent, 'sr-mirror-encore');
    return;
  }
  if (form === EMBER) {
    const at = { x: f.x, y: f.y };
    sim.warnArea(f, at.x, at.y, RING_RADIUS, ENCORE_DELAY);
    sim.afterCast(f, ENCORE_DELAY, () => {
      sim.fx('premium-active', f.idx, f.idx, at.x, at.y, 0, .45, f.def.accent, 'sr-ember-ring');
      for (const rival of sim.enemiesOf(f)) {
        if (dhypot(rival.x - at.x, rival.y - at.y) > RING_RADIUS + rival.def.radius) continue;
        sim.skillHit(f, rival, .55, { dodgeable: !special, canCrit: false, knock: 160, statuses: [{ kind: 'burn', duration: 2 }] });
      }
    });
    return;
  }
  if (!foe) return;
  sim.fx('premium-active', f.idx, foe.idx, f.x, f.y, datan2(foe.y - f.y, foe.x - f.x), ENCORE_DELAY, f.def.accent, 'sr-silk-ribbon');
  sim.afterCast(f, ENCORE_DELAY, () => {
    if (targetLost(sim, f, foe) || sim.dist(f, foe) > 330 + foe.def.radius) return;
    sim.skillHit(f, foe, .45, { dodgeable: !special, canCrit: false, knock: 0, statuses: [{ kind: 'root', duration: .8 }] });
  });
}

function rollForm(sim: Sim, f: Fighter) {
  const form = 1 + Math.floor(sim.rng.next() * FORM_NAMES.length);
  const repeat = f.kit.srLastForm === form;
  f.kit.srLastForm = form;
  f.kit.srForm = form;
  const secondAct = hasSig(f, 'second-act');
  f.kit.srFormUntil = sim.t + 7 + (secondAct ? 2 : 0);
  f.kit.srEncore = 1;
  f.kit.srMirrorUntil = 0;
  if (secondAct) sim.applyStatus(f, { kind: 'haste', duration: 1.5 }, f.idx);
  sim.note(f, FORM_NAMES[form - 1], f.def.accent);
  return { form, repeat };
}

const zahara: Kit = {
  init(_sim, f) { f.kit.srForm = 0; f.kit.srLastForm = 0; },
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
  evasionBonus(sim, f) {
    return ((f.kit.srMirrorUntil ?? 0) > sim.t ? .14 : 0) + DECOY_EVASION * decoys(sim, f).length;
  },
  onDodge(sim, f) {
    // a decoy takes the blow and shatters
    const [decoy] = decoys(sim, f);
    if (!decoy) return;
    sim.fx('burst', f.idx, f.idx, decoy.x, decoy.y, 0, .25, f.def.accent, 'sr-decoy-shatter');
    expireHazard(sim, decoy);
  },
  active: {
    castTime: PILOT_MOVES['stage-magician'].duration,
    canCast: (sim, f, foe) => !!foe && sim.dist(f, foe) <= 205 + foe.def.radius,
    cast(sim, f, foe) {
      const { form, repeat } = rollForm(sim, f);
      const move = PILOT_MOVES['stage-magician'];
      const strike = QUICK_CHANGE[form - 1];
      const stillCasting = () => f.state === 'cast' && f.casting === 'active' && f.kit.srForm === form;
      sim.fx('burst', f.idx, f.idx, f.x, f.y, f.face, .25, f.def.accent, 'sr-transform');
      sim.afterCast(f, move.contact, () => {
        if (!stillCasting()) return;
        castStrike(sim, f, foe, { ...strike, power: strike.power * .72 }, false);
        if (repeat) encore(sim, f, foe, form, false);
      });
      sim.afterCast(f, move.follow, () => {
        if (stillCasting()) castStrike(sim, f, foe, {
          ...strike, power: strike.power * .28, impact: { canCrit: false, knock: form === EMBER ? 100 : 35 },
        }, false);
      });
    },
  },
  special: {
    castTime: .48,
    cast(sim, f, foe) {
      const { form, repeat } = rollForm(sim, f);
      sim.fx('burst', f.idx, f.idx, f.x, f.y, f.face, .25, f.def.accent, 'sr-transform');
      // cancel state: the target vanished during the reveal, so Zahara takes a bow and holds the act
      castStrike(sim, f, foe, GRAND_ILLUSION[form - 1], true, 0, () => {
        f.kit.srFormUntil += 3;
        f.kit.srEncore = 1;
        cancelCue(sim, f, 'TAKES A BOW');
      });
      if (repeat) encore(sim, f, foe, form, true);
    },
  },
};

function forgeBlade(sim: Sim, f: Fighter) {
  const blade = (f.kit.srLastBlade ?? 0) % BLADE_NAMES.length + 1;
  f.kit.srLastBlade = f.kit.srBlade = blade;
  f.kit.srBladeUntil = sim.t + bladeSeconds(f);
  f.kit.srBladeSwings = FORGED_SWINGS;
  sim.note(f, BLADE_NAMES[blade - 1], f.def.accent);
  return blade;
}

const bladeSeconds = (f: Fighter) => FORGED_SECONDS + (hasSig(f, 'tempered-edge') ? 2 : 0);

const STEAM_RADIUS = 95;
const STEAM_LIFE = 2.5;

const tomas: Kit = {
  init(_sim, f) { f.kit.srBlade = 0; },
  hazardTick(sim, h) {
    if (h.kind !== 'sr-steam') return;
    const f = sim.fighters[h.owner];
    for (const rival of sim.enemiesOf(f)) {
      const key = `blind${rival.idx}`;
      if (h.data[key] || sim.untargetable(rival) || dhypot(rival.x - h.x, rival.y - h.y) > h.r + rival.def.radius) continue;
      h.data[key] = 1;
      sim.applyStatus(rival, { kind: 'blind', duration: 1.5 }, f.idx);
    }
  },
  tick(sim, f) {
    // the fourth swing keeps its blade through its own recovery, so the strike that spends it is drawn with it
    if (f.kit.srBlade && (sim.t + 1e-9 >= f.kit.srBladeUntil || (f.kit.srBladeSwings <= 0 && f.state !== 'recover'))) f.kit.srBlade = 0;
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
      castStrike(sim, f, foe, strike, true, .22 * heat + (hasSig(f, 'tempered-edge') ? strike.power * .15 : 0), () => {
        // cancel state: the blade is quenched unused, so the heat and the blade's swings are kept
        f.kit.heat = Math.max(f.kit.heat ?? 0, heat);
        if (f.kit.srBlade) {
          f.kit.srBladeSwings = FORGED_SWINGS;
          f.kit.srBladeUntil = sim.t + bladeSeconds(f);
        }
        cancelCue(sim, f, 'BACK TO THE ANVIL');
      }, (origin, heading) => {
        // Quench Steam: the quench leaves a steam cloud over the strike
        const reach = Math.min(strike.reach * .55, 140);
        const x = Math.max(STEAM_RADIUS * .5, Math.min(sim.arenaSize - STEAM_RADIUS * .5, origin.x + dcos(heading) * reach));
        const y = Math.max(STEAM_RADIUS * .5, Math.min(sim.arenaSize - STEAM_RADIUS * .5, origin.y + dsin(heading) * reach));
        sim.fx('steam-vent', f.idx, f.idx, x, y, heading, .5, f.def.accent, 'sr-quench-steam');
        sim.spawnHazard({ kind: 'sr-steam', owner: f.idx, x, y, vx: 0, vy: 0, r: STEAM_RADIUS, life: STEAM_LIFE });
      });
    },
  },
};

export const SR_FORM_KITS = { 'stage-magician': zahara, blacksmith: tomas };
