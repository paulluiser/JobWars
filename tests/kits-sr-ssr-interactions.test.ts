import { describe, expect, it } from 'vitest';
import { byId } from '../src/data/roster';
import { kitOf } from '../src/sim/kits';
import { ACTIVE } from '../src/sim/manual';
import { Sim } from '../src/sim/sim';
import type { Fighter, SimEvent } from '../src/sim/types';

// SR new interactions + cancel states and SSR combo payoffs (docs/SKILL_REVAMP.md, SR and SSR tiers)

function fight(id: string, foeId = 'chef') {
  const def = byId(id)!;
  expect(def, id).toBeDefined();
  const hero = { ...def, critChance: 0, evasion: 0 };
  const foe = { ...byId(foeId)!, evasion: 0, critChance: 0, blockChance: 0 };
  const sim = new Sim([[hero], [foe]], 42, { manual: [0, 1], arenaSize: 700 });
  const [owner, rival] = sim.fighters;
  Object.assign(owner, { x: 160, y: 320, vx: 0, vy: 0, face: 0, targetIdx: rival.idx });
  Object.assign(rival, { x: 270, y: 320, vx: 0, vy: 0, face: Math.PI });
  return { sim, owner, rival };
}

function active(sim: Sim, f: Fighter) {
  sim.setState(f, 'move');
  f.activeCd = 0;
  sim.castActive(f);
}

function special(sim: Sim, f: Fighter) {
  f.special = 'ready';
  f.rage = 100;
  sim.castSpecial(f);
}

function stepFor(sim: Sim, seconds: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let tick = 0; tick < Math.round(seconds * 60); tick++) events.push(...sim.step());
  return events;
}

const hits = (events: SimEvent[], a: Fighter, b: Fighter) => events.filter(e => e.type === 'hit' && e.a === a.idx && e.b === b.idx);
const noted = (events: SimEvent[], text: string) => events.some(e => e.type === 'note' && e.text === text);
const spawned = (events: SimEvent[], kind: string) => events.some(e => e.type === 'hazard' && e.action === 'spawn' && e.kind === kind);

