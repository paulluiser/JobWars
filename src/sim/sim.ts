import { FOLLOW_UP_CHAIN_WINDOW, followUpFor, type FollowUpTrigger, type HeroFollowUp } from './heroMoves';
import type { ArenaId } from '../data/arenas';
import { ARENA_ROLE_BONUS, ARENA_TRAITS } from '../data/arenaTraits';
import { applyArenaImpacts, arenaContains, arenaFeaturesAt, arenaSurface, solidArenaFeature, SPAWN_CLEARANCE, SPAWN_POINTS, type ArenaFeature, type ArenaPlacement } from './arenaFeatures';
import { ARENA_W, CLASSIC_OVERTIME, COMBAT, DT, OVERTIME_HP_DRAIN, RAGE, TICK_RATE, TAG_REACH, TAG_SCALE, TIME_LIMIT } from './constants';
import { hasSig } from './signatures';
import { augOf, CARD_BY_ID, type Aug, type GachaFormat } from '../data/cards';
import { FAMILY_BY_ID } from '../data/cardFamilies';
import { augFromLoadout, draftTick, goldenDraft, liveApplyTick, loadoutFromCards, type DraftRules, type Pick } from '../modes/gacha';
import { REVAMP, canPick } from '../modes/gachaDraft';
import { applyBonus, syncDevices, tickDevices, tickDeviceHazard } from './tools';
import { Rng } from './rng';
import { kitOf } from './kits';
import {
  DEBUFFS, BUFFS, CC,
  type BattleSide, type Cinematic, type Fighter, type FighterDef, type FighterState, type FxKind, type Hazard, type SimEvent, type StatusApply, type StatusKind,
} from './types';
import { ACTIVE, ATTACK, CHARGE, INPUT_BUFFER, INPUT_EXPIRY, SPECIAL, type ManualInput } from './manual';
import { think } from '../ai/brain';
import { attackStyle, rangedAttack } from '../data/attackStyles';
import { TAG_BALANCE } from '../data/tagBalance';
import { datan2, dcos, dexp, dhypot, dsin } from './dmath';
import {
  TAG_TOOL, braceDeviceHit, deviceCcImmune, deviceCcMul, deviceEvasion, deviceGuardRegenMul,
  deviceKnockMul, deviceMarkMul, deviceRhythm, deviceShieldBroke, deviceStrikeMul, deviceWallBounce,
} from './tools';

const C = COMBAT;
// Utility moves and specials with their own target resolution use their authored rules.
const KIT_TARGETED_SPECIALS = new Set(['chef', 'nurse', 'mechanic', 'doctor', 'scientist', 'priest',
  'teacher', 'programmer', 'artist', 'astronaut', 'observatory-keeper']);


export function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export interface SkillHitOpts {
  source?: 'device';
  /** Snapshotted Attack for an independent summon. */
  summonAttack?: number;
  onCrit?: () => void;
  /** ignore this share of the target's DEF */
  pierce?: number;
  /** can the target's evasion roll avoid it? (actives: yes, specials: no) */
  dodgeable?: boolean;
  canCrit?: boolean;
  /** a tick, echo, turret shot or zone pulse: never spends "next hero skill hit" passives (Hard Hat, Objection) */
  tick?: boolean;
  /** knockback impulse along the direction (default: away from the caster) */
  knock?: number;
  dir?: { x: number; y: number };
  /** where the hit comes from (a placed device such as a turret) instead of the attacker's body */
  from?: { x: number; y: number };
  /** a guaranteed crit (X-Ray Technician's fracture point) */
  crit?: boolean;
  stun?: number;
  statuses?: StatusApply[];
  /** Bypass skill-specific mitigation. Hero skills already ignore evasion and guard. */
  sure?: boolean;
}


/**
 * A job's stats for 2v2: smaller (body × TAG_SCALE, reach × TAG_REACH, so four fit in the box), then the
 * 1v1 stats × its Tag Team balance multipliers.
 */
export function forTag(d: FighterDef): FighterDef {
  const b = TAG_BALANCE[d.id] ?? { atk: 1, hp: 1 };
  return {
    ...d,
    radius: d.radius * TAG_SCALE,
    range: Math.round(d.range * TAG_REACH),
    atk: Math.round(d.atk * b.atk),
    skillAtk: d.skillAtk === undefined ? undefined : Math.round(d.skillAtk * b.atk),
    hp: Math.round((d.hp * b.hp) / 10) * 10,
  };
}

/**
 * Deterministic combat simulation. Knows nothing about rendering.
 *
 * Fighters are balls: they bounce around the arena at a constant cruise speed and
 * never steer. They start swings when a foe is in or about to enter reach. Every
 * swing that reaches the foe is resolved on an attack table rolled from both fighters'
 * stats: dodge → miss → block (parry / guard break) → crit → hit.
 * On top of that each job has a kit (src/sim/kits.ts): a passive, an active skill on
 * a cooldown, and a special that fires when its countdown ends and its rage bar fills.
 */
/** Match options (Gacha and Story use these; a plain fight needs none). */
export interface SimOpts {
  gachaFormat?: GachaFormat;
  draftRules?: DraftRules;
  /** Free-for-all with one fighter per side. */
  royale?: boolean;
  manual?: readonly BattleSide[];
  manualSpeed?: number;
  arenaSize?: number;
  arena?: ArenaId;
  /** cards each team starts with */
  cards?: readonly (readonly string[])[];
  /** max HP multiplier for everyone (Gacha fights run longer) */
  hpMul?: number;
  /** per-team HP multipliers on top (Story bosses, handicaps) */
  teamHpMul?: readonly number[];
  /** seconds before the clock runs out */
  timeLimit?: number;
  /** pause for a card pick every this many seconds (0 = never) */
  surgeEvery?: number;
  /** from this second on, damage ramps up (+25% per 10 s) and healing drops to 40% */
  overtimeAt?: number;
  /** each team starts at this fraction of its max HP (Story: sudden death) */
  startHpPct?: readonly number[];
  /** per-job ATK/HP multipliers for this mode (Gacha has its own balance layer) */
  balance?: Record<string, { atk: number; hp: number }>;
}

/** hero objects that count as rigid when placing map features */
const SOLID_HAZARD_KINDS: ReadonlySet<Hazard['kind']> = new Set(['turret', 'wall', 'pipe', 'beam', 'gem', 'crop']);

export class Sim {
  readonly rng: Rng;
  readonly fighters: Fighter[] = [];
  hazards: Hazard[] = [];
  arenaFeatures: readonly ArenaFeature[] = [];
  /** solid map features pick a spot clear of hero objects and spawns, kept for the whole cycle */
  private readonly arenaPlacement: ArenaPlacement = {
    chosen: new Map(),
    clear: (p, r, from) => {
      const size = this.arenaSize;
      const distance = (x: number, y: number) => {
        const closestX = from ? Math.max(Math.min(from.x, p.x), Math.min(Math.max(from.x, p.x), x)) : p.x;
        return dhypot(closestX - x, p.y - y);
      };
      if (SPAWN_POINTS.some(s => distance(s.x * size, s.y * size) < r + SPAWN_CLEARANCE * size)) return false;
      return !this.hazards.some(h => !h.dead && (h.solid || SOLID_HAZARD_KINDS.has(h.kind)) && !h.data.battlefield &&
        distance(h.x, h.y) < r + h.r);
    },
  };
  private manual = new Map<BattleSide, { x: number; y: number; until: number; commands: number[] }>();

  clearManualInputs() { this.manual.clear(); }

  setManualInput(team: BattleSide, input: ManualInput) {
    const state = this.manual.get(team) ?? { x: 0, y: 0, until: 0, commands: [0, 0, 0, 0] };
    const magnitude = Math.max(1, dhypot(input.x, input.y));
    state.x = input.x / magnitude;
    state.y = input.y / magnitude;
    state.until = this.tick + INPUT_EXPIRY;
    [ATTACK, ACTIVE, SPECIAL, CHARGE].forEach((button, i) => {
      if (input.buttons & button) state.commands[i] = this.tick + INPUT_BUFFER;
    });
    this.manual.set(team, state);
  }

  private manualTurn(f: Fighter) {
    const state = this.manual.get(f.team);
    if (!state) return;
    const [attack, active, special, charge] = state.commands;
    const can = (until: number) => until >= this.tick;
    if (can(special) && f.special === 'ready' && f.state !== 'cast' && f.state !== 'stun' && !this.has(f, 'silence') &&
      (kitOf(f).special.canCast?.(this, f, this.foeOf(f)) ?? true)) {
      state.commands[2] = 0;
      this.castSpecial(f);
    } else if (this.actionable(f)) {
      const kit = kitOf(f);
      if (can(active) && f.activeCd <= 0 && !this.has(f, 'silence') && kit.active.canCast(this, f, this.foeOf(f))) {
        state.commands[1] = 0;
        this.castActive(f);
      } else if ((can(attack) || can(charge)) && f.attackCd <= 0 && !this.has(f, 'disarm') && !this.has(f, 'charm') && !kit.noSwing?.(this, f)) {
        state.commands[0] = 0;
        state.commands[3] = 0;
        if (can(charge)) this.startCharge(f);
        else this.startAttack(f);
      }
    }
  }
  t = 0;
  tick = 0;
  cinematic: Cinematic | null = null;
  combatDelay = 0;
  get combatTick() { return this.tick - this.combatDelay; }
  over = false;
  winner: BattleSide | -1 | null = null;
  private events: SimEvent[] = [];
  private timers: { at: number; seq: number; fn: () => void }[] = [];
  private seq = 0;
  private hazardId = 0;
  private aiSpecialNext: Record<number, number> = {};
  private specialReadyAt: Record<number, number> = {};
  readonly arenaSize: number;
  readonly timeLimit: number;
  readonly surgeEvery: number;
  private nextSurge: number;

  pendingDraft: { pick: number; applyAt: number; sides: BattleSide[]; live: boolean } | null = null;

  get nextGoldenIn() {
    const rules = this.opts.draftRules;
    if (!rules || this.over) return null;
    const pick = rules.goldenPicks.find(p => p > this.surges && rules.schedule[p] < this.timeLimit);
    return pick === undefined ? null : Math.max(0, rules.schedule[pick] - this.t);
  }

  get nextDraftIn(): number | null {
    if (this.over || this.paused || this.nextSurge >= this.timeLimit) return null;
    return Math.max(0, this.nextSurge - this.t);
  }
  /** waiting for card picks (a surge): step() does nothing until resume() */
  paused = false;
  surges = 0;
  overtime = false;
  private readonly classicOvertime: number | undefined;
  /** when overtime starts: the mode's own setting, else the Classic default on the default clock */
  get overtimeAt() { return this.opts.overtimeAt ?? this.classicOvertime; }
  private overtimeStartedTick = 0;

