import { CLASS_CARDS, JOB_CARDS, type Aug, type Card } from './cards';

export type CardFamily = 'tool' | 'perk' | 'evolution' | 'signature' | 'bonus';
type Attribute = 'offense' | 'defense' | 'sustain' | 'mobility' | 'tempo' | 'control' | 'team';

export interface FamilyCard extends Card {
  family: CardFamily;
  art?: string;
  attribute?: Attribute;
  levels?: readonly Partial<Aug>[];
  details?: readonly string[];
  evolves?: { tool: string; perk: string };
  tool?: { id: string; periods: readonly number[] };
}

function entry(family: CardFamily, id: string, name: string, glyph: string, simple: string, detailed = simple): FamilyCard {
  return { id, name, family, glyph, simple, detailed, aug: {}, rarity: 'common' };
}

function tool(id: string, name: string, glyph: string, attribute: Attribute, art: string, simple: string,
  periods: readonly [number, number, number], details: readonly [string, string, string]): FamilyCard {
  return { ...entry('tool', id, name, glyph, simple, details[0]), attribute, art, tool: { id, periods }, details };
}

export const TOOLS = [
  tool('pursuit-drone', 'Pursuit Drone', '🛸', 'offense', 'drone-operator/sr-drone-teal', 'A flying drone shoots at nearby rivals.', [4, 3.5, 3], [
    'Every 4 s, fires a dodgeable bolt for 30% ATK.', 'Every 3.5 s, fires a dodgeable bolt for 38% ATK.', 'Every 3 s, fires a dodgeable bolt for 46% ATK.',
  ]),
  tool('junction-box', 'Junction Box', '🔌', 'offense', 'junction-box', 'Calls down a lightning strike.', [7, 6, 5], [
    'Every 7 s, strikes for 55% ATK and knocks back.', 'Every 6 s, strikes for 65% ATK and knocks back.', 'Every 5 s, strikes for 75% ATK and knocks back.',
  ]),
  tool('nail-turret', 'Nail Turret', '🛠️', 'offense', 'upgrade-kit', 'A floor turret fires volleys of nails.', [12, 12, 12], [
    'Every 12 s, deploys for 5 s. Fires two dodgeable nails per volley every 1.5 s for 15% ATK each.',
    'Every 12 s, deploys for 5 s. Fires three dodgeable nails per volley every 1.5 s for 15% ATK each.',
    'Every 12 s, deploys for 5 s. Fires four volleys of three nails with a 12% chance of Armor Break.',
  ]),
  tool('orbit-badge', 'Orbit Badge', '♻️', 'defense', 'union-badge', 'An orbiting badge intercepts the next hit.', [8, 7, 6], [
    'Every 8 s, charges a badge that absorbs 35% of the next basic or projectile hit.',
    'Every 7 s, charges a badge that absorbs 45% of the next basic or projectile hit.',
    'Every 6 s, charges a badge that absorbs 55% of the next basic or projectile hit.',
  ]),
  tool('shield-generator', 'Shield Generator', '🔰', 'defense', 'load-distributor', 'A portable generator raises a shield.', [12, 12, 10], [
    'Every 12 s, gain a 5% max-HP shield for 6 s.', 'Every 12 s, gain a 7% max-HP shield for 6 s.', 'Every 10 s, gain a 9% max-HP shield for 6 s.',
  ]),
  tool('first-aid-station', 'First-Aid Station', '🩹', 'sustain', 'first-aid', 'Drops a med kit an ally can pick up or a rival can deny.', [12, 12, 12], [
    'Drops a med kit every 12 s that heals 6% max HP on contact.',
    'Drops a med kit every 12 s that heals 8% max HP and cleanses one debuff on contact.',
    'Drops a med kit near you every 12 s that heals 10% max HP and cleanses one debuff on contact.',
  ]),
  tool('thermos-buddy', 'Thermos Buddy', '☕', 'mobility', 'hot-coffee', 'A floating thermos heals and speeds you up.', [10, 10, 10], [
    'Every 10 s, gain Haste for 2 s and heal 2% max HP.', 'Every 10 s, gain Haste for 2.5 s and heal 3% max HP.',
    'Every 10 s, gain Haste and +10% attack speed for 3 s and heal 4% max HP.',
  ]),
  tool('caution-tape', 'Caution Tape', '🚧', 'control', 'incident-form', 'Fences in the rival with tape that roots.', [10, 9, 8], [
    'Every 10 s, tapes off the area around a rival. Crossing the tape Roots for 0.6 s and deals 45% ATK; the area slows by 40%.',
    'Every 9 s, tapes off the area around a rival. Crossing the tape Roots for 0.8 s and deals 55% ATK; the area slows by 40%.',
    'Every 8 s, tapes off a 20% larger area around a rival. Crossing the tape Roots for 1 s and deals 70% ATK; the area slows by 40%.',
  ]),
  tool('wet-floor-sign', 'Wet Floor Sign', '⚠️', 'control', 'slip-resistant', 'Rivals who step on the puddle slip and fall.', [10, 9, 8], [
    'Every 10 s, places a sign beside a rival. Stepping on it knocks them down for 0.5 s, deals 40% ATK and makes them Wet.',
    'Every 9 s, places a sign beside a rival. Stepping on it knocks them down for 0.7 s, deals 50% ATK and makes them Wet, taking 18% more knockback.',
    'Every 8 s, places a sign beside a rival. Stepping on it knocks them down for 0.9 s, deals 60% ATK and makes them Wet, taking 25% more knockback with slower guard recovery.',
  ]),
  tool('bumper-rail', 'Bumper Rail', '🎱', 'mobility', 'soft-bumper', 'Wall bounces speed you up and charge your next hit.', [1, 1, 1], [
    'Wall bounces give 1 s of Haste. Your next basic hit within 1.5 s deals 15% more damage.',
    'Wall bounces give 1.5 s of Haste. Your next basic hit within 1.5 s deals 20% more damage.',
    'Wall bounces give 2 s of Haste, push rivals within 120 units and empower the next basic hit within 1.5 s by 25%.',
  ]),
  tool('wall-clock', 'Wall Clock', '🕰️', 'tempo', 'minute-hand', 'Stops time for the nearest rival.', [10, 9, 8], [
    'Every 10 s, freezes the nearest rival for 0.6 s; as time resumes, the clock strikes for 50% ATK.', 'Every 9 s, freezes the nearest rival for 0.8 s; as time resumes, the clock strikes for 65% ATK.', 'Every 8 s, freezes the nearest rival for 1 s; as time resumes, the clock strikes for 80% ATK.',
  ]),
  tool('megaphone', 'Megaphone', '📣', 'team', 'pep-talk', 'A shout knocks rivals back and fires up your side.', [12, 11, 10], [
    'Every 12 s, shouts: nearby rivals take 45% ATK, are knocked back and deal 20% less damage for 3 s. You and allies deal 20% more for 4 s.',
    'Every 11 s, shouts: nearby rivals take 45% ATK, are knocked back and deal 25% less damage for 3 s. You and allies deal 25% more for 4 s.',
    'Every 10 s, shouts: nearby rivals take 45% ATK, are knocked back and deal 30% less damage for 3 s. You and allies deal 30% more for 4 s.',
  ]),
] as const;

