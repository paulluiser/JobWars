import { describe, expect, it } from 'vitest';
import { attackStyle, rangedAttack } from '../src/data/attackStyles';
import { byId } from '../src/data/roster';
import { kitOf } from '../src/sim/kits';
import { kitMeter } from '../src/sim/meters';
import { Sim } from '../src/sim/sim';
import type { Fighter, SimEvent } from '../src/sim/types';
import { tierOf } from '../src/ui/tiers';

// The second SSR wave (docs/SKILL_REVAMP.md "New SSR heroes", src/sim/kitsSsr2.ts): each active and special fires and
// does what its text says, plus each hero's combo and cancel state.

const NEW_SSR = [
  ['hunter', 'Marksman', true], ['sculptor', 'Tank', false], ['inventor', 'Controller', true],
  ['robotics-engineer', 'Fighter', false], ['gunsmith', 'Marksman', true], ['epidemiologist', 'Controller', true],
  ['tattoo-artist', 'Fighter', false], ['botanist', 'Support', true], ['gambler', 'Assassin', true],
  ['quantum-physicist', 'Mage', true],
] as const;

function fight(id: string, foeId = 'chef', seed = 42) {
  const hero = { ...byId(id)!, critChance: 0, evasion: 0 };
  const foe = { ...byId(foeId)!, evasion: 0, critChance: 0, blockChance: 0 };
  const sim = new Sim([[hero], [foe]], seed, { manual: [0, 1], arenaSize: 700 });
  const [owner, rival] = sim.fighters;
  Object.assign(owner, { x: 200, y: 320, vx: 0, vy: 0, face: 0, targetIdx: rival.idx });
  Object.assign(rival, { x: 310, y: 320, vx: 0, vy: 0, face: Math.PI });
  return { sim, owner, rival };
}

function active(sim: Sim, f: Fighter) {
  sim.setState(f, 'move');
  f.activeCd = 0;
  sim.castActive(f);
}

function special(sim: Sim, f: Fighter) {
  sim.setState(f, 'move');
  f.special = 'ready';
  f.rage = 100;
  sim.castSpecial(f);
}

function stepFor(sim: Sim, seconds: number, hold?: () => void): SimEvent[] {
  const events: SimEvent[] = [];
  for (let tick = 0; tick < Math.round(seconds * 60); tick++) {
    hold?.();
    events.push(...sim.step());
  }
  return events;
}

/** keep the duel from resolving on its own: no basic swings, no AI casts */
const freeze = (...fighters: Fighter[]) => () => { for (const f of fighters) { f.attackCd = 99; f.activeCd = Math.max(f.activeCd, 50); } };
const hits = (events: SimEvent[], a: Fighter, b: Fighter) => events.filter((e): e is Extract<SimEvent, { type: 'hit' }> => e.type === 'hit' && e.a === a.idx && e.b === b.idx);
const noted = (events: SimEvent[], text: string) => events.some(e => e.type === 'note' && e.text === text);
const statusOn = (events: SimEvent[], b: Fighter, kind: string) => events.some(e => e.type === 'status' && e.b === b.idx && e.kind === kind);
const live = (sim: Sim, kind: string) => sim.hazards.filter(h => h.kind === kind && !h.dead);
/** a rival who turns untargetable mid-sequence counts as lost */
const vanish = (sim: Sim, rival: Fighter) => sim.applyStatus(rival, { kind: 'invuln', duration: 3 }, rival.idx);

