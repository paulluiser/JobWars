// Even out how big each hero's head looks on the VS screen.
//
// Busts are drawn at whatever scale the generator picked, so shown at the same box height one hero's head is
// twice another's. This measures each bust's head width (just under the crown) as a fraction of the image height
// and stores the `bustScale` that brings it to TARGET.
// Same idea as tools/art/heroSize.ts for the arena sprites.
//
//   npx tsx tools/art/bustSize.ts            re-measure and write `bustScale` into public/art/manifest.json
//   npx tsx tools/art/bustSize.ts --check    only report
// art/bust-scales.json sets a hero's scale by hand where the measurement misreads it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

/** head width / bust image height every bust is scaled to (the roster median on 2026-12-05) */
export const TARGET = 0.54;
/** the correction is clamped so a mis-measured bust can't blow up or vanish */
export const LIMITS = [0.85, 1.2] as const;
/** hand-set scales for busts the measurement misreads (big hair, tools beside the head), checked by eye */
export const loadBustOverrides = (root = 'art'): Record<string, number> =>
  existsSync(join(root, 'bust-scales.json')) ? JSON.parse(readFileSync(join(root, 'bust-scales.json'), 'utf8')) : {};

/** Head width of a bust as a fraction of its image height. */
export async function headFraction(file: string) {
  const meta = await sharp(file).metadata();
  const S = 256 / meta.height!;
  const w = Math.max(1, Math.round(meta.width! * S)), h = 256;
  const { data } = await sharp(file).resize(w, h).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  const widths = Array.from({ length: h }, (_, y) => {
    let n = 0;
    for (let x = 0; x < w; x++) if (data[y * w + x] > 128) n++;
    return n;
  });
  const max = Math.max(...widths);
  // The head is the top of the figure: its width a little below the crown (median of a band of rows, which
  // shrugs off a raised tool or a feather) tracks how big the head is drawn.
  let top = widths.findIndex(n => n > w * 0.06);
  if (top < 0) top = 0;
  const band = widths.slice(top + Math.round(h * 0.08), top + Math.round(h * 0.22)).sort((x, y) => x - y);
  return (band[band.length >> 1] ?? max) / h;
}

export const bustScaleFor = (fraction: number) => +Math.min(LIMITS[1], Math.max(LIMITS[0], TARGET / fraction)).toFixed(3);

export async function applyBustScales(manifest: { characters: Record<string, { bust?: string; bustScale?: number }> }, artDir: string) {
  const fractions: Record<string, number> = {};
  const overrides = loadBustOverrides();
  for (const [id, c] of Object.entries(manifest.characters)) {
    if (!c.bust) continue;
    fractions[id] = await headFraction(join(artDir, c.bust));
    c.bustScale = overrides[id] ?? bustScaleFor(fractions[id]);
  }
  return fractions;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = 'public/art';
  const path = join(dir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  const fractions = await applyBustScales(manifest, dir);
  for (const [id, f] of Object.entries(fractions).sort((a, b) => a[1] - b[1]))
    console.log(`${id.padEnd(20)} head width ${(f * 100).toFixed(0).padStart(3)}%  ×${manifest.characters[id].bustScale}`);
  if (!process.argv.includes('--check')) writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n');
}
