import { COMBAT_TICKS_PER_SECOND } from '../src/sim/constants';
import type { BattleSide } from '../src/sim/types';
import { AttackHold } from '../src/ui/attackHold';
import { ATTACK, CHARGE, manualPlaybackDelay } from '../src/sim/manual';
import { expect, it } from 'vitest';
import { ROSTER } from '../src/data/roster';
import { Sim } from '../src/sim/sim';
import type { PvpMode } from '../src/net/pvpModes';
import { Room } from '../src/net/roomState';
import { roomCheckpoint, roomSimulation, stepRoom } from '../src/net/roomSim';

function duel(mode: PvpMode = 'manual1') {
  const room = new Room(mode, 0);
  room.sit(1000, 0, 'blue');
  room.sit(1000, 0, 'red');
  room.act(0, { t: 'lock', match: 1, ids: ['chef'] }, 0);
  room.act(1, { t: 'lock', match: 1, ids: ['builder'] }, 0);
  expect(room.act(0, { t: 'arena', match: 1, choice: 'market' }, 0)).toBe(true);
  room.elapse(room.at);
  return room;
}

it('accepts only valid manual inputs and limits input frequency per seat', () => {
  const room = duel();
  const input = { t: 'input', match: 1, x: 1, y: 0, buttons: 1 } as const;
  expect(room.act(0, input, room.at - 1)).toBe(false);
  expect(room.act(0, { ...input, x: 99 }, room.at)).toBe(false);
  expect(room.act(0, input, room.at)).toBe(true);
  expect(room.act(0, input, room.at + 1)).toBe(true);
  expect(room.act(0, input, room.at + 2)).toBe(true);
  expect(room.act(0, input, room.at + 3)).toBe(false);
  expect(room.act(1, input, room.at + 1)).toBe(true);
});

it('replays the same inputs on both sides and returns to neutral after expiry', () => {
  const room = duel();
  const idle = roomSimulation(room);
  const live = roomSimulation(room);
  const replay = roomSimulation(room);
  room.act(0, { t: 'input', match: 1, x: 1, y: 0, buttons: 0 }, room.at);
  stepRoom(idle, [], 180);
  stepRoom(live, [], 15, undefined, room.inputs);
  stepRoom(live, [], 180, undefined, room.inputs);
  stepRoom(replay, [], 180, undefined, room.inputs);
  expect(roomCheckpoint(live)).toBe(roomCheckpoint(replay));
  expect(live.fighters[0].x).toBeGreaterThan(idle.fighters[0].x + 20);
  expect(live.fighters[0].vx).toBeCloseTo(0);
  expect(live.fighters[1].stats.swings).toBe(0);
});

it('uses button presses for attacks, rejects skill spam, and still enforces attack recovery', () => {
  const room = duel();
  const sim = roomSimulation(room);
  const [fighter, rival] = sim.fighters;
  rival.x = fighter.x + 80;
  fighter.activeCd = 2;
  fighter.attackCd = 0;
  sim.setManualInput(0, { x: 0, y: 0, buttons: 7 });
  for (let i = 0; i < 7; i++) {
    sim.step();
    sim.setManualInput(0, { x: 0, y: 0, buttons: 1 });
  }
  while (sim.tick < 120) sim.step();
  expect(fighter.stats.swings).toBe(1);
  expect(fighter.stats.actives).toBe(0);
  expect(fighter.stats.specials).toBe(0);
});

it('rejects an early result report instead of trusting matching client claims', () => {
  const room = duel();
  const claim = { t: 'report', match: 1, tick: 1, hash: 'fabricated', winner: 0 } as const;
  expect(room.act(0, claim, room.at + 100)).toBe(false);
  expect(room.act(1, claim, room.at + 100)).toBe(false);
  expect(room.phase).toBe('fight');
});

it('confirms the replayed result and clears input history on a unanimous rematch', () => {
  const room = duel();
  room.act(0, { t: 'input', match: 1, x: 1, y: 0, buttons: 1 }, room.at);
  const sim = roomSimulation(room);
  stepRoom(sim, [], room.boundary, undefined, room.inputs);
  expect(sim.over).toBe(true);
  const now = room.at + Math.ceil(sim.tick * 1000 / COMBAT_TICKS_PER_SECOND);
  expect(room.act(0, { t: 'report', match: 1, tick: sim.tick, hash: 'client', winner: 0 }, now)).toBe(true);
  expect(room.result).toEqual({ tick: sim.tick, hash: roomCheckpoint(sim), winner: sim.winner });
  room.act(0, { t: 'rematch', match: 1 }, now);
  room.act(1, { t: 'rematch', match: 1 }, now);
  expect(room.match).toBe(2);
  expect(room.phase).toBe('picks');
  expect(room.inputs).toEqual([]);
});

