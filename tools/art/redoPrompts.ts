// npm run art:redo-prompts
// Writes art/redo/<hero-id>/PROMPTS.md: the filled ChatGPT prompts for one hero, in the 4-image layout
// (art/REDO_PROMPTS.md explains the workflow; art/SPRITE_STANDARD.md defines every frame).
// Sources: the fighter data (names, skills, tier, attack style), art/ROSTER_SPRITE_MIGRATION.md (identity cards of the
// older roster), art/STYLE_GUIDE.md section 6 (colour stories) and public/art/manifest.json (the kit art the game uses).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROSTER } from '../../src/data/roster';
import { tierOf, type Tier } from '../../src/ui/tiers';
import { attackStyle } from '../../src/data/attackStyles';
import type { FighterDef } from '../../src/sim/types';
import { CARDS, type IdentityCard } from './identityCards';
import { NEW_HEROES } from './newHeroes';

const OUT = 'art/redo';
const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

// ---------- identity cards of the older roster ----------
interface Card { identity: string; tool: string; poses: string[] }
const cards = new Map<string, Card>();
{
  const doc = readFileSync('art/ROSTER_SPRITE_MIGRATION.md', 'utf8');
  for (const sec of doc.split(/^## /m).slice(1)) {
    const head = sec.split('\n')[0];
    const m = head.match(/^(.+?) · (.+)$/);
    if (!m) continue;
    const job = m[2].trim();
    const lines = sec.split('\n');
    const identity = lines.find((l, i) => i > 0 && l.trim() && !l.startsWith('-'))?.trim() ?? '';
    const basic = lines.find(l => l.startsWith('- **Basic**')) ?? '';
    const tool = basic.slice(basic.lastIndexOf('. ') + 2).trim();
    const supp = (lines.find(l => l.startsWith('- **Supplemental cells**')) ?? '').replace(/^- \*\*Supplemental cells\*\* — /, '');
    const poses = supp.startsWith('Match the existing') ? [] : supp.split(/, (?=[A-Z])/).map(s => s.trim()).filter(Boolean);
    cards.set(job.toLowerCase(), { identity, tool, poses });
  }
}

// ---------- the newer SR and SSR heroes (from the art, the colour stories and the SR prompt docs) ----------
const NEWER: Record<string, { identity: string; costume: string; tool: string }> = {
  paleontologist: { identity: 'Woman, adult (early 30s), medium-deep brown skin with warm undertone, voluminous dark curly hair, gold hoop earrings, keen focused eyes, determined grin.', costume: 'Tan field coat, teal scarf, brass field tools, leather satchel.', tool: 'a brass fossil brush and small rock hammer; ivory fossil bones as her magic' },
  meteorologist: { identity: 'Woman, young adult, light skin with cool undertone, long wavy violet-black hair, violet eyes, a gold wind-vane hair ornament, intense focused expression.', costume: 'Cobalt weather cape with cloud embroidery, gold trims, layered skirt over boots.', tool: 'a tall gold wind-vane staff' },
  'royal-guard': { identity: 'Woman, adult (early 30s), light skin with warm undertone, long red hair in thick braids, a small gold laurel circlet, stern resolute expression, athletic build.', costume: 'Burgundy uniform with gold epaulettes, ivory plate guards, bronze trim.', tool: 'a silver lance in the right hand and a bronze kite shield in the left, both in every pose' },
  astronaut: { identity: 'Nonbinary, young adult, medium-deep brown skin, short dark curls, freckles across the nose, a gold hoop earring, cheerful confident grin, average build.', costume: 'Pearl-cream space suit with lavender tubes, copper thrusters on the back, a clear bubble helmet.', tool: 'thruster-powered gauntlet punches (no weapon)' },
  boxer: { identity: 'Man, adult (early 30s), deep brown skin, cropped tight curls, full short beard, heavy muscular build, fierce determined glare.', costume: 'Bare chest, navy boxing shorts with gold trim, taped wrists, boxing boots.', tool: 'coral-red boxing gloves' },
  'animal-trainer': { identity: 'Woman, young adult, medium tan skin, dark wavy hair in a high ponytail tied with a mustard ribbon, alert eyes, fierce grin, athletic build.', costume: 'Green training vest with mustard trim, brass buckles, heavy boots, a whistle on a cord.', tool: 'a whistle and a training baton, with a stocky bulldog companion in a red collar' },
  'x-ray-technician': { identity: 'Woman, young adult, light-medium skin, dark wavy hair with violet streaks and a gold hair ornament, sharp violet eyes, intense expression, slim build.', costume: 'Blue protective apron over amber layers, silver fittings, glowing vials on the belt.', tool: 'a handheld radiographic scanner' },
  priest: { identity: 'Man, elder (60s), deep brown skin, bald head, long white beard, stern deep-set eyes, stocky build.', costume: 'Maroon and cream robes with gold trim and a gold medallion.', tool: 'a bronze bell and a swinging censer' },
  pharmacist: { identity: 'Woman, young adult, medium skin, curly auburn-brown hair with a yellow flower, round glasses, lively open expression, average build.', costume: 'Cream lab coat over a coral scarf, a green bandolier of vials, silver fittings.', tool: 'jade and violet fantasy vials she throws' },
  author: { identity: 'Man, middle-aged (late 40s), light-medium skin, wavy dark hair streaked grey, round glasses, a neat goatee, wry knowing expression, slim build.', costume: 'Teal long coat with gold embroidery, burgundy scarf.', tool: 'an oversized quill and a worn manuscript' },
  'deep-sea-diver': { identity: 'Woman, middle-aged, warm mahogany skin, hooded amber-brown eyes, strong brows, a swept-back silver temple lock, broad stocky build. Signature: a brass repair staple across the porthole rim.', costume: 'Petrol-blue canvas diving suit, sea-glass green accents, tarnished brass helmet and fittings.', tool: 'heavy brass ballast gauntlets' },
  beekeeper: { identity: 'Woman, young adult, warm fair skin, round freckled face, hazel eyes, dark honey-brown curls. Signature: a skewed square veil frame.', costume: 'Warm ivory beekeeper suit, honey-amber accents, copper fittings, a hood with veil frame.', tool: 'a copper bee smoker and a portable hive' },
  butcher: { identity: 'Man, middle-aged, ruddy fair skin, square face, salt-and-pepper crop, auburn handlebar moustache, heavy stocky build. Signature: a three-tooth cutout on his apron clasp.', costume: 'Oxblood apron over slate shirt, brushed-steel fittings.', tool: 'a cleaver, a boning knife and a trimming knife he throws and catches' },
  zookeeper: { identity: 'Man, elder, fair sun-marked skin, long face, swept-back white fringe, pale blue eyes, wiry build. Signature: a paw-notched ear cuff.', costume: 'Moss-green keeper uniform, turquoise accents, brass buttons and whistle.', tool: 'a brass-hooked shepherd crook and a whistle' },
  mentalist: { identity: 'Woman, adult, cool fair skin, pale grey eyes, split ink-black and silver-ivory bob, a lean silhouette with longer shins.', costume: 'Midnight-plum layered coat, a sage shoulder drape, burnished silver details.', tool: 'no weapon: psychic force from open hands' },
};

// ---------- tools the design notes don't record (taken from the current art) ----------
const TOOLS: Record<string, string> = {
  architect: 'a large brass drafting set square and a rolled blueprint',
  blacksmith: 'a heavy forge hammer',
  choreographer: 'long flowing pink silk ribbons tied to her wrists',
  'customs-inspector': 'a heavy brass-bound inspection ledger and an inspection stamp',
  cartographer: 'a rolled map and a brass compass',
  'drone-operator': 'a handheld drone controller with a teal screen',
  florist: 'a bouquet of pink peonies and pruning shears',
  glassblower: 'a long glassblowing pipe tipped with a glowing green glass orb',
  'lighthouse-keeper': 'a glowing brass lighthouse lantern',
  jeweler: 'a gem-tipped gold stylus and a jeweller\'s loupe',
  locksmith: 'a large ornate brass key used like a blade',
  clockmaker: 'a large brass pocket watch with exposed gears',
  'observatory-keeper': 'a brass armillary orrery and a star atlas',
  'pastry-sculptor': 'an oversized golden pastry mallet and a piping bag',
  perfumer: 'an ornate perfume atomiser bottle',
  photographer: 'a brass-and-leather vintage camera with a flash',
  'stage-magician': 'a slim black wand and a fan of playing cards',
  'train-conductor': 'a red-and-brass signal paddle and a conductor\'s whistle',
  'sound-engineer': 'a large brass tuning fork',
  puppeteer: 'a wooden marionette crossbar with strings',
};

// ---------- SSR skill poses and layers ----------
const SSR_NOTES: Record<string, string> = {
  'dive-start': 'Diving into the floor gauntlets first, a splash of water', 'dive-travel': 'Submerged travel: only the brass helmet and a bow wave above the floor', emerge: 'Bursting up out of the floor', lift: 'Lifting an enemy overhead with both gauntlets', slam: 'Slamming down with both gauntlets', 'whiff-recovery': 'Recovering from a missed slam, off balance',
  'valve-vent': 'Steam venting from the helmet valve', 'dive-wake': 'A rippling water wake on the floor, arena perspective', 'pressure-ring': 'A ring of water pressure expanding', 'breach-column': 'A towering water column bursting up', 'lift-curtain': 'A curtain of water rising', 'slam-impact': 'A heavy water-and-stone slam impact',
  latch: 'Unlatching the portable hive', 'hive-recoil': 'Recoiling as the hive opens', 'swarm-brace': 'Bracing while directing the swarm', 'queen-rise': 'Raising the smoker as the queen bee rises', direct: 'Pointing to direct the swarm', 'swarm-recovery': 'Settling as the swarm returns',
  'hive-closed': 'The portable hive, closed', 'hive-open': 'The hive, open, bees pouring out', 'worker-cluster': 'A cluster of worker bees', queen: 'A large glowing queen bee', 'pollen-lane': 'A lane of golden pollen on the floor, arena perspective', 'smoke-sting': 'A puff of smoke with stinging bees',
  'cleaver-release': 'Throwing the cleaver', 'blade-duck': 'Ducking under a returning blade', 'boning-catch': 'Catching the boning knife', 'cross-toss': 'A cross-body knife toss', chop: 'A heavy downward chop', 'whiff-catch': 'Catching a blade after a miss',
  'trimming-knife': 'The trimming knife alone, pointing right', 'boning-knife': 'The boning knife alone, pointing right', cleaver: 'The cleaver alone, pointing right', 'outbound-trail': "A thrown blade's outbound trail", 'return-trail': "A blade's returning trail", 'chopping-block': 'A heavy wooden chopping block, solid object',
  'whistle-start': 'Blowing the whistle', 'gate-signal': 'Signalling with the crook to open a gate', 'rhino-cue': 'Pointing the crook to cue a rhino charge', 'macaw-cue': 'Raising an arm to cue the macaws', 'gorilla-cue': 'Pounding the chest to cue a gorilla', 'parade-recovery': 'Settling after the parade',
  'gate-closed': 'A wooden zoo gate, closed', 'gate-open': 'The zoo gate, open', 'charge-lane': 'A charge lane marked on the floor, arena perspective', 'stampede-dust': 'A wide stampede dust cloud', 'feather-wake': 'A wake of orange feathers',
  tell: 'A subtle tell: two fingers at the temple', link: 'Extending a hand, linking minds', 'forced-step': 'Puppeting an enemy step with a pulling gesture', 'forced-swing': "Forcing an enemy's swing with a sweeping arm", 'psychic-finish': 'Both hands thrust forward, psychic finish', 'link-break': 'The link snapping, recoiling',
  pulse: 'A jade psychic pulse ring', suggestion: 'A drifting jade suggestion glyph', tether: 'A jade psychic tether line', 'projection-rings': 'Concentric projection rings', 'override-overlay': 'A jade override overlay over an enemy', 'snap-burst': 'A plum and jade snap burst',
};

// ---------- kit art beyond the base set ----------
interface Sheet { file: string; title: string; cells: [string, string][]; body?: boolean; extra?: string; layout?: string }
interface Morph { name: string; form: string }
interface Kit { morphs?: Morph[]; sheets?: Sheet[] }
const six = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / 6) }, (_, i) => xs.slice(i * 6, i * 6 + 6));
const summon = (id: string, what: string): [string, string][] => [
  [`${id}-idle-1`, `${what}, idle`], [`${id}-idle-2`, `${what}, idle breathing`], [`${id}-move-1`, `${what}, moving, contact pose`],
  [`${id}-move-2`, `${what}, moving, passing pose`], [`${id}-move-3`, `${what}, moving, opposite contact`], [`${id}-move-4`, `${what}, moving, passing up`],
  [`${id}-attack-ready`, `${what}, anticipating an attack`], [`${id}-attack-strike`, `${what}, attacking`], [`${id}-attack-recover`, `${what}, recovering after the attack`],
  [`${id}-hit`, `${what}, flinching from a hit`], [`${id}-spawn`, `${what}, appearing`], [`${id}-defeat`, `${what}, defeated, collapsed`],
];
const kitSheets = (prefix: string, title: string, cells: [string, string][]): Sheet[] =>
  six(cells).map((c, i, all) => ({ file: `${prefix}${all.length > 1 ? '-' + (i + 1) : ''}.png`, title: `${title}${all.length > 1 ? ` (${i + 1} of ${all.length})` : ''}`, cells: c }));