describe('second SSR wave: roster', () => {
  it.each(NEW_SSR)('%s is an SSR %s with a visible counter', (id, role, ranged) => {
    const def = byId(id)!;
    expect(def.role).toBe(role);
    expect(tierOf(def)).toBe('SSR');
    expect(rangedAttack(attackStyle(id).style)).toBe(ranged);
    const { sim, owner } = fight(id);
    expect(kitMeter(owner, sim.t), id).not.toBeNull();
  });

  it.each(NEW_SSR.map(([id]) => id))('%s fights through 1v1, Tag and Battle Royale deterministically', (id) => {
    const run = (teams: ReturnType<typeof byId>[][], royale = false) => {
      const sim = new Sim(teams.map(team => team.map(def => def!)), 7, { royale });
      for (let i = 0; i < 60 * 25 && !sim.over; i++) sim.step();
      return sim.checkpoint();
    };
    const duel = [[byId(id)], [byId('chef')]];
    const tag = [[byId(id), byId('nurse')], [byId('builder'), byId('fisher')]];
    const royale = [[byId(id)], [byId('chef')], [byId('waiter')], [byId('fisher')]];
    for (const [teams, br] of [[duel, false], [tag, false], [royale, true]] as const) {
      expect(run(teams as ReturnType<typeof byId>[][], br)).toBe(run(teams as ReturnType<typeof byId>[][], br));
    }
  });
});

describe('Sigrún · Hunter', () => {
  it('Switch Draw lunges in with the machete, then vaults back with a pinning bolt', () => {
    const { sim, owner, rival } = fight('hunter');
    Object.assign(rival, { x: 420 });
    active(sim, owner);
    let events = stepFor(sim, .4, freeze(rival));
    expect(owner.x).toBeGreaterThan(300);
    expect(hits(events, owner, rival).length).toBe(1);
    expect(owner.kit.s2MacheteUntil).toBeGreaterThan(sim.t);
    const before = owner.x;
    active(sim, owner);
    events = stepFor(sim, .5, freeze(rival));
    expect(owner.x).toBeLessThan(before - 100);
    expect(statusOn(events, rival, 'root')).toBe(true);
    expect(owner.kit.s2MacheteUntil).toBe(0);
  });

  it('three tracks make the rival Prey, and the next bolt is a guaranteed crit', () => {
    const { sim, owner, rival } = fight('hunter');
    for (let i = 0; i < 3; i++) kitOf(owner).onLanded!(sim, owner, rival, false);
    expect(owner.kit.s2Prey).toBe(1);
    owner.kit.s2MacheteUntil = sim.t + 4; // the next draw is the crossbow
    active(sim, owner);
    const events = stepFor(sim, .5, freeze(rival));
    expect(hits(events, owner, rival)[0].crit).toBe(true);
    expect(owner.kit.s2Prey).toBe(0);
  });

  it('The Hunt hides her, springs the snare (longer on a pinned rival), fires three bolts and dashes in', () => {
    const { sim, owner, rival } = fight('hunter');
    owner.kit.s2PinOn = rival.idx + 1;
    owner.kit.s2PinAt = sim.t;
    special(sim, owner);
    stepFor(sim, .2, freeze(rival));
    expect(sim.untargetable(owner)).toBe(true);
    const events = stepFor(sim, 1.6, freeze(rival));
    expect(noted(events, 'QUARRY')).toBe(true);
    expect(hits(events, owner, rival).length).toBeGreaterThanOrEqual(5);
    expect(sim.untargetable(owner)).toBe(false);
  });

  it('The Hunt’s cancel state: she reappears and fires one bolt', () => {
    const { sim, owner, rival } = fight('hunter');
    special(sim, owner);
    stepFor(sim, .2, freeze(rival));
    vanish(sim, rival);
    const events = stepFor(sim, .5, freeze(rival));
    expect(noted(events, 'THE TRAIL GOES COLD')).toBe(true);
    expect(sim.untargetable(owner)).toBe(false);
  });
});

