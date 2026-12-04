import { DT } from './constants';
import { datan2, dhypot } from './dmath';
import { CC, DEBUFFS, type Fighter, type Hazard, type StatusKind } from './types';
import type { Sim, SkillHitOpts } from './sim';
import { hasSig } from './signatures';

const TOOL_IDS = [
  'pursuit-drone', 'junction-box', 'nail-turret', 'orbit-badge', 'shield-generator', 'first-aid-station',
  'thermos-buddy', 'caution-tape', 'wet-floor-sign', 'bumper-rail', 'wall-clock', 'megaphone',
];
const EVOLUTION_IDS = [
  'escort-squadron', 'power-grid', 'rivet-battery', 'security-detail', 'backup-generator', 'field-hospital',
  'espresso-machine', 'lockdown', 'slip-hazard', 'pinball-route', 'overtime-clock', 'rally-speaker',
];
const CYCLES = [
  [4, 3.5, 3, 3], [7, 6, 5, 5], [12, 12, 12, 10], [8, 7, 6, 6],
  [12, 12, 10, 10], [12, 12, 12, 12], [10, 10, 10, 9], [10, 9, 8, 8],
  [10, 9, 8, 8], [0, 0, 0, 0], [10, 9, 8, 8], [12, 11, 10, 9],
];

const DRONE = 1, JUNCTION = 2, TURRET = 3, BADGE = 4, SHIELD = 5, MEDIC = 6;
const THERMOS = 7, CAUTION = 8, WET = 9, BUMPER = 10, CLOCK = 11, MEGAPHONE = 12;
const FOLLOWERS = [DRONE, JUNCTION, BADGE, SHIELD, THERMOS, CLOCK, MEGAPHONE];

export const TAG_TOOL = .6;
export type DeviceEventKind = 'fire' | 'upgrade' | 'evolve' | 'absorb' | 'bonus';

export interface Device {
  id: string;
  tool: number;
  level: number;
  timer: number;
  hazardIds: number[];
  charges?: number;
  count?: number;
  readyAt?: number;
  buffUntil?: number;
  used?: boolean;
  overtimeSeen?: boolean;
}

type Point = { x: number; y: number };
type DeviceHazardKind = 'device-follow' | 'med-kit' | 'wet-sign' | 'turret' | 'zone';

const amount = (d: Device, values: number[]) => values[d.level - 1];
const cycle = (f: Fighter, d: Device) => amount(d, CYCLES[d.tool - 1]) * (f.aug.deviceCd ?? 1);
const factor = (sim: Sim) => sim.opts.gachaFormat === 'tag' ? TAG_TOOL : 1;
const medic = (f: Fighter) => hasSig(f, 'field-medic') ? 1.2 : 1;
const near = (at: Point, f: Fighter, radius: number) => dhypot(at.x - f.x, at.y - f.y) <= radius + f.def.radius;
const device = (f: Fighter, tool: number) => f.devices?.find(d => d.tool === tool);

function deviceEvent(sim: Sim, f: Fighter, id: string, kind: DeviceEventKind, level?: number) {
  sim.emit({ type: 'device', a: f.idx, id, kind, ...(level === undefined ? {} : { level }) });
}

function expire(sim: Sim, h: Hazard) {
  if (h.dead) return;
  h.dead = true;
  sim.emit({ type: 'hazard', action: 'expire', id: h.id, kind: h.kind, x: h.x, y: h.y });
}

function addHazard(sim: Sim, f: Fighter, d: Device, kind: DeviceHazardKind, at: Point, r: number, life: number, data?: Record<string, number>) {
  const h = sim.spawnHazard({
    kind, owner: f.idx, x: at.x, y: at.y, vx: 0, vy: 0, r, life,
    data: { device: 1, tool: d.tool, level: d.level, ...data },
  });
  d.hazardIds.push(h.id);
  return h;
}

