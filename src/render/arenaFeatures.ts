import { Container, Rectangle, Sprite, Texture, type Graphics } from 'pixi.js';
import { propTex } from './art';
import type { ArenaFeature } from '../sim/arenaFeatures';
import { DEPTH } from './depth';

const inks: Record<ArenaFeature['kind'], number> = {
  steam: 0xf3e1c9, sticky: 0x7c6440, rubble: 0xd3ac72, fracture: 0x80e6e1,
  gust: 0xc0edda, rail: 0xffcc73, meteor: 0xff8f47, ice: 0xaeebff,
  cover: 0xe0b264, spores: 0xd0e875, crate: 0xf0ad56, spray: 0x74d9ed,
  barrier: 0xeec461, heal: 0x96f2ad, bollard: 0xdec89b, bale: 0xf2cc75, spotlight: 0xffeba8, lift: 0x9dabff,
};

/** Map objects read as "the arena", not a hero skill: 70% opacity and one neutral outline. Warnings stay opaque. */
export const MAP_OBJECT_ALPHA = .7;
const K = MAP_OBJECT_ALPHA;
const OUTLINE = 0x3b302a;

export function drawArenaFeatures(floor: Graphics, air: Graphics, features: readonly ArenaFeature[], painted = false) {
  floor.clear();
  air.clear();
  const depth = DEPTH.k;
  for (const feature of features) {
    const { kind, phase, x, y, radius: r, progress: p } = feature;
    const tint = inks[kind];
    const x2 = feature.x2 ?? x;
    const y2 = feature.y2 ?? y;
    const lane = feature.x2 !== undefined;
    if (kind === 'bale') {
      drawBale(floor, feature);
      if (!painted && phase === 'active') {
        const bx = x + (x2 - x) * p;
        floor.ellipse(bx, y, r, r / depth * .5).fill({ color: 0xe0b45a, alpha: K * .9 }).stroke({ color: OUTLINE, width: 3, alpha: K });
      }
      continue;
    }
    if (kind === 'spray') {
      drawSpray(floor, air, feature);
      continue;
    }
    if (phase === 'warning') {
      const pulse = .34 + .29 * p;
      if (lane) {
        floor.moveTo(x, y).lineTo(x2, y2).stroke({ width: r * 2, color: 0x261e1d, alpha: .5 });
        floor.moveTo(x, y).lineTo(x2, y2).stroke({ width: r * 1.72, color: tint, alpha: pulse });
        floor.moveTo(x, y).lineTo(x2, y2).stroke({ width: 3, color: 0x2a1c1b, alpha: .8 });
      } else {
        floor.circle(x, y, r).fill({ color: tint, alpha: .15 + .19 * p })
          .stroke({ color: 0x271a1b, width: 6, alpha: .7 })
          .stroke({ color: tint, width: 3, alpha: .95 });
        floor.circle(x, y, r * p).stroke({ color: tint, width: 2, alpha: .75 });
      }
    }

    if (painted) continue;

    if (kind === 'meteor' || kind === 'rubble') {
      const falling = phase === 'warning' ? Math.max(0, (p - .19) / .81) : 1;
      const base = phase === 'warning' ? (1 - falling * falling) * r * 4.4 : 0;
      const ox = (1 - falling) * r * .61, oy = base / depth;
      if (falling > 0 && (phase === 'warning' || kind === 'rubble' || p < .55)) {
        if (kind === 'meteor') {
          air.moveTo(x + ox * 1.35, y - oy - r * 1.95 / depth).lineTo(x + ox, y - oy)
            .stroke({ color: 0xfd622a, width: r * .44, cap: 'round', alpha: K * (.7) });
          air.moveTo(x + ox * 1.2, y - oy - r * 1.41 / depth).lineTo(x + ox, y - oy)
            .stroke({ color: 0xffc672, width: r * .17, cap: 'round', alpha: K * (.83) });
        }
        air.poly([x + ox - r*.31, y - oy, x + ox - r*.23, y - oy - r*.37/depth, x + ox + r*.13, y - oy - r*.43/depth,
          x + ox + r*.34, y - oy - r*.21/depth, x + ox + r*.17, y - oy + r*.15/depth])
          .fill({ color: kind === 'meteor' ? 0x604146 : 0x76645c, alpha: K })
          .stroke({ color: OUTLINE, width: 3, alpha: K * (.86) });
      }
      if (phase === 'active') {
        const fade = 1 - p;
        if (kind === 'rubble') {
          floor.circle(x, y, r).fill({ color: 0x49362e, alpha: K * (.56) }).stroke({ color: OUTLINE, width: 3, alpha: K * (.8) });
          for (let i = 0; i < 5; i++) {
            const a = .32 + i * Math.PI * .4, dx = Math.cos(a) * r * .53, dy = Math.sin(a) * r * .54;
            air.poly([x+dx-r*.22,y+dy,x+dx-r*.11,y+dy-r*.18/depth,x+dx+r*.14,y+dy-r*.15/depth,
              x+dx+r*.25,y+dy+r*.07/depth,x+dx-r*.04,y+dy+r*.16/depth])
              .fill({ color: i % 2 ? 0x867467 : 0x6c6059, alpha: K }).stroke({ color: 0x4d3c32, width: 2, alpha: K });
          }
        } else {
          floor.circle(x, y, r * (.55 + p * .45)).fill({ color: 0x3d251c, alpha: K * (.24 * fade) })
            .stroke({ color: OUTLINE, width: 4 * fade, alpha: K * (.84 * fade) });
        }
      }
      continue;
    }

    if (phase !== 'active') continue;
    switch (kind) {
      case 'steam':
        floor.circle(x, y, r).fill({ color: 0x54443d, alpha: K * (.38) }).stroke({ color: OUTLINE, width: 4, alpha: K * (.85) });
        for (let i = 0; i < 4; i++) {
          const flow = (p * 2 + i / 4) % 1;
          air.ellipse(x + (i - 1.5) * r * .22, y - flow * r * 1.1 / depth, r * (.19 + flow * .22), r * .28 / depth)
            .fill({ color: tint, alpha: K * (.65 * (1 - flow)) });
        }
        break;
      case 'sticky':
        floor.ellipse(x, y, r, r).fill({ color: 0x4b3422, alpha: K * (.48) })
          .stroke({ color: 0xc5a879, width: 4, alpha: K * (.78) });
        for (let i = 0; i < 3; i++) floor.ellipse(x - r * .22, y + r * .16, r * (.32 + i * .15), r * (.16 + i * .08))
          .stroke({ color: 0xe6c388, width: 2, alpha: K * (.3) });
        break;
      case 'fracture':
        floor.poly([x-r*.85,y-r*.46,x-r*.44,y-r*.9,x+r*.35,y-r*.94,x+r*.94,y-r*.35,
          x+r*.91,y+r*.3,x+r*.38,y+r*.88,x-r*.34,y+r*.91,x-r*.92,y+r*.29])
          .fill({ color: 0x192b38, alpha: K * (.88) }).stroke({ color: OUTLINE, width: 5, alpha: K * (.86) });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5 + .11) * Math.PI * 2;
          const dx = Math.cos(a) * r, dy = Math.sin(a) * r;
          floor.moveTo(x + dx*.63, y + dy*.63).lineTo(x+dx*1.01, y+dy*.89).lineTo(x+dx*1.18, y+dy*1.12)
            .stroke({ color: OUTLINE, width: 3, alpha: K * (.85) });
        }
        break;
      case 'gust': {
        const dx = lane ? (x2 - x) : r * 2, dy = lane ? (y2 - y) : 0;
        const fromX = lane ? x : x - r, fromY = y;
        const length = Math.hypot(dx, dy) || 1;
        for (let i = 0; i < 6; i++) {
          const travel = (p + i * .168) % 1;
          const side = r * (i % 3 - 1) * .68;
          const sx = fromX + travel*dx - (dy/length)*side, sy = fromY + travel*dy + (dx/length)*side;
          const tipX = sx + dx/length*r*.58, tipY = sy + dy/length*r*.58;
          floor.moveTo(sx, sy).lineTo(tipX, tipY)
            .stroke({ color: tint, width: 4, alpha: K * .67, cap: 'round' });
        }
        break;
      }
      case 'rail': {
        floor.moveTo(x, y).lineTo(x2, y2).stroke({ width: r * 2, color: 0x6c492f, alpha: K * (.73) });
        floor.moveTo(x, y).lineTo(x2, y2).stroke({ width: 4, color: OUTLINE, alpha: K * (.76) });
        const cx = x + (x2 - x) * p, cy = y + (y2 - y) * p;
        air.roundRect(cx - r * 1.08, cy - r * .84 / depth, r * 2.16, r * 1.03 / depth, 8)
          .fill({ color: 0x4b6063, alpha: K * (.94) }).stroke({ color: OUTLINE, width: 4, alpha: K * (.95) });
        for (let i = 0; i < 3; i++) air.rect(cx + r * (.56 * i - .78), cy - r * .63 / depth, r * .39, r * .33 / depth)
          .fill({ color: 0xf6dfab, alpha: K * (.92) });
        break;
      }
      case 'ice':
        floor.circle(x, y, r).fill({ color: 0x93def1, alpha: K * (.38) }).stroke({ color: OUTLINE, width: 3, alpha: K * (.93) });
        for (let i = 0; i < 4; i++) {
          const oy = (i - 1.5) * r * .35;
          floor.moveTo(x - r * (.75 - i * .07), y + oy).lineTo(x + r * (.24 + i * .09), y + oy - r * .32)
            .stroke({ color: 0xecfbff, width: 2, alpha: K * (.64) });
        }
        break;
      case 'crate':
      case 'barrier':
      case 'bollard':
      case 'cover':
        floor.circle(x, y, r).fill({ color: 0x332721, alpha: K * (.6) });
        air.roundRect(x - r * .86, y - r * .77 / depth, r * 1.72, r * 1.08 / depth, 8)
          .fill({ color: 0x775d42, alpha: K * (.97) }).stroke({ color: 0x41302a, width: 5, alpha: K * (1) });
        air.roundRect(x - r * .7, y - r * .63 / depth, r * 1.4, r * .26 / depth, 4).fill({ color: tint, alpha: K * (.88) });
        break;
      case 'heal':
      case 'lift':
      case 'spotlight':
      case 'spores':
        floor.circle(x, y, r).fill({ color: 0x6e812d, alpha: K * (.34) }).stroke({ color: OUTLINE, width: 4, alpha: K * (.8) });
        for (let i = 0; i < 10; i++) {
          const a = i * 2.4 + p;
          const lift = (p * 1.7 + i * .21) % 1;
          air.circle(x + Math.cos(a) * r * (.18 + i * .068), y + Math.sin(a) * r * .55 - lift * r * .6 / depth,
            2.6 + i % 3).fill({ color: tint, alpha: K * (.65 * (1 - lift)) });
        }
        break;
    }
  }
}