describe('Aram · Sculptor', () => {
  it('Living Statue makes him untouchable while rings crumble under rivals, then leaves full Patina', () => {
    const { sim, owner, rival } = fight('sculptor');
    active(sim, owner);
    stepFor(sim, .1, freeze(rival));
    expect(sim.untargetable(owner)).toBe(true);
    const events = stepFor(sim, 2.1, freeze(rival));
    expect(hits(events, owner, rival).length).toBeGreaterThanOrEqual(1);
    expect(statusOn(events, rival, 'slow')).toBe(true);
    expect(sim.untargetable(owner)).toBe(false);
    expect(owner.kit.s2Stone).toBe(3);
  });

  it('Patina builds while he stands still and cracks when he moves', () => {
    const { sim, owner, rival } = fight('sculptor');
    stepFor(sim, 1.7, () => { freeze(rival, owner)(); owner.vx = owner.vy = 0; owner.x = 200; owner.y = 320; });
    expect(owner.kit.s2Stone).toBe(2);
    owner.x += 60;
    sim.step();
    expect(owner.kit.s2Stone).toBe(0);
  });

  it('Masterpiece busts the rival and the shatter spends Patina for more damage', () => {
    const shatter = (stone: number) => {
      const { sim, owner, rival } = fight('sculptor');
      Object.assign(owner.kit, { s2Stone: stone, s2AnchorX: owner.x, s2AnchorY: owner.y, s2AnchorAt: sim.t });
      special(sim, owner);
      // he stands still, so the stone holds (a stone-free run keeps it at 0)
      const events = stepFor(sim, 1.5, () => { freeze(rival, owner)(); if (!stone) owner.kit.s2Stone = 0; });
      expect(statusOn(events, rival, 'stun')).toBe(true);
      expect(owner.kit.s2Stone).toBe(0);
      return hits(events, owner, rival).at(-1)!.dmg;
    };
    expect(shatter(3)).toBeGreaterThan(shatter(0) * 1.3);
  });

  it('Masterpiece’s cancel state crumbles the blocks and keeps Patina', () => {
    const { sim, owner, rival } = fight('sculptor');
    special(sim, owner);
    vanish(sim, rival);
    const events = stepFor(sim, .6, () => { freeze(rival)(); owner.kit.s2Stone = 2; owner.kit.s2AnchorX = owner.x; owner.kit.s2AnchorY = owner.y; });
    expect(noted(events, 'UNFINISHED')).toBe(true);
    expect(live(sim, 'ssr2-blocks')).toHaveLength(0);
    expect(owner.kit.s2Stone).toBe(2);
  });

  it('Masterpiece is arena-wide: every Royale rival, anywhere, is chiseled, busted and shattered exactly once', () => {
    const ids = ['chef', 'waiter', 'fisher'];
    const sim = new Sim([[byId('sculptor')!], ...ids.map(id => [{ ...byId(id)!, evasion: 0, blockChance: 0 }])], 9,
      { royale: true, manual: [0, 1, 2, 3], arenaSize: 1000 });
    const [owner, ...rivals] = sim.fighters;
    Object.assign(owner, { x: 100, y: 100, vx: 0, vy: 0, critChance: 0, targetIdx: rivals[0].idx });
    // far apart, in opposite corners of the arena
    const spots = [[880, 120], [140, 880], [860, 860]];
    rivals.forEach((r, i) => Object.assign(r, { x: spots[i][0], y: spots[i][1], vx: 0, vy: 0 }));
    const hold = () => {
      freeze(owner, ...rivals)();
      for (const f of sim.fighters) f.vx = f.vy = 0;
      // other rivals must not hit each other, so only Aram's hits count
      for (const r of rivals) r.targetIdx = owner.idx;
    };
    special(sim, owner);
    expect(live(sim, 'ssr2-blocks')).toHaveLength(3);
    const events = stepFor(sim, 1.6, hold);
    for (const r of rivals) {
      // chisel 70% + shatter; no double hits from overlapping beats
      expect(hits(events, owner, r), r.def.id).toHaveLength(2);
      expect(statusOn(events, r, 'stun'), r.def.id).toBe(true);
    }
    expect(noted(events, 'UNFINISHED')).toBe(false);
  });

  it('Masterpiece keeps going on the rivals that remain when one is lost', () => {
    const sim = new Sim([[byId('sculptor')!], [{ ...byId('chef')!, evasion: 0 }], [{ ...byId('waiter')!, evasion: 0 }]], 9,
      { royale: true, manual: [0, 1, 2], arenaSize: 1000 });
    const [owner, a, b] = sim.fighters;
    Object.assign(owner, { x: 100, y: 100, critChance: 0, targetIdx: a.idx });
    Object.assign(a, { x: 880, y: 120 });
    Object.assign(b, { x: 140, y: 880 });
    special(sim, owner);
    vanish(sim, a);
    const events = stepFor(sim, 1.7, () => { freeze(owner, a, b)(); for (const f of sim.fighters) f.vx = f.vy = 0; });
    expect(hits(events, owner, a)).toHaveLength(0);
    expect(hits(events, owner, b)).toHaveLength(2);
    expect(noted(events, 'UNFINISHED')).toBe(false);
    expect(live(sim, 'ssr2-blocks')).toHaveLength(0);
  });
});

