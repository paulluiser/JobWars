import { ACTIVE, ATTACK, CHARGE, MANUAL_INPUT_INTERVAL_MS, SPECIAL, type ManualEvent } from '../sim/manual';
import { ARENA_RANDOM_REVEAL_MS, ARENA_REVEAL_MS, DEFAULT_ARENA, isArenaId, randomArena, type ArenaChoice, type ArenaId } from '../data/arenas';
import { byId } from '../data/roster';
import { SSR_FIGHTERS } from '../data/ssr';
import { draftTick, gachaFormat, goldenDraft, liveApplyTick, type Pick } from '../modes/gacha';
import { REVAMP, cpuPick, loadoutOf, offersFor, rerollsFor } from '../modes/gachaDraft';
import { COMBAT_TICKS_PER_SECOND } from '../sim/constants';
import type { Sim } from '../sim/sim';
import type { BattleSide, Team } from '../sim/types';
import { PVP_MODES, type PvpMode } from './pvpModes';
import { roomBoundary, roomCheckpoint, roomSimulation, stepRoom, targetTick } from './roomSim';
import { normalizeDisplayName, type LiveDraft, type Checkpoint, type Outcome, type Phase, type RepairCheckpoint, type RoomAction, type RoomView } from './roomWire';

interface Seat { token: string; mmr: number; displayName?: string }
type Report = Checkpoint & { winner?: BattleSide | -1 };
const ROOM_IDLE_MS = 5 * 60_000;
const CINEMATIC_IDS = new Set(SSR_FIGHTERS.map(fighter => fighter.id));
const other = (seat: Team): Team => seat === 0 ? 1 : 0;

export class Room {
  seats: (Seat | null)[];
  phase: Phase = 'waiting';
  match = 1;
  locked: (string[] | null)[];
  private previews: string[][];
  lineups: string[][] | null = null;
  arena: ArenaId = DEFAULT_ARENA;
  arenaChoice?: ArenaChoice;
  seed = 0;
  at = 0;
  tick = 0;
  private combatDelay = 0;
  pick = 0;
  draftVersion = 2;
  live: LiveDraft | null = null;
  auto: BattleSide[] = [];
  expires: number;
  log: Pick[] = [];
  inputs: ManualEvent[] = [];
  private inputRate: { at: number; credit: number }[];
  private manualReportAt: number[];
  rerolls: number[];
  private eligible: BattleSide[] = [0, 1];
  private selections: (string | null)[];
  private reports: (Report | null)[];
  private verifyAt: number | null = null;
  rematch: boolean[];
  result: Outcome | null = null;
  repair: RepairCheckpoint | null = null;

  constructor(readonly mode: PvpMode, now: number) {
    this.expires = now + ROOM_IDLE_MS;
    const count = this.rules.royale ? 5 : 2;
    this.seats = Array(count).fill(null);
    this.inputRate = this.seats.map(() => ({ at: 0, credit: 3 }));
    this.manualReportAt = Array(count).fill(-Infinity);
    this.locked = Array(count).fill(null);
    this.previews = this.seats.map(() => []);
    this.rerolls = Array(count).fill(0);
    this.selections = Array(count).fill(null);
    this.reports = Array(count).fill(null);
    this.rematch = Array(count).fill(false);
  }

  static restore(state: RoomState) {
    const room = Object.assign(new Room(state.mode, 0), state);
    if (PVP_MODES[state.mode].gacha && state.draftVersion !== 2 && (state.phase === 'draft' || state.phase === 'fight')) room.phase = 'closed';
    return room;
  }

  private get rules() { return PVP_MODES[this.mode]; }
  private get hasCinematics() { return this.lineups?.some(lineup => lineup.some(id => CINEMATIC_IDS.has(id))) ?? false; }

  get boundary() { return roomBoundary(this.mode, this.pick) + this.combatDelay; }
  get alarmAt() {
    return Math.min(this.phaseAlarmAt, this.verifyAt ?? Infinity);
  }

