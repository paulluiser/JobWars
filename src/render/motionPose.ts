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
