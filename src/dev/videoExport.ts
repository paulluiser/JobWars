// Developer replay video export: re-runs a finished match from its recipe offscreen and encodes a
// 1080×1920 / 30 fps vertical video (H.264 MP4 through WebCodecs, else real-time WebM via MediaRecorder).
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { Scene } from '../render/scene';
import { Juice } from '../render/juice';
import { DEPTH } from '../render/depth';
import { COMBAT_PACE, DT } from '../sim/constants';
import { ARENA_NAMES, DEFAULT_ARENA } from '../data/arenas';
import { ARENA_TRAITS } from '../data/arenaTraits';
import type { Sim } from '../sim/sim';
import type { SimEvent } from '../sim/types';
import { RecipeRunner, type ReplayRecipe } from './replayRecipe';
import { portraitFocus } from './portraitCamera';

const W = 1080, H = 1920, FPS = 30;
const INTRO = 1.5, OUTRO = 3;
const TEAM = ['#3d8bff', '#ff4d4d'];
const MAX_BYTES = 25 * 1024 * 1024;

export function videoBitrate(seconds: number) {
  return Math.round(Math.min(8_000_000, MAX_BYTES * 8 * 0.92 / Math.max(1, seconds)));
}

function stamp() {
  const d = new Date(), p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

function overlay() {
  const el = document.createElement('div');
  el.className = 'dev-export';
  el.style.cssText = 'position:fixed;inset:0;z-index:10000;display:grid;place-items:center;background:rgba(0,0,0,.6);font:600 16px system-ui;color:#fff';
  el.innerHTML = `<div style="background:#1b2430;padding:24px;border-radius:12px;width:min(360px,90vw);display:grid;gap:12px">
    <b>Exporting video…</b><div style="height:10px;background:#333;border-radius:5px;overflow:hidden"><div class="bar" style="height:100%;width:0;background:#3d8bff"></div></div>
    <span class="note" style="font-weight:400;font-size:13px"></span><button class="cancel">Cancel</button></div>`;
  document.body.append(el);
  return {
    el,
    set(p: number, note: string) {
      (el.querySelector('.bar') as HTMLElement).style.width = `${Math.round(p * 100)}%`;
      (el.querySelector('.note') as HTMLElement).textContent = note;
    },
    onCancel(fn: () => void) { (el.querySelector('.cancel') as HTMLElement).onclick = fn; },
  };
}

const tick = () => new Promise<void>(r => setTimeout(r, 0));
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

async function pickCodec(bitrate: number) {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) {
    const config: VideoEncoderConfig = { codec, width: W, height: H, bitrate, framerate: FPS, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(config)).supported) return config; } catch { /* next */ }
  }
  return null;
}

/** HUD drawn over each frame (the DOM HUD isn't in the canvas). */
class VideoHud {
  banner: { text: string; color: string; t: number } | null = null;
  constructor(private ctx: CanvasRenderingContext2D, private recipe: ReplayRecipe, private arena: string) {}

  event(sim: Sim, e: SimEvent) {
    if (e.type === 'skill' && e.kind === 'special') {
      const f = sim.fighters[e.a];
      this.banner = { text: e.name.toUpperCase(), color: TEAM[f.team] ?? '#ffd34d', t: 1.8 };
    }
  }

