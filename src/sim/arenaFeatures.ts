import type { ArenaId } from '../data/arenas';
import { TICK_RATE } from './constants';
import { dhypot, segmentDistance } from './dmath';
import { Rng } from './rng';
import type { Sim } from './sim';
import type { Fighter } from './types';

type Point = { x: number; y: number };
export type FeatureKind = 'steam' | 'sticky' | 'rubble' | 'fracture' | 'gust' | 'rail' | 'meteor' | 'ice' | 'cover' | 'spores' | 'crate' | 'spray' | 'barrier' | 'heal' | 'bollard' | 'bale' | 'spotlight' | 'lift';

export interface ArenaFeature extends Point {
  id: string;
  kind: FeatureKind;
  phase: 'warning' | 'active';
  radius: number;
  x2?: number;
  y2?: number;
  progress: number;
  /** travel direction along x for moving features (+1 right, -1 left) */
  dir?: number;
}

type Terrain = {
  kind: FeatureKind;
  interval: number;
  warning: number;
  active: number;
  radius: number;
  second?: number;
};

const TERRAIN: Record<ArenaId, Terrain> = {
  market: { kind: 'crate', interval: 8.8, warning: 1.1, active: 5.6, radius: .065 },
  downtown: { kind: 'spray', interval: 7.2, warning: .8, active: 4.5, radius: .085 },
  construction: { kind: 'barrier', interval: 8, warning: 1, active: 4.8, radius: .085 },
  hospital: { kind: 'heal', interval: 9.6, warning: .95, active: 4, radius: .13 },
  'city-hall': { kind: 'bollard', interval: 8, warning: .85, active: 5.4, radius: .055, second: .25 },
  'farm-harbour': { kind: 'bale', interval: 8.8, warning: 1.2, active: 2, radius: .075 },
  theatre: { kind: 'spotlight', interval: 7.2, warning: .75, active: 3.8, radius: .125 },
  'orbit-deck': { kind: 'lift', interval: 8.8, warning: 1.05, active: 1.7, radius: .12 },
  kilnworks: { kind: 'steam', interval: 5.6, warning: 1.00, active: .65, radius: .105 },
  'tidal-docks': { kind: 'sticky', interval: 7.2, warning: .85, active: 6.2, radius: .18 },
  quarry: { kind: 'rubble', interval: 8, warning: 1.10, active: 4.2, radius: .08, second: .40 },
  glassworks: { kind: 'fracture', interval: 8, warning: 1.15, active: 5.0, radius: .135 },
  'sky-garden': { kind: 'gust', interval: 7.2, warning: .85, active: 2.6, radius: .14 },
  'rail-yard': { kind: 'rail', interval: 6.8, warning: 1.20, active: .64, radius: .09 },
  'meteor-basin': { kind: 'meteor', interval: 6.4, warning: 1.15, active: .8, radius: .105, second: .65 },
  'frost-vault': { kind: 'ice', interval: 8, warning: .72, active: 6.4, radius: .17, second: .0 },
  'clockwork-court': { kind: 'cover', interval: 8, warning: .86, active: 6.8, radius: .09 },
  'fungal-grotto': { kind: 'spores', interval: 8, warning: .96, active: 5.8, radius: .155, second: .55 },
};

const FIRST_TICK = 3 * TICK_RATE;
const EMPTY: readonly ArenaFeature[] = [];
/** Solid kinds whose resting spot must clear hero objects and spawns (B3). */
const SOLID_KINDS: ReadonlySet<FeatureKind> = new Set(['rubble', 'fracture', 'barrier', 'crate', 'bollard']);
/** Vertical candidate offsets for kinds on a fixed line (crate, bollard). */
const LINE_SHIFT = [0, .1, -.1, .18, -.18, .24, -.24];
const CANDIDATES = LINE_SHIFT.length;
/** Normalised fighter spawn points of a duel (see Sim constructor) and the clearance they need. */
export const SPAWN_POINTS: readonly Point[] = [{ x: .22, y: .5 }, { x: .78, y: .5 }];
export const SPAWN_CLEARANCE = .1;

/**
 * Lets the sim steer solid features clear of hero objects: `clear` tests a world-space resting spot,
 * `chosen` stores the candidate picked for each cycle so the spot holds for the whole cycle.
 */
export interface ArenaPlacement {
  chosen: Map<number, number>;
  clear(point: Point, radius: number, from?: Point): boolean;
}

