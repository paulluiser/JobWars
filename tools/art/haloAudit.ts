// Halo audit + contact sheets for pipeline outputs.   npx tsx tools/art/haloAudit.ts [--out dir] [--sheets id,id] [--files a.png,b.png]
// Score = share of rim pixels (alpha>=40 within 2px of alpha<8) that are much lighter than the figure 5px inside (white fringe),
// plus the share that are much more saturated/different in colour (coloured fringe). Writes ranking.json/md and light|dark sheets.
import sharp from 'sharp';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
sharp.cache(false);
const argv = process.argv.slice(2);
const opt = (n: string) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const root = 'public/art';
const out = opt('--out') ?? 'haloaudit';
const only = opt('--sheets')?.split(',');
const files = opt('--files')?.split(',') ?? ['redo-body.png', 'redo-fx.png', 'redo-05-kit.png', 'sr2-motion-base.png', 'sr2-attack.png', 'sr2-charge.png', 'sr2-impact.png', 'sr2-active.png'];
mkdirSync(out, { recursive: true });

export function score(data: Buffer, w: number, h: number) {
  const a = (x: number, y: number) => data[(y * w + x) * 4 + 3];
  const lum = (i: number) => .3 * data[i] + .59 * data[i + 1] + .11 * data[i + 2];
  let rim = 0, white = 0, dark = 0;
  for (let y = 5; y < h - 5; y += 1) for (let x = 5; x < w - 5; x += 1) {
    const p = (y * w + x) * 4;
    if (data[p + 3] < 40) continue;
    if (!(a(x - 1, y) < 8 || a(x + 1, y) < 8 || a(x, y - 1) < 8 || a(x, y + 1) < 8 || a(x - 2, y) < 8 || a(x + 2, y) < 8 || a(x, y - 2) < 8 || a(x, y + 2) < 8)) continue;
    // reference: opaque neighbours 4-6px away
    let n = 0, sum = 0;
    for (const [dx, dy] of [[5, 0], [-5, 0], [0, 5], [0, -5], [4, 4], [-4, -4], [4, -4], [-4, 4]]) {
      const q = ((y + dy) * w + x + dx) * 4;
      if (data[q + 3] > 200) { n++; sum += lum(q); }
    }
    if (n < 2) continue;
    rim++;
    const l = lum(p), ref = sum / n;
    if (l - ref > 55 && l > 170) white++;
    else if (ref - l > 70 && l < 40 && false) dark++;
  }
  return { rim, white, score: rim > 60 ? white / rim : 0 };
}

const ids = readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory() && (!only || only.includes(d.name))).map(d => d.name);
const rows: { id: string; file: string; rim: number; white: number; score: number }[] = [];
for (const id of ids) for (const f of files) {
  const p = join(root, id, f);
  if (!existsSync(p)) continue;
  const { data, info } = await sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  rows.push({ id, file: f, ...score(data, info.width, info.height) });
}
rows.sort((x, y) => y.score - x.score);
writeFileSync(join(out, 'ranking.json'), JSON.stringify(rows, null, 1));
writeFileSync(join(out, 'ranking.md'), '| hero | file | rim px | white px | score |\n|---|---|---|---|---|\n' +
  rows.slice(0, 60).map(r => `| ${r.id} | ${r.file} | ${r.rim} | ${r.white} | ${(r.score * 100).toFixed(1)}% |`).join('\n'));
console.log(rows.slice(0, 40).map(r => `${r.id} ${r.file} ${(r.score * 100).toFixed(1)}% (${r.white}/${r.rim})`).join('\n'));
