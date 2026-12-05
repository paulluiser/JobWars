import { describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readFileSync, existsSync, cpSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

sharp.cache(false); // Windows: the cache keeps files open and breaks the rmSync cleanup (EBUSY)
vi.setConfig({ testTimeout: 60_000 }); // real image processing; the 5 s default fails on a loaded machine
import { makeFixtures } from '../tools/art/fixtures';
import { processArt } from '../tools/art/process';
import { ingest } from '../tools/art/ingest';
import { jobIdFor } from '../tools/art/jobs';
import { ssrCombatPose } from '../src/render/motionPose';

async function alphaAt(path: string, fx: number, fy: number) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const x = Math.min(info.width - 1, Math.round(fx * (info.width - 1)));
  const y = Math.min(info.height - 1, Math.round(fy * (info.height - 1)));
  return data[(y * info.width + x) * 4 + 3];
}

describe('art pipeline', () => {
  it('packages SSR coordinate sheets, grounded pose origins, and dedicated identity art', async () => {
    const root = mkdtempSync(join(tmpdir(), 'jobwars-ssr-art-'));
    try {
      const raw = join(root, 'raw');
      const out = join(root, 'out');
      mkdirSync(raw);
      cpSync(join(process.cwd(), 'art/raw/zookeeper'), join(raw, 'zookeeper'), { recursive: true });
      const report = await processArt({ raw, out });
      const { characters } = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
      const hero = characters.zookeeper;
      expect(hero.ssr).toBeDefined();
      expect(report.warnings).toEqual([]);
      expect(hero.redo.body.names).toContain('idle-1');
      expect(hero.redo.body.src).toBe('zookeeper/redo-body.png');
      expect(hero.redo.body.cell).toBe(320);
      expect(hero.redo.fx.names).toContain('special-ground');
      expect(hero.redo.kit).toHaveLength(1);
      expect(hero.icon).toBe('zookeeper/icon.webp'); // cropped from the hero's own bust, never the sheet's icon cell
      expect(hero.koPortrait).toBe('zookeeper/sr2-ko.png');
      expect(hero.knockout).not.toBe(hero.koPortrait);
      expect(hero.combat['special-icon']).toBe('zookeeper/sr2-special-icon.png');
      expect(hero.ssr.poses).toEqual(['whistle-start', 'gate-signal', 'rhino-cue', 'macaw-cue', 'gorilla-cue', 'parade-recovery']);
      expect(hero.ssr.combat).toBeUndefined();
      expect(existsSync(join(out, 'zookeeper/combat.webp'))).toBe(false);
      expect(Object.keys(hero.ssr.layers.animals.frames)).toContain('gorilla-slam');
      expect(hero.ssr.aliases.basic).toBe('crook-sweep');
      for (const path of [hero.icon, hero.bust, hero.combat['special-icon'], hero.ssr.layers.animals.src]) {
        expect((await sharp(join(out, path)).metadata()).hasAlpha, path).toBe(true);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 120000);

  it('selects an SSR body pose for recovery, guards, hit reactions and skill beats', () => {
    const skill = ['whistle-start', 'gate-signal'];
    expect(ssrCombatPose('recover', .2, 0, 0, null, false, false, skill, 0)).toBe('recovery');
    expect(ssrCombatPose('move', 0, 0, 0, null, true, false, skill, 0)).toBe('block');
    expect(ssrCombatPose('stagger', 0, 0, 0, null, false, false, skill, 1)).toBe('hit-stagger');
    expect(ssrCombatPose('move', 0, 0, 0, null, false, false, skill, 2)).toBe('gate-signal');
    expect(ssrCombatPose('ko', 0, 0, 0, null, true, true, skill, 2)).toBe('knockout');
  });

  it('cleans ChatGPT-style images into game assets and writes a manifest', async () => {
    const root = mkdtempSync(join(tmpdir(), 'jobwars-art-'));
    const raw = join(root, 'raw');
    const out = join(root, 'out');
    await makeFixtures(raw);
    const report = await processArt({ raw, out, knownIds: ['chef'] });

    const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
    expect(manifest.characters.chef.body).toBe('chef/body.webp');
    expect(manifest.characters.chef.weapon).toBe('chef/weapon.webp');
    expect(manifest.characters.chef.bust).toBe('chef/bust.webp');
    expect(manifest.characters.chef.icon).toBe('chef/icon.webp'); // cropped from the bust
    expect(manifest.characters.chef.rig.height).toBeGreaterThan(0);
    expect(manifest.arenas.market.src).toBe('arena/market.png');
    expect(readFileSync(join(out, 'arena', 'market.png'))).toEqual(readFileSync(join(raw, 'arena', 'market.png')));
    for (const f of ['body', 'weapon', 'bust', 'icon']) expect(existsSync(join(out, 'chef', `${f}.webp`))).toBe(true);

    // flat background (body) and fake checkerboard (weapon) were removed: corners are transparent
    for (const f of ['body', 'weapon']) {
      expect(await alphaAt(join(out, 'chef', `${f}.webp`), 0, 0), `${f} top-left`).toBeLessThan(20);
      expect(await alphaAt(join(out, 'chef', `${f}.webp`), 1, 0), `${f} top-right`).toBeLessThan(20);
    }
    // the character itself survived (centre of the body is opaque)
    expect(await alphaAt(join(out, 'chef', 'body.webp'), 0.5, 0.6)).toBeGreaterThan(200);
    // trimmed and sized
    const body = await sharp(join(out, 'chef', 'body.webp')).metadata();
    expect(body.height).toBe(512);
    const weapon = await sharp(join(out, 'chef', 'weapon.webp')).metadata();
    expect(weapon.height).toBe(768);
    expect(weapon.width!).toBeLessThan(weapon.height!);
    expect(report.files.find((f) => f.out.endsWith('weapon.webp'))!.bgRemoved).toBeGreaterThan(0.3);
  }, 30000);

  it('splits an optional character combat sheet into icons and transparent effect sprites', async () => {
    const root = mkdtempSync(join(tmpdir(), 'jobwars-combat-'));
    const raw = join(root, 'raw');
    const out = join(root, 'out');
    const fighter = join(raw, 'blacksmith');
    mkdirSync(fighter, { recursive: true });
    const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
    const mark = await sharp({ create: { width: 32, height: 19, channels: 4, background: '#cc4744' } }).png().toBuffer();
    await sharp({ create: { width: 180, height: 180, channels: 4, background: transparent } })
      .composite(Array.from({ length: 9 }, (_, i) => ({ input: mark, left: (i % 3) * 60 + 10, top: Math.floor(i / 3) * 60 + 14 })))
      .png().toFile(join(fighter, 'combat.png'));

    const report = await processArt({ raw, out });
    const { characters } = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
    expect(report.warnings).toEqual([]);
    expect(Object.keys(characters.blacksmith.combat)).toHaveLength(9);
    for (const part of ['passive-icon', 'active-icon', 'special-icon', 'attack', 'charge', 'impact', 'active', 'special', 'aftermath']) {
      expect(existsSync(join(out, characters.blacksmith.combat[part]))).toBe(true);
    }
  });

  it('packs full-body poses and exports their peripheral art from a premium atlas', async () => {
    const root = mkdtempSync(join(tmpdir(), 'jobwars-motion-'));
    const raw = join(root, 'raw');
    const out = join(root, 'out');
    const fighter = join(raw, 'blacksmith');
    mkdirSync(fighter, { recursive: true });
    const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
    const mark = await sharp({ create: { width: 25, height: 37, channels: 4, background: '#cc4744' } }).png().toBuffer();
    await sharp({ create: { width: 240, height: 240, channels: 4, background: transparent } })
      .composite(Array.from({ length: 16 }, (_, i) => ({ input: mark, left: (i % 4) * 60 + 16, top: Math.floor(i / 4) * 60 + 8 })))
      .png().toFile(join(fighter, 'motion.png'));

    const report = await processArt({ raw, out });
    const { characters } = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
    const { motion, combat, combatSheet, icon, bust } = characters.blacksmith;
    // the fixture's placeholder body is not drawn to scale, so its hero-size warning is expected
    expect(report.warnings.filter(w => !w.includes('at the right scale'))).toEqual([]);
    expect(motion).toEqual({ src: 'blacksmith/motion.webp', cell: 256 });
    const sheet = await sharp(join(out, motion.src)).metadata();
    expect([sheet.width, sheet.height]).toEqual([1024, 512]);
    expect(Object.keys(combat)).toHaveLength(3);
    expect(combatSheet.src).toBe('blacksmith/combat.webp');
    expect(Object.keys(combatSheet.frames)).toEqual(['attack', 'charge', 'impact', 'active', 'special']);
    const texture = await sharp(join(out, combatSheet.src)).metadata();
    for (const [x, y, w, h] of Object.values(combatSheet.frames) as number[][]) {
      expect(w).toBeGreaterThan(0);
      expect(h).toBeGreaterThan(0);
      expect(x + w).toBeLessThan(texture.width!);
      expect(y + h).toBeLessThan(texture.height!);
    }
    expect(existsSync(join(out, 'blacksmith', 'attack.webp'))).toBe(false);
    expect(existsSync(join(out, combat['special-icon']))).toBe(true);
    expect(existsSync(join(out, icon))).toBe(true);
    expect(existsSync(join(out, bust))).toBe(true);
    expect(existsSync(join(out, 'blacksmith', 'pose-idle.webp'))).toBe(false);
  });

  it('registers the hose pose and jet separately and exports the nozzle anchor', async () => {
    const root = mkdtempSync(join(tmpdir(), 'jobwars-skill-sheet-'));
    const raw = join(root, 'raw');
    const fighter = join(raw, 'firefighter');
    const out = join(root, 'out');
    mkdirSync(fighter, { recursive: true });
    const tile = await sharp({ create: { width: 21, height: 30, channels: 4, background: '#bd5738' } }).png().toBuffer();
    await sharp({ create: {
      width: 180, height: 120, channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    } }).composite(Array.from({ length: 6 }, (_, i) => ({
      input: tile, left: i % 3 * 60 + 15, top: Math.floor(i / 3) * 60 + 10,
    }))).png().toFile(join(fighter, 'skill.png'));
    const report = await processArt({ raw, out });
    const { characters } = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
    const { poses, effects, tips } = characters.firefighter.skill;
    expect(report.warnings).toEqual([]);
    expect(Object.keys(poses)).toEqual(['hose-start', 'hose-hold', 'hose-recoil', 'hose-finish']);
    expect(Object.keys(effects)).toEqual(['hose-jet', 'hose-splash']);
    expect(tips['hose-hold']).toEqual([68, -82]);
    expect(await alphaAt(join(out, poses['hose-hold']), .5, .997)).toBeGreaterThan(200);
  });

  it('keeps kit poses and weapon variants when a legacy fighter gains SR2 art', async () => {
    const root = mkdtempSync(join(tmpdir(), 'jobwars-sr2-migration-'));
    const raw = join(root, 'raw');
    const out = join(root, 'out');
    const background = { r: 0, g: 0, b: 0, alpha: 0 };
    const tile = await sharp({ create: { width: 24, height: 26, channels: 4, background: '#bd5738' } }).png().toBuffer();
    for (const id of ['firefighter', 'blacksmith']) mkdirSync(join(raw, id), { recursive: true });
    const sheet = (id: string, name: string, cols: number, rows: number) => sharp({
      create: { width: cols * 60, height: rows * 60, channels: 4, background },
    }).composite(Array.from({ length: cols * rows }, (_, index) => ({
      input: tile, left: index % cols * 60 + 15, top: Math.floor(index / cols) * 60 + 10,
    }))).png().toFile(join(raw, id, name + '.png'));

    await Promise.all([
      sheet('firefighter', 'sr2-main', 5, 4),
      sheet('firefighter', 'skill', 3, 2),
      sheet('blacksmith', 'sr2-main', 5, 4),
      sheet('blacksmith', 'sr-peripheral', 4, 3),
      sheet('blacksmith', 'sr-base', 4, 2),
      sheet('blacksmith', 'sr-rapier', 4, 2),
    ]);
    await processArt({ raw, out });
    const { characters } = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
    expect(characters.firefighter.srProps).toBeUndefined();
    expect(characters.firefighter.skill.poses['hose-hold']).toBeTruthy();
    expect(characters.blacksmith.srMotion.base.src).toBe('blacksmith/sr2-motion-base.webp');
    expect(characters.blacksmith.srMotion.rapier.src).toBe('blacksmith/sr-motion-rapier.webp');
    expect(characters.blacksmith.srProps['sr-quench']).toBeTruthy();
    expect(characters.blacksmith.combat['special-icon']).toBe('blacksmith/sr2-special-icon.webp');
  });

  it('imports named arenas without replacing the original arena', async () => {
    const root = mkdtempSync(join(tmpdir(), 'jobwars-arenas-'));
    const inbox = join(root, 'inbox');
    const raw = join(root, 'raw');
    const sources = [
      ['Court', 'painting.png'],
      ['Arena - City Hall', 'painting.png'],
      ['Arena', 'Job Wars Hospital Arena v2.png'],
      ['Arena', 'Theatre.png'],
    ];
    for (const [name, filename] of sources) {
      const folder = join(inbox, name);
      mkdirSync(folder, { recursive: true });
      await sharp({ create: { width: 8, height: 8, channels: 3, background: '#ba8561' } }).png().toFile(join(folder, filename));
    }
    await ingest(inbox, raw);
    for (const id of ['market', 'city-hall', 'hospital', 'theatre']) expect(existsSync(join(raw, 'arena', `${id}.png`)), id).toBe(true);
  });

  it('matches loose folder names to jobs', () => {
    expect(jobIdFor('Fisherman')).toBe('fisher');
    expect(jobIdFor('fire fighter')).toBe('firefighter');
    expect(jobIdFor('Cook')).toBe('chef');
    expect(jobIdFor('Delivery Driver')).toBe('courier');
    expect(jobIdFor('Banana')).toBe(null);
  });

  it('cuts a 3-piece sprite sheet with any file name and auto-rigs it', async () => {
    const root = mkdtempSync(join(tmpdir(), 'jobwars-sheet-'));
    await makeFixtures(join(root, 'fix'));
    await processArt({ raw: join(root, 'fix'), out: join(root, 'clean') }); // transparent pieces to build a sheet from
    const body = join(root, 'clean', 'chef', 'body.webp');
    const weapon = join(root, 'clean', 'chef', 'weapon.webp');
    // fake "master": the body (512 tall) with the arm + cleaver attached at its shoulder, on a wider canvas
    const bodyMeta = await sharp(body).metadata();
    const arm = await sharp(weapon).resize({ height: 360 }).png().toBuffer();
    const master = await sharp({ create: { width: bodyMeta.width! + 220, height: 900, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: body, left: 0, top: 388 }, { input: arm, left: Math.round(bodyMeta.width! * 0.55), top: 388 + 200 - 360 + 40 }]).png().toBuffer();
    const bodyBuf = await sharp(body).png().toBuffer();
    const armTall = await sharp(weapon).resize({ height: 800 }).png().toBuffer();
    // sheet on a flat background: master | body | arm, unnamed, wide
    const sheet = await sharp({ create: { width: 2600, height: 1100, channels: 4, background: { r: 240, g: 236, b: 226, alpha: 1 } } })
      .composite([{ input: master, left: 20, top: 40 }, { input: bodyBuf, left: 1080, top: 40 }, { input: armTall, left: 2000, top: 50 }]).png().toBuffer();
    const inbox = join(root, 'inbox', 'Cook');
    mkdirSync(inbox, { recursive: true });
    await sharp(sheet).png().toFile(join(inbox, 'ChatGPT Image Nov 26.png'));
    const raw = join(root, 'raw');
    const rep = await ingest(join(root, 'inbox'), raw);
    expect(rep.warnings).toEqual([]);
    for (const f of ['master', 'body', 'weapon']) expect(existsSync(join(raw, 'chef', `${f}.png`)), f).toBe(true);
    const w = await sharp(join(raw, 'chef', 'weapon.png')).metadata();
    expect(w.height!).toBeGreaterThan(w.width! * 2); // the arm piece was picked as the weapon
    const out = join(root, 'out');
    const report = await processArt({ raw, out });
    expect(report.warnings.join(' ')).toMatch(/auto-rigged/);
    const m = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
    expect(m.characters.chef.rig.weaponLength).toBeGreaterThan(40);
  }, 60000);
});

it('imports transparent knockout art separately from a fighter’s standing poses', async () => {
  const root = mkdtempSync(join(tmpdir(), 'jobwars-ko-sprite-'));
  const raw = join(root, 'raw');
  const out = join(root, 'out');
  const dir = join(raw, 'chef');
  mkdirSync(dir, { recursive: true });
  const sprite = await sharp({ create: { width: 76, height: 32, channels: 4, background: '#aa7755' } }).png().toBuffer();
  const head = await sharp({ create: { width: 22, height: 17, channels: 4, background: '#aa7755' } }).png().toBuffer();
  await sharp({ create: { width: 92, height: 60, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: sprite, left: 8, top: 19 }, { input: head, left: 12, top: 9 }]).png().toFile(join(dir, 'ko.png'));

  await processArt({ raw, out });
  const { characters } = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
  expect(characters.chef.knockout).toBe('chef/ko.webp');
  const image = await sharp(join(out, characters.chef.knockout)).metadata();
  expect(image.width).toBe(256);
  expect(image.height).toBeLessThan(image.width!);
  expect(image.hasAlpha).toBe(true);
});
