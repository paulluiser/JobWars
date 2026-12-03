export type FollowUpTrigger = 'clean' | 'blocked' | 'charged';
export const FOLLOW_UP_CHAIN_WINDOW = 12;
type FollowUpFinish = 'push' | 'pull' | 'slow' | 'wet' | 'bleed' | 'blind' | 'weaken' | 'mark' | 'heal' | 'guard';

export interface HeroFollowUp {
  name: string;
  trigger: FollowUpTrigger;
  hits: number;
  delay: number;
  recovery: number;
  power: number;
  reach: number;
  finish: FollowUpFinish;
}

type Recipe = readonly [name: string, trigger: FollowUpTrigger, hits: number, delay: number,
  recovery: number, power: number, reach: number, finish: FollowUpFinish];

// Each release reuses the hero's drawn wind-up and strike or charge-release beat.
const recipes = {
  electrician: ['Return Arc', 'clean', 4, .16, .15, .33, 1.08, 'mark'],
  nurse: ['Second Paddle', 'clean', 3, .17, .20, .24, 1.08, 'heal'],
  courier: ['Return Delivery', 'clean', 3, .15, .15, .32, 1.12, 'slow'],
  fisher: ['Reel Snap', 'clean', 3, .24, .19, .28, 1.05, 'pull'],
  farmer: ['Backsweep', 'clean', 4, .23, .18, .37, 1.14, 'slow'],
  builder: ['Set the Nail', 'charged', 2, .28, .25, .50, 1.20, 'guard'],
  miner: ['Split the Vein', 'clean', 4, .25, .24, .46, 1.10, 'mark'],
  welder: ['Torch Tack', 'clean', 3, .16, .17, .31, .94, 'weaken'],
  plumber: ['Reverse the Wrench', 'blocked', 2, .20, .22, .42, 1.05, 'pull'],
  mechanic: ['Ratchet Return', 'clean', 4, .18, .21, .37, 1.00, 'guard'],
  engineer: ['Recheck the Span', 'clean', 3, .22, .18, .34, 1.17, 'mark'],
  pilot: ['Twin Flare', 'clean', 4, .15, .20, .29, 1.08, 'blind'],
  merchant: ['Small Change', 'clean', 3, .21, .17, .30, 1.06, 'heal'],
  waiter: ['Second Serving', 'blocked', 2, .19, .18, .38, 1.10, 'push'],
  cleaner: ['Mop Backstroke', 'clean', 3, .20, .20, .30, 1.12, 'wet'],
  tailor: ['Closing Snip', 'clean', 3, .14, .16, .27, 1.08, 'bleed'],
  barber: ['Quick Trim', 'clean', 3, .13, .15, .30, 1.04, 'weaken'],
  doctor: ['Follow-up Exam', 'clean', 4, .20, .17, .28, 1.11, 'mark'],
  scientist: ['Control Sample', 'clean', 4, .25, .16, .28, 1.12, 'weaken'],
  teacher: ['Second Tap', 'blocked', 2, .16, .22, .32, 1.15, 'slow'],
  programmer: ['Double Input', 'clean', 4, .13, .17, .31, 1.13, 'mark'],
  accountant: ['Closing Entry', 'clean', 4, .23, .19, .42, 1.12, 'guard'],
  lawyer: ['Rebuttal', 'blocked', 2, .22, .22, .37, 1.12, 'weaken'],
  police: ['Shield Drive', 'blocked', 2, .23, .23, .38, 1.17, 'push'],
  soldier: ['Two-Round Burst', 'clean', 4, .14, .25, .41, 1.02, 'mark'],
  artist: ['Second Coat', 'clean', 3, .24, .16, .34, 1.18, 'slow'],
  musician: ['Offbeat Accent', 'clean', 3, .25, .16, .26, 1.15, 'heal'],
  athlete: ['Outside Volley', 'clean', 3, .18, .22, .38, 1.20, 'push'],
  'train-conductor': ['Second Signal', 'clean', 4, .29, .22, .33, 1.15, 'slow'],
  blacksmith: ['Counter-Hammer', 'charged', 2, .27, .25, .49, 1.12, 'guard'],
  locksmith: ['Turn the Bolt', 'blocked', 2, .16, .15, .32, 1.02, 'mark'],
  architect: ['Brace Joint', 'clean', 4, .26, .18, .31, 1.09, 'push'],
  'lighthouse-keeper': ['Second Flash', 'clean', 4, .27, .18, .29, 1.21, 'blind'],
  florist: ['Pruning Cut', 'clean', 3, .22, .17, .28, 1.13, 'bleed'],
  'customs-inspector': ['Final Stamp', 'blocked', 2, .21, .24, .37, 1.05, 'weaken'],
  'drone-operator': ['Confirming Burst', 'clean', 4, .17, .18, .35, 1.15, 'mark'],
  photographer: ['Double Exposure', 'clean', 3, .20, .20, .30, 1.16, 'blind'],
  glassblower: ['Hot Glass Return', 'clean', 4, .26, .16, .34, 1.11, 'bleed'],
  choreographer: ['Crossbeat', 'clean', 3, .17, .16, .34, 1.16, 'pull'],
  clockmaker: ['Escapement Tick', 'clean', 4, .25, .18, .32, 1.18, 'slow'],
  perfumer: ['Atomiser Encore', 'clean', 3, .20, .17, .25, 1.19, 'weaken'],
  cartographer: ['Second Bearing', 'clean', 4, .24, .20, .32, 1.22, 'pull'],
  puppeteer: ['Crossbar Flick', 'clean', 4, .20, .18, .35, 1.17, 'pull'],
  'sound-engineer': ['Delayed Feedback', 'clean', 4, .28, .17, .39, 1.14, 'push'],
  jeweler: ['Opposite Facet', 'clean', 3, .15, .14, .29, 1.03, 'mark'],
  'pastry-sculptor': ['Brittle Tap', 'blocked', 2, .24, .22, .39, 1.09, 'guard'],
  'observatory-keeper': ['Binary Flare', 'clean', 4, .26, .20, .41, 1.17, 'pull'],
  paleontologist: ['Fossil Echo', 'clean', 4, .27, .19, .36, 1.15, 'guard'],
  meteorologist: ['Rear Gust', 'clean', 4, .23, .18, .31, 1.23, 'push'],
  'royal-guard': ['Lance Reprise', 'charged', 2, .25, .24, .44, 1.16, 'push'],
  astronaut: ['Thruster Jab', 'clean', 3, .18, .23, .42, 1.21, 'push'],
  boxer: ['Jab–Cross', 'clean', 3, .15, .18, .38, 1.15, 'guard'],
  'animal-trainer': ['Baton Return', 'clean', 4, .22, .21, .34, 1.14, 'mark'],
  'x-ray-technician': ['Second Scan', 'clean', 4, .21, .18, .34, 1.18, 'mark'],
  priest: ['Censer Return', 'blocked', 2, .29, .21, .29, 1.12, 'heal'],
  pharmacist: ['Second Dose', 'clean', 4, .24, .18, .27, 1.20, 'slow'],
  author: ['Margin Note', 'clean', 4, .21, .18, .32, 1.19, 'weaken'],
  'deep-sea-diver': ['Ballast Reversal', 'charged', 2, .32, .26, .53, 1.18, 'pull'],
  beekeeper: ['Smoker Puff', 'clean', 3, .20, .20, .28, 1.15, 'blind'],
  butcher: ['Crossing Return', 'clean', 4, .26, .22, .40, 1.16, 'bleed'],
  zookeeper: ['Crook Check', 'blocked', 2, .23, .18, .32, 1.15, 'pull'],
  mentalist: ['Echoed Thought', 'clean', 4, .24, .17, .34, 1.12, 'weaken'],
  hunter: ['Quarry Follow-through', 'clean', 4, .19, .22, .36, 1.17, 'mark'],
  sculptor: ['Chisel Set', 'charged', 2, .31, .27, .54, 1.13, 'guard'],
  inventor: ['Spring Reset', 'clean', 4, .22, .20, .39, 1.15, 'push'],
  'robotics-engineer': ['Servo Cross', 'clean', 3, .18, .22, .41, 1.17, 'push'],
  gunsmith: ['Second Sight', 'clean', 4, .19, .25, .40, 1.18, 'mark'],
  epidemiologist: ['Contact Trace', 'clean', 4, .24, .20, .28, 1.17, 'weaken'],
  'tattoo-artist': ['Ink Line Return', 'clean', 3, .19, .17, .30, 1.09, 'bleed'],
  botanist: ['Seed Aftercast', 'clean', 3, .24, .17, .24, 1.18, 'heal'],
  gambler: ['House Roll', 'clean', 4, .28, .19, .45, 1.12, 'push'],
  'quantum-physicist': ['Phase Echo', 'clean', 4, .20, .21, .34, 1.24, 'pull'],
} satisfies Record<string, Recipe>;

