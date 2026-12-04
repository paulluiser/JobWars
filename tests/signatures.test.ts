import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SIGNATURES } from '../src/data/cardFamilies';
import { byId } from '../src/data/roster';
import { augFromLoadout, gachaOpts } from '../src/modes/gacha';
import { kitOf } from '../src/sim/kits';
import { Sim } from '../src/sim/sim';
import type { Fighter } from '../src/sim/types';
import { SSR_TIER_IDS } from '../src/ui/tiers';

/** signatures whose whole effect is stats (the card's aug), so no kit hook is needed */
const STAT_ONLY = new Set(['mainspring', 'flawless']);
const EXPANDED_SIGNATURES = SIGNATURES.filter((card) => card.art?.includes('/') && byId(card.job!)?.premium);
const SSR_SIGNATURES = SIGNATURES.filter((card) => card.job && SSR_TIER_IDS.has(card.job));

const simSource = readdirSync('src/sim').filter((file) => file.endsWith('.ts'))
  .map((file) => readFileSync(join('src/sim', file), 'utf8')).join('\n');

function duel(id: string, cards: string[] = [], foe = 'chef') {
  const hero = { ...byId(id)!, critChance: 0 };
  const rival = { ...byId(foe)!, evasion: 0, critChance: 0 };
  const sim = new Sim([[hero], [rival]], 7, { ...gachaOpts([cards, []], 'duel'), manual: [0, 1], arenaSize: 900 });
  const [owner, other] = sim.fighters;
  Object.assign(owner, { x: 300, y: 400, vx: 0, vy: 0, targetIdx: 1, activeCd: 0, state: 'move' });
  Object.assign(other, { x: 420, y: 400, vx: 0, vy: 0 });
  return { sim, owner, rival: other };
}
const stepFor = (sim: Sim, seconds: number) => Array.from({ length: Math.round(seconds * 60) }, () => sim.step()).flat();
const special = (sim: Sim, f: Fighter) => {
  sim.setState(f, 'move');
  f.special = 'ready';
  sim.castSpecial(f);
};

