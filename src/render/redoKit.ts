import { skillArtKey } from './skillSheet';

export const REDO_SPECIAL_POSES = [
  'special-anticipate', 'special-launch', 'special-action-1', 'special-action-2', 'special-impact', 'special-recover',
];
// These sheets include the caster with the effect, so they belong on the fighter's rig.
export const ARCHITECT_KIT_POSES = ['blueprint-room-decal', 'the-beam', 'collapsing-room-outline'];
export const redoKitIsPose = (name: string) => REDO_SPECIAL_POSES.includes(name) || ARCHITECT_KIT_POSES.includes(name) ||
  /^(?:hose|hook|spin)-(?:start|hold|recoil|sweep|finish|end|cast|reel|front|back|side|recover)$/.test(name);

export const redoKitKey = (id: string, name: string) => skillArtKey(id, `kit-${name}`);

const companionPoses = {
  'idle-1': 'idle', 'move-1': 'run-a', 'move-3': 'run-b', 'attack-ready': 'anticipate',
  'attack-strike': 'lunge', 'attack-recover': 'brace', hit: 'flinch', defeat: 'collapse',
} as Record<string, string>;

export function redoKitAlias(id: string, name: string) {
  if (name.startsWith('sr-') || name === 'stellar-core' || name === 'gravity-well') return name;
  if (id === 'animal-trainer' && name.startsWith('bulldog-')) {
    const pose = companionPoses[name.slice('bulldog-'.length)];
    return pose && `sr-bulldog-${pose}`;
  }
  if (id === 'puppeteer') {
    const pose = name.match(/^puppet-(red|blue)-(idle-1|attack-strike)$/);
    if (pose) return `sr-puppet-${pose[1]}${pose[2] === 'attack-strike' ? '-lunge' : ''}`;
  }
}

const ssrKitNames: Record<string, string> = {
  'horn-rings': 'hunting-horn-sound-rings', 'machete-arc': 'machete-slash-arc',
  'rifle-line': 'rifle-piercing-line', 'revolver-fan': 'revolver-fan-muzzle',
  'suit-drop': 'robot-suit-form', 'suit-missile': 'suit-missile-trail', 'suit-reassemble': 'robot-suit-form',
  'boxing-glove': 'spring-boxing-glove', blueprint: 'blueprint-icon', blueprints: 'blueprint-icon',
  'chisel-spark': 'chisel-strike-spark', 'stone-pip': 'stone-pips', 'crumble-ring': 'crumbling-floor-rings',
  'marble-bust': 'marble-bust-of-the', 'spare-parts': 'spare-parts-burst', 'custom-round': 'custom-round-explosion',
  'infection-curve': 'infection-curve-chart', 'outbreak-map': 'infection-floor-tiles',
  'quarantine-tape': 'quarantine-tape-cordon', vaccine: 'vaccine-syringe',
  'serpent-coil': 'ink-serpent', 'dragon-dive': 'ink-dragon', 'corpse-flower': 'giant-corpse-flower',
  'root-ring': 'cracking-root-ring', 'giant-dice': 'two-giant-dice', 'chip-push': 'chip-pot-pips',
  'entangle-snap': 'entanglement-link-line', 'phase-trail': 'phase-through-trail',
  'sealed-box': 'the-sealed-box', 'wave-collapse': 'wave-function-rings',
};

export function redoCueName(cue: string) {
  if (!cue.startsWith('ssr2-')) return cue;
  const name = cue.slice(5);
  return ssrKitNames[name] ?? name;
}

/**
 * Redo effect cells that draw a hero's summons. The sim spawns those animals as their own actors (Calder's rhino,
 * macaw and gorilla), so these cells would show a second copy of each animal on top of the real one.
 */
const SUMMON_FX: Record<string, ReadonlySet<string>> = {
  zookeeper: new Set(['active-2', 'active-3', 'active-4', 'active-5', 'special-1', 'special-2', 'special-3']),
};
export const redoFxShown = (id: string, name: string) => !SUMMON_FX[id]?.has(name);