it('fires one normal attack on a tap and one charge after a 600 ms hold', () => {
  const hold = new AttackHold();
  hold.start(100);
  expect(hold.update(699)).toBe(0);
  expect(hold.release(699)).toBe(ATTACK);
  hold.start(1000);
  expect(hold.update(1599)).toBe(0);
  expect(hold.update(1600)).toBe(CHARGE);
  expect(hold.update(1800)).toBe(0);
  expect(hold.release(1801)).toBe(0);
  hold.start(2000);
  expect(hold.release(2650)).toBe(CHARGE);
  hold.start(3000);
  hold.cancel();
  expect(hold.release(3650)).toBe(0);
});

it('relays a charge command and starts the existing charge attack once', () => {
  const room = duel();
  const sim = roomSimulation(room);
  const f = sim.fighters[0];
  f.attackCd = 0;
  expect(room.act(0, { t: 'input', match: 1, x: 0, y: 0, buttons: CHARGE }, room.at)).toBe(true);
  stepRoom(sim, [], 9, undefined, room.inputs);
  expect(f.state).toBe('charge');
  expect(f.stats.charges).toBe(1);
  expect(f.stats.swings).toBe(0);
});

it('drafts before and during a manual Gacha duel and resumes with synchronized movement', () => {
  const room = duel('manualGacha');
  expect(room.phase).toBe('draft');
  expect(room.act(0, { t: 'input', match: 1, x: 1, y: 0, buttons: 0 }, room.at - 1)).toBe(false);
  room.elapse(room.alarmAt);
  expect(room.phase).toBe('draft');
  expect(room.pick).toBe(1);
  expect(room.log).toHaveLength(2);
  room.elapse(room.alarmAt);
  expect(room.phase).toBe('fight');
  expect(room.log).toHaveLength(4);
  expect(room.act(0, { t: 'input', match: 1, x: 1, y: 0, buttons: 0 }, room.at)).toBe(true);
  const a = roomSimulation(room);
  const b = roomSimulation(room);
  stepRoom(a, room.log, room.tick, undefined, room.inputs);
  // past the start-of-combat lockout, so the charge can begin
  expect(room.act(1, { t: 'input', match: 1, x: -1, y: 0, buttons: CHARGE }, room.at + 4_000)).toBe(true);
  const pressed = room.inputs.at(-1)!.tick;
  stepRoom(a, room.log, pressed + 60, undefined, room.inputs);
  stepRoom(b, room.log, pressed + 60, undefined, room.inputs);
  expect(a.fighters[1].cards).toHaveLength(2);
  expect(a.fighters[1].stats.charges).toBe(1);
  expect(roomCheckpoint(a)).toBe(roomCheckpoint(b));
  room.elapse(room.alarmAt);
  // the next draft pauses the fight: no live window, and steering waits for the pick
  expect(room.phase).toBe('draft');
  expect(room.pick).toBe(2);
  expect(room.live).toBeNull();
  expect(room.act(0, { t: 'input', match: 1, x: 0, y: 1, buttons: 0 }, room.at - 1)).toBe(false);
});

it('raises online Manual Duel steering speed by eight percent', () => {
  const a = roomSimulation(duel());
  const b = new Sim([[ROSTER[0]], [ROSTER[7]]], a.seed, { manual: [0, 1] });
  for (const sim of [a, b]) {
    sim.setManualInput(0, { x: 1, y: 0, buttons: 0 });
    for (let i = 0; i < 20; i++) sim.step();
  }
  expect(a.fighters[0].vx / b.fighters[0].vx).toBeCloseTo(1.08);
});

it('holds a wound-up manual charge until the target enters the actual hit range', () => {
  const sim = roomSimulation(duel());
  const [attacker, target] = sim.fighters;
  const reach = attacker.def.range + target.def.radius;
  target.x = attacker.x + reach + 4;
  target.y = attacker.y;
  sim.setState(attacker, 'charge', 0.5);
  attacker.stateT = 0.5;
  expect(sim.step().some((event) => event.type === 'chargeRelease')).toBe(false);
  target.x = attacker.x + reach - 4;
  expect(sim.step()).toContainEqual({ type: 'chargeRelease', a: 0 });
  expect(attacker.stats.swings).toBe(1);
});