/** Farm & Harbour bale: a faint shadow and soft dust slide in as the warning, then dust trails the rolling bale. */
function drawBale(floor: Graphics, feature: ArenaFeature) {
  const { x, y, radius: r, progress: p, phase } = feature;
  const x2 = feature.x2 ?? x;
  const dir = Math.sign(x2 - x) || 1;
  const depth = DEPTH.k;
  if (phase === 'warning') {
    // a quiet lane hint and a shadow easing in from the edge
    floor.moveTo(x, y).lineTo(x2, y).stroke({ width: r * 1.1, color: 0x5a4630, alpha: .1 + .08 * p });
    const head = x + dir * r * (.2 + 1.8 * p * p);
    floor.ellipse(head, y + r * .25, r * (.55 + .35 * p), r * .32 / depth).fill({ color: 0x2a2018, alpha: .12 + .2 * p });
    for (let i = 0; i < 4; i++) {
      const t = (p * 1.4 + i * .23) % 1;
      floor.circle(head - dir * r * (.5 + t * 1.3), y + r * (.15 - .1 * i), r * (.14 + t * .16))
        .fill({ color: 0xd9c49b, alpha: .22 * (1 - t) * Math.min(1, p * 3) });
    }
    return;
  }
  const bx = x + (x2 - x) * p;
  floor.ellipse(bx, y + r * .3, r * .9, r * .3 / depth).fill({ color: 0x2a2018, alpha: .24 });
  for (let i = 0; i < 5; i++) {
    const t = (p * 6 + i * .2) % 1;
    floor.circle(bx - dir * r * (.7 + t * 1.6), y + r * (.25 - .08 * (i % 3)), r * (.12 + t * .2))
      .fill({ color: 0xd9c49b, alpha: .3 * (1 - t) });
  }
}

