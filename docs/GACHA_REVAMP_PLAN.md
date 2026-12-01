# Gacha card revamp — research and plan

Status: **proposal, nothing built.** Written 2026-12-01.

## 1. What Survivor.io does

Survivor.io is a horde survivor: each run lasts about 15 minutes against hundreds of enemies, and you level up dozens of times.
Its card layer is a level-up skill draft. Community guides of different ages broadly agree on these points:

| Mechanic | How it works |
|---|---|
| Offers | Each level-up shows 3 random skills, and you take 1. A limited number of refreshes re-roll the offer. |
| Two kinds | **Weapons** (active, auto-fire: drones, orbiting guards, lasers, bricks…) and **supplies** (passive stat boosts: ATK, HP, cooldown, speed…). |
| Slots | 6 weapons + 6 supplies per run. Once the slots are full, offers only level up what you already own. |
| Levels | Picking a skill you already own adds a star, up to 5. You choose between going deep and going wide. |
| Evolution | A **5-star weapon plus its paired supply (1 star is enough)** unlocks an evolved form. Examples: a guardian weapon plus an energy drink becomes a defender, and a kunai plus an energy cube becomes a shuriken. Two weapons can also combine (drone A plus drone B). |
| Delivery | The evolution comes from a **golden chest dropped by a boss**, not from a normal level-up. |
| Meta layer | Outside the run: 6 gear slots, merged 3-into-1 through rarity colours (grey → green → blue → purple → yellow → red), plus tech parts that buff specific skills and collectibles. Some gear grants evolved skills. |

What makes it work is that **every pick moves you toward a known goal**. You see which evolution you're building, the pairing shows on the cards, and the payoff arrives at a predictable moment.

## 2. What we have now

- 132 cards (45 general, 7 class, 30 job, 50 expansion). Each card is one-shot data merged into `Aug`, and duplicates are never offered.
- One pre-fight pick, then a pick every 15 s, which comes to about 10 picks in a 2:30 match. You get 2 rerolls per draft.
- Each round rolls one rarity (common/rare/epic) that every side shares. This is our fairness mechanism in PvP.
- Offers are a pure function of `(seed, team, pick, rerolls, jobs, owned)`, so PvP and replays only send the picks.
- Almost every card is a passive stat bump. A few already behave like auto-firing "weapons": `lightningRod` (a strike every 7 s), `chain` (zap all), poison/burn procs and `aegis` (a timed shield). `kitsSrSummons.ts` already simulates pursuing drones with dodgeable bolts.
- The weakness: picks don't build toward anything. Card 7 feels like card 2, and nothing about the draft is a choice you plan around.

## 3. Feasibility

| Survivor.io mechanic | Fit | Notes |
|---|---|---|
| Pick 1 of 3 with rerolls | ✅ have it | Unchanged. |
| Stacking levels | ✅ easy | `owned` becomes a count, and `augOf` scales by level. Offers stay deterministic. |
| Active vs passive split | ✅ feasible | **Tools** (active procs) vs **perks** (stats). Most tool behaviours already exist as `Aug` procs. |
| Slot limits | ✅ easy, re-sized | We only get about 10 picks, not 50. Use **3 tools + 3 perks, 3 levels each** (18 picks to max everything). Depth vs breadth still matters. |
| Evolutions | ✅ feasible, the main win | Tool at level 3 plus its paired perk unlocks an evolved form. This is data plus a few new procs. |
| Boss chest delivery | ✅ adapted | **Golden drafts** at fixed picks (e.g. the 5th and 9th) offer any evolution you qualify for. They're predictable and fair in PvP, with no RNG on who gets one. |
| 5 levels | ❌ too long | Use 3: at 10 picks, 5 levels would make evolutions arrive too late or never. |
| 6 + 6 slots | ❌ too many | Same reason. |
| Screen-filling weapons | ⚠️ careful | In a duel, auto-weapons that are too strong bury the 50 job kits, which are our identity. Tools must stay side damage, about 15–25% of output. |
| Gear, merging, tech parts | ❌ not now | It's persistent and pay-adjacent power, and it breaks PvP fairness. We have no accounts. Possible later as cosmetics or Story-only perks. |

### Costs and risks

