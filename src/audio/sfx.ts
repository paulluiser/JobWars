import { Mixer, type Bus, type Place } from './mixer';
import { Music, type Mood } from './music';
import { Samples, type PlayOpts } from './samples';
import { EVENT_SFX as E, HAZARD_SFX, jobSfx, STATUS_SFX } from './sfxmap';

/**
 * Game audio, mixed in mixer.ts (master compressor + limiter, music ducking, room reverb,
 * stereo placement; Mute silences everything):
 *  - recorded sound effects (samples.ts, mapped in sfxmap.ts): every job, skill, event, status
 *    and hazard has its own cue, from Meta's Oculus Audio Pack 01 (CC BY 4.0);
 *  - procedural Web Audio layered on top (transient clicks, sub thumps, noise tails scaled by how
 *    hard a hit landed) and for what the pack lacks (fire, gunshots, explosions, thunder, zaps,
 *    the charge hum, heartbeat), and as the fallback whenever a recording isn't loaded;
 *  - procedural music (music.ts).
 *
 * World sounds are placed in the stereo field by `at()`, which the game calls with each sim
 * event's position before reacting to it; UI sounds, the clock and jingles stay centred.
 */
interface Route {
  bus: Bus;
  place?: Place;
  verb: number;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

export class Sfx {
  music: Music | null = null;
  /** recorded sound effects */
  rec: Samples | null = null;
  private moodWanted: Mood = 'off';
  private ctx: AudioContext | null = null;
  private mix!: Mixer;
  private noise!: AudioBuffer;
  private hums = new Map<number, { osc: OscillatorNode; osc2: OscillatorNode; lp: BiquadFilterNode; gain: GainNode }>();
  muted = false;
  private combo = 0;
  private comboT = 0;
  /** where the event being handled happened (cleared every frame) */
  private spot: Place | undefined;
  /** routing for the sound being built */
  private cur: Route = { bus: 'world', verb: 0 };
  private lastUi = -1e9;

  init() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.mix = new Mixer(this.ctx, this.muted);
    const len = this.ctx.sampleRate;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.music = new Music(this.ctx, this.mix.music, this.noise);
    this.music.setMood(this.moodWanted);
    this.rec = new Samples(this.ctx, this.mix);
  }

  /** Background music mood (remembered until audio is unlocked by the first click). */
  mood(m: Mood) {
    this.moodWanted = m;
    this.music?.setMood(m);
  }

  /**
   * Where the next world sounds happen, in arena units (0..size); no point = centred.
   * Left/right pans (never hard), the far wall is a touch quieter and duller.
   */
  at(p?: { x?: unknown; y?: unknown }, size = 520) {
    const x = p?.x, y = p?.y;
    if (typeof x !== 'number' || !Number.isFinite(x) || !(size > 0)) {
      this.spot = undefined;
      return;
    }
    const v = typeof y === 'number' && Number.isFinite(y) ? clamp(y / size) : 0.6;
    this.spot = { pan: clamp((x / size - 0.5) * 1.3, -0.65, 0.65), far: (1 - v) * 0.7 };
  }

  jingle(kind: 'intro' | 'win' | 'draw' | 'champion') {
    if (!this.begin('ui')) return;
    const key = { intro: E.intro, win: E.win, draw: E.draw, champion: E.champion }[kind];
    if (kind !== 'intro') this.mix.duck(0.85, kind === 'champion' ? 2.2 : 1.6);
    if (this.r(key, 1, 1, { vary: 0, verb: 0.2 })) return;
    this.music?.jingle(kind === 'champion' ? 'win' : kind);
  }

  /** a recorded cue if it's loaded, on the current route; returns whether it played */
  private r(k: string | readonly string[], vol = 1, rate = 1, o: PlayOpts = {}) {
    return !!this.rec?.play(k, { vol, rate, bus: this.cur.bus, place: this.cur.place, verb: this.cur.verb, ...o });
  }

  private layers(k: readonly string[], o: PlayOpts) {
    return !!this.rec?.layers(k, { bus: this.cur.bus, place: this.cur.place, verb: this.cur.verb, ...o });
  }

  /** hazard appearing / going off: each kind has its own sound */
  hazard(kind: string, action: 'spawn' | 'trigger' | 'expire') {
    if (action === 'expire' || !this.begin()) return;
    const h = HAZARD_SFX[kind]?.[action];
    if (h?.length) {
      this.r(h, action === 'spawn' ? 0.8 : 0.9);
      if (action === 'trigger') this.thump(90, 0.25, 0.18);
    } else if (kind === 'trap' && action === 'spawn') this.trapSet();
  }

