import { applySkillBalance } from './skillBalance';
import { PREMIUM_FIGHTERS } from './premium';
import type { FighterDef } from '../sim/types';
import { ROSTER2 } from './roster2';
import { BALANCE } from './balance';
import { RATINGS, statsFromRatings } from './attributes';
import { SSR_FIGHTERS } from './ssr';

/**
 * M2 roster: 6 jobs, one per role (Controller comes with the full 30 in M4).
 * Stats + player-facing skill text. Behaviour lives in src/sim/kits.ts; keep the
 * numbers in `detailed` in sync with it.
 */

const CHEF: FighterDef = {
  id: 'chef',
  displayName: 'Luca',
  name: 'Chef',
  title: 'Kitchen dept.',
  role: 'Fighter',
  mergedFrom: 'cook, baker',
  quirk: 'Collects ingredients from every hit and cooks mid-fight.',
  color: 0xf4f1ea,
  accent: 0xd9452b,
  skin: 0xf3c9a0,
  hp: 1450, atk: 110, def: 22, speed: 350, range: 148, radius: 32,
  windup: 0.24, recover: 0.26, attackCooldown: 0.42,
  accuracy: 0.86, evasion: 0.08, blockChance: 0.22, parryShare: 0.25, critChance: 0.1,
  chargeChance: 0.14, chargeTime: 0.75, chargeMult: 2.3, weight: 1.05,
  passive: {
    name: 'Mise en Place',
    simple: 'Every few hits, cooks a snack that heals and powers up.',
    detailed: 'Each swing that connects (hit or block) adds 1 ingredient. At 4, eats a dish: heals 6% max HP and gains one random buff for 6 s: Spicy (+20% ATK), Hearty (+20% DEF) or Light (+20% speed and swing speed).',
  },
  active: {
    name: 'Flambé',
    cooldown: 8.25,
    simple: 'Tosses fire from the wok and sets the enemy on fire.',
    detailed: 'Used when the foe is within 125% of reach. 125% ATK and Burn 2.5 s (2% max HP/s, healing −30%). An already-burning rival takes an 82% ATK hit followed by a 55% ATK flare-up with heavy knockback if they stay within reach.',
  },
  special: {
    name: 'Full Course',
    quote: 'Order up!',
    simple: 'Slams a covered platter on the enemy, then eats the meal: a heal and all three buffs.',
    detailed: 'If the rival is within 180% of reach, the platter lands for 150% skill power with strong knockback. 0.35 s later Luca heals 12% max HP and gains Spicy, Hearty and Light for 5 s.',
  },
};

const FIREFIGHTER: FighterDef = {
  id: 'firefighter',
  displayName: 'Rafa',
  name: 'Firefighter',
  title: 'Station 9',
  role: 'Tank',
  mergedFrom: 'firefighter, rescue worker',
  quirk: 'Fireproof, and water is a weapon.',
  color: 0xd63b2a,
  accent: 0xf2c230,
  skin: 0xe8b48a,
  hp: 1850, atk: 120, def: 32, speed: 300, range: 145, radius: 36,
  windup: 0.3, recover: 0.3, attackCooldown: 0.5,
  accuracy: 0.82, evasion: 0.04, blockChance: 0.32, parryShare: 0.15, critChance: 0.07,
  chargeChance: 0.15, chargeTime: 0.85, chargeMult: 2.4, weight: 1.35,
  passive: {
    name: 'Fireproof',
    simple: "Fire can't hurt them, and getting soaked only makes their gear tougher.",
    detailed: 'Immune to Burn from any source (100%). Can still get Wet but ignores its 15% Slow, and gains 8% DEF while Wet.',
  },
  active: {
    name: 'High-Pressure Hose',
    cooldown: 13,
    simple: 'A water blast that pushes the enemy back, soaks them and leaves a puddle.',
    detailed: 'Used when the foe is within 330 px. 1.38 s spray: five 34% ATK pulses and a 46% ATK finisher with stronger pushback, each applying Wet 4 s (Slow 15%, puts out Burn, makes Shock stun longer). The last burst leaves a 55 px puddle for 2 s that soaks rivals who step in.',
  },
  special: {
    name: 'Backdraft',
    quote: 'Stand back!',
    simple: 'Kicks a door down at the enemy, and a fireball follows it.',
    detailed: 'A rival within 520 units is hit by the flying door for 50% skill power. After a 0.4 s ground warning, the fireball deals 260% skill power within 95 units, knocks back and burns for 4 s. Wet rivals take 335% and lose Wet.',
  },
};

