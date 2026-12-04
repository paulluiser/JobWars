/**
 * Frame-pacing harness: opens real fights in Chromium (GPU on) and records every requestAnimationFrame
 * interval, long tasks and the time spent in Game.frame, then prints median / p95 / p99 / max and the
 * number of frames over 33 ms and 50 ms, for the VS intro and for the fight itself.
 *
 *   npm run perf:frames                         # all scenarios, dev server, 20 s of fight each
 *   npm run perf:frames -- --only=ssr --secs=30 # one scenario
 *   npm run perf:frames -- --out=perf.json --headed --dpr=2 --hz=144
 *
 * The page is driven through the `?seed=…&blue=…&red=…` share-link path, which opens straight into a fight.
 */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { createServer } from 'vite';
import { chromium, type Browser } from 'playwright';

interface Scenario { name: string; query: string }
const SCENARIOS: Scenario[] = [
  { name: 'duel chef vs nurse', query: 'seed=123&blue=chef&red=nurse&arena=hospital' },
  { name: 'ssr diver vs butcher', query: 'seed=77&blue=deep-sea-diver&red=butcher&arena=theatre' },
  { name: 'tag astronaut+beekeeper vs pastry+meteorologist', query: 'seed=9&mode=tag&blue=astronaut,beekeeper&red=pastry-sculptor,meteorologist' },
];

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? 'true'];
}));
const SECS = Number(args.secs ?? 20);
const DPR = Number(args.dpr ?? 1);
const REPEAT = Math.max(1, Number(args.repeat ?? 1));

export interface Stats { frames: number; median: number; p95: number; p99: number; max: number; over33: number; over50: number }

function stats(dts: number[]): Stats {
  const s = [...dts].sort((a, b) => a - b);
  const q = (p: number) => s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0;
  const r = (x: number) => Math.round(x * 100) / 100;
  return {
    frames: s.length, median: r(q(0.5)), p95: r(q(0.95)), p99: r(q(0.99)), max: r(s[s.length - 1] ?? 0),
    over33: s.filter(x => x > 33.4).length, over50: s.filter(x => x > 50).length,
  };
}

/** Chromium: Playwright's own build, else any build already in the ms-playwright cache. */
function chromiumPath(): string | undefined {
  if (existsSync(chromium.executablePath())) return undefined;
  const root = join(process.env.LOCALAPPDATA ?? join(process.env.HOME ?? '', '.cache'), 'ms-playwright');
  if (!existsSync(root)) return undefined;
  for (const dir of readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort().reverse()) {
    for (const exe of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
      if (existsSync(join(root, dir, exe))) return join(root, dir, exe);
    }
  }
  return undefined;
}