function perk(id: string, name: string, glyph: string, attribute: Attribute, simple: string,
  levels: readonly [Partial<Aug>, Partial<Aug>, Partial<Aug>], details: readonly [string, string, string], art = id): FamilyCard {
  return { ...entry('perk', id, name, glyph, simple, details[0]), attribute, art, levels, details, aug: levels[0] };
}

export const PERKS = [
  perk('overtime-pay', 'Overtime Pay', '💰', 'offense', 'Hits harder.', [{ atk: .06 }, { atk: .11 }, { atk: .15 }], ['+6% ATK.', '+11% ATK.', '+15% ATK.']),
  perk('sharp-eye', 'Sharp Eye', '👁️', 'offense', 'Every few hits strike a weak spot.', [{ critEvery: 5 }, { critEvery: 4 }, { critEvery: 3 }], ['Every 5th basic attack that connects is a guaranteed critical hit for 2.5× damage.', 'Every 4th basic attack that connects is a guaranteed critical hit for 2.5× damage.', 'Every 3rd basic attack that connects is a guaranteed critical hit for 2.5× damage.']),
  perk('steady-hands', 'Steady Hands', '🎯', 'offense', 'Lands more hits.', [{ acc: .06 }, { acc: .10 }, { acc: .14, crit: .03 }], ['+6 percentage points accuracy.', '+10 percentage points accuracy.', '+14 percentage points accuracy and +3 points crit.']),
  perk('coffee-break', 'Coffee Break', '☕', 'offense', 'Attacks faster.', [{ atkSpeed: .05 }, { atkSpeed: .09 }, { atkSpeed: .12 }], ['+5% attack speed.', '+9% attack speed.', '+12% attack speed.']),
  perk('long-reach', 'Extension Pole', '📏', 'offense', 'Attacks reach further.', [{ range: .05 }, { range: .09 }, { range: .12 }], ['+5% attack reach.', '+9% attack reach.', '+12% attack reach.']),
  perk('hard-hat', 'Hard Hat', '⛑️', 'defense', 'Regularly shrugs off most of a hit.', [{ clangEvery: 5 }, { clangEvery: 4 }, { clangEvery: 3 }], ['The first hit you take every 5 s deals 70% less damage.', 'The first hit you take every 4 s deals 70% less damage.', 'The first hit you take every 3 s deals 70% less damage.']),
  perk('welding-screen', 'Welding Screen', '🧯', 'defense', 'Reduces damage over time.', [{ dotTakenMul: .85 }, { dotTakenMul: .75 }, { dotTakenMul: .65 }], ['−15% damage over time taken.', '−25% damage over time taken.', '−35% damage over time taken.']),
  perk('safety-gear', 'Safety Gear', '🛡️', 'defense', 'Blocks more hits.', [{ block: .05 }, { block: .09 }, { block: .12, guardRegenMul: 1.20 }], ['+5 percentage points block.', '+9 percentage points block.', '+12 percentage points block and +20% guard regen.']),
  perk('light-feet', 'Light Feet', '🪶', 'defense', 'Sidesteps every few attacks.', [{ dodgeEvery: 5 }, { dodgeEvery: 4 }, { dodgeEvery: 3 }], ['Automatically dodges every 5th basic attack aimed at you.', 'Automatically dodges every 4th basic attack aimed at you.', 'Automatically dodges every 3rd basic attack aimed at you.']),
  perk('health-plan', 'Health Plan', '🩺', 'sustain', 'Raises your maximum health.', [{ hpMul: 1.07 }, { hpMul: 1.13 }, { hpMul: 1.18 }], ['+7% max HP.', '+13% max HP.', '+18% max HP.']),
  perk('canteen-token', 'Canteen Token', '🍽️', 'sustain', 'Recover health over time.', [{ regen: .0010 }, { regen: .0018 }, { regen: .0025 }], ['Regenerates 0.10% max HP per second.', 'Regenerates 0.18% max HP per second.', 'Regenerates 0.25% max HP per second.']),
  perk('benefit-renewal', 'Benefit Renewal', '🩹', 'sustain', 'Heal when you deal damage.', [{ lifesteal: .02 }, { lifesteal: .04 }, { lifesteal: .06 }], ['2% lifesteal.', '4% lifesteal.', '6% lifesteal.']),
  perk('running-shoes', 'Running Shoes', '👟', 'mobility', 'Dashes at the rival and hits harder after.', [{ dashEvery: 8 }, { dashEvery: 6 }, { dashEvery: 5 }], ['Every 8 s, dash at your rival with Haste. Your next basic hit deals 50% more damage.', 'Every 6 s, dash at your rival with Haste. Your next basic hit deals 50% more damage.', 'Every 5 s, dash at your rival with Haste. Your next basic hit deals 50% more damage.']),
  perk('heavy-lunch', 'Heavy Lunch', '🍱', 'mobility', 'Resists knockback.', [{ weightMul: 1.10 }, { weightMul: 1.18 }, { weightMul: 1.25 }], ['+10% weight.', '+18% weight.', '+25% weight.']),
  perk('minute-hand', 'Minute Hand', '🕰️', 'tempo', 'Your active skill can recharge instantly.', [{ doubleCast: .30, cdMul: .94 }, { doubleCast: .40, cdMul: .92 }, { doubleCast: .50, cdMul: .90 }], ['−6% active cooldown. After you use your active skill, 30% chance it is ready again 1 s later.', '−8% active cooldown. After you use your active skill, 40% chance it is ready again 1 s later.', '−10% active cooldown. After you use your active skill, 50% chance it is ready again 1 s later.'], 'fast-learner'),
  perk('punch-card', 'Punch Card', '🎫', 'tempo', 'Clock in for rage; specials start a power shift.', [{ clockIn: 12 }, { clockIn: 17 }, { clockIn: 22 }], ['Every 6 s, gain 12 rage. After your special, deal 25% more damage for 5 s.', 'Every 6 s, gain 17 rage. After your special, deal 25% more damage for 5 s.', 'Every 6 s, gain 22 rage. After your special, deal 25% more damage for 5 s.']),
  perk('rubber-mats', 'Rubber Mats', '🧰', 'control', 'Breaks free from crowd control and flinches.', [{ breakFree: 12 }, { breakFree: 10 }, { breakFree: 8 }], ['Every 12 s, shrug off the next flinch, stun, root, slow or other crowd control, gaining Haste for 1 s and healing 2% max HP.', 'Every 10 s, shrug off the next flinch, stun, root, slow or other crowd control, gaining Haste for 1 s and healing 2% max HP.', 'Every 8 s, shrug off the next flinch, stun, root, slow or other crowd control, gaining Haste for 1 s and healing 2% max HP.']),
  perk('grip-tape', 'Grip Tape', '🧤', 'control', 'Your crowd control lasts longer and hurts.', [{ ccPower: 1.10, ccStrike: .50 }, { ccPower: 1.18, ccStrike: .75 }, { ccPower: 1.25, ccStrike: 1 }], ['+10% crowd-control duration. Stunning, rooting or slowing a rival also hits them for 50% ATK.', '+18% crowd-control duration. Stunning, rooting or slowing a rival also hits them for 75% ATK.', '+25% crowd-control duration. Stunning, rooting or slowing a rival also hits them for 100% ATK.'], 'grip-break'),
] as const;

