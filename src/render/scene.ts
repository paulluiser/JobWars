import { groundDepth } from './depthOrder';
import { redoCueName, redoKitKey } from './redoKit';
import { ACTIVE_HAZARD_ART, skillArtKey } from './skillSheet';
import { COMBAT_PACE, DT } from '../sim/constants';
import { GORILLA_SLAM_TIME, SSR_ACTOR } from '../sim/kitsSsr';
import { Application, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { arenaArt, fighterArtPending, heroTextureSources, loadSharedArt, loadSkillArt, propTex, sharedTextureSources, warmArena, type ArenaArt } from './art';
import { TextureWarmer, warmShaders, warmText } from './warm';
import { DEFAULT_ARENA, isArenaId, type ArenaId } from '../data/arenas';
import { DEPTH } from './depth';
import { drawArenaFeatures, ArenaFeatureSprites } from './arenaFeatures';
import { ARENA_W, TAG_SCALE } from '../sim/constants';
import { TOOLS } from '../data/cardFamilies';
import type { Sim } from '../sim/sim';
import type { BattleSide, Fighter, Hazard, SimEvent } from '../sim/types';
import { FighterView, ROYALE_FIGHTER_SCALE, TEAM_COLORS, VIS } from './fighterView';
import { Fx, FONT } from './fx';
import type { Juice } from './juice';

/** stand-in colours for device bodies until the painted device art exists */
const DEVICE_TINT: Record<string, number> = {
  offense: 0xe0644b, defense: 0x5b8fd9, sustain: 0x52b56a, mobility: 0x3fb5a8, tempo: 0x9a6ad6, control: 0xf0c23a, team: 0xf08a3a,
};

export type Layout = 'landscape' | 'portrait';

/**
 * Logical canvas size and the screen rect the arena must fit into (HUD lives outside it).
 * Portrait is 1080 wide and as tall as the device allows (9:16 up to ~9:19.5 phones).
 */
export function layoutDims(layout: Layout, portraitH = 1920) {
  if (layout === 'landscape') return { w: 1920, h: 1080, arena: { x: 470, y: 140, w: 980, h: 835 } }; // y clears the round clock
  const h = Math.round(portraitH);
  // top inset clears the ID cards and the round clock above them
  return { w: 1080, h, arena: { x: 30, y: 390, w: 1020, h: h - 390 - 270 } };
}

/** Portrait logical height for a viewport of this shape. */
export function portraitHeightFor(vw: number, vh: number) {
  return Math.max(1920, Math.min(2340, (1080 * vh) / Math.max(1, vw)));
}

const WALL_H = 110;
// Projected adult silhouette lengths relative to Calder's 154px idle at normal duel scale.
const ANIMAL_SIZE: Record<string, number> = { rhino: 312, gorilla: 177, macaw: 104 };

const DOG_KIT_POSE: Record<string, string> = {
  flinch: 'hit', lunge: 'attack-strike', anticipate: 'attack-ready', brace: 'attack-recover',
};

const KIT_HAZARD_ART: Partial<Record<Sim['hazards'][number]['kind'], [name: string, size: number, floor?: boolean]>> = {
  'sr-decoy': ['decoy', 118], 'sr-steam': ['quench-steam', 0, true], 'sr-skeleton': ['full-skeleton', 132],
  'sr-banner': ['royal-banner', 112],
  bloom: ['bloom-pickup', 60], greenhouse: ['greenhouse-bed-decal', 0, true],
  'survey-stake': ['survey-stake', 52], speaker: ['speaker', 74],
  'ssr2-snare': ['snare-trap', 0, true], 'ssr2-rubble': ['crumbling-floor-rings', 0, true],
  'ssr2-blocks': ['marble-blocks', 0, true], 'ssr2-tile': ['infection-floor-tiles', 0, true],
  'ssr2-bot': ['bolt-idle-1', 68], 'ssr2-wheel': ['roulette-wheel-floor-decal', 0, true],
};

type SsrLayer = Extract<SimEvent, { type: 'ssr-layer' }>;

/** Pixi scene: square arena (a box the fighters bounce around in), y-sorted entities, camera. */
export class Scene {
  app!: Application;
  world = new Container();
  private floor = new Container();
  private lunarBackdrop?: Container;
  private lunarFade = 0;
  private viewedBattlefield = 0;
  private arena?: ArenaArt;

  private entities = new Container();
  private overFx = new Container();
  private ssrBack = new Container();
  private ssrLayers: { cue: SsrLayer; sprite?: Sprite }[] = [];
  private groundLayer!: Container;
  private terrainFloor = new Graphics();
  private terrainAir = new Graphics();
  private terrainSprites = new ArenaFeatureSprites();
  private reachRings = TEAM_COLORS.map(() => ({ ring: new Graphics(), opacity: 0, radius: 0, inRange: false }));
  fx!: Fx;
  private warmer!: TextureWarmer;
  /** hero art still loading for the current fighters (see warmFighters) */
  private artLoading = 0;
  /** set by the game while no fight is running: large textures may upload now (they'd hitch mid-fight) */
  prefight = true;
  views: FighterView[] = [];
  layout: Layout = 'landscape';
  portraitH = 1920;
  private arenaSize = ARENA_W;
  private camX = ARENA_W / 2;
  private camY = ARENA_W / 2;
  private zoom = 1;
  hudInsets?: { top: number; bottom: number };
  focus: { x: number; y: number; zoomMul: number } | null = null;

  constructor(private juice: Juice) {}

  async init(parent: HTMLElement, layout: Layout, portraitH = 1920, { observeCanvas = true } = {}) {
    this.layout = layout;
    this.portraitH = portraitH;
    const L = layoutDims(layout, portraitH);
    this.app = new Application();
    await this.app.init({
      width: L.w,
      height: L.h,
      background: 0x1b2430,
      antialias: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      autoDensity: false,
    });
    this.app.canvas.id = 'game-canvas';
    parent.prepend(this.app.canvas);
    if (observeCanvas) new ResizeObserver(() => this.fitResolution()).observe(this.app.canvas);
    this.entities.sortableChildren = true;
    this.ssrBack.addChild(this.terrainAir, this.terrainSprites.layer);
    const groundFx = new Container();
    this.groundLayer = groundFx;
    groundFx.addChild(this.terrainFloor);
    for (const { ring } of this.reachRings) {
      ring.visible = false;
      groundFx.addChild(ring);
    }
    this.world.addChild(this.floor, groundFx, this.ssrBack, this.entities, this.overFx);
    this.app.stage.addChild(this.world);
    this.fx = new Fx(this.app.renderer, groundFx, this.overFx);
    this.warmer = new TextureWarmer(this.app.renderer);
    try { warmShaders(this.app.renderer); } catch (e) { console.warn('warm-up: shader pre-compile failed', e); }
    void warmText(this.app.renderer, FONT).catch(() => undefined);
    this.arena = arenaArt();
    this.drawArena();
    this.snapCamera();
  }

  showAttackRange(team: BattleSide, fighter: Fighter | undefined, foe: Fighter | undefined, active: boolean, inRange: boolean, alpha: number, dt: number, reach = fighter?.def.range ?? 0) {
    const cue = this.reachRings[team];
    cue.opacity = fighter ? Math.max(0, Math.min(1, cue.opacity + (active ? 8 : -6) * dt)) : 0;
    const { ring } = cue;
    ring.visible = !!fighter && cue.opacity > 0;
    if (!ring.visible || !fighter) return;

    // Reach is measured from the attacker to the near edge of the opponent.
    const radius = reach + (foe?.def.radius ?? 0);
    if (cue.radius !== radius || cue.inRange !== inRange) {
      cue.radius = radius;
      cue.inRange = inRange;
      const color = team === 0 ? 0xbce8ff : team === 1 ? 0xffb8a1 : TEAM_COLORS[team];
      ring.clear().circle(0, 0, radius).stroke({ color, width: 3, alpha: inRange ? 0.6 : 0.36 });
    }
    ring.position.set(fighter.px + (fighter.x - fighter.px) * alpha, fighter.py + (fighter.y - fighter.py) * alpha);
    ring.alpha = cue.opacity;
  }

  private get arenaPainting() {
    const art = this.arena?.variants?.[this.layout] ?? this.arena;
    return art?.texture === Texture.EMPTY ? undefined : art;
  }

  get arenaId() {
    return this.arena?.name ?? DEFAULT_ARENA;
  }

  setArena(id: ArenaId, prepareArt = true) {
    const art = arenaArt(id) ?? arenaArt();
    if (art !== this.arena) {
      this.arena = art;
      this.drawArena();
      this.snapCamera();
    }
    if (!prepareArt) return;
    const layout = this.layout;
    this.artLoading++;
    void warmArena(id, layout).finally(() => this.artLoading--).then(() => {
      // the arena's interaction sheet (doors, crates, …) is first drawn mid-fight: upload it now
      const sheet = propTex(id + '-interactions');
      if (sheet) this.warmer.add([sheet.source]);
      if (this.arena !== art || this.layout !== layout) return;
      this.drawArena();
      this.snapCamera();
    });
  }

  /**
   * Backing-store resolution: enough for the canvas's real device pixels (never below the 1920-wide design
   * size, at most 2×), no more. Rendering 1920×1080 at the full devicePixelRatio filled up to 2.25× the
   * pixels the screen shows on a typical 125–150 % laptop, which is fill rate a weak GPU can't spare.
   */
  private fitResolution() {
    const canvas = this.app.canvas;
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    const L = layoutDims(this.layout, this.portraitH);
    const shown = Math.max(canvas.clientWidth / L.w, canvas.clientHeight / L.h) * (window.devicePixelRatio || 1);
    // quarter steps, rounded up: no resampling below the screen's pixels and no churn while resizing
    const resolution = Math.min(2, Math.max(1, Math.ceil(shown * 4 - .05) / 4));
    if (Math.abs(resolution - this.app.renderer.resolution) > 1e-3) this.app.renderer.resize(L.w, L.h, resolution);
  }

  setLayout(layout: Layout, portraitH = 1920) {
    if (layout === this.layout && (layout === 'landscape' || Math.round(portraitH) === Math.round(this.portraitH))) return;
    this.layout = layout;
    this.portraitH = portraitH;
    const L = layoutDims(layout, portraitH);
    this.app.renderer.resize(L.w, L.h);
    this.drawArena();
    this.snapCamera();
    this.setArena(isArenaId(this.arenaId) ? this.arenaId : DEFAULT_ARENA);
  }

  /** Zoom + centre that fit the whole box into the layout's arena rect. */
  private fit() {
    const L = layoutDims(this.layout, this.portraitH);
    const art = this.arenaPainting;
    let worldW = this.arenaSize + 90;
    let worldH = this.arenaSize + WALL_H + 70;
    let cx = this.arenaSize / 2;
    let cy = (-WALL_H - 10 + this.arenaSize + 50) / 2;
    if (art) {
      // frame most of the painting (its walls and props), centred on the image
      const W = this.arenaSize / art.floor.w, H = this.arenaSize / art.floor.h;
      worldW = W;
      worldH = H;
      cx = -art.floor.x * W + W / 2;
      cy = -art.floor.y * H + H / 2;
    }
    const full = !!this.arena?.variants?.[this.layout];
    let zoom = full ? Math.max(L.w / worldW, L.h / (worldH * DEPTH.k)) * 1.012
      : Math.min(L.arena.w / worldW, L.arena.h / (worldH * DEPTH.k));
    // portrait phones are taller than the square box: keep it right under the HUD and leave the spare
    // height below it (controls, manual joystick) instead of splitting it into two dead bands
    const ah = full ? L.h : this.layout === 'portrait' ? Math.min(L.arena.h, worldH * DEPTH.k * zoom) : L.arena.h;
    let sy = full ? L.h / 2 : L.arena.y + ah / 2;
    if (this.hudInsets) {
      const top = (this.hudInsets.top + .009) * L.h;
      const bottom = (1 - this.hudInsets.bottom - .009) * L.h;
      if (bottom - top > L.h * .2) {
        // Keep launch poses above the rear edge and leave clearance at the front wall.
        const headroom = 90;
        const front = this.arenaSize + 62;
        zoom = Math.min(zoom, (bottom - top) / ((front + headroom) * DEPTH.k));
        const minY = top + (cy + headroom) * DEPTH.k * zoom;
        const maxY = bottom - (front - cy) * DEPTH.k * zoom;
        sy = Math.max(minY, Math.min(sy, maxY));
      }
    }
    return { zoom, cx, cy, worldW, worldH, aw: full ? L.w : L.arena.w, ah, sx: L.w / 2, sy };
  }

  private snapCamera() {
    const f = this.fit();
    this.camX = f.cx;
    this.camY = f.cy;
    this.zoom = f.zoom;
  }

  /** Painted arena from the art pipeline when there is one, else the drawn placeholder. */
  private drawArena() {
    for (const c of this.floor.removeChildren()) c.destroy();
    this.lunarBackdrop = undefined;
    this.lunarFade = 0;
    const art = this.arenaPainting;
    const full = !!this.arena?.variants?.[this.layout];
    this.app.canvas.parentElement?.classList.toggle('arena-fullscreen', full);
    // painted floor is wider than deep (3/4 view): squash the world instead of stretching the art
    DEPTH.k = art ? Math.max(0.55, Math.min(1, art.floor.h / art.floor.w * art.texture.height / art.texture.width)) : 1;
    if (art) {
      if (full) {
        // Match the viewport with the outer scenery while keeping every floor edge on screen.
        const { w, h } = layoutDims(this.layout, this.portraitH);
        DEPTH.k = h / w * art.floor.h / art.floor.w;
      }
      const pad = 1400;
      const bg = new Graphics().rect(-pad, -pad, this.arenaSize + pad * 2, this.arenaSize + pad * 2).fill(0x2c3a2a);
      // stretch the image so its floor rect (fractions of the image) lands exactly on the sim arena
      const sp = new Sprite(art.texture);
      sp.width = this.arenaSize / art.floor.w;
      sp.height = this.arenaSize / art.floor.h;
      sp.position.set(-art.floor.x * sp.width, -art.floor.y * sp.height);
      this.floor.addChild(bg);
      if (full) {
        // Reflect the outer scenery into the extra viewport space as the HUD framing shifts.
        for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
          if (!dx && !dy) continue;
          const edge = new Sprite(art.texture);
          edge.scale.set(sp.scale.x * (dx ? -1 : 1), sp.scale.y * (dy ? -1 : 1));
          edge.position.set(sp.x + (dx > 0 ? 2 * sp.width : 0), sp.y + (dy > 0 ? 2 * sp.height : 0));
          this.floor.addChild(edge);
        }
      }
      this.floor.addChild(sp);
      return;
    }
    const g = new Graphics();
    const pad = 1400;
    g.rect(-pad, -pad, this.arenaSize + pad * 2, this.arenaSize + pad * 2).fill(0x2c3a2a);
    // grass speckles outside the box
    for (let i = 0; i < 900; i++) {
      const x = -pad + ((i * 7919) % (this.arenaSize + pad * 2));
      const y = -pad + ((i * 104729) % (this.arenaSize + pad * 2));
      if (x > -50 && x < this.arenaSize + 50 && y > -WALL_H - 20 && y < this.arenaSize + 50) continue;
      g.circle(x, y, 3 + (i % 5)).fill({ color: i % 2 ? 0x3d5236 : 0x24301f, alpha: 0.8 });
    }
    // back wall face (3/4 view depth)
    g.rect(-30, -WALL_H, this.arenaSize + 60, WALL_H).fill(0x6b5a4a);
    for (let x = -30; x < this.arenaSize + 30; x += 52) {
      for (let row = 0; row < 3; row++) {
        const off = row % 2 ? 26 : 0;
        g.rect(Math.max(-30, x + off - 24), -WALL_H + 6 + row * 34, 48, 30).fill({ color: (Math.round(x / 52) + row) % 2 ? 0x7d6a57 : 0x74624f });
      }
    }
    g.rect(-36, -WALL_H - 8, this.arenaSize + 72, 12).fill(0x4d3f33);
    // floor: cobblestone tiles
    g.rect(0, 0, this.arenaSize, this.arenaSize).fill(0xc9b28d);
    const ts = 52;
    for (let y = 0; y < this.arenaSize; y += ts) {
      for (let x = 0; x < this.arenaSize; x += ts) {
        const h = ((x * 31 + y * 17) % 7) / 7;
        g.roundRect(x + 3, y + 3, Math.min(ts, this.arenaSize - x) - 6, Math.min(ts, this.arenaSize - y) - 6, 9).fill(h > 0.5 ? 0xd2bc98 : 0xc2a983);
      }
    }
    // centre emblem
    g.circle(this.arenaSize / 2, this.arenaSize / 2, 120).stroke({ width: 7, color: 0xa88f6a, alpha: 0.6 });
    g.circle(this.arenaSize / 2, this.arenaSize / 2, 88).stroke({ width: 3, color: 0xa88f6a, alpha: 0.5 });
    // side walls and front lip (the box)
    g.rect(-30, this.arenaSize, this.arenaSize + 60, 34).fill(0x5a4a3c);
    g.rect(-30, -4, 30, this.arenaSize + 38).fill(0x5a4a3c);
    g.rect(this.arenaSize, -4, 30, this.arenaSize + 38).fill(0x5a4a3c);
    g.rect(-30, this.arenaSize + 26, this.arenaSize + 60, 8).fill({ color: 0x000000, alpha: 0.25 });
    // props outside the box
    const crate = (x: number, y: number) =>
      g.roundRect(x, y, 56, 50, 6).fill(0x9a6b3f).stroke({ width: 4, color: 0x2a1d14 }).moveTo(x + 4, y + 4).lineTo(x + 52, y + 46).stroke({ width: 3, color: 0x6e4a2a });
    const barrel = (x: number, y: number) => g.ellipse(x, y, 24, 30).fill(0x7c5330).stroke({ width: 4, color: 0x2a1d14 }).rect(x - 24, y - 8, 48, 6).fill(0x4a4a50);
    crate(-120, 30); crate(-112, 96); barrel(-70, this.arenaSize - 60);
    crate(this.arenaSize + 64, this.arenaSize - 90); barrel(this.arenaSize + 84, 80); barrel(this.arenaSize + 134, 130);
    this.floor.addChild(g);
  }

  setFighters(sim: Sim, prepareArt = true) {
    if (this.arenaSize !== sim.arenaSize) {
      this.arenaSize = sim.arenaSize;
      this.drawArena();
    }
    for (const v of this.views) v.root.destroy({ children: true });
    for (const cue of this.reachRings) {
      cue.opacity = 0;
      cue.ring.visible = false;
    }
    const tag = sim.fighters.some((fighter, i, fighters) => fighter.team === fighters[i - 1]?.team);
    const size = sim.opts.royale ? ROYALE_FIGHTER_SCALE : tag ? TAG_SCALE : 1;
    this.views = sim.fighters.map((f) => new FighterView(f, this.fx, this.juice, size));
    for (const v of this.views) this.entities.addChild(v.root);
    if (prepareArt) this.warmFighters(sim, size);
    else this.warmer.reset();
    this.fx.clear();
    for (const { sprite } of this.ssrLayers) sprite?.destroy();
    this.ssrLayers = [];
    for (const g of this.hazardViews.values()) g.destroy();
    this.hazardViews.clear();
    for (const sp of this.hazardProps.values()) sp.destroy();
    this.hazardProps.clear();
    this.hazardTrails.clear();
    this.focus = null;
    this.viewedBattlefield = 0;
    this.snapCamera();
  }

  /**
   * Upload this fight's textures during the VS splash instead of on first use mid-fight: what's loaded now
   * first, then each hero's skill and effect sheets as they arrive, then the shared hazard and card props.
   */
  private warmFighters(sim: Sim, size: number) {
    const views = this.views;
    const ids = [...new Set(sim.fighters.map(f => f.def.id))];
    this.warmer.reset();
    for (const id of ids) this.warmer.add(heroTextureSources(id), true);
    this.artLoading++;
    const fighters = ids.map(async id => {
      const pending = fighterArtPending(id);
      try { await loadSkillArt(id); } catch { return; }
      if (this.views !== views) return;
      this.warmer.add(heroTextureSources(id), true);
      if (!pending) return;
      // FighterView builds its rig once. Swap out provisional rigs when their real sheets arrive.
      for (const [index, view] of views.entries()) {
        if (view.f.def.id !== id) continue;
        const replacement = new FighterView(view.f, this.fx, this.juice, size);
        this.entities.addChildAt(replacement.root, this.entities.getChildIndex(view.root));
        view.root.destroy({ children: true });
        views[index] = replacement;
      }
    });
    void Promise.all([...fighters, loadSharedArt()]).then(() => {
      if (this.views === views) this.warmer.add(sharedTextureSources());
    }).finally(() => this.artLoading--);
  }

  /** The current fight's art is still loading or waiting to be uploaded to the GPU. */
  get warming() {
    return this.artLoading > 0 || this.warmer.pending > 0;
  }

  private hazardViews = new Map<number, Graphics>();
  private hazardProps = new Map<number, Sprite>();
  /** Gacha device launch points as last drawn (turret muzzles, follower bodies), by hazard id */
  private deviceMuzzles = new Map<number, { owner: number; tool: number; gx: number; gy: number; x: number; y: number; follow?: boolean }>();
  private turretKicks = new Map<number, { volleys: number; at: number }>();

  /**
   * Where a Gacha device's shot leaves from, as drawn: the muzzle of the owner's turret standing at
   * (x, y), or the owner's follower for that tool. Undefined when that device isn't on screen.
   */
  deviceMuzzle(owner: number, tool: number, x: number, y: number) {
    let found: { x: number; y: number } | undefined;
    let best = 48;
    for (const m of this.deviceMuzzles.values()) {
      if (m.owner !== owner || m.tool !== tool) continue;
      const d = m.follow ? 0 : Math.hypot(m.gx - x, m.gy - y);
      if (d <= best) { found = m; best = d; }
    }
    return found && { x: found.x, y: found.y };
  }

  /** Mack's walls as drawn: end caps and middle span along the wall's axis, by hazard id */
  private wallViews = new Map<number, { axis: number; parts: Sprite[]; lost: number }>();
  private wallPieces = new Map<Texture, Texture[]>();

  /**
   * Mack's wall stands across the line between him and his rival (as it was when he raised it). The painted wall is
   * cut into a left cap, a middle span and a right cap laid along that axis: face-on it reads as the whole painting,
   * turned toward the camera the pieces foreshorten and stack in depth. As its time runs out it crumbles, a cap at a
   * time. False when the kit art isn't loaded.
   */
  private segmentedWall(h: Hazard, sim: Sim, key: string, sink: number, alpha: number) {
    const tex = propTex(key);
    if (!tex) return false;
    let pieces = this.wallPieces.get(tex);
    if (!pieces) {
      const { x, y, width, height } = tex.frame;
      const cuts = [0, .24, .76, 1];
      pieces = cuts.slice(0, 3).map((from, i) => new Texture({
        source: tex.source, frame: new Rectangle(x + Math.round(width * from), y, Math.round(width * (cuts[i + 1] - from)), height),
      }));
      this.wallPieces.set(tex, pieces);
    }
    let view = this.wallViews.get(h.id);
    if (!view) {
      const o = sim.fighters[h.owner], foe = sim.foeOf(o);
      const facing = foe ? Math.atan2(foe.y - o.y, foe.x - o.x) : 0;
      view = { axis: facing + Math.PI / 2, parts: pieces.map(piece => { const sp = new Sprite(piece); this.entities.addChild(sp); return sp; }), lost: 0 };
      this.wallViews.set(h.id, view);
    }
    const length = 2 * h.r + 30;
    const cos = Math.cos(view.axis), sin = Math.sin(view.axis);
    // screen-left end first, so the left cap is always on the left
    const dir = cos < 0 || (cos === 0 && sin < 0) ? -1 : 1;
    const k = length / tex.frame.width;
    const squeeze = Math.max(.34, Math.abs(cos));
    // crumbling: the last 40% of its time takes the caps off one by one
    const left = 1 - h.age / h.life;
    const lost = left < .14 ? 2 : left < .28 ? 1 : 0;
    let start = -length / 2;
    view.parts.forEach((sp, i) => {
      const span = (sp.texture.frame.width / tex.frame.width) * length;
      const s = (start + span / 2) * dir;
      start += span;
      const gone = (i === 2 && lost >= 1) || (i === 0 && lost >= 2);
      const px = h.x + cos * s, py = h.y + sin * s;
      if (gone && sp.visible && h.age > .3) this.fx.shards(px, py - 30, 0xb5553a, 7);
      sp.visible = !gone;
      sp.anchor.set(.5, .85);
      sp.scale.set(k * squeeze, k / DEPTH.k);
      sp.position.set(px, py + sink);
      sp.alpha = alpha;
      // a crumbling wall shudders
      if (lost) sp.x += Math.sin(this.time * 40 + i) * 1.2;
      sp.zIndex = groundDepth(py, 8 + h.id % 8);
    });
    view.lost = lost;
    return true;
  }

  /**
   * The barrel tip of Joe's own turret standing at ground (x, y), as drawn: the painted turret faces its target, its
   * barrel sits in the upper front of the sprite. Undefined when the turret isn't drawn.
   */
  heroTurretMuzzle(sim: Sim, owner: number, x: number, y: number) {
    const h = sim.hazards.find(h => h.kind === 'turret' && !h.data.device && h.owner === owner && Math.hypot(h.x - x, h.y - y) < 40);
    const sp = h && this.hazardProps.get(h.id);
    if (!h || !sp?.parent) {
      return h && { x: h.x, y: h.y - 30 * DEPTH.k };
    }
    const facing = Math.sign(sp.scale.x) || 1;
    return { x: sp.x + facing * sp.width * .44, y: sp.y - sp.height * .42 };
  }

  /**
   * Painted body for a hazard (from the props sheet), standing on (x, y) at `size` px wide,
   * upright on the squashed floor. Returns false when there's no art, so the shape fallback draws.
   */
  private propFor(h: { id: number; kind: string }, name: string, x: number, y: number, size: number, layer: Container, o: { rot?: number; alpha?: number; anchorY?: number; scale?: number; groundY?: number } = {}) {
    const tex = propTex(name);
    if (!tex) return false;
    let sp = this.hazardProps.get(h.id);
    if (!sp) {
      sp = new Sprite(tex);
      this.hazardProps.set(h.id, sp);
      layer.addChild(sp);
    }
    if (sp.parent !== layer) layer.addChild(sp);
    if (sp.texture !== tex) sp.texture = tex;
    sp.anchor.set(0.5, o.anchorY ?? 0.85);
    const k = (size / Math.max(tex.width, tex.height)) * (o.scale ?? 1);
    sp.scale.set(k, k / DEPTH.k);
    sp.visible = true;
    sp.position.set(x, y);
    sp.rotation = o.rot ?? 0;
    sp.alpha = o.alpha ?? 1;
    sp.zIndex = groundDepth(o.groundY ?? y, 8 + h.id % 8);
    return true;
  }
  private time = 0;

  cueSsrLayer(cue: SsrLayer) {
    this.ssrLayers.push({ cue });
  }

  private drawSsrLayers(sim: Sim, alpha: number) {
    // fighters' feet blended between ticks, as their sprites are drawn
    const at = (f: Fighter) => ({ x: f.px + (f.x - f.px) * alpha, y: f.py + (f.y - f.py) * alpha });
    this.ssrLayers = this.ssrLayers.filter(layer => {
      const { cue } = layer;
      const a = sim.fighters[cue.a], b = sim.fighters[cue.b];
      // progress at the blended moment between the last two ticks, so thrown props glide instead of stepping
      const p = Math.max(0, ((cue.sequence ? sim.tick * DT : sim.t) - (1 - alpha) * DT - cue.at) / cue.duration);
      const oldSuggestion = cue.prop === 'suggestion' && cue.duration === 5 &&
        (a.kit.ssrMarked !== cue.b || (a.kit.ssrMarkedUntil ?? 0) <= sim.t);
      if (p >= 1 || oldSuggestion || sim.battlefield(a) !== this.viewedBattlefield) {
        layer.sprite?.destroy();
        return false;
      }
      const texture = propTex(skillArtKey(a.def.id, cue.prop)) ?? propTex(redoKitKey(a.def.id, redoCueName(cue.prop)));
      if (!texture) return true;
      if (!layer.sprite) {
        layer.sprite = new Sprite(texture);
        (cue.layer === 'front' ? this.overFx : cue.layer === 'back' ? this.ssrBack : this.groundLayer).addChild(layer.sprite);
      }
      const sprite = layer.sprite;
      const tether = cue.prop === 'tether';
      const blade = cue.prop === 'cleaver' || cue.prop === 'boning-knife';
      const trajectory = cue.follow && blade && cue.a !== cue.b;
      const head = this.views[b.idx].point('head');
      const pa = at(a), pb = at(b);
      let x = cue.follow ? pb.x : cue.x;
      let y = cue.follow ? head.y + (cue.duration === 5 ? -17 : 34) / DEPTH.k - (b.kit.ssrLift ?? 0) : cue.y;
      let angle = cue.angle ?? 0, width = cue.width;
      if (tether) {
        const from = this.views[a.idx].point('attack');
        const to = this.views[b.idx].point('chest');
        x = (from.x + to.x) * .5;
        y = (from.y + to.y) * .5;
        angle = Math.atan2((to.y - from.y) * DEPTH.k, to.x - from.x);
        width = Math.hypot(to.x - from.x, (to.y - from.y) * DEPTH.k);
      } else if (trajectory) {
        const returning = (Math.cos(angle) < 0) !== (b.x < a.x);
        const progress = returning ? 1 - p : p;
        x = pa.x + (pb.x - pa.x) * progress;
        y = pa.y + (pb.y - pa.y) * progress - (55 + Math.sin(p * Math.PI) * 38) / DEPTH.k;
        angle += p * Math.PI * 3;
      } else if (cue.prop === 'worker-cluster' || cue.prop === 'queen') {
        x += Math.sin(p * Math.PI * 2 + angle * 3) * 28 * p;
        y -= (24 + 68 * p) / DEPTH.k;
        angle *= 1 + p;
      } else if (!cue.follow && cue.layer !== 'ground' && !texture.defaultAnchor?.y) {
        y -= 24 / DEPTH.k;
      }
      const expand = cue.prop === 'pressure-ring' ? .52 + .48 * p : Math.min(1, .75 + p * 2.5);
      const animal = ANIMAL_SIZE[cue.prop.split('-')[0]];
      const size = animal ? animal * this.views[a.idx].visualSize / VIS : cue.size;
      const scale = size * (animal ? 1 : expand) / Math.max(texture.width, texture.height);
      const facing = animal && Math.cos(angle) < 0 ? -1 : 1;
      sprite.anchor.set(width && !tether ? 0 : .5, tether || trajectory ? .5 : texture.defaultAnchor?.y ?? .5);
      sprite.scale.set(width ? width / texture.width : scale * facing, cue.layer === 'ground' ? scale : scale / DEPTH.k);
      sprite.position.set(x, y);
      sprite.rotation = animal ? 0 : angle;
      sprite.alpha = .94 * Math.min(1, (1 - p) * 5);
      return true;
    });
  }

  /** render-side position history per hazard: moving hazards blend between ticks like the fighters do */
  private hazardTrails = new Map<number, { tick: number; x: number; y: number; px: number; py: number; view: Hazard }>();

  /**
   * The hazard as drawn this frame: a view onto the live sim object whose x/y are blended between the last
   * two ticks. Sim state stays untouched; everything else (age, data, …) reads through to the hazard.
   * Without this, thrown and flying hazards step at the sim rate (48 Hz) and judder on a 60–144 Hz screen.
   */
  private blendHazard(h: Hazard, tick: number, alpha: number) {
    let trail = this.hazardTrails.get(h.id);
    if (!trail) {
      trail = { tick, x: h.x, y: h.y, px: h.x, py: h.y, view: Object.create(h) as Hazard };
      this.hazardTrails.set(h.id, trail);
    } else if (trail.tick !== tick) {
      // a teleport (or a long gap) snaps instead of sliding across the arena
      const snap = tick - trail.tick > 4 || Math.abs(h.x - trail.x) + Math.abs(h.y - trail.y) > 160;
      trail.px = snap ? h.x : trail.x;
      trail.py = snap ? h.y : trail.y;
      trail.x = h.x;
      trail.y = h.y;
      trail.tick = tick;
    }
    const view = trail.view;
    view.x = trail.px + (h.x - trail.px) * alpha;
    view.y = trail.py + (h.y - trail.py) * alpha;
    return view;
  }

  /** Traps on the floor, hooks in flight (sim state, positions blended between ticks). */
  private drawHazards(sim: Sim, alpha: number) {
    const live = new Set<number>();
    for (const hazard of sim.hazards) {
      if (sim.hazardBattlefield(hazard) !== this.viewedBattlefield) continue;
      const h = this.blendHazard(hazard, sim.tick, alpha);
      live.add(h.id);
      let g = this.hazardViews.get(h.id);
      if (!g) {
        g = new Graphics();
        this.hazardViews.set(h.id, g);
        const layer = h.data.device ? (h.kind === 'zone' ? this.groundLayer : this.entities) : ['trap', 'crop', 'gem', 'pipe', 'zone', 'beam', 'puppet', 'pursuit-drone', 'stellar-core', 'gravity-well', 'sr-weather', 'sr-remedy', 'sr-fossil', 'sr-bulldog', 'scientist-monster', 'sr-orbit', 'sr-steam', 'sr-banner', 'blueprint', 'bloom', 'greenhouse', 'clock-face', 'scent', 'survey-stake', 'map-pin', 'beacon'].includes(h.kind) ? this.groundLayer : ['wall', 'turret', 'signal-post', 'customs-gate', 'speaker', 'sr-decoy', 'sr-skeleton'].includes(h.kind) ? this.entities : this.overFx;
        layer.addChild(g);
      }
      g.clear();
      const previousProp = this.hazardProps.get(h.id);
      if (previousProp) previousProp.visible = false;
      if (h.data.device) {
        this.drawDevice(g, h, sim);
        continue;
      }
      if (h.kind === 'trap') {
        // drop in with a bounce, charge up while arming, then crackle and blink while live
        const ARM = 0.6;
        const armed = h.age >= ARM;
        const pop = h.age < 0.25 ? 1 + Math.sin((h.age / 0.25) * Math.PI) * 0.35 : 1;
        const lift = h.age < 0.15 ? (1 - h.age / 0.15) * 40 : 0;
        const blink = armed && Math.sin(this.time * 14) > 0;
        const k = 1 / DEPTH.k; // keep the box upright on the squashed floor
        // two armed traps of the same Electrician are joined by a crackling live wire
        const mate = armed && sim.hazards.find((o) => o.id !== h.id && o.owner === h.owner && o.kind === 'trap' && !o.dead && o.age >= ARM);
        if (mate && h.id < mate.id) {
          const jit = Math.sin(this.time * 40 + h.id) * 4;
          g.moveTo(h.x, h.y).lineTo((h.x + mate.x) / 2, (h.y + mate.y) / 2 + jit).lineTo(mate.x, mate.y)
            .stroke({ width: 3, color: 0xfff27a, alpha: .55 + .35 * Math.abs(Math.sin(this.time * 23)) });
        }
        if (armed) {
          const pulse = (this.time * 1.6) % 1;
          g.ellipse(h.x, h.y, h.r * (0.6 + pulse * 0.6), h.r * 0.4 * (0.6 + pulse * 0.6) * k).stroke({ width: 3, color: 0xfff27a, alpha: 0.7 * (1 - pulse) });
        } else {
          g.arc(h.x, h.y, h.r * 0.8, -Math.PI / 2, -Math.PI / 2 + (h.age / ARM) * Math.PI * 2).stroke({ width: 4, color: 0xfff27a, alpha: 0.6 });
        }
        g.ellipse(h.x, h.y + 2, 20 * pop, 7 * pop * k).fill({ color: 0x000000, alpha: 0.25 });
        const bx = h.x, by = h.y - lift;
        const key = skillArtKey(sim.fighters[h.owner].def.id, 'active-effect');
        if (this.propFor(h, propTex(key) ? key : 'trap', bx, by, 56 * pop, this.groundLayer, { alpha: h.life - h.age < 1.5 && Math.sin(this.time * 20) > 0 ? 0.5 : 1 })) {
          if (armed && Math.random() < 0.12) this.fx.sparkle(bx + (Math.random() - 0.5) * 30, by - 20 * k, 0xfff27a);
          continue;
        }
        g.roundRect(bx - 18 * pop, by - 24 * pop * k, 36 * pop, 26 * pop * k, 4).fill(0xf5c518).stroke({ width: 3, color: 0x2a1d14 });
        g.poly([bx - 4, by - 20 * k, bx - 10, by - 10 * k, bx - 2, by - 10 * k, bx - 6, by - 2 * k]).stroke({ width: 3, color: 0x2a1d14 });
        g.circle(bx + 10, by - 16 * k, 4).fill(blink ? 0xff3b30 : 0x6a1f1f);
        if (armed && this.fx && Math.random() < 0.12) this.fx.sparkle(bx + (Math.random() - 0.5) * 30, by - 20 * k, 0xfff27a);
        g.alpha = h.life - h.age < 1.5 && Math.sin(this.time * 20) > 0 ? 0.5 : 1;
      } else if (h.kind !== 'hook') {
        this.drawHazard(g, h, sim);
      } else if (h.kind === 'hook') {
        // line from the rod's real tip, sagging, to a spinning hook
        const tip = this.views[h.owner]?.point('tip') ?? { x: h.x, y: h.y };
        const hy = h.y - 50 / DEPTH.k;
        const mx = (tip.x + h.x) / 2, my = (tip.y + hy) / 2 + 30 * (1 - Math.min(1, h.age / 0.3));
        g.moveTo(tip.x, tip.y).quadraticCurveTo(mx, my, h.x, hy).stroke({ width: 2, color: 0xffffff, alpha: 0.9 });
        const a = this.time * 18;
        const hook = skillArtKey(sim.fighters[h.owner].def.id, 'hook-lure');
        const opts = { rot: Math.atan2(h.vy * DEPTH.k, h.vx), anchorY: .5 };
        if (this.propFor(h, hook, h.x, hy, 40, this.overFx, opts) || this.propFor(h, 'hook', h.x, hy, 40, this.overFx, opts)) continue;
        g.circle(h.x, hy, 9).stroke({ width: 4, color: 0x9aa3ad });
        g.moveTo(h.x + Math.cos(a) * 9, hy + Math.sin(a) * 9).lineTo(h.x + Math.cos(a) * 16, hy + Math.sin(a) * 16).stroke({ width: 4, color: 0xdfe6ee });
      }
    }
    for (const [id, g] of this.hazardViews) {
      if (!live.has(id)) {
        g.destroy();
        this.hazardViews.delete(id);
      }
    }
    for (const [id, sp] of this.hazardProps) {
      if (!live.has(id)) {
        sp.destroy();
        this.hazardProps.delete(id);
      }
    }
    for (const id of this.hazardTrails.keys()) if (!live.has(id)) this.hazardTrails.delete(id);
    for (const id of this.deviceMuzzles.keys()) if (!live.has(id)) this.deviceMuzzles.delete(id);
    for (const id of this.turretKicks.keys()) if (!live.has(id)) this.turretKicks.delete(id);
    for (const [id, view] of this.wallViews) {
      if (live.has(id)) continue;
      for (const sp of view.parts) sp.destroy();
      this.wallViews.delete(id);
    }
  }

  /**
   * Gacha devices. Every tool has four looks (levels 1–3 and its evolution), painted as `g2-<tool>-<n>`;
   * until that art exists a code-drawn stand-in grows with the level and gains a gold rim when evolved.
   * Followers hover behind the fighter's shoulder; nothing is ever attached to the fighter's rig.
   */
  private drawDevice(g: Graphics, h: Sim['hazards'][number], sim: Sim) {
    const k = 1 / DEPTH.k;
    const t = this.time;
    const INK = 0x2a1d14, GOLD = 0xffd23f;
    const tool = TOOLS[(h.data.tool ?? 1) - 1];
    const level = Math.max(1, Math.min(4, h.data.level ?? 1));
    const evo = level === 4;
    // each level and the evolution grow visibly; with 4+ fighters (Tag, Royale) devices shrink and quieten
    // so up to 3 tools per fighter never bury the fighters, telegraphs and hits
    const crowd = sim.fighters.length > 2;
    const size = (evo ? 1.4 : 1 + (level - 1) * .14) * (crowd ? 1.05 : 1.25);
    const quiet = crowd ? .72 : .88; // persistent followers sit back; attacks and warnings stay full strength
    const owner = sim.fighters[h.owner];
    const team = TEAM_COLORS[owner.team];
    const tint = DEVICE_TINT[tool?.attribute ?? 'offense'] ?? 0xe0644b;
    const key = `g2-${tool?.id}-${level}`;
    const lasting = h.life > 1e6;
    const fade = Math.min(1, h.age / .25) * (lasting ? 1 : Math.min(1, (h.life - h.age) / .4));
    g.alpha = 1;
    const pips = (x: number, y: number) => {
      if (evo) return;
      for (let i = 0; i < level; i++) g.circle(x + (i - (level - 1) / 2) * 7, y, 2.4).fill(GOLD).stroke({ width: 1, color: INK });
    };
    switch (h.kind) {
      case 'device-follow': {
        const index = Math.max(0, owner.devices?.findIndex((d) => d.tool === h.data.tool) ?? 0);
        const dx = [-44, 44, 0, -22, 22][index % 5];
        const lift = [58, 58, 84, 74, 74][index % 5] + Math.sin(t * 3 + h.id) * 4;
        const x = h.x + dx, y = h.y - lift * k;
        this.deviceMuzzles.set(h.id, { owner: h.owner, tool: h.data.tool, gx: x, gy: y, x, y, follow: true });
        g.ellipse(x, h.y, 12 * size, 5 * size).fill({ color: 0x000000, alpha: .12 });
        if (evo) g.circle(x, y, 17 * size).stroke({ width: 2, color: GOLD, alpha: (.3 + .15 * Math.sin(t * 5)) * quiet });
        g.zIndex = groundDepth(owner.y, -2);
        if (this.propFor(h, key, x, y, 40 * size, this.entities, { anchorY: .5, alpha: fade * quiet })) {
          this.hazardProps.get(h.id)!.zIndex = groundDepth(owner.y, -1); // always behind its fighter
          break;
        }
        g.alpha = quiet;
        g.circle(x, y, 11 * size).fill(tint).stroke({ width: evo ? 3.5 : 2.5, color: evo ? GOLD : INK });
        g.circle(x - 3 * size, y - 3 * size, 3 * size).fill({ color: 0xffffff, alpha: .55 });
        pips(x, y + 16 * size);
        break;
      }
      case 'turret': {
        // aim at the rival the sim will shoot: the nearest targetable one to the turret (not the owner's target)
        let foe: Fighter | undefined;
        let best = Infinity;
        for (const enemy of sim.enemiesOf(owner)) {
          const d = Math.hypot(enemy.x - h.x, enemy.y - h.y);
          if (!sim.untargetable(enemy) && d < best) { foe = enemy; best = d; }
        }
        const aimX = foe ? foe.x - h.x : 1;
        const flipX = aimX < 0 ? -1 : 1;
        // no painted aim frames yet: pitch the whole turret a little toward the rival (screen space)
        const pitch = foe ? Math.max(-.3, Math.min(.3, Math.atan2((foe.y - h.y) * DEPTH.k - 30, Math.abs(aimX) + 1))) : 0;
        // recoil kick on every volley (the sim counts volleys in h.data.volleys)
        const volleys = h.data.volleys ?? 0;
        const kick = this.turretKicks.get(h.id);
        if (!kick || kick.volleys !== volleys) this.turretKicks.set(h.id, { volleys, at: kick || volleys ? this.time : -1 });
        const recoil = Math.max(0, 1 - (this.time - (this.turretKicks.get(h.id)!.at)) / .18);
        const x = h.x - flipX * recoil * 6;
        // a turret is a real standing object (and the source of the nails): plain depth order, so a fighter
        // standing on it never hides it completely
        g.ellipse(h.x, h.y, 22 * size, 9 * size).fill({ color: 0x000000, alpha: .22 }).stroke({ width: 2, color: team, alpha: .5 });
        g.zIndex = groundDepth(h.y, 8 + h.id % 8);
        const painted = propTex(key) ? key : propTex('turret') ? 'turret' : undefined;
        if (painted && this.propFor(h, painted, x, h.y, (painted === key ? 50 : 46) * size * (1 + recoil * .05), this.entities, { alpha: fade })) {
          const sp = this.hazardProps.get(h.id)!;
          // the evolution's barrels face left in its painting; the other looks face right
          const facesLeft = painted === key && level === 4;
          const sx = Math.abs(sp.scale.x) * flipX * (facesLeft ? -1 : 1);
          sp.scale.x = sx;
          sp.rotation = pitch * flipX;
          // muzzle (texture fraction) as painted, carried through the sprite transform into world space
          const [u, v] = painted !== key ? [.97, .38] : ([[.97, .38], [.97, .37], [.92, .42], [.03, .38]] as const)[level - 1];
          const lx = (u - .5) * sp.texture.width * sx, ly = (v - .85) * sp.texture.height * sp.scale.y;
          const c = Math.cos(sp.rotation), s = Math.sin(sp.rotation);
          this.deviceMuzzles.set(h.id, { owner: h.owner, tool: h.data.tool, gx: h.x, gy: h.y, x: x + c * lx - s * ly, y: h.y + s * lx + c * ly });
          break;
        }
        const barrel = { x: h.x + flipX * 18 * size, y: h.y - 28 * k + pitch * 18 * size };
        g.rect(h.x - 4, h.y - 24 * k, 8, 24 * k).fill(0x5b7083).stroke({ width: 2, color: INK });
        g.moveTo(h.x, h.y - 28 * k).lineTo(barrel.x, barrel.y).stroke({ width: 6, color: INK });
        g.circle(h.x, h.y - 28 * k, 12 * size).fill(evo ? GOLD : 0x9aa3ad).stroke({ width: 3, color: INK });
        this.deviceMuzzles.set(h.id, { owner: h.owner, tool: h.data.tool, gx: h.x, gy: h.y, ...barrel });
        pips(h.x, h.y + 10);
        break;
      }
      case 'med-kit': {
        const pulse = (t * 1.2 + h.id * .1) % 1;
        g.ellipse(h.x, h.y, h.r * (.6 + pulse * .5), h.r * .4 * (.6 + pulse * .5)).stroke({ width: 2, color: 0x52b56a, alpha: .6 * (1 - pulse) * fade });
        if (evo) g.ellipse(h.x, h.y, h.r, h.r * .45).fill({ color: 0x52b56a, alpha: .16 * fade }).stroke({ width: 2.5, color: GOLD, alpha: .7 * fade });
        g.zIndex = groundDepth(h.y - 30, 8 + h.id % 8);
        if (this.propFor(h, key, h.x, h.y, 40 * size, this.entities, { alpha: fade, groundY: h.y - 30 })) break;
        g.roundRect(h.x - 13 * size, h.y - 18 * size * k, 26 * size, 18 * size * k, 4).fill(0xffffff).stroke({ width: 2.5, color: evo ? GOLD : INK });
        g.rect(h.x - 2.5, h.y - 15 * size * k, 5, 12 * size * k).fill(0xe63946);
        g.rect(h.x - 7, h.y - 11 * size * k, 14, 4 * k).fill(0xe63946);
        break;
      }
      case 'wet-sign': {
        g.ellipse(h.x, h.y, h.r, h.r * .42).fill({ color: 0x6fc3ff, alpha: .22 * fade }).stroke({ width: 2, color: 0x9fd8ff, alpha: .55 * fade });
        g.zIndex = groundDepth(h.y - 30, 8 + h.id % 8);
        if (this.propFor(h, key, h.x, h.y, 40 * size, this.entities, { alpha: fade, groundY: h.y - 30 })) break;
        g.poly([h.x, h.y - 34 * size * k, h.x - 13 * size, h.y, h.x + 13 * size, h.y]).fill(0xffd60a).stroke({ width: 2.5, color: evo ? GOLD : INK });
        g.rect(h.x - 1.5, h.y - 24 * size * k, 3, 10 * k).fill(INK);
        break;
      }
      case 'zone': {
        const wob = 1 + Math.sin(t * 4 + h.id) * .02;
        g.ellipse(h.x, h.y, h.r * wob, h.r * .45 * wob).fill({ color: 0xffd60a, alpha: .12 * fade })
          .stroke({ width: 4, color: evo ? GOLD : 0xffd60a, alpha: .75 * fade });
        // caution stripes around the ring
        for (let i = 0; i < 16; i += 2) {
          const a0 = (i / 16) * Math.PI * 2 + t * .4, a1 = ((i + 1) / 16) * Math.PI * 2 + t * .4;
          g.moveTo(h.x + Math.cos(a0) * h.r * wob, h.y + Math.sin(a0) * h.r * .45 * wob)
            .lineTo(h.x + Math.cos(a1) * h.r * wob, h.y + Math.sin(a1) * h.r * .45 * wob).stroke({ width: 3, color: INK, alpha: .45 * fade });
        }
        this.propFor(h, key, h.x, h.y, h.r * 1.1, this.groundLayer, { anchorY: .5, alpha: .7 * fade });
        break;
      }
    }
  }

  /** M4 hazards: everything code-drawn and animated, upright on the squashed floor. */
  private drawHazard(g: Graphics, h: Sim['hazards'][number], sim: Sim) {
    const k = 1 / DEPTH.k;
    const t = this.time;
    const INK = 0x2a1d14;
    g.alpha = 1;
    const owner = sim.fighters[h.owner].def.id;
    const kitArt = (part: string, fallback: string) => {
      const key = redoKitKey(owner, part);
      return propTex(key) ? key : fallback;
    };
    const active = skillArtKey(owner, 'active-effect');
    const painted = ACTIVE_HAZARD_ART[h.kind] === owner && propTex(active);
    this.drawKitObject(g, h, sim);
    switch (h.kind) {
      case 'ssr-actor': {
        const kind = h.data.actor;
        const late = h.life - h.age < .16;
        const step = Math.floor(h.age * 16) % 2;
        const hives = kind === SSR_ACTOR.hive;
        const gorilla = kind === SSR_ACTOR.gorilla;
        const macaw = kind === SSR_ACTOR.macaw;
        const bee = kind === SSR_ACTOR.swarm || kind === SSR_ACTOR.queen;
        const blade = kind === SSR_ACTOR.knife || kind === SSR_ACTOR.cleaver;
        const rhino = kind === SSR_ACTOR.rhino;
        const names = {
          [SSR_ACTOR.hive]: h.age < .28 ? 'hive-closed' : 'hive-open',
          [SSR_ACTOR.swarm]: 'worker-cluster',
          [SSR_ACTOR.queen]: 'queen',
          [SSR_ACTOR.knife]: 'boning-knife',
          [SSR_ACTOR.cleaver]: 'cleaver',
          [SSR_ACTOR.rhino]: late ? 'rhino-exit' : h.age < .08 ? 'rhino-ready' : step ? 'rhino-stride-a' : 'rhino-stride-b',
          [SSR_ACTOR.gorilla]: h.age >= .73 ? 'gorilla-exit' : h.age >= GORILLA_SLAM_TIME ? 'gorilla-slam'
            : h.age >= GORILLA_SLAM_TIME - .11 ? 'gorilla-windup' : step ? 'gorilla-stride' : 'gorilla-ready',
          [SSR_ACTOR.macaw]: late ? 'macaw-exit' : h.age < .09 ? 'macaw-launch' : step ? 'macaw-upstroke' : 'macaw-downstroke',
        };
        const name = names[kind as keyof typeof names];
        const y = h.y - (macaw ? 69 + 28 * Math.cos(2 * Math.PI * h.age / h.life) : blade ? 61 : bee ? 58 + Math.sin(t * 18 + h.id) * 9 : 0) * k;
        const team = TEAM_COLORS[sim.fighters[h.owner].team];
        const animal = ANIMAL_SIZE[name.split('-')[0]];
        const size = animal ? animal * this.views[h.owner].visualSize / VIS : hives ? 77 : bee ? 75 : 55;
        const angle = blade ? (h.data.motion ?? h.data.heading) + h.age * 17 : 0;
        if (!blade && !bee || hives) g.ellipse(h.x, h.y, h.r * .85, h.r * .27 * k).fill({ color: team, alpha: .23 });
        if (this.propFor(h, skillArtKey(owner, name), h.x, y, size, hives || gorilla || rhino ? this.entities : this.overFx,
          { rot: angle, anchorY: blade || bee || macaw ? .5 : .93, groundY: h.y })) {
          const sprite = this.hazardProps.get(h.id)!;
          if (!blade && !hives) sprite.scale.x = Math.abs(sprite.scale.x) * (Math.cos(h.data.heading) >= 0 ? 1 : -1);
        } else g.circle(h.x, y, h.r * .67).stroke({ color: team, width: 3 });
        if (hives) g.roundRect(h.x - 20, h.y + 7 * k, 40 * h.data.hp / h.data.maxHp, 3 * k, 1).fill(team);
        break;
      }
      case 'scientist-monster': {
        const moving = Math.abs(h.vx) + Math.abs(h.vy) > 25;
        const pose = h.age < .3 ? 'spawn' : h.data.hitAt ? 'windup'
          : h.data.strikeUntil > sim.t ? 'strike' : moving ? `run-${1 + Math.floor(h.age * 10) % 4}` : 'idle';
        const team = TEAM_COLORS[sim.fighters[h.owner].team];
        g.ellipse(h.x, h.y, 26, 11 * k).fill({ color: 0, alpha: .26 }).stroke({ color: team, width: 2 });
        const hp = Math.max(0, h.data.hp / h.data.maxHp);
        g.roundRect(h.x - 21, h.y + 8 * k, 42, 5 * k, 2).fill(INK);
        if (hp > 0) g.rect(h.x - 19, h.y + 9 * k, 38 * hp, 3 * k).fill(team);
        const art = kitArt(`monster-${pose}`, redoKitKey(owner, 'monster-idle'));
        if (this.propFor(h, art, h.x, h.y, 155, this.entities, { anchorY: .95, alpha: Math.min(1, (h.life - h.age) * 5) })) {
          const sprite = this.hazardProps.get(h.id)!;
          sprite.scale.x = Math.abs(sprite.scale.x) * (Math.cos(h.data.heading) < 0 ? -1 : 1);
        }
        break;
      }
      case 'sr-fossil':
      case 'sr-bulldog': {
        const dog = h.kind === 'sr-bulldog';
        const facing = Math.cos(h.data.heading) < 0 ? -1 : 1;
        const command = (h.data.commandUntil ?? 0) > sim.t;
        const moving = Math.abs(h.vx) + Math.abs(h.vy) > 25;
        const step = Math.floor(t * 10 + h.id) % 2 ? 'a' : 'b';
        const name = dog
          ? (h.data.flinchUntil ?? 0) > sim.t ? 'sr-bulldog-flinch'
            : (command && sim.t >= h.data.lungeAt) || (h.data.recoverUntil ?? 0) - sim.t > .15 ? 'sr-bulldog-lunge'
            : command || (h.data.biteAt ?? 0) > sim.t ? 'sr-bulldog-anticipate'
            : (h.data.recoverUntil ?? 0) > sim.t ? 'sr-bulldog-brace'
            : moving ? 'sr-bulldog-run-' + step : 'sr-bulldog-idle'
          : `sr-fossil-${['jaw', 'tail', 'claw'][h.data.shape]}-idle`;
        const pose = dog ? name.slice('sr-bulldog-'.length) : '';
        const dogRedo = h.age < .15 ? 'spawn' : (h.data.hp ?? 1) <= 0 ? 'defeat'
          : pose === 'idle' ? `idle-${1 + Math.floor(t * 3) % 2}`
          : pose.startsWith('run-') ? `move-${1 + Math.floor(t * 10 + h.id) % 4}`
          : DOG_KIT_POSE[pose];
        const art = dog && dogRedo ? kitArt(`bulldog-${dogRedo}`, name) : name;
        const team = TEAM_COLORS[sim.fighters[h.owner].team];
        g.ellipse(h.x, h.y, 24, 11 * k).fill({ color: 0, alpha: .22 }).stroke({ color: team, width: 2, alpha: .8 });
        if (this.propFor(h, art, h.x, h.y, dog ? 62 : 76, this.entities, { anchorY: .94 })) {
          const sprite = this.hazardProps.get(h.id)!;
          sprite.scale.x = Math.abs(sprite.scale.x) * facing;
        } else g.circle(h.x, h.y - 18 * k, 14).fill(dog ? 0xc7a588 : 0x9de8d6).stroke({ color: INK, width: 3 });
        const hp = Math.max(0, h.data.hp / h.data.maxHp);
        g.roundRect(h.x - 16, h.y + 8 * k, 32, 6 * k, 2).fill(INK);
        if (hp > 0) g.rect(h.x - 14, h.y + 10 * k, 28 * hp, 2.5 * k).fill(team);
        break;
      }
      case 'sr-weather': {
        if (h.data.weather === 1) {
          const heading = Math.atan2(h.vy, h.vx);
          g.arc(h.x, h.y, h.r, heading - Math.PI / 2, heading + Math.PI / 2)
            .stroke({ color: 0xded6ff, width: 4, alpha: .72 });
          this.propFor(h, 'sr-gust', h.x, h.y, h.r * 1.35, this.groundLayer, { anchorY: .55, alpha: .63, rot: heading });
        } else if (h.data.weather === 2) {
          const dx = h.data.x2 - h.x, dy = h.data.y2 - h.y;
          const len = Math.hypot(dx, dy);
          const px = len > 0 ? -dy * h.r / len : 0, py = len > 0 ? dx * h.r / len : h.r;
          g.poly([h.x + px, h.y + py, h.data.x2 + px, h.data.y2 + py, h.data.x2 - px, h.data.y2 - py, h.x - px, h.y - py])
            .fill({ color: 0x5794e1, alpha: .26 }).stroke({ color: 0xafdeff, width: 2, alpha: .65 });
          // the painted puddle lies along the slippery lane
          this.propFor(h, 'sr-rain-puddle', (h.x + h.data.x2) / 2, (h.y + h.data.y2) / 2, Math.max(len, h.r * 2), this.groundLayer,
            { anchorY: .5, alpha: .7, rot: Math.atan2(dy, dx) });
          for (let i = 1; i < 5; i++) {
            const a = (t * .55 + i / 5) % 1;
            g.ellipse(h.x + dx * a, h.y + dy * a, 5 + 6 * a, 3 + 3 * a)
              .stroke({ color: 0xe3f3ff, width: 1.8, alpha: .3 });
          }
        }
        break;
      }
      case 'sr-remedy': {
        const color = h.data.patch ? 0xe089c6 : 0x72dba9;
        g.circle(h.x, h.y, h.r).fill({ color, alpha: .19 }).stroke({ color, width: 2.5, alpha: .75 });
        g.circle(h.x, h.y, h.r * (.3 + ((h.age * 2) % .65)))
          .stroke({ color, width: 2, alpha: .3 });
        break;
      }
      case 'sr-orbit':
        if (h.data.lifted) g.circle(h.x, h.y, h.r).stroke({ color: 0xb5bcff, width: 1.6, alpha: .27 });
        break;
      case 'pursuit-drone': {
        const amber = !!h.data.flank;
        const color = amber ? 0xffca76 : 0x74eadc;
        const y = h.y - (58 + Math.sin(t * 7 + h.id) * 6) * k;
        g.ellipse(h.x, h.y, 21, 9 * k).fill({ color: 0, alpha: .24 })
          .stroke({ color: TEAM_COLORS[sim.fighters[h.owner].team], width: 2.4, alpha: .72 });
        if (!this.propFor(h, amber ? 'sr-drone-amber' : 'sr-drone-teal', h.x, y, 63, this.overFx, { anchorY: .5 })) {
          g.circle(h.x, y, 15).fill({ color, alpha: .85 }).stroke({ color: INK, width: 3 });
        }
        break;
      }
      case 'puppet': {
        const color = TEAM_COLORS[sim.fighters[h.owner].team];
        const body = h.data.slot ? 'sr-puppet-blue' : 'sr-puppet-red';
        const lunge = h.data.nextPulse - sim.t > 1.03;
        const pose = h.data.finalAct || lunge ? body + '-lunge' : body;
        const form = h.data.slot ? 'blue' : 'red';
        const moving = Math.abs(h.vx) + Math.abs(h.vy) > 25;
        const action = h.age < .15 ? 'spawn' : (h.data.hp ?? 1) <= 0 ? 'defeat' : h.data.finalAct || lunge ? 'attack-strike'
          : moving ? `move-${1 + Math.floor(t * 10) % 4}` : `idle-${1 + Math.floor(t * 3) % 2}`;
        const art = kitArt(`puppet-${form}-${action}`, propTex(pose) ? pose : body);
        g.ellipse(h.x, h.y, 23, 11 * k).fill({ color: 0, alpha: .22 }).stroke({ color, width: 2.5 });
        if (!this.propFor(h, art, h.x, h.y, 76, this.entities, { anchorY: .97 })) {
          g.circle(h.x, h.y - 25 * k, 15).fill({ color, alpha: .8 }).stroke({ color: INK, width: 3 });
        }
        // Draw the health strip at the puppet's feet so its body cannot obscure it.
        const hp = Math.max(0, h.data.hp / h.data.maxHp);
        g.roundRect(h.x - 17, h.y + 9 * k, 34, 7 * k, 2).fill(INK);
        if (hp > 0) g.rect(h.x - 15, h.y + 11 * k, 30 * hp, 3 * k).fill(color);
        break;
      }
      case 'stellar-core': {
        g.circle(h.x, h.y, 24).stroke({ color: 0xead390, width: 2, alpha: .52 });
        if (!this.propFor(h, 'stellar-core', h.x, h.y - 10 * k, 44, this.groundLayer, { anchorY: .55 })) {
          g.circle(h.x, h.y, 8).fill(0xffe495);
        }
        break;
      }
      case 'gravity-well': {
        const power = Math.min(1, h.age / h.life);
        g.circle(h.x, h.y, h.r).fill({ color: 0x38234d, alpha: .14 + power * .12 })
          .stroke({ color: 0xd8bbfa, width: 2.5, alpha: .74 });
        g.circle(h.x, h.y, h.r * (.85 - power * .55)).stroke({ color: 0xddbafa, width: 2, alpha: .32 });
        this.propFor(h, 'gravity-well', h.x, h.y, h.r * .8, this.groundLayer, { anchorY: .5, alpha: .85 });
        break;
      }
      case 'crop': {
        const grow = Math.min(1, h.age / 6);
        if (grow < 1 ? this.propFor(h, kitArt(`crop-${Math.min(3, 1 + Math.floor(grow * 3))}`, 'sprout'), h.x, h.y, 26 + 22 * grow, this.groundLayer, { rot: Math.sin(t * 3 + h.id) * 0.08 })
          : this.propFor(h, kitArt('giant-pumpkin', 'pumpkin'), h.x, h.y, 58, this.groundLayer, { scale: 1 + Math.sin(t * 4 + h.id) * 0.04 })) break;
        g.ellipse(h.x, h.y, 22, 9).fill({ color: 0x6b4a2a, alpha: 0.8 });
        if (grow < 1) {
          const sway = Math.sin(t * 3 + h.id) * 3;
          g.moveTo(h.x, h.y).lineTo(h.x + sway, h.y - (10 + 18 * grow) * k).stroke({ width: 4, color: 0x5fa83a });
          g.ellipse(h.x + sway + 6, h.y - (8 + 18 * grow) * k, 7 * grow + 2, 4 * k).fill(0x7cc44a);
        } else {
          const bob = 1 + Math.sin(t * 4 + h.id) * 0.05;
          g.ellipse(h.x, h.y - 14 * k, 22 * bob, 18 * k * bob).fill(0xf08a24).stroke({ width: 3, color: INK });
          g.moveTo(h.x, h.y - 30 * k).lineTo(h.x + 4, h.y - 38 * k).stroke({ width: 4, color: 0x5fa83a });
        }
        break;
      }
      case 'wall': {
        const hp = h.data.hp ?? 1;
        g.ellipse(h.x, h.y, h.r + 6, (h.r + 6) * 0.4).fill({ color: 0x000000, alpha: 0.25 });
        const rise = Math.min(1, h.age / 0.2);
        const wallAlpha = h.life - h.age < 1 && Math.sin(t * 20) > 0 ? 0.5 : rise;
        if (!painted && this.segmentedWall(h, sim, redoKitKey(owner, 'brick-wall'), (1 - rise) * 30, wallAlpha)) break;
        if (this.propFor(h, kitArt('brick-wall', painted ? active : 'wall'), h.x, h.y + (1 - rise) * 30, 84, this.entities, { alpha: wallAlpha })) break;
        const w = h.r * 2, H = 70 * k;
        g.ellipse(h.x, h.y, h.r + 6, (h.r + 6) * 0.4).fill({ color: 0x000000, alpha: 0.25 });
        g.rect(h.x - w / 2, h.y - H, w, H).fill(0xb5553a).stroke({ width: 4, color: INK });
        for (let row = 0; row < 4; row++) {
          const yy = h.y - H + (row + 1) * (H / 4);
          g.moveTo(h.x - w / 2, yy).lineTo(h.x + w / 2, yy).stroke({ width: 2, color: 0x7a3524 });
          const off = row % 2 ? 0 : w / 4;
          g.moveTo(h.x - w / 2 + off + w / 4, yy - H / 4).lineTo(h.x - w / 2 + off + w / 4, yy).stroke({ width: 2, color: 0x7a3524 });
        }
        if (h.age < 0.25) g.alpha = h.age / 0.25;
        if (h.life - h.age < 1 && Math.sin(t * 20) > 0) g.alpha = 0.5;
        void hp;
        break;
      }
      case 'gem': {
        const bob = Math.sin(t * 5 + h.id) * 4;
        g.ellipse(h.x, h.y, 12, 5).fill({ color: 0x000000, alpha: 0.25 });
        if (this.propFor(h, kitArt(`gem-${h.id % 3 + 1}`, 'gem'), h.x, h.y - 6 + bob, 38, this.groundLayer, { rot: Math.sin(t * 2 + h.id) * 0.15 })) {
          if (Math.random() < 0.08) this.fx.sparkle(h.x, h.y - 20 * k, 0xffffff);
          break;
        }
        g.poly([h.x, h.y - 30 * k + bob, h.x + 12, h.y - 18 * k + bob, h.x, h.y - 6 * k + bob, h.x - 12, h.y - 18 * k + bob]).fill(0x7fe3ff).stroke({ width: 3, color: INK });
        if (Math.random() < 0.08) this.fx.sparkle(h.x, h.y - 20 * k, 0xffffff);
        break;
      }
      case 'prism': {
        const y = h.y - 16 - Math.sin(h.age * 7) * 3;
        g.ellipse(h.x, h.y, h.r, h.r).stroke({ width: 2.5, color: 0xd5b7ff, alpha: h.age > .35 ? .5 : .2 });
        if (this.propFor(h, active, h.x, y, 38, this.overFx, { anchorY: .5 })) break;
        g.poly([h.x, y - 14, h.x + 10, y, h.x, y + 12, h.x - 10, y])
          .fill({ color: 0x7b63ce, alpha: .8 }).stroke({ width: 2.5, color: 0xf3e4ff });
        break;
      }
      case 'pipe': {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3 + h.id);
        g.ellipse(h.x, h.y, 32 + 4 * pulse, 14 + 2 * pulse).stroke({ width: 2, color: 0x2a9d8f, alpha: 0.5 });
        if (this.propFor(h, kitArt('pipe', 'pipe'), h.x, h.y, 64, this.groundLayer, { anchorY: 0.6 })) break;
        g.ellipse(h.x, h.y, 26, 12).fill(0x264653).stroke({ width: 4, color: INK });
        g.ellipse(h.x, h.y, 17, 7).fill(0x0b1418);
        g.ellipse(h.x, h.y, 30 + 4 * pulse, 14 + 2 * pulse).stroke({ width: 2, color: 0x2a9d8f, alpha: 0.5 });
        break;
      }
      case 'turret': {
        const o = sim.fighters[h.owner];
        const tgt = sim.foeOf(o);
        const a = tgt ? Math.atan2(tgt.y - h.y, tgt.x - h.x) : 0;
        g.ellipse(h.x, h.y, 22, 9).fill({ color: 0x000000, alpha: 0.25 });
        // recoil just after each shot (shots every 0.5 s)
        const recoil = (h.data.cd ?? 0.5) > 0.42 ? 1 - ((h.data.cd ?? 0.5) - 0.42) / 0.08 : 1;
        const flipX = tgt && tgt.x < h.x ? -1 : 1;
        if (this.propFor(h, kitArt(`turret-${h.data.level ?? 1}`, 'turret'), h.x - flipX * (1 - recoil) * 4, h.y, 62, this.entities, { alpha: Math.min(1, h.age / 0.25) })) {
          const sp = this.hazardProps.get(h.id)!;
          sp.scale.x = Math.abs(sp.scale.x) * flipX;
          break;
        }
        g.rect(h.x - 4, h.y - 26 * k, 8, 26 * k).fill(0x5b7083).stroke({ width: 2, color: INK });
        g.circle(h.x, h.y - 30 * k, 14).fill(0x9aa3ad).stroke({ width: 3, color: INK });
        g.moveTo(h.x, h.y - 30 * k).lineTo(h.x + Math.cos(a) * 26, h.y - 30 * k + Math.sin(a) * 26 * DEPTH.k).stroke({ width: 7, color: INK });
        g.circle(h.x, h.y - 30 * k, 4).fill(Math.sin(t * 10) > 0 ? 0xff3b30 : 0x6a1f1f);
        if (h.age < 0.25) g.alpha = h.age / 0.25;
        break;
      }
      case 'beam': {
        // target warning that tightens until the beam lands
        const p = Math.min(1, h.age / h.life);
        g.ellipse(h.x, h.y, h.r * (1.4 - 0.4 * p), h.r * 0.45 * (1.4 - 0.4 * p)).stroke({ width: 4, color: 0xff3b30, alpha: 0.5 + 0.5 * p });
        g.ellipse(h.x, h.y, h.r * 0.95, h.r * 0.42).fill({ color: 0xff3b30, alpha: 0.12 + 0.2 * p });
        const by = h.y - 380 * (1 - p * p) * k - 40 * k;
        if (this.propFor(h, painted ? active : 'beam', h.x, by + 20 * k, 110, this.overFx, { rot: Math.sin(t * 6) * 0.05 })) break;
        g.rect(h.x - 46, by - 12, 92, 24).fill(0x9aa3ad).stroke({ width: 4, color: INK });
        g.rect(h.x - 46, by - 4, 92, 8).fill({ color: 0x5b6470 });
        break;
      }
      case 'zone': {
        const COLORS = [0x6fc3ff, 0x80ff9a, 0xe63946, 0x3a86ff, 0xffd23f, 0x4fa8ff, 0x6b5a4a, 0xd98b3a];
        const col = COLORS[h.data.type ?? 0] ?? 0xffffff;
        const fade = Math.min(1, h.age / 0.2) * Math.min(1, (h.life - h.age) / 0.4);
        const wob = 1 + Math.sin(t * 4 + h.id) * 0.03;
        g.ellipse(h.x, h.y, h.r * wob, h.r * 0.45 * wob).fill({ color: col, alpha: 0.28 * fade }).stroke({ width: 3, color: col, alpha: 0.7 * fade });
        if (Math.random() < 0.15 * fade) {
          if (h.data.type === 1) this.fx.bubble(h.x + (Math.random() - 0.5) * h.r, h.y, col);
          else this.fx.sparkle(h.x + (Math.random() - 0.5) * h.r * 1.4, h.y + (Math.random() - 0.5) * h.r * 0.5, col);
        }
        if ((owner === 'cleaner' || owner === 'artist') && this.propFor(h, active, h.x, h.y, h.r * 1.84, this.groundLayer, {
          anchorY: .5, scale: wob, alpha: .55 * fade,
        })) break;
        if (h.data.type === 1 && this.propFor(h, kitArt('acid-puddle', 'acid'), h.x, h.y, h.r * 2.1, this.groundLayer, { anchorY: 0.5, alpha: 0.85 * fade, scale: wob })) break;
        if (h.data.type === 0 && this.propFor(h, 'wetSign', h.x + h.r * 0.7, h.y, 46, this.groundLayer, { alpha: fade })) break;
        if (h.data.type === 0 && h.age < 5) {
          // little yellow caution sign
          g.poly([h.x + h.r * 0.7, h.y - 30 * k, h.x + h.r * 0.7 - 12, h.y, h.x + h.r * 0.7 + 12, h.y]).fill(0xffd60a).stroke({ width: 2, color: INK });
        }
        break;
      }
      case 'tray': {
        const a = t * 16;
        if (this.propFor(h, painted ? active : 'tray', h.x, h.y - 30 * k, 52, this.overFx, { anchorY: 0.5, rot: a * 0.3, scale: 0.6 + 0.4 * Math.abs(Math.cos(a)) })) break;
        g.ellipse(h.x, h.y - 30 * k, 20, 20 * Math.abs(Math.cos(a)) + 3).fill(0xdfe6ee).stroke({ width: 3, color: INK });
        break;
      }
      case 'ball': {
        const a = t * 20;
        const ball = redoKitKey(owner, 'ball');
        if (this.propFor(h, propTex(ball) ? ball : painted ? active : 'ball', h.x, h.y - 24 * k, 38, this.overFx, { anchorY: 0.5, rot: a })) break;
        g.circle(h.x, h.y - 24 * k, h.r).fill(0xffffff).stroke({ width: 3, color: INK });
        g.moveTo(h.x + Math.cos(a) * h.r, h.y - 24 * k + Math.sin(a) * h.r).lineTo(h.x - Math.cos(a) * h.r, h.y - 24 * k - Math.sin(a) * h.r).stroke({ width: 2, color: 0xe63946 });
        break;
      }
      case 'grenade': {
        // lobbed arc
        const p = Math.min(1, h.age / h.life);
        const hy = h.y - Math.sin(p * Math.PI) * 120 * k - 20 * k;
        g.ellipse(h.x, h.y, 10, 4).fill({ color: 0x000000, alpha: 0.25 });
        if (this.propFor(h, painted ? active : 'grenade', h.x, hy, 36, this.overFx, { anchorY: 0.5, rot: p * 10 })) break;
        g.circle(h.x, hy, 10).fill(0x3d4a2a).stroke({ width: 3, color: INK });
        g.circle(h.x + 6, hy - 8, 3).fill(Math.sin(t * 30) > 0 ? 0xff3b30 : 0xffd23f);
        g.ellipse(h.x, h.y, 10, 4).fill({ color: 0x000000, alpha: 0.25 });
        break;
      }
    }
    if (h.kind === 'wall' || h.kind === 'turret' || h.kind === 'signal-post' || h.kind === 'customs-gate' || h.kind === 'speaker') g.zIndex = groundDepth(h.y, 8 + h.id % 8);
  }

  /**
   * Arjun's flytrap faces the rival it would snap at, and bites in three beats around each snap (the sim snaps every
   * 0.9 s at a rival in reach): its jaws open just before, snap forward on it, then chew. The painted plant has one
   * cell, so the beats are poses of that cell (stretch and lean back, lunge and squash, wobble).
   */
  private flytrapBite(h: Hazard, sim: Sim) {
    const sp = this.hazardProps.get(h.id);
    if (!sp) return;
    const owner = sim.fighters[h.owner];
    let prey: Fighter | undefined, best = Infinity;
    for (const rival of sim.enemiesOf(owner)) {
      const d = Math.hypot(rival.x - h.x, rival.y - h.y);
      if (d < best) { best = d; prey = rival; }
    }
    const facing = prey && prey.x < h.x ? -1 : 1;
    const inReach = !!prey && best <= h.r + prey.def.radius * .5;
    const next = h.data.next ?? 0, since = h.age - (next - .9), until = next - h.age;
    let sx = 1, sy = 1, rot = 0, lunge = 0;
    if (inReach && h.age >= .5 && until < .2) {
      const p = 1 - until / .2; // open
      sx = 1 - .04 * p; sy = 1 + .14 * p; rot = -.16 * p;
    } else if (inReach && since >= 0 && since < .12) {
      const p = since / .12; // snap
      sx = 1.14 - .04 * p; sy = .84 + .04 * p; rot = .2; lunge = 12 * (1 - p * .5);
    } else if (since >= .12 && since < .42 && h.age >= .62) {
      const p = (since - .12) / .3; // chew
      sx = 1 + .05 * Math.sin(p * Math.PI * 4) * (1 - p); sy = 1 - .06 * Math.sin(p * Math.PI * 4) * (1 - p); rot = .06 * (1 - p);
    } else {
      sy = 1 + Math.sin(this.time * 3 + h.id) * .025; // idle sway
    }
    sp.scale.x = Math.abs(sp.scale.x) * sx * facing;
    sp.scale.y *= sy;
    sp.rotation = rot * facing;
    if (prey && lunge) {
      const a = Math.atan2(prey.y - h.y, prey.x - h.x);
      sp.x += Math.cos(a) * lunge;
      sp.y += Math.sin(a) * lunge;
    }
  }

  /** S tier kit objects: simple code-drawn shapes until their painted art lands (art/SPRITE_STANDARD.md). */
  private drawKitObject(g: Graphics, h: Sim['hazards'][number], sim: Sim) {
    const t = this.time;
    const INK = 0x2a1d14;
    const fade = Math.min(1, h.age / .2) * Math.min(1, (h.life - h.age) / .4);
    const owner = sim.fighters[h.owner].def.id;
    const painted = (name: string, size: number, grounded = false) => this.propFor(
      h, redoKitKey(owner, name), h.x, h.y, size, grounded ? this.groundLayer : this.entities,
      { alpha: fade, anchorY: grounded ? .5 : .86 },
    );
    const kit = KIT_HAZARD_ART[h.kind];
    if (kit && painted(kit[0], kit[1] || h.r * 2, kit[2])) return;
    if (h.kind === 'scent' && painted(h.data.cloud ? 'perfume-cloud' : 'scent-trail', h.r * 2, true)) return;
    if (h.kind === 'ssr2-gadget' && painted(h.data.gadget === 3 ? 'tesla-coil' : 'giant-contraption', 104)) return;
    if (h.kind === 'ssr2-plant' && painted(['seedlings', 'flytrap-idle', 'healing-aloe'][h.data.plant] ?? 'seedlings', 76)) {
      if (h.data.plant === 1) this.flytrapBite(h, sim);
      return;
    }
    if (h.kind === 'ssr2-quantum' && painted(h.data.type === 1 ? 'probability-clouds' : 'quantum-copy-shimmer', h.r * 2, h.data.type === 1)) return;
    if (h.kind === 'ssr2-ink' && painted(h.data.type === 0 ? 'ink-serpent' : 'ink-dragon', h.data.type === 0 ? 75 : 112)) return;
    switch (h.kind) {
      case 'sr-decoy': {
        // Zahara's mirror decoy: a shimmering silhouette with a mirror glint
        const bob = Math.sin(t * 6 + h.id) * 3;
        g.ellipse(h.x, h.y, 22, 8).fill({ color: 0x000000, alpha: .18 * fade });
        g.ellipse(h.x, h.y - 34 + bob, 15, 30).fill({ color: 0xecb4ff, alpha: .28 * fade }).stroke({ width: 2, color: 0xd8e6ff, alpha: .8 * fade });
        g.circle(h.x, h.y - 70 + bob, 10).fill({ color: 0xecb4ff, alpha: .3 * fade }).stroke({ width: 2, color: 0xd8e6ff, alpha: .8 * fade });
        g.moveTo(h.x - 8, h.y - 50 + bob).lineTo(h.x + 6, h.y - 24 + bob).stroke({ width: 2, color: 0xffffff, alpha: .6 * fade * Math.abs(Math.sin(t * 4 + h.id)) });
        break;
      }
      case 'sr-steam': {
        // Tomas's quench steam: drifting white puffs over the strike
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2 + t * .6;
          const d = h.r * (.35 + .25 * Math.sin(t * 1.3 + i));
          g.circle(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d * .5 - 18, h.r * .38).fill({ color: 0xf2f2f2, alpha: .22 * fade });
        }
        g.ellipse(h.x, h.y, h.r, h.r * .45).stroke({ width: 2, color: 0xffa253, alpha: .35 * fade });
        break;
      }
      case 'sr-skeleton': {
        // Samira's complete skeleton charging: spine, ribs and skull in fossil teal
        const a = h.data.heading;
        const ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux;
        const y = h.y - 30;
        g.ellipse(h.x, h.y, 34, 12).fill({ color: 0x000000, alpha: .22 * fade });
        g.moveTo(h.x - ux * 40, y - uy * 40).lineTo(h.x + ux * 30, y + uy * 30).stroke({ width: 5, color: 0xefe6cf, alpha: fade });
        for (let i = -2; i <= 1; i++) {
          const cx = h.x + ux * i * 12, cy = y + uy * i * 12;
          g.moveTo(cx + px * 16, cy + py * 16 * .6).lineTo(cx - px * 16, cy - py * 16 * .6).stroke({ width: 3, color: 0xefe6cf, alpha: fade });
        }
        g.circle(h.x + ux * 40, y + uy * 40, 13).fill({ color: 0xefe6cf, alpha: fade }).stroke({ width: 2, color: 0x7ee3c6, alpha: fade });
        g.circle(h.x + ux * 44, y + uy * 40 - 3, 3).fill({ color: INK, alpha: fade });
        break;
      }
      case 'sr-banner': {
        // Aveline's royal banner: the fortify ring and the planted standard
        g.ellipse(h.x, h.y, h.r, h.r * .42).fill({ color: 0xffd997, alpha: .08 * fade }).stroke({ width: 2, color: 0xffd997, alpha: .55 * fade });
        g.rect(h.x - 2, h.y - 92, 4, 92).fill({ color: 0x6b4a2a, alpha: fade });
        const wave = Math.sin(t * 5) * 4;
        g.poly([h.x + 2, h.y - 90, h.x + 40, h.y - 84 + wave, h.x + 34, h.y - 70 + wave, h.x + 40, h.y - 56 + wave, h.x + 2, h.y - 60])
          .fill({ color: 0x813133, alpha: fade }).stroke({ width: 2, color: 0xffd997, alpha: fade });
        g.circle(h.x + 20, h.y - 74 + wave * .5, 5).fill({ color: 0xffd997, alpha: fade });
        break;
      }
      case 'signal-post': {
        // the lane it guards, then the post with its red/green lamp
        const ex = h.x + Math.cos(h.data.angle) * 520, ey = h.y + Math.sin(h.data.angle) * 520;
        const red = !!h.data.red;
        g.moveTo(h.x, h.y).lineTo(ex, ey).stroke({ width: 92, color: red ? 0xff3b30 : 0x4cd964, alpha: .1 * fade });
        g.moveTo(h.x, h.y).lineTo(ex, ey).stroke({ width: 2, color: red ? 0xff3b30 : 0x4cd964, alpha: .5 * fade });
        if (painted('signal-post', 105)) break;
        g.ellipse(h.x, h.y, 16, 6).fill({ color: 0x000000, alpha: .25 });
        g.rect(h.x - 3, h.y - 62, 6, 62).fill(0x38445b).stroke({ width: 2, color: INK });
        g.roundRect(h.x - 11, h.y - 86, 22, 30, 4).fill(0x1d2433).stroke({ width: 2, color: INK });
        g.circle(h.x, h.y - 78, 6).fill(red ? 0xff3b30 : 0x3a1010);
        g.circle(h.x, h.y - 64, 6).fill(red ? 0x103a10 : 0x4cd964);
        break;
      }
      case 'blueprint': {
        const r = h.r;
        if (this.propFor(h, redoKitKey(sim.fighters[h.owner].def.id, 'blueprint-floor'), h.x, h.y, r * 2.3, this.groundLayer, { anchorY: .5, alpha: fade })) break;
        g.rect(h.x - r, h.y - r, r * 2, r * 2).fill({ color: 0x1b4f8a, alpha: .16 * fade }).stroke({ width: 3, color: 0x94def6, alpha: .85 * fade });
        for (let i = 1; i < 4; i++) {
          const o = -r + i * r / 2;
          g.moveTo(h.x + o, h.y - r).lineTo(h.x + o, h.y + r).stroke({ width: 1, color: 0x94def6, alpha: .3 * fade });
          g.moveTo(h.x - r, h.y + o).lineTo(h.x + r, h.y + o).stroke({ width: 1, color: 0x94def6, alpha: .3 * fade });
        }
        break;
      }
      case 'beacon': {
        // the turning lighthouse beam; between passes only the thin leading line shows
        const a = h.data.beam ?? 0;
        if (h.data.sweeping) {
          const hasBeam = this.propFor(h, redoKitKey(owner, 'rotating-lighthouse-beam'),
            h.x + Math.cos(a) * h.r * .45, h.y + Math.sin(a) * h.r * .45, h.r, this.groundLayer,
            { rot: a, alpha: .7 * fade, anchorY: .5 });
          if (!hasBeam) g.moveTo(h.x, h.y).arc(h.x, h.y, h.r, a - .16, a).lineTo(h.x, h.y).fill({ color: 0xffe08d, alpha: .45 });
          g.moveTo(h.x, h.y).lineTo(h.x + Math.cos(a) * h.r, h.y + Math.sin(a) * h.r).stroke({ width: 4, color: 0xfff6d0, alpha: .9 });
        } else {
          g.moveTo(h.x, h.y).lineTo(h.x + Math.cos(a) * h.r, h.y + Math.sin(a) * h.r).stroke({ width: 2, color: 0xffe08d, alpha: .5 + .4 * Math.sin(t * 20) });
        }
        g.circle(h.x, h.y, h.r).stroke({ width: 1.5, color: 0xffe08d, alpha: .25 });
        break;
      }
      case 'bloom': {
        const ready = h.age >= (h.data.grow ?? 0);
        const grow = ready ? 1 : .4 + .6 * h.age / Math.max(.01, h.data.grow);
        g.moveTo(h.x, h.y).lineTo(h.x, h.y - 18 * grow).stroke({ width: 3, color: 0x41694d });
        for (let i = 0; i < 5; i++) {
          const a = i * Math.PI * 2 / 5 + t;
          g.circle(h.x + Math.cos(a) * 7 * grow, h.y - 22 * grow + Math.sin(a) * 7 * grow, 5 * grow).fill(0xf49abd);
        }
        g.circle(h.x, h.y - 22 * grow, 4 * grow).fill(0xffe08d);
        if (ready) g.circle(h.x, h.y, h.r).stroke({ width: 2, color: 0xf49abd, alpha: .4 + .3 * Math.sin(t * 6 + h.id) });
        break;
      }
      case 'greenhouse':
        g.ellipse(h.x, h.y, h.r, h.r * .6).fill({ color: 0x6b4a2b, alpha: .35 * fade }).stroke({ width: 3, color: 0x80c47a, alpha: .8 * fade });
        for (let i = -2; i <= 2; i++) g.circle(h.x + i * h.r * .32, h.y + Math.sin(i + t) * 4, 6).fill({ color: 0x80c47a, alpha: .8 * fade });
        break;
      case 'customs-gate': {
        // a barrier arm across the crossing, perpendicular to the line between the fighters
        const a = h.data.angle + Math.PI / 2;
        const dx = Math.cos(a) * h.r, dy = Math.sin(a) * h.r;
        if (this.propFor(h, redoKitKey(owner, 'customs-gate'), h.x, h.y, h.r * 2, this.entities,
          { rot: a, anchorY: .65, alpha: fade })) break;
        g.moveTo(h.x - dx, h.y - dy).lineTo(h.x + dx, h.y + dy).stroke({ width: 10, color: INK, alpha: fade });
        for (let i = 0; i < 6; i++) {
          const p0 = -1 + i / 3, p1 = -1 + (i + 1) / 3;
          g.moveTo(h.x + dx * p0, h.y + dy * p0).lineTo(h.x + dx * p1, h.y + dy * p1).stroke({ width: 6, color: i % 2 ? 0xffffff : 0xe63946, alpha: fade });
        }
        g.rect(h.x - dx - 5, h.y - dy - 30, 10, 30).fill(0x8fd0ff).stroke({ width: 2, color: INK });
        g.rect(h.x + dx - 5, h.y + dy - 30, 10, 30).fill(0x8fd0ff).stroke({ width: 2, color: INK });
        break;
      }
      case 'wind-key': {
        // a clockwork key on the rival's back, turning faster the tighter it is wound
        const spin = t * (4 + 4 * (h.data.winds ?? 0));
        const y = h.y - 70;
        if (this.propFor(h, redoKitKey(owner, 'wind-up-key'), h.x, y, 42, this.entities, { anchorY: .5 })) {
          this.hazardProps.get(h.id)!.scale.x *= Math.cos(spin);
        } else {
          g.moveTo(h.x, y + 14).lineTo(h.x, y).stroke({ width: 4, color: 0xd9b36c });
          const w = 14 * Math.abs(Math.cos(spin));
          g.ellipse(h.x - w, y - 6, w, 8).stroke({ width: 4, color: 0xd9b36c });
          g.ellipse(h.x + w, y - 6, w, 8).stroke({ width: 4, color: 0xd9b36c });
        }
        const left = Math.max(0, h.life - h.age) / h.life;
        g.arc(h.x, y - 6, 24, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2).stroke({ width: 2, color: 0xffffff, alpha: .6 });
        break;
      }
      case 'clock-face': {
        const live = h.age >= 1.2;
        const paintedFace = painted('clock-face-decal', h.r * 2, true);
        if (!paintedFace) g.circle(h.x, h.y, h.r).fill({ color: 0xfff3d6, alpha: (live ? .22 : .1) * fade }).stroke({ width: 3, color: 0xd9b36c, alpha: .9 * fade });
        for (let i = 0; !paintedFace && i < 12; i++) {
          const a = i * Math.PI / 6;
          g.moveTo(h.x + Math.cos(a) * h.r * .85, h.y + Math.sin(a) * h.r * .85).lineTo(h.x + Math.cos(a) * h.r, h.y + Math.sin(a) * h.r).stroke({ width: 3, color: 0xd9b36c, alpha: fade });
        }
        const sweep = live ? (h.age - 1.2) * 6 : h.age / 1.2 * Math.PI * 2;
        g.moveTo(h.x, h.y).lineTo(h.x + Math.cos(sweep - Math.PI / 2) * h.r * .8, h.y + Math.sin(sweep - Math.PI / 2) * h.r * .8).stroke({ width: 5, color: INK, alpha: fade });
        g.moveTo(h.x, h.y).lineTo(h.x + Math.cos(sweep / 12 - Math.PI / 2) * h.r * .5, h.y + Math.sin(sweep / 12 - Math.PI / 2) * h.r * .5).stroke({ width: 7, color: INK, alpha: fade });
        break;
      }
      case 'scent': {
        const cloud = !!h.data.cloud;
        const wob = 1 + Math.sin(t * 3 + h.id) * .05;
        g.circle(h.x, h.y, h.r * wob).fill({ color: 0xd8b4ff, alpha: (cloud ? .22 : .16) * fade });
        if (cloud) g.circle(h.x, h.y, h.r * wob).stroke({ width: 2, color: 0xd8b4ff, alpha: .6 * fade });
        break;
      }
      case 'survey-stake':
        g.moveTo(h.x, h.y).lineTo(h.x, h.y - 34).stroke({ width: 4, color: 0x8a6a3a });
        g.poly([h.x, h.y - 34, h.x + 16, h.y - 29, h.x, h.y - 24]).fill(0xe9d8a6).stroke({ width: 1.5, color: INK });
        g.circle(h.x, h.y, 150).stroke({ width: 1, color: 0xe9d8a6, alpha: .25 });
        break;
      case 'map-pin': {
        const other = sim.hazards.find((o) => o.id !== h.id && o.owner === h.owner && o.kind === 'map-pin' && !o.dead);
        if (other && h.age < (h.data.rope ?? 0)) g.moveTo(h.x, h.y - 6).lineTo(other.x, other.y - 6).stroke({ width: 4, color: 0xc0392b, alpha: .85 });
        if (painted('map-pin', 50)) break;
        g.circle(h.x, h.y - 28, 9).fill(0xc0392b).stroke({ width: 2, color: INK });
        g.moveTo(h.x, h.y - 20).lineTo(h.x, h.y).stroke({ width: 3, color: INK });
        break;
      }
      case 'speaker': {
        const thump = h.data.pulseAt ? Math.min(1, h.age / h.data.pulseAt) : .5 + .5 * Math.abs(Math.sin(t * 8));
        g.ellipse(h.x, h.y, 18, 7).fill({ color: 0x000000, alpha: .25 });
        g.roundRect(h.x - 14, h.y - 44, 28, 44, 4).fill(0x1d2433).stroke({ width: 2, color: INK });
        g.circle(h.x, h.y - 30, 7 + 2 * thump).fill(0x6ee7ff);
        g.circle(h.x, h.y - 12, 5).fill(0x3a4a66);
        if ((h.data.hp ?? 2) < 2) g.moveTo(h.x - 10, h.y - 40).lineTo(h.x + 4, h.y - 24).stroke({ width: 2, color: 0xffffff });
        break;
      }
      // ---- second SSR wave (src/sim/kitsSsr2.ts): code shapes until the redo sprites are wired in
      case 'ssr2-snare': {
        // Sigrún's snare: a toothed ring that snaps shut
        const shut = Math.min(1, Math.max(0, (h.age - .4) / .1));
        const r = h.r * (1 - .55 * shut);
        g.ellipse(h.x, h.y, h.r, h.r * .42).stroke({ width: 2, color: 0xc8a165, alpha: .5 * fade });
        for (let i = 0; i < 10; i++) {
          const a = i / 10 * Math.PI * 2;
          g.moveTo(h.x + Math.cos(a) * r, h.y + Math.sin(a) * r * .42)
            .lineTo(h.x + Math.cos(a) * r * .78, h.y + Math.sin(a) * r * .42 * .78).stroke({ width: 3, color: 0x5b4a36, alpha: fade });
        }
        break;
      }
      case 'ssr2-rubble': {
        // Aram's statue: cracks spreading through the floor around him
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2 + h.id;
          const len = h.r * (1.2 + .8 * Math.min(1, h.age / 1.7));
          g.moveTo(h.x, h.y).lineTo(h.x + Math.cos(a) * len, h.y + Math.sin(a) * len * .42).stroke({ width: 2, color: 0x7a6f63, alpha: .7 * fade });
        }
        g.ellipse(h.x, h.y, h.r, h.r * .42).fill({ color: 0xd8d2c4, alpha: .18 * fade });
        break;
      }
      case 'ssr2-blocks': {
        // Masterpiece: marble blocks rise around the rival, then crumble inward
        const rise = Math.min(1, h.age / .4);
        const inward = Math.min(1, Math.max(0, (h.age - .5) / .3));
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2;
          const d = h.r * (1 - .6 * inward);
          const x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d * .42;
          g.rect(x - 11, y - 30 * rise, 22, 30 * rise).fill({ color: 0xece7dc, alpha: fade }).stroke({ width: 2, color: 0x7a6f63, alpha: fade });
        }
        break;
      }
      case 'ssr2-gadget': {
        if (h.data.gadget === 3) {
          // Nadeesha's tesla coil: the zap zone and the coil post with an arc
          g.ellipse(h.x, h.y, h.r, h.r * .42).fill({ color: 0x3fa7d6, alpha: .1 * fade }).stroke({ width: 2, color: 0x7fd8ff, alpha: .6 * fade });
          g.rect(h.x - 4, h.y - 46, 8, 46).fill({ color: 0x8a6a4a, alpha: fade }).stroke({ width: 2, color: INK, alpha: fade });
          g.circle(h.x, h.y - 50, 8).fill({ color: 0x7fd8ff, alpha: fade });
          const a = t * 9 + h.id;
          g.moveTo(h.x, h.y - 50).lineTo(h.x + Math.cos(a) * h.r * .5, h.y - 30 + Math.sin(a * 1.3) * 10)
            .lineTo(h.x + Math.cos(a) * h.r * .9, h.y + Math.sin(a) * h.r * .38).stroke({ width: 2, color: 0xe8fbff, alpha: .8 * fade });
        } else {
          // the Grand Invention contraption: a crate of gears
          g.roundRect(h.x - 26, h.y - 52, 52, 52, 6).fill({ color: 0xb5651d, alpha: fade }).stroke({ width: 2, color: INK, alpha: fade });
          for (const [dx, dy] of [[-10, -36], [12, -18]]) {
            g.circle(h.x + dx, h.y + dy, 9).stroke({ width: 3, color: 0x3fa7d6, alpha: fade });
            g.moveTo(h.x + dx + Math.cos(t * 6) * 9, h.y + dy + Math.sin(t * 6) * 9).lineTo(h.x + dx, h.y + dy).stroke({ width: 2, color: 0x3fa7d6, alpha: fade });
          }
        }
        break;
      }
      case 'ssr2-bot': {
        // Wei's companion bot Bolt: a hovering round drone with an orange eye and its plates
        const bob = Math.sin(t * 5 + h.id) * 3;
        g.ellipse(h.x, h.y, 12, 4).fill({ color: 0x000000, alpha: .2 });
        g.circle(h.x, h.y - 34 + bob, 12).fill(0x2f4f6f).stroke({ width: 2, color: INK });
        g.circle(h.x + 3, h.y - 35 + bob, 4).fill(0xff7a29);
        for (let i = 0; i < (h.data.maxHp ?? 3); i++) g.rect(h.x - 9 + i * 7, h.y - 52 + bob, 5, 3).fill(i < (h.data.hp ?? 0) ? 0xff7a29 : 0x3a4a66);
        break;
      }
      case 'ssr2-tile': {
        // Femke's infected floor tile with drifting spores
        const s = h.r * .9;
        g.poly([h.x - s, h.y, h.x, h.y - s * .42, h.x + s, h.y, h.x, h.y + s * .42]).fill({ color: 0x9be15d, alpha: .22 * fade }).stroke({ width: 2, color: 0x4a6b52, alpha: .7 * fade });
        for (let i = 0; i < 4; i++) {
          const a = i * 1.6 + h.id;
          g.circle(h.x + Math.cos(a + t) * s * .5, h.y - 8 - ((t * 20 + i * 9) % 26), 3).fill({ color: 0x9be15d, alpha: .7 * fade });
        }
        break;
      }
      case 'ssr2-ink': {
        const a = h.data.heading ?? 0;
        const ux = Math.cos(a), uy = Math.sin(a);
        if (h.data.type === 0) {
          // the ink serpent: a slithering wave along its heading
          for (let i = 0; i < 6; i++) {
            const w = Math.sin(t * 12 - i) * 6;
            const x = h.x - ux * i * 7 - uy * w, y = h.y - uy * i * 7 + ux * w;
            g.circle(x, y - 6, 6 - i * .6).fill({ color: 0x1f1b2e, alpha: fade }).stroke({ width: 1, color: 0xc0392b, alpha: fade });
          }
        } else {
          // the ink dragon: a head with spread wings, hovering
          const y = h.y - 48;
          g.poly([h.x + ux * 22, y + uy * 22, h.x - uy * 26, y + ux * 26, h.x - ux * 12, y - uy * 12, h.x + uy * 26, y - ux * 26])
            .fill({ color: 0x1f1b2e, alpha: .9 * fade }).stroke({ width: 2, color: 0xc0392b, alpha: fade });
          g.circle(h.x + ux * 18, y + uy * 18 - 2, 3).fill({ color: 0xc0392b, alpha: fade });
        }
        break;
      }
      case 'ssr2-plant': {
        if (h.data.plant === 1) {
          // venus flytrap: its reach ring and the snapping jaws
          const snap = Math.abs(Math.sin(t * 3.5));
          g.ellipse(h.x, h.y, h.r, h.r * .42).stroke({ width: 2, color: 0xd65db1, alpha: .45 * fade });
          g.rect(h.x - 2, h.y - 26, 4, 26).fill({ color: 0x2e5e3a, alpha: fade });
          g.poly([h.x, h.y - 28, h.x - 16, h.y - 40 - 10 * snap, h.x - 4, h.y - 28]).fill({ color: 0x5fae4a, alpha: fade }).stroke({ width: 2, color: 0xd65db1, alpha: fade });
          g.poly([h.x, h.y - 28, h.x + 16, h.y - 40 - 10 * snap, h.x + 4, h.y - 28]).fill({ color: 0x5fae4a, alpha: fade }).stroke({ width: 2, color: 0xd65db1, alpha: fade });
        } else if (h.data.plant === 2) {
          // healing aloe: its reach ring and spiky leaves
          g.ellipse(h.x, h.y, h.r, h.r * .42).fill({ color: 0x7fd36a, alpha: .1 * fade }).stroke({ width: 2, color: 0x7fd36a, alpha: .5 * fade });
          for (const dx of [-10, -4, 4, 10]) g.poly([h.x + dx * .4, h.y, h.x + dx * 1.6, h.y - 30 + Math.abs(dx), h.x + dx * .4 + 3, h.y]).fill({ color: 0x7fbf7a, alpha: fade });
        } else {
          // a seedling; once grown (3 s) a specimen with its regeneration ring
          const grown = h.age >= 3;
          if (grown) g.ellipse(h.x, h.y, 90, 38).stroke({ width: 1, color: 0x7fd36a, alpha: .3 * fade });
          const size = grown ? 16 : 6 + 6 * h.age / 3;
          g.moveTo(h.x, h.y).lineTo(h.x, h.y - size).stroke({ width: 2, color: 0x2e5e3a, alpha: fade });
          g.ellipse(h.x - size * .35, h.y - size, size * .35, size * .18).fill({ color: 0x5fae4a, alpha: fade });
          g.ellipse(h.x + size * .35, h.y - size * .8, size * .35, size * .18).fill({ color: 0x5fae4a, alpha: fade });
          if (grown) g.circle(h.x, h.y - size - 3, 4).fill({ color: 0xd65db1, alpha: fade });
        }
        break;
      }
      case 'ssr2-wheel': {
        // Rupert's roulette wheel decal: alternating red and black pockets around a green zero
        const spin = t * (h.age < .65 ? 9 : 2);
        const n = 12;
        for (let i = 0; i < n; i++) {
          const a0 = spin + i / n * Math.PI * 2, a1 = a0 + Math.PI * 2 / n;
          g.poly([h.x, h.y, h.x + Math.cos(a0) * h.r, h.y + Math.sin(a0) * h.r * .42, h.x + Math.cos(a1) * h.r, h.y + Math.sin(a1) * h.r * .42])
            .fill({ color: i === 0 ? 0x2f9e44 : i % 2 ? 0xb3262e : 0x1b1b1b, alpha: .55 * fade });
        }
        g.ellipse(h.x, h.y, h.r, h.r * .42).stroke({ width: 3, color: 0xd4af37, alpha: fade });
        g.circle(h.x + Math.cos(-spin * 1.7) * h.r * .8, h.y + Math.sin(-spin * 1.7) * h.r * .34, 4).fill({ color: 0xffffff, alpha: fade });
        break;
      }
      case 'ssr2-quantum': {
        if (h.data.type === 1) {
          // a probability cloud: overlapping translucent puffs
          for (let i = 0; i < 5; i++) {
            const a = i / 5 * Math.PI * 2 + t * 2;
            g.circle(h.x + Math.cos(a) * h.r * .4, h.y - 30 + Math.sin(a) * h.r * .25, h.r * .45).fill({ color: 0x7df9ff, alpha: .12 * fade });
          }
        } else {
          // Akosua's quantum copy: a faint shimmering silhouette
          const flicker = .18 + .1 * Math.abs(Math.sin(t * 7 + h.id));
          g.ellipse(h.x, h.y - 34, 14, 30).fill({ color: 0x7df9ff, alpha: flicker }).stroke({ width: 1, color: 0x7df9ff, alpha: flicker * 2 });
          g.circle(h.x, h.y - 70, 9).fill({ color: 0x7df9ff, alpha: flicker });
        }
        break;
      }
    }
  }

  syncBattlefield(sim: Sim, viewer?: BattleSide) {
    const inOrbit = sim.fighters.find(f => sim.alive(f) && sim.battlefield(f) && (viewer === undefined || f.team === viewer));
    const view = inOrbit ? sim.battlefield(inOrbit) : 0;
    if (view !== this.viewedBattlefield) this.fx.clear();
    this.viewedBattlefield = view;
    return view;
  }

  private drawLunarBackdrop(sim: Sim, dt: number, viewer?: BattleSide) {
    const view = this.syncBattlefield(sim, viewer);
    this.lunarFade += (Number(view !== 0) - this.lunarFade) * Math.min(1, 8 * dt);
    if (this.lunarFade > .01 && !this.lunarBackdrop) {
      const painting = propTex('sr-moon-crater');
      if (painting) {
        const layer = this.lunarBackdrop = new Container();
        const w = this.arenaSize / .70, h = this.arenaSize / .48, x0 = -w * .15, y0 = -h * .32;
        // The painting is square: mirror it outward so a full-bleed layout never shows the original arena beside the Moon.
        for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
          const sp = new Sprite(painting);
          sp.scale.set(w / painting.width * (dx ? -1 : 1), h / painting.height * (dy ? -1 : 1));
          sp.position.set(x0 + (dx > 0 ? 2 * w : 0), y0 + (dy > 0 ? 2 * h : 0));
          layer.addChild(sp);
        }
        this.floor.addChild(layer);
      }
    }
    if (this.lunarBackdrop) {
      this.lunarBackdrop.alpha = this.lunarFade;
      this.lunarBackdrop.visible = this.lunarFade > .01;
    }
  }

  render(sim: Sim, alpha: number, wallDt: number, simDt: number, viewer?: BattleSide, ssrZoom = 1, combatElapsed = simDt, playback = 1) {
    const dt = wallDt;
    const combatDt = wallDt * COMBAT_PACE * playback;
    this.time += combatDt;
    // mid-fight only small textures go up ahead of use; a big sheet left over uploads on first use as before
    this.warmer.update(4, this.prefight ? Infinity : 512 * 512);
    this.drawLunarBackdrop(sim, dt, viewer);
    for (const [i, v] of this.views.entries()) {
      v.root.visible = sim.battlefield(sim.fighters[i]) === this.viewedBattlefield && !sim.fighters[i].kit.ssrSubmerged;
      v.update(alpha, combatDt, simDt, sim.t);
    }
    const features = this.viewedBattlefield === 0 ? sim.arenaFeatures : [];
    const painted = this.terrainSprites.draw(this.arenaId, features);
    drawArenaFeatures(this.terrainFloor, this.terrainAir, features, painted);
    this.drawHazards(sim, alpha);
    this.drawSsrLayers(sim, alpha);
    this.fx.update(combatDt, combatElapsed);

    // camera: the whole box is always in view; KO pushes in on the loser
    const fit = this.fit();
    let tx = fit.cx, ty = fit.cy, tz = fit.zoom;
    const sequence = sim.cinematic;
    const a = sequence && sim.fighters[sequence.a], b = sequence && sim.fighters[sequence.b];
    const entrance = a?.def.id === 'beekeeper' || a?.def.id === 'zookeeper';
    const look = a && b && ssrZoom > 1 && sim.battlefield(a) === this.viewedBattlefield
      ? { x: entrance ? a.x : (a.x + b.x) / 2, y: (entrance ? a.y : (a.y + b.y) / 2) - 48 - (b.kit.ssrLift ?? 0) / 2, zoomMul: ssrZoom }
      : this.focus;
    if (look) {
      tx = look.x;
      ty = look.y;
      tz = fit.zoom * look.zoomMul;
      // keep the painted arena filling the frame: never pan past its edges
      const hw = Math.max(0, fit.worldW / 2 - fit.aw / 2 / tz), hh = Math.max(0, fit.worldH / 2 - fit.ah / 2 / (tz * DEPTH.k));
      tx = Math.max(fit.cx - hw, Math.min(fit.cx + hw, tx));
      ty = Math.max(fit.cy - hh, Math.min(fit.cy + hh, ty));
    }
    const k = 1 - Math.exp(-dt * (look ? 6 : 4));
    this.camX += (tx - this.camX) * k;
    this.camY += (ty - this.camY) * k;
    this.zoom += (tz - this.zoom) * k;

    const j = this.juice;
    const z = this.zoom * (1 + j.punch * (sim.opts.royale ? 0.45 : 1));
    this.world.pivot.set(this.camX, this.camY);
    this.world.position.set(fit.sx + j.shakeX + j.kickX, fit.sy + j.shakeY + j.kickY);
    this.world.scale.set(z, z * DEPTH.k);
    this.world.rotation = j.shakeRot;
  }
}
