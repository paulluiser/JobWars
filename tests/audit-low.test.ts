import { describe, expect, it } from 'vitest';
import { byId } from '../src/data/roster';
import { Sim } from '../src/sim/sim';

function duel(id: string) {
  const hero = { ...byId(id)!, critChance: 0, accuracy: 1 };
  const rival = { ...byId('chef')!, evasion: 0, blockChance: 0, critChance: 0 };
  const sim = new Sim([[hero], [rival]], 7, { manual: [0, 1], arenaSize: 900 });
  const [f, b] = sim.fighters;
  Object.assign(f, { x: 300, y: 400, vx: 0, vy: 0, targetIdx: 1, activeCd: 0, attackCd: 99, state: 'move' });
  Object.assign(b, { x: 420, y: 400, vx: 0, vy: 0, attackCd: 99, activeCd: 99 });
  return { sim, f, b };
}

describe('owner knockout ends the owner\'s hazards', () => {
  it.each(['scientist', 'plumber', 'farmer', 'cartographer'])('%s: hazards are gone once the owner is KO\'d', (id) => {
    const { sim, f } = duel(id);
    sim.castActive(f);
    for (let i = 0; i < 90; i++) sim.step();
    f.hp = 1;
    (sim as unknown as { damage(x: unknown, d: number, s: number): number }).damage(f, 999, 1);
    expect(f.state).toBe('ko');
    sim.step();
    expect(sim.hazards.filter((h) => h.owner === f.idx && !h.dead)).toHaveLength(0);
  });
});

describe('owner knockout (direct)', () => {
  it('removes a spawned zone hazard and emits expire; leaves the rival\'s hazard alone', () => {
    const { sim, f, b } = duel('scientist');
    sim.spawnHazard({ kind: 'zone', owner: f.idx, x: 300, y: 400, vx: 0, vy: 0, r: 60, life: 30 });
    sim.spawnHazard({ kind: 'zone', owner: b.idx, x: 500, y: 400, vx: 0, vy: 0, r: 60, life: 30 });
    (sim as unknown as { damage(x: unknown, d: number, s: number): number }).damage(f, 99999, b.idx);
    expect(f.state).toBe('ko');
    expect(sim.hazards.filter((h) => h.owner === f.idx && !h.dead)).toHaveLength(0);
    sim.step();
    expect(sim.hazards.some((h) => h.owner === b.idx)).toBe(true);
  });
});

describe('chip skill hits do not spend Hard Hat / Objection', () => {
  it('a tick leaves Hard Hat and Objection ready; a real hero skill hit spends them whatever its %', () => {
    for (const id of ['builder', 'lawyer']) {
      const { sim, f, b } = duel('chef');
      void f;
      const hero = new Sim([[{ ...byId(id)!, critChance: 0 }], [{ ...byId('chef')!, critChance: 0, evasion: 0, blockChance: 0 }]], 3, { manual: [0, 1], arenaSize: 900 });
      void sim; void b;
      const [t, att] = hero.fighters;
      Object.assign(t, { x: 300, y: 400 }); Object.assign(att, { x: 380, y: 400 });
      hero.step(); hero.step();
      hero.skillHit(att, t, 0.1, { canCrit: false, tick: true });
      hero.skillHit(att, t, 0.05, { canCrit: false, tick: true });
      const ready = () => (id === 'builder' ? (t.kit.hatReadyAt ?? 0) <= hero.t : !!t.kit.objReady);
      expect(ready()).toBe(true);
      hero.skillHit(att, t, 0.1, { canCrit: false });
      expect(ready()).toBe(false);
    }
  });
});

function pair(id: string, foeIds: string[] = ['chef'], foeOver: Record<string, unknown> = {}) {
  const hero = { ...byId(id)!, critChance: 0, accuracy: 1, evasion: 0 };
  const foes = foeIds.map((fid) => ({ ...byId(fid)!, critChance: 0, evasion: 0, blockChance: 0, ...foeOver }));
  const sim = new Sim([[hero], foes], 5, { manual: [0, 1], arenaSize: 900 });
  const [f, ...rivals] = sim.fighters;
  Object.assign(f, { x: 300, y: 400, vx: 0, vy: 0, targetIdx: rivals[0].idx, attackCd: 99, activeCd: 99, state: 'move' });
  rivals.forEach((r, i) => Object.assign(r, { x: 380 + i * 30, y: 400 + i * 60, vx: 0, vy: 0, attackCd: 99, activeCd: 99 }));
  return { sim, f, rivals };
}
const stepN = (sim: Sim, n: number, each?: () => void) => { for (let i = 0; i < n; i++) { each?.(); sim.step(); } };

