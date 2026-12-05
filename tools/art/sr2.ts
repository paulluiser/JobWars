import { redoKitIsPose } from '../../src/render/redoKit';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { MOTION_COLUMNS, MOTION_POSES, REDO_BODY, REDO_COLUMNS, REDO_FX, type RedoSheet, type RedoArt } from '../../src/render/motionPose';
import { sliceGrid } from './props';
import { trimHalo } from './peel';
import { bustIcon, loadIconCrops } from './bustIcon';

const icons = ['passive-icon', 'active-icon', 'special-icon'];
const combat = ['attack', 'charge', 'impact', 'active', 'special', 'passive-prop'];
const extras: Record<string, { columns: number; rows: number; names: string[] }> = {
  paleontologist: { columns: 3, rows: 2, names: ['sr-fossil-jaw-idle','sr-fossil-tail-idle','sr-fossil-claw-idle','sr-fossil-jaw','sr-fossil-tail','sr-fossil-claw'] },
  'animal-trainer': { columns: 4, rows: 2, names: ['sr-bulldog-idle','sr-bulldog-run-a','sr-bulldog-run-b','sr-bulldog-anticipate','sr-bulldog-lunge','sr-bulldog-brace','sr-bulldog-flinch','sr-bulldog-collapse'] },
  boxer: { columns: 4, rows: 2, names: ['sr-boxer-slip-pose','sr-boxer-counter-pose','sr-boxer-opener-pose','sr-boxer-uppercut-pose','sr-boxer-count-one','sr-boxer-count-two','sr-boxer-count-three','sr-boxer-cross-pose'] },
  author: { columns: 4, rows: 2, names: ['sr-author-ink','sr-author-letter','sr-author-letter-r','sr-author-letter-and','sr-author-finale','sr-author-quills','sr-author-book','sr-author-pages'] },
  meteorologist: { columns: 4, rows: 2, names: ['sr-gust','sr-rain-puddle','sr-lightning','sr-lightning-impact','sr-wind-front','sr-rain-streaks','sr-lightning-mark','sr-wind-vane'] },
  priest: { columns: 4, rows: 2, names: ['sr-priest-bell','sr-priest-blessing','sr-priest-pulse','sr-priest-sanctuary','sr-pharmacist-vial','sr-pharmacist-antidote','sr-pharmacist-jade','sr-pharmacist-reaction'] },
  astronaut: { columns: 5, rows: 1, names: ['sr-astronaut-float','sr-astronaut-launch','sr-astronaut-brake','sr-astronaut-return','sr-astronaut-land'] },
  'x-ray-technician': { columns: 4, rows: 1, names: ['sr-xray-small','sr-xray-medium','sr-xray-heavy','sr-xray-dog'] },
};

