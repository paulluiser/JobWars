import { expect, test } from 'vitest';
import { Room } from '../src/net/roomState';
import { targetTick } from '../src/net/roomSim';

test('online fights advance 48 simulation ticks per real second', () => {
  const segment = { tick: 900, at: 5_000, boundary: 1_800 };
  expect(targetTick(segment, 6_000)).toBe(948);
  expect(targetTick(segment, 23_749)).toBe(1_799);
  expect(targetTick(segment, 23_750)).toBe(1_800);
});

test('the room alarm waits for the slowed combat segment to finish', () => {
  const room = new Room('gacha1', 0);
  room.phase = 'fight';
  room.at = 2_000;
  room.pick = 8; // after the last draft the alarm waits for the end of combat
  const fightMs = Math.ceil(room.boundary * 1000 / 48);
  expect(room.alarmAt).toBe(room.at + fightMs + 1_000);
  room.pick = 4; // before a golden draft the alarm keeps the same one-second reporting grace
  expect(room.alarmAt).toBe(room.at + Math.ceil(room.boundary * 1000 / 48) + 1_000);
});

test('online rendering blends within a tick and snaps when the clock is held or catching up', async () => {
  const { roomFrameAlpha } = await import('../src/net/roomSim');
  const segment = { tick: 5, at: 1000, boundary: 12 };
  expect(roomFrameAlpha(segment, 1031.25, 6)).toBeCloseTo(.5);
  expect(roomFrameAlpha(segment, 1031.25, 5)).toBe(1);
  expect(roomFrameAlpha(segment, 900, 5)).toBe(1);
  expect(roomFrameAlpha(segment, 1500, 12)).toBe(1);
});
