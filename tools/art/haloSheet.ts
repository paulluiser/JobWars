// Contact sheet: fighter frames from <root>/<id>/redo-body.png over a light and a dark backdrop at ~gameplay scale.
//   npx tsx tools/art/haloSheet.ts <root> <out.png> <id,id,...> [cells=0,3,8,14,16,21] [scale=.5]
import sharp from 'sharp';
sharp.cache(false);
const [root, out, idList, cellList = '0,3,8,14,16,21', scaleArg = '.5'] = process.argv.slice(2);
const ids = idList.split(','), cells = cellList.split(',').map(Number), scale = +scaleArg;
const C = 320, S = Math.round(C * scale);
const rows = await Promise.all(ids.map(async id => {
  const sheet = await sharp(`${root}/${id}/redo-body.png`).ensureAlpha().toBuffer();
  const tiles = await Promise.all(cells.map(async c => sharp(sheet).extract({ left: (c % 6) * C, top: Math.floor(c / 6) * C, width: C, height: C })
    .resize(S, S, { kernel: 'lanczos3' }).png().toBuffer()));
  const strip = (bg: string) => sharp({ create: { width: S * cells.length, height: S, channels: 3, background: bg } })
    .composite(tiles.map((input, i) => ({ input, left: i * S, top: 0 }))).png().toBuffer();
  return Promise.all([strip('#e4dcc0'), strip('#15151d')]);
}));
const W = S * cells.length;
await sharp({ create: { width: W * 2, height: S * ids.length, channels: 3, background: '#000' } })
  .composite(rows.flatMap(([l, d], r) => [{ input: l, left: 0, top: r * S }, { input: d, left: W, top: r * S }])).png().toFile(out);
