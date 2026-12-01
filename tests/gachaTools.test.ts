import { expect, test } from 'vitest';
import { byId } from '../src/data/roster';
import { Sim } from '../src/sim/sim';
import { applyBonus, syncDevices } from '../src/sim/tools';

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