function evolve(id: string, name: string, base: FamilyCard, perk: string, period: number, simple: string, detailed: string): FamilyCard {
  return { ...entry('evolution', id, name, base.glyph, simple, detailed), rarity: 'epic', art: base.art,
    attribute: base.attribute, evolves: { tool: base.id, perk }, tool: { id, periods: [period] } };
}

export const EVOLUTIONS = [
  evolve('escort-squadron', 'Escort Squadron', TOOLS[0], 'steady-hands', 3, 'Two drones team up to mark rivals.', 'Two drones fire dodgeable bolts every 3 s for 40% ATK each. A rival hit by both within 1 s is Marked for 3 s and takes 10% more damage.'),
  evolve('power-grid', 'Power Grid', TOOLS[1], 'long-reach', 5, 'Lightning strikes twice.', 'Every 5 s, strikes a rival for 80% ATK and chains to a second rival for 50%. In a duel, strikes the same rival again 0.6 s later for 40% ATK.'),
  evolve('rivet-battery', 'Rivet Battery', TOOLS[2], 'sharp-eye', 10, 'A double-barrel turret whose critical hits make rivals bleed.', 'Every 10 s, deploys for 6 s and fires three dodgeable nails per volley. Critical hits apply Bleed for 3 s.'),
  evolve('security-detail', 'Security Detail', TOOLS[3], 'safety-gear', 6, 'Two badges intercept hits and grant Fortify.', 'Every 6 s, charges two badges that each absorb 55% of a basic or projectile hit. A full absorb grants Fortify for 2 s.'),
  evolve('backup-generator', 'Backup Generator', TOOLS[4], 'health-plan', 10, 'Your shield pushes back and damages rivals when it breaks.', 'Every 10 s, gain an 11% max-HP shield for 6 s. When it breaks, nearby rivals are pushed back and take 40% ATK.'),
  evolve('field-hospital', 'Field Hospital', TOOLS[5], 'canteen-token', 12, 'Drops a healing station that can rescue you once.', 'For 6 s, allies inside heal 2.5% max HP per second and cleanse once on entry. Once at 25% HP, the owner is pulled to it and heals 12% max HP.'),
  evolve('espresso-machine', 'Espresso Machine', TOOLS[6], 'running-shoes', 9, 'Speeds up attacks, heals and removes Slow.', 'Every 9 s, grants Haste and +18% attack speed for 3 s, heals 4% max HP and removes Slow.'),
  evolve('lockdown', 'Lockdown', TOOLS[7], 'grip-tape', 8, 'A taped-off cage that roots, hurts and slows.', 'Every 8 s, tapes off a wide area around a rival for 4 s. Crossing the tape Roots for 1.4 s and deals 80% ATK; the area slows by 40% for 3 s.'),
  evolve('slip-hazard', 'Slip Hazard', TOOLS[8], 'heavy-lunch', 8, 'Two signs knock rivals down and make walls dangerous.', 'Every 8 s, places two signs beside a rival. Stepping on one knocks them down for 1.2 s, deals 70% ATK and makes them Wet: 30% more knockback, and a wall impact Staggers and deals 30% ATK.'),
  evolve('pinball-route', 'Pinball Route', TOOLS[9], 'light-feet', 1, 'Wall bounces spark at rivals and make you harder to hit.', 'Wall bounces fire a spark at the nearest rival for 35% ATK, at most once per second. Gain Haste and +3 percentage points evasion for 2 s.'),
  evolve('overtime-clock', 'Overtime Clock', TOOLS[10], 'punch-card', 8, 'Stops time longer, builds rage and surges rage at overtime.', 'Every 8 s, freezes the nearest rival for 1.5 s, strikes for 100% ATK as time resumes and gains 10 rage. When overtime starts, gain 30 rage.'),
  evolve('rally-speaker', 'Rally Speaker', TOOLS[11], 'rubber-mats', 9, 'A stadium shout that blasts rivals back and rallies your side.', 'Every 9 s, shouts: nearby rivals take 60% ATK, are blasted back and deal 35% less damage for 4 s. You and allies deal 35% more for 4 s and each lose one crowd-control effect.'),
] as const;