const ELECTRICIAN: FighterDef = {
  id: 'electrician',
  displayName: 'Jiro',
  name: 'Electrician',
  title: 'Grid maintenance',
  role: 'Mage',
  mergedFrom: 'electrician, lineman',
  quirk: 'Every 4th connection shocks. Deadly against wet targets.',
  color: 0x2a4a86,
  accent: 0xf5c518,
  skin: 0xd9a377,
  hp: 1350, atk: 126, def: 18, speed: 360, range: 150, radius: 30,
  windup: 0.22, recover: 0.24, attackCooldown: 0.4,
  accuracy: 0.88, evasion: 0.1, blockChance: 0.18, parryShare: 0.3, critChance: 0.1,
  chargeChance: 0.1, chargeTime: 0.7, chargeMult: 2.2, weight: 0.95,
  passive: {
    name: 'Live Wire',
    simple: 'Every 4th hit zaps harder. Wet enemies get stunned.',
    detailed: 'Every fourth connecting swing can deal +60% damage and stagger for 0.25 s, or stun Wet targets for 1 s.',
  },
  active: {
    name: 'Short Circuit',
    cooldown: 12,
    simple: 'Drops a shock trap; two traps link with a live wire.',
    detailed: 'Places a trap at its own position (max 2, lasts 9 s, arms after 0.6 s). An enemy bouncing into it takes 205% ATK and Stun 1 s (2 s if Wet). Two armed traps are joined by a live wire: a rival crossing it takes 50% ATK (once per second).',
  },
  special: {
    name: 'Blackout',
    quote: 'Lights out.',
    simple: 'The lights go out and lightning strikes the enemy five times, jumping off wet targets.',
    detailed: 'Blinds the initial target for 4 s. Five bolts strike 0.6 s apart within 330 units for 61% skill power each, then 110% on the final bolt. Each staggers, or stuns a Wet rival; a bolt on a Wet rival also chains to the nearest other rival within 260 units for 45%.',
  },
};

const NURSE: FighterDef = {
  id: 'nurse',
  displayName: 'Mina',
  name: 'Nurse',
  title: 'Ward 3, night shift',
  role: 'Support',
  mergedFrom: 'nurse, paramedic, caregiver',
  quirk: 'Never stops patching people up.',
  color: 0x7fcfc4,
  accent: 0xec6f95,
  skin: 0xf6d3b3,
  hp: 1500, atk: 96, def: 24, speed: 340, range: 145, radius: 31,
  windup: 0.24, recover: 0.24, attackCooldown: 0.42,
  accuracy: 0.88, evasion: 0.1, blockChance: 0.25, parryShare: 0.3, critChance: 0.08,
  chargeChance: 0.1, chargeTime: 0.75, chargeMult: 2.2, weight: 1,
  passive: {
    name: 'Bandage Wrap',
    simple: 'Wraps a bandage on anyone on her side who takes a big hit, healing part of it back.',
    detailed: 'When Mina or an ally loses 8% max HP or more in one blow, she wraps a bandage that heals 35% of that loss over 3 s. Internal cooldown about 6 s.',
  },
  active: {
    name: 'Clear!',
    cooldown: 15,
    simple: 'Shocks the enemy with paddles and gets a little health back.',
    detailed: 'Used when the foe is within 110% of reach. 165% ATK and Stun 0.9 s. Restores 5% of Mina’s max HP.',
  },
  special: {
    name: 'Code Blue',
    quote: 'Not on my watch.',
    simple: "Can't be knocked out for 5 seconds, then heals big.",
    detailed: 'Life Support for 5 s: HP can’t drop below 1. When it ends, heals 12% max HP.',
  },
};

const COURIER: FighterDef = {
  id: 'courier',
  displayName: 'Kai',
  name: 'Courier',
  title: 'Same-day delivery',
  role: 'Assassin',
  mergedFrom: 'driver, trucker, delivery, postal worker',
  quirk: 'The longer it rides, the harder it hits.',
  color: 0xf08a24,
  accent: 0x4a3426,
  skin: 0xc98f62,
  hp: 1300, atk: 114, def: 14, speed: 400, range: 140, radius: 29,
  windup: 0.18, recover: 0.2, attackCooldown: 0.32,
  accuracy: 0.9, evasion: 0.16, blockChance: 0.14, parryShare: 0.4, critChance: 0.15,
  chargeChance: 0.08, chargeTime: 0.6, chargeMult: 2.1, weight: 0.85,
  passive: {
    name: 'Express Delivery',
    simple: 'Turns speed into power: the next hit lands harder.',
    detailed: '+1 Momentum every 0.5 s while moving at full speed (max 8). The next swing that connects deals +10% per Momentum and spends it all.',
  },
  active: {
    name: 'Ram',
    cooldown: 5.5,
    simple: 'Steers the scooter straight into the enemy, leaving a skid mark.',
    detailed: 'Used when the foe is within 430 px. Launches at the foe at 950 px/s; on contact deals 125% ATK (plus the Momentum bonus) with big knockback, and leaves a 60 px skid mark for 2 s that slows rivals by 30%.',
  },
  special: {
    name: 'Rush Hour',
    quote: 'Sign here!',
    simple: 'A delivery truck runs the enemy over three times, then a parcel explodes.',
    detailed: "A horn honks and the rival's spot is marked for 0.3 s. Three truck passes deal 95% skill power each with sideways knockback. The parcel bomb finishes with 125% skill power and a 0.85 s stun.",
  },
};

