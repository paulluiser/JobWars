import { redoKitIsPose } from '../../src/render/redoKit';
// `npm run art:redo-adapt [-- id …]`: turns the hero redo sheets (art/redo/<id>/, art/REDO_PROMPTS.md) into the SR2
// main sheet the art pipeline already reads (art/raw/<id>/sr2-main.png + bust.png), so a redone hero shows its new
// look with `npm run art`. Replaced raw files are kept beside them as *.pre-redo.png.
// It also writes redo-body.png (all 20 body frames, the 8 skill/scene poses and the tool) and redo-fx.png (the 24
// effect frames), which the art build turns into the hero's full frame set (tools/art/sr2.ts processRedo).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { bbox, borderTransparency, load, removeBackground } from './process';
import { peelPaper, trimHalo, trimPaleRim } from './peel';
import { redoBorderAlpha, removeRedoMatte, stackedRedoPoses, usableRedoCell, redoLayouts } from './redoCells';
import { REDO_BODY } from '../../src/render/motionPose';

const REDO = 'art/redo';
const only = process.argv.slice(2);
const outFlag = only.indexOf('--out');
const [, rawDir] = outFlag < 0 ? [] : only.splice(outFlag, 2);
const RAW = rawDir ?? 'art/raw';
// The slicer scales every cell by the cell's size (tools/art/props.ts sliceGrid). The redo draws figures at 205 px
// (80% of a cell), while the game's size target was set on older art that filled its cells, so figure frames are
// enlarged by FIGURE_SCALE to land near TARGET (tools/art/heroSize.ts). Each drawing is trimmed to its content and
// the gutter keeps halos from joining neighbouring cells.
const CELL = { w: 320, h: 320 };
const GUTTER = 10;
const FIGURE_SCALE = 1.4;
const SHEETS = {
  B: { file: '01-body.png', cols: 5, rows: 4 },
  S: { file: '02-skills.png', cols: 5, rows: 3 },
  E: { file: '03-effects.png', cols: 6, rows: 4 },
} as const;

// SR2 main sheet order (tools/art/sr2.ts): 8 poses, ko, bust, icon, 3 skill icons, 5 combat effects, passive prop.
// [sheet, 1-based cell in that sheet's prompt list]
const LAYOUT: [keyof typeof SHEETS, number][] = [
  ['B', 1], ['B', 3], ['B', 5], ['B', 13], ['B', 14], ['B', 17], ['S', 2], ['S', 4], // idle step-a step-b windup strike charge active special
  ['S', 11], ['S', 10], ['S', 10], // ko portrait, bust (replaced by 04-bust), icon
  ['S', 12], ['S', 13], ['S', 14], // passive, active, special medallions
  ['E', 2], ['E', 8], ['E', 5], ['E', 15], ['E', 22], // attack trail, charged peak, impact, active peak, special peak
  ['S', 15], // passive prop
];
// Full frame sets, in the order of the prompt lists (6 columns): body 1–20, skills 1–9 (the tool last); effects 1–24.
const BODY: [keyof typeof SHEETS, number][] = [
  ...Array.from({ length: 20 }, (_, i) => ['B', i + 1] as [keyof typeof SHEETS, number]),
  ...Array.from({ length: 9 }, (_, i) => ['S', i + 1] as [keyof typeof SHEETS, number]),
];
const FX: [keyof typeof SHEETS, number][] = Array.from({ length: 24 }, (_, i) => ['E', i + 1]);
// These two generated KO cells depict an isolated tool instead of the fighter.
const WRONG_POSES = new Set(['inventor/S/8', 'tattoo-artist/S/8']);
/**
 * A sheet whose objects all sit in the first grid row, in their columns, but taller than a row (Reina's kit: the
 * train's smoke runs below the row line and joins it to the carriages, so they don't separate as objects): cut each
 * column over the whole drawn band.
 */
function singleRow(img: { data: Buffer; width: number; height: number }, count: number, cols: number): Box[] | null {
  if (count > cols) return null;
  const band = bbox(img as Parameters<typeof bbox>[0], 100);
  if (!band || band.y > img.height * .05 || band.h > img.height * .45) return null;
  const cw = img.width / cols;
  return Array.from({ length: count }, (_, i) => ({ left: Math.round(i * cw), top: band.y, width: Math.round((i + 1) * cw) - Math.round(i * cw), height: band.h }));
}
// These kit sheets drew the hero into every object cell; the objects are hazards, so they wait for the redo.
const FIGURE_KITS = new Set(['cartographer/05-kit.png', 'customs-inspector/05-kit.png']);
/** True when some pixel row is almost entirely opaque: a backdrop strip, not a drawing. */
function opaqueStrip({ data, width, height }: { data: Buffer; width: number; height: number }) {
  for (let y = 0; y < height; y += 4) {
    let n = 0;
    for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 100) n++;
    if (n > width * .97) return true;
  }
  return false;
}
const STASH = ['sr2-main', 'sr2-motion', 'sr2-identity', 'bust'];

