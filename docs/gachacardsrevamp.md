# Gacha Cards Revamp — full family rework

Status: **approved direction (full family rework), not built yet.** Written 2026-12-01.
Research and feasibility background: `docs/GACHA_REVAMP_PLAN.md` (Survivor.io study).

This document is the build spec. It describes every card, the draft logic, the sim, UI, art, tests and the rollout. Whoever implements it should treat the numbers as **starting values** for `tune:gacha`, not final balance.

---

## 0. Ground rules

1. **Art permission.** The implementer (Claude) **has the user's permission to revise existing art sprites and to create new art sprites in the game.** **Recycle first:** reuse an existing card illustration, FX sheet, hazard sprite or kit asset whenever it fits. Only paint or generate new art when nothing existing fits, and record each new asset in `art/PROMPTS_CARDS.md` and `public/art/manifest.json`.
2. **Never change the character sprites.** No card hands a fighter a held weapon, armour or outfit. A sword, gun or helmet would mean redrawing all 60 fighter rigs. Every active card shows up as **something beside the fighter**:
   - a **companion** that follows behind (drone, orbiting badge, floating clock, thermos, megaphone),
   - a **floor object** (turret, med station, wet-floor sign, caution tape zone),
   - an **arena or sky effect** (lightning strike, bumper sparks), or
   - an **aura or status ring** that the existing status chip and FX layer already draw.

   Devices themselves level up visually: every tool has 4 looks (Lv1, Lv2, Lv3, Evolution), each clearly cooler than the last (§8.3).

   Example: not "the fighter gets a nail gun" but "a small nail turret is set down where the fighter stands and fires at the nearest rival".
3. **Not offence-only.** The pool covers every attribute the sim has: damage, defence, block and guard, evasion, sustain, shields, mobility, knockback and weight, crowd control dealt, crowd-control resistance, cooldowns, rage, team play and cleanse. **Offence is at most about a third of the pool.**
4. **Original.** We borrow genre *mechanics* (levelled picks, slots, evolutions). Every name, item and image is workplace-themed and ours.
5. **Tiers stay separate.** Hero tiers (B, A, S, SR, SSR, UR) are a hero label. Cards use **families** (Tool, Perk, Evolution, Signature, Bonus), never tier letters, and never the word "Premium".
6. **Deterministic.** Every offer remains a pure function of the seed and the pick log, so PvP sends only picks and replays rebuild everything.

---

## 1. The new structure at a glance

| Family | Count | Levels | Slot | Frame | What it is |
|---|---|---|---|---|---|
| **Tool** | 12 | 1 → 3 | 3 tool slots | Blue | An active device beside the fighter that acts on its own timer |
| **Perk** | 18 | 1 → 3 | 3 perk slots | Green | A passive attribute boost |
| **Evolution** | 12 | — | replaces its tool | Gold | Upgraded tool. Needs the tool at level 3 plus its paired perk; offered in golden drafts only |
| **Signature** | 7 class + 60 job | 1 | no slot, max 2 per side | Purple | Kit-specific card for a class or job on your team |
| **Bonus** | 6 | — | no slot, instant | Paper | One-time effect; fills offers when nothing else is valid |

That is **115 cards** (12 + 18 + 12 + 67 + 6), against today's 132. The 30 new signatures for the S and SR heroes are why the total is still large.

**Build space per match:** 9 picks (2 before the fight, 7 during it). Maxing everything needs 18 level picks plus evolutions, so every match forces a choice between going deep (evolve one or two tools) and going wide (many level-1 cards).

---

## 2. Match flow and draft logic

### 2.1 Schedule (default Gacha: ×4.5 HP, 2:30 limit, overtime from 1:40)

The schedule is **front-loaded**: most of a build is chosen by 0:50, and the second half of the match is about using it. A match averages about 2:00 of combat, so anything that only arrives at 2:00 would matter in about half of matches at best.

| Pick # | When | Draft type | Pauses? | Content rule |
|---|---|---|---|---|
| 0 | Pre-fight | **Opening: tool** | Yes (pre-fight) | 3 different **Tools**, level 1. Every side starts with one active. |
| 1 | Pre-fight | **Opening: perk** | Yes (pre-fight) | 3 different **Perks**, level 1. In half of drafts (seeded) one of them is the **paired perk of the tool just picked**. Guaranteeing it made evolution automatic for planned drafters in simulation (§2.8). |
| 2 | 0:12 | Live | No | Mixed (see 2.3) |
| 3 | 0:24 | Live | No | Mixed |
| 4 | 0:36 | Live | No | Mixed |
| 5 | 0:50 | **Golden** | Yes | Evolution if eligible, otherwise the missing piece (2.4) |
| 6 | 1:10 | Live | No | Mixed |
| 7 | 1:30 | **Golden** | Yes | Evolution if eligible, otherwise level-ups and a Bonus card |
| 8 | 1:55 | Live | No | Mixed (overtime is already running from 1:40) |

- The schedule replaces `surgeEvery` for new Gacha matches: `GACHA.schedule = [0, 0, 12, 24, 36, 50, 70, 90, 115]` (combat seconds) and `GACHA.goldenPicks = [5, 7]`. Story levels can supply their own schedule ("power surge" levels keep a pick every 10 s). Legacy replays keep `surgeEvery = 15`.
- If a match ends early, the remaining picks don't happen.
- **The fight only stops 2 times** (the two golden drafts), instead of about 9 times today. Live drafts happen while the fight keeps going (2.7).
- Golden drafts get a gold banner, a different chime and a 3-second "Golden draft!" HUD warning before they start. The HUD also shows a countdown to the next golden draft.

### 2.2 Loadout rules

- **3 Tool slots, 3 Perk slots** per side. Signatures and Bonus cards take no slot.
- Picking a card you already own **raises its level** (max 3) instead of adding a copy.
- **Evolution:** when a tool is level 3 **and** its paired perk is owned (any level), that tool is *evolution-ready*. Its evolution can be offered in the next golden draft. Taking it replaces the tool in the same slot. The perk stays.
- **No golden draft left** (e.g. the tool reached level 3 after pick 7 at 1:30): no evolution this match. That's intended: the timing is visible and plannable.
- **Fastest evolution path:** tool at the opening (Lv1) → paired perk at the second opening pick → tool level-ups at 0:12 and 0:24 (or 0:36) → evolution at the 0:50 golden draft. That leaves about 1:10 of evolved fighting in an average match.
- **Signature cap:** at most **2 Signatures per side** per match, at most 1 offered per draft.
- **Tag Team:** loadouts are per team, as today. Each fighter gets its own copy of each device, but device output is scaled by `TAG_TOOL = 0.6`, so two copies give about 120% of one duel device.
- **Battle Royale:** loadouts are per player. Devices target the nearest living rival.

