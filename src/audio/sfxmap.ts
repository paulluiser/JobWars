/**
 * Which recorded sound (public/sfx, keys from tools/sfx/samples.ts) plays for what.
 * Each job has its own swing, hit material, active-skill and special sounds; every event,
 * status and hazard has its own cue. A list means "pick one at random" (variation); layers
 * play together. Procedural sounds in sfx.ts cover what the pack doesn't have (fire,
 * explosions, thunder, zaps) and fill in if a recording is missing.
 */
import { attackStyle, type AttackStyle } from '../data/attackStyles';

export interface JobSfx {
  /** whoosh family for its swings, and a playback rate (heavy tools swing lower) */
  swing: string[];
  rate: number;
  /** material layered on every landed hit: what its tool sounds like on impact */
  hit: string[];
  /** active skill: layers played together */
  active: string[];
  /** special move: layers played together (on top of the special stinger) */
  special: string[];
  /** ranged basic attacks (shooters): the mechanism under the procedural crack */
  shot?: string[];
}

const W = ['whoosh1', 'whoosh2', 'whoosh3'];
const WS = ['whooshS1', 'whooshS2', 'whooshS3'];
const SW = ['swoosh1', 'swoosh2', 'swoosh3', 'swoosh4', 'swoosh5', 'swoosh6'];