export function syncDevices(sim: Sim, f: Fighter, loadout: Readonly<Record<string, number>>) {
  const before = f.devices ?? [];
  const next: Device[] = [];
  for (const [i, toolId] of TOOL_IDS.entries()) {
    const evolved = loadout[EVOLUTION_IDS[i]] > 0;
    const level = evolved ? 4 : Math.min(3, loadout[toolId] ?? 0);
    if (level < 1) continue;
    const id = evolved ? EVOLUTION_IDS[i] : toolId;
    const old = before.find(d => d.tool === i + 1);
    const d: Device = old ?? { tool: i + 1, id, level, timer: 0, hazardIds: [] };
    if (old && level !== old.level) {
      const progress = old.timer / (cycle(f, old) || 1);
      d.id = id;
      d.level = level;
      d.timer = progress * cycle(f, d);
      deviceEvent(sim, f, id, evolved ? 'evolve' : 'upgrade', level);
      for (const h of sim.hazards) {
        if (!d.hazardIds.includes(h.id)) continue;
        if (h.kind === 'device-follow') h.data.level = level;
        else if (evolved) expire(sim, h);
      }
    } else if (!old) {
      d.timer = cycle(f, d);
    }
    if (FOLLOWERS.includes(d.tool) && !sim.hazards.some(h => !h.dead && h.kind === 'device-follow' && d.hazardIds.includes(h.id))) {
      addHazard(sim, f, d, 'device-follow', f, 16, Number.MAX_SAFE_INTEGER);
    }
    next.push(d);
  }
  for (const d of before) if (!next.includes(d)) {
    for (const h of sim.hazards) if (d.hazardIds.includes(h.id)) expire(sim, h);
  }
  f.devices = next;
}

function nearest(sim: Sim, f: Fighter, at: Point = f, except?: Fighter) {
  let target: Fighter | undefined;
  let best = Infinity;
  for (const enemy of sim.enemiesOf(f)) {
    if (enemy === except || sim.untargetable(enemy)) continue;
    const distance = dhypot(enemy.x - at.x, enemy.y - at.y);
    if (distance < best) {
      target = enemy;
      best = distance;
    }
  }
  return target;
}

function hit(sim: Sim, owner: Fighter, target: Fighter, power: number, opts: SkillHitOpts = {}) {
  return sim.skillHit(owner, target, power, { ...opts, source: 'device' });
}

function projectile(sim: Sim, f: Fighter, target: Fighter, d: Device, at: Point, power: number, delay = 0, opts: SkillHitOpts = {}, landed?: () => void) {
  const battlefield = sim.battlefield(f);
  const launch = () => {
    if (!sim.alive(f) || !sim.alive(target) || sim.battlefield(f) !== battlefield || sim.battlefield(target) !== battlefield) return;
    // the shot leaves the device itself (a turret's muzzle, a wall spark), so the hit and its knockback
    // come from that spot, not from wherever the owner has moved to
    const from = { x: at.x, y: at.y };
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const distance = dhypot(dx, dy);
    const travel = Math.max(DT, distance / 1400);
    sim.fx('shot', f.idx, target.idx, from.x, from.y, datan2(dy, dx), travel, f.def.accent, d.id);
    sim.after(travel, () => {
      if (sim.battlefield(f) !== battlefield || sim.battlefield(target) !== battlefield) return;
      if (hit(sim, f, target, power, { dodgeable: true, knock: 35, from, ...opts })) landed?.();
    });
  };
  if (delay > 0) sim.after(delay, launch);
  else launch();
}

function cleanOne(sim: Sim, f: Fighter, kinds: StatusKind[]) {
  const found = f.statuses.find(s => kinds.includes(s.kind));
  if (!found) return;
  f.statuses = f.statuses.filter(s => s !== found);
  if (found.kind === 'sleep' && f.state === 'stun') sim.setState(f, 'move');
  sim.emit({ type: 'cleanse', b: f.idx });
}