const strip = (file: string, title: string, cells: [string, string][]): Sheet => ({ file, title, cells, body: true });

const KITS: Record<string, Kit> = {
  farmer: { sheets: [strip('s-spin.png', 'Skill strip: scythe spin', [['spin-start', 'Scythe drawn back, about to spin'], ['spin-front', 'Spinning, scythe sweeping in front'], ['spin-back', 'Spinning, back to the viewer, scythe behind'], ['spin-side', 'Spinning, side view, scythe level'], ['spin-recover', 'Stopping the spin, scythe low'], ['spin-end', 'Back in stance after the spin']])] },
  firefighter: { sheets: [strip('s-hose.png', 'Skill strip: high-pressure hose', [['hose-start', 'Bracing, opening the hose nozzle'], ['hose-hold', 'Holding the hose, water jet starting'], ['hose-recoil', 'Leaning into the recoil of the jet'], ['hose-sweep', 'Sweeping the jet sideways'], ['hose-finish', 'Closing the nozzle'], ['hose-end', 'Back in stance, hose coiled'] ])] },
  fisher: { sheets: [strip('s-hook.png', 'Skill strip: hook cast', [['hook-start', 'Rod drawn back over the shoulder'], ['hook-cast', 'Casting forward, line flying'], ['hook-hold', 'Line taut, rod bent'], ['hook-reel', 'Reeling in hard'], ['hook-finish', 'Yanking the catch in'], ['hook-end', 'Back in stance']])] },
  mechanic: { morphs: [{ name: 'mech', form: 'piloting a compact steam-powered mech suit of riveted steel and brass, the mechanic visible in the open cockpit, with a giant wrench arm' }] },
  'stage-magician': {
    morphs: [
      { name: 'mirror', form: 'Mirror form: silver-blue tailcoat, a fan of reflecting mirror shards, casting with an open hand' },
      { name: 'ember', form: 'Ember form: copper-red tailcoat, low wide stance, fire from the open hand' },
      { name: 'silk', form: 'Silk form: lilac tailcoat, long silk ribbons flowing, extended directional casting' },
    ],
    sheets: [
      strip('s-curtain.png', 'Skill strip: decoy and curtain', [['decoy-cast', 'Flourishing the cape to cast a decoy'], ['curtain-fold', 'Wrapping herself in the stage curtain'], ['curtain-hidden', 'Hidden inside the curtain, only the silhouette'], ['curtain-release', 'Bursting out of the curtain'], ['curtain-bow', 'A quick theatrical bow'], ['curtain-end', 'Back in stance']]),
      ...kitSheets('kit-stage', 'Kit: stage magic', [['decoy', 'A translucent decoy copy of Zahara, standing'], ['curtain-portal', 'A floating stage-curtain portal'], ['curtain-impact', 'The curtain snapping shut, burst'], ['sr-mirror-bolt', 'Mirror form projectile: a spinning silver shard'], ['sr-ember-bolt', 'Ember form projectile: a fireball'], ['sr-silk-bolt', 'Silk form projectile: a whipping silk ribbon'], ['sr-mirror', 'Mirror form signature: a hand mirror'], ['sr-ember', 'Ember form signature: a burning card'], ['sr-silk', 'Silk form signature: a silk ribbon bow'], ['sr-mirror-badge', 'Mirror form badge, a small medallion'], ['sr-ember-badge', 'Ember form badge, a small medallion'], ['sr-silk-badge', 'Silk form badge, a small medallion']]),
    ],
  },
  blacksmith: {
    morphs: [
      { name: 'cleaver', form: 'holding a wide single-edged forged cleaver blade, tight stance, short chopping follow-through' },
      { name: 'rapier', form: 'holding a narrow forged rapier, long extension and fencing lunges' },
      { name: 'greatblade', form: 'holding a two-handed forged greatblade, high windups and broad follow-through' },
    ],
    sheets: kitSheets('kit-forge', 'Kit: the forge', [['sr-anvil', 'A heavy iron anvil, solid game object'], ['sr-forge-sparks', 'A burst of orange forging sparks'], ['sr-quench', 'A hiss of quenching steam'], ['sr-cleaver-icon', 'The cleaver blade alone, small badge'], ['sr-rapier-icon', 'The rapier alone, small badge'], ['sr-greatblade-icon', 'The greatblade alone, small badge'], ['sr-cleaver', 'Cleaver attack trail, short heavy arc'], ['sr-rapier', 'Rapier attack trail, thin straight thrust'], ['sr-greatblade', 'Greatblade attack trail, wide sweeping arc']]),
  },
  'drone-operator': { sheets: [...kitSheets('kit-drones', 'Kit: pursuit drones', [['sr-drone-teal', 'Teal pursuit drone, hovering'], ['sr-drone-amber', 'Amber pursuit drone, hovering'], ['sr-drone-launch', 'Drone launch burst from the controller'], ['sr-drone-lock', 'Target lock reticle overlay'], ['sr-drone-bolt', 'Teal drone bolt projectile, pointing right'], ['sr-drone-bolt-amber', 'Amber drone bolt projectile, pointing right'], ['sr-drone-hit', 'Teal bolt impact'], ['sr-drone-hit-amber', 'Amber bolt impact'], ['sr-drone-trails', 'Drone flight trails']])] },
  'observatory-keeper': { sheets: kitSheets('kit-stars', 'Kit: stars and gravity', [['sr-star-warning', 'Ground warning circle for a falling star, arena perspective'], ['falling-star', 'A falling star, streaking down'], ['sr-star-bolt', 'Small star projectile, pointing right'], ['stellar-core', 'A glowing stellar core'], ['event-horizon', 'The dark rim of a gravity well'], ['gravity-well', 'A swirling gravity well, ground zone in arena perspective'], ['gravity-implosion', 'The gravity well imploding, burst'], ['sr-star-orbit', 'Small stars orbiting in a ring'], ['sr-star-fragments', 'Star fragments scattering']]) },
  puppeteer: { sheets: [...kitSheets('kit-puppet-red', 'Summon: red puppet', summon('puppet-red', 'A red stage marionette puppet, the size of a child')), ...kitSheets('kit-puppet-blue', 'Summon: blue puppet', summon('puppet-blue', 'A blue stage marionette puppet, the size of a child')), ...kitSheets('kit-strings', 'Kit: strings', [['sr-puppet-mark', 'A string target mark over an enemy'], ['sr-puppet-whip', 'A string whip lash'], ['sr-puppet-snap', 'Strings snapping taut, burst']])] },
  'animal-trainer': { sheets: kitSheets('kit-bulldog', 'Summon: bulldog', summon('bulldog', 'A stocky bulldog in a red collar')) },
  astronaut: { sheets: [strip('s-orbit.png', 'Skill strip: Low Orbit', [['sr-astronaut-launch', 'Thrusters blazing, launching upward'], ['sr-astronaut-float', 'Floating weightless in orbit'], ['sr-astronaut-brake', 'Braking with thrusters, body turned'], ['sr-astronaut-return', 'Diving back down, fist first'], ['sr-astronaut-land', 'Landing hard, one knee and fist on the ground'], ['sr-astronaut-recover', 'Rising from the landing']])] },
  boxer: { sheets: [strip('s-combo.png', 'Skill strip: boxing combo', [['sr-boxer-slip-pose', 'Slipping a punch, head ducked aside'], ['sr-boxer-counter-pose', 'Counter jab'], ['sr-boxer-opener-pose', 'Opening jab of the combo'], ['sr-boxer-cross-pose', 'Full cross punch'], ['sr-boxer-uppercut-pose', 'Rising uppercut'], ['sr-boxer-finish-pose', 'Combo finish, guard back up']]), ...kitSheets('kit-count', 'Kit: knockdown count', [['sr-boxer-count-one', 'Painted number card "1" held up, ring-announcer style'], ['sr-boxer-count-two', 'Painted number card "2"'], ['sr-boxer-count-three', 'Painted number card "3"']])] },
  author: { sheets: kitSheets('kit-ink', 'Kit: ink and letters', [['sr-author-ink', 'A splash of ink'], ['sr-author-letter', 'A golden flying letter "A"'], ['sr-author-letter-r', 'A golden flying letter "R"'], ['sr-author-letter-and', 'A golden flying ampersand'], ['sr-author-finale', 'A burst of golden letters, finale'], ['sr-author-quills', 'Flying quills'], ['sr-author-book', 'A floating open book'], ['sr-author-pages', 'Swirling loose pages']]) },
  meteorologist: { sheets: kitSheets('kit-weather', 'Kit: weather', [['sr-gust', 'A gust of wind, white curls'], ['sr-wind-front', 'A wide wind front'], ['sr-rain-streaks', 'Rain streaks'], ['sr-rain-puddle', 'A rain puddle, ground decal in arena perspective'], ['sr-lightning', 'A lightning bolt striking down'], ['sr-lightning-impact', 'Lightning impact burst on the ground'], ['sr-lightning-mark', 'Lightning warning mark, ground decal'], ['sr-wind-vane', 'A gold wind vane, solid game object']]) },
  paleontologist: { sheets: kitSheets('kit-fossils', 'Kit: fossils', [['sr-fossil-jaw-idle', 'A fossil jaw rising from the ground, idle'], ['sr-fossil-tail-idle', 'A fossil tail rising from the ground, idle'], ['sr-fossil-claw-idle', 'A fossil claw rising from the ground, idle'], ['sr-fossil-jaw', 'The fossil jaw snapping shut'], ['sr-fossil-tail', 'The fossil tail sweeping'], ['sr-fossil-claw', 'The fossil claw slashing']]) },
  priest: { sheets: kitSheets('kit-sanctuary', 'Kit: sanctuary', [['sr-priest-bell', 'The bronze bell ringing, sound rings'], ['sr-priest-blessing', 'A falling golden blessing'], ['sr-priest-pulse', 'A golden healing pulse ring'], ['sr-priest-sanctuary', 'A sanctuary zone, ground decal in arena perspective']]) },
  pharmacist: { sheets: kitSheets('kit-vials', 'Kit: vials', [['sr-pharmacist-vial', 'A thrown vial, pointing right'], ['sr-pharmacist-antidote', 'An antidote vial glowing'], ['sr-pharmacist-jade', 'A jade fume cloud'], ['sr-pharmacist-reaction', 'A jade and violet chemical reaction burst']]) },
  'royal-guard': { morphs: [{ name: 'mounted', form: 'mounted on a compact armoured warhorse with burgundy barding; the horse gallops, rears and brakes; the lance and shield stay in hand' }] },
  'x-ray-technician': { sheets: kitSheets('kit-xray', 'Kit: radiographs', [['sr-xray-small', 'A cyan radiographic skeleton overlay of a small humanoid'], ['sr-xray-medium', 'A cyan radiographic skeleton overlay of a medium humanoid'], ['sr-xray-heavy', 'A cyan radiographic skeleton overlay of a heavy humanoid'], ['sr-xray-dog', 'A cyan radiographic skeleton overlay of a dog']]) },
};
// the SSR heroes: their current skill poses become skill strips, and their skill layers become kit sheets
for (const [id, c] of Object.entries(manifest.characters) as [string, any][]) {
  if (!c.ssr) continue;
  const layerNames = Object.keys(c.ssr.layers['skill-layers']?.frames ?? {}).filter((n: string) => !c.ssr.poses.includes(n));
  const note = (n: string) => SSR_NOTES[n] ?? n.replace(/-/g, ' ');
  KITS[id] = { sheets: [strip('s-skills.png', 'Skill strip: skill poses', c.ssr.poses.map((n: string) => [n, note(n)])), ...kitSheets('kit-layers', 'Kit: skill layers', layerNames.map((n: string) => [n, note(n)]))] };
}