describe('Nadeesha · Inventor', () => {
  it('Eureka Gadget rotates glove, net, boots and coil', () => {
    const { sim, owner, rival } = fight('inventor');
    const seen: SimEvent[][] = [];
    for (let i = 0; i < 4; i++) {
      Object.assign(rival, { x: 310, y: 320, vx: 0, vy: 0 });
      Object.assign(owner, { x: 200, y: 320, vx: 0, vy: 0 });
      sim.cleanse(rival);
      active(sim, owner);
      seen.push(stepFor(sim, .6, freeze(rival)));
    }
    expect(owner.kit.s2Gadget).toBe(4);
    expect(hits(seen[0], owner, rival).length).toBe(1);
    expect(statusOn(seen[1], rival, 'root')).toBe(true);
    expect(hits(seen[2], owner, rival).length).toBe(1);
    expect(live(sim, 'ssr2-gadget')).toHaveLength(1);
  });

  it('a full gear meter finishes the gadget at 150%, and Grand Invention refills it', () => {
    const glove = (ready: boolean) => {
      const { sim, owner, rival } = fight('inventor');
      if (ready) owner.kit.s2Ready = owner.kit.s2Parts = ready ? 1 : 0;
      active(sim, owner);
      return hits(stepFor(sim, .6, freeze(rival)), owner, rival)[0].dmg;
    };
    expect(glove(true)).toBeGreaterThan(glove(false) * 1.3);
    const { sim, owner, rival } = fight('inventor');
    special(sim, owner);
    const events = stepFor(sim, 2.1, freeze(rival));
    expect(hits(events, owner, rival).length).toBeGreaterThanOrEqual(3);
    expect(statusOn(events, rival, 'root')).toBe(true);
    expect(owner.kit.s2Ready).toBe(1);
  });

  it('Grand Invention’s cancel state turns unfired gadgets into parts', () => {
    const { sim, owner, rival } = fight('inventor');
    special(sim, owner);
    stepFor(sim, .2, freeze(rival));
    vanish(sim, rival);
    const events = stepFor(sim, .4, freeze(rival));
    expect(noted(events, 'BACK TO THE DRAWING BOARD')).toBe(true);
    expect(owner.kit.s2Parts).toBe(4);
  });
});

