import { attackStyle } from '../data/attackStyles';
import type { Fighter, FxKind, SimEvent } from '../sim/types';

export const SKILL_SHEETS = {
  farmer: { poses: 5, cells: ['spin-start', 'spin-front', 'spin-back', 'spin-side', 'spin-recover', 'scythe-spin'] },
  firefighter: { poses: 4, cells: ['hose-start', 'hose-hold', 'hose-recoil', 'hose-finish', 'hose-jet', 'hose-splash'] },
  fisher: { poses: 4, cells: ['hook-start', 'hook-cast', 'hook-reel', 'hook-finish', 'hook-lure', 'hook-wake'] },
  mechanic: { poses: 5, cells: ['mech-idle', 'mech-step-a', 'mech-step-b', 'mech-coil', 'mech-strike', 'mech-impact'] },
  'stage-magician': { poses: 3, cells: ['decoy-cast', 'curtain-fold', 'curtain-release', 'decoy', 'curtain-portal', 'curtain-impact'] },
} satisfies Record<string, { poses: number; cells: string[] }>;

const CAST_CELLS = ['active-ready', 'active-release', 'special-ready', 'special-release', 'active-effect', 'special-effect'];
export const skillSheetLayout = (id: string) => SKILL_SHEETS[id as keyof typeof SKILL_SHEETS] ?? { poses: 4, cells: CAST_CELLS };

export const ATTACK_SHEET_LAYOUT = { poses: 4, cells: ['basic-aim', 'basic-fire', 'heavy-aim', 'heavy-fire', 'basic-effect', 'heavy-effect'] };

export interface SkillSheet {
  atlas?: { src: string; frames: Record<string, [x: number, y: number, width: number, height: number]> };
  poses: Record<string, string>;
  effects: Record<string, string>;
  /** Offsets in puppet units relative to the registered feet, facing right. */
  tips?: Record<string, readonly [x: number, y: number]>;
}

export const SKILL_TIPS: Record<string, SkillSheet['tips']> = {
  firefighter: { 'hose-hold': [68, -77], 'hose-recoil': [67, -77], 'hose-finish': [51, -62] },
  fisher: { 'hook-start': [-42, -131], 'hook-cast': [69, -88], 'hook-reel': [75, -117], 'hook-finish': [72, -89] },
};

export const skillArtKey = (id: string, part: string) => `skill/${id}/${part}`;

export function skillPose(f: Fighter, now: number, stride: number, speed: number, has?: (name: string) => boolean): string | undefined {
  const active = f.state === 'cast' && f.casting === 'active';
  const t = f.stateT;
  const step = Math.floor(stride / Math.PI) % 2;
  switch (f.def.id) {
    case 'farmer':
      if (!active) return;
      if (t < .22) return 'spin-start';
      if (t >= 1.05) return 'spin-recover';
      return ['spin-front', 'spin-back', 'spin-side'][Math.floor((t - .22) / .11) % 3];
    case 'firefighter':
      if (!active) return;
      if (t < .16) return 'hose-start';
      if (t >= 1.38) return 'hose-finish';
      return Math.floor(t / .125) % 2 ? 'hose-recoil' : 'hose-hold';
    case 'fisher':
      if (f.state === 'ko' || f.state === 'stun' || f.state === 'stagger') return;
      if ((f.kit.reelUntil ?? 0) > now && (active || f.state === 'move')) return 'hook-reel';
      if (active) return t < .1 ? 'hook-start' : t < .29 ? 'hook-cast' : 'hook-finish';
      break;
    case 'mechanic':
      if ((f.kit.mechUntil ?? 0) <= now || f.state === 'ko') return;
      if (f.state === 'windup' || f.state === 'charge') return 'mech-coil';
      if (f.state === 'recover' && t < .15) return 'mech-strike';
      return f.state === 'move' && speed >= 25 ? (step ? 'mech-step-b' : 'mech-step-a') : 'mech-idle';
    case 'stage-magician':
      if (active) return 'decoy-cast';
      if (f.state === 'cast' && f.casting === 'special') return 'curtain-release';
      break;
    case 'miner':
      if (active) return f.kit.popped ? 'active-release' : 'active-ready';
      break;
    case 'scientist':
      if (f.state === 'move' && speed < 90 && (f.kit.hydeUntil ?? 0) > now) return 'special-release';
      break;
  }
  const weapon = attackStyle(f.def.id);
  if (f.state === 'windup' || f.state === 'charge' || (f.state === 'recover' && t < .15 && f.kit.weaponRelease)) {
    const pose = f.state === 'windup' ? 'basic-aim' : f.state === 'charge' ? 'heavy-aim' : f.kit.weaponRelease === 2 ? 'heavy-fire' : 'basic-fire';
    if (has?.(pose)) return pose;
    if (weapon.useSkillPose) return f.state === 'recover' ? 'active-release' : 'active-ready';
  }
  if (f.state !== 'cast' || !f.casting) return;
  const slot = f.casting === 'active' ? 0 : 1;
  const beat = CAST_RELEASE[f.def.id]?.[slot] ?? f.stateDur * .24;
  const release = Math.min(beat, Math.max(0, f.stateDur - .08));
  return `${f.casting}-${t < release ? 'ready' : 'release'}`;
}

