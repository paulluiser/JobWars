// Lossless PNG recompression for the art folders.   npm run art:compress [-- <folders...>] [--dry] [--jobs N] [--state file] [--report file]
// Default folders: public/art art/raw art/redo.
//
// Every PNG is re-encoded with zlib level 9 (adaptive and unfiltered rows both tried, smallest wins). The result keeps
// the original's IHDR, and every ancillary chunk of the original (pHYs, caBX/C2PA, text, colour chunks...) is copied
// back byte for byte around the new IDAT stream. A file is replaced only when:
//   - the decoded pixels are bit-identical (sharp raw decode of old and new: same width, height, channels, depth, bytes)
//   - the new file is smaller
// and it is replaced by rename, so a crash never leaves a half-written asset. Files that are not plain 8-bit
// grey/RGB/RGBA PNGs (palette, tRNS, 16-bit, APNG, interlaced) are left alone and reported.
// NOTE: never pass effort/quality/colours/dither to sharp's png(): those switch on palette quantisation (lossy).
// NOTE: a C2PA (caBX) manifest is kept verbatim, but its hard binding hashes the old bytes, so a C2PA validator will
// report the recompressed file as modified. The provenance claims stay readable.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join, relative } from 'node:path';

process.env.UV_THREADPOOL_SIZE ??= String(Math.max(4, cpus().length));
const { default: sharp } = await import('sharp');
sharp.concurrency(1); // parallelism comes from the file pool
sharp.cache(false);

const argv = process.argv.slice(2);
const opt = (name: string) => { const i = argv.indexOf(name); return i >= 0 ? argv.splice(i, 2)[1] : undefined; };
const flag = (name: string) => { const i = argv.indexOf(name); if (i >= 0) argv.splice(i, 1); return i >= 0; };
const jobs = Number(opt('--jobs') ?? cpus().length);
const statePath = opt('--state') ?? 'node_modules/.cache/art-compress.jsonl';
const reportPath = opt('--report');
const dry = flag('--dry');
const roots = argv.length ? argv : ['public/art', 'art/raw', 'art/redo'];

type Chunk = { type: string; bytes: Buffer };
const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
function chunks(buf: Buffer): Chunk[] {
  if (!buf.subarray(0, 8).equals(SIG)) throw new Error('not a PNG signature');
  const out: Chunk[] = [];
  let p = 8;
  while (p + 12 <= buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8);
    if (p + 12 + len > buf.length) throw new Error(`truncated ${type} chunk`);
    out.push({ type, bytes: buf.subarray(p, p + 12 + len) });
    p += 12 + len;
    if (type === 'IEND') break;
  }
  if (out.at(-1)?.type !== 'IEND') throw new Error('no IEND');
  if (p !== buf.length) throw new Error('data after IEND');
  return out;
}
const ihdr = (c: Chunk) => ({ width: c.bytes.readUInt32BE(8), height: c.bytes.readUInt32BE(12), depth: c.bytes[16], colour: c.bytes[17], interlace: c.bytes[20] });

/** Original chunk layout with the IHDR and IDAT stream of `fresh`; original ancillary chunks keep their places. */
function splice(orig: Chunk[], fresh: Chunk[]): Buffer {
  const freshIdat = fresh.filter(c => c.type === 'IDAT').map(c => c.bytes);
  const parts: Buffer[] = [SIG];
  let idatDone = false;
  for (const c of orig) {
    if (c.type === 'IHDR') parts.push(fresh[0].bytes);
    else if (c.type === 'IDAT') { if (!idatDone) parts.push(...freshIdat); idatDone = true; }
    else parts.push(c.bytes);
  }
  return Buffer.concat(parts);
}

async function pixels(input: Buffer) {
  const { data, info } = await sharp(input, { limitInputPixels: false }).raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, ch: info.channels };
}

type Result = { file: string; status: 'replaced' | 'kept' | 'skipped' | 'error'; before: number; after: number; reason?: string };