/** Downtown spray: a depth-squashed puddle at the vent with a jet rising vertically, then the water sheet along its sweep. */
function drawSpray(floor: Graphics, air: Graphics, feature: ArenaFeature) {
  const { x, y, radius: r, progress: p, phase } = feature;
  const x2 = feature.x2 ?? x, y2 = feature.y2 ?? y;
  const depth = DEPTH.k;
  if (phase === 'warning') {
    floor.ellipse(x, y, r, r / depth).fill({ color: 0x74d9ed, alpha: .15 + .19 * p })
      .stroke({ color: 0x271a1b, width: 6, alpha: .7 }).stroke({ color: 0x74d9ed, width: 3, alpha: .95 });
    floor.moveTo(x, y).lineTo(x2, y2).stroke({ width: 3, color: 0x74d9ed, alpha: .35 + .4 * p });
    return;
  }
  const fade = p > .88 ? (1 - p) / .12 : 1;
  floor.ellipse(x, y, r, r / depth).fill({ color: 0x93def1, alpha: K * .4 * fade }).stroke({ color: OUTLINE, width: 3, alpha: K * fade });
  // the sweep the sim tests: a thin wet sheet on the floor along the segment
  floor.moveTo(x, y).lineTo(x2, y2).stroke({ width: r * .9, color: 0x9ee6f5, alpha: K * .28 * fade, cap: 'round' });
  const dx = x2 - x, dy = y2 - y;
  for (let i = 0; i < 8; i++) {
    const t = (p * 3 + i / 8) % 1;
    floor.ellipse(x + dx * t, y + dy * t, r * .22, r * .22 / depth).fill({ color: 0xecfbff, alpha: K * .6 * (1 - t) * fade });
  }
  // jet rising straight up from the vent
  const h = r * 1.6 / depth;
  air.moveTo(x, y).lineTo(x, y - h).stroke({ width: r * .28, color: 0xbff1fb, alpha: K * .7 * fade, cap: 'round' });
  for (let i = 0; i < 5; i++) {
    const t = (p * 4 + i / 5) % 1;
    air.circle(x + Math.sin(i * 2.1) * r * .3 * t, y - h * (1 - t * .4) + t * h * .5, r * .08 * (1 - t * .5))
      .fill({ color: 0xecfbff, alpha: K * .8 * (1 - t) * fade });
  }
}