  /** Hash only deterministic gameplay state. Timer callbacks are recreated from the input log. */
  checkpoint(): string {
    const state = [
      this.tick, this.t, this.paused, this.surges, this.nextSurge, this.overtime, this.overtimeStartedTick,
      ...(this.opts.draftRules ? [this.pendingDraft] : []),
      ...(this.combatDelay || this.cinematic ? [this.combatDelay, this.cinematic] : []),
      ...(this.opts.arena && ARENA_TRAITS[this.opts.arena] ? [this.opts.arena] : []),
      this.over, this.winner, this.rng.checkpoint(), this.seq, this.hazardId,
      ...(this.opts.manual ? [[...this.manual].sort(([a], [b]) => a - b)] : []),
      this.timers.map(({ at, seq }) => [at, seq]), this.fighters, this.hazards,
      this.aiSpecialNext, this.specialReadyAt,
    ];
    const data = JSON.stringify(state, (_key, value: unknown) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
      return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
    });
    let first = 0x811c9dc5, second = 0x9e3779b9;
    for (let i = 0; i < data.length; i++) {
      const char = data.charCodeAt(i);
      first = Math.imul(first ^ char, 0x01000193);
      second = Math.imul(second ^ char, 0x5bd1e995);
    }
    return (first >>> 0).toString(16).padStart(8, '0') + (second >>> 0).toString(16).padStart(8, '0');
  }

  constructor(teams: FighterDef[][], readonly seed: number, readonly opts: SimOpts = {}) {
    this.rng = new Rng(seed);
    this.arenaSize = opts.arenaSize ?? ARENA_W;
    this.timeLimit = opts.timeLimit ?? TIME_LIMIT;
    // Classic fights on the default clock get overtime too, so sustain kits can't stall a duel
    this.classicOvertime = opts.timeLimit === undefined && !opts.draftRules && !opts.surgeEvery ? CLASSIC_OVERTIME : undefined;
    this.surgeEvery = opts.surgeEvery ?? 0;
    this.surges = opts.draftRules ? 1 : 0;
    this.nextSurge = opts.draftRules?.schedule[2] ?? (this.surgeEvery || Infinity);
    // Tag Team has its own balance layer on top of the 1v1 numbers
    if (!opts.royale && teams.some((t) => t.length > 1)) teams = teams.map((t) => t.map(forTag));
    const rotation = opts.royale ? this.rng.range(0, Math.PI * 2) : 0;
    const participants = teams.filter((defs) => defs.length).length;
    let spawnIndex = 0;
    teams.forEach((defs, team) => {
      if (!defs.length) return;
      const spawnAngle = rotation + (Math.PI * 2 * spawnIndex++) / participants;
      defs.forEach((def, i) => {
        const x = opts.royale
          ? this.arenaSize * (0.5 + 0.3 * dcos(spawnAngle))
          : this.arenaSize * (team === 0 ? 0.22 : 0.78) + this.rng.range(-30, 30);
        const y = opts.royale
          ? this.arenaSize * (0.5 + 0.3 * dsin(spawnAngle))
          : this.arenaSize * (defs.length === 1 ? 0.5 : 0.3 + i * 0.4) + this.rng.range(-60, 60);
        const f = this.makeFighter(def, team as BattleSide, x, y);
        if (opts.royale) f.face = spawnAngle - Math.PI;
        const a = this.rng.range(0, Math.PI * 2);
        if (!opts.manual?.includes(f.team)) {
          f.vx = dcos(a) * def.speed;
          f.vy = dsin(a) * def.speed;
        }
        this.fighters.push(f);
      });
    });
    for (const f of this.fighters) {
      f.cards = [...(opts.cards?.[f.team] ?? [])];
      this.applyCards(f, false);
      f.hp = Math.max(1, Math.round(f.maxHp * (opts.startHpPct?.[f.team] ?? 1)));
      if (f.aug.startShield) this.applyStatus(f, { kind: 'shield', duration: 999, value: f.maxHp * f.aug.startShield }, f.idx);
    }
    for (const f of this.fighters) kitOf(f).init?.(this, f);
    if (opts.draftRules) for (const f of this.fighters) {
      syncDevices(this, f, f.loadout!);
      for (const id of f.cards) if (FAMILY_BY_ID.get(id)?.family === 'bonus') applyBonus(this, f, id);
    }
  }

  // ---------- gacha cards ----------

  /**
   * (Re)build a fighter's stats from its job + cards: static changes (HP, reach, size, weight,
   * speed) go into its own copy of the def; everything else is read live from f.aug.
   * Mid-fight, current HP keeps its proportion of max HP.
   */
  private applyCards(f: Fighter, keepPct: boolean) {
    if (this.opts.draftRules) f.loadout = loadoutFromCards(f.cards);
    const a = (f.aug = f.loadout
      ? augFromLoadout(f.loadout, f.baseDef, this.opts.gachaFormat)
      : augOf(f.cards, this.opts.gachaFormat));
    const b = f.baseDef;
    const bal = this.opts.balance?.[b.id];
    const atkMul = bal?.atk ?? 1;
    const hpMul = (this.opts.hpMul ?? 1) * (this.opts.teamHpMul?.[f.team] ?? 1) * a.hpMul * (bal?.hp ?? 1);
    const pct = f.maxHp > 0 ? f.hp / f.maxHp : 1;
    f.def = {
      ...b,
      atk: b.atk * atkMul,
      skillAtk: b.skillAtk === undefined ? undefined : b.skillAtk * atkMul,
      hp: Math.round((b.hp * hpMul) / 10) * 10,
      range: b.range * (1 + a.range),
      radius: b.radius * a.sizeMul,
      weight: b.weight * a.weightMul,
      speed: b.speed * (1 + a.speed),
    };
    f.maxHp = f.def.hp;
    if (keepPct) f.hp = Math.max(1, Math.round(f.maxHp * pct));
  }

  private cardProc(f: Fighter, effect: keyof Aug, card: string, b?: number) {
    const source = f.cards.includes(card) ? card : f.cards.find((id) => (f.loadout ? FAMILY_BY_ID : CARD_BY_ID).get(id)?.aug[effect]);
    this.emit({ type: 'proc', a: f.idx, card, ...(b === undefined ? {} : { b }), ...(source && source !== card ? { source } : {}) });
  }

  /** Give a team a card (draft or surge pick). */
  addCard(team: BattleSide, id: string) {
    const family = this.opts.draftRules ? FAMILY_BY_ID.get(id) : undefined;
    const legacy = this.opts.draftRules ? undefined : CARD_BY_ID.get(id);
    const fighters = this.fighters.filter(f => f.team === team);
    if (!fighters.length || (!family && !legacy) || (this.opts.royale && !this.livingSides().includes(team))) return [];
    if (family && !canPick(family, fighters[0].loadout!, fighters.map(f => f.baseDef), this.opts.gachaFormat)) return [];
    const eventStart = this.events.length;
    for (const f of fighters) {
      f.cards.push(id);
      const wasKO = !this.alive(f);
      this.applyCards(f, true);
      if (wasKO) f.hp = 0;
      else {
        if (f.loadout) syncDevices(this, f, f.loadout);
        if (family?.family === 'bonus') applyBonus(this, f, id);
        const card = family ?? legacy!;
        const shield = (!card.job || !family || card.job === f.def.id) ? card.aug.startShield : undefined;
        if (shield) this.applyStatus(f, { kind: 'shield', duration: 999, value: f.maxHp * shield }, f.idx);
      }
    }
    this.emit({ type: 'card', team, id });
    return this.events.slice(eventStart);
  }

  /** Cards resolve on a common tick even if their network messages arrived earlier. */
  resolveDraft(log: readonly Pick[]): SimEvent[] | null {
    const draft = this.pendingDraft;
    if (this.cinematic || !draft || this.tick < draft.applyAt) return null;
    const picks = draft.sides.map(team => log.find(p => p.team === team && p.pick === draft.pick));
    if (picks.some(p => !p)) return null;
    const events = picks.flatMap(p => this.addCard(p!.team, p!.id));
    this.pendingDraft = null;
    if (!draft.live) {
      this.clearManualInputs();
      this.resume();
    }
    return events;
  }

  /** Card picks are in: carry on fighting. */
  resume() {
    this.paused = false;
  }

  /** Quietly add or refresh a timed buff (no status event: used for frequent card procs). */
  private buffQuiet(f: Fighter, kind: StatusKind, dur: number) {
    const s = this.status(f, kind);
    if (s) s.remaining = Math.max(s.remaining, dur);
    else f.statuses.push({ kind, remaining: dur, stacks: 1, tickTimer: 0.5, value: 0.3, sourceIdx: f.idx });
  }

  /**
   * Rage fills from time passing (RAGE.passive per second), hits landed
   * (RAGE.dealt) and hits taken (RAGE.taken), and the special is ready the moment the bar is full.
   */
  gainRage(f: Fighter, amount: number) {
    if (!this.alive(f) || f.special === 'ready') return;
    f.rage = Math.min(RAGE.max, f.rage + amount * f.aug.rageMul);
    if (f.rage >= RAGE.max) {
      f.special = 'ready';
      this.specialReadyAt[f.idx] = this.t;
      this.emit({ type: 'specialReady', a: f.idx });
    }
  }

  private makeFighter(def: FighterDef, team: BattleSide, x: number, y: number): Fighter {
    return {
      idx: this.fighters.length,
      team,
      def: { ...def },
      baseDef: def,
      rage: 0,
      cards: [],
      aug: augOf([]),
      augS: {},
      x, y, px: x, py: y,
      vx: 0, vy: 0,
      face: team === 0 ? 0 : Math.PI,
      hp: def.hp,
      maxHp: def.hp,
      guard: C.guardMax,
      guardRegenDelay: 0,
      state: 'move',
      stateT: 0,
      stateDur: 0,
      attackCd: this.rng.range(0.2, 0.7),
      activeCd: def.active.cooldown * this.rng.range(0.35, 0.6),
      special: 'locked',
      casting: null,
      kit: {},
      statuses: [],
      ccHistory: [],
      targetIdx: -1,
      stats: {
        damageDealt: 0, deviceDamage: 0, healing: 0, swings: 0, hits: 0, crits: 0, misses: 0, blocks: 0, parries: 0,
        guardBreaks: 0, charges: 0, interrupts: 0, dodges: 0, actives: 0, specials: 0,
      },
    };
  }

  emit(e: SimEvent) {
    this.events.push(e);
  }

  alive(f: Fighter) {
    return f.state !== 'ko';
  }

  livingSides(): BattleSide[] {
    return [...new Set(this.fighters.filter((f) => this.alive(f)).map((f) => f.team))];
  }

  battlefield(f: Fighter) {
    return f.kit.srOrbit ?? 0;
  }

  hazardBattlefield(h: Hazard) {
    if (h.kind === 'sr-orbit') return h.data.lifted ? h.id : h.data.battlefield ?? 0;
    if (h.kind === 'sr-bulldog') return this.battlefield(this.fighters[h.owner]);
    return h.data.battlefield ?? 0;
  }

  enemiesOf(f: Fighter) {
    return this.fighters.filter((o) => o.team !== f.team && this.alive(o) && this.battlefield(o) === this.battlefield(f));
  }

  alliesOf(f: Fighter) {
    return this.fighters.filter((o) => o.team === f.team && this.alive(o) && this.battlefield(o) === this.battlefield(f));
  }

  foeOf(f: Fighter): Fighter | undefined {
    const b = this.fighters[f.targetIdx];
    return b && this.alive(b) && this.battlefield(b) === this.battlefield(f) ? b : undefined;
  }

  dist(a: Fighter, b: Fighter) {
    return dhypot(b.x - a.x, b.y - a.y);
  }

  /** Run `fn` after `delay` sim-seconds (deterministic order). */
  after(delay: number, fn: () => void) {
    this.timers.push({ at: this.t + delay, seq: this.seq++, fn });
  }

  /** Cast stages on marked ground stay on the battlefield where the cast began. */
  afterCast(f: Fighter, delay: number, fn: () => void) {
    const battlefield = this.battlefield(f);
    this.after(delay, () => {
      if (this.alive(f) && this.battlefield(f) === battlefield) fn();
    });
  }

  warnArea(f: Fighter, x: number, y: number, radius: number, duration: number) {
    this.emit({ type: 'areaWarning', a: f.idx, x, y, radius, duration });
  }

  beginCinematic(caster: Fighter, target: Fighter, length: number) {
    this.cinematic = { a: caster.idx, b: target.idx, frame: 0, length };
    this.emit({ type: 'cinematic', a: caster.idx, b: target.idx });
  }

  fx(fx: FxKind, a: number, b: number, x: number, y: number, angle = 0, dur = 0, color?: number, prop?: string) {
    this.emit({ type: 'fx', fx, a, b, x, y, angle, dur, color, prop });
  }

  note(b: Fighter, text: string, color: number) {
    this.emit({ type: 'note', b: b.idx, text, color });
  }

  spawnHazard(h: Omit<Hazard, 'id' | 'age' | 'dead' | 'data'> & { data?: Record<string, number> }) {
    const hz: Hazard = { ...h, data: h.data ?? {}, id: ++this.hazardId, age: 0, dead: false };
    const battlefield = this.battlefield(this.fighters[h.owner]);
    if (battlefield) hz.data.battlefield = battlefield;
    else if (hz.solid || SOLID_HAZARD_KINDS.has(hz.kind)) this.clearOfArena(hz);
    this.hazards.push(hz);
    this.emit({ type: 'hazard', action: 'spawn', id: hz.id, kind: hz.kind, x: hz.x, y: hz.y });
    return hz;
  }

  // ---------- stat modifiers (buffs / debuffs) ----------

  has(f: Fighter, kind: StatusKind) {
    return f.statuses.some((s) => s.kind === kind);
  }

  status(f: Fighter, kind: StatusKind) {
    return f.statuses.find((s) => s.kind === kind);
  }

  atkOf(f: Fighter, base = f.def.atk, arenaPower = true) {
    const a = f.aug;
    let m = (this.has(f, 'spicy') ? 1.2 : 1) * (1 + a.atk + (a.lowHpAtk && f.hp < f.maxHp * 0.5 ? a.lowHpAtk : 0) + Math.min(0.4, (f.augS.grudge ?? 0) * a.grudge));
    const w = this.status(f, 'weaken');
    if (w) m *= 1 - w.value;
    const e = this.status(f, 'empower');
    if (e) m *= 1 + e.value;
    const trait = arenaPower && this.opts.arena && ARENA_TRAITS[this.opts.arena];
    if (trait) {
      if (f.def.role === trait.favored) m *= 1 + ARENA_ROLE_BONUS;
      if (f.def.role === trait.hindered) m *= 1 - ARENA_ROLE_BONUS;
      if (this.battlefield(f) === 0 && arenaSurface(this.arenaFeatures, f, 'spores')) m *= .7;
    }
    if (arenaPower && this.arenaFeatures.length && this.battlefield(f) === 0 && arenaSurface(this.arenaFeatures, f, 'spotlight')) m *= 1.15;
    return base * m * (kitOf(f).atkMul?.(this, f) ?? 1);
  }

  defOf(f: Fighter) {
    let d = (f.def.def * (1 + f.aug.def) + f.aug.defFlat) * (this.has(f, 'hearty') ? 1.2 : 1) + (this.has(f, 'hearty') ? 8 : 0);
    if (this.has(f, 'fortify')) d = d * 1.5 + 15;
    const ab = this.status(f, 'armorBreak');
    if (ab) d *= 1 - ab.value;
    return d * (kitOf(f).defMul?.(this, f) ?? 1);
  }

  /** swing rhythm multiplier (>1 = faster) */
  rhythmOf(f: Fighter) {
    let r = (this.has(f, 'light') ? 1.2 : 1) * (1 + f.aug.atkSpeed + this.flowOf(f) + deviceRhythm(this, f));
    if (this.has(f, 'haste')) r *= 1.3;
    if (this.has(f, 'glitch')) r *= 0.7;
    return r * (kitOf(f).rhythmMul?.(this, f) ?? 1);
  }

  /** Flow State: a bonus while above 70% HP */
  private flowOf(f: Fighter) {
    return f.aug.flow && f.hp > f.maxHp * 0.7 ? f.aug.flow : 0;
  }

  accuracyOf(f: Fighter) {
    let a = f.def.accuracy + f.aug.acc;
    if (this.has(f, 'blind')) a *= 0.5;
    if (this.has(f, 'confuse')) a *= 0.7;
    return a;
  }

  evasionOf(f: Fighter) {
    return f.def.evasion + f.aug.eva + (kitOf(f).evasionBonus?.(this, f) ?? 0) + deviceEvasion(this, f);
  }

  critOf(f: Fighter, target?: Fighter) {
    return f.def.critChance + f.aug.crit + (kitOf(f).critBonus?.(this, f, target) ?? 0);
  }

  /** untouchable right now (burrowed, invulnerable) */
  hidden(f: Fighter) {
    return !!kitOf(f).hidden?.(this, f) &&
      !(this.battlefield(f) === 0 && arenaSurface(this.arenaFeatures, f, 'spotlight'));
  }

  untargetable(f: Fighter) {
    return this.has(f, 'invuln') || this.hidden(f);
  }

  /** CC-immune (Mech Suit, Last Stand) */
  armored(f: Fighter) {
    return this.has(f, 'superArmor');
  }

  // ---------- main step ----------

  /** Advance one fixed tick; returns the events produced. */
  step(): SimEvent[] {
    this.events = [];
    if (this.over || this.paused) return this.events;
    const sequence = this.cinematic;
    if (sequence) {
      this.tick++;
      this.combatDelay++;
      if (this.pendingDraft?.live) this.pendingDraft.applyAt++;
      for (const f of this.fighters) { f.px = f.x; f.py = f.y; }
      sequence.frame++;
      const caster = this.fighters[sequence.a];
      kitOf(caster).cinematicTick?.(this, caster, sequence);
      if (sequence.frame >= sequence.length) {
        this.cinematic = null;
        this.checkEnd();
      }
      return this.events;
    }
    if (this.pendingDraft && this.tick >= this.pendingDraft.applyAt) return this.events;
    const rules = this.opts.draftRules;
    if (rules && this.combatTick >= draftTick(this.surges + 1, rules) && this.nextSurge < this.timeLimit) {
      const pick = ++this.surges;
      const paused = goldenDraft(pick, rules) || !REVAMP.liveDrafts;
      this.nextSurge = rules.schedule[pick + 1] ?? Infinity;
      this.pendingDraft = { pick, applyAt: paused ? this.tick : liveApplyTick(pick, rules) + this.combatDelay, sides: this.livingSides(), live: !paused };
      this.paused = paused;
      this.emit(paused ? { type: 'surge', n: pick } : { type: 'draft', n: pick, applyAt: this.pendingDraft.applyAt });
      return this.events;
    }
    if (!rules && this.t >= this.nextSurge) {
      // gacha: everyone stops for a card pick; the game layer calls addCard() then resume()
      this.nextSurge += this.surgeEvery;
      this.paused = true;
      this.emit({ type: 'surge', n: ++this.surges });
      return this.events;
    }
    this.t += DT;
    this.tick++;
    if (!this.overtime && this.overtimeAt !== undefined && this.t + 1e-9 >= this.overtimeAt) {
      this.overtime = true;
      this.overtimeStartedTick = this.combatTick;
      this.emit({ type: 'overtime' });
    } else if (this.overtime && (this.combatTick - this.overtimeStartedTick) % TICK_RATE === 0) {
      for (const f of this.fighters) {
        if (!this.alive(f)) continue;
        f.hp -= f.maxHp * OVERTIME_HP_DRAIN;
        this.finishDamage(f, -1);
      }
      this.checkEnd();
      if (this.over) return this.events;
    }

    for (const f of this.fighters) {
      f.px = f.x;
      f.py = f.y;
    }
    const previousFeatures = this.arenaFeatures;
    this.arenaFeatures = arenaFeaturesAt(this.opts.arena, this.seed, this.combatTick, this.arenaSize, this.arenaPlacement);
    if (this.arenaFeatures.length) {
      applyArenaImpacts(this, previousFeatures);
      if (this.livingSides().length < 2) {
        this.checkEnd();
        if (this.over) return this.events;
      }
    }
    this.runTimers();
    if (this.cinematic) return this.events;
    for (const f of this.fighters) {
      if (!this.alive(f)) continue;
      this.updateTimers(f);
      if (!this.alive(f)) continue;
      this.pickTarget(f);
      kitOf(f).tick?.(this, f);
      if (f.devices?.length) tickDevices(this, f, DT);
      if (f.aug.dashEvery || f.aug.clockIn) this.tickPerks(f);
      if (!this.alive(f)) continue;
      if (!this.skillPinned(f)) {
        if (this.opts.manual?.includes(f.team)) this.manualTurn(f);
        else think(this, f);
        this.updateState(f);
      }
    }
    for (const f of this.fighters) if (this.alive(f)) this.move(f);
    this.collide();
    this.collideSolids();
    if (this.arenaFeatures.length) this.collideArena();
    for (const f of this.fighters) if (this.alive(f)) kitOf(f).afterCollision?.(this, f);
    this.updateHazards();
    this.checkEnd();
    return this.events;
  }

  /** Gacha perks that act on a beat: Running Shoes' dash, Punch Card's rage */
  private tickPerks(f: Fighter) {
    if (f.aug.clockIn && this.t + 1e-9 >= (f.augS.clockAt ?? 6)) {
      f.augS.clockAt = this.t + 6;
      this.gainRage(f, f.aug.clockIn);
      this.cardProc(f, 'clockIn', 'punch-card');
    }
    if (!f.aug.dashEvery || this.t + 1e-9 < (f.augS.dashAt ?? f.aug.dashEvery) || f.state !== 'move' || this.has(f, 'root')) return;
    const foe = this.foeOf(f);
    if (!foe) return;
    const dx = foe.x - f.x, dy = foe.y - f.y, d = dhypot(dx, dy) || 1;
    f.augS.dashAt = this.t + f.aug.dashEvery;
    f.augS.dashHit = 1;
    f.vx = dx / d * f.def.speed * 2.4;
    f.vy = dy / d * f.def.speed * 2.4;
    this.buffQuiet(f, 'haste', 1.5);
    this.cardProc(f, 'dashEvery', 'running-shoes', foe.idx);
  }

  /** Rubber Mats: shrug off the first rival crowd control every few seconds */
  private breakFree(b: Fighter, src: number | undefined) {
    if (!b.aug.breakFree || (src !== undefined && this.fighters[src]?.team === b.team) || this.t + 1e-9 < (b.augS.freeAt ?? 0)) return false;
    b.augS.freeAt = this.t + b.aug.breakFree;
    this.cardProc(b, 'breakFree', 'rubber-mats', src);
    this.buffQuiet(b, 'haste', 1);
    this.heal(b, b.maxHp * .02);
    return true;
  }

  /** Grip Tape: crowd control you apply also hits */
  private gripStrike(b: Fighter, src: number | undefined) {
    const a = src === undefined ? undefined : this.fighters[src];
    if (!a?.aug.ccStrike || a.team === b.team || !this.alive(a) || this.t + 1e-9 < (b.augS[`grip${a.idx}`] ?? 0)) return;
    b.augS[`grip${a.idx}`] = this.t + 1.2;
    this.cardProc(a, 'ccStrike', 'grip-tape', b.idx);
    this.skillHit(a, b, a.aug.ccStrike, { sure: true, canCrit: false, knock: 0 });
  }

  private runTimers() {
    if (!this.timers.length) return;
    const due = this.timers.filter((t) => t.at <= this.t + 1e-9).sort((a, b) => a.at - b.at || a.seq - b.seq);
    if (!due.length) return;
    this.timers = this.timers.filter((t) => t.at > this.t + 1e-9);
    for (const [index, timer] of due.entries()) {
      if (this.over) break;
      timer.fn();
      if (this.cinematic) {
        this.timers.push(...due.slice(index + 1));
        break;
      }
    }
  }

  /** true while skillHit resolves a tick (opts.tick): "next skill hit" passives ignore it */
  skillChip = false;

  private updateHazards() {
    for (const h of this.hazards) {
      if (h.dead) continue;
      h.age += DT;
      h.x += h.vx * DT;
      h.y += h.vy * DT;
      const owner = this.fighters[h.owner];
      if (h.data.device) tickDeviceHazard(this, h);
      else if (h.kind === 'sr-orbit' || this.hazardBattlefield(h) === this.battlefield(owner)) kitOf(owner).hazardTick?.(this, h);
      if (!h.dead && h.age >= h.life) {
        h.dead = true;
        this.emit({ type: 'hazard', action: 'expire', id: h.id, kind: h.kind, x: h.x, y: h.y });
      }
    }
    this.hazards = this.hazards.filter((h) => !h.dead);
  }

  private pickTarget(f: Fighter) {
    let best = -1;
    let bd = Infinity;
    for (const o of this.enemiesOf(f)) {
      const d = this.dist(f, o);
      if (d < bd) {
        bd = d;
        best = o.idx;
      }
    }
    f.targetIdx = best;
  }

  setState(f: Fighter, s: FighterState, dur = 0) {
    if (f.state === 'cast' && s !== 'cast') f.casting = null;
    const closingSwing = s === 'recover' && (f.state === 'windup' || f.state === 'charge');
    if (f.kit.followUpPhase && !closingSwing) {
      f.kit.followUpPhase = 0;
      f.kit.followUpTarget = 0;
    }
    f.state = s;
    f.stateT = 0;
    f.stateDur = dur;
  }

  /** Free to start the next swing or skill? */
  actionable(f: Fighter) {
    return f.state === 'move';
  }

  reachOf(f: Fighter) {
    return f.def.range * (kitOf(f).rangeMul?.(this, f) ?? 1);
  }

  private enemySummon(f: Fighter, hazard: Hazard) {
    return (hazard.kind === 'puppet' || hazard.kind === 'sr-fossil' || hazard.kind === 'sr-bulldog' || hazard.kind === 'scientist-monster' || (hazard.data.breakable && hazard.data.hp > 0) ||
      (hazard.kind === 'ssr-actor' && hazard.data.hp > 0)) && !hazard.dead &&
      this.fighters[hazard.owner].team !== f.team && this.hazardBattlefield(hazard) === this.battlefield(f);
  }

  private summonInReach(f: Fighter) {
    return this.hazards.find((h) => this.enemySummon(f, h) && dhypot(h.x - f.x, h.y - f.y) <= this.reachOf(f) + h.r);
  }

  targetInReach(f: Fighter, slack = 1) {
    const b = this.foeOf(f);
    return (!!b && !this.untargetable(b) && this.dist(f, b) - b.def.radius <= this.reachOf(f) * slack) ||
      !!this.summonInReach(f);
  }

  canStartSwing(f: Fighter) {
    const b = this.foeOf(f);
    if (this.summonInReach(f)) return true;
    if (!b || this.untargetable(b)) return false;
    const dx = b.x - f.x, dy = b.y - f.y;
    const reach = this.reachOf(f) + b.def.radius;
    if (dhypot(dx, dy) <= reach) return true;

    const vx = b.vx - f.vx, vy = b.vy - f.vy;
    const approach = -(dx * vx + dy * vy);
    if (approach <= 0) return false;

    // Use the short swing wind-up even for charges, when the bounce path is still predictable.
    const windup = f.def.windup * (kitOf(f).windupMul?.(this, f) ?? 1) / this.rhythmOf(f);
    const closest = Math.min(windup, approach / (vx * vx + vy * vy));
    return dhypot(dx + vx * closest, dy + vy * closest) <= reach;
  }

  // ---------- actions ----------

  startAttack(f: Fighter) {
    if (!this.actionable(f)) return;
    this.setState(f, 'windup', f.def.windup * (kitOf(f).windupMul?.(this, f) ?? 1) / this.rhythmOf(f));
    this.emit({ type: 'windup', a: f.idx });
  }

  startCharge(f: Fighter) {
    if (!this.actionable(f)) return;
    this.setState(f, 'charge', f.def.chargeTime);
    f.stats.charges++;
    this.emit({ type: 'chargeStart', a: f.idx });
  }

  castActive(f: Fighter) {
    const kit = kitOf(f);
    if (!this.actionable(f) || f.activeCd > 0 || this.has(f, 'silence')) return;
    f.activeCd = f.def.active.cooldown * f.aug.cdMul;
    if (f.aug.doubleCast && this.rng.chance(f.aug.doubleCast)) {
      f.activeCd = Math.min(f.activeCd, 1 + kit.active.castTime);
      this.cardProc(f, 'doubleCast', 'minute-hand');
    }
    f.stats.actives++;
    if (f.aug.healOnCast) this.heal(f, f.maxHp * f.aug.healOnCast);
    if (f.aug.hasteOnCast) this.buffQuiet(f, 'haste', f.aug.hasteOnCast);
    this.setState(f, 'cast', kit.active.castTime);
    f.casting = 'active';
    this.emit({ type: 'skill', a: f.idx, kind: 'active', name: f.def.active.name });
    kit.active.cast(this, f, this.foeOf(f));
    for (const o of this.enemiesOf(f)) kitOf(o).onEnemyCast?.(this, o, f);
  }

  private skillPinned(target: Fighter) {
    return this.fighters.some(caster => this.alive(caster) && caster.kit.specialPinTarget === target.idx &&
      caster.kit.specialPinUntil > this.t && caster.def.id !== 'puppeteer' && this.battlefield(caster) === this.battlefield(target));
  }

  private canAiSpecial(f: Fighter) {
    return f.special === 'ready' && this.alive(f) && f.state !== 'stun' && f.state !== 'cast' &&
      !this.opts.manual?.includes(f.team) && !this.skillPinned(f) && !this.has(f, 'silence') &&
      (kitOf(f).special.canCast?.(this, f, this.foeOf(f)) ?? true);
  }

  tryAiSpecial(f: Fighter) {
    if (f.special !== 'ready') return false;
    const field = this.battlefield(f);
    if (this.t + 1e-9 < (this.aiSpecialNext[field] ?? 0) || !this.canAiSpecial(f)) return false;
    const readyAt = this.specialReadyAt[f.idx] ?? this.t;
    const waiting = this.fighters.some(other => {
      if (other === f || this.battlefield(other) !== field) return false;
      const otherReadyAt = this.specialReadyAt[other.idx] ?? this.t;
      return (otherReadyAt < readyAt || (otherReadyAt === readyAt && other.idx < f.idx)) && this.canAiSpecial(other);
    });
    if (waiting) return false;
    this.aiSpecialNext[field] = this.t + 1.5;
    this.castSpecial(f);
    return true;
  }

  castSpecial(f: Fighter) {
    const kit = kitOf(f);
    if (f.special !== 'ready' || f.state === 'stun' || !this.alive(f) || this.has(f, 'silence')) return;
    f.special = 'locked';
    f.rage = RAGE.max * f.aug.encore;
    f.stats.specials++;
    // Punch Card: a special starts a power shift
    if (f.aug.clockIn) this.applyStatus(f, { kind: 'empower', duration: 5, value: .25 }, f.idx);
    this.setState(f, 'cast', kit.special.castTime);
    f.casting = 'special';
    this.emit({ type: 'skill', a: f.idx, kind: 'special', name: f.def.special.name });
    const target = this.foeOf(f);
    const deployment = f.def.id === 'beekeeper' || f.def.id === 'zookeeper';
    const duration = deployment ? 1.25 : Math.min(1.5, Math.max(.58, kit.special.castTime));
    const pinsTarget = target && !KIT_TARGETED_SPECIALS.has(f.def.id);
    if (pinsTarget) {
      f.kit.specialPinTarget = target.idx;
      f.kit.specialPinUntil = this.t + duration;
      f.kit.specialLanded = 0;
    }
    const firstTimer = this.seq;
    kit.special.cast(this, f, target);
    if (pinsTarget && !kit.cinematicTick) {
      const authored = this.timers.reduce((at, timer) => timer.seq < firstTimer ? at : Math.max(at, timer.at), this.t + duration);
      const deadline = Math.min(this.t + Math.max(1.1, duration), authored);
      f.kit.specialPinUntil = deadline;
      this.afterCast(f, deadline - this.t, () => {
        // Range-limited specials can still confirm their primary target when the authored area misses.
        if (!f.kit.specialLanded && this.alive(target) && !this.untargetable(target)) {
          this.skillHit(f, target, 1.05, { sure: true, knock: 120 });
          this.fx('burst', f.idx, target.idx, target.x, target.y, 0, .2, f.def.accent);
        }
      });
    }
  }

  // ---------- per-tick ----------

  private updateTimers(f: Fighter) {
    f.attackCd = Math.max(0, f.attackCd - DT * this.rhythmOf(f));
    f.activeCd = Math.max(0, f.activeCd - DT);
    f.stateT += DT;
    if (f.guardRegenDelay > 0) f.guardRegenDelay -= DT;
    else f.guard = Math.min(C.guardMax, f.guard + C.guardRegen * f.aug.guardRegenMul * deviceGuardRegenMul(this, f) * DT);
    this.gainRage(f, RAGE.passive * DT);
    this.cardTimers(f);
    if (!this.alive(f)) return;

    for (const s of f.statuses) {
      s.remaining -= DT;
      if (s.kind === 'poison' || s.kind === 'burn' || s.kind === 'bleed') {
        s.tickTimer -= DT;
        if (s.tickTimer <= 0) {
          s.tickTimer += 0.5;
          const pctPerSec = s.kind === 'poison' ? 0.015 * s.stacks : s.kind === 'bleed' ? 0.012 * s.stacks : 0.02;
          const dmg = Math.max(1, Math.round(f.maxHp * pctPerSec * 0.5 * f.aug.dotTakenMul));
          this.emit({ type: 'dot', b: f.idx, kind: s.kind, dmg, src: s.sourceIdx });
          this.damage(f, dmg, s.sourceIdx);
          if (!this.alive(f)) return;
        }
      }
    }
    const before = f.statuses.length;
    f.statuses = f.statuses.filter((s) => s.remaining > 0);
    if (f.statuses.length !== before) kitOf(f).statusesChanged?.(this, f);
  }

  private updateState(f: Fighter) {
    switch (f.state) {
      case 'windup':
        if (f.stateT >= f.stateDur) {
          const tempo = kitOf(f).attackTempoMul?.(this, f) ?? 1;
          this.strike(f, false);
          if (f.state === 'windup') this.setState(f, 'recover', this.swingRecovery(f, f.def.recover / this.rhythmOf(f) / tempo));
          f.attackCd = f.def.attackCooldown / tempo;
        }
        break;
      case 'charge':
        // fully charged: hold the blow until the bounce brings the foe into reach (or it fizzles)
        if (f.stateT >= f.stateDur && (this.targetInReach(f, this.opts.manual?.includes(f.team) ? 1 : 1.1) || f.stateT >= f.stateDur + C.chargeHold)) {
          this.emit({ type: 'chargeRelease', a: f.idx });
          const tempo = kitOf(f).attackTempoMul?.(this, f) ?? 1;
          this.strike(f, true);
          if (f.state === 'charge') this.setState(f, 'recover', this.swingRecovery(f, C.heavyRecover / tempo));
          f.attackCd = f.def.attackCooldown / tempo;
        }
        break;
      case 'cast':
        kitOf(f).castTick?.(this, f, this.foeOf(f));
        if (f.state === 'cast' && f.stateT >= f.stateDur) this.setState(f, 'move');
        break;
      case 'recover':
        if (f.stateT >= f.stateDur) this.finishSwingRecovery(f);
        break;
      case 'stagger':
      case 'stun':
        if (f.stateT >= f.stateDur) this.setState(f, 'move');
        break;
    }
  }

  private swingRecovery(f: Fighter, regular: number) {
    return f.kit.followUpPhase === 1 ? followUpFor(f.def.id)!.delay : regular;
  }

  private trackFollowUp(a: Fighter, b: Fighter, trigger: FollowUpTrigger) {
    if (a.state !== 'windup' && a.state !== 'charge') return;
    const move = followUpFor(a.def.id);
    if (!move || move.trigger !== trigger || !this.alive(b)) return;
    const target = b.idx + 1;
    if (a.kit.followUpChainTarget !== target || this.t > (a.kit.followUpChainUntil ?? 0)) a.kit.followUpCount = 0;
    a.kit.followUpChainTarget = target;
    a.kit.followUpChainUntil = this.t + FOLLOW_UP_CHAIN_WINDOW;
    a.kit.followUpCount = (a.kit.followUpCount ?? 0) + 1;
    if (a.kit.followUpCount < move.hits) return;
    a.kit.followUpCount = 0;
    a.kit.followUpTarget = target;
    a.kit.followUpPhase = 1;
  }

  private finishSwingRecovery(f: Fighter) {
    const move = f.kit.followUpPhase === 1 ? followUpFor(f.def.id) : undefined;
    const target = move ? this.fighters[f.kit.followUpTarget - 1] : undefined;
    if (!move || !target || !this.alive(target) || this.untargetable(target) ||
        this.battlefield(f) !== this.battlefield(target) || this.has(f, 'disarm') ||
        this.has(f, 'charm') || kitOf(f).noSwing?.(this, f)) {
      this.setState(f, 'move');
      return;
    }
    this.setState(f, 'recover', move.recovery);
    f.kit.followUpPhase = 2;
    f.kit.followUpTarget = 0;
    this.note(f, move.name, f.def.accent);
    this.strike(f, false, { target, followUp: move });
  }

  /** Timed card effects: regeneration, Aegis shields, Lightning Rod strikes. */
  private cardTimers(f: Fighter) {
    const a = f.aug, S = f.augS;
    if (a.regen) {
      S.regenT = (S.regenT ?? 0) + DT;
      if (S.regenT >= 1) {
        S.regenT -= 1;
        this.heal(f, f.maxHp * a.regen);
      }
    }
    if (a.aegis) {
      S.aegisT = (S.aegisT ?? 0) + DT;
      if (S.aegisT >= 18) {
        S.aegisT = 0;
        this.applyStatus(f, { kind: 'shield', duration: 8, value: f.maxHp * a.aegis }, f.idx);
        this.cardProc(f, 'aegis', 'aegis');
      }
    }
    if (a.lightningRod) {
      S.rodT = (S.rodT ?? 0) + DT;
      const t = this.foeOf(f);
      if (S.rodT >= 7 && t && !this.untargetable(t)) {
        S.rodT = 0;
        this.fx('bolt', f.idx, t.idx, t.x, t.y);
        this.cardProc(f, 'lightningRod', 'lightning-rod', t.idx);
        this.skillHit(f, t, a.lightningRod, { knock: 120 });
      }
    }
  }

  /** Cruise speed for the current state: fighters never stop, they only slow down. */
  private cruise(f: Fighter) {
    let mul = 1;
    if (this.arenaFeatures.length && this.battlefield(f) === 0 && arenaSurface(this.arenaFeatures, f, 'sticky')) mul *= .55;
    const slow = f.statuses.find((x) => x.kind === 'slow');
    if (slow) mul *= 1 - slow.value;
    if (this.has(f, 'wet') && !kitOf(f).ignoresWetSlow) mul *= 0.85;
    if (this.has(f, 'light')) mul *= 1.2;
    if (this.has(f, 'haste')) mul *= 1.3;
    if (this.has(f, 'root')) mul *= 0.08;
    mul *= 1 + this.flowOf(f);
    const stateMul: Partial<Record<FighterState, number>> = {
      windup: 0.85, charge: 0.45, recover: 0.85, stagger: 0.5, stun: 0.2, cast: 0.6,
    };
    return f.def.speed * (stateMul[f.state] ?? 1) * mul * (kitOf(f).speedMul?.(this, f) ?? 1);
  }

  private traction(f: Fighter) {
    const wet = (f.kit.srRainUntil ?? 0) > this.t ? .55 : 1;
    return this.arenaFeatures.length && this.battlefield(f) === 0 && (arenaSurface(this.arenaFeatures, f, 'ice') || arenaSurface(this.arenaFeatures, f, 'spray')) ? wet * .2 : wet;
  }

  private relaxVelocity(f: Fighter) {
    let sp = dhypot(f.vx, f.vy);
    if (sp < 1) {
      const a = this.rng.range(0, Math.PI * 2);
      f.vx = dcos(a);
      f.vy = dsin(a);
      sp = 1;
    }
    const traction = this.traction(f);
    const k = 1 - dexp(-C.speedRelax * traction * DT);
    const ns = sp + (this.cruise(f) - sp) * k;
    f.vx = (f.vx / sp) * ns;
    f.vy = (f.vy / sp) * ns;
  }

  private move(f: Fighter) {
    if (this.skillPinned(f)) return;
    if (this.opts.manual?.includes(f.team)) {
      const state = this.manual.get(f.team);
      const steering = state && state.until >= this.tick && !['stun', 'stagger'].includes(f.state);
      const speed = this.cruise(f) * (this.opts.manualSpeed ?? 1);
      const traction = this.traction(f);
      const blend = Math.min(1, (steering ? 11 : 8) * traction * DT);
      f.vx += ((steering ? state.x * speed : 0) - f.vx) * blend;
      f.vy += ((steering ? state.y * speed : 0) - f.vy) * blend;
    } else {
      this.relaxVelocity(f);
    }
    // charm pulls toward the caster; confuse jerks the heading around
    const charm = this.status(f, 'charm');
    if (charm) {
      const c = this.fighters[charm.sourceIdx];
      const a = datan2(c.y - f.y, c.x - f.x);
      const v = dhypot(f.vx, f.vy);
      f.vx += (dcos(a) * v - f.vx) * 0.12;
      f.vy += (dsin(a) * v - f.vy) * 0.12;
    } else if (this.has(f, 'confuse') && this.rng.chance(0.05)) {
      const a = this.rng.range(0, Math.PI * 2), v = dhypot(f.vx, f.vy);
      f.vx = dcos(a) * v;
      f.vy = dsin(a) * v;
    }

    // the weapon tracks the target; slower while committed to a swing
    const tgt = this.foeOf(f);
    if (tgt && f.state !== 'stun' && f.state !== 'stagger') {
      const want = datan2(tgt.y - f.y, tgt.x - f.x);
      const turn = f.state === 'windup' || f.state === 'charge' || f.state === 'recover' ? 6 * DT : 14 * DT;
      const d = angleDiff(f.face, want);
      f.face += Math.max(-turn, Math.min(turn, d));
    }

    if (this.arenaFeatures.length && this.battlefield(f) === 0) {
      for (const feature of this.arenaFeatures) {
        if (feature.kind === 'gust' && feature.phase === 'active' && arenaContains(feature, f)) {
          f.vx += Math.sign(feature.x2! - feature.x) * 240 * DT / f.def.weight;
        }
      }
    }
    kitOf(f).beforeMove?.(this, f);
    f.x += f.vx * DT;
    f.y += f.vy * DT;

    // walls: reflect like a ball, with a little random spin so paths never repeat
    const r = f.def.radius;
    let nx = 0;
    let ny = 0;
    if (f.x < r) { f.x = r; nx = 1; }
    if (f.x > this.arenaSize - r) { f.x = this.arenaSize - r; nx = -1; }
    if (f.y < r) { f.y = r; ny = 1; }
    if (f.y > this.arenaSize - r) { f.y = this.arenaSize - r; ny = -1; }
    if (nx || ny) {
      const impact = Math.abs(nx * f.vx + ny * f.vy);
      if (nx && f.vx * nx < 0) f.vx = -f.vx;
      if (ny && f.vy * ny < 0) f.vy = -f.vy;
      const j = this.rng.range(-C.bounceJitter, C.bounceJitter);
      const c = dcos(j), s = dsin(j);
      const vx = f.vx * c - f.vy * s;
      const vy = f.vx * s + f.vy * c;
      if ((!nx || vx * nx > 0) && (!ny || vy * ny > 0)) {
        f.vx = vx;
        f.vy = vy;
      }
      // a slam needs knockback: a fighter cruising at its own speed (fast jobs with Haste or speed cards)
      // only bounces, instead of stunning and hurting itself on every wall
      if (impact > Math.max(C.wallSlamSpeed, this.cruise(f) * 1.1)) {
        const dmg = Math.round(f.maxHp * 0.025 + impact * 0.035);
        this.emit({ type: 'wallSlam', b: f.idx, dmg, x: f.x - nx * r, y: f.y - ny * r, nx, ny });
        this.damage(f, dmg, -1);
        if (this.alive(f)) this.applyStun(f, C.wallSlamStun);
      } else if (impact > 60) {
        this.emit({ type: 'bounce', a: f.idx, nx, ny, speed: impact, x: f.x - nx * r, y: f.y - ny * r });
      }
      if (f.aug.hasteOnBounce && impact > 60) this.buffQuiet(f, 'haste', f.aug.hasteOnBounce);
      if (impact > 60 && this.alive(f)) deviceWallBounce(this, f, f.x - nx * r, f.y - ny * r, nx, ny);
    }
  }

  /** Fighters bounce off solid hazards (the Builder's walls); hard impacts stun. */
  private collideSolids() {
    for (const h of this.hazards) {
      if (!h.solid || h.dead) continue;
      for (const f of this.fighters) {
        if (!this.alive(f) || this.skillPinned(f) || this.hidden(f) || this.battlefield(f) !== this.hazardBattlefield(h)) continue;
        const dx = f.x - h.x, dy = f.y - h.y;
        const d = dhypot(dx, dy) || 0.001;
        const min = h.r + f.def.radius;
        if (d >= min) continue;
        const nx = dx / d, ny = dy / d;
        f.x = h.x + nx * min;
        f.y = h.y + ny * min;
        const vn = f.vx * nx + f.vy * ny;
        if (vn < 0) {
          f.vx -= 2 * vn * nx;
          f.vy -= 2 * vn * ny;
          kitOf(this.fighters[h.owner]).onSolidHit?.(this, h, f, -vn);
        }
      }
    }
  }

  /** Hero objects that appear on an active solid map object are nudged just outside it. */
  private clearOfArena(h: Hazard) {
    for (const feature of this.arenaFeatures) {
      if (!solidArenaFeature(feature)) continue;
      const min = feature.radius + h.r;
      const dx = h.x - feature.x, dy = h.y - feature.y;
      const distance = dhypot(dx, dy);
      if (distance >= min) continue;
      const ux = distance > 0 ? dx / distance : feature.x > this.arenaSize / 2 ? -1 : 1;
      const uy = distance > 0 ? dy / distance : 0;
      h.x = Math.max(h.r, Math.min(this.arenaSize - h.r, feature.x + ux * min));
      h.y = Math.max(h.r, Math.min(this.arenaSize - h.r, feature.y + uy * min));
    }
  }

  private collideArena() {
    for (const feature of this.arenaFeatures) {
      if (!solidArenaFeature(feature)) continue;
      for (const f of this.fighters) {
        if (!this.alive(f) || this.skillPinned(f) || this.hidden(f) || this.battlefield(f) !== 0) continue;
        const min = feature.radius + f.def.radius;
        const dx = f.x - feature.x, dy = f.y - feature.y;
        const distance = dhypot(dx, dy);
        if (distance >= min) continue;
        const ux = distance > 0 ? dx / distance : Math.sign(f.px - feature.x) || (f.idx % 2 ? 1 : -1);
        const uy = distance > 0 ? dy / distance : 0;
        const r = f.def.radius;
        f.x = Math.max(r, Math.min(this.arenaSize - r, feature.x + ux * min));
        f.y = Math.max(r, Math.min(this.arenaSize - r, feature.y + uy * min));
        const incoming = f.vx * ux + f.vy * uy;
        if (incoming < 0) {
          f.vx -= incoming * ux * 2;
          f.vy -= incoming * uy * 2;
        }
      }
    }
  }

  /** Ball-to-ball collisions: separate, then elastic bounce weighted by fighter weight. */
  private collide() {
    const fs = this.fighters.filter((f) => this.alive(f) && !this.hidden(f));
    for (let i = 0; i < fs.length; i++) {
      for (let j = i + 1; j < fs.length; j++) {
        const a = fs[i], b = fs[j];
        if (this.battlefield(a) !== this.battlefield(b)) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = dhypot(dx, dy) || 0.001;
        const min = a.def.radius + b.def.radius;
        if (d >= min || this.skillPinned(a) || this.skillPinned(b)) continue;
        const nx = dx / d, ny = dy / d;
        const ma = a.def.weight, mb = b.def.weight;
        const push = min - d;
        a.x -= nx * push * (mb / (ma + mb));
        a.y -= ny * push * (mb / (ma + mb));
        b.x += nx * push * (ma / (ma + mb));
        b.y += ny * push * (ma / (ma + mb));
        for (const f of [a, b]) {
          const r = f.def.radius;
          f.x = Math.max(r, Math.min(this.arenaSize - r, f.x));
          f.y = Math.max(r, Math.min(this.arenaSize - r, f.y));
        }
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel >= 0) continue; // already separating
        const imp = (-(1 + C.bumpRestitution) * rel) / (1 / ma + 1 / mb);
        a.vx -= (imp / ma) * nx;
        a.vy -= (imp / ma) * ny;
        b.vx += (imp / mb) * nx;
        b.vy += (imp / mb) * ny;
        this.emit({ type: 'bump', a: a.idx, b: b.idx, x: a.x + nx * a.def.radius, y: a.y + ny * a.def.radius, force: -rel });
        kitOf(a).onBump?.(this, a, b, -rel);
        kitOf(b).onBump?.(this, b, a, -rel);
      }
    }
  }

  // ---------- combat ----------

  private hitPoint(a: { x: number; y: number }, b: Fighter) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = dhypot(dx, dy) || 0.001;
    const ux = dx / d, uy = dy / d;
    return { d, ux, uy, hx: b.x - ux * b.def.radius * 0.6, hy: b.y - uy * b.def.radius * 0.6 };
  }

  /** Aimed attacks hit the first reachable enemy or solid cover along their path. */
  private attackRay(a: Fighter, aim: { x: number; y: number } | undefined, rivals = this.enemiesOf(a), forced = false, reach = this.reachOf(a)) {
    const heading = aim ? datan2(aim.y - a.y, aim.x - a.x) : a.face;
    a.face = heading;
    const ux = dcos(heading), uy = dsin(heading);
    let length = reach;
    let puppet: Hazard | undefined;
    let target: Fighter | undefined;
    let cover = false;
    const contact = (x: number, y: number, radius: number) => {
      const dx = x - a.x, dy = y - a.y;
      const along = dx * ux + dy * uy;
      const cross = dx * uy - dy * ux;
      if (along < 0 || Math.abs(cross) > radius) return Infinity;
      return Math.max(0, along - Math.sqrt(Math.max(0, radius * radius - cross * cross)));
    };
    for (const hazard of this.hazards) {
      if (hazard.dead || this.hazardBattlefield(hazard) !== this.battlefield(a) ||
        (!hazard.solid && (forced || !this.enemySummon(a, hazard)))) continue;
      const d = contact(hazard.x, hazard.y, hazard.r);
      if (d > length) continue;
      length = d;
      cover = true;
      puppet = this.enemySummon(a, hazard) ? hazard : undefined;
    }
    if (this.arenaFeatures.length && this.battlefield(a) === 0) for (const feature of this.arenaFeatures) {
      if (feature.kind !== 'cover' || !solidArenaFeature(feature)) continue;
      const d = contact(feature.x, feature.y, feature.radius);
      if (d > length) continue;
      length = d;
      cover = true;
      puppet = undefined;
    }
    for (const rival of rivals) {
      if (this.untargetable(rival)) continue;
      const d = contact(rival.x, rival.y, rival.def.radius);
      if (d > length || (d === length && (cover || target))) continue;
      length = d;
      target = rival;
      puppet = undefined;
      cover = false;
    }
    return { target, puppet, path: { x: a.x + ux * length, y: a.y + uy * length, cover } };
  }

  /** Borrowed Will releases one basic attack in the announced direction. */
  forcedSwing(a: Fighter, target?: Fighter) {
    this.setState(a, 'recover', .21);
    this.strike(a, false, { target });
  }

  /** A basic attack or charge resolves through the existing combat table. */
  private strike(a: Fighter, heavy: boolean, forced?: { target?: Fighter; followUp?: HeroFollowUp }) {
    const followUp = forced?.followUp;
    a.stats.swings++;
    a.kit.weaponRelease = heavy ? 2 : 1;
    const kit = kitOf(a);
    if (!followUp) kit.onAttackRelease?.(this, a);
    const aim = forced ? forced.target : this.foeOf(a);
    const reach = this.reachOf(a) * (followUp?.reach ?? 1);
    const inMelee = !!aim && !this.untargetable(aim) && this.dist(a, aim) <= reach + aim.def.radius;
    const summon = forced ? undefined : this.summonInReach(a);
    const dogInFront = inMelee && summon?.kind === 'sr-bulldog' &&
      dhypot(summon.x - a.x, summon.y - a.y) - summon.r < this.dist(a, aim) - aim.def.radius &&
      dcos(datan2(summon.y - a.y, summon.x - a.x) - datan2(aim.y - a.y, aim.x - a.x)) >= .64;
    const nearbyPuppet = !inMelee || dogInFront ? summon : undefined;
    if (nearbyPuppet) a.face = datan2(nearbyPuppet.y - a.y, nearbyPuppet.x - a.x);
    const ray = rangedAttack(attackStyle(a.def.id).style)
      ? this.attackRay(a, nearbyPuppet ?? aim, forced ? aim ? [aim] : [] : undefined, !!forced, reach)
      : undefined;
    const b = ray ? ray.target : inMelee ? aim : undefined;
    const puppet = ray ? ray.puppet : nearbyPuppet;
    const inReach = !!b || !!puppet;
    this.emit(ray ? { type: 'swing', a: a.idx, heavy, inReach, path: ray.path } : { type: 'swing', a: a.idx, heavy, inReach });
    if (puppet) {
      // breakable kit objects (signal post, speakers) count hits instead of damage
      puppet.data.hp = Math.max(0, puppet.data.hp - (puppet.data.breakable ? 1 : this.atkOf(a) * (heavy ? a.def.chargeMult : 1)));
      if (puppet.kind === 'sr-bulldog') puppet.data.flinchUntil = this.t + .12;
      if (puppet.data.hp <= 0) {
        puppet.dead = true;
        const owner = this.fighters[puppet.owner];
        const collapse = puppet.kind === 'puppet'
          ? puppet.data.slot ? 'sr-puppet-blue-collapse' : 'sr-puppet-red-collapse'
          : `${puppet.kind}-collapse`;
        if (puppet.data.breakable) this.fx('burst', owner.idx, owner.idx, puppet.x, puppet.y, 0, .3, owner.def.accent);
        else this.fx('premium-active', owner.idx, owner.idx, puppet.x, puppet.y, 0, .3, owner.def.accent, collapse);
        this.emit({ type: 'hazard', action: 'expire', id: puppet.id, kind: puppet.kind, x: puppet.x, y: puppet.y });
      }
      return;
    }
    if (!b) return;

    const { d, ux, uy, hx, hy } = this.hitPoint(a, b);
    const helpless = b.state === 'stun' || b.state === 'stagger';
    const rng = this.rng;

    // 0. airborne (Pilot): the swing can't reach; that uses the airborne state up
    if (this.has(b, 'airborne')) {
      b.statuses = b.statuses.filter((x) => x.kind !== 'airborne');
      this.note(b, 'TOO HIGH!', 0xbfe8ff);
      this.emit({ type: 'miss', a: a.idx, b: b.idx, x: hx, y: hy });
      return;
    }

    // 0b. a kit object of the defender takes the swing instead (Drone Operator's Recall, Vesper's Constellation)
    if (kitOf(b).interceptSwing?.(this, b, a, !!ray)) {
      this.emit({ type: 'miss', a: a.idx, b: b.idx, x: hx, y: hy });
      return;
    }

    // 1. dodge: the foe hops aside (can't while helpless or planted in a charge); Light Feet sidesteps every Nth swing
    const sure = !followUp && !!kit.swingUndodgeable?.(this, a, b);
    if (!helpless && !sure && b.state !== 'charge' && b.aug.dodgeEvery) {
      b.augS.sidestep = (b.augS.sidestep ?? 0) + 1;
      if (b.augS.sidestep >= b.aug.dodgeEvery) {
        b.augS.sidestep = 0;
        this.cardProc(b, 'dodgeEvery', 'light-feet', a.idx);
        this.dodge(a, b, ux, uy);
        return;
      }
    }
    if (!helpless && !sure && b.state !== 'charge' && rng.chance(this.evasionOf(b))) {
      this.dodge(a, b, ux, uy);
      return;
    }

    // 2. miss: accuracy falls off toward the edge of reach
    const edge = Math.min(1, Math.max(0, (d - b.def.radius) / reach));
    const hitChance = (helpless ? 1 : this.accuracyOf(a)) * (1 - C.edgeMissPenalty * edge * edge);
    if (!rng.chance(hitChance)) {
      a.stats.misses++;
      this.emit({ type: 'miss', a: a.idx, b: b.idx, x: hx, y: hy });
      return;
    }

    // swing resources (Watch, prints, sugar, guaranteed crits) are only spent when the swing lands: block / parry restore them
    const kitBefore = { ...a.kit };
    const bonus = followUp?.power ?? kit.strikeBonus?.(this, a, b, heavy) ?? 1;
    let dmg = this.atkOf(a) * (heavy ? a.def.chargeMult : 1) * bonus * (100 / (100 + this.defOf(b))) * rng.range(0.92, 1.08);
    // Sharp Eye: every Nth basic attack that connects is a weak-spot crit
    let weakSpot = false;
    if (!followUp && a.aug.critEvery) {
      a.augS.weakSpot = (a.augS.weakSpot ?? 0) + 1;
      if (a.augS.weakSpot >= a.aug.critEvery) {
        a.augS.weakSpot = 0;
        weakSpot = true;
        this.cardProc(a, 'critEvery', 'sharp-eye', b.idx);
      }
    }
    const crit = !followUp && (weakSpot || !!kit.forceCrit?.(this, a, b) || rng.chance(this.critOf(a, b)));
    if (crit) dmg *= C.critMult + a.aug.critDmg + (weakSpot ? 1 : 0);
    // Running Shoes: the hit after a dash lands harder
    if (!followUp && a.augS.dashHit) {
      a.augS.dashHit = 0;
      dmg *= 1.5;
    }

    dmg = braceDeviceHit(this, b, dmg * deviceStrikeMul(this, a));

    // 3. block: charge beats block (guard break); otherwise parry or guard
    const canBlock = !helpless && b.state !== 'charge' && (followUp || !kit.swingUnblockable?.(this, a, b));
    if (canBlock && rng.chance(b.def.blockChance + b.aug.block + (kitOf(b).blockBonus ?? 0))) {
      b.guardRegenDelay = C.guardRegenDelay;
      if (b.aug.counter) b.augS.counter = 1;
      if (heavy) {
        this.guardBreak(a, b, dmg * 0.5, crit, hx, hy, ux, uy);
        kit.onLanded?.(this, a, b, false);
        if (!forced) this.trackFollowUp(a, b, 'charged');
        return;
      }
      if (rng.chance(b.def.parryShare * (kitOf(b).parryMul ?? 1))) {
        Object.assign(a.kit, kitBefore);
        b.stats.parries++;
        kitOf(b).onParryOrDodge?.(this, b);
        b.guard = Math.min(C.guardMax, b.guard + 10);
        this.setState(a, 'stagger', C.parryStagger);
        a.vx -= ux * 260;
        a.vy -= uy * 260;
        this.emit({ type: 'parry', a: a.idx, b: b.idx, x: hx, y: hy });
        return;
      }
      b.guard -= followUp ? 12 : C.guardPerBlock + (kit.guardDamageBonus?.(this, a) ?? 0);
      if (b.guard <= 0) {
        this.guardBreak(a, b, dmg * C.blockChip, crit, hx, hy, ux, uy);
        if (!followUp) kit.onLanded?.(this, a, b, false);
        if (!forced) this.trackFollowUp(a, b, 'blocked');
        return;
      }
      Object.assign(a.kit, kitBefore);
      b.stats.blocks++;
      kitOf(b).onBlock?.(this, b);
      const chip = Math.max(1, Math.round(dmg * C.blockChip));
      this.emit({ type: 'blocked', a: a.idx, b: b.idx, dmg: chip, x: hx, y: hy });
      a.stats.damageDealt += chip;
      this.attackDamage(a, b, chip);
      b.vx += (ux * 140 * deviceKnockMul(this, b)) / b.def.weight;
      b.vy += (uy * 140 * deviceKnockMul(this, b)) / b.def.weight;
      if (!followUp) kit.onLanded?.(this, a, b, true);
      if (!forced) this.trackFollowUp(a, b, 'blocked');
      return;
    }

    if (followUp) {
      const knock = followUp.finish === 'push' ? 255 : followUp.finish === 'pull' ? -135 : 80;
      this.dealHit(a, b, Math.round(dmg), false, false, false, hx, hy, ux, uy, knock);
      if (followUp.finish === 'heal') this.heal(a, a.maxHp * .015);
      if (!this.alive(b)) return;
      switch (followUp.finish) {
        case 'guard': b.guard = Math.max(0, b.guard - 12); b.guardRegenDelay = C.guardRegenDelay; break;
        case 'slow': this.applyStatus(b, { kind: 'slow', duration: .65, value: .15 }, a.idx); break;
        case 'weaken': this.applyStatus(b, { kind: 'weaken', duration: .75, value: .12 }, a.idx); break;
        case 'wet': case 'bleed': case 'blind': case 'mark':
          this.applyStatus(b, { kind: followUp.finish, duration: followUp.finish === 'blind' ? .55 : 1.15 }, a.idx);
          break;
      }
      return;
    }

    // 4. clean hit (cards: Counter Clerk's riposte, Combo Breaker's every-Nth blow)
    let combo = false;
    if (a.augS.counter) {
      dmg *= 1 + a.aug.counter;
      a.augS.counter = 0;
    }
    if (a.aug.comboEvery) {
      a.augS.combo = (a.augS.combo ?? 0) + 1;
      if (a.augS.combo % a.aug.comboEvery === 0) {
        dmg *= 1.6;
        combo = true;
        this.cardProc(a, 'comboEvery', 'combo-breaker', b.idx);
      }
    }
    a.kit.lastSwingDmg = Math.round(dmg);
    a.kit.lastSwingAt = this.t;
    this.dealHit(a, b, Math.round(dmg), crit, heavy || combo, false, hx, hy, ux, uy, heavy || combo ? C.knockHeavy : C.knockBasic);
    if (!this.alive(b)) return;
    if (a.aug.poisonChance && rng.chance(a.aug.poisonChance)) this.applyStatus(b, { kind: 'poison', duration: 4, stacks: 1 }, a.idx);
    if (a.aug.chain && rng.chance(a.aug.chain)) {
      this.cardProc(a, 'chain', 'chain-reaction', b.idx);
      for (const e of this.enemiesOf(a)) {
        this.fx('zap', a.idx, e.idx, e.x, e.y);
        this.skillHit(a, e, 0.45, { canCrit: false, knock: 60 });
      }
      if (!this.alive(b)) return;
    }
    if (b.state === 'charge') {
      // attack beats charge
      a.stats.interrupts++;
      this.setState(b, 'stagger', C.interruptStagger);
      this.emit({ type: 'interrupt', a: a.idx, b: b.idx });
    } else if (b.state !== 'stun' && b.state !== 'cast' && !this.armored(b)) {
      // flinch cancels a light wind-up; heavy fighters (poise) swing through basic hits
      const poise = !heavy && b.def.weight >= C.poiseWeight && b.state === 'windup';
      if (!poise && !this.breakFree(b, a.idx)) this.setState(b, 'stagger', heavy ? C.heavyFlinch : C.flinch);
    }
    const apply = heavy ? a.def.onCharge : a.def.onHit;
    if (apply && rng.chance(apply.chance ?? 1)) this.applyStatus(b, apply, a.idx);
    kit.onLanded?.(this, a, b, false);
    if (!forced) this.trackFollowUp(a, b, heavy ? 'charged' : 'clean');
  }

  private dodge(a: Fighter, b: Fighter, ux: number, uy: number) {
    b.stats.dodges++;
    kitOf(b).onParryOrDodge?.(this, b);
    const side = this.rng.chance(0.5) ? 1 : -1;
    b.vx += -uy * side * C.dodgeHop;
    b.vy += ux * side * C.dodgeHop;
    this.emit({ type: 'dodge', a: a.idx, b: b.idx, dx: -uy * side, dy: ux * side });
    kitOf(b).onDodge?.(this, b, a);
  }

  skillDodged(a: Fighter, b: Fighter, from: { x: number; y: number } = a): boolean {
    if (b.state === 'stun' || b.state === 'stagger' || b.state === 'charge' || !this.rng.chance(this.evasionOf(b))) return false;
    const { ux, uy } = this.hitPoint(from, b);
    this.dodge(a, b, ux, uy);
    return true;
  }

  /**
   * Skill damage used by kits. Range checks live with the move, and guard and evasion are opt-in.
   */
  skillHit(a: Fighter, b: Fighter, pct: number, opts: SkillHitOpts = {}): boolean {
    if (!this.alive(b) || !this.alive(a) || this.untargetable(b) || this.battlefield(b) !== this.battlefield(a)) return false;
    const { ux, uy, hx, hy } = this.hitPoint(opts.from ?? a, b);
    const device = opts.source === 'device';
    const special = a.kit.specialPinTarget === b.idx && a.kit.specialPinUntil + DT >= this.t;
    if (device && opts.dodgeable && this.skillDodged(a, b, opts.from)) return false;
    if (!device && special) a.kit.specialLanded = 1;
    const def = this.defOf(b) * (1 - (opts.pierce ?? 0));
    const power = opts.summonAttack ?? this.atkOf(a, device ? a.def.atk : a.def.skillAtk, !device);
    let dmg = power * pct * (100 / (100 + def)) * this.rng.range(0.95, 1.05);
    // chip damage (turret ticks, zone pulses, echoes, beats) is not a "hero skill hit": it never spends Hard Hat or Objection
    if (!device) {
      this.skillChip = !!opts.tick;
      dmg *= kitOf(b).skillTakenMul?.(this, b, a) ?? 1;
      if (!this.skillChip && !opts.sure && kitOf(b).mitigateSkill?.(this, b, a)) dmg *= .55;
    }
    const crit = !!opts.crit || (opts.canCrit !== false && this.rng.chance(this.critOf(a)));
    if (crit) dmg *= C.critMult + a.aug.critDmg;
    const scale = device && this.opts.gachaFormat === 'tag' ? TAG_TOOL : 1;
    if (device) dmg *= (a.aug.deviceDmg ?? 1) * scale;
    else if (opts.summonAttack === undefined) dmg *= 1 + a.aug.skillDmg;
    if (opts.dodgeable) dmg = braceDeviceHit(this, b, dmg);
    const dir = opts.dir ?? { x: ux, y: uy };
    this.dealHit(a, b, Math.round(dmg), crit, pct >= 2, !device, hx, hy, dir.x, dir.y, (opts.knock ?? (device ? 60 : 220)) * scale, device);
    if (!this.alive(b)) return true;
    if (!device && b.state === 'charge') {
      a.stats.interrupts++;
      this.setState(b, 'stagger', C.interruptStagger);
      this.emit({ type: 'interrupt', a: a.idx, b: b.idx });
    }
    for (const s of opts.statuses ?? []) {
      if (s.chance === undefined || this.rng.chance(s.chance)) this.applyStatus(b, s, a.idx);
    }
    if (crit) opts.onCrit?.();
    if (opts.stun) this.applyStun(b, opts.stun, a.idx);
    return true;
  }

  private guardBreak(a: Fighter, b: Fighter, dmg: number, crit: boolean, x: number, y: number, ux: number, uy: number) {
    b.guard = 0;
    a.stats.guardBreaks++;
    this.emit({ type: 'guardBreak', a: a.idx, b: b.idx, x, y });
    this.dealHit(a, b, Math.round(dmg), crit, true, false, x, y, ux, uy, C.knockHeavy);
    if (this.alive(b)) {
      // guard break always stuns fully (not reduced by diminishing returns)
      this.setState(b, 'stun', C.guardBreakStun);
      this.emit({ type: 'status', b: b.idx, kind: 'stun', stacks: 1 });
    }
  }

  /** Overtime ramp: +25% damage for every 10 s past the overtime mark. */
  private otMul() {
    return this.overtime ? 1 + ((this.t - this.overtimeAt!) / 10) * 0.25 : 1;
  }

  private dealHit(a: Fighter, b: Fighter, dmg: number, crit: boolean, heavy: boolean, skill: boolean, x: number, y: number, ux: number, uy: number, knock: number, device = false) {
    dmg = Math.round(dmg * this.otMul());
    if (this.has(b, 'sleep')) {
      // the hit that wakes a sleeper lands harder
      dmg = Math.round(dmg * 1.5);
      b.statuses = b.statuses.filter((s) => s.kind !== 'sleep');
      if (b.state === 'stun') this.setState(b, 'move');
      this.note(b, 'WAKE-UP CALL', 0xffffff);
    }
    if (this.has(b, 'mark')) dmg = Math.round(dmg * (kitOf(a).markBonus ?? 1) * deviceMarkMul(this, b));
    if (a.aug.executioner && b.hp < b.maxHp * 0.3) dmg = Math.round(dmg * (1 + a.aug.executioner));
    // Hard Hat: the first hit every few seconds glances off
    if (b.aug.clangEvery && dmg > 0 && this.t + 1e-9 >= (b.augS.clangAt ?? 0)) {
      b.augS.clangAt = this.t + b.aug.clangEvery;
      dmg = Math.round(dmg * .3);
      this.cardProc(b, 'clangEvery', 'hard-hat', a.idx);
    }
    if (crit && !skill && !device) kitOf(a).onCrit?.(this, a, b);
    a.stats.hits++;
    if (crit) a.stats.crits++;
    a.stats.damageDealt += dmg;
    this.emit({ type: 'hit', a: a.idx, b: b.idx, dmg, crit, heavy, skill, x, y, dx: ux, dy: uy, ...(device ? { source: 'device' } : {}) });
    const impulse = (knock * (crit ? 1.3 : 1) * (b.kit.srOrbit ? 1.32 : 1) * deviceKnockMul(this, b)) / b.def.weight;
    const kb = impulse * (kitOf(b).knockMul?.(this, b, impulse) ?? 1);
    if (!this.armored(b) && !this.has(b, 'root')) {
      b.vx += ux * kb;
      b.vy += uy * kb;
      if (kb > 0) kitOf(b).onDisplaced?.(this, b, ux * kb, uy * kb);
    }
    if (b.aug.grudge) b.augS.grudge = (b.augS.grudge ?? 0) + 1;
    const lost = this.attackDamage(a, b, dmg, device ? .5 : 1);
    if (device) a.stats.deviceDamage += lost;
    const steal = device ? .5 : 1;
    if (kitOf(a).lifesteal) this.heal(a, dmg * (kitOf(a).lifesteal!(this, a)) * steal);
    if (a.aug.lifesteal) this.heal(a, dmg * a.aug.lifesteal * steal);
    if (crit && a.aug.healOnCrit) this.heal(a, a.maxHp * a.aug.healOnCrit);
    if (crit && a.aug.burnOnCrit && this.alive(b)) this.applyStatus(b, { kind: 'burn', duration: a.aug.burnOnCrit }, a.idx);
    // Spiky Uniform / Reflective Vest send part of it back
    const back = device ? 0 : skill ? b.aug.reflectSkill : b.aug.thorns;
    if (back && a !== b && this.alive(a)) this.damage(a, Math.round(dmg * back), b.idx);
  }

  /** Damage that ignores DEF (Foreclosure, Debt). Still respects shields and invulnerability. */
  trueDamage(a: Fighter, b: Fighter, amount: number) {
    if (!this.alive(b) || this.untargetable(b)) return;
    const { ux, uy, hx, hy } = this.hitPoint(a, b);
    this.dealHit(a, b, Math.round(amount), false, amount > b.maxHp * 0.15, true, hx, hy, ux, uy, 200);
  }

  damage(f: Fighter, dmg: number, source: number, attack = false, rageScale = 1): number {
    if (!this.alive(f)) return 0;
    if (this.has(f, 'invuln') || f.kit.ssrSubmerged) return 0;
    const sh = this.status(f, 'shield');
    if (sh && dmg > 0) {
      const take = Math.min(sh.value, dmg);
      sh.value -= take;
      dmg -= take;
      this.emit({ type: 'shieldHit', b: f.idx, absorbed: Math.round(take) });
      if (sh.value <= 0) {
        f.statuses = f.statuses.filter((s) => s !== sh);
        deviceShieldBroke(this, f);
      }
      if (dmg <= 0) return 0;
    }
    dmg *= kitOf(f).damageTakenMul?.(this, f) ?? 1;
    if (attack && (f.kit.srXrayUntil ?? 0) > this.t) dmg *= 1.12;
    const previous = f.hp;
    f.hp -= dmg;
    if (this.has(f, 'lifeSupport') && f.hp < 1) f.hp = 1;
    kitOf(f).onDamaged?.(this, f, dmg);
    const lost = Math.max(0, previous - Math.max(0, f.hp));
    if (attack) this.gainRage(f, (lost / f.maxHp) * RAGE.taken * rageScale);
    this.finishDamage(f, source);
    return lost;
  }

  private attackDamage(a: Fighter, b: Fighter, amount: number, rageScale = 1) {
    const lost = this.damage(b, amount, a.idx, true, rageScale);
    if (lost > 0 && a !== b) this.gainRage(a, (lost / b.maxHp) * RAGE.dealt * rageScale);
    return lost;
  }

  private finishDamage(f: Fighter, source: number) {
    if (f.hp <= 0 && (kitOf(f).saveLethal?.(this, f) || this.saveFromKO(f))) return;
    if (f.hp > 0 && f.aug.secondWind && !f.augS.secondWind && f.hp <= f.maxHp * 0.25) {
      f.augS.secondWind = 1;
      this.cardProc(f, 'secondWind', 'second-wind');
      this.heal(f, f.maxHp * f.aug.secondWind);
    }
    if (f.hp <= 0) {
      f.hp = 0;
      this.setState(f, 'ko');
      f.statuses = [];
      f.special = 'locked';
      f.rage = 0;
      // a knocked-out fighter's own hazards (zones, walls, turrets, crops, summons) end with them
      for (const h of this.hazards) {
        if (h.owner !== f.idx || h.dead) continue;
        h.dead = true;
        this.emit({ type: 'hazard', action: 'expire', id: h.id, kind: h.kind, x: h.x, y: h.y });
      }
      this.emit(source !== f.idx && this.fighters[source]
        ? { type: 'ko', b: f.idx, by: source }
        : { type: 'ko', b: f.idx });
      return;
    }
  }

  /** Golden Parachute / Phoenix: a once-per-fight escape from a knockout. */
  private saveFromKO(f: Fighter) {
    if (f.aug.parachute && !f.augS.parachute) {
      f.augS.parachute = 1;
      f.hp = 1;
      this.applyStatus(f, { kind: 'invuln', duration: 2 }, f.idx);
      this.cardProc(f, 'parachute', 'golden-parachute');
      return true;
    }
    if (f.aug.phoenix && !f.augS.phoenix) {
      f.augS.phoenix = 1;
      f.hp = 1;
      this.applyStatus(f, { kind: 'invuln', duration: 1.5 }, f.idx);
      this.cardProc(f, 'phoenix', 'phoenix');
      this.fx('explosion', f.idx, f.idx, f.x, f.y, 0, 0, 0xff8a2a, 'fire');
      for (const e of this.enemiesOf(f)) if (this.dist(f, e) < 170) this.skillHit(f, e, 0.8, { canCrit: false, knock: 320 });
      this.after(1.5, () => this.alive(f) && this.heal(f, f.maxHp * f.aug.phoenix));
      return true;
    }
    return false;
  }

  heal(f: Fighter, amount: number) {
    if (!this.alive(f)) return;
    const amt = Math.round(Math.min(amount * (this.has(f, 'burn') ? 0.7 : 1) * (kitOf(f).healMul ?? 1) * (this.overtime ? (this.fighters.some((m) => m.team === f.team && hasSig(m, 'sanctuary')) ? 0.5 : 0.4) : 1), f.maxHp - f.hp));
    if (amt <= 0) return;
    f.hp += amt;
    f.stats.healing += amt;
    this.emit({ type: 'heal', b: f.idx, amount: amt });
  }

  cleanse(f: Fighter) {
    const had = f.statuses.some((s) => DEBUFFS.includes(s.kind));
    f.statuses = f.statuses.filter((s) => !DEBUFFS.includes(s.kind));
    if (had) this.emit({ type: 'cleanse', b: f.idx });
  }

  dispel(f: Fighter) {
    f.statuses = f.statuses.filter((s) => !BUFFS.includes(s.kind));
  }

  applyStatus(b: Fighter, s: StatusApply, src: number) {
    if (!this.alive(b)) return;
    const kind: StatusKind = s.kind;
    const crowdControl = CC.includes(kind);
    if (kitOf(b).immune?.includes(kind) || (crowdControl && (this.armored(b) || deviceCcImmune(this, b)))) {
      this.note(b, 'IMMUNE', 0xffffff);
      return;
    }
    if ((crowdControl || kind === 'slow') && this.breakFree(b, src)) return;
    if (crowdControl) {
      const durationMul = (this.fighters[src]?.aug.ccPower ?? 1) * b.aug.ccMul * deviceCcMul(this, b);
      if (durationMul !== 1) s = { ...s, duration: s.duration * durationMul };
    }
    if (kind === 'sleep') {
      // sleep = a stun that breaks on damage (no diminishing returns on the status itself)
      this.setState(b, 'stun', s.duration);
    }
    // elemental rules: wet puts out burn, burn can't take hold on a wet target
    if (kind === 'burn' && this.has(b, 'wet')) {
      this.note(b, 'FIZZLE', 0x9fd8ff);
      return;
    }
    if (kind === 'wet') b.statuses = b.statuses.filter((x) => x.kind !== 'burn');
    const existing = b.statuses.find((x) => x.kind === kind);
    if (existing) {
      existing.remaining = Math.max(existing.remaining, s.duration);
      if (kind === 'poison') existing.stacks = Math.min(5, existing.stacks + (s.stacks ?? 1));
      if (kind === 'bleed') existing.stacks = Math.min(3, existing.stacks + (s.stacks ?? 1));
      if (kind === 'slow' || kind === 'weaken' || kind === 'armorBreak' || kind === 'empower') existing.value = Math.max(existing.value, s.value ?? 0.3);
      if (kind === 'shield') existing.value += s.value ?? 0;
    } else {
      b.statuses.push({ kind, remaining: s.duration, stacks: s.stacks ?? 1, tickTimer: 0.5, value: s.value ?? 0.3, sourceIdx: src });
    }
    const st = b.statuses.find((x) => x.kind === kind)!;
    this.emit({ type: 'status', b: b.idx, kind, stacks: st.stacks });
    if (crowdControl || kind === 'slow') this.gripStrike(b, src);
  }

  /** Hard CC with diminishing returns: 100% → 50% → 25% within the CC window. */
  applyStun(f: Fighter, dur: number, src?: number) {
    if (!this.alive(f)) return;
    if (this.armored(f) || this.has(f, 'invuln') || deviceCcImmune(this, f)) {
      this.note(f, 'IMMUNE', 0xffffff);
      return;
    }
    if (this.breakFree(f, src)) return;
    f.ccHistory = f.ccHistory.filter((t) => this.t - t < C.ccWindow);
    const mult = [1, 0.5, 0.25][Math.min(2, f.ccHistory.length)] * f.aug.ccMul * deviceCcMul(this, f) * (src === undefined ? 1 : (this.fighters[src]?.aug.ccPower ?? 1));
    f.ccHistory.push(this.t);
    this.setState(f, 'stun', dur * mult);
    this.emit({ type: 'status', b: f.idx, kind: 'stun', stacks: 1 });
    this.gripStrike(f, src);
  }

  /** Short interrupt that is not hard CC (no diminishing returns). */
  stagger(f: Fighter, dur: number, src?: number) {
    if (!this.alive(f) || f.state === 'stun' || this.armored(f) || deviceCcImmune(this, f) || this.breakFree(f, src)) return;
    this.setState(f, 'stagger', dur);
  }

  private checkEnd() {
    if (this.over) return;
    const sides = this.livingSides();
    if (sides.length < 2) {
      this.over = true;
      this.winner = sides[0] ?? -1;
      this.emit({ type: 'end', winner: this.winner, reason: 'ko' });
      return;
    }
    if (this.t >= this.timeLimit) {
      let bestHp = -Infinity;
      let winner: BattleSide | -1 = -1;
      for (const side of sides) {
        const fighters = this.fighters.filter((f) => f.team === side);
        const hp = fighters.reduce((sum, f) => sum + f.hp / f.maxHp, 0) / fighters.length;
        if (hp > bestHp) {
          bestHp = hp;
          winner = side;
        } else if (hp === bestHp) winner = -1;
      }
      this.over = true;
      this.winner = winner;
      this.emit({ type: 'end', winner, reason: 'time' });
    }
  }
}