const classUpdates: Record<string, Pick<Card, 'simple' | 'detailed' | 'aug'>> = {
  bulwark: { simple: 'Take less damage and recover guard faster.', detailed: '+20% DEF, +8 percentage points block and +50% guard regen.', aug: { def: .20, block: .08, guardRegenMul: 1.50 } },
  'eagle-eye': { simple: 'Longer reach, better aim, stronger devices.', detailed: '+15% reach, +8 percentage points accuracy and +15% device damage.', aug: { range: .15, acc: .08, deviceDmg: 1.15 } },
  'field-medic': { simple: 'Recover health over time and heal more with devices.', detailed: 'Regenerates 0.4% max HP per second. Active skills heal 4% max HP. Healing devices heal 20% more.', aug: { regen: .004, healOnCast: .04 } },
  // Dr. Hyde's skills deal no direct damage (an armor-breaking acid zone and a self-buff), so the legacy
  // "+50% skill damage" did nothing; the Gacha version speeds up the experiments instead
  'unstable-formula': { simple: 'Scientist only: experiments come back sooner.', detailed: 'Scientist card. Active cooldown −20%, +6% max HP.', aug: { cdMul: 0.8, hpMul: 1.06 } },
  'mind-games': { simple: 'Build rage faster and keep rivals controlled longer.', detailed: '+35% rage gain, −15% active cooldown and +10% outgoing crowd-control duration.', aug: { rageMul: 1.35, cdMul: .85, ccPower: 1.10 } },
};