export function arenaFeaturesAt(arena: ArenaId | undefined, seed: number, tick: number, size: number, placement?: ArenaPlacement): readonly ArenaFeature[] {
  const terrain = arena ? TERRAIN[arena] : undefined;
  if (!terrain || tick < FIRST_TICK) return EMPTY;
  const cycleTicks = Math.round(terrain.interval * TICK_RATE);
  const elapsed = tick - FIRST_TICK;
  const cycle = Math.floor(elapsed / cycleTicks);
  const cycleAge = elapsed % cycleTicks;
  const rng = new Rng(seed ^ Math.imul(cycle + 1, 0x5bd1e995));
  const first = { x: rng.range(.24, .42), y: rng.range(.26, .39) };
  const side = rng.chance(.5) ? 1 : -1;
  const alt = new Rng(seed ^ Math.imul(cycle + 7, 0x27d4eb2d));
  const pool = [first, ...Array.from({ length: CANDIDATES - 1 }, () => ({ x: alt.range(.2, .45), y: alt.range(.22, .42) }))];
  const sites = (k: number) => {
    const point = pool[k];
    return terrain.second === undefined ? [point] : [point, { x: 1 - point.x, y: 1 - point.y }];
  };
  /** where a feature rests once active, normalised */
  const rest = (k: number, i: number, site: Point): Point => {
    const shift = LINE_SHIFT[k];
    if (terrain.kind === 'crate') return { x: .5 + side * .28, y: (cycle % 2 ? .62 : .38) + shift };
    if (terrain.kind === 'bollard') return { x: .5 + (i === 0 ? -.08 : .08), y: (i === 0 ? .39 : .61) + (i === 0 ? -shift : shift) };
    let { x, y } = site;
    if (side > 0) x = 1 - x;
    if (cycle % 2) y = 1 - y;
    return { x, y };
  };
  const bollardSites = (k: number) => terrain.kind === 'bollard' ? [pool[k], pool[k]] : sites(k);
  let pick = 0;
  if (placement && SOLID_KINDS.has(terrain.kind)) {
    const stored = placement.chosen.get(cycle);
    if (stored !== undefined) pick = stored;
    else {
      const fits = (k: number) => bollardSites(k).every((site, i) => {
        const p = rest(k, i, site);
        const end = { x: p.x * size, y: p.y * size };
        const from = terrain.kind === 'crate' ? { x: (1 - p.x) * size, y: end.y } : undefined;
        return placement.clear(end, terrain.radius * size, from);
      });
      pick = Array.from({ length: CANDIDATES }, (_, k) => k).find(fits) ?? -1;
      placement.chosen.set(cycle, pick);
      for (const key of placement.chosen.keys()) if (key < cycle - 1) placement.chosen.delete(key);
    }
  }
  if (pick < 0) return EMPTY;
  const positions = bollardSites(pick).map((point, i) => ({ point, delay: i === 0 ? 0 : terrain.second ?? 0 }));
  if (terrain.kind !== 'bollard' && terrain.second === undefined) positions.length = 1;

  return positions.flatMap(({ point: site, delay }, i): ArenaFeature[] => {
    const age = cycleAge - Math.round(delay * TICK_RATE);
    const warning = Math.round(terrain.warning * TICK_RATE);
    const active = Math.round(terrain.active * TICK_RATE);
    if (age < 0 || age >= warning + active) return [];
    const phase = age < warning ? 'warning' : 'active';
    const progress = phase === 'warning' ? age / warning : (age - warning) / active;
    let { x, y } = site;
    let end: { x2: number; y2: number } | undefined;
    if (terrain.kind === 'rail' || terrain.kind === 'gust' || terrain.kind === 'bale' || terrain.kind === 'spray') {
      x = side > 0 ? .03 : .97;
      y = terrain.kind === 'rail' ? .5 : cycle % 2 ? .62 : .38;
      end = { x2: (1 - x) * size, y2: y * size };
      if (terrain.kind === 'spray') {
        y = .5;
        end.y2 = (phase === 'warning' ? .5 : .25 + .5 * Math.min(1, progress * 2)) * size;
      }
    } else if (terrain.kind === 'crate' || terrain.kind === 'spotlight') {
      // the crate slides in from the -side edge to rest at +side (the warning arrow points the same way)
      const travel = phase === 'warning' ? 0 : Math.min(1, progress * (terrain.kind === 'crate' ? 5 : 1));
      x = .5 + side * (2 * travel - 1) * (terrain.kind === 'crate' ? .28 : .38);
      y = terrain.kind === 'crate' ? rest(pick, i, site).y : cycle % 2 ? .62 : .38;
    } else if (terrain.kind === 'bollard') {
      ({ x, y } = rest(pick, i, site));
    } else if (terrain.kind === 'cover') {
      const travel = phase === 'warning' ? 0 : progress;
      x = .5 + side * (2 * travel - 1) * .29;
      y = .5 + (cycle % 2 ? .12 : -.12);
    } else {
      ({ x, y } = rest(pick, i, site));
    }
    return [{ id: terrain.kind + '-' + cycle + '-' + i, kind: terrain.kind, phase,
      x: x * size, y: y * size, radius: terrain.radius * size, ...end, progress,
      ...(terrain.kind === 'crate' ? { dir: side } : {}) }];
  });
}

export function arenaContains(feature: ArenaFeature, point: Point, buffer = 0) {
  const distance = feature.x2 === undefined ? dhypot(feature.x - point.x, feature.y - point.y)
    : segmentDistance(point, feature, { x: feature.x2, y: feature.y2! });
  return distance < feature.radius + buffer;
}