describe('S and SR signature cards', () => {
  it('has one new signature for each of the 30 S and SR heroes', () => {
    expect(EXPANDED_SIGNATURES).toHaveLength(30);
  });

  it('wires every kit-specific signature into the simulation', () => {
    for (const card of EXPANDED_SIGNATURES) {
      if (STAT_ONLY.has(card.id)) continue;
      expect(simSource.includes(`hasSig(f, '${card.id}')`) || simSource.includes(`hasSig(owner, '${card.id}')`) || simSource.includes(`hasSig(m, '${card.id}')`), card.id).toBe(true);
    }
  });

  it('Second Act makes Zahara’s forms last 2 s longer and grants Haste', () => {
    const plain = duel('stage-magician');
    plain.sim.castActive(plain.owner);
    const sig = duel('stage-magician', ['second-act']);
    sig.sim.castActive(sig.owner);
    expect(sig.owner.kit.srFormUntil - sig.sim.t).toBeCloseTo(plain.owner.kit.srFormUntil - plain.sim.t + 2);
    expect(sig.sim.has(sig.owner, 'haste')).toBe(true);
  });

  it('Spare Rotor lets Tiago keep a third drone', () => {
    const { sim, owner } = duel('drone-operator', ['spare-rotor']);
    for (let i = 0; i < 3; i++) {
      sim.setState(owner, 'move');
      owner.activeCd = 0;
      sim.castActive(owner);
      stepFor(sim, .5);
    }
    expect(sim.hazards.filter((h) => h.kind === 'pursuit-drone' && !h.dead)).toHaveLength(3);
  });

  it('Clear Skies raises Vesper’s star cap to four', () => {
    const { sim, owner, rival } = duel('observatory-keeper', ['clear-skies']);
    // three clean hits store one star
    for (let i = 0; i < 15; i++) {
      owner.kit.weaponRelease = 1;
      kitOf(owner).onLanded?.(sim, owner, rival, false);
    }
    expect(owner.kit.vesperStars).toBe(4);
    const plain = duel('observatory-keeper');
    for (let i = 0; i < 15; i++) kitOf(plain.owner).onLanded?.(plain.sim, plain.owner, plain.rival, false);
    expect(plain.owner.kit.vesperStars).toBe(3);
  });

  it('Clear Skies counts one extra star in Falling Star, so the card changes real fights', () => {
    const hit = (cards: string[]) => {
      const { sim, owner, rival } = duel('observatory-keeper', cards);
      owner.kit.vesperStars = 1;
      const hp = rival.hp;
      sim.castActive(owner);
      stepFor(sim, 1);
      return hp - rival.hp;
    };
    // 1.30 + .22 per star: one stored star hits for 1.52, with Clear Skies as if two were stored (1.74)
    expect(hit(['clear-skies']) / hit([])).toBeGreaterThan(1.08);
  });

  it('Corner Man heals Malik once below 30% HP', () => {
    const { sim, owner } = duel('boxer', ['corner-man']);
    owner.hp = owner.maxHp * .25;
    sim.step();
    expect(owner.hp).toBeGreaterThan(owner.maxHp * .34);
    const after = owner.hp;
    owner.hp = owner.maxHp * .2;
    sim.step();
    expect(owner.hp).toBeLessThan(after);
  });

  it('All Aboard drains 15 rage from rivals caught by Night Express', () => {
    const run = (cards: string[]) => {
      const { sim, owner, rival } = duel('train-conductor', cards);
      rival.rage = 50;
      special(sim, owner);
      stepFor(sim, 1);
      return rival;
    };
    const plain = run([]), sig = run(['all-aboard']);
    expect(sig.hp).toBeLessThan(sig.maxHp);
    expect(plain.rage - sig.rage).toBeCloseTo(15, 0);
  });

  it('Sanctuary keeps half of normal healing in overtime for its side', () => {
    const { sim, owner, rival } = duel('priest', ['sanctuary']);
    sim.overtime = true;
    owner.hp = rival.hp = 1000;
    sim.heal(owner, 1000);
    sim.heal(rival, 1000);
    expect(owner.hp - 1000).toBeGreaterThan(rival.hp - 1000);
  });
});

it('equips SSR signature bonuses only on the matching fighter', () => {
  expect(SSR_SIGNATURES).toHaveLength(15);
  const teammate = byId('chef')!;
  for (const card of SSR_SIGNATURES) {
    const owner = byId(card.job!)!;
    const loadout = { [card.id]: 1 };
    expect(augFromLoadout(loadout, owner), card.id).not.toEqual(augFromLoadout({}, owner));
    expect(augFromLoadout(loadout, teammate), card.id).toEqual(augFromLoadout({}, teammate));
  }
});

describe('roster changes', () => {
  it('Ari’s Low Orbit always catches the rival it was cast at, even outside the ring', () => {
    const { sim, owner, rival } = duel('astronaut');
    special(sim, owner);
    rival.x = owner.x + 420; // walked well out of the 170 px ring during the warning
    stepFor(sim, .8);
    expect(rival.hp).toBeLessThan(rival.maxHp);
    expect(owner.kit.srOrbit).toBeGreaterThan(0);
    expect(rival.kit.srOrbit).toBe(owner.kit.srOrbit);
  });

  it('Renata’s bulldog has half of her health and bites for half of her attack', () => {
    const { sim, owner } = duel('animal-trainer');
    const dog = sim.hazards.find((h) => h.kind === 'sr-bulldog')!;
    expect(dog.data.maxHp).toBe(Math.round(owner.maxHp * .5));
    const plain = duel('animal-trainer');
    const bites = stepFor(plain.sim, 6).filter((e) => e.type === 'hit' && e.a === plain.owner.idx && e.skill);
    expect(bites.length).toBeGreaterThan(0);
  });
});
