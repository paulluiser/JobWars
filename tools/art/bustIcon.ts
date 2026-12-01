import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

/**
 * Hero icons are cropped from the hero's own bust, so the icon is always the same drawing as the
 * portrait. The crop is found automatically from the bust's alpha (the head is the top of the
 * figure); art/icon-crops.json can nudge any hero: { "<id>": { "x": 0.1, "y": -0.05, "zoom": 1.1 } }
 * where x/y move the crop by a fraction of its size and zoom > 1 tightens it.
 */
export interface IconCrop { x?: number; y?: number; zoom?: number }

export function loadIconCrops(root = 'art'): Record<string, IconCrop> {
  const file = join(root, 'icon-crops.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

/** square crop box of the head, in bust pixels */
export async function headBox(bustPath: string, nudge: IconCrop = {}) {
  const meta = await sharp(bustPath).metadata();
  const W = meta.width!, H = meta.height!;
  const S = 256 / Math.max(W, H); // analyse a small copy
  const w = Math.max(1, Math.round(W * S)), h = Math.max(1, Math.round(H * S));
  const { data } = await sharp(bustPath).resize(w, h).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  const solid = (x: number, y: number) => data[y * w + x] > 128;
  // figure width: widest opaque row span, used to size the head
  const rows = Array.from({ length: h }, (_, y) => {
    let a = -1, b = -1, n = 0;
    for (let x = 0; x < w; x++) if (solid(x, y)) { if (a < 0) a = x; b = x; n++; }
    return { a, b, n };
  });
  // top of the head: first row with a real mass (skips stray sparks and hair wisps)
  let top = rows.findIndex((r) => r.n > w * 0.06);
  if (top < 0) top = 0;
  // crop side: most of the bust's width, so the whole head (hat, hair, ears) fits with a little
  // shoulder underneath; zoom > 1 tightens it
  const side = Math.min(w, h) * 0.9 / (nudge.zoom ?? 1);
  // centre x: centroid of the opaque pixels in the head band
  let sx = 0, sn = 0;
  for (let y = top; y < Math.min(h, top + side * 0.6); y++) for (let x = 0; x < w; x++) if (solid(x, y)) { sx += x; sn++; }
  const cx = sn ? sx / sn : w / 2;
  let left = cx - side / 2;
  // a small margin above the head; the crop may start above the image (padded with transparency)
  const y = top - side * 0.05 + (nudge.y ?? 0) * side;
  if (side <= w) left = Math.max(0, Math.min(w - side, left));
  left += (nudge.x ?? 0) * side; // a nudge may reach past the bust's edge (padded with transparency)
  const k = 1 / S;
  return { left: Math.round(left * k), top: Math.round(y * k), size: Math.round(side * k), W, H };
}

export async function bustIcon(bustPath: string, outPath: string, nudge: IconCrop = {}, size = 256) {
  const { left, top, size: side, W, H } = await headBox(bustPath, nudge);
  // pad the bust with transparency wherever the crop reaches past its edges
  const pad = { left: Math.max(0, -left), top: Math.max(0, -top), right: Math.max(0, left + side - W), bottom: Math.max(0, top + side - H) };
  const padded = await sharp(bustPath).ensureAlpha().extend({ ...pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp(padded).extract({ left: left + pad.left, top: top + pad.top, width: side, height: side })
    .resize(size, size).webp({ quality: 90, alphaQuality: 100 }).toFile(outPath);
  return { left, top, side };
}
