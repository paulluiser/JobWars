import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import sharp from 'sharp';
import { REDO_COLUMNS, type RedoSheet } from '../src/render/motionPose';
import { redoKitIsPose } from '../src/render/redoKit';

// Every frame the animations can reference must actually draw something: a named cell that is blank (or only a
// halo smear) makes the hero vanish for that frame. Footed poses need a real silhouette (MIN_POSE_COVERAGE in
// tools/art/sr2.ts); effect cells need at least a visible mark.
const POSE_FLOOR = .03;
const EFFECT_FLOOR = .001;

const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as {
  characters: Record<string, { redo?: { body: RedoSheet; fx: RedoSheet; kit?: RedoSheet[]; forms?: Record<string, RedoSheet> } }>;
};

it('every named redo frame is non-empty', async () => {
  const problems: string[] = [];
  for (const [id, { redo }] of Object.entries(manifest.characters)) {
    if (!redo) continue;
    const sheets: [RedoSheet, (name: string, i: number) => boolean][] = [
      [redo.body, name => name !== 'tool'],
      [redo.fx, () => false],
      ...(redo.kit ?? []).map(sheet => [sheet, (name: string) => redoKitIsPose(name)] as [RedoSheet, (name: string) => boolean]),
      ...Object.values(redo.forms ?? {}).map(sheet => [sheet, (_: string, i: number) => i < sheet.names.length - 1 && !sheet.names[i].endsWith('-fx') && sheet.names[i] !== 'tool'] as [RedoSheet, (name: string, i: number) => boolean]),
    ];
    for (const [sheet, footed] of sheets) {
      const { data, info } = await sharp(`public/art/${sheet.src}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      sheet.names.forEach((name, i) => {
        if (!name) return;
        const [x, y, w, h] = sheet.rects?.[i] ?? [i % REDO_COLUMNS * sheet.cell, Math.floor(i / REDO_COLUMNS) * sheet.cell, sheet.cell, sheet.cell];
        if (x + w > info.width || y + h > info.height) return void problems.push(`${id} ${sheet.src} ${name}: outside the atlas`);
        let n = 0;
        for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (data[(yy * info.width + xx) * 4 + 3] > 40) n++;
        const floor = footed(name, i) ? POSE_FLOOR * sheet.cell * sheet.cell : EFFECT_FLOOR * w * h;
        if (n < floor) problems.push(`${id} ${sheet.src} ${name}: ${(n / (w * h) * 100).toFixed(2)}% drawn`);
      });
    }
  }
  expect(problems).toEqual([]);
}, 120_000);
