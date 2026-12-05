import type { FighterDef, Role, SkillText } from '../sim/types';

/**
 * M4 roster: the 24 jobs after the first six. Stats start from a per-role template and are
 * tuned with `npm run simstats`. Behaviour: src/sim/kits2.ts (keep the numbers in sync).
 */

type Base = Omit<FighterDef, 'id' | 'displayName' | 'name' | 'title' | 'role' | 'mergedFrom' | 'quirk' | 'color' | 'accent' | 'skin' | 'passive' | 'active' | 'special'>;

const ROLE: Record<Role, Base> = {
  Tank: { hp: 1850, atk: 116, def: 32, speed: 300, range: 145, radius: 35, windup: 0.3, recover: 0.3, attackCooldown: 0.5, accuracy: 0.82, evasion: 0.05, blockChance: 0.3, parryShare: 0.15, critChance: 0.07, chargeChance: 0.15, chargeTime: 0.85, chargeMult: 2.4, weight: 1.3 },
  Fighter: { hp: 1500, atk: 120, def: 24, speed: 340, range: 148, radius: 32, windup: 0.25, recover: 0.26, attackCooldown: 0.42, accuracy: 0.86, evasion: 0.08, blockChance: 0.22, parryShare: 0.25, critChance: 0.1, chargeChance: 0.14, chargeTime: 0.75, chargeMult: 2.3, weight: 1.05 },
  Assassin: { hp: 1280, atk: 114, def: 14, speed: 390, range: 140, radius: 29, windup: 0.18, recover: 0.2, attackCooldown: 0.32, accuracy: 0.9, evasion: 0.15, blockChance: 0.14, parryShare: 0.4, critChance: 0.15, chargeChance: 0.08, chargeTime: 0.6, chargeMult: 2.1, weight: 0.85 },
  Mage: { hp: 1350, atk: 122, def: 18, speed: 355, range: 150, radius: 30, windup: 0.22, recover: 0.24, attackCooldown: 0.4, accuracy: 0.88, evasion: 0.1, blockChance: 0.18, parryShare: 0.3, critChance: 0.1, chargeChance: 0.1, chargeTime: 0.7, chargeMult: 2.2, weight: 0.95 },
  Marksman: { hp: 1350, atk: 116, def: 16, speed: 330, range: 180, radius: 30, windup: 0.26, recover: 0.24, attackCooldown: 0.45, accuracy: 0.92, evasion: 0.1, blockChance: 0.16, parryShare: 0.3, critChance: 0.1, chargeChance: 0.1, chargeTime: 0.7, chargeMult: 2.2, weight: 0.95 },
  Support: { hp: 1500, atk: 100, def: 24, speed: 340, range: 145, radius: 31, windup: 0.24, recover: 0.24, attackCooldown: 0.42, accuracy: 0.88, evasion: 0.1, blockChance: 0.25, parryShare: 0.3, critChance: 0.08, chargeChance: 0.1, chargeTime: 0.75, chargeMult: 2.2, weight: 1 },
  Controller: { hp: 1400, atk: 108, def: 20, speed: 345, range: 150, radius: 30, windup: 0.24, recover: 0.24, attackCooldown: 0.42, accuracy: 0.88, evasion: 0.1, blockChance: 0.2, parryShare: 0.3, critChance: 0.08, chargeChance: 0.1, chargeTime: 0.7, chargeMult: 2.2, weight: 0.95 },
};

interface Spec {
  id: string; displayName: string; name: string; title: string; role: Role; mergedFrom: string; quirk: string;
  color: number; accent: number; skin: number;
  stats?: Partial<Base>;
  passive: SkillText; active: SkillText & { cooldown: number }; special: FighterDef['special'];
}

const make = ({ stats, ...s }: Spec): FighterDef => ({ ...ROLE[s.role], ...(stats ?? {}), ...s });