async function one(file: string): Promise<Result> {
  const before = statSync(file).size;
  const orig = readFileSync(file);
  let origChunks: Chunk[];
  try { origChunks = chunks(orig); } catch (e) { return { file, status: 'skipped', before, after: before, reason: `unparseable: ${(e as Error).message}` }; }
  const types = new Set(origChunks.map(c => c.type));
  const h = ihdr(origChunks[0]);
  const bad = ['PLTE', 'tRNS', 'acTL', 'fcTL', 'fdAT', 'sBIT'].filter(t => types.has(t));
  if (bad.length) return { file, status: 'skipped', before, after: before, reason: `has ${bad.join('+')} (palette/transparency/animation)` };
  if (h.depth !== 8) return { file, status: 'skipped', before, after: before, reason: `${h.depth}-bit` };
  if (![0, 2, 4, 6].includes(h.colour)) return { file, status: 'skipped', before, after: before, reason: `colour type ${h.colour}` };
  if (h.interlace) return { file, status: 'skipped', before, after: before, reason: 'interlaced' };

  const a = await pixels(orig);
  let best: Buffer | undefined;
  for (const adaptiveFiltering of [true, false]) {
    // palette:false is explicit; no effort/quality/colours/dither (those quantise)
    const enc = await sharp(orig, { limitInputPixels: false }).png({ compressionLevel: 9, adaptiveFiltering, palette: false }).toBuffer();
    const freshChunks = chunks(enc);
    const f = ihdr(freshChunks[0]);
    if (f.width !== h.width || f.height !== h.height || f.depth !== h.depth || f.colour !== h.colour || f.interlace !== 0) continue;
    const out = splice(origChunks, freshChunks);
    if (!best || out.length < best.length) best = out;
  }
  if (!best) return { file, status: 'skipped', before, after: before, reason: 'encoder changed IHDR (channels/colour type)' };
  if (best.length >= before) return { file, status: 'kept', before, after: before, reason: 'already optimal' };

  const b = await pixels(best);
  if (a.w !== b.w || a.h !== b.h || a.ch !== b.ch || !a.data.equals(b.data)) return { file, status: 'skipped', before, after: before, reason: 'pixel mismatch (not replaced)' };
  if (dry) return { file, status: 'replaced', before, after: best.length, reason: 'dry run' };

  const tmp = `${file}.compress-tmp`;
  writeFileSync(tmp, best);
  try {
    // re-read what actually landed on disk and verify again before it replaces anything
    const disk = await pixels(readFileSync(tmp));
    if (disk.w !== a.w || disk.h !== a.h || disk.ch !== a.ch || !disk.data.equals(a.data)) throw new Error('on-disk verify failed');
    const st = statSync(file);
    renameSync(tmp, file);
    utimesSync(file, st.atime, st.mtime);
  } catch (e) {
    if (existsSync(tmp)) rmSync(tmp);
    return { file, status: 'error', before, after: before, reason: (e as Error).message };
  }
  return { file, status: 'replaced', before, after: best.length };
}

const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : e.name.toLowerCase().endsWith('.png') ? [join(d, e.name)] : []);

// resumable: a file whose size+mtime match a recorded result is not touched again
const done = new Map<string, string>();
if (existsSync(statePath)) for (const line of readFileSync(statePath, 'utf8').split('\n').filter(Boolean)) {
  const r = JSON.parse(line); done.set(r.file, r.key);
}
const keyOf = (f: string) => { const s = statSync(f); return `${s.size}:${s.mtimeMs}`; };
mkdirSync(dirname(statePath), { recursive: true });

for (const root of roots) for (const f of readdirSync(root, { recursive: true }) as string[]) if (f.endsWith('.compress-tmp')) rmSync(join(root, f)); // crash leftovers

const files = roots.flatMap(r => walk(r)).filter(f => done.get(f) !== keyOf(f));
console.log(`${files.length} PNGs to check (${jobs} jobs${dry ? ', dry run' : ''})`);
const results: Result[] = [];
let next = 0, saved = 0;
const t0 = Date.now();
await Promise.all(Array.from({ length: jobs }, async () => {
  while (next < files.length) {
    const file = files[next++];
    let r: Result;
    try { r = await one(file); } catch (e) { r = { file, status: 'error', before: statSync(file).size, after: statSync(file).size, reason: (e as Error).message }; }
    results.push(r);
    saved += r.before - r.after;
    if (!dry && r.status !== 'error') appendFileSync(statePath, JSON.stringify({ ...r, key: keyOf(file) }) + '\n');
    if (r.status === 'skipped' || r.status === 'error') console.log(`${r.status}: ${relative('.', file)}: ${r.reason}`);
    if (results.length % 50 === 0) console.log(`${results.length}/${files.length}  saved ${(saved / 2 ** 20).toFixed(1)} MiB  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
}));
const count = (s: Result['status']) => results.filter(r => r.status === s).length;
console.log(`done: ${count('replaced')} replaced, ${count('kept')} already optimal, ${count('skipped')} skipped, ${count('error')} errors; saved ${(saved / 2 ** 20).toFixed(1)} MiB`);
if (reportPath) writeFileSync(reportPath, JSON.stringify(results, null, 1));
if (count('error')) process.exitCode = 1;