export function solidArenaFeature(feature: ArenaFeature) {
  return feature.phase === 'active' &&
    (feature.kind === 'fracture' || feature.kind === 'cover' || feature.kind === 'rubble' || feature.kind === 'barrier' || feature.kind === 'bollard' ||
      (feature.kind === 'crate' && feature.progress >= .2));
}

export function arenaSurface(features: readonly ArenaFeature[], fighter: Fighter, kind: FeatureKind) {
  return features.some(feature => feature.phase === 'active' && feature.kind === kind && arenaContains(feature, fighter));
}

function impact(sim: Sim, feature: ArenaFeature, f: Fighter, point: Point) {
  const dx = f.x - point.x, dy = f.y - point.y;
  const distance = dhypot(dx, dy);
  const fraction = feature.kind === 'meteor' ? .125 : feature.kind === 'rail' ? .1 : feature.kind === 'rubble' ? .09 : feature.kind === 'lift' ? .03 : .065;
  const damage = sim.damage(f, Math.round(f.maxHp * fraction), -1);
  if (damage <= 0) return;
  const impulse = feature.kind === 'steam' ? 155 : 110;
  sim.stagger(f, .2);
  if (distance > 0 && !sim.armored(f)) {
    f.vx += dx / distance * impulse;
    f.vy += dy / distance * impulse;
  }
  sim.note(f, '-' + Math.round(damage) + ' HP', 0xffc76d);
}

export function applyArenaImpacts(sim: Sim, previous: readonly ArenaFeature[]) {
  for (const feature of sim.arenaFeatures) {
    if (feature.phase !== 'active') continue;
    if (feature.kind === 'heal' || feature.kind === 'lift') {
      for (const f of sim.fighters) {
        if (!sim.alive(f) || sim.battlefield(f) !== 0 || !arenaContains(feature, f)) continue;
        if (feature.kind === 'heal') {
          if (sim.combatTick % TICK_RATE === 0) sim.heal(f, f.maxHp * .03);
        } else if (f.kit.arenaLift !== Number(feature.id.split('-')[1]) + 1) {
          f.kit.arenaLift = Number(feature.id.split('-')[1]) + 1;
          sim.applyStatus(f, { kind: 'airborne', duration: .55 }, -1);
        }
        // landing shock as the lift field shuts off
        if (feature.kind === 'lift' && feature.progress >= 1 - 1.5 / (TICK_RATE * TERRAIN['orbit-deck'].active) && !sim.untargetable(f) &&
            f.kit.arenaLand !== Number(feature.id.split('-')[1]) + 1) {
          f.kit.arenaLand = Number(feature.id.split('-')[1]) + 1;
          impact(sim, feature, f, feature);
        }
      }
    } else if (feature.kind === 'bale' || feature.kind === 'crate' && feature.progress < .2) {
      const last = previous.find(f => f.id === feature.id);
      const end = feature.x2 ?? feature.x;
      const point = { x: feature.x + (end - feature.x) * feature.progress, y: feature.y };
      const before = { x: last ? last.x + ((last.x2 ?? last.x) - last.x) * (last.phase === 'active' ? last.progress : 0) : feature.x, y: feature.y };
      const direction = Math.sign(end - feature.x || point.x - before.x);
      for (const f of sim.fighters) {
        if (!direction || !sim.alive(f) || sim.battlefield(f) !== 0 || f.kit.arenaRoll === Number(feature.id.split('-')[1]) + 1 ||
            segmentDistance(f, before, point) > feature.radius + f.def.radius * .45) continue;
        f.kit.arenaRoll = Number(feature.id.split('-')[1]) + 1;
        f.vx += direction * 400 / f.def.weight;
        sim.applyStun(f, .4);
      }
    } else if (feature.kind === 'rail') {
      const center = (p: number) => feature.x + (feature.x2! - feature.x) * p;
      const last = previous.find(f => f.id === feature.id && f.phase === 'active');
      const cycle = Number(feature.id.split('-')[1]) + 1;
      const point = { x: center(feature.progress), y: feature.y };
      const before = { x: center(last?.progress ?? 0), y: feature.y };
      for (const f of sim.fighters) {
        if (!sim.alive(f) || sim.untargetable(f) || sim.battlefield(f) !== 0 || f.kit.railHit === cycle) continue;
        if (segmentDistance(f, before, point) > feature.radius + f.def.radius * .45) continue;
        f.kit.railHit = cycle;
        impact(sim, feature, f, point);
      }
    } else if (feature.progress === 0 && (feature.kind === 'meteor' || feature.kind === 'rubble' || feature.kind === 'steam')) {
      for (const f of sim.fighters) {
        if (sim.alive(f) && !sim.untargetable(f) && sim.battlefield(f) === 0 && arenaContains(feature, f, f.def.radius * .35))
          impact(sim, feature, f, feature);
      }
    }
  }
}