export const ROSTER2: FighterDef[] = [
  make({
    id: 'farmer', displayName: 'Rowan', name: 'Farmer', title: 'Sunny Acres', role: 'Fighter', mergedFrom: 'farmer, gardener, rancher',
    quirk: 'Plants crops in the arena and snacks on the harvest.', color: 0x3d6fa5, accent: 0xe3c16f, skin: 0xe9b98c,
    passive: { name: 'Harvest Season', simple: 'Plants seeds while fighting. Rolling over grown crops heals.', detailed: 'Every 5.6 s plants a seed where it stands (max 4). Seeds ripen after 6 s; touching a ripe crop heals 6% max HP. Enemies trample unripe seeds.' },
    active: { name: 'Scythe Sweep', cooldown: 11.5, simple: 'Spin three times, slowing nearby enemies and flinging harvested crops at them.', detailed: 'Brace for 0.22 s, then sweep three times during a 1.25 s cast. Each sweep deals 45% skill power and slows by 30% for 1.25 s. Harvests ripe crops within 220 px for a 6% heal each, and each harvested crop is flung at a rival within 450 px for 30% skill power. Interrupting the cast stops remaining sweeps.' },
    special: { name: 'Bountiful Harvest', quote: 'Harvest time!', simple: 'Giant pumpkins drop on marked ground, then roll on.', detailed: 'Ripens all crops and heals 9% max HP. Five pumpkins mark the ground and hit within 72 units for 99% skill power each, then roll on: a rival within 140 units of a landing spot is bowled over for 30% more.' },
  }),
  make({
    id: 'builder', displayName: 'Mack', name: 'Builder', title: 'Site 12, crew lead', role: 'Tank', mergedFrom: 'construction worker, mason, carpenter',
    quirk: 'Builds walls in the arena: enemies who crash into them see stars.', color: 0xff7a1a, accent: 0xf5f5f0, skin: 0xd9a377, stats: { hp: 1900 },
    passive: { name: 'Hard Hat', simple: 'The first skill hit every few seconds clangs off the hard hat and stores a brick.', detailed: 'The first skill hit every 8 s deals 60% less. It stores a brick: the next Brick Wall stands 1 s longer and stuns for 1.2 s instead of 0.9 s.' },
    active: { name: 'Brick Wall', cooldown: 15.5, simple: 'Builds a wall. Enemies bouncing into it hard get stunned.', detailed: 'Used when the foe is within 360 px. Builds a wall half-way between them for 6 s (7 s with a stored brick; max 2). Fighters bounce off it; an enemy hitting it faster than 300 px/s is Stunned 0.9 s (1.2 s with a stored brick).' },
    special: { name: 'Demolition Day', quote: 'Demolition day!', simple: 'Drops a wrecking ball on marked ground.', detailed: 'After 0.48 s, deals 310% skill power within 108 units and breaks 35% armor for 4 s. Destroys your walls in the impact zone.' },
  }),
  make({
    id: 'miner', displayName: 'Bram', name: 'Miner', title: 'Deep shaft 3', role: 'Fighter', mergedFrom: 'miner, quarry worker',
    quirk: 'Digs underground and pops up right under the enemy.', color: 0x7a5a3a, accent: 0xffd23f, skin: 0xc98f62, stats: { hp: 1550, def: 26 },
    passive: { name: 'Lucky Strike', simple: 'Hits sometimes dig up gems that make the Miner stronger.', detailed: 'Each connecting swing has a 20% chance to drop a gem nearby. Rolling over it: +5% ATK for 15 s, stacking up to 5.' },
    active: { name: 'Tunnel', cooldown: 13.75, simple: 'Burrows underground and bursts out under the enemy.', detailed: 'Burrows for 1 s and marks the ground during the final 0.28 s. Emerges at the mark, dealing 175% skill power within 110 units and stunning for 0.6 s. Move clear of the marked area before the Miner emerges.' },
    special: { name: 'Cave-In', quote: 'Cave-in!', simple: 'The ceiling cracks and collapses on the enemy, and a gem tumbles out.', detailed: 'Six falling rocks hit their marked areas for 65% skill power each. The final boulder deals 95% and stuns for 1.15 s in a wider area, and drops a gem nearby for Bram.' },
  }),
  make({
    id: 'welder', displayName: 'Hugo', name: 'Welder', title: 'Foundry floor', role: 'Fighter', mergedFrom: 'welder, factory worker, blacksmith',
    quirk: 'Heats up with every hit until everything it touches burns.', color: 0x2c3e5a, accent: 0xff9a3c, skin: 0xf0c4a0,
    passive: { name: 'Heat Up', simple: 'Gets hotter with every hit. When maxed, every hit burns.', detailed: '+10 Heat per connecting swing (max 100). At 100: Overheat for 4 s, where every hit applies Burn 3 s and swings are 15% faster; then 20% slower for 2 s while cooling.' },
    active: { name: 'Spark Shower', cooldown: 7.5, simple: 'A cone of hot sparks that burns, and melts armour when the torch is at full heat.', detailed: 'Used when the foe is within 120% of reach. 3 bursts × 45% ATK, each applying Burn 2.5 s; +25 Heat. While Overheated, each burst also applies Armor Break 20% for 3 s.' },
    special: { name: 'Forge Weld', quote: 'Hot work!', simple: 'Welds the enemy in place, then wears the scraps as armour.', detailed: 'Welds a seam around the target, rooting it for 1 s, before a blast deals 255% skill power within 75 units. Gains a 14% max HP shield of welded scrap for 4 s.' },
  }),
  make({
    id: 'plumber', displayName: 'Nico', name: 'Plumber', title: 'Emergency call-outs', role: 'Tank', mergedFrom: 'plumber, pipefitter',
    quirk: 'Leaves pipes around the arena and warps between them.', color: 0x2a9d8f, accent: 0x264653, skin: 0xe2b48c,
    passive: { name: 'Pipe Network', simple: 'Leaves pipes behind and pops out of another one.', detailed: 'Every 8.4 s places a pipe (max 3). Rolling into a pipe warps the Plumber to another one (1.5 s cooldown).' },
    active: { name: 'Plunger Yank', cooldown: 6.5, simple: 'Sticks a plunger on the enemy so it can’t use skills, and pulls it in.', detailed: 'Used when the foe is within 300 px. 75% ATK, Silence 1 s, and yanks the foe toward the Plumber.' },
    special: { name: 'Flood', quote: 'Pipes burst!', simple: 'Every pipe bursts in turn, then a wave washes the enemy away.', detailed: 'Each placed pipe bursts in turn, hitting rivals within 90 units of it for 35% skill power and Wet 3 s. Then a forward wave reaches 260 units and deals 260% skill power, dispels buffs, pushes back and applies Wet for 4 s.' },
  }),
  make({
    id: 'mechanic', displayName: 'Joe', name: 'Mechanic', title: 'Bay 2, Joe’s Garage', role: 'Support', mergedFrom: 'auto mechanic, technician',
    quirk: 'Builds a turret, and patches itself up with scrap.', color: 0x5b7083, accent: 0xd62828, skin: 0xd9a377,
    passive: { name: 'Spare Parts', simple: 'Blocks, dodges and hits taken leave scrap that upgrades the turret or repairs.', detailed: '+1 Scrap per block, parry or dodge, and a 25% chance per hit taken. While a turret stands below level 3, Scrap upgrades it a level instead. At 4 Scrap repairs 6% max HP (the lower-HP ally in Tag Team).' },
    active: { name: 'Deploy Turret', cooldown: 18, simple: 'Builds a small turret that shoots and slows.', detailed: 'Places one turret for 9 s. It shoots a foe within 380 units every 0.65 s for 27% skill power (+25% per level above 1) and stacks Slow up to 30%.' },
    special: { name: 'Mech Suit', quote: 'Fixed it!', simple: 'Powers up a mech suit that hits harder and resists control.', detailed: 'For 6 s, gains Fortify, Super Armor and 45% more attack power.' },
  }),
  make({
    id: 'engineer', displayName: 'Ravi', name: 'Engineer', title: 'Structural, level 4', role: 'Mage', mergedFrom: 'civil/mechanical engineer, architect',
    quirk: 'Measures the enemy first, then hits it where it hurts.', color: 0x3a86ff, accent: 0xc9a66b, skin: 0xf3c9a0,
    passive: { name: 'Measured Twice', simple: 'After a few hits the enemy is marked and takes extra damage.', detailed: 'Every 3rd connecting swing Marks the foe for 4 s: the Engineer deals 25% more damage to a Marked foe.' },
    active: { name: 'Load Test', cooldown: 14.25, simple: 'Drops a steel beam where the enemy is standing; if it misses, the beam stays as a girder.', detailed: 'Used when the foe is within 420 px. Marks the floor where the foe is; 0.8 s later a beam lands there in a 64 px radius: 235% ATK, Stun 1 s and Mark 4 s if the foe hasn’t bounced away. A beam that lands on nothing stays as a solid girder for 4 s.' },
    special: { name: 'Grand Design', quote: 'By the numbers.', simple: 'Slows the rival, then three marked demolition charges blow in sequence.', detailed: 'Slows the target by 35% for 0.85 s. Two side charges blow at 0.85 s and 1 s (80 units, 90% skill power each), then the main charge at 1.15 s within 110 units for 190%, all piercing 50% armor.' },
  }),
  make({
    id: 'pilot', displayName: 'Skye', name: 'Pilot', title: 'Flight 7, captain', role: 'Marksman', mergedFrom: 'pilot, flight crew',
    quirk: 'Left alone, it takes off where swings can’t reach.', color: 0x7b4a2a, accent: 0xf2f2f2, skin: 0xe8b48a,
    passive: { name: 'Altitude', simple: 'If nobody hits it for a while, it flies out of reach of the next swing.', detailed: 'After 4.9 s without taking damage becomes Airborne: the next swing aimed at it misses automatically, which brings it back down.' },
    active: { name: 'Flare Barrage', cooldown: 13.5, simple: 'Shoots bright flares that blind the enemy.', detailed: 'Used when the foe is within 460 px. 3 flares × 78% ATK, each applying Blind 1.5 s (accuracy halved).' },
    special: { name: 'Airstrike', quote: 'Bombs away!', simple: 'A plane flies over and bombs the enemy.', detailed: 'Three marked bombs land along the flight path. Outer bombs deal 110% skill power, the center bomb deals 160%, and all burn for 3 s.' },
  }),
  make({
    id: 'merchant', displayName: 'Omar', name: 'Merchant', title: 'Market stall 14', role: 'Support', mergedFrom: 'shopkeeper, cashier, salesperson',
    quirk: 'Earns gold all fight long and shops automatically.', color: 0x2d6a4f, accent: 0xf4d35e, skin: 0xf0c4a0,
    passive: { name: 'Profit Margin', simple: 'Earns coins from every hit and buys random items.', detailed: '+1 Gold per hit dealt or taken. Every 10 Gold buys a random item: Potion (heal 8%), Bomb (120% ATK) or Whetstone (+15% ATK for 6 s).' },
    active: { name: 'Coin Toss', cooldown: 9.25, simple: 'Flips a coin: heads is a big hit, tails steals a buff.', detailed: 'Used when the foe is within 150% of reach. Heads: 215% ATK. Tails: 110% ATK and steals one buff.' },
    special: { name: 'Clearance Sale', quote: 'Everything must go!', simple: 'Coins rain down on the enemy, then it buys a big heal.', detailed: 'Spends Gold. Counts between 8 and 20 Gold for the payout: the coins land in 3–8 hits dealing 16% skill power per Gold in total; then heals 0.4% max HP per Gold plus a 7% base heal.' },
  }),
  make({
    id: 'waiter', displayName: 'Mateo', name: 'Waiter', title: 'Table service', role: 'Assassin', mergedFrom: 'waiter, barista, bartender',
    quirk: 'Perfectly balanced: dodges, then strikes back with a crit.', color: 0x222831, accent: 0xc1121f, skin: 0xf6d3b3,
    passive: { name: 'Service with a Smile', simple: 'Hard to hit. After dodging or parrying, the next hit is a critical hit.', detailed: '+10% evasion. After a dodge or parry the next connecting swing is a guaranteed crit.' },
    active: { name: 'Tray Ricochet', cooldown: 6, simple: 'Throws a tray that bounces around the arena, faster after every wall.', detailed: 'Used when the foe is within 480 px. The tray bounces off walls up to 3 times, 15% faster after each bounce, and can hit up to 3 times: 75% ATK and Slow 15% for 1.5 s per hit.' },
    special: { name: 'Order Up!', quote: 'Order up, table two!', simple: 'Stacks a tower of plates over the enemy, then topples it.', detailed: 'The tower is marked over the rival for 0.4 s. Then five plates deal 51% skill power each within 295 units, and hot coffee deals 125% and Burn for 3 s.' },
  }),
  make({
    id: 'cleaner', displayName: 'Tess', name: 'Cleaner', title: 'Facilities, night crew', role: 'Support', mergedFrom: 'janitor, housekeeper',
    quirk: 'Wipes off bad effects and makes the floor slippery.', color: 0x4361ee, accent: 0xffd60a, skin: 0xc98f62,
    passive: { name: 'Spotless', simple: 'Regularly mops off a bad effect, leaving a wet patch.', detailed: 'Every 4.2 s removes one debuff from itself and leaves a 55 px wet patch for 2 s that soaks rivals who step in.' },
    active: { name: 'Wet Floor', cooldown: 11, simple: 'Mops the floor so enemies slip and slide.', detailed: 'Used when the foe is within 300 px. A 115 px wet zone for 5.5 s: enemies inside are Slowed 30%, with a 30% chance every 0.5 s to slip (Stun 0.5 s).' },
    special: { name: 'Deep Clean', quote: 'Spotless!', simple: 'A blast of bleach wipes the enemy’s buffs, poisons it and leaves the floor slippery.', detailed: 'Cleanses self. A rival hit within 260 units loses buffs and takes 160% skill power plus 3 Poison stacks for 4 s, and an 80 px bleach slick (slow and slip) stays for 3 s.' },
  }),
  make({
    id: 'tailor', displayName: 'Milo', name: 'Tailor', title: 'Bespoke & alterations', role: 'Assassin', mergedFrom: 'tailor, garment worker, seamstress',
    quirk: 'Stitches the enemy to the floor.', color: 0x6a4c93, accent: 0xffca3a, skin: 0xf3c9a0,
    passive: { name: 'Measure Up', simple: 'Hits wrap the enemy in thread until it’s tied up.', detailed: 'Each connecting swing or needle adds 1 Thread to the foe. At 5 Thread: Root 1 s.' },
    active: { name: 'Needle Volley', cooldown: 8.75, simple: 'Throws needles that make the enemy bleed.', detailed: 'Used when the foe is within 420 px. 5 needles × 36% ATK, each applying Bleed 3.25 s (1.2% max HP/s per stack, max 3) and 1 Thread.' },
    special: { name: 'Sew Shut', quote: 'Sewn shut!', simple: 'Four stitches pin the enemy to the floor, then: snip!', detailed: 'Roots for 1.25 s while four stitches deal 15% skill power each. After 0.6 s, the shears deal 180% skill power and silence for 1.4 s if the rival is within 235 units.' },
  }),
  make({
    id: 'barber', displayName: 'Dax', name: 'Barber', title: 'Fresh Cuts, chair 1', role: 'Assassin', mergedFrom: 'barber, hairdresser, stylist',
    quirk: 'A combo artist: quick snips stack into critical cuts.', color: 0xe63946, accent: 0xf1faee, skin: 0xe2b48c,
    passive: { name: 'Fresh Cut', simple: 'Fast hits in a row turn into critical cuts that bleed.', detailed: 'Each connecting swing within 2 s of the last adds +5% crit (max +30%). Critical swings apply Bleed 3 s.' },
    active: { name: 'Blow Dry', cooldown: 10.5, simple: 'Blasts the enemy back and blows away its shield.', detailed: 'Used when the foe is within 130% of reach. Removes the foe’s Shield, then 110% ATK with big knockback.' },
    special: { name: 'Signature Style', quote: 'Fresh cut!', simple: 'A clipper flurry that ends in an embarrassing haircut.', detailed: 'Within 195 units, four cuts deal 60% skill power each. The finish deals 120%, Blinds for 2 s (hair in the eyes) and Weakens by 25% for 5 s.' },
  }),
  make({
    id: 'doctor', displayName: 'Ken', name: 'Doctor', title: 'Emergency dept.', role: 'Support', mergedFrom: 'physician, surgeon, dentist',
    quirk: 'Diagnoses the weak spot, and heals better than anyone.', color: 0x4ea8de, accent: 0xf8f9fa, skin: 0xf6d3b3,
    passive: { name: 'Diagnosis', simple: 'Every third hit finds the weak spot for a guaranteed critical hit.', detailed: 'Every 3rd connecting swing diagnoses the foe: the next swing is a guaranteed critical hit, and diagnosed foes take 10% more swing damage. Receives 15% more healing.' },
    active: { name: 'Anesthesia', cooldown: 9.75, simple: 'An injection that puts the enemy to sleep.', detailed: 'Used when the foe is within 120% of reach. 75% ATK and Sleep 1 s (1.4 s on a diagnosed foe); the hit that wakes it deals 50% extra.' },
    special: { name: 'Precision Surgery', quote: 'Emergency surgery!', simple: 'Scrubs in, marks three incision points, then three scalpel cuts that heal the Doctor.', detailed: 'Ken is invulnerable for 0.75 s while he marks the rival. Then three cuts 0.25 s apart within 280 units deal 115% skill power each and Bleed for 3 s. Each cut that lands heals Ken 5% max HP.' },
  }),
  make({
    id: 'scientist', displayName: 'Felix', name: 'Scientist', title: 'Lab B, do not enter', role: 'Mage', mergedFrom: 'researcher, chemist, pharmacist',
    quirk: 'Random experiments, and repeated results get stronger.', color: 0x7209b7, accent: 0x80ffdb, skin: 0xf0c4a0,
    passive: { name: 'Hypothesis', simple: 'Hits apply a potion effect, and the flask on the belt shows which one is next.', detailed: 'Each connecting swing applies the next potion: Poison, Slow 20% or Weaken 15% for 3 s, rolled ahead and shown on the belt. The same effect twice in a row is Confirmed: 6 s.' },
    active: { name: 'Volatile Mixture', cooldown: 12.25, simple: 'Throws an acid puddle that poisons and melts armour.', detailed: 'The flask lands after 0.3 s, leaving an acid puddle with a 108-unit radius for 4.5 s. Enemies inside suffer Armor Break and gain a Poison stack every 0.5 s.' },
    special: { name: 'Eureka!', quote: 'Eureka!', simple: 'Summons a lab monster that fights alongside Felix for 7 seconds.', detailed: 'The monster inherits 25% of Felix’s max HP and 100% of his Attack at summon. It pursues nearby enemies and can be knocked out early. Felix can have only one monster at a time.' },
  }),
  make({
    id: 'teacher', displayName: 'Elias', name: 'Teacher', title: 'Room 204', role: 'Controller', mergedFrom: 'teacher, professor, tutor',
    quirk: 'Learns the enemy’s moves while being hit by them.', color: 0x8d6e63, accent: 0x2a9d8f, skin: 0xf3c9a0,
    passive: { name: 'Lesson Plan', simple: 'Gets used to the enemy’s skills and takes less damage from them.', detailed: 'Each skill hit from an opponent teaches the Teacher: that opponent’s skills deal 10% less per lesson (max 30%).' },
    active: { name: 'Pop Quiz', cooldown: 8.5, simple: 'A pop quiz: the enemy is confused unless it answers by hitting back fast.', detailed: 'Used when the foe is within 420 px. 105% ATK and a quiz card. Unless Elias takes damage within 1 s, the rival is Confused for 1.65 s (accuracy ×0.7, bounces off in random directions).' },
    special: { name: 'Detention', quote: 'Detention!', simple: 'A desk and chalkboard drop around the rival, locking it in place.', detailed: 'After a 0.3 s warning, roots and silences for 3 s and sets the rival’s normal cooldown to at least 4.5 s.' },
  }),
  make({
    id: 'programmer', displayName: 'Theo', name: 'Programmer', title: 'Backend, on call', role: 'Mage', mergedFrom: 'software developer, IT',
    quirk: 'Can undo a big hit.', color: 0x3a0ca3, accent: 0x4cc9f0, skin: 0xe8b48a,
    passive: { name: 'Ctrl+Z', simple: 'Sometimes undoes a big hit.', detailed: 'Once every 21 s, a single hit bigger than 10% max HP rewinds HP to what it was 2 s ago.' },
    active: { name: 'Inject Bug', cooldown: 12.5, simple: 'Sends a bug crawling to the enemy that makes it glitch.', detailed: 'Used when the foe is within 420 px. The bug arrives after 0.3 s: 125% ATK; the foe’s skill cooldown gets +2 s and it Glitches for 3.4 s (swings 30% slower).' },
    special: { name: 'Blue Screen', quote: 'Blue screen!', simple: 'Crashes the enemy, then reboots with a speed boost.', detailed: 'Dispels the rival and stuns for 1.35 s. 0.5 s later Theo reboots with Haste for 3.5 s.' },
  }),
  make({
    id: 'accountant', displayName: 'Elise', name: 'Accountant', title: 'Audit & tax', role: 'Marksman', mergedFrom: 'accountant, banker, clerk',
    quirk: 'Keeps a tally and makes the enemy pay it back with interest.', color: 0x6c757d, accent: 0x43aa8b, skin: 0xf6d3b3,
    passive: { name: 'Compound Interest', simple: 'Pays back part of the damage it takes, with interest.', detailed: '15% of damage taken is stored as Debt. Every 4.2 s the Debt is paid out to the foe ×1.5, ignoring DEF.' },
    active: { name: 'Audit', cooldown: 11.75, simple: 'Taxes away the enemy’s buffs, and each one hurts.', detailed: 'Used when the foe is within 420 px. Removes every buff from the foe: 108% ATK + 60% ATK per buff removed.' },
    special: { name: 'Foreclosure', quote: 'Pay up!', simple: 'Stamps the debt as foreclosed, then a giant calculator collects it.', detailed: 'A 0.4 s warning, then deals 22% of the rival’s missing HP plus twice the stored Debt as true damage, capped at 32% of the rival’s max HP.' },
  }),
  make({
    id: 'lawyer', displayName: 'Vera', name: 'Lawyer', title: 'Partner, 30th floor', role: 'Controller', mergedFrom: 'lawyer, judge',
    quirk: 'Objects to the enemy’s skills.', color: 0x1d3557, accent: 0xe9c46a, skin: 0xd9a377,
    passive: { name: 'Objection!', simple: 'When ready, softens the next enemy skill hit and silences its caster.', detailed: 'When ready (9.8 s cooldown), takes 45% less damage from the next incoming hero skill hit and silences its caster for 1 s.' },
    active: { name: 'Cross-Examine', cooldown: 12.75, simple: 'Puts the enemy on trial: using a skill soon after gets it punished.', detailed: 'Used when the foe is within 130% of reach. 170% ATK. If the foe uses its active skill within 4.5 s: Contempt, 225% ATK.' },
    special: { name: 'Verdict: Guilty', quote: 'Guilty!', simple: 'A giant gavel: the more bad effects the enemy has, the harder it hits.', detailed: 'After a 0.3 s warning, deals 200% skill power plus 40% per debuff counted, up to four. Stuns for 1.1 s.' },
  }),
  make({
    id: 'police', displayName: 'Lena', name: 'Police', title: 'Precinct 5', role: 'Tank', mergedFrom: 'police officer, security guard',
    quirk: 'The blocking specialist.', color: 0x14213d, accent: 0xfca311, skin: 0xc98f62,
    passive: { name: 'Riot Shield', simple: 'Better at blocking, and a block turns the next swing into a shield bash.', detailed: '+10% block chance, and twice as many of its blocks are parries. After a block or parry, the next connecting swing is a shield bash that staggers for 0.3 s.' },
    active: { name: 'Handcuffs', cooldown: 16.5, simple: 'Cuffs the enemy so it can’t move or attack, then hits it harder.', detailed: 'Used when the foe is within 320 px. 90% ATK, Root 1.5 s and Disarm 2 s (no swings). For 5 s, Lena’s next connecting swing on the cuffed rival deals 30% more.' },
    special: { name: 'Backup Arrives', quote: 'Backup’s here!', simple: 'Calls backup: two officers tackle the enemy from both sides.', detailed: 'Gains a 20% max HP shield for 6 s. After a siren, two officers tackle from opposite sides within 235 units: 125% skill power, then 145% with knockback and a 1.25 s stun.' },
  }),
  make({
    id: 'soldier', displayName: 'Soren', name: 'Soldier', title: 'Unit 3, squad B', role: 'Fighter', mergedFrom: 'soldier, marine',
    quirk: 'Fires a rifle and gets tougher when hurt.', color: 0x606c38, accent: 0x283618, skin: 0xd9a377, stats: { range: 185, accuracy: 0.9 },
    passive: { name: 'Battle Hardened', simple: 'His rifle gives him longer reach. He reloads after six shots and gets tougher when hurt.', detailed: 'Longest reach among Fighters. After every 6 shots, including misses, reloads for 1.2 s (no swings). Below 50% HP: DEF +20%.' },
    active: { name: 'Frag Grenade', cooldown: 14.5, simple: 'A grenade that blasts the enemy back and makes it bleed.', detailed: 'Used when the foe is within 420 px. Thrown at the foe, explodes after 0.6 s in a 98 px radius: 225% ATK, big knockback, Bleed 3.5 s.' },
    special: { name: 'Last Stand', quote: 'Hold the line!', simple: 'Drops sandbags and fires a sustained rifle volley.', detailed: 'Reloads, gains Super Armor for 4 s and takes 30% less damage behind sandbags for 3.3 s. Seven shots deal 48% skill power each within 310 units, with a 120% knockback finisher.' },
  }),
  make({
    id: 'artist', displayName: 'Yara', name: 'Artist', title: 'Studio loft', role: 'Mage', mergedFrom: 'painter, illustrator, designer',
    quirk: 'Paints in three colours, and mixing them makes a masterpiece.', color: 0xffe8a3, accent: 0xe63946, skin: 0xf3c9a0,
    passive: { name: 'Palette', simple: 'Hits cycle through colours. All three on the enemy makes a big splash.', detailed: 'Connecting swings cycle Red (Burn 2 s) → Blue (Slow 20%) → Yellow (stagger 0.2 s). All three on the foe within 5 s: Masterpiece, 150% ATK.' },
    active: { name: 'Brushstroke', cooldown: 8, simple: 'Paints a pool of the current colour on the floor.', detailed: 'Used when the foe is within 300 px. A 100 px paint zone for 3.5 s: every 0.5 s, enemies inside take 27% ATK and the colour’s effect.' },
    special: { name: 'Living Canvas', quote: 'Masterpiece!', simple: 'Paints a copy of itself stroke by stroke, and the copy repeats every hit.', detailed: 'The copy is painted for 0.5 s, then for 6 s connecting swings echo on the same rival after 0.2 s for 65% skill power, while they stay within 295 units.' },
  }),
  make({
    id: 'musician', displayName: 'Zuri', name: 'Musician', title: 'Tonight: sold out', role: 'Support', mergedFrom: 'musician, singer, performer',
    quirk: 'Fights to a beat: on-beat hits hit harder.', color: 0x2b2d42, accent: 0xef233c, skin: 0xe2b48c,
    passive: { name: 'On Beat', simple: 'Hits on the beat do extra damage, and the chorus heals.', detailed: 'The arena pulses at 120 BPM. Swings that land within 0.12 s of a beat deal +30%. Every 6 beats the Chorus heals 4% max HP (allies too).' },
    active: { name: 'Power Chord', cooldown: 10.25, simple: 'A sound wave that pushes the enemy away and silences it.', detailed: 'Used when the foe is within 260 px. Shockwave: 155% ATK, big knockback, Silence 1.1 s.' },
    special: { name: 'Encore', quote: 'Encore!', simple: 'A concert! The enemy dances closer, then a final chord blasts it back.', detailed: 'Charms the target for 2 s, then a final chord within 260 units deals 60% skill power and knocks back. For 6 s, nearby rivals take 19% skill power per beat, with a wider 58% shockwave on every fourth beat.' },
  }),
  make({
    id: 'athlete', displayName: 'Jade', name: 'Athlete', title: 'Varsity, #7', role: 'Fighter', mergedFrom: 'athlete, coach',
    quirk: 'Warms up: gets faster the longer it keeps hitting.', color: 0xffb703, accent: 0x219ebc, skin: 0xc98f62, stats: { speed: 360 },
    passive: { name: 'Warm Up', simple: 'Swings faster with every hit in a row.', detailed: '+5% swing speed per connecting swing (max +30%). Resets after 3 s without connecting.' },
    active: { name: 'Power Shot', cooldown: 5, simple: 'Smacks a ball that ricochets around the arena; a hot streak adds bounces.', detailed: 'Used when the foe is within 480 px. The ball bounces off walls twice and can hit twice: 85% ATK with knockback each. Every 3 hits of Warm Up streak add a bounce and a hit (up to 2).' },
    special: { name: 'Hat Trick', quote: 'Hat trick!', simple: 'Three unstoppable shots in a row.', detailed: 'Fires three shots within 265 units, 0.45 s apart. The first two deal 95% skill power each. The third deals 200% and stuns for 0.6 s.' },
  }),
];