it('uses a shorter playback buffer on fast connections and keeps headroom for slower ones', () => {
  expect(manualPlaybackDelay(10)).toBe(65);
  expect(manualPlaybackDelay(180)).toBe(135);
  expect(manualPlaybackDelay(800)).toBe(200);
});

function manualRoyale(mode: PvpMode, sides: readonly BattleSide[]) {
  const room = new Room(mode, 0);
  const present = Array.from({ length: 5 }, (_, i) => sides.includes(i as BattleSide));
  for (let i = 0; i < 5; i++) room.sit(1000, 0, String(i));
  for (const side of [1, 2, 3, 4] as const) {
    if (!sides.includes(side)) room.act(side, { t: 'leave', match: 1 }, 0);
  }
  for (const side of sides) room.act(side, { t: 'lock', match: 1, ids: ['chef'] }, 0);
  expect(room.act(0, { t: 'start', match: 1 }, 0, present)).toBe(true);
  expect(room.act(0, { t: 'arena', match: 1, choice: 'market' }, 0)).toBe(true);
  room.elapse(room.at);
  return room;
}

it('uses all five manual seats and confirms a winner before a Royale rematch', () => {
  const room = manualRoyale('manualRoyale', [0, 1, 2, 3, 4]);
  for (const team of [0, 1, 2, 3, 4] as const) {
    expect(room.act(team, { t: 'input', match: 1, x: 1, y: 0, buttons: ATTACK }, room.at + 800)).toBe(true);
  }
  const sim = roomSimulation(room);
  expect(sim.opts.manual).toEqual([0, 1, 2, 3, 4]);
  const starts = sim.fighters.map((fighter) => fighter.x);
  stepRoom(sim, [], 55, undefined, room.inputs);
  expect(sim.fighters.map((fighter, i) => fighter.x > starts[i])).toEqual([true, true, true, true, true]);
  stepRoom(sim, [], room.boundary, undefined, room.inputs);
  expect(sim.over).toBe(true);
  expect(room.act(4, { t: 'report', match: 1, tick: sim.tick, hash: roomCheckpoint(sim), winner: sim.winner ?? -1 }, room.alarmAt - 1)).toBe(true);
  for (const team of [0, 1, 2, 3, 4] as const) expect(room.act(team, { t: 'rematch', match: 1 }, room.at)).toBe(true);
  expect(room.inputs).toEqual([]);
  expect(room.phase).toBe('waiting');
  expect(room.match).toBe(2);
});

it('keeps sparse seat numbers and synchronized input across Manual Royale Gacha drafts', () => {
  const room = manualRoyale('manualRoyaleGacha', [0, 2, 4]);
  expect(room.phase).toBe('draft');
  expect(room.view(4).eligible).toEqual([0, 2, 4]);
  room.elapse(room.alarmAt);
  expect(room.phase).toBe('draft');
  expect(room.view(4).eligible).toEqual([0, 2, 4]);
  room.elapse(room.alarmAt);
  expect(room.phase).toBe('fight');
  expect(room.act(4, { t: 'input', match: 1, x: -1, y: 0, buttons: CHARGE }, room.at + 4_000)).toBe(true);
  const pressed = room.inputs.at(-1)!.tick;
  const left = roomSimulation(room.view(0));
  const right = roomSimulation(room.view(4));
  for (const sim of [left, right]) stepRoom(sim, room.log, pressed + 60, undefined, room.inputs);
  expect(left.fighters.map((fighter) => fighter.team)).toEqual([0, 2, 4]);
  expect(left.fighters.find((fighter) => fighter.team === 4)?.stats.charges).toBe(1);
  expect(left.fighters.every((fighter) => fighter.cards.length === 2)).toBe(true);
  expect(roomCheckpoint(left)).toBe(roomCheckpoint(right));
});

it('gives Manual PvP a larger playable boundary while regular modes use the standard arena', () => {
  const manual = roomSimulation(duel());
  const classic = roomSimulation(duel('classic1'));
  expect(manual.arenaSize).toBeGreaterThan(classic.arenaSize);
  const fighter = manual.fighters[0];
  fighter.x = classic.arenaSize + 5;
  fighter.y = 100;
  manual.step();
  expect(fighter.x).toBeGreaterThan(classic.arenaSize);
  fighter.x = manual.arenaSize + 5;
  manual.step();
  expect(fighter.x).toBe(manual.arenaSize - fighter.def.radius);
});
