import { describe, expect, test } from 'vitest';
import { byId } from '../src/data/roster';
import { Sim } from '../src/sim/sim';
import { applyBonus, syncDevices } from '../src/sim/tools';
import type { Fighter, SimEvent } from '../src/sim/types';
import { gachaOpts } from '../src/modes/gacha';

function fight(gachaFormat: 'duel' | 'tag' = 'duel') {
  const chef = { ...byId('chef')!, critChance: 0, evasion: 0, blockChance: 0 };
  const sim = new Sim([[chef], [chef]], 42, { manual: [0, 1], gachaFormat });
  const [a, b] = sim.fighters;
  Object.assign(a, { x: 150, y: 200, vx: 0, vy: 0 });
  Object.assign(b, { x: 290, y: 200, vx: 0, vy: 0 });
  return { sim, a, b };
}

function step(sim: Sim, ticks: number) {
  const events = [];
  for (let n = 0; n < ticks; n++) events.push(...sim.step());
  return events;
}

test('device output uses tag scaling and devices pause with the fight', () => {
  const damage = (format: 'duel' | 'tag') => {
    const { sim, a, b } = fight(format);
    syncDevices(sim, a, { 'pursuit-drone': 1 });
    sim.paused = true;
    step(sim, 300);
    expect(b.hp).toBe(b.maxHp);
    sim.paused = false;
    step(sim, 280);
    expect(a.stats.deviceDamage).toBeGreaterThan(0);
    return a.stats.deviceDamage;
  };
  expect(damage('tag')).toBeCloseTo(damage('duel') * .6, 0);
});

test('Spare Parts readies both evolved badges and consumes one per projectile', () => {
  const { sim, a, b } = fight();
  syncDevices(sim, b, { 'security-detail': 1 });
  applyBonus(sim, b, 'spare-parts');
  for (let n = 0; n < 3; n++) {
    const hp = b.hp;
    sim.skillHit(a, b, 1, { dodgeable: true, knock: 0 });
    if (n < 2) expect(hp - b.hp).toBeLessThan(48);
    else expect(hp - b.hp).toBeGreaterThan(50);
  }
  expect(sim.has(b, 'fortify')).toBe(true);
});

test('a rival can deny an aid kit before the owner collects it', () => {
  const { sim, a, b } = fight();
  syncDevices(sim, a, { 'first-aid-station': 1 });
  applyBonus(sim, a, 'spare-parts');
  const kit = sim.hazards.find(hazard => hazard.kind === 'med-kit')!;
  a.hp -= 200;
  const hp = a.hp;
  Object.assign(b, { x: kit.x, y: kit.y });
  step(sim, 1);
  expect(a.hp).toBe(hp);
  expect(sim.hazards.some(hazard => hazard.id === kit.id)).toBe(false);
});

test('Fresh Start removes debuffs and blocks crowd control during its window', () => {
  const { sim, a, b } = fight();
  sim.applyStatus(a, { kind: 'poison', duration: 5 }, b.idx);
  applyBonus(sim, a, 'fresh-start');
  sim.applyStatus(a, { kind: 'root', duration: 5 }, b.idx);
  expect(sim.has(a, 'poison')).toBe(false);
  expect(sim.has(a, 'root')).toBe(false);
  step(sim, 121);
  sim.applyStatus(a, { kind: 'root', duration: 5 }, b.idx);
  expect(sim.has(a, 'root')).toBe(true);
});

test('Wall Clock freezes the nearest rival, then strikes as time resumes', () => {
  const { sim, a, b } = fight();
  syncDevices(sim, a, { 'wall-clock': 3 });
  applyBonus(sim, a, 'spare-parts');
  expect(b.state).toBe('stun');
  const hp = b.hp;
  step(sim, 70);
  expect(b.hp).toBeLessThan(hp);
});

test('Wet Floor Sign knocks down the rival who steps on it, once', () => {
  const { sim, a, b } = fight();
  syncDevices(sim, a, { 'wet-floor-sign': 1 });
  applyBonus(sim, a, 'spare-parts');
  const sign = sim.hazards.find(h => h.kind === 'wet-sign')!;
  Object.assign(b, { x: sign.x, y: sign.y, vx: 0, vy: 0 });
  step(sim, 1);
  expect(b.state).toBe('stun');
  expect(sim.has(b, 'wet')).toBe(true);
  expect(sim.hazards.find(h => h.id === sign.id)?.dead ?? true).toBe(true);
});

test('Caution Tape roots and hurts a rival once per fence', () => {
  const { sim, a, b } = fight();
  syncDevices(sim, a, { 'caution-tape': 1 });
  applyBonus(sim, a, 'spare-parts');
  step(sim, 1);
  expect(sim.has(b, 'root')).toBe(true);
  const hp = b.hp;
  step(sim, 30);
  expect(b.hp).toBe(hp);
});

test('Hard Hat cuts the first hit in each window by 70%', () => {
  const plain = fight();
  const hat = fight();
  hat.b.aug = { ...hat.b.aug, clangEvery: 3 };
  plain.sim.trueDamage(plain.a, plain.b, 100);
  hat.sim.trueDamage(hat.a, hat.b, 100);
  expect(plain.b.maxHp - plain.b.hp).toBe(100);
  expect(hat.b.maxHp - hat.b.hp).toBe(30);
  hat.sim.trueDamage(hat.a, hat.b, 100);
  expect(hat.b.maxHp - hat.b.hp).toBe(130);
});

test('Rubber Mats shrugs off one stun per window', () => {
  const { sim, a, b } = fight();
  b.aug = { ...b.aug, breakFree: 8 };
  sim.applyStun(b, 1, a.idx);
  expect(b.state).not.toBe('stun');
  sim.applyStun(b, 1, a.idx);
  expect(b.state).toBe('stun');
});