const cell = 256;
async function atlas(paths: Record<string,string>, names: string[], id: string, out: string, variant: string, cell: number, uncompressed = false) {
  const fallback = names.map(name => paths[name]).find(Boolean);
  if (!fallback) return;
  const frames = names.map((name, index) => {
    return { input: join(out, paths[name] ?? paths[names[0]] ?? fallback), left: index % MOTION_COLUMNS * cell, top: Math.floor(index / MOTION_COLUMNS) * cell };
  });
  const src = `${id}/sr2-motion-${variant}.${uncompressed ? 'png' : 'webp'}`;
  const image = sharp({ create: { width: MOTION_COLUMNS * cell, height: 2 * cell, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(frames);
  await (uncompressed ? image.png({ compressionLevel: 9, adaptiveFiltering: true, palette: false }) : image.webp({ quality: 88, alphaQuality: 93 })).toFile(join(out, src));
  for (const input of new Set(frames.map(frame => frame.input))) rmSync(input);
  return { src, cell };
}

export async function processSr2Art(id: string, dir: string, out: string, sources: { extra: boolean; identity: boolean; motion: boolean; bust?: string; incomplete?: boolean }) {
  const uncompressed = !!sources.incomplete;
  const baseCell = uncompressed ? (await sharp(join(dir, 'sr2-main.png')).metadata()).width! / 5 : cell;
  const poses = MOTION_POSES.map((name) => 'sr2-pose-' + name);
  const names = [...poses, 'sr2-ko', 'sr2-bust', 'sr2-icon', ...[...icons, ...combat].map(key => 'sr2-' + key)];
  const outDir = join(out, id);
  const paths = await sliceGrid(join(dir, 'sr2-main.png'), outDir, names, 5, 4, id, baseCell, {
    uncompressed, nativePixels: uncompressed, footedCount: poses.length, strictCells: id === 'priest', clampFrom: 14, defringe: (i) => uncompressed && i < poses.length ? 'glow' : i < 14 ? 'icon' : 'glow',
  });
  // the small bust and icon are replaced by the hero's own bust.png (and the icon cropped from it) when there is one
  const optional = sources.bust ? ['sr2-bust', 'sr2-icon'] : [];
  for (const name of names) if (!paths[name] && !optional.includes(name) && !sources.incomplete) throw new Error(`${id}: missing artwork ${name}`);
  const motion = (sources.motion && !uncompressed) ? await sliceGrid(join(dir, 'sr2-motion.png'), outDir, poses, 4, 2, id, cell, {
    footedCount: poses.length, defringe: () => 'icon',
  }) : paths;
  const base = await atlas(motion, poses, id, out, 'base', baseCell, uncompressed);
  const srMotion: Record<string, { src: string; cell: number }> = base ? { base } : {};
  let srProps: Record<string,string> = {};
  if (sources.extra && id === 'royal-guard' && !uncompressed) {
    const mounted = MOTION_POSES.map((pose) => 'sr2-horse-' + pose);
    const frames = await sliceGrid(join(dir, 'sr2-extra.png'), outDir, mounted, 4, 2, id, cell, {
      footedCount: mounted.length, defringe: () => 'icon',
    });
    const mountedAtlas = await atlas(frames, mounted, id, out, 'mounted', cell);
    if (mountedAtlas) srMotion.mounted = mountedAtlas;
  } else if (sources.extra && extras[id]) {
    const { names, columns, rows } = extras[id];
    srProps = await sliceGrid(join(dir, 'sr2-extra.png'), outDir, names, columns, rows, id, cell, {
      defringe: () => 'icon',
    });
    for (const name of names) if (!srProps[name]) throw new Error(`${id}: missing supplementary art ${name}`);
  }
  if (sources.identity && !uncompressed) {
    const cut = ['sr2-z-icon', 'sr2-z-bust', 'sr2-z-ko', 'sr2-z-cue'];
    const identity = await sliceGrid(join(dir, 'sr2-identity.png'), outDir, cut, 2, 2, id, cell, { defringe: () => 'icon' });
    for (const name of cut) if (!identity[name]) throw new Error(`${id}: missing art ${name}`);
    for (const part of ['icon', 'bust', 'ko']) {
      rmSync(join(out, paths['sr2-' + part]));
      paths['sr2-' + part] = identity['sr2-z-' + part];
    }
    if (id === 'priest') {
      if (srProps['sr-priest-blessing']) rmSync(join(out, srProps['sr-priest-blessing']));
      srProps['sr-priest-blessing'] = identity['sr2-z-cue'];
    } else {
      rmSync(join(out, paths['sr2-passive-icon']));
      paths['sr2-passive-icon'] = identity['sr2-z-cue'];
    }
  }
  if (sources.bust && paths['sr2-bust']) rmSync(join(out, paths['sr2-bust']));
  // The sheet's icon cell is unreliable (some sheets put a KO pose, a prop or a clipped medallion there), so a hero
  // with its own bust always gets its icon cropped from that bust (tools/art/bustIcon.ts).
  let icon = paths['sr2-icon'];
  if (sources.bust) {
    if (icon) rmSync(join(out, icon));
    icon = `${id}/icon.webp`;
    await bustIcon(join(out, sources.bust), join(out, icon), loadIconCrops()[id]);
  }
  return {
    bust: sources.bust ?? paths['sr2-bust'],
    icon,
    ...(paths['sr2-ko'] ? { knockout: paths['sr2-ko'] } : {}),
    srMotion,
    srProps,
    combat: Object.fromEntries([...icons, ...combat].flatMap(key => paths['sr2-' + key] ? [[key, paths['sr2-' + key]]] : [])),
  };
}

/** The art redo's full frame set (tools/art/redoAdapt.ts writes redo-body.png and redo-fx.png into art/raw/<id>). */
/** Kit props that came back on a pale translucent backdrop (tools/art/trimKitHalo.ts checks them). */
const HALO_CELLS = new Set(['sound-engineer:speaker', 'botanist:flytrap-idle', 'botanist:seedlings', 'botanist:healing-aloe', 'botanist:cracking-root-ring']);
/** Smallest share of a cell a footed pose may cover (tests/redo-frames.test.ts uses the same floor). */
export const MIN_POSE_COVERAGE = .03;
async function redoCoverage(png: Buffer) {
  const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 40) n++;
  return n;
}

export async function processRedo(id: string, dir: string, out: string): Promise<RedoArt> {
  const outDir = join(out, id);
  const pack = async (file: string, names: readonly string[], footedCount: number, kind: 'icon' | 'glow', trimProps = false): Promise<RedoSheet> => {
    const cell = (await sharp(join(dir, file)).metadata()).width! / REDO_COLUMNS;
    const rows = Math.ceil(names.length / REDO_COLUMNS);
    const footed = (index: number) => index < footedCount || (trimProps && redoKitIsPose(names[index]));
    const frames: ({ input: Buffer; left: number; top: number; width: number; height: number } | null)[] = names.map(() => null);
    await sliceGrid(join(dir, file), outDir, names, REDO_COLUMNS, rows, id, cell, {
      footed, nativePixels: true, strictCells: true, defringe: i => footed(i) ? 'glow' : kind,
      collect: async (i, sprite) => {
        let { data: input, info: { width, height } } = await sprite.png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });
        if (trimProps && HALO_CELLS.has(`${id}:${names[i]}`)) {
          const raw = await sharp(input).ensureAlpha().raw().toBuffer();
          trimHalo({ data: raw, width, height });
          input = await sharp(raw, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 1 }).toBuffer();
        }
        // A footed pose that is only a smear of halo (a near-empty cut) would make the hero vanish for that frame:
        // drop it, so the renderer falls back to a drawn sibling (tests/redo-frames.test.ts checks the result).
        if (footed(i) && await redoCoverage(input) < MIN_POSE_COVERAGE * cell * cell) return;
        frames[i] = {
          input, width, height, left: i % REDO_COLUMNS * cell + Math.floor((cell - width) / 2),
          top: Math.floor(i / REDO_COLUMNS) * cell + Math.floor((cell - height) / 2),
        };
      },
    });
    const src = `${id}/${file}`;
    await sharp({ create: { width: REDO_COLUMNS * cell, height: rows * cell, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(frames.flatMap(frame => frame ? [{ input: frame.input, left: frame.left, top: frame.top }] : []))
      .png({ compressionLevel: 9, adaptiveFiltering: true, palette: false }).toFile(join(out, src));
    return { src, cell, names: names.map((name, i) => frames[i] ? name : ''),
      ...(trimProps ? { rects: frames.map(frame => frame ? [frame.left, frame.top, frame.width, frame.height] as const : null) } : {}),
    };
  };
  const layout = join(dir, 'redo-layout.json');
  const extra: { kit: { file: string; names: string[] }[]; forms: { form: string; file: string; names: string[] }[] } =
    existsSync(layout) ? JSON.parse(readFileSync(layout, 'utf8')) : { kit: [], forms: [] };

  return {
    body: await pack('redo-body.png', REDO_BODY, REDO_BODY.length - 1, 'icon'), // every pose stands on its feet; the tool doesn't
    fx: await pack('redo-fx.png', REDO_FX, 0, 'glow'),
    kit: await Promise.all(extra.kit.map(({ file, names }) => pack(file, names, 0, 'icon', true))),
    forms: Object.fromEntries(await Promise.all(extra.forms.map(async ({ form, file, names }) =>
      [form, await pack(file, names, names.length - 1, 'glow')] as const))),
  };
}
