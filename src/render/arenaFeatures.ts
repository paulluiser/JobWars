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
            .stroke({ color: 0xfd622a, width: r * .44, cap: 'round', alpha: .7 });
          air.moveTo(x + ox * 1.2, y - oy - r * 1.41 / depth).lineTo(x + ox, y - oy)
            .stroke({ color: 0xffc672, width: r * .17, cap: 'round', alpha: .83 });
        }
        air.poly([x + ox - r*.31, y - oy, x + ox - r*.23, y - oy - r*.37/depth, x + ox + r*.13, y - oy - r*.43/depth,
          x + ox + r*.34, y - oy - r*.21/depth, x + ox + r*.17, y - oy + r*.15/depth])
          .fill({ color: kind === 'meteor' ? 0x604146 : 0x76645c })
          .stroke({ color: tint, width: 3, alpha: .86 });
      }
      if (phase === 'active') {
        const fade = 1 - p;
        if (kind === 'rubble') {
          floor.circle(x, y, r).fill({ color: 0x49362e, alpha: .56 }).stroke({ color: tint, width: 3, alpha: .8 });
          for (let i = 0; i < 5; i++) {
            const a = .32 + i * Math.PI * .4, dx = Math.cos(a) * r * .53, dy = Math.sin(a) * r * .54;
            air.poly([x+dx-r*.22,y+dy,x+dx-r*.11,y+dy-r*.18/depth,x+dx+r*.14,y+dy-r*.15/depth,
              x+dx+r*.25,y+dy+r*.07/depth,x+dx-r*.04,y+dy+r*.16/depth])
              .fill({ color: i % 2 ? 0x867467 : 0x6c6059 }).stroke({ color: 0x4d3c32, width: 2 });
          }
        } else {
          floor.circle(x, y, r * (.55 + p * .45)).fill({ color: 0x3d251c, alpha: .24 * fade })
            .stroke({ color: tint, width: 4 * fade, alpha: .84 * fade });
        }
      }
      continue;
    }

    if (phase !== 'active') continue;
    switch (kind) {
      case 'steam':
        floor.circle(x, y, r).fill({ color: 0x54443d, alpha: .38 }).stroke({ color: tint, width: 4, alpha: .85 });
        for (let i = 0; i < 4; i++) {
          const flow = (p * 2 + i / 4) % 1;
          air.ellipse(x + (i - 1.5) * r * .22, y - flow * r * 1.1 / depth, r * (.19 + flow * .22), r * .28 / depth)
            .fill({ color: tint, alpha: .65 * (1 - flow) });
        }
        break;
      case 'sticky':
        floor.ellipse(x, y, r, r).fill({ color: 0x4b3422, alpha: .48 })
          .stroke({ color: 0xc5a879, width: 4, alpha: .78 });
        for (let i = 0; i < 3; i++) floor.ellipse(x - r * .22, y + r * .16, r * (.32 + i * .15), r * (.16 + i * .08))
          .stroke({ color: 0xe6c388, width: 2, alpha: .3 });
        break;
      case 'fracture':
        floor.poly([x-r*.85,y-r*.46,x-r*.44,y-r*.9,x+r*.35,y-r*.94,x+r*.94,y-r*.35,
          x+r*.91,y+r*.3,x+r*.38,y+r*.88,x-r*.34,y+r*.91,x-r*.92,y+r*.29])
          .fill({ color: 0x192b38, alpha: .88 }).stroke({ color: tint, width: 5, alpha: .86 });
        for (let i = 0; i < 5; i++) {
          const a = (i / 5 + .11) * Math.PI * 2;
          const dx = Math.cos(a) * r, dy = Math.sin(a) * r;
          floor.moveTo(x + dx*.63, y + dy*.63).lineTo(x+dx*1.01, y+dy*.89).lineTo(x+dx*1.18, y+dy*1.12)
            .stroke({ color: tint, width: 3, alpha: .85 });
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
            .stroke({ color: tint, width: 4, alpha: .67, cap: 'round' });
        }
        break;
      }
      case 'rail': {
        floor.moveTo(x, y).lineTo(x2, y2).stroke({ width: r * 2, color: 0x6c492f, alpha: .73 });
        floor.moveTo(x, y).lineTo(x2, y2).stroke({ width: 4, color: tint, alpha: .76 });
        const cx = x + (x2 - x) * p, cy = y + (y2 - y) * p;
        air.roundRect(cx - r * 1.08, cy - r * .84 / depth, r * 2.16, r * 1.03 / depth, 8)
          .fill({ color: 0x4b6063, alpha: .94 }).stroke({ color: tint, width: 4, alpha: .95 });
        for (let i = 0; i < 3; i++) air.rect(cx + r * (.56 * i - .78), cy - r * .63 / depth, r * .39, r * .33 / depth)
          .fill({ color: 0xf6dfab, alpha: .92 });
        break;
      }
      case 'spray':
      case 'ice':
        floor.circle(x, y, r).fill({ color: 0x93def1, alpha: .38 }).stroke({ color: tint, width: 3, alpha: .93 });
        for (let i = 0; i < 4; i++) {
          const oy = (i - 1.5) * r * .35;
          floor.moveTo(x - r * (.75 - i * .07), y + oy).lineTo(x + r * (.24 + i * .09), y + oy - r * .32)
            .stroke({ color: 0xecfbff, width: 2, alpha: .64 });
        }
        break;
      case 'crate':
      case 'barrier':
      case 'bollard':
      case 'cover':
        floor.circle(x, y, r).fill({ color: 0x332721, alpha: .6 });
        air.roundRect(x - r * .86, y - r * .77 / depth, r * 1.72, r * 1.08 / depth, 8)
          .fill({ color: 0x775d42, alpha: .97 }).stroke({ color: 0x41302a, width: 5, alpha: 1 });
        air.roundRect(x - r * .7, y - r * .63 / depth, r * 1.4, r * .26 / depth, 4).fill({ color: tint, alpha: .88 });
        break;
      case 'heal':
      case 'lift':
      case 'spotlight':
      case 'bale':
      case 'spores':
        floor.circle(x, y, r).fill({ color: 0x6e812d, alpha: .34 }).stroke({ color: tint, width: 4, alpha: .8 });
        for (let i = 0; i < 10; i++) {
          const a = i * 2.4 + p;
          const lift = (p * 1.7 + i * .21) % 1;
          air.circle(x + Math.cos(a) * r * (.18 + i * .068), y + Math.sin(a) * r * .55 - lift * r * .6 / depth,
            2.6 + i % 3).fill({ color: tint, alpha: .65 * (1 - lift) });
        }
        break;
    }
  }
}


