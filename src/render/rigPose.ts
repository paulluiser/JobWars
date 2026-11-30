export type WeaponPose = 'swing' | 'aim' | 'carry';

export const WEAPON_POSES = {
  swing: { rest: 1.42, wind: 0.48, strike: 1.98 },
  aim: { rest: 1.36, wind: 1.04, strike: 1.6 },
  carry: { rest: 1.4, wind: 1.03, strike: 1.69 },
} satisfies Record<WeaponPose, { rest: number; wind: number; strike: number }>;

// Move through the front layer while winding up. Only an arm angled visibly behind the
// shoulder belongs on the far side of the torso.
export const armIsBehind = (angle: number, pose: WeaponPose) => pose === 'swing' && angle < 0.22;