// ---------- the decided skill designs (docs/SKILL_REVAMP.md) ----------
type Slot = 'P' | 'A' | 'S';
interface Design { name: Partial<Record<Slot, string>>; text: Partial<Record<Slot, string>>; status: Partial<Record<Slot, string>>; extra?: string; art: string[] }
const designs = new Map<string, Design>(); // key: display name
{
  const strip = (t: string) => t.replace(/\*\*/g, '').trim();
  const get = (who: string) => designs.get(who) ?? designs.set(who, { name: {}, text: {}, status: {}, art: [] }).get(who)!;
  let cur = '';
  for (const line of readFileSync('docs/SKILL_REVAMP.md', 'utf8').split('\n')) {
    const head = line.match(/^### (.+?) · (.+?) · /);
    if (head) { cur = head[1]; continue; }
    const art = !line.startsWith('|') && line.match(/(?:^|\. )Art: (.+?)\.?$/);
    if (art && cur) { get(cur).art.push(...art[1].split(/, (?![^()]*\))/).map(strip)); continue; }
    if (!line.startsWith('|')) continue;
    const cols = line.slice(1, -1).split('|').map(c => c.trim());
    const slot = (c: string) => (['P', 'A', 'S'] as string[]).includes(c);
    const set = (who: string, sl: string, name: string, status: string, text: string) => {
      const d = get(who);
      d.name[sl as Slot] = strip(name); d.status[sl as Slot] = strip(status); d.text[sl as Slot] = strip(text);
    };
    if (cols.length === 5 && cols[0].startsWith('**') && slot(cols[1])) { cur = strip(cols[0]).split(' · ')[0]; set(cur, cols[1], cols[2], cols[3], cols[4]); }
    else if (cols.length === 5 && cols[0] === '' && slot(cols[1]) && cur) set(cur, cols[1], cols[2], cols[3], cols[4]);
    else if (cols.length === 4 && slot(cols[0]) && cur) set(cur, cols[0], cols[1], cols[2], cols[3]);
    else if (cols.length === 3 && cols[0].startsWith('**') && cols[2].startsWith('**')) get(strip(cols[0]).split(' · ')[0]).extra = strip(cols[2]);
    else if (cols.length === 2 && cols[0].startsWith('**') && cols[1].startsWith('**')) get(strip(cols[0]).split(' · ')[0]).extra = strip(cols[1]);
  }
}