  private wallAt(tick: number) { return this.at + Math.ceil((tick - this.tick) * 1000 / COMBAT_TICKS_PER_SECOND); }

  private get phaseAlarmAt() {
    switch (this.phase) {
      case 'fight': {
        if (this.live) return this.live.closeAt;
        const pickAt = this.rules.gacha ? draftTick(this.pick + 1) + this.combatDelay : Infinity;
        // Check cinematic rooms as soon as their playback cap may need to move.
        return this.wallAt(Math.min(pickAt, this.boundary)) + (pickAt < this.boundary || this.hasCinematics ? 0 : 1000);
      }
      case 'arena': return this.arenaChoice ? this.at : this.expires;
      case 'draft': return this.at;
      default: return this.expires;
    }
  }

  sit(mmr: number, now: number, token: string = crypto.randomUUID(), displayName?: string): BattleSide | null {
    const seat = this.seats.findIndex((candidate) => !candidate);
    if (seat < 0 || this.phase !== 'waiting') return null;
    const name = displayName === undefined ? undefined : normalizeDisplayName(displayName);
    if (name === null) return null;
    this.seats[seat] = { mmr, token, displayName: name };
    if (this.rules.royale || seat === 1) this.expires = now + ROOM_IDLE_MS;
    if (!this.rules.royale && seat === 1) this.phase = 'picks';
    return seat as BattleSide;
  }

  view(team: BattleSide, present: boolean[] = this.seats.map(Boolean)): RoomView {
    const { match, mode, phase, at, tick, pick, seed, arena, lineups, log, rematch, result, repair, boundary } = this;
    return {
      match, mode, team, phase, at, tick, boundary, pick, seed, arena, arenaChoice: this.arenaChoice, lineups, log,
      mine: this.locked[team] ?? [], ready: this.locked.map(Boolean),
      ...((phase === 'picks' || phase === 'waiting') ? { pickingSlates: this.seats.map((seat, i) => seat ? this.locked[i] ?? this.previews[i] : []) } : {}),
      playerNames: this.seats.map((seat, i) => seat?.displayName ?? `Player ${i + 1}`),
      present, rematch, rivalMmr: this.rules.royale ? 1000 : this.seats[other(team as Team)]?.mmr ?? 1000,
      ...(this.rules.manual ? { inputs: this.inputs } : {}),
      ...(this.rules.royale ? { occupied: this.seats.map(Boolean) } : {}),
      ...((this.rules.royale && phase === 'draft') || this.live ? { eligible: this.eligible } : {}),
      live: this.live, ...(this.auto.length ? { auto: this.auto } : {}),
      chosen: this.selections[team] !== null, reported: this.reports[team]?.tick ?? null, rerolls: this.rerolls[team], result, repair,
    };
  }

  elapse(now: number): boolean {
    if (this.phase === 'closed' || now < this.alarmAt) return false;
    let changed = false;
    if (this.verifyAt !== null && now >= this.verifyAt) {
      this.verifyAt = null;
      changed = true;
      const tick = this.rules.royale
        ? targetTick(this, now)
        : this.reports.find((report) => report?.winner !== undefined)?.tick;
      if (tick !== undefined) {
        const sim = this.replay(tick);
        if (sim.over) {
          this.finish({ tick: sim.tick, hash: roomCheckpoint(sim), winner: sim.winner ?? -1 }, now);
          return true;
        }
      }
    }
    if (now < this.phaseAlarmAt) return changed;
    if (this.live) this.closeLiveDraft(now);
    else if (this.phase === 'arena' && this.arenaChoice) this.start(now);
    else if (this.phase === 'draft') this.finishDraft(now);
    else if (this.phase === 'fight') {
      const next = this.pick + 1;
      const canDraft = this.rules.gacha && next < REVAMP.schedule.length;
      const tick = canDraft ? draftTick(next) + this.combatDelay : this.boundary;
      const live = REVAMP.liveDrafts && canDraft && !goldenDraft(next);
      const [first, second] = this.reports;
      const agreedPause = !live && !this.rules.royale && !this.hasCinematics && first?.tick === tick && second?.tick === tick &&
        first.winner === undefined && second.winner === undefined && first.hash === second.hash;
      const verified = !canDraft || !agreedPause ? this.replay(tick) : null;
      if (verified && !verified.over && this.extendCombatDelay(verified)) return true;
      if (verified?.over || !canDraft) {
        this.finish({ tick: verified!.tick, hash: roomCheckpoint(verified!), winner: verified!.winner ?? -1 }, now);
      } else {
        this.pick = next;
        this.rerolls.fill(0);
        this.auto = [];
        if (verified) this.eligible = verified.livingSides();
        if (live) {
          this.live = this.liveWindow();
          if (now >= this.live.closeAt) this.closeLiveDraft(now);
        } else {
          this.tick = tick;
          this.phase = 'draft';
          this.at = now + 12_000;
        }
      }
    } else this.phase = 'closed';
    return true;
  }