const FISHER: FighterDef = {
  id: 'fisher',
  displayName: 'Finn',
  name: 'Fisher',
  title: 'Harbor, pier 4',
  role: 'Marksman',
  mergedFrom: 'fisherman, sailor',
  quirk: 'Longest reach. Patience turns into crits.',
  color: 0x3f7d5a,
  accent: 0xe9c46a,
  skin: 0xe2b48c,
  hp: 1400, atk: 120, def: 16, speed: 330, range: 178, radius: 30,
  windup: 0.26, recover: 0.24, attackCooldown: 0.45,
  accuracy: 0.93, evasion: 0.1, blockChance: 0.16, parryShare: 0.3, critChance: 0.08,
  chargeChance: 0.1, chargeTime: 0.7, chargeMult: 2.2, weight: 0.95,
  passive: {
    name: 'Patient Angler',
    simple: 'Gets more critical hits the longer nobody hits them.',
    detailed: '+4% crit chance per full second without taking damage (max +40%). Resets when damaged.',
  },
  active: {
    name: 'Hook & Reel',
    cooldown: 7,
    simple: 'Hooks a far-away enemy, reels them in and soaks them.',
    detailed: 'Used when the foe is 170–470 px away. Casts a hook at 1000 px/s; on hit 120% ATK, yanks the foe toward the Fisher, Stuns 0.35 s and applies Wet 3 s.',
  },
  special: {
    name: 'The Big One',
    quote: "It's a monster!",
    simple: 'A giant fish leaps out under the enemy and soaks them.',
    detailed: 'A 0.6 s shadow marks a 115-unit splash zone. Rivals caught inside take 320% skill power, a 0.85 s stun and Wet for 4 s.',
  },
};

const ROLE_REACH: Record<FighterDef['role'], number> = {
  Assassin: 141,
  Tank: 139,
  Fighter: 156,
  Controller: 158,
  Mage: 185,
  Support: 178,
  Marksman: 201,
};

const ROLE_ATTACK: Partial<Record<FighterDef['role'], { center: number; spread: number }>> = {
  Fighter: { center: 126, spread: 0.6 },
  Controller: { center: 125, spread: 0.6 },
  Mage: { center: 104, spread: 0.25 },
  Support: { center: 103, spread: 0.25 },
  Marksman: { center: 108, spread: 0.25 },
};

/** Calibrate swing damage by role while keeping the tuned strength of each kit. */
export const applyJobBalance = (d: FighterDef, b = BALANCE[d.id] ?? { atk: 1, hp: 1 }): FighterDef => {
  const attack = d.atk * b.atk;
  const role = ROLE_ATTACK[d.role];
  const atk = role ? role.center + (attack - 120) * role.spread : attack;
  return {
    ...d,
    atk: Math.round(atk),
    skillAtk: role ? Math.round(attack) : undefined,
    hp: Math.round((d.hp * b.hp) / 10) * 10,
  };
};

/** Keep the individual ratings within the reach and movement profile for the job's role. */
const profiled = (d: Omit<FighterDef, keyof ReturnType<typeof statsFromRatings>>): FighterDef => {
  const p = { ...d, ...statsFromRatings(RATINGS[d.id]) };
  p.range = Math.round(ROLE_REACH[p.role] + (p.range - 154) * 0.38);
  if (p.role === 'Assassin') {
    p.speed += 45;
    p.windup *= 0.86;
    p.recover *= 0.86;
    p.attackCooldown *= 0.86;
  }
  if (p.role === 'Tank') p.def += 4;
  return p;
};

const STANDARD: FighterDef[] = [CHEF, FIREFIGHTER, ELECTRICIAN, NURSE, COURIER, FISHER, ...ROSTER2];
export const DESIGNED = [...STANDARD, ...PREMIUM_FIGHTERS, ...SSR_FIGHTERS].map((fighter) => applySkillBalance(profiled(fighter)));
export const ROSTER: FighterDef[] = DESIGNED.map((d) => applyJobBalance(d));
export const COMMON_ROSTER = ROSTER.slice(0, STANDARD.length);

export const byId = (id: string) => ROSTER.find((d) => d.id === id);
