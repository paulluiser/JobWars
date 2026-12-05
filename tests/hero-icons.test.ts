import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ROSTER } from '../src/data/roster';
import { headBox, loadIconCrops } from '../tools/art/bustIcon';
import { LIMITS } from '../tools/art/bustSize';

const ART = 'public/art';
const manifest = JSON.parse(readFileSync(join(ART, 'manifest.json'), 'utf8')) as {
  characters: Record<string, { bust?: string; icon?: string; bustScale?: number }>;
};
const heroes = ROSTER.filter((d) => manifest.characters[d.id]?.bust);
const crops = loadIconCrops();

describe('hero select icons', () => {
  it('covers the roster', () => expect(heroes.length).toBeGreaterThan(60));

  it('every hero resolves to its own icon file, and no two heroes share one', () => {
    const seen = new Map<string, string>();
    for (const d of heroes) {
      const icon = manifest.characters[d.id].icon!;
      expect(icon, d.id).toMatch(new RegExp(`^${d.id}/`));
      expect(existsSync(join(ART, icon)), icon).toBe(true);
      const hash = createHash('md5').update(readFileSync(join(ART, icon))).digest('hex');
      expect(seen.get(hash), `${d.id} has the same icon as ${seen.get(hash)}`).toBeUndefined();
      seen.set(hash, d.id);
    }
  });

  // Merchant's icon was a KO pose, Teacher's a pointer stick, Tattoo artist's a prop and Cleaner's a clipped
  // medallion: sheet cells, not a head. Icons are square head crops of the hero's own bust.
  it('every icon is a square head crop whose box contains the top of the head', async () => {
    for (const d of heroes) {
      const c = manifest.characters[d.id];
      const meta = await sharp(join(ART, c.icon!)).metadata();
      expect(meta.width, d.id).toBe(meta.height);
      const bust = join(ART, c.bust!);
      const box = await headBox(bust, crops[d.id]);
      // the head is the top of the figure: the first row with real mass must sit inside the crop's top half
      const { data, info } = await sharp(bust).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
      let headTop = 0;
      for (let y = 0; y < info.height; y++) {
        let n = 0;
        for (let x = 0; x < info.width; x++) if (data[y * info.width + x] > 128) n++;
        if (n > info.width * 0.06) { headTop = y; break; }
      }
      expect(headTop, d.id).toBeGreaterThanOrEqual(box.top);
      expect(headTop, d.id).toBeLessThan(box.top + box.size / 2);
      // and the crop is mostly figure, not empty space
      const { data: icon } = await sharp(join(ART, c.icon!)).resize(32, 32).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
      const filled = [...icon].filter((a) => a > 128).length / icon.length;
      expect(filled, d.id).toBeGreaterThan(0.45);
    }
  }, 60_000);
});

describe('VS busts', () => {
  it('every hero has a bustScale inside the allowed range', () => {
    for (const d of heroes) {
      const k = manifest.characters[d.id].bustScale;
      expect(k, d.id).toBeGreaterThanOrEqual(LIMITS[0]);
      expect(k, d.id).toBeLessThanOrEqual(LIMITS[1]);
    }
  });
});