  act(team: BattleSide, action: RoomAction, now: number, present: readonly boolean[] = []): boolean {
    if (action.match !== this.match || this.phase === 'closed' || !this.seats[team]) return false;
    switch (action.t) {
      case 'input': {
        if (!this.rules.manual || this.phase !== 'fight' || now < this.at ||
          ![action.x, action.y].every((axis) => Number.isFinite(axis) && Math.abs(axis) <= 1) ||
          !Number.isInteger(action.buttons) || action.buttons < 0 || action.buttons > (ATTACK | ACTIVE | SPECIAL | CHARGE)) return false;
        const tick = Math.max(targetTick(this, now) + 1, this.inputs.at(-1)?.tick ?? 0);
        if (tick >= this.boundary) return false;
        const rate = this.inputRate[team];
        const credit = Math.min(3, rate.credit + Math.max(0, now - rate.at) / MANUAL_INPUT_INTERVAL_MS);
        if (credit < 1) return false;
        rate.credit = credit - 1;
        rate.at = now;
        this.inputs.push({ tick, team, x: action.x, y: action.y, buttons: action.buttons });
        return true;
      }
      case 'start':
        if (!this.rules.royale || this.phase !== 'waiting' || team !== 0 || !this.hasEnoughSeats() ||
          !this.seats.every((seat, i) => !seat || (this.locked[i] && present[i]))) return false;
        this.prepareArena(now);
        return true;
      case 'arena':
        if (team !== 0 || this.phase !== 'arena' || this.arenaChoice || typeof action.choice !== 'string' ||
          (action.choice !== 'auto' && !isArenaId(action.choice))) return false;
        this.arenaChoice = action.choice;
        this.arena = action.choice === 'auto' ? randomArena(this.seed) : action.choice;
        this.at = now + (action.choice === 'auto' ? ARENA_RANDOM_REVEAL_MS : ARENA_REVEAL_MS);
        return true;
      case 'preview':
      case 'lock': {
        if (this.phase !== (this.rules.royale ? 'waiting' : 'picks') || this.locked[team]) return false;
        const need = this.rules.tag ? 2 : 1;
        if (!Array.isArray(action.ids) || action.ids.length > need || (action.t === 'lock' && action.ids.length !== need) || new Set(action.ids).size !== action.ids.length || !action.ids.every((id) => typeof id === 'string' && !!byId(id))) return false;
        this.previews[team] = [...action.ids];
        if (action.t === 'preview') return true;
        this.locked[team] = [...action.ids];
        if (this.rules.royale) this.expires = now + ROOM_IDLE_MS;
        else if (this.locked.every(Boolean)) this.prepareArena(now);
        return true;
      }
      case 'unlock':
        if (this.phase !== (this.rules.royale ? 'waiting' : 'picks') || !this.locked[team]) return false;
        this.locked[team] = null;
        if (this.rules.royale) this.expires = now + ROOM_IDLE_MS;
        return true;
      case 'reroll':
        if (!this.canDraft(team, action.pick, now)
          || action.reroll !== this.rerolls[team] + 1 || action.reroll > rerollsFor(this.pick)) return false;
        this.rerolls[team] = action.reroll;
        return true;
      case 'card': {
        if (!this.canDraft(team, action.pick, now)) return false;
        if (!Number.isInteger(action.reroll) || action.reroll < this.rerolls[team] || action.reroll > rerollsFor(this.pick)) return false;
        if (!this.offers(team, action.reroll).some((card) => card.id === action.id)) return false;
        this.rerolls[team] = action.reroll;
        this.selections[team] = action.id;
        if (!this.live && this.eligible.every((side) => this.selections[side])) this.finishDraft(now);
        return true;
      }
      case 'report':
        return this.report(team, action, now);
      case 'rematch':
        if (this.phase !== 'result' || this.rematch[team] || !this.hasEnoughSeats()) return false;
        this.rematch[team] = true;
        this.nextMatch(now);
        return true;
      case 'leave':
        if (!this.rules.royale) this.phase = 'closed';
        else if (this.phase === 'arena' && team === 0) this.phase = 'closed';
        else if (this.phase === 'waiting' || this.phase === 'result' || (this.phase === 'arena' && !this.arenaChoice)) {
          if (team === 0) this.phase = 'closed';
          else {
            this.seats[team] = null;
            this.locked[team] = null;
            this.previews[team] = [];
            this.rematch[team] = false;
            this.expires = now + ROOM_IDLE_MS;
            if (this.phase === 'arena') this.phase = 'waiting';
            if (this.phase === 'result') this.nextMatch(now);
          }
        }
        return true;
      default:
        return false;
    }
  }

