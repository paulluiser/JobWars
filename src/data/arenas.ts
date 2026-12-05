import { Rng } from '../sim/rng';

export const ARENA_NAMES = {
  market: 'Job Fair Arena',
  downtown: 'Downtown Plaza',
  construction: 'Construction Site',
  hospital: 'Hospital Courtyard',
  'city-hall': 'City Hall & Campus',
  'farm-harbour': 'Farm & Harbour',
  theatre: 'Grand Theatre',
  'orbit-deck': 'Orbital Deck',
  kilnworks: 'Kilnworks',
  'tidal-docks': 'Tidal Docks',
  quarry: 'Stone Quarry',
  glassworks: 'Glassworks',
  'sky-garden': 'Sky Garden',
  'rail-yard': 'Rail Yard',
  'meteor-basin': 'Meteor Basin',
  'frost-vault': 'Frost Vault',
  'clockwork-court': 'Clockwork Court',
  'fungal-grotto': 'Fungal Grotto',
} as const;

export type ArenaId = keyof typeof ARENA_NAMES;
export const INTERACTIVE_ARENAS = [
  'market', 'downtown', 'construction', 'hospital', 'city-hall', 'farm-harbour', 'theatre', 'orbit-deck',
  'kilnworks', 'tidal-docks', 'quarry',
] as const satisfies readonly ArenaId[];
// Retired IDs remain recognized by the simulation for historical match data.
export const SELECTABLE_ARENAS = INTERACTIVE_ARENAS.map(id => [id, ARENA_NAMES[id]] as const);
export type ArenaChoice = ArenaId | 'auto';
export const DEFAULT_ARENA: ArenaId = 'market';

export function isArenaId(id: string): id is ArenaId {
  return SELECTABLE_ARENAS.some(([active]) => active === id);
}

export function randomArena(seed: number): ArenaId {
  const rng = new Rng(seed ^ 0x44db7417);
  return SELECTABLE_ARENAS[Math.floor(rng.range(0, SELECTABLE_ARENAS.length))][0];
}

export const ARENA_COVER_HOLD_MS = 4000;
export const ARENA_COVER_EXPAND_MS = 440;
export const ARENA_REVEAL_MS = ARENA_COVER_HOLD_MS + ARENA_COVER_EXPAND_MS + 120;
export const ARENA_RANDOM_REVEAL_MS = ARENA_REVEAL_MS + 500;
export const MATCH_ARENA_SIZE = 640;
export const MANUAL_ARENA_SIZE = 690;

export const ARENA_QUIRKS: Partial<Record<ArenaId, string>> = {
  market: 'Rolling crates settle into temporary cover.',
  downtown: 'A rotating sprinkler sweeps a lane and leaves slippery paving.',
  construction: 'Safety barricades rise and briefly block routes.',
  hospital: 'Recovery stations heal fighters standing nearby.',
  'city-hall': 'Rising civic bollards temporarily divide the central lane.',
  'farm-harbour': 'A rolling hay bale pushes fighters along its lane.',
  theatre: 'A sweeping spotlight exposes hidden fighters.',
  'orbit-deck': 'Low-gravity fields briefly lift fighters.',
};

const districts = ['downtown', 'construction', 'hospital', 'city-hall', 'farm-harbour', 'theatre'] as const;
const homeJobs = [
  ['courier', 'waiter', 'cleaner', 'merchant', 'police', 'chef', 'train-conductor', 'locksmith', 'photographer', 'boxer', 'butcher', 'gunsmith', 'tattoo-artist', 'gambler'],
  ['builder', 'welder', 'electrician', 'engineer', 'plumber', 'blacksmith', 'architect', 'drone-operator', 'glassblower', 'paleontologist', 'inventor', 'robotics-engineer'],
  ['nurse', 'doctor', 'scientist', 'programmer', 'mechanic', 'perfumer', 'observatory-keeper', 'pharmacist', 'x-ray-technician', 'epidemiologist'],
  ['teacher', 'accountant', 'lawyer', 'athlete', 'cartographer', 'clockmaker', 'jeweler', 'royal-guard', 'priest', 'quantum-physicist'],
  ['farmer', 'fisher', 'miner', 'pilot', 'soldier', 'firefighter', 'lighthouse-keeper', 'customs-inspector', 'florist', 'meteorologist', 'animal-trainer', 'deep-sea-diver', 'beekeeper', 'zookeeper', 'hunter', 'botanist'],
  ['tailor', 'barber', 'artist', 'musician', 'stage-magician', 'choreographer', 'puppeteer', 'sound-engineer', 'pastry-sculptor', 'author', 'mentalist', 'sculptor'],
];

export function homeArena(job: string): ArenaId {
  if (job === 'astronaut') return 'orbit-deck';
  return districts[homeJobs.findIndex((jobs) => jobs.includes(job))] ?? DEFAULT_ARENA;
}

export function storyArena(level: { id: string; chapter: number }): ArenaId {
  return level.id === '6-4' ? DEFAULT_ARENA : districts[level.chapter - 1] ?? DEFAULT_ARENA;
}

export function resolveArena(choice: ArenaChoice | undefined, jobs: readonly string[], seed: number): ArenaId {
  if (choice !== 'auto') return choice && isArenaId(choice) ? choice : DEFAULT_ARENA;
  if (!jobs.length) return DEFAULT_ARENA;
  // A separate RNG keeps the visual choice from consuming any combat rolls.
  return homeArena(jobs[Math.floor(new Rng(seed).next() * jobs.length)]);
}


// An independent roll keeps both home selection and combat RNG stable.
export function resolveMatchArena(choice: ArenaChoice | undefined, jobs: readonly string[], seed: number): ArenaId {
  if (choice !== 'auto' || !jobs.length) return resolveArena(choice, jobs, seed);
  const roll = new Rng(seed ^ 0x44db7417).next() * (2 * INTERACTIVE_ARENAS.length);
  const arena = INTERACTIVE_ARENAS[Math.floor(roll)];
  return arena && isArenaId(arena) ? arena : resolveArena(choice, jobs, seed);
}
