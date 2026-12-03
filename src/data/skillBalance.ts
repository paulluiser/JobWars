import type { FighterDef } from '../sim/types';

// Active and passive recovery per hero. Specials have no cooldown: they fire whenever rage is full.
const RECOVERY: Record<string, readonly [active: number, passive?: number]> = {
  chef: [8, 4.5], firefighter: [12], electrician: [11.75, 4],
  nurse: [10.5, 8.5], courier: [6.25], fisher: [7.25],
  farmer: [11.25, 8], builder: [12.75], miner: [12.25],
  welder: [7.75], plumber: [7, 12], mechanic: [14.5, 5.5],
  engineer: [12.5], pilot: [9.5, 7], merchant: [8.5],
  waiter: [6.5], cleaner: [10.25, 6], tailor: [8.75],
  barber: [9.75], doctor: [10.75], scientist: [11.5],
  teacher: [8.25], programmer: [10, 30], accountant: [9.25, 6],
  lawyer: [12, 14], police: [14], soldier: [13.5],
  artist: [8.5], musician: [9, 4], athlete: [5.75],
  'train-conductor': [7.5, 8], blacksmith: [10],
  locksmith: [7.25, 4.25], architect: [9.75, 1.5],
  'lighthouse-keeper': [7.5], florist: [10.5],
  'stage-magician': [11], 'customs-inspector': [8.75],
  'drone-operator': [8, 3.25], photographer: [8.25, 3.5],
  glassblower: [9.25], choreographer: [8.5],
  clockmaker: [9.5], perfumer: [7, 5.5],
  cartographer: [9.25], puppeteer: [6, 2.25],
  'sound-engineer': [7.5], jeweler: [8],
  'pastry-sculptor': [8.5, 1.5], 'observatory-keeper': [10],
  'paleontologist': [9.5],
  'meteorologist': [8.5],
  'royal-guard': [10.5],
  'astronaut': [8, 5.5],
  'boxer': [6.5],
  'animal-trainer': [7.5],
  'x-ray-technician': [7, 12],
  'priest': [9],
  'pharmacist': [8.75],
  'author': [6],
  'deep-sea-diver': [10.5, 6],
  hunter: [8], sculptor: [12], inventor: [8], 'robotics-engineer': [11],
  gunsmith: [7.5], epidemiologist: [9, 4], 'tattoo-artist': [8],
  botanist: [9, 3], gambler: [7], 'quantum-physicist': [8.5, 6],
};

export function applySkillBalance(fighter: FighterDef): FighterDef {
  const [normal, passive] = RECOVERY[fighter.id] ?? [fighter.active.cooldown, fighter.passive.cooldown];
  // passives recover at 70% of their listed time; actives at 85%, so basic attacks keep a real share of the damage
  const faster = (seconds: number, share: number) => Math.round(seconds * share) / 100;
  return {
    ...fighter,
    passive: { ...fighter.passive, cooldown: passive === undefined ? undefined : faster(passive, 70) },
    active: { ...fighter.active, cooldown: faster(normal, 85) },
  };
}