/** Render atlas cells in world space while retaining the exact simulation warning footprint. */
export class ArenaFeatureSprites {
  readonly layer = new Container();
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
      const { x, y, radius, phase, progress, kind, x2, y2 } = feature;
      const active = phase === 'active';
      const rolling = kind === 'bale';
      const lane = x2 !== undefined;
      const ground = ['spray', 'ice', 'sticky', 'fracture', 'spotlight'].includes(kind);
      const cell = !active ? 1 : kind === 'crate' && progress >= .2 ? 4
        : (kind === 'meteor' || kind === 'steam') && progress < .3 ? 3
        : progress > .84 && !rolling ? 4 : 2;
      const position = rolling ? progress : .5;
      const sx = lane ? x + (x2 - x) * position : x;
      const sy = lane ? y + ((y2 ?? y) - y) * position : y;
      const sprite = this.sprites[used] ?? this.layer.addChild(new Sprite());
      this.sprites[used++] = sprite;
      sprite.texture = this.cells[cell];
      sprite.visible = true;
      sprite.anchor.set(.5, active && !ground ? .68 : .5);
      sprite.width = (lane && !rolling && active ? Math.abs(x2 - x) : radius * (active ? 2.9 : 1.95));
      sprite.height = radius * (ground ? 2.2 : 2.9) / DEPTH.k;
      sprite.position.set(sx, sy);
      sprite.alpha = active ? (progress > .88 ? Math.max(.12, (1 - progress) / .12) : .94) : .75;
      sprite.scale.x = Math.abs(sprite.scale.x) * (lane && x2 < x ? -1 : 1);
    }
    for (let i = used; i < this.sprites.length; i++) this.sprites[i].visible = false;
    return !!sheet;
  }
}
