import { expect, it, vi } from 'vitest';
import { ROSTER } from '../src/data/roster';
import { Game } from '../src/game';
import { Hud } from '../src/ui/hud';
import { FighterView, ROYALE_FIGHTER_SCALE, VIS } from '../src/render/fighterView';
import { Fx } from '../src/render/fx';
import { Container, Text, Texture, type Renderer } from 'pixi.js';
import { FrameBlend } from '../src/render/playback';
import { FramePacer } from '../src/render/pacing';
import { Juice } from '../src/render/juice';
import { Sim } from '../src/sim/sim';
import type { SimEvent } from '../src/sim/types';

function battle() {
  const sim = new Sim([[ROSTER[0]], [ROSTER[1]]], 42, { timeLimit: 9.5 });
  const sfx = {
    update: vi.fn(), charge: vi.fn(), mood: vi.fn(), tick: vi.fn(), heartbeat: vi.fn(), special: vi.fn(), bell: vi.fn(), skill: vi.fn(), jingle: vi.fn(),
  };
  const hud = { update: vi.fn(), trackFighters: vi.fn(), skillFired: vi.fn(), callout: vi.fn(), announce: vi.fn() };
  const cutscene = { sequence: vi.fn(), play: vi.fn(), enqueueLive: vi.fn() };
  const intro = { stop: vi.fn() };
  const telegraph = vi.fn();
  const reticle = vi.fn();
  const areaWarning = vi.fn();
  const point = () => ({ x: 100, y: 100 });
  const game = Object.assign(Object.create(Game.prototype), {
    sim, sfx, hud, cutscene, intro,
    juice: new Juice(), frameBlend: new FrameBlend(), pacer: new FramePacer(),
    scene: {
      app: { screen: { width: 1920, height: 1080 } }, render: vi.fn(),
      syncBattlefield: () => sim.battlefield(sim.fighters[0]),
      fx: { skillMotif: vi.fn(), castBurst: vi.fn(), ring: vi.fn(), telegraph, reticle, areaWarning },
      views: [{ point, root: { visible: false } }, { point, root: { visible: false } }],
    },
    lastHitBy: {},
    reportMatch: vi.fn(),
    speed: 1, acc: 0, started: true, introT: 0, cutT: 0, endT: -1, lastTick: -1, heartT: 0,
    specialCasts: {}, cutMode: 'short', spec: {},
  }) as {
    frame(dt: number): void;
    handle(events: SimEvent[]): void;
    started: boolean;
    introT: number;
    juice: Juice;
    roomLink?: object;
    roomRun?: object;
    drafting?: boolean;
  };
  return { game, sim, sfx, hud, cutscene, telegraph, reticle, intro, areaWarning };
}

it('keeps combat countdown, heartbeat and charge quiet during a draft and resumes them with the clock', () => {
  const { game, sim, sfx } = battle();
  const fighter = sim.fighters[0];
  fighter.hp = fighter.maxHp * 0.2;
  fighter.state = 'charge';
  fighter.stateT = 0.25;
  fighter.stateDur = 1;
  sim.paused = true;
  game.drafting = true;

  game.frame(0.02);
  expect(sfx.mood).toHaveBeenLastCalledWith('off');
  expect(sfx.tick).not.toHaveBeenCalled();
  expect(sfx.heartbeat).not.toHaveBeenCalled();
  expect(sfx.charge).toHaveBeenCalledWith(0, null);

  sim.resume();
  game.drafting = false;
  game.frame(0.02);
  game.frame(0.02);
  expect(sfx.mood).toHaveBeenLastCalledWith('tense');
  expect(sfx.tick).toHaveBeenCalledExactlyOnceWith(false);
  expect(sfx.heartbeat).toHaveBeenCalledTimes(1);
  expect(sfx.charge).toHaveBeenCalledWith(0, expect.any(Number));
});

