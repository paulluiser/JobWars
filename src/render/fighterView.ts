import { groundDepth } from './depthOrder';
import { pilotCastPose } from '../sim/pilotMoves';
import { followUpFor } from '../sim/heroMoves';
import { ARCHITECT_KIT_POSES, REDO_SPECIAL_POSES, redoFxShown, redoKitKey } from './redoKit';
import { formPose, formPoseFallback, mechPose, redoVariant, specialKitFrame, srVariant } from './srArt';
import { availableRedoPose, followUpFallback, IDLE_ENTER, IDLE_SPEED, motionPose, redoPose, ssrCombatPose } from './motionPose';
import { attackStyle } from '../data/attackStyles';
import { skillPose } from './skillSheet';
import { armIsBehind, WEAPON_POSES, type WeaponPose } from './rigPose';
import { BlurFilter, ColorMatrixFilter, Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { charArt, hasSprites, propTex, redoFxKey, type CharArt } from './art';
import { DEPTH } from './depth';
import type { Fighter } from '../sim/types';
import { kitMeter } from '../sim/meters';
import type { Fx } from './fx';
import type { Juice } from './juice';
import { feelOn, IMPACT_COLORS, impactKind } from './feel';

const INK = 0x2a1d14;
export const TEAM_COLORS = [0x3f9cff, 0xff5a46, 0x48c78e, 0xb68cff, 0xffc84c] as const;
/** On-screen size multiplier for fighters (sim radius stays the same). */
export const VIS = 1.15;
export const ROYALE_FIGHTER_SCALE = 0.78;

/** a job's signature colour, readable on the arena (white coats use their accent) */
export function castColor(d: { color: number; accent: number }) {
  const l = (((d.color >> 16) & 255) * 0.3 + ((d.color >> 8) & 255) * 0.59 + (d.color & 255) * 0.11) / 255;
  return l > 0.82 || l < 0.16 ? d.accent : d.color;
}

/** tool length from the hand pivot for the code-drawn tools (see drawTool) */
const TOOL_TIP: Record<string, number> = {
  chef: 64, firefighter: 84, electrician: 90, nurse: 46, courier: 64, fisher: 116,
  farmer: 84, builder: 88, miner: 80, welder: 84, plumber: 76, mechanic: 76, engineer: 100, pilot: 46, merchant: 76, waiter: 40,
  cleaner: 100, tailor: 70, barber: 70, doctor: 82, scientist: 64, teacher: 100, programmer: 52, accountant: 62, lawyer: 78,
  police: 70, soldier: 78, artist: 96, musician: 80, athlete: 84,
};

/** colour of the tool-tip glow while casting the active skill */
const CAST_GLOW: Record<string, number> = { chef: 0xff8a2a, firefighter: 0x7fd0ff, electrician: 0xfff27a, nurse: 0xfff27a, courier: 0xffc04a, fisher: 0xbfe8ff };

const HAIR: Record<string, number> = {
  chef: 0x3b2a20, firefighter: 0x2e221a, electrician: 0x1f1a17, nurse: 0x6b3e26, courier: 0x1b1410, fisher: 0x7a5230,
};

/** Job hats: the #1 silhouette cue (chef toque, fire helmet, hard hat, nurse cap, cap, bucket hat). */
function drawHat(g: Graphics, id: string, accent: number) {
  switch (id) {
    case 'chef':
      g.circle(-14, -122, 13).circle(0, -128, 15).circle(14, -122, 13).fill(0xfffdf6).stroke({ width: 3, color: INK });
      g.roundRect(-22, -118, 44, 18, 5).fill(0xfffdf6).stroke({ width: 3, color: INK });
      g.roundRect(-24, -104, 48, 9, 3).fill(0xf1ece0).stroke({ width: 3, color: INK });
      break;
    case 'firefighter':
      g.moveTo(-33, -88).arc(0, -90, 33, Math.PI, Math.PI * 2).closePath().fill(0xc9302a).stroke({ width: 3, color: INK });
      g.ellipse(0, -88, 44, 8).fill(0x9e221d).stroke({ width: 3, color: INK });
      g.poly([4, -118, 20, -118, 20, -102, 12, -96, 4, -102]).fill(0xf2c230).stroke({ width: 2, color: INK });
      break;
    case 'electrician':
      g.moveTo(-32, -90).arc(0, -92, 32, Math.PI, Math.PI * 2).closePath().fill(0xf5c518).stroke({ width: 3, color: INK });
      g.roundRect(-40, -93, 80, 8, 4).fill(0xe0ad0c).stroke({ width: 3, color: INK });
      g.poly([6, -120, -2, -106, 6, -106, 2, -96, 14, -110, 6, -110, 10, -120]).fill(INK);
      break;
    case 'nurse':
      g.poly([-22, -100, -18, -118, 18, -118, 22, -100]).fill(0xffffff).stroke({ width: 3, color: INK });
      g.rect(-3, -116, 6, 13).fill(accent).rect(-7, -112, 14, 6).fill(accent);
      break;
    case 'courier':
      g.moveTo(-31, -90).arc(0, -92, 31, Math.PI, Math.PI * 2).closePath().fill(0xf08a24).stroke({ width: 3, color: INK });
      g.roundRect(14, -96, 30, 9, 4).fill(0xd06f12).stroke({ width: 3, color: INK });
      g.roundRect(-10, -116, 20, 9, 2).fill(0xffffff).stroke({ width: 2, color: INK });
      break;
    case 'fisher':
      g.moveTo(-26, -96).quadraticCurveTo(0, -128, 26, -96).closePath().fill(0xe9c46a).stroke({ width: 3, color: INK });
      g.ellipse(0, -94, 42, 9).fill(0xd9ad45).stroke({ width: 3, color: INK });
      g.circle(16, -108, 3.5).fill(0x3f7d5a).stroke({ width: 1.5, color: INK });
      break;
    default: {
      const [style, col] = HATS[id] ?? ['none', accent];
      genericHat(g, style, col);
    }
  }
}

type HatStyle = 'hardhat' | 'cap' | 'wide' | 'helmet' | 'beanie' | 'beret' | 'band' | 'visor' | 'goggles' | 'phones' | 'peaked' | 'mask' | 'lamp' | 'mirror' | 'none';
const HATS: Record<string, [HatStyle, number]> = {
  farmer: ['wide', 0xe3c16f], builder: ['hardhat', 0xf5f5f0], miner: ['lamp', 0x4a4f57], welder: ['mask', 0x3c4650],
  plumber: ['beanie', 0x264653], mechanic: ['goggles', 0x5b7083], engineer: ['hardhat', 0x3a86ff], pilot: ['goggles', 0x7b4a2a],
  merchant: ['visor', 0x2d6a4f], waiter: ['none', 0], cleaner: ['band', 0x4361ee], tailor: ['none', 0], barber: ['none', 0],
  doctor: ['mirror', 0xc0c7d0], scientist: ['goggles', 0x80ffdb], teacher: ['none', 0], programmer: ['phones', 0x4cc9f0],
  accountant: ['visor', 0x43aa8b], lawyer: ['none', 0], police: ['peaked', 0x14213d], soldier: ['helmet', 0x283618],
  artist: ['beret', 0xe63946], musician: ['none', 0], athlete: ['band', 0x219ebc],
};

function genericHat(g: Graphics, style: HatStyle, c: number) {
  switch (style) {
    case 'hardhat':
      g.moveTo(-32, -90).arc(0, -92, 32, Math.PI, Math.PI * 2).closePath().fill(c).stroke({ width: 3, color: INK });
      g.roundRect(-40, -93, 80, 8, 4).fill(c).stroke({ width: 3, color: INK });
      break;
    case 'helmet':
    case 'lamp':
      g.moveTo(-33, -86).arc(0, -88, 33, Math.PI, Math.PI * 2).closePath().fill(c).stroke({ width: 3, color: INK });
      if (style === 'lamp') g.circle(12, -108, 8).fill(0xffd23f).stroke({ width: 2.5, color: INK });
      break;
    case 'cap':
    case 'peaked':
      g.moveTo(-31, -90).arc(0, -92, 31, Math.PI, Math.PI * 2).closePath().fill(c).stroke({ width: 3, color: INK });
      g.roundRect(10, -96, 34, 9, 4).fill(c).stroke({ width: 3, color: INK });
      if (style === 'peaked') g.circle(0, -108, 5).fill(0xfca311).stroke({ width: 2, color: INK });
      break;
    case 'wide':
      g.moveTo(-24, -98).quadraticCurveTo(0, -126, 24, -98).closePath().fill(c).stroke({ width: 3, color: INK });
      g.ellipse(0, -96, 50, 10).fill(c).stroke({ width: 3, color: INK });
      break;
    case 'beanie':
      g.moveTo(-31, -86).arc(0, -90, 31, Math.PI, Math.PI * 2).closePath().fill(c).stroke({ width: 3, color: INK });
      g.roundRect(-32, -94, 64, 10, 4).fill(c).stroke({ width: 3, color: INK });
      break;
    case 'beret':
      g.ellipse(4, -108, 34, 12).fill(c).stroke({ width: 3, color: INK });
      g.circle(4, -120, 4).fill(c).stroke({ width: 2, color: INK });
      break;
    case 'band':
      g.roundRect(-31, -100, 62, 9, 3).fill(c).stroke({ width: 2.5, color: INK });
      break;
    case 'visor':
      g.roundRect(-30, -102, 60, 7, 3).fill(c).stroke({ width: 2.5, color: INK });
      g.roundRect(8, -100, 32, 8, 4).fill(c).stroke({ width: 2.5, color: INK });
      break;
    case 'goggles':
      g.roundRect(-30, -104, 60, 6, 3).fill(0x4a3426);
      g.circle(-6, -102, 9).circle(14, -102, 9).fill(c).stroke({ width: 3, color: INK });
      break;
    case 'phones':
      g.arc(0, -84, 34, Math.PI * 1.05, Math.PI * 1.95).stroke({ width: 5, color: INK });
      g.roundRect(-38, -92, 10, 20, 4).fill(c).stroke({ width: 2.5, color: INK });
      break;
    case 'mask':
      g.roundRect(-26, -128, 52, 26, 6).fill(c).stroke({ width: 3, color: INK });
      g.roundRect(-14, -122, 28, 8, 3).fill(0x2a3a4a);
      break;
    case 'mirror':
      g.roundRect(-30, -102, 60, 6, 3).fill(0x4a4a50);
      g.circle(-4, -106, 10).fill(c).stroke({ width: 3, color: INK });
      break;
  }
}

/** Job tools, drawn pointing up from the hand pivot (0,0). */
function drawTool(g: Graphics, id: string) {
  switch (id) {
    case 'chef': // cleaver
      g.roundRect(-3.5, -20, 7, 24, 2).fill(0x5b3a22).stroke({ width: 2.5, color: INK });
      g.poly([-4, -20, 22, -20, 24, -66, -4, -66]).fill(0xdfe6ee).stroke({ width: 3, color: INK });
      g.circle(14, -58, 3).fill(INK);
      g.moveTo(22, -24).lineTo(23, -62).stroke({ width: 2, color: 0xffffff });
      break;
    case 'firefighter': // axe
      g.roundRect(-4, -78, 8, 82, 3).fill(0xb98a52).stroke({ width: 2.5, color: INK });
      g.poly([4, -76, 30, -86, 34, -58, 4, -62]).fill(0xd63b2a).stroke({ width: 3, color: INK });
      g.poly([-4, -76, -14, -70, -4, -64]).fill(0x9aa3ad).stroke({ width: 2.5, color: INK });
      break;
    case 'electrician': // insulated voltage rod
      g.roundRect(-5, -26, 10, 30, 4).fill(0xf5c518).stroke({ width: 2.5, color: INK });
      g.rect(-5, -18, 10, 4).fill(INK);
      g.roundRect(-2.5, -76, 5, 52, 2).fill(0xc2ccd6).stroke({ width: 2, color: INK });
      g.poly([0, -92, -8, -76, 8, -76]).fill(0xfff27a).stroke({ width: 2, color: INK });
      break;
    case 'nurse': // defibrillator paddle
      g.roundRect(-5, -22, 10, 26, 4).fill(0xf2f2f2).stroke({ width: 2.5, color: INK });
      g.roundRect(-16, -48, 32, 28, 8).fill(0xffffff).stroke({ width: 3, color: INK });
      g.roundRect(-12, -46, 24, 6, 3).fill(0xec6f95);
      g.moveTo(0, 4).bezierCurveTo(-20, 20, -30, 0, -26, -16).stroke({ width: 3, color: 0x555555 });
      break;
    case 'courier': // parcel on a strap
      g.moveTo(0, 0).lineTo(0, -30).stroke({ width: 4, color: 0x4a3426 });
      g.roundRect(-20, -66, 40, 36, 4).fill(0xc8935a).stroke({ width: 3, color: INK });
      g.rect(-3, -66, 6, 36).fill(0xe9d8a6);
      g.roundRect(4, -58, 12, 8, 2).fill(0xffffff).stroke({ width: 1.5, color: INK });
      break;
    case 'fisher': // long rod with line and hook
      g.roundRect(-3.5, -14, 7, 18, 3).fill(0x5b3a22).stroke({ width: 2.5, color: INK });
      g.moveTo(0, -14).lineTo(2, -118).stroke({ width: 5, color: INK });
      g.moveTo(0, -14).lineTo(2, -118).stroke({ width: 2.5, color: 0xd9b26a });
      g.circle(-6, -12, 6).fill(0x9aa3ad).stroke({ width: 2, color: INK });
      g.moveTo(2, -118).lineTo(16, -72).stroke({ width: 1.2, color: 0xffffff });
      g.circle(16, -70, 3).stroke({ width: 2, color: 0x9aa3ad });
      break;
    default:
      genericTool(g, id);
  }
}

/** Placeholder tools for the M4 jobs (real art replaces these). Pointing up from the hand at (0,0). */
function genericTool(g: Graphics, id: string) {
  const handle = (len: number, col = 0x8a5a33) => g.roundRect(-4, -len, 8, len + 4, 3).fill(col).stroke({ width: 2.5, color: INK });
  switch (id) {
    case 'farmer': handle(84); g.moveTo(0, -84).quadraticCurveTo(40, -96, 48, -64).lineTo(36, -70).quadraticCurveTo(30, -84, 0, -78).closePath().fill(0xdfe6ee).stroke({ width: 3, color: INK }); break;
    case 'builder': handle(70); g.roundRect(-24, -92, 48, 26, 6).fill(0x6c757d).stroke({ width: 3, color: INK }); break;
    case 'miner': handle(72); g.moveTo(-34, -66).quadraticCurveTo(0, -92, 34, -66).lineTo(30, -62).quadraticCurveTo(0, -82, -30, -62).closePath().fill(0x9aa3ad).stroke({ width: 3, color: INK }); break;
    case 'welder': handle(26, 0x3c4650); g.roundRect(-6, -60, 12, 34, 4).fill(0xc0c7d0).stroke({ width: 2.5, color: INK }); g.poly([0, -84, -8, -60, 8, -60]).fill(0xff9a3c); break;
    case 'plumber': case 'mechanic':
      handle(56, id === 'plumber' ? 0xd62828 : 0x6c757d);
      g.roundRect(-14, -76, 28, 22, 5).fill(0x9aa3ad).stroke({ width: 3, color: INK });
      g.rect(-6, -76, 12, 10).fill(0x5b6470); break;
    case 'engineer': g.roundRect(-4, -100, 8, 104, 2).fill(0xf2f2f2).stroke({ width: 2, color: INK }); for (let y = -96; y < 0; y += 16) g.rect(-4, y, 8, 8).fill(0xd62828); break;
    case 'pilot': case 'soldier':
      g.roundRect(-6, -14, 12, 18, 3).fill(0x4a3426).stroke({ width: 2.5, color: INK });
      g.roundRect(-8, id === 'soldier' ? -78 : -46, 16, id === 'soldier' ? 66 : 34, 4).fill(id === 'soldier' ? 0x3d4a2a : 0xf08a24).stroke({ width: 3, color: INK }); break;
    case 'merchant': g.roundRect(-24, -76, 48, 60, 4).fill(0x8a5a33).stroke({ width: 3, color: INK }); for (let y = -66; y < -20; y += 12) { g.moveTo(-20, y).lineTo(20, y).stroke({ width: 1.5, color: INK }); g.circle(-6 + (y % 3) * 4, y, 4).fill(0xf4d35e); } break;
    case 'waiter': g.ellipse(0, -40, 30, 8).fill(0xdfe6ee).stroke({ width: 3, color: INK }); break;
    case 'cleaner': handle(86, 0xc9a66b); g.roundRect(-16, -100, 32, 18, 6).fill(0xe8e2d0).stroke({ width: 3, color: INK }); break;
    case 'tailor': case 'barber':
      g.poly([-3, 0, -14, -70, -6, -72, 3, -6]).fill(0xdfe6ee).stroke({ width: 2.5, color: INK });
      g.poly([3, 0, 14, -70, 6, -72, -3, -6]).fill(0xdfe6ee).stroke({ width: 2.5, color: INK });
      g.circle(-7, 4, 6).circle(7, 4, 6).stroke({ width: 3, color: id === 'tailor' ? 0xffca3a : 0xe63946 }); break;
    case 'doctor': g.roundRect(-7, -60, 14, 50, 4).fill(0xe6f2ff).stroke({ width: 2.5, color: INK }); g.moveTo(0, -60).lineTo(0, -82).stroke({ width: 3, color: 0x9aa3ad }); g.rect(-10, -12, 20, 6).fill(0x4ea8de); break;
    case 'scientist': handle(30); g.circle(0, -46, 18).fill(0x80ff9a).stroke({ width: 3, color: INK }); g.rect(-5, -70, 10, 10).fill(0xdfe6ee).stroke({ width: 2, color: INK }); break;
    case 'teacher': g.roundRect(-3, -100, 6, 104, 2).fill(0x8a5a33).stroke({ width: 2, color: INK }); g.rect(-3, -100, 6, 8).fill(0xffffff); break;
    case 'programmer': g.roundRect(-26, -52, 52, 34, 4).fill(0x2b2d42).stroke({ width: 3, color: INK }); g.rect(-21, -48, 42, 24).fill(0x4cc9f0); break;
    case 'accountant': g.roundRect(-18, -62, 36, 48, 5).fill(0x43aa8b).stroke({ width: 3, color: INK }); g.rect(-13, -57, 26, 10).fill(0xd8f3dc); break;
    case 'lawyer': handle(56); g.roundRect(-20, -78, 40, 22, 5).fill(0x8a5a33).stroke({ width: 3, color: INK }); break;
    case 'police': g.roundRect(-5, -70, 10, 74, 4).fill(0x1d1d1d).stroke({ width: 2.5, color: INK }); break;
    case 'artist': handle(64, 0xc9a66b); g.poly([-7, -64, 7, -64, 4, -88, 0, -96, -4, -88]).fill(0xe63946).stroke({ width: 2.5, color: INK }); break;
    case 'musician': g.roundRect(-3, -80, 6, 60, 2).fill(0x5b3a22).stroke({ width: 2, color: INK }); g.ellipse(0, -18, 18, 22).fill(0xef233c).stroke({ width: 3, color: INK }); break;
    case 'athlete': g.moveTo(-3, 0).lineTo(-8, -84).lineTo(8, -84).lineTo(3, 0).closePath().fill(0xc9a66b).stroke({ width: 2.5, color: INK }); break;
    default: g.roundRect(-4, -60, 8, 64, 3).fill(0x9aa3ad).stroke({ width: 2.5, color: INK });
  }
}

/**
 * Drawn poses that cross-fade in: the settle beats (follow-through → recover → stance, breathing, getting up).
 * Everything else cuts in hard: strikes, hits, runs and wind-ups read sharper as cuts, and a long blend between two
 * very different drawings would double-expose.
 */
const BLEND_INTO = /^(attack-follow|attack-recover|idle-|get-up|block)/;

function ease(t: number) {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
}

/**
 * Placeholder chibi puppet built from shapes (until the AI-generated part sprites land). Same rig layout the real
 * AI-generated part sprites will use later: feet pivot, body, head, weapon arm.
 */
export class FighterView {
  readonly root = new Container();
  private shadow = new Graphics();
  private ring = new Graphics();
  private guardArc = new Graphics();
  private glow = new Graphics();
  /** flat rune ring on the floor while casting */
  private castRing = new Graphics();
  private puppet = new Container();
  private parts: { g: Graphics | Sprite; tint: number }[] = [];
  /** true when the job has real body + weapon art (sprite rig) instead of the shape puppet */
  readonly sprites: boolean;
  private scanSkeleton?: Sprite;
  private sequencePose?: Sprite;
  private sequenceKey?: string;
  private sequenceElapsed = 0;
  private sequenceDuration = 0;
  private skillSprite?: Sprite;
  private knockoutSprite?: Sprite;
  private knockoutArt?: CharArt;
  private skillFrames?: Record<string, Texture>;
  private skillTips?: CharArt['skillTips'];
  private skillTip?: readonly [number, number];
  private armRest = 0;
  private motion?: { sprite: Sprite; frames: NonNullable<CharArt['motion']> };
  private weaponPose: WeaponPose = 'swing';
  /** distance from the shoulder pivot to the tool tip, in arm-local units */
  private tipLen = 60;
  /** puppet-local body height (feet → top of hat) */
  private bodyH = 128;
  /** glow that rides on the tool tip (charge, casting, the Electrician's live rod) */
  private tipGlow = new Graphics();
  private whiteFilter: ColorMatrixFilter | null = null;
  private arm = new Container();
  private offhand?: Container;
  private offhandAngle?: number;
  /** shoulder cap under the arm joint (sprite rig) so the arm never looks detached */
  private cap = new Graphics();
  private armBehind = false;
  private shield = new Graphics();
  private stars = new Graphics();
  private eyes = new Graphics();

  private sx = 1; private sy = 1; private vsx = 0; private vsy = 0;
  private armAngle: number = WEAPON_POSES.swing.rest;
  private walkT = 0;
  private lastFeet?: { x: number; y: number };
  private flashT = 0;
  private jitterT = 0;
  private fxT = 0;
  private afterT = 0;
  private shieldT = 0;
  private shieldParry = false;
  private dodgeT = 0;
  // redo art: a thrown fighter shows its knockdown frame, then gets up; a lost tool lies on the floor while disarmed
  private thrown = false;
  private getUpT = 0;
  private heavyHurt = false;
  private stripT = 0;
  private contactCast = '';

  skillContact() {
    const f = this.f;
    if (f.state !== 'cast') return;
    const cast = f.casting === 'special' ? `s${f.stats.specials}` : `a${f.stats.actives}`;
    this.contactCast = cast;
  }
  private form?: string;
  private transform?: { form: string; entering: boolean; elapsed: number };
  private toolSprite?: Sprite;
  private koT = 0;
  private time = 0;
  private dir = 1;
  // game-feel pass (render/feel.ts): hurt reaction, attacker recoil, strike smear, smoothed lean
  private hurtT = 0;
  private hurtLean = 0;
  private joltAmp = 9;
  private recoilX = 0;
  private leanS = 0;
  private smear?: Sprite;
  private smearT = 0;
  private lastState = '';
  private lastFollowUpPhase = 0;
  // motion layer over drawn (redo) frames: the art holds key poses, this fills the motion between them
  /** world-x body offset spring: wind-up pull-back, strike lunge, hit knock-back, all springing home */
  private offX = 0;
  private offV = 0;
  /** smoothed facing (-1..1): a flip turns through a squashed sliver instead of snapping */
  private flip = 1;
  /** fading copy of the previous drawn frame, so pose changes cross-fade instead of hard-cutting */
  private ghost?: Sprite;
  private ghostT = 0;
  private ghostDur = 0.08;
  private lastPoseName = '';
  /** idle loop: time standing still in `move`, and time spent in the idle drawings */
  private stillT = 0;
  private idleT = 0;
  /** KO: a light blur on the defeated body only (created once per view, removed on revival / destroyed with it) */
  private koBlur?: BlurFilter;
  /** 0 = telegraph, 1 = released (cast beats) */
  private castBeat = 0;
  /** the drawn-frame layer was on last frame (squash impulses are scaled down for drawn art) */
  private layered = false;
  private hurtDirX = 1;

  readonly visualSize: number;
  /** visualSize × the hero's art size (manifest `size`), so every hero stands the same height */
  private bodyS: number;

  constructor(readonly f: Fighter, private fx: Fx, private juice: Juice, scale = 1) {
    const d = f.def;
    const s = this.visualSize = VIS * scale;
    this.root.addChild(this.shadow, this.castRing, this.ring, this.guardArc, this.glow, this.puppet, this.stars);
    this.castRing.scale.y = 0.34;
    this.castRing.blendMode = 'add';
    this.shadow.ellipse(0, 0, 40 * s, 13 * s).fill({ color: 0x000000, alpha: 0.28 });
    this.glow.blendMode = 'add';

    this.sprites = hasSprites(d.id);
    this.knockoutArt = charArt(d.id);
    this.bodyS = s * (this.knockoutArt?.size ?? 1);
    const frames = this.knockoutArt?.motion;
    if (frames) this.buildMotionRig(frames, this.knockoutArt?.ssr?.scale);
    else if (this.sprites) this.buildSpriteRig();
    else this.buildShapePuppet();
    if (this.knockoutArt?.knockoutUrl || this.knockoutArt?.ssr) {
      this.knockoutSprite = new Sprite();
      this.knockoutSprite.anchor.set(.5, 1);
      this.knockoutSprite.visible = false;
      this.root.addChildAt(this.knockoutSprite, this.root.getChildIndex(this.puppet) + 1);
    }
    this.skillFrames = this.knockoutArt?.skillPoses;
    this.skillTips = charArt(d.id)?.skillTips;
    if (this.skillFrames) {
      this.skillSprite = new Sprite();
      this.skillSprite.anchor.set(.5, 1);
      this.skillSprite.scale.set(162 / 256);
      this.skillSprite.visible = false;
      this.puppet.addChildAt(this.skillSprite, this.puppet.getChildIndex(this.shield));
    }
    this.tipGlow.visible = !this.motion;
    this.tipGlow.blendMode = 'add';
    this.tipGlow.position.set(0, -this.tipLen);
    this.arm.addChild(this.tipGlow);
    this.puppet.scale.set(this.bodyS);
    this.ring.ellipse(0, 0, 44 * s, 15 * s).stroke({ width: 4, color: TEAM_COLORS[f.team], alpha: 0.9 });
    this.dir = Math.cos(f.face) >= 0 ? 1 : -1;
    this.flip = this.dir;
  }

  /**
   * Sprite rig from the art pipeline: body (feet at the bottom centre) + arm-and-tool piece
   * (shoulder at the bottom centre, pointing up) rotating around the shoulder. Sizes and the
   * shoulder position come from art/rig.json, tuned on /rig.html.
   */
  private buildMotionRig(frames: NonNullable<CharArt['motion']>, ssrScale?: number) {
    const sprite = new Sprite(frames.idle);
    if (!ssrScale) sprite.anchor.set(.5, 1);
    // Match the idle pose's scale across differently sized SSR frames.
    sprite.scale.set(ssrScale ?? 162 / frames.idle.height);
    this.bodyH = 131;
    this.tipLen = 43;
    this.arm.position.set(18, -76);
    this.parts.push({ g: sprite, tint: 0xffffff });
    this.puppet.addChild(sprite, this.shield, this.arm);
    this.motion = { sprite, frames };
    this.initWhiteFlash();
  }

  private buildSpriteRig() {
    const art = charArt(this.f.def.id)!;
    const rig = art.rig;
    const body = new Sprite(art.body!);
    body.anchor.set(0.5, 1);
    body.scale.set(rig.height / art.body!.height);
    const weapon = new Sprite(art.weapon!);
    const pv = rig.pivot ?? { x: 0.5, y: 1 };
    weapon.anchor.set(pv.x, pv.y);
    weapon.scale.set(rig.weaponLength / art.weapon!.height);
    this.parts.push({ g: body, tint: 0xffffff }, { g: weapon, tint: 0xffffff });
    this.arm.addChild(weapon);
    this.arm.position.set(rig.shoulder.x, rig.shoulder.y);
    this.armRest = rig.weaponAngle;
    this.weaponPose = rig.weaponPose ?? 'swing';
    this.armAngle = WEAPON_POSES[this.weaponPose].rest;
    this.arm.rotation = this.armAngle + this.armRest;
    // the tool tip is the top of the image, measured from the pivot
    this.tipLen = rig.weaponLength * (rig.pivot?.y ?? 1) * 0.96;
    this.bodyH = rig.height;
    // shoulder cap in the sleeve's own colour, under the arm: fills the joint at every angle
    const base = art.armBase;
    const k = rig.weaponLength / art.weapon!.height;
    const r = Math.max(4, Math.min(9, ((base?.width ?? art.weapon!.width * 0.3) * k) / 2));
    this.cap.ellipse(0, 0, r, r * 0.95).fill(base?.color ?? 0xd8c8b0);
    this.cap.position.set(rig.shoulder.x, rig.shoulder.y);
    this.parts.push({ g: this.cap as unknown as Graphics, tint: 0xffffff });
    if (art.offhand && rig.offhandShoulder) {
      const glove = new Sprite(art.offhand);
      const offhandPivot = rig.offhandPivot ?? pv;
      const scale = (rig.offhandLength ?? rig.weaponLength) / art.offhand.height;
      glove.anchor.set(offhandPivot.x, offhandPivot.y);
      glove.scale.set(-scale, scale);
      this.parts.push({ g: glove, tint: 0xffffff });
      this.offhand = new Container();
      this.offhand.position.set(rig.offhandShoulder.x, rig.offhandShoulder.y);
      this.offhandAngle = rig.offhandAngle;
      this.offhand.rotation = this.offhandAngle ?? -0.9;
      this.offhand.addChild(glove);
      this.puppet.addChild(this.offhand);
    }
    this.puppet.addChild(body, this.shield, this.cap, this.arm);
    this.initWhiteFlash();
  }

  private initWhiteFlash() {
    this.whiteFilter = new ColorMatrixFilter();
    this.whiteFilter.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0];
  }

  private buildShapePuppet() {
    const d = this.f.def;
    const part = (tint: number, draw: (g: Graphics) => void) => {
      const g = new Graphics();
      draw(g);
      g.tint = tint;
      this.parts.push({ g, tint });
      return g;
    };
    const legs = part(d.accent, (g) => {
      g.roundRect(-15, -20, 13, 20, 5).fill(0xffffff).stroke({ width: 3, color: INK });
      g.roundRect(3, -20, 13, 20, 5).fill(0xffffff).stroke({ width: 3, color: INK });
    });
    const body = part(d.color, (g) => {
      g.roundRect(-22, -54, 44, 40, 14).fill(0xffffff).stroke({ width: 3, color: INK });
      g.rect(-22, -24, 44, 5).fill({ color: 0x000000, alpha: 0.18 });
    });
    const head = part(d.skin, (g) => g.circle(0, -84, 31).fill(0xffffff).stroke({ width: 3, color: INK }));
    const hair = part(HAIR[d.id] ?? 0x3b2a20, (g) => {
      g.moveTo(-31, -82).arc(0, -84, 31, Math.PI * 0.95, Math.PI * 2.05).lineTo(26, -78).lineTo(10, -92).lineTo(-6, -80).closePath().fill(0xffffff);
    });
    const hat = part(0xffffff, (g) => drawHat(g, d.id, d.accent));
    this.eyes.ellipse(10, -80, 4, 6).fill(INK).ellipse(23, -80, 4, 6).fill(INK);
    this.eyes.circle(11, -82, 1.6).fill(0xffffff).circle(24, -82, 1.6).fill(0xffffff);
    const blush = new Graphics().ellipse(4, -70, 6, 3).fill({ color: 0xff7a7a, alpha: 0.45 }).ellipse(28, -70, 5, 3).fill({ color: 0xff7a7a, alpha: 0.45 });
    const collar = part(d.accent, (g) => g.poly([-12, -54, 0, -42, 12, -54]).fill(0xffffff).stroke({ width: 2.5, color: INK }));

    // weapon arm: the job's tool, drawn pointing up from the shoulder pivot
    const weapon = part(0xffffff, (g) => drawTool(g, d.id));
    const hand = part(d.skin, (g) => g.circle(0, 0, 7).fill(0xffffff).stroke({ width: 2.5, color: INK }));
    this.arm.addChild(weapon, hand);
    this.arm.position.set(16, -40);
    this.tipLen = TOOL_TIP[d.id] ?? 60;
    this.bodyH = 128;

    this.puppet.addChild(legs, body, collar, head, hair, this.eyes, blush, hat, this.shield, this.arm);
  }

  /**
   * Where a body part is right now, in world (arena) coordinates, following the live pose:
   * the swinging tool, the flip, squash and the arena's depth squash. Effects spawn from here.
   */
  point(kind: 'attack' | 'tip' | 'hand' | 'shoulder' | 'head' | 'chest' | 'feet') {
    const parent = this.root.parent;
    if (!parent) return { x: this.f.x, y: this.f.y };
    let g;
    if (this.skillTip && kind === 'tip') {
      const [x, y] = this.skillTip;
      return parent.toLocal(this.puppet.toGlobal({ x, y }));
    }
    switch (kind) {
      case 'tip': g = this.arm.toGlobal({ x: 0, y: -this.tipLen }); break;
      case 'hand': g = this.arm.toGlobal({ x: 0, y: -this.tipLen * (this.sprites ? 0.4 : 0.05) }); break;
      case 'shoulder': g = this.arm.toGlobal({ x: 0, y: 0 }); break;
      case 'head': g = this.puppet.toGlobal({ x: 0, y: -this.bodyH * 0.95 }); break;
      case 'attack': {
        const style = attackStyle(this.f.def.id).style;
        g = this.puppet.toGlobal({ x: style === 'shoot' ? 52 : 33, y: style === 'kick' ? -24 : -72 });
        break;
      }
      case 'chest': g = this.puppet.toGlobal({ x: 0, y: -this.bodyH * 0.45 }); break;
      default: g = this.root.toGlobal({ x: 0, y: 0 });
    }
    return parent.toLocal(g);
  }

  overheadAnchor() {
    return this.root.toGlobal({ x: 0, y: -(this.bodyH + (this.f.kit.srMounted ? 60 : 10)) * this.bodyS });
  }

  /** Silhouette used for dodge afterimages. */
  silhouette = (g: Graphics) => {
    const s = this.visualSize;
    g.circle(0, -84 * s, 31 * s).fill(0xffffff).roundRect(-22 * s, -54 * s, 44 * s, 54 * s, 14 * s).fill(0xffffff);
  };

  combatPose(key: string, duration: number) {
    if (!propTex(key) && key !== 'sr-boxer-count') return;
    this.sequenceKey = key;
    this.sequenceDuration = duration;
    this.sequenceElapsed = 0;
  }

  hitFlash() {
    if (!this.juice.enabled) return;
    this.flashT = this.flashMax = 0.14;
    this.jitterT = 0.12;
  }

  /**
   * Getting hit (new feel): a white flash, a squash along the knockback, a tilt away from the
   * attacker and a directional jolt while hit-stop freezes the frame.
   */
  hurt(dx: number, dy: number, heavy: boolean, crit: boolean) {
    if (!this.juice.enabled) return;
    const k = heavy ? 13 : crit ? 10 : 6;
    this.flashT = this.flashMax = heavy || crit ? 0.2 : 0.14;
    this.jitterT = heavy ? 0.16 : 0.12;
    this.joltAmp = heavy ? 18 : crit ? 14 : 9;
    if (Math.abs(dx) >= Math.abs(dy)) this.squash(-k, k * 0.75);
    else this.squash(k * 0.75, -k);
    this.hurtT = heavy ? 0.34 : 0.24;
    this.heavyHurt = heavy;
    this.hurtLean = Math.sign(dx || 1) * (heavy ? 0.42 : crit ? 0.32 : 0.2);
    // knocked back along the blow, then springs home (the sim's own knockback travels on top)
    this.hurtDirX = Math.sign(dx || 1);
    this.offV += this.hurtDirX * (heavy ? 620 : crit ? 500 : 340);
  }

  /** The attacker rocks back a little as the blow connects. */
  recoil(dx: number, heavy: boolean) {
    if (!this.juice.enabled) return;
    this.recoilX = -Math.sign(dx || 1) * (heavy ? 10 : 5);
  }

  squash(x: number, y: number) {
    if (!this.juice.enabled) return;
    // drawn frames already carry their own pose: a lighter squash reads as weight without warping the art
    const k = this.layered ? 0.4 : 1;
    this.vsx += x * k;
    this.vsy += y * k;
  }

  /** Ball-style squash against a wall: flatten along the bounce normal. */
  wallSquash(nx: number, ny: number, speed: number) {
    const k = Math.min(9, speed / 45);
    if (nx) this.squash(-k, k * 0.8);
    if (ny) this.squash(k * 0.8, -k);
  }

  shieldPop(parry: boolean) {
    this.shieldT = parry ? 0.35 : 0.28;
    this.shieldParry = parry;
  }

  /** victory: hop and wave the tool overhead until the next fight */
  celebrate() {
    this.celebrateT = 0.0001;
  }
  private celebrateT = 0;

  dodged() {
    this.dodgeT = 0.22;
    this.strip(['dash-trail'], this.root.x - 30 * this.dir * this.visualSize, this.root.y - 60 * this.visualSize, .2, 150);
  }

  /** Play this hero's redo effect frames in order at a world point (one prop pop per frame). */
  private strip(names: string[], x: number, y: number, frame: number, size: number, layer: 'over' | 'under' = 'over') {
    names = names.filter(name => redoFxShown(this.f.def.id, name));
    if (!names.length) return false;
    return this.fx.propStrip(names.map(name => redoFxKey(this.f.def.id, name)), x, y,
      size * this.visualSize, frame * names.length, this.dir, layer, true);
  }

  /** The attacker's own impact frames where its hit landed. */
  impactStrip(x: number, y: number, heavy: boolean) {
    return !!this.knockoutArt?.redo && this.strip(heavy ? ['charged-1', 'charged-2', 'charged-3'] : ['impact-1', 'impact-2', 'impact-3'],
      x, y, .05, heavy ? 170 : 130);
  }

  /** The wind-up pose left behind the strike for ~0.1 s: reads as a smear frame. `from` = the drawn wind-up frame. */
  private smearStrike(x: number, y: number, from?: Texture, scale?: number) {
    const color = IMPACT_COLORS[impactKind(this.f, false)][1];
    if (this.motion) {
      const tex = from ?? this.motion.frames.windup;
      if (!this.smear) {
        this.smear = new Sprite(tex);
        this.smear.anchor.set(.5, 1);
        this.puppet.addChildAt(this.smear, 0);
      }
      // drawn art: a tinted ghost (additive would white out on bright arenas); legacy: additive glow
      this.smear.blendMode = from ? 'normal' : 'add';
      this.smear.texture = tex;
      if (!from && tex.defaultAnchor) this.smear.anchor.copyFrom(tex.defaultAnchor);
      else this.smear.anchor.set(.5, 1);
      const sc = scale ?? this.motion.sprite.scale.y;
      this.smear.scale.set(sc * 1.06, sc);
      this.smear.position.set(from ? -18 : -26, 0);
      this.smear.tint = color;
      this.smear.visible = true;
      this.smearT = 0.12;
    } else {
      this.fx.afterimage(this.silhouette, x - 22 * this.dir, y, color, this.dir);
    }
  }

  update(alpha: number, dt: number, simDt: number, now = 0) {
    const f = this.f;
    const juice = this.juice;
    this.time += dt;
    if (this.dodgeT > 0) this.dodgeT -= dt;
    const x = f.px + (f.x - f.px) * alpha;
    const y = f.py + (f.y - f.py) * alpha;
    let ox = 0;
    if (this.jitterT > 0) {
      this.jitterT -= dt;
      // shudder along the blow (not random): alternates either side of the knock-back line, fading out
      if (juice.hitstop > 0) ox = this.hurtDirX * this.joltAmp * 0.5 * (Math.sin(this.time * 170) > 0 ? 1 : -.45) * Math.min(1, this.jitterT / 0.08 + .3);
    } else this.joltAmp = 9;
    if (this.recoilX) {
      ox += this.recoilX;
      this.recoilX *= Math.exp(-dt * 14);
      if (Math.abs(this.recoilX) < .2) this.recoilX = 0;
    }
    const travel = this.lastFeet ? Math.hypot(x - this.lastFeet.x, y - this.lastFeet.y) : 0;
    if (this.lastFeet) { this.lastFeet.x = x; this.lastFeet.y = y; } else this.lastFeet = { x, y };
    this.root.position.set(x + ox, y);
    this.root.scale.set(1, 1 / DEPTH.k); // stand upright on the foreshortened floor
    this.root.zIndex = groundDepth(y, f.idx);

    const st = f.state;
    const followUpPhase = f.kit.followUpPhase ?? 0;
    const followUpRelease = followUpPhase === 2 && this.lastFollowUpPhase !== 2;
    const ssr = this.knockoutArt?.ssr;
    const ssrLift = f.kit.ssrLift ?? 0;
    const p = f.stateDur > 0 ? f.stateT / f.stateDur : 0;
    const facing = Math.cos(f.face);
    const committed = st === 'windup' || st === 'charge' || st === 'cast' || (st === 'recover' && f.stateT < 0.07);
    if ((!committed || followUpRelease) && st !== 'stun' && st !== 'stagger' && st !== 'ko' && Math.abs(facing) > 0.18) {
      this.dir = Math.sign(facing);
    }

    // Tools stay pointed forward. Aiming and carried tools have a shorter arc than swung tools.
    const { rest: REST, wind: WIND, strike: STRIKE } = WEAPON_POSES[this.weaponPose];
    let arm = REST + Math.sin(this.time * 3) * 0.05;
    let tsx = 1, tsy = 1, lean = 0, lift = 0;
    switch (st) {
      case 'windup':
        arm = REST + (WIND - REST) * ease(p);
        tsx = 1.05; tsy = 0.93; lean = -0.1 * ease(p);
        break;
      case 'recover':
        if (f.stateT < 0.07) arm = WIND + (STRIKE - WIND) * (f.stateT / 0.07);
        else arm = STRIKE - (STRIKE - REST) * ease((f.stateT - 0.07) / Math.max(0.05, f.stateDur - 0.07));
        lean = 0.12 * (1 - p);
        break;
      case 'charge': {
        const windup = ease(Math.min(1, p));
        arm = REST + (WIND - 0.1 - REST) * windup + Math.sin(this.time * 60) * 0.06 * windup;
        tsx = 1 + 0.12 * windup; tsy = 1 - 0.14 * windup; lean = -0.18 * windup;
        break;
      }
      case 'stagger':
        arm = 0.9; lean = -0.18;
        break;
      case 'cast':
        arm = f.casting === 'special' ? WIND + 0.1 + Math.sin(this.time * 30) * 0.08 : 1.3 + Math.sin(this.time * 40) * 0.1;
        tsx = 1.06; tsy = 0.94; lean = 0.12;
        break;
      case 'stun':
        arm = 2.0; lean = Math.sin(this.time * 6) * 0.12;
        break;
    }
    // New feel (pilot): deeper anticipation, a stretched strike with a smear ghost, eased follow-through.
    const feel = feelOn(f.def.id) && juice.enabled;
    if (feel) {
      if (st === 'windup') {
        tsx = 1.1; tsy = 0.87; lean = -0.22 * ease(p);
      } else if (st === 'recover') {
        if (f.stateT < 0.06) { tsx = 1.26; tsy = 0.86; lean = 0.3; }
        else lean = 0.24 * (1 - ease((f.stateT - 0.06) / Math.max(0.05, f.stateDur - 0.06)));
      } else if (st === 'cast' && f.stateT < 0.08) {
        tsx = 1.18; tsy = 0.88;
      }
      if (st === 'recover' && this.lastState !== 'recover' && this.lastState !== '' && !this.knockoutArt?.redo) this.smearStrike(x, y);
    }
    const variant = srVariant(f);
    const nextForm = redoVariant(f, now);
    const forms = this.knockoutArt?.redoForms;
    const form = nextForm && forms?.[nextForm] ? nextForm : undefined;
    const mechChanged = form !== this.form && (form === 'mech' || this.form === 'mech');
    if (form !== this.form) {
      const changing = form ?? this.form;
      if (changing && st !== 'ko') {
        this.transform = changing === 'mech' ? undefined : { form: changing, entering: !!form, elapsed: 0 };
        if (changing === 'mech') {
          this.ghostT = this.smearT = 0;
          if (this.ghost) this.ghost.visible = false;
          if (this.smear) this.smear.visible = false;
        }
        this.strip([`${changing}-fx`], x, y - 68 * this.visualSize, .22, 168);
      }
      this.form = form;
    }
    const transform = this.transform;
    const transitionFrame = transform && forms?.[transform.form]?.[
      `${transform.form}-${transform.entering ? 'in' : 'out'}-${1 + Math.floor(transform.elapsed / .1)}`
    ];
    if (transform && (transform.elapsed += simDt) >= (transform.entering ? .3 : .2)) this.transform = undefined;
    const redo = this.knockoutArt?.redo;
    const formFrames = form ? forms?.[form] : undefined;
    const heavyRelease = f.kit.weaponRelease === 2 || (followUpPhase === 2 && followUpFor(f.def.id)?.trigger === 'charged');
    const prevState = this.lastState;
    if (redo && (st !== this.lastState || followUpRelease)) {
      const s = this.visualSize, ax = x + 46 * this.dir * s, ay = y - 70 * s;
      if (st === 'recover' && f.def.id !== 'soldier') this.strip(heavyRelease ? ['charged-1', 'charged-2', 'charged-3'] : ['trail-1', 'trail-2', 'trail-3'], ax, ay, .05, 170);
      if (st === 'cast' && f.casting === 'active' && !pilotCastPose(f.def.id, 0))
        this.strip(['active-1', 'active-2', 'active-3', 'active-4', 'active-5', 'active-6'], ax, ay, Math.max(.06, f.stateDur / 6), 190);
      if (st === 'cast' && f.casting === 'special') {
        const step = Math.max(.07, f.stateDur / 5);
        this.strip(['special-ground'], x, y, f.stateDur, 230, 'under');
        this.strip(['special-back'], x, y - 70 * s, f.stateDur, 230, 'under');
        this.strip(['special-1', 'special-2', 'special-3', 'special-end'], ax, ay, step, 220);
      }
    }
    if (redo && st === 'charge' && (this.stripT -= dt) <= 0) {
      this.stripT = .12;
      this.strip([Math.floor(this.time / .12) % 2 ? 'charge-glow-2' : 'charge-glow-1'], x, y - 60 * this.visualSize, .12, 150);
    }
    this.lastState = st;
    this.lastFollowUpPhase = followUpPhase;
    // bouncy hop gait: fighters are always travelling
    if (st !== 'stun' && st !== 'charge') {
      const spd = Math.hypot(f.vx, f.vy);
      this.walkT += Math.min(travel, spd * dt * 1.5) * .075;
      const h = Math.abs(Math.sin(this.walkT));
      lift = h * 9;
      if (st === 'move') {
        tsy = 1 + h * 0.06;
        tsx = 2 - tsy;
      }
    }
    if (feel && st === 'move' && Math.hypot(f.vx, f.vy) < 25) {
      tsy = 1 + Math.sin(this.time * 2.6) * 0.03; // idle breathing
      tsx = 2 - tsy;
    }
    if (this.shieldT > 0) arm = 1.2;
    if (this.celebrateT > 0 && st !== 'ko') {
      this.celebrateT += dt;
      const c = this.celebrateT;
      arm = -0.3 + Math.sin(c * 9) * 0.35;
      const hop = Math.abs(Math.sin(c * 5.5));
      lift = hop * 26;
      tsy = 1 + hop * 0.12;
      tsx = 2 - tsy;
      lean = Math.sin(c * 5.5) * 0.08;
    }
    if (this.dodgeT > 0) { lean = 0.3; tsx = 1.15; tsy = 0.88; }
    const armK = st === 'recover' && f.stateT < 0.07 ? 1 : Math.min(1, dt * 22);
    this.armAngle += (arm - this.armAngle) * armK;
    this.arm.rotation = this.armAngle + this.armRest;
    if (this.offhand) {
      const follow = this.offhandAngle === undefined ? 0.65 : 0.24;
      this.offhand.rotation = (this.offhandAngle ?? -0.9) - (this.armAngle - REST) * follow;
    }
    // raised back over the head, the arm goes behind the body (like a real far-side wind-up)
    const behind = this.sprites && !this.motion && armIsBehind(this.arm.rotation, this.weaponPose);
    if (behind !== this.armBehind) {
      this.armBehind = behind;
      this.cap.visible = !behind;
      if (behind) this.puppet.setChildIndex(this.arm, 0);
      else this.puppet.setChildIndex(this.arm, this.puppet.children.length - 1);
    }

    let drawnFrame: Texture | undefined;
    if (this.motion) {
      // Idle is the lowest-priority loop: only a standing `move` reaches it (see redoPose for the order). Coming out
      // of a run, the fighter must stand still for IDLE_ENTER first, so a direction reversal never flashes the idle
      // drawings; any movement leaves idle on the same frame, so move timing is never delayed.
      const rawSpeed = Math.hypot(f.vx, f.vy);
      const standing = st === 'move' && rawSpeed < IDLE_SPEED;
      this.stillT = standing ? this.stillT + dt : 0;
      const running = this.lastPoseName === 'dash' || this.lastPoseName.startsWith('run-');
      const speed = standing && running && this.stillT < IDLE_ENTER ? IDLE_SPEED : rawSpeed;
      const pose = motionPose(st, f.stateT, this.walkT, speed, f.casting);
      const ssrPose = ssr && ssrCombatPose(st, f.stateT, this.walkT, speed, f.casting,
        this.shieldT > 0, this.hurtT > .12, ssr.poses, f.kit.ssrPose ?? 0);
      const speedNow = Math.hypot(f.vx, f.vy);
      const thrownNow = !!redo && speedNow > 560 && (st === 'stagger' || st === 'stun');
      if (this.thrown && !thrownNow) this.getUpT = .22;
      this.thrown = thrownNow;
      if (this.getUpT > 0) this.getUpT -= dt;
      const redoName = redoPose({
        state: st, elapsed: f.stateT, duration: f.stateDur, casting: f.casting, speed, dashSpeed: f.def.speed * 1.6,
        stride: this.walkT, time: this.time, heavyRelease, heavyHit: this.heavyHurt, followUpPhase,
        dodging: this.dodgeT > 0, blocking: this.shieldT > 0, knocked: thrownNow, gettingUp: this.getUpT > 0 && st === 'move',
        celebrating: this.celebrateT > 0, intro: now < .9 && st === 'move', idleT: this.idleT,
      });
      // the idle loop runs on sim time (it holds through hit-stop and cutscene freezes) and restarts on idle-1
      this.idleT = redoName.startsWith('idle-') ? this.idleT + simDt : 0;
      const cinematic = f.kit.ssrPose && ssrPose ? ssr?.frames[ssrPose] : undefined;
      const castConnected = st === 'cast' &&
        this.contactCast === (f.casting === 'special' ? `s${f.stats.specials}` : `a${f.stats.actives}`);
      const timedSpecialFrame = Math.min(5, Math.floor(f.stateT / Math.max(.01, f.stateDur) * 6));
      const specialFrame = castConnected ? Math.max(4, timedSpecialFrame) : timedSpecialFrame;
      const architectPose = f.def.id === 'architect' && st === 'cast'
        ? ARCHITECT_KIT_POSES[f.casting === 'active' ? 0 : specialFrame < 4 ? 1 : 2] : undefined;
      const specialCell = specialKitFrame(f, specialFrame);
      const kitPose = architectPose ?? (st === 'cast' && f.casting === 'special'
        ? specialCell === undefined ? undefined : REDO_SPECIAL_POSES[specialCell] : skillPose(f, now, this.walkT, speed));
      const authoredPose = st === 'cast' && f.casting === 'active' ? pilotCastPose(f.def.id, f.stateT) : undefined;
      const kitFrame = followUpPhase ? undefined : authoredPose ? propTex(redoKitKey(f.def.id, authoredPose))
        : kitPose ? propTex(redoKitKey(f.def.id, kitPose)) : undefined;
      const rifleVolley = f.def.id === 'soldier' && (f.kit.rifleVolleyUntil ?? 0) > now
        && (st === 'move' || (st === 'cast' && f.casting === 'special'));
      const bodyPose = authoredPose === 'active-ready' || authoredPose === 'active-cast' ? authoredPose
        : rifleVolley ? 'special-cast'
        : castConnected ? f.casting === 'special' ? 'special-cast' : 'active-cast' : redoName;
      const remapped = formPose(form, bodyPose);
      const formFrame = remapped !== bodyPose ? formFrames?.[remapped] : undefined;
      const suitedFrame = form === 'mech' ? mechPose(formFrames, bodyPose) : undefined;
      const redoFrame = !cinematic ? suitedFrame ?? transitionFrame ?? kitFrame ?? formFrame ?? availableRedoPose(formFrames, bodyPose) ??
        (variant ? formPoseFallback(formFrames, bodyPose) : undefined) ?? availableRedoPose(redo, bodyPose) ??
        followUpFallback(formFrames, bodyPose) ?? followUpFallback(redo, bodyPose)
        : undefined;
      drawnFrame = redoFrame ?? cinematic;
      const frame = drawnFrame ?? (ssrPose ? ssr?.frames[ssrPose] : undefined) ??
        (variant ? this.knockoutArt?.sr?.frames[variant]?.[pose] : undefined) ?? this.motion.frames[pose];
      const poseName = redoFrame ? (transitionFrame ? 'transform' : kitFrame && !suitedFrame ? `kit:${authoredPose ?? kitPose}` : bodyPose) : '';
      const layered = feel && !!redoFrame && this.sequenceElapsed >= this.sequenceDuration;
      if (this.motion.sprite.texture !== frame) {
        const old = this.motion.sprite.texture;
        if (layered && !mechChanged && old && this.lastPoseName && poseName !== this.lastPoseName) {
          const into = poseName, from = this.lastPoseName;
          const strike = into === 'attack-strike' || into === 'charge-release' || (followUpRelease && into !== from);
          if (strike) {
            // strike: hard cut on purpose (snappy), with the wind-up left behind as a tinted smear
            this.smearStrike(x, y, old, this.motion.sprite.scale.y);
          } else if (BLEND_INTO.test(into) && !from.startsWith('run-') && from !== 'dash') {
            // settle beats cross-fade: the old drawing melts into the new one
            this.ghostFrom(old, this.motion.sprite.scale.y, into.startsWith('idle-') && from.startsWith('idle-') ? .32 : .09);
          } else if (into.startsWith('idle-')) {
            // coming to a stop: a short melt from the last stride into the stance (starting to run stays a hard cut)
            this.ghostFrom(old, this.motion.sprite.scale.y, .1);
          }
        }
        this.motion.sprite.texture = frame;
        const mounted = variant === 'mounted' && (!!formFrames || !!this.knockoutArt?.sr?.frames.mounted);
        this.motion.sprite.scale.set((!redoFrame && ssr?.scale) || (mounted ? 204 : 162) / frame.height);
        if (!redoFrame && ssr && frame.defaultAnchor) this.motion.sprite.anchor.copyFrom(frame.defaultAnchor);
        else this.motion.sprite.anchor.set(.5, 1);
      }
      if (st === 'move' && speed < 25) lift = 0;
      lift *= ssr && f.kit.ssrPose ? 0 : 0.45;
      lean *= 0.45;
      // drawn frames carry the key poses: only a light motion layer (feel on) goes on top of them
      if (drawnFrame) { tsx = tsy = 1; lean = 0; lift = 0; }
      if (layered) ({ tsx, tsy, lean, lift } = this.drawnLayer(st, p, speed, poseName, prevState, followUpRelease, heavyRelease));
      this.layered = layered;
      if (redoFrame) this.lastPoseName = poseName;
    } else this.layered = false;

    if (this.skillSprite && this.skillFrames) {
      const name = this.knockoutArt?.sr ? undefined : skillPose(f, now, this.walkT, Math.hypot(f.vx, f.vy), (pose) => !!this.skillFrames?.[pose]);
      const frame = !drawnFrame && name ? this.skillFrames[name] : undefined;
      this.skillSprite.visible = !!frame;
      this.skillTip = frame && name ? this.skillTips?.[name] : undefined;
      if (frame) {
        this.skillSprite.texture = frame;
        this.skillSprite.tint = this.parts[0]?.g.tint ?? 0xffffff;
        if (st === 'cast') { lift = 0; lean *= .35; }
      }
      for (const part of this.parts) part.g.renderable = !frame;
      this.arm.renderable = !frame;
      if (this.offhand) this.offhand.renderable = !frame;
    }

    this.sequenceElapsed += simDt;
    const sequence = this.sequenceKey === 'sr-boxer-count'
      ? ['sr-boxer-count-one', 'sr-boxer-count-two', 'sr-boxer-count-three'][
        Math.min(2, Math.floor(this.sequenceElapsed / this.sequenceDuration * 3))]
      : this.sequenceKey;
    const poseKey = this.sequenceElapsed < this.sequenceDuration ? sequence
      : f.def.id === 'astronaut' && f.kit.srOrbit && st === 'move' && Math.hypot(f.vx, f.vy) < 25 ? 'sr-astronaut-float' : undefined;
    const poseTexture = st !== 'ko' && poseKey && !transitionFrame && form !== 'mech'
      ? propTex(redo ? redoKitKey(f.def.id, poseKey) : poseKey) : undefined;
    if (poseTexture) {
      if (!this.sequencePose) {
        this.sequencePose = new Sprite(poseTexture);
        this.sequencePose.anchor.set(.5, 1);
        this.puppet.addChildAt(this.sequencePose, this.puppet.getChildIndex(this.shield));
      }
      this.sequencePose.texture = poseTexture;
      this.sequencePose.scale.set(Math.min(152 / poseTexture.width, 127 / poseTexture.height));
      this.sequencePose.visible = true;
    } else if (this.sequencePose) this.sequencePose.visible = false;
    if (this.motion) this.motion.sprite.visible = !poseTexture;
    const scanned = st !== 'ko' && (f.kit.srXrayUntil ?? 0) > now;
    if (scanned) {
      const bone = propTex(f.def.radius > 35 ? 'sr-xray-heavy' : f.def.radius < 30 ? 'sr-xray-small' : 'sr-xray-medium');
      if (bone) {
        if (!this.scanSkeleton) {
          this.scanSkeleton = new Sprite(bone);
          this.scanSkeleton.anchor.set(.5, 1);
          this.puppet.addChild(this.scanSkeleton);
        }
        const skeleton = this.scanSkeleton;
        skeleton.texture = bone;
        skeleton.scale.set(108 / bone.height);
        skeleton.visible = true;
        skeleton.alpha = .37 + .13 * Math.sin(now * 17);
      }
    } else if (this.scanSkeleton) this.scanSkeleton.visible = false;

    // ---- squash & stretch spring ----
    if (!juice.enabled) { tsx = 1; tsy = 1; this.vsx = this.vsy = 0; this.offTarget = this.offX = this.offV = 0; }
    if (!this.layered) this.offTarget = 0;
    // The spring stays stable even when a busy frame takes much longer than 1/60s.
    const steps = Math.max(1, Math.ceil(dt * 60));
    const step = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.vsx += ((tsx - this.sx) * 520 - this.vsx * 20) * step;
      this.vsy += ((tsy - this.sy) * 520 - this.vsy * 20) * step;
      this.sx += this.vsx * step;
      this.sy += this.vsy * step;
      // body offset: slightly under-damped, so a lunge or knock-back overshoots once and settles
      this.offV += ((this.offTarget - this.offX) * 480 - this.offV * 26) * step;
      this.offX += this.offV * step;
    }
    this.root.position.x += Math.max(-34, Math.min(34, this.offX));
    // facing turns through a thin sliver (~70 ms) instead of mirroring in one frame
    this.flip = Math.abs(this.dir - this.flip) < .02 || !juice.enabled ? this.dir
      : this.flip + (this.dir - this.flip) * (1 - Math.exp(-dt * 42));
    const flipX = Math.sign(this.flip || this.dir) * Math.max(.18, Math.abs(this.flip));
    const s = this.visualSize;

    // ---- KO ----
    if (st === 'ko' && redo?.['ko-down'] && this.motion) {
      this.koT = Math.min(1, this.koT + dt * 3.5);
      const koPose = this.koT >= .42 ? 'ko-down' : 'ko-fall';
      const down = (form === 'mech' ? mechPose(formFrames, koPose) : undefined) ?? redo[koPose] ?? redo['ko-down'];
      if (this.motion.sprite.texture !== down) this.motion.sprite.texture = down;
      this.motion.sprite.visible = true;
      this.puppet.visible = true;
      this.puppet.rotation = 0;
      this.puppet.position.y = -ssrLift;
      this.puppet.scale.set(this.bodyS * this.dir, this.bodyS);
      this.ring.alpha = this.guardArc.alpha = 0.25;
      this.stars.clear();
      this.glow.clear();
      this.castRing.clear();
      this.puppet.alpha = 0.92;
      this.knockoutBlur(true);
      return;
    }
    if (st === 'ko') {
      this.koT = Math.min(1, this.koT + dt * 3.5);
      const pose = this.knockoutArt?.knockout;
      const sprite = this.knockoutSprite;
      const onFloor = !!pose && !!sprite && (!!ssr || this.koT >= .42);
      this.puppet.visible = !onFloor;
      if (pose && sprite && onFloor) {
        if (sprite.texture !== pose) sprite.texture = pose;
        if (ssr && pose.defaultAnchor) sprite.anchor.copyFrom(pose.defaultAnchor);
        const size = this.bodyS * (ssr?.scale ?? Math.min(148 / pose.width, 80 / pose.height));
        sprite.scale.set(size * this.dir, size);
        sprite.position.set(0, (ssr ? 0 : 6 - (1 - this.koT) * 5) - ssrLift);
        sprite.tint = 0xe6ddcf;
        sprite.visible = true;
      } else {
        if (sprite) sprite.visible = false;
        this.puppet.rotation = -1.45 * this.dir * ease(this.koT);
        this.puppet.position.y = -8 * Math.sin(this.koT * Math.PI) - ssrLift;
        this.puppet.scale.set(this.bodyS * this.dir, this.bodyS);
      }
      this.ring.alpha = this.guardArc.alpha = 0.25;
      this.stars.clear();
      this.glow.clear();
      this.castRing.clear();
      this.applyTint(0x9a8f88);
      this.puppet.alpha = 0.92;
      this.knockoutBlur(true);
      return;
    }
    if (this.koT) {
      this.puppet.alpha = 1;
      this.ring.alpha = this.guardArc.alpha = 1;
      this.knockoutBlur(false); // revived (Phoenix, Boxer, a replay rewinding): sharp again
    }
    this.koT = 0;
    this.puppet.visible = true;
    if (this.knockoutSprite) this.knockoutSprite.visible = false;
    const useDrawnPose = !!(drawnFrame || poseTexture) && !this.layered;
    // drawn frames get a clamped squash so the art never warps past a believable weight shift
    const qx = this.layered ? Math.max(.84, Math.min(1.18, this.sx)) : this.sx;
    const qy = this.layered ? Math.max(.84, Math.min(1.18, this.sy)) : this.sy;
    this.puppet.scale.set(this.bodyS * (useDrawnPose ? 1 : qx) * flipX, this.bodyS * (useDrawnPose ? 1 : qy));
    const knockLean = Math.max(-0.3, Math.min(0.3, f.vx * 0.0003));
    if (feel) {
      this.leanS += (lean - this.leanS) * Math.min(1, dt * (st === 'recover' && f.stateT < 0.06 ? 40 : 14));
      lean = this.leanS;
    } else this.leanS = lean;
    let hurtLean = 0;
    if (this.hurtT > 0) {
      this.hurtT -= dt;
      hurtLean = this.hurtLean * Math.max(0, this.hurtT / 0.3);
    }
    this.puppet.rotation = this.layered ? lean * this.dir + (knockLean + hurtLean) * .35
      : drawnFrame || poseTexture ? 0 : lean * this.dir + knockLean + hurtLean;
    if (this.smear && this.smearT > 0) {
      this.smearT -= dt;
      const k = Math.max(0, this.smearT / 0.12);
      this.smear.alpha = k * k * (this.layered ? .55 : .5);
      if (this.layered) this.smear.position.x = -18 - 16 * (1 - k); // the ghost trails off behind the swing
      this.smear.visible = this.smearT > 0;
    }
    if (this.ghost && this.ghostT > 0) {
      this.ghostT -= dt;
      const k = Math.max(0, this.ghostT / this.ghostDur);
      this.ghost.alpha = k * k * (3 - 2 * k) * .7;
      this.ghost.visible = this.ghostT > 0 && this.layered;
    }
    this.puppet.position.y = -lift - ssrLift;

    // ---- flash ----
    if (this.flashT > 0 && !this.layered && (drawnFrame || poseTexture)) this.flashT = 0; // the hit frames show the hit
    if (this.flashT > 0 && this.layered) {
      // drawn art: a white pop on the impact frames that fades through a brief red
      this.flashT -= dt;
      // solid white for the impact frames (a partial colour-matrix blend renders see-through), then a red fade
      const white = this.flashMax - this.flashT < .05 ? 1 : 0; // ~3 frames, however long the red fade lasts
      this.flashWhite(white);
      const red = this.flashT > 0 && white < 1 ? Math.min(1, this.flashT / .07) : 0;
      const gb = Math.round(255 - 90 * red);
      this.tintParts(red > 0 ? (0xff << 16) | (gb << 8) | gb : -1);
    } else if (this.flashT > 0) {
      this.flashT -= dt;
      this.applyTint(this.flashT > 0.08 ? 0xffffff : 0xff6a5a, true);
    } else {
      this.applyTint(-1);
    }

    // ---- block shield pop ----
    this.shield.clear();
    if (this.shieldT > 0) {
      this.shieldT -= dt;
      const g = f.guard / 100;
      const col = this.shieldParry ? 0x6ff0ff : g > 0.5 ? 0x8fd3ff : g > 0.25 ? 0xffd25a : 0xff5a46;
      const k = Math.min(1, this.shieldT / 0.12);
      this.shield.roundRect(26, -80, 18, 66, 9).fill({ color: col, alpha: 0.35 * k }).stroke({ width: 4, color: col, alpha: k });
      if (this.shieldParry) this.shield.roundRect(20, -88, 30, 82, 14).stroke({ width: 3, color: 0xffffff, alpha: k });
    }

    // ---- guard ring under feet ----
    this.guardArc.clear();
    if (f.guard < 99.5) {
      const g = f.guard / 100;
      const col = g > 0.5 ? 0x8fd3ff : g > 0.25 ? 0xffd25a : 0xff5a46;
      const a0 = -Math.PI / 2 - Math.PI * g;
      this.guardArc.arc(0, 0, 50 * s, a0, a0 + Math.PI * 2 * g).stroke({ width: 5, color: col, alpha: 0.95 });
      this.guardArc.scale.y = 0.34;
    }

    // ---- tool-tip glow: charging, casting, and the Electrician's always-live rod ----
    this.tipGlow.clear();
    const pulse2 = 0.5 + 0.5 * Math.sin(this.time * 22);
    if (st === 'charge') {
      const c = Math.min(1, p);
      this.tipGlow.circle(0, 0, 10 + 16 * c * pulse2).fill({ color: f.def.color === 0xf4f1ea ? 0xffd25a : f.def.color, alpha: 0.35 + 0.4 * c });
      this.tipGlow.circle(0, 0, 5 + 6 * c).fill({ color: 0xffffff, alpha: 0.6 + 0.4 * c });
    } else if (st === 'cast') {
      const col = f.casting === 'special' ? 0xffffff : CAST_GLOW[f.def.id] ?? 0xffffff;
      this.tipGlow.circle(0, 0, 16 + 10 * pulse2).fill({ color: col, alpha: 0.55 });
      this.tipGlow.circle(0, 0, 7).fill({ color: 0xffffff, alpha: 0.9 });
    } else if (f.def.id === 'electrician' && juice.enabled && Math.random() < 0.35) {
      this.tipGlow.circle((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, 4 + Math.random() * 5).fill({ color: 0xfff27a, alpha: 0.8 });
    }

    // ---- charge glow ----
    this.glow.clear();
    if (st === 'charge') {
      const c = Math.min(1, p);
      const pulse = 0.5 + 0.5 * Math.sin(this.time * (14 + 30 * c));
      this.glow.circle(0, -55 * s, (42 + 26 * c) * s).fill({ color: f.def.color, alpha: 0.18 + 0.3 * c * pulse });
      this.glow.circle(0, -55 * s, (24 + 14 * c) * s).fill({ color: 0xfff2c4, alpha: 0.12 + 0.35 * c });
      if (juice.enabled && Math.random() < 0.5) {
        const a = Math.random() * Math.PI * 2;
        const r = 80 * s;
        this.fx.burstRing(x + Math.cos(a) * r, y - 55 * s + Math.sin(a) * r * 0.6, 1, f.def.color, -260, 7);
      }
    }

    // ---- cast circle: a rotating rune ring under the feet for the whole cast ----
    this.castRing.clear();
    if (st === 'cast') {
      const col = f.casting === 'special' ? 0xffd23f : castColor(f.def);
      const r = (f.casting === 'special' ? 66 : 54) * s;
      const rot = this.time * (f.casting === 'special' ? 5 : 3.5);
      const grow = Math.min(1, p * 5);
      this.castRing.circle(0, 0, r * grow).fill({ color: col, alpha: 0.16 });
      this.castRing.circle(0, 0, r * grow).stroke({ width: 4, color: col, alpha: 0.9 });
      this.castRing.circle(0, 0, r * 0.72 * grow).stroke({ width: 2.5, color: col, alpha: 0.7 });
      for (let i = 0; i < 8; i++) {
        const a = rot + (i * Math.PI) / 4;
        this.castRing.moveTo(Math.cos(a) * r * 0.74 * grow, Math.sin(a) * r * 0.74 * grow)
          .lineTo(Math.cos(a + 0.22) * r * 0.98 * grow, Math.sin(a + 0.22) * r * 0.98 * grow)
          .stroke({ width: 4, color: 0xffffff, alpha: 0.85 });
      }
    }

    // ---- life support aura ----
    if (f.statuses.some((x) => x.kind === 'lifeSupport')) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 9);
      this.glow.circle(0, -55 * s, (50 + 8 * pulse) * s).stroke({ width: 4, color: 0x6dff9a, alpha: 0.5 + 0.4 * pulse });
    }

    // ---- stun stars ----
    this.stars.clear();
    if (st === 'stun') {
      for (let i = 0; i < 3; i++) {
        const a = this.time * 5 + (i * Math.PI * 2) / 3;
        this.stars.star(Math.cos(a) * 30 * s, -130 * s + Math.sin(a) * 9 * s, 5, 9, 4).fill(0xffe066).stroke({ width: 2, color: INK });
      }
    }

    // ---- the dropped tool lies beside a disarmed fighter (redo art) ----
    const disarmed = !!redo?.tool && f.statuses.some((x) => x.kind === 'disarm');
    if (disarmed && !this.toolSprite) {
      this.toolSprite = new Sprite(redo!.tool);
      this.toolSprite.anchor.set(.5);
      this.root.addChildAt(this.toolSprite, this.root.getChildIndex(this.puppet));
    }
    if (this.toolSprite) {
      this.toolSprite.visible = disarmed;
      this.toolSprite.scale.set(this.bodyS * .45 * this.dir, this.bodyS * .45 * DEPTH.k);
      this.toolSprite.position.set(-38 * this.dir * s, -6);
    }

    // ---- kit counter pips (sim/meters.ts): the passive's build-up, visible over the hero ----
    const meter = kitMeter(f, now);
    if (meter) {
      const gapX = (meter.max > 6 ? 7 : 9) * s, r = (meter.max > 6 ? 2.6 : 3.2) * s;
      const y0 = -(this.bodyH + 24) * this.bodyS;
      for (let i = 0; i < meter.max; i++) {
        const px = (i - (meter.max - 1) / 2) * gapX;
        const full = i < meter.value;
        this.stars.circle(px, y0, r).fill({ color: full ? meter.color : 0x1d1712, alpha: full ? 1 : .55 }).stroke({ width: 1.4, color: INK });
      }
    }

    // ---- status particles & dash afterimages (sim-time paced) ----
    if (juice.enabled && simDt > 0) {
      this.fxT -= simDt;
      if (this.fxT <= 0) {
        this.fxT = 0.07;
        for (const sx of f.statuses) {
          if (sx.kind === 'poison') this.fx.bubble(x, y - 60 * s, 0x86e04a);
          if (sx.kind === 'burn') this.fx.ember(x, y - 40 * s);
          if (sx.kind === 'wet' && Math.random() < 0.6) this.fx.drip(x, y - 70 * s);
          if (sx.kind === 'blind' && Math.random() < 0.5) this.fx.bubble(x, y - 115 * s, 0x2a2440);
          if (sx.kind === 'spicy' && Math.random() < 0.4) this.fx.sparkle(x, y - 50 * s, 0xff6a3a);
          if (sx.kind === 'hearty' && Math.random() < 0.4) this.fx.sparkle(x, y - 50 * s, 0xffd23f);
          if (sx.kind === 'light' && Math.random() < 0.4) this.fx.sparkle(x, y - 50 * s, 0xbfe8ff);
          if (sx.kind === 'lifeSupport' && Math.random() < 0.5) this.fx.sparkle(x, y - 60 * s, 0x6dff9a);
        }
      }
      if (this.dodgeT > 0) {
        this.afterT -= simDt;
        if (this.afterT <= 0) {
          this.afterT = 0.03;
          this.fx.afterimage(this.silhouette, x, y, f.def.color, this.dir);
        }
      }
    }
  }

  private offTarget = 0;
  private flashMax = 0.14;

  /**
   * The defeated body goes slightly soft so the survivors read first. Only the body nodes get the filter (the floor
   * ring, shadow, HUD and the other fighters stay sharp); it is assigned once, not rebuilt per frame.
   */
  private knockoutBlur(on: boolean) {
    if (on && !this.koBlur) {
      const blur = this.koBlur = new BlurFilter({ strength: 1.2, quality: 2 });
      blur.resolution = 'inherit';
      this.root.once('destroyed', () => blur.destroy());
    }
    const blur = this.koBlur;
    if (!blur) return;
    for (const node of [this.puppet, this.knockoutSprite]) {
      if (!node) continue;
      const has = node.filters?.length === 1 && node.filters[0] === blur;
      if (on && !has) node.filters = [blur];
      else if (!on && node.filters?.includes(blur)) node.filters = [];
    }
    if (!on) this.lastTint = -2; // the next tint pass re-applies the hit flash filter if one is due
  }

  /** Cross-fade from the previous drawn frame. */
  private ghostFrom(tex: Texture, scale: number, dur: number) {
    if (!this.motion) return;
    if (!this.ghost) {
      this.ghost = new Sprite(tex);
      this.ghost.anchor.set(.5, 1);
      this.puppet.addChildAt(this.ghost, this.puppet.getChildIndex(this.motion.sprite) + 1);
    }
    this.ghost.texture = tex;
    this.ghost.scale.set(scale);
    this.ghost.tint = this.motion.sprite.tint;
    this.ghost.alpha = .7;
    this.ghost.visible = true;
    this.ghostT = this.ghostDur = dur;
  }

  /**
   * Motion layer over the drawn key poses: anticipation, strike stretch and lunge, follow-through, run bob and
   * cast beats. Small amplitudes: the drawing already sells the pose; this sells the timing and weight.
   */
  private drawnLayer(st: string, p: number, speed: number, pose: string, prevState: string, followUpRelease: boolean, heavy: boolean) {
    const f = this.f;
    let tsx = 1, tsy = 1, lean = 0, lift = 0;
    this.offTarget = 0;
    const entered = st !== prevState;
    switch (st) {
      case 'windup': {
        // anticipation: ease-in crouch and pull back against the strike, tightening at the end
        const k = Math.min(1, p) ** 2;
        tsx = 1 + .06 * k; tsy = 1 - .08 * k; lean = -.08 * k;
        this.offTarget = -11 * k * this.dir;
        if (p > .75) this.offTarget += Math.sin(this.time * 70) * 1.2 * this.dir; // coiled tremble just before release
        break;
      }
      case 'charge': {
        const k = Math.min(1, p);
        tsx = 1 + .07 * k; tsy = 1 - .08 * k; lean = -.09 * k;
        this.offTarget = (-10 * k + Math.sin(this.time * 60) * 1.6 * k) * this.dir;
        break;
      }
      case 'recover': {
        // follow-through: lean into the swing, then settle back (the spring overshoots once)
        lean = .07 * (1 - ease(p));
        if (entered || followUpRelease) {
          this.offV += (heavy ? 560 : 420) * this.dir;
          this.vsx += heavy ? 4.2 : 3.2; // stretch along the swing
          this.vsy -= heavy ? 3.4 : 2.6;
        }
        break;
      }
      case 'cast': {
        // telegraph (gather low) → release (spring up and forward) → aftermath (settle)
        const release = pose.endsWith('-cast') || p >= .45;
        if (entered) this.castBeat = 0;
        if (!release) {
          const k = Math.min(1, p / .45) ** 2;
          tsx = 1 + .045 * k; tsy = 1 - .055 * k; lean = -.05 * k;
          this.offTarget = -5 * k * this.dir;
        } else {
          if (this.castBeat === 0) {
            this.castBeat = 1;
            this.vsy += f.casting === 'special' ? 3.6 : 2.6;
            this.vsx -= f.casting === 'special' ? 2.4 : 1.8;
            this.offV += 260 * this.dir;
          }
          lean = .05 * (1 - ease((p - .45) / .55));
        }
        break;
      }
      case 'stagger':
        lean = -.04;
        break;
      case 'move': {
        if (pose === 'dash' || pose === 'dodge') { lean = .08; tsx = 1.04; tsy = .97; break; }
        if (speed >= 25) {
          // run: a small bob synced to the stride, and a lean into the direction of travel
          lift = Math.abs(Math.sin(this.walkT)) * 3.2 * Math.min(1, speed / 220);
          const along = (f.vx * this.dir) / Math.max(1, f.def.speed);
          lean = Math.max(-.06, Math.min(.07, along * .055));
          tsy = 1 + Math.abs(Math.sin(this.walkT)) * .02; tsx = 2 - tsy;
        } else {
          tsy = 1 + Math.sin(this.time * 2.6) * .012; tsx = 2 - tsy; // breathing between the two idle frames
        }
        // a direction change kicks up a puff of dust and a quick squash
        if (this.lastDir !== this.dir && speed > 60 && this.juice.enabled) {
          this.fx.dust(f.x, f.y, 3, -this.dir * .6, 0);
          this.vsx -= 1.6; this.vsy += 1.2;
        }
        break;
      }
    }
    this.lastDir = this.dir;
    if (this.dodgeT > 0) { lean = .1; tsx = 1.06; tsy = .95; }
    return { tsx, tsy, lean, lift };
  }
  private lastDir = 0;

  private flashWhite(k: 0 | 1) {
    if (!this.whiteFilter) return;
    if (k <= 0.001) { if (this.puppet.filters?.length) this.puppet.filters = []; this.lastTint = -3; return; }
    this.whiteFilter.alpha = 1;
    if (!this.puppet.filters?.length) this.puppet.filters = [this.whiteFilter];
    this.lastTint = -3;
  }

  private tintParts(t: number) {
    for (const p of this.parts) p.g.tint = t === -1 ? p.tint : t;
    if (this.ghost) this.ghost.tint = t === -1 ? 0xffffff : t;
  }

  private lastTint = -2;
  private applyTint(t: number, force = false) {
    if (!force && t === this.lastTint) return;
    this.lastTint = t;
    if (this.sprites) {
      // tint can only darken a texture, so the white flash on sprites is a colour-matrix filter
      if (this.whiteFilter) this.whiteFilter.alpha = 1;
      this.puppet.filters = t === 0xffffff && this.whiteFilter ? [this.whiteFilter] : [];
      for (const p of this.parts) p.g.tint = t === -1 || t === 0xffffff ? p.tint : t;
      return;
    }
    for (const p of this.parts) p.g.tint = t === -1 ? p.tint : t;
  }
}
