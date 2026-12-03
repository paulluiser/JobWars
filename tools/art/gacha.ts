import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Manifest } from './process';
import { sliceGrid } from './props';

type Placement = readonly [x: number, y: number, width: number, height: number];
const SIZE = 160;
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };
const center = [80, 85, 124, 128] as const;

// Sheet order is fixed independently of gameplay card ordering. The two optional
// attachments per row register with the base body at fighting and draft sizes.
const DEVICES: readonly {
  id: string;
  icon?: string;
  reuse?: string;
  base?: Placement;
  mod: Placement;
  pro: Placement;
}[] = [
  { id: 'pursuit-drone', reuse: 'sr-drone-teal', mod: [80, 43, 136, 46], pro: [106, 93, 88, 44] },
  { id: 'junction-box', icon: 'junction-box', reuse: 'junction-box', mod: [62, 66, 48, 45], pro: [112, 99, 76, 98] },
  { id: 'nail-turret', reuse: 'turret', mod: [39, 105, 59, 49], pro: [108, 77, 58, 68] },
  { id: 'orbit-badge', icon: 'union-badge', reuse: 'union-badge', mod: [80, 36, 105, 58], pro: [91, 87, 65, 55] },
  { id: 'shield-generator', icon: 'load-distributor', mod: [116, 49, 52, 82], pro: [34, 104, 53, 64] },
  { id: 'first-aid-station', icon: 'first-aid', mod: [80, 41, 82, 46], pro: [112, 54, 57, 54] },
  { id: 'thermos-buddy', icon: 'hot-coffee', base: [74, 91, 88, 122], mod: [89, 36, 67, 64], pro: [101, 101, 55, 53] },
  { id: 'caution-tape', base: [80, 100, 132, 84], mod: [82, 119, 128, 62], pro: [80, 76, 59, 66] },
  { id: 'wet-floor-sign', base: [80, 80, 99, 115], mod: [92, 123, 134, 55], pro: [78, 39, 52, 58] },
  { id: 'bumper-rail', icon: 'soft-bumper', reuse: 'soft-bumper', mod: [80, 134, 132, 42], pro: [81, 70, 134, 66] },
  { id: 'wall-clock', icon: 'minute-hand', base: [79, 68, 114, 102], mod: [80, 118, 71, 61], pro: [111, 67, 55, 62] },
  { id: 'megaphone', icon: 'pep-talk', base: [64, 87, 111, 114], mod: [115, 42, 74, 62], pro: [123, 105, 65, 92] },
];

const BASE_NAMES = [
  'thermos-buddy', 'wall-clock', 'megaphone',
  'shield-generator', 'wet-floor-sign', 'first-aid-station',
  'caution-tape', 'star-filled', 'star-empty',
];
const SIGNATURE_HEROES = [
  'train-conductor', 'locksmith', 'architect', 'lighthouse-keeper', 'florist', 'customs-inspector',
  'photographer', 'glassblower', 'choreographer', 'clockmaker', 'perfumer', 'cartographer',
  'sound-engineer', 'jeweler', 'pastry-sculptor', 'blacksmith', 'stage-magician', 'drone-operator',
  'puppeteer', 'observatory-keeper', 'paleontologist', 'meteorologist', 'royal-guard', 'astronaut',
  'boxer', 'animal-trainer', 'x-ray-technician', 'priest', 'pharmacist', 'author',
];

async function layer(path: string, [x, y, w, h]: Placement): Promise<OverlayOptions> {
  const { data, info } = await sharp(path).resize(w, h, { fit: 'inside' }).png().toBuffer({ resolveWithObject: true });
  return { input: data, left: Math.round(x - info.width / 2), top: Math.round(y - info.height / 2) };
}

function required(value: string | undefined, name: string): string {
  if (!value) throw new Error(`Missing Gacha card art: ${name}`);
  return value;
}

