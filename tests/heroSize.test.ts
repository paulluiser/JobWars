import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { LIMITS } from '../tools/art/heroSize';

// tools/art/heroSize.ts gives every hero a size multiplier so they all stand the same height in the arena.
// A hero that needs a big correction was drawn at the wrong scale: regenerate its sheet instead of stretching it.
const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8')) as { characters: Record<string, { size?: number; motion?: unknown; srMotion?: unknown; ssr?: unknown }> };

describe('hero sizes', () => {
  const heroes = Object.entries(manifest.characters).filter(([, c]) => c.motion || c.srMotion || c.ssr);
  it.each(heroes)('%s has a measured size in range (run npm run art:sizes)', (_, c) => {
    expect(c.size).toBeDefined();
    expect(c.size!).toBeGreaterThanOrEqual(LIMITS[0]);
    expect(c.size!).toBeLessThanOrEqual(LIMITS[1]);
  });
});