  draw(sim: Sim, time: number, total: number, dt: number) {
    const c = this.ctx;
    c.save();
    c.textBaseline = 'middle';
    // top: team names, HP bars, timer
    c.fillStyle = 'rgba(10,14,20,.72)';
    c.fillRect(0, 0, W, 210);
    for (const team of [0, 1] as const) {
      const fs = sim.fighters.filter(f => f.team === team);
      if (!fs.length) continue;
      const hp = fs.reduce((s, f) => s + Math.max(0, f.hp), 0), max = fs.reduce((s, f) => s + f.maxHp, 0);
      const name = this.recipe.names?.[team] ?? fs.map(f => f.def.displayName || f.def.name).join(' + ');
      const x = team === 0 ? 40 : W - 40, bw = 400;
      c.fillStyle = '#fff';
      c.font = '800 40px system-ui, sans-serif';
      c.textAlign = team === 0 ? 'left' : 'right';
      c.fillText(name.toUpperCase().slice(0, 22), x, 70, bw);
      const bx = team === 0 ? 40 : W - 40 - bw;
      c.fillStyle = '#2a2f38';
      c.fillRect(bx, 110, bw, 34);
      c.fillStyle = TEAM[team];
      const fw = bw * Math.max(0, hp / max);
      c.fillRect(team === 0 ? bx : bx + bw - fw, 110, fw, 34);
      c.font = '700 26px system-ui, sans-serif';
      c.fillStyle = '#fff';
      c.fillText(String(Math.ceil(hp)), team === 0 ? bx + 10 : bx + bw - 10, 128);
    }
    c.textAlign = 'center';
    c.font = '900 64px system-ui, sans-serif';
    c.fillStyle = '#fff';
    c.fillText(String(Math.max(0, Math.ceil(sim.timeLimit - sim.t))), W / 2, 110);
    // map quirk banner at the start
    if (time < INTRO + 2.5) {
      const trait = ARENA_TRAITS[this.arena as keyof typeof ARENA_TRAITS];
      const a = Math.min(1, (INTRO + 2.5 - time) * 2);
      c.globalAlpha = a;
      c.fillStyle = 'rgba(10,14,20,.8)';
      c.fillRect(0, 330, W, trait ? 150 : 100);
      c.fillStyle = '#ffd34d';
      c.font = '900 52px system-ui, sans-serif';
      c.fillText((ARENA_NAMES[this.arena as keyof typeof ARENA_NAMES] ?? this.arena).toUpperCase(), W / 2, 380);
      if (trait) {
        c.fillStyle = '#fff';
        c.font = '600 32px system-ui, sans-serif';
        c.fillText(trait.name, W / 2, 440);
      }
      c.globalAlpha = 1;
    }
    // special name banner
    if (this.banner) {
      this.banner.t -= dt;
      const b = this.banner;
      c.globalAlpha = Math.min(1, b.t * 3);
      c.fillStyle = b.color;
      c.fillRect(0, H * 0.62, W, 120);
      c.fillStyle = '#fff';
      c.font = 'italic 900 64px system-ui, sans-serif';
      c.fillText(b.text, W / 2, H * 0.62 + 60, W - 60);
      c.globalAlpha = 1;
      if (b.t <= 0) this.banner = null;
    }
    // winner card
    if (sim.over && time > total - OUTRO + 0.6) {
      const team = sim.winner;
      c.globalAlpha = Math.min(1, (time - (total - OUTRO + 0.6)) * 3);
      c.fillStyle = 'rgba(10,14,20,.85)';
      c.fillRect(80, H / 2 - 160, W - 160, 320);
      c.fillStyle = team === 0 || team === 1 ? TEAM[team] : '#fff';
      c.font = '900 96px system-ui, sans-serif';
      const fs = team === 0 || team === 1 ? sim.fighters.filter(f => f.team === team) : [];
      c.fillText(fs.length ? 'WINNER' : 'DRAW', W / 2, H / 2 - 50);
      c.fillStyle = '#fff';
      c.font = '800 48px system-ui, sans-serif';
      if (fs.length) c.fillText((this.recipe.names?.[team as number] ?? fs.map(f => f.def.displayName || f.def.name).join(' + ')).toUpperCase(), W / 2, H / 2 + 60, W - 220);
      c.globalAlpha = 1;
    }
    // watermark
    c.textAlign = 'right';
    c.font = '800 34px system-ui, sans-serif';
    c.fillStyle = 'rgba(255,255,255,.55)';
    c.fillText('Job Wars', W - 36, H - 50);
    c.restore();
  }
}

