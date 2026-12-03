/**
 * Extra multipliers for Tag Team (2v2), written by `npm run tune:tag` (tools/tunetag.ts).
 * They sit on top of the 1v1 balance and apply only when a side has more than one fighter,
 * so 1v1 stays exactly as tuned. Jobs that aren't listed are unchanged (×1).
 */
export const TAG_BALANCE: Record<string, { atk: number; hp: number }> = {
  "chef": {
    "atk": 1.043,
    "hp": 1.035
  },
  "firefighter": {
    "atk": 1.009,
    "hp": 1.011
  },
  "electrician": {
    "atk": 0.974,
    "hp": 0.982
  },
  "nurse": {
    "atk": 1.035,
    "hp": 1.029
  },
  "courier": {
    "atk": 1.013,
    "hp": 1.013
  },
  "fisher": {
    "atk": 1.014,
    "hp": 1.014
  },
  "farmer": {
    "atk": 1.036,
    "hp": 1.034
  },
  "builder": {
    "atk": 1.005,
    "hp": 1.008
  },
  "miner": {
    "atk": 1.018,
    "hp": 1.013
  },
  "welder": {
    "atk": 1.02,
    "hp": 1.019
  },
  "plumber": {
    "atk": 0.98,
    "hp": 0.988
  },
  "mechanic": {
    "atk": 1.027,
    "hp": 1.024
  },
  "engineer": {
    "atk": 0.991,
    "hp": 0.995
  },
  "pilot": {
    "atk": 1.066,
    "hp": 1.055
  },
  "merchant": {
    "atk": 1.027,
    "hp": 1.023
  },
  "waiter": {
    "atk": 0.952,
    "hp": 0.964
  },
  "cleaner": {
    "atk": 0.988,
    "hp": 0.991
  },
  "tailor": {
    "atk": 1.065,
    "hp": 1.055
  },
  "barber": {
    "atk": 0.965,
    "hp": 0.974
  },
  "doctor": {
    "atk": 1.004,
    "hp": 1.005
  },
  "scientist": {
    "atk": 0.936,
    "hp": 0.952
  },
  "teacher": {
    "atk": 1.043,
    "hp": 1.036
  },
  "programmer": {
    "atk": 1.029,
    "hp": 1.026
  },
  "accountant": {
    "atk": 1.085,
    "hp": 1.07
  },
  "lawyer": {
    "atk": 1.048,
    "hp": 1.041
  },
  "police": {
    "atk": 1.001,
    "hp": 1.002
  },
  "soldier": {
    "atk": 0.963,
    "hp": 0.972
  },
  "artist": {
    "atk": 1.052,
    "hp": 1.045
  },
  "musician": {
    "atk": 0.932,
    "hp": 0.949
  },
  "athlete": {
    "atk": 0.921,
    "hp": 0.938
  },
  "train-conductor": {
    "atk": 0.968,
    "hp": 0.974
  },
  "blacksmith": {
    "atk": 0.94,
    "hp": 0.953
  },
  "locksmith": {
    "atk": 1.024,
    "hp": 1.02
  },
  "architect": {
    "atk": 0.97,
    "hp": 0.978
  },
  "lighthouse-keeper": {
    "atk": 0.916,
    "hp": 0.935
  },
  "florist": {
    "atk": 0.929,
    "hp": 0.943
  },
  "stage-magician": {
    "atk": 0.993,
    "hp": 0.997
  },
  "customs-inspector": {
    "atk": 0.984,
    "hp": 0.989
  },
  "drone-operator": {
    "atk": 1.043,
    "hp": 1.034
  },
  "photographer": {
    "atk": 1.007,
    "hp": 1.005
  },
  "glassblower": {
    "atk": 1,
    "hp": 1.001
  },
  "choreographer": {
    "atk": 0.964,
    "hp": 0.971
  },
  "clockmaker": {
    "atk": 0.989,
    "hp": 0.992
  },
  "perfumer": {
    "atk": 0.917,
    "hp": 0.934
  },
  "cartographer": {
    "atk": 0.897,
    "hp": 0.919
  },
  "puppeteer": {
    "atk": 1.013,
    "hp": 1.011
  },
  "sound-engineer": {
    "atk": 0.97,
    "hp": 0.977
  },
  "jeweler": {
    "atk": 1.004,
    "hp": 1.005
  },
  "pastry-sculptor": {
    "atk": 0.932,
    "hp": 0.946
  },
  "observatory-keeper": {
    "atk": 0.989,
    "hp": 0.993
  },
  "paleontologist": {
    "atk": 0.957,
    "hp": 0.967
  },
  "meteorologist": {
    "atk": 0.943,
    "hp": 0.955
  },
  "royal-guard": {
    "atk": 0.96,
    "hp": 0.969
  },
  "astronaut": {
    "atk": 0.992,
    "hp": 0.994
  },
  "boxer": {
    "atk": 0.979,
    "hp": 0.983
  },
  "animal-trainer": {
    "atk": 0.999,
    "hp": 0.999
  },
  "x-ray-technician": {
    "atk": 1.014,
    "hp": 1.011
  },
  "priest": {
    "atk": 0.959,
    "hp": 0.968
  },
  "pharmacist": {
    "atk": 1.005,
    "hp": 1.005
  },
  "author": {
    "atk": 1.026,
    "hp": 1.022
  },
  "deep-sea-diver": {
    "atk": 0.996,
    "hp": 0.997
  },
  "beekeeper": {
    "atk": 0.971,
    "hp": 0.978
  },
  "butcher": {
    "atk": 1.031,
    "hp": 1.026
  },
  "zookeeper": {
    "atk": 0.965,
    "hp": 0.973
  },
  "mentalist": {
    "atk": 1.063,
    "hp": 1.052
  },
  "hunter": {
    "atk": 1.033,
    "hp": 1.027
  },
  "sculptor": {
    "atk": 0.957,
    "hp": 0.965
  },
  "inventor": {
    "atk": 0.998,
    "hp": 0.997
  },
  "robotics-engineer": {
    "atk": 0.969,
    "hp": 0.976
  },
  "gunsmith": {
    "atk": 1.068,
    "hp": 1.056
  },
  "epidemiologist": {
    "atk": 0.869,
    "hp": 0.896
  },
  "tattoo-artist": {
    "atk": 1.006,
    "hp": 1.005
  },
  "botanist": {
    "atk": 0.937,
    "hp": 0.95
  },
  "gambler": {
    "atk": 0.955,
    "hp": 0.964
  },
  "quantum-physicist": {
    "atk": 1.033,
    "hp": 1.027
  }
};