describe('Wei · Robotics Engineer', () => {
  it('Bolt follows him, repairs him and charges energy; rivals can break it', () => {
    const { sim, owner, rival } = fight('robotics-engineer');
    const bot = live(sim, 'ssr2-bot')[0];
    expect(bot.data.breakable).toBe(1);
    owner.hp = owner.maxHp * .5;
    const events = stepFor(sim, 4.1, freeze(rival, owner));
    expect(owner.kit.s2Energy).toBe(2);
    expect(events.some(e => e.type === 'heal' && e.b === owner.idx)).toBe(true);
  });

  it('Suit Up lasts 2 s plus 0.8 s per pip, fires a rocket fist and ejects with a burst', () => {
    const { sim, owner, rival } = fight('robotics-engineer');
    owner.kit.s2Energy = 5;
    active(sim, owner);
    expect(owner.kit.s2SuitUntil - sim.t).toBeCloseTo(6);
    let events = stepFor(sim, .5, freeze(rival));
    expect(hits(events, owner, rival).length).toBe(1);
    Object.assign(rival, { x: 260, y: 320 });
    events = stepFor(sim, 5.6, freeze(rival));
    expect(owner.kit.s2SuitUntil).toBe(0);
    expect(hits(events, owner, rival).length).toBe(1);
  });

  it('Overdrive Protocol barrages, launches the suit (harder when already suited) and reassembles it full', () => {
    const missile = (suited: boolean) => {
      const { sim, owner, rival } = fight('robotics-engineer');
      if (suited) owner.kit.s2SuitUntil = sim.t + 5;
      special(sim, owner);
      const events = hits(stepFor(sim, 1.6, freeze(rival)), owner, rival);
      expect(events.length).toBe(4);
      expect(owner.kit.s2Energy).toBe(5);
      return events[3].dmg;
    };
    expect(missile(true)).toBeGreaterThan(missile(false) * 1.15);
  });

  it('Overdrive’s cancel state recalls the suit and gives 2 energy', () => {
    const { sim, owner, rival } = fight('robotics-engineer');
    special(sim, owner);
    stepFor(sim, .1, freeze(rival));
    vanish(sim, rival);
    const events = stepFor(sim, .5, freeze(rival));
    expect(noted(events, 'SUIT RECALLED')).toBe(true);
    expect(owner.kit.s2Energy).toBe(2);
  });
});

describe('Maybelle · Gunsmith', () => {
  it('reloads every 4 shots with the next custom round, in order', () => {
    const { sim, owner } = fight('gunsmith');
    expect([owner.kit.s2Round, owner.kit.s2Loaded]).toEqual([1, 1]);
    for (let i = 0; i < 4; i++) kitOf(owner).onAttackRelease!(sim, owner);
    expect([owner.kit.s2Round, owner.kit.s2Loaded]).toEqual([2, 1]);
  });

  it('Arsenal Swap rotates guns and the loaded incendiary round burns', () => {
    const { sim, owner, rival } = fight('gunsmith');
    active(sim, owner);
    let events = stepFor(sim, .6, freeze(rival));
    expect(hits(events, owner, rival).length).toBe(4); // revolver fan
    expect(statusOn(events, rival, 'burn')).toBe(true);
    expect(owner.kit.s2Loaded).toBe(0);
    active(sim, owner);
    events = stepFor(sim, .6, freeze(rival));
    expect(hits(events, owner, rival).length).toBe(1); // shotgun
    expect(owner.kit.s2Gun).toBe(2);
  });

  it('Workshop Barrage fires every gun and detonates the custom round, +40% when loaded', () => {
    const finale = (loaded: boolean) => {
      const { sim, owner, rival } = fight('gunsmith');
      owner.kit.s2Round = 2;
      owner.kit.s2Loaded = loaded ? 1 : 0;
      special(sim, owner);
      const events = hits(stepFor(sim, 1.8, freeze(rival)), owner, rival);
      expect(events.length).toBe(8);
      return events.at(-1)!.dmg;
    };
    expect(finale(true)).toBeGreaterThan(finale(false) * 1.25);
  });

  it('Workshop Barrage’s cancel state closes the crate and keeps the round', () => {
    const { sim, owner, rival } = fight('gunsmith');
    special(sim, owner);
    vanish(sim, rival);
    const events = stepFor(sim, .5, freeze(rival));
    expect(noted(events, 'CRATE CLOSED')).toBe(true);
    expect(owner.kit.s2Loaded).toBe(1);
  });
});

