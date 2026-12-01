# Gacha card audit: visibility and impact

_2026-12-01. Covers the 12 Tools, 18 Perks and 12 Evolutions in `src/data/cardFamilies.ts`, plus notes on
Signatures and Bonus cards. Goal: every card should be **visible** on screen and **felt** in the fight._

## Status (2026-12-02)

Steps 1 and 2 of the suggested order are done. The dead cards now work as behaviours you can see, each
with its own callout, and land in the new balance target. Re-measured with the same mirror test (60
matches, level 3):

| Card | Before | After | Now does |
|---|---|---|---|
| Caution Tape | +1 | +16 | Tapes off the area around a rival; crossing the tape Roots and deals 45–70% ATK, the area slows 40%. |
| Wet Floor Sign | −1 | +15 | A sign beside the rival; stepping on it knocks them down 0.5–0.9 s, deals 40–60% ATK and Wets. |
| Wall Clock | +3 | +26 | Time Stop: freezes the nearest rival 0.6–1 s, then the clock strikes for 50–80% ATK. |
| Megaphone | +1 | +16 | A shout: 45% ATK, knockback and Weaken 20–30% on rivals nearby; your side +20–30% damage. |
| Sharp Eye | +0 | +15 | Every 5th/4th/3rd connecting basic attack is a 2.5× weak-spot crit. |
| Hard Hat | +4 | +21 | The first hit every 5/4/3 s deals 70% less ("CLANG"). |
| Light Feet | +4 | +17 | Every 5th/4th/3rd basic attack aimed at you is dodged. |
| Running Shoes | −2 | +20 | Every 8/6/5 s, dash at the rival with Haste; the next basic hit deals +50%. |
| Minute Hand | +1 | +17 | −6–10% active cooldown, and a 30–50% chance the active is ready again 1 s later. |
| Punch Card | −3 | +17 | +12–22 rage every 6 s; after a special, +25% damage for 5 s. |
| Rubber Mats | +1 | +17 | Every 12/10/8 s, shrug off the next flinch or crowd control, with Haste and a 2% heal. |
| Grip Tape | +3 | +12 | +10–25% crowd-control duration, and your stuns, roots and slows also hit for 50–100% ATK. Its value depends on the hero's own crowd control, which the mirror test can't show. |
| Lockdown | +1 | +33 | Wide tape cage every 8 s: Root 1.4 s and 80% ATK. |
| Slip Hazard | +20 | +35 | Two signs every 8 s: 1.2 s knockdown, 70% ATK, plus the Wet wall-stagger. |
| Overtime Clock | +7 | +42 | Freezes 1.5 s every 8 s, strikes for 100% ATK, +10 rage; +30 rage at overtime. |
| Rally Speaker | +5 | +38 | Shout every 9 s: 60% ATK, big knockback, Weaken 35%; your side +35% and loses one crowd control. |

Untouched cards measured the same as before. Espresso Machine rose from +42 to +50 because its paired
perk, Running Shoes, now works. Still open: step 3 (weak perks such as Overtime Pay, Welding Screen,
Safety Gear, Benefit Renewal and Heavy Lunch; Field Hospital) and step 4 (signatures).

## How impact was measured

`npx tsx tools/cardimpact.ts 60` runs mirror matches: the **same hero on both sides**, Gacha rules (×4.5 HP),
no drafts. Side A holds one card at **level 3** (evolutions: tool Lv3 + paired perk + the evolution); side B
holds nothing. 60 matches per card across random heroes, sides alternated.

- **HP lead** is the main number: A's remaining HP minus B's at the end, in percentage points of max HP.
  The no-card baseline came out at +3 pts and 60% wins, so treat anything under about **±5 pts** as noise.
- In a mirror match even a small edge wins most games, so win rate overstates the impact. In a real match
  each side holds about 8 cards and the rival drafts too, so a single card matters even less than shown here.

## The short version

1. **Half the perks do nothing measurable even at level 3.** 9 of 18 perks are at or below +4 pts. Only
   Canteen Token (+23) is a real swing; the rest sit at +4–12.
2. **Four tools are dead.** Caution Tape, Wet Floor Sign, Wall Clock and Megaphone are indistinguishable from
   holding no card. Their evolutions (Lockdown, Overtime Clock, Rally Speaker) are dead too.
3. **The cards that work are the ones you can't see working.** The three strongest tools are sustain
   (Shield Generator +37, First-Aid Station +36, Thermos Buddy +33): they win fights through small shields
   and heals that read as background numbers.
4. **Nothing names the card when it fires.** Heals show `+12`, shields show `ABSORB 40`, crits show a
   number, but none says which card did it. Devices float beside the hero at about 40 px, a third of the
   hero's height.
5. **The balance target hides cards by design.** The revamp spec (§9) targets 46–55% win rate per Tool or
   Perk, which means "a card barely changes outcomes". That target should change (see the end).

Verdict key: **Dead** under 5 pts · **Weak** 5–12 · **OK** 13–25 · **Strong** over 25.

## Tools

