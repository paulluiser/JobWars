import type { SkillSheet } from './skillSheet';
import type { FighterState } from '../sim/types';

export const MOTION_POSES = [
  'idle', 'step-a', 'step-b', 'windup', 'strike', 'charge', 'active', 'special',
] as const;
export type MotionPose = typeof MOTION_POSES[number];
export const MOTION_COLUMNS = 4;
/** The art redo's full frame set (art/SPRITE_STANDARD.md): body sheet 1–20, then skill and scene poses, then the tool. */
export const REDO_BODY = [
  'idle-1', 'idle-2', 'run-1', 'run-2', 'run-3', 'run-4', 'dash', 'dodge', 'block', 'hit-light', 'hit-heavy', 'stunned',
  'attack-windup', 'attack-strike', 'attack-follow', 'attack-recover', 'charge-hold', 'charge-release', 'knockdown', 'get-up',
  'active-ready', 'active-cast', 'special-ready', 'special-cast', 'victory', 'intro', 'ko-fall', 'ko-down', 'tool',
] as const;
export type RedoFrame = typeof REDO_BODY[number];
const ACTION_SIBLING: Partial<Record<RedoFrame, RedoFrame>> = {
  'active-cast': 'active-ready', 'active-ready': 'active-cast',
  'special-cast': 'special-ready', 'special-ready': 'special-cast',
  'hit-light': 'hit-heavy', 'hit-heavy': 'hit-light',
};

/** Hold the nearest drawn sibling in a locomotion loop when a cut was rejected. */
export function availableRedoPose<T>(frames: Record<string, T> | undefined, pose: RedoFrame): T | undefined {
  if (!frames) return;
  const exact = frames[pose];
  if (exact) return exact;
  if (pose === 'idle-1' || pose === 'idle-2') return frames[pose === 'idle-1' ? 'idle-2' : 'idle-1'];
  const sibling = ACTION_SIBLING[pose];
  if (sibling) return frames[sibling];
  if (pose.startsWith('run-')) {
    const step = Number(pose.slice(-1));
    for (const offset of [3, 1, 2]) {
      const sibling = frames[`run-${(step - 1 + offset) % 4 + 1}`];
      if (sibling) return sibling;
    }
  }
}

const FOLLOW_UP_FALLBACKS: Partial<Record<RedoFrame, readonly RedoFrame[]>> = {
  'attack-windup': ['charge-hold', 'attack-recover'],
  'attack-strike': ['attack-follow', 'charge-release'],
  'attack-follow': ['attack-strike', 'attack-recover'],
  'attack-recover': ['attack-windup', 'attack-follow'],
  'charge-hold': ['attack-windup', 'attack-recover'],
  'charge-release': ['attack-strike', 'attack-follow'],
  // a hero whose skill cells were both dropped (Omar) holds a drawn strike pose instead of vanishing
  'active-ready': ['charge-hold', 'attack-windup'],
  'active-cast': ['charge-release', 'attack-strike'],
  'special-ready': ['charge-hold', 'attack-windup'],
  'special-cast': ['charge-release', 'attack-strike'],
  'hit-light': ['stunned', 'block'],
  'hit-heavy': ['stunned', 'block'],
  'ko-fall': ['knockdown', 'ko-down'],
};

/** Use the closest available drawn pose when a source frame was rejected during the cut. */
export function followUpFallback<T>(frames: Record<string, T> | undefined, pose: RedoFrame): T | undefined {
  if (!frames) return;
  for (const sibling of FOLLOW_UP_FALLBACKS[pose] ?? []) {
    if (frames[sibling]) return frames[sibling];
  }
}

/** The redo effect sheet's 24 frames, in order. */
export const REDO_FX = [
  'trail-1', 'trail-2', 'trail-3', 'impact-1', 'impact-2', 'impact-3', 'charged-1', 'charged-2', 'charged-3',
  'charge-glow-1', 'charge-glow-2', 'dash-trail', 'active-1', 'active-2', 'active-3', 'active-4', 'active-5', 'active-6',
  'special-ground', 'special-back', 'special-1', 'special-2', 'special-3', 'special-end',
] as const;
export const REDO_COLUMNS = 6;
/** One redo atlas: cell size and the frame names that came out, in atlas order ('' = a cell that failed to cut). */
export interface RedoSheet { src: string; cell: number; names: string[]; rects?: (readonly [number, number, number, number] | null)[] }
export interface RedoArt { body: RedoSheet; fx: RedoSheet; kit?: RedoSheet[]; forms?: Record<string, RedoSheet> }
/** Redo heroes fall back to the rebuilt SR2 base and keep separately drawn effects. */
export function filterLegacyFighterSprites<T extends {
  redo?: unknown;
  body?: string;
  weapon?: string;
  offhand?: string;
  knockout?: string;
  motion?: MotionSheet;
  srMotion?: Record<string, MotionSheet>;
  srProps?: Record<string, string>;
  ssr?: SsrArt;
  skill?: SkillSheet;
  attack?: SkillSheet;
}>(entry: T): T {
  if (!entry.redo) return entry;
  const filtered: T = { ...entry };
  delete filtered.body;
  delete filtered.weapon;
  delete filtered.offhand;
  delete filtered.knockout;
  delete filtered.motion;
  if (entry.ssr) {
    filtered.ssr = { ...entry.ssr };
    delete filtered.ssr.combat;
  }
  if (entry.srProps) filtered.srProps = Object.fromEntries(Object.entries(entry.srProps)
    .filter(([name]) => !/^sr-(?:astronaut-|boxer-.*-pose$|boxer-count-)/.test(name)));
  const base = entry.srMotion?.base;
  filtered.srMotion = base && /\/sr2-motion-base\.(?:png|webp)$/.test(base.src) ? { base } : undefined;
  for (const kind of ['skill', 'attack'] as const) {
    const sheet = entry[kind];
    if (!sheet) continue;
    const frames = sheet.atlas && Object.fromEntries(Object.entries(sheet.atlas.frames).filter(([name]) => name.endsWith('-effect')));
    const atlas = sheet.atlas && frames && Object.keys(frames).length ? { ...sheet.atlas, frames } : undefined;
    filtered[kind] = atlas || Object.keys(sheet.effects).length ? { poses: {}, effects: sheet.effects, atlas } : undefined;
  }
  return filtered;
}

