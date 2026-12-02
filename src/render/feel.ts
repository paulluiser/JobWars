import { attackStyle } from '../data/attackStyles';
import type { Fighter } from '../sim/types';

/**
 * Game-feel pass (render only: nothing here touches the deterministic sim). On for every hero.
 * Compare with the old feel using `?feel=`: all (default) · off: the old feel everywhere ·
 * pilot: only the three pilot heroes. An explicit `?feel=` is remembered in localStorage('feelMode2').
 */
export type FeelMode = 'pilot' | 'all' | 'off';
export const PILOT_FEEL: ReadonlySet<string> = new Set(['chef', 'blacksmith', 'drone-operator']);

const MODES: readonly FeelMode[] = ['pilot', 'all', 'off'];
let mode: FeelMode = 'all';
try {
  const fromUrl = new URLSearchParams(location.search).get('feel');
  const asked = fromUrl ?? localStorage.getItem('feelMode2');
  if (asked && (MODES as readonly string[]).includes(asked)) mode = asked as FeelMode;
  if (fromUrl) localStorage.setItem('feelMode2', mode);
} catch { /* no storage: keep the default */ }

export const feelMode = () => mode;
export function setFeelMode(next: FeelMode) {
  mode = next;
  try { localStorage.setItem('feelMode2', next); } catch { /* ignore */ }
}
/** does this hero use the new feel? */
export const feelOn = (id: string) => mode === 'all' || (mode === 'pilot' && PILOT_FEEL.has(id));

/** How a hit should look and sound on impact. */
export type ImpactKind = 'blunt' | 'slash' | 'pierce' | 'energy';

/** what each hero's basic attack hits with (skills always read as energy) */
const WEAPON: Record<string, ImpactKind> = {
  // pans, hammers, wrenches, batons, bats, gloves, mops, stamps and thrown parcels
  chef: 'blunt', builder: 'blunt', mechanic: 'blunt', plumber: 'blunt', police: 'blunt', athlete: 'blunt',
  boxer: 'blunt', 'pastry-sculptor': 'blunt', cleaner: 'blunt', courier: 'blunt', waiter: 'blunt', lawyer: 'blunt',
  'customs-inspector': 'blunt', astronaut: 'blunt', priest: 'blunt', merchant: 'blunt', accountant: 'blunt',
  choreographer: 'blunt', 'animal-trainer': 'blunt', glassblower: 'blunt', 'deep-sea-diver': 'blunt', zookeeper: 'blunt',
  // axes, scythes, shears and blades
  firefighter: 'slash', farmer: 'slash', barber: 'slash', 'stage-magician': 'slash', butcher: 'slash',
  // picks, needles, scalpels, lances, hooks, pointers and bullets
  miner: 'pierce', tailor: 'pierce', doctor: 'pierce', nurse: 'pierce', jeweler: 'pierce', locksmith: 'pierce',
  'royal-guard': 'pierce', engineer: 'pierce', teacher: 'pierce', fisher: 'pierce', pilot: 'pierce', soldier: 'pierce',
};

export function impactKind(f: Fighter, skill: boolean): ImpactKind {
  if (skill) return 'energy';
  if (f.def.id === 'blacksmith') return f.kit.srBlade ? 'slash' : 'blunt'; // hammer until a blade is forged
  const own = WEAPON[f.def.id];
  if (own) return own;
  switch (attackStyle(f.def.id).style) {
    case 'thrust': case 'shoot': return 'pierce';
    case 'strike': return 'slash';
    case 'cast': return 'energy';
    default: return 'blunt';
  }
}

/** Impact palette: core, rim. */
export const IMPACT_COLORS: Record<ImpactKind, readonly [number, number]> = {
  blunt: [0xfff1c8, 0xffb347],
  slash: [0xffffff, 0x9fe3ff],
  pierce: [0xffffff, 0xffe066],
  energy: [0xd8fbff, 0x4fd8ff],
};
