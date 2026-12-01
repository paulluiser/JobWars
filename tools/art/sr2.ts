import { rmSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { MOTION_COLUMNS, MOTION_POSES } from '../../src/render/motionPose';
import { sliceGrid } from './props';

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
async function atlas(paths: Record<string,string>, names: string[], id: string, out: string, variant: string) {
  const frames = names.map((name, index) => {
    if (!paths[name]) throw new Error(`${id}: missing pose ${name}`);
    return { input: join(out, paths[name]), left: index % MOTION_COLUMNS * cell, top: Math.floor(index / MOTION_COLUMNS) * cell };
  });
  const src = `${id}/sr2-motion-${variant}.webp`;
  await sharp({ create: { width: MOTION_COLUMNS * cell, height: 2 * cell, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(frames).webp({ quality: 88, alphaQuality: 93 }).toFile(join(out, src));
  for (const { input } of frames) rmSync(input);
  return { src, cell };
}

export async function processSr2Art(id: string, dir: string, out: string, sources: { extra: boolean; identity: boolean; motion: boolean; bust?: string }) {
  const poses = MOTION_POSES.map((name) => 'sr2-pose-' + name);
  const names = [...poses, 'sr2-ko', 'sr2-bust', 'sr2-icon', ...[...icons, ...combat].map(key => 'sr2-' + key)];
  const outDir = join(out, id);
  const paths = await sliceGrid(join(dir, 'sr2-main.png'), outDir, names, 5, 4, id, cell, {
    footedCount: poses.length, strictCells: id === 'priest', clampFrom: 14, defringe: (i) => i < 14 ? 'icon' : 'glow',
  });
  for (const name of names) if (!paths[name]) throw new Error(`${id}: missing artwork ${name}`);
  const motion = sources.motion ? await sliceGrid(join(dir, 'sr2-motion.png'), outDir, poses, 4, 2, id, cell, {
    footedCount: poses.length, defringe: () => 'icon',
  }) : paths;
  const srMotion: Record<string, { src: string; cell: number }> = {
    base: await atlas(motion, poses, id, out, 'base'),
  };
  let srProps: Record<string,string> = {};
  if (sources.extra && id === 'royal-guard') {
    const mounted = MOTION_POSES.map((pose) => 'sr2-horse-' + pose);
    const frames = await sliceGrid(join(dir, 'sr2-extra.png'), outDir, mounted, 4, 2, id, cell, {
      footedCount: mounted.length, defringe: () => 'icon',
    });
    srMotion.mounted = await atlas(frames, mounted, id, out, 'mounted');
  } else if (sources.extra && extras[id]) {
    const { names, columns, rows } = extras[id];
    srProps = await sliceGrid(join(dir, 'sr2-extra.png'), outDir, names, columns, rows, id, cell, {
      defringe: () => 'icon',
    });
    for (const name of names) if (!srProps[name]) throw new Error(`${id}: missing supplementary art ${name}`);
  }
  if (sources.identity) {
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
  if (sources.bust) rmSync(join(out, paths['sr2-bust']));
  return {
    bust: sources.bust ?? paths['sr2-bust'],
    icon: paths['sr2-icon'],
    knockout: paths['sr2-ko'],
    srMotion,
    srProps,
    combat: Object.fromEntries([...icons, ...combat].map((key) => [key, paths['sr2-' + key]])),
  };
}