// ---------- art for the new skill designs (B, A, SR, SSR; S comes from the "Art:" lines of the spec) ----------
const NEW_ART: Record<string, [string, string][]> = {
  chef: [['covered-platter', 'A silver covered platter, lid on'], ['platter-reveal', 'The platter lid lifting, a steaming meal inside']],
  firefighter: [['flying-door', 'A wooden door torn off its hinges, flying right'], ['puddle', 'A water puddle, ground decal in arena perspective']],
  electrician: [['live-wire', 'A crackling yellow live wire stretched horizontally between two points']],
  nurse: [['bandage-wrap', 'A glowing green bandage wrapping around an arm'], ['crash-cart', 'A red hospital crash cart with a heart monitor'], ['monitor-beat', 'A heart-monitor line spiking back to life, glowing']],
  courier: [['skid-mark', 'Black skid marks on the floor, arena perspective'], ['parcel', 'A taped delivery parcel'], ['delivery-truck', 'A delivery truck driving right, side view']],
  fisher: [['bobber', 'A red-and-white fishing bobber'], ['giant-fish', 'A giant fish leaping up out of the floor, mouth open']],
  welder: [['weld-seam', 'A glowing orange weld seam ring on the floor, arena perspective'], ['scrap-armour', 'Bolted-on scrap metal armour plates glowing hot']],
  merchant: [['coin-stack', 'A small stack of gold coins'], ['buy-potion', 'A green potion bottle (bought item)'], ['buy-bomb', 'A round black bomb (bought item)'], ['buy-whetstone', 'A whetstone (bought item)'], ['coin-rain', 'A shower of falling gold coins']],
  waiter: [['plate-tower', 'A tall wobbling tower of plates'], ['coffee-splash', 'A splash of hot coffee']],
  cleaner: [['wet-patch', 'A small wet patch, ground decal in arena perspective'], ['bleach-slick', 'A slippery bleach slick with bubbles, ground decal']],
  barber: [['hair-clump', 'Falling clumps of cut hair'], ['bad-haircut', 'A ridiculous lopsided haircut overlay, floating']],
  doctor: [['weak-spot-x', 'A red X weak-spot mark'], ['incision-mark', 'Three dotted incision markers in a row'], ['scalpel-cut', 'A clean bright scalpel cut line']],
  police: [['cuff-mark', 'A pair of handcuffs as a floating mark'], ['officer-run', 'A backup police officer running right'], ['officer-tackle', 'A backup police officer diving into a tackle'], ['siren', 'A flashing red-and-blue siren light']],
  soldier: [['sandbags', 'A low wall of sandbags, solid object'], ['grenade-pin', 'A grenade with its pin pulled']],
  athlete: [['ball', 'A sports ball, slightly blurred with spin']],
  farmer: [['crop-1', 'A sprouting seedling'], ['crop-2', 'A growing crop'], ['crop-3', 'A ripe crop ready to harvest'], ['giant-pumpkin', 'A giant pumpkin rolling'], ['crop-shadow', 'A round crop shadow, ground warning decal']],
  builder: [['brick', 'A single red brick'], ['brick-wall', 'A short brick wall, solid object'], ['crane', 'A construction crane arm with a hook'], ['wrecking-ball', 'A swinging iron wrecking ball on its chain']],
  miner: [['gem-1', 'A red gem'], ['gem-2', 'A green gem'], ['gem-3', 'A blue gem'], ['falling-rocks', 'Falling rocks and dust'], ['crack-decal', 'Spreading cracks, ground warning decal']],
  plumber: [['pipe', 'A green pipe opening sticking out of the floor'], ['plunger', 'A plunger stuck to something'], ['pipe-burst', 'A pipe bursting with spraying water'], ['flood-wave', 'A rushing wave of water']],
  mechanic: [['scrap', 'A pile of scrap parts'], ['turret-1', 'A small turret, level 1'], ['turret-2', 'The turret upgraded, level 2'], ['turret-3', 'The turret fully upgraded, level 3']],
  engineer: [['steel-beam', 'A steel I-beam lying on the floor, solid object'], ['demolition-charge', 'A demolition charge with a blinking light'], ['blueprint-mark', 'Blueprint measurement lines, ground decal']],
  pilot: [['plane', 'A small propeller plane flying right, top-down three-quarter view'], ['plane-shadow', 'The plane shadow on the floor'], ['bomb', 'A falling bomb'], ['flare', 'A bright signal flare']],
  tailor: [['thread-wrap', 'Thread wound around a body, overlay'], ['stitch', 'A big stitch pinning something to the floor'], ['snip', 'Scissors snipping, burst']],
  scientist: [['flask-red', 'A red flask'], ['flask-green', 'A green flask'], ['flask-blue', 'A blue flask'], ['acid-puddle', 'A bubbling acid puddle, ground decal'], ['serum', 'A glowing serum vial']],
  teacher: [['quiz-card', 'A pop-quiz card with a question mark (no readable words)'], ['school-desk', 'A wooden school desk, solid object'], ['chalkboard', 'A chalkboard on a stand']],
  programmer: [['bug', 'A glowing cartoon computer bug crawling right'], ['frozen-screen', 'A blue frozen computer screen panel (no text)'], ['undo-icon', 'A round undo arrow icon']],
  accountant: [['ledger', 'An open account ledger'], ['foreclosed-stamp', 'A big red rubber stamp mark (no readable words)'], ['giant-calculator', 'A giant calculator slamming down']],
  lawyer: [['raised-hand', 'A raised hand, objection icon'], ['judge-bench', "A judge's bench"], ['giant-gavel', 'A giant gavel slamming']],
  artist: [['paint-red', 'A red paint pool, ground decal'], ['paint-blue', 'A blue paint pool, ground decal'], ['paint-yellow', 'A yellow paint pool, ground decal'], ['paint-stroke', 'A broad brushstroke in mid-air']],
  musician: [['metronome', 'A brass metronome ticking'], ['spotlight', 'A stage spotlight cone from above'], ['chord-blast', 'A blast of music notes and sound waves']],
  glassblower: [['molten-orb', 'A molten glass orb glowing on the end of a pipe'], ['glass-bead', 'A small hardened glass bead on the floor'], ['prism-burst', 'A prismatic glass burst with rainbow shards']],
  choreographer: [['ribbon-trail', 'A sweeping silk ribbon trail'], ['final-pose', 'A flourish of ribbons and sparkles for the final pose']],
  perfumer: [['scent-trail', 'A soft pastel scent trail, ground decal'], ['perfume-cloud', 'A blooming perfume cloud']],
  cartographer: [['survey-stake', 'A wooden survey stake with a red flag'], ['map-pin', 'A big brass map pin driven into the floor'], ['rope-line', 'A taut surveyor rope line'], ['map-fold', 'The arena floor folding like a paper map, crease line']],
  'sound-engineer': [['speaker', 'A small stage speaker, solid object'], ['feedback-pulse', 'A ring of sound bouncing between speakers']],
  jeweler: [['facet-mark', 'Glowing gem facet lines over a figure'], ['gem-shatter', 'A cut gem shattering into sparkles']],
  'pastry-sculptor': [['sugar-ring', 'A ring of brittle spun sugar, ground decal'], ['caramel-crack', 'Caramel cracking and erupting'], ['sugar-shell', 'A translucent sugar shell around a figure'], ['sugar-shards', 'Shattered sugar shards flying']],
  'stage-magician': [['fire-ring', 'Ember encore: a ring of fire, ground decal'], ['binding-ribbon', 'Silk encore: a ribbon binding a figure']],
  blacksmith: [['quench-steam', 'A billowing cloud of quench steam']],
  'drone-operator': [['drone-recall', 'A drone intercepting a projectile, small burst']],
  puppeteer: [['puppet-mimic', 'A puppet copying an attack, ghostly outline']],
  'observatory-keeper': [['star-shield', 'Three small stars orbiting as a shield ring']],
  paleontologist: [['full-skeleton', 'A complete fossil dinosaur skeleton charging right']],
  meteorologist: [['front-chain', 'Lightning chaining through rain'], ['front-drive', 'Wind driving a rain puddle across the floor']],
  'royal-guard': [['royal-banner', 'The royal banner planted in the ground, burgundy and gold']],
  astronaut: [['moon-launch', 'A rival launched high in low gravity, dust ring']],
  boxer: [['crowd-meter', 'A cheering crowd silhouette burst']],
  'animal-trainer': [['bulldog-trick', 'The bulldog in a spinning leap']],
  'x-ray-technician': [['fracture-point', 'A glowing cyan fracture point on a bone']],
  priest: [['bell-toll', 'Three rings of a bell toll, gold sound waves']],
  pharmacist: [['prescription', 'A prescription note glowing jade (no readable words)']],
  author: [['genre-tragedy', 'A dark tragedy mask with ink'], ['genre-comedy', 'A bright comedy mask with confetti'], ['genre-epic', 'A golden epic scroll with a sword']],
  'deep-sea-diver': [['depth-charge', 'A double depth-charge water slam']],
  beekeeper: [['royal-jelly', 'A glowing drop of royal jelly'], ['third-swarm', 'A golden swarm of bees']],
  butcher: [['double-catch', 'Two blades caught crossing, spark']],
  zookeeper: [['stampede-double', 'A rhino charging, double dust trail']],
  mentalist: [['puppet-strings', 'Psychic jade strings attached to a figure']],
};
const slug = (t: string) => t.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 4).join('-');
// heroes whose special becomes a lasting form (a morph: a full body set)
const EXTRA_MORPHS: Record<string, Morph[]> = {
  scientist: [{ name: 'monster', form: 'Eureka monster form: the scientist transformed into a hulking, grinning lab monster with glowing green veins, still recognisable by his white hair and goggles' }],
  hunter: [{ name: 'machete', form: 'machete form: the crossbow slung on her back, fighting with the machete in close melee swings' }],
  'robotics-engineer': [{ name: 'suit', form: 'robot suit form: Wei piloting a chunky slate-blue and orange robot suit twice his size, visible in the open cockpit, with a rocket fist on the right arm' }],
  gunsmith: [
    { name: 'shotgun', form: 'shotgun form: firing a heavy double-barrel shotgun from the hip in wide cone blasts' },
    { name: 'rifle', form: 'rifle form: aiming a long scoped rifle for piercing line shots' },
  ],
};
// summons and objects for the new SSR heroes (the rest comes from the spec's "Art:" lines)
Object.assign(NEW_ART, {
  sculptor: [['statue-in', 'Aram turning to marble, cracks spreading over him'], ['statue-idle', 'Aram as a solid marble statue, mallet raised'], ['statue-out', 'The marble cracking off him as he moves again']],
  'robotics-engineer': summon('bolt', 'Bolt, a small round companion robot with a single orange eye and little thrusters'),
  'tattoo-artist': [...summon('dragon', 'A living ink dragon in red and black brushstroke style, flying'), ...summon('serpent', 'A living ink serpent in black brushstroke style, slithering')],
  botanist: [['flytrap-idle', 'A giant venus flytrap, jaws open, idle'], ['flytrap-snap', 'The venus flytrap snapping shut']],
  gambler: [['die-1', 'A giant white die showing one'], ['die-6', 'A giant white die showing six'], ['die-roll', 'Two giant dice tumbling'], ['roulette-wheel', 'A giant roulette wheel decal on the floor, arena perspective'], ['roulette-ball', 'A glowing roulette ball']],
} as Record<string, [string, string][]>);