export const JOB_SFX: Record<string, JobSfx> = {
  chef: { swing: WS, rate: 1.1, hit: ['knifeScrape'], active: ['spoon', 'whoosh2'], special: ['levelUpMallet', 'spoon'] },
  firefighter: { swing: SW, rate: 0.85, hit: ['axeChop'], active: ['faucetOn', 'faucetRun'], special: ['hatchClose', 'bigImpact2'] },
  electrician: { swing: WS, rate: 1.05, hit: ['switchOn'], active: ['electricBox', 'switchOn'], special: ['lever', 'hvacOff'] },
  nurse: { swing: WS, rate: 1.2, hit: ['plasticObj'], active: ['errSciFi', 'notify4'], special: ['notify2', 'powerUp1'] },
  courier: { swing: W, rate: 1.05, hit: ['canvasDrop'], active: ['shiftStick', 'engineHigh'], special: ['engine', 'carDoor'] },
  fisher: { swing: SW, rate: 1.15, hit: ['oar'], active: ['unlockKey', 'swoosh3'], special: ['bubbles', 'oar'] },
  farmer: { swing: SW, rate: 0.95, hit: ['swordScrape2'], active: ['swordScrape1', 'leaves'], special: ['chicken', 'pig', 'sheep'] },
  builder: { swing: W, rate: 0.8, hit: ['anvil'], active: ['woodDrop', 'toolBag'], special: ['bigImpact1', 'metalDrop4'] },
  miner: { swing: W, rate: 0.85, hit: ['metal3'], active: ['woodDrag', 'leaves'], special: ['bigImpact3', 'paneBreak'] },
  welder: { swing: W, rate: 0.95, hit: ['metal5'], active: ['grinder'], special: ['anvilRing', 'hydraulic'] },
  plumber: { swing: W, rate: 0.9, hit: ['bucket'], active: ['valve', 'burp'], special: ['flush'] },
  mechanic: { swing: WS, rate: 1.0, hit: ['metalDrop1'], active: ['servo', 'toolBag'], special: ['hydraulic', 'powerTool'] },
  engineer: { swing: W, rate: 0.9, hit: ['metal2'], active: ['metalDrop4', 'lever2'], special: ['pages', 'levelUp'] },
  pilot: { swing: WS, rate: 1.1, hit: ['shell2'], active: ['laser1', 'laser2'], special: ['engineHigh', 'shell1'], shot: ['laser1', 'laser2'] },
  merchant: { swing: WS, rate: 1.05, hit: ['coinDrop'], active: ['coins'], special: ['countUp', 'coins'] },
  waiter: { swing: SW, rate: 1.2, hit: ['ceramic'], active: ['can', 'swoosh2'], special: ['notify2', 'glassBreak'] },
  cleaner: { swing: SW, rate: 0.9, hit: ['plasticBottle'], active: ['faucetOn', 'squish2'], special: ['faucetRun', 'bubbles'] },
  tailor: { swing: WS, rate: 1.25, hit: ['cloth3'], active: ['knifeScrape', 'whooshS2'], special: ['paperTear', 'cloth1'] },
  barber: { swing: WS, rate: 1.3, hit: ['doorLock'], active: ['fanStart'], special: ['sword1', 'uiOpen'] },
  doctor: { swing: WS, rate: 1.15, hit: ['caseClose'], active: ['hiTechConfirm', 'errWood'], special: ['notify2', 'powerUp2'] },
  scientist: { swing: WS, rate: 1.1, hit: ['glassDrop'], active: ['glassBreak', 'squish1'], special: ['bellUp', 'spell1'] },
  teacher: { swing: W, rate: 1.05, hit: ['bookClose'], active: ['crumple', 'paperBall'], special: ['doorSlam', 'lockKey'] },
  programmer: { swing: WS, rate: 1.2, hit: ['hiTechBack'], active: ['typing', 'errHiTech'], special: ['errSciFi', 'typing'] },
  accountant: { swing: WS, rate: 1.15, hit: ['switchOff'], active: ['countUp', 'coinDrop'], special: ['knock', 'caseClose'] },
  lawyer: { swing: W, rate: 1.0, hit: ['knockOne'], active: ['bookOpen', 'knockOne'], special: ['woodDrop', 'snareCrash'] },
  police: { swing: W, rate: 1.0, hit: ['metalDrop2'], active: ['lockKey'], special: ['dog', 'carDoor'] },
  soldier: { swing: W, rate: 0.9, hit: ['shell1'], active: ['slideLock', 'shell3'], special: ['marchSnare', 'trunk'], shot: ['shell1', 'shell2', 'shell3'] },
  artist: { swing: SW, rate: 1.15, hit: ['squish1'], active: ['swoosh5', 'squish2'], special: ['spell2'] },
  musician: { swing: SW, rate: 0.95, hit: ['guitarDown'], active: ['guitarUp'], special: ['guitarUp2'] },
  athlete: { swing: SW, rate: 1.1, hit: ['kick3'], active: ['kick5', 'boing4'], special: ['kick1', 'kick4', 'victoryElectronic'] },

  // premium and later heroes: each gets its own palette from the same pack
  'train-conductor': { swing: W, rate: 0.85, hit: ['metalDrop2'], active: ['engine', 'bellUp'], special: ['engineHigh', 'hydraulic', 'snareCrash'] },
  blacksmith: { swing: W, rate: 0.75, hit: ['anvil', 'anvilRing'], active: ['anvilRing', 'metal1'], special: ['bigImpact1', 'anvilRing'] },
  locksmith: { swing: WS, rate: 1.15, hit: ['keyDrop'], active: ['unlockKey', 'lockKey'], special: ['doorLock', 'slideLock'] },
  architect: { swing: W, rate: 1.0, hit: ['woodDrop'], active: ['pages', 'woodDrag'], special: ['bigImpact3', 'woodDrop'] },
  'lighthouse-keeper': { swing: W, rate: 0.9, hit: ['metal4'], active: ['hatchClose', 'tone1'], special: ['bellUp', 'hvacOff'] },
  florist: { swing: SW, rate: 1.2, hit: ['leaves'], active: ['leaves', 'spell1'], special: ['bubbles', 'musicalOpen'] },
  'stage-magician': { swing: WS, rate: 1.15, hit: ['errMagic'], active: ['spell1', 'errMagic'], special: ['spell2', 'snareCrash'] },
  'customs-inspector': { swing: W, rate: 0.95, hit: ['caseClose'], active: ['caseOpen', 'notify5'], special: ['trunk', 'lockKey'] },
  'drone-operator': { swing: WS, rate: 1.2, hit: ['hiTechBack'], active: ['servo', 'fanStart'], special: ['laser2', 'engineHigh'], shot: ['laser1'] },
  photographer: { swing: WS, rate: 1.1, hit: ['switchOff'], active: ['switchOn', 'sciConfirm'], special: ['sciOpen', 'switchOn'] },
  glassblower: { swing: SW, rate: 1.05, hit: ['glassDrop'], active: ['hvacOff', 'glassDrop'], special: ['glassBreak', 'paneBreak'] },
  choreographer: { swing: SW, rate: 1.25, hit: ['cloth2'], active: ['swoosh4', 'snareCrash'], special: ['marchSnare', 'acousticUp'] },
  clockmaker: { swing: WS, rate: 1.1, hit: ['gear2'], active: ['gear1', 'countUp'], special: ['bellDown', 'servo'] },
  perfumer: { swing: SW, rate: 1.2, hit: ['plasticCup'], active: ['hvacOff', 'spell1'], special: ['bubbles', 'powerUp2'] },
  cartographer: { swing: W, rate: 1.05, hit: ['paperBall'], active: ['pages', 'paperTear'], special: ['bookOpen', 'levelUp'] },
  puppeteer: { swing: WS, rate: 1.15, hit: ['woodDrop'], active: ['chains', 'knock'], special: ['errMusical', 'chains'] },
  'sound-engineer': { swing: WS, rate: 1.1, hit: ['tone3'], active: ['errMusical', 'tone1'], special: ['guitarUp2', 'snareCrash'] },
  jeweler: { swing: WS, rate: 1.3, hit: ['tone3'], active: ['coinDrop', 'tone3'], special: ['glassBreak', 'coins'] },
  'pastry-sculptor': { swing: SW, rate: 1.1, hit: ['squish1'], active: ['spoon', 'squish2'], special: ['levelUpMallet', 'paperBall'] },
  'observatory-keeper': { swing: WS, rate: 1.0, hit: ['metalConfirm'], active: ['sciOpen', 'tone1'], special: ['spell2', 'bellUp'], shot: ['laser1'] },
  paleontologist: { swing: W, rate: 0.85, hit: ['bone1', 'bone2'], active: ['woodDrag', 'bone3'], special: ['bigImpact2', 'bone1'] },
  meteorologist: { swing: SW, rate: 1.0, hit: ['canvasDrop'], active: ['hvacOff', 'fanStart'], special: ['bigImpact3', 'faucetRun'] },
  'royal-guard': { swing: W, rate: 0.9, hit: ['sword1', 'swordClash'], active: ['marchSnare', 'swordScrape1'], special: ['snareCrash', 'sword2'] },
  astronaut: { swing: W, rate: 0.8, hit: ['plasticOnMetal'], active: ['hydraulic', 'sciOpen'], special: ['engineHigh', 'hatchClose'] },
  boxer: { swing: WS, rate: 1.15, hit: ['punchH1', 'punchH3'], active: ['kick2', 'bellDown'], special: ['punchX', 'bigImpact1'] },
  'animal-trainer': { swing: SW, rate: 1.0, hit: ['cloth3'], active: ['dog', 'horse'], special: ['dog2', 'horse', 'chicken'] },
  'x-ray-technician': { swing: WS, rate: 1.1, hit: ['hiTechBack'], active: ['errHiTech', 'hiTechOpen'], special: ['powerUp2', 'electricBox'] },
  priest: { swing: W, rate: 0.95, hit: ['bellDown'], active: ['bellUp', 'powerUp1'], special: ['levelUp', 'bellUp'] },
  pharmacist: { swing: SW, rate: 1.2, hit: ['plasticBottle'], active: ['plasticCup', 'bubbles'], special: ['powerUp1', 'glassDrop'] },
  author: { swing: WS, rate: 1.15, hit: ['bookClose'], active: ['pages', 'typing'], special: ['bookOpen', 'paperTear'] },
  beekeeper: { swing: SW, rate: 1.15, hit: ['squish1'], active: ['fanStart', 'leaves'], special: ['saw', 'bubbles'] },
  butcher: { swing: SW, rate: 0.85, hit: ['axeChop', 'knifeScrape'], active: ['knifeScrape', 'woodDrop'], special: ['axeChop', 'bigImpact2'] },
  zookeeper: { swing: W, rate: 0.95, hit: ['bucket'], active: ['dog2', 'chains'], special: ['horse', 'pig', 'sheep'] },
  mentalist: { swing: WS, rate: 1.1, hit: ['errMagic'], active: ['tone1', 'spell1'], special: ['spell2', 'errMagic'] },
  hunter: { swing: SW, rate: 1.0, hit: ['woodDrop'], active: ['slideLock', 'leaves'], special: ['dog', 'shell3'], shot: ['shell2', 'slideLock'] },
  sculptor: { swing: W, rate: 0.8, hit: ['metal3'], active: ['saw', 'woodDrag'], special: ['bigImpact3', 'paneBreak'] },
  inventor: { swing: WS, rate: 1.05, hit: ['metalDrop1'], active: ['servo', 'powerTool'], special: ['electricBox', 'errSciFi'] },
  'robotics-engineer': { swing: W, rate: 0.9, hit: ['metal2'], active: ['servo', 'hydraulic'], special: ['powerTool', 'bigImpact1'] },
  gunsmith: { swing: W, rate: 0.95, hit: ['shell1'], active: ['slideLock', 'toolBag'], special: ['shell3', 'trunk'], shot: ['slideLock', 'shell1'] },
  epidemiologist: { swing: WS, rate: 1.1, hit: ['plasticObj'], active: ['hiTechConfirm', 'squish2'], special: ['errSciFi', 'bubbles'] },
  'tattoo-artist': { swing: WS, rate: 1.2, hit: ['knifeScrape'], active: ['grinder', 'squish1'], special: ['powerTool', 'spell1'] },
  botanist: { swing: SW, rate: 1.1, hit: ['leaves'], active: ['leaves', 'faucetOn'], special: ['bubbles', 'leaves'] },
  gambler: { swing: WS, rate: 1.15, hit: ['coinDrop'], active: ['coins', 'countUp'], special: ['victoryElectronic', 'coins'] },
  'quantum-physicist': { swing: WS, rate: 1.1, hit: ['errSciFi'], active: ['laser2', 'sciOpen'], special: ['spell2', 'errHiTech'] },
};