- **Rules fingerprint.** `src/data` and `src/sim` change, so we need `npm run pvp:version`, a Worker redeploy, and both clients updated together.
- **Old share links.** `?g=0.0.hard-hat,…` replays break if card ids change. Mitigation: keep a `LEGACY_CARDS` table for old replays, or version the `g` param (`g2=`).
- **Balance.** Gacha has its own layer, so we need to rerun `tune:gacha`, retune `DRAFT_BUDGETS` for leveled stacks, and add `gachastats` columns for evolutions.
- **Art.** About 10 tools × (icon + evolved icon) and about 16 perks. Some can reuse the 140 existing card illustrations. New: star pips and an evolved frame.
- **Originality.** We borrow the *mechanics* (they're common to the genre). Names, art and items stay workplace-themed and ours.

**Verdict: feasible, about 2–3 weeks of focused work.** The level and evolution layer is cheap because cards are already pure data. The real cost is new tool procs, balance tuning and art.

## 4. Proposed design

### 4.1 Card families

| Family | Count | Levels | Role |
|---|---|---|---|
| **Tools** (active) | 10 | 1–3 | Auto procs: lightning strike, pursuing drone, orbiting wrench, thrown nail volley, caution-tape slow zone, steam vent… |
| **Perks** (passive) | 16 | 1–3 | Stat cards, consolidated from today's general and expansion cards. |
| **Evolutions** | 10 | — | One per tool. Needs the tool at level 3 plus its paired perk. Offered only in golden drafts. |
| **Signature** | 7 class + 30 job (kept) | 1 | Today's exclusives, made epic one-offs. They don't take a slot. |

Example pairings (placeholder names):

- Junction Box + Coffee Break → **Power Grid** (strikes chain to a second rival)
- Pursuit Drone + Running Shoes → **Drone Swarm**
- Orbit Wrench + Hard Hat → **Spinning Toolbelt** (the orbit also blocks a projectile)
- Nail Gun + Sharp Eye → **Rivet Storm**
- Caution Tape + Safety Gear → **Lockdown Zone**

### 4.2 Draft flow

- The pre-fight pick offers tools only, so everyone starts with an active.
- Normal drafts give 3 offers mixing new cards and level-ups. Weighting favours what you own (like Survivor.io) once slots fill.
- Golden drafts (the 5th and 9th picks) offer evolutions you qualify for, plus level-ups and signatures if you don't.
- The shared rarity roll is replaced by family weights per pick. This stays seed-derived and identical across sides.
- Rerolls stay at 2 per draft.

### 4.3 UI

- The card face gains star pips, a family stamp (tool or perk) and a "pairs with ▸" chip showing the evolution partner.
- The draft overlay gets a small loadout tray: 3 tool slots, 3 perk slots and evolution progress lines.
- The HUD card strip becomes the 6 slots with stars. Evolutions get a gold frame and a pick burst.
- Collection: an "Evolution book" in the heroes library.

### 4.4 Code touch points

| File | Change |
|---|---|
| `src/data/cards.ts` | `Card.family`, `levels: Partial<Aug>[]`, `evolvesFrom: {tool, perk}`. Odds per pick. |
| `src/data/cardsExpansion.ts` | Fold into perks, or retire. |
| `src/modes/gacha.ts` | `owned` becomes counts. Slot rules, golden drafts, evolution eligibility. |
| `src/sim/sim.ts` + new `src/sim/tools.ts` | New tool procs (orbit, volley, zone, drone reuse from `kitsSrSummons.ts`). |
| `src/ui/cards.ts`, `cards.css` | Stars, tray, evolved frame. |
| `src/game.ts` | `g2=` share param, legacy decode. |
| `tests/gacha.test.ts` | Slots, levels, evolution eligibility, determinism, legacy replay. |

## 5. Phases

1. **Decide** (below), then mock up the draft overlay and HUD at phone and desktop sizes.
2. **Levels and slots on existing cards.** No new procs: perks gain levels, and the slot limit applies. Ship behind a flag and measure with `gachastats`.
3. **Tools.** Reuse the existing procs as the first 5 tools, add 5 new procs and their FX.
4. **Evolutions and golden drafts.**
5. **Art pass** (prompt sheet in `art/PROMPTS_CARDS.md`), then tune with `tune:gacha`, then update the handoff.
6. Bump the PvP version and deploy the Worker together with the frontend.

## 6. Open decisions

1. **Scope:** a full family rework (tools, perks, evolutions), or levels and evolutions on today's 132 cards only?
2. **Card rarity:** drop common/rare/epic in favour of families and levels, or keep it as card frame colour? (Hero tiers B–UR stay separate either way.)
3. **Golden draft timing:** fixed picks (5th, 9th), or triggered at overtime?
4. **Old replays:** keep legacy decoding, or accept that pre-revamp Gacha links stop replaying?
5. **Story:** do bosses get pre-evolved tools as a twist?

## Sources

- [BlueStacks: skills and evolution guide](https://www.bluestacks.com/blog/game-guides/survivor-io/sio-skills-evolution-guide-en.html)
- [One Chilled Gamer: skill guide (6 active + 6 passive slots, tech parts)](https://onechilledgamer.com/survivor-io-skill-guide/)
- [Pocket Gamer: tips (supply pairs with a 5-star weapon)](https://pocketgamer.io/survivor-io/tips-and-tricks)
- [mTurboGamer: weapons and evolution guide](https://mturbogamer.com/2026/07/survivor-io-weapons-guide/)
- [One Chilled Gamer: equipment and merge](https://onechilledgamer.com/survivor-io-equipment-guide/)
- [Pocket Gamer: best evolutions](https://www.pocketgamer.com/survivor-io/best-powers/)