// ---------- tier rules (STYLE_GUIDE 1.9) ----------
const COSTUME: Record<Tier, string> = {
  B: 'B tier: everyday workwear, 2 garment layers, 1 job accessory, matte fabric and one metal, no trims.',
  A: 'A tier: 3 garment layers, one standout accessory (goggles, sash or bandolier), fabric, leather and one metal, simple trim.',
  S: 'S tier: a signature costume piece that changes the silhouette (cape, long coat or armour piece), patterned fabric, two metals.',
  SR: 'SR tier: ornate, 4+ layers, embroidery or engraving, gems or small glowing details, fine trims.',
  SSR: 'SSR tier: elaborate, with moving parts (cloth that swings, mechanical or floating elements), emissive details and an ambient idle effect.',
  UR: 'UR tier: a unique legendary outfit with animated materials.',
};
const EFFECTS: Record<Tier, string> = {
  B: 'one hero colour plus warm gold, a single layer',
  A: 'two colours, a core and a glow layer',
  S: 'two or three colours, two layers plus particles, a shape motif of its own',
  SR: 'three colours, back, body and front layers, a ground decal',
  SSR: 'layered with light rays or distortion, a unique impact per skill',
  UR: 'arena-wide: lighting changes and screen-space overlays',
};

// ---------- the 4-image layout: every image 1536 × 1024 ----------
interface Grid { cols: number; rows: number }
const A_GRID: Grid = { cols: 5, rows: 4 }; // 307 × 256 cells
const B_GRID: Grid = { cols: 5, rows: 3 }; // 307 × 341 cells
const C_GRID: Grid = { cols: 6, rows: 4 }; // 256 × 256 cells
const KIT_GRID: Grid = { cols: 5, rows: 4 };
const cellSize = (g: Grid) => `${Math.floor(1536 / g.cols)} × ${Math.floor(1024 / g.rows)} px`;
const FORMAT = (g: Grid, n: number) => `Output: ONE image, exactly 1536 × 1024 px (landscape), fully transparent background (if transparency is impossible: one flat uniform colour, no gradient, no texture). A strict grid of ${g.cols} columns × ${g.rows} rows: ${g.cols * g.rows} equal cells of ${cellSize(g)}${n < g.cols * g.rows ? `; fill cells 1–${n} and leave the rest empty` : ''}. Every subject sits alone inside its own cell with clear empty padding, never touching or crossing a cell edge. No text, numbers, labels, captions, grid lines, borders or ground shadows.`;
const BODY = 'Full body figures face screen-right in three-quarter view, all at ONE body scale: feet to top of head is 205 px in every figure cell, feet standing on a baseline 20 px above the bottom of the cell, body centred. Only a raised tool or effect may rise above the head. Same face, hair, skin tone, outfit and tool in every cell.';
interface Sheet2 { file: string; title: string; grid?: Grid; cells: [string, string][]; body?: boolean; extra?: string; text?: string }
const cellList = (cells: [string, string][]) => cells.map(([n, d], i) => `${i + 1}. ${n}: ${d}`).join('\n');
function prompt(s: Sheet2) {
  if (s.text) return s.text;
  const g = s.grid!;
  return `${s.title}. Same character and style as before.\n${FORMAT(g, s.cells.length)}${s.body ? '\n' + BODY : ''}${s.extra ? '\n' + s.extra : ''}\nCells, left to right, top row first:\n${cellList(s.cells)}`;
}
const pack = (cells: [string, string][], per: number) => Array.from({ length: Math.ceil(cells.length / per) }, (_, i) => cells.slice(i * per, i * per + per));