function openPoint(sim: Sim, f: Fighter, radius: number, local: boolean, center: Point = f) {
  const margin = radius + 10;
  const clamp = (value: number) => Math.max(margin, Math.min(sim.arenaSize - margin, value));
  let best = { x: clamp(center.x), y: clamp(center.y) };
  let bestClearance = -Infinity;
  for (let i = 0; i < 8; i++) {
    const p = local
      ? { x: clamp(center.x + sim.rng.range(-110, 110)), y: clamp(center.y + sim.rng.range(-110, 110)) }
      : { x: sim.rng.range(margin, sim.arenaSize - margin), y: sim.rng.range(margin, sim.arenaSize - margin) };
    let clearance = Infinity;
    for (const other of sim.fighters) {
      if (!sim.alive(other) || sim.battlefield(other) !== sim.battlefield(f)) continue;
      clearance = Math.min(clearance, dhypot(other.x - p.x, other.y - p.y) - other.def.radius - radius);
    }
    for (const h of sim.hazards) if (!h.dead && h.solid && sim.hazardBattlefield(h) === sim.battlefield(f)) {
      clearance = Math.min(clearance, dhypot(h.x - p.x, h.y - p.y) - h.r - radius);
    }
    if (clearance > 8) return p;
    if (clearance > bestClearance) {
      best = p;
      bestClearance = clearance;
    }
  }
  return best;
}

