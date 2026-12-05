import type { Img } from './process';

/**
 * Remove pale "paper" the colour-keyed background pass left behind: flat, bright, low-chroma pixels that touch the cut-out
 * (pockets between a braid and a cape, bands along an outline). A candidate region is only dropped when it is thin
 * (inner radius <= maxRadius): white coats, fur and feathers are thicker than that, or textured, and survive.
 * Mutates img; returns the number of pixels cleared.
 */
export function peelPaper({ data, width: w, height: h }: Img, opts: { maxRadius?: number; minLum?: number; maxChroma?: number; flat?: number; hazeLum?: number; hazeChroma?: number; hazeFlat?: number } = {}) {
  const { maxRadius = 14, minLum = 205, maxChroma = 40, flat = 18, hazeLum = 178, hazeChroma = 46, hazeFlat = 8 } = opts;
  const n = w * h;
  const cand = new Uint8Array(n);
  // largest colour step to a visible 4-neighbour: paper is flat, hair, fur and cloth are not
  const step = (p: number) => {
    let m = 0;
    for (const q of [p - 1, p + 1, p - w, p + w]) {
      if (q < 0 || q >= n || data[q * 4 + 3] < 8) continue;
      m = Math.max(m, Math.abs(data[q * 4] - data[p * 4]), Math.abs(data[q * 4 + 1] - data[p * 4 + 1]), Math.abs(data[q * 4 + 2] - data[p * 4 + 2]));
    }
    return m;
  };
  for (let p = 0; p < n; p++) {
    if (data[p * 4 + 3] < 8) continue;
    const r = data[p * 4], g = data[p * 4 + 1], b = data[p * 4 + 2];
    const l = .3 * r + .59 * g + .11 * b, c = Math.max(r, g, b) - Math.min(r, g, b);
    // bright paper, or a duller grey-beige haze that is much flatter
    if ((l >= minLum && c <= maxChroma && step(p) <= flat) || (l >= hazeLum && c <= hazeChroma && step(p) <= hazeFlat)) cand[p] = 1;
  }
  // chamfer distance to the nearest non-candidate (two passes)
  const dist = new Uint16Array(n);
  for (let p = 0; p < n; p++) dist[p] = cand[p] ? 999 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = y * w + x; if (!dist[p]) continue;
    let d = dist[p];
    if (x > 0) d = Math.min(d, dist[p - 1] + 1);
    if (y > 0) d = Math.min(d, dist[p - w] + 1);
    dist[p] = x === 0 || y === 0 ? 1 : d;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const p = y * w + x; if (!dist[p]) continue;
    let d = dist[p];
    if (x < w - 1) d = Math.min(d, dist[p + 1] + 1);
    if (y < h - 1) d = Math.min(d, dist[p + w] + 1);
    dist[p] = x === w - 1 || y === h - 1 ? 1 : d;
  }
  // components of candidates; keep thin ones that touch transparency
  const seen = new Uint8Array(n);
  let cleared = 0;
  const stack: number[] = [];
  const enclosed: { comp: number[]; radius: number }[] = [];
  const paper: number[][] = [[], [], []];
  for (let s = 0; s < n; s++) {
    if (!cand[s] || seen[s]) continue;
    const comp: number[] = [];
    let radius = 0, touches = false;
    seen[s] = 1; stack.push(s);
    while (stack.length) {
      const p = stack.pop()!;
      comp.push(p);
      if (dist[p] > radius) radius = dist[p];
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q < 0 || q >= n) continue;
        if (data[q * 4 + 3] < 8) { touches = true; continue; }
        if (cand[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
    if (radius > maxRadius || comp.length < 6) continue;
    if (!touches) { if (radius >= 5 && comp.length >= 150) enclosed.push({ comp, radius }); continue; }
    if (radius >= 4) for (const p of comp) for (let c = 0; c < 3; c++) paper[c].push(data[p * 4 + c]);
    for (const p of comp) { data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = data[p * 4 + 3] = 0; cleared++; }
  }
  // enclosed pockets (a gap inside a bow or a loop of cloth) go only when they match the paper tint seen elsewhere in the sheet
  if (paper[0].length > 400) {
    const tint = paper.map(v => v.sort((a, b) => a - b)[v.length >> 1]);
    for (const { comp } of enclosed) {
      const mean = [0, 1, 2].map(c => comp.reduce((sum, p) => sum + data[p * 4 + c], 0) / comp.length);
      if (mean.every((m, c) => Math.abs(m - tint[c]) <= 9))
        for (const p of comp) { data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = data[p * 4 + 3] = 0; cleared++; }
    }
  }
  return cleared;
}

/**
 * Strip the pale 1-3 px rim left on the silhouette: a rim pixel is cleared when it is bright and neutral while the
 * figure a few pixels inside it is clearly darker. Pale features (feathers, fur, white cloth) have pale neighbours and stay.
 * Run after peelPaper. Returns the number of pixels cleared.
 */
export function trimPaleRim({ data, width: w, height: h }: Img, opts: { passes?: number; minLum?: number; maxChroma?: number; contrast?: number } = {}) {
  const { passes = 3, minLum = 185, maxChroma = 50, contrast = 45 } = opts;
  const lum = (i: number) => .3 * data[i] + .59 * data[i + 1] + .11 * data[i + 2];
  let total = 0;
  for (let pass = 0; pass < passes; pass++) {
    const drop: number[] = [];
    for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) {
      const p = (y * w + x) * 4;
      if (data[p + 3] < 8) continue;
      if (data[p - 4 + 3] >= 8 && data[p + 4 + 3] >= 8 && data[p - w * 4 + 3] >= 8 && data[p + w * 4 + 3] >= 8) continue;
      const l = lum(p);
      if (l < minLum || Math.max(data[p], data[p + 1], data[p + 2]) - Math.min(data[p], data[p + 1], data[p + 2]) > maxChroma) continue;
      let n = 0, sum = 0;
      for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [3, 3], [-3, -3], [3, -3], [-3, 3], [4, 0], [-4, 0], [0, 4], [0, -4]]) {
        const q = ((y + dy) * w + x + dx) * 4;
        if (data[q + 3] > 160) { n++; sum += lum(q); }
      }
      if (n >= 2 && l - sum / n >= contrast) drop.push(p);
    }
    for (const p of drop) data[p] = data[p + 1] = data[p + 2] = data[p + 3] = 0;
    total += drop.length;
    if (!drop.length) break;
  }
  return total;
}