/** +1 when a feature travels (or points) right, -1 left; drives which way warning art faces. */
export function featureDirection(feature: ArenaFeature) {
  if (feature.dir) return feature.dir;
  return feature.x2 !== undefined && feature.x2 < feature.x ? -1 : 1;
}

/** Render atlas cells in world space while retaining the exact simulation warning footprint. */
export class ArenaFeatureSprites {
  readonly layer = new Container({ sortableChildren: true });
  private texture?: Texture;
  private cells: Texture[] = [];
  private sprites: Sprite[] = [];

  draw(arena: string, features: readonly ArenaFeature[]) {
    const sheet = propTex(arena + '-interactions');
    if (sheet !== this.texture) {
      this.texture = sheet;
      this.cells = sheet ? Array.from({ length: 6 }, (_, index) => new Texture({
        source: sheet.source,
        frame: new Rectangle(index % 3 * 512, Math.floor(index / 3) * 512, 512, 512),
      })) : [];
    }
    let used = 0;
    if (sheet) for (const feature of features) {
      const { x, y, radius, phase, progress, kind, x2 } = feature;
      const active = phase === 'active';
      const rolling = kind === 'bale';
      // the bale's warning is the soft dust and shadow drawn by drawArenaFeatures, no arrow sprite
      if (rolling && !active) continue;
      const ground = ['spray', 'ice', 'sticky', 'fracture', 'spotlight'].includes(kind);
      const cell = rolling ? 4 : !active ? 1 : kind === 'crate' && progress >= .2 ? 4
        : (kind === 'meteor' || kind === 'steam') && progress < .3 ? 3
        : progress > .84 ? 4 : 2;
      const dir = featureDirection(feature);
      const sprite = this.sprites[used] ?? this.layer.addChild(new Sprite());
      this.sprites[used++] = sprite;
      sprite.texture = this.cells[cell];
      sprite.visible = true;
      sprite.rotation = 0;
      sprite.width = radius * (active ? 2.9 : 1.95);
      sprite.height = radius * (ground ? 2.2 : 2.9) / DEPTH.k;
      if (rolling) {
        // rolls along the lane: spin follows distance travelled, with a slight bounce
        const travelled = Math.abs(x2! - x) * progress;
        const bounce = Math.abs(Math.sin(travelled / (radius * 1.6))) * radius * .14;
        sprite.anchor.set(.5, .5);
        sprite.position.set(x + (x2! - x) * progress, y - sprite.height * .18 - bounce);
        sprite.rotation = dir * travelled / (radius * 1.25);
      } else {
        // spray and every other feature sit at their base point; the spray's jet is drawn procedurally
        sprite.anchor.set(.5, active && !ground ? .68 : .5);
        sprite.position.set(x, y);
      }
      sprite.zIndex = sprite.position.y;
      const fade = progress > .88 && !rolling ? Math.max(.12, (1 - progress) / .12) : 1;
      sprite.alpha = active ? MAP_OBJECT_ALPHA * fade : 1;
      sprite.scale.x = Math.abs(sprite.scale.x) * (dir < 0 ? -1 : 1);
    }
    for (let i = used; i < this.sprites.length; i++) this.sprites[i].visible = false;
    return !!sheet;
  }
}