describe('SR new interactions', () => {
  it('Zahara performs an encore when the same form is rolled twice in a row', () => {
    const { sim, owner, rival } = fight('stage-magician');
    let repeated = false;
    for (let i = 0; i < 40 && !repeated; i++) {
      const before = owner.kit.srLastForm;
      Object.assign(rival, { x: 270, y: 320, vx: 0, vy: 0 });
      active(sim, owner);
      repeated = owner.kit.srForm === before;
      if (!repeated) stepFor(sim, .6);
    }
    expect(repeated).toBe(true);
    const events = stepFor(sim, .5);
    const effect = sim.hazards.some(h => h.kind === 'sr-decoy') ||
      events.some(e => e.type === 'status' && e.b === rival.idx && (e.kind === 'burn' || e.kind === 'root'));
    expect(effect).toBe(true);
  });

  it('Tomas leaves a blinding steam cloud after Masterwork Quench', () => {
    const { sim, owner, rival } = fight('blacksmith');
    special(sim, owner);
    const events = stepFor(sim, 1);
    expect(spawned(events, 'sr-steam')).toBe(true);
    expect(events.some(e => e.type === 'status' && e.b === rival.idx && e.kind === 'blind')).toBe(true);
  });

  it('Tiago’s nearby drone intercepts one ranged shot and is spent', () => {
    const { sim, owner, rival } = fight('drone-operator');
    active(sim, owner);
    stepFor(sim, .1);
    const kit = kitOf(owner);
    expect(kit.interceptSwing!(sim, owner, rival, false)).toBe(false);
    expect(kit.interceptSwing!(sim, owner, rival, true)).toBe(true);
    stepFor(sim, .02);
    expect(sim.hazards.filter(h => h.kind === 'pursuit-drone').length).toBe(0);
    expect(kit.interceptSwing!(sim, owner, rival, true)).toBe(false);
  });

  it('Vesper’s three stored stars orbit as shields that each absorb one hit', () => {
    const { sim, owner, rival } = fight('observatory-keeper');
    Object.assign(owner.kit, { vesperStars: 2, vesperHits: 2, weaponRelease: 1 });
    kitOf(owner).onLanded!(sim, owner, rival, false);
    expect(owner.kit.vesperConstellation).toBe(1);
    for (let i = 0; i < 3; i++) expect(kitOf(owner).interceptSwing!(sim, owner, rival, false)).toBe(true);
    expect(kitOf(owner).interceptSwing!(sim, owner, rival, false)).toBe(false);
    expect(owner.kit.vesperConstellation).toBe(0);
  });

  it('Samira raises a charging skeleton once jaw, tail and claw have struck', () => {
    const { sim, owner, rival } = fight('paleontologist');
    owner.kit.srBones = 7;
    active(sim, owner);
    expect(sim.hazards.some(h => h.kind === 'sr-skeleton')).toBe(true);
    const events = stepFor(sim, 1.2);
    expect(hits(events, owner, rival).length).toBeGreaterThan(0);
    expect(owner.kit.srBones).toBe(0);
  });

  it('Renata’s bulldog performs a knockdown trick after three bites', () => {
    const { sim, owner, rival } = fight('animal-trainer');
    owner.kit.srBites = 3;
    const events = stepFor(sim, 4);
    expect(noted(events, 'TRICK!')).toBe(true);
    expect(events.some(e => e.type === 'status' && e.b === rival.idx && e.kind === 'stun')).toBe(true);
  });

  it('Malik’s full crowd turns the Final Round uppercut into a knockdown', () => {
    const { sim, owner, rival } = fight('boxer');
    owner.kit.srCrowd = 4;
    special(sim, owner);
    const events = stepFor(sim, 1.5);
    expect(noted(events, 'KNOCKDOWN')).toBe(true);
    expect(events.some(e => e.type === 'status' && e.b === rival.idx && e.kind === 'stun')).toBe(true);
    expect(owner.kit.srCrowd).toBe(0);
  });

  it('Sana’s fracture point makes her next Focus Plate a guaranteed crit', () => {
    const { sim, owner, rival } = fight('x-ray-technician');
    owner.kit[`xrayScanUntil${rival.idx}`] = sim.t + 4;
    owner.kit[`xrayFracture${rival.idx}`] = sim.t + 4;
    active(sim, owner);
    const events = stepFor(sim, .5);
    expect(hits(events, owner, rival).some(e => e.type === 'hit' && e.crit)).toBe(true);
    expect(owner.kit[`xrayFracture${rival.idx}`]).toBe(0);
  });

  it('Lucian’s third toll makes Benediction cleanse everyone nearby', () => {
    const { sim, owner, rival } = fight('priest');
    owner.kit.priestTolls = 3;
    owner.hp = owner.maxHp * .6;
    sim.applyStatus(owner, { kind: 'poison', duration: 4 }, rival.idx);
    sim.applyStatus(owner, { kind: 'slow', duration: 4, value: .3 }, rival.idx);
    active(sim, owner);
    expect(owner.kit.priestTolls).toBe(0);
    expect(sim.has(owner, 'poison') || sim.has(owner, 'slow')).toBe(false);
  });

  it('Hana’s antidote sends the cured debuff back to the rival who applied it', () => {
    const { sim, owner, rival } = fight('pharmacist');
    sim.applyStatus(owner, { kind: 'weaken', duration: 4, value: .2 }, rival.idx);
    sim.step();
    owner.kit.pharmacistAntidote = 3;
    active(sim, owner);
    expect(sim.has(owner, 'weaken')).toBe(false);
    expect(sim.has(rival, 'weaken')).toBe(true);
  });

  it('Idris’s Epic manuscript adds a third Final Chapter burst', () => {
    const { sim, owner, rival } = fight('author');
    owner.kit.authorGenre = 2;
    special(sim, owner);
    const events = stepFor(sim, 2);
    expect(hits(events, owner, rival).length).toBe(3);
    expect(owner.kit.authorGenre).toBe(0);
  });

  it('Mira’s rain then lightning chains the bolt to a wet rival', () => {
    const { sim, owner, rival } = fight('meteorologist');
    owner.kit.srForecast = 2;
    active(sim, owner);
    sim.step();
    expect(sim.has(rival, 'wet')).toBe(true);
    const hp = rival.hp;
    active(sim, owner);
    rival.y += 145;
    stepFor(sim, .7);
    expect(rival.hp).toBeLessThan(hp);
  });

  it('Aveline plants the royal banner and is Fortified when she dismounts', () => {
    const { sim, owner } = fight('royal-guard');
    active(sim, owner);
    const events = stepFor(sim, 6.3);
    expect(spawned(events, 'sr-banner')).toBe(true);
    expect(sim.has(owner, 'fortify')).toBe(true);
  });

  it('Ari’s hits on the Moon leave the rival floating', () => {
    const { sim, owner, rival } = fight('astronaut');
    owner.kit.srOrbit = rival.kit.srOrbit = 99;
    kitOf(owner).onLanded!(sim, owner, rival, false);
    expect(rival.state).toBe('stagger');
  });
});

