import { Assets, Rectangle, Texture, type TextureSource } from 'pixi.js';
import { redoKitAlias, redoKitKey } from './redoKit';
import { skillArtKey, type SkillSheet } from './skillSheet';
import { filterLegacyFighterSprites, MOTION_COLUMNS, MOTION_POSES, REDO_COLUMNS, SSR_COMBAT_NAMES, type CombatSheet, type MotionPose, type MotionSheet, type RedoArt, type RedoSheet, type SsrArt, type SsrSheet } from './motionPose';
import { DEFAULT_ARENA } from '../data/arenas';

/**
 * Real art (from the pipeline in tools/art) with graceful fallback: anything missing
 * keeps using the code-drawn placeholder. public/art/manifest.json is written by `npm run art`.
 */
export interface Rig {
  height: number;
  shoulder: { x: number; y: number };
  weaponLength: number;
  weaponAngle: number;
  weaponPose?: 'swing' | 'aim' | 'carry';
  offhandShoulder?: { x: number; y: number };
  offhandLength?: number;
  offhandAngle?: number;
  offhandPivot?: { x: number; y: number };
  /** where the shoulder is on the arm + tool image, as fractions (default: bottom centre 0.5, 1) */
  pivot?: { x: number; y: number };
}
/** the sleeve at the shoulder end of the arm piece: its colour and width (texture px) */
export interface ArmBase { color: number; width: number }
export interface CharArt {
  body?: Texture;
  weapon?: Texture;
  offhand?: Texture;
  armBase?: ArmBase;
  skillPoses?: Record<string, Texture>;
  knockout?: Texture;
  knockoutUrl?: string;
  koPortraitUrl?: string;
  skillTips?: SkillSheet['tips'];
  motion?: Record<MotionPose, Texture>;
  /** the art redo's full body frame set (motionPose.ts REDO_BODY); its effect frames are props `redoFxKey(id, name)` */
  redo?: Record<string, Texture>;
  redoForms?: Record<string, Record<string, Texture>>;
  sr?: {
    frames: Record<string, Record<MotionPose, Texture>>;
    load?: () => Promise<unknown>;
  };
  ssr?: { frames: Record<string, Texture>; poses: string[]; scale: number };
  bustUrl?: string;
  /** VS-screen scale that evens out how large each bust's head was drawn (tools/art/bustSize.ts) */
  bustScale?: number;
  iconUrl?: string;
  /** on-screen size multiplier that evens out how large each hero was drawn (tools/art/heroSize.ts) */
  size?: number;
  rig: Rig;
}
export interface Floor { x: number; y: number; w: number; h: number }
type ArenaLayout = 'portrait' | 'landscape';
type ArenaVariant = { src: string; floor: Floor };
export interface ArenaArt {
  name: string; texture: Texture; floor: Floor;
  variants?: Partial<Record<ArenaLayout, { texture: Texture; floor: Floor }>>;
}

interface Manifest {
  version: number;
  stamp?: number;
  characters: Record<string, { body?: string; weapon?: string; offhand?: string; bust?: string; bustScale?: number; icon?: string; combat?: Record<string, string>; combatSheet?: CombatSheet; motion?: MotionSheet; srMotion?: Record<string, MotionSheet>; srProps?: Record<string, string>; redo?: RedoArt; ssr?: SsrArt; skill?: SkillSheet; attack?: SkillSheet; knockout?: string; koPortrait?: string; size?: number; rig: Rig }>;
  arenas: Record<string, ArenaVariant & { variants?: Partial<Record<ArenaLayout, ArenaVariant>> }>;
  props?: Record<string, string>;
  /** gacha card icons and card effect sprites (art/PROMPTS_CARDS.md) */
  cards?: Record<string, string>;
  /** title screen key art (art/PROMPTS_UI.md) */
  poster?: { landscape?: string; portrait?: string };
  /** menu emblems: mode-*, rank-*, district-*, trophy, star, lock, loader-badge */
  ui?: Record<string, string>;
}