function backup(dir: string, name: string) {
  const from = join(dir, `${name}.png`), to = join(dir, `${name}.pre-redo.png`);
  if (existsSync(from) && !existsSync(to)) renameSync(from, to);
}

type Box = { left: number; top: number; width: number; height: number };

/**
 * Find the drawn objects of a sheet in reading order. Some sheets come back with the right items in the right order
 * but not on the prompt's grid (e.g. rows of 5, 4 and 6), so cells are read by object, not by grid line. Returns
 * null when the object count doesn't match the cell count; the caller then cuts the plain grid.
 */
function objects(img: { data: Buffer; width: number; height: number }, expected: number): Box[] | null {
  const k = 4, w = Math.ceil(img.width / k), h = Math.ceil(img.height / k);
  const solid = new Uint8Array(w * h);
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++)
    if (img.data[(y * img.width + x) * 4 + 3] > 100) solid[Math.floor(y / k) * w + Math.floor(x / k)] = 1;
  // join an object's loose parts (sparkles, stars, trails) that sit within ~12 px of it
  const grown = new Uint8Array(w * h), r = 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid[y * w + x])
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const yy = y + dy, xx = x + dx;
      if (yy >= 0 && yy < h && xx >= 0 && xx < w) grown[yy * w + xx] = 1;
    }
  const label = new Int32Array(w * h).fill(-1);
  const blobs: { x0: number; y0: number; x1: number; y1: number; n: number; cx: number; cy: number }[] = [];
  for (let p = 0; p < w * h; p++) {
    if (!grown[p] || label[p] >= 0) continue;
    const b = { x0: w, y0: h, x1: 0, y1: 0, n: 0, cx: 0, cy: 0 };
    const stack = [p];
    label[p] = blobs.length;
    while (stack.length) {
      const q = stack.pop()!, x = q % w, y = (q - x) / w;
      if (solid[q]) { b.n++; b.cx += x; b.cy += y; }
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
      for (const nb of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w])
        if (nb >= 0 && nb < w * h && grown[nb] && label[nb] < 0) { label[nb] = blobs.length; stack.push(nb); }
    }
    blobs.push(b);
  }
  // keep the `expected` largest objects, but only when the leftovers are clearly loose fragments
  const bySize = [...blobs].sort((a, b) => b.n - a.n);
  if (bySize.length < expected || (bySize[expected]?.n ?? 0) > bySize[expected - 1].n * 0.35) return null;
  const kept = bySize.slice(0, expected).map(b => ({ ...b, cx: b.cx / b.n, cy: b.cy / b.n }));
  // reading order: rows by centre height, then left to right
  kept.sort((a, b) => a.cy - b.cy);
  const avgH = kept.reduce((s, b) => s + b.y1 - b.y0, 0) / kept.length;
  const rows: typeof kept[] = [];
  for (const b of kept) {
    const row = rows[rows.length - 1];
    if (row && b.cy - row[0].cy < avgH * 0.5) row.push(b); else rows.push([b]);
  }
  return rows.flatMap(row => row.sort((a, b) => a.cx - b.cx)).map(b => {
    const left = Math.max(0, (b.x0 + r) * k - 2), top = Math.max(0, (b.y0 + r) * k - 2);
    const right = Math.min(img.width, (b.x1 - r + 1) * k + 2), bottom = Math.min(img.height, (b.y1 - r + 1) * k + 2);
    return { left, top, width: right - left, height: bottom - top };
  });
}