const STYLE_BLOCK = 'Match the attached Job Wars reference sheets exactly (Royal Guard, Astronaut, Deep-Sea Diver, Pastry Sculptor, Meteorologist): painterly semi-realistic anime rendering on a solid chibi body 2.5–3 heads tall, large head, chunky hands and boots, thin warm dark-brown outlines (#2a1d14, never black), soft painted gradients with broad readable shadows, warm rim light, key light from the upper left, saturated warm palette, small specular highlights on metal, glass and eyes. Not flat cartoon, not 3D, not pixel art, not photoreal.';
function styleLabel(s: string) {
  return ({ strike: 'MELEE swing', thrust: 'MELEE thrust', bash: 'MELEE bash', shoot: 'RANGED shot', toss: 'RANGED throw', cast: 'RANGED cast', kick: 'RANGED kick' } as Record<string, string>)[s] ?? s;
}

const REFERENCE_HEROES = new Set(['royal-guard', 'astronaut', 'deep-sea-diver', 'pastry-sculptor', 'meteorologist']);

function heroFile(f: FighterDef, extra?: { tier: Tier; style: string }) {
  const tier = extra?.tier ?? tierOf(f);
  const id = f.id;
  const card = cards.get(f.name.toLowerCase());
  const newer = NEWER[id];
  const style = extra?.style ?? attackStyle(id).style;
  const ranged = ['shoot', 'toss', 'cast', 'kick'].includes(style);
  const tool = TOOLS[id] ?? newer?.tool ?? card?.tool ?? 'their job tool';
  const ic: IdentityCard = CARDS[id];
  if (!ic) throw new Error(`no identity card for ${id}`);
  const identity = `${ic.gender}, ${ic.heritage} heritage, ${ic.age[0]} (about ${ic.age[1]}), ${ic.skin[0]} skin (${ic.skin[1]}), ${ic.build[0]} build (${ic.build[1]}), hair: ${ic.hair[1]}. Face: ${ic.face}. Unique features: ${ic.marks}. Personality: ${ic.persona}. Quirk (show it in idle-2, victory or intro): ${ic.quirk}.`;
  const costume = `${ic.costume}; dominant colour ${hex(f.color)}, accent ${hex(f.accent)}.`;
  const kit = KITS[id] ?? {};
  const d = designs.get(f.displayName) ?? { name: {}, text: {}, status: {}, art: [] };
  const sk = { P: { name: d.name.P ?? f.passive.name, text: d.text.P ?? f.passive.simple }, A: { name: d.name.A ?? f.active.name, text: d.text.A ?? f.active.simple }, S: { name: d.name.S ?? f.special.name, text: d.text.S ?? f.special.simple } };
  // the older roster's described skill poses still fit when the skill keeps its idea (B and A upgrades)
  const keepsPoses = (sl: Slot) => (tier === 'B' || tier === 'A') && d.status[sl] !== 'New';
  const poses = card?.poses ?? [];
  const char = [
    `CHARACTER: ${f.displayName}, the ${f.name} (${tier} tier, ${f.role}).`,
    REFERENCE_HEROES.has(id)
      ? `This hero is one of the attached style references: keep the approved look shown there. Identity: ${identity}`
      : `This is a BRAND-NEW design: do not copy any existing Job Wars character's face or costume. Identity, draw exactly and do not default to a generic face: ${identity}`,
    `Costume: ${costume} ${COSTUME[tier]}`,
    `Tool: ${tool}. Basic attack: ${styleLabel(style)}.`,
    `Skills (draw these exactly):`,
    `- Passive "${sk.P.name}": ${sk.P.text}`,
    `- Active "${sk.A.name}": ${sk.A.text}`,
    `- Special "${sk.S.name}": ${sk.S.text}`,
    d.extra ? `- Kit interaction: ${d.extra}` : '',
    `Effects palette: the hero's colours (${hex(f.color)}, ${hex(f.accent)}) with warm gold highlights; ${EFFECTS[tier]}.`,
  ].filter(Boolean).join('\n');

  const strike = ranged ? `the moment of release: ${tool} aimed right, the ${style === 'cast' ? 'casting hand or focus' : style === 'kick' ? 'kicking foot' : 'throwing or firing hand'} clear for the projectile` : `full extension, ${tool} at the end of its arc`;
  const activeReady = keepsPoses('A') && poses[0] ? poses[0] : `Anticipation of the active "${sk.A.name}"`;
  const activeCast = keepsPoses('A') && poses[1] ? poses[1] : `Using the active "${sk.A.name}", the defining moment (small integrated effect only)`;
  const specialReady = keepsPoses('S') && poses[2] ? poses[2] : `Building up to the special "${sk.S.name}", the most dramatic anticipation`;
  const specialCast = keepsPoses('S') && poses[3] ? poses[3] : `Unleashing the special "${sk.S.name}", the biggest pose the hero has`;
  const activeFx = keepsPoses('A') && poses[4] ? poses[4] : sk.A.text;
  const specialFx = keepsPoses('S') && poses[5] ? poses[5] : sk.S.text;

  const bodyCells: [string, string][] = [
    ['idle-1', `Ready stance, weight centred, ${tool} held, resting expression`], ['idle-2', 'Same stance breathing in: chest and shoulders slightly higher, hair and cloth lifted'],
    ['run-1', 'Running, left foot forward touching the ground'], ['run-2', 'Running, legs passing, body at its lowest'], ['run-3', 'Running, right foot forward touching the ground'], ['run-4', 'Running, pushing off, body at its highest'],
    ['dash', 'Bursting forward, strong lean, hair and cloth trailing'], ['dodge', 'Sidestep, body twisted away, weight on the back foot'], ['block', `Guarding, ${tool} or arms raised across the body`],
    ['hit-light', 'Flinching from a hit, head snapped back, eyes squeezed'], ['hit-heavy', 'Thrown back off balance by a heavy hit, one foot lifted'], ['stunned', 'Dazed, slumped, unfocused eyes'],
    ['attack-windup', `Anticipation: body coiled, ${tool} drawn back`], ['attack-strike', strike[0].toUpperCase() + strike.slice(1)], ['attack-follow', 'Follow-through: momentum carries past the target'], ['attack-recover', 'Settling back toward the ready stance'],
    ['charge-hold', 'Gathering power: low stance, a small glow at the hand or tool'], ['charge-release', 'Heavy blow, bigger and more committed than the strike'],
    ['knockdown', 'Thrown down mid-fall, body near horizontal'], ['get-up', 'Getting up: one knee and one hand on the floor'],
  ];
  const skillCells: [string, string][] = [
    ['active-ready', activeReady], ['active-cast', activeCast], ['special-ready', specialReady], ['special-cast', specialCast],
    ['victory', 'A personal victory celebration that shows the personality'], ['intro', `Entering the arena, a confident taunt${f.special.quote ? ` (their line is "${f.special.quote}"; no text in the image)` : ''}`],
    ['ko-fall', 'Defeated, falling, losing grip on the tool'], ['ko-down', 'Defeated, lying on the floor, eyes closed, tool beside them (keep the body scale; it fits lying across the cell)'],
    ['tool', `The tool alone (${tool}), pointing right, complete`],
    ['avatar', 'Head and shoulders, circle-friendly crop, facing right, resting expression (portrait scale, not body scale)'], ['ko-portrait', 'Head and shoulders, defeated, dazed (portrait scale)'],
    ['passive-icon', `Circular medallion with a bronze rim for the passive "${sk.P.name}"`], ['active-icon', `The same bronze-rim medallion for the active "${sk.A.name}"`], ['special-icon', `The same bronze-rim medallion for the special "${sk.S.name}"`],
    ['passive-prop', `A solid outlined game item that represents "${sk.P.name}"`],
  ];
  const fxCells: [string, string][] = [
    ...(ranged
      ? [['projectile-spawn', `Release flash of the basic ${style}`], ['projectile-1', `The projectile in flight, pointing right (${tool})`], ['projectile-2', 'Second flight frame of the projectile']] as [string, string][]
      : [['trail-1', 'Attack trail: start of the swing arc'], ['trail-2', 'Attack trail: the full arc'], ['trail-3', 'Attack trail: fading']] as [string, string][]),
    ['impact-1', 'Impact: bright flash'], ['impact-2', 'Impact: expanding burst'], ['impact-3', 'Impact: dissipating'],
    ['charged-1', 'Charged attack effect: start, bigger and brighter'], ['charged-2', 'Charged attack effect: peak'], ['charged-3', 'Charged attack effect: fading'],
    ['charge-glow-1', 'Power gathering, loop frame 1'], ['charge-glow-2', 'Power gathering, loop frame 2'], ['dash-trail', 'Speed streaks for a dash, pointing left'],
    ['active-1', `Active "${sk.A.name}" effect: start`], ['active-2', 'Active effect: build'], ['active-3', 'Active effect: peak'], ['active-4', 'Active effect: loop 1'], ['active-5', 'Active effect: loop 2'], ['active-6', 'Active effect: fade'],
    ['special-ground', `Special "${sk.S.name}": ground telegraph in arena perspective`], ['special-back', 'Special: back layer'], ['special-1', 'Special: front layer, start'], ['special-2', 'Special: front layer, peak'], ['special-3', 'Special: front layer, impact'], ['special-end', 'Special: fade'],
  ];

  const sheets: Sheet2[] = [
    { file: '01-body.png', title: 'Sheet A: body', grid: A_GRID, body: true, cells: bodyCells },
    { file: '02-skills.png', title: 'Sheet B: skills, endings, portraits and icons', grid: B_GRID, body: true, extra: 'Cells 1–9 are full body at the same body scale as sheet A (205 px tall). Cells 10–11 are portraits; cells 12–15 are icons and a prop.', cells: skillCells },
    { file: '03-effects.png', title: 'Sheet C: effects (no character)', grid: C_GRID, extra: `Effects only, no character. Painterly glows with soft edges in the effects palette, each filling most of its cell. Ground decals and zones in the arena's top-down three-quarter perspective. Active effect: ${activeFx}. Special effect: ${specialFx}.`, cells: fxCells },
    { file: '04-bust.png', title: 'Sheet D: bust', cells: [], text: `Sheet D: bust. Same character and style as before.\nOutput: ONE image, exactly 1536 × 1024 px (landscape), fully transparent background. One subject: a high-resolution chest-up headbust of ${f.displayName}, three-quarter view facing right, centred, filling about 90% of the image height; detailed face, hair and costume; an intense expression. No text.` },
  ];
  // kit art: skill strips and objects the kit already uses, plus the art of the new skill designs; packed 20 per image
  const kitCells: [string, string][] = [
    ...(kit.sheets ?? []).flatMap(sh => sh.cells),
    ...(NEW_ART[id] ?? []),
    ...d.art.map(a => [slug(a), a] as [string, string]),
  ];
  if ((tier === 'SR' || tier === 'SSR') && !kitCells.some(([n]) => n.startsWith('special-'))) kitCells.unshift(
    ['special-anticipate', `"${sk.S.name}" skill strip: anticipation`], ['special-launch', 'Skill strip: launch'], ['special-action-1', 'Skill strip: action'],
    ['special-action-2', 'Skill strip: action continues'], ['special-impact', 'Skill strip: impact or hold'], ['special-recover', 'Skill strip: recovery'],
  );
  const seen = new Set<string>();
  const uniq = kitCells.filter(([n]) => !seen.has(n) && seen.add(n));
  pack(uniq, KIT_GRID.cols * KIT_GRID.rows).forEach((cells, i, all) => sheets.push({
    file: `05-kit${all.length > 1 ? '-' + (i + 1) : ''}.png`, title: `Kit and skill art${all.length > 1 ? ` (${i + 1} of ${all.length})` : ''}`, grid: KIT_GRID, body: true,
    extra: 'Figures and summons at the same body scale as sheet A; objects at the size they would be next to the hero; ground decals in arena perspective, filling their cell; effects with soft edges.', cells,
  }));
  for (const mo of [...(kit.morphs ?? []), ...(EXTRA_MORPHS[id] ?? [])]) {
    const form = `FORM: ${mo.form}. Same face and signature traits as the base form.`;
    sheets.push({ file: `m-${mo.name}-1.png`, title: `Morph "${mo.name}": body`, grid: A_GRID, body: true, extra: form, cells: bodyCells });
    sheets.push({ file: `m-${mo.name}-2.png`, title: `Morph "${mo.name}": skills and transition`, grid: B_GRID, body: true, extra: form, cells: [
      ...skillCells.slice(0, 8),
      [`${mo.name}-in-1`, 'Transformation start (base form)'], [`${mo.name}-in-2`, 'Transformation peak, with a flash'], [`${mo.name}-in-3`, 'Settled in the new form'],
      [`${mo.name}-out-1`, 'Changing back'], [`${mo.name}-out-2`, 'Back in the base form'], [`${mo.name}-fx`, 'The transformation effect alone, no character'],
    ] });
  }

  const lines: string[] = [];
  lines.push(`# ${f.displayName}, the ${f.name}: sprite redo prompts`, '');
  lines.push(`Tier **${tier}** · ${f.role} · folder \`art/redo/${id}/\` · ${sheets.length} images. Generated by \`npm run art:redo-prompts\` from the fighter data and the skill designs in \`docs/SKILL_REVAMP.md\`; the workflow is in [REDO_PROMPTS.md](../../REDO_PROMPTS.md).`, '');
  lines.push('## Before you start', '', 'Open a **new chat for this hero only**. Attach these references (3 at most):', '',
    '- `art/redo/_references/style-sheets.jpg` (the five reference heroes\' sheets, combined: style only)', '- `art/redo/_references/style-busts.jpg` (their busts, combined: style only)',
    '- after it exists: this hero\'s approved `01-body.png` (identity anchor for every later image)',
    '', 'Do **not** attach the hero\'s current art: this is a brand-new look from the identity card.', '',
    'Paste **message 1** first, then each image prompt in order. Save every image into this folder (any file name is fine; exact names help). After `01-body.png` is approved, attach it to every later message as the identity reference.', '');
  lines.push('## Message 1: style and character (paste once)', '', '```', `${STYLE_BLOCK}\n\n${char}\n\nReply "ready" and wait for the image requests. Every image you make for this character must be exactly 1536 × 1024 px.`, '```', '');
  lines.push('## Images', '');
  for (const s of sheets) lines.push(`### \`${s.file}\``, '', '```', prompt(s), '```', '');
  lines.push('## Checklist', '', ...sheets.map(s => `- [ ] \`${s.file}\``), '');
  return { md: lines.join('\n'), count: sheets.length, tier };
}

