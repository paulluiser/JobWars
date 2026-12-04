import type { Img } from './process';

/** Reject empty cuts, opaque backgrounds and silhouettes clipped by a sheet boundary. */
export function usableRedoCell({ data, width, height }: Img) {
  let opaque = 0, visible = 0;
  const limits = [width, height, width, height];
  const edges = [0, 0, 0, 0];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const alpha = data[(y * width + x) * 4 + 3];
    if (alpha > 18) visible++;
    if (alpha < 100) continue;
    opaque++;
    if (y === 0) edges[0]++;
    if (x === 0) edges[1]++;
    if (y === height - 1) edges[2]++;
    if (x === width - 1) edges[3]++;
  }
  return visible >= Math.max(12, width * height * .002) && opaque < width * height * .78 &&
    edges.every((count, side) => count <= Math.max(2, limits[side] * .08));
}

/** Kit and morph sheets have hero-specific cell lists, including intentionally unused cells. */
export function redoLayouts(prompt: string) {
  // Windows checkouts (core.autocrlf) give CRLF prompt files; the layout pattern expects LF
  prompt = prompt.replace(/\r\n/g, '\n');
  return Object.fromEntries([...prompt.matchAll(/^### `((?:05-kit|m-)[^`]*\.png)`\s*```\n([\s\S]*?)\n```/gm)].map(([, file, body]) => {
    const grid = body.match(/(\d+) columns × (\d+) rows/);
    const names = [...body.matchAll(/^\d+\. ([^:\n]+):/gm)].map(([, name]) => name);
    if (!grid || !names.length || names.length > +grid[1] * +grid[2]) throw new Error(`Invalid redo layout for ${file}`);
    return [file, { file, cols: +grid[1], rows: +grid[2], names }];
  }));
}

/** Upper end of the surrounding alpha, sampled before the background flood fill. */
export function redoBorderAlpha({ data, width, height }: Img) {
  const border: number[] = [];
  for (let x = 0; x < width; x++) border.push(data[x * 4 + 3], data[((height - 1) * width + x) * 4 + 3]);
  for (let y = 1; y < height - 1; y++) border.push(data[y * width * 4 + 3], data[(y * width + width - 1) * 4 + 3]);
  return border.sort((a, b) => a - b)[Math.floor(border.length * .98)];
}

/** Trim the translucent paper or checkerboard that can survive colour-based removal. */
export function removeRedoMatte({ data, width, height }: Img, borderAlpha: number) {
  if (borderAlpha < 32 || borderAlpha >= 232) return;
  const solid = Math.ceil((240 + borderAlpha) / 2);
  const original = Buffer.from(data);
  const offsets = [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -2], [-2, 0], [2, 0], [0, 2]];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const p = (y * width + x) * 4;
    const alpha = original[p + 3];
    if (!alpha || alpha >= solid) continue;
    data[p + 3] = 0;
    for (const [dx, dy] of offsets) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const neighbor = (ny * width + nx) * 4;
      if (original[neighbor + 3] < solid) continue;
      original.copy(data, p, neighbor, neighbor + 3);
      data[p + 3] = alpha;
      break;
    }
  }
}

/** Detect two substantial figures separated vertically inside one intended pose cell. */
export function stackedRedoPoses({ data, width, height }: Img) {
  const rows = Array<number>(height).fill(0);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
    if (data[(y * width + x) * 4 + 3] > 100) rows[y]++;
  const total = rows.reduce((sum, row) => sum + row, 0);
  const ink = Math.max(2, Math.max(...rows) * .04);
  let above = 0, gap = 0;
  for (const row of rows) {
    if (row < ink) gap++;
    else {
      if (gap >= Math.max(3, height * .02) && above >= total * .26 && total - above >= total * .26) return true;
      gap = 0;
    }
    above += row;
  }
  return false;
}
