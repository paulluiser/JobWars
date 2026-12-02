export const RANKS = [
  { name: 'Intern', min: 0, color: '#9a8f7a' },
  { name: 'Associate', min: 900, color: '#8fbf7a' },
  { name: 'Specialist', min: 1050, color: '#4c8dff' },
  { name: 'Manager', min: 1200, color: '#a35cff' },
  { name: 'Director', min: 1350, color: '#e8892a' },
  { name: 'Executive', min: 1500, color: '#d9452b' },
  { name: 'CEO', min: 1700, color: '#ffd23f' },
] as const;

export const rankOf = (mmr: number) => [...RANKS].reverse().find((rank) => mmr >= rank.min)!;
export const tierOf = (mmr: number) => RANKS.indexOf(rankOf(mmr));