function fire(sim: Sim, f: Fighter, d: Device) {
  d.timer = cycle(f, d);
  deviceEvent(sim, f, d.id, 'fire', d.level);
  const scale = factor(sim);
  const evolved = d.level === 4;
  switch (d.tool) {
    case DRONE: {
      const foe = nearest(sim, f);
      if (!foe) break;
      const at = { x: f.x, y: f.y };
      const power = amount(d, [.30, .38, .46, .40]);
      if (!evolved) {
        projectile(sim, f, foe, d, at, power);
        break;
      }
      let landed = 0;
      const mark = () => {
        landed++;
        if (landed < 2 || !sim.alive(foe)) return;
        sim.applyStatus(foe, { kind: 'mark', duration: 3 }, f.idx);
        foe.augS.deviceMarkUntil = sim.t + 3;
        foe.augS.deviceMarkPower = .10 * scale;
      };
      projectile(sim, f, foe, d, { x: at.x - 16, y: at.y }, power, 0, {}, mark);
      projectile(sim, f, foe, d, { x: at.x + 16, y: at.y }, power, .2, {}, mark);
      break;
    }
    case JUNCTION: {
      const foe = nearest(sim, f);
      if (!foe) break;
      const power = amount(d, [.55, .65, .75, .80]);
      const at = { x: foe.x, y: foe.y };
      sim.fx('bolt', f.idx, foe.idx, at.x, at.y, 0, .3, f.def.accent, d.id);
      hit(sim, f, foe, power, { knock: 110 });
      if (!evolved) {
        for (const e of sim.enemiesOf(f)) if (e !== foe && near(at, e, 48)) hit(sim, f, e, power, { knock: 110 });
        break;
      }
      const secondary = nearest(sim, f, at, foe);
      if (secondary) {
        sim.fx('zap', foe.idx, secondary.idx, at.x, at.y, datan2(secondary.y - at.y, secondary.x - at.x), .3, f.def.accent, d.id);
        hit(sim, f, secondary, .50, { knock: 85 });
      } else if (sim.opts.gachaFormat === 'duel' || sim.opts.gachaFormat === 'manual-duel') {
        sim.afterCast(f, .6, () => {
          if (hit(sim, f, foe, .40, { knock: 85 })) sim.fx('bolt', f.idx, foe.idx, foe.x, foe.y, 0, .3, f.def.accent, d.id);
        });
      }
      break;
    }
    case TURRET:
      addHazard(sim, f, d, 'turret', f, 22, evolved ? 6 : 5);
      break;
    case BADGE:
      d.charges = evolved ? 2 : 1;
      break;
    case SHIELD: {
      const value = f.maxHp * amount(d, [.05, .07, .09, .11]) * scale;
      sim.applyStatus(f, { kind: 'shield', duration: 6, value }, f.idx);
      if (evolved) d.buffUntil = sim.t + 6;
      break;
    }
    case MEDIC: {
      const r = evolved ? 66 : 19;
      const at = openPoint(sim, f, r, d.level >= 3);
      addHazard(sim, f, d, 'med-kit', at, r, evolved ? 6 : 12);
      break;
    }
    case THERMOS: {
      const duration = amount(d, [2, 2.5, 3, 3]);
      if (evolved) cleanOne(sim, f, ['slow']);
      sim.applyStatus(f, { kind: 'haste', duration: duration * scale }, f.idx);
      sim.heal(f, f.maxHp * amount(d, [.02, .03, .04, .04]) * scale * medic(f));
      d.buffUntil = sim.t + duration * scale;
      break;
    }
    case CAUTION: {
      // a tape fence dropped around the rival: crossing it roots, then the zone slows
      const foe = nearest(sim, f);
      if (!foe) break;
      addHazard(sim, f, d, 'zone', foe, evolved ? 110 : d.level >= 3 ? 94 : 78, evolved ? 4 : 3);
      break;
    }
    case WET: {
      // a sign beside the rival: whoever steps on the puddle slips and falls
      const foe = nearest(sim, f);
      if (!foe) break;
      for (let i = 0; i < (evolved ? 2 : 1); i++) {
        const at = openPoint(sim, f, 48, true, foe);
        addHazard(sim, f, d, 'wet-sign', at, 52, 8);
      }
      break;
    }
    case BUMPER:
      triggerBumper(sim, f, d, f, 0, 0);
      break;
    case CLOCK: {
      // Time Stop: the nearest rival freezes in place
      const foe = nearest(sim, f);
      if (!foe) break;
      sim.fx('burst', f.idx, foe.idx, foe.x, foe.y, 0, .5, 0xc9d3e0, d.id);
      const frozen = amount(d, [.6, .8, 1, 1.5]) * scale;
      sim.applyStun(foe, frozen, f.idx);
      // time catches up: the clock strikes as the rival unfreezes
      sim.afterCast(f, frozen, () => {
        if (hit(sim, f, foe, amount(d, [.5, .65, .8, 1]), { knock: 140 })) sim.fx('burst', f.idx, foe.idx, foe.x, foe.y, 0, .3, 0xc9d3e0, d.id);
      });
      if (evolved) sim.gainRage(f, 10 * scale);
      break;
    }
    case MEGAPHONE: {
      // a shout: rivals in range are knocked back and Weakened; your side is empowered
      sim.fx('shockwave', f.idx, f.idx, f.x, f.y, 0, .4, 0xffd166, d.id);
      const reach = evolved ? 340 : 280;
      for (const foe of sim.enemiesOf(f)) {
        if (!near(f, foe, reach) || sim.untargetable(foe)) continue;
        hit(sim, f, foe, evolved ? .6 : .45, { knock: evolved ? 520 : 380 });
        sim.applyStatus(foe, { kind: 'weaken', duration: (evolved ? 4 : 3) * scale, value: amount(d, [.20, .25, .30, .35]) * scale }, f.idx);
      }
      for (const ally of sim.alliesOf(f)) {
        sim.applyStatus(ally, { kind: 'empower', duration: 4, value: amount(d, [.20, .25, .30, .35]) * scale }, f.idx);
        if (evolved) cleanOne(sim, ally, CC);
      }
      break;
    }
  }
}

export function tickDevices(sim: Sim, f: Fighter, dt: number) {
  for (const d of f.devices ?? []) {
    d.hazardIds = d.hazardIds.filter(id => sim.hazards.some(h => h.id === id && !h.dead));
    if (d.tool === CLOCK && d.level === 4 && sim.overtime && !d.overtimeSeen) {
      d.overtimeSeen = true;
      sim.gainRage(f, 30 * factor(sim));
    }
    if (d.tool === BUMPER) continue;
    d.timer -= dt;
    if (d.timer <= 1e-9) fire(sim, f, d);
  }
}