function signature(job: string, id: string, name: string, glyph: string, simple: string, detailed: string, aug: Partial<Aug> = {}, art = 'active-icon'): FamilyCard {
  return { ...entry('signature', id, name, glyph, simple, detailed), rarity: 'epic', job, art: `${job}/${art}`, aug };
}

const newSignatures = [
  signature('train-conductor', 'all-aboard', 'All Aboard', '🚆', 'Your whistle slows longer and Night Express drains rage.', 'The Timetable whistle’s Slow lasts 0.5 s longer. Rivals hit by the Night Express locomotive lose 15 rage.'),
  signature('locksmith', 'master-key', 'Master Key', '🗝️', 'Pick the Lock can’t be dodged and you crit more often.', 'Pick the Lock’s strike can’t be dodged. +8 percentage points crit.', { crit: .08 }),
  signature('architect', 'load-path', 'Load Path', '📐', 'Cantilever’s beam is wider and its room collapse stuns longer.', 'Cantilever’s beam is 15% wider and its room collapse stuns 30% longer.'),
  signature('lighthouse-keeper', 'fog-signal', 'Fog Signal', '🔦', 'Beacon Sweep blinds longer and your basic attacks reach further.', 'Beacon Sweep’s Blind lasts 0.6 s longer. +10% reach.', { range: .10 }),
  signature('florist', 'perennial', 'Perennial', '🌱', 'Your greenhouse heals more and you recover health over time.', 'Greenhouse Bed healing increases by 25%. Regenerates 0.2% max HP per second.', { regen: .002 }),
  signature('customs-inspector', 'duty-free', 'Duty Free', '📦', 'Return to Sender hits harder and you gain defense.', 'Return to Sender deals 15% more damage. +10% DEF.', { def: .10 }, 'special-icon'),
  signature('photographer', 'golden-hour', 'Golden Hour', '📷', 'Your flash blinds longer and your skills deal more damage.', 'Fill Flash’s Blind lasts 0.5 s longer. +12% skill damage.', { skillDmg: .12 }),
  signature('glassblower', 'tempered-glass', 'Tempered Glass', '🏺', 'Set another bead and get shielded after every draft.', 'Glass Bead sets one extra bead past the rival. After every draft, gain a shield equal to 5% max HP for 10 s.'),
  signature('choreographer', 'encore-bow', 'Encore Bow', '🎶', 'Cross Step grants Haste and your special leaves you some rage.', 'After Cross Step, gain Haste for 2 s. Keep 20% rage after using the special.', { encore: .20 }),
  signature('clockmaker', 'mainspring', 'Mainspring', '⚙️', 'Your devices and active skill cycle faster.', '−12% device cooldowns and −10% active cooldown.', { deviceCd: .88, cdMul: .90 }),
  signature('perfumer', 'top-note', 'Top Note', '🌸', 'Your scent trail heals allies and your crowd control lasts longer.', 'Sillage also heals allies near Nour for 3% max HP. +10% outgoing crowd-control duration.', { ccPower: 1.10 }),
  signature('cartographer', 'legend-key', 'Legend Key', '🗺️', 'Fold the Map’s crease is wider and you move faster.', 'Fold the Map’s crease is 20% wider. +8% move speed.', { speed: .08 }),
  signature('sound-engineer', 'gain-staging', 'Gain Staging', '🎛️', 'Feedback Loop hits harder and Phase Cancel silences longer.', 'Feedback Loop deals 20% more damage. Phase Cancel’s Silence lasts 0.3 s longer.', {}, 'special-icon'),
  signature('jeweler', 'flawless', 'Flawless', '💎', 'Deal more crit damage and use Gemcut Dash sooner.', '+25 percentage points crit damage. Gemcut Dash cooldown −15%.', { critDmg: .25, cdMul: .85 }),
  signature('pastry-sculptor', 'fondant-layer', 'Fondant Layer', '🎂', 'Sugar Shell shields more and you have more health.', 'Sugar Shell grants a 25% larger shield. +8% max HP.', { hpMul: 1.08 }),
  signature('blacksmith', 'tempered-edge', 'Tempered Edge', '⚒️', 'Blade forms last longer and Masterwork Quench hits harder.', 'Blade forms last 2 s longer. Masterwork Quench deals 15% more damage.', {}, 'special-icon'),
  signature('stage-magician', 'second-act', 'Second Act', '🎩', 'Forms last longer and changing forms grants Haste.', 'Each form lasts 2 s longer. Each form change grants Haste for 1.5 s.'),
  signature('drone-operator', 'spare-rotor', 'Spare Rotor', '🛸', 'Field one more kit drone with stronger bolts.', 'Kit drone cap increases to 3 and their bolts deal 10% more damage. The Pursuit Drone tool counts separately.'),
  signature('puppeteer', 'reinforced-strings', 'Reinforced Strings', '🧵', 'Your puppets have more health and sweep a larger area.', 'Puppets gain 35% HP. The Final Act warning radius increases by 10%.', {}, 'special-icon'),
  signature('observatory-keeper', 'clear-skies', 'Clear Skies', '🌠', 'Falling Star counts an extra star and its core stays longer.', 'Falling Star counts one more stored star (wider and harder) and the star cap rises to 4. Its core lasts 2 s longer.'),
  signature('paleontologist', 'field-season', 'Field Season', '🦴', 'Unearth another fossil and deal more damage with Fossil Stampede.', 'Unearth creates one additional fossil. Fossil Stampede deals 15% more damage.', {}, 'special-icon'),
  signature('meteorologist', 'front-line', 'Front Line', '🌦️', 'Rain lasts longer and your crowd control lasts longer.', 'Rain zones last 2 s longer. +12% outgoing crowd-control duration.', { ccPower: 1.12 }),
  signature('royal-guard', 'standard-bearer', 'Standard Bearer', '🚩', 'Gain defense while mounted and stronger Royal Charge knockback.', '+15% DEF while mounted. Royal Charge knockback increases by 20%.', {}, 'special-icon'),
  signature('astronaut', 'tether-line', 'Tether Line', '🧑‍🚀', 'Gravity Flip returns sooner and landing makes you harder to push.', 'Gravity Flip cooldown −15%. +15% weight for 2 s after landing.', { cdMul: .85 }),
  signature('boxer', 'corner-man', 'Corner Man', '🥊', 'Counter for longer and heal once at low health.', 'Slip Counter’s window lasts 0.1 s longer. Once at 30% HP, heal 10% max HP.'),
  signature('animal-trainer', 'good-boy', 'Good Boy', '🐾', 'Your companion hits harder and you move faster.', 'Companion attacks deal 20% more damage. +6% move speed.', { speed: .06 }),
  signature('x-ray-technician', 'contrast-dye', 'Contrast Dye', '🩻', 'Full Exposure marks longer and your attacks aim better.', 'Full Exposure’s mark lasts 1.5 s longer. +8 percentage points accuracy.', { acc: .08 }, 'special-icon'),
  signature('priest', 'sanctuary', 'Sanctuary', '🕯️', 'Vigil heals and cleanses better, even in overtime.', 'Vigil heals 20% more and cleanses one debuff. Your side receives 50% of normal healing in overtime instead of 40%.', {}, 'special-icon'),
  signature('pharmacist', 'extended-release', 'Extended Release', '🧪', 'Your statuses last longer and Compound Reaction’s patches hit harder.', 'Outgoing statuses last 15% longer. Compound Reaction’s patches deal 15% more damage.', { ccPower: 1.15 }, 'special-icon'),
  signature('author', 'plot-twist', 'Plot Twist', '🖋️', 'Rough Draft returns sooner and Final Chapter hits harder.', 'Rough Draft cooldown −15%. Final Chapter deals 15% more damage.', { cdMul: .85 }, 'special-icon'),
  signature('deep-sea-diver', 'pressure-seal', 'Pressure Seal', '⚓', 'Gain defense and resist knockback.', '+6% DEF and +15% weight.', { def: .06, weightMul: 1.15 }),
  signature('beekeeper', 'queen-cell', 'Queen Cell', '🐝', 'Land more basic attacks and call your swarm sooner.', '+7 percentage points accuracy. Send the Swarm cooldown −12%.', { acc: .07, cdMul: .88 }),
  signature('butcher', 'honed-edge', 'Honed Edge', '🔪', 'Land critical hits more often and make them hit harder.', '+5 percentage points crit chance and +18 percentage points crit damage.', { crit: .05, critDmg: .18 }),
  signature('zookeeper', 'keepers-whistle', 'Keeper’s Whistle', '🐾', 'Gain health and call your helpers sooner.', '+8% max HP. Keeper’s Call cooldown −10%.', { hpMul: 1.08, cdMul: .90 }),
  signature('mentalist', 'cold-reading', 'Cold Reading', '◉', 'Land more basic attacks and dodge more often.', '+6 percentage points accuracy and evasion.', { acc: .06, eva: .06 }),
  signature('hunter', 'trail-sense', 'Trail Sense', '🏹', 'Your shots reach further and crit more often.', '+8% reach and +5 percentage points crit chance.', { range: .08, crit: .05 }),
  signature('sculptor', 'carrara-marble', 'Carrara Marble', '🗿', 'Gain defense and health.', '+8% DEF and +6% max HP.', { def: .08, hpMul: 1.06 }),
  signature('inventor', 'patent-pending', 'Patent Pending', '⚙️', 'Your gadgets come back sooner and hit harder.', 'Eureka Gadget cooldown −12%. +8% skill damage.', { cdMul: .88, skillDmg: .08 }),
  signature('robotics-engineer', 'firmware-update', 'Firmware Update', '🤖', 'Gain health and recover a little over time.', '+6% max HP. Regenerates 0.2% max HP per second.', { hpMul: 1.06, regen: .002 }),
  signature('gunsmith', 'hair-trigger', 'Hair Trigger', '🔫', 'Shoot faster and aim better.', '+8% attack speed and +5 percentage points accuracy.', { atkSpeed: .08, acc: .05 }),
  signature('epidemiologist', 'peer-review', 'Peer Review', '🧫', 'Your control lasts longer and Outbreak Map returns sooner.', '+10% outgoing crowd-control duration. Outbreak Map cooldown −10%.', { ccPower: 1.10, cdMul: .90 }),
  signature('tattoo-artist', 'fresh-ink', 'Fresh Ink', '🐉', 'Hit harder and steal a little health.', '+6% ATK and 3% lifesteal.', { atk: .06, lifesteal: .03 }),
  signature('botanist', 'pressed-flowers', 'Pressed Flowers', '🌿', 'Recover health over time and shrug off crowd control.', 'Regenerates 0.25% max HP per second. −10% incoming crowd-control duration.', { regen: .0025, ccMul: .9 }),
  signature('gambler', 'loaded-dice', 'Loaded Dice', '🎲', 'Crit more often and dodge more often.', '+6 percentage points crit chance and +4 percentage points evasion.', { crit: .06, eva: .04 }),
  signature('quantum-physicist', 'uncertainty-principle', 'Uncertainty Principle', '⚛️', 'Dodge more often and make your skills hit harder.', '+5 percentage points evasion and +8% skill damage.', { eva: .05, skillDmg: .08 }),
] as const;

