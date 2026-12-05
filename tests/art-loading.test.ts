import { afterEach, expect, it, vi } from 'vitest';
import { Assets, Texture } from 'pixi.js';
import { charArt, combatIconUrl, loadArt, loadSkillArt } from '../src/render/art';
import { face } from '../src/ui/face';
import { byId } from '../src/data/roster';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('registers picker thumbnails immediately and loads combat sheets only for requested heroes', async () => {
  const fighter = (id: string) => ({
    bust: `${id}/bust.png`,
    icon: `${id}/icon.webp`,
    motion: { src: `${id}/motion.webp`, cell: 1 },
    combat: { 'special-icon': `${id}/special.webp` },
  });
  const fetchCatalog = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('/premium/') ? {} : {
    version: 1,
    characters: { chef: fighter('chef'), nurse: fighter('nurse') },
    arenas: {},
  })));
  vi.stubGlobal('fetch', fetchCatalog);
  const assets = vi.spyOn(Assets, 'load').mockResolvedValue(Texture.EMPTY as unknown as Record<string, unknown>);

  const onCatalog = vi.fn(() => expect(charArt('chef')?.bustUrl).toContain('/chef/bust.png'));
  await loadArt({ onCatalog });
  expect(onCatalog).toHaveBeenCalledTimes(1);
  expect(fetchCatalog).toHaveBeenCalledWith('/art/manifest.json', { cache: 'no-cache' });
  expect(fetchCatalog).toHaveBeenCalledWith('/art/premium/manifest.json', { cache: 'no-cache' });
  expect(assets).not.toHaveBeenCalled();
  expect(face(byId('chef')!, 'select')).toContain('/chef/icon.webp');
  expect(face(byId('chef')!, 'select')).toContain('loading="lazy"');
  expect(face(byId('chef')!, 'bust')).toContain('/chef/bust.png');
  expect(combatIconUrl('chef', 'special')).toContain('/chef/special.webp');

  const ready = loadSkillArt('chef');
  expect(loadSkillArt('chef')).toBe(ready);
  await ready;
  expect(assets).toHaveBeenCalledTimes(1);
  expect(assets).toHaveBeenCalledWith(expect.stringContaining('/chef/motion.webp'));
  expect(charArt('chef')?.motion?.idle).toBeDefined();
  expect(charArt('nurse')?.motion).toBeUndefined();
});