function tickTurret(sim: Sim, h: Hazard, f: Fighter, d: Device) {
  const count = h.data.volleys ?? 0;
  const max = h.data.level >= 3 ? 4 : 3;
  if (count >= max || h.age + 1e-9 < count * 1.5) return;
  h.data.volleys = count + 1;
  const foe = nearest(sim, f, h);
  if (!foe) return;
  const nails = h.data.level === 1 ? 2 : 3;
  for (let i = 0; i < nails; i++) {
    const opts: SkillHitOpts = {
      ...(h.data.level === 3 ? {
        statuses: [{ kind: 'armorBreak', duration: 2, value: .2, chance: .12 }],
      } : {}),
      ...(h.data.level === 4 ? {
        onCrit: () => sim.applyStatus(foe, { kind: 'bleed', duration: 3 }, f.idx),
      } : {}),
    };
    projectile(sim, f, foe, d, h, .15, i * .09, opts);
  }
}

function tickMedic(sim: Sim, h: Hazard, f: Fighter, d: Device) {
  const scale = factor(sim);
  const evolved = h.data.level === 4;
  if (!evolved && sim.enemiesOf(f).some(e => near(h, e, h.r))) {
    expire(sim, h);
    return;
  }
  if (evolved && !d.used && f.hp <= f.maxHp * .25) {
    d.used = true;
    f.x = f.px = h.x;
    f.y = f.py = h.y;
    f.vx = f.vy = 0;
    sim.heal(f, f.maxHp * .12 * scale * medic(f));
    sim.fx('pull', f.idx, f.idx, h.x, h.y, 0, .4, f.def.accent, d.id);
  }
  for (const ally of sim.alliesOf(f)) {
    if (!near(h, ally, h.r)) continue;
    if (!evolved) {
      sim.heal(ally, ally.maxHp * amount(d, [.06, .08, .10, 0]) * scale * medic(f));
      if (h.data.level >= 2) cleanOne(sim, ally, DEBUFFS);
      expire(sim, h);
      return;
    }
    const entry = `entry${ally.idx}`;
    if (!h.data[entry]) {
      h.data[entry] = 1;
      cleanOne(sim, ally, DEBUFFS);
    }
    const heal = `heal${ally.idx}`;
    h.data[heal] = (h.data[heal] ?? 0) + DT;
    if (h.data[heal] + 1e-9 >= 1) {
      h.data[heal] -= 1;
      sim.heal(ally, ally.maxHp * .025 * scale * medic(f));
    }
  }
}

function tickControl(sim: Sim, h: Hazard, f: Fighter, d: Device) {
  const scale = factor(sim);
  for (const enemy of sim.enemiesOf(f)) {
    if (h.dead) return;
    const key = `at${enemy.idx}`;
    if (!near(h, enemy, h.r) || sim.untargetable(enemy) || h.age + 1e-9 < (h.data[key] ?? 0)) continue;
    if (h.kind === 'wet-sign') {
      h.data[key] = h.age + .5;
      sim.applyStatus(enemy, { kind: 'wet', duration: 3 }, f.idx);
      sim.fx('burst', f.idx, enemy.idx, enemy.x, enemy.y, 0, .4, 0x9fd8ff, d.id);
      sim.applyStun(enemy, amount(d, [.5, .7, .9, 1.2]) * scale, f.idx);
      hit(sim, f, enemy, amount(d, [.4, .5, .6, .7]), { knock: 0 });
      expire(sim, h);
      const power = amount(d, [.12, .18, .25, .30]) * scale;
      if (power >= deviceKnockMul(sim, enemy) - 1 - 1e-9) {
        enemy.augS.deviceWetUntil = sim.t + 3;
        enemy.augS.deviceWetOwner = f.idx;
        enemy.augS.deviceWetPower = power;
        enemy.augS.deviceWetGuard = d.level >= 3 ? .30 * scale : 0;
        enemy.augS.deviceWetEvolved = Number(d.level === 4);
        enemy.augS.deviceWetBattlefield = sim.battlefield(f);
      }
    } else {
      const first = h.data[key] === undefined;
      h.data[key] = h.age + .25;
      if (first) {
        sim.applyStatus(enemy, { kind: 'root', duration: amount(d, [.6, .8, 1, 1.4]) * scale }, f.idx);
        hit(sim, f, enemy, amount(d, [.45, .55, .7, .8]), { knock: 0 });
      }
      sim.applyStatus(enemy, { kind: 'slow', duration: h.data.level === 4 ? 3 : .35, value: .4 * scale }, f.idx);
    }
  }
}

