// Art pipeline: art/raw/<id>/*.png (straight from ChatGPT) → public/art/ + manifest.json
//   npm run art                      process art/raw into public/art
//   npm run art -- --raw X --out Y   custom folders (used by tests)
import sharp, { type Sharp } from 'sharp';

// Windows: sharp's file cache keeps input files open, so rewriting/removing an output that was just read fails with EBUSY.
sharp.cache(false);
import { redoKitKey } from '../../src/render/redoKit';
import { ATTACK_SHEET_LAYOUT, skillSheetLayout, SKILL_SHEETS, SKILL_TIPS, type SkillSheet } from '../../src/render/skillSheet';
import { filterLegacyFighterSprites, MOTION_COLUMNS, MOTION_POSES, type CombatSheet, type MotionSheet, type RedoArt, type SsrArt } from '../../src/render/motionPose';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ARENA_NAMES, isArenaId } from '../../src/data/arenas';

export interface Rig {
  /** body height in puppet units (the placeholder chibi is ~130) */
  height: number;
  /** shoulder pivot in puppet units relative to the feet (x forward, y up = negative) */
  shoulder: { x: number; y: number };
  /** drawn length of the arm+tool piece in puppet units */
  weaponLength: number;
  /** extra rest angle for the arm (radians) */
  weaponAngle: number;
  weaponPose?: 'swing' | 'aim' | 'carry';
  /** where the shoulder is on the arm + tool image, as fractions (default: bottom centre) */
  pivot?: { x: number; y: number };
  offhandShoulder?: { x: number; y: number };
  offhandLength?: number;
  offhandAngle?: number;
  offhandPivot?: { x: number; y: number };
}

export const DEFAULT_RIG: Rig = { height: 132, shoulder: { x: 10, y: -58 }, weaponLength: 100, weaponAngle: 0 };
export const DEFAULT_FLOOR = { x: 0.16, y: 0.26, w: 0.68, h: 0.6 };

export interface Img { data: Buffer; width: number; height: number }

const TARGET = {
  body: { height: 512 },
  weapon: { height: 768 },
  offhand: { height: 768 },
  bust: { height: 1200 },
  icon: { size: 256 },
  arena: { size: 1024 },
};

export async function load(path: string): Promise<Img> {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

const idx = (img: Img, x: number, y: number) => (y * img.width + x) * 4;

/** Share of border pixels that are already transparent. */
export function borderTransparency(img: Img) {
  let t = 0, n = 0;
  const check = (x: number, y: number) => {
    n++;
    if (img.data[idx(img, x, y) + 3] < 32) t++;
  };
  for (let x = 0; x < img.width; x += 2) { check(x, 0); check(x, img.height - 1); }
  for (let y = 0; y < img.height; y += 2) { check(0, y); check(img.width - 1, y); }
  return t / n;
}

/**
 * Remove a flat or checkerboard background: find the 1–2 dominant border colours,
 * flood-fill from the edges through pixels close to them, then soften the cut edge.
 */
export function removeBackground(img: Img, tol = 30): number {
  const { width: w, height: h, data } = img;
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  const sample = (x: number, y: number) => {
    const i = idx(img, x, y);
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += r; e.g += g; e.b += b;
    buckets.set(key, e);
  };
  let total = 0;
  for (let x = 0; x < w; x++) { sample(x, 0); sample(x, h - 1); total += 2; }
  for (let y = 0; y < h; y++) { sample(0, y); sample(w - 1, y); total += 2; }
  const bg = [...buckets.values()].sort((a, b) => b.n - a.n).filter((e, i) => i === 0 || e.n / total > 0.12).slice(0, 2)
    .map((e) => [e.r / e.n, e.g / e.n, e.b / e.n]);
  const dist = (i: number) => Math.min(...bg.map(([r, g, b]) => Math.hypot(data[i] - r, data[i + 1] - g, data[i + 2] - b)));

  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const p = y * w + x;
    if (seen[p]) return;
    seen[p] = 1;
    if (dist(p * 4) <= tol) stack.push(p);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  let removed = 0;
  const cleared = new Uint8Array(w * h);
  while (stack.length) {
    const p = stack.pop()!;
    data[p * 4 + 3] = 0;
    cleared[p] = 1;
    removed++;
    const x = p % w, y = (p - x) / w;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }
  // soften: opaque pixels touching the cleared area and still close-ish to the bg get partial alpha
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (cleared[p]) continue;
      if (!(cleared[p - 1] || cleared[p + 1] || cleared[p - w] || cleared[p + w])) continue;
      const d = dist(p * 4);
      if (d < tol * 2) data[p * 4 + 3] = Math.min(data[p * 4 + 3], Math.round(255 * ((d - tol) / tol)));
    }
  }
  return removed / (w * h);
}