export const HERO_FOLLOW_UPS: Readonly<Partial<Record<string, HeroFollowUp>>> = Object.fromEntries(
  Object.entries(recipes).map(([id, [name, trigger, hits, delay, recovery, power, reach, finish]]) =>
    [id, { name, trigger, hits, delay, recovery, power, reach, finish }]),
);

export const followUpFor = (id: string) => HERO_FOLLOW_UPS[id];

export function followUpDescription(move: HeroFollowUp) {
  const opener = move.trigger === 'charged' ? 'landed charged hits' : move.trigger === 'blocked' ? 'blocked basic attacks' : 'clean basic hits';
  const impact: Record<FollowUpFinish, string> = {
    push: 'pushes the rival away', pull: 'pulls the rival closer', guard: 'depletes some guard', heal: 'restores a little HP',
    wet: 'briefly soaks the rival', slow: 'briefly slows the rival', bleed: 'briefly makes the rival bleed',
    blind: 'briefly blinds the rival', weaken: 'briefly weakens the rival', mark: 'briefly marks the rival',
  };
  return `After ${move.hits} ${opener} on the same rival with at most ${FOLLOW_UP_CHAIN_WINDOW}s between them, follow up after ${move.delay}s. A clean follow-up ${impact[move.finish]}.`;
}