describe('SR cancel states', () => {
  it('Vesper’s well condenses into a new star when its target is lost', () => {
    const { sim, owner, rival } = fight('observatory-keeper');
    special(sim, owner);
    stepFor(sim, .6);
    sim.applyStatus(rival, { kind: 'invuln', duration: 3 }, rival.idx);
    Object.assign(rival, { x: 600, y: 600 });
    const events = stepFor(sim, .5);
    expect(noted(events, 'NEW STAR')).toBe(true);
    expect(sim.hazards.some(h => h.kind === 'stellar-core' && !h.dead)).toBe(true);
  });

  it('Hana corks the vials when the Compound Reaction target is lost', () => {
    const { sim, owner, rival } = fight('pharmacist');
    owner.kit.pharmacistAntidote = 0;
    special(sim, owner);
    stepFor(sim, .55);
    sim.applyStatus(rival, { kind: 'invuln', duration: 3 }, rival.idx);
    Object.assign(rival, { x: 600, y: 600 });
    const events = stepFor(sim, .6);
    expect(noted(events, 'CORKED')).toBe(true);
    expect(owner.kit.pharmacistAntidote).toBeGreaterThanOrEqual(2);
  });
});

describe('SSR combo payoffs', () => {
  function ssr(id: string) {
    const hero = byId(id)!;
    const foe = { ...byId('chef')!, evasion: 0, blockChance: 0 };
    const sim = new Sim([[hero], [foe]], 427, { manual: [0, 1], arenaSize: 700 });
    const [a, b] = sim.fighters;
    Object.assign(a, { x: 250, y: 350, face: 0, targetIdx: b.idx, special: 'ready', rage: 100, activeCd: 0 });
    Object.assign(b, { x: 365, y: 350, face: Math.PI });
    return { sim, a, b };
  }
  const run = (sim: Sim, ticks: number) => Array.from({ length: ticks }, () => sim.step()).flat();

  it('Maris’s Depth Charge slams a buoyed rival twice', () => {
    const { sim, a, b } = ssr('deep-sea-diver');
    b.kit.ssrAbyssUntil = 99;
    sim.setManualInput(0, { x: 0, y: 0, buttons: ACTIVE });
    const events = run(sim, 90);
    expect(noted(events, 'DEPTH CHARGE')).toBe(true);
    expect(hits(events, a, b).length).toBe(2);
  });

  it('Calder’s Stampede: the announced animal called on schedule attacks twice', () => {
    const { sim, a, b } = ssr('zookeeper');
    a.kit.ssrFeeding = 1; // the gorilla is due and the rival is close
    sim.castActive(a);
    const events = run(sim, 120);
    expect(noted(events, 'STAMPEDE!')).toBe(true);
    expect(hits(events, a, b).length).toBe(2);
  });

  it('Ewan’s Butcher’s Block cuts three times', () => {
    const count = (block: boolean) => {
      const { sim, a, b } = ssr('butcher');
      a.kit.ssrBlock = block ? 1 : 0;
      sim.castSpecial(a);
      return hits(run(sim, 200), a, b).length;
    };
    expect(count(true)).toBe(count(false) + 2);
  });

  it('Elspeth’s Royal Jelly adds a third swarm when the Honey store is full', () => {
    const { sim, a } = ssr('beekeeper');
    a.kit.ssrHoney = 3;
    sim.castSpecial(a);
    const jelly = new Set<number>();
    for (let t = 0; t < 200; t++) {
      sim.step();
      for (const h of sim.hazards) if (h.kind === 'ssr-actor' && h.data.jelly) jelly.add(h.id);
    }
    expect(a.kit.ssrHoney).toBe(0);
    expect(jelly.size).toBe(3);
  });

  it('Lenore’s Puppet Strings make a rival who stepped twice swing at its own ally', () => {
    const { a, b } = ssr('mentalist');
    const sim = new Sim([[a.def], [{ ...b.def, accuracy: 1, evasion: 0 }, b.def]], 27, { manual: [0, 1], arenaSize: 700 });
    const [caster, victim, ally] = sim.fighters;
    Object.assign(caster, { x: 250, y: 350, targetIdx: victim.idx, activeCd: 0 });
    Object.assign(victim, { x: 365, y: 350 });
    Object.assign(ally, { x: 450, y: 350 });
    Object.assign(caster.kit, { ssrMarked: victim.idx, ssrMarkedUntil: 99, ssrStrings: 1, ssrStringsOn: victim.idx });
    sim.castActive(caster);
    const events = run(sim, 60);
    expect(noted(events, 'PUPPET STRINGS')).toBe(true);
    expect(victim.stats.swings).toBeGreaterThan(0);
    expect(caster.kit.ssrStrings).toBe(0);
  });
});