| Tool | Today (Lv3) | Impact | What you see today | Proposal: visible and exaggerated |
|---|---|---|---|---|
| Pursuit Drone | 46% ATK bolt / 3 s | +21 OK | Small drone, bolt | Drone at 64 px. Lv1 one bolt / 3 s, Lv3 **two-bolt burst / 2 s**, each 45% ATK. Bolts leave a teal tracer and a card-icon hit spark. |
| Junction Box | 75% ATK strike / 5 s | +18 OK | Strike | **Lightning from the sky** with a white screen flash and a scorch mark. 80 / 100 / 130% ATK every 6 / 5 / 4 s; Lv3 stuns 0.4 s. |
| Nail Turret | 4 volleys of 3 nails | +19 OK | Floor turret | Bigger turret, **fan of 3 / 4 / 6 nails** that visibly sprays the arena; nails stick in the floor for a second. |
| Orbit Badge | absorbs 55% of a hit / 6 s | +12 Weak | Ring flash | Badge **orbits the hero, always visible**. It **fully blocks** the next hit (100%) every 9 / 8 / 6 s with a CLANG and "🛡 Orbit Badge BLOCKED 140". |
| Shield Generator | 9% HP shield / 10 s | +37 Strong | `ABSORB` numbers | Keep the numbers. Add a **visible dome bubble** that cracks as it absorbs and **shatters** with glass shards when it breaks. |
| First-Aid Station | 10% heal kit / 12 s | +36 Strong | Kit on floor | Keep. Bigger kit with a red-cross beacon light; a "denied!" puff when the rival steals it. |
| Thermos Buddy | Haste, +10% AS, 4% heal / 10 s | +33 Strong | Haste status | Keep. **Steam trail and afterimages** while hasted so you see the speed. |
| Caution Tape | 20–30% slow zone, 3 s | +1 **Dead** | Floor zone | Rework as a **tape fence**: yellow-black tape strung across the floor; a rival who crosses is **Rooted 0.6 / 0.8 / 1 s** and slowed 40% for 3 s. |
| Wet Floor Sign | +12–25% knockback taken | −1 **Dead** | Sign | Rework: a rival who steps on the puddle **slips and falls** (0.5 / 0.7 / 0.9 s knockdown) with a cartoon slip animation, then is Wet. |
| Bumper Rail | wall bounce Haste, +25% next hit | +16 OK | Haste | Spark burst on every wall bounce; the empowered hit glows and lands with a bigger impact frame. |
| Wall Clock | −2 s active cooldown / 10 s | +3 **Dead** | Nothing | Rework as **Time Stop**: every 12 s the rival **freezes 0.5 / 0.75 / 1 s** in grey, with a clock-face overlay and a tick sound. |
| Megaphone | +16% damage 3 s / 12 s | +1 **Dead** | Nothing in 1v1 | Rework as a **shout cone**: soundwave rings knock the rival back and Weaken them (−25% damage) for 3 s; you gain +25% damage for 4 s. |

## Perks

Perks are pure stat bumps, which is why they can't be seen. The fix is to turn each one into a **behaviour
with a tell**: something that happens on a rhythm or a trigger, with its own pop-up.

| Perk | Today (Lv3) | Impact | Proposal: a behaviour with a tell |
|---|---|---|---|
| Overtime Pay | +15% ATK | +7 Weak | **Payday hit**: every 5th / 4th / 3rd basic hit deals +80% with a coin burst and "💰". |
| Sharp Eye | +10 pts crit | +0 **Dead** | **Weak spot**: every 6th / 5th / 4th hit is a guaranteed crit for 2.5× with a big gold number and a hit-stop. |
| Steady Hands | +14 pts accuracy, +3 crit | +10 Weak | **Bullseye**: a reticle locks on; every 5th attack can't miss and ignores block. Merge with Sharp Eye if the pool needs trimming. |
| Coffee Break | +12% attack speed | +12 Weak | +10 / 18 / 25% attack speed **with afterimages and a faster swing trail**. |
| Extension Pole | +12% reach | +11 Weak | +10 / 18 / 25% reach; the weapon trail visibly lengthens. |
| Hard Hat | +15% DEF, +6 flat | +4 **Dead** | **Clang**: the first hit every 5 / 4 / 3 s deals −70% with sparks and "⛑️ CLANG". |
| Welding Screen | −35% damage-over-time taken | +7 Weak | Niche. Rework: **immune to Burn and Bleed** for the first 3 s of each one, with a visor flash. |
| Safety Gear | +12 pts block | +8 Weak | +10 / 18 / 25 pts block, and **blocks reflect 30% damage** with a shield flash. |
| Light Feet | +6 pts evasion | +4 **Dead** | **Sidestep**: every 5th / 4th / 3rd incoming hit is automatically dodged, with an afterimage and "🪶 DODGE". |
| Health Plan | +18% max HP | +12 Weak | +10 / 18 / 25% max HP, shown as a **gold extension on the HP bar** so you can see the extra health. |
| Canteen Token | 0.25% max HP / s | +23 OK | Keep. Show green ticks with the card icon, and a soft green aura while healing. |
| Benefit Renewal | 6% lifesteal | +5 Weak | 6 / 10 / 15% lifesteal with **green orbs flying from the rival back into you**. |
| Running Shoes | +14% move speed | −2 **Dead** | **Dash**: every 8 / 6 / 5 s, dash through the rival in a dust streak; the next hit deals +50%. |
| Heavy Lunch | +25% weight | +8 Weak | Immune to wall Stagger, plus a heavier, planted stance and floor cracks on landing. |
| Minute Hand | −13% active cooldown | +1 **Dead** | **Double take**: 15 / 25 / 35% chance your active **casts twice**, with a clock-hand flash. |
| Punch Card | +20% rage gain | −3 **Dead** | **Clock in**: after each draft, start with +20 / 30 / 40 rage; the rage bar visibly jumps and glows. |
| Rubber Mats | −22% crowd control taken | +1 **Dead** | **Break free**: the first stun, root or slow every 12 / 10 / 8 s is shrugged off with a flash and "BROKE FREE". |
| Grip Tape | +25% outgoing crowd control | +3 **Dead** | Fold into the reworked control tools (Caution Tape, Wet Floor, Wall Clock); or "your crowd control also deals 30% ATK". |

