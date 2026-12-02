import type { FighterDef, SkillText } from '../sim/types';
import type { statsFromRatings } from './attributes';

type Profile = Omit<FighterDef, keyof ReturnType<typeof statsFromRatings>>;
type Move = readonly [name: string, simple: string, detailed: string];
const move = ([name, simple, detailed]: Move): SkillText => ({ name, simple, detailed });

function fighter(id: string, displayName: string, name: string, title: string, role: FighterDef['role'],
  gender: NonNullable<FighterDef['gender']>, color: number, accent: number, skin: number,
  passive: Move, active: Move, special: Move, cooldown: number, quote: string): Profile {
  return {
    id, displayName, name, title, role, gender, color, accent, skin,
    mergedFrom: name.toLowerCase(), quirk: passive[1], parryShare: .25, chargeTime: .68,
    passive: move(passive), active: { ...move(active), cooldown }, special: { ...move(special), quote },
  };
}

export const SSR_FIGHTERS = [
  fighter('deep-sea-diver', 'Maris', 'Deep-Sea Diver', 'Salvage crew', 'Tank', 'woman', 0x164d59, 0x8bcbb4, 0xc58b69,
    ['Ballast', 'Braces against a heavy hit when the valve is ready.', 'Ballast absorbs part of the next heavy knockback. The valve vents when it is ready.'],
    ['Sounding Dive', 'Dives out of sight and surfaces beneath a marked spot.', 'Maris cannot be hit or collided with while submerged. The final rumble locks the rival’s position. Move out of the marked area before Maris surfaces.'],
    ['From the Abyss', 'A pressure breach lifts the targeted rival into a ballast slam.', 'After the pressure warning, Maris breaches beneath the targeted rival. The breach pauses combat for the rising column, lift and slam.'],
    10.5, 'Brace for the breach!'),
  fighter('beekeeper', 'Elspeth', 'Beekeeper', 'Apiary crew', 'Controller', 'woman', 0xf6e6c5, 0xd99630, 0xf0c8a9,
    ['Foragers', 'Smoker hits collect Honey for the hive.', 'Clean smoker puffs fill the carried comb up to its Honey cap.'],
    ['Send the Swarm', 'Spend Honey to send bees along a pollen trail.', 'The swarm follows a visible route to its hive. Rivals can attack the hive.'],
    ["Queen's Procession", 'Opens a hive and sends two swarms down marked lanes.', 'Combat pauses as the swarm unfurls. Once combat resumes, the queen’s swarm hits the targeted rival. Other rivals take damage if they cross either swarm’s path.'],
    9, 'Make way for the queen!'),
  fighter('butcher', 'Ewan', 'Butcher', 'Market stall', 'Marksman', 'man', 0x742b32, 0xbec4c6, 0xe8b898,
    ['Clean Catch', 'Catching a returning blade powers up the next cleaver throw.', 'Ewan throws his classic cleaver as a basic attack. Catching either blade from Return Cut primes his next throw.'],
    ['Return Cut', 'Throws a knife and a cleaver along different loops.', 'The knife follows a narrow loop and the cleaver a wider one. Each blade can hit a rival once on the way out and once on the way back.'],
    ['Back to the Block', 'Throws a cleaver at the targeted rival to start a crossing-blade combo.', 'After the warning, the cleaver strikes the targeted rival. Combat pauses for staggered blade crossings, catches and the final block strike.'],
    8, 'Back to the block!'),
  fighter('zookeeper', 'Calder', 'Zookeeper', 'Habitat team', 'Support', 'man', 0x526449, 0x53bbb0, 0xe9bd9f,
    ['Feeding Schedule', 'Shows which animal attacks next.', 'Keeper’s Call alternates between the rhino and the gorilla.'],
    ["Keeper's Call", 'Calls a rhino charge or a gorilla ground slam.', 'The rhino charges through a marked lane. The gorilla rushes to a marked spot and slams the ground, knocking back and briefly stunning rivals in the area.'],
    ['Grand Parade', 'Opens the gates for the rhino, macaw and gorilla.', 'Combat pauses for the entrance. When combat resumes, the rhino hits the targeted rival. The macaw dives through a second lane. A gorilla closes the parade with an area slam that knocks back and briefly stuns rivals.'],
    9.5, 'Open the gates!'),
  fighter('mentalist', 'Lenore', 'Mentalist', 'Main stage', 'Controller', 'woman', 0x382647, 0xaddec9, 0xf0ccbb,
    ['Suggestion', 'Psychic pulses leave a visible mark on the rival.', 'Clean basic hits apply a temporary tell. Brief Override can link to a rival while the tell is visible.'],
    ['Brief Override', 'A psychic link makes a marked rival take one step.', 'After a visible warning, the link hits if the marked rival is still in its path. Root and Super Armor prevent the forced step.'],
    ['Borrowed Will', 'Links to the targeted rival and makes them step and swing on command.', 'Combat pauses while the linked rival swings toward an ally in team play. In a duel, the swing goes into open space. Lenore finishes with a psychic hit. The link leaves the rival’s skills and rage available.'],
    8.5, 'Follow my lead.'),
];
