import type { Fighter } from './types';

/**
 * Visible kit counters (docs/SKILL_DESIGN.md: "every lasting state is visible"). Each entry reads the kit state a
 * hero's passive builds and returns pips for the fighter view to draw over the hero. Render-only: nothing here feeds
 * back into the sim. `now` is the sim time.
 */
export interface KitMeter { value: number; max: number; color: number }

type MeterFn = (f: Fighter, now: number) => KitMeter | null;
const m = (value: number, max: number, color: number): KitMeter => ({ value: Math.max(0, Math.min(max, value)), max, color });

const METERS: Record<string, MeterFn> = {
  chef: (f) => m(f.kit.ingredients ?? 0, 4, 0xffb14a),
  electrician: (f) => m((f.kit.landed ?? 0) % 4, 4, 0xfff27a),
  nurse: (f, now) => m((f.kit.passiveReadyAt ?? 0) <= now ? 1 : 0, 1, 0x6dff9a),
  courier: (f) => m(f.kit.momentum ?? 0, 8, 0xf08a24),
  fisher: (f) => m(Math.floor(Math.min(10, f.kit.calm ?? 0)), 10, 0x9fd8ff),
  welder: (f, now) => m((f.kit.hotUntil ?? 0) > now ? 5 : Math.floor((f.kit.heat ?? 0) / 20), 5, 0xff6a3a),
  merchant: (f) => m(Math.floor((f.kit.bank ?? 0) / 2), 5, 0xffd23f),
  waiter: (f) => m(f.kit.crit ? 1 : 0, 1, 0xffffff),
  barber: (f, now) => m((f.kit.comboT ?? 0) > now ? Math.min(6, f.kit.combo ?? 0) : 0, 6, 0xe63946),
  doctor: (f) => m(f.kit.dxReady ? 3 : (f.kit.dx ?? 0) % 3, 3, 0x4ea8de),
  police: (f) => m(f.kit.bash ? 1 : 0, 1, 0xc0c7d0),
  soldier: (f, now) => m((f.kit.reloadUntil ?? 0) > now ? 0 : 6 - (f.kit.shots ?? 0), 6, 0xcfd8b0),
  athlete: (f, now) => m((f.kit.warmT ?? 0) > now ? Math.min(6, f.kit.warm ?? 0) : 0, 6, 0xffb703),
  // A tier
  farmer: (f) => m(f.kit.cropsRipe ?? 0, 4, 0x9bd16a),
  builder: (f, now) => m(((f.kit.hatReadyAt ?? 0) <= now ? 1 : 0) + (f.kit.brick ? 1 : 0), 2, 0xffd23f),
  miner: (f, now) => m((f.kit.gemT ?? 0) > now ? f.kit.gems ?? 0 : 0, 5, 0x7fe3ff),
  plumber: (f) => m(f.kit.pipes ?? 0, 3, 0x2a9d8f),
  mechanic: (f) => m(f.kit.scrap ?? 0, 4, 0x9aa3ad),
  engineer: (f) => m(f.kit.measure ?? 0, 3, 0x3a86ff),
  pilot: (f) => m(f.statuses.some((s) => s.kind === 'airborne') ? 5 : Math.floor((f.kit.calm ?? 0) / (f.def.passive.cooldown ?? 7) * 5), 5, 0xf2f2f2),
  tailor: (f) => m(f.kit.lastThread ?? 0, 5, 0xffca3a),
  scientist: (f) => m(1, 1, [0x86e04a, 0x6fc3ff, 0xb07cff][((f.kit.nextHypo ?? 1) - 1) % 3]),
  teacher: (f) => m(f.kit.notes ?? 0, 3, 0x2a9d8f),
  programmer: (f, now) => m((f.kit.undoT ?? -99) <= now - (f.def.passive.cooldown ?? 30) ? 1 : 0, 1, 0x4cc9f0),
  accountant: (f) => m(Math.floor((f.kit.debt ?? 0) / (f.maxHp * .01)), 5, 0x43aa8b),
  lawyer: (f) => m(f.kit.objReady ? 1 : 0, 1, 0xe9c46a),
  artist: (f) => m(((f.kit.color ?? 0) % 3) + 1, 3, [0xe63946, 0x3a86ff, 0xffd23f][(f.kit.color ?? 0) % 3]),
  musician: (_f, now) => m((Math.floor(now / .5) % 4) + 1, 4, 0xef233c),
  // S tier
  'train-conductor': (f, now) => m(8 - Math.ceil(Math.max(0, (f.kit.passiveReadyAt ?? 0) - now)), 8, 0xf9bb58),
  locksmith: (f) => m(f.kit.tumblers ?? 0, 3, 0xf7c859),
  architect: (f, now) => m((f.kit.loadUntil ?? 0) > now ? f.kit.load ?? 0 : 0, 3, 0x94def6),
  'lighthouse-keeper': (f) => m(f.kit.watch ? 1 : 0, 1, 0xffe08d),
  florist: (f) => m(f.kit.stems ?? 0, 4, 0xf49abd),
  'customs-inspector': (f) => m(f.kit.stamps ?? 0, 3, 0x8fd0ff),
  photographer: (f) => f.kit.prints ? m(f.kit.prints, 3, 0xffffff) : m(f.kit.frames ?? 0, 3, 0xffb3c7),
  glassblower: (f) => m(f.kit.beads ?? 0, 3, 0xd5b7ff),
  choreographer: (f) => m(f.kit.count ?? 0, 8, 0xff7fbf),
  clockmaker: (f) => m(f.kit.gears ?? 0, 4, 0xd9b36c),
  perfumer: (f, now) => m((f.kit.passiveReadyAt ?? 0) <= now ? 1 : 0, 1, 0xd8b4ff),
  cartographer: (f) => m(f.kit.stakes ?? 0, 3, 0xe9d8a6),
  'sound-engineer': (f) => m(f.kit.signal ?? 0, 3, 0x6ee7ff),
  jeweler: (f) => m(f.kit.facets ?? 0, 3, 0x9ff3ff),
  'pastry-sculptor': (f) => m(f.kit.sugar ?? 0, 3, 0xffc7d9),
  // SR tier: each hero's new interaction
  'stage-magician': (f) => f.kit.srLastForm ? m(1, 1, [0xd8e6ff, 0xff7a3a, 0xecb4ff][f.kit.srLastForm - 1]) : null,
  blacksmith: (f) => m(f.kit.heat ?? 0, 4, 0xffa253),
  'observatory-keeper': (f) => m(f.kit.vesperStars ?? 0, 3, f.kit.vesperConstellation ? 0xfff3b0 : 0xbeb9ff),
  paleontologist: (f) => m([1, 2, 4].filter((bit) => (f.kit.srBones ?? 0) & bit).length, 3, 0x7ee3c6),
  meteorologist: (f, now) => m(f.kit.srLastWeather && now - (f.kit.srLastWeatherAt ?? -99) <= 4 && f.kit.srForecast !== 1 ? 1 : 0, 1, 0xffd85c),
  boxer: (f) => m(f.kit.srCrowd ?? 0, 4, 0xff775b),
  'animal-trainer': (f) => f.kit.srBulldogLost ? null : m(f.kit.srBites ?? 0, 3, 0xfbb959),
  priest: (f) => m(f.kit.priestTolls ?? 0, 3, 0xffd886),
  author: (f) => m(f.kit.authorPages ?? 0, 6, [0xc25b6a, 0xffd23f, 0x6fb4ff][f.kit.authorGenre ?? 0]),
  // SSR tier: each hero's combo payoff
  beekeeper: (f) => m(f.kit.ssrHoney ?? 0, 3, 0xd99630),
  butcher: (f) => m(f.kit.ssrBlock ? 1 : 0, 1, 0xbec4c6),
  zookeeper: (f) => m(1, 1, f.kit.ssrFeeding ? 0x6b5a4a : 0xa9b0b5),
  mentalist: (f) => m(f.kit.ssrStrings ?? 0, 2, 0xaddec9),
  // second SSR wave (src/sim/kitsSsr2.ts)
  hunter: (f) => m(f.kit.s2Prey ? 3 : f.kit.s2Tracks ?? 0, 3, f.kit.s2Prey ? 0xff5a3a : 0xc8a165),
  sculptor: (f) => m(f.kit.s2Stone ?? 0, 3, 0xd8d2c4),
  inventor: (f) => m(f.kit.s2Parts ?? 0, 4, [0xff5a5a, 0xd9d9d9, 0xff9b3a, 0x7fd8ff][(f.kit.s2Gadget ?? 0) % 4]),
  'robotics-engineer': (f, now) => (f.kit.s2SuitUntil ?? 0) > now
    ? m(Math.ceil((f.kit.s2SuitUntil - now) / 1.2), 5, 0xff7a29) : m(f.kit.s2Energy ?? 0, 5, 0x7fd8ff),
  gunsmith: (f) => m(4 - (f.kit.s2Shots ?? 0), 4, f.kit.s2Loaded ? [0xff6a3a, 0xc0c7d0, 0x6fe3ff][((f.kit.s2Round ?? 1) - 1) % 3] : 0xd4a017),
  epidemiologist: (f) => m(f.kit.s2Spores ?? 0, 5, 0x9be15d),
  'tattoo-artist': (f) => m(f.kit.s2Ink ?? 0, 5, 0xc0392b),
  botanist: (f) => m(f.kit.s2Specimens ?? 0, 3, 0x7fd36a),
  gambler: (f) => m(f.kit.s2Chips ?? 0, 5, 0xd4af37),
  'quantum-physicist': (f, now) => m(((f.kit.passiveReadyAt ?? 0) <= now ? 1 : 0) + ((f.kit.s2LinkUntil ?? 0) > now && f.kit.s2LinkOn ? 1 : 0), 2, 0x7df9ff),
};

export function kitMeter(f: Fighter, now: number): KitMeter | null {
  return METERS[f.def.id]?.(f, now) ?? null;
}
