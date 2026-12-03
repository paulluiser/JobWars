// The ten new SSR heroes, for the art redo only (their kits, stats and texts are built later; skill concepts are in
// docs/SKILL_REVAMP.md "New SSR heroes"). tools/art/redoPrompts.ts adds them to the prompt index after the roster.
import type { FighterDef, Role } from '../../src/sim/types';
import type { AttackStyle } from '../../src/data/attackStyles';

export interface ArtHero {
  def: Pick<FighterDef, 'id' | 'displayName' | 'name' | 'role' | 'color' | 'accent' | 'gender'> & {
    passive: { name: string; simple: string }; active: { name: string; simple: string }; special: { name: string; simple: string; quote: string };
  };
  style: AttackStyle;
}
const h = (id: string, displayName: string, name: string, role: Role, color: number, accent: number, gender: 'woman' | 'man', style: AttackStyle,
  quote: string, p: string, a: string, s: string): ArtHero => ({
  def: { id, displayName, name, role, color, accent, gender, passive: { name: p, simple: '' }, active: { name: a, simple: '' }, special: { name: s, simple: '', quote } }, style,
});

export const NEW_HEROES: ArtHero[] = [
  h('hunter', 'Sigrún', 'Hunter', 'Marksman', 0x3e5a3a, 0xc8a165, 'woman', 'shoot', 'The hunt is on.', "Tracker's Mark", 'Switch Draw', 'The Hunt'),
  h('sculptor', 'Aram', 'Sculptor', 'Tank', 0xd8d2c4, 0x7a6f63, 'man', 'bash', 'Hold still.', 'Patina', 'Living Statue', 'Masterpiece'),
  h('inventor', 'Nadeesha', 'Inventor', 'Controller', 0xb5651d, 0x3fa7d6, 'woman', 'toss', 'It works!', 'Prototype', 'Eureka Gadget', 'Grand Invention'),
  h('robotics-engineer', 'Wei', 'Robotics Engineer', 'Fighter', 0x2f4f6f, 0xff7a29, 'man', 'bash', 'Suit up!', 'Remote Link', 'Suit Up', 'Overdrive Protocol'),
  h('gunsmith', 'Maybelle', 'Gunsmith', 'Marksman', 0x5a3e2b, 0xd4a017, 'woman', 'shoot', 'Pick your poison.', 'Custom Load', 'Arsenal Swap', 'Workshop Barrage'),
  h('epidemiologist', 'Femke', 'Epidemiologist', 'Controller', 0x4a6b52, 0x9be15d, 'woman', 'cast', 'Contain it.', 'Patient Zero', 'Outbreak Map', 'Containment'),
  h('tattoo-artist', 'Remy', 'Tattoo Artist', 'Fighter', 0x1f1b2e, 0xc0392b, 'man', 'strike', 'Hold still, this will sting.', 'Ink Bond', 'Living Ink', 'Full Sleeve'),
  h('botanist', 'Arjun', 'Botanist', 'Support', 0x2e5e3a, 0xd65db1, 'man', 'toss', 'Let it grow.', 'Field Specimens', 'Carnivorous Bloom', 'Overgrowth'),
  h('gambler', 'Rupert', 'Professional Gambler', 'Assassin', 0x2b1d3a, 0xd4af37, 'man', 'toss', 'All in.', 'House Edge', 'Roll the Dice', 'All In'),
  h('quantum-physicist', 'Akosua', 'Quantum Physicist', 'Mage', 0x1b2a49, 0x7df9ff, 'woman', 'cast', 'Observe this.', 'Superposition', 'Quantum Tunnel', 'Wave Collapse'),
];