/**
 * Remove the soft pale halo some redo kit cells came back with (a whitish, half-transparent backdrop around a
 * speaker or a plant): flood in from the transparent surround through pale, neutral, translucent pixels and clear
 * them. Solid paint (alpha >= maxAlpha) and coloured glows stop the flood. Returns the number of pixels cleared.
 */
export function trimHalo({ data, width: w, height: h }: Img, opts: { maxAlpha?: number; minLum?: number; maxChroma?: number } = {}) {
  const { maxAlpha = 245, minLum = 135, maxChroma = 55 } = opts;
  const n = w * h;
  const pale = (p: number) => {
    const i = p * 4, a = data[i + 3];
    if (a >= maxAlpha) return false;
    if (a < 8) return true;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    return .3 * r + .59 * g + .11 * b >= minLum && Math.max(r, g, b) - Math.min(r, g, b) <= maxChroma;
  };
  const seen = new Uint8Array(n);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  let cleared = 0;
  while (stack.length) {
    const p = stack.pop()!;
    if (seen[p] || !pale(p)) continue;
    seen[p] = 1;
    if (data[p * 4 + 3] >= 8) { data[p * 4 + 3] = 0; cleared++; }
    const x = p % w;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (p >= w) stack.push(p - w);
    if (p < n - w) stack.push(p + w);
  }
  // feather the new edge: a kept pixel beside a cleared one keeps half its alpha
  for (let p = 0; p < n; p++) {
    if (seen[p] || data[p * 4 + 3] < 8) continue;
    const x = p % w;
    if ((x > 0 && seen[p - 1]) || (x < w - 1 && seen[p + 1]) || (p >= w && seen[p - w]) || (p < n - w && seen[p + w])) data[p * 4 + 3] >>= 1;
  }
  return cleared;
}