  replay() {
    if (this.begin('ui')) this.r(E.replay);
  }

  firstBlood() {
    if (!this.begin('ui', 0.2)) return;
    this.mix.duck(0.4, 0.5);
    this.r(E.firstBlood, 0.7);
  }

  chargeStart() {
    if (this.begin()) this.r(E.chargeStart, 0.6);
  }

  share() {
    if (this.begin('ui')) this.r(E.share);
  }

  /** UI sounds: click, tab, go (start / confirm), back, pick (a hero or card chosen) */
  ui(kind: 'click' | 'tab' | 'go' | 'back' | 'pick' = 'click') {
    if (!this.begin('ui')) return;
    // a screen's own cue fires before the page-wide button click: the first one wins
    const now = performance.now();
    if (now - this.lastUi < 25) return;
    this.lastUi = now;
    switch (kind) {
      case 'go':
        if (this.r(E.uiGo, 0.8, 1, { gap: 0.09 })) this.tone(1568, 1568, 0.25, 'sine', 0.05, 0.004, 0.06);
        else {
          this.tone(523, 530, 0.08, 'square', 0.1);
          this.tone(784, 790, 0.14, 'square', 0.1, 0.002, 0.07);
        }
        return;
      case 'back':
        if (!this.r(E.uiBack, 0.7, 1, { gap: 0.09 })) this.tone(700, 420, 0.08, 'triangle', 0.09);
        return;
      case 'pick':
        // a confident "tock" + bright tick, so picking a fighter or card feels like a decision
        this.r(E.uiPick, 0.65, 1, { gap: 0.09 });
        this.tone(1320 * this.rnd(0.02), 1300, 0.09, 'triangle', 0.07);
        this.tone(220, 140, 0.07, 'sine', 0.14);
        return;
      case 'tab':
        if (!this.r(E.uiTab, 0.6, 1, { gap: 0.05 })) this.tone(900, 700, 0.05, 'triangle', 0.08);
        return;
      default:
        if (!this.r(E.uiClick, 0.6, 1, { gap: 0.05 })) this.tone(1400, 1100, 0.05, 'triangle', 0.08);
    }
  }

  /** last-ten-seconds clock tick */
  tick(urgent: boolean) {
    if (!this.begin('ui')) return;
    if (this.r(urgent ? E.tickUrgent : E.tick, 0.8, 1, { vary: 0 })) return;
    this.tone(urgent ? 1500 : 1100, urgent ? 1450 : 1080, 0.06, 'square', 0.07);
  }

  cleanse() {
    if (!this.begin('world', 0.25)) return;
    if (this.r(E.cleanse)) return;
    for (let i = 0; i < 4; i++) this.tone(1046 * (1 + i * 0.25), 1100 * (1 + i * 0.25), 0.18, 'sine', 0.08, 0.002, i * 0.04);
  }

  absorb() {
    if (!this.begin()) return;
    if (this.r(E.absorb, 0.8)) return;
    this.tone(600, 1200, 0.12, 'sine', 0.12);
    this.burst(0.08, 'highpass', 5000, 3000, 1, 0.12);
  }

  /** a fighter in Tag Team goes down but the fight goes on */
  down() {
    if (!this.begin('world', 0.3)) return;
    this.mix.duck(0.55, 0.7);
    this.r(E.down);
    this.thump(70, 0.55, 0.6);
    this.burst(0.5, 'lowpass', 1200, 80, 0.6, 0.45);
  }