async function loadMotion(motion: MotionSheet, version: string) {
  const atlas = await Assets.load<Texture>(BASE + motion.src + version);
  const { cell } = motion;
  return Object.fromEntries(MOTION_POSES.map((pose, i) => [pose, new Texture({
    source: atlas.source,
    frame: new Rectangle(i % MOTION_COLUMNS * cell, Math.floor(i / MOTION_COLUMNS) * cell, cell, cell),
  })])) as Record<MotionPose, Texture>;
}

export const redoFxKey = (id: string, name: string) => skillArtKey(id, `redo-${name}`);

async function loadRedo(sheet: RedoSheet, version: string) {
  const atlas = await Assets.load<Texture>(BASE + sheet.src + version);
  atlas.source.scaleMode = 'linear';
  return Object.fromEntries(sheet.names.flatMap((name, i) => name ? [[name, new Texture({
    source: atlas.source,
    frame: new Rectangle(...(sheet.rects?.[i] ?? [i % REDO_COLUMNS * sheet.cell, Math.floor(i / REDO_COLUMNS) * sheet.cell, sheet.cell, sheet.cell])),
  })]] : []));
}

async function loadSsrSheet(sheet: SsrSheet, version: string) {
  const atlas = await Assets.load<Texture>(BASE + sheet.src + version);
  return Object.fromEntries(Object.entries(sheet.frames).map(([name, { rect, origin }]) => [name, new Texture({
    source: atlas.source,
    frame: new Rectangle(...rect),
    defaultAnchor: { x: origin[0] / rect[2], y: origin[1] / rect[3] },
  })]));
}

async function loadSsrArt(id: string, ssr: SsrArt, art: CharArt, version: string) {
  if (ssr.combat) {
    const frames = await loadSsrSheet(ssr.combat, version);
    const idleHeight = ssr.combat.frames.idle.origin[1];
    art.ssr = { frames, poses: ssr.poses, scale: 154 / idleHeight };
    art.motion = Object.fromEntries(MOTION_POSES.map(pose => [pose, frames[SSR_COMBAT_NAMES[pose]]])) as CharArt['motion'];
    art.knockout = frames.knockout;
  }
  const cue = (name: string, texture: Texture) => props.set(skillArtKey(id, name), texture);
  await Promise.allSettled([
    ...Object.entries(ssr.layers).map(async ([layer, sheet]) => {
      for (const [name, texture] of Object.entries(await loadSsrSheet(sheet, version))) {
        if (layer === 'skill-layers' && ssr.poses.includes(name)) {
          if (art.ssr) art.ssr.frames[name] = texture;
        } else cue(name, texture);
      }
    }),
    ...Object.entries(ssr.effects).map(async ([name, { src, origin }]) => {
      const texture = await Assets.load<Texture>(BASE + src + version);
      cue(name, new Texture({
        source: texture.source,
        defaultAnchor: { x: origin[0] / texture.width, y: origin[1] / texture.height },
      }));
    }),
  ]);
  for (const [part, name] of Object.entries(ssr.aliases)) {
    const texture = props.get(skillArtKey(id, name));
    if (!texture) continue;
    cue(part, texture);
    if (part === 'active' || part === 'special') cue(`${part}-effect`, texture);
    props.set(combatArtKey(id, part === 'basic' ? 'attack' : part), texture);
  }
}

const BASE = `${import.meta.env.BASE_URL}art/`;
let coverStamp = '';
export const arenaCoverUrl = (id: string) => `${BASE}arena/${id}-cover.webp${coverStamp}`;
const chars = new Map<string, CharArt>();
const arenas = new Map<string, ArenaArt>();
const arenaSources = new Map<string, { art: string; sheet?: string; variants?: Manifest["arenas"][string]["variants"]; stamp: string }>();
const arenaLoads = new Map<string, Promise<void>>();

