// Even out how tall each hero stands in the arena.
//
// The art build scales every pose cell by the cell the image generator drew it in, so a hero's on-screen
// height is whatever the generator happened to draw: 112 px for one hero, 149 px for the next. This
// measures each hero's body height (feet to the top of the head or hat, ignoring a tool raised above it)
// in the standing frames, at in-game scale, and gives each hero the `size` multiplier that brings it to
// TARGET. Builds stay different (heavy heroes are wider, never taller: art/STYLE_GUIDE.md 1.1).
//
//   npm run art:sizes            re-measure and write `size` into public/art/manifest.json
//   npm run art:sizes -- --check  only report; exits 1 if a hero is outside the allowed range
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { REDO_COLUMNS, type RedoSheet } from '../../src/render/motionPose';

/** in-game body height (px, before VIS) every hero is sized to: the median of the roster on 2026-12-02 */
export const TARGET = 137;
/** a hero needing more than this correction is flagged: its art should be regenerated at the right scale */
export const LIMITS = [0.8, 1.25] as const;

type Rect = [number, number, number, number];
interface CharEntry { redo?: { body: RedoSheet }; motion?: { src: string; cell: number }; srMotion?: Record<string, { src: string; cell: number }>; ssr?: { combat?: { src: string; frames: Record<string, { rect: Rect; origin: [number, number] }> } }; size?: number }

/** Body height of one frame in source pixels: from the lowest painted row up to the first solid band of the head. */
async function bodyHeight(file: string, [x, y, w, h]: Rect) {
  const { data } = await sharp(file).extract({ left: x, top: y, width: w, height: h }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const widths: number[] = [];
  for (let j = 0; j < h; j++) {
    let n = 0;
    for (let i = 0; i < w; i++) if (data[(j * w + i) * 4 + 3] > 100) n++;
    widths.push(n);
  }
  let bot = h - 1;
  while (bot > 0 && !widths[bot]) bot--;
  const max = Math.max(...widths);
  // a raised tool is a thin column above the head; the head is the first band of 6 rows that are all body-wide
  for (let j = 0; j < bot; j++) if (widths.slice(j, j + 6).every(n => n >= max * .22)) return bot - j + 1;
  return 0;
}

/** Each hero's body height in in-game pixels (averaged over the standing frames). */
export async function measureHeights(manifest: { characters: Record<string, CharEntry> }, artDir: string) {
  const out: Record<string, number> = {};
  for (const [id, c] of Object.entries(manifest.characters)) {
    const redo = c.redo?.body;
    if (redo) {
      const cells = ['idle-1', 'idle-2', 'run-1', 'run-3'].map(name => redo.names.indexOf(name)).filter(i => i >= 0);
      const hs = (await Promise.all(cells.map(i => bodyHeight(join(artDir, redo.src), [
        i % REDO_COLUMNS * redo.cell, Math.floor(i / REDO_COLUMNS) * redo.cell, redo.cell, redo.cell,
      ])))).filter(h => h > 0);
      if (hs.length) {
        out[id] = hs.reduce((total, h) => total + h, 0) / hs.length * 162 / redo.cell;
        continue;
      }
    }
    if (c.ssr?.combat) {
      const f = c.ssr.combat.frames.idle;
      out[id] = await bodyHeight(join(artDir, c.ssr.combat.src), f.rect) * 154 / f.origin[1];
      continue;
    }
    const sheet = c.srMotion?.base ?? c.motion; // the game draws the SR2 sheet when there is one (src/render/art.ts)
    if (!sheet) continue;
    const { cell } = sheet;
    // idle, step-a, step-b: the first three cells of the 4-column motion atlas
    const hs = await Promise.all([0, 1, 2].map(i => bodyHeight(join(artDir, sheet.src), [i * cell, 0, cell, cell])));
    out[id] = hs.reduce((a, b) => a + b, 0) / hs.length * 162 / cell;
  }
  return out;
}

export const sizeFor = (height: number) => +(TARGET / height).toFixed(3);

/** Measure every hero and store its `size` in the manifest object. Returns heroes outside LIMITS. */
export async function applyHeroSizes(manifest: { characters: Record<string, CharEntry> }, artDir: string) {
  const heights = await measureHeights(manifest, artDir);
  const outliers: string[] = [];
  for (const [id, h] of Object.entries(heights)) {
    const size = sizeFor(h);
    manifest.characters[id].size = size;
    if (size < LIMITS[0] || size > LIMITS[1]) outliers.push(`${id}: drawn ${h.toFixed(0)} px tall, needs ×${size} (regenerate at the right scale)`);
  }
  return { heights, outliers };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = 'public/art';
  const path = join(dir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  const check = process.argv.includes('--check');
  const { heights, outliers } = await applyHeroSizes(manifest, dir);
  for (const [id, h] of Object.entries(heights).sort((a, b) => a[1] - b[1]))
    console.log(`${id.padEnd(20)} ${h.toFixed(0).padStart(4)} px  ×${manifest.characters[id].size}`);
  for (const o of outliers) console.log(`⚠ ${o}`);
  if (!check) writeFileSync(path, JSON.stringify(manifest, null, 2));
  if (check && outliers.length) process.exit(1);
}
