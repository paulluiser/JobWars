/**
 * Re-crop every hero icon from its bust and point the manifest at it.
 *   npx tsx tools/art/bustIcons.ts            write public/art/<id>/icon.webp + manifest
 *   npx tsx tools/art/bustIcons.ts --sheet f  also write a contact sheet PNG for review
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { bustIcon, loadIconCrops } from './bustIcon';

const OUT = 'public/art';
const manifestPath = join(OUT, 'manifest.json');
const m = JSON.parse(readFileSync(manifestPath, 'utf8'));
const crops = loadIconCrops();
const ids = Object.keys(m.characters).filter((id) => m.characters[id].bust).sort();
for (const id of ids) {
  await bustIcon(join(OUT, m.characters[id].bust), join(OUT, id, 'icon.webp'), crops[id]);
  m.characters[id].icon = `${id}/icon.webp`;
}
m.stamp = Date.now();
writeFileSync(manifestPath, JSON.stringify(m, null, 2) + '\n');
console.log(`icons cropped from busts: ${ids.length}`);

const sheetAt = process.argv.indexOf('--sheet');
if (sheetAt > 0) {
  const T = 160, cols = 10, rowsN = Math.ceil(ids.length / cols);
  const tiles = await Promise.all(ids.map(async (id, i) => ({
    input: await sharp(join(OUT, id, 'icon.webp')).resize(T, T).flatten({ background: '#6b5a48' })
      .composite([{ input: Buffer.from(`<svg width="${T}" height="18"><rect width="${T}" height="18" fill="#000a"/><text x="4" y="13" font-size="12" fill="#fff" font-family="sans-serif">${id}</text></svg>`), top: T - 18, left: 0 }])
      .png().toBuffer(),
    left: (i % cols) * T, top: Math.floor(i / cols) * T,
  })));
  await sharp({ create: { width: cols * T, height: rowsN * T, channels: 4, background: '#222' } }).composite(tiles).png().toFile(process.argv[sheetAt + 1]);
}