export function warmArena(id: string, layout?: ArenaLayout) {
  const source = arenaSources.get(id);
  if (!source) return Promise.resolve();
  const variant = layout && source.variants?.[layout];
  const key = variant ? id + layout : id;
  let load = arenaLoads.get(key);
  if (!load) {
    load = Promise.allSettled([
      Assets.load<Texture>(variant ? BASE + variant.src + source.stamp : source.art).then(texture => {
        const arena = arenas.get(id);
        if (!arena) return;
        if (variant && layout) (arena.variants ??= {})[layout] = { texture, floor: variant.floor };
        else arena.texture = texture;
      }),
      source.sheet && Assets.load<Texture>(source.sheet).then(texture => { props.set(id + '-interactions', texture); }),
    ]).then(() => {});
    arenaLoads.set(key, load);
  }
  return load;
}
const props = new Map<string, Texture>();
const combatIcons = new Map<string, string>();
type PendingAtlas = { url: string; atlas: NonNullable<SkillSheet['atlas']>; poses: Record<string, Texture> };
const pendingSkillAtlases = new Map<string, PendingAtlas[]>();
const pendingRedoExtras = new Map<string, () => Promise<void>>();

const pendingFighterBase = new Map<string, () => Promise<void>>();
let sharedArt: (() => Promise<void>) | undefined;
let sharedLoad: Promise<void> | undefined;

export function loadSharedArt() {
  return sharedLoad ??= sharedArt?.() ?? Promise.resolve();
}

export const fighterArtPending = (id: string) => pendingFighterBase.has(id);

let pickerWarmup = 0;
let pickerLineup = '';
export function warmPickedFighters(ids: readonly string[]) {
  const pending = [...new Set(ids)].filter(fighterArtPending).sort();
  const lineup = pending.join(',');
  if (lineup === pickerLineup) return;
  pickerLineup = lineup;
  window.clearTimeout(pickerWarmup);
  // Wait out quick roster edits before downloading a fighter's full kit.
  pickerWarmup = window.setTimeout(() => {
    for (const id of pending) {
      if (fighterArtPending(id)) void loadSkillArt(id).catch(() => undefined);
    }
  }, 180);
}

const skillLoads = new Map<string, Promise<void>>();
/**
 * Load the supplemental atlas when the fighter first enters the arena. A second call while the first is
 * still loading returns the same promise, so callers can wait for the art to be complete.
 */
export function loadSkillArt(id: string) {
  let load = skillLoads.get(id);
  if (!load) {
    load = loadSkillArtOnce(id).finally(() => skillLoads.delete(id));
    skillLoads.set(id, load);
  }
  return load;
}
async function loadSkillArtOnce(id: string) {
  const base = pendingFighterBase.get(id);
  const redo = pendingRedoExtras.get(id);
  pendingRedoExtras.delete(id);
  // The redo body and legacy kit can load alongside one another.
  const redoLoad = redo?.();
  await base?.();
  const art = chars.get(id);
  const knockout = art?.knockoutUrl && !art.knockout
    ? Assets.load<Texture>(art.knockoutUrl).then(texture => { art.knockout = texture; }).catch(() => undefined)
    : undefined;
  const entries = pendingSkillAtlases.get(id) ?? [];
  pendingSkillAtlases.delete(id);
  const supplemental = entries.map(async (entry) => {
    const { url, atlas, poses } = entry;
    try {
      const sheet = await Assets.load<Texture>(url);
      for (const [name, frame] of Object.entries(atlas.frames)) {
        const texture = new Texture({ source: sheet.source, frame: new Rectangle(...frame) });
        if (name.endsWith('-effect')) props.set(skillArtKey(id, name), texture);
        else poses[name] = texture;
      }
    } catch {
      pendingSkillAtlases.set(id, [...pendingSkillAtlases.get(id) ?? [], entry]);
    }
  });
  const loadSr = art?.sr?.load;
  if (art?.sr) art.sr.load = undefined;
  await Promise.all([knockout, loadSr?.(), redoLoad, ...supplemental]);
  pendingFighterBase.delete(id);
}

