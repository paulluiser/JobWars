// Repeated families share a drawing primitive. Each job has its own scale and rhythm.
export type MotifShape = 'rail' | 'fan' | 'diamond' | 'ripple' | 'arc' | 'grid' | 'spiral' | 'burst';
type Motif = readonly [MotifShape, number, number];

export const COMMON_MOTIFS: Record<string, Motif> = {
  chef: ['fan', 63, 3], firefighter: ['arc', 88, 4], electrician: ['burst', 79, 6],
  nurse: ['diamond', 62, 4], courier: ['rail', 75, 3], fisher: ['ripple', 95, 3],
  farmer: ['spiral', 70, 5], builder: ['grid', 68, 3], miner: ['diamond', 80, 5],
  welder: ['fan', 76, 6], plumber: ['rail', 60, 5], mechanic: ['spiral', 57, 4],
  engineer: ['grid', 78, 5], pilot: ['arc', 98, 3], merchant: ['diamond', 66, 6],
  waiter: ['spiral', 62, 3], cleaner: ['fan', 74, 4], tailor: ['arc', 61, 2],
  barber: ['burst', 57, 4], doctor: ['ripple', 65, 2], scientist: ['burst', 87, 5],
  teacher: ['grid', 56, 4], programmer: ['grid', 83, 2], accountant: ['rail', 65, 4],
  lawyer: ['diamond', 74, 3], police: ['arc', 79, 5], soldier: ['rail', 92, 2],
  artist: ['fan', 80, 5], musician: ['ripple', 88, 4], athlete: ['spiral', 76, 2],
};

export const PREMIUM_MOTIFS: Record<string, Motif> = {
  rail: ['rail', 110, 4], forge: ['burst', 86, 7], lock: ['diamond', 61, 4],
  plan: ['grid', 86, 5], light: ['fan', 102, 7], bloom: ['spiral', 77, 5],
  illusion: ['spiral', 76, 3], gate: ['grid', 72, 3], flight: ['rail', 96, 3],
  lens: ['diamond', 82, 6], glass: ['burst', 65, 6], beat: ['arc', 62, 3],
  clock: ['ripple', 90, 3], mist: ['ripple', 82, 2], map: ['grid', 93, 4],
  strings: ['fan', 83, 5], sound: ['ripple', 103, 4], gem: ['diamond', 68, 5],
  sugar: ['burst', 80, 5], star: ['burst', 94, 8],
};