describe('telegraphed specials only apply their mark effect if the rival is still in the marked area', () => {
  // (the generic special pin still confirms a plain hit on the primary target; the kit's own effect is what is dodgeable)
  it.each([['teacher', 'root'], ['lawyer', 'stun'], ['accountant', 'explosion']])('%s', (id, mark) => {
    for (const leave of [false, true]) {
      const { sim, f, rivals: [b] } = pair(id);
      sim.setState(f, 'move'); f.special = 'ready'; f.rage = 100;
      sim.castSpecial(f);
      const marks: string[] = [];
      for (let i = 0; i < 150; i++) {
        if (sim.paused) sim.resume();
        if (leave) Object.assign(b, { x: 780, y: 100, vx: 0, vy: 0 }); else Object.assign(b, { x: 380, y: 400, vx: 0, vy: 0 });
        for (const e of sim.step()) {
          if (e.type === 'status' && e.b === b.idx) marks.push(e.kind);
          if (e.type === 'fx' && e.b === b.idx) marks.push(e.fx);
        }
        if (mark === 'stun' && b.state === 'stun') marks.push('stun');
      }
      expect(marks.includes(mark)).toBe(!leave);
    }
  });
});

describe('Power Chord (musician active) hits every rival in the shockwave', () => {
  it('both rivals in a 2v1 take damage', () => {
    const { sim, f, rivals } = pair('musician', ['chef', 'pilot']);
    sim.setState(f, 'move'); f.activeCd = 0;
    sim.castActive(f);
    stepN(sim, 60);
    for (const r of rivals) expect(r.hp).toBeLessThan(r.maxHp);
  });
});

describe('blocked swings do not spend swing resources', () => {
  it('waiter keeps its guaranteed crit when the swing is blocked, spends it when it lands', () => {
    for (const block of [1, 0]) {
      const { sim, f, rivals: [b] } = pair('waiter', ['chef'], { blockChance: block, parryShare: 0 });
      f.kit.crit = 1;
      Object.assign(b, { x: 330, y: 400 });
      (sim as unknown as { strike(a: unknown, h: boolean): void }).strike(f, false);
      expect(f.kit.crit).toBe(block ? 1 : 0);
    }
  });
  it('lighthouse-keeper keeps Watch on a block and marks only on a landed hit', () => {
    for (const block of [1, 0]) {
      const { sim, f, rivals: [b] } = pair('lighthouse-keeper', ['chef'], { blockChance: block, parryShare: 0 });
      f.kit.watch = 1;
      Object.assign(b, { x: 330, y: 400 });
      (sim as unknown as { strike(a: unknown, h: boolean): void }).strike(f, false);
      expect(f.kit.watch).toBe(block ? 1 : 0);
      expect(b.statuses.some((s) => s.kind === 'mark')).toBe(!block);
    }
  });
});

describe('B-tier swing passives only count swings that connect', () => {
  const swing = (sim: Sim, f: unknown) => (sim as unknown as { strike(a: unknown, h: boolean): void }).strike(f, false);
  it('courier Momentum, welder Heat, athlete Warm Up are kept by a blocked swing and spent/earned by a landed one', () => {
    for (const block of [1, 0]) {
      for (const [id, key, start, landed] of [['courier', 'momentum', 5, 0], ['welder', 'heat', 0, 10], ['athlete', 'warm', 0, 1]] as const) {
        const { sim, f, rivals: [b] } = pair(id, ['chef'], { blockChance: block, parryShare: 0 });
        f.kit[key] = start;
        Object.assign(b, { x: 330, y: 400 });
        swing(sim, f);
        expect(f.kit[key] ?? 0).toBe(block ? start : landed);
      }
    }
  });
});