/** props that belong to one hero without a `skill/<id>/` or `combat/<id>/` key (its SR props) */
const heroPropNames = new Map<string, Set<string>>();
/** props any fight can show: hazards, tools and card effect sprites */
const sharedPropNames = new Set<string>();

/**
 * Every texture source a hero's art draws from (rig frames, poses, effects, props), so the scene can upload
 * them to the GPU before the fight instead of on first use. Call after loadSkillArt for the complete set.
 */
export function heroTextureSources(id: string): Set<TextureSource> {
  const out = new Set<TextureSource>();
  const visit = (value: unknown, depth: number) => {
    if (!value || typeof value !== 'object' || depth > 4) return;
    if (value instanceof Texture) {
      out.add(value.source);
      return;
    }
    for (const child of Object.values(value)) visit(child, depth + 1);
  };
  visit(chars.get(id), 0);
  const own = heroPropNames.get(id);
  for (const [key, texture] of props) {
    if (key.startsWith(`skill/${id}/`) || key.startsWith(`combat/${id}/`) || own?.has(key)) out.add(texture.source);
  }
  return out;
}

/** Texture sources of the props every fight can use (hazards, tools, card effects). */
export function sharedTextureSources(): Set<TextureSource> {
  const out = new Set<TextureSource>();
  for (const name of sharedPropNames) {
    const texture = props.get(name);
    if (texture) out.add(texture.source);
  }
  return out;
}
export const combatArtKey = (id: string, part: string) => `combat/${id}/${part}`;
export const combatIconUrl = (id: string, kind: string) => combatIcons.get(combatArtKey(id, `${kind}-icon`));
const cardUrls = new Map<string, string>();
const uiUrls = new Map<string, string>();
let posters: { landscape?: string; portrait?: string } = {};

/** loading progress for the boot screen: called with 0…1 as art arrives */
let progressCb: ((p: number) => void) | null = null;
let total = 0, done = 0;
export function onArtProgress(cb: (p: number) => void) {
  progressCb = cb;
}
function track<T>(p: Promise<T>): Promise<T> {
  total++;
  return p.finally(() => {
    done++;
    progressCb?.(done / total);
  });
}
/** warm the browser cache for a DOM image (poster, card icons) */
const preload = (url: string) => track(new Promise<void>((res) => { const i = new Image(); i.onload = i.onerror = () => res(); i.src = url; }));

