import type { FighterDef } from '../sim/types';

// Normal skills cycle sooner. Special charge also requires full rage.
const RECOVERY: Record<string, readonly [active: number, special: number, passive?: number]> = {
  chef: [8, 15.5, 4.5], firefighter: [12, 16.5], electrician: [11.75, 18, 4],
  nurse: [10.5, 19, 5.75], courier: [6.25, 18.5], fisher: [7.25, 14.75],
  farmer: [11.25, 19.5, 8], builder: [12.75, 17.75], miner: [12.25, 17],
  welder: [7.75, 15], plumber: [7, 14.5, 12], mechanic: [14.5, 20, 5.5],
  engineer: [12.5, 18.25], pilot: [9.5, 17.5, 7], merchant: [8.5, 15.75],
  waiter: [6.5, 16], cleaner: [10.25, 15.25, 6], tailor: [8.75, 14.25],
  barber: [9.75, 17.25], doctor: [10.75, 18.75], scientist: [11.5, 19.75],
  teacher: [8.25, 13.75], programmer: [10, 16.75, 30], accountant: [9.25, 16.25, 6],
  lawyer: [12, 15.1, 14], police: [14, 18.65], soldier: [13.5, 19.25],
  artist: [8.5, 16.6], musician: [9, 15.85, 4], athlete: [5.75, 15.45],
  'train-conductor': [7.5, 17.65, 3.75], blacksmith: [9.5, 16.15],
  locksmith: [7.25, 14, 4.25], architect: [9.75, 16.4, 5.25],
  'lighthouse-keeper': [7.5, 15.15], florist: [10.5, 17.35, 4.75],
  'stage-magician': [8, 15.35, 5], 'customs-inspector': [8.75, 16.85],
  'drone-operator': [9, 18.1, 3.25], photographer: [8.25, 16.35, 3.5],
  glassblower: [9.25, 17.85], choreographer: [8.5, 14.4, 4.5],
  clockmaker: [9.5, 18.35, 2.75], perfumer: [7, 16.1, 5.5],
  cartographer: [9.25, 17.45], puppeteer: [8.75, 16.2, 4],
  'sound-engineer': [7.5, 17.15, 5.75], jeweler: [8, 15.6],
  'pastry-sculptor': [8.5, 17.95, 4.25], 'observatory-keeper': [10.25, 19.6, 3],
};

export function applySkillBalance(fighter: FighterDef): FighterDef {
  const [normal, special, passive] = RECOVERY[fighter.id] ?? [fighter.active.cooldown, fighter.special.cooldown];
  return {
    ...fighter,
    passive: { ...fighter.passive, cooldown: passive },
    active: { ...fighter.active, cooldown: normal },
    special: { ...fighter.special, cooldown: special },
  };
}