// Lead the actual release slightly so the gesture reads before impact.
const CAST_RELEASE: Record<string, readonly [number, number]> = {
  blacksmith: [.19, .37], architect: [.08, .4], builder: [.14, .4],
  'drone-operator': [.19, .4], clockmaker: [.12, .36],
  photographer: [.12, .38], locksmith: [.08, .2],
  'pastry-sculptor': [.12, .4], 'observatory-keeper': [.2, .4],
  scientist: [.22, .34], tailor: [.08, .42], courier: [.06, .15],
};

type CastEffect = 'active-effect' | 'special-effect';
type EffectEvent = Extract<SimEvent, { type: 'fx' }>;

const COMMON_CAST_EFFECTS: Record<string, readonly [FxKind | null, FxKind | null]> = {
  accountant: ['shot', 'explosion'], artist: [null, 'clone'], athlete: [null, 'shot'],
  barber: ['stream', 'slashx'], builder: [null, 'drop'], chef: ['cone', 'feast'],
  cleaner: [null, 'stream'], courier: ['ram', 'truck'], doctor: ['shot', 'heartbeat'],
  electrician: [null, 'bolt'], engineer: [null, 'ground-impact'], lawyer: ['slashx', 'drop'],
  merchant: ['shot', 'burst'], miner: ['burst', 'drop'], musician: ['shockwave', 'shockwave'],
  nurse: ['zap', 'heartbeat'], pilot: ['shot', 'drop'], plumber: ['shot', 'steam-vent'],
  police: ['shot', 'ram'], programmer: ['shot', 'burst'], scientist: ['drop', 'burst'],
  soldier: [null, 'shot'], tailor: ['shot', 'slashx'], teacher: ['shot', 'drop'],
  waiter: [null, 'shot'], welder: ['cone', 'ground-impact'],
};

export function castEffectFor(id: string, event: EffectEvent): CastEffect | undefined {
  const [active, special] = COMMON_CAST_EFFECTS[id] ?? [];
  // Shared cues also fire for passives and unrelated projectile stages.
  if (id === 'chef' && event.fx === 'feast' && !event.dur) return;
  if (id === 'lawyer' && event.fx === 'drop' && event.dur < .1) return;
  if (id === 'merchant' && event.fx === 'burst' && event.prop !== 'coins') return;
  if (id === 'accountant' && event.prop === 'coins') return;
  if (id === 'miner' && event.fx === 'burst' && event.prop !== 'burrow-emerge') return;
  if (id === 'musician') {
    if (event.fx !== 'shockwave' || event.color !== 0xef233c) return;
    return event.dur > .4 ? 'active-effect' : 'special-effect';
  }
  if (id === 'waiter' && event.fx === 'shot' && event.prop !== 'potion') return 'active-effect';
  if (event.fx === active || event.fx === 'premium-active') return 'active-effect';
  if (event.fx === special || event.fx === 'premium' || event.fx === 'premium-lane') return 'special-effect';
}

export const ACTIVE_HAZARD_ART: Readonly<Record<string, string>> = {
  wall: 'builder', beam: 'engineer', tray: 'waiter', ball: 'athlete', grenade: 'soldier',
};