const adaptSignature = (card: Card): FamilyCard => ({ ...card, ...classUpdates[card.id], family: 'signature', art: card.id });
export const SIGNATURES = [...CLASS_CARDS.map(adaptSignature), ...JOB_CARDS.map(adaptSignature), ...newSignatures];

function bonus(id: string, name: string, glyph: string, art: string, simple: string, detailed: string): FamilyCard {
  return { ...entry('bonus', id, name, glyph, simple, detailed), art };
}

export const BONUS = [
  bonus('donut-box', 'Donut Box', '🍩', 'canteen-token', 'Heal now.', 'Immediately heal 12% max HP.'),
  bonus('payday', 'Payday', '💰', 'hazard-pay', 'Gain rage now.', 'Immediately gain 30 rage.'),
  bonus('fresh-start', 'Fresh Start', '✨', 'second-wind', 'Clear debuffs and briefly ignore crowd control.', 'Cleanse all debuffs and gain crowd-control immunity for 2 s.'),
  bonus('spare-parts', 'Spare Parts', '🧰', 'upgrade-kit', 'Activate all your devices now.', 'All device timers reset to fire immediately.'),
  bonus('pep-rally', 'Pep Rally', '📣', 'follow-through', 'Empower yourself and your allies.', 'You and your allies deal 15% more damage for 5 s.'),
  bonus('safety-briefing', 'Safety Briefing', '🛡️', 'fx-shield', 'Get a shield now.', 'Gain a shield equal to 12% max HP for 8 s.'),
] as const;

export const FAMILY_CARDS = [...TOOLS, ...PERKS, ...EVOLUTIONS, ...SIGNATURES, ...BONUS];
export const FAMILY_BY_ID = new Map(FAMILY_CARDS.map(card => [card.id, card]));

export function paired(card: FamilyCard | string): FamilyCard | undefined {
  const id = typeof card === 'string' ? card : card.id;
  const pair = EVOLUTIONS.find(c => c.evolves?.tool === id || c.evolves?.perk === id || c.id === id)?.evolves;
  return pair && FAMILY_BY_ID.get(pair.perk === id ? pair.tool : pair.perk);
}
