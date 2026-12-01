/**
 * Balance multipliers written by `npm run tune` (tools/tune.ts): each job's designed ATK and HP
 * in the roster files are multiplied by these so every job lands near a 50% overall win rate.
 * Re-run the tuner after changing a kit; edit by hand only for small nudges.
 */
export const BALANCE: Record<string, { atk: number; hp: number }> = {
  "chef": {
    "atk": 0.78,
    "hp": 0.822
  },
  "firefighter": {
    "atk": 0.959,
    "hp": 0.967
  },
  "electrician": {
    "atk": 0.85,
    "hp": 0.879
  },
  "nurse": {
    "atk": 0.671,
    "hp": 0.731
  },
  "courier": {
    "atk": 1.028,
    "hp": 1.023
  },
  "fisher": {
    "atk": 1.12,
    "hp": 1.096
  },
  "farmer": {
    "atk": 0.917,
    "hp": 0.939
  },
  "builder": {
    "atk": 1.342,
    "hp": 1.274
  },
  "miner": {
    "atk": 0.824,
    "hp": 0.859
  },
  "welder": {
    "atk": 0.867,
    "hp": 0.895
  },
  "plumber": {
    "atk": 1.097,
    "hp": 1.078
  },
  "mechanic": {
    "atk": 0.695,
    "hp": 0.753
  },
  "engineer": {
    "atk": 1.298,
    "hp": 1.235
  },
  "pilot": {
    "atk": 0.742,
    "hp": 0.789
  },
  "merchant": {
    "atk": 0.761,
    "hp": 0.806
  },
  "waiter": {
    "atk": 0.905,
    "hp": 0.923
  },
  "cleaner": {
    "atk": 1.352,
    "hp": 1.279
  },
  "tailor": {
    "atk": 0.741,
    "hp": 0.792
  },
  "barber": {
    "atk": 1.085,
    "hp": 1.071
  },
  "doctor": {
    "atk": 0.712,
    "hp": 0.763
  },
  "scientist": {
    "atk": 1.322,
    "hp": 1.255
  },
  "teacher": {
    "atk": 1.139,
    "hp": 1.113
  },
  "programmer": {
    "atk": 0.856,
    "hp": 0.887
  },
  "accountant": {
    "atk": 0.788,
    "hp": 0.829
  },
  "lawyer": {
    "atk": 0.819,
    "hp": 0.854
  },
  "police": {
    "atk": 1.033,
    "hp": 1.028
  },
  "soldier": {
    "atk": 0.875,
    "hp": 0.901
  },
  "artist": {
    "atk": 1.024,
    "hp": 1.02
  },
  "musician": {
    "atk": 0.739,
    "hp": 0.788
  },
  "athlete": {
    "atk": 1.008,
    "hp": 1.007
  },
  "train-conductor": {
    "atk": 0.876,
    "hp": 0.9
  },
  "blacksmith": {
    "atk": 1.29,
    "hp": 1.24
  },
  "locksmith": {
    "atk": 1.081,
    "hp": 1.065
  },
  "architect": {
    "atk": 1.02,
    "hp": 1.017
  },
  "lighthouse-keeper": {
    "atk": 1.081,
    "hp": 1.065
  },
  "florist": {
    "atk": 1.124,
    "hp": 1.099
  },
  "stage-magician": {
    "atk": 1.32,
    "hp": 1.255
  },
  "customs-inspector": {
    "atk": 1.02,
    "hp": 1.016
  },
  "drone-operator": {
    "atk": 1.073,
    "hp": 1.058
  },
  "photographer": {
    "atk": 1.037,
    "hp": 1.03
  },
  "glassblower": {
    "atk": 1.046,
    "hp": 1.037
  },
  "choreographer": {
    "atk": 1.044,
    "hp": 1.035
  },
  "clockmaker": {
    "atk": 1.195,
    "hp": 1.155
  },
  "perfumer": {
    "atk": 1.216,
    "hp": 1.171
  },
  "cartographer": {
    "atk": 0.983,
    "hp": 0.987
  },
  "puppeteer": {
    "atk": 0.99,
    "hp": 0.992
  },
  "sound-engineer": {
    "atk": 1.183,
    "hp": 1.145
  },
  "jeweler": {
    "atk": 1.047,
    "hp": 1.037
  },
  "pastry-sculptor": {
    "atk": 1.085,
    "hp": 1.068
  },
  "observatory-keeper": {
    "atk": 1.34,
    "hp": 1.265
  },
  "paleontologist": { "atk": 1.64, "hp": 1.38 },
  "meteorologist": { "atk": 1.31, "hp": 1.34 },
  "royal-guard": { "atk": 1.17, "hp": 1.19 },
  "astronaut": { "atk": 1.30, "hp": 1.32 },
  "boxer": { "atk": 0.92, "hp": 0.91 },
  "animal-trainer": { "atk": 1.02, "hp": 1.04 },
  "x-ray-technician": { "atk": 1.10, "hp": 1.10 },
  "priest": { "atk": 1.03, "hp": 1.02 },
  "pharmacist": { "atk": 1.07, "hp": 1.08 },
  "author": { "atk": 1.10, "hp": 1.11 }
};