/** Build the variant art and register aliases without copying legacy or character artwork. */
export async function processGachaArt(rawCards: string, out: string, manifest: Manifest, sourceRoot = out) {
  if (!existsSync(join(rawCards, 'g2-base.png'))) return;
  const work = mkdtempSync(join(tmpdir(), 'battlesim-gacha-art-'));
  const icons = manifest.cards ??= {};
  const props = manifest.props ??= {};
  const install = (input: string, key: string) => {
    const path = `cards/${key}.webp`;
    copyFileSync(input, join(out, path));
    return path;
  };
  const slice = (key: string, names: readonly string[], cols: number) =>
    sliceGrid(join(rawCards, `g2-${key}.png`), work, names.map(name => `${key}-${name}`), cols, 3, '', 176, {
      strictCells: true, defringe: () => 'icon',
    });

  mkdirSync(join(out, 'cards'), { recursive: true });
  try {
    const ids = DEVICES.map(({ id }) => id);
    const base = await slice('base', BASE_NAMES, 3);
    const evo = await slice('evolutions', ids, 4);
    const mod = await slice('mods', ids, 4);
    const pro = await slice('mods-pro', ids, 4);
    for (const device of DEVICES) {
      const { id, reuse, icon } = device;
      const key = `g2-${id}`;
      const reused = reuse && required(
        icons[reuse] ?? props[reuse] ?? manifest.characters['drone-operator']?.srProps?.[reuse], reuse,
      );
      const lv1 = reused ?? install(join(work, required(base[`base-${id}`], id)), `${key}-1`);
      const baseInput = layer(join(reused ? sourceRoot : out, lv1), device.base ?? center);
      const addOn = layer(join(work, required(mod[`mods-${id}`], `mod ${id}`)), device.mod);
      const proAddOn = layer(join(work, required(pro[`mods-pro-${id}`], `pro mod ${id}`)), device.pro);
      const layers = await Promise.all([baseInput, addOn, proAddOn]);
      props[`${key}-1`] = lv1;
      icons[`${key}-1`] = icon ? required(icons[icon], icon) : lv1;
      for (const level of [2, 3]) {
        const path = `cards/${key}-${level}.webp`;
        const ordered = id === 'wet-floor-sign'
          ? [layers[1], layers[0], ...layers.slice(2, level)] : layers.slice(0, level);
        const image = await sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: TRANSPARENT } })
          .composite(ordered).png().toBuffer();
        await sharp(image).trim({ background: TRANSPARENT, threshold: 4 })
          .webp({ quality: 91, alphaQuality: 98 }).toFile(join(out, path));
        props[`${key}-${level}`] = icons[`${key}-${level}`] = path;
      }
      props[`${key}-4`] = icons[`${key}-4`] = install(join(work, required(evo[`evolutions-${id}`], `evolution ${id}`)), `${key}-4`);
    }
    for (const id of SIGNATURE_HEROES) {
      const hero = manifest.characters[id];
      icons[`g2-signature-${id}`] = required(hero?.combat?.['special-icon'] ?? hero?.icon ?? hero?.bust, `${id} signature art`);
    }
    for (const kind of ['empty', 'filled'] as const) {
      const name = `star-${kind}`;
      icons[`g2-${name}`] = install(join(work, required(base[`base-${name}`], name)), `g2-${name}`);
    }
    const ready = 'cards/g2-star-ready.webp';
    const sparkle = join(sourceRoot, required(icons['fx-epic'], 'fx-epic'));
    const star = join(out, icons['g2-star-filled']);
    await sharp({ create: { width: 96, height: 96, channels: 4, background: TRANSPARENT } })
      .composite(await Promise.all([layer(sparkle, [48, 48, 96, 96]), layer(star, [48, 48, 68, 68])]))
      .webp({ quality: 92, alphaQuality: 98 }).toFile(join(out, ready));
    icons['g2-star-ready'] = ready;
    props['g2-fx-upgrade'] = icons['g2-fx-upgrade'] = required(icons['fx-pick'], 'fx-pick');
    props['g2-fx-evolution'] = icons['g2-fx-evolution'] = required(icons['fx-epic'], 'fx-epic');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