export async function loadArt({ eagerFighters = false, onCatalog }: { eagerFighters?: boolean; onCatalog?: () => void } = {}): Promise<void> {
  globalThis.window?.clearTimeout(pickerWarmup);
  pickerLineup = '';
  chars.clear();
  arenas.clear();
  arenaSources.clear();
  arenaLoads.clear();
  props.clear();
  combatIcons.clear();
  pendingSkillAtlases.clear();
  pendingRedoExtras.clear();
  skillLoads.clear();
  pendingFighterBase.clear();
  sharedArt = undefined;
  sharedLoad = undefined;
  total = done = 0;
  heroPropNames.clear();
  sharedPropNames.clear();
  cardUrls.clear();
  let m: Manifest;
  try {
    const [res, premium] = await Promise.all([
      fetch(`${BASE}manifest.json`, { cache: 'no-cache' }),
      fetch(`${BASE}premium/manifest.json`, { cache: 'no-cache' }).catch(() => undefined),
    ]);
    if (!res.ok) return;
    m = await res.json();
    if (premium?.ok) {
      const catalog = await premium.json().catch(() => ({})) as Manifest['characters'];
      for (const [id, entry] of Object.entries(catalog)) {
        m.characters[id] = { ...entry, ...m.characters[id] };
      }
    }
  } catch {
    return;
  }
  const release = import.meta.env.VITE_ART_RELEASE;
  const v = `?v=${release ? `${release}-` : ''}${m.stamp ?? 0}`;
  coverStamp = v;
  const redoProps = new Set<string>();
  for (const [id, src] of Object.entries(m.cards ?? {})) cardUrls.set(id, BASE + src + v);
  for (const [id, src] of Object.entries(m.ui ?? {})) uiUrls.set(id, BASE + src + v);
  posters = Object.fromEntries(Object.entries(m.poster ?? {}).map(([k, src]) => [k, BASE + src + v]));
  const poster = posters[globalThis.document?.body.classList.contains('portrait') ? 'portrait' : 'landscape'];
  const posterLoad = poster ? preload(poster) : Promise.resolve();
  for (const [id, entry] of Object.entries(m.characters ?? {})) {
    const c = filterLegacyFighterSprites(entry);
    const art: CharArt = {
      rig: c.rig, size: c.size, bustUrl: c.bust && BASE + c.bust + v, bustScale: c.bustScale, iconUrl: c.icon && BASE + c.icon + v,
      knockoutUrl: c.knockout && BASE + c.knockout + v,
      koPortraitUrl: c.koPortrait && BASE + c.koPortrait + v,
    };
    chars.set(id, art);
    for (const [part, src] of Object.entries(c.combat ?? {})) {
      if (part.endsWith('-icon')) combatIcons.set(combatArtKey(id, part), BASE + src + v);
    }
    if (c.srProps) {
      const frames: NonNullable<CharArt['sr']>['frames'] = {};
      art.sr = {
        frames,
        load: () => Promise.allSettled([
          ...Object.entries(c.srMotion ?? {}).filter(([variant]) => variant !== 'base').map(async ([variant, sheet]) => {
            frames[variant] = await loadMotion(sheet, v);
          }),
          ...Object.entries({
            ...c.srProps,
            ...(id === 'pharmacist' ? Object.fromEntries(Object.entries(m.characters.priest?.srProps ?? {}).filter(([name]) => name.startsWith('sr-pharmacist-'))) : {}),
          }).map(async ([name, url]) => {
            const texture = await Assets.load<Texture>(BASE + url + v);
            let own = heroPropNames.get(id);
            if (!own) heroPropNames.set(id, own = new Set());
            own.add(name);
            if (!redoProps.has(name)) props.set(name, texture);
          }),
        ]),
      };
    }
    if (c.redo) {
      const redo = c.redo;
      pendingRedoExtras.set(id, async () => {
        const body = loadRedo(redo.body, v).then(frames => { art.redo = frames; });
        const effects = loadRedo(redo.fx, v).then(frames => {
          for (const [name, texture] of Object.entries(frames)) props.set(redoFxKey(id, name), texture);
        });
        const base = Promise.allSettled([body, effects]);
        const [kits, forms] = await Promise.all([
          Promise.allSettled((redo.kit ?? []).map(sheet => loadRedo(sheet, v))),
          Promise.allSettled(Object.entries(redo.forms ?? {}).map(async ([form, sheet]) => [form, await loadRedo(sheet, v)] as const)),
        ]);
        for (const result of await base) {
          if (result.status === 'rejected') console.warn(`art: couldn't load ${id} redo frames`, result.reason);
        }
        art.redoForms = Object.fromEntries(forms.flatMap(result => result.status === 'fulfilled' ? [result.value] : []));
        for (const [form, frames] of Object.entries(art.redoForms)) {
          if (frames[`${form}-fx`]) props.set(redoFxKey(id, `${form}-fx`), frames[`${form}-fx`]);
        }
        for (const result of kits) if (result.status === 'fulfilled') {
          for (const [name, texture] of Object.entries(result.value)) {
            props.set(redoKitKey(id, name), texture);
            // the blueprint cell shows Nika beside a room plan: its floor alone (the lower right, clear of her coat and
            // pointing hand) is the floor decal, already drawn in arena perspective
            if (name === 'blueprint-room-decal') {
              const { x, y, width, height } = texture.frame;
              props.set(redoKitKey(id, 'blueprint-floor'), new Texture({ source: texture.source, frame: new Rectangle(
                Math.round(x + width * .42), Math.round(y + height * .7), Math.round(width * .515), Math.round(height * .28)) }));
            }
            const alias = redoKitAlias(id, name);
            if (alias) { redoProps.add(alias); props.set(alias, texture); }
          }
        }
      });
    }
    pendingFighterBase.set(id, async () => {
      if (c.ssr) {
        try { await loadSsrArt(id, c.ssr, art, v); }
        catch (e) { console.warn(`art: couldn't load ${id} motion`, e); }
      }
      const motion = art.ssr ? undefined : c.srMotion?.base ?? c.motion;
      if (motion) {
        try {
          art.motion = await loadMotion(motion, v);
        } catch (e) {
          console.warn(`art: couldn't load ${id} motion, using the layered rig`, e);
        }
      }
      if (!art.motion && c.body && c.weapon) {
        try {
          [art.body, art.weapon, art.offhand] = await Promise.all([
            Assets.load<Texture>(BASE + c.body + v),
            Assets.load<Texture>(BASE + c.weapon + v),
            c.offhand ? Assets.load<Texture>(BASE + c.offhand + v).catch(() => undefined) : undefined,
          ]);
          art.armBase = sampleArmBase(art.weapon, c.rig.pivot ?? { x: 0.5, y: 1 });
        } catch (e) {
          console.warn(`art: couldn't load ${id} sprites, using the placeholder`, e);
        }
      }
      for (const supplemental of [c.skill, c.attack]) {
        if (!supplemental) continue;
        const poses = art.skillPoses ?? {};
        const load = async (entries: Record<string, string>, save: (name: string, texture: Texture) => void) => {
          await Promise.all(Object.entries(entries).map(async ([name, src]) => {
            try { save(name, await Assets.load<Texture>(BASE + src + v)); }
            catch { /* Use the existing animation when a supplemental texture fails. */ }
          }));
        };
        const atlas = supplemental.atlas;
        if (atlas) {
          pendingSkillAtlases.set(id, [...pendingSkillAtlases.get(id) ?? [], { atlas, poses, url: BASE + atlas.src + v }]);
        } else await Promise.all([
          load(supplemental.poses, (name, texture) => {
            poses[name] = texture;
            if (name === 'curtain-fold') props.set(skillArtKey(id, name), texture);
          }),
          load(supplemental.effects, (name, texture) => props.set(skillArtKey(id, name), texture)),
        ]);
        art.skillPoses = poses;
        art.skillTips ??= supplemental.tips;
      }
      if (c.combatSheet) {
        try {
          const sheet = await Assets.load<Texture>(BASE + c.combatSheet.src + v);
          for (const [part, rect] of Object.entries(c.combatSheet.frames)) {
            props.set(combatArtKey(id, part), new Texture({ source: sheet.source, frame: new Rectangle(...rect) }));
          }
        } catch { /* Use the existing kit cues if the art sheet fails to load. */ }
      }
      await Promise.all(Object.entries(c.combat ?? {}).map(async ([part, src]) => {
        const key = combatArtKey(id, part);
        const url = BASE + src + v;
        if (part.endsWith('-icon')) return;
        try {
          props.set(key, await Assets.load<Texture>(url));
        } catch { /* Keep the existing vector cue when painted art fails to load. */ }
      }));
    });
  }
  onCatalog?.();
  const sharedEntries = [
    ...Object.entries(m.props ?? {}).filter(([name]) => !name.endsWith('-interactions')),
    ...Object.entries(m.cards ?? {}).filter(([id]) => id.startsWith('fx-')),
  ];
  sharedArt = async () => {
    await Promise.allSettled(sharedEntries.map(async ([name, src]) => {
      const texture = await Assets.load<Texture>(BASE + src + v);
      if (!props.has(name)) props.set(name, texture);
      sharedPropNames.add(name);
    }));
  };
  if (eagerFighters) await Promise.all([loadSharedArt(), ...[...chars.keys()].map(loadSkillArt)]);
  await Promise.all(Object.entries(m.arenas ?? {}).map(async ([name, a]) => {
    const sheet = m.props?.[name + '-interactions'];
    arenaSources.set(name, {
      art: BASE + a.src + v, sheet: sheet && BASE + sheet + v, variants: a.variants, stamp: v,
    });
    const arena: ArenaArt = { name, texture: Texture.EMPTY, floor: a.floor };
    arenas.set(name, arena);
    if (name !== DEFAULT_ARENA && !eagerFighters) return;
    try {
      const preview = sheet ? `arena/${name}-preview.webp` : a.src;
      arena.texture = await track(Assets.load<Texture>(BASE + preview + v));
    } catch (e) {
      console.warn(`art: couldn't load arena ${name}`, e);
    }
  }));
  await posterLoad;
}

