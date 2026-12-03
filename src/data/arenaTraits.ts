import type { ArenaId } from './arenas';
import type { Role } from '../sim/types';

export interface ArenaTrait {
  name: string;
  description: string;
  favored: Role;
  hindered: Role;
}

export const ARENA_ROLE_BONUS = .08;

export const ARENA_TRAITS: Partial<Record<ArenaId, ArenaTrait>> = {
  kilnworks: { name: 'Steam Vents', description: 'Marked vents erupt with hot steam, damaging fighters and knocking them back.', favored: 'Tank', hindered: 'Assassin' },
  'tidal-docks': { name: 'Sticky Tides', description: 'Shifting tidal flats slow fighters who cross the exposed mud.', favored: 'Marksman', hindered: 'Fighter' },
  quarry: { name: 'Rockfall', description: 'Falling rocks strike two marked sites. The debris temporarily blocks the ground.', favored: 'Fighter', hindered: 'Support' },
  glassworks: { name: 'Fractured Floor', description: 'Marked glass tiles crack and give way. Fighters must bounce around the gap until the floor resets.', favored: 'Controller', hindered: 'Tank' },
  'sky-garden': { name: 'Crosswind', description: 'Occasional crosswinds push fighters sideways through a marked strip.', favored: 'Assassin', hindered: 'Marksman' },
  'rail-yard': { name: 'Passing Freight', description: 'Freight crosses a warned lane, striking any fighter caught in its path.', favored: 'Support', hindered: 'Mage' },
  'meteor-basin': { name: 'Meteor Shower', description: 'Meteors hit marked ground in staggered waves and deal area damage.', favored: 'Mage', hindered: 'Controller' },
  'frost-vault': { name: 'Glaze Ice', description: 'Glazed patches reduce traction and make turns wider.', favored: 'Marksman', hindered: 'Assassin' },
  'clockwork-court': { name: 'Moving Cover', description: 'A moving pillar redirects fighters and blocks ranged basic attacks.', favored: 'Fighter', hindered: 'Marksman' },
  'fungal-grotto': { name: 'Spore Bloom', description: 'Blooming clouds weaken the attack and skill power of fighters inside them.', favored: 'Support', hindered: 'Tank' },
};