export async function exportVideo(recipe: ReplayRecipe, live?: Scene) {
  const ui = overlay();
  let cancelled = false;
  ui.onCancel(() => { cancelled = true; });
  const liveK = DEPTH.k;
  live?.app.ticker.stop();
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-${W * 2}px;top:0;width:${W}px;height:${H}px;pointer-events:none`;
  document.body.append(host);
  let scene: Scene | undefined;
  try {
    // dry run: the match length decides the bitrate
    ui.set(0, 'Re-running the match…');
    const dry = new RecipeRunner(recipe).finish();
    const total = INTRO + dry.tick * DT / COMBAT_PACE + OUTRO;
    const frames = Math.ceil(total * FPS);
    const bitrate = videoBitrate(total);

    const juice = new Juice();
    scene = new Scene(juice);
    await scene.init(host, 'portrait', H, { observeCanvas: false });
    scene.app.ticker.stop();
    scene.app.canvas.id = 'dev-export-canvas';
    scene.app.renderer.resize(W, H, 1);
    scene.hudInsets = { top: 230 / H, bottom: 140 / H };
    const runner = new RecipeRunner(recipe);
    const sim = runner.sim;
    const arena = sim.opts.arena ?? DEFAULT_ARENA;
    scene.setArena(arena, true);
    scene.setFighters(sim, true);
    // let the arena and hero art load and reach the GPU
    ui.set(0, 'Loading art…');
    for (let i = 0; i < 100 && (scene as unknown as { artLoading: number }).artLoading > 0; i++) await sleep(50);
    for (let i = 0; i < 20; i++) { scene.render(sim, 1, 1 / FPS, 0); scene.app.renderer.render(scene.app.stage); await sleep(25); }

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    const hud = new VideoHud(ctx, recipe, arena);

    const config = await pickCodec(bitrate);
    let encoder: VideoEncoder | undefined, muxer: Muxer<ArrayBufferTarget> | undefined;
    let recorder: MediaRecorder | undefined;
    const webm: Blob[] = [];
    let failure: unknown;
    if (config) {
      muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H, frameRate: FPS }, fastStart: 'in-memory' });
      const m = muxer;
      encoder = new VideoEncoder({ output: (chunk, meta) => m.addVideoChunk(chunk, meta), error: e => { failure = e; } });
      encoder.configure(config);
    } else {
      const stream = canvas.captureStream(FPS);
      recorder = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm', videoBitsPerSecond: bitrate });
      recorder.ondataavailable = e => { if (e.data.size) webm.push(e.data); };
      recorder.start(1000);
    }

    let acc = 0;
    const frameDt = 1 / FPS;
    for (let n = 0; n < frames; n++) {
      if (cancelled) break;
      if (failure) throw failure;
      const time = n * frameDt;
      let simDt = 0;
      if (time >= INTRO && !sim.over) {
        acc += frameDt * COMBAT_PACE;
        while (acc >= DT && !sim.over) {
          acc -= DT;
          simDt += DT;
          for (const e of runner.step()) {
            hud.event(sim, e);
            if (e.type === 'hit') {
              scene.fx.sparks(e.x, e.y, e.dx, e.dy, e.heavy ? 14 : 7, e.crit ? 0xffd34d : 0xffffff);
              juice.addTrauma(e.heavy ? 0.35 : 0.12);
            } else if (e.type === 'ko') juice.addTrauma(0.7);
          }
        }
      }
      juice.update(frameDt);
      scene.focus = portraitFocus(sim);
      scene.render(sim, Math.min(1, acc / DT), frameDt, simDt || (sim.over ? frameDt : 0), undefined, sim.cinematic ? 1.15 : 1, simDt);
      scene.app.renderer.render(scene.app.stage);
      ctx.drawImage(scene.app.canvas, 0, 0, W, H);
      hud.draw(sim, time, total, frameDt);
      if (encoder) {
        const frame = new VideoFrame(canvas, { timestamp: Math.round(n * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
        encoder.encode(frame, { keyFrame: n % (FPS * 2) === 0 });
        frame.close();
        while (encoder.encodeQueueSize > 6) await sleep(2);
        if (n % 10 === 0) { ui.set(n / frames, `Frame ${n} / ${frames} · ${(bitrate / 1e6).toFixed(1)} Mbps H.264`); await tick(); }
      } else {
        ui.set(n / frames, `Frame ${n} / ${frames} · recording in real time (WebM, no H.264 encoder here)`);
        await sleep(1000 / FPS);
      }
    }
    if (cancelled) {
      encoder?.close();
      recorder?.stop();
      return;
    }
    let blob: Blob, ext: string;
    if (encoder && muxer) {
      ui.set(1, 'Finishing…');
      await encoder.flush();
      encoder.close();
      muxer.finalize();
      blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
      ext = 'mp4';
    } else {
      await new Promise<void>(r => { recorder!.onstop = () => r(); recorder!.stop(); });
      blob = new Blob(webm, { type: 'video/webm' });
      ext = 'webm';
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `jobwars-${recipe.mode}-${stamp()}.${ext}`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    (window as unknown as { __devExport?: unknown }).__devExport = { bytes: blob.size, seconds: total, bitrate, type: blob.type, url: a.href };
  } catch (e) {
    console.error('video export failed', e);
    alert(`Video export failed: ${e instanceof Error ? e.message : e}`);
  } finally {
    scene?.app.destroy(true, { children: true });
    host.remove();
    ui.el.remove();
    DEPTH.k = liveK;
    live?.app.ticker.start();
  }
}
