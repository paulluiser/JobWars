import { FrameBlend, playbackRate, type OfflineSpeed } from './render/playback';
import { FramePacer } from './render/pacing';
import { pilotCastPose } from './sim/pilotMoves';
import { redoCueName, redoKitKey } from './render/redoKit';
import { laneVehicleArt, truckArt } from './render/vehicleArt';
import { srStrikeWarning } from './sim/kitsSrForms';
import { srVariant } from './render/srArt';
import { COMMON_MOTIFS, PREMIUM_MOTIFS } from './render/skillMotifs';
import { MANUAL_INPUT_INTERVAL_MS, type ManualInput } from './sim/manual';
import { PvpChat } from './ui/pvpChat';
import { ManualControls } from './ui/manualControls';
import { STATUS_EFFECTS, statusInfo } from './ui/combatStatus';
import type { DamageSource } from './render/fx';
import { Sfx } from './audio/sfx';
import { ROSTER, byId } from './data/roster';
import { ARENA_NAMES, DEFAULT_ARENA, MATCH_ARENA_SIZE, MANUAL_ARENA_SIZE, isArenaId, randomArena, resolveMatchArena, storyArena, type ArenaId, type ArenaChoice } from './data/arenas';
import { ARENA_TRAITS } from './data/arenaTraits';
import { COMBAT_PACE, DT } from './sim/constants';
import { devMode } from './dev/devMode';
import { captureMatch } from './dev/matchCapture';
import { logInput, makeRecipe, RecipeRunner, type ReplayRecipe } from './dev/replayRecipe';
import { Sim, type SimOpts } from './sim/sim';
import type { BattleSide, FighterDef, SimEvent, Team } from './sim/types';
import { CARD_BY_ID, type Card } from './data/cardsLegacy';
import { FAMILY_BY_ID, TOOLS, type FamilyCard } from './data/cardFamilies';
import { gachaFormat, gachaOpts, goldenDraft, loadoutFromCards, type Pick } from './modes/gacha';
import { REVAMP, cpuPick, loadoutOf, offersFor, rerollsFor } from './modes/gachaDraft';
import { gachaOpts as legacyOpts, cpuPick as legacyCpu, offersFor as legacyOffers } from './modes/gachaLegacy';
import { DraftOverlay, LiveDraftTray, buffPanelHtml } from './ui/cards';
import { feelOn, impactKind } from './render/feel';
import { queueTime, renderHeroLibrary, renderLevel, renderMenu, renderPvp, renderPvpPick, renderRoyaleLobby, renderStoryMap, SHOW_MANUAL_MODE_CHOICES, storyResultHtml, type HeroPreview, type PvpView } from './ui/menu';
import { PVP_MODES, PvpSession, type Msg, type PvpMode } from './net/pvp';
import { clearSavedRoom, RoomClient, roomService, savedRoom } from './net/roomClient';
import { roomCheckpoint, roomFrameAlpha, roomSimulation, stepRoom, targetTick } from './net/roomSim';
import { normalizeDisplayName, type RoomView } from './net/roomWire';
import { isRankedPvp, loadProfile, recordResult, roomMatchId, tierOf, type RatingChange, type ReportRating } from './modes/mmr';
import { LEVELS, isOpen, judge, loadProgress, saveProgress, type Level } from './modes/story';
import { TEAM_COLORS, castColor } from './render/fighterView';
import { attackStyle } from './data/attackStyles';
import { castEffectFor, skillArtKey } from './render/skillSheet';
import { charArt, combatArtKey, loadArt, posterUrl, propTex, redoFxKey } from './render/art';
import { DEPTH } from './render/depth';
import { Juice } from './render/juice';
import { Scene, type Layout } from './render/scene';
import { Cutscene, CUTSCENE_DUR, specialPresentation, type CutsceneMode } from './ui/cutscene';
import { Hud } from './ui/hud';
import { randomJobs, renderResults, renderSelect, setMode, type Mode, type SelectResult, type SelectState } from './ui/screens';
import { showArenaSelect } from './ui/arenaSelect';
import { renderBracket } from './ui/bracket';
import { CardLedger, type CardCallout } from './ui/cardLedger';
import { Intro, INTRO_DUR } from './ui/intro';
import { TitleScreen } from './ui/title';
import { champion, createTournament, decide, describe, nextMatch, report, roundName, simulate, type Entry, type Format, type Tournament } from './modes/tournament';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const TEAM_HEX = TEAM_COLORS.map(hex);
const HEIGHT = 55; // body-centre height above the feet, in world px

/** Who makes a side's choices (Gacha card picks): you, the CPU, or the other player online. */
export type Side = 'human' | 'cpu' | 'remote';

/** What kind of match is being played; everything mode-specific hangs off this. */
export interface MatchSpec {
  kind: 'cpu' | 'pvp' | 'story' | 'tourney';
  gacha: boolean;
  control: [Side, Side];
  arena?: ArenaChoice;
  names?: string[];
  localSide?: BattleSide;
  /** extra sim options (Story: boss HP, time limits, enemy's starting cards) */
  extra?: Partial<SimOpts>;
  /** cards a side starts with on top of its draft (Story) */
  startCards?: [string[], string[]];
  /** the draft and pacing recorded in a share link */
  sharedDraft?: { log: Pick[]; legacy: boolean; contextual?: boolean; families?: boolean };
  /** how many of the picks fight for Blue (default: half). Story handicaps are 1 vs 2. */
  blue?: number;
  /** the other player's picks (online PvP) */
  cpuDraftSkill?: 'random' | 'smart';
  remote?: {
    pick(team: Team, pick: number, offers: (reroll: number) => Card[]): Promise<string>;
    send(team: Team, pick: number, reroll: number, id: string): void;
  };
  /** called once when the fight is decided (Story progress, PvP MMR) */
  onEnd?: (sim: Sim) => void;
  /** replaces the standard match report (Story's result card) */
  result?: () => string;
  /** results-screen buttons for this mode (defaults: Rematch / Replay / Share / Change) */
  resultActions?: string;
}

const ROOM_RESULTS = '<button class="primary" data-act="pvprematch">Rematch</button><button data-act="share">Share this fight</button><button data-act="pvpchat">Chat</button><button data-act="pvpleave">Leave</button>';
const DISPLAY_NAME_KEY = 'pvpDisplayName';
const ROYALE_RESULTS = '<button class="primary" data-act="pvprematch">Rematch</button><button data-act="pvpchat">Chat</button><button data-act="pvpleave">Leave</button>';
interface RoomRun {
  match: number;
  draft: number;
  waitingSince?: number;
  report: string;
  repair: string;
  blocked: boolean;
  shownResult: boolean;
  fightBuilt: boolean;
  rematchPending?: boolean;
  manualInputsSeen?: number;
}

const CLASSIC: MatchSpec = { kind: 'cpu', gacha: false, control: ['cpu', 'cpu'] };

export class Game {
  juice = new Juice();
  scene = new Scene(this.juice);
  sfx = new Sfx();
  hud = new Hud();
  chat!: PvpChat;
  private manualControls!: ManualControls;
  private lastManualInput: ManualInput = { x: 0, y: 0, buttons: 0 };
  private lastManualSent = -Infinity;

  get manualBattle() { return !!this.sim?.opts.manual; }
  manualKey(event: KeyboardEvent, down: boolean) { return this.manualControls?.key(event, down); }
  cutscene!: Cutscene;
  cutMode: CutsceneMode = 'full';
  sim!: Sim;
  seed = 1;
  speed: OfflineSpeed = 1;
  private readonly frameBlend = new FrameBlend();
  /** smooths hitches and slow-motion exits so the fight never jumps forward in one frame */
  private readonly pacer = new FramePacer();
  get canSetOfflineSpeed() { return !this.roomLink && this.spec.kind !== 'pvp'; }
  paused = false;
  started = false;
  /** 1v1: [blue, red]; Tag Team: [blue, blue, red, red] */
  picks: FighterDef[] = [ROSTER[0], ROSTER[1]];
  mode: Mode = 'duel';
  tourney: Tournament | null = null;
  /** the bracket match being watched, if any */
  private match: { r: number; i: number; seed: number } | null = null;
  private tEntries: Entry[] = [];
  private select!: SelectState;
  private urlSeed: number | null = null;
  private acc = 0;
  private heartT = 0;
  private endT = -1;
  private cutT = 0;
  private pending: SimEvent[] = [];
  /** pre-fight VS splash: time is held while it plays */
  private introT = 0;
  /** how long the end of the VS splash has waited for the fight's textures to reach the GPU */
  private introHold = 0;
  private intro!: Intro;
  /** KO replay: the last seconds before the final blow, re-simulated from the seed */
  replaying = false;
  /** last time (sim seconds) a buff/debuff pop showed, per target × effect */
  private statusPopAt = new Map<number, number>();
  private replayed = false;
  private ko: { tick: number; victim: number; killer: number } | null = null;
  private lastTick = -1;
  private panel = document.querySelector('#panel') as HTMLElement;
  /** the current match's mode, controllers and hooks */
  spec: MatchSpec = CLASSIC;
  /** Gacha: every pick so far (replays and share links re-apply them) */
  draftLog: Pick[] = [];
  /** picks loaded from a share link: used instead of asking anyone */
  private drafting = false;
  draft!: DraftOverlay;
  /** game-feel pass: which special cast already showed its impact frame, per fighter */
  private specialFrames = new Map<number, number>();
  /** whether a person picked in the last draft round (plays the exit and the resume beat) */
  private lastDraftHuman = false;
  liveDraft!: LiveDraftTray;
  title!: TitleScreen;
  private buffsEl!: HTMLElement;
  private ended = false;

  async init(stage: HTMLElement, layout: Layout, portraitH: number, startBoot?: () => Promise<void>) {
    let bootMinimum: Promise<void> | undefined;
    await loadArt({ onCatalog: () => { bootMinimum = startBoot?.(); } });
    bootMinimum ??= startBoot?.(); // real art where the pipeline has produced it; placeholders everywhere else
    await this.scene.init(stage, layout, portraitH);
    this.manualControls = new ManualControls(stage);
    this.chat = new PvpChat(stage, () => this.manualControls.reset());
    this.cutscene = new Cutscene(stage);
    this.intro = new Intro(stage, () => this.skipIntro());
    this.draft = new DraftOverlay(stage);
    this.liveDraft = new LiveDraftTray(stage);
    this.title = new TitleScreen(stage);
    const poster = posterUrl(document.body.classList.contains('portrait'));
    if (poster) document.documentElement.style.setProperty('--poster', `url('${poster}')`);
    this.buffsEl = document.createElement('div');
    this.buffsEl.id = 'buffs';
    stage.appendChild(this.buffsEl);
    const q = new URLSearchParams(location.search);
    // ?mode=tag&blue=chef,nurse&red=miner,pilot  (or ?blue=chef&red=nurse for 1v1)
    const list = (k: string) => (q.get(k) ?? '').split(',').map((id) => byId(id.trim())).filter((d): d is FighterDef => !!d);
    const blue = list('blue'), red = list('red');
    let mode: Mode = 'duel';
    let detailed = false;
    try {
      const m = localStorage.getItem('mode') as Mode | null;
      if (m === 'duel' || m === 'tag' || m === 'tourney') mode = m;
    } catch {}
    const qm = q.get('mode');
    if (qm === 'tag' || qm === 'duel' || qm === 'tourney') mode = qm;
    else if (blue.length > 1 || red.length > 1) mode = 'tag';
    else if (q.has('seed') && blue.length === 1 && red.length === 1) mode = 'duel';
    const per = mode === 'tag' ? 2 : 1;
    const rb = randomJobs(per * 2, []);
    this.picks = [...[...blue, ...rb.slice(0, per)].slice(0, per), ...[...red, ...rb.slice(per)].slice(0, per)];
    try {
      detailed = localStorage.getItem('detailMode') === 'detailed';
      const cm = localStorage.getItem('cutsceneMode') as CutsceneMode | null;
      if (cm && cm in CUTSCENE_DUR) this.cutMode = cm;
    } catch {}
    let cpuGacha = false;
    try { cpuGacha = localStorage.getItem('cpuGacha') === '1'; } catch {}
    this.select = { mode: 'duel', picks: [], slot: 0, detailed, entrants: [], tSize: 8, tFormat: 'duel', gacha: cpuGacha, arena: 'auto' };
    setMode(this.select, mode);
    this.mode = mode;
    const s = q.get('seed');
    this.urlSeed = s ? Number(s) : null;
    // ?g=0.0.hard-hat,1.0.phoenix,…  = a Gacha match's whole draft (team.pick.card)
    const families = q.has('g2');
    const g = q.get('g2') ?? q.get('g');
    if (g) {
      const log = g.split(',').map((x) => x.split('.')).filter((x) => x.length === 3 && /^[01]$/.test(x[0]) && /^\d{1,2}$/.test(x[1]) && (families ? FAMILY_BY_ID : CARD_BY_ID).has(x[2])).map(([t, p, id]) => ({ team: Number(t) as Team, pick: Number(p), id }));
      this.spec = { kind: 'cpu', gacha: true, control: ['cpu', 'cpu'], sharedDraft: { log, families, legacy: !families && !['2', '3'].includes(q.get('gv') ?? ''), contextual: families || q.get('gv') === '3' } };
    }
    const arena = q.get('arena');
    if (arena !== null && isArenaId(arena)) this.spec = { ...this.spec, arena };
    this.newFight(this.urlSeed ?? this.randomSeed());
    await bootMinimum;
    // a shared link (?seed=…&blue=…&red=…) opens straight into that exact fight
    if (this.urlSeed !== null && blue.length && red.length && mode !== 'tourney') {
      this.start(this.urlSeed, true);
      this.urlSeed = null;
    } else this.showTitle();
    this.scene.app.ticker.add((t) => this.frame(Math.min(0.1, t.deltaMS / 1000)));
  }

  randomSeed() {
    return Math.floor(Math.random() * 99999) + 1;
  }

  newFight(seed: number, simulation?: Sim) {
    this.seed = seed;
    this.frameBlend.reset();
    this.pacer.reset();
    this.specialFrames.clear();
    this.legacyRating = undefined;
    this.legacyWinner = undefined;
    if (this.spec.kind === 'pvp') this.startChat();
    // team 0 = blue (left / top-left), team 1 = red; the picks are split down the middle
    const h = this.blueCount;
    this.sim = simulation ?? new Sim([this.picks.slice(0, h), this.picks.slice(h)], seed, this.simOpts(seed));
    const royale = !!this.sim.opts.royale;
    // dev video export: keep how to re-run this match (offline matches only)
    this.devLastInput = {};
    this.devRecipe = !simulation && this.spec.kind !== 'pvp' && !this.roomLink
      ? makeRecipe(this.teams(), seed, this.sim.opts, this.draftLog, royale ? 'royale' : this.spec.gacha ? 'gacha' : this.picks.length > 2 ? 'tag' : 'duel', this.spec.names)
      : null;
    this.ended = false;
    document.body.classList.toggle('tag', !royale && this.picks.length > 2);
    document.body.classList.toggle('royale', royale);
    document.body.classList.toggle('manual-battle', this.manualBattle);
    this.manualControls?.show(false);
    this.lastManualInput = { x: 0, y: 0, buttons: 0 };
    this.lastManualSent = -Infinity;
    document.body.classList.toggle('offline-speed', this.canSetOfflineSpeed);
    document.body.classList.toggle('gacha', this.spec.gacha);
    this.hideBuffs();
    const arena = this.sim.opts.arena ?? DEFAULT_ARENA;
    this.scene.setArena(arena, this.started);
    this.scene.setFighters(this.sim, this.started);
    this.hud.setup(this.sim, TEAM_HEX, this.spec.localSide ?? (this.spec.kind === 'story' || this.spec.gacha && this.spec.control[0] === 'human' ? 0 : undefined),
      this.spec.kind === 'pvp' || this.manualBattle ? this.spec.names : undefined);
    this.acc = 0;
    this.endT = -1;
    this.cutT = 0;
    this.pending = [];
    this.cutscene?.stop();
    this.juice.hitstop = 0;
    this.juice.slowmoT = 0;
    this.juice.trauma = 0;
    this.juice.slowmoT = 0;
    this.sfx.stopAll();
    this.panel.classList.remove('show', 'wide');
    document.body.classList.remove('selecting', 'replaying');
    this.statusPopAt.clear();
    this.replaying = false;
    this.replayed = false;
    this.ko = null;
    this.lastTick = -1;
    this.heartT = 0;
    this.scene.focus = null;
    this.firstBlood = false;
    this.lastHitBy = {};
    this.specialCasts = {};
    if (this.started) {
      const h = this.blueCount;
      const matchLabel = this.spec.names ? `${this.spec.names[0]} vs ${this.spec.names[1]}`.toUpperCase()
        : this.match && this.tourney ? roundName(this.tourney, this.match.r).toUpperCase()
        : `${this.spec.gacha ? 'GACHA · ' : ''}${this.picks.length > 2 ? 'TAG TEAM' : `SEED ${seed}`}`;
      const label = ARENA_TRAITS[arena] ? `${ARENA_NAMES[arena]} · ${ARENA_TRAITS[arena].name}` : matchLabel;
      if (royale) this.hud.callout('BATTLE ROYALE');
      else this.intro.play(this.picks.slice(0, h), this.picks.slice(h), label, arena, this.spec.localSide);
      this.introT = INTRO_DUR;
      this.introHold = 0;
      this.sfx.mood('off');
      this.sfx.jingle('intro');
    }
  }

  private firstBlood = false;
  /** specials cast per fighter this fight (repeats get a shorter cutscene) */
  private specialCasts: Record<number, number> = {};
  private champSounded: Tournament | null = null;
  skipIntro() {
    if (this.introT > 0) this.introT = 0.001;
  }

  /** the intro is over: ring the bell and let them go */
  private beginFight() {
    this.intro.stop();
    this.hud.callout('FIGHT!');
    this.sfx.bell();
    this.sfx.mood('fight');
  }