/** Bounding box of visible pixels. */
export function bbox(img: Img, alphaMin = 12) {
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (img.data[idx(img, x, y) + 3] >= alphaMin) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** grid order of the UI emblem sheet (art/PROMPTS_UI.md) */
export const UI_NAMES = [
  'mode-pvp', 'mode-story', 'mode-cpu', 'trophy', 'loader-badge',
  'rank-intern', 'rank-associate', 'rank-specialist', 'rank-manager', 'rank-director',
  'rank-executive', 'rank-ceo', 'district-1', 'district-2', 'district-3',
  'district-4', 'district-5', 'district-6', 'star', 'lock',
];

const toSharp = (img: Img) => sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } });
// WebP keeps the alpha edge crisp at a fraction of PNG's size (busts went from ~400 KB to ~60 KB)
const pngOut = (s: Sharp) => s.webp({ quality: 86, alphaQuality: 90, effort: 6, smartSubsample: true });
const EXT = 'webp';
const COMBAT_CELLS = [
  'passive-icon', 'active-icon', 'special-icon',
  'attack', 'charge', 'impact', 'active', 'special', 'aftermath',
] as const;

export interface ProcessReport {
  files: { src: string; out: string; bgRemoved: number; size: [number, number]; warnings: string[] }[];
  warnings: string[];
}

export interface Manifest {
  version: 1;
  stamp: number;
  characters: Record<string, { body?: string; weapon?: string; offhand?: string; bust?: string; icon?: string; combat?: Record<string, string>; combatSheet?: CombatSheet; motion?: MotionSheet; srMotion?: Record<string, MotionSheet>; srProps?: Record<string, string>; redo?: RedoArt; ssr?: SsrArt; skill?: SkillSheet; attack?: SkillSheet; knockout?: string; koPortrait?: string; rig: Rig }>;
  arenas: Record<string, ArenaPainting & { variants?: Partial<Record<'portrait' | 'landscape', ArenaPainting>> }>;
  props: Record<string, string>;
  cards?: Record<string, string>;
  poster?: { landscape?: string; portrait?: string };
  ui?: Record<string, string>;
}

type ArenaPainting = { src: string; floor: typeof DEFAULT_FLOOR };

async function clean(path: string, warnings: string[], allowBottom = false) {
  const img = await load(path);
  let bgRemoved = 0;
  if (borderTransparency(img) < 0.6) {
    bgRemoved = removeBackground(img);
    if (bgRemoved < 0.05) warnings.push('background is not transparent and could not be removed: regenerate with a transparent or plain background');
  }
  const box = bbox(img);
  if (!box) throw new Error(`${path}: image is empty after background removal`);
  for (const [edge, hit] of [['left', box.x === 0], ['top', box.y === 0], ['right', box.x + box.w === img.width], ['bottom', box.y + box.h === img.height]] as const)
    if (hit && !(allowBottom && edge === 'bottom')) warnings.push(`touches the ${edge} edge: may be cropped`);
  return { img, box, bgRemoved };
}