/** sounds for heroes without a hand-made entry, by how they attack */
const BY_STYLE: Record<AttackStyle, JobSfx> = {
  strike: { swing: W, rate: 1, hit: ['metal3'], active: ['swoosh4', 'kick2'], special: ['bigImpact1'] },
  thrust: { swing: WS, rate: 1.1, hit: ['sword1'], active: ['swordScrape1'], special: ['sword2', 'bigImpact3'] },
  bash: { swing: W, rate: 0.85, hit: ['metalDrop2'], active: ['hydraulic'], special: ['bigImpact2'] },
  shoot: { swing: WS, rate: 1, hit: ['shell2'], active: ['slideLock'], special: ['shell3', 'bigImpact1'], shot: ['shell1', 'shell2'] },
  toss: { swing: SW, rate: 1.1, hit: ['canvasDrop'], active: ['swoosh2'], special: ['bigImpact3'] },
  cast: { swing: WS, rate: 1.05, hit: ['errMagic'], active: ['spell1'], special: ['spell2'] },
  kick: { swing: SW, rate: 1.1, hit: ['kick3'], active: ['kick5'], special: ['kick1', 'bigImpact1'] },
};

/** a hero's sound palette: its own, else one matching how it attacks */
export function jobSfx(id?: string): JobSfx | undefined {
  if (!id) return undefined;
  return JOB_SFX[id] ?? BY_STYLE[attackStyle(id).style];
}