it('keeps combat audio quiet during a room restart countdown', () => {
  const { game, sim, sfx } = battle();
  sim.fighters[0].hp *= 0.1;
  game.roomLink = { view: { phase: 'fight', at: 9000 }, clock: () => 8000 };
  game.roomRun = { fightBuilt: true };

  game.frame(0.02);
  expect(sfx.mood).toHaveBeenLastCalledWith('off');
  expect(sfx.tick).not.toHaveBeenCalled();
  expect(sfx.heartbeat).not.toHaveBeenCalled();
});

it('rings the fight bell only when a room resumes after reconnecting to a draft', () => {
  const { game, sfx, intro } = battle();
  const view = { mode: 'gacha1', phase: 'draft', at: 0, log: [], tick: 0, boundary: 100 };
  game.roomLink = { view, clock: () => 8000 };
  game.roomRun = { fightBuilt: true };
  game.introT = 2.3;

  game.frame(0.02);
  expect(intro.stop).toHaveBeenCalledTimes(1);
  expect(sfx.bell).not.toHaveBeenCalled();

  view.phase = 'fight';
  view.at = 8000;
  game.frame(0.02);
  expect(sfx.bell).toHaveBeenCalledTimes(1);
});

it('shows a local special move highlight when the cutscene ends', () => {
  const { game, sim, sfx, cutscene, hud } = battle();
  const { special } = sim.fighters[0].def;
  game.handle([{ type: 'skill', a: 0, kind: 'special', name: special.name }]);
  expect(cutscene.play).toHaveBeenCalledTimes(1);
  expect(hud.skillFired).not.toHaveBeenCalled();

  // a second of frames (the frame pacer caps one frame's step, so no single 1 s frame)
  for (let i = 0; i < 30; i++) game.frame(1 / 30);
  expect(cutscene.play).toHaveBeenCalledTimes(1);
  expect(sfx.special).toHaveBeenCalledTimes(1);
  expect(hud.skillFired).toHaveBeenCalledExactlyOnceWith(0, 'special');
});

it('highlights the dedicated PvP skill icon with extra effects disabled', () => {
  const { game, sim, hud, telegraph, reticle } = battle();
  game.roomLink = {};
  game.juice.enabled = false;
  sim.fighters[0].targetIdx = 1;

  game.handle([{ type: 'skill', a: 0, kind: 'active', name: sim.fighters[0].def.active.name }]);

  expect(hud.skillFired).toHaveBeenCalledExactlyOnceWith(0, 'active');
  expect(telegraph).not.toHaveBeenCalled();
  expect(reticle).not.toHaveBeenCalled();
});

it('draws warnings only on the battlefield being viewed', () => {
  const { game, sim, areaWarning } = battle();
  sim.fighters[0].kit.srOrbit = 2;
  game.handle([
    { type: 'areaWarning', a: 1, x: 250, y: 250, radius: 40, duration: .4 },
    { type: 'areaWarning', a: 0, x: 450, y: 450, radius: 55, duration: .7 },
  ]);
  expect(areaWarning).toHaveBeenCalledExactlyOnceWith(450, 450, 55, .7, expect.any(Number));
});