/** Return true for every card-owned hazard so job hazard hooks never receive it. */
export function tickDeviceHazard(sim: Sim, h: Hazard): boolean {
  if (!h.data.device) return false;
  const f = sim.fighters[h.owner];
  const d = device(f, h.data.tool);
  if (!d || !sim.alive(f)) {
    expire(sim, h);
    return true;
  }
  if (h.kind === 'device-follow') {
    const desiredX = f.x - (f.vx || 0) * .08;
    const desiredY = f.y + 20 - (f.vy || 0) * .06;
    h.x += (desiredX - h.x) * .15;
    h.y += (desiredY - h.y) * .15;
    h.data.battlefield = sim.battlefield(f);
    return true;
  }
  if (sim.hazardBattlefield(h) !== sim.battlefield(f)) return true;
  if (h.kind === 'turret') tickTurret(sim, h, f, d);
  if (h.kind === 'med-kit') tickMedic(sim, h, f, d);
  if (h.kind === 'zone' || h.kind === 'wet-sign') tickControl(sim, h, f, d);
  return true;
}

export function braceDeviceHit(sim: Sim, f: Fighter, damage: number) {
  const badge = device(f, BADGE);
  if (!badge?.charges || damage <= 0) return damage;
  badge.charges--;
  deviceEvent(sim, f, badge.id, 'absorb', badge.level);
  if (badge.level === 4 && badge.charges === 0) sim.applyStatus(f, { kind: 'fortify', duration: 2 * factor(sim) }, f.idx);
  return damage * (1 - amount(badge, [.35, .45, .55, .55]) * factor(sim));
}

export function deviceShieldBroke(sim: Sim, f: Fighter) {
  const shield = device(f, SHIELD);
  if (shield?.level !== 4 || (shield.buffUntil ?? 0) + 1e-9 < sim.t || !shield.buffUntil) return;
  shield.buffUntil = 0;
  sim.fx('shockwave', f.idx, f.idx, f.x, f.y, 0, .35, f.def.accent, shield.id);
  for (const enemy of sim.enemiesOf(f)) if (near(f, enemy, 115)) hit(sim, f, enemy, .40, { knock: 270 });
}

function triggerBumper(sim: Sim, f: Fighter, d: Device, at: Point, nx: number, ny: number) {
  const scale = factor(sim);
  const evolved = d.level === 4;
  if (evolved && (d.readyAt ?? 0) > sim.t + 1e-9) return;
  if (evolved) d.readyAt = sim.t + (f.aug.deviceCd ?? 1);
  const duration = amount(d, [1, 1.5, 2, 2]);
  sim.applyStatus(f, { kind: 'haste', duration: duration * scale }, f.idx);
  d.buffUntil = sim.t + (evolved ? duration * scale : 1.5);
  sim.fx('shockwave', f.idx, f.idx, at.x, at.y, datan2(ny, nx), .25, f.def.accent, d.id);
  if (evolved) {
    const foe = nearest(sim, f);
    if (foe) projectile(sim, f, foe, d, at, .35, 0, { dodgeable: false, knock: 90 });
  } else if (d.level === 3) {
    for (const foe of sim.enemiesOf(f)) {
      if (!near(f, foe, 120) || sim.untargetable(foe) || sim.armored(foe) || sim.has(foe, 'root')) continue;
      const dx = foe.x - f.x;
      const dy = foe.y - f.y;
      const distance = dhypot(dx, dy) || 1;
      const push = 235 * scale * deviceKnockMul(sim, foe) / (distance * foe.def.weight);
      foe.vx += dx * push;
      foe.vy += dy * push;
    }
  }
}