/** Runs in the page before any app code: per-frame recorder. */
function recorder() {
  type Rec = { t: number; dt: number; phase: number; tick: number; cpu: number; draw: number; up: number; upMs: number; gl?: string; tag: string; shaders?: string; split?: string; sizes?: string };
  const w = window as unknown as {
    __perf: { frames: Rec[]; longtasks: { t: number; d: number }[]; cpu: number; draw: number; up: number; upMs: number };
    game?: any;
  };
  const perf = w.__perf = { frames: [] as Rec[], longtasks: [] as { t: number; d: number }[], cpu: 0, draw: 0, up: 0, upMs: 0 };
  // --gl: time every WebGL call, so a slow frame can name the calls that made it slow
  const glTimes = new Map<string, number>();
  if ((w as any).__perfGl) {
    for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype] as any[]) {
      for (const name of Object.getOwnPropertyNames(proto)) {
        const d = Object.getOwnPropertyDescriptor(proto, name);
        if (!d || typeof d.value !== 'function') continue;
        const fn = d.value;
        proto[name] = function (this: unknown, ...a: unknown[]) {
          const s = performance.now();
          const r = fn.apply(this, a);
          glTimes.set(name, (glTimes.get(name) ?? 0) + performance.now() - s);
          return r;
        };
      }
    }
  }
  // shaders linked this frame, by Pixi's SHADER_NAME define
  const linked: string[] = [];
  const shaderNames = new WeakMap<object, string>();
  for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype] as any[]) {
    const source = proto.shaderSource, attach = proto.attachShader, link = proto.linkProgram;
    const programNames = new WeakMap<object, string>();
    proto.shaderSource = function (this: unknown, shader: object, src: string) {
      shaderNames.set(shader, /SHADER_NAME\s+(\S+)/.exec(src)?.[1] ?? '?');
      return source.call(this, shader, src);
    };
    proto.attachShader = function (this: unknown, program: object, shader: object) {
      programNames.set(program, shaderNames.get(shader) ?? '?');
      return attach.call(this, program, shader);
    };
    proto.linkProgram = function (this: unknown, program: object) {
      linked.push(programNames.get(program) ?? '?');
      return link.call(this, program);
    };
  }
  // texture uploads: count and time every WebGL texture upload (a first-use upload is a classic hitch)
  for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype] as any[]) {
    for (const name of ['texImage2D', 'texSubImage2D', 'compressedTexImage2D', 'texStorage2D', 'generateMipmap']) {
      const fn = proto[name];
      proto[name] = function (this: unknown, ...a: unknown[]) {
        const s = performance.now();
        const r = fn.apply(this, a);
        perf.up++;
        perf.upMs += performance.now() - s;
        // size of what went up: the pixel source's size, else the explicit width × height arguments
        const src = a.find(x => x && typeof x === 'object' && 'width' in (x as object)) as { width: number; height: number } | undefined;
        const size = src ? `${src.width}x${src.height}` : typeof a[3] === 'number' && typeof a[4] === 'number' ? `${a[3]}x${a[4]}` : '';
        if (size && name !== 'generateMipmap') sizes.push(`${name === 'texImage2D' ? '' : name + ':'}${size}`);
        return r;
      };
    }
  }
  try {
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) perf.longtasks.push({ t: e.startTime, d: e.duration });
    }).observe({ type: 'longtask', buffered: true });
  } catch { /* not supported */ }
  let last = 0;
  let lastTag = '';
  const sizes: string[] = [];
  const split: Record<string, number> = {};
  let patched = false;
  const loop = (t: number) => {
    const g = w.game;
    if (g && !patched && typeof g.frame === 'function') {
      patched = true;
      const frame = g.frame;
      g.frame = function (this: unknown, dt: number) {
        const a = performance.now();
        frame.call(this, dt);
        perf.cpu += performance.now() - a;
      };
      // split of Game.frame: event handling (juice, fx, sfx), scene drawing, HUD
      for (const [obj, name, key] of [[g, 'handle', 'handle'], [g.scene, 'render', 'scene'], [g.hud, 'update', 'hud'], [g.hud, 'trackFighters', 'hud']] as const) {
        const fn = obj?.[name];
        if (typeof fn !== 'function') continue;
        obj[name] = function (this: unknown, ...a: unknown[]) {
          const s = performance.now();
          const r = fn.apply(this, a);
          split[key] = (split[key] ?? 0) + performance.now() - s;
          return r;
        };
      }
    }
    const renderer = g?.scene?.app?.renderer;
    if (renderer && !renderer.__perfPatched) {
      renderer.__perfPatched = true;
      const render = renderer.render;
      renderer.render = function (this: unknown, ...a: unknown[]) {
        const s = performance.now();
        const r = render.apply(this, a);
        perf.draw += performance.now() - s;
        return r;
      };
    }
    // phase: 0 = not started, 1 = VS intro, 2 = fight, 3 = over
    const phase = !g?.started ? 0 : g.sim?.over ? 3 : g.introT > 0 ? 1 : 2;
    const gl = glTimes.size ? [...glTimes].sort((a, b) => b[1] - a[1]).slice(0, 4).filter(e => e[1] > 1).map(([k, v]) => `${k}:${v.toFixed(1)}`).join(' ') : undefined;
    glTimes.clear();
    const shaders = linked.splice(0).join(',');
    // what the game was doing: c = special cutscene, s = cinematic sequence, h = hit-stop, m = slow motion
    const tag = g ? `${g.cutT > 0 ? 'c' : ''}${g.sim?.cinematic ? 's' : ''}${g.juice?.hitstop > 0 ? 'h' : ''}${g.juice?.slowmoT > 0 ? 'm' : ''}` : '';
    if (last) perf.frames.push({ t, dt: t - last, phase, tick: g?.sim?.tick ?? 0, cpu: perf.cpu, draw: perf.draw, up: perf.up, upMs: perf.upMs, gl, tag: lastTag, ...(shaders ? { shaders } : {}),
      sizes: sizes.splice(0).join(' '),
      split: Object.entries(split).filter(e => e[1] >= 1).map(([k, v]) => `${k}:${v.toFixed(1)}`).join(' ') });
    for (const k in split) delete split[k];
    lastTag = tag;
    perf.cpu = perf.draw = perf.up = perf.upMs = 0;
    last = t;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

async function runScenario(browser: Browser, base: string, sc: Scenario) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: DPR });
  const page = await context.newPage();
  page.on('pageerror', e => console.warn(`  [pageerror] ${e.message}`));
  page.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') console.warn(`  [console.${m.type()}] ${m.text().slice(0, 200)}`); });
  // tsx keeps function names with an `__name` helper that the serialised recorder would miss
  if (args.gl) await page.addInitScript('window.__perfGl = true;');
  await page.addInitScript(`window.__name = (f) => f; (${recorder.toString()})();`);
  // cutscenes on 'short' keep the run representative without long freezes; juice stays on
  await page.addInitScript(() => { try { localStorage.setItem('cutsceneMode', 'short'); } catch { /* */ } });
  // --css="selector{…}": inject a stylesheet, to try a DOM/CSS hypothesis without editing the app
  if (args.css) await page.addInitScript(css => addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
  }), args.css);
  let loads = 0;
  page.on('load', () => { if (++loads > 1) console.warn(`  [reload] the page reloaded during the run: this run's numbers are incomplete`); });
  await page.goto(`${base}?${sc.query}`, { timeout: 180_000 });
  await page.waitForFunction(() => (window as any).game?.started && (window as any).game.introT > 0, null, { timeout: 120_000 });
  await page.waitForFunction(() => (window as any).game.introT <= 0, null, { timeout: 30_000 });
  const fightStart = await page.evaluate(() => performance.now());
  // --trace: Chrome trace of the fight, summarised as total ms per event name and thread
  const cdp = args.trace ? await context.newCDPSession(page) : undefined;
  const events: { name: string; dur?: number; ph: string; tid: number; pid: number; args?: { name?: string; data?: { nodeId?: number } } }[] = [];
  if (cdp) {
    cdp.on('Tracing.dataCollected', e => events.push(...(e.value as unknown as typeof events)));
    await cdp.send('Tracing.start', { categories: 'devtools.timeline,disabled-by-default-devtools.timeline,gpu,v8,blink.user_timing', transferMode: 'ReportEvents' });
  }
  await page.waitForFunction(() => (window as any).game?.sim?.over, null, { timeout: SECS * 1000 }).catch(() => undefined);
  if (cdp) {
    const done = new Promise(res => cdp.once('Tracing.tracingComplete', res));
    await cdp.send('Tracing.end');
    await done;
    const threads = new Map<string, string>();
    for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') threads.set(`${e.pid}:${e.tid}`, e.args?.name ?? '?');
    const totals = new Map<string, number>();
    for (const e of events) {
      if (e.ph !== 'X' || !e.dur) continue;
      const key = `${threads.get(`${e.pid}:${e.tid}`) ?? e.tid} | ${e.name}`;
      totals.set(key, (totals.get(key) ?? 0) + e.dur / 1000);
    }
    // which DOM nodes repaint during the fight (a node painting every frame keeps the GPU raster busy)
    const paints = new Map<number, { n: number; ms: number }>();
    for (const e of events) {
      const id = e.name === 'Paint' && e.ph === 'X' ? e.args?.data?.nodeId : undefined;
      if (!id) continue;
      const p = paints.get(id) ?? { n: 0, ms: 0 };
      p.n++;
      p.ms += (e.dur ?? 0) / 1000;
      paints.set(id, p);
    }
    await cdp.send('DOM.getDocument', { depth: -1 });
    console.log('  repainted DOM nodes (count, ms):');
    for (const [id, p] of [...paints].sort((a, b) => b[1].n - a[1].n).slice(0, 12)) {
      const node = await cdp.send('DOM.describeNode', { backendNodeId: id }).then(r => r.node, () => undefined);
      const attrs = node?.attributes ?? [];
      const attr = (k: string) => { const i = attrs.indexOf(k); return i >= 0 ? attrs[i + 1] : ''; };
      console.log(`    ${String(p.n).padStart(5)} ${p.ms.toFixed(0).padStart(5)}ms  <${node?.localName ?? '?'} id="${attr('id')}" class="${attr('class')}">`);
    }
    console.log(`  trace (${SECS}s), top events by total ms:`);
    for (const [k, v] of [...totals].sort((a, b) => b[1] - a[1]).slice(0, Number(args.trace === 'true' ? 30 : args.trace))) console.log(`    ${v.toFixed(0).padStart(7)}  ${k}`);
  }
  const data = await page.evaluate(() => (window as any).__perf as {
    frames: { t: number; dt: number; phase: number; tick: number; cpu: number; draw: number; up: number; upMs: number; gl?: string; tag: string; shaders?: string; split?: string; sizes?: string }[];
    longtasks: { t: number; d: number }[];
  });
  await context.close();
  const intro = data.frames.filter(f => f.phase === 1);
  // skip the first frame after the intro: it can carry the intro → fight transition
  const fight = data.frames.filter(f => f.phase >= 2 && f.t >= fightStart && f.t <= fightStart + SECS * 1000);
  const ticks = new Map<number, number>();
  for (let i = 1; i < fight.length; i++) {
    const n = fight[i].tick - fight[i - 1].tick;
    ticks.set(n, (ticks.get(n) ?? 0) + 1);
  }
  const cpu = stats(fight.map(f => f.cpu));
  const long = data.longtasks.filter(l => l.t >= fightStart);
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const worstOf = (list: typeof fight) => [...list].sort((a, b) => b.dt - a.dt).slice(0, 5).map(f => ({
    atS: Math.round((f.t - fightStart) / 10) / 100, dt: Math.round(f.dt), frameMs: r1(f.cpu), drawMs: r1(f.draw), uploads: f.up, uploadMs: r1(f.upMs), ...(f.sizes ? { sizes: f.sizes } : {}), ...(f.gl ? { gl: f.gl } : {}), ...(f.tag ? { tag: f.tag } : {}), ...(f.shaders ? { shaders: f.shaders } : {}), ...(f.split ? { split: f.split } : {}),
  }));
  const draw = stats(fight.map(f => f.draw));
  const uploads = fight.filter(f => f.up > 0);
  const heavy = [...fight].sort((a, b) => b.cpu - a.cpu).slice(0, 5).map(f => ({
    atS: Math.round((f.t - fightStart) / 10) / 100, dt: Math.round(f.dt), frameMs: r1(f.cpu), ...(f.split ? { split: f.split } : {}), ...(f.tag ? { tag: f.tag } : {}),
  }));
  const lateShaders = fight.filter(f => f.shaders).map(f => `${Math.round((f.t - fightStart) / 10) / 100}s ${f.shaders}`);
  return {
    name: sc.name, query: sc.query,
    raw: { intro: intro.map(f => f.dt), fight: fight.map(f => f.dt) },
    intro: stats(intro.map(f => f.dt)),
    fight: stats(fight.map(f => f.dt)),
    frameCpu: { median: cpu.median, p99: cpu.p99, max: cpu.max },
    drawCpu: { median: draw.median, p99: draw.p99, max: draw.max },
    fightUploads: { frames: uploads.length, count: uploads.reduce((s, f) => s + f.up, 0), ms: r1(uploads.reduce((s, f) => s + f.upMs, 0)),
      sizes: uploads.map(f => f.sizes).filter(Boolean).join(' ').slice(0, 400) },
    simStepsPerFrame: Object.fromEntries([...ticks].sort((a, b) => a[0] - b[0])),
    longTasks: { count: long.length, totalMs: Math.round(long.reduce((s, l) => s + l.d, 0)), max: Math.round(Math.max(0, ...long.map(l => l.d))) },
    lateShaders,
    heaviestFrames: heavy,
    worst: worstOf(fight),
    worstIntro: worstOf(intro),
  };
}