  /** A link that reopens this exact fight: same jobs, same sides, same seed. */
  shareUrl() {
    const h = this.blueCount;
    const u = new URL(location.href);
    u.search = '';
    u.searchParams.set('mode', this.picks.length > 2 ? 'tag' : 'duel');
    u.searchParams.set('blue', this.picks.slice(0, h).map((d) => d.id).join(','));
    u.searchParams.set('red', this.picks.slice(h).map((d) => d.id).join(','));
    u.searchParams.set('seed', String(this.seed));
    if (this.scene.arenaId !== DEFAULT_ARENA) u.searchParams.set('arena', this.scene.arenaId);
    if (this.spec.gacha && this.draftLog.length) {
      const families = !this.spec.sharedDraft || this.spec.sharedDraft.families;
      u.searchParams.set(families ? 'g2' : 'g', this.draftLog.map((p) => `${p.team}.${p.pick}.${p.id}`).join(','));
      if (!families && !this.spec.sharedDraft?.legacy) u.searchParams.set('gv', this.spec.sharedDraft && !this.spec.sharedDraft.contextual ? '2' : '3');
    }
    return u.toString();
  }

  async share(btn?: HTMLElement | null) {
    if (this.sim.opts.royale) return;
    const url = this.shareUrl();
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Job Wars', url });
      else await navigator.clipboard.writeText(url);
    } catch {
      prompt('Copy this link:', url);
      return;
    }
    if (btn) {
      btn.classList.remove('copied');
      void btn.offsetWidth;
      btn.classList.add('copied');
      setTimeout(() => btn.classList.remove('copied'), 1600);
    }
  }

  // ---------------- KO replay ----------------
  /**
   * Re-run the fight from its seed up to ~3 s before the final blow (the sim is deterministic),
   * then play those seconds again in slow motion with the camera on the loser.
   */
  private startReplay() {
    const k = this.ko!;
    this.replayed = true; // once per fight, even if it's skipped
    const h = this.blueCount;
    const r = new Sim([this.picks.slice(0, h), this.picks.slice(h)], this.seed, this.simOpts(this.seed));
    const from = Math.max(0, k.tick - 170);
    while (r.tick < from && !r.over) {
      r.step();
      if (r.paused) this.autoSurge(r);
    }
    this.sim = r;
    this.scene.setFighters(r);
    this.hud.setup(r, TEAM_HEX);
    this.replaying = true;
    this.statusPopAt.clear();
    this.acc = 0;
    this.endT = -1;
    this.juice.slowmoT = 0;
    this.juice.hitstop = 0;
    document.body.classList.add('replaying');
    this.sfx.replay();
    this.sfx.mood('off');
  }

  endReplay() {
    if (!this.replaying) return;
    // finish the re-run instantly so the results show the true final state
    while (!this.sim.over) {
      this.sim.step();
      if (this.sim.paused) this.autoSurge(this.sim);
    }
    this.replaying = false;
    document.body.classList.remove('replaying');
    this.scene.focus = null;
    this.juice.slowmoT = 0;
    this.cutT = 0;
    this.cutscene.stop();
    this.endT = 0.4;
  }

  /** Leave the current match (any screen change): close the draft, buff panel and timers. */
  private leaveMatch() {
    const hadFight = this.started || this.endT >= 0 || this.replaying;
    this.started = false;
    this.drafting = false;
    this.draft?.cancel();
    this.liveDraft?.cancel();
    this.chat?.reset();
    this.hideBuffs();
    this.paused = false;
    this.replaying = false;
    this.introT = 0;
    this.intro?.stop();
    this.cutT = 0;
    this.cutscene?.stop();
    this.pending = [];
    this.endT = -1;
    this.sfx.stopAll();
    this.juice.hitstop = 0;
    this.juice.slowmoT = 0;
    this.juice.trauma = 0;
    document.body.classList.remove('royale', 'replaying', 'drafting', 'manual-battle');
    this.manualControls?.show(false);
    if (hadFight) {
      this.sim = new Sim([[ROSTER[7]], [ROSTER[16]]], 1);
      this.scene.setArena(DEFAULT_ARENA, false);
      this.scene.setFighters(this.sim, false);
      this.hud.setup(this.sim, TEAM_HEX);
    }
  }

  showSelect(manual = false) {
    this.leaveMatch();
    this.spec = { kind: 'cpu', gacha: this.select.gacha && this.select.mode !== 'tourney', control: this.select.gacha && this.select.mode !== 'tourney' ? ['human', 'cpu'] : ['cpu', 'cpu'] };
    this.started = false;
    this.match = null;
    this.introT = 0;
    this.intro?.stop();
    this.replaying = false;
    document.body.classList.remove('replaying');
    document.body.classList.add('selecting');
    this.sfx.stopAll();
    this.sfx.mood('menu');
    this.cutscene?.stop();
    const selection = manual ? { ...this.select, picks: [...this.select.picks], slot: 0, gacha: false } : this.select;
    if (manual) setMode(selection, 'duel');
    renderSelect(this.panel, selection, (r) => this.go(r, manual), (m) => {
      this.mode = m;
      try { localStorage.setItem('mode', m); } catch {}
    }, manual);
  }

  private go(r: SelectResult, manual = false) {
    if (r.mode === 'menu') return this.showMenu();
    if (r.mode === 'tourney') {
      const ids = r.entrants.map((d) => d.id);
      const entries: Entry[] = r.format === 'tag' ? ids.flatMap((_, i) => (i % 2 ? [] : [[ids[i], ids[i + 1]]])) : ids.map((id) => [id]);
      this.startTourney(entries, r.format, r.arena);
      return;
    }
    this.tourney = null;
    this.picks = r.picks;
    this.spec = r.gacha
      ? { kind: 'cpu', gacha: true, control: ['human', 'cpu'], names: ['You', 'CPU'], arena: r.arena }
      : { ...CLASSIC, arena: r.arena };
    if (manual) this.spec = {
      ...CLASSIC, arena: r.arena, extra: { manual: [0] }, localSide: 0, names: ['You', 'CPU'],
      resultActions: '<button class="primary" data-act="new">Rematch</button><button data-act="select">Change fighters</button><button data-act="menu">Menu</button>',
    };
    // a ?seed= link replays that exact fight once; after that every fight is fresh
    this.start(this.urlSeed ?? this.randomSeed());
    this.urlSeed = null;
  }

  // ---------------- title screen ----------------
  /** the landing poster; a tap unlocks audio and opens the main menu */
  showTitle() {
    this.leaveMatch();
    this.panel.classList.remove('show', 'wide');
    document.body.classList.add('selecting', 'titled');
    this.title.show(document.body.classList.contains('portrait'), () => {
      this.sfx.init();
      this.sfx.jingle('intro');
      document.body.classList.remove('titled');
      this.showMenu();
    });
  }

  // ---------------- main menu ----------------
  get cardDetails() { return this.select.detailed; }
  set cardDetails(detailed: boolean) { this.select.detailed = detailed; }

  showMenu() {
    this.leaveMatch();
    this.tourney = null;
    this.match = null;
    this.spec = CLASSIC;
    this.pvpEnd();
    document.body.classList.remove('replaying', 'pvp');
    document.body.classList.add('selecting');
    this.sfx.mood('menu');
    renderMenu(this.panel, loadProfile(), loadProgress(), (where) => {
      if (where === 'cpu') {
        setMode(this.select, this.select.mode);
        this.showSelect();
      }
      else if (where === 'manual') this.showSelect(true);
      else if (where === 'pvp') this.showPvp();
      else if (where === 'heroes') renderHeroLibrary(this.panel, this.select.detailed, () => {
        this.showMenu();
        this.panel.querySelector<HTMLButtonElement>('[data-m="heroes"]')?.focus();
      });
      else this.showStory();
    });
  }

  /** "Fighters" button / F key: back to the screen this match came from */
  backToSetup() {
    if (this.spec.kind === 'story' && this.level) return this.showLevel(this.level.id);
    if (this.spec.kind === 'pvp') return; // leave a PvP match from its results card
    if (this.tourney) return this.showBracket();
    this.showSelect(this.manualBattle);
  }

  // ---------------- PvP ----------------
  private pvp: { view: PvpView; abort: AbortController | null; session: PvpSession | null; picks: FighterDef[]; ready: boolean; oppReady: boolean; oppPicks: string[] | null; inMatch: boolean; preview: HeroPreview; pickListen?: AbortController } = {
    view: { mode: 'classic1', playerName: '', profile: loadProfile(), status: '', code: '', busy: false, error: '' },
    abort: null, session: null, picks: [], ready: false, oppReady: false, oppPicks: null, inMatch: false,
    preview: { skill: 'passive', detailed: false },
  };

  private roomLink: RoomClient | null = null;
  private roomRun: RoomRun | null = null;
  private roomRound = 0;
  private legacyRating?: RatingChange;
  private legacyWinner?: BattleSide | -1;

  get synchronizedPvp() { return !!this.roomLink; }

  showPvp(error = '') {
    this.leaveMatch();
    this.spec = CLASSIC;
    document.body.classList.add('selecting');
    document.body.classList.remove('pvp');
    this.sfx.mood('menu');
    const P = this.pvp;
    try { const m = localStorage.getItem('pvpMode') as PvpMode | null; if (m && m in PVP_MODES && !P.view.busy) P.view.mode = m; } catch {}
    try { P.view.playerName = localStorage.getItem(DISPLAY_NAME_KEY) ?? ''; } catch {}
    const mode = PVP_MODES[P.view.mode];
    if (mode.manual && !SHOW_MANUAL_MODE_CHOICES) {
      P.view.mode = mode.royale
        ? mode.gacha ? 'royaleGacha' : 'royaleClassic'
        : mode.gacha ? 'gacha1' : 'classic1';
    }
    if (!roomService && PVP_MODES[P.view.mode].manual) P.view.mode = 'classic1';
    P.view.profile = loadProfile();
    if (error) P.view.error = error;
    const draw = () => renderPvp(this.panel, P.view, (a, v) => void this.pvpAct(a, v, draw), !!roomService);
    draw();
    if (!error && roomService && !P.view.busy && !this.roomLink && savedRoom()) void this.pvpAct('resume', undefined, draw);
  }

  private async pvpAct(a: string, v: string | undefined, draw: () => void) {
    const P = this.pvp, V = P.view;
    switch (a) {
      case 'playername': {
        V.playerName = v ?? '';
        const name = normalizeDisplayName(V.playerName);
        try {
          if (name) localStorage.setItem(DISPLAY_NAME_KEY, name);
          else localStorage.removeItem(DISPLAY_NAME_KEY);
        } catch {}
        return;
      }
      case 'back':
        this.pvpEnd();
        return this.showMenu();
      case 'mode':
        V.mode = v as PvpMode;
        try { localStorage.setItem('pvpMode', V.mode); } catch {}
        V.error = '';
        return draw();
      case 'cancel':
        this.pvpEnd();
        return draw();
      case 'copycode':
        try { await navigator.clipboard.writeText(V.code); } catch {}
        return;
      case 'quick':
      case 'host':
      case 'join':
      case 'resume': {
        if (V.busy || (PVP_MODES[V.mode].royale && (a === 'quick' || !roomService))) return;
        const displayName = normalizeDisplayName(V.playerName);
        if (a !== 'resume' && !displayName) {
          V.error = 'Enter a valid display name (1–24 characters).';
          draw();
          this.panel.querySelector<HTMLInputElement>('#playername')?.focus();
          return;
        }
        if (displayName) V.playerName = displayName;
        const code = (v ?? '').trim().toUpperCase();
        if (a === 'join' && !/^[A-Z0-9]{5}$/.test(code)) {
          V.error = 'Lobby codes are 5 characters.';
          return draw();
        }

        const attempt = new AbortController();
        P.abort = attempt;
        const active = () => P.abort === attempt && !attempt.signal.aborted;
        const status = (message: string) => {
          if (!active()) return;
          V.status = message;
          draw();
        };
        V.error = '';
        V.busy = true;
        V.queue = a === 'quick' ? { started: performance.now(), seconds: 0 } : undefined;
        const queueTimer = V.queue ? window.setInterval(() => {
          const queue = V.queue;
          if (!active() || !queue || queue.rival) return;
          queue.seconds = Math.floor((performance.now() - queue.started) / 1000);
          const timer = this.panel.querySelector('[data-queue-time]');
          if (timer) timer.textContent = queueTime(queue.seconds);
        }, 1000) : undefined;
        const reveal = async (rival: string) => {
          window.clearInterval(queueTimer);
          if (!V.queue || !active()) return;
          V.queue.rival = rival;
          draw();
          await new Promise<void>((resolve) => setTimeout(resolve, 1200));
          if (active()) V.queue = undefined;
        };
        const mmr = loadProfile().mmr;
        const mode = V.mode;
        try {
          if (roomService) {
            const destination = a === 'resume' ? savedRoom() : {
              mode, mmr, displayName: displayName ?? undefined,
              code: a === 'join' ? code : undefined,
              tier: a === 'quick' ? tierOf(mmr) : undefined,
            };
            if (!destination) throw new Error('No previous lobby to resume.');
            status(a === 'resume' ? 'Reconnecting to your lobby…' : 'Connecting…');
            const room = await RoomClient.open(destination, attempt.signal, status);
            if (a === 'quick' && active()) await reveal(room.view.playerNames[1 - room.view.team] || 'Opponent');
            if (!active()) return room.close();
            P.abort = null;
            V.status = '';
            this.roomLink = room;
            room.onState = (view) => this.applyRoom(view, draw);
            room.onStatus = (notice) => {
              if (this.roomLink !== room) return;
              if (notice) this.hud.callout(notice, '#ffb02e');
              if (room.view.phase === 'waiting') {
                V.status = notice;
                if (PVP_MODES[room.view.mode].royale) this.showRoyaleLobby(room, room.view);
                else {
                  V.status ||= 'Share the code. Waiting for your opponent…';
                  draw();
                }
              }
              if (notice.startsWith('Could not reconnect') || notice.startsWith('This lobby was opened')) {
                room.close(false);
                this.roomLink = null;
                this.roomRun = null;
                this.roomRound = 0;
                V.busy = false;
                V.code = '';
                V.status = '';
                this.showPvp(notice);
              }
            };
            this.applyRoom(room.view, draw);
            return;
          }
          let session: PvpSession;
          if (a === 'quick') {
            status('Connecting…');
            session = await PvpSession.quickMatch(mode, mmr, tierOf(mmr), attempt.signal, status, displayName ?? undefined);
          } else if (a === 'host') {
            status('Creating a lobby…');
            const lobby = await PvpSession.createLobby(mode, mmr, attempt.signal, displayName ?? undefined);
            if (active()) {
              V.code = lobby.code;
              status('Share the code. Waiting for your opponent…');
            }
            session = await lobby.ready;
          } else {
            status(`Joining ${code}…`);
            session = await PvpSession.joinLobby(code, mode, mmr, attempt.signal, displayName ?? undefined);
          }
          if (a === 'quick' && active()) await reveal(session.oppName);
          if (!active()) return session.close();
          P.abort = null;
          this.pvpConnected(session);
        } catch (error) {
          if (!active()) return;
          P.abort = null;
          V.busy = false;
          V.status = '';
          V.code = '';
          V.queue = undefined;
          const message = (error as Error)?.message;
          V.error = message && !/^(timeout|unavailable)$/.test(message) ? message : "Couldn't connect. Check your internet connection and try again.";
          draw();
        } finally {
          window.clearInterval(queueTimer);
        }
        return;
      }
    }
  }

  private startChat() {
    const room = this.roomLink;
    if (room) {
      room.onChat = (message) => this.chat.receive(message.name, message, message.team === room.view.team);
      this.chat.start((content) => room.sendChat(content));
      return;
    }
    const session = this.pvp.session;
    if (!session) return;
    session.onChat = (content) => this.chat.receive(session.oppName, content, false);
    this.chat.start((content) => {
      if (session.closed) return false;
      session.send({ t: 'chat', ...content });
      this.chat.receive(session.playerName, content, true);
      return true;
    });
  }

  private applyRoom(view: RoomView, drawLobby: () => void) {
    const room = this.roomLink;
    if (!room) return;
    const P = this.pvp;
    if (view.phase === 'closed') {
      room.close(false);
      this.roomLink = null;
      this.roomRun = null;
      this.roomRound = 0;
      P.view.busy = false;
      P.view.code = '';
      P.view.status = '';
      this.showPvp('The lobby closed.');
      return;
    }
    if (view.phase === 'waiting') {
      if (PVP_MODES[view.mode].royale) {
        if (this.roomRound !== view.match) {
          this.roomRound = view.match;
          this.roomRun = null;
          this.leaveMatch();
          P.picks = [];
          P.preview = { skill: 'passive', detailed: this.cardDetails };
        }
        this.showRoyaleLobby(room, view);
        return;
      }
      P.view.busy = true;
      P.view.code = room.code;
      P.view.status = 'Share the code. Waiting for your opponent…';
      drawLobby();
      return;
    }
    P.view.busy = false;
    P.view.code = '';
    P.view.status = '';
    if (this.roomRound !== view.match) {
      this.roomRound = view.match;
      this.roomRun = null;
      this.leaveMatch();
      P.picks = (view.pickingSlates?.[view.team] ?? []).map(id => byId(id)!);
      P.preview = { fighter: P.picks[0], skill: 'passive', detailed: this.cardDetails };
      P.ready = false;
    }
    if (view.phase === 'picks') {
      const need = PVP_MODES[view.mode].tag ? 2 : 1;
      const rival = (1 - view.team) as Team;
      const locked = view.ready[view.team];
      if (locked) {
        P.picks = view.mine.map((id) => byId(id)!);
        P.preview.fighter ??= P.picks[0];
      }
      document.body.classList.add('selecting');
      document.body.classList.remove('pvp', 'drafting');
      const render = () => renderPvpPick(this.panel, {
        mode: view.mode, need, picks: P.picks, ready: locked, oppReady: view.ready[rival],
        oppPicks: (view.pickingSlates?.[rival] ?? []).map(id => byId(id)!),
        myName: view.playerNames[view.team], oppName: view.playerNames[rival], preview: P.preview,
      }, (action, id) => {
        if (action === 'leave') return this.pvpLeave();
        if (action === 'unlock' && locked) return room.unlock();
        if (locked) return;
        if (action === 'pick' && id) {
          const job = byId(id)!;
          P.preview.fighter = job;
          P.picks = P.picks.includes(job) ? P.picks.filter((pick) => pick !== job) : [...P.picks, job].slice(-need);
          room.send({ t: 'preview', match: view.match, ids: P.picks.map(job => job.id) });
          render();
        } else if (action === 'ready' && P.picks.length === need) {
          room.send({ t: 'lock', match: view.match, ids: P.picks.map((job) => job.id) });
        }
      });
      render();
      return;
    }

    if (view.phase === 'arena') {
      const key = `arena-${view.match}-${view.arenaChoice ?? 'waiting'}`;
      if (this.panel.firstElementChild?.id === key) return;
      this.panel.classList.add('wide');
      document.body.classList.add('selecting');
      showArenaSelect(this.panel, {
        choose: view.team === 0 && !view.arenaChoice ? choice => room.send({ t: 'arena', match: view.match, choice }) : undefined,
        back: () => this.pvpLeave(),
        settled: view.arenaChoice ? view.arena : undefined,
        random: view.arenaChoice === 'auto',
        sound: kind => this.sfx.ui(kind),
      });
      if (this.panel.firstElementChild) this.panel.firstElementChild.id = key;
      return;
    }

    if (!view.lineups) return;
    const run = this.roomRun ??= { match: view.match, draft: -1, report: '', repair: '', blocked: false, shownResult: false, fightBuilt: false };
    if (view.phase === 'draft' && view.pick < 2 && !run.fightBuilt) {
      this.panel.classList.remove('show', 'wide');
      document.body.classList.remove('selecting');
      document.body.classList.add('pvp', 'drafting');
      this.scene.setArena(view.arena);
      this.showRoomDraft(room, view, run);
      return;
    }
    if (!run.fightBuilt) {
      const royale = !!PVP_MODES[view.mode].royale;
      this.sfx.init();
      if (!royale) this.picks = view.lineups.flat().map((id) => byId(id)!);
      this.tourney = null;
      this.match = null;
      this.spec = {
        kind: 'pvp', arena: view.arena, gacha: PVP_MODES[view.mode].gacha,
        control: ['remote', 'remote'], names: view.playerNames, localSide: view.team,
        resultActions: royale || PVP_MODES[view.mode].manual ? ROYALE_RESULTS : ROOM_RESULTS,
      };
      this.draftLog = view.log;
      this.started = true;
      this.newFight(view.seed, roomSimulation(view));
      document.body.classList.add('pvp');
      run.fightBuilt = true;
    }
    this.draftLog = view.log;
    if (view.phase !== 'draft') {
      if (this.draft.visible) void this.draft.outro(); // the room resolved the draft: play the exit
      document.body.classList.remove('drafting');
    }
    if (!view.live) this.liveDraft.cancel();
    if (view.auto?.includes(view.team) && view.log.some(p => p.pick === view.pick && p.team === view.team) && run.draft === view.pick) {
      this.liveDraft.feedback('Auto-picked');
    }
    if (view.phase === 'result' && view.result) {
      if (!run.shownResult) this.showRoomResult(view, run);
      this.updateRematchVotes(view, run);
      return;
    }
    if (view.repair && run.repair !== view.repair.hash) {
      run.repair = view.repair.hash;
      const repaired = roomSimulation(view);
      const draft = view.repair.pick;
      const log = draft ? view.log.filter((pick) => pick.pick < draft) : view.log;
      const layers = this.replayRoomLayers(repaired, log, view.repair.tick, view.inputs);
      if (roomCheckpoint(repaired) === view.repair.hash) {
        this.sim = repaired;
        this.scene.setFighters(repaired);
        for (const layer of layers) this.scene.cueSsrLayer(layer);
        this.hud.setup(repaired, TEAM_HEX, view.team, view.playerNames);
        this.hud.callout('Fight resynchronized');
      } else {
        run.blocked = true;
        this.hud.callout('Simulation differs. Waiting for the room result.', '#ffb02e');
      }
    }
    if (view.phase === 'draft' || view.live) this.showRoomDraft(room, view, run);
  }

  private showRoyaleLobby(room: RoomClient, view: RoomView) {
    const P = this.pvp;
    P.view.busy = true;
    P.view.code = room.code;
    document.body.classList.add('selecting');
    document.body.classList.remove('pvp', 'drafting', 'royale');
    const currentPick = view.mine[0] ?? (!P.picks.length ? view.pickingSlates?.[view.team]?.[0] : undefined);
    if (currentPick) {
      P.picks = [byId(currentPick)!];
      P.preview.fighter ??= P.picks[0];
    }
    const draw = () => renderRoyaleLobby(this.panel, view, room.code, P.picks[0], P.view.status, P.preview, (action, id) => {
      if (action === 'leave') return this.pvpLeave();
      if (action === 'copycode') {
        void navigator.clipboard.writeText(room.code).catch(() => {});
      } else if (action === 'pick' && id && !view.ready[view.team]) {
        const fighter = byId(id);
        if (fighter) {
          P.picks = [fighter]; P.preview.fighter = fighter;
          room.send({ t: 'preview', match: view.match, ids: [fighter.id] });
          draw();
        }
      } else if (action === 'ready' && P.picks[0]) {
        room.send({ t: 'lock', match: view.match, ids: [P.picks[0].id] });
      } else if (action === 'unlock') {
        room.unlock();
      } else if (action === 'start') {
        room.send({ t: 'start', match: view.match });
      }
    });
    draw();
  }

  private showRoomDraft(room: RoomClient, view: RoomView, run: RoomRun) {
    if (run.draft === view.pick) return;
    run.draft = view.pick;
    if (view.eligible && !view.eligible.includes(view.team) || view.chosen) return;
    this.hideBuffs();
    const { team, pick } = view;
    const fighters = view.lineups![team].map(id => byId(id)!);
    const loadout = loadoutOf(view.log, team);
    const golden = goldenDraft(pick);
    let reroll = view.rerolls;
    const offers = () => offersFor(view.seed, team, pick, reroll, fighters, loadout, gachaFormat(PVP_MODES[view.mode]));
    const rerollCards = () => {
      room.send({ t: 'reroll', match: view.match, pick, reroll: ++reroll });
      return offers();
    };
    const submit = (card: Card) => {
      if (this.roomLink === room && room.view.match === view.match && room.view.pick === pick && (room.view.phase === 'draft' || room.view.live)) {
        room.send({ t: 'card', match: view.match, pick, reroll, id: card.id });
      }
    };
    if (view.live) {
      this.liveDraft.show(offers(), loadout, rerollsFor(pick) - reroll, rerollCards, submit, this.select.detailed);
      this.liveDraft.update(Math.max(Number.EPSILON, (view.live.closeAt - room.clock()) / 1000));
      this.sfx.ui('tab');
      return;
    }
    this.chat.close(false);
    document.body.classList.add('drafting');
    if (golden) this.sfx.jingle('intro');
    void (async () => {
      if (pick !== 1 || !this.draft.visible) await this.draft.intro(...this.draftBanner(pick, golden, REVAMP.schedule.length), golden);
      if (this.roomLink !== room || room.view.match !== view.match || room.view.pick !== pick || room.view.phase !== 'draft') return;
      const card = await this.draft.pick({
        title: this.draftTitle(pick, golden),
        subtitle: pick < 2 ? 'Build your opening loadout.' : 'Combat resumes when everyone has picked.',
        offers: offers(), rerollsLeft: rerollsFor(pick) - reroll,
        timer: Math.max(1, Math.ceil((room.view.at - room.clock()) / 1000)), serverDeadline: true,
        detailed: this.select.detailed, team: fighters, owned: [],
        rivalOwned: [], rivalName: '', loadout, golden, pick,
      }, rerollCards);
      submit(card);
    })();
  }

  private showRoomResult(view: RoomView, run: RoomRun) {
    const result = view.result!;
    run.shownResult = true;
    this.chat.close(false);
    this.introT = 0;
    this.intro.stop();
    this.sfx.mood('off');
    if (this.sim.tick !== result.tick || roomCheckpoint(this.sim) !== result.hash) {
      this.sim = roomSimulation(view);
      stepRoom(this.sim, view.log, result.tick, undefined, view.inputs);
      this.scene.setFighters(this.sim);
      this.hud.setup(this.sim, TEAM_HEX, this.spec.localSide, this.spec.kind === 'pvp' ? this.spec.names : undefined);
    }
    const confirmed = this.sim.over && roomCheckpoint(this.sim) === result.hash;
    const royale = !!PVP_MODES[view.mode].royale;
    const actions = royale || PVP_MODES[view.mode].manual ? ROYALE_RESULTS : ROOM_RESULTS;
    const rating = this.roomResultRating(view);
    renderResults(this.panel, this.sim, TEAM_HEX, {
      actions, names: view.playerNames, localSide: view.team,
      winner: result.winner, unverified: !confirmed, rating, cardReport: this.cardReport(),
    });
  }

  /** The room's confirmed result applied to the local rating once per match (repeats and reconnects reuse it). */
  private roomResultRating(view: RoomView): ReportRating {
    if (!isRankedPvp(view.mode)) return 'unranked';
    const result = view.result;
    if (!result) return { after: loadProfile().mmr };
    // a result this tab recorded before match ids were kept in the profile
    try {
      const previous = JSON.parse(sessionStorage.getItem(`jobwars-room-result-${this.roomLink?.code}-${view.seed}`) ?? 'null');
      if (previous && Number.isFinite(previous.before) && Number.isFinite(previous.after)) return previous;
    } catch {}
    const score = result.winner === view.team ? 1 : result.winner === -1 ? 0.5 : 0;
    return recordResult(view.rivalMmr, score, view.mode, roomMatchId(this.roomLink?.code, view.match, view.seed));
  }

  private updateRematchVotes(view: RoomView, run: RoomRun) {
    const actions = this.panel.querySelector('.actions')!;
    const button = actions.querySelector<HTMLButtonElement>('[data-act="pvprematch"]')!;
    let votes = this.panel.querySelector<HTMLElement>('.rematch-votes');
    if (!votes) {
      votes = document.createElement('section');
      votes.className = 'rematch-votes';
      votes.setAttribute('aria-label', 'Rematch votes');
      votes.innerHTML = '<div class="rematch-summary" role="status"></div><ul></ul>';
      actions.before(votes);
    }
    const seats = view.playerNames.flatMap((name, i) => !view.occupied || view.occupied[i] ? [{
      name: i === view.team ? `${name} (you)` : name,
      ready: !!view.rematch[i],
      label: view.rematch[i] ? 'Voted' : view.present[i] ? 'Waiting' : 'Reconnecting',
    }] : []);
    const voted = !!view.rematch[view.team];
    const minimum = view.occupied ? 3 : 2;
    const enough = seats.length >= minimum;
    if (voted || !enough) run.rematchPending = false;
    const count = seats.filter((seat) => seat.ready).length;
    const summary = votes.querySelector('.rematch-summary')!;
    const message = enough ? `Rematch votes · ${count}/${seats.length}` : `Rematch requires at least ${minimum} players`;
    if (summary.textContent !== message) summary.textContent = message;
    const list = votes.querySelector('ul')!;
    list.replaceChildren(...seats.map(({ name, ready, label }) => {
      const item = document.createElement('li');
      const player = document.createElement('span');
      const status = document.createElement('strong');
      player.textContent = name;
      status.textContent = label;
      item.classList.toggle('voted', ready);
      item.append(player, status);
      return item;
    }));
    button.disabled = !enough || voted || !!run.rematchPending;
    button.textContent = voted ? 'Voted' : run.rematchPending ? 'Sending vote…' : 'Vote for rematch';
  }

  private replayRoomLayers(sim: Sim, log: readonly Pick[], tick: number, inputs?: RoomView['inputs']) {
    const layers: Extract<SimEvent, { type: 'ssr-layer' }>[] = [];
    stepRoom(sim, log, tick, events => {
      for (const e of events) if (e.type === 'ssr-layer') layers.push(e);
    }, inputs);
    return layers.filter(e => (e.sequence ? sim.tick * DT : sim.t) - e.at < e.duration);
  }

  private roomAlpha = 1;

  private tickRoom(room: RoomClient, run: RoomRun) {
    const view = room.view;
    if (!run.fightBuilt || run.shownResult || run.blocked || !this.started) return 0;
    const current = room.clock();
    if (view.live) this.liveDraft.update(Math.max(Number.EPSILON, (view.live.closeAt - current) / 1000));
    if (view.phase === 'fight' && current < view.at) return 0;
    if (this.introT > 0) {
      if (view.phase === 'fight') {
        this.introT = 0;
        this.beginFight();
      } else this.intro.stop();
    }
    const manual = PVP_MODES[view.mode].manual;
    if (manual && view.phase !== 'fight') {
      this.lastManualInput = { x: 0, y: 0, buttons: 0 };
      this.manualControls.consume();
    }
    if (manual && view.phase === 'fight') {
      const input = this.manualControls.sample();
      const elapsed = current - this.lastManualSent;
      const moving = input.x !== 0 || input.y !== 0;
      if (room.inputReady && elapsed >= MANUAL_INPUT_INTERVAL_MS && (input.buttons || input.x !== this.lastManualInput.x ||
        input.y !== this.lastManualInput.y || (moving && elapsed >= 220))) {
        room.send({ t: 'input', match: view.match, ...input });
        this.lastManualSent = current;
        this.lastManualInput = input;
        this.manualControls.consume();
      }
      const inputs = view.inputs ?? [];
      const seen = run.manualInputsSeen ?? 0;
      if (inputs.length > seen && inputs.slice(seen).some((event) => event.tick < this.sim.tick)) {
        room.noteLateInput();
        const correction = roomSimulation(view);
        const layers = this.replayRoomLayers(correction, view.log, this.sim.tick, inputs);
        this.sim = correction;
        this.scene.setFighters(correction);
        for (const layer of layers) this.scene.cueSsrLayer(layer);
        this.hud.setup(correction, TEAM_HEX, view.team, view.playerNames);
        run.report = '';
      }
      run.manualInputsSeen = inputs.length;
    }
    const playbackNow = current - (manual ? room.manualDelay : 0);
    const target = view.phase === 'draft' ? view.tick : targetTick(view, playbackNow);
    const before = this.sim.tick;
    const catchUp = target - before > 12;
    stepRoom(this.sim, view.log, Math.min(target, before + 480), (events) => {
      if (!catchUp) this.handle(events);
      else for (const event of events) {
        if (event.type === 'ssr-layer') this.scene.cueSsrLayer(event);
        if (event.type === 'ko' && this.sim.opts.royale && target - this.sim.tick <= 3 / DT) this.showElimination(event);
      }
    }, view.inputs);
    if (view.phase === 'fight' && !catchUp && !this.sim.paused && !this.sim.over) {
      this.roomAlpha = roomFrameAlpha(view, playbackNow, this.sim.tick);
    }
    const pending = this.sim.pendingDraft;
    if (pending?.live && this.sim.tick >= pending.applyAt && target >= pending.applyAt) {
      run.waitingSince ??= current;
      if (current - run.waitingSince >= 1500) this.hud.callout('Waiting for the room’s draft result', '#ffd23f');
    } else run.waitingSince = undefined;
    if (this.sim.over || (this.sim.paused && !manual)) {
      const id = `${this.sim.tick}:${this.sim.over}`;
      if (run.report !== id) {
        run.report = id;
        room.send({
          t: 'report', match: view.match, tick: this.sim.tick, hash: roomCheckpoint(this.sim),
          winner: this.sim.over ? this.sim.winner ?? -1 : undefined,
        });
      }
    }
    return (this.sim.tick - before) * DT;
  }

  private pvpConnected(sess: PvpSession) {
    const P = this.pvp;
    P.session = sess;
    P.view.busy = false;
    P.view.status = '';
    P.view.code = '';
    sess.onClose = () => {
      if (P.session !== sess) return;
      P.session = null;
      P.pickListen?.abort();
      if (P.inMatch && this.started && !this.sim.over) this.hud.callout('OPPONENT LEFT', '#ffb02e');
      else this.showPvp('Your opponent left.');
    };
    this.sfx.jingle('intro');
    this.pvpPickScreen();
  }

  /** each player picks their own fighter(s); the host starts the match once both lock in */
  private pvpPickScreen() {
    const P = this.pvp, sess = P.session;
    if (!sess) return this.showPvp();
    this.leaveMatch();
    P.inMatch = false;
    P.picks = [];
    P.preview = { skill: 'passive', detailed: this.cardDetails };
    P.ready = false;
    P.oppReady = false;
    P.oppPicks = null;
    P.pickListen?.abort();
    const listener = P.pickListen = new AbortController();
    document.body.classList.add('selecting');
    const need = PVP_MODES[sess.mode].tag ? 2 : 1;
    const draw = () => renderPvpPick(this.panel, {
      need, picks: P.picks, oppReady: P.oppReady, ready: P.ready, mode: sess.mode,
      oppPicks: (P.oppPicks ?? []).map(id => byId(id)!),
      myName: sess.playerName, oppName: sess.oppName, preview: P.preview,
    }, (action, id) => {
      if (action === 'leave') return this.pvpLeave();
      if (action === 'pick' && id && !P.ready) {
        const fighter = byId(id)!;
        P.preview.fighter = fighter;
        P.picks = P.picks.includes(fighter) ? P.picks.filter((pick) => pick !== fighter) : [...P.picks, fighter].slice(-need);
        sess.send({ t: 'preview', ids: P.picks.map(d => d.id) });
      } else if (action === 'ready' && !P.ready && P.picks.length === need) {
        P.ready = true;
        sess.send({ t: 'picks', ids: P.picks.map((d) => d.id) });
      } else if (action === 'unlock' && P.ready) {
        P.ready = false;
        sess.send({ t: 'unlock' });
      }
      draw();
      maybeStart();
    });
    const start = (seed: number, lineups: [string[], string[]], choice: ArenaChoice) => {
      const me = sess.host ? 0 : 1;
      P.picks = lineups[me].map((id) => byId(id)!);
      P.oppPicks = lineups[1 - me];
      P.inMatch = true;
      listener.abort();
      this.revealArena(seed, choice, arena => this.pvpBegin(seed, arena));
    };
    const maybeStart = () => {
      if (!sess.host || !P.ready || !P.oppReady || !P.oppPicks || P.inMatch) return;
      const seed = this.randomSeed();
      const lineups: [string[], string[]] = [P.picks.map((d) => d.id), P.oppPicks];
      showArenaSelect(this.panel, {
        choose: choice => {
          sess.send({ t: 'start', seed, lineups, arena: choice });
          start(seed, lineups, choice);
        },
        back: () => this.pvpLeave(),
        sound: kind => this.sfx.ui(kind),
      });
    };
    const listen = async () => {
      while (P.session === sess && !listener.signal.aborted) {
        const message = await sess.wait((m): m is Extract<Msg, { t: 'preview' | 'picks' | 'unlock' | 'start' }> =>
          m.t === 'preview' || m.t === 'picks' || m.t === 'unlock' || (!sess.host && m.t === 'start'), 0, listener.signal);
        if (P.session !== sess || listener.signal.aborted) return;
        if (message.t === 'start') return start(message.seed, message.lineups, message.arena ?? 'auto');
        if (message.t !== 'unlock') P.oppPicks = message.ids;
        P.oppReady = message.t === 'picks';
        draw();
        maybeStart();
      }
    };
    void listen().catch(() => {
      if (!listener.signal.aborted && P.session === sess) this.pvpLeave();
    });
    draw();
  }

  private pvpBegin(seed: number, arena: ArenaId) {
    const P = this.pvp, sess = P.session!;
    const mine = P.picks, theirs = P.oppPicks!.map((id) => byId(id)!);
    const me: Team = sess.host ? 0 : 1;
    this.tourney = null;
    this.picks = me === 0 ? [...mine, ...theirs] : [...theirs, ...mine];
    const closed = new Promise<void>((res) => { const old = sess.onClose; sess.onClose = () => { old?.(); res(); }; });
    this.spec = {
      kind: 'pvp',
      arena,
      gacha: PVP_MODES[sess.mode].gacha,
      control: me === 0 ? ['human', 'remote'] : ['remote', 'human'],
      names: sess.playerNames,
      localSide: me,
      remote: {
        // the rival's pick arrives over the network; if they drop, the CPU picks for them
        pick: (t, n, offers) => Promise.race([
          sess.wait((m): m is Extract<Msg, { t: 'card' }> => m.t === 'card' && m.team === t && m.pick === n &&
            offers(m.reroll).some((card) => card.id === m.id)).then((m) => m.id),
          closed.then(() => {
            const ids = [...(this.spec.startCards?.[t] ?? []), ...this.draftLog.filter(p => p.team === t && p.pick < n).map(p => p.id)];
            return cpuPick(seed, t, n, offers(0) as FamilyCard[], loadoutFromCards(ids))?.id ?? '';
          }),
        ]),
        send: (t, n, reroll, id) => sess.send({ t: 'card', team: t, pick: n, reroll, id }),
      },
      onEnd: (sim) => void this.pvpFinish(sim, me),
      resultActions: '<button class="primary" data-act="pvprematch">Rematch</button><button data-act="share">Share this fight</button><button data-act="pvpchat">Chat</button><button data-act="pvpleave">Leave</button>',
    };
    document.body.classList.add('pvp');
    this.start(seed, true);
  }

  /** compare results with the rival (desync check), then update MMR */
  private async pvpFinish(sim: Sim, me: Team) {
    const sess = this.pvp.session;
    const spec = this.spec;
    const hash = `${sim.winner}:${sim.tick}:${sim.fighters.map((f) => Math.round(f.hp)).join(',')}`;
    let winner = sim.winner;
    let note = '';
    if (sess) {
      sess.send({ t: 'result', winner: sim.winner === 0 || sim.winner === 1 ? sim.winner : -1, hash });
      const theirs = await sess.wait((m): m is Extract<Msg, { t: 'result' }> => m.t === 'result', 6000).catch(() => null);
      if (theirs && theirs.hash !== hash) {
        // should never happen (deterministic sim); the host's result is the official one
        if (!sess.host) winner = theirs.winner as Team | -1;
        note = 'Results differed between your machines; the host’s result counts.';
      }
    }
    if (!sess || this.pvp.session !== sess || this.spec !== spec) return;
    const score = winner === me ? 1 : winner === -1 ? 0.5 : 0;
    const rating = recordResult(sess.oppMmr, score, sess.mode, `peer:${sess.conn.connectionId}:${sim.seed}`);
    this.legacyRating = rating;
    this.legacyWinner = winner ?? -1;
    const report = this.panel.querySelector('.match-report');
    if (report && this.panel.classList.contains('show')) {
      renderResults(this.panel, this.sim, TEAM_HEX, {
        actions: spec.resultActions, names: spec.names, localSide: me, winner: this.legacyWinner, rating, cardReport: this.cardReport(),
      });
    }
    if (note) console.warn(note);
  }

  pvpRematch() {
    if (this.roomLink) {
      const room = this.roomLink;
      const run = this.roomRun;
      const view = room.view;
      const button = this.panel.querySelector<HTMLButtonElement>('[data-act="pvprematch"]');
      if (!run || view.phase !== 'result' || !button || button.disabled) return;
      run.rematchPending = true;
      this.updateRematchVotes(view, run);
      room.send({ t: 'rematch', match: view.match });
      return;
    }
    const sess = this.pvp.session;
    if (!sess) return this.showPvp('Your opponent left.');
    sess.send({ t: 'rematch' });
    this.panel.innerHTML = '<div class="card"><h1>Rematch?</h1><p>Waiting for your opponent…</p><div class="actions"><button data-act="pvpleave">Leave</button></div></div>';
    void sess.wait((m): m is Extract<Msg, { t: 'rematch' }> => m.t === 'rematch').then(() => this.pvp.session === sess && this.pvpPickScreen());
  }

  pvpLeave() {
    this.pvpEnd();
    this.showPvp();
  }

  /** drop any search or connection */
  private pvpEnd() {
    this.roomLink?.close();
    this.roomLink = null;
    this.roomRun = null;
    this.roomRound = 0;
    document.body.classList.remove('drafting');
    const P = this.pvp;
    if (P.abort && roomService) clearSavedRoom();
    P.abort?.abort();
    P.abort = null;
    P.view.busy = false;
    P.view.status = '';
    P.view.code = '';
    P.view.queue = undefined;
    P.pickListen?.abort();
    P.pickListen = undefined;
    const s = P.session;
    P.session = null;
    P.inMatch = false;
    s?.close();
  }

  // ---------------- Story ----------------
  private level: Level | null = null;
  private storyChapter = 1;
  private storyPicks: FighterDef[] = [];

  showStory(chapter?: number) {
    this.leaveMatch();
    this.spec = CLASSIC;
    this.tourney = null;
    document.body.classList.add('selecting');
    this.sfx.mood('menu');
    const p = loadProgress();
    if (chapter) this.storyChapter = chapter;
    else {
      // open on the chapter you're up to
      const next = LEVELS.find((l) => isOpen(p, l.id) && !(p.stars[l.id] > 0)) ?? LEVELS[LEVELS.length - 1];
      this.storyChapter = next.chapter;
    }
    renderStoryMap(this.panel, p, this.storyChapter, (a, v) => {
      if (a === 'back') return this.showMenu();
      if (a === 'chapter') return this.showStory(Number(v));
      if (a === 'level' && v) this.showLevel(v);
    });
  }

  showLevel(id: string) {
    this.leaveMatch();
    this.spec = CLASSIC;
    document.body.classList.add('selecting');
    const l = LEVELS.find((x) => x.id === id)!;
    const p = loadProgress();
    this.level = l;
    const need = l.yours;
    this.storyPicks = [];
    const preview: HeroPreview = { skill: 'passive', detailed: this.select.detailed };
    const draw = () => renderLevel(this.panel, l, p, this.storyPicks, preview, (a, v) => {
      if (a === 'map') return this.showStory(l.chapter);
      if (a === 'pick' && v) {
        const d = byId(v)!;
        preview.fighter = d;
        this.storyPicks = this.storyPicks.includes(d) ? this.storyPicks.filter((x) => x !== d) : [...this.storyPicks, d].slice(-need);
        return draw();
      }
      if (a === 'play') this.startLevel(l);
    });
    draw();
  }

  private startLevel(l: Level) {
    const mine = [...this.storyPicks, ...(l.partner ? [byId(l.partner)!] : [])];
    const enemies = l.enemies.map((id) => byId(id)!);
    // a 1-vs-2 handicap is fought as a 2v2 with your side's second slot empty: use the sim's teams directly
    this.picks = [...mine, ...enemies];
    this.tourney = null;
    const o = l.opts ?? {};
    const extra: Partial<SimOpts> = {};
    for (const k of ['teamHpMul', 'timeLimit', 'hpMul', 'startHpPct', 'draftRules'] as const) if (o[k] !== undefined) (extra as Record<string, unknown>)[k] = o[k];
    if (l.classic && !extra.timeLimit) extra.timeLimit = 99;
    let outcome = { won: false, stars: 0, reason: '' };
    let recruits: FighterDef[] = [];
    this.spec = {
      kind: 'story',
      arena: storyArena(l),
      blue: mine.length,
      gacha: !l.classic,
      control: ['human', 'cpu'],
      names: ['You', enemies.map((d) => d.displayName).join(' & ')],
      startCards: [o.myCards ?? [], o.enemyCards ?? []],
      cpuDraftSkill: l.chapter === 1 && !l.id.endsWith('-4') ? 'random' : 'smart',
      extra,
      onEnd: (sim) => {
        outcome = judge(l, sim);
        const p = loadProgress();
        const before = new Set(p.unlocked);
        if (outcome.won) {
          p.stars[l.id] = Math.max(p.stars[l.id] ?? 0, outcome.stars);
          p.best[l.id] = Math.min(p.best[l.id] ?? Infinity, Math.round(sim.t));
          for (const id of l.unlocks) if (!p.unlocked.includes(id)) p.unlocked.push(id);
          saveProgress(p);
        }
        recruits = l.unlocks.filter((id) => !before.has(id) && p.unlocked.includes(id)).map((id) => byId(id)!);
        this.hud.callout(outcome.won ? 'CLEARED!' : 'DEFEAT', outcome.won ? '#6dff9a' : '#ff5a46');
      },
      result: () => {
        const i = LEVELS.indexOf(l);
        return storyResultHtml(l, outcome.won, outcome.stars, loadProgress().stars[l.id] ?? 0, outcome.reason, recruits, i < LEVELS.length - 1);
      },
    };
    this.start(this.randomSeed());
  }

  storyNext() {
    const i = LEVELS.indexOf(this.level!);
    const next = LEVELS[i + 1];
    if (next) this.showLevel(next.id);
    else this.showStory();
  }

  storyRetry() {
    if (this.level) this.startLevel(this.level);
  }

  // ---------------- tournament ----------------
  startTourney(entries: Entry[], format: Format, arena?: ArenaChoice) {
    const shuffled = entries.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    this.tEntries = entries;
    this.tourney = createTournament(shuffled, format, this.randomSeed(), arena);
    this.showBracket();
  }

  showBracket() {
    const t = this.tourney;
    if (!t) return this.showSelect();
    this.leaveMatch();
    this.spec = { kind: 'tourney', gacha: false, control: ['cpu', 'cpu'], arena: t.arena };
    this.started = false;
    this.match = null;
    this.paused = false;
    this.introT = 0;
    this.intro?.stop();
    this.replaying = false;
    document.body.classList.remove('replaying');
    this.sfx.mood('menu');
    document.body.classList.add('selecting');
    this.sfx.stopAll();
    this.cutscene?.stop();
    const def = (id: string) => byId(id)!;
    const skipWhile = (keep: (r: number) => boolean) => {
      for (let n = nextMatch(t); n && keep(n.r); n = nextMatch(t)) {
        const sim = simulate(n.m, def, t.arena);
        report(t, n.r, n.i, decide(sim), describe(sim));
      }
      this.showBracket();
    };
    if (champion(t) && this.champSounded !== t) {
      this.champSounded = t;
      this.sfx.jingle('champion');
    }
    renderBracket(this.panel, t, def, {
      watch: () => {
        const n = nextMatch(t);
        if (!n) return;
        this.picks = [...n.m.a!, ...n.m.b!].map(def);
        this.match = { r: n.r, i: n.i, seed: n.m.seed };
        this.start(n.m.seed);
      },
      skip: () => {
        const n = nextMatch(t);
        if (n) {
          const sim = simulate(n.m, def, t.arena);
          report(t, n.r, n.i, decide(sim), describe(sim));
        }
        this.showBracket();
      },
      skipRound: () => {
        const r0 = nextMatch(t)?.r;
        skipWhile((r) => r === r0);
      },
      skipAll: () => skipWhile(() => true),
      quit: () => {
        this.tourney = null;
        this.showSelect();
      },
      again: () => this.startTourney(this.tEntries, t.format, t.arena),
    });
  }

  /** A watched bracket match ended: write the result in (only the first time, only for its own seed). */
  private reportMatch() {
    const t = this.tourney, m = this.match;
    if (!t || !m || this.sim.seed !== m.seed) return;
    report(t, m.r, m.i, decide(this.sim), describe(this.sim));
  }

  get selecting() {
    return this.panel.classList.contains('wide');
  }

  start(seed = this.seed, arenaSettled = false) {
    this.sfx.init();
    if (arenaSettled) {
      void this.begin(seed);
      return;
    }
    this.started = false;
    document.body.classList.add('selecting');
    showArenaSelect(this.panel, {
      choose: choice => this.revealArena(seed, choice, arena => {
        this.spec = { ...this.spec, arena };
        void this.begin(seed);
      }),
      back: () => {
        if (this.spec.kind === 'story') this.showStory();
        else if (this.tourney) this.showBracket();
        else this.showSelect(!!this.spec.extra?.manual);
      },
      sound: kind => this.sfx.ui(kind),
    });
  }

  private revealArena(seed: number, choice: ArenaChoice, done: (arena: ArenaId) => void) {
    const arena = choice === 'auto' ? randomArena(seed) : choice;
    showArenaSelect(this.panel, {
      settled: arena, random: choice === 'auto', sound: kind => this.sfx.ui(kind),
      done: () => done(arena),
    });
  }

  /** Classic: straight into the fight. Gacha: the pre-fight pick first. */
  private async begin(seed: number) {
    this.seed = seed;
    this.draftLog = [];
    this.drafting = false;
    if (this.spec.gacha) {
      this.started = false;
      this.panel.classList.remove('show', 'wide');
      document.body.classList.remove('selecting');
      document.body.classList.add('drafting');
      this.sfx.mood('menu');
      const spec = this.spec;
      if (!await this.draftRound(0) || spec !== this.spec) return;
      if ((!spec.sharedDraft || spec.sharedDraft.families) && (!await this.draftRound(1) || spec !== this.spec)) return;
      document.body.classList.remove('drafting');
    }
    this.started = true;
    this.newFight(seed);
  }

  /** Sim options for the current match (Gacha settings, Story twists, starting cards). */
  private simOpts(seed: number): SimOpts {
    const shared = this.spec.sharedDraft;
    const families = this.spec.gacha && (!shared || shared.families);
    const pre = (t: Team) => [...(this.spec.startCards?.[t] ?? []), ...this.draftLog.filter(p => p.team === t && p.pick < (families ? 2 : 1)).map(p => p.id)];
    const format = shared && !shared.contextual ? undefined : gachaFormat({ tag: this.teams().some(team => team.length > 1), manual: !!this.spec.extra?.manual });
    const start = [pre(0), pre(1)];
    const base: SimOpts = families ? gachaOpts(start, format) : this.spec.gacha ? legacyOpts(start, format) : { cards: start };
    if (shared?.legacy) Object.assign(base, { hpMul: 4.2, timeLimit: 180, surgeEvery: 20, overtimeAt: 100 });
    const arena = resolveMatchArena(this.spec.arena, this.picks.map(fighter => fighter.id), seed);
    return { ...base, arenaSize: this.spec.extra?.manual ? MANUAL_ARENA_SIZE : MATCH_ARENA_SIZE, ...this.spec.extra, arena };
  }

  /** how many picks are on Blue (the rest are Red) */
  get blueCount() {
    return this.spec.blue ?? this.picks.length / 2;
  }

  private teams(): [FighterDef[], FighterDef[]] {
    const h = this.blueCount;
    return [this.picks.slice(0, h), this.picks.slice(h)];
  }

  /**
   * One Gacha pick for both sides (pick 0 = before the fight). Each side's controller chooses:
   * the draft overlay for you, a seeded random pick for the CPU, the network for a remote player.
   * Resolves false if the match was abandoned meanwhile.
   */
  private draftTitle(pick: number, golden: boolean) {
    return pick === 0 ? 'Choose an opening tool' : pick === 1 ? 'Choose an opening perk' : golden ? 'Golden draft' : 'Card draft';
  }

  private async draftRound(pick: number, live = false): Promise<boolean> {
    const spec = this.spec;
    const teams = this.teams();
    const rules = spec.extra?.draftRules ?? REVAMP;
    const format = gachaFormat({ tag: teams.some(team => team.length > 1), manual: !!spec.extra?.manual });
    const families = !spec.sharedDraft || spec.sharedDraft.families;
    const golden = !!families && goldenDraft(pick, rules);
    let humanDrafted = false;
    const choose = async (team: Team): Promise<string> => {
      let reroll = 0;
      const preset = spec.sharedDraft?.log.find(p => p.team === team && p.pick === pick);
      if (preset) return preset.id;
      const ids = [...(spec.startCards?.[team] ?? []), ...this.draftLog.filter(p => p.team === team && p.pick < pick).map(p => p.id)];
      if (!families) return legacyCpu(this.seed, team, pick, legacyOffers(this.seed, team, pick, 0, teams[team], ids, format))?.id ?? '';
      const loadout = loadoutFromCards(ids);
      const offers = (attempt = reroll) => offersFor(this.seed, team, pick, attempt, teams[team], loadout, format, rules.goldenPicks);
      const fallback = () => cpuPick(this.seed, team, pick, offers(), loadout, spec.cpuDraftSkill);
      if (spec.control[team] === 'cpu') return fallback().id;
      if (spec.control[team] === 'remote') return spec.remote?.pick(team, pick, offers) ?? '';
      const rerollCards = () => {
        reroll++;
        this.sfx.ui('tab');
        return offers();
      };
      const count = rerollsFor(pick, rules.goldenPicks);
      let card: Card;
      if (live) {
        card = await new Promise<Card>(resolve => this.liveDraft.show(offers(), loadout, count, rerollCards, resolve, this.select.detailed, fallback));
      } else {
        this.chat.close(false);
        if (golden) this.sfx.jingle('intro');
        // the second opening pick follows straight on from the first: no second banner
        if (pick !== 1 || !this.draft.visible) await this.draft.intro(...this.draftBanner(pick, golden, rules.schedule.length), golden);
        if (spec !== this.spec) return '';
        humanDrafted = true;
        card = await this.draft.pick({
          title: this.draftTitle(pick, golden),
          subtitle: pick === 0 ? 'Tools act on their own.' : pick === 1 ? 'Level a paired tool to level 3 to evolve it in a golden draft.' : 'Combat is paused while you draft.',
          offers: offers(), rerollsLeft: count, timer: pick < 2 ? 25 : 12,
          detailed: this.select.detailed, team: teams[team], owned: [], rivalOwned: [], rivalName: '',
          loadout, golden, pick, fallback,
        }, rerollCards);
      }
      this.sfx.ui('go');
      spec.remote?.send(team, pick, reroll, card.id);
      return card.id;
    };
    const ids = await Promise.all(([0, 1] as Team[]).map(choose));
    if (spec !== this.spec) return false;
    ids.forEach((id, team) => { if (id) this.draftLog.push({ team: team as Team, pick, id }); });
    // the overlay stays up (with its waiting note) until every side has picked; the first opening
    // pick leads straight into the second, so it doesn't play the exit
    if (humanDrafted && pick !== 0) await this.draft.outro();
    if (spec !== this.spec) return false;
    this.lastDraftHuman = humanDrafted;
    return true;
  }

  /** Slow the last half second before a draft pauses the fight, so it settles instead of stopping dead. */
  private draftWindDown() {
    if (this.roomLink || this.replaying || !this.spec.gacha || !this.spec.control.includes('human')) return 1;
    const left = this.sim.nextDraftIn;
    return left === null || left > 0.5 ? 1 : Math.max(0.3, left / 0.5);
  }

  /** The intro banner for a draft: what kind of pick and which number of the match. */
  private draftBanner(pick: number, golden: boolean, total: number): [string, string] {
    if (pick === 0) return ['Card draft', 'Choose an opening tool, then a perk'];
    if (golden) return ['Golden draft', `Pick ${pick + 1} of ${total} · evolutions unlock here`];
    return ['Card draft', `Pick ${pick + 1} of ${total} · the fight is paused`];
  }

  /** Replays re-apply recorded picks at the original tick. */
  private autoSurge(sim: Sim) {
    if (sim.pendingDraft) {
      const missing = sim.pendingDraft.sides.filter(team => !this.draftLog.some(p => p.team === team && p.pick === sim.pendingDraft!.pick));
      if (missing.length) {
        for (const team of missing) {
          const loadout = sim.fighters.find(f => f.team === team)!.loadout!;
          const pick = sim.pendingDraft.pick;
          const offers = offersFor(sim.seed, team, pick, 0, sim.fighters.filter(f => f.team === team).map(f => f.baseDef), loadout, sim.opts.gachaFormat, sim.opts.draftRules?.goldenPicks);
          this.draftLog.push({ team, pick, id: cpuPick(sim.seed, team, pick, offers, loadout).id });
        }
      }
      sim.resolveDraft(this.draftLog);
    } else {
      for (const p of this.draftLog) if (p.pick === sim.surges) sim.addCard(p.team, p.id);
      sim.resume();
    }
  }

  private async surge() {
    if (this.drafting) return;
    this.drafting = true;
    const sim = this.sim, n = sim.surges;
    const watching = this.spec.control.every((c) => c !== 'human');
    if (watching) this.hud.callout('CARD PICK!', '#a35cff');
    if (!await this.draftRound(n) || sim !== this.sim) return;
    if (sim.pendingDraft) this.handle(sim.resolveDraft(this.draftLog) ?? []);
    else this.autoSurge(sim);
    if (this.lastDraftHuman) {
      // ease back into the fight instead of snapping to full speed
      this.juice.slowmo(0.35, 0.55);
      this.hud.callout('FIGHT!', '#ffd23f');
    }
    this.drafting = false;
  }

  // ---------------- buff panel ----------------
  toggleBuffs() {
    if (!this.spec.gacha && !this.sim.fighters.some((f) => f.cards.length)) return;
    if (this.buffsEl.classList.contains('show')) return this.hideBuffs();
    if (this.sim.opts.royale && this.roomLink?.view.phase === 'draft' && this.draft.open) return;
    if (this.sim.opts.royale) {
      this.buffsEl.innerHTML = buffPanelHtml(this.sim.fighters.map((f) => this.spec.names?.[f.team] ?? f.def.displayName), this.sim.fighters.map((f) => f.cards), this.select.detailed,
        this.sim.opts.draftRules ? this.sim.fighters.map((f) => f.loadout ?? {}) : undefined);
      this.buffsEl.classList.add('show');
      return;
    }
    const cards: [string[], string[]] = [0, 1].map((t) => this.sim.fighters.find((f) => f.team === t)?.cards ?? []) as [string[], string[]];
    const names = this.spec.names ?? [this.teams()[0].map((d) => d.displayName).join(' & '), this.teams()[1].map((d) => d.displayName).join(' & ')];
    const loadouts = this.sim.opts.draftRules ? [0, 1].map((t) => this.sim.fighters.find((f) => f.team === t)?.loadout ?? {}) : undefined;
    this.buffsEl.innerHTML = buffPanelHtml(names as [string, string], cards, this.select.detailed, loadouts);
    this.buffsEl.classList.add('show');
    this.paused = true;
  }

  hideBuffs() {
    if (!this.buffsEl?.classList.contains('show')) return;
    this.buffsEl.classList.remove('show');
    this.paused = false;
  }

  // ---------------- loop ----------------
  private frame(rawDt: number) {
    const wallDt = this.pacer.step(rawDt);
    const dt = wallDt;
    this.juice.update(dt);
    this.sfx.update(dt);
    let simDt = 0;
    const before = this.sim?.t ?? 0;

    const room = this.roomLink;
    const speed = playbackRate(this.speed, !this.canSetOfflineSpeed, this.replaying);
    this.roomAlpha = 1;
    if (room && this.roomRun) {
      this.juice.hitstop = Math.max(0, this.juice.hitstop - dt);
      simDt = this.tickRoom(room, this.roomRun);
    } else if (this.introT > 0) {
      // VS splash: hold the fight until it's done
      this.introT -= dt;
      if (this.introT <= 0) {
        // Offline only: if the heroes' sheets are still loading or uploading, hold the bell a moment
        // (≤ 1.5 s) so the uploads land here instead of stalling the first seconds of the fight.
        if (this.scene.warming && this.introHold < 1.5) {
          this.introHold += dt;
          this.introT = 1e-3;
        } else this.beginFight();
      }
    } else if (this.cutT > 0) {
      // special-move cutscene: time is frozen
      this.cutT -= dt;
      if (this.cutT <= 0) {
        const rest = this.pending;
        this.pending = [];
        this.handle(rest, true);
      }
    } else {
      const running = this.started && !this.paused && !this.sim.over;
      if (running || (this.started && this.sim.over && this.juice.slowmoT > 0)) {
        if (this.juice.hitstop > 0) {
          this.juice.hitstop -= dt;
        } else if (!this.sim.over) {
          this.acc += wallDt * COMBAT_PACE * speed * this.pacer.timeScale(this.juice.timeScale, dt) * this.draftWindDown();
          while (this.acc >= DT && !this.sim.over) {
            const pending = this.sim.pendingDraft;
            if (!this.recording && pending?.live && !this.sim.cinematic) {
              const seconds = Math.max(0, (pending.applyAt - this.sim.tick) * DT);
              this.liveDraft.update(seconds);
              if (!seconds) {
                if (this.replaying) this.autoSurge(this.sim);
                else {
                  const events = this.sim.resolveDraft(this.draftLog);
                  if (!events) { this.acc = 0; break; }
                  this.handle(events);
                }
              }
            }
            this.acc -= DT;
            simDt += DT;
            if (this.manualBattle && !this.recording) {
              const input = this.manualControls.sample();
              if (this.devRecipe && !this.replaying) logInput(this.devRecipe, this.sim.tick, input, this.devLastInput);
              this.sim.setManualInput(0, input);
              this.manualControls.consume();
            }
            const events = this.recording ? this.recording.runner.step() : this.sim.step();
            this.handle(events);
            const live = events.find(event => event.type === 'draft');
            if (live?.type === 'draft' && !this.replaying && !this.recording) void this.draftRound(live.n, true);
            if (this.sim.over) this.liveDraft.cancel();
            if (this.manualBattle && !this.sim.over) this.juice.hitstop = Math.min(0.03, this.juice.hitstop);
            if (this.sim.paused) {
              // gacha surge: replays re-apply the recorded picks; live fights ask each side
              this.acc = 0;
              if (this.replaying) this.autoSurge(this.sim);
              else void this.surge();
              break;
            }
            if (this.juice.hitstop > 0 || this.cutT > 0) break; // freeze right on the impact frame
          }
        }
      }
    }
    if (this.replaying && this.ko && !this.sim.over) {
      // replay camera: close on the fighter who's about to fall
      const v = this.sim.fighters[this.ko.victim];
      this.scene.focus = { x: v.x, y: v.y - 60, zoomMul: 1.3 + Math.min(0.35, (this.sim.tick - (this.ko.tick - 170)) / 400) };
    }
    const frozen = this.juice.hitstop > 0 || this.cutT > 0 || this.introT > 0;
    const alpha = room ? this.roomAlpha : this.frameBlend.local(this.sim.tick, Math.min(1, this.acc / DT), frozen);
    const roomReady = !room || (
      this.roomRun?.fightBuilt && !this.roomRun.blocked && !this.roomRun.shownResult &&
      room.view.phase === 'fight' && room.clock() >= room.view.at
    );
    const battle = this.started && !this.sim.over && !this.sim.paused && !this.drafting && roomReady;
    this.hud.update(this.sim, dt, !!battle && this.introT <= 0 && !this.replaying);
    const fighter = this.manualBattle ? this.sim.fighters.find((f) => f.team === (this.spec.localSide ?? 0)) : undefined;
    if (fighter) {
      const visible = this.started && !this.sim.over && (!room || room.view.phase === 'fight');
      const spectating = !!this.sim.opts.royale && fighter.state === 'ko';
      const active = !!battle && (!room || room.inputReady) && !this.paused && this.introT <= 0 && !this.chat.open && !this.panel.classList.contains('show');
      this.manualControls.show(visible, active && !spectating, spectating);
      if (active && !spectating) this.manualControls.update(fighter, this.sim.targetInReach(fighter));
      const battlefield = this.scene.syncBattlefield(this.sim, this.spec.localSide);
      for (const combatant of this.sim.fighters) {
        const attacking = combatant.state === 'windup' || combatant.state === 'charge';
        const aiming = active && this.sim.battlefield(combatant) === battlefield && (attacking || (combatant === fighter && this.manualControls.aimingAttack));
        this.scene.showAttackRange(combatant.team, combatant, this.sim.foeOf(combatant),
          aiming, this.sim.targetInReach(combatant), alpha, dt, this.sim.reachOf(combatant));
      }
    }
    const sequence = this.sim.cinematic;
    const ssrZoom = !sequence || this.cutMode === 'off' || this.replaying ? 1
      : this.cutMode === 'full' && this.specialCasts[sequence.a] === 1 ? 1.33 : 1.15;
    this.cutscene.sequence(sequence ? this.sim.fighters[sequence.a].def : undefined, ssrZoom > 1, sequence ? sequence.frame / sequence.length : 0);
    this.scene.hudInsets = this.started && !this.replaying ? this.hud.arenaInsets : undefined;
    // big texture uploads only while nothing is in motion yet (menus, the VS splash, a held intro)
    this.scene.prefight = !this.started || this.introT > 0;
    this.scene.render(this.sim, alpha, wallDt, simDt || (this.sim.over ? dt * this.juice.timeScale : 0), this.spec.localSide, ssrZoom, Math.max(0, this.sim.t - before), speed);
    this.hud.trackFighters(!!battle && this.introT <= 0 && !this.replaying, this.scene.app.screen,
      idx => this.scene.views[idx]?.root.visible ? this.scene.views[idx].overheadAnchor() : undefined);
    const audible = battle && !this.paused && this.introT <= 0;
    for (const f of this.sim.fighters)
      this.sfx.charge(f.idx, audible && !frozen && f.state === 'charge' ? Math.min(1, f.stateT / f.stateDur) : null);

    if (this.started && (!battle || this.replaying)) this.sfx.mood('off');
    if (audible && !this.replaying) {
      const low = this.sim.fighters.some((f) => f.state !== 'ko' && f.hp / f.maxHp < 0.3);
      const left = this.sim.timeLimit - this.sim.t;
      this.sfx.mood(low || left < 15 ? 'tense' : 'fight');
      if (room || !frozen) {
        // The room clock keeps running through local effects.
        const sec = Math.ceil(left);
        if (simDt > 0 && sec > 0 && sec <= 10 && (this.lastTick < 0 || sec < this.lastTick)) {
          this.lastTick = sec;
          this.sfx.tick(sec <= 3);
        }
        this.heartT -= dt;
        if (simDt > 0 && low && this.heartT <= 0) {
          this.heartT = 0.85;
          this.sfx.heartbeat();
        }
      }
    }

    if (!room && this.endT >= 0 && this.cutT <= 0) {
      this.endT -= dt;
      if (!this.recording && !this.manualBattle && this.endT < 0 && this.ko && !this.replaying && !this.replayed && this.juice.enabled && this.replayOn && this.sim.over && this.sim.tick === this.ko.tick) {
        this.startReplay();
      } else if (this.endT < 0) {
        const recording = this.recording;
        if (recording) {
          recording.finish();
          this.recording = undefined;
          this.devRecipe = recording.recipe;
          this.speed = recording.speed;
          this.cutMode = recording.cutMode;
          this.sfx.setMuted(recording.muted);
          document.body.classList.remove('recording-match');
          recording.applyLayout();
        }
        this.chat.close(false);
        this.replaying = false;
        this.scene.focus = null;
        document.body.classList.remove('replaying');
        const inBracket = this.tourney && this.match && this.sim.seed === this.match.seed;
        if (this.spec.result) {
          this.panel.onclick = null;
          this.panel.classList.remove('wide');
          this.panel.innerHTML = this.spec.result();
          this.panel.classList.add('show');
        } else renderResults(this.panel, this.sim, TEAM_HEX, inBracket ? { tourney: roundName(this.tourney!, this.match!.r), cardReport: this.cardReport() } : { actions: this.spec.resultActions, names: this.spec.names, localSide: this.spec.localSide, winner: this.legacyWinner, rating: this.legacyRating, cardReport: this.cardReport() });
        if (devMode() && this.devRecipe) this.panel.querySelector('.actions')?.insertAdjacentHTML('beforeend', '<button data-act="devexport">Export video</button>');
      }
    }
  }

  /** dev video export: the current offline match's recipe and its last logged input */
  private devRecipe: ReplayRecipe | null = null;
  private devLastInput: { v?: ManualInput } = {};
  private recording?: {
    runner: RecipeRunner;
    recipe: ReplayRecipe;
    finish: () => void;
    speed: OfflineSpeed;
    cutMode: CutsceneMode;
    muted: boolean;
    applyLayout: () => void;
  };
  private requestingCapture = false;
  get recordingMatch() { return !!this.recording; }

  async exportVideo(applyLayout: () => void) {
    const recipe = this.devRecipe;
    const stage = document.getElementById('stage');
    if (!recipe || !stage || this.recording || this.requestingCapture) return;
    this.requestingCapture = true;
    try {
      const capture = await captureMatch(stage, recipe.mode, () => this.sfx.captureOutput());
      if (this.devRecipe !== recipe) { capture.finish(); return; }
      const runner = new RecipeRunner(recipe);
      const speed = this.speed;
      const cutMode = this.cutMode;
      this.paused = false;
      this.started = true;
      this.speed = 1;
      this.cutMode = 'full';
      this.recording = { runner, recipe, finish: capture.finish, speed, cutMode, muted: this.sfx.muted, applyLayout };
      this.sfx.setMuted(false);
      document.body.classList.add('recording-match');
      applyLayout();
      this.newFight(recipe.seed, runner.sim);
      requestAnimationFrame(() => requestAnimationFrame(() => capture.start()));
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'NotAllowedError')) {
        window.alert(error instanceof Error ? error.message : 'Could not record this match.');
      }
    } finally {
      this.requestingCapture = false;
    }
  }

  /** KO replays on/off (the R key shortcut row in main.ts toggles it) */
  replayOn = true;
  /** who last hit each fighter (for the replay camera) */
  private lastHitBy: Record<number, number> = {};
  /** Gacha: which card did what (callouts and the match report); render-only */
  private ledger: CardLedger | null = null;
  /** Gacha: a freshly drafted tool's first trigger plays in slow motion */
  private cardImpact = new Map<number, { id: string; until: number }>();
  private calloutRow = new Map<number, { t: number; n: number }>();

  /** the card report for the current Gacha match, if one was tracked */
  private cardReport() {
    // the KO replay swaps in a re-simulated copy of the same fight, so match it by seed and cards
    const same = this.ledger && (this.ledger.sim === this.sim || (this.ledger.sim.seed === this.sim.seed
      && this.ledger.sim.fighters.every((f, i) => f.cards.join() === this.sim.fighters[i]?.cards.join())));
    return same && this.sim.opts.draftRules ? this.ledger!.report() : undefined;
  }

  private showCardCallout(c: CardCallout, big = false) {
    const fx = this.scene.fx;
    const on = this.juice.enabled;
    const v = this.scene.views[c.fighter];
    if (!v) return;
    // stack callouts that land close together so they don't overlap
    const row = this.calloutRow.get(c.fighter);
    const n = row && this.sim.t - row.t < .6 ? (row.n + 1) % 3 : 0;
    this.calloutRow.set(c.fighter, { t: this.sim.t, n });
    const hd = v.point('head');
    const color = { dmg: 0xffb36b, heal: 0x6dff9a, block: 0x9fd8ff, shield: 0x9fd8ff, proc: 0xffd23f }[c.tone];
    fx.text(hd.x + 46, hd.y - 34 - n * 24, c.text, { color: big ? 0xffd23f : color, size: big ? (on ? 28 : 22) : (on ? 19 : 15), toss: false, dur: big ? 1.6 : 1 });
  }

  /** card bookkeeping for one event: callouts, and the slow-motion first trigger of a new tool */
  private trackCard(events: SimEvent[], k: number) {
    if (!this.sim.opts.draftRules || this.replaying) return;
    if (this.ledger?.sim !== this.sim) { this.ledger = new CardLedger(this.sim); this.cardImpact.clear(); }
    const e = events[k];
    const royale = !!this.sim.opts.royale;
    let impact = false;
    if (e.type === 'device' && e.kind === 'fire') {
      const team = this.sim.fighters[e.a].team;
      const want = this.cardImpact.get(team);
      if (want && this.sim.t <= want.until && (want.id === e.id || FAMILY_BY_ID.get(want.id)?.evolves?.tool === e.id)) {
        this.cardImpact.delete(team);
        impact = !royale;
        if (impact && this.juice.enabled) {
          const f = this.sim.fighters[e.a];
          if (!this.roomLink) this.juice.slowmo(0.3, 0.6);
          this.scene.fx.ring(f.x, f.y, 0xffd23f, 130, 0.5, 6);
        }
      }
    }
    const call = this.ledger.observe(events, k);
    if (royale) return;
    if (impact && e.type === 'device') {
      const card = FAMILY_BY_ID.get(e.id);
      const level = e.level && e.level > 1 && e.level < 4 ? ` ★${e.level}` : '';
      if (card) this.showCardCallout({ fighter: e.a, card, text: `${card.glyph} ${card.name}${level}`, tone: 'proc' }, true);
    } else if (call) this.showCardCallout(call);
  }

  // ---------------- events → feel ----------------
  private showElimination(event: Extract<SimEvent, { type: 'ko' }>) {
    const label = (idx: number) => {
      const fighter = this.sim.fighters[idx];
      return this.spec.names?.[fighter.team] || fighter.def.displayName;
    };
    this.hud.elimination(label(event.b), event.by === undefined ? undefined : label(event.by));
  }

  private handle(events: SimEvent[], resumedSpecial = false) {
    const j = this.juice;
    const fx = this.scene.fx;
    const on = j.enabled;
    const F = this.sim.fighters;
    const royale = !!this.sim.opts.royale;
    const view = (i: number) => this.scene.views[i];
    const sc = (i: number) => this.scene.views[i].visualSize / DEPTH.k;
    const showDamage = (target: number, amount: number, critical = false, source: DamageSource = 'basic') =>
      fx.damage(target, () => view(target).point('chest'), amount, critical, source);

    const localAction = (i: number) => this.manualBattle && F[i].team === (this.spec.localSide ?? 0);
    const battlefield = this.scene.syncBattlefield(this.sim, this.spec.localSide);
    for (let k = 0; k < events.length; k++) {
      const e = events[k];
      if (e.type === 'hit') this.lastHitBy[e.b] = e.a;
      if (e.type !== 'ko' && e.type !== 'end') {
        const source = 'a' in e ? F[e.a] : 'b' in e && e.b !== undefined ? F[e.b] : undefined;
        if (source && this.sim.battlefield(source) !== battlefield) continue;
        if (e.type === 'hazard') {
          const hazard = this.sim.hazards.find(h => h.id === e.id);
          if (hazard && this.sim.hazardBattlefield(hazard) !== battlefield) continue;
        }
      }
      this.trackCard(events, k);
      // place this event's sounds in the stereo field (its point, else the acting / struck fighter)
      this.sfx.at?.('x' in e ? e : 'a' in e && typeof e.a === 'number' ? F[e.a] : 'b' in e && typeof e.b === 'number' ? F[e.b] : undefined, this.sim.arenaSize);
      switch (e.type) {
        case 'cinematic':
          if (on && this.cutMode === 'full' && !this.replaying && this.specialCasts[e.a] === 1) {
            this.hud.flash(.16, 125);
          }
          break;
        case 'ssr-layer':
          this.scene.cueSsrLayer(e);
          break;
        case 'swing': {
          // Keep the actual wind-up and swing pose readable on misses.
          const a = F[e.a];
          const sh = view(e.a).point('shoulder');
          const { style, prop } = attackStyle(a.def.id);
          const variant = srVariant(a);
          const variantAttack = variant && variant !== 'mounted' ? `sr-${variant}${a.def.id === 'stage-magician' ? '-bolt' : ''}` : undefined;
          const srBasic = variantAttack ?? ({ 'drone-operator': 'sr-drone-bolt', 'observatory-keeper': 'sr-star-bolt', puppeteer: 'sr-puppet-whip' } as Record<string, string>)[a.def.id];
          if (localAction(e.a) && !e.inReach) this.manualControls.outcome(e.path?.cover ? 'Blocked by cover' : 'Out of reach', 'miss');
          if (e.path) {
            const flip = e.path.x >= a.x ? 1 : -1;
            const origin = view(e.a).point('attack');
            const x = e.path.x;
            const y = e.path.y + (origin.y - a.y);
            const art = skillArtKey(a.def.id, e.heavy ? 'heavy-effect' : 'basic-effect');
            const skillArt = skillArtKey(a.def.id, 'active-effect');
            const combat = combatArtKey(a.def.id, e.heavy ? 'charge' : 'attack');
            const projectile = [srBasic, art, prop, skillArt, combat].find(key => propTex(key));
            if (style === 'shoot') {
              this.sfx.shot(a.def.id, e.heavy);
              const rifle = a.def.id === 'soldier';
              const muzzle = rifle ? redoKitKey(a.def.id, e.heavy ? 'rifle-heavy-muzzle' : 'rifle-muzzle') : !e.heavy ? art : undefined;
              const rifleTracer = e.heavy ? 'rifle-heavy-tracer' : a.kit.shots % 2 ? 'rifle-tracer' : 'rifle-tracer-alt';
              const tracer = rifle ? redoKitKey(a.def.id, rifleTracer) : e.heavy ? art : undefined;
              fx.propPop(muzzle, origin.x, origin.y, 40, .1, { flip });
              fx.tracer(origin.x, origin.y, x, y, e.heavy ? 0xffbc69 : 0xffefc5, .075,
                tracer && propTex(tracer) ? tracer : undefined, true);
            } else {
              this.sfx.whoosh(e.heavy, e.inReach ? .75 : .42, a.def.id);
              fx.tracer(origin.x, origin.y, x, y, e.heavy ? 0xffd16e : a.def.accent,
                style === 'toss' || style === 'kick' ? .15 : .10, projectile, style === 'cast');
            }
            if (e.path.cover) fx.sparks(x, y, flip, 0, e.heavy ? 7 : 4, 0xffe4a3);
            break;
          }
          this.sfx.whoosh(e.heavy, e.inReach ? 1 : 0.45, a.def.id);
          if ((style === 'thrust' || style === 'bash') && (e.inReach || localAction(e.a))) {
            const endpoint = view(e.a).point('attack');
            const art = skillArtKey(a.def.id, e.heavy ? 'heavy-effect' : 'basic-effect');
            if (fx.propPop(art, endpoint.x, endpoint.y, e.heavy ? 110 : 69, .16, {
              flip: Math.cos(a.face) < 0 ? -1 : 1,
            })) break;
            const start = { x: a.x, y: endpoint.y };
            const heading = a.face;
            fx.tracer(start.x, start.y, start.x + Math.cos(heading) * a.def.range * .65,
              start.y + Math.sin(heading) * a.def.range * .65, a.def.accent, .1);
            break;
          }
          const drawnTrail = (e.heavy ? ['charged-1', 'charged-2', 'charged-3'] : ['trail-1', 'trail-2', 'trail-3'])
            .some(name => propTex(redoFxKey(a.def.id, name)));
          if (drawnTrail) break;
          const trail = propTex(srBasic) ? srBasic : combatArtKey(a.def.id, e.heavy ? 'charge' : 'attack');
          if (on && (localAction(e.a) || (e.inReach && (e.heavy || (!royale && propTex(trail)))))) {
            const tip = view(e.a).point('tip');
            const flip = Math.cos(a.face) >= 0 ? 1 : -1;
            const angle = Math.atan2(Math.sin(a.face) * DEPTH.k * flip, Math.abs(Math.cos(a.face)));
            const painted = fx.propPop(trail, (sh.x + tip.x) / 2, (sh.y + tip.y) / 2, this.sim.reachOf(a) * (e.heavy ? .76 : .52), e.heavy ? .24 : .16, {
              angle, flip, alpha: e.inReach ? .88 : .4, layer: 'under',
            });
            if (painted) break;
            const tint = !e.inReach ? 0xa4adb4 : e.heavy ? 0xffc04a : TEAM_COLORS[a.team];
            fx.slash(sh.x, sh.y, a.face, this.sim.reachOf(a) * .68, tint, e.heavy, e.inReach ? .82 : .42);
          }
          break;
        }
        case 'miss': {
          this.sfx.miss();
          if (localAction(e.a)) this.manualControls.outcome('Miss', 'miss');
          if (!royale && !this.manualBattle) fx.text(e.x, e.y - HEIGHT * sc(e.b) - 50, 'MISS', { color: 0xb8b0a4, size: on ? 30 : 22, toss: false, dur: 0.7 });
          break;
        }
        case 'bounce': {
          view(e.a).wallSquash(e.nx, e.ny, e.speed);
          this.sfx.bounce(e.speed);
          if (on && e.speed > (royale ? 420 : 220)) fx.dust(e.x, e.y, 2 + Math.round(e.speed / 200), e.nx * 0.5, e.ny * 0.5);
          break;
        }
        case 'bump': {
          view(e.a).squash(5, -4);
          view(e.b).squash(5, -4);
          this.sfx.bump(e.force);
          if (e.force > 420) j.addTrauma(Math.min(.055, e.force / 12000));
          break;
        }
        case 'hit': {
          const b = F[e.b];
          const y = e.y - HEIGHT * sc(e.b);
          const heavy = e.heavy;
          const attacker = F[e.a];
          const specialLanded = e.skill && attacker.state === 'cast' && attacker.casting === 'special' &&
            this.specialFrames.get(e.a) !== attacker.stats.specials;
          if (specialLanded) this.specialFrames.set(e.a, attacker.stats.specials);
          if (e.skill) view(e.a).skillContact();
          const important = heavy || e.crit || specialLanded;
          this.sfx.hit(heavy, e.crit, F[e.a].def.id, e.skill, e.dmg / Math.max(1, b.maxHp));
          const drawnImpact = on && !e.skill && (
            (attacker.def.id === 'soldier' && fx.propPop(redoKitKey(attacker.def.id, 'rifle-impact'), e.x, y, heavy ? 64 : 40, .13)) ||
            view(e.a).impactStrip(e.x, y, heavy)
          );
          if (localAction(e.a)) this.manualControls.outcome(e.crit ? 'Critical hit' : e.heavy ? 'Heavy hit' : 'Hit', 'hit', e.dmg);
          if (!this.firstBlood && !this.replaying) {
            this.firstBlood = true;
            this.sfx.firstBlood();
            if (!royale) fx.text(e.x, y - 130, 'FIRST BLOOD!', { color: 0xff5a46, size: on ? 44 : 28, toss: false, dur: 1.3 });
          }
          const feel = feelOn(attacker.def.id);
          if (feel) {
            // new feel (render/feel.ts): the victim sells the hit, the attacker rocks back, the camera kicks
            view(e.b).hurt(e.dx, e.dy, heavy, e.crit);
            if (!e.skill) view(e.a).recoil(e.dx, heavy);
            if (important) j.kick(e.dx, e.dy, royale ? 2 : heavy ? 7 : 4);
          } else {
            view(e.b).hitFlash();
            view(e.b).squash(heavy ? 10 : 6, heavy ? -9 : -6);

          }
          if (important) {
            j.addHitstop(specialLanded ? .065 : heavy ? .05 : .035);
            j.addTrauma(royale ? .06 : specialLanded ? .17 : .12);
            if (!royale && specialLanded) j.addPunch(.025);
            else if (!royale && e.crit) j.addPunch(.014); // crits get their own small zoom punch
          }
          if (on && feel) {
            if (!drawnImpact && !e.skill && (!royale || heavy)) fx.propPop(combatArtKey(attacker.def.id, 'impact'), e.x, y, heavy ? 83 : 48, .18, { alpha: .85 });
            if (important && (!drawnImpact || specialLanded)) fx.impact(impactKind(attacker, e.skill), e.x, y, e.dx, e.dy, heavy, e.crit);
            if (heavy && !royale) fx.dust(b.x, b.y, 4, e.dx, e.dy);
          } else if (on) {
            const mech = F[e.a];
            const mechSpark = mech.def.id === 'mechanic' && (mech.kit.mechUntil ?? 0) > this.sim.t &&
              fx.propPop(skillArtKey(mech.def.id, 'mech-impact'), e.x, y, 73, .18);
            const painted = drawnImpact || mechSpark || (!e.skill && (!royale || heavy) &&
              fx.propPop(combatArtKey(F[e.a].def.id, 'impact'), e.x, y, heavy ? 83 : 48, .18, { alpha: .85 }));
            if (!painted) fx.sparks(e.x, y, e.dx, e.dy, heavy ? 12 : e.crit ? 9 : e.skill ? 4 : 2, e.crit ? 0xffe066 : 0xfff1c8);
            if (heavy || e.crit) fx.ring(e.x, y, e.crit ? 0xffe066 : 0xffffff, heavy ? 140 : 90, 0.3, heavy ? 10 : 6);
            if (heavy) fx.dust(b.x, b.y, 8, e.dx, e.dy);
          }
          showDamage(e.b, e.dmg, e.crit, !e.skill ? 'basic'
            : attacker.state === 'cast' && attacker.casting === 'special' ? 'special' : 'skill');

          break;
        }
        case 'blocked': {
          const y = e.y - HEIGHT * sc(e.b);
          view(e.b).shieldPop(false);
          this.sfx.block();
          if (localAction(e.a)) this.manualControls.outcome('Blocked', 'guard', e.dmg);
          view(e.b).squash(4, -2);
          if (on) fx.sparks(e.x, y, F[e.a].x - F[e.b].x, 0, 3, 0x8fd3ff, 350);
          showDamage(e.b, e.dmg, false, 'blocked');
          break;
        }
        case 'parry': {
          const y = e.y - HEIGHT * sc(e.b);
          view(e.b).shieldPop(true);
          this.sfx.parry();
          if (localAction(e.a)) this.manualControls.outcome('Parried', 'guard');
          view(e.a).hitFlash();
          j.addHitstop(.075);
          j.addTrauma(.13);
          j.addPunch(0.025);
          if (on) {
            fx.ring(e.x, y, 0x6ff0ff, 120, 0.35, 8, 1);
            fx.burstRing(e.x, y, 14, 0x6ff0ff, 420, 9);
          }
          fx.text(e.x, y - 130, 'PARRY!', { color: 0x6ff0ff, size: on ? 54 : 30, toss: false, dur: 1 });
          break;
        }
        case 'guardBreak': {
          const b = F[e.b];
          const y = e.y - HEIGHT * sc(e.b);
          this.sfx.guardBreak();
          view(e.b).hitFlash();
          j.addHitstop(0.11);
          j.addTrauma(0.45);
          j.addPunch(0.04);
          if (on) {
            fx.shards(e.x, y, 0x8fd3ff, 14);
            fx.ring(b.x, b.y, 0xff5a46, 120, 0.35, 8);
          }
          fx.text(e.x, y - 150, 'BREAK!', { color: 0xff5a46, size: on ? 62 : 30, toss: false, dur: 1.1 });
          break;
        }
        case 'interrupt': {
          const b = F[e.b];
          this.sfx.interrupt();
          fx.text(b.x, b.y - 150 * sc(e.b), 'INTERRUPTED', { color: 0xffa23a, size: on ? 34 : 24, toss: false });
          break;
        }
        case 'dodge': {
          const b = F[e.b];
          view(e.b).dodged();
          this.sfx.dash();
          if (localAction(e.a)) this.manualControls.outcome('Dodged', 'miss');
          if (on) fx.dust(b.x, b.y, 4, -e.dx, -e.dy);
          if (!royale && !this.manualBattle) fx.text(b.x, b.y - 140 * sc(e.b), 'DODGE', { color: 0xbfe8ff, size: on ? 32 : 22, toss: false });
          break;
        }
        case 'chargeStart': {
          const a = F[e.a];
          this.sfx.chargeStart();
          if (on) fx.ring(a.x, a.y, a.def.color, 90, 0.4, 5);
          if (this.manualBattle && on) fx.castBurst(a.x, a.y, 0xffdc83, false);
          break;
        }
        case 'chargeRelease': {
          const a = F[e.a];
          j.addTrauma(this.manualBattle ? 0.27 : 0.12);
          if (this.manualBattle) {
            view(e.a).squash(8, -5);
            if (a.team === (this.spec.localSide ?? 0)) this.manualControls.chargeReleased();
          }
          if (on) {
            fx.dust(a.x, a.y, this.manualBattle ? 11 : 6, Math.cos(a.face), Math.sin(a.face));
            if (this.manualBattle) fx.ring(a.x, a.y, 0xffcf73, 115, 0.35, 7);
          }
          break;
        }
        case 'wallSlam': {
          this.sfx.wallSlam();
          view(e.b).hitFlash();
          j.addHitstop(.04);
          j.addTrauma(.18);
          if (on) {
            fx.dust(e.x, e.y, 14, e.nx, e.ny);
            fx.shards(e.x, e.y - 40, 0x8a7560, 8);
            fx.propPop('dust', e.x, e.y - 30, 110, 0.5, { rise: 20 });
          }
          showDamage(e.b, e.dmg, false, 'impact');
          break;
        }
        case 'status': {
          if (e.kind === 'stun') this.sfx.stun();
          else this.sfx.status(e.kind);
          // visible cue: one pop per effect per target every 0.6 s, so stacking ticks don't spam it
          const key = e.b * 64 + STATUS_EFFECTS.indexOf(e.kind);
          const now = this.sim.t;
          if (on && (this.statusPopAt.get(key) ?? -9) + .6 <= now) {
            this.statusPopAt.set(key, now);
            const info = statusInfo(e.kind);
            const b = F[e.b];
            fx.statusPop(() => view(e.b).point('head'), { x: b.x, y: b.y }, info.label, info.path, info.harmful);
          }
          break;
        }
        case 'dot': {
          this.sfx.dot(e.kind);
          showDamage(e.b, e.dmg, false, e.kind === 'burn' || e.kind === 'poison' || e.kind === 'bleed' ? e.kind : 'dot');
          break;
        }
        case 'heal': {
          const b = F[e.b];
          this.sfx.heal();
          fx.text(b.x + 30, b.y - 130 * sc(e.b), `+${e.amount}`, { color: 0x6dff9a, size: on ? 36 : 24, toss: false, dur: 0.9 });
          if (on) for (let i = 0; i < 6; i++) fx.sparkle(b.x, b.y - 60, 0x6dff9a);
          break;
        }
        case 'cleanse': {
          const b = F[e.b];
          this.sfx.cleanse();
          fx.text(b.x, b.y - 200 * sc(e.b), 'CLEANSED', { color: 0xffffff, size: on ? 28 : 20, toss: false });
          if (on) fx.ring(b.x, b.y - 60, 0xffffff, 100, 0.4, 6, 1);
          break;
        }
        case 'note': {
          const b = F[e.b];
          if (!royale) fx.text(b.x - 40, b.y - 185 * sc(e.b), e.text, { color: e.color, size: on ? 30 : 22, toss: false, dur: 0.8 });
          if (on && e.text.replace(/[!.]+$/, '').toLowerCase() === b.def.passive.name.toLowerCase()) {
            fx.propPop(combatArtKey(b.def.id, 'passive-prop'), b.x, b.y - 140 * sc(e.b), 64, .6, { rise: 25 });
          }
          break;
        }
        case 'shieldHit': {
          const b = F[e.b];
          this.sfx.absorb();
          if (!royale) fx.text(b.x + 30, b.y - 150 * sc(e.b), `ABSORB ${e.absorbed}`, { color: 0x9fd8ff, size: on ? 26 : 20, toss: false, dur: 0.7 });
          break;
        }
        case 'specialReady': {
          this.sfx.specialReady();
          break;
        }
        case 'skill': {
          const a = F[e.a];
          const special = e.kind === 'special';
          if (special && !(resumedSpecial && k === 0)) {
            // Local battles hold the arena cues and impact until the cutscene clears.
            const casts = (this.specialCasts[e.a] = (this.specialCasts[e.a] ?? 0) + 1);
            const live = !this.canSetOfflineSpeed || royale || this.manualBattle || this.replaying;
            const mode = specialPresentation(this.cutMode, casts, live);
            this.sfx.special(a.def.id);
            if (mode !== 'off' && !live) {
              this.cutscene.play(a.def, a.team, mode);
              this.cutT = CUTSCENE_DUR[mode];
              this.pending = events.slice(k);
              return;
            }
            // presentation only: rooms/Royale never hold the sim for it (Royale fills the viewport)
            if (mode !== 'off' && live) this.cutscene.enqueueLive(a.def, a.team, mode, royale);
            if (mode !== 'off' && live && !royale) {
              const chest = view(e.a).point('chest');
              fx.text(chest.x, chest.y - 46 * sc(e.a), e.name,
                { color: TEAM_COLORS[a.team], size: 25, toss: false, dur: .8 });
            }
          }
          if (!special) this.sfx.skill(a.def.id);
          this.hud.skillFired(e.a, e.kind);
          this.castCues(e.a, special, castColor(a.def));
          if (royale && special) this.hud.announce(`${a.def.displayName}: ${e.name}`, '#ffd23f', 1);
          break;
        }
        case 'hazard': {
          this.sfx.hazard(e.kind, e.action);
          if (e.action === 'trigger') j.addTrauma(0.15);
          if (e.action === 'expire' && e.kind === 'hook') fx.text(e.x, e.y - 60, 'MISSED', { color: 0xb8b0a4, size: 24, toss: false, dur: 0.6 });
          break;
        }
        case 'skillLane':
          fx.skillLane(e.from, e.to, e.width, e.duration, TEAM_COLORS[F[e.a].team],
            e.impact ? laneVehicleArt(F[e.a].def.id) : undefined);
          break;
        case 'areaWarning':
          fx.areaWarning(e.x, e.y, e.radius, e.duration, TEAM_COLORS[F[e.a].team]);
          break;
        case 'fx':
          this.playFx(e);
          break;
        case 'ko': {
          const b = F[e.b];
          this.sfx.ko();
          if (royale && !this.replaying) this.showElimination(e);
          if (!this.sim.over && this.sim.battlefield(b) !== battlefield) break;
          if (!this.sim.over) {
            this.sfx.down();
            // a tag-team partner falls but the fight goes on: big hit, no slow-mo or zoom
            j.addHitstop(0.14);
            j.addTrauma(0.55);
            if (on) {
              fx.ring(b.x, b.y, 0xffffff, 200, 0.5, 10);
              fx.shards(b.x, b.y - 60, b.def.color, 12);
            }
            if (!royale) fx.text(b.x, b.y - 200 * sc(e.b), `${b.def.displayName.toUpperCase()} DOWN!`, { color: 0xff5a46, size: on ? 46 : 28, toss: false, dur: 1.4 });
            break;
          }
          j.addHitstop(0.18);
          j.addTrauma(0.7);
          j.slowmo(0.25, 1.4);
          this.scene.focus = on ? { x: b.x, y: b.y - 60, zoomMul: 1.45 } : null;
          if (on) {
            this.hud.flash(0.9, 260);
            fx.ring(b.x, b.y, 0xffffff, 260, 0.6, 14);
            fx.shards(b.x, b.y - 60, b.def.color, 18);
          }
          if (!royale) this.hud.callout('K.O.!');
          if (!this.replaying) this.ko = { tick: this.sim.tick, victim: e.b, killer: this.lastHitBy[e.b] ?? -1 };
          break;
        }
        case 'card': {
          // a card landed: flash it over that side's fighters
          const c = (this.sim.opts.draftRules ? FAMILY_BY_ID : CARD_BY_ID).get(e.id);
          if (!c || this.replaying) break;
          const fam = this.sim.opts.draftRules ? FAMILY_BY_ID.get(e.id)?.family : undefined;
          if (fam === 'tool' || fam === 'evolution') this.cardImpact.set(e.team, { id: e.id, until: this.sim.t + 15 });
          for (const f of F) if (f.team === e.team && f.state !== 'ko') {
            if (royale) continue; // The draft and Cards panel already show the choice.
            const hd = view(f.idx).point('head');
            fx.text(hd.x, hd.y - 60, `${c.glyph} ${c.name}`, { color: c.rarity === 'epic' ? 0xc89bff : c.rarity === 'rare' ? 0x8fb8ff : 0xb8e0a8, size: on ? 30 : 22, toss: false, dur: 1.4 });
            if (on) fx.ring(f.x, f.y, c.rarity === 'epic' ? 0xa35cff : c.rarity === 'rare' ? 0x4c8dff : 0x8fbf7a, 110, 0.5, 6);
            if (on) {
              const ch = view(f.idx).point('chest');
              fx.propPop('fx-pick', ch.x, ch.y, 150, 0.5, { additive: true });
              if (c.rarity === 'epic') fx.propPop('fx-epic', f.x, f.y - 10, 190, 0.9, { additive: true, layer: 'under' });
            }
          }
          this.sfx.status('empower');
          break;
        }
        case 'device': {
          // a tool levelled up or evolved: its new look pops in with a burst (the sprite swap is in the scene)
          if (this.replaying || (e.kind !== 'upgrade' && e.kind !== 'evolve' && e.kind !== 'absorb')) break;
          const f = F[e.a];
          if (!f || f.state === 'ko') break;
          const evolved = e.kind === 'evolve';
          if (e.kind === 'absorb') {
            if (on) fx.ring(f.x, f.y, 0x8fb8ff, 70, .25, 4);
            break;
          }
          const name = FAMILY_BY_ID.get(e.id)?.name ?? e.id;
          const hd = view(f.idx).point('head');
          if (evolved) {
            fx.text(hd.x, hd.y - 92, 'EVOLVED!', { color: 0xffd23f, size: on ? 34 : 24, toss: false, dur: 1.8 });
            fx.text(hd.x, hd.y - 62, name, { color: 0xfff1b8, size: on ? 20 : 16, toss: false, dur: 1.8 });
          } else fx.text(hd.x, hd.y - 70, `${name} ★${e.level ?? ''}`, { color: 0x8fb8ff, size: on ? 22 : 17, toss: false, dur: 1.1 });
          if (on) {
            fx.ring(f.x, f.y, evolved ? 0xffd23f : 0x4c8dff, evolved ? 150 : 90, evolved ? .7 : .4, evolved ? 8 : 5);
            fx.propPop(evolved ? 'fx-epic' : 'fx-pick', f.x, f.y - 30, evolved ? 210 : 120, evolved ? .9 : .5, { additive: true, layer: evolved ? 'under' : undefined });
          }
          this.sfx.status(evolved ? 'empower' : 'haste');
          break;
        }
        case 'proc': {
          // a card effect went off (Golden Parachute, Phoenix, Chain Reaction, …)
          const c = (this.sim.opts.draftRules ? FAMILY_BY_ID : CARD_BY_ID).get(e.source ?? e.card) ?? CARD_BY_ID.get(e.card);
          const a = F[e.a];
          if (!c) break;
          const big = ['golden-parachute', 'phoenix', 'second-wind', 'second-opinion'].includes(e.card);
          // the card's own effect sprite (art/PROMPTS_CARDS.md cells 83–90)
          const sprite: Record<string, [string, number, number]> = {
            'golden-parachute': ['fx-parachute', 140, 1.4], 'second-opinion': ['fx-parachute', 140, 1.4], phoenix: ['fx-phoenix', 230, 1.3],
            'chain-reaction': ['fx-chain', 170, 0.5], 'lightning-rod': ['fx-rod', 190, 0.5], aegis: ['fx-shield', 150, 0.8],
          };
          const sp = sprite[e.card];
          if (on && e.source && e.source !== e.card) fx.skillMotif(a.x, a.y, 0xc89bff, 'diamond', 68, 3, .55);
          if (sp && on && (!royale || big)) {
            const at = e.b !== undefined && (e.card === 'chain-reaction' || e.card === 'lightning-rod') ? F[e.b] : a;
            fx.propPop(sp[0], at.x, at.y - 70 * sc(at.idx), sp[1], sp[2], { rise: sp[0] === 'fx-parachute' ? -60 : 30, additive: sp[0] !== 'fx-parachute' });
          }
          if (!royale || big) fx.text(a.x, a.y - 210 * sc(e.a), `${c.glyph} ${c.name.toUpperCase()}!`, { color: 0xffd23f, size: on ? (big ? 44 : 30) : 22, toss: false, dur: big ? 1.4 : 0.9 });
          if (big) {
            j.addHitstop(0.12);
            j.addTrauma(0.35);
            if (on) fx.burstAt(a.x, a.y - 60, e.card === 'phoenix' ? 0xff8a2a : 0xffd23f);
            this.sfx.jingle('intro');
          } else this.sfx.status(e.card === 'aegis' ? 'shield' : 'mark');
          break;
        }
        case 'overtime': {
          this.hud.callout('OVERTIME!', '#ff5a46');
          if (on) fx.propPop('fx-overtime', this.sim.arenaSize / 2, this.sim.arenaSize / 2 - 40, 220, 1.4, { rise: 40 });
          this.sfx.firstBlood();
          j.addTrauma(0.3);
          break;
        }
        case 'end': {
          if (this.roomLink) break; // only display the room-confirmed result
          if (!this.replaying && !this.ended) {
            this.ended = true;
            if (!this.recording) this.spec.onEnd?.(this.sim);
          }
          if (this.replaying) {
            this.endT = 2.4;
            break;
          }
          if (e.reason === 'time') this.hud.callout('TIME!', '#ffb02e');
          this.endT = 2.6;
          if (!this.recording) this.reportMatch();
          this.sfx.mood('off');
          // winners cheer and celebrate; a draw gets a sad trombone
          const winners = F.filter((f) => f.team === e.winner && f.state !== 'ko');
          const match = this.sim;
          setTimeout(() => {
            if (this.started && this.sim === match) this.sfx.jingle(winners.length ? 'win' : 'draw');
          }, e.reason === 'ko' ? 900 : 300);
          for (const f of winners) this.scene.views[f.idx]?.celebrate();
          if (on && winners.length) this.scene.fx.confetti(TEAM_COLORS[winners[0].team]);
          break;
        }
      }
    }
  }

  /** Paint the cast and its aiming cues in the arena. */
  private castCues(i: number, special: boolean, col: number) {
    const fx = this.scene.fx;
    const F = this.sim.fighters;
    const v = this.scene.views[i];
    if (!v) return;
    const a = F[i];
    const tint = special ? 0xffd23f : col;
    if (!this.juice.enabled || charArt(a.def.id)?.redo || charArt(a.def.id)?.sr || (!special && pilotCastPose(a.def.id, 0))) return;
    const c = v.point('chest');
    const key = combatArtKey(a.def.id, special ? 'special' : 'active');
    // The painted cast cue starts at the caster. The kit still controls travel,
    // hit effects, and telegraphs at the actual skill destination.
    const ext = propTex(skillArtKey(a.def.id, special ? 'special-effect' : 'active-effect'));
    const hasSequence = ext || (special
      ? !!propTex(skillArtKey(a.def.id, 'mech-impact'))
      : ['scythe-spin', 'hose-jet', 'hook-lure'].some((part) => propTex(skillArtKey(a.def.id, part))));
    const painted = hasSequence || (!a.def.premium && !!propTex(key) && fx.propPop(key, c.x, c.y - 24, special ? 90 : 58, special ? .38 : .27, {
      // the cast badge stays small and see-through so it never hides the fight (playtest 2026-12-05)
      flip: Math.cos(a.face) < 0 ? -1 : 1, layer: 'under', alpha: .53,
    }));
    if (!painted) {
      if (special && !propTex(key)) fx.castBurst(c.x, c.y, tint, true);
      const motif = COMMON_MOTIFS[a.def.id];
      if (motif) fx.skillMotif(a.x, a.y, col, motif[0], motif[1] * (special ? 1.45 : 1), motif[2], special ? .65 : .36, a.face);
      else if (!a.def.premium) fx.ring(a.x, a.y, tint, special ? 176 : 76, special ? .65 : .3, special ? 11 : 4);
    }
    const t = F[a.targetIdx];
    const tv = t && this.scene.views[t.idx];
    if (t && tv && t.state !== 'ko' && t.team !== a.team) {
      if (special && !ext) fx.telegraph(() => v.point('feet'), () => tv.point('feet'), tint, 0.65);
      if (!ext && (special || !propTex(combatArtKey(a.def.id, 'active')))) fx.reticle(() => tv.point('feet'), tint, special ? 0.95 : 0.4);
    }
  }

  /** Kit visual cues (fire cone, hose, lightning, truck, fish, …). */
  private playFx(e: Extract<SimEvent, { type: 'fx' }>) {
    const fx = this.scene.fx;
    const j = this.juice;
    const F = this.sim.fighters;
    const a = F[e.a];
    const h = (i: number) => HEIGHT * this.scene.views[i].visualSize / DEPTH.k;
    const at = (i: number, part: 'tip' | 'hand' | 'shoulder' | 'head' | 'chest' | 'feet') => this.scene.views[i].point(part);
    // Gacha device cues carry the tool or evolution id as their prop: they never borrow the owner's skill art
    const card = e.prop ? FAMILY_BY_ID.get(e.prop) : undefined;
    const deviceTool = card?.family === 'tool' ? card.id : card?.family === 'evolution' ? card.evolves?.tool : undefined;
    const effect = deviceTool ? undefined : castEffectFor(a.def.id, e);
    const artKey = effect && skillArtKey(a.def.id, effect);
    const kit = !deviceTool && e.prop && redoKitKey(a.def.id, redoCueName(e.prop));
    const art = kit && propTex(kit) ? kit : e.prop && propTex(e.prop) ? e.prop : artKey && propTex(artKey) ? artKey : undefined;
    const flip = Math.cos(e.angle) < 0 ? -1 : 1;
    const paint = (x: number, y: number, size: number, duration: number, layer: 'under' | 'over' = 'over') =>
      fx.propPop(art, x, y, size, duration, { layer, alpha: .92, flip });
    if (e.prop === 'sr-fossil-jaw-warning') {
      fx.directionWarning(e.x, e.y, e.angle, { reach: 114, cone: .64 }, e.dur, TEAM_COLORS[a.team]);
      return;
    }
    if (e.prop === 'sr-bulldog-lunge') return; // The bulldog's own sprite shows the lunge.
    if (e.prop === 'sr-bulldog-bite') {
      fx.propPop(combatArtKey(a.def.id, 'impact'), e.x, e.y - 18, 42, .18);
      return;
    }
    if (e.prop?.startsWith('sr-boxer-')) {
      const pose = e.prop === 'sr-boxer-standing-eight' ? 'sr-boxer-count' : e.prop + '-pose';
      this.scene.views[e.a].combatPose(pose, e.prop === 'sr-boxer-standing-eight' ? .55 : Math.min(e.dur, .30));
    } else if (a.def.id === 'astronaut') {
      const action = ({ 'sr-thruster': 'brake', 'sr-leap': 'land', 'sr-orbit-launch': 'launch', 'sr-orbit-return': 'return' } as Record<string, string>)[e.prop ?? ''];
      if (action) this.scene.views[e.a].combatPose('sr-astronaut-' + action, .34);
    }
    if (e.prop === 'sr-author-letter' || e.prop === 'sr-author-ink') {
      const point = at(e.a, 'tip');
      const end = Math.min(310, this.sim.arenaSize * .52);
      const letter = e.prop === 'sr-author-letter'
        ? ['sr-author-letter', 'sr-author-letter-and', 'sr-author-letter-r'][this.sim.tick % 3] : e.prop;
      fx.tracer(point.x, point.y, point.x + Math.cos(e.angle) * end, point.y + Math.sin(e.angle) * end, a.def.accent, e.dur, letter);
      return;
    }
    if (e.prop === 'sr-xray-skeleton') return; // FighterView follows the scan's actual status duration.
    if (e.prop === 'sr-gallop') {
      fx.propPop(combatArtKey(a.def.id, 'special'), e.x, e.y - 12, 145, .25, { flip, layer: 'under' });
      return;
    }
    if (e.prop === 'sr-lightning') {
      if (!fx.propPop(art ?? combatArtKey(a.def.id, 'special'), e.x, e.y - 45, 145, .24)) fx.ring(e.x, e.y, 0xffdc75, 55, .25);
      return;
    }
    switch (e.fx) {
      case 'premium-active':
      case 'premium': {
        const warning = srStrikeWarning(e.prop);
        if (warning) {
          fx.directionWarning(e.x, e.y, e.angle, warning, e.dur, TEAM_COLORS[a.team]);
          break;
        }
        if (e.prop?.startsWith('sr-') || e.prop === 'event-horizon' || e.prop === 'gravity-implosion') {
          const srEffect = art ?? combatArtKey(a.def.id, e.fx === 'premium' ? 'special' : 'active');
          const directional = a.def.id === 'stage-magician' || (a.def.id === 'blacksmith' && e.prop !== 'sr-anvil');
          const offset = directional ? (e.fx === 'premium' ? 82 : 50) : 0;
          if (fx.propPop(srEffect, e.x + Math.cos(e.angle) * offset, e.y + Math.sin(e.angle) * offset - 23,
            offset ? 155 : 105, .28, { angle: directional ? Math.atan2(Math.sin(e.angle) * DEPTH.k, Math.abs(Math.cos(e.angle))) : 0, flip, alpha: .82 })) break;
        }
        const active = e.fx === 'premium-active';
        const key = art ?? combatArtKey(a.def.id, active ? 'active' : 'special');
        const size = active ? 73 : a.def.id === 'blacksmith' ? 232 : 198;
        const delay = e.dur > .34 ? e.dur : 0;
        const painted = (art || this.juice.enabled) && fx.propPop(key, e.x, e.y - (active ? 60 : 20), size, active ? .3 : .36, {
          delay, layer: 'under', alpha: active ? .63 : .9,
        });
        const motif = PREMIUM_MOTIFS[e.prop ?? ''];
        if (motif && (!painted || delay)) {
          fx.skillMotif(e.x, e.y, e.color ?? a.def.accent, motif[0], motif[1], motif[2], e.dur || .38, e.angle);
        }
        if (painted && !active && this.juice.enabled) {
          fx.propPop(combatArtKey(a.def.id, 'aftermath'), e.x, e.y - 28, size * .53, .42, {
            delay: delay + .21, layer: 'under', rise: 24, alpha: .64,
          });
        }
        break;
      }
      case 'premium-lane':
        fx.trainLane(e.y, this.sim.arenaSize, e.dur, e.color ?? a.def.accent, art ?? combatArtKey(a.def.id, 'special'));
        fx.propPop(combatArtKey(a.def.id, 'aftermath'), this.sim.arenaSize * .5, e.y, 210, .38, {
          delay: e.dur + .18, layer: 'under', rise: 20, alpha: .58,
        });
        break;
      case 'steam-vent': {
        this.sfx.water();
        if (paint(e.x + Math.cos(e.angle) * 112, e.y + Math.sin(e.angle) * 112 - 32, 208, .5)) break;
        fx.skillMotif(e.x, e.y, 0xc6dbb7, 'rail', 125, 5, .55, e.angle);
        fx.burstRing(e.x, e.y - 25, 14, 0xe3e6d2, 245, 20);
        break;
      }
      case 'cone': {
        this.sfx.fire();
        const t = at(e.a, 'tip');
        const x = t.x + Math.cos(e.angle) * 55, y = t.y + Math.sin(e.angle) * 55;
        const flames = a.def.id === 'chef' ? ['active-1', 'active-2', 'active-3', 'active-4', 'active-5', 'active-6']
          .map(name => redoFxKey(a.def.id, name)) : [];
        if (!fx.propStrip(flames, x, y, 128, .24, flip, 'over', true) && !paint(x, y, 128, .32)) fx.cone(t.x, t.y, e.angle);
        j.addTrauma(0.15);
        break;
      }
      case 'stream': {
        if (a.def.id === 'firefighter') {
          this.sfx.water();
          const origin = () => at(e.a, 'tip');
          const endpoint = () => {
            const tip = origin(), chest = at(e.b, 'chest');
            const target = F[e.b];
            const reach = e.prop === 'short' ? Math.min(.86, 380 / Math.max(1, Math.hypot(target.x - a.x, target.y - a.y))) : 1;
            return { x: tip.x + (chest.x - tip.x) * reach, y: tip.y + (chest.y - tip.y) * reach };
          };
          const jet = skillArtKey(a.def.id, 'hose-jet');
          if (propTex(jet)) {
            fx.paintedStream(jet, origin, endpoint, e.dur, () => a.state === 'cast' && a.casting === 'active');
            if (e.prop === 'contact') {
              const point = endpoint();
              fx.propPop(skillArtKey(a.def.id, 'hose-splash'), point.x, point.y, 66, .22);
            }
            break;
          }
        }
        this.sfx.water();
        const o = at(e.a, 'hand'), c = at(e.b, 'chest');
        if (art && a.def.id === 'cleaner') {
          const distance = Math.min(260, Math.hypot(e.x - F[e.b].x, e.y - F[e.b].y));
          const end = { x: o.x + Math.cos(e.angle) * distance, y: o.y + Math.sin(e.angle) * distance };
          paint((o.x + end.x) / 2, (o.y + end.y) / 2, 125, e.dur);
        } else if (!paint(c.x, c.y, 86, .22)) fx.stream(o.x, o.y, c.x, c.y);
        break;
      }
      case 'zap': {
        this.sfx.zap();
        // from the attacker's tool tip (or the trap) to the target's chest
        const fromTrap = Math.hypot(a.x - e.x, a.y - e.y) > a.def.range * 1.6;
        const o = fromTrap ? { x: e.x, y: e.y } : at(e.a, 'tip');
        const c = at(e.b, 'chest');
        if (!paint(c.x, c.y, 89, .26)) fx.zap(o.x, o.y, c.x, c.y);
        j.addTrauma(0.12);
        break;
      }
      case 'bolt':
        this.sfx.thunder();
        if (!paint(e.x, e.y - h(e.b) - 64, 184, .27)) fx.bolt(e.x, e.y - h(e.b));
        // a Junction Box strike repeats every few seconds per fighter: no full-screen flash for it
        if (!deviceTool) this.hud.flash(0.35, 90);
        j.addTrauma(deviceTool ? 0.12 : 0.3);
        break;
      case 'blackout':
        fx.darkness(-400, -500, this.sim.arenaSize + 800, this.sim.arenaSize + 900, e.dur);
        break;
      case 'truck':
        if (e.color !== undefined) {
          // the Pilot's airstrike reuses the cue with a colour: draw a plane instead of a truck
          this.sfx.dash();
          fx.plane(this.sim.arenaSize, e.y, Math.cos(e.angle) >= 0 ? 1 : -1, e.dur, e.color);
          break;
        }
        this.sfx.horn();
        // Kai's delivery van is a redo kit cell; the generic cast art for his special is an explosion
        fx.truck(this.sim.arenaSize, e.y, flip, e.dur, truckArt(a.def.id) ?? art);
        j.addTrauma(0.25);
        break;
      case 'shot': {
        if (deviceTool) {
          // from the device itself (turret muzzle, drone), never from the owner's weapon
          const tool = TOOLS.findIndex(t => t.id === deviceTool) + 1;
          const o = this.scene.deviceMuzzle(e.a, tool, e.x, e.y) ?? { x: e.x, y: e.y - 30 / DEPTH.k };
          const c = at(e.b, 'chest');
          this.sfx.whoosh(false, 0.3);
          fx.deviceShot(o.x, o.y, c.x, c.y, e.color ?? 0xffffff, e.dur || 0.12, deviceTool === 'nail-turret');
          break;
        }
        if (e.prop === 'rifle-volley' || e.prop === 'rifle-volley-heavy') {
          const heavy = e.prop === 'rifle-volley-heavy';
          const origin = this.scene.views[e.a].point('attack');
          const target = at(e.b, 'chest');
          const muzzle = redoKitKey(a.def.id, heavy ? 'rifle-heavy-muzzle' : 'rifle-muzzle');
          const tracer = redoKitKey(a.def.id, heavy ? 'rifle-heavy-tracer' : 'rifle-tracer');
          this.sfx.shot(a.def.id, heavy);
          fx.propPop(muzzle, origin.x, origin.y, 40, .1, { flip });
          fx.tracer(origin.x, origin.y, target.x, target.y, e.color ?? 0xffefc5, .075,
            propTex(tracer) ? tracer : undefined, true);
          break;
        }
        if (a.def.id === 'mechanic' && !e.prop) {
          // Joe's turret fires (the sim marks the shot at the turret, 30 above its base): from its barrel, not Joe
          const o = this.scene.heroTurretMuzzle(this.sim, e.a, e.x, e.y + 30) ?? { x: e.x, y: e.y };
          const c = at(e.b, 'chest');
          this.sfx.whoosh(false, 0.35);
          fx.deviceShot(o.x, o.y, c.x, c.y, e.color ?? 0xffd23f, e.dur || 0.12, true);
          break;
        }
        const drone = e.prop === 'sr-drone-bolt' || e.prop === 'sr-drone-bolt-amber';
        const o = drone ? { x: e.x, y: e.y - 58 / DEPTH.k } : at(e.a, 'tip');
        const c = at(e.b, 'chest');
        this.sfx.whoosh(false, 0.5);
        fx.tracer(o.x, o.y, c.x, c.y, e.color ?? 0xffffff, e.dur || 0.15, art ?? e.prop);
        break;
      }
      case 'drop':
        fx.dropObj(e.x, e.y, e.color ?? 0x8a7560, e.dur, art ?? e.prop, art ? (a.def.id === 'builder' || e.prop === 'falling-star' ? 140 : 82) : undefined);
        if (e.dur > 0.05) this.sfx.whoosh(true, 0.6);
        else { this.sfx.wallSlam(); j.addTrauma(0.3); }
        break;
      case 'shockwave': {
        this.sfx.bump(600);
        const feet = at(e.a, 'feet');
        if (!paint(feet.x, feet.y, effect === 'special-effect' ? 225 : 142, .32, 'under')) {
          fx.shockwave(feet.x, feet.y, e.color ?? 0xffffff);
        }
        j.addTrauma(0.2);
        break;
      }
      case 'burst': {
        if (e.prop?.startsWith('ssr2-') && art === kit && paint(e.x, e.y - 24, 112, e.dur)) break;
        if (e.prop?.startsWith('sr-drone-hit')) {
          const point = at(e.b, 'chest');
          if (this.juice.enabled) fx.propPop(art, point.x, point.y, 48, e.dur, { alpha: .72, delay: .09 });
          break;
        }
        const c = e.prop === 'burrow-emerge' ? { x: e.x, y: e.y - 23 } : e.a === e.b ? at(e.a, 'chest') : { x: e.x, y: e.y - h(e.b) };
        this.sfx.status();
        if (!paint(c.x, c.y, effect === 'special-effect' ? 152 : 102, .35)) {
          fx.burstAt(c.x, c.y, e.color ?? 0xffffff);
          fx.propPop(e.prop, c.x, c.y - 20, 80, 0.7, { rise: 40 });
        }
        break;
      }
      case 'slashx': {
        const c = at(e.b, 'chest');
        this.sfx.whoosh(false, 0.8);
        if (e.prop === 'scythe-spin' && fx.propPop(skillArtKey(a.def.id, e.prop), c.x, c.y, a.def.range * 1.65, e.dur, {
          alpha: .82, visibleWhile: () => a.state === 'cast' && a.casting === 'active',
        })) break;
        if (!paint(c.x, c.y, effect === 'special-effect' ? 129 : 86, .22)) fx.crossSlash(c.x, c.y, e.angle, e.color ?? 0xffffff);
        break;
      }
      case 'rewind': {
        const c = at(e.a, 'chest');
        this.sfx.specialReady();
        fx.rewind(c.x, c.y, e.color ?? 0x4cc9f0);
        break;
      }
      case 'clone': {
        if (a.def.id === 'stage-magician' && fx.propPop(skillArtKey(a.def.id, 'decoy'), e.x, e.y - h(e.a) * .64, 128, e.dur, {
          layer: 'under', alpha: .72, flip: Math.cos(a.face) < 0 ? -1 : 1,
          visibleWhile: () => (a.kit.cloneUntil ?? 0) > this.sim.t && a.state !== 'ko',
        })) break;
        const painted = fx.propPop(art ?? combatArtKey(a.def.id, 'active'), e.x, e.y - h(e.a) * .7, 132, e.dur, {
          layer: 'under', alpha: .68, flip: Math.cos(a.face) >= 0 ? 1 : -1,
        });
        if (!painted && this.juice.enabled && this.scene.views[e.a]) fx.afterimage(this.scene.views[e.a].silhouette, a.x + 30, a.y, e.color ?? 0xe63946, Math.cos(a.face) >= 0 ? 1 : -1);
        break;
      }
      case 'bomb':
        this.sfx.explosion();
        fx.propPop('parcelBomb', e.x, e.y - h(e.b) - 30, 70, 0.4);
        fx.explosion(e.x, e.y - h(e.b), 0xc8935a, 0.8);
        j.addTrauma(0.4);
        break;
      case 'fish':
        fx.fishShadow(e.x, e.y, e.dur);
        break;
      case 'splash':
        this.sfx.splash();
        // Finn's leaping fish is his redo kit's giant fish; the shared props-sheet fish is older art
        fx.splash(e.x, e.y, redoKitKey(a.def.id, 'giant-fish'));
        j.addTrauma(0.45);
        this.hud.flash(0.3, 120);
        break;
      case 'ground-impact': {
        const color = e.color ?? 0xff8a2a;
        if (!paint(e.x, e.y, 160, .32, 'under')) fx.ring(e.x, e.y, color, 86, .24, 4, 1);
        fx.dust(e.x, e.y, 6);
        this.sfx.bump(330);
        break;
      }
      case 'explosion':
        this.sfx.explosion();
        if (!paint(e.x, e.y - h(e.b), 148, .38)) fx.explosion(e.x, e.y - h(e.b), e.color ?? 0xff8a2a);
        if (e.prop && e.prop !== 'fire') fx.propPop(e.prop, e.x, e.y - h(e.b), 90, 0.5);
        j.addTrauma(0.55);
        this.hud.flash(0.4, 140);
        break;
      case 'ram':
        this.sfx.dash();
        if (a.def.id === 'police' && paint(e.x, e.y - 28, 104, .27)) break;
        if (a.def.id === 'courier') paint(e.x, e.y - 27, 128, .25);
        fx.streaks(at(e.a, 'chest').x, at(e.a, 'chest').y, e.angle, 0xffc04a);
        fx.dust(a.x, a.y, 6, -Math.cos(e.angle), -Math.sin(e.angle));
        break;
      case 'pull':
        if (a.def.id === 'fisher') {
          fx.paintedStream('fishing-tether', () => at(e.a, 'tip'), () => at(e.b, 'chest'), e.dur, () => (a.kit.reelUntil ?? 0) > this.sim.t);
          const end = at(e.b, 'chest');
          fx.propPop(skillArtKey(a.def.id, 'hook-wake'), end.x, end.y, 72, .25);
        }
        fx.streaks(at(e.b, 'chest').x, at(e.b, 'chest').y, e.angle, 0xffffff);
        break;
      case 'feast': {
        const hd = at(e.a, 'head');
        if (a.def.id === 'chef') {
          if (!e.dur && fx.propPop(combatArtKey(a.def.id, 'passive-prop'), hd.x, hd.y, 75, .65, { rise: 25 })) break;
          const name = redoKitKey(a.def.id, e.a === e.b ? 'platter-reveal' : 'covered-platter');
          if (e.dur && fx.propPop(name, e.x, e.y - 45, 105, e.dur)) break;
        }
        if (!paint(hd.x, at(e.a, 'feet').y, 165, .7, 'under')) fx.feast(hd.x, hd.y, e.dur > 0);
        break;
      }
      case 'heartbeat': {
        this.sfx.heartbeat();
        const c = at(e.b, 'chest');
        if (!paint(c.x, c.y + 40, 155, Math.min(1.1, e.dur), 'under')) fx.heartbeat(c.x, c.y);
        break;
      }
    }
  }
}