  private hasEnoughSeats() {
    return this.seats.filter(Boolean).length >= (this.rules.royale ? 3 : 2);
  }

  private nextMatch(now: number) {
    if (!this.hasEnoughSeats() || !this.seats.every((seat, i) => !seat || this.rematch[i])) return;
    const { seats, mode, match } = this;
    const phase = this.rules.royale ? 'waiting' : 'picks';
    Object.assign(this, new Room(mode, now), { seats, match: match + 1, phase });
  }

  private prepareArena(now: number) {
    this.phase = 'arena';
    this.expires = now + ROOM_IDLE_MS;
    this.seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
  }

  private start(now: number) {
    this.lineups = this.locked.map((lineup) => lineup ?? []);
    this.eligible = this.lineups.flatMap((lineup, i) => lineup.length ? [i as BattleSide] : []);
    this.phase = this.rules.gacha ? 'draft' : 'fight';
    this.at = now + (this.phase === 'draft' ? 25_000 : 2700);
  }

  private canDraft(team: BattleSide, pick: number, now: number) {
    return (this.phase === 'draft' || !!this.live) && this.eligible.includes(team) && pick === this.pick &&
      !this.selections[team] && now < (this.live?.closeAt ?? this.at);
  }

  private offers(team: BattleSide, reroll: number) {
    const lineup = this.lineups![team].map((id) => byId(id)!);
    return offersFor(this.seed, team, this.pick, reroll, lineup, loadoutOf(this.log, team), gachaFormat(this.rules));
  }

  private finishDraft(now: number) {
    this.auto = this.eligible.filter(team => !this.selections[team]);
    const picked = this.eligible.map((team) => ({
      team,
      pick: this.pick,
      id: this.selections[team] ?? cpuPick(this.seed, team, this.pick, this.offers(team, this.rerolls[team]), loadoutOf(this.log, team)).id,
    }));
    this.log.push(...picked);
    this.selections.fill(null);
    if (this.live) {
      this.live = null;
      return;
    }
    if (this.pick === 0) {
      this.pick = 1;
      this.rerolls.fill(0);
      this.at = now + 25_000;
      return;
    }
    this.reports.fill(null);
    this.verifyAt = null;
    this.phase = 'fight';
    this.at = now + (this.pick === 1 ? 2700 : 650);
  }

