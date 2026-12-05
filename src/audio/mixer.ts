/**
 * The mixing desk every sound goes through:
 *
 *   world (hits, swings, skills) ─┬───────────────────────────┐
 *                                 └─ room send ─▶ reverb ──────┤
 *   ui (menus, clock, jingles) ───────────────────────────────┼─▶ master (mute) ─▶ glue comp ─▶ limiter ─▶ out
 *   music ─▶ duck ────────────────────────────────────────────┘
 *
 * - The glue compressor gently squeezes overlapping hits together; the limiter after it is a
 *   brick wall so a pile-up of crits never clips.
 * - Big moments (heavy hits, crits, KOs, specials) duck the music for a beat so they punch through.
 * - A small generated room reverb gives the arena some space; big cues send more to it.
 * - Every world voice can be panned to where it happened in the arena and pushed back a little
 *   (quieter, duller) when it is at the far wall.
 * - A voice budget caps how many sounds can ring at once (Royale pile-ups).
 */
export type Bus = 'world' | 'ui';

/** where a sound happened: pan -1 (left) … 1 (right), far 0 (front) … 1 (back wall) */
export interface Place {
  pan: number;
  far: number;
}

const LEVEL = 0.6;
/** most voices allowed at once; past it, optional sweeteners are skipped */
const BUDGET = 56;

export class Mixer {
  readonly world: GainNode;
  readonly ui: GainNode;
  /** music plugs in here (the ducker) */
  readonly music: GainNode;
  /** reverb input */
  readonly verb: GainNode;
  private master: GainNode;
  private output: DynamicsCompressorNode;
  private duckLevel = 1;
  private duckEnd = 0;
  /** voices currently sounding */
  voices = 0;

  constructor(private ctx: AudioContext, muted: boolean) {
    const c = ctx;
    const limiter = this.output = c.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.08;
    limiter.connect(c.destination);

    const glue = c.createDynamicsCompressor();
    glue.threshold.value = -16;
    glue.knee.value = 8;
    glue.ratio.value = 3;
    glue.attack.value = 0.004;
    glue.release.value = 0.18;
    glue.connect(limiter);

    this.master = c.createGain();
    this.master.gain.value = muted ? 0 : LEVEL;
    this.master.connect(glue);

    this.world = c.createGain();
    this.world.gain.value = 0.92;
    this.world.connect(this.master);
    this.ui = c.createGain();
    this.ui.gain.value = 0.85;
    this.ui.connect(this.master);
    this.music = c.createGain();
    this.music.connect(this.master);

    // room reverb: a generated impulse, high-passed so it adds air, not mud
    this.verb = c.createGain();
    const conv = c.createConvolver();
    conv.buffer = this.impulse(1.3);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 280;
    const ret = c.createGain();
    // (the convolver normalises its impulse to roughly -10 dB, so the return adds some back)
    ret.gain.value = 1;
    this.verb.connect(conv).connect(hp).connect(ret).connect(this.master);
    // everything in the arena gets a touch of room
    const room = c.createGain();
    room.gain.value = 0.1;
    this.world.connect(room).connect(this.verb);
  }

  /** stereo noise with an exponential tail that darkens as it decays, like a hall */
  private impulse(sec: number) {
    const c = this.ctx;
    const len = Math.floor(c.sampleRate * sec);
    const buf = c.createBuffer(2, len, c.sampleRate);
    const pre = Math.floor(c.sampleRate * 0.012);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = pre; i < len; i++) {
        const k = (i - pre) / (len - pre);
        // one-pole low-pass whose cutoff falls over the tail
        const a = 0.75 - 0.6 * k;
        lp += a * (Math.random() * 2 - 1 - lp);
        d[i] = lp * Math.pow(1 - k, 2.2) * Math.exp(-3 * k);
      }
    }
    return buf;
  }

  captureOutput() {
    const destination = this.ctx.createMediaStreamDestination();
    this.output.connect(destination);
    return {
      track: destination.stream.getAudioTracks()[0],
      disconnect: () => this.output.disconnect(destination),
    };
  }

  setMuted(m: boolean) {
    const g = this.master.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(m ? 0 : LEVEL, t, 0.02);
  }

  /** room for another voice? `need` sounds always play, sweeteners only under budget */
  room(need = false) {
    return need || this.voices < BUDGET;
  }

  /**
   * Route a finished voice (its own gain node) to a bus: pan and distance for world sounds, plus
   * an optional extra reverb send. Returns the nodes to disconnect when the voice ends.
   */
  route(out: AudioNode, bus: Bus, place?: Place, verb = 0): AudioNode[] {
    const c = this.ctx;
    const nodes: AudioNode[] = [];
    let tail = out;
    if (bus === 'world' && place) {
      if (place.far > 0.35) {
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 16000 - 15000 * (place.far - 0.35);
        lp.Q.value = 0.5;
        tail.connect(lp);
        tail = lp;
        nodes.push(lp);
      }
      if (Math.abs(place.pan) > 0.04 && c.createStereoPanner) {
        const p = c.createStereoPanner();
        p.pan.value = place.pan;
        tail.connect(p);
        tail = p;
        nodes.push(p);
      }
    }
    tail.connect(bus === 'ui' ? this.ui : this.world);
    if (verb > 0) {
      const s = c.createGain();
      s.gain.value = verb;
      tail.connect(s).connect(this.verb);
      nodes.push(s);
    }
    return nodes;
  }

  /** gain factor for a world sound at this place (the far wall is ~2 dB quieter) */
  static distance(place?: Place) {
    return place ? 1 - 0.22 * place.far : 1;
  }

  /** Pull the music down by `depth` (0..1) for `hold` seconds, then let it swell back. */
  duck(depth: number, hold: number) {
    const t = this.ctx.currentTime;
    const live = t < this.duckEnd;
    const level = Math.max(0.15, Math.min(1 - depth, live ? this.duckLevel : 1));
    const end = Math.max(live ? this.duckEnd : 0, t + hold);
    const g = this.music.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(level, t, 0.012);
    g.setTargetAtTime(1, end, 0.22);
    this.duckLevel = level;
    this.duckEnd = end;
  }
}
