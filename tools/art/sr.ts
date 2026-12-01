import { rmSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { MOTION_COLUMNS, MOTION_POSES, type MotionSheet } from '../../src/render/motionPose';
import { sliceGrid } from './props';

const variantNames: Record<string, string[]> = {
  'stage-magician': ['mirror', 'ember', 'silk'],
  blacksmith: ['cleaver', 'rapier', 'greatblade'],
};

const peripherals: Record<string, string[]> = {
  'stage-magician': ['sr-transform', 'sr-mirror', 'sr-ember', 'sr-silk', 'sr-mirror-bolt', 'sr-ember-bolt', 'sr-silk-bolt', 'sr-mirror-badge', 'sr-ember-badge'],
  blacksmith: ['sr-anvil', 'sr-cleaver-icon', 'sr-rapier-icon', 'sr-greatblade-icon', 'sr-forge-sparks', 'sr-quench', 'sr-cleaver', 'sr-rapier', 'sr-greatblade'],
  'drone-operator': ['sr-drone-lock', 'sr-drone-teal', 'sr-drone-amber', 'sr-drone-bolt', 'sr-drone-bolt-amber', 'sr-drone-hit', 'sr-drone-hit-amber', 'sr-drone-launch', 'sr-drone-trails'],
  puppeteer: ['sr-puppet-mark', 'sr-puppet-red', 'sr-puppet-red-lunge', 'sr-puppet-red-collapse', 'sr-puppet-blue', 'sr-puppet-blue-lunge', 'sr-puppet-blue-collapse', 'sr-puppet-whip', 'sr-puppet-snap'],
  'observatory-keeper': ['sr-star-warning', 'falling-star', 'sr-star-bolt', 'stellar-core', 'event-horizon', 'gravity-well', 'gravity-implosion', 'sr-star-orbit', 'sr-star-fragments'],
};

const icons = ['passive-icon', 'active-icon', 'special-icon'];
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

export async function processSrArt(id: string, dir: string, out: string, has: (name: string) => boolean) {
  const props = peripherals[id];
  const motion: Record<string, MotionSheet> = {};
  const combat: Record<string, string> = {};
  const effects: Record<string, string> = {};
  if (!props) return { motion, combat, effects };

  for (const variant of ['base', ...variantNames[id] ?? []]) {
    const kind = `sr-${variant}`;
    if (!has(kind)) continue;
    const cell = 256;
    const names = MOTION_POSES.map((pose) => `${kind}-${pose}`);
    const poses = await sliceGrid(join(dir, `${kind}.png`), join(out, id), names, MOTION_COLUMNS, 2, id, cell, {
      footedCount: names.length, defringe: () => 'icon',
    });
    const frames = names.map((name, i) => {
      if (!poses[name]) throw new Error(`${id}: missing ${name}`);
      return { input: join(out, poses[name]), left: (i % MOTION_COLUMNS) * cell, top: Math.floor(i / MOTION_COLUMNS) * cell };
    });
    const src = `${id}/sr-motion-${variant}.webp`;
    await sharp({ create: { width: MOTION_COLUMNS * cell, height: 2 * cell, channels: 4, background: transparent } })
      .composite(frames).webp({ quality: 86, alphaQuality: 90, effort: 6 }).toFile(join(out, src));
    for (const frame of frames) rmSync(frame.input);
    motion[variant] = { src, cell };
  }

  if (has('sr-peripheral')) {
    const names = [...icons.map((name) => `sr-${name}`), ...props];
    const textures = await sliceGrid(join(dir, 'sr-peripheral.png'), join(out, id), names, 4, 3, id, 192, {
      defringe: (i) => i < 3 ? 'icon' : 'glow',
    });
    for (const [i, name] of names.entries()) {
      if (!textures[name]) throw new Error(`${id}: missing ${name}`);
      if (i < 3) combat[icons[i]] = textures[name];
      else effects[name] = textures[name];
    }
  }
  return { motion, combat, effects };
}