export interface MotionSheet {
  src: string;
  cell: number;
}

export interface CombatSheet {
  src: string;
  frames: Record<string, [x: number, y: number, width: number, height: number]>;
}

export interface SsrSheet {
  src: string;
  frames: Record<string, { rect: CombatSheet['frames'][string]; origin: [number, number] }>;
}

export interface SsrArt {
  combat?: SsrSheet;
  layers: Record<string, SsrSheet>;
  poses: string[];
  effects: Record<string, { src: string; origin: [number, number] }>;
  aliases: Record<string, string>;
}

export const SSR_COMBAT_NAMES: Record<MotionPose, string> = {
  idle: 'idle', 'step-a': 'move-a', 'step-b': 'move-b', windup: 'windup',
  strike: 'attack', charge: 'charge', active: 'active-cast', special: 'special-open',
};

export function motionPose(state: FighterState, elapsed: number, stride: number, speed: number, casting: 'active' | 'special' | null): MotionPose {
  switch (state) {
    case 'move': return speed < 25 ? 'idle' : Math.floor(stride / Math.PI) % 2 === 0 ? 'step-a' : 'step-b';
    case 'windup': return 'windup';
    case 'recover': return elapsed < 0.14 ? 'strike' : 'idle';
    case 'charge': return 'charge';
    case 'cast': return casting === 'special' ? 'special' : 'active';
    case 'stun':
    case 'stagger': return 'charge';
    case 'ko': return 'idle';
  }
}

export function ssrCombatPose(
  state: FighterState, elapsed: number, stride: number, speed: number, casting: 'active' | 'special' | null,
  guard: boolean, hurt: boolean, poses: readonly string[], skillPose: number,
): string {
  if (state === 'ko') return 'knockout';
  if (state === 'stagger' || state === 'stun' || hurt) return 'hit-stagger';
  if (guard) return 'block';
  const pose = poses[skillPose - 1];
  if (pose) return pose;
  if (state === 'recover' && elapsed >= .14) return 'recovery';
  return SSR_COMBAT_NAMES[motionPose(state, elapsed, stride, speed, casting)];
}

/** What the fighter view knows this frame, beyond the sim state, for picking a redo frame. */
export interface RedoCue {
  state: FighterState; elapsed: number; duration: number; casting: 'active' | 'special' | null;
  speed: number; dashSpeed: number; stride: number; time: number;
  heavyRelease: boolean; heavyHit: boolean; dodging: boolean; blocking: boolean;
  followUpPhase?: number;
  knocked: boolean; gettingUp: boolean; celebrating: boolean; intro: boolean;
  /** Seconds spent in the idle loop so far: the loop starts on its first frame (falls back to `time`). */
  idleT?: number;
}

/**
 * The redo body frame for this moment: every fighter state and view event has its own drawn frame.
 * Priority, highest first: victory → intro → knockdown → get-up → dodge → block → the sim state (stun, hit,
 * attack, charge, cast, KO) → dash → run → idle. Idle is only the fallback of a standing `move`.
 */
/** Each idle drawing holds this long before the loop swaps to the other one. */
export const IDLE_BEAT = .7;
/** Below this speed a `move` fighter is standing. */
export const IDLE_SPEED = 25;
/** A fighter coming out of a run must stand still this long before the idle loop starts (no flicker on turns). */
export const IDLE_ENTER = .12;

export function redoPose(c: RedoCue): RedoFrame {
  if (c.celebrating) return 'victory';
  if (c.intro) return 'intro';
  if (c.knocked) return 'knockdown';
  if (c.gettingUp) return 'get-up';
  if (c.dodging) return 'dodge';
  if (c.blocking && c.state !== 'cast') return 'block';
  const p = c.duration > 0 ? c.elapsed / c.duration : 0;
  switch (c.state) {
    case 'stun': return 'stunned';
    case 'stagger': return c.heavyHit ? 'hit-heavy' : 'hit-light';
    case 'windup': return 'attack-windup';
    case 'charge': return 'charge-hold';
    case 'recover':
      if (c.followUpPhase === 1 && c.elapsed >= .07) return c.heavyRelease ? 'charge-hold' : 'attack-windup';
      if (c.followUpPhase === 2) {
        if (p < .45) return c.heavyRelease ? 'charge-release' : 'attack-strike';
        return p < .8 ? 'attack-follow' : 'attack-recover';
      }
      if (c.heavyRelease) return c.elapsed < .18 ? 'charge-release' : 'attack-recover';
      return c.elapsed < .08 ? 'attack-strike' : c.elapsed < .2 ? 'attack-follow' : 'attack-recover';
    case 'cast':
      return c.casting === 'special' ? (p < .45 ? 'special-ready' : 'special-cast') : (p < .45 ? 'active-ready' : 'active-cast');
    case 'ko': return 'ko-fall';
    default:
      if (c.speed < 25) return Math.floor((c.idleT ?? c.time) / IDLE_BEAT) % 2 ? 'idle-2' : 'idle-1';
      if (c.speed > c.dashSpeed) return 'dash';
      return (['run-1', 'run-2', 'run-3', 'run-4'] as const)[Math.floor(c.stride / (Math.PI / 2)) % 4];
  }
}