it('suppresses a result jingle after leaving the fight', () => {
  vi.useFakeTimers();
  try {
    const { game, sfx } = battle();
    game.handle([{ type: 'end', reason: 'time', winner: -1 }]);
    game.started = false;
    vi.advanceTimersByTime(900);
    expect(sfx.jingle).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

it('keeps compact Royale sprites visible through repeated 100ms rendering frames', () => {
  const sim = new Sim([[ROSTER[7]], [ROSTER[1]], [ROSTER[3]]], 42, { royale: true });
  const view = new FighterView(sim.fighters[0], {} as Fx, new Juice(), ROYALE_FIGHTER_SCALE);
  view.update(1, 1 / 60, 0);
  const width = view.root.width;
  view.squash(6, -5);
  for (let i = 0; i < 15; i++) {
    view.update(1, 0.1, 0);
    expect(view.root.width).toBeGreaterThan(width * 0.55);
    expect(view.root.width).toBeLessThan(width * 1.8);
  }
  view.root.destroy({ children: true });
});

it('combines volley damage per target and preserves the critical indicator', () => {
  const under = new Container();
  const over = new Container();
  const fx = new Fx({ generateTexture: () => Texture.EMPTY } as unknown as Renderer, under, over);
  const point = () => ({ x: 100, y: 100 });
  fx.damage(0, point, 34);
  fx.update(0.1);
  fx.damage(0, point, 22, true);
  fx.damage(1, point, 15);
  expect(over.children.map((child) => (child as Text).text)).toEqual(['56!', '15']);
  fx.update(0.4);
  fx.damage(0, point, 10);
  expect(over.children.map((child) => (child as Text).text)).toEqual(['10', '15']);
  fx.clear();
  expect(over.children).toHaveLength(0);
});

it('lets an elimination interrupt a special announcement and keeps subsequent large cues out of the same slot', () => {
  const callout = vi.fn();
  const hud = Object.assign(Object.create(Hud.prototype), { callout, announcement: 0, announcementPriority: 0 }) as Hud;
  hud.announce('First special', '#ffd23f', 1);
  hud.announce('Second special', '#ffd23f', 1);
  hud.announce('Elimination', '#ff856e', 2);
  hud.announce('Third special', '#ffd23f', 1);
  expect(callout.mock.calls.map(([text]) => text)).toEqual(['First special', 'Elimination']);
});

it('gives both Royale specials compact fighter cues without opening overlapping cutscenes', () => {
  const { game, sim, cutscene, hud } = battle();
  sim.opts.royale = true;
  game.roomLink = {};
  game.juice.enabled = false;
  game.handle(sim.fighters.map((fighter) => ({ type: 'skill', a: fighter.idx, kind: 'special', name: fighter.def.special.name })));
  expect(cutscene.play).not.toHaveBeenCalled();
  expect(hud.skillFired.mock.calls).toEqual([[0, 'special'], [1, 'special']]);
  expect(hud.announce).toHaveBeenCalledTimes(2);
});

it('gives two fighters the same sprite size even when their collision radii differ', () => {
  const sim = new Sim([[ROSTER[7]], [ROSTER[3]]], 42);
  const [tank, support] = sim.fighters;
  expect(tank.def.radius).not.toBe(support.def.radius);
  const views = sim.fighters.map((fighter) => new FighterView(fighter, {} as Fx, new Juice()));
  expect(views.map((view) => view.visualSize)).toEqual([VIS, VIS]);
  for (const view of views) view.root.destroy({ children: true });
});

it('plays a sprite strip with one sprite through frame changes', async () => {
  const art = await import('../src/render/art');
  const lookup = vi.spyOn(art, 'propTex').mockImplementation(name => name === 'first' ? Texture.WHITE : name === 'second' ? Texture.EMPTY : undefined);
  try {
    const over = new Container();
    const fx = new Fx({ generateTexture: () => Texture.EMPTY } as unknown as Renderer, new Container(), over);
    expect(fx.propStrip(['first', 'missing', 'second'], 50, 60, 120, .3, 1, 'over', true)).toBe(true);
    const sprite = over.children[0];
    expect(over.children).toHaveLength(1);
    fx.update(.25, 0);
    expect(over.children).toEqual([sprite]);
    expect(sprite).toHaveProperty('texture', Texture.WHITE);
    fx.update(.17, .17);
    expect(sprite).toHaveProperty('texture', Texture.WHITE);
    fx.update(.05, .05);
    expect(over.children[0]).toHaveProperty('texture', Texture.EMPTY);
    fx.update(.09, .09);
    expect(over.children).toHaveLength(0);
  } finally {
    lookup.mockRestore();
  }
});
