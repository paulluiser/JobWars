import type { ManualEvent } from '../sim/manual';
import { byId } from '../data/roster';
import { MATCH_ARENA_SIZE, MANUAL_ARENA_SIZE, type ArenaId } from '../data/arenas';
import { GACHA } from '../data/cards';
import { draftTick, gachaFormat, gachaOpts, type Pick } from '../modes/gacha';
import { REVAMP } from '../modes/gachaDraft';
import { DT, COMBAT_TICKS_PER_SECOND, TIME_LIMIT } from '../sim/constants';
import { Sim } from '../sim/sim';
import type { BattleSide, SimEvent } from '../sim/types';
import { PVP_MODES, type PvpMode } from './pvpModes';

function ticksAt(times: number[]): number[] {
  let elapsed = 0, tick = 0;
  return times.map((time) => {
    while (elapsed < time) {
      elapsed += DT;
      tick++;
    }
    return tick;
  });
}

export const LEGACY_SURGE_TICKS = ticksAt(
  Array.from({ length: Math.ceil(GACHA.timeLimit / GACHA.surgeEvery) - 1 }, (_, i) => (i + 1) * GACHA.surgeEvery),
);
const [classicEnd, gachaEnd] = ticksAt([TIME_LIMIT, GACHA.timeLimit]);
export const SURGE_TICKS = REVAMP.schedule.slice(2).map((_, index) => draftTick(index + 2));
export const roomBoundary = (mode: PvpMode, pick: number) => {
  if (!PVP_MODES[mode].gacha) return classicEnd;
  const next = REVAMP.liveDrafts ? REVAMP.goldenPicks.find(n => n > pick) : pick + 1 < REVAMP.schedule.length ? pick + 1 : undefined;
  return next === undefined ? gachaEnd : draftTick(next);
};

export function targetTick(segment: { tick: number; at: number; boundary: number }, now: number) {
  return Math.min(segment.boundary, segment.tick + Math.max(0, Math.floor((now - segment.at) * COMBAT_TICKS_PER_SECOND / 1000 + 1e-8)));
}

/** Interpolate the last completed step using the authoritative combat segment clock. */
export function roomFrameAlpha(segment: Parameters<typeof targetTick>[0], now: number, tick: number) {
  const elapsed = (now - segment.at) * COMBAT_TICKS_PER_SECOND / 1000;
  if (elapsed < 0 || tick >= segment.boundary || targetTick(segment, now) !== tick) return 1;
  return Math.max(0, Math.min(1, elapsed - (tick - segment.tick)));
}

export function roomSimulation(match: { seed: number; mode: PvpMode; arena?: ArenaId; lineups: string[][] | null; log: Pick[] }) {
  if (!match.lineups) throw new Error('Fighter lineups must lock before combat.');
  const jobs = match.lineups.map((lineup) => lineup.map((id) => byId(id)!));
  const cards = jobs.map((_, side) => match.log.filter((p) => p.pick < 2 && p.team === side).map((p) => p.id));
  const rules = PVP_MODES[match.mode];
  const opts = rules.gacha ? gachaOpts(cards, gachaFormat(rules)) : {};
  const manual = rules.manual ? jobs.flatMap((team, side) => team.length ? [side as BattleSide] : []) : undefined;
  return new Sim(jobs, match.seed, { ...opts, arena: match.arena, royale: rules.royale, manual, manualSpeed: rules.manual ? 1.08 : undefined, arenaSize: rules.manual ? MANUAL_ARENA_SIZE : MATCH_ARENA_SIZE });
}

const inputCursors = new WeakMap<Sim, number>();
const traces = new WeakMap<Sim, number>();
const zeroTrace = 0x811c9dc5;

export function roomCheckpoint(sim: Sim) {
  return sim.checkpoint() + ((traces.get(sim) ?? zeroTrace) >>> 0).toString(16).padStart(8, '0');
}

function recordEvents(sim: Sim, events: SimEvent[]) {
  const data = JSON.stringify([sim.tick, events]);
  let hash = traces.get(sim) ?? zeroTrace;
  for (let i = 0; i < data.length; i++) hash = Math.imul(hash ^ data.charCodeAt(i), 0x01000193);
  traces.set(sim, hash);
}

/** Advance exactly to the requested tick, stopping at any draft without every eligible pick. */
export function stepRoom(sim: Sim, log: readonly Pick[], target: number, present?: (events: SimEvent[]) => void, inputs: readonly ManualEvent[] = []) {
  while (!sim.over) {
    if (!sim.cinematic && sim.pendingDraft && sim.tick >= sim.pendingDraft.applyAt) {
      const events = sim.resolveDraft(log);
      if (!events) return;
      if (events.length) {
        recordEvents(sim, events);
        present?.(events);
      }
    } else if (sim.paused) {
      const cards = log.filter((p) => p.pick === sim.surges);
      const eligible = sim.livingSides();
      if (cards.length !== eligible.length || !eligible.every((side) => cards.some((card) => card.team === side))) return;
      for (const card of cards) {
        const events = sim.addCard(card.team, card.id);
        if (events.length) {
          recordEvents(sim, events);
          present?.(events);
        }
      }
      sim.clearManualInputs();
      sim.resume();
    }
    // Sim announces a surge before consuming the next tick.
    const rules = sim.opts.draftRules;
    const atSurge = !sim.cinematic && (rules ? sim.combatTick === draftTick(sim.surges + 1, rules)
      : sim.surgeEvery && sim.combatTick === LEGACY_SURGE_TICKS[sim.surges]);
    if (sim.tick >= target && !atSurge) return;
    if (sim.opts.manual) {
      let cursor = inputCursors.get(sim) ?? 0;
      while (cursor < inputs.length && inputs[cursor].tick <= sim.tick) {
        const input = inputs[cursor++];
        sim.setManualInput(input.team, input);
      }
      inputCursors.set(sim, cursor);
    }
    const events = sim.step();
    if (events.length) {
      recordEvents(sim, events);
      present?.(events);
    }
  }
}
