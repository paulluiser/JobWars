/**
 * Balance multipliers written by `npm run tune` (tools/tune.ts): each job's designed ATK and HP
 * in the roster files are multiplied by these so every job lands near a 50% overall win rate.
 * Re-run the tuner after changing a kit; edit by hand only for small nudges.
 */
export const BALANCE: Record<string, { atk: number; hp: number }> = {
  "chef": {
    "atk": 0.766,
    "hp": 0.813
  },
  "firefighter": {
    "atk": 0.898,
    "hp": 0.922
  },
  "electrician": {
    "atk": 0.947,
    "hp": 0.966
  },
  "nurse": {
    "atk": 1.045,
    "hp": 0.828
  },
  "courier": {
    "atk": 0.908,
    "hp": 1.191
  },
  "fisher": {
    "atk": 1.035,
    "hp": 1.034
  },
  "farmer": {
    "atk": 0.803,
    "hp": 0.849
  },
  "builder": {
    "atk": 1.143,
    "hp": 1.132
  },
  "miner": {
    "atk": 0.799,
    "hp": 0.841
  },
  "welder": {
    "atk": 0.81,
    "hp": 0.848
  },
  "plumber": {
    "atk": 1.153,
    "hp": 1.123
  },
  "mechanic": {
    "atk": 0.786,
    "hp": 0.889
  },
  "engineer": {
    "atk": 0.945,
    "hp": 0.979
  },
  "pilot": {
    "atk": 0.667,
    "hp": 0.961
  },
  "merchant": {
    "atk": 0.813,
    "hp": 0.839
  },
  "waiter": {
    "atk": 1.007,
    "hp": 1.006
  },
  "cleaner": {
    "atk": 1.4,
    "hp": 1.265
  },
  "tailor": {
    "atk": 0.688,
    "hp": 0.96
  },
  "barber": {
    "atk": 1.14,
    "hp": 1.116
  },
  "doctor": {
    "atk": 0.697,
    "hp": 0.777
  },
  "scientist": {
    "atk": 1.237,
    "hp": 1.013
  },
  "teacher": {
    "atk": 1.232,
    "hp": 1.186
  },
  "programmer": {
    "atk": 0.993,
    "hp": 1.011
  },
  "accountant": {
    "atk": 0.826,
    "hp": 0.857
  },
  "lawyer": {
    "atk": 0.92,
    "hp": 0.939
  },
  "police": {
    "atk": 0.924,
    "hp": 0.941
  },
  "soldier": {
    "atk": 0.807,
    "hp": 0.845
  },
  "artist": {
    "atk": 1.273,
    "hp": 1.184
  },
  "musician": {
    "atk": 0.782,
    "hp": 0.808
  },
  "athlete": {
    "atk": 1.01,
    "hp": 1.01
  },
  "train-conductor": {
    "atk": 0.834,
    "hp": 0.865
  },
  "blacksmith": {
    "atk": 1.242,
    "hp": 1.204
  },
  "locksmith": {
    "atk": 1.102,
    "hp": 1.082
  },
  "architect": {
    "atk": 1.048,
    "hp": 1.04
  },
  "lighthouse-keeper": {
    "atk": 1.073,
    "hp": 1.063
  },
  "florist": {
    "atk": 1.091,
    "hp": 1.059
  },
  "stage-magician": {
    "atk": 1.267,
    "hp": 1.21
  },
  "customs-inspector": {
    "atk": 0.904,
    "hp": 0.924
  },
  "drone-operator": {
    "atk": 1.141,
    "hp": 1.111
  },
  "photographer": {
    "atk": 0.986,
    "hp": 0.99
  },
  "glassblower": {
    "atk": 0.966,
    "hp": 0.984
  },
  "choreographer": {
    "atk": 1.073,
    "hp": 1.058
  },
  "clockmaker": {
    "atk": 1.03,
    "hp": 1.027
  },
  "perfumer": {
    "atk": 1.15,
    "hp": 1.11
  },
  "cartographer": {
    "atk": 0.924,
    "hp": 0.939
  },
  "puppeteer": {
    "atk": 0.967,
    "hp": 0.972
  },
  "sound-engineer": {
    "atk": 1.259,
    "hp": 1.198
  },
  "jeweler": {
    "atk": 1.094,
    "hp": 1.076
  },
  "pastry-sculptor": {
    "atk": 1.016,
    "hp": 1.009
  },
  "observatory-keeper": {
    "atk": 1.227,
    "hp": 1.184
  },
  "paleontologist": {
    "atk": 1.321,
    "hp": 1.174
  },
  "meteorologist": {
    "atk": 1.211,
    "hp": 1.26
  },
  "royal-guard": {
    "atk": 1.001,
    "hp": 1.053
  },
  "astronaut": {
    "atk": 1.105,
    "hp": 1.162
  },
  "boxer": {
    "atk": 1.03,
    "hp": 0.998
  },
  "animal-trainer": {
    "atk": 0.842,
    "hp": 0.897
  },
  "x-ray-technician": {
    "atk": 0.9,
    "hp": 0.945
  },
  "priest": {
    "atk": 1.684,
    "hp": 1.231
  },
  "pharmacist": {
    "atk": 1.053,
    "hp": 1.066
  },
  "author": {
    "atk": 1.004,
    "hp": 1.044
  },
  "deep-sea-diver": {
    "atk": 1.017,
    "hp": 1.014
  },
  "beekeeper": {
    "atk": 1.278,
    "hp": 1.223
  },
  "butcher": {
    "atk": 0.8,
    "hp": 0.844
  },
  "zookeeper": {
    "atk": 0.98,
    "hp": 0.991
  },
  "mentalist": {
    "atk": 1.246,
    "hp": 1.196
  },
  "hunter": {
    "atk": 0.967,
    "hp": 0.953
  },
  "sculptor": {
    "atk": 1.145,
    "hp": 1.116
  },
  "inventor": {
    "atk": 1.22,
    "hp": 1.174
  },
  "robotics-engineer": {
    "atk": 0.952,
    "hp": 0.962
  },
  "gunsmith": {
    "atk": 0.845,
    "hp": 0.783
  },
  "epidemiologist": {
    "atk": 0.898,
    "hp": 0.918
  },
  "tattoo-artist": {
    "atk": 0.923,
    "hp": 0.938
  },
  "botanist": {
    "atk": 0.872,
    "hp": 0.819
  },
  "gambler": {
    "atk": 1.257,
    "hp": 1.202
  },
  "quantum-physicist": {
    "atk": 0.937,
    "hp": 0.911
  }
};