const index: string[] = [];
let total = 0;
const ALL: [FighterDef, { tier: Tier; style: string } | undefined][] = [
  ...ROSTER.map((f) => [f, undefined] as [FighterDef, undefined]),
  // new SSR heroes already in the game come from ROSTER above; the rest are art-only for now
  ...NEW_HEROES.filter((n) => !ROSTER.some((f) => f.id === n.def.id)).map((n) => [n.def as unknown as FighterDef, { tier: 'SSR' as Tier, style: n.style }] as [FighterDef, { tier: Tier; style: string }]),
];
for (const [f, extra] of ALL) {
  const { md, count, tier } = heroFile(f, extra);
  mkdirSync(join(OUT, f.id), { recursive: true });
  writeFileSync(join(OUT, f.id, 'PROMPTS.md'), md);
  index.push(`| [${f.displayName} (${f.name})](${f.id}/PROMPTS.md) | ${tier}${extra ? ' (new)' : ''} | ${f.role} | ${count} |`);
  total += count;
}
{
  const tally = (key: (c: IdentityCard) => string, who: (id: string) => boolean = () => true) => {
    const t: Record<string, number> = {};
    for (const [id, c] of Object.entries(CARDS)) if (who(id)) t[key(c)] = (t[key(c)] ?? 0) + 1;
    return Object.entries(t).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ');
  };
  const women = (id: string) => CARDS[id].gender === 'woman';
  const rows = ALL.map(([f, extra]) => { const c = CARDS[f.id]; return `| ${f.displayName} (${f.name}) | ${extra ? 'SSR (new)' : tierOf(f)} | ${c.gender} | ${c.heritage} | ${c.skin[0]} | ${c.age[0]} ${c.age[1]} | ${c.build[0]} | ${c.hair[1]} | ${c.marks} |`; });
  writeFileSync('art/IDENTITY_CARDS.md', `# Hero identity cards (redo)\n\nGenerated from \`tools/art/identityCards.ts\` by \`npm run art:redo-prompts\`. Brand-new looks for the redo (STYLE_GUIDE 1.1a); edit the cards there, never here.\n\n## Distribution\n\n| Dimension | Count (of ${ALL.length}) |\n|---|---|\n| Gender | ${tally(c => c.gender)} |\n| Skin tone | ${tally(c => c.skin[0])} |\n| Age | ${tally(c => c.age[0])} |\n| Age (women) | ${tally(c => c.age[0], women)} |\n| Build | ${tally(c => c.build[0])} |\n| Build (women) | ${tally(c => c.build[0], women)} |\n| Hair type | ${tally(c => c.hair[0])} |\n\n## Cards\n\n| Hero | Tier | Gender | Heritage | Skin | Age | Build | Hair | Unique features |\n|---|---|---|---|---|---|---|---|---|\n${rows.join('\n')}\n`);
}
writeFileSync(join(OUT, 'INDEX.md'), `# Hero redo: prompt index\n\nGenerated by \`npm run art:redo-prompts\`. ${ALL.length} heroes (${ROSTER.length} in the game and ${ALL.length - ROSTER.length} art-only new SSR heroes), ${total} images.\n\n| Hero | Tier | Role | Images |\n|---|---|---|---|\n${index.join('\n')}\n`);
console.log(`${ALL.length} heroes, ${total} images → ${OUT}/`);