describe('Femke · Epidemiologist', () => {
  it('Patient Zero spreads her poison to a rival standing near an infected one', () => {
    const sim = new Sim([[byId('epidemiologist')!], [byId('chef')!, byId('builder')!]], 3, { manual: [0, 1] });
    const [femke, a, b] = sim.fighters;
    Object.assign(a, { x: 300, y: 300 });
    Object.assign(b, { x: 380, y: 300 });
    kitOf(femke).onLanded!(sim, femke, a, false);
    stepFor(sim, 1.1, () => { for (const f of sim.fighters) { f.attackCd = 99; f.activeCd = 50; Object.assign(f, { vx: 0, vy: 0 }); } a.x = 300; b.x = 380; });
    expect(b.statuses.some(s => s.kind === 'poison' && s.sourceIdx === femke.idx)).toBe(true);
  });

  it('Outbreak Map infects five tiles one after another toward the rival', () => {
    const { sim, owner, rival } = fight('epidemiologist');
    Object.assign(rival, { x: 520 });
    active(sim, owner);
    const events = stepFor(sim, 1.6, freeze(rival));
    expect(events.filter(e => e.type === 'hazard' && e.action === 'spawn' && e.kind === 'ssr2-tile')).toHaveLength(5);
    expect(statusOn(events, rival, 'poison')).toBe(true);
    expect(statusOn(events, rival, 'weaken')).toBe(true);
  });

  it('Containment bursts the spores, cordons the most infected rival and vaccinates her side', () => {
    const { sim, owner, rival } = fight('epidemiologist');
    sim.applyStatus(rival, { kind: 'poison', duration: 5, stacks: 3 }, owner.idx);
    sim.applyStatus(owner, { kind: 'slow', duration: 5, value: .3 }, rival.idx);
    special(sim, owner);
    const events = stepFor(sim, 1.4, freeze(rival));
    expect(rival.statuses.some(s => s.kind === 'poison' && s.sourceIdx === owner.idx)).toBe(false);
    expect(statusOn(events, rival, 'root')).toBe(true);
    expect(sim.has(owner, 'slow')).toBe(false);
    expect(sim.has(owner, 'superArmor')).toBe(true);
  });

  it('Containment’s cancel state vaccinates at once', () => {
    const { sim, owner, rival } = fight('epidemiologist');
    special(sim, owner);
    vanish(sim, rival);
    const events = stepFor(sim, .5, freeze(rival));
    expect(noted(events, 'CASE CLOSED')).toBe(true);
    expect(sim.has(owner, 'superArmor')).toBe(true);
  });
});

describe('Remy · Tattoo Artist', () => {
  it('Living Ink alternates a coiling serpent and an ink-fire dragon', () => {
    const { sim, owner, rival } = fight('tattoo-artist');
    active(sim, owner);
    let events = stepFor(sim, 1, freeze(rival));
    expect(statusOn(events, rival, 'root')).toBe(true);
    expect(statusOn(events, rival, 'poison')).toBe(true);
    active(sim, owner);
    events = stepFor(sim, .6, freeze(rival));
    expect(statusOn(events, rival, 'burn')).toBe(true);
  });

  it('a full ink meter powers up the next tattoo, and the serpent returns when its target is lost', () => {
    const { sim, owner, rival } = fight('tattoo-artist');
    owner.kit.s2Ink = 5;
    active(sim, owner);
    expect(owner.kit.s2Ink).toBe(0);
    stepFor(sim, .1, freeze(rival));
    vanish(sim, rival);
    const events = stepFor(sim, .2, freeze(rival));
    expect(noted(events, 'BACK TO THE SKIN')).toBe(true);
    expect(owner.kit.s2Ink).toBe(2);
  });

  it('Full Sleeve coils, dives (harder on the coiled rival) and fills the ink meter', () => {
    const { sim, owner, rival } = fight('tattoo-artist');
    special(sim, owner);
    const events = stepFor(sim, 1.6, freeze(rival));
    expect(statusOn(events, rival, 'root')).toBe(true);
    const [coil, dive] = hits(events, owner, rival);
    expect(dive.dmg).toBeGreaterThan(coil.dmg * 2);
    expect(owner.kit.s2Ink).toBe(5);
  });
});