### 2.3 Offer generation (normal drafts)

`offersFor(seed, team, pick, reroll, jobs, loadout, format)` where `loadout = { id: level }`.

1. Build the **candidate list**:
   - `newTool`: unowned tools, if a tool slot is free.
   - `newPerk`: unowned perks, if a perk slot is free.
   - `levelUp`: owned tools and perks below level 3.
   - `signature`: eligible signatures (class or job on the team, not owned, cap not reached).
   - `bonus`: only if fewer than 3 cards came from the other groups.
2. Fill **3 offers** using per-pick group weights (seeded `Rng(mix(seed, team, pick, attempt))`):

| Group | Live picks 2–4 | Live picks 6 and 8 |
|---|---|---|
| newTool | 25 | 15 |
| newPerk | 25 | 15 |
| levelUp | 40 | 50 |
| signature | 10 | 20 |

3. **Guarantees:**
   - In every live draft, if anything owned can level up, **at least one offer is a level-up**.
   - Never two offers of the same card.
   - At most 1 signature per draft.
4. **Pairing nudge:** a level-up for a tool whose paired perk you already own (or the paired perk for a tool you own) gets ×1.5 weight. This makes evolutions reachable without being guaranteed.
5. **Rerolls:** 2 per opening or golden draft, and **1 per live draft** (there's less time to read). A reroll avoids the previous three offers when the pool allows it.

### 2.4 Offer generation (golden drafts)

1. Slot 1: an **Evolution** the side qualifies for. If it qualifies for two, slot 2 is the other one.
2. Remaining slots: level-ups (preferring tools one level from 3), then signatures, then bonus.
3. **Rerolls never remove an evolution or a missing piece** offered in a golden draft. Only the other slots re-roll.
4. **Catch-up (missing piece).** This is for casual players: in simulation a random picker almost never evolves (§2.8). At the 0:50 golden draft, a side with no evolution ready is offered, in slot 1 and pinned, the **single card that gets its closest tool nearest to evolving**:
   - tool at Lv3 without its perk → the paired perk;
   - tool at Lv2 with its perk → that tool's level-up;
   - otherwise → a level-up for the highest-level tool.

   Slot 1 carries a "Ready for the 1:30 golden draft" note whenever taking it would make that tool evolution-ready. The other two slots are normal level-ups or signatures.
5. At the **last** golden draft (1:30), a side that qualifies for nothing gets level-ups plus a guaranteed Bonus card. A missing piece would come too late to matter.

### 2.5 Fairness

- The old shared rarity roll is removed. Fairness now comes from **identical structure** for every side: same schedule, same slot counts, same golden picks, same weights. The cards themselves differ per side, as they do today.
- Within a family, cards are balanced to a narrow band (§9). Evolutions are the only big jump, and both sides can plan for them.

### 2.6 CPU drafting

The CPU picks deterministically from `Rng(mix(seed, team, pick, 77))`, with a priority instead of today's pure random:

1. Evolution.
2. A level-up on a tool that is one step from evolution-ready.
3. The paired perk of an owned level-2+ tool.
4. A Signature.
5. Otherwise a weighted random among the remaining offers.

Easy Story CPUs skip steps 2–3 (`cpuDraftSkill: 'random' | 'smart'`). The CPU never rerolls.

### 2.7 Live drafts (no pause)

Today every draft freezes the fight. Nine drafts at up to 12 s each add roughly a minute of stoppage to a 150 s match. Live drafts keep the fight running:

- **Announce:** at the draft time T, three compact cards slide in (landscape: bottom-centre over the arena edge; phone: above the fight controls, under `--arena-bottom`). The fight continues at full speed.
- **Choose window:** 6 seconds, with a ring timer. Tapping a card selects it. 1 reroll.
- **Apply tick:** the pick takes effect at a **fixed tick, T + 6 s**, for every side, whenever it was chosen. This keeps the sim deterministic: replays and PvP apply the card on the same tick, and the pick log stays `{ team, pick, id }`.
- **Default:** a side that hasn't chosen by the deadline gets the CPU smart pick for that offer (seeded, `cpuPick`), and the card shows "Auto-picked".
- **PvP:** the client sends its pick as soon as it's chosen. The room (Worker) closes the window 0.5 s of wall-clock time before the apply tick, writes the pick or the default, and broadcasts. Clients that haven't received a side's pick by the apply tick hold the sim for at most 1.5 s (the same as a network hiccup), then the room's default is used.
- **Manual formats:** the cards sit away from the manual control buttons, and number keys 1–3 pick on desktop.
- **Royale:** each living player gets a live draft at the same T.
- **Opening and golden drafts still pause** (pre-fight, 0:50 and 1:30), because they are the big decisions and deserve full attention.

### 2.8 Timing validation (simulation)

A Monte Carlo of these draft rules (20,000 drafts per row). Match lengths are drawn around today's Gacha average (about 2:00 of combat, 7% time-outs).
- **Planned drafter:** follows the CPU smart priority and uses rerolls.
- **Random drafter:** picks one of three at random, so it's a worst case for casual players.

Real players will land between the two, closer to "planned" with the pairing chips and the evolution-ready glow.

| Schedule | Drafter | Sides that evolve | Evolution active ≥ 20 s | First evolution |
|---|---|---|---|---|
| First draft (every 15 s, golden 1:00 and 2:00) | Planned | 57% | 37% | 29% at 1:00, 28% at 2:00 |
| First draft | Random | 3% | 1% | almost all at 2:00 |
| **Current** (front-loaded, perk opening at 50%, catch-up) | Planned | **88%** | **80%** | 59% at 0:50, 29% at 1:30 |
| **Current** | Random | 8% | 6% | mostly at 1:30 |
| Rejected: perk opening always offers the pair | Planned | 100% | 98% | 97% at 0:50 (evolution becomes automatic) |
| Rejected: evolution at tool Lv2 | Random | 13% | 11% | lowers the goal without fixing timing |

Average evolved time is about 57 s for planned drafters, against 37 s on the first draft. The script is kept as `tools/gacha-draft-sim.mjs` in phase 1 and rerun after any schedule change.

### 2.9 Pick log and share links

- A pick log entry stays `{ team, pick, id }`. Level-ups reuse the card id, and evolutions have their own id.
- New share param **`g2=`**, same encoding as `g=` (`team.pick.id,…`).
- **Legacy replays:** keep the old 132 cards in `src/data/cardsLegacy.ts` with the old draft code (`replayGachaLegacy`). `?g=` links decode through it, so old links still replay exactly. New matches always use `g2`.

---

## 3. Tools (12) — active devices, levels 1–3

Device output scales with ATK, `deviceDmg` (new Aug field) and level. Device hits:
- count as **device damage**, not basic or skill damage,
- can crit (using the fighter's crit),
- heal through lifesteal at 50%,
- build rage at 50% of a basic hit,
- are **dodgeable** where marked 🎯 (they use the existing projectile and evasion path).

Devices are **untargetable** and can't be destroyed, except First-Aid Station kits, which rivals can deny. They pause during cutscenes and drafts and keep working in overtime (healing still ×0.4).

Pairings give the perk each tool needs to evolve.

| # | Tool | Attribute | Visual (no sprite change) | Lv1 | Lv2 | Lv3 | Pairs with |
|---|---|---|---|---|---|---|---|
| T1 | **Pursuit Drone** 🎯 | Damage | Small drone hovering behind the fighter's shoulder. Recycle the Drone Operator `sr-drone` art at 70% scale, tinted with the team colour. | Every 4.0 s fires a bolt: 30% ATK | 3.5 s, 38% | 3.0 s, 46% | Steady Hands |
| T2 | **Junction Box** | Damage (area) | Sky strike on the nearest rival. Recycle `fx-rod` and the `junction-box` card art. | Every 7 s: 55% ATK, small knockback | 6 s, 65% | 5 s, 75% | Extension Pole |
| T3 | **Nail Turret** 🎯 | Damage, pressure | Turret set down on the floor where the fighter stands. Reuse the hazard kind `turret` and its sprite. | Every 12 s it deploys for 5 s; volleys of 2 nails at 15% ATK every 1.5 s | 3 nails | 3 nails, 4 volleys, 12% armor-break chance | Sharp Eye |
| T4 | **Orbit Badge** | Defence, block | The fighter's ID badge orbits them. Reuse the `sr-orbit` hazard drawing with the `union-badge` art. | Every 8 s the badge absorbs 35% of the next incoming hit (basic or projectile) | 7 s, 45% | 6 s, 55% | Safety Gear |
| T5 | **Shield Generator** | Shields | A small generator box follows on the floor, with a shield bubble on the fighter. Recycle `aegis`, `load-distributor` and `fx-shield`. | Every 12 s: shield of 5% max HP for 6 s | 7% | 9%, every 10 s | Health Plan |
| T6 | **First-Aid Station** | Sustain, map control | A med kit drops at a random spot on the open floor. Recycle the `first-aid` art and the `sr-remedy` pickup sprite. | Every 12 s a kit spawns. Owner or ally touching it heals 6% max HP. A rival touching it destroys it (denied). | 8%, also cleanses 1 debuff | 10%, kit spawns nearer the owner | Canteen Token |
| T7 | **Thermos Buddy** | Mobility, tempo | A floating thermos that follows the fighter. Recycle the `hot-coffee` art. | Every 10 s: Haste 2 s (+speed) and 2% heal | Haste 2.5 s, 3% | Haste 3 s, 4%, +10% attack speed while hasted | Running Shoes |
| T8 | **Caution Tape** | Crowd control | A yellow tape ring on the floor under the nearest rival. Reuse the hazard kind `zone` with new tape art. | Every 12 s, a 3-second zone that slows rivals inside by 20% | 25% | 30%, zone 20% larger | Grip Tape |
| T9 | **Wet Floor Sign** | Control, knockback | A sign on the floor; rivals that bounce through it get **Wet**. New small sign sprite. | A sign is placed every 12 s and lasts 6 s. Wet 3 s: rival takes +12% knockback | +18% | +25%, Wet also slows guard regen by 30% | Heavy Lunch |
| T10 | **Bumper Rail** | Mobility, area | Wall bounces flash a spark rail (FX only). Recycle `soft-bumper` and `pinball-route`. | After a wall bounce: Haste 1 s; next basic hit within 1.5 s deals +15% | Haste 1.5 s, +20% | Haste 2 s, +25%, and the bounce knocks back rivals within 120 px | Light Feet |
| T11 | **Wall Clock** | Cooldowns, tempo | A small floating clock that ticks beside the fighter. Recycle the `minute-hand` art. | Every 10 s: active skill cooldown −1.0 s | −1.5 s | −2.0 s, and every 3rd tick also −1 s off the special's countdown | Punch Card |
| T12 | **Megaphone** | Team, empower | A floating megaphone that "speaks" (emote-style bubble). Recycle the `pep-talk` art. | Every 12 s: Empower 3 s (+10% damage) on self, plus allies in Tag | +13% | +16%, and Empower also grants 10% crowd-control resistance | Rubber Mats |

**Attribute spread:** damage 3 (T1–T3), defence/shields 2 (T4–T5), sustain 1 (T6), mobility/tempo 3 (T7, T10, T11), control 2 (T8, T9), team 1 (T12). That's 3 offensive tools out of 12.

**Timer rule:** no tool or evolution cycles slower than **12 s**, so a tool picked at 1:30 or 1:55 still acts several times before the 2:30 limit.

**Output target:** a level-3 offensive tool should produce **15–20% of the fighter's total damage**. Defensive and utility tools should change win rate by the same amount. Measure this with the new `gachastats` columns (§9).

---

## 4. Perks (18) — passive attributes, levels 1–3

Values are cumulative per level (level 3 is the total, not an extra). They merge into `Aug` like today and stay inside the existing `DRAFT_BUDGETS` caps.

| # | Perk | Attribute | Lv1 | Lv2 | Lv3 | Art (recycled) |
|---|---|---|---|---|---|---|
| P1 | **Overtime Pay** | ATK | +6% | +11% | +15% | `overtime-pay` |
| P2 | **Sharp Eye** | Crit chance | +4% | +7% | +10% | `sharp-eye` |
| P3 | **Steady Hands** | Accuracy | +6 pts | +10 pts | +14 pts, +3% crit | `steady-hands` |
| P4 | **Coffee Break** | Attack speed | +5% | +9% | +12% | `coffee-break` |
| P5 | **Extension Pole** | Reach | +5% | +9% | +12% | `long-reach` |
| P6 | **Hard Hat** | DEF | +6%, +2 flat | +11%, +4 flat | +15%, +6 flat | `hard-hat` |
| P7 | **Welding Screen** | Damage-over-time resistance | −15% | −25% | −35% | `welding-screen` |
| P8 | **Safety Gear** | Block | +5 pts | +9 pts | +12 pts, +20% guard regen | `safety-gear` |
| P9 | **Light Feet** | Evasion | +2 pts | +4 pts | +6 pts | `light-feet` |
| P10 | **Health Plan** | Max HP | +7% | +13% | +18% | `health-plan` |
| P11 | **Canteen Token** | Regeneration | 0.10% max HP/s | 0.18% | 0.25% | `canteen-token` |
| P12 | **Benefit Renewal** | Lifesteal | 2% | 4% | 6% | `benefit-renewal` |
| P13 | **Running Shoes** | Move speed | +5% | +10% | +14% | `running-shoes` |
| P14 | **Heavy Lunch** | Weight (knockback resistance) | +10% | +18% | +25% | `heavy-lunch` |
| P15 | **Minute Hand** | Active cooldown | −5% | −9% | −13% | `minute-hand` → swap with Wall Clock, see §8 |
| P16 | **Punch Card** | Rage gain | +8% | +14% | +20% | `punch-card` |
| P17 | **Rubber Mats** | Crowd-control resistance (shorter CC on you) | −8% | −15% | −22% | `rubber-mats` |
| P18 | **Grip Tape** | Crowd-control power (your statuses last longer) | +10% | +18% | +25% | `grip-break` |

**Attribute spread:** offence 5 (P1–P5), defence 4 (P6–P9), sustain 3 (P10–P12), mobility 2 (P13–P14), tempo 2 (P15–P16), control 2 (P17–P18). Six perks have no pairing (P1, P4, P6, P7, P12, P15) so wide builds stay valid.

**New Aug fields:** `ccPower` (P18), `deviceDmg` (evolutions and signatures), `deviceCd` (cooldown multiplier for devices). `ccPower` multiplies the duration of statuses the fighter applies. It is capped at ×1.4 by the format budget.

---

## 5. Evolutions (12) — golden drafts only

Requirements: the tool at level 3, plus the paired perk at any level. The evolution takes over the tool's slot. Each evolution is a clear step up (about +40–60% of the level-3 tool's value) and gains one new behaviour.

| # | Evolution | From | Visual | Effect |
|---|---|---|---|---|
| E1 | **Escort Squadron** 🎯 | Pursuit Drone + Steady Hands | Two drones flanking the fighter | Two drones; bolts every 3.0 s at 40% ATK each. A target hit by both within 1 s is **Marked** for 3 s (takes +10% damage). |
| E2 | **Power Grid** | Junction Box + Extension Pole | Strike plus an arc line between rivals | Every 5 s: 80% ATK. It chains to a second rival for 50%, or in a duel strikes the same rival again 0.6 s later for 40%. |
| E3 | **Rivet Battery** 🎯 | Nail Turret + Sharp Eye | Turret with a double barrel (painted variant of the turret) | Deploys every 10 s for 6 s, 3 nails per volley. Crits apply **Bleed** for 3 s. |
| E4 | **Security Detail** | Orbit Badge + Safety Gear | Two orbiting badges | Two badges each absorb 55% of a hit, recharging every 6 s. A full absorb grants **Fortify** for 2 s. |
| E5 | **Backup Generator** | Shield Generator + Health Plan | A larger generator with a pulse ring | Every 10 s: shield 11% max HP for 6 s. When the shield breaks it pulses, knocking back nearby rivals and dealing 40% ATK. |
| E6 | **Field Hospital** | First-Aid Station + Canteen Token | A tent-style med station on the floor | The station stays 6 s as a zone. Allies inside heal 2.5% max HP per second and are cleansed once on entry. Once per fight, at 25% HP, the owner is pulled to it and heals 12%. |
| E7 | **Espresso Machine** | Thermos Buddy + Running Shoes | A bigger floating espresso machine | Every 9 s: Haste 3 s, +18% attack speed for 3 s, 4% heal, and removes Slow. |
| E8 | **Lockdown** | Caution Tape + Grip Tape | A tape ring with a stamped "X" centre | Every 11 s the zone **Roots** the rival in the centre for 0.8 s, then slows 30% for 3 s. Root respects super armor and CC resistance. |
| E9 | **Slip Hazard** | Wet Floor Sign + Heavy Lunch | Two signs and a spill | Two signs. Wet rivals take +30% knockback; a wall impact while Wet **Staggers** them and deals 30% ATK. |
| E10 | **Pinball Route** | Bumper Rail + Light Feet | Spark trail on every bounce | Every wall bounce fires a spark at the nearest rival for 35% ATK (max once per second). Haste 2 s, +3% evasion while hasted. |
| E11 | **Overtime Clock** | Wall Clock + Punch Card | A clock with a golden face | Every 9 s: active cooldown −2 s and +8% rage. Once per fight, at the overtime start, the special's countdown resets to ready if rage is full. |
| E12 | **Rally Speaker** | Megaphone + Rubber Mats | Megaphone on a little stand that follows | Every 10 s: Empower 4 s (+18%) to self and allies, and cleanses 1 crowd-control effect from each ally. |

---

## 6. Signatures (67) — class and job cards, no slot

Signatures keep today's idea: a card only your class or job can get, built around its kit. They are level 1 only, take no slot, and a side can own at most **2**. Several now add a *device-style* effect so they feel like part of the new system.

### 6.1 Class signatures (7, kept with light retuning)

| Class | Card | Effect |
|---|---|---|
| Tank | **Bulwark** | +20% DEF, +8 pts block, guard regenerates 50% faster |
| Fighter | **Brawler's Blood** | +10% ATK, 8% lifesteal |
| Assassin | **Backstab** | +35% damage to rivals below 30% HP, +5% crit |
| Mage | **Mana Surge** | Active cooldown −20%, skill damage +15% |
| Marksman | **Eagle Eye** | +15% reach, +8 pts accuracy, device damage +15% |
| Support | **Field Medic** | 0.4% max HP/s regen; skills heal 4% max HP; healing devices +20% |
| Controller | **Mind Games** | Rage +35%, active cooldown −15%, CC power +10% |

### 6.2 Job signatures — 30 standard heroes (kept, existing art)

All 30 existing job cards stay with their current names, art and effects (`JOB_CARDS` in `cards.ts`): Secret Recipe, Fireproof Suit, High Voltage, Night Nurse, Express Lane, Big Catch, Harvest Moon, Reinforced Steel, Mother Lode, Hot Seam, Pressure Washer, Upgrade Kit, Load Bearing, Afterburner, Compound Interest, Fine Service, Sanitizer, Perfect Fit, Fresh Fade, Second Opinion, Unstable Formula, Extra Credit, Overclocked CPU, Tax Return, Objection Sustained, Riot Gear, Battle Hardened, Masterpiece, Standing Ovation, Second Half.

Retune pass only: values move about 10% down where they now stack with levelled perks. `tune:gacha` decides.

### 6.3 Job signatures — 30 S and SR heroes (new)

These heroes have no job card today. Each new card builds on the hero's kit. They don't change the hero sprite, and most reuse the hero's own kit FX or summon art. Starting values are in brackets.

| Hero (tier, role) | Card | Effect |
|---|---|---|
| Train Conductor (S, Controller) | **All Aboard** | Signal Stop's slow lasts +30%; rivals hit by Night Express lose 15% rage |
| Locksmith (S, Assassin) | **Master Key** | Keyhole Step ignores block; +8% crit |
| Architect (S, Controller) | **Load Path** | Architect walls last +2 s and have +30% HP |
| Lighthouse Keeper (S, Marksman) | **Fog Signal** | Beam hits Blind for 1 s; +10% reach |
| Florist (S, Support) | **Perennial** | Greenhouse Bed heals +25%; regen 0.2% max HP/s |
| Customs Inspector (S, Tank) | **Duty Free** | Return to Sender reflects +15%; +10% DEF |
| Photographer (S, Mage) | **Golden Hour** | Fill Flash Blind +0.5 s; skill damage +12% |
| Glassblower (S, Mage) | **Tempered Glass** | Glass Bead shards +1; start each draft round with a 5% shield |
| Choreographer (S, Assassin) | **Encore Bow** | After Cross Step, Haste 2 s; retain 20% rage after the special |
| Clockmaker (S, Controller) | **Mainspring** | Device cooldowns −12%; active cooldown −10% |
| Perfumer (S, Support) | **Top Note** | Sillage also heals allies 3% max HP; CC power +10% |
| Cartographer (S, Controller) | **Legend Key** | Plot Boundary zone +20% size; +8% move speed |
| Sound Engineer (S, Mage) | **Gain Staging** | Feedback Loop +20% damage; Phase Cancel silences 0.3 s longer |
| Jeweler (S, Assassin) | **Flawless** | Crits deal +25% crit damage; Gemcut Dash cooldown −15% |
| Pastry Sculptor (S, Tank) | **Fondant Layer** | Sugar Shell shield +25%; +8% max HP |
| Blacksmith (SR, Fighter) | **Tempered Edge** | Blade forms last +2 s; Masterwork Quench +15% |
| Stage Magician (SR, Mage) | **Second Act** | Form duration +2 s; each new form grants Haste 1.5 s |
| Drone Operator (SR, Marksman) | **Spare Rotor** | Max drones 3; drone bolts +10%. Stacks with Pursuit Drone: the tool drone counts separately. |
| Puppeteer (SR, Controller) | **Reinforced Strings** | Puppets +35% HP; Final Act warning radius +10% |
| Observatory Keeper (SR, Marksman) | **Clear Skies** | Max stars 4; Falling Star core lasts +2 s |
| Paleontologist (SR, Mage) | **Field Season** | Unearth fossils +1; Fossil Stampede +15% |
| Meteorologist (SR, Controller) | **Front Line** | Weather zones last +2 s; CC power +12% |
| Royal Guard (SR, Tank) | **Standard Bearer** | While mounted +15% DEF; Royal Charge knockback +20% |
| Astronaut (SR, Fighter) | **Tether Line** | Gravity Flip cooldown −15%; +15% weight for 2 s after landing |
| Boxer (SR, Fighter) | **Corner Man** | Slip Counter window +0.1 s; once at 30% HP heal 10% |
| Animal Trainer (SR, Fighter) | **Good Boy** | Companion attacks +20%; +6% move speed |
| X-Ray Technician (SR, Marksman) | **Contrast Dye** | Full Exposure marks for +1.5 s; +8 pts accuracy |
| Priest (SR, Support) | **Sanctuary** | Vigil heals +20% and cleanses 1 debuff; healing ×0.4 in overtime becomes ×0.5 for this side |
| Pharmacist (SR, Controller) | **Extended Release** | Status durations +15%; Compound Reaction +15% |
| Author (SR, Mage) | **Plot Twist** | Rough Draft cooldown −15%; Final Chapter +15% |

*(Kit names come from `src/data/premium.ts`. The implementer adds any needed hook flags to the kit code, e.g. `aug.sig.droneMax`, and keeps the effects inside the kit's existing systems.)*

---

## 7. Bonus cards (6) — instant, no slot

Offered only to fill a draft when there aren't enough valid cards (all slots full and maxed, or nothing eligible), and as the guaranteed card in a golden draft with no evolution.

| Card | Effect | Art (recycled) |
|---|---|---|
| **Donut Box** | Heal 12% max HP now | `canteen-token` recolour |
| **Payday** | +30% rage now | `hazard-pay` |
| **Fresh Start** | Cleanse all debuffs, 2 s CC immunity | `second-wind` |
| **Spare Parts** | All devices fire immediately (timers reset) | `upgrade-kit` |
| **Pep Rally** | Empower 5 s (+15%), allies too | `pep-talk` |
| **Safety Briefing** | Shield 12% max HP for 8 s | `fx-shield` |

---

## 8. Art plan

### 8.1 Recycling map (card icons)

All 18 perks, all 37 existing signatures and all 6 bonus cards **reuse existing illustrations** (names in the tables above). Tool card icons reuse:

| Tool | Icon source |
|---|---|
| Pursuit Drone | Drone Operator `sr-drone` asset, recropped |
| Junction Box | `junction-box` |
| Nail Turret | **new** |
| Orbit Badge | `union-badge` |
| Shield Generator | `load-distributor` |
| First-Aid Station | `first-aid` |
| Thermos Buddy | `hot-coffee` |
| Caution Tape | **new** (or `incident-form` as a placeholder) |
| Wet Floor Sign | **new** |
| Bumper Rail | `soft-bumper` |
| Wall Clock | `minute-hand` (Minute Hand perk then uses `fast-learner` or `overclock`) |
| Megaphone | `pep-talk` (Pep Rally bonus then uses `follow-through`) |

### 8.2 New art required

| Asset | Count | Notes |
|---|---|---|
| Tool card icons | 3 | Nail Turret, Caution Tape, Wet Floor Sign |
| Evolution card icons | 12 | Painted gold-frame variants. Each must read as an upgrade of its tool icon. |
| S/SR signature icons | 30 | One per new signature; a crop of the hero's own kit or skill art is acceptable as a placeholder |
| In-arena device sprites | 7 new + 5 recycled | New: thermos, wall clock, megaphone, generator box, wet-floor sign, med kit, caution tape ring. Recycled: drone (`sr-drone`), orbit (`sr-orbit`), turret (`turret` hazard), med pickup (`sr-remedy`), strike (`fx-rod`). |
| Device level sprites (Lv2, Lv3) | 24 | Two upgraded looks per tool (§8.3). Built as layered add-ons on the Lv1 sprite wherever possible. |
| Evolution device sprites | 12 | The fourth and coolest look per tool (§8.3); paint new only where the shape changes (Field Hospital tent, Rally Speaker stand) |
| Frames | 5 | Tool (blue), Perk (green), Evolution (gold, animated shine), Signature (purple), Bonus (paper) |
| Star pips | 1 sheet | Empty, filled and evolution-ready (glowing) |
| FX | as needed | Golden draft banner, evolution burst, device spawn puff |

All new art follows the existing ink-and-paper workplace style (`art/PROMPTS_CARDS.md`) and goes through `tools/art/process.ts`.

**Device sprite rules:**
- Sprites are about 28–40 px at 1080p landscape, scaled with the arena.
- They follow the fighter with a short lag (lerp 0.15).
- They are drawn **behind** the fighter, never over the face.
- They respect the reduced-motion and effects settings.
- No device is ever attached to the fighter rig.

### 8.3 Devices evolve visually with their level

**Rule:** every tool has **4 in-game looks**: Lv1 → Lv2 → Lv3 → Evolution. Each step must read as clearly cooler from across the arena, not just a tint. The card icon follows the same 4 steps (icon variant plus star pips), so the draft card always shows what the device will look like after the pick.

**Escalation ladder** (applies to every tool, keeps the 4 looks consistent):

| Level | Shape | Material and colour | Motion and FX | Size |
|---|---|---|---|---|
| Lv1 | Basic, plain workplace object | Paper, ink, muted team tint | Idle bob only | 100% |
| Lv2 | Adds one part (antenna, second lens, handle, light) | Brighter team colour, metal trim | Idle loop plus a small charge-up glow before it fires | 110% |
| Lv3 | Adds a second part and a "pro" detail (stripes, rivets, gauge) | Full team colour, polished metal, small emissive light | Charge-up ring, stronger fire FX, faint trail | 120% |
| Evolution | New silhouette (doubled unit, larger frame, extra piece) | Gold trim and gold ink outline, animated shine | Unique idle loop, signature fire FX, sparkle particles, evolution burst when it appears | 130% (still ≤ 48 px at 1080p and behind the fighter) |

**Per-tool looks:**

| Tool | Lv1 | Lv2 | Lv3 | Evolution |
|---|---|---|---|---|
| Pursuit Drone | Small single-rotor drone (recycled `sr-drone`, 70%) | Twin rotors, blinking light | Quad rotors, side stripes, targeting laser dot | **Escort Squadron**: two gold-trimmed drones flanking the fighter in formation |
| Junction Box | Grey breaker box icon floating above the fighter; thin strike | Box with a warning sticker; brighter bolt | Box with sparking cables; forked bolt and a scorch mark on the floor | **Power Grid**: gold-trimmed substation box; the bolt arcs between rivals with a crackling line |
| Nail Turret | Small tripod turret | Taller tripod, ammo box | Armoured shield plate, rotating barrel | **Rivet Battery**: double barrel, gold rivets, muzzle flash ring |
| Orbit Badge | One paper ID badge orbiting | Laminated badge with lanyard trail | Metal badge with a holo shine | **Security Detail**: two gold badges, and a pulse ring when one absorbs a hit |
| Shield Generator | Small battery box following on the floor | Box with an antenna | Box with a coil and humming glow lines | **Backup Generator**: larger gold-trimmed generator; its bubble shows a hex pattern and it pulses when it breaks |
| First-Aid Station | Plain cardboard med kit on the floor | White kit with a red cross and handle | Metal case with a light that blinks while waiting | **Field Hospital**: small tent with a gold cross and a soft healing ring on the floor |
| Thermos Buddy | Plain thermos | Thermos with a steam puff | Chrome thermos with a gauge and steam trail | **Espresso Machine**: gold-trimmed espresso machine with a cup and swirling steam |
| Caution Tape | Single tape ring | Double tape ring with cones | Tape ring, cones and a flashing light | **Lockdown**: gold-trimmed barrier with a stamped "X" centre that slams down |
| Wet Floor Sign | Folded paper sign | Plastic yellow sign with a puddle | Sign with a flashing light and a bigger puddle | **Slip Hazard**: two gold-trimmed signs and a glossy spill with ripples |
| Bumper Rail | A faint spark on wall bounces | A short spark rail along the wall | A long rail with lights that chase along it | **Pinball Route**: gold rail, with a bright spark that shoots at the rival on every bounce |
| Wall Clock | Small paper clock face | Wooden clock with a pendulum | Brass clock with a glowing face, and the hands spin when it ticks | **Overtime Clock**: gold clock with a glowing face, a chime ring on each tick and a burst at the overtime start |
| Megaphone | Paper cone megaphone | Plastic megaphone with a speech bubble | Metal megaphone with sound rings | **Rally Speaker**: gold speaker on a small stand with big sound rings and a banner |

**Moments:**
- **Level-up:** a 0.4-second "upgrade" puff (spark, then the new sprite pops in), plus a quick ★ pip burst over the device. It plays when the pick resolves, before combat resumes.
- **Evolution:** a 0.8-second transformation. The old device spins, flashes gold and is replaced, with the gold burst FX and a short "EVOLVED!" text stamp. Under reduced motion it's a simple crossfade.

**Building it (recycle first):**
- Lv2 and Lv3 are **layered add-ons** (antenna, rotor, light, trim) drawn over the Lv1 sprite and listed per tool in `tools/art/process.ts`, not 24 full repaints. Repaint fully only when the silhouette changes.
- Recolour layers use the team colour (`f.def.accent`), so one sprite works for Blue and Red.
- The animated shine and sparkles on evolutions are shared FX (`fx-epic`, the existing pick burst), not per-sprite animation.
- Perks have no in-arena sprite. Their level shows only on the card and in the HUD slot (star pips), which keeps the arena readable.

**Readability:** each level must be distinguishable at phone size (390×844) in a screenshot test. Effects settings "Reduced" keeps the shapes but drops particles and trails.

---

## 9. Balance targets and tooling

| Metric | Target |
|---|---|
| Average Gacha match length | 2:00 ± 0:15 of combat |
| Time-outs | ≤ 8% |
| Win rate per Tool or Perk (owned vs not) | 46–55% |
| Win rate per Evolution | 55–60% (it's the payoff) |
| Evolution-built side vs no-evolution side | ≤ 60% |
| Share of evolved builds per match | 40–70% of real players' sides evolve at least once (simulation bounds: planned 88%, random 8%; see §2.8) |
| Evolution timing | At least half of the evolutions arrive at the 0:50 golden draft |
| Mid-fight stoppage | 2 pauses (golden drafts) per match; no pause for live drafts |
| Device share of total damage (offensive tool at level 3) | 15–20% |
| Signature win rates | 48–56% |
| Per-job Gacha win rate spread | Same as today's band after `tune:gacha` |

**Tooling changes:**
- `npm run gachastats`: add columns for per-family win rate, evolution rate, device damage share, average level per slot, slot fill rate, and how often Bonus cards fill.
- `npm run tune:gacha`: rerun after the data lands (half 1v1, half 2v2, as today).
- New `npm run cardstats -- 4000`: per-card pick rate (CPU smart) and owned win rate, flagging outliers outside the target band.

---

## 10. Code changes

| Area | File | Change |
|---|---|---|
| Card data | `src/data/cards.ts` | New types: `family: 'tool'\|'perk'\|'evolution'\|'signature'\|'bonus'`, `levels: Partial<Aug>[]` (perks), `tool?: ToolSpec` (device id + per-level numbers), `evolves?: { tool: string; perk: string }`. Replace `CARDS`, `CLASS_CARDS` and `JOB_CARDS` with `TOOLS`, `PERKS`, `EVOLUTIONS`, `SIGNATURES` and `BONUS`. Remove `PICK_ODDS` and the rarity roll. Add `GACHA.schedule = [0, 0, 12, 24, 36, 50, 70, 90, 115]`, `GACHA.goldenPicks = [5, 7]`, `GACHA.liveWindow = 6`, `GACHA.liveRerolls = 1`, `GACHA.openingPairChance = 0.5`, `slots: { tool: 3, perk: 3 }`, `signatureCap: 2`. |
| Legacy | `src/data/cardsLegacy.ts` (new) | Today's 132 cards and draft code, frozen, used only by `?g=` replays |
| Expansion | `src/data/cardsExpansion.ts` | Retire. Its themes are folded into perks and bonus cards; keep a copy in legacy for old replays. |
| Aug merge | `augOf()` | Takes a `loadout` (`id → level`) and applies `levels[level-1]`. New fields `deviceDmg`, `deviceCd`, `ccPower`. Format budgets cover the new fields. |
| Draft | `src/modes/gacha.ts` | `offersFor()` with candidate groups, weights, guarantees, the opening perk pick (paired perk in half of drafts), golden drafts, the missing-piece catch-up and evolution eligibility. `cpuPick()` gets the smart priority. Add `loadoutOf(picks, team)`, `evolutionReady(loadout)`. `runGacha` and `replayGacha` are updated; `replayGachaLegacy` is added. |
| Sim | `src/sim/tools.ts` (new) | `Device` state per fighter `{ id, level, timer, hazardIds }`, and `tickDevices(sim, f, dt)`. Each tool is a small module using the existing `Hazard` kinds (`pursuit-drone`, `sr-orbit`, `turret`, `zone`) plus new kinds: `med-kit`, `wet-sign`, `device-follow` (visual-only follower). Damage goes through `skillHit` with a `source: 'device'` flag. |
| Sim | `src/sim/sim.ts` | Drafts follow `schedule`: opening and golden picks set `paused` as today; live picks emit a `draft` event at T and apply the chosen card at the fixed tick T + `liveWindow` without pausing (`addCard` at that tick). Call `tickDevices` in the step. Pause devices while `paused`. Apply `ccPower` in `applyStatus`. Apply `deviceDmg` and the device lifesteal and rage factors. Handle the Orbit Badge absorb in the damage pipeline (before block). Add the Wet-knockback multiplier. Add `card`/`device` events for FX. Checkpoint device state with combat state. |
| Types | `src/sim/types.ts` | New hazard kinds, `Device`, event `{ type: 'device'; a; id; kind }` |
| Render | `src/render/fx.ts`, `scene.ts`, `fighterView.ts` | Device follower sprites (drawn behind the fighter), floor device sprites, golden draft banner, evolution burst. No changes to fighter rigs. |
| UI | `src/ui/cards.ts`, `cards.css` | Card face: family frame, star pips, "Pairs with ▸ X" chip, "Evolution ready" glow. Draft overlay: **loadout tray** (3 tool + 3 perk slots with stars, paired lines, signature count), golden draft styling, reroll lock on evolutions. |
| Live draft UI | `src/ui/cards.ts` (new `LiveDraftTray`) | Three compact cards plus a 6-second ring timer while the fight runs. Tap or keys 1–3 to choose, 1 reroll, "Auto-picked" state. Placed above the fight controls on phones. |
| PvP live picks | `src/game.ts`, `src/net/*`, Worker | The room closes each live window 0.5 s before the apply tick, writes the pick or the smart default and broadcasts. Clients hold at most 1.5 s at the apply tick waiting for it. |
| HUD | `src/ui/hud.ts`, `battleHud.css` | The card strip becomes 6 slot icons with stars, plus signature chips. Tapping a slot shows its detail. |
| Library | `src/ui/menu.ts` | "Cards" tab in the hero library: families, every card with levels, and an Evolution book showing the pairs. |
| Story | `src/modes/story.ts` | Boss twist: bosses start with a pre-built loadout (e.g. Shield Generator 3 + Health Plan), and late bosses start evolved. "Power surge" levels keep picks every 10 s. |
| Share | `src/game.ts` | `g2=` param; `g=` goes through legacy |
| PvP | `src/net/*`, Worker | No protocol change (picks only). **Rules fingerprint changes**, so run `npm run pvp:version`, then redeploy the Worker together with the frontend. |

---

## 11. UI and UX details

- **Card face (draft):** icon at top, name, family stamp (TOOL / PERK / EVOLUTION / SIGNATURE / BONUS), level stars (☆☆☆ → ★★☆), a one-line simple text and, with "detailed" on, exact numbers for the *next* level ("Lv2 → 3.5 s, 38%"). Tools and perks show "Pairs with ▸ [icon] Name". When the pair is complete, the stamp reads "EVOLUTION READY · next golden draft 0:50" (or 1:30).
- **Loadout tray:** under the three cards. Shows 6 slot squares with stars, faint pairing lines, and a countdown to the next golden draft. Full slots grey out "new" offers before the reroll is spent.
- **Golden draft:** gold banner, cards deal in with a shine, and the evolution card is pinned with a lock icon on reroll.
- **HUD:** the 6 slots in the existing card strip position. Devices that are about to fire show a small radial timer on their slot icon (only with "detailed" on).
- **Accessibility:** family is never shown by colour alone (stamp text plus frame shape). Star pips have an aria-label ("Level 2 of 3"). Device FX respect reduced motion.
- **Phone layout:** cards stay at their current size. The tray collapses to one row of 6 icons, and tapping the tray opens the full loadout sheet. Run the 7-viewport truncation check afterwards (`docs/UI_AUDIT.md` method).
- **First-time tips:** a single 3-step coach mark on the first new Gacha match: "Tools act on their own", "Pick a card again to level it", "Tool Lv3 + its paired perk = Evolution at the golden draft (0:50 and 1:30)", and on the first live draft: "The fight keeps going: pick within 6 seconds".

---

## 12. Migration of the old cards

| Old group | Count | Becomes |
|---|---|---|
| Common general (Overtime Pay, Hard Hat, Health Plan, Coffee Break, Running Shoes, Extension Pole, Steady Hands, Light Feet, Safety Gear, Sharp Eye, Heavy Lunch, …) | 15 | Most become the **18 perks** (levelled); duplicates are folded |
| Rare / epic general (Lightning Rod, Aegis, Chain Reaction, Phoenix, Golden Parachute, Encore, Glass Cannon, Giant Mode, …) | 30 | Procs become **tools** (Lightning Rod → Junction Box, Aegis → Shield Generator, Chain Reaction → Power Grid behaviour). Once-per-fight saves move into Field Hospital, Boxer and Doctor signatures. **Phoenix, Glass Cannon and Giant Mode retire** (too swingy, or they change the fighter's size). |
| Class cards | 7 | Kept as class signatures |
| Job cards | 30 | Kept as job signatures |
| Expansion cards | 50 | Retired. Their best ideas are folded into perks (Rubber Mats, Welding Screen, Punch Card, Canteen Token, Benefit Renewal) and bonus cards. |
| **Old replays** | — | Still replay through `cardsLegacy.ts` and `?g=` |

Giant Mode is retired specifically because it changes the fighter's size, which goes against ground rule 2.

---

## 13. Tests (`tests/gacha.test.ts` and new `tests/gachaRevamp.test.ts`)

1. **Catalog counts:** 12 tools, 18 perks, 12 evolutions, 67 signatures, 6 bonus. Every tool has exactly one evolution, and every evolution's tool and perk exist.
2. **Attribute spread:** offensive tools ≤ 3, offensive perks ≤ 5.
3. **Slots and levels:** at most 3 tools and 3 perks; a repeat pick raises the level; level never exceeds 3; signatures are capped at 2.
4. **Opening draft:** 3 distinct level-1 tools.
5. **Guarantees:** every live draft has at least one level-up when one is possible; no duplicate offers; at most 1 signature per draft.
6. **Golden draft:** offers an evolution exactly when one is eligible; rerolls keep it; no evolution outside golden picks; at 0:50 a side with nothing ready gets the missing piece pinned in slot 1; at 1:30 it gets a Bonus card instead.
7. **Schedule and live drafts:** picks happen at the schedule's seconds; only opening and golden drafts pause; a live pick applies on tick T + 6 s whether chosen early or late; a missed live pick gets the smart default; PvP clients apply live picks on the same tick.
8. **Opening:** pick 0 offers 3 tools; pick 1 offers 3 perks and contains the paired perk in about 50% of seeds (checked across 10,000 seeds).
9. **Timers:** no tool or evolution period exceeds 12 s.
10. **Determinism:** the same seed and pick log give the same offers, loadout and match result; `runGacha` → `replayGacha` round-trips.
11. **Legacy:** a recorded `?g=` log from the current build replays to the same winner and HP through `cardsLegacy`.
12. **Sim:** each tool fires on its timer at each level; devices pause during opening and golden drafts and keep running during live drafts; Orbit Badge absorb happens before block; `ccPower` lengthens statuses within the budget cap; Tag device output uses the 0.6 factor.
13. **Device looks:** each tool resolves a distinct sprite key for Lv1, Lv2, Lv3 and Evolution; a level-up or evolution emits a `device` event that triggers the upgrade FX; replays show the same looks at the same moments.
14. **No rig changes:** a static check that no card references fighter skin, rig or size fields (`sizeMul` stays 1 for every new card).
15. **UI:** the draft overlay and HUD render 6 slots, stars and the golden banner at all 7 audit viewports with zero truncation.

---

## 14. Rollout phases

| Phase | Work | Done when |
|---|---|---|
| 1 | Draft simulation script `tools/gacha-draft-sim.mjs`, data model, `augOf` with levels, perks (P1–P18), slots, new offer logic, legacy freeze, `g2` | Tests 1–8 pass; old links replay |
| 2 | Tools T1–T12 in `src/sim/tools.ts` using recycled sprites and placeholders | Each tool visible and firing; test 9 passes |
| 3 | Evolutions E1–E12, golden drafts, missing-piece catch-up, live drafts (sim, UI, PvP), CPU smart picks | Golden and live drafts work in Duel, Tag and Royale; the draft simulation matches §2.8 |
| 4 | Signatures: retune the 37, add 30 for S/SR heroes | All 60 heroes have a signature |
| 5 | UI: card faces, loadout tray, HUD slots, library Cards tab, coach marks | Truncation check at 7 viewports passes |
| 6 | Art: 3 tool icons, 12 evolution icons, 30 signature icons, 7 device sprites, Lv2/Lv3 add-on layers for all 12 tools, 12 evolution device sprites, level-up and evolution FX, frames, pips | Manifest updated; every tool shows 4 distinct looks; no placeholder glyphs left |
| 7 | Balance: `tune:gacha`, `gachastats`, `cardstats` until §9 targets hold | Targets met at 4,000 matches |
| 8 | Ship: `npm run pvp:version`, Worker redeploy, frontend deploy, update `docs/HANDOFF.md` §5.6–5.7 | Live PvP Gacha room works on two browsers |

---

## 15. Open questions (sensible defaults chosen; change them if needed)

1. Golden drafts at **0:50 and 1:30** with live drafts in between (default, validated in §2.8), vs pausing every draft as today.
2. **Two** signatures per side (default) vs one.
3. Tag shares one loadout per team (default, matches today) vs one per fighter.
4. Old Gacha links keep replaying through legacy code (default) vs dropping them.
5. CPU "smart" drafting on Normal and Hard Story (default), "random" on Easy.