/** combat & match events */
export const EVENT_SFX = {
  punch: ['punch1', 'punch2', 'punch3', 'punch4', 'punch5', 'punch6'],
  punchHeavy: ['punchH1', 'punchH2', 'punchH3', 'punchH4'],
  crit: ['punchX'],
  skillHit: ['kick1', 'kick2', 'kick3', 'kick4', 'kick5'],
  miss: WS,
  heavySwing: SW,
  block: ['swordClash'],
  parry: ['sword2', 'metalConfirm'],
  guardBreak: ['bone1', 'bone2', 'bone3'],
  dodge: ['cloth1', 'cloth2', 'cloth3'],
  bump: ['gear1', 'gear2'],
  wallSlam: ['boing1', 'boing2', 'boing3'],
  interrupt: ['errMetal'],
  chargeStart: ['gear2'],
  stun: ['bellDown'],
  heal: ['powerUp1'],
  cleanse: ['uiOpen'],
  absorb: ['metal4'],
  specialReady: ['musicalOpen'],
  special: ['spell2'],
  ko: ['bigImpact1', 'bigImpact2', 'bigImpact3'],
  down: ['bigImpact2'],
  firstBlood: ['guitarUp'],
  intro: ['marchSnare'],
  fight: ['snareCrash'],
  tick: ['notify1'],
  tickUrgent: ['notify4'],
  win: ['victory'],
  draw: ['lossMallet'],
  champion: ['victoryBig'],
  replay: ['sciOpen'],
  share: ['notify3'],
  uiClick: ['uiConfirm'],
  uiTab: ['uiTab'],
  uiGo: ['uiGo'],
  uiBack: ['uiBack'],
  uiPick: ['hiTechConfirm', 'sciConfirm'],
} as const;