/**
 * Read the arm piece's pixels just above its pivot to find the sleeve: the cap drawn over the
 * shoulder joint takes its colour and width, so the arm reads as attached at any angle.
 */
function sampleArmBase(tex: Texture, pivot: { x: number; y: number }): ArmBase | undefined {
  try {
    const src = (tex.source as unknown as { resource: CanvasImageSource }).resource;
    const w = tex.source.pixelWidth, h = tex.source.pixelHeight;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(src, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    const a = (x: number, y: number) => px[(y * w + x) * 4 + 3];
    const cx = Math.round(pivot.x * w);
    for (let y = Math.min(h - 1, Math.round(pivot.y * h) - 2); y > h * (pivot.y - 0.2); y--) {
      // the opaque run on this row closest to the pivot
      let best: [number, number] | null = null;
      for (let x = 0; x < w; x++) {
        if (a(x, y) < 200) continue;
        let x1 = x;
        while (x1 + 1 < w && a(x1 + 1, y) >= 200) x1++;
        const d = cx < x ? x - cx : cx > x1 ? cx - x1 : 0;
        if (!best || d < (cx < best[0] ? best[0] - cx : cx > best[1] ? cx - best[1] : 0)) best = [x, x1];
        x = x1;
      }
      if (!best || best[1] - best[0] < w * 0.12) continue;
      // average the sleeve colour a few rows up, skipping the dark outline
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = Math.max(0, y - Math.round(h * 0.05)); yy <= y; yy++)
        for (let x = best[0]; x <= best[1]; x++) {
          const i = (yy * w + x) * 4;
          if (px[i + 3] < 200 || px[i] + px[i + 1] + px[i + 2] < 150) continue;
          r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
        }
      if (!n) continue;
      return { color: (Math.round(r / n) << 16) | (Math.round(g / n) << 8) | Math.round(b / n), width: best[1] - best[0] + 1 };
    }
  } catch (e) {
    console.warn('art: could not sample the arm sleeve', e);
  }
  return undefined;
}