async function main() {
  // its own dependency cache: a shared node_modules/.vite (another checkout, a running dev server) makes Vite
  // re-optimise and reload the page mid-run, which silently wipes the recording
  const cacheDir = join(tmpdir(), 'jobwars-perf-vite', createHash('sha1').update(process.cwd()).digest('hex').slice(0, 10));
  const server = await createServer({ cacheDir, server: { port: Number(args.port ?? 5199), strictPort: false }, logLevel: 'error' });
  await server.listen();
  const base = server.resolvedUrls?.local[0] ?? 'http://localhost:5199/';
  const browser = await chromium.launch({
    headless: args.headed !== 'true',
    executablePath: chromiumPath(),
    args: [
      '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=default',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
      '--autoplay-policy=no-user-gesture-required',
      ...(args.hz ? [`--force-device-scale-factor=${DPR}`] : []),
    ],
  });
  const results: unknown[] = [];
  try {
    // warm Vite's dependency optimiser so the first scenario doesn't pay for it
    const warm = await browser.newPage();
    await warm.goto(base, { timeout: 180_000 });
    await warm.waitForFunction(() => (window as any).game, null, { timeout: 120_000 }).catch(() => undefined);
    const gpu = await warm.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return ext ? gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
    });
    console.log(`GPU: ${gpu}`);
    await warm.close();
    for (const sc of SCENARIOS.filter(s => !args.only || s.name.includes(args.only))) {
      // --repeat=N: run the scenario N times and pool the frames (one run is noisy on a busy machine)
      const runs: Awaited<ReturnType<typeof runScenario>>[] = [];
      for (let i = 0; i < REPEAT; i++) runs.push(await runScenario(browser, base, sc));
      const pooled = (k: 'intro' | 'fight') => stats(runs.flatMap(r => r.raw[k]));
      results.push({
        name: sc.name, query: sc.query, runs: runs.length, intro: pooled('intro'), fight: pooled('fight'),
        perRun: runs.map(({ raw, name: _name, query: _query, ...rest }) => (args.raw ? { ...rest, raw } : rest)),
      });
      if (REPEAT > 1) console.log(`\n${sc.name} (pooled over ${REPEAT} runs)\n  intro  ${JSON.stringify(pooled('intro'))}\n  fight  ${JSON.stringify(pooled('fight'))}`);
      for (const r of runs) {
      console.log(`\n${r.name}`);
      console.log(`  intro  ${JSON.stringify(r.intro)}`);
      console.log(`  fight  ${JSON.stringify(r.fight)}`);
      console.log(`  frame() ms ${JSON.stringify(r.frameCpu)}  render ms ${JSON.stringify(r.drawCpu)}  steps/frame ${JSON.stringify(r.simStepsPerFrame)}`);
      console.log(`  uploads in fight ${JSON.stringify(r.fightUploads)}  long tasks ${JSON.stringify(r.longTasks)}`);
      if (r.lateShaders.length) console.log(`  shaders compiled mid-fight ${JSON.stringify(r.lateShaders)}`);
      console.log(`  heaviest frame() ${JSON.stringify(r.heaviestFrames)}`);
      console.log(`  worst fight ${JSON.stringify(r.worst)}`);
      console.log(`  worst intro ${JSON.stringify(r.worstIntro)}`);
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
  if (args.out) writeFileSync(args.out, JSON.stringify(results, null, 2));
}

void main().catch(e => {
  console.error(e);
  process.exit(1);
});
