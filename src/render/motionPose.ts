import type { FighterState } from '../sim/types';

export const MOTION_POSES = [
  'idle', 'step-a', 'step-b', 'windup', 'strike', 'charge', 'active', 'special',
] as const;
export type MotionPose = typeof MOTION_POSES[number];
export const MOTION_COLUMNS = 4;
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
  combat: SsrSheet;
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
