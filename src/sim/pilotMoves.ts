export const PILOT_MOVES = {
  chef: { duration: .48, contact: .15, follow: .33 },
  firefighter: { duration: 1.38, pulses: [.18, .36, .56, .78, 1.02, 1.22] },
  'stage-magician': { duration: .54, contact: .3, follow: .46 },
} as const;

export function pilotCastPose(id: string, elapsed: number) {
  switch (id) {
    case 'chef': return elapsed < PILOT_MOVES.chef.contact ? 'active-ready' : 'active-cast';
    case 'stage-magician': return elapsed < PILOT_MOVES['stage-magician'].contact ? 'active-ready' : 'active-cast';
    case 'firefighter': {
      const [first, recoil, hold, sweep, secondSweep, finish] = PILOT_MOVES.firefighter.pulses;
      if (elapsed < first) return 'hose-start';
      if (elapsed < recoil) return 'hose-hold';
      if (elapsed < hold) return 'hose-recoil';
      if (elapsed < sweep) return 'hose-hold';
      if (elapsed < finish) return elapsed < secondSweep ? 'hose-sweep' : 'hose-recoil';
      return 'hose-finish';
    }
  }
}