describe('Nail Turret', () => {
  const deploy = (sim: Sim, owner: Fighter, loadout: Record<string, number>) => {
    syncDevices(sim, owner, loadout);
    applyBonus(sim, owner, 'spare-parts');
    return sim.hazards.find(h => h.kind === 'turret' && h.owner === owner.idx)!;
  };
  const shotsOf = (events: SimEvent[], owner: number) =>
    events.filter((e): e is Extract<SimEvent, { type: 'fx' }> => e.type === 'fx' && e.fx === 'shot' && e.a === owner);

  test('fires from where it stands, not from its owner, and knocks back away from itself', () => {
    const { sim, a, b } = fight();
    Object.assign(b, { x: 500, y: 400 });
    const turret = deploy(sim, a, { 'nail-turret': 1 });
    Object.assign(a, { x: 900, y: 900, vx: 0, vy: 0 }); // the owner walks off
    const events = step(sim, 60);
    const shots = shotsOf(events, a.idx);
    expect(shots.length).toBeGreaterThan(0);
    for (const s of shots) expect([s.x, s.y]).toEqual([turret.x, turret.y]);
    const hits = events.filter((e): e is Extract<SimEvent, { type: 'hit' }> => e.type === 'hit' && e.source === 'device');
    expect(hits.length).toBeGreaterThan(0);
    // turret (150, 200) → rival (500, 400): the push points down-right, not back toward the owner at (900, 900)
    for (const h of hits) expect(h.dx > 0 && h.dy > 0).toBe(true);
    expect(a.stats.deviceDamage).toBeGreaterThan(0);
    expect(hits.every(h => h.a === a.idx)).toBe(true);
  });

  test('volley cadence, nails per volley and lifetime per level', () => {
    for (const [loadout, volleys, nails, life] of [
      [{ 'nail-turret': 1 }, 3, 2, 5], [{ 'nail-turret': 2 }, 3, 3, 5], [{ 'nail-turret': 3 }, 4, 3, 5], [{ 'rivet-battery': 1 }, 4, 3, 6],
    ] as const) {
      const { sim, a } = fight();
      const turret = deploy(sim, a, loadout);
      const fired: number[] = [];
      let expiredAt = -1;
      for (let n = 0; n < 60 * 8; n++) for (const e of sim.step()) {
        if (e.type === 'fx' && e.fx === 'shot' && e.a === a.idx) fired.push(sim.t);
        if (e.type === 'hazard' && e.action === 'expire' && e.id === turret.id) expiredAt = sim.t;
      }
      expect(fired).toHaveLength(volleys * nails);
      const starts = fired.filter((_t, i) => i % nails === 0);
      for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeCloseTo(1.5, 1);
      expect(expiredAt).toBeCloseTo(life, 1);
    }
  });

  test('targets the rival nearest the turret, and two turrets fire independently (Royale)', () => {
    const hero = { ...byId('chef')!, critChance: 0, evasion: 0, blockChance: 0 };
    const sim = new Sim([[hero], [hero], [hero]], 7, { manual: [0, 1, 2], gachaFormat: 'royale', royale: true });
    const [a, b, c] = sim.fighters;
    Object.assign(a, { x: 200, y: 200, vx: 0, vy: 0 });
    Object.assign(b, { x: 700, y: 700, vx: 0, vy: 0 });
    Object.assign(c, { x: 260, y: 600, vx: 0, vy: 0 });
    deploy(sim, a, { 'nail-turret': 1 });
    deploy(sim, b, { 'nail-turret': 1 });
    Object.assign(a, { x: 650, y: 650 }); // a now stands near b, but its turret stays near c
    const events = step(sim, 20);
    expect(shotsOf(events, a.idx).every(s => s.b === c.idx)).toBe(true);
    expect(shotsOf(events, b.idx).length).toBeGreaterThan(0);
  });

  test('an eliminated owner takes the turret and its nails in flight with them', () => {
    const { sim, a, b } = fight();
    Object.assign(b, { x: 1000, y: 200 });
    const turret = deploy(sim, a, { 'nail-turret': 3 });
    step(sim, 2); // nails are in the air
    const hp = b.hp;
    sim.trueDamage(b, a, a.hp + 10_000);
    expect(sim.alive(a)).toBe(false);
    const events = step(sim, 300);
    expect(b.hp).toBe(hp);
    expect(shotsOf(events, a.idx)).toHaveLength(0);
    expect(sim.hazards.some(h => h.id === turret.id)).toBe(false);
  });
});

test('a fast fighter cruising into a wall only bounces; knockback still slams (Express Lane, Haste)', () => {
  const run = (speed: number) => {
    const courier = { ...byId('courier')!, critChance: 0 };
    const sim = new Sim([[courier], [{ ...byId('chef')! }]], 3, { ...gachaOpts([['express-lane'], []], 'duel'), manual: [1] });
    const [a, b] = sim.fighters;
    Object.assign(b, { x: 800, y: 800, vx: 0, vy: 0 });
    sim.applyStatus(a, { kind: 'haste', duration: 5 }, a.idx);
    Object.assign(a, { x: 60, y: 400, vx: -speed, vy: 0, state: 'move' });
    const events = step(sim, 10);
    return events.filter(e => e.type === 'wallSlam' && e.b === a.idx).length;
  };
  expect(run(byId('courier')!.speed * 1.2 * 1.3)).toBe(0); // its own hasted cruise speed
  expect(run(1600)).toBe(1); // a real knockback
});