export async function processArt(opts: { raw: string; out: string; rigPath?: string; knownIds?: string[]; /** process only these art/raw folders (partial regeneration into a scratch --out) */ only?: string[] }): Promise<ProcessReport> {
  const report: ProcessReport = { files: [], warnings: [] };
  const rigs: Record<string, Partial<Rig>> = opts.rigPath && existsSync(opts.rigPath) ? JSON.parse(readFileSync(opts.rigPath, 'utf8')) : {};
  const manifestFile = join(opts.out, 'manifest.json');
  const previousArenas: Manifest['arenas'] = existsSync(manifestFile)
    ? (JSON.parse(readFileSync(manifestFile, 'utf8')) as Manifest).arenas ?? {}
    : {};
  const arenaVariants = new Set(Object.values(previousArenas).flatMap(arena =>
    Object.values(arena.variants ?? {}).map(variant => variant.src)));
  const manifest: Manifest = { version: 1, stamp: Date.now(), characters: {}, arenas: {}, props: {} };
  mkdirSync(opts.out, { recursive: true });
  // Drop stale atlas output. The skills folder and fallback catalog have separate sources.
  const rawIds = existsSync(opts.raw) ? new Set(readdirSync(opts.raw, { withFileTypes: true }).filter((d) => d.isDirectory() && (!opts.only || opts.only.includes(d.name))).map((d) => d.name)) : new Set<string>();
  for (const d of readdirSync(opts.out, { withFileTypes: true })) {
    if (d.name === 'skills') continue;
    if (d.name === 'premium' && existsSync(join(opts.out, d.name, 'manifest.json'))) continue;
    if (d.isDirectory() && !rawIds.has(d.name)) rmSync(join(opts.out, d.name), { recursive: true });
  }
  if (!existsSync(opts.raw)) {
    report.warnings.push(`no raw folder at ${opts.raw}`);
    writeFileSync(join(opts.out, 'manifest.json'), JSON.stringify(manifest, null, 2));
    return report;
  }

  const processDirectory = async (id: string) => {
    const dir = join(opts.raw, id);
    const outDir = join(opts.out, id);
    mkdirSync(outDir, { recursive: true });
    // drop outputs from older runs (e.g. PNGs from before the switch to WebP)
    for (const f of readdirSync(outDir)) {
      if (!f.endsWith(`.${EXT}`) && !/^(redo|sr2)-.+\.png$/.test(f) && !arenaVariants.has(`${id}/${f}`)) rmSync(join(outDir, f));
    }

    if (id === 'poster') {
      // key art: landscape 1920 wide, portrait 1080 wide (title screen, menu, link previews)
      manifest.poster = {};
      for (const kind of ['landscape', 'portrait'] as const) {
        const src = join(dir, `${kind}.png`);
        if (!existsSync(src)) continue;
        const out = join(outDir, `${kind}.${EXT}`);
        await sharp(src).resize({ width: kind === 'landscape' ? 1920 : 1080, withoutEnlargement: true }).webp({ quality: 82, effort: 6 }).toFile(out);
        manifest.poster[kind] = `poster/${kind}.${EXT}`;
        report.files.push({ src, out, bgRemoved: 0, size: [0, 0], warnings: [] });
      }
      return;
    }

    if (id === 'ui') {
      const { sliceGrid } = await import('./props');
      const sheets = [
        { file: readdirSync(dir).find((name) => name.endsWith('.png') && name !== 'utility.png'), names: UI_NAMES, cols: 5, size: 192 },
        {
          file: 'utility.png', names: ['back', 'settings', 'heroes', 'manual', 'random', 'swap', 'sound', 'effects',
            'cutscene', 'layout', 'details', 'info', 'pause', 'play', 'more', 'cards'].map((name) => `icon-${name}`),
          cols: 4, size: 96,
        },
      ];
      for (const { file, names, cols, size } of sheets) {
        if (!file || !existsSync(join(dir, file))) continue;
        const src = join(dir, file);
        const images = await sliceGrid(src, outDir, names, cols, 4, 'ui', size, { defringe: () => 'icon' });
        Object.assign(manifest.ui ??= {}, images);
        const n = Object.keys(images).length;
        report.files.push({ src, out: `${outDir}/ (${n} UI images)`, bgRemoved: 0, size: [size, size], warnings: n < names.length ? [`only ${n} of ${names.length} UI images found`] : [] });
      }
      return;
    }

    if (id === 'emotes') {
      const { sliceGrid } = await import('./props');
      const sheets = [
        { file: 'sheet.png', rows: 2, names: ['gg', 'hello', 'wow', 'laugh', 'sorry', 'cheer'] },
        { file: 'taunts.png', rows: 1, names: ['slow', 'niceTry', 'all'] },
      ];
      for (const { file, rows, names } of sheets) {
        const src = join(dir, file);
        if (!existsSync(src)) continue;
        const images = await sliceGrid(src, outDir, names, 3, rows, 'emotes', 128, { defringe: () => 'icon' });
        const n = Object.keys(images).length;
        report.files.push({ src, out: `${outDir}/ (${n} chat emotes)`, bgRemoved: 0, size: [128, 128], warnings: n < names.length ? [`only ${n} of ${names.length} chat emotes found`] : [] });
      }
      return;
    }

    if (id === 'cards') {
      const { sliceGrid } = await import('./props');
      const { CARD_ART_NAMES, EXPANSION_ART_SHEETS } = await import('./cardnames');
      const baseSheet = existsSync(join(dir, 'sheet.png')) ? 'sheet.png' : readdirSync(dir).find((file) =>
        file.endsWith('.png') && !file.startsWith('g2-') && !EXPANSION_ART_SHEETS.some((sheet) => sheet.file === file));
      const sheets = [
        ...(baseSheet ? [{ file: baseSheet, names: CARD_ART_NAMES, cols: 10, rows: 9 }] : []),
        ...EXPANSION_ART_SHEETS,
      ];
      for (const { file, names, cols, rows } of sheets) {
        const src = join(dir, file);
        if (!existsSync(src)) continue;
        const images = await sliceGrid(src, outDir, names, cols, rows, 'cards', 192, {
          defringe: (cell) => (names[cell]?.startsWith('fx-') ? 'glow' : 'icon'),
        });
        Object.assign(manifest.cards ??= {}, images);
        const n = Object.keys(images).length;
        report.files.push({ src, out: `${outDir}/ (${n} card images)`, bgRemoved: 0, size: [192, 192], warnings: n < names.length ? [`only ${n} of ${names.length} card images found`] : [] });
      }
      return;
    }

    if (id === 'props') {
      // one 6 × 5 sheet → 30 named prop sprites
      const sheet = readdirSync(dir).find((f) => f.endsWith('.png'));
      if (sheet) {
        const { sliceProps } = await import('./props');
        Object.assign(manifest.props, await sliceProps(join(dir, sheet), outDir));
        report.files.push({ src: join(dir, sheet), out: `${outDir}/ (${Object.keys(manifest.props).length} props)`, bgRemoved: 0, size: [256, 256], warnings: Object.keys(manifest.props).length < 30 ? [`only ${Object.keys(manifest.props).length} of 30 props found`] : [] });
      }
      return;
    }

    if (id === 'arena' || id === 'arena-special') {
      for (const f of readdirSync(dir).filter(f => f.endsWith('.png'))) {
        const name = f.slice(0, -4);
        const arenaId = name.replace(/-interactions$/, '');
        if (id === 'arena' && Object.hasOwn(ARENA_NAMES, arenaId) && !isArenaId(arenaId)) continue;
        const src = join(dir, f);
        const dest = join(outDir, f);
        copyFileSync(src, dest);
        if (id === 'arena-special') {
          manifest.props['sr-' + name] = `${id}/${f}`;
        } else if (name.endsWith('-interactions')) {
          manifest.props[name] = `arena/${f}`;
        } else {
          const r = (rigs as any).arenas?.[name];
          const variants = previousArenas[name]?.variants;
          manifest.arenas[name] = { src: `arena/${f}`, floor: { ...DEFAULT_FLOOR, ...(r?.floor ?? {}) }, variants };
          await sharp(src).resize(720, 720).webp({ quality: 91 }).toFile(join(outDir, name + '-preview.webp'));
        }
        const { width, height } = await sharp(src).metadata();
        report.files.push({ src, out: dest, bgRemoved: 0, size: [width!, height!], warnings: [] });
      }
      return;
    }

    if (opts.knownIds && !opts.knownIds.includes(id)) report.warnings.push(`art/raw/${id}: not a roster id (${opts.knownIds.join(', ')})`);
    // Standalone replacement props retain their source alpha and native pixels.
    for (const file of readdirSync(dir)) {
      const prop = /^redo-prop-([a-z0-9-]+)\.png$/.exec(file);
      if (!prop) continue;
      copyFileSync(join(dir, file), join(outDir, file));
      manifest.props[redoKitKey(id, prop[1])] = `${id}/${file}`;
    }
    const has = (f: string) => existsSync(join(dir, `${f}.png`));
    // rig: hand-tuned values in art/rig.json win; otherwise measure it from master vs body
    let rig: Rig = { ...DEFAULT_RIG, ...(rigs[id] ?? {}) } as Rig;
    if (!rigs[id] && has('master') && has('body')) {
      const { autoRig } = await import('./ingest');
      const auto = await autoRig(join(dir, 'master.png'), join(dir, 'body.png'));
      if (auto) {
        rig = auto;
        report.warnings.push(`${id}: auto-rigged (shoulder ${auto.shoulder.x},${auto.shoulder.y}, arm+tool ${auto.weaponLength}); fine-tune on /rig.html if needed`);
      } else report.warnings.push(`${id}: couldn't auto-rig from master vs body; using defaults, align it on /rig.html`);
    }
    const entry: Manifest['characters'][string] = { rig };
    if (existsSync(join(dir, 'sprite-plan.json'))) {
      const { processSsrArt } = await import('./ssr');
      Object.assign(entry, await processSsrArt(id, dir, opts.out, report, has('redo-body')));
      if (!has('redo-body')) {
        manifest.characters[id] = entry;
        return;
      }
    }

    for (const part of ['body', 'weapon', 'offhand', 'bust'] as const) {
      if (!has(part) || (part !== 'bust' && has('redo-body'))) continue;
      const warnings: string[] = [];
      // busts are meant to be cut off at the bottom; body/weapon end exactly at the feet/shoulder
      const { img, box, bgRemoved } = await clean(join(dir, `${part}.png`), warnings, part !== 'body' ? true : false);
      if ((part === 'weapon' || part === 'offhand') && box.w > box.h * 0.8) warnings.push('weapon is wider than it is tall: it should be drawn vertical (shoulder at the bottom, tool pointing up)');
      if (part === 'body' && box.h < box.w * 0.9) warnings.push('body is wider than it is tall: is the front arm/tool still in the picture?');
      const pad = Math.round(Math.max(box.w, box.h) * 0.02);
      // sharp always runs extend after resize, so pad first into a buffer, then resize
      const padded = await toSharp(img).extract({ left: box.x, top: box.y, width: box.w, height: box.h })
        .extend({ top: pad, bottom: part === 'bust' ? pad : 0, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png().toBuffer();
      const H = TARGET[part].height;
      const nativeBust = part === 'bust' && has('redo-body');
      const file = nativeBust ? 'redo-bust.png' : `${part}.${EXT}`;
      const outPath = join(outDir, file);
      const buf = await (nativeBust ? sharp(padded).png({ compressionLevel: 9, adaptiveFiltering: true, palette: false })
        : pngOut(sharp(padded).resize({ height: H, withoutEnlargement: part === 'bust' && has('sr2-main') }))).toBuffer({ resolveWithObject: true });
      writeFileSync(outPath, buf.data);
      entry[part] = `${id}/${file}`;
      report.files.push({ src: join(dir, `${part}.png`), out: outPath, bgRemoved, size: [buf.info.width, buf.info.height], warnings });
    }

    // icon: provided, or cropped from the top of the bust
    const iconOut = join(outDir, `icon.${EXT}`);
    if (has('icon')) {
      const warnings: string[] = [];
      const { img, box, bgRemoved } = await clean(join(dir, 'icon.png'), warnings);
      await pngOut(toSharp(img).extract({ left: box.x, top: box.y, width: box.w, height: box.h })
        .resize(TARGET.icon.size, TARGET.icon.size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })).toFile(iconOut);
      entry.icon = `${id}/icon.${EXT}`;
      report.files.push({ src: join(dir, 'icon.png'), out: iconOut, bgRemoved, size: [TARGET.icon.size, TARGET.icon.size], warnings });
    } else if (entry.bust && !has('sr2-main')) {
      const bust = sharp(join(outDir, `bust.${EXT}`));
      const meta = await bust.metadata();
      const side = Math.round(Math.min(meta.width!, meta.height! * 0.55));
      await pngOut(sharp(join(outDir, `bust.${EXT}`)).extract({ left: Math.round((meta.width! - side) / 2), top: Math.round(meta.height! * 0.02), width: side, height: side })
        .resize(TARGET.icon.size, TARGET.icon.size)).toFile(iconOut);
      entry.icon = `${id}/icon.${EXT}`;
      report.files.push({ src: '(cropped from bust)', out: iconOut, bgRemoved: 0, size: [TARGET.icon.size, TARGET.icon.size], warnings: [] });
    }

    if (has('combat')) {
      const { sliceGrid } = await import('./props');
      entry.combat = await sliceGrid(join(dir, 'combat.png'), outDir, COMBAT_CELLS, 3, 3, id, 256, {
        defringe: (cell) => cell < 3 ? 'icon' : 'glow',
      });
      const count = Object.keys(entry.combat).length;
      if (count !== COMBAT_CELLS.length) report.warnings.push(`${id}: found ${count} of ${COMBAT_CELLS.length} combat art cells`);
    }

    if (has('motion') && !has('redo-body')) {
      const { sliceGrid } = await import('./props');
      const poses = MOTION_POSES.map((pose) => `pose-${pose}`);
      const effects = COMBAT_CELLS.slice(0, -1);
      const cell = 256;
      const exported = await sliceGrid(join(dir, 'motion.png'), outDir, [...poses, ...effects], MOTION_COLUMNS, 4, id, cell, {
        footedCount: poses.length, clampFrom: poses.length + 3, defringe: (i) => i < poses.length + 3 ? 'icon' : 'glow',
      });
      if (poses.every((pose) => exported[pose])) {
        const poseInputs = poses.map((pose, index) => ({
          input: join(opts.out, exported[pose]),
          left: index % MOTION_COLUMNS * cell,
          top: Math.floor(index / MOTION_COLUMNS) * cell,
        }));
        const motionFile = join(outDir, 'motion.webp');
        await pngOut(sharp({ create: {
          width: MOTION_COLUMNS * cell, height: poses.length / MOTION_COLUMNS * cell,
          channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 },
        } }).composite(poseInputs)).toFile(motionFile);
        entry.motion = { src: `${id}/motion.webp`, cell };
        if (!entry.icon) {
          // The top of the idle pose gives the roster a portrait with the same identity.
          const idle = await load(poseInputs[0].input);
          const box = bbox(idle, 128);
          if (box) {
            const headHeight = Math.max(1, Math.round(box.h * .47));
            const head = bbox({ data: idle.data.subarray(0, (box.y + headHeight) * idle.width * 4), width: idle.width, height: box.y + headHeight }, 128) ?? box;
            await pngOut(toSharp(idle).extract({ left: head.x, top: head.y, width: head.w, height: headHeight })
              .resize(TARGET.icon.size, TARGET.icon.size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })).toFile(iconOut);
            entry.icon = `${id}/icon.webp`;
          }
        }
        if (!entry.bust) {
          const special = await load(poseInputs[poseInputs.length - 1].input);
          const box = bbox(special, 128);
          if (box) {
            await pngOut(toSharp(special).extract({
              left: box.x, top: box.y, width: box.w, height: Math.max(1, Math.round(box.h * .72)),
            })).toFile(join(outDir, 'bust.webp'));
            entry.bust = `${id}/bust.webp`;
          }
        }
      } else {
        report.warnings.push(`${id}: missing motion poses ${poses.filter((pose) => !exported[pose]).join(', ')}`);
      }
      for (const pose of poses) if (exported[pose]) rmSync(join(opts.out, exported[pose]));
      entry.combat = { ...entry.combat };
      for (const icon of effects.slice(0, 3)) if (exported[icon]) entry.combat[icon] = exported[icon];
      const missing = effects.filter((effect) => !exported[effect]);
      if (missing.length) report.warnings.push(`${id}: missing motion atlas effects ${missing.join(', ')}`);
      const frames: CombatSheet['frames'] = {};
      const sprites: { input: string; left: number; top: number }[] = [];
      let right = 0, bottom = 0;
      const stride = cell + 4;
      for (const [index, part] of effects.slice(3).entries()) {
        if (!exported[part]) continue;
        const input = join(opts.out, exported[part]);
        const { width, height } = await sharp(input).metadata();
        const left = index % 3 * stride + 2, top = Math.floor(index / 3) * stride + 2;
        frames[part] = [left, top, width, height];
        sprites.push({ input, left, top });
        right = Math.max(right, left + width + 2);
        bottom = Math.max(bottom, top + height + 2);
      }
      if (sprites.length) {
        const src = `${id}/combat.webp`;
        await pngOut(sharp({ create: {
          width: right, height: bottom, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 },
        } }).composite(sprites)).toFile(join(opts.out, src));
        entry.combatSheet = { src, frames };
        for (const sprite of sprites) rmSync(sprite.input);
      }
    }

    for (const kind of ['skill', 'attack'] as const) {
      if (!has(kind)) continue;
      const skill = kind === 'skill' ? skillSheetLayout(id) : ATTACK_SHEET_LAYOUT;
      const { sliceGrid } = await import('./props');
      const sheet = await sliceGrid(join(dir, `${kind}.png`), outDir, skill.cells.map((name) => `${kind}-${name}`), 3, 2, id, 256, {
        footedCount: skill.poses, clampFrom: skill.poses,
        // Joe's mech reference carries a translucent white rim around otherwise opaque poses.
        defringe: (i) => i >= skill.poses ? 'glow' : id === 'mechanic' && kind === 'skill' ? 'solid' : 'icon',
      });
      const entrySheet: SkillSheet = { poses: {}, effects: {}, tips: kind === 'skill' ? SKILL_TIPS[id] : undefined };
      entry[kind] = entrySheet;
      for (const [index, name] of skill.cells.entries()) {
        const path = sheet[`${kind}-${name}`];
        if (!path) report.warnings.push(`${id}: missing skill art ${name}`);
        else (index < skill.poses ? entrySheet.poses : entrySheet.effects)[name] = path;
      }
      if ((kind === 'attack' || !(id in SKILL_SHEETS)) && Object.keys(sheet).length === skill.cells.length) {
        const frames: NonNullable<SkillSheet['atlas']>['frames'] = {};
        const sprites = [];
        const stride = 260;
        for (const [i, name] of skill.cells.entries()) {
          const input = join(opts.out, sheet[`${kind}-${name}`]);
          const { width, height } = await sharp(input).metadata();
          const left = i % 3 * stride + 2, top = Math.floor(i / 3) * stride + 2;
          frames[name] = [left, top, width, height];
          sprites.push({ input, left, top });
        }
        const src = `${id}/${kind}.webp`;
        await pngOut(sharp({ create: {
          width: stride * 3, height: stride * 2, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 },
        } }).composite(sprites)).toFile(join(opts.out, src));
        entry[kind] = { poses: {}, effects: {}, atlas: { src, frames } };
        report.files.push({ src: join(dir, `${kind}.png`), out: src, bgRemoved: 0, size: [stride * 3, stride * 2], warnings: [] });
        for (const sprite of sprites) rmSync(sprite.input);
      }
    }

    if (has('ko') && !has('redo-body')) {
      const src = join(dir, 'ko.png');
      const warnings: string[] = [];
      const { img, box, bgRemoved } = await clean(src, warnings, true);
      const out = join(outDir, `ko.${EXT}`);
      if (box.w < box.h) warnings.push('knockout pose is taller than it is wide; check its floor alignment');
      const { data, info } = await pngOut(toSharp(img)
        .extract({ left: box.x, top: box.y, width: box.w, height: box.h })
        .resize(256, 180, { fit: 'inside' })).toBuffer({ resolveWithObject: true });
      writeFileSync(out, data);
      if (!has('redo-body') || !warnings.some(warning => warning.includes('may be cropped'))) entry.knockout = `${id}/ko.${EXT}`;
      report.files.push({ src, out, bgRemoved, size: [info.width, info.height], warnings });
    }

    let redoAvatar: string | undefined;
    if (has('sr2-main')) {
      const { processSr2Art } = await import('./sr2');
      const sr2 = await processSr2Art(id, dir, opts.out, {
        extra: has('sr2-extra'), identity: has('sr2-identity'), motion: has('sr2-motion'), bust: entry.bust, incomplete: has('redo-body'),
      });
      const { knockout, ...art } = sr2;
      const combat = { ...entry.combat, ...art.combat };
      redoAvatar = has('redo-body') ? art.icon : undefined;
      Object.assign(entry, art, { combat });
      if (knockout) {
        if (has('redo-body')) entry.koPortrait = knockout;
        else entry.knockout = knockout;
      }
      // Migrated legacy kits still play their dedicated release poses.
      if (entry.skill && !Object.keys(sr2.srProps).length) delete entry.srProps;
    }

    if (has('redo-body') && has('redo-fx')) {
      const { processRedo } = await import('./sr2');
      entry.redo = await processRedo(id, dir, opts.out);
    }

    if (has('sr-peripheral')) {
      const { processSrArt } = await import('./sr');
      const sr = await processSrArt(id, dir, opts.out, has);
      if (Object.keys(sr.motion).length) entry.srMotion = { ...sr.motion, ...entry.srMotion };
      if (Object.keys(sr.combat).length) entry.combat = has('sr2-main')
        ? { ...sr.combat, ...entry.combat }
        : { ...entry.combat, ...sr.combat };
      if (Object.keys(sr.effects).length) entry.srProps = { ...sr.effects, ...entry.srProps };
    }

    // Hero icons are always cropped from the hero's own bust (art/icon-crops.json nudges the framing).
    if (redoAvatar) entry.icon = redoAvatar;
    else if (entry.bust) {
      const { bustIcon, loadIconCrops } = await import('./bustIcon');
      await bustIcon(join(opts.out, entry.bust), join(outDir, 'icon.webp'), loadIconCrops(join(opts.raw, '..'))[id]);
      entry.icon = `${id}/icon.webp`;
    }

    if (!entry.body !== !entry.weapon) report.warnings.push(`${id}: needs BOTH body.png and weapon.png to replace the placeholder puppet`);
    manifest.characters[id] = filterLegacyFighterSprites(entry);
  };
  const dirs = [...rawIds].sort();
  for (let i = 0; i < dirs.length; i += 3) await Promise.all(dirs.slice(i, i + 3).map(processDirectory));
  manifest.characters = Object.fromEntries(Object.entries(manifest.characters).sort(([a], [b]) => a.localeCompare(b)));

  const gachaRaw = join(opts.raw, 'cards');
  if (existsSync(join(gachaRaw, 'g2-base.png'))) {
    const { processGachaArt } = await import('./gacha');
    await processGachaArt(gachaRaw, opts.out, manifest);
  }
  // every hero stands the same height in the arena, however large the generator drew it
  const { applyHeroSizes } = await import('./heroSize');
  for (const o of (await applyHeroSizes(manifest, opts.out)).outliers) report.warnings.push(o);
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  return report;
}
