import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import sharp from 'sharp';
import type { SsrArt, SsrSheet } from '../../src/render/motionPose';
import type { ProcessReport } from './process';

type Origin = [number, number];
type Plan = {
  hero: string;
  facing: string;
  atlases: Record<string, {
    image: string;
    width: number;
    height: number;
    sprites: Record<string, {
      layer: string;
      rect: { x: number; y: number; width: number; height: number };
      origin: Origin;
    }>;
  }>;
  identity: { bust: string; avatar: string; icons: Record<string, string> };
  effects: Record<string, { image: string; origin: Origin }>;
};

const cues: Record<string, { basic: string; charge: string; impact: string; active: string; special: string }> = {
  'deep-sea-diver': { basic: 'gauntlet-trail', charge: 'ballast-charge', impact: 'gauntlet-impact', active: 'dive-wake', special: 'breach-column' },
  beekeeper: { basic: 'smoker-puff', charge: 'smoker-charge', impact: 'smoker-impact', active: 'hive-open', special: 'queen' },
  butcher: { basic: 'cleaver', charge: 'cleaver', impact: 'steel-impact', active: 'cleaver', special: 'chopping-block' },
  zookeeper: { basic: 'crook-sweep', charge: 'crook-charge', impact: 'crook-impact', active: 'gate-open', special: 'stampede-dust' },
  mentalist: { basic: 'psychic-pulse', charge: 'psychic-charge', impact: 'psychic-impact', active: 'pulse', special: 'override-overlay' },
};

export async function processSsrArt(id: string, dir: string, out: string, report: ProcessReport, effectsOnly = false) {
  const plan: Plan = JSON.parse(readFileSync(join(dir, 'sprite-plan.json'), 'utf8'));
  if (plan.hero !== id || plan.facing !== 'screen-right') throw new Error(`${id}: mismatched sprite plan identity or facing`);

  async function encode(image: string, name = basename(image, '.png')) {
    const source = join(dir, image);
    const output = join(out, id, `${name}.webp`);
    const result = await sharp(source).ensureAlpha().webp({ quality: 88, alphaQuality: 95, smartSubsample: true }).toFile(output);
    report.files.push({ src: source, out: output, bgRemoved: 0, size: [result.width, result.height], warnings: [] });
    return { src: `${id}/${name}.webp`, width: result.width, height: result.height };
  }

  const sheets: Record<string, SsrSheet> = Object.fromEntries(await Promise.all(Object.entries(plan.atlases).filter(([name]) => !effectsOnly || name !== 'combat').map(async ([name, atlas]) => {
    const { src, width, height } = await encode(atlas.image);
    if (width !== atlas.width || height !== atlas.height) throw new Error(`${id}: wrong ${name} sheet size`);
    const frames: SsrSheet['frames'] = {};
    for (const [key, { rect, origin }] of Object.entries(atlas.sprites)) {
      const { x, y, width: w, height: h } = rect;
      if (x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > width || y + h > height ||
          origin[0] < 0 || origin[0] > w || origin[1] < 0 || origin[1] > h) {
        throw new Error(`${id}: ${name}/${key} has an out-of-bounds frame or origin`);
      }
      frames[key] = { rect: [x, y, w, h], origin };
    }
    return [name, { src, frames }];
  })));
  const { combat, ...layers } = sheets;
  const poses = Object.entries(plan.atlases['skill-layers'].sprites).filter(([, frame]) => frame.layer === 'body').map(([name]) => name);
  const effects: SsrArt['effects'] = Object.fromEntries(await Promise.all(Object.entries(plan.effects).map(async ([name, { image, origin }]) => {
    const { src } = await encode(image);
    return [name, { src, origin }];
  })));
  const aliases = cues[id] ?? {};
  const ssr: SsrArt = { combat, layers, poses, effects, aliases };
  const [bust, icon, icons] = await Promise.all([
    encode(plan.identity.bust),
    encode(plan.identity.avatar),
    Promise.all(Object.entries(plan.identity.icons).map(async ([kind, image]) => [`${kind}-icon`, (await encode(image)).src])),
  ]);
  return { ssr, bust: bust.src, icon: icon.src, combat: Object.fromEntries(icons) as Record<string, string> };
}