async function adapt(id: string) {
  const src = join(REDO, id);
  const files = [...Object.values(SHEETS).map(s => s.file), '04-bust.png'];
  if (!files.every(f => existsSync(join(src, f)))) return false;
  const layouts = redoLayouts(readFileSync(join(src, 'PROMPTS.md'), 'utf8'));
  const specs = { ...SHEETS, ...layouts };
  const sheets = new Map(await Promise.all(Object.entries(specs).map(async ([key, s]) => {
    const img = await load(join(src, s.file));
    if (borderTransparency(img) < 0.6) {
      const matte = redoBorderAlpha(img);
      removeBackground(img);
      if (key === 'B' || key === 'S' || key.startsWith('m-')) removeRedoMatte(img, matte);
    }
    // some kit sheets came back with their row of objects on an opaque pale strip (the rest transparent): clear it
    if (key.startsWith('05-kit') && opaqueStrip(img)) trimHalo(img, { maxAlpha: 256, minLum: 196, maxChroma: 26 });
    const png = sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } });
    const count = layouts[key]?.names.length ?? s.cols * s.rows;
    const found = objects(img, count) ?? singleRow(img, count, s.cols);
    return [key, { ...s, png, found, cw: img.width / s.cols, ch: img.height / s.rows }] as const;
  })));
  const rejected = new Set<string>();
  const dir = join(RAW, id);
  const sheet = async (layout: [string, number][], cols: number, file: string, isFigure: (key: string, n: number) => boolean) => {
    const rows = Math.ceil(layout.length / cols);
    const cells = await Promise.all(layout.map(async ([key, n], i) => {
      const s = sheets.get(key)!;
      const col = (n - 1) % s.cols, row = Math.floor((n - 1) / s.cols);
      const left = Math.round(col * s.cw), top = Math.round(row * s.ch);
      const box = s.found?.[n - 1] ?? {
        left, top, width: Math.round((col + 1) * s.cw) - left, height: Math.round((row + 1) * s.ch) - top,
      };
      const data = await s.png.clone().extract(box).raw().toBuffer();
      const cut = { data, width: box.width, height: box.height };
      const figure = isFigure(key, n);
      if (figure && borderTransparency(cut) < .8) removeRedoMatte(cut, redoBorderAlpha(cut));
      if (figure) { peelPaper(cut); trimPaleRim(cut); }
      const locomotion = n <= 6 && (key === 'B' || key.startsWith('m-') && key.endsWith('-1.png'));
      const issue = WRONG_POSES.has(`${id}/${key}/${n}`) ? 'tool in place of KO pose'
        : FIGURE_KITS.has(`${id}/${key}`) ? 'hero drawn into a prop cell'
        : !usableRedoCell(cut) ? 'empty, clipped or opaque cut'
        : locomotion && (bbox(cut, 100)?.h ?? 0) < s.ch / 3 ? 'fragment in place of full-body pose'
        : figure && stackedRedoPoses(cut) ? 'multiple stacked poses' : undefined;
      if (issue) {
        rejected.add(`${s.file} cell ${n} — ${issue}`);
        return null;
      }
      const bounds = bbox(cut, 18)!;
      let { w: width, h: height } = bounds;
      let input = await sharp(data, { raw: { width: box.width, height: box.height, channels: 4 } })
        .extract({ left: bounds.x, top: bounds.y, width, height }).png().toBuffer();
      const room = { w: CELL.w - 2 * GUTTER, h: CELL.h - 2 * GUTTER };
      if (figure) {
        // Keep the whole silhouette inside the cell even when a tool sticks out.
        const scale = Math.min(FIGURE_SCALE, room.w / width, room.h / height);
        width = Math.round(width * scale); height = Math.round(height * scale);
        input = await sharp(input).resize(width, height, { fit: 'fill' }).png().toBuffer();
      } else if (width > room.w || height > room.h) {
        const scale = Math.min(room.w / width, room.h / height);
        width = Math.floor(width * scale); height = Math.floor(height * scale);
        input = await sharp(input).resize(width, height, { fit: 'fill' }).png().toBuffer();
      }
      // body frames keep their feet on the cell's baseline; effects and the tool sit centred
      const centred = !figure;
      const x = i % cols * CELL.w + Math.round((CELL.w - width) / 2);
      const y = Math.floor(i / cols) * CELL.h + (centred ? Math.round((CELL.h - height) / 2) : CELL.h - GUTTER - height);
      return { input, left: x, top: y };
    }));
    await sharp({ create: { width: CELL.w * cols, height: CELL.h * rows, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(cells.filter(cell => cell !== null)).png({ compressionLevel: 9, adaptiveFiltering: true, palette: false }).toFile(join(dir, file));
  };
  mkdirSync(dir, { recursive: true });
  if (!existsSync(join(dir, 'redo-layout.json'))) for (const name of STASH) backup(dir, name);
  const baseFigure = (key: string, n: number) => key === 'B' || (key === 'S' && n < 9);
  await sheet(LAYOUT, 5, 'sr2-main.png', baseFigure);
  await sheet(BODY, 6, 'redo-body.png', baseFigure);
  await sheet(FX, 6, 'redo-fx.png', () => false);
  const kit = [];
  const forms = [];
  for (const [key, spec] of Object.entries(layouts)) {
    const cells: [string, number][] = spec.names.map((_, i) => [key, i + 1]);
    if (key.startsWith('05-kit')) {
      const file = `redo-${key}`;
      await sheet(cells, 6, file, (_, n) => redoKitIsPose(spec.names[n - 1]));
      kit.push({ file, names: spec.names });
    } else if (key.endsWith('-1.png')) {
      const form = key.slice(2, -6), second = `m-${form}-2.png`;
      const file = `redo-form-${form}.png`;
      const more: [string, number][] = layouts[second].names.map((_, i) => [second, i + 1]);
      // The last cell is the transition effect, everything before it is footed.
      const names = [...REDO_BODY.slice(0, 28), ...layouts[second].names.slice(8)];
      await sheet([...cells, ...more], 6, file, (k, n) => k === key || n < more.length);
      forms.push({ form, file, names });
    }
  }
  writeFileSync(join(dir, 'redo-layout.json'), JSON.stringify({ kit, forms }));
  copyFileSync(join(src, '04-bust.png'), join(dir, 'bust.png'));
  for (const problem of rejected) console.log(`${id}: rejected ${problem}`);
  return true;
}

const ids = readdirSync(REDO, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => d.name)
  .filter(id => !only.length || only.includes(id));
const done: string[] = [];
for (const id of ids) if (await adapt(id)) done.push(id);
console.log(`adapted ${done.length}: ${done.join(', ')}`);