describe('Arjun · Botanist', () => {
  it('Carnivorous Bloom plants a snapping flytrap, or an aloe when an ally is hurt', () => {
    const { sim, owner, rival } = fight('botanist');
    active(sim, owner);
    const events = stepFor(sim, 1.5, freeze(rival));
    expect(live(sim, 'ssr2-plant').some(h => h.data.plant === 1)).toBe(true);
    expect(hits(events, owner, rival).length).toBeGreaterThanOrEqual(1);
    const hurt = fight('botanist');
    hurt.owner.hp = hurt.owner.maxHp * .4;
    active(hurt.sim, hurt.owner);
    expect(live(hurt.sim, 'ssr2-plant').some(h => h.data.plant === 2)).toBe(true);
    expect(hurt.owner.hp).toBeGreaterThan(hurt.owner.maxHp * .45);
  });

  it('seedlings sprout where he heals, grow in 3 s and can be trampled before that', () => {
    const { sim, owner, rival } = fight('botanist');
    owner.hp = owner.maxHp * .5;
    kitOf(owner).onLanded!(sim, owner, rival, false);
    const seedling = live(sim, 'ssr2-plant')[0];
    expect(seedling.data.plant).toBe(0);
    stepFor(sim, 3.1, () => { freeze(rival, owner)(); rival.x = 600; });
    expect(owner.kit.s2Specimens).toBe(1);
    const second = fight('botanist');
    kitOf(second.owner).onLanded!(second.sim, second.owner, second.rival, false);
    const plant = live(second.sim, 'ssr2-plant')[0];
    Object.assign(second.rival, { x: plant.x, y: plant.y });
    second.sim.step();
    expect(live(second.sim, 'ssr2-plant')).toHaveLength(0);
  });

  it('Overgrowth roots, poisons and heals more per grown specimen, then leaves seedlings', () => {
    const heal = (specimens: number) => {
      const { sim, owner, rival } = fight('botanist');
      for (let i = 0; i < specimens; i++) sim.spawnHazard({ kind: 'ssr2-plant', owner: owner.idx, x: 100 + i * 20, y: 500, vx: 0, vy: 0, r: 18, life: 30, data: { plant: 0 } }).age = 5;
      owner.hp = owner.maxHp * .3;
      special(sim, owner);
      const events = stepFor(sim, 1.5, freeze(rival));
      expect(statusOn(events, rival, 'root')).toBe(true);
      expect(statusOn(events, rival, 'poison')).toBe(true);
      expect(live(sim, 'ssr2-plant').filter(h => h.age < 1)).toHaveLength(3);
      return owner.hp;
    };
    expect(heal(3)).toBeGreaterThan(heal(0));
  });
});

describe('Rupert · Professional Gambler', () => {
  it('misses fill the pot and the next connecting swing cashes it', () => {
    const { sim, owner } = fight('gambler');
    owner.stats.misses += 3;
    sim.step();
    expect(owner.kit.s2Chips).toBe(3);
    expect(kitOf(owner).strikeBonus!(sim, owner, sim.fighters[1], false)).toBeCloseTo(1.45);
    expect(owner.kit.s2Chips).toBe(0);
  });

  it('the rabbit’s foot flips a coin once per fight', () => {
    let saved = false;
    for (let seed = 1; seed < 20 && !saved; seed++) {
      const { sim, owner } = fight('gambler', 'chef', seed);
      owner.hp = 0;
      saved = kitOf(owner).saveLethal!(sim, owner);
      if (saved) {
        expect(owner.hp).toBe(1);
        expect(sim.has(owner, 'invuln')).toBe(true);
        expect(kitOf(owner).saveLethal!(sim, owner)).toBe(false);
      }
    }
    expect(saved).toBe(true);
  });

  it('Roll the Dice lands on the marked spot and pays by the roll', () => {
    const outcomes = new Set<string>();
    for (let seed = 1; seed < 40; seed++) {
      const { sim, owner, rival } = fight('gambler', 'chef', seed);
      active(sim, owner);
      const events = stepFor(sim, 1.2, freeze(rival));
      const note = events.find(e => e.type === 'note' && e.b === owner.idx && /\+|JACKPOT|SNAKE/.test(e.text));
      if (note?.type === 'note') outcomes.add(note.text === 'JACKPOT 7' || note.text === 'SNAKE EYES' ? note.text : 'sum');
      if (note?.type === 'note' && note.text === 'SNAKE EYES') expect(owner.hp).toBeLessThan(owner.maxHp);
      else expect(hits(events, owner, rival).length).toBeGreaterThanOrEqual(1);
    }
    expect(outcomes.has('JACKPOT 7') && outcomes.has('sum')).toBe(true);
  });

  it('All In stakes the pot on the wheel, refunds half, and the cancel state refunds it all', () => {
    const { sim, owner, rival } = fight('gambler');
    owner.kit.s2Chips = 4;
    special(sim, owner);
    expect(owner.kit.s2Chips).toBe(0);
    const events = stepFor(sim, 1.5, freeze(rival));
    expect(events.some(e => e.type === 'note' && /RED|BLACK|GREEN/.test(e.text))).toBe(true);
    expect(owner.kit.s2Chips).toBe(2);
    const lost = fight('gambler');
    lost.owner.kit.s2Chips = 4;
    special(lost.sim, lost.owner);
    vanish(lost.sim, lost.rival);
    expect(noted(stepFor(lost.sim, .5, freeze(lost.rival)), 'CASHED OUT')).toBe(true);
    expect(lost.owner.kit.s2Chips).toBe(4);
  });
});

