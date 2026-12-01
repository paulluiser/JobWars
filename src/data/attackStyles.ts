export type AttackStyle = 'strike' | 'thrust' | 'bash' | 'shoot' | 'toss' | 'cast' | 'kick';

const STYLES: Record<string, { style: AttackStyle; prop?: string; useSkillPose?: boolean }> = {
  chef: { style: 'strike' }, firefighter: { style: 'strike' },
  electrician: { style: 'cast', prop: 'lightning' }, nurse: { style: 'thrust', useSkillPose: true },
  courier: { style: 'strike' }, fisher: { style: 'toss', prop: 'hook' },
  farmer: { style: 'strike' }, builder: { style: 'strike' }, miner: { style: 'strike' },
  welder: { style: 'cast', useSkillPose: true }, plumber: { style: 'strike' },
  mechanic: { style: 'strike' }, engineer: { style: 'thrust' },
  pilot: { style: 'shoot' }, merchant: { style: 'toss', useSkillPose: true },
  waiter: { style: 'toss', prop: 'tray', useSkillPose: true }, cleaner: { style: 'strike' },
  tailor: { style: 'thrust' }, barber: { style: 'thrust' }, doctor: { style: 'thrust' },
  scientist: { style: 'toss', prop: 'flask', useSkillPose: true }, teacher: { style: 'thrust' },
  programmer: { style: 'cast', useSkillPose: true },
  accountant: { style: 'toss', useSkillPose: true }, lawyer: { style: 'strike' },
  police: { style: 'bash' }, soldier: { style: 'shoot' },
  artist: { style: 'toss', useSkillPose: true }, musician: { style: 'cast' }, athlete: { style: 'kick' },
  'train-conductor': { style: 'cast' }, blacksmith: { style: 'strike' },
  locksmith: { style: 'thrust' }, architect: { style: 'cast', useSkillPose: true },
  'lighthouse-keeper': { style: 'cast', useSkillPose: true }, florist: { style: 'toss' },
  'stage-magician': { style: 'cast' }, 'customs-inspector': { style: 'bash', useSkillPose: true },
  'drone-operator': { style: 'cast', useSkillPose: true }, photographer: { style: 'cast', useSkillPose: true },
  glassblower: { style: 'toss', useSkillPose: true }, choreographer: { style: 'strike' },
  clockmaker: { style: 'cast', useSkillPose: true }, perfumer: { style: 'cast', useSkillPose: true },
  cartographer: { style: 'cast', useSkillPose: true }, puppeteer: { style: 'cast', useSkillPose: true },
  'sound-engineer': { style: 'cast', useSkillPose: true }, jeweler: { style: 'thrust' },
  'pastry-sculptor': { style: 'strike' }, 'observatory-keeper': { style: 'cast' },
  'paleontologist': { style: 'cast' },
  'meteorologist': { style: 'cast' },
  'royal-guard': { style: 'thrust' },
  'astronaut': { style: 'bash' },
  'boxer': { style: 'strike' },
  'animal-trainer': { style: 'strike' },
  'x-ray-technician': { style: 'cast' },
  'priest': { style: 'bash' },
  'pharmacist': { style: 'toss' },
  'author': { style: 'cast' },
};

const MELEE = { style: 'strike' } as const;
export const attackStyle = (id: string) => STYLES[id] ?? MELEE;
export const rangedAttack = (style: AttackStyle) => style === 'shoot' || style === 'toss' || style === 'cast' || style === 'kick';