## Evolutions

Measured with the tool at Lv3 plus its paired perk, so compare each with its tool's own number.

| Evolution | Impact | Tool alone | Verdict and proposal |
|---|---|---|---|
| Escort Squadron | +39 | +21 | Strong. Make it a **squadron of 3 large drones** in formation; mark shows as a red target over the rival. |
| Power Grid | +34 | +18 | Strong. Double lightning with a **chained arc** and a bigger screen flash. |
| Rivet Battery | +54 | +19 | Strongest card; ends fights 35 s sooner. Keep the power, add **bleeding nail spray** and a recoil kick. |
| Security Detail | +24 | +12 | OK. Two badges always orbiting; Fortify shows as a stone-skin tint. |
| Backup Generator | +42 | +37 | Barely adds over its tool. Make the **shield break explode** visibly and hit for 80% ATK. |
| Field Hospital | +20 | +36 | **Worse than its tool alone.** Its zone heals the owner less than the kit did. Rework so the station also drops kits, plus the rescue pull. |
| Espresso Machine | +42 | +33 | Strong. Add the steam aura and afterimages. |
| Lockdown | +1 | +1 | **Dead** (inherits Caution Tape). Rework with the tape fence: a box of tape that cages the rival for 1.2 s. |
| Slip Hazard | +20 | −1 | OK only because of the wall-stagger damage. Rework with the slip knockdown. |
| Pinball Route | +36 | +16 | Strong. Neon pinball trail and a bumper "DING" per spark. |
| Overtime Clock | +7 | +3 | **Dead-ish.** Rework as Time Stop Lv4: freezes the rival 1.5 s and fills 30 rage. |
| Rally Speaker | +5 | +1 | **Dead.** Rework as a stadium-speaker shockwave every 8 s: big knockback, Weaken, and a crowd cheer. |

Every evolution should also get a **transformation moment** when it's taken: brief slow motion, the device
grows to full size, a gold ring burst, and its first trigger plays immediately.

## Signatures (not measured individually)

The 67 signatures have the same problem: most are "+15% damage" or "+0.3 s duration" tweaks to a skill. The
gacha stats run (600 matches) can't separate a signature from its hero's own strength, so these weren't
scored. The same rule applies: each signature should **visibly change its skill**. Examples:
- **Spare Rotor:** a third drone that is visibly bigger.
- **Field Season:** an extra fossil that erupts from the ground.
- **Flawless:** crits shatter into gem shards.

## Bonus cards

Instant effects (heal 12%, +30 rage, cleanse, reset devices, +15% damage, 12% shield). They're one-off and
fine as filler. Give each a full-screen 0.5 s flourish when picked so it registers.

## Changes that apply to every card

1. **Card callouts.** When a card fires, show its icon with a short line, e.g. "⛑️ CLANG −98" or
   "💰 PAYDAY 212". Rate-limit to about 1 per card per second, and show none in Royale.
2. **Impact moment after each draft.** As the draft closes, the new card's first trigger plays in 0.6 s of
   slow motion with the camera nudged toward it.
3. **Bigger devices.** Floating devices go from about 40 px to 56–64 px, and evolved ones to about 90 px.
4. **Post-match card report.** For each card: damage, healing, blocks and procs. This teaches players which
   cards work.
5. **New balance target.** Replace "46–55% win rate per card" with **"each card at level 3 is worth
   +15 to +35 HP-lead points in the mirror test"**, and keep evolutions at +35 to +55. Cards then matter,
   and fairness comes from both sides drafting from the same pool. Re-run `npm run tune:gacha` for match
   length and job balance.

## Suggested order

1. Callouts, impact moment, bigger devices and the post-match report. These are render-only, so there's no
   rules change and no Worker redeploy, and they make even today's cards legible.
2. Rework the 9 dead perks and 4 dead tools into behaviours (data and sim change: needs `npm run pvp:version`
   and a Worker redeploy).
3. Retune the weak perks upward and fix Field Hospital, Lockdown, Overtime Clock and Rally Speaker.
4. Signature pass: one visible change per skill.
