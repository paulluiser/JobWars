import { readFileSync, writeFileSync } from 'node:fs';
import { processGachaArt } from './tools/art/gacha';
import type { Manifest } from './tools/art/process';

const work = '/tmp/jobwars-gacha-art';
const source = '/Users/paulluiser/Documents/BattleSim/public/art';
const manifest: Manifest = JSON.parse(readFileSync(source + '/manifest.json', 'utf8'));
await processGachaArt(work + '/raw/cards', work + '/out', manifest, source);
const patch = {
   cards: Object.fromEntries(Object.entries(manifest.cards ?? {}).filter(([key]) => key.startsWith('g2-'))),
   props: Object.fromEntries(Object.entries(manifest.props ?? {}).filter(([key]) => key.startsWith('g2-'))),
};
writeFileSync(work + '/manifest-patch.json', JSON.stringify(patch, null, 2));
console.log(Object.keys(patch.cards).length, 'card / utility art keys', Object.keys(patch.props).length, 'prop keys');