export const charArt = (id: string) => chars.get(id);
/** painted icon for a gacha card (or a card effect sprite), if the art pipeline produced one */
export const cardArtUrl = (id: string) => cardUrls.get(id);
/** a menu emblem (mode-pvp, rank-ceo, district-3, …) if the UI sheet has been generated */
export const uiArtUrl = (id: string) => uiUrls.get(id);
/** the key-art poster for a layout (falls back to the other shape) */
export const posterUrl = (portrait: boolean) => (portrait ? posters.portrait ?? posters.landscape : posters.landscape ?? posters.portrait);
export const hasSprites = (id: string) => !!(chars.get(id)?.motion || (chars.get(id)?.body && chars.get(id)?.weapon));
export const arenaArt = (id: string = DEFAULT_ARENA) => arenas.get(id);
export const arenaIds = () => [...arenas.keys()].sort();
/** a painted prop from the props sheet (wall, truck, fire, …), if the pipeline produced one */
export const propTex = (name: string | undefined) => (name ? props.get(name) : undefined);

/** Live rig tuning (rig page). */
export function setRig(id: string, rig: Rig) {
  const a = chars.get(id);
  if (a) a.rig = rig;
}
export function setFloor(id: string, floor: Floor) {
  const arena = arenas.get(id);
  if (arena) arena.floor = floor;
}
