import { DT } from './constants';
import { hasSig } from './signatures';
import { dhypot } from './dmath';
import type { Kit } from './kits';
import type { Sim } from './sim';
import type { Hazard } from './types';

const STAR_CAP = 3;
const FALL_DELAY = .55;
const CORE_LIFE = 14;
const WELL_TIME = .90;

function closeHazard(sim: Sim, hazard: Hazard, action: 'trigger' | 'expire') {
  hazard.dead = true;
  sim.emit({ type: 'hazard', action, id: hazard.id, kind: hazard.kind, x: hazard.x, y: hazard.y });
}

export const SR_VESPER_KIT: Kit = {
  init(_sim, f) {
    f.kit.vesperStars = 0;
    f.kit.vesperHits = 0;
  },

  onLanded(sim, f, _target, blocked) {
    if (blocked || f.kit.weaponRelease === 2 || !sim.alive(f) || f.kit.vesperStars >= STAR_CAP + (hasSig(f, 'clear-skies') ? 1 : 0)) return;
    f.kit.vesperHits++;
    if (f.kit.vesperHits < 3) return;
    f.kit.vesperHits = 0;
    f.kit.vesperStars++;
    sim.note(f, 'STAR STORED', f.def.accent);
  },

  active: {
    castTime: .34,
    canCast: (sim, f, target) => !!target && sim.dist(f, target) <= 335 + target.def.radius,
    cast(sim, f, target) {
      if (!target) return;
      const { x, y } = target;
      const stars = f.kit.vesperStars;
      const radius = 66 + 10 * stars;
      f.kit.vesperStars = 0;

      sim.warnArea(f, x, y, radius, FALL_DELAY);
      sim.fx('drop', f.idx, target.idx, x, y, 0, FALL_DELAY, f.def.accent, 'falling-star');
      sim.afterCast(f, FALL_DELAY, () => {
        if (!sim.alive(f)) return;
        sim.fx('premium-active', f.idx, target.idx, x, y, 0, .26, f.def.accent, 'sr-star-fragments');
        sim.spawnHazard({ kind: 'stellar-core', owner: f.idx, x, y, vx: 0, vy: 0, r: 26, life: CORE_LIFE + (hasSig(f, 'clear-skies') ? 2 : 0) });
        for (const rival of sim.enemiesOf(f)) {
          if (dhypot(rival.x - x, rival.y - y) <= radius + rival.def.radius) {
            sim.skillHit(f, rival, 1.30 + .22 * stars, { dodgeable: true, knock: 110 });
          }
        }
      });
    },
  },

  special: {
    castTime: .52,
    cast(sim, f, target) {
      let core: Hazard | undefined;
      for (let i = sim.hazards.length - 1; i >= 0; i--) {
        const hazard = sim.hazards[i];
        if (hazard.owner === f.idx && sim.hazardBattlefield(hazard) === sim.battlefield(f) && hazard.kind === 'stellar-core' && !hazard.dead && hazard.age < hazard.life) {
          core = hazard;
          break;
        }
      }
      const point = core ?? target;
      if (!point) return;
      const { x, y } = point;
      const radius = core ? 135 : 105;
      if (core) closeHazard(sim, core, 'trigger');

      sim.warnArea(f, x, y, radius, WELL_TIME);
      sim.fx('premium', f.idx, target?.idx ?? f.idx, x, y, 0, .30, f.def.accent, 'event-horizon');
      sim.spawnHazard({
        kind: 'gravity-well', owner: f.idx, x, y, vx: 0, vy: 0, r: radius, life: WELL_TIME,
        data: {
          power: core ? 3.15 : 2.25,
          primary: target?.idx ?? -1,
          acceleration: core ? 350 : 230,
          inwardSpeed: core ? 125 : 85,
        },
      });
    },
  },

  hazardTick(sim, hazard) {
    if (hazard.kind !== 'stellar-core' && hazard.kind !== 'gravity-well') return;
    const f = sim.fighters[hazard.owner];
    if (!sim.alive(f)) {
      closeHazard(sim, hazard, 'expire');
      return;
    }
    if (hazard.kind === 'stellar-core') return;

    if (hazard.age + 1e-9 >= hazard.life) {
      closeHazard(sim, hazard, 'trigger');
      sim.fx('premium', f.idx, f.idx, hazard.x, hazard.y, 0, .32, f.def.accent, 'gravity-implosion');
      for (const rival of sim.enemiesOf(f)) {
        if (rival.idx === hazard.data.primary || dhypot(rival.x - hazard.x, rival.y - hazard.y) <= hazard.r + rival.def.radius) {
          sim.skillHit(f, rival, hazard.data.power, { knock: 0 });
        }
      }
      return;
    }

    for (const rival of sim.enemiesOf(f)) {
      if (sim.untargetable(rival) || sim.armored(rival) || sim.has(rival, 'root')) continue;
      const dx = hazard.x - rival.x;
      const dy = hazard.y - rival.y;
      const distance = dhypot(dx, dy);
      if (distance === 0 || distance >= hazard.r + rival.def.radius) continue;
      const ux = dx / distance;
      const uy = dy / distance;
      const inwardSpeed = rival.vx * ux + rival.vy * uy;
      const speedCap = hazard.data.inwardSpeed * Math.min(1, distance / 54);
      const acceleration = hazard.data.acceleration * (1 - distance / (hazard.r + rival.def.radius));
      const impulse = Math.max(0, Math.min(acceleration * DT / rival.def.weight, speedCap - inwardSpeed));
      rival.vx += ux * impulse;
      rival.vy += uy * impulse;
    }
  },
};