function wetEffect(sim: Sim, f: Fighter) {
  return (f.augS.deviceWetUntil ?? 0) > sim.t && sim.has(f, 'wet') && f.augS.deviceWetBattlefield === sim.battlefield(f);
}

export function deviceWallBounce(sim: Sim, f: Fighter, x: number, y: number, nx: number, ny: number) {
  const d = device(f, BUMPER);
  if (d) {
    triggerBumper(sim, f, d, { x, y }, nx, ny);
    deviceEvent(sim, f, d.id, 'fire', d.level);
  }
  if (wetEffect(sim, f) && f.augS.deviceWetEvolved && (f.augS.deviceWetImpactAt ?? 0) <= sim.t) {
    const rival = sim.fighters[f.augS.deviceWetOwner];
    if (rival && hit(sim, rival, f, .30, { knock: 0 })) {
      f.augS.deviceWetImpactAt = sim.t + .7;
      sim.stagger(f, .30 * factor(sim) * deviceCcMul(sim, f) * f.aug.ccMul);
    }
  }
}

export function deviceStrikeMul(sim: Sim, f: Fighter) {
  const d = device(f, BUMPER);
  if (!d || d.level === 4 || (d.buffUntil ?? 0) <= sim.t) return 1;
  d.buffUntil = 0;
  return 1 + amount(d, [.15, .20, .25, 0]) * factor(sim);
}

export function deviceRhythm(sim: Sim, f: Fighter) {
  const d = device(f, THERMOS);
  return d && (d.buffUntil ?? 0) > sim.t && sim.has(f, 'haste')
    ? amount(d, [0, 0, .10, .18]) * factor(sim) : 0;
}

export function deviceEvasion(sim: Sim, f: Fighter) {
  const d = device(f, BUMPER);
  return d?.level === 4 && (d.buffUntil ?? 0) > sim.t && sim.has(f, 'haste') ? .03 * factor(sim) : 0;
}

export function deviceCcMul(sim: Sim, f: Fighter) {
  return (f.augS.deviceCcUntil ?? 0) > sim.t && sim.has(f, 'empower') ? 1 - f.augS.deviceCcReduction : 1;
}

export function deviceCcImmune(sim: Sim, f: Fighter) {
  return (f.augS.deviceCcImmuneUntil ?? 0) > sim.t + 1e-9;
}

export function deviceKnockMul(sim: Sim, f: Fighter) {
  return wetEffect(sim, f) ? 1 + f.augS.deviceWetPower : 1;
}

export function deviceGuardRegenMul(sim: Sim, f: Fighter) {
  return wetEffect(sim, f) ? 1 - f.augS.deviceWetGuard : 1;
}

export function deviceMarkMul(sim: Sim, f: Fighter) {
  return (f.augS.deviceMarkUntil ?? 0) > sim.t && sim.has(f, 'mark') ? 1 + f.augS.deviceMarkPower : 1;
}

export function applyBonus(sim: Sim, f: Fighter, id: string) {
  if (!sim.alive(f)) return;
  switch (id) {
    case 'donut-box':
      sim.heal(f, f.maxHp * .12);
      break;
    case 'payday':
      sim.gainRage(f, 30);
      break;
    case 'fresh-start':
      if (sim.has(f, 'sleep') && f.state === 'stun') sim.setState(f, 'move');
      sim.cleanse(f);
      f.augS.deviceCcImmuneUntil = sim.t + 2;
      break;
    case 'spare-parts':
      for (const d of f.devices ?? []) {
        if (d.tool === BUMPER) d.readyAt = 0;
        fire(sim, f, d);
      }
      break;
    case 'pep-rally':
      for (const ally of sim.alliesOf(f)) sim.applyStatus(ally, { kind: 'empower', duration: 5, value: .15 }, f.idx);
      break;
    case 'safety-briefing':
      sim.applyStatus(f, { kind: 'shield', duration: 8, value: f.maxHp * .12 }, f.idx);
      break;
    default: return;
  }
  deviceEvent(sim, f, id, 'bonus');
}
