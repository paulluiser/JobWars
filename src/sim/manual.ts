export const ATTACK = 1;
export const ACTIVE = 2;
export const SPECIAL = 4;
export const CHARGE = 8;
export const INPUT_EXPIRY = 30;
export const INPUT_BUFFER = 9;
export const MANUAL_DELAY_MS = 135;

export interface ManualInput { x: number; y: number; buttons: number }
export interface ManualEvent extends ManualInput { team: 0 | 1; tick: number }
