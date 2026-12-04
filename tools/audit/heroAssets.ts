/** Cheap asset audit: every file a hero's manifest entry names exists on disk; flags files shared between heroes. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
const m = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const ids = process.argv.slice(2);
const paths = (v: unknown, out = new Set<string>()): Set<string> => {
  if (typeof v === 'string') { if (/\.(png|webp|jpg|json)$/.test(v)) out.add(v); }
  else if (v && typeof v === 'object') for (const x of Object.values(v)) paths(x, out);
  return out;
};
const owners = new Map<string, Set<string>>();
const hashes = new Map<string, Set<string>>();
const res: Record<string, { files: number; missing: string[]; shared: string[]; placeholder: string[] }> = {};
for (const id of ids) {
  const c = m.characters?.[id];
  if (!c) { res[id] = { files: 0, missing: ['(no manifest entry)'], shared: [], placeholder: [] }; continue; }
  const files = [...paths(c)];
  const missing = files.filter(f => !existsSync(`public/art/${f}`));
  const placeholder = files.filter(f => /placeholder|todo|stub/i.test(f));
  res[id] = { files: files.length, missing, shared: [], placeholder };
  for (const f of files) {
    if (!f.startsWith(`${id}/`)) (owners.get(f) ?? owners.set(f, new Set()).get(f)!).add(id);
    if (existsSync(`public/art/${f}`) && /\.(png|webp)$/.test(f)) {
      const h = createHash('md5').update(readFileSync(`public/art/${f}`)).digest('hex');
      (hashes.get(h) ?? hashes.set(h, new Set()).get(h)!).add(`${id}:${f}`);
    }
  }
}
for (const [f, s] of owners) for (const id of s) res[id].shared.push(`foreign path ${f}`);
for (const s of hashes.values()) if (new Set([...s].map(x => x.split(':')[0])).size > 1) for (const e of s) res[e.split(':')[0]].shared.push(`identical bytes ${e.split(':')[1]} = ${[...s].filter(x => x !== e).map(x => x.split(':')[0]).join('/')}`);
for (const [id, r] of Object.entries(res)) console.log(`${id.padEnd(20)} files=${String(r.files).padEnd(3)} missing=${r.missing.length} shared=${r.shared.length} placeholder=${r.placeholder.length}${r.missing.length ? ' MISSING ' + r.missing.slice(0, 4).join(',') : ''}${r.shared.length ? ' SHARED ' + r.shared.slice(0, 3).join(';') : ''}`);