  captureOutput() {
    this.init();
    return this.ctx ? this.mix.captureOutput() : undefined;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) {
      this.mix.setMuted(m);
      if (m) this.stopAll();
    }
  }

  /** Called every frame: rapid hits climb in pitch; the event position expires. */
  update(dt: number) {
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;
    this.spot = undefined;
  }

  private get ok() {
    return !!this.ctx && !this.muted;
  }

  /** start building a sound on a bus (world sounds take the current event's place) */
  private begin(bus: Bus = 'world', verb = 0) {
    if (!this.ok) return false;
    this.cur = { bus, place: bus === 'world' ? this.spot : undefined, verb };
    return true;
  }

  private rnd(v = 0.08) {
    return 1 + (Math.random() * 2 - 1) * v;
  }

  /** route a procedural voice, start it, and disconnect everything once it ends */
  private run(src: AudioScheduledSourceNode, g: GainNode, t: number, stop: number, extra: AudioNode[] = []) {
    const nodes = this.mix.route(g, this.cur.bus, this.cur.place, this.cur.verb);
    this.mix.voices++;
    src.onended = () => {
      this.mix.voices--;
      src.disconnect();
      g.disconnect();
      for (const n of extra) n.disconnect();
      for (const n of nodes) n.disconnect();
    };
    src.start(t);
    src.stop(stop);
  }

  /** percussive envelope: fast attack to `vol`, exponential decay to silence over `dur` */
  private env(g: GainNode, t: number, vol: number, attack: number, dur: number) {
    const a = Math.min(Math.max(0.001, attack), dur * 0.5);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  private level(vol: number) {
    const v = vol * Mixer.distance(this.cur.place);
    return Number.isFinite(v) && v > 0.0002 ? Math.min(1.2, v) : 0;
  }

  private tone(freq: number, end: number, dur: number, type: OscillatorType, vol: number, attack = 0.002, delay = 0) {
    const v = this.level(vol);
    if (!v || !this.mix.room()) return;
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freq), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + dur);
    this.env(g, t, v, attack, dur);
    o.connect(g);
    this.run(o, g, t, t + dur + 0.02);
  }

  /**
   * A punchy low "thump": a sine that starts an octave up and drops fast (the click of the
   * attack) then settles and sinks, like a kick drum. The weight under every hit.
   */
  private thump(freq: number, vol: number, dur: number, delay = 0) {
    const v = this.level(vol);
    if (!v || !this.mix.room()) return;
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 2.2, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.035);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * 0.55), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(v * 0.5, t + 0.004 + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    this.run(o, g, t, t + dur + 0.02);
  }

  /** FM voice: a carrier wobbled by a modulator, for zaps, buzzes and sci-fi chirps */
  private fm(carrier: number, ratio: number, index: number, dur: number, vol: number, delay = 0, end = carrier) {
    const v = this.level(vol);
    if (!v || !this.mix.room()) return;
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const car = c.createOscillator();
    const mod = c.createOscillator();
    const depth = c.createGain();
    const g = c.createGain();
    car.type = 'sawtooth';
    mod.type = 'square';
    car.frequency.setValueAtTime(carrier, t);
    car.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + dur);
    mod.frequency.setValueAtTime(carrier * ratio, t);
    mod.frequency.exponentialRampToValueAtTime(Math.max(20, end * ratio), t + dur);
    depth.gain.setValueAtTime(carrier * index, t);
    depth.gain.exponentialRampToValueAtTime(Math.max(1, carrier * index * 0.15), t + dur);
    mod.connect(depth).connect(car.frequency);
    this.env(g, t, v, 0.002, dur);
    car.connect(g);
    mod.start(t);
    mod.stop(t + dur + 0.02);
    this.run(car, g, t, t + dur + 0.02, [mod, depth]);
  }

  private burst(dur: number, filter: BiquadFilterType, f0: number, f1: number, q: number, vol: number, delay = 0, attack = 0.004) {
    const v = this.level(vol);
    if (!v || !this.mix.room()) return;
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = this.rnd(0.2);
    const bf = c.createBiquadFilter();
    bf.type = filter;
    bf.Q.value = q;
    bf.frequency.setValueAtTime(f0, t);
    bf.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain();
    this.env(g, t, v, attack, dur);
    src.connect(bf).connect(g);
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = this.noise.duration;
    // start at a random point so repeats never share the same grain
    const off = Math.random() * 0.5;
    const nodes = this.mix.route(g, this.cur.bus, this.cur.place, this.cur.verb);
    this.mix.voices++;
    src.onended = () => {
      this.mix.voices--;
      src.disconnect();
      bf.disconnect();
      g.disconnect();
      for (const n of nodes) n.disconnect();
    };
    src.start(t, off);
    src.stop(t + dur + 0.02);
  }

  /** a swing: the job's own whoosh family and pitch; heavy blows use the big swooshes plus a low air push */
  whoosh(heavy: boolean, vol = 1, job?: string) {
    if (!this.begin()) return;
    const j = jobSfx(job);
    const rate = (j?.rate ?? 1) * (heavy ? 0.85 : 1);
    if (this.r(heavy ? E.heavySwing : j?.swing ?? E.miss, (heavy ? 0.9 : 0.62) * vol, rate)) {
      if (heavy) this.burst(0.26, 'bandpass', 260 * this.rnd(), 1100, 1.1, 0.16 * vol, 0, 0.06);
      return;
    }
    const p = this.rnd();
    this.burst(heavy ? 0.28 : 0.16, 'bandpass', 600 * p, (heavy ? 2600 : 3800) * p, 1.2, (heavy ? 0.5 : 0.26) * vol, 0, heavy ? 0.08 : 0.04);
  }

  /** a ranged shot (guns, slings, blasters): crack + body + the job's own shot or mechanism */
  shot(job?: string, heavy = false) {
    if (!this.begin('world', heavy ? 0.18 : 0.08)) return;
    const j = jobSfx(job);
    const p = this.rnd(0.06);
    if (j?.shot?.length) this.r(j.shot, heavy ? 0.85 : 0.65, (heavy ? 0.9 : 1) * (j.rate ?? 1));
    this.burst(0.035, 'highpass', 2600 * p, 1800, 0.8, heavy ? 0.4 : 0.3); // crack
    this.burst(heavy ? 0.22 : 0.14, 'bandpass', 1400 * p, 300, 1.1, heavy ? 0.35 : 0.24, 0.004); // body
    this.thump(heavy ? 75 : 95, heavy ? 0.4 : 0.22, heavy ? 0.22 : 0.14);
  }

  miss() {
    if (!this.begin()) return;
    if (this.r(E.miss, 0.45, 1.3)) return;
    this.burst(0.12, 'bandpass', 2600 * this.rnd(), 900, 2, 0.16);
  }

  /** Soft rubbery thud on wall bounces, louder and lower the harder the impact. */
  bounce(speed: number) {
    if (!this.begin()) return;
    const k = clamp(speed / 600);
    const p = this.rnd(0.12);
    this.thump((150 - 60 * k) * p, 0.08 + 0.2 * k, 0.1 + 0.06 * k);
    if (k > 0.5) this.burst(0.06, 'lowpass', 800, 200, 0.7, 0.12 * k);
  }

  bump(force: number) {
    if (!this.begin()) return;
    // only real collisions rustle; partners brushing past each other in Tag Team stay quiet
    if (force > 260) this.r(E.bump, Math.min(1, 0.3 + force / 900));
    const k = clamp(force / 700);
    const p = this.rnd(0.1);
    this.tone(260 * p, 90, 0.1, 'triangle', 0.1 + 0.15 * k);
    this.thump(110 * p, 0.18 + 0.25 * k, 0.14);
  }

  /**
   * A landed hit, built in layers so it reads instantly and weighs what it did:
   *  transient  a tiny bright click (cuts through music and other hits)
   *  body       the recorded impact (punch / heavy / crit / skill) + the attacker's tool material,
   *             so a Builder's hit rings like an anvil and a Waiter's cracks like a plate
   *  weight     a sub thump scaled by damage (`dmg` = share of the target's max HP)
   *  tail       heavies and crits ring out into the room, and duck the music for a beat
   */
  hit(heavy: boolean, crit: boolean, job?: string, skill = false, dmg = 0) {
    if (!this.begin('world', crit ? 0.22 : heavy ? 0.12 : 0)) return;
    this.combo = Math.min(8, this.combo + 1);
    this.comboT = 1.2;
    const power = dmg > 0 ? clamp(dmg / 0.14) : crit ? 0.75 : heavy ? 0.6 : 0.3;
    const p = this.rnd(0.04) * (1 + this.combo * 0.02);
    this.burst(0.014 + 0.012 * power, 'highpass', 4200 * p, 2600, 0.7, 0.1 + 0.16 * power);
    const impact = crit ? E.crit : heavy ? E.punchHeavy : skill ? E.skillHit : E.punch;
    if (this.r(impact, (heavy || crit ? 0.95 : 0.78) * (0.85 + 0.3 * power), 1 + this.combo * 0.02)) {
      const mat = jobSfx(job)?.hit;
      if (mat?.length) this.r(mat, (heavy ? 0.7 : 0.5) * (0.85 + 0.3 * power));
    } else {
      // no recording: a synthesised body
      this.tone((heavy ? 120 : 170) * p, 45, heavy ? 0.3 : 0.16, 'sine', heavy ? 0.7 : 0.5);
      this.burst(heavy ? 0.16 : 0.08, 'highpass', 1800 * p, 900, 0.7, heavy ? 0.5 : 0.38);
      this.tone(420 * p, 160, 0.07, 'square', 0.1);
    }
    this.thump(heavy ? 58 : 78, 0.14 + 0.3 * power + (heavy ? 0.12 : 0), 0.14 + (heavy ? 0.3 : 0.1) + 0.15 * power, 0.004);
    if (crit) {
      // bright metallic ring and a sizzling crack on top
      this.fm(1700 * p, 1.41, 0.6, 0.22, 0.06, 0.008, 900);
      this.burst(0.28, 'bandpass', 5200, 2400, 2.5, 0.16, 0.01);
    }
    if (heavy || crit) {
      this.burst(0.32 + 0.2 * power, 'lowpass', 1600, 120, 0.6, 0.14 + 0.14 * power, 0.012, 0.01);
      this.mix.duck(crit ? 0.5 : 0.35, crit ? 0.4 : 0.28);
    } else if (power > 0.6) this.mix.duck(0.2, 0.15);
  }

  block() {
    if (!this.begin('world', 0.1)) return;
    const p = this.rnd();
    if (this.r(E.block, 0.8)) {
      this.thump(130 * p, 0.18, 0.1);
      return;
    }
    this.tone(820 * p, 760 * p, 0.18, 'triangle', 0.3);
    this.tone(1230 * p, 1100 * p, 0.12, 'square', 0.08);
    this.burst(0.07, 'highpass', 3000, 2000, 0.8, 0.3);
  }

  /** a perfect parry rings like a struck bell, into the room */
  parry() {
    if (!this.begin('world', 0.35)) return;
    this.mix.duck(0.35, 0.35);
    this.layers(E.parry, { vol: 0.9 });
    const p = this.rnd(0.03);
    this.tone(1320 * p, 1300 * p, 0.8, 'sine', 0.28, 0.002);
    this.tone(1980 * p, 1960 * p, 0.6, 'sine', 0.15);
    this.tone(2640 * p, 2600 * p, 0.35, 'triangle', 0.08);
    this.burst(0.05, 'highpass', 4000, 3000, 1, 0.3);
  }

  guardBreak() {
    if (!this.begin('world', 0.2)) return;
    this.mix.duck(0.4, 0.35);
    this.r(E.guardBreak, 0.9);
    this.burst(0.35, 'lowpass', 2500, 200, 1, 0.6);
    this.thump(80, 0.5, 0.45);
    this.tone(700, 200, 0.2, 'square', 0.1);
  }

  dash() {
    if (!this.begin()) return;
    if (this.r(E.dodge, 0.8)) return;
    this.burst(0.18, 'bandpass', 1200 * this.rnd(), 300, 1.5, 0.35, 0, 0.03);
  }

  wallSlam() {
    if (!this.begin('world', 0.15)) return;
    this.mix.duck(0.3, 0.25);
    this.r(E.wallSlam, 0.8);
    this.thump(62, 0.7, 0.4);
    this.burst(0.3, 'lowpass', 900, 120, 0.7, 0.55);
  }

  dot(kind: string) {
    if (!this.begin()) return;
    if (kind === 'poison') this.tone(300 * this.rnd(), 520, 0.08, 'sine', 0.08);
    else if (kind === 'burn') this.crackle(3, 0.06);
    else this.burst(0.09, 'bandpass', 2400 * this.rnd(), 1200, 2, 0.1);
  }

  /** a status effect landing: each kind has its own cue */
  status(kind?: string) {
    if (!this.begin('world', 0.12)) return;
    const k = kind ? STATUS_SFX[kind] : undefined;
    if (k?.length && this.r(k, 0.75)) return;
    if (kind === 'burn') return this.fire();
    this.tone(500, 900, 0.12, 'triangle', 0.12);
  }

  stun() {
    if (!this.begin('world', 0.2)) return;
    if (this.r(E.stun, 0.8)) return;
    this.tone(1800, 1700, 0.08, 'sine', 0.12);
    this.tone(2200, 2100, 0.08, 'sine', 0.1, 0.002, 0.09);
    this.tone(1900, 1800, 0.08, 'sine', 0.1, 0.002, 0.18);
  }

  interrupt() {
    if (!this.begin()) return;
    if (this.r(E.interrupt, 0.8)) return;
    this.tone(500, 120, 0.22, 'sawtooth', 0.18);
  }

  heartbeat() {
    if (!this.begin('ui')) return;
    this.thump(58, 0.45, 0.14);
    this.thump(52, 0.32, 0.16, 0.16);
  }

  /** the finishing blow: everything drops out for a big low boom that rings into the room */
  ko() {
    if (!this.begin('world', 0.35)) return;
    this.mix.duck(0.75, 1.1);
    this.r(E.ko, 1);
    this.burst(0.03, 'highpass', 3000, 2000, 0.7, 0.35);
    this.thump(52, 0.8, 1.1, 0.005);
    this.burst(1.1, 'lowpass', 2000, 50, 0.6, 0.5, 0.01, 0.01);
    this.tone(880, 220, 0.8, 'triangle', 0.12, 0.01, 0.05);
  }

  /** Active skill cast: the job's own signature sound, a little room around it. */
  skill(id = '') {
    if (!this.begin('world', 0.15)) return;
    const j = jobSfx(id);
    if (j && this.layers(j.active, { vol: 0.9 })) return;
    const p = this.rnd(0.04);
    this.tone(660 * p, 680 * p, 0.12, 'triangle', 0.14);
    this.tone(990 * p, 1010 * p, 0.16, 'triangle', 0.12, 0.002, 0.07);
    this.signature(id);
  }

  /** One recognisable sound per job, layered on the cast chime (only when its recordings are missing). */
  private signature(id: string) {
    const T = (f: number, e: number, d: number, ty: OscillatorType, v: number, dl = 0) => this.tone(f, e, d, ty, v, 0.002, dl);
    const N = (d: number, ty: BiquadFilterType, f0: number, f1: number, q: number, v: number, dl = 0) => this.burst(d, ty, f0, f1, q, v, dl);
    switch (id) {
      case 'chef': N(0.5, 'highpass', 3000, 5000, 0.7, 0.3); N(0.3, 'lowpass', 900, 300, 0.8, 0.3, 0.05); break; // sizzle + whoomp
      case 'firefighter': N(0.6, 'bandpass', 1200, 2600, 0.8, 0.4); break; // hose
      case 'electrician': this.fm(60, 3.01, 4, 0.4, 0.14); N(0.3, 'highpass', 4000, 7000, 1, 0.2); break; // hum + crackle
      case 'nurse': T(900, 900, 0.1, 'square', 0.1); T(900, 900, 0.1, 'square', 0.1, 0.15); this.thump(80, 0.5, 0.3, 0.3); break; // charge beeps + thump
      case 'courier': T(370, 360, 0.3, 'square', 0.1); T(466, 456, 0.3, 'square', 0.08); break; // horn
      case 'fisher': for (let i = 0; i < 6; i++) T(2400, 2200, 0.03, 'square', 0.06, i * 0.04); break; // reel click
      case 'farmer': N(0.25, 'bandpass', 800, 4000, 2, 0.35); break; // scythe swish
      case 'builder': for (let i = 0; i < 3; i++) { T(140, 90, 0.12, 'square', 0.18, i * 0.09); N(0.06, 'lowpass', 1200, 400, 1, 0.2, i * 0.09); } break; // bricks
      case 'miner': T(2200, 2100, 0.08, 'triangle', 0.15); N(0.4, 'lowpass', 700, 120, 0.7, 0.4, 0.06); break; // pick clink + rumble
      case 'welder': N(0.5, 'highpass', 6000, 8000, 2, 0.25); this.fm(3200, 0.5, 0.3, 0.4, 0.03); break; // arc buzz
      case 'plumber': T(300, 900, 0.12, 'sine', 0.3); T(500, 160, 0.1, 'sine', 0.25, 0.14); break; // plunger pop
      case 'mechanic': for (let i = 0; i < 5; i++) T(1500, 1300, 0.025, 'square', 0.08, i * 0.045); break; // ratchet
      case 'engineer': T(180, 160, 0.5, 'sawtooth', 0.06); T(240, 190, 0.5, 'triangle', 0.08, 0.1); break; // steel creak
      case 'pilot': for (let i = 0; i < 6; i++) T(110, 105, 0.05, 'sawtooth', 0.1, i * 0.05); break; // prop engine
      case 'merchant': for (let i = 0; i < 3; i++) T(2600 + i * 300, 2500, 0.12, 'sine', 0.1, i * 0.06); break; // coins
      case 'waiter': T(1800, 1750, 0.5, 'sine', 0.15); T(2700, 2650, 0.4, 'sine', 0.08); break; // tray ding
      case 'cleaner': T(1700, 2300, 0.12, 'sine', 0.1); N(0.3, 'bandpass', 900, 600, 1, 0.2); break; // squeak + splash
      case 'tailor': for (let i = 0; i < 3; i++) N(0.07, 'highpass', 5000, 7000, 2, 0.2, i * 0.06); break; // needle zips
      case 'barber': N(0.04, 'highpass', 6000, 6000, 3, 0.3); N(0.04, 'highpass', 6000, 6000, 3, 0.3, 0.09); N(0.5, 'bandpass', 1500, 1500, 0.6, 0.2, 0.15); break; // snip snip + dryer
      case 'doctor': N(0.25, 'highpass', 7000, 5000, 1, 0.2); break; // syringe hiss
      case 'scientist': for (let i = 0; i < 5; i++) T(400 + Math.random() * 600, 900, 0.06, 'sine', 0.12, i * 0.05); break; // bubbling
      case 'teacher': T(2000, 2000, 0.06, 'square', 0.05); N(0.2, 'bandpass', 3500, 3000, 4, 0.15); T(1318, 1318, 0.5, 'sine', 0.12, 0.1); break; // chalk + bell
      case 'programmer': for (let i = 0; i < 7; i++) N(0.02, 'highpass', 3000, 3000, 1, 0.18, i * 0.035); break; // keyboard clacks
      case 'accountant': T(1200, 1200, 0.05, 'square', 0.1); T(1600, 1600, 0.25, 'sine', 0.12, 0.08); break; // register ka-ching
      case 'lawyer': T(180, 90, 0.08, 'square', 0.25); N(0.06, 'lowpass', 1500, 500, 1, 0.35); T(180, 90, 0.08, 'square', 0.25, 0.14); break; // gavel knocks
      case 'police': T(1400, 1800, 0.18, 'square', 0.06); T(1800, 1400, 0.18, 'square', 0.06, 0.18); break; // siren blip
      case 'soldier': T(2600, 2600, 0.03, 'square', 0.12); N(0.1, 'highpass', 4000, 2000, 1, 0.2, 0.05); break; // pin pull
      case 'artist': N(0.3, 'bandpass', 2000, 900, 1.5, 0.25); break; // brush swish
      case 'musician': for (const f of [110, 165, 220, 277]) T(f, f * 0.99, 0.6, 'sawtooth', 0.06); break; // power chord
      case 'athlete': T(2800, 2700, 0.25, 'square', 0.06); this.thump(110, 0.4, 0.12, 0.15); break; // whistle + kick
    }
  }

  /**
   * Special move: a rising riser into the stinger, then the job's own special sound landing on
   * a low boom; the music ducks out of the way and it all rings into the room.
   */
  special(id = '') {
    if (!this.begin('world', 0.3)) return;
    this.mix.duck(0.6, 1.1);
    const j = jobSfx(id);
    this.burst(0.45, 'bandpass', 300, 4000, 1.5, 0.28, 0, 0.35); // riser swells in
    if (this.r(E.special, 0.8)) {
      if (j) this.layers(j.special, { vol: 0.95, delay: 0.25 });
      this.thump(48, 0.6, 0.8, 0.25);
      this.burst(0.6, 'lowpass', 1800, 80, 0.6, 0.3, 0.26, 0.01);
      return;
    }
    this.tone(110, 220, 0.5, 'sawtooth', 0.15);
    this.tone(220, 440, 0.5, 'square', 0.07);
    this.tone(523, 523, 0.9, 'triangle', 0.18, 0.01, 0.35);
    this.tone(659, 659, 0.9, 'triangle', 0.15, 0.01, 0.35);
    this.tone(784, 784, 0.9, 'triangle', 0.13, 0.01, 0.35);
    this.thump(48, 0.6, 0.8, 0.35);
  }

  specialReady() {
    if (!this.begin('ui', 0.2)) return;
    if (this.r(E.specialReady, 0.8)) return;
    this.tone(880, 1760, 0.25, 'sine', 0.18);
  }

  /** electric zap: an FM buzz with a high crackle and a low snap */
  zap() {
    if (!this.begin('world', 0.12)) return;
    this.zapLayers();
  }

  private zapLayers(delay = 0) {
    const p = this.rnd(0.08);
    this.fm(140 * p, 2.37, 6, 0.2, 0.14, delay, 70);
    this.burst(0.16, 'highpass', 3000, 7000, 1, 0.24, delay);
    this.fm(2400 * p, 0.51, 1.2, 0.09, 0.05, delay, 1300);
    this.crackle(4, 0.05, delay);
  }

  /** random tiny clicks: fire crackle, electric sparks */
  private crackle(n: number, vol: number, delay = 0) {
    for (let i = 0; i < n; i++) this.burst(0.012, 'highpass', 2500 + Math.random() * 4000, 2000, 0.8, vol * (0.5 + Math.random()), delay + Math.random() * 0.25, 0.001);
  }

  thunder() {
    if (!this.begin('world', 0.4)) return;
    this.mix.duck(0.5, 0.8);
    this.zapLayers();
    this.burst(0.04, 'highpass', 2000, 1500, 0.7, 0.45, 0.01);
    this.burst(1.4, 'lowpass', 1400, 60, 0.7, 0.6, 0.03, 0.06); // rolling rumble
    this.thump(50, 0.6, 0.9, 0.02);
  }

  water() {
    if (!this.begin('world', 0.08)) return;
    this.burst(0.25, 'bandpass', 900 * this.rnd(), 2200, 1.2, 0.26, 0, 0.02);
    for (let i = 0; i < 3; i++) this.tone(500 + Math.random() * 500, 1400 + Math.random() * 800, 0.05, 'sine', 0.06, 0.003, 0.03 + Math.random() * 0.15); // droplets
  }

  /** a flame burst: a soft roar swelling in, with crackle on top */
  fire() {
    if (!this.begin('world', 0.08)) return;
    this.burst(0.5, 'lowpass', 1100, 350, 0.8, 0.4, 0, 0.06);
    this.burst(0.35, 'bandpass', 2200, 900, 0.9, 0.12, 0.02, 0.04);
    this.crackle(5, 0.07, 0.03);
  }

  explosion() {
    if (!this.begin('world', 0.35)) return;
    this.mix.duck(0.6, 0.7);
    this.r(E.ko, 0.55);
    this.burst(0.03, 'highpass', 2500, 1500, 0.7, 0.45);
    this.thump(45, 0.85, 0.9, 0.005);
    this.burst(1.0, 'lowpass', 2400, 60, 0.6, 0.7, 0.008, 0.008);
    this.crackle(5, 0.06, 0.15);
  }

  horn() {
    if (!this.begin()) return;
    this.tone(370, 360, 0.35, 'square', 0.1, 0.02);
    this.tone(466, 456, 0.35, 'square', 0.08, 0.02);
    this.burst(0.4, 'lowpass', 600, 200, 0.7, 0.35);
  }

  splash() {
    if (!this.begin('world', 0.15)) return;
    this.burst(0.6, 'bandpass', 700, 2500, 0.8, 0.55, 0, 0.01);
    this.thump(120, 0.4, 0.35);
    for (let i = 0; i < 4; i++) this.tone(600 + Math.random() * 600, 1600 + Math.random() * 900, 0.05, 'sine', 0.05, 0.003, 0.15 + Math.random() * 0.3);
  }

  heal() {
    if (!this.begin('world', 0.25)) return;
    if (this.r(E.heal, 0.7)) return;
    const p = this.rnd(0.03);
    this.tone(784 * p, 790 * p, 0.25, 'sine', 0.12);
    this.tone(1175 * p, 1180 * p, 0.3, 'sine', 0.1, 0.002, 0.08);
  }

  trapSet() {
    if (!this.begin()) return;
    this.tone(300, 300, 0.06, 'square', 0.1);
    this.tone(600, 600, 0.06, 'square', 0.08, 0.002, 0.08);
  }

  bell() {
    if (!this.begin('ui', 0.3)) return;
    if (this.r(E.fight)) return;
    this.tone(660, 650, 0.9, 'sine', 0.3);
    this.tone(990, 980, 0.7, 'sine', 0.16);
  }

  /** Rising hum while a fighter charges; progress null stops it. The filter opens as it builds. */
  charge(idx: number, progress: number | null) {
    if (!this.ctx) return;
    const h = this.hums.get(idx);
    if (progress === null || this.muted || !Number.isFinite(progress)) {
      if (h) {
        const t = this.ctx.currentTime;
        h.gain.gain.cancelScheduledValues(t);
        h.gain.gain.setTargetAtTime(0, t, 0.02);
        h.osc.stop(t + 0.15);
        h.osc2.stop(t + 0.15);
        h.osc.onended = () => {
          h.osc.disconnect();
          h.osc2.disconnect();
          h.lp.disconnect();
          h.gain.disconnect();
        };
        this.hums.delete(idx);
      }
      return;
    }
    if (!h) {
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'sine';
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 600;
      lp.Q.value = 3;
      gain.gain.value = 0;
      osc.connect(lp);
      osc2.connect(lp);
      lp.connect(gain).connect(this.mix.world);
      osc.start();
      osc2.start();
      this.hums.set(idx, { osc, osc2, lp, gain });
      return;
    }
    const t = this.ctx.currentTime;
    h.osc.frequency.setTargetAtTime(110 + progress * 330, t, 0.03);
    h.osc2.frequency.setTargetAtTime(220 + progress * 660 + Math.sin(t * 40) * 8, t, 0.03);
    h.lp.frequency.setTargetAtTime(600 + progress * 2400, t, 0.05);
    h.gain.gain.setTargetAtTime(0.04 + progress * 0.11, t, 0.03);
  }

  stopAll() {
    for (const k of [...this.hums.keys()]) this.charge(k, null);
  }
}
