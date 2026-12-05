// `npx tsx tools/art/trimKitHalo.ts [--write | --preview <dir>] [id | id:cell …]`: finds redo kit cells (props, not poses)
// that still carry a pale, half-transparent halo, and with --write clears it in the published atlas
// (public/art/<id>/redo-*.png). Pale effects (lightning, starlight, glows) match too, so name the cells to trim and
// check them with --preview first.
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { trimHalo } from './peel';
import { redoKitIsPose } from '../../src/render/redoKit';
import type { RedoSheet } from '../../src/render/motionPose';

const args = process.argv.slice(2);
const write = args.includes('--write');
const previewAt = args.indexOf('--preview');
const preview = previewAt >= 0 ? args.splice(previewAt, 2)[1] : undefined;
const only = args.filter(a => a !== '--write');
const ids = new Set(only.map(a => a.split(':')[0]));
const cells = new Set(only.filter(a => a.includes(':')));
const picked = (id: string, name: string) => !cells.size || cells.has(`${id}:${name}`) || (!only.some(a => a.startsWith(`${id}:`)) && ids.has(id));
const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as { characters: Record<string, { redo?: { kit?: RedoSheet[] } }> };
for (const [id, { redo }] of Object.entries(manifest.characters)) {
  if (only.length && !ids.has(id)) continue;
  for (const sheet of redo?.kit ?? []) {
    if (!sheet.rects) continue;
    const path = `public/art/${sheet.src}`;
    const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const report: string[] = [];
    let changed = false;
    sheet.names.forEach((name, i) => {
      const rect = sheet.rects![i];
      if (!name || !rect || redoKitIsPose(name) || !picked(id, name)) return;
      const [x, y, w, h] = rect;
      const cell = Buffer.alloc(w * h * 4);
      for (let r = 0; r < h; r++) data.copy(cell, r * w * 4, ((y + r) * info.width + x) * 4, ((y + r) * info.width + x + w) * 4);
      let visible = 0;
      for (let p = 3; p < cell.length; p += 4) if (cell[p] >= 8) visible++;
      const cleared = trimHalo({ data: cell, width: w, height: h });
      if (cleared < visible * .04) return;
      report.push(`${name} ${(cleared / visible * 100).toFixed(0)}%`);
      if (preview) void sharp(cell, { raw: { width: w, height: h, channels: 4 } }).flatten({ background: '#202020' }).png().toFile(`${preview}/${id}-${name}.png`);
      changed = true;
      for (let r = 0; r < h; r++) cell.copy(data, ((y + r) * info.width + x) * 4, r * w * 4, (r + 1) * w * 4);
    });
    if (!report.length) continue;
    console.log(`${id} ${sheet.src}: ${report.join(', ')}`);
    if (write && changed) await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
      .png({ compressionLevel: 9, adaptiveFiltering: true, palette: false }).toFile(`${path}.tmp`)
      .then(() => import('node:fs').then(fs => fs.renameSync(`${path}.tmp`, path)));
  }
}