describe('Akosua · Quantum Physicist', () => {
  it('Superposition lets a swing land on her copy and swaps her into its spot', () => {
    let swapped = false;
    for (let seed = 1; seed < 30 && !swapped; seed++) {
      const { sim, owner, rival } = fight('quantum-physicist', 'chef', seed);
      const copy = live(sim, 'ssr2-quantum')[0];
      const at = { x: copy.x, y: copy.y };
      swapped = kitOf(owner).interceptSwing!(sim, owner, rival, false);
      if (swapped) {
        expect([owner.x, owner.y]).toEqual([at.x, at.y]);
        expect(kitOf(owner).interceptSwing!(sim, owner, rival, false)).toBe(false); // recharging
      }
    }
    expect(swapped).toBe(true);
  });

  it('Quantum Tunnel phases through the rival and entangles them; the next damage either takes is shared', () => {
    const { sim, owner, rival } = fight('quantum-physicist');
    active(sim, owner);
    const events = stepFor(sim, .3, freeze(rival));
    expect(owner.x).toBeGreaterThan(rival.x);
    expect(hits(events, owner, rival).length).toBe(1);
    expect(owner.kit.s2LinkOn).toBe(rival.idx + 1);
    const before = rival.hp;
    sim.damage(owner, 100, rival.idx);
    expect(owner.maxHp - owner.hp).toBeCloseTo(50, 0);
    expect(rival.hp).toBeLessThan(before - 45);
    expect(owner.kit.s2LinkOn).toBe(0);
  });

  it('Wave Collapse teleports the rival into a cloud, beams it and drops the sealed box (both states when entangled)', () => {
    const { sim, owner, rival } = fight('quantum-physicist');
    owner.kit.s2LinkOn = rival.idx + 1;
    owner.kit.s2LinkUntil = sim.t + 10;
    owner.kit.s2LinkHp = rival.hp;
    special(sim, owner);
    const start = { x: rival.x, y: rival.y };
    const events = stepFor(sim, 1.5, () => { freeze(rival)(); owner.kit.s2LinkHp = rival.hp; owner.kit.s2LinkOn = rival.idx + 1; });
    expect(Math.hypot(rival.x - start.x, rival.y - start.y)).toBeGreaterThan(60);
    expect(noted(events, 'BOTH STATES')).toBe(true);
    expect(statusOn(events, rival, 'stun')).toBe(true);
  });

  it('Wave Collapse’s cancel state shields her', () => {
    const { sim, owner, rival } = fight('quantum-physicist');
    special(sim, owner);
    vanish(sim, rival);
    const events = stepFor(sim, .6, freeze(rival));
    expect(noted(events, 'UNOBSERVED')).toBe(true);
    expect(sim.has(owner, 'shield')).toBe(true);
  });
});
