/**
 * Recorded sound-effect player (public/sfx, built by `npm run sfx`). Loads the manifest, decodes
 * every clip in the background once audio is unlocked, and plays them through the mixer.
 * `play` returns false when a clip isn't ready, so the caller can fall back to its procedural sound.
 *
 * Anti-repetition: a list of variants is played round-robin in random order (never the same one
 * twice in a row), every play gets a little pitch and level drift, the same cue can't retrigger
 * within a few ms (machine-gunning), and each clip has at most a few voices: a fourth steals the
 * oldest with a quick fade.
 */
import { Mixer, type Bus, type Place } from './mixer';

const BASE = `${import.meta.env.BASE_URL}sfx/`;

export interface PlayOpts {
  vol?: number;
  rate?: number;
  /** ± random pitch spread (default 0.045) */
  vary?: number;
  delay?: number;
  /** where it happened (world sounds) */
  place?: Place;
  bus?: Bus;
  /** extra reverb send, 0..1 */
  verb?: number;
  /** minimum gap before the same cue may sound again (s, default 0.035) */
  gap?: number;
}

interface Voice {
  key: string;
  src: AudioBufferSourceNode;
  g: GainNode;
  t: number;
}

/** voices allowed per clip */
const PER_KEY = 3;
/** recorded voices allowed in total */
const MAX_VOICES = 36;

export class Samples {
  private buffers = new Map<string, AudioBuffer>();
  private keys = new Set<string>();
  /** last time each cue played, to thin out machine-gun repeats */
  private last = new Map<string, number>();
  /** last variant picked from each list (round-robin without repeats) */
  private prev = new Map<string, string>();
  private active: Voice[] = [];

  constructor(private ctx: AudioContext, private mix: Mixer) {
    void this.load();
  }

  private async load() {
    try {
      const res = await fetch(`${BASE}manifest.json`);
      if (!res.ok) return;
      const m = (await res.json()) as { keys: string[] };
      m.keys.forEach((k) => this.keys.add(k));
      // most-used combat sounds first, then the rest
      const first = m.keys.filter((k) => /^(punch|whoosh|swoosh|kick|sword|cloth|bone|ui)/.test(k));
      for (const k of [...first, ...m.keys.filter((k) => !first.includes(k))]) await this.decode(k);
    } catch {}
  }

  private async decode(k: string) {
    if (this.buffers.has(k)) return;
    try {
      const r = await fetch(`${BASE}${k}.mp3`);
      if (r.ok) this.buffers.set(k, await this.ctx.decodeAudioData(await r.arrayBuffer()));
    } catch {}
  }

  has(k: string) {
    return this.buffers.has(k);
  }

  /** a variant from the list: loaded ones only, random, never the one played last time */
  private pick(list: readonly string[], id: string) {
    const ready = list.filter((k) => this.buffers.has(k));
    if (!ready.length) {
      list.forEach((k) => this.keys.has(k) && void this.decode(k));
      return list[0];
    }
    const prev = this.prev.get(id);
    const pool = ready.length > 1 ? ready.filter((k) => k !== prev) : ready;
    const key = pool[Math.floor(Math.random() * pool.length)];
    this.prev.set(id, key);
    return key;
  }

  /** Play one clip; a list picks one variant. */
  play(k: string | readonly string[], o: PlayOpts = {}): boolean {
    const id = typeof k === 'string' ? k : k.join('|');
    const key = typeof k === 'string' ? k : this.pick(k, id);
    if (!key) return false;
    const buf = this.buffers.get(key);
    if (!buf) {
      if (this.keys.has(key)) void this.decode(key);
      return false;
    }
    const now = this.ctx.currentTime;
    // the same cue twice within a few ms just doubles the volume: skip it
    if ((this.last.get(id) ?? -1) > now - (o.gap ?? 0.035)) return true;
    const vol = (o.vol ?? 1) * Mixer.distance(o.place);
    if (!(vol > 0.001) || !Number.isFinite(vol)) return true;
    this.last.set(id, now);

    // voice limits: steal the oldest of this clip, then the oldest overall
    const same = this.active.filter((v) => v.key === key);
    if (same.length >= PER_KEY) this.steal(same[0]);
    if (this.active.length >= MAX_VOICES) this.steal(this.active[0]);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const vary = o.vary ?? 0.045;
    const rate = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * vary);
    src.playbackRate.value = Math.max(0.25, Math.min(4, rate));
    const g = this.ctx.createGain();
    // ±1 dB level drift
    g.gain.value = vol * (1 + (Math.random() * 2 - 1) * 0.11);
    src.connect(g);
    const extra = this.mix.route(g, o.bus ?? 'world', o.place, o.verb ?? 0);
    const v: Voice = { key, src, g, t: now };
    this.active.push(v);
    this.mix.voices++;
    src.onended = () => {
      const i = this.active.indexOf(v);
      if (i >= 0) this.active.splice(i, 1);
      this.mix.voices--;
      src.disconnect();
      g.disconnect();
      extra.forEach((n) => n.disconnect());
    };
    src.start(now + Math.max(0, o.delay ?? 0));
    return true;
  }

  /** fade a voice out fast and let it end */
  private steal(v: Voice) {
    const i = this.active.indexOf(v);
    if (i >= 0) this.active.splice(i, 1);
    const t = this.ctx.currentTime;
    try {
      v.g.gain.cancelScheduledValues(t);
      v.g.gain.setTargetAtTime(0, t, 0.008);
      v.src.stop(t + 0.05);
    } catch {}
  }

  /** Play several layers together; true if at least one played. */
  layers(keys: readonly string[], o: PlayOpts = {}): boolean {
    let any = false;
    keys.forEach((k, i) => {
      any = this.play(k, { ...o, delay: (o.delay ?? 0) + i * 0.02 }) || any;
    });
    return any;
  }

  get ready() {
    return this.buffers.size > 0;
  }
}