  private replay(tick: number) {
    const sim = roomSimulation(this);
    stepRoom(sim, this.log, tick, undefined, this.inputs);
    return sim;
  }

  private extendCombatDelay(sim: Sim) {
    const hold = sim.cinematic;
    // A hold already in progress has committed its remaining fixed steps.
    const delay = sim.combatDelay + (hold ? hold.length - hold.frame : 0);
    if (delay <= this.combatDelay) return false;
    this.combatDelay = delay;
    return true;
  }

  private liveWindow() {
    const applyTick = liveApplyTick(this.pick) + this.combatDelay;
    return { applyTick, closeAt: this.wallAt(applyTick) - 500 };
  }

  private closeLiveDraft(now: number) {
    const sim = this.replay(targetTick(this, this.live!.closeAt));
    if (sim.over) this.finish({ tick: sim.tick, hash: roomCheckpoint(sim), winner: sim.winner ?? -1 }, now);
    else if (this.extendCombatDelay(sim)) this.live = this.liveWindow();
    else this.finishDraft(now);
  }

  private report(team: BattleSide, report: Report, now: number) {
    if (!this.lineups || (this.phase !== 'fight' && (this.rules.royale || this.phase !== 'draft'))) return false;
    const { tick, hash, winner } = report;
    const checkpoint = this.phase === 'fight' ? this.boundary : this.tick;
    if (!Number.isInteger(tick) || tick < this.tick || tick > checkpoint || typeof hash !== 'string' || hash.length > 32) return false;
    if (winner === undefined && tick !== checkpoint) return false;
    if (winner !== undefined && winner !== -1 && (!Number.isInteger(winner) || !this.lineups[winner]?.length)) return false;
    if (this.phase === 'fight' && tick > targetTick(this, now + 500)) return false;
    if (this.rules.manual) {
      if (this.phase !== 'fight' || winner === undefined || now - this.manualReportAt[team] < 750 ||
        this.reports[team]?.tick === tick || tick > targetTick(this, now)) return false;
      this.manualReportAt[team] = now;
      this.reports[team] = { tick, hash, winner };
      const sim = this.replay(tick);
      if (!sim.over) return false;
      this.finish({ tick: sim.tick, hash: roomCheckpoint(sim), winner: sim.winner ?? -1 }, now);
      return true;
    }
    if (this.reports[team]) return false;
    this.reports[team] = { tick, hash, winner };
    if (this.rules.royale) {
      if (winner !== undefined) this.verifyAt ??= now + 1500;
      return true;
    }
    const rival = this.reports[other(team as Team)];
    if (!rival && winner !== undefined) this.verifyAt = now + 1500;
    if (rival) {
      if (hash === rival.hash && tick === rival.tick && winner === rival.winner) {
        if (winner !== undefined) this.finish({ tick, hash, winner }, now);
      } else {
        const sim = this.replay(checkpoint);
        if (sim.over) this.finish({ tick: sim.tick, hash: roomCheckpoint(sim), winner: sim.winner ?? -1 }, now);
        else {
          const draft = sim.pendingDraft;
          this.repair = {
            tick: sim.tick, hash: roomCheckpoint(sim),
            ...(draft && sim.tick >= draft.applyAt ? { pick: draft.pick } : {}),
          };
        }
      }
    }
    return true;
  }

  private finish(result: Outcome, now: number) {
    this.result = result;
    this.live = null;
    this.verifyAt = null;
    this.phase = 'result';
    this.at = now;
    this.tick = result.tick;
    this.expires = now + ROOM_IDLE_MS;
  }
}

export type RoomState = Omit<Room, 'sit' | 'view' | 'elapse' | 'act' | 'boundary' | 'alarmAt'>;
