/**
 * Per-job ATK/HP multipliers for Gacha matches only, written by `npm run tune:gacha`
 * (tools/tunegacha.ts). Long, card-heavy fights reward different jobs than a 40 s duel, so Gacha
 * has its own layer on top of the normal balance. Jobs not listed are unchanged (×1).
 */
export const GACHA_BALANCE: Record<string, { atk: number; hp: number }> = {
  "chef": {
    "atk": 0.584,
    "hp": 0.656
  },
  "firefighter": {
    "atk": 1.123,
    "hp": 1.099
  },
  "electrician": {
    "atk": 1.138,
    "hp": 1.112
  },
  "nurse": {
    "atk": 0.789,
    "hp": 0.83
  },
  "courier": {
    "atk": 1.382,
    "hp": 1.301
  },
  "fisher": {
    "atk": 1.227,
    "hp": 1.18
  },
  "farmer": {
    "atk": 0.95,
    "hp": 0.962
  },
  "builder": {
    "atk": 1.198,
    "hp": 1.159
  },
  "miner": {
    "atk": 1.099,
    "hp": 1.08
  },
  "welder": {
    "atk": 0.736,
    "hp": 0.786
  },
  "plumber": {
    "atk": 1.169,
    "hp": 1.137
  },
  "mechanic": {
    "atk": 0.822,
    "hp": 0.857
  },
  "engineer": {
    "atk": 1.186,
    "hp": 1.149
  },
  "pilot": {
    "atk": 1.042,
    "hp": 1.035
  },
  "merchant": {
    "atk": 0.72,
    "hp": 0.772
  },
  "waiter": {
    "atk": 1.12,
    "hp": 1.097
  },
  "cleaner": {
    "atk": 0.729,
    "hp": 0.789
  },
  "tailor": {
    "atk": 0.603,
    "hp": 0.673
  },
  "barber": {
    "atk": 0.949,
    "hp": 0.961
  },
  "doctor": {
    "atk": 0.773,
    "hp": 0.816
  },
  "scientist": {
    "atk": 0.5,
    "hp": 0.5
  },
  "teacher": {
    "atk": 1.104,
    "hp": 1.085
  },
  "programmer": {
    "atk": 1.198,
    "hp": 1.158
  },
  "accountant": {
    "atk": 0.936,
    "hp": 0.95
  },
  "lawyer": {
    "atk": 1.158,
    "hp": 1.126
  },
  "police": {
    "atk": 1.241,
    "hp": 1.192
  },
  "soldier": {
    "atk": 0.969,
    "hp": 0.978
  },
  "artist": {
    "atk": 0.809,
    "hp": 0.844
  },
  "musician": {
    "atk": 0.571,
    "hp": 0.645
  },
  "athlete": {
    "atk": 1.172,
    "hp": 1.137
  },
  "train-conductor": {
    "atk": 1.157,
    "hp": 1.126
  },
  "blacksmith": {
    "atk": 1.175,
    "hp": 1.139
  },
  "locksmith": {
    "atk": 1.219,
    "hp": 1.174
  },
  "architect": {
    "atk": 1.195,
    "hp": 1.155
  },
  "lighthouse-keeper": {
    "atk": 1.171,
    "hp": 1.136
  },
  "florist": {
    "atk": 0.606,
    "hp": 0.675
  },
  "stage-magician": {
    "atk": 1.124,
    "hp": 1.099
  },
  "customs-inspector": {
    "atk": 0.928,
    "hp": 0.942
  },
  "drone-operator": {
    "atk": 1.117,
    "hp": 1.093
  },
  "photographer": {
    "atk": 1.206,
    "hp": 1.163
  },
  "glassblower": {
    "atk": 0.898,
    "hp": 0.92
  },
  "choreographer": {
    "atk": 1.195,
    "hp": 1.156
  },
  "clockmaker": {
    "atk": 1.166,
    "hp": 1.133
  },
  "perfumer": {
    "atk": 0.891,
    "hp": 0.912
  },
  "cartographer": {
    "atk": 1.229,
    "hp": 1.182
  },
  "puppeteer": {
    "atk": 1.065,
    "hp": 1.051
  },
  "sound-engineer": {
    "atk": 1.191,
    "hp": 1.151
  },
  "jeweler": {
    "atk": 1.154,
    "hp": 1.124
  },
  "pastry-sculptor": {
    "atk": 0.819,
    "hp": 0.854
  },
  "observatory-keeper": {
    "atk": 1.167,
    "hp": 1.134
  },
  "paleontologist": {
    "atk": 1.255,
    "hp": 1.2
  },
  "meteorologist": {
    "atk": 1.215,
    "hp": 1.168
  },
  "royal-guard": {
    "atk": 1.222,
    "hp": 1.175
  },
  "astronaut": {
    "atk": 1.189,
    "hp": 1.15
  },
  "boxer": {
    "atk": 1.109,
    "hp": 1.088
  },
  "animal-trainer": {
    "atk": 1.123,
    "hp": 1.098
  },
  "x-ray-technician": {
    "atk": 1.179,
    "hp": 1.143
  },
  "priest": {
    "atk": 0.61,
    "hp": 0.677
  },
  "pharmacist": {
    "atk": 0.904,
    "hp": 0.923
  },
  "author": {
    "atk": 1.192,
    "hp": 1.152
  },
  "deep-sea-diver": {
    "atk": 1.184,
    "hp": 1.146
  },
  "beekeeper": {
    "atk": 1.102,
    "hp": 1.082
  },
  "butcher": {
    "atk": 1.129,
    "hp": 1.103
  },
  "zookeeper": {
    "atk": 1.096,
    "hp": 1.077
  },
  "mentalist": {
    "atk": 1.184,
    "hp": 1.145
  },
  "hunter": {
    "atk": 1.209,
    "hp": 1.166
  },
  "sculptor": {
    "atk": 1.158,
    "hp": 1.126
  },
  "inventor": {
    "atk": 1.148,
    "hp": 1.119
  },
  "robotics-engineer": {
    "atk": 0.995,
    "hp": 0.996
  },
  "gunsmith": {
    "atk": 1.083,
    "hp": 1.067
  },
  "epidemiologist": {
    "atk": 0.512,
    "hp": 0.543
  },
  "tattoo-artist": {
    "atk": 0.836,
    "hp": 0.868
  },
  "botanist": {
    "atk": 0.5,
    "hp": 0.544
  },
  "gambler": {
    "atk": 1.188,
    "hp": 1.149
  },
  "quantum-physicist": {
    "atk": 1.182,
    "hp": 1.145
  }
};
