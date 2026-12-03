import { describe, expect, it } from 'vitest';
import { COMBAT_PACE, COMBAT_TICKS_PER_SECOND, DT } from '../src/sim/constants';
import { readFileSync } from 'node:fs';
import { redoLayouts, removeRedoMatte, stackedRedoPoses, usableRedoCell } from '../tools/art/redoCells';

describe('redo integration', () => {
  it('runs fixed simulation steps at the original wall-clock pace', () => {
    expect(COMBAT_PACE).toBeCloseTo(0.8);
    expect(COMBAT_TICKS_PER_SECOND * DT).toBeCloseTo(0.8);
  });

  it('uses the named cells from regular kit sheets and both pages of morphs', () => {
    const read = (id: string) => redoLayouts(readFileSync(`art/redo/${id}/PROMPTS.md`, 'utf8'));
    expect(read('chef')['05-kit.png'].names).toEqual(['covered-platter', 'platter-reveal']);
    const mechanic = read('mechanic');
    expect(mechanic['m-mech-1.png'].names).toHaveLength(20);
    expect(mechanic['m-mech-2.png'].names.at(-1)).toBe('mech-fx');
    expect(read('puppeteer')['05-kit-2.png'].names[0]).toBe('puppet-blue-move-1');
  });

  it('removes translucent backdrop beyond the silhouette and recolours its soft edge', () => {
    const data = Buffer.alloc(9 * 9 * 4);
    const index = (x: number, y: number) => (y * 9 + x) * 4;
    for (let p = 0; p < data.length; p += 4) data.set([230, 230, 230, 130], p);
    data.set([134, 50, 25, 252], index(4, 4));
    removeRedoMatte({ data, width: 9, height: 9 }, 130);
    expect(data[index(4, 1) + 3]).toBe(0);
    expect([...data.subarray(index(4, 3), index(4, 3) + 4)]).toEqual([134, 50, 25, 130]);
    expect(data[index(4, 4) + 3]).toBe(252);
  });

  it('accepts a padded silhouette and rejects empty cells, clipped art and opaque backdrops', () => {
    const cell = (solid: (x: number, y: number) => boolean) => {
      const data = Buffer.alloc(32 * 32 * 4);
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++)
        data[(y * 32 + x) * 4 + 3] = solid(x, y) ? 255 : 0;
      return { data, width: 32, height: 32 };
    };
    expect(usableRedoCell(cell((x, y) => x >= 12 && x <= 19 && y >= 4 && y <= 27))).toBe(true);
    expect(usableRedoCell(cell(() => false))).toBe(false);
    expect(usableRedoCell(cell((x, y) => x <= 8 && y >= 4 && y <= 27))).toBe(false);
    expect(usableRedoCell(cell(() => true))).toBe(false);
    expect(stackedRedoPoses(cell((x, y) => x >= 12 && x <= 19 && (y >= 3 && y <= 11 || y >= 18 && y <= 27)))).toBe(true);
    expect(stackedRedoPoses(cell((x, y) => x >= 12 && x <= 19 && y >= 4 && y <= 27))).toBe(false);
  });
});

it('holds a clean locomotion frame when another frame in its cycle was rejected', async () => {
  const { availableRedoPose } = await import('../src/render/motionPose');
  const frames = { 'idle-2': 'idle', 'run-1': 'first stride', 'run-3': 'opposite stride' };
  expect(availableRedoPose(frames, 'idle-1')).toBe('idle');
  expect(availableRedoPose(frames, 'run-4')).toBe('opposite stride');
  expect(availableRedoPose(frames, 'attack-strike')).toBeUndefined();
});

it('removes legacy fighter poses from a redo hero while keeping effects and the rebuilt base', async () => {
  const { filterLegacyFighterSprites } = await import('../src/render/motionPose');
  const art = {
    redo: {}, body: 'old-body', weapon: 'old-weapon', knockout: 'old-ko',
    motion: { src: 'old-motion', cell: 256 },
    srMotion: { base: { src: 'chef/sr2-motion-base.webp', cell: 256 }, mounted: { src: 'old-mount', cell: 256 } },
    skill: { poses: { cast: 'old-pose' }, effects: { 'cast-effect': 'spark' }, atlas: { src: 'combined', frames: { 'cast-effect': [0, 0, 12, 12] as [number, number, number, number], 'cast-pose': [12, 0, 12, 12] as [number, number, number, number] } } },
  };
  const filtered = filterLegacyFighterSprites(art);
  expect(filtered).toMatchObject({ srMotion: { base: art.srMotion.base }, skill: { poses: {}, effects: art.skill.effects, atlas: { src: 'combined', frames: { 'cast-effect': [0, 0, 12, 12] } } } });
  expect(filtered.srMotion).not.toHaveProperty('mounted');
  expect(filtered.skill.atlas.frames).not.toHaveProperty('cast-pose');
  for (const field of ['body', 'weapon', 'knockout', 'motion']) expect(filtered).not.toHaveProperty(field);
});

it('sorts arena sprites by ground contact with stable tie-breaking', async () => {
  const { groundDepth } = await import('../src/render/depthOrder');
  expect(groundDepth(200, 0)).toBeLessThan(groundDepth(200, 8));
  expect(groundDepth(199.9, 15)).toBeLessThan(groundDepth(200, 0));
});
