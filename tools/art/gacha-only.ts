/** Rebuild only the Gacha device art (art/raw/cards/g2-*.png) into public/art, leaving other art untouched. */
import { readFileSync, writeFileSync } from 'node:fs';
import { processGachaArt } from './gacha';
import type { Manifest } from './process';

const out = 'public/art';
const path = `${out}/manifest.json`;
const manifest: Manifest = JSON.parse(readFileSync(path, 'utf8'));
await processGachaArt('art/raw/cards', out, manifest, out);
manifest.stamp = Date.now();
writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n');
const keys = Object.keys(manifest.cards ?? {}).filter((key) => key.startsWith('g2-'));
console.log(`${keys.length} Gacha art keys`);