/** status effects as they land */
export const STATUS_SFX: Record<string, string[]> = {
  poison: ['squish1'], bleed: ['squish2'], burn: [], slow: ['gear1'], wet: ['faucetOff'], blind: ['errPops'],
  root: ['chains'], silence: ['errMetal'], disarm: ['metalDrop3'], weaken: ['errWood'], armorBreak: ['paneBreak'],
  sleep: ['tone1'], confuse: ['boing2'], charm: ['musicalOpen'], glitch: ['errHiTech'], mark: ['notify5'],
  spicy: ['powerUp2'], hearty: ['powerUp1'], light: ['sciOpen'], lifeSupport: ['notify2'], shield: ['hiTechConfirm'],
  haste: ['hiTechOpen'], empower: ['levelUpMallet'], fortify: ['lockKey'], superArmor: ['anvil'], invuln: ['bellUp'],
  airborne: ['swoosh6'],
};

/** hazards as they appear / go off */
export const HAZARD_SFX: Record<string, { spawn?: string[]; trigger?: string[] }> = {
  trap: { spawn: ['electricBox'], trigger: ['switchOn'] },
  hook: { spawn: ['swoosh3'], trigger: ['unlockKey'] },
  crop: { spawn: ['leaves'], trigger: ['leaves'] },
  wall: { spawn: ['woodDrop'], trigger: ['woodDrop'] },
  gem: { spawn: ['tone3'], trigger: ['coinDrop'] },
  pipe: { spawn: ['valve'], trigger: ['flush'] },
  turret: { spawn: ['servo'], trigger: ['laser2'] },
  beam: { spawn: ['metalDrop4'], trigger: ['anvil'] },
  tray: { spawn: ['can'], trigger: ['ceramic'] },
  zone: { spawn: ['faucetOn'], trigger: ['squish2'] },
  grenade: { spawn: ['slideLock'], trigger: [] },
  ball: { spawn: ['boing4'], trigger: ['kick2'] },
};
