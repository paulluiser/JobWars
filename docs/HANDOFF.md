# Job Wars: Handoff Document

_Last updated 2026-12-02. Includes five playable SSR fighters and the revised skill pacing and target rules._

Job Wars is a browser arena game with 65 named fighters: 15 B tier, 15 A tier, 15 S tier, 15 SR tier and five SSR tier (tier ladder B, A, S, SR, SSR, UR). Auto battles
use momentum, wall bounces and job-themed moves. In manual modes players steer, attack and use skills directly.
Gacha adds card drafts to supported formats. Vercel hosts the Vite, PixiJS and TypeScript frontend. Cloudflare
Workers and Durable Objects provide the room service for online play.

This document is the single entry point for whoever picks the project up. Read sections 1–4 first; the rest is
reference.

---

## Contents

1. [Status at a glance](#1-status-at-a-glance)
2. [Getting started](#2-getting-started)
3. [Repository map](#3-repository-map)
4. [Architecture](#4-architecture)
5. [Game logic](#5-game-logic)
6. [Game modes](#6-game-modes)
7. [Balancing](#7-balancing)
8. [Design system](#8-design-system)
9. [Animation and game feel](#9-animation-and-game-feel)
10. [Audio](#10-audio)
11. [Art pipeline](#11-art-pipeline)
12. [Infrastructure and deployment](#12-infrastructure-and-deployment)
13. [Security and privacy](#13-security-and-privacy)
14. [Testing](#14-testing)
15. [Known issues and limitations](#15-known-issues-and-limitations)
16. [What's missing and how to build it](#16-whats-missing-and-how-to-build-it)
17. [Decision log](#17-decision-log)
18. [Conventions](#18-conventions)

---

## 1. Status at a glance

| Area | State |
|---|---|
| Combat simulation | Deterministic 60 Hz steps, 0.8× combat pace, 65 fighter kits, weapon-specific attacks and rage specials. |
| Modes | CPU Duel, Tag Team, Tournament, Manual vs CPU, Story with 24 levels, and 10 online PvP variants. |
| Gacha | Card families (12 tools, 18 perks, 12 evolutions, 72 signatures, 6 bonus) per `docs/gachacardsrevamp.md`. Two opening picks, live drafts that don't pause, golden drafts at 0:50 and 1:30. Devices change look per level. Old `?g=` links replay through the frozen legacy catalog. |
| Online PvP | Cloudflare room service with reconnect, cross-network transport, match chat, emotes and rematch votes. PeerJS fallback supports auto Duel and Tag Team. |
| MMR and ranks | Browser-local Elo for ranked auto Duel and Tag Team. Reports show applied rating movement. |
| Art | 65 fighters, 8 calibrated arenas, 132 illustrated cards, posters, HUD and menu emblems, and 9 illustrated chat emotes. |
| Audio | Oculus Audio Pack 01 SFX (CC BY 4.0) and procedural music. No voice lines. |
| UI | Shared screen frame (full-viewport menus, one header, segmented controls, painted utility icons). Responsive picker with lineup, spotlight and a roster filtered by one Tier/Role pill. Hero tiers B–UR shown as letters over full-bleed avatars. Seeds hidden everywhere. See `docs/UI_AUDIT.md`. |
| Verification | The 60-fighter update passed the full Vitest suite. The earlier Playwright truncation check covering 15 screens at 7 viewports (360×740 to 1920×1080) found no clipped text or elements. |
| Deployment | Vercel frontend and Cloudflare Worker. See §12 for environment settings and release steps. |

---

## 2. Getting started

Requirements: use Node 22 (the project was verified on Node 22) and npm. `ffmpeg` only for rebuilding sound effects.

```bash
npm ci
npm run dev          # http://localhost:5173
npm test             # Vitest suite
npm run build        # rules fingerprint, app/tools/Worker typechecks and dist/
```

Useful URLs while developing:

- `/?seed=123&blue=chef&red=nurse`: opens straight into that exact fight (also what the **Share** button produces).
- `/?mode=tag&blue=chef,nurse&red=miner,pilot&seed=5`: Tag Team.
- `/?layout=portrait` / `?layout=landscape`: force a layout.
- `&g=0.0.hard-hat,1.0.phoenix,…`: a Gacha match's whole draft (team.pick.card), part of Gacha share links.
- `/rig.html`: the arm-rig tuner (dev only; Save writes `art/rig.json`).

All tool scripts (balance, art, sound) are listed in §7, §10 and §11. `window.game` is exposed in the browser
console for debugging.

---

## 3. Repository map

```
index.html              boot loader (inline, paints instantly), HUD/overlay markup, controls bar
rig.html                dev-only arm rig tuner page
src/
  main.ts               entry: layout (auto/portrait/landscape), keyboard shortcuts, controls, boot progress
  game.ts               the Game controller: screens, match flow, draft, replays, PvP/Story glue, event → feel
  sim/                  the deterministic simulation (no DOM, no Pixi; runs in Node for tests and tuners)
    sim.ts              Sim class: physics, attack table, damage, statuses, rage, cards, surges, overtime, end
    kits.ts, kits2.ts   standard job kits, with separate premium kits in sim/
    types.ts            Fighter, FighterDef, SimEvent, statuses …
    constants.ts        COMBAT tuning, RAGE, TAG_SCALE, arena size, tick rate
    dmath.ts            engine-independent sin/cos/atan2/exp/hypot (cross-browser lockstep)
    rng.ts              seeded mulberry32 (the sim never calls Math.random)
  ai/brain.ts           the tiny decision layer: special → active → swing/charge
  data/
    roster*.ts          roster, skill descriptions, colours and fighter identity
    attributes.ts       11-attribute ratings per job → stats; signature strengths/weaknesses
    balance.ts          1v1 ATK/HP multipliers (written by `npm run tune`)
    tagBalance.ts       2v2 layer (written by `npm run tune:tag`)
    gachaBalance.ts     Gacha layer (written by `npm run tune:gacha`)
    cards.ts            base and expansion cards, Aug, draft odds and Gacha rules
  modes/
    gacha.ts            offers, CPU picks, headless runGacha / replayGacha
    tournament.ts       knockout brackets
    story.ts            chapters, 24 levels, judging, progress (localStorage)
    mmr.ts              Elo + ranks, profile (localStorage)
  net/                  room transport, WebSocket client, deterministic checkpoints, PeerJS fallback
workers/pvp.ts          Cloudflare Worker entry point, Durable Object queue and rooms
  render/               PixiJS: scene/camera/arena, fighter puppets & sprite rigs, fx, juice, art loader
  ui/                   DOM screens: menu, select, draft, cards, bracket, story/pvp screens, HUD, intro,
                        title, cutscene, base styles and feature stylesheets (picker, report, HUD, chat)
                        system.css (shared screen frame, loaded last), icons.ts (painted utility icons with SVG fallbacks),
                        tiers.ts (hero tier labels), rosterFilter.ts (Tier/Role filter pill)
  audio/                sfx.ts (bus + procedural), samples.ts (recorded clip player), sfxmap.ts, music.ts
  tools/rig.ts          rig tuner page logic
tools/                  Node scripts: balance tuners/stats, art pipeline, sound build, prompt generators
tests/                  Vitest suites
art/                    ChatGPT prompt packs (PROMPTS*.md), rig.json, raw/ (source art), inbox/ (drop zone)
public/art/             processed game art + manifest.json (generated; committed so the site deploys)
public/sfx/             processed sound effects + licence + manifest (generated; committed)
docs/                   GAME_DESIGN.md (design bible + milestone log), ART_STYLE.md, HANDOFF.md (this)
```

---

## 4. Architecture

### 4.1 Layers

```
   ┌──────────────┐  events (SimEvent[])  ┌──────────────────────────────┐
   │  Sim (pure)  │ ────────────────────▶ │ Game.handle(): juice, fx, sfx │
   │  60 Hz fixed │                       │ HUD, callouts, cutscenes      │
   └──────▲───────┘                       └──────────────┬───────────────┘
          │ step() / addCard() / resume()                │ render(alpha)
   ┌──────┴───────┐                       ┌──────────────▼───────────────┐
   │ Game (flow)  │ ◀── DOM screens ────▶ │ Scene (PixiJS): arena, views  │
   │ modes, draft │                       │ FighterView, Fx, camera       │
   └──────▲───────┘                       └──────────────────────────────┘
          │ picks / seed / results
   ┌──────┴───────┐
   │ RoomClient   │  Cloudflare WebSockets, with PeerJS fallback
   └──────────────┘
```

- **The sim is the single source of truth** and knows nothing about rendering. It advances in fixed 1/60 s ticks
  and returns a list of events (`hit`, `blocked`, `parry`, `skill`, `status`, `ko`, `surge`, `card`, `proc`, …).
- **Rendering interpolates** between the last two ticks (`alpha`) so motion is smooth at any frame rate, and the
  `Game` turns events into game feel (hit-stop, shake, particles, sounds, numbers).
- **Determinism** is the backbone of several features: replays (`?seed=`), KO replay (re-simulate the last 3 s),
  share links, Gacha replays from a draft log, tournament "skip match" (same result as watching), and online PvP.
  Rules that keep it deterministic: all randomness through the sim's seeded `Rng`; no `Math.random`, `Date` or
  wall-clock time in `src/sim` or `src/ai`; no engine-approximated maths (use `dmath.ts`); kits keep state only on
  `Fighter.kit` / `Fighter.augS`.

### 4.2 The Game controller (`src/game.ts`)

One `Game` instance owns the screen flow and the current match:

- **Screens**: `showTitle` → `showMenu` → `showSelect` (CPU Battle) / `showPvp` / `showStory` / `showLevel` /
  `showBracket`. Each screen renders into `#panel` (DOM); a MutationObserver in `main.ts` animates every new screen.
- **A match is described by a `MatchSpec`**: `kind` (cpu/pvp/story/tourney), `gacha`, `control` per side
  (`human` | `cpu` | `remote`), optional sim `extra` options, starting cards, the remote transport, an `onEnd`
  hook (Story progress, PvP MMR) and custom result screens. `begin()` runs the pre-fight draft, `newFight()` builds
  the `Sim`, the frame loop runs it, and `surge()` handles every mid-fight card pick.
- **Frame loop** order: intro hold → cutscene freeze → sim stepping (speed × slow-mo, hit-stop breaks) → replay
  camera → render → HUD → music mood / clock ticks / heartbeat → end-of-fight → KO replay or results.

### 4.3 Online PvP

Set `VITE_PVP_ROOM_URL` to use the Cloudflare transport. `workers/pvp.ts` runs one SQLite-backed
Durable Object per room code and one matchmaking queue per mode. Rooms own seats, picks, draft deadlines,
manual input ordering, checkpoints, result confirmation and rematch votes. Browsers render and step the
same simulation locally. The room uses alarms and hibernating WebSockets so auto combat does not require
a continuous server tick. Manual combat streams control changes through the room and corrects late input
using the simulation. Chat messages use the room connection and do not mutate combat state.

`src/net/roomWire.ts`, `roomState.ts`, `roomSim.ts` and `roomClient.ts` define the hosted protocol. If
the Worker URL is absent, `src/net/pvp.ts` falls back to PeerJS for auto Duel and Tag Team. The rules
fingerprint must agree between client and Worker (§12).

---

## 5. Game logic

### 5.1 Movement (ball physics)

Auto fighters use momentum-driven movement. Each has a cruise speed (from its Move speed attribute); speed relaxes back to
cruise after knockback (`speedRelax`). Walls reflect them like balls with a little random spin (`bounceJitter`) so
paths never loop. Hitting a wall above `wallSlamSpeed` is a **wall slam** (damage + short stun). Fighters bump each
other elastically, weighted by Weight. Solid hazards (the Builder's walls) also bounce them.
Manual modes use direct movement input. Simulation steps stay fixed at 1/60 s while the default fight clock
advances at 0.8× wall time. Cooldowns, draft intervals and overtime ticks use combat time.

### 5.2 The attack table

In auto combat, a ready basic swing or charge can start when the target is in reach or their relative velocity projects it into
reach within one basic wind-up. Attack speed scales the wind-up, recovery, and cooldown. Each swing that reaches
the target at impact rolls, in order:

1. **Airborne** target (Pilot's passive): auto-miss.
2. **Dodge**: target's evasion (not while stunned/staggered or charging).
3. **Miss**: attacker's accuracy, minus a penalty at the edge of reach.
4. **Block**: target's block chance → parry (staggers the attacker) or guard (chip damage, drains the guard bar;
   an empty guard = guard break and stun). **Charged blows always break a block.**
5. **Crit**: ×1.5 damage (+ card bonuses).
6. **Hit**: knockback (heavy/crit stronger), flinch (heavy fighters have poise vs light hits), on-hit statuses.

Damage = ATK × multipliers × 100 / (100 + DEF) × ±8%. Hitting a charging fighter **interrupts** it.

**Skills** use `skillHit`: actives can be dodged, specials can't; neither can miss or be blocked.

### 5.3 Statuses

Examples include poison (stacks), burn, bleed, slow, wet, blind, root, silence, disarm, weaken, armorBreak, sleep, confuse,
charm, glitch, mark, spicy, hearty, light, lifeSupport, shield, haste, empower, fortify, superArmor, invuln, airborne.
Crowd control has diminishing returns within a 6 s window (×1 / ×0.5 / ×0.25). Elemental rules: wet puts out burn
and burn can't take hold on a wet target. Super armour / invulnerability grant CC immunity.

### 5.4 Jobs, kits and attributes

Each job has 11 attribute ratings 1–10 (HP, Attack, Defense, Attack speed, Move speed, Reach, Accuracy, Evasion,
Block, Crit, Weight) in `data/attributes.ts`, mapped to stats by `statsFromRatings`. Every pair of jobs differs by at
least 9 rating points and each attribute has a single champion (enforced by tests). A job's **kit**
(`sim/kits*.ts`) implements its passive (hooks such as `tick`, `strikeBonus`, `onLanded`, `onDamaged`,
`damageTakenMul` …), its active (`canCast` + `cast`, with a cooldown) and its special. Skill texts exist in
**Simple** and **Detailed** forms (`data/roster*.ts`).

### 5.5 Special moves

Rage (0–100) fills from elapsed combat time (2.6 per second), attacks landed (actual HP lost by the target
divided by its max HP, ×95), and attacks received (actual HP lost by the fighter divided by its max HP, ×105).
Shield absorption and non-attack attrition do not fill rage. Specials spend rage, with no separate cooldown.
Timed passive cooldowns use 70% and active cooldowns 85% of their listed per-hero values (`applySkillBalance`), so
basic attacks keep a real share of the damage. Auto and buffered manual inputs
try specials first, then available actives, then basic attacks and charges. Each kit's conditions still apply.

Hero skill impacts skip basic-attack dodge and guard rolls. Ground fields still use their hit areas. Offensive
specials confirm on the eligible primary target. Most hold that target during windup. A few already carry their
own target handling, such as Event Horizon's implosion and the Astronaut's orbit. Shields, invulnerability and
battlefield boundaries still matter. Utility specials retain their existing recipients and effects.

#### SR mechanics

- **Zahara, Stage Magician.** Quick Change and Grand Illusion independently roll Mirror, Ember or Silk from the match seed. Each form lasts 7 seconds and can repeat. Forms change basic reach and the first clean hit grants evasion, applies burn or applies slow. Grand Illusion commits to a visible cone or lane before damage.
- **Tiago, Drone Operator.** Up to two drones pursue rivals during their 8.5-second lifetime. Their bolts are dodgeable. Twin Intercept staggers the two drones' shots and splits targets when possible.
- **Marek, Puppeteer.** Places up to two stationary puppets with their own health. Rival attacks can destroy them. Final Act warns around each puppet and resolves at most once per rival, then collapses the puppets. A weaker fallback puppet is created if none are active.
- **Vesper, Observatory Keeper.** Stores up to three stars through basic hits. Falling Star marks the floor and leaves a core. Event Horizon consumes the newest core for a larger gravity well. Rooted and armored fighters resist the pull. The implosion resolves within the marked area.
- **Tomas, Blacksmith.** Cycles Cleaver, Rapier and Greatblade, then returns to his hammer when the 8-second timer or four strikes run out. Basic attacks use blade-specific reach, attack timing and effects. Masterwork Quench consumes stored heat and warns before the blade-specific strike.

The second SR group adds ten new jobs and extends the roster to 60:

- Samira (Paleontologist) cycles Jaw, Tail and Claw, using fragile one-hit fossils and a staggered stampede.
- Mira (Meteorologist) cycles wind, rain and lightning. Rain changes traction and the bigger weather effects have explicit floor cues.
- Aveline (Royal Guard) mounts a horse, gains reach and builds speed while charging in a straight line. Heavy disruption ends a ride or charge.
- Ari (Astronaut) brakes heavy knockback, leaps along a marked path and takes caught rivals to a natural lunar crater. Low Orbit is a sure hit: the rival it was cast at is always caught, even outside the ring, and counters can't negate it. The original arena and Moon use independent interaction layers for 4.5 seconds. The affected group returns together. While on the Moon, Ari gets +25% attack damage and +18% movement speed. Both bonuses end on return. The separate **Orbital Deck** is a normal arena choice and Ari's home arena.
- Malik (Boxer) survives a first lethal hit at 1 HP before Gacha revival effects are considered. Low HP increases damage. A clean opener unlocks the remaining combo.
- Renata (Animal Trainer) starts behind a targetable, enraged bulldog that chases and bites on its own. The bulldog has 50% of Renata’s max HP, bites for 50% of her ATK, and can intercept incoming attacks. Losing it upgrades her movement and attacks for the rest of the match.
- Sana (X-Ray Technician) applies a timed 12% incoming attack vulnerability with a visible skeleton overlay and a follow-up bonus.
- Lucian (Priest) earns Resolve through actual healing. He cleanses one debuff or channels a sanctuary that opponents can interrupt.
- Hana (Pharmacist) counts new debuffs toward self-healing and combines two patches for a stronger overlap effect.
- Idris (Author) writes a manuscript between attacks and spends it on letter waves. His special also resets the manuscript.

Tier describes the kit's presentation and mechanics. The revised fighters share the same draft and matchmaking rules as the rest of the roster. Form rolls, summon state, core placement and blade cycling are simulated and checkpointed with the rest of combat.

#### SSR fighters and cinematics

Maris (Deep-Sea Diver), Elspeth (Beekeeper), Ewan (Butcher), Calder (Zookeeper) and Lenore (Mentalist) appear
under the SSR filter. The 30 B and A Story recruits use their existing progression.

The special starts with the move's warning and confirmation, then a fixed-step sequence moves sprites and
resolves attack beats while the combat clock, ordinary movement, status timers, cooldowns and drafts are held.
Only one sequence runs at a time. Camera and title framing use the local cutscene setting. Full and Short
keep the arena visible behind the title and framing. Off keeps the move's animation and gameplay timing.
Room playback and reconnection reconstruct the sequence and its sprite layers from the same timeline.

| Hero | Special sequence |
|---|---|
| Deep-Sea Diver | Pressure ring → breach → rising water and paired lift → ballast slam. |
| Beekeeper | Hive latch → worker spiral → queen rise → staggered live swarm lanes. The queen confirms on the primary target. |
| Butcher | Classic cleaver throw → crossing blades and catch → chopping-block impact. The classic cleaver also serves as the ranged basic attack. Return Cut sends the cleaver first and follows with the curved boning knife. |
| Zookeeper | Whistle → gates open → animal entrance → rhino charge and macaw dive → gorilla ground slam. The rhino confirms on the primary target. Keeper’s Call alternates the rhino charge and gorilla slam. Animals are rendered at adult scale relative to Calder. |
| Mentalist | Psychic link → aligned rings and forced step → one compelled basic swing → tether snap and psychic hit. |

SSR source atlases and pose plans live under `art/raw/<job-id>/`. The art build encodes per-action atlases,
busts, avatars, medallions and effect layers as WebP. Zookeeper also has independent rhino, gorilla and macaw
frames. See `art/STYLE_GUIDE.md` §2.5 for the source conventions.

### 5.6 Gacha cards (`data/cardFamilies.ts`, spec in `docs/gachacardsrevamp.md`)

New matches use card **families**:
- **Tools:** 12 active devices, levels 1–3.
- **Perks:** 18 passive attributes, levels 1–3.
- **Evolutions:** 12. A tool at level 3 plus its paired perk evolves in a golden draft.
- **Signatures:** 7 class, 30 standard job and 30 S/SR job cards.
- **Bonus:** 6 instant cards.

Slots are 3 tools and 3 perks, plus at most 2 signatures. Picking an owned card raises its level.

- **Draft logic.** It lives in `modes/gachaDraft.ts`:
  - The schedule is `REVAMP.schedule = [0, 0, 12, 24, 36, 50, 70, 90, 115]` with golden picks 5 and 7.
  - Picks 0–1 happen before the fight: an opening tool, then an opening perk. The perk offer includes the tool's pair in half of seeds.
  - Every draft pauses the fight (`REVAMP.liveDrafts = false`) and plays a sequence: HUD countdown, wind-down, banner, face-down deal and flip, a waiting note until all sides pick, then an outro and a slow-motion ease back in. See `docs/gachacardsrevamp.md` §2.7.
  - Golden picks pause the fight and offer an eligible evolution first. At 0:50 a side with nothing ready gets its missing piece instead.
- **Offers.** They are a pure function of (seed, team, pick, reroll, jobs, loadout), so PvP sends only picks.
- **Devices.** They run in `sim/tools.ts`, are drawn by `Scene.drawDevice`, and use `g2-<tool>-<1..4>` art (`art/GACHA_DEVICE_PROMPTS.md`). Until that art exists, code-drawn stand-ins are used.
- **Legacy.** `data/cardsLegacy.ts` and `modes/gachaLegacy.ts` keep the old 132-card catalog and draft for `?g=` share links. New links use the family catalog.
- **Game feel (all heroes).** `render/feel.ts` adds a hurt reaction, attacker recoil, strike smear and follow-through, idle breathing, a directional camera kick, per-weapon impact sets (blunt, slash, pierce, energy: the `WEAPON` map) and a special impact frame. It is render-only and on for every hero. Compare with `?feel=off`, or `?feel=pilot` for the original three pilot heroes. In Battle Royale the camera kick is minimal and the impact frame is skipped.
- **Signatures in kits.** All 30 S/SR signature cards are wired into their kits through `hasSig()` (`sim/signatures.ts`). Mainspring and Flawless are stats only. `tests/signatures.test.ts` checks that every kit-specific card has a hook.
- **Balance.** `npm run tune:gacha` has not been rerun for the families.

### 5.7 Gacha match rules

Default Gacha uses ×4.5 HP, a 2:30 combat limit and overtime from 1:40. In overtime each surviving fighter loses
**1% of max HP every combat second**, with an in-game indicator. Damage ramps by 25% per 10 seconds and
healing falls to ×0.4. A time-out is judged on HP percentage. Story and older shared replays can supply
different timing. Gacha uses its own balance layer.

Classic fights on the default 99 s clock (1v1, Tag, Battle Royale) use the same overtime rules from **50 s**
(`CLASSIC_OVERTIME`), so sustain kits can't stall a duel. Story levels set their own clock and have no overtime.

### 5.8 Tag Team

2v2 with all four fighters in the arena. Bodies are scaled ×0.78 and reach ×0.9 (`TAG_SCALE`, `TAG_REACH`) so four
fit. Targets: nearest enemy. Several kits have team behaviour (Nurse/Doctor/Mechanic heal the lower-HP ally,
Musician's chorus heals allies). Its own balance layer (`tagBalance.ts`).

---

## 6. Game modes

### 6.1 CPU Battle
1v1 and Tag Team with every job unlocked, both sides picked by you (spectate). **Gacha toggle**: you draft for Blue,
the CPU drafts for Red. **Tournament**: 4/8/16 entries (Tag Team brackets up to 8 teams), seeded matches (skip =
watch), skip match/round/all, champion screen.

### 6.2 Player vs Player

Five formats each support Classic and Gacha: **Duel**, **Tag Team**, **Battle Royale**, **Manual Duel** and
**Manual Battle Royale**. A display name is required. Quick Match is available for non-Royale formats.
Battle Royale uses invite lobbies with 3–5 players. The host sets the format and the guest only enters the
code and display name. Each player locks their own lineup, can unlock before the match starts, and sees
opponent choices at reveal. The Royale host can start once at least three joined players are present and ready.
Gacha Royale drafts include surviving players. Eliminations appear in a feed.

Only auto Duel and Tag Team affect MMR. Elo starts at 1,000, with K = 48 for the first ten games, 32 normally,
and 24 at 1,500 or above after placements. The seven ranks are Intern, Associate, Specialist, Manager,
Director, Executive and CEO. Rematch votes keep the room and start a fresh round once every remaining seat
has voted and the minimum player count is met. The result report shows the actual rating change after clamping at zero.

Match chat supports text up to 120 characters and nine illustrated emotes, including Too slow, Nice try and
Is that all? Incoming chat and emotes can appear briefly beside the match controls without opening the panel
or intercepting touches. Recent messages belong to the current round and chat is not stored as room history.

### 6.3 Story Mode
"Career Mode at the Metro City Job Fair": 6 chapters × 4 levels. Start with Chef, Firefighter, Nurse; each level
recruits the jobs you beat (all 30 by level 6-3). Gacha rules unless a level is "classic". Twists: classic rules,
time attack, survive a 1-vs-2, bosses (HP multiplier + epic cards), power surge (picks every 10 s), sudden death
(reduced starting HP), lab accident, tag teams, a finale. Stars: ★ clear, ★★ ≥ 40 % HP left, ★★★ under par time
(survive levels: ≥ 60 % HP). Progress in `localStorage['storyProgress']`.

### 6.4 Manual controls

Manual vs CPU is available offline. Online manual formats use the room service. Touch and drag on the left
half of the arena or use WASD / arrow keys to steer. Tap Attack or Space for a basic attack. Holding Attack
for 600 ms starts the charge. After the windup, the charge releases when the target enters reach before
it expires. Use the skill icons or Q and E for the active and special. A special has no cooldown and is ready at full rage. Range and hit feedback are deliberately brief so the arena stays readable.

### 6.5 Battlefield items

Deferred. There are no battlefield pickups in the live game. The design discussion proposed randomized
drops every 30 seconds of active combat for auto modes only, with impactful consumables, temporary weapons,
robotic suits and utility items. Manual modes would exclude them. Keep this separate from shipped rules.

---

## 7. Balancing

### 7.1 Layers (applied in this order)

1. **Attribute ratings** → stats (`attributes.ts`): the designed identity of each job.
2. **1v1 balance** (`balance.ts`): ATK/HP multipliers per job.
3. **2v2 layer** (`tagBalance.ts`): only when a side has 2 fighters.
4. **Gacha layer** (`gachaBalance.ts`): only in Gacha matches.
5. **Cards** (`cards.ts`): hand-tuned values.

Multipliers are fitted by auto-tuners that play thousands of seeded matches and nudge each job toward 50 %. Re-run
the relevant tuner after **any** kit, stat, rage or card change.

### 7.2 Tools

| Command | What it does | Time |
|---|---|---|
| `npm run simstats -- 4` | every 1v1 matchup ×N: win-rate matrix, fight length, per-job stats incl. skill share (skill hits + poison/burn/bleed) | ~1 min at N=4 |
| `npm run tune -- 8 3 0.5` | 1v1 balancer (rounds, games per pair, step); continues from the current table. Mage, Support and Marksman correct more through HP, since their swings feel only a quarter of the ATK multiplier | ~7 min |
| `npm run tagstats -- 2000` | random 2v2s: errors, time-outs, length, per-job win rate | ~5 s |
| `npm run tune:tag -- 10 400 0.8` | 2v2 balancer | ~2 min |
| `npm run gachastats -- 4000 [tag]` | Gacha: length, time-outs, picks, per-job and per-card win rates | ~15 s |
| `npm run tune:gacha -- 6 3000 0.5` | Gacha job balancer (half 1v1, half 2v2) | ~2 min |

### 7.3 Historical benchmark (first release)

These measurements predate the expanded roster, card catalog and revised pacing. Run the tools in §7.2 before using these figures as a current balance baseline.

| | Win-rate range | Avg length | Time-outs |
|---|---|---|---|
| 1v1 Classic | 44–57 % | 38 s | ~2.5 % |
| 2v2 Classic | 43–55 % | 37 s | ~1.5 % |
| Gacha (mixed) | 42–56 % | 2.0 min | ~7 % (3:00, decided on HP) |

Card win rates by rarity, by design: commons ~43–47 %, rares ~50 %, epics ~55–60 % (a side that rolled commons is
weaker; that's the gacha). Within a rarity, outliers were pulled in by hand. Noise floor: about ±4 % at these
sample sizes, so differences under ~5 % are not actionable.

### 7.4 How to rebalance

1. Change the kit/stat/card.
2. `npm test` (catches broken determinism and texts).
3. `npm run tune` → `npm run tune:tag` → `npm run tune:gacha` (in that order; each layer sits on the previous).
4. Check with `simstats`, `tagstats`, `gachastats`. Keep fights 30–45 s (classic) and about 2 min of combat (Gacha).
5. If a card is an outlier, adjust its numbers in `cards.ts` and update its `detailed` text to match.

---

## 8. Design system

The UI is framework-free. `src/ui/styles.css` defines shared styles. `workshop.css`, `roster.css`, `picker.css`,
`matchReport.css`, `battleHud.css` and `pvpChat.css` cover their respective screens and interactions.
`src/ui/system.css` is imported last from `main.ts` and owns the shared screen frame (see the screen system
rules below and `docs/UI_AUDIT.md`). Put new cross-screen rules there rather than in a feature sheet.

- **Theme**: "workplace ID badge" paper UI on dark slate. Cards and panels are paper (`--paper` #f2efe6) with a
  dark warm-brown ink outline (`--ink` #2a1d14), a coloured strap on top, and a faint dotted paper texture.
- **Units**: everything is sized in `--u` = 1 % of the stage width (landscape, 1920 × 1080 logical) or
  1.7778 % (portrait, 1080 × H). The stage keeps its aspect ratio and the UI scales with it, so layouts are
  resolution-independent.
- **Layouts**: `body.portrait` switches to the phone layout (auto by window shape, or forced with the Layout
  button / `?layout=`). Tag Team (`body.tag`), Gacha (`body.gacha`), PvP (`body.pvp`), drafting, replaying, titled
  and selecting states are body classes that show/hide HUD parts and controls.
- **Fonts** (Google Fonts): Lilita One (display), Nunito (UI), Special Elite (typewriter labels).
- **Colour language**: team Blue #3f9cff / Red #ff5a46; rarity common #8fbf7a, rare #4c8dff, epic #a35cff; role
  lanyards (Tank #2b4a8a, Fighter #d9452b, Assassin #2a2a2a, Mage #7a4ab8, Marksman #3f8a4a, Support #f2efe6,
  Controller #e8892a); ranks have their own colours (`modes/mmr.ts`).
- **Components**: buttons (paper, ink border, drop-shadow press), badges (select grid), banners (HUD ID cards with
  HP ghost bar, guard bar, rage chip, status chips, card strip), card faces (rarity frames), chips, stamps, modal
  cards (results), dialogue bubbles (Story), seg toggles.
- **Accessibility present**: `aria-pressed` on toggles, `role=tablist` on mode tabs, `aria-live` on the boot loader,
  keyboard shortcuts for primary controls, `prefers-reduced-motion` honoured by menus/title.
  **Missing**: see §16.

**Screen system rules** (`system.css`, `icons.ts`, audit in `docs/UI_AUDIT.md`):

1. Menu screens (`#panel.wide`) are fixed to the full viewport and are their own size container, so `cqw`
   inside them means the panel width. Only the combat canvas keeps the stage aspect ratio.
2. Every screen header is: icon back button (`backButton()` in `menu.ts`; the label hides below 560 px),
   paper-coloured title, then one optional right-hand item. Tournament uses the same header with Quit.
3. Two button heights: 40 px (`--sys-btn`) and 34 px compact (`--sys-btn-sm`). One yellow primary per screen.
4. One segmented control (`.seg-control`) for tabs, PvP views and rules, and every Settings option.
   Rosters use the shared Tier and Role filter pill.
5. Tiers show as a gradient letter with an ink outline, laid over the corner of the full-bleed avatar
   (no box): B bronze, A silver, S gold, SR amethyst, SSR crimson-gold, UR animated prismatic. The
   spotlight shows the same letter beside the role.
   The internal `premium` flag only drives art and effect plumbing; never show it to players.
6. Utility icons come from `icon()` in `src/ui/icons.ts`. The 4 × 4 source sheet at
   `art/raw/ui/utility.png` supplies 16 painted icons. Shared sizing covers both image and SVG glyphs.
   SVGs remain available for an older or incomplete art manifest.
7. Seeds are never shown (HUD, bracket, report). Rematch lives under More during a live fight.
8. In portrait the arena is anchored under the HUD; `Scene` publishes `--arena-bottom` and the fight
   controls sit just below it (manual modes keep the bottom for the joystick).

**Character selection rules** (`screens.ts`, `menu.ts`, `picker.css`):

1. Center the selected, opponent, hidden and empty slots above the content. On narrow screens wrap larger
   lineups instead of making the slots scroll. Preserve PvP pick privacy.
2. Give the fighter roster its own scroll region. Each tile shows a centered portrait, character name,
   job and tier badge. Filter with the shared pill (`src/ui/rosterFilter.ts`): one header line with
   Tier and Role groups in a popover. Keep the lineup and match controls in place while the roster scrolls.
3. Use the existing headbust, fighter name, job and dedicated skill icons in the spotlight. Skill icons
   open the relevant ability. Keep descriptions and full stats available through collapsible sections.
4. Keep the header and actions compact, consistently sized and clear of the roster and artwork. In Story
   the roster contains only recruited fighters. The briefing is collapsible.

**Match report rules** (`screens.ts`, `matchReport.css`): Show outcome and duration first, followed by the
fighter comparison and actions. Compare health remaining, direct damage dealt, HP restored, active skill
casts and special move casts. Use fighter portraits and illustrated picked cards. Omit displayed seeds and
use plain Replay / Share fight labels. Internal seeds still support deterministic replays and share links.
Show the rank emblem, resulting MMR, previous MMR and applied movement only when the match is ranked.
For a room-confirmed result with unverified local stats, show the result without the stat table. A result
reopened in the same session must not apply its rating change again.

Art direction for generated art lives in `docs/ART_STYLE.md` and every `art/PROMPTS*.md`.

---

## 9. Animation and game feel

Combat feel (`render/juice.ts`, `render/fx.ts`, `game.ts → handle`):

- **Hit-stop** (freeze frames on impact), **trauma-based screen shake**, **zoom punch**, **slow-motion** on the final
  K.O. with the camera closing in, white **hit flash** (a colour-matrix filter on sprites), **squash & stretch**
  springs (hits, wall bounces, bumps), particles (sparks, dust, shards, embers, bubbles, drips), floating damage
  numbers (crits bigger), HP **ghost bar**, guard ring under the feet, charge glow, stun stars, afterimages on dodge.
- **Sprite rig** (`render/fighterView.ts`): body + one arm-and-tool piece rotating around the shoulder. Poses: rest
  1.5 rad (tool held out front), wind-up −0.5 (drawn behind the body), strike 2.25 (forward-down); a sleeve-coloured
  shoulder cap fills the joint. The legacy rig remains available as a fallback. Preview standard rigs offline with `npx tsx tools/art/armsheet.ts out.png`.
- **Cast indicators**: skill nameplate over the caster, rotating rune ring under it, dashed telegraph line and
  lock-on reticle on the target, cast burst, HUD chip pop.
- **Set pieces**: VS intro splash, special-move cutscene (full/short/off), first-blood callout, partner-down beat
  (Tag Team), KO replay with letterbox (re-simulated from the seed), victory hop + confetti, card pick bursts, card
  effect sprites (parachute, phoenix, chain lightning, lightning rod, shield, overtime stopwatch).
- **Front-end motion**: boot loader (swinging ID badge), title screen (poster drift, rotating light rays, embers,
  letter-drop logo, pulsing start, zoom-out exit), menu (poster backdrop, card deal-in with stagger, pointer tilt,
  emblem bob, logo shine, featured-worker carousel), every screen slides in, draft cards deal in.
- Toggle juice with **J** (`Juice on/off`) to compare.

---

## 10. Audio

- **Recorded SFX** (`public/sfx`, 184 clips, 2.1 MB): from Meta's *Oculus Audio Pack 01* (CC BY 4.0, via the
  official `facebookincubator/Meta-open-sound` release, checksums verified). `tools/sfx/samples.ts` says which source
  clip (and which slice of it) becomes each key; `tools/sfx/build.ts` trims silence, loudness-levels and encodes
  mono MP3 (`npm run sfx -- --src "<unzipped pack>"`). `src/audio/sfxmap.ts` maps every job (swing family + pitch,
  hit material, active layers, special layers), event, status and hazard to keys.
- **Mixer** (`src/audio/mixer.ts`): world / UI / music buses → master (mute) → glue compressor → brick-wall limiter.
  Heavy hits, crits, KOs, specials and win jingles duck the music; a generated-impulse room reverb (bigger sends on
  big cues); world sounds are panned by the event's arena x (`sfx.at()`, called once per sim event in
  `Game.handle`) and slightly dulled at the far wall; a voice budget caps pile-ups.
- **Samples** (`src/audio/samples.ts`): round-robin variants (never the same twice running), ±4.5 % pitch and ±1 dB
  drift, 35 ms retrigger guard, max 3 voices per clip / 36 total (oldest stolen with a fade), nodes disconnected
  on end. `sfxmap.ts` covers every hero (premium ones hand-mapped, anything else falls back by attack style).
- **Procedural** (`src/audio/sfx.ts`): layered hits (transient click + clip + tool material + damage-scaled sub
  thump + tail for heavies/crits), gunshots for shooters, fire, explosions, thunder, FM zaps, the charge hum,
  heartbeat and fallback for any missing clip.
- **Music** (`src/audio/music.ts`): procedural 16-step sequencer, moods `menu` / `fight` / `tense` (low HP or last
  15 s) plus jingles; the Oculus stingers replace the jingles when loaded.
- **Voice lines**: intentionally none (decision 2026-11-26). An ElevenLabs pipeline was built and removed.
- Audio starts on the first user gesture (title-screen tap). Mute = the Sound button / **M**.
- **Attribution requirement**: keep the credit line (select screen, title footer, README, `public/sfx/ATTRIBUTION.md`).

---

## 11. Art pipeline

All art was generated by hand in ChatGPT from the prompt packs and processed by Node scripts (`tools/art`).

| Prompt file | Produces | Pipeline output |
|---|---|---|
| `art/PROMPTS.md`, `PROMPTS_BATCH.md` | per job: one sprite sheet (master / body / arm+tool) + one bust | `public/art/<job>/{body,weapon,bust,icon}.webp`, auto-rig |
| `art/PROMPTS_PROPS.md` | one 6 × 5 props sheet | `public/art/props/*.webp` |
| `art/PROMPTS_CARDS.md` | base 10 × 9 sheet (82 icons + 8 effects), five expansion 5 × 2 sheets | `public/art/cards/*.webp` |
| `art/PROMPTS_UI.md` | landscape poster, portrait poster, 5 × 4 emblem sheet | `public/art/poster/*`, `public/art/ui/*` |

Use `art/COMMON_ANIMATION_PROMPTS.md`, `art/PREMIUM_ANIMATION_PROMPTS.md`,
`art/PREMIUM_COMBAT_PROMPTS.md`, `art/PREMIUM_PORTRAIT_PROMPTS.md` and `art/SKILL_SEQUENCES.md` for
current fighter assets. The full-body pipeline includes idle, two run steps, windup, strike, charge, active
and special poses, three skill icons, five combat effects and dedicated knockout art. Supplement it with
cast equipment poses, projectiles and persistent effect sprites where the move calls for them. Reuse
compatible existing art. Keep each fighter's identity and follow-through readable, especially for shooters,
casters and fighters with separate weapon or offhand layers. Verify assembly in motion before shipping.
For the first five SR fighters, `art/SR_FIGHTER_PROMPTS.md` records the alternate motion and peripheral sheet layouts. Place these source sheets directly in the matching `art/raw/<job>/` directory and run `npm run art`. The SR art uses the existing portraits and knockout poses. Zahara also reuses her base motion sheet. Variant poses and peripheral effects load when a fighter first enters the arena.

The ten new SR jobs use the 5 × 4 baseline sheet and supplemental art described in `art/SR_EXPANSION_PROMPTS.md`. Use `npm run art` to rebuild the processed files from `art/raw`. Only the mounted version of Aveline's artwork was restyled. The lunar crater is a temporary backdrop with its own combat layer. The Orbital Deck is a selectable painting with ordinary arena geometry.

For SSR and higher, follow `art/STYLE_GUIDE.md` §2.5 and the sequence rules in §5.5. The SSR build reads `sprite-plan.json`
and publishes the authored frame rectangles and anchors alongside the transparent atlases.

The source emote sheets in `art/raw/emotes/` are processed to `public/art/emotes/` by `npm run art`.

Workflow: put images (any file names) in folders named after the job / `Props` / `Cards` / `Poster` / `UI` /
`UI Assets` / `Arena`, then `npm run art -- --inbox "<folder>"`. Ingest classifies by folder name, whole-word file
names and image shape; sprite sheets are cut left→right into master|body|weapon; backgrounds are removed (flat or
checkerboard flood fill); grid sheets are sliced by blob centroid, de-fringed (generator halos removed, effect glows
kept) and stray edge fragments dropped. Rigs: `art/rig.json` (hand-fixed for all 30) overrides auto-rig; tune live at
`/rig.html`. Everything becomes WebP and `public/art/manifest.json`.

`art/raw/` holds reproducible source images. The generated WebPs and manifest under `public/art/` ship with the site.

---

## 12. Infrastructure and deployment

- **Frontend**: Vite 8, TypeScript 5, PixiJS 8 and PeerJS 1.5. Vercel uses the Vite preset,
  `npm run build` and `dist` from the repository root.
- **Rooms**: `wrangler.jsonc` defines the Worker, SQLite Durable Objects, rate limit and allowed
  frontend origins. Set the build-time `VITE_PVP_ROOM_URL` in Vercel to the HTTPS Worker URL printed
  by Wrangler. Add the actual frontend origin to `WEB_ORIGINS` before deploying the Worker.
- **Local**: run `npm run pvp:dev` in one terminal and
  `VITE_PVP_ROOM_URL=http://127.0.0.1:8787 npm run dev` in another.
- **Production**: run the commands below from the BattleSim checkout. If Wrangler requires sign-in,
  run `npx wrangler login` first.

  ```bash
  cd ~/Documents/BattleSim &&
  git pull --ff-only origin main &&
  npm ci &&
  npm run pvp:deploy
  ```

  Confirm the deployed Worker’s `/health` endpoint returns `ok: true` and the expected `rules` fingerprint.
  Deploy the frontend and Worker from the same commit when room rules or protocol change. If the rule
  hash is stale, run `npm run pvp:version` and commit the regenerated `src/net/roomVersion.ts`.
  Smoke-test Classic and Gacha invite lobbies with separate browser sessions.
- **Persistence**: localStorage holds Story progress, preferences, display name and MMR. SessionStorage
  holds room reconnect credentials and ranked result receipts. Durable Objects hold the room state.
- **Dev only**: the Vite `POST /__rig` route writes `art/rig.json` from the rig tuner.

---

## 13. Security and privacy

- Keep secrets out of the client and repo. `.env` and `.env.*` are ignored. The removed
  ElevenLabs experiment is historical. Revoke any remaining credential from that experiment.
- The room service uses the player-provided display name, a seat token and match state to run the room.
  Keep tokens out of logs, screenshots and share URLs. Chat is relayed live using authenticated sender
  names, rate-limited and rendered as text. Text and emote IDs are validated. The service does not
  maintain a chat transcript.
- Hosted results are checked against simulation checkpoints. Manual controls are ordered by the room.
  Elo is still stored in the browser and is editable. Account-backed ratings remain future work.
- PeerJS fallback uses a public signaling service and may expose network addresses to the peer.
  Strict NAT can prevent a direct connection. The legacy `api/turn.ts` endpoint supports optional
  relay credentials. Hosted WebSocket matches do not require TURN.
- Treat display names and chat as untrusted. Escape names in templates and use text nodes for chat.
  Keep the WebSocket origin allowlist current and review runtime dependencies when updating the lockfile.

---

## 14. Testing

`npm test` runs the Vitest suite. The latest verified run passed 180 tests across 24 files. Selected suites:

| Suite | Covers |
|---|---|
| `tests/sim.test.ts` | determinism, every active/special fires, rage-bar rules, Fireproof, arena bounds, skill texts |
| `tests/attributes.test.ts` | profiles, uniqueness (≥ 9 apart), single champions, mapping, signatures |
| `tests/modes.test.ts` | 2v2 determinism/termination, no friendly swings, tournament brackets, skip = watch, draws |
| `tests/gacha.test.ts` | card counts/caps, exclusives, deterministic offers, Gacha replay from log, Golden Parachute, Story data integrity and judging, Elo |
| `tests/dmath.test.ts` | deterministic maths vs platform maths |
| `tests/art.test.ts` | pipeline: background removal, trim, folder matching, sheet slicing, auto-rig |
| `tests/rooms.test.ts`, `tests/roomClient.test.ts`, `tests/manual.test.ts` | room lifecycle, input, reconnect and replay synchronization |
| `tests/chat.test.ts`, `tests/mmr-report.test.ts`, `tests/overtime-rage.test.ts` | chat payloads, applied MMR at the rating floor, overtime and rage |
| `tests/tiers.test.ts` | tier ladder, 15 B / 15 A / 15 S / 15 SR split, Story starters are B, combined tier and role filtering |

Playwright was used for local visual and interaction checks. The implemented picker was checked in 17 states
across eight Chromium viewports from 320×568 to 2560×1080. The report was checked at six sizes with unranked,
ranked win/loss/draw and multi-fighter examples. A local Worker exercise covered a two-browser manual duel
and a five-player Gacha Battle Royale room. This does not replace physical-device or cross-engine testing.
The temporary capture scripts and screenshots are not part of the repository.

---

## 15. Known issues and limitations

- MMR and Story progression are browser-local. Browser sessions sharing localStorage share one profile.
- Physical-device and cross-engine coverage is incomplete. Test Wi-Fi against cellular before release.
- PeerJS fallback can fail across restrictive networks. Use the Worker for cross-network PvP and for
  manual and Royale formats.
- Browser background throttling can pause local rendering. Hosted matches use the room clock and
  catch up on return. PeerJS fallback can wait for the other side at a draft.
- Dense fights can still produce stacked labels. Check short landscape and small portrait when adding
  HUD effects or controls.
- Story difficulty has not been revalidated end to end against the current roster and card pool.

---

## 16. What's missing and how to build it

### 16.1 Adding arenas (current pipeline)

The active pack contains 11 arenas. These eight retain their Story and home-stage assignments:

| Arena | Used for |
|---|---|
| Job Fair Arena | Default, tournaments and Story finale |
| Downtown Plaza | Story chapter 1 and Downtown home jobs |
| Construction Site | Story chapter 2 and construction home jobs |
| Hospital Courtyard | Story chapter 3 and medical/technical home jobs |
| City Hall & Campus | Story chapter 4 and civic/education home jobs |
| Farm & Harbour | Story chapter 5 and rural/harbour home jobs |
| Grand Theatre | Story chapter 6 before the finale and arts home jobs |
| Orbital Deck | Selectable standalone arena and home stage for the Astronaut |

1. Use `art/PROMPTS_ARENAS.md` and attach a shipped arena reference to keep perspective and walls
   consistent. Keep the square image’s playable floor clear.
2. Ingest to `art/raw/arena/<id>.png`, set the floor in `art/rig.json` with `/rig.html`, run
   `npm run art` and check the generated arena manifest entries. Store the mobile and desktop
   paintings in `public/art/arena/` and register their floor rectangles in the arena entry’s
   `variants`. The selector uses the matching `<id>-cover.webp` in that directory.
3. Register the arena and home-job assignments in `src/data/arenas.ts`. CPU Auto and hosted PvP use
   deterministic selection. Verify both orientations and Battle Royale before changing existing floor
   calibration.
4. Per-arena ambience and wall impact sounds are optional future additions.

### 16.2 Network robustness (PvP)

Hosted rooms already resume brief drops. Further work includes physical-device reconnect testing,
spectator links and measuring latency on slow connections. PeerServer/TURN work applies only to the
legacy fallback.

### 16.3 Real accounts, ranked ladder and anti-cheat
The hosted room and queue already exist. Future account work would move rating and durable match history to
server-owned, authenticated records. The existing deterministic checkpoints and result verification are the
starting point for stronger validation.

### 16.4 Accessibility
Colour-blind-safe team/rarity palettes (add shapes/patterns, not just colour), text-size setting, full keyboard
navigation of every screen with visible focus, screen-reader labels for HUD values, captions for important sounds,
an explicit Reduce Motion toggle (not only the OS setting), photosensitivity check for flashes.

### 16.5 Settings, save and onboarding
Settings already exposes sound, combat effects, cutscenes, layout and card/skill detail. Future work includes
per-bus volume, localization, export/import for local progress and an interactive tutorial.

### 16.6 Quality and tooling
- CI (GitHub Actions): `npm ci`, `npm run build`, `npm test`, `npm audit`; deploy previews on Vercel.
- E2E tests (Playwright): boot → title → each mode; a two-browser PvP test (Chromium ↔ WebKit ↔ Firefox) that compares
  the result hash, the real cross-engine determinism check.
- Visual regression snapshots of menus; a performance budget (60 fps with 4 fighters on a mid phone).
- Code-split PeerJS (load on the PvP screen) and Pixi filters; consider a texture atlas for the 30 rigs.

### 16.7 Content and features from the design doc
Clip/GIF export of the last 10 s (MediaRecorder on the canvas), more arenas (§16.1), seasonal card sets, daily
challenge seed, spectator/caster view, localisation (all strings are in data files and templates), real composed
music (the procedural score is a placeholder), more Story chapters.

### 16.8 PvP interaction moments (phase 3, parked)
Moments where both players choose mid-fight (a Clash on the combat triangle, reading a special's telegraph, a
Battle Royale crowd vote). Concepts, rules and the build plan are in [PVP_INTERACTIONS.md](PVP_INTERACTIONS.md).
Nothing is built yet.

### 16.9 Story/Gacha polish
Playtest Story difficulty (consider a headless "can a random/greedy player clear it?" script using `runGacha` with
level options), card synergies display, a codex of all 132 cards, collection tracking.

---


### Interactive arenas

Eight arenas have terrain hazards without role modifiers. Kilnworks, Tidal Docks and Stone Quarry modify both basic attack and
skill power by +8% for their favored role and −8% for their hindered role. The arena picker shows the modifier and
hazard before battle. Each hazard uses the combat clock and seeded placement, so warnings, impacts and role
modifiers replay consistently. The Story chapter schedule continues to select its original arenas.

| Arena | Trait | Favored | Hindered |
|---|---|---|---|
| Kilnworks | Steam vents deal damage and knock fighters back. | Tank | Assassin |
| Tidal Docks | Shifting mud patches slow movement. | Marksman | Fighter |
| Stone Quarry | Rockfall deals damage and leaves temporary debris that blocks travel. | Fighter | Support |

Regenerate the room fingerprint after changing terrain rules. Deploy the Worker and frontend from the same
commit so both sides simulate the same arena. Legacy arena rules remain available for historical simulations.

## 17. Decision log

| Decision | Choice |
|---|---|
| Genre | Momentum-driven auto battles plus direct-control manual modes |
| Roster | 65 playable jobs: 15 B, 15 A, 15 S, 15 SR and five SSR. UR is reserved. Story uses the recruited B and A heroes. |
| Hero tiers | A rarity label only: no stat or balance effect. S heroes will be paid characters in future releases but are never labelled "Premium"; they show tier and class like everyone else. Tier data lives in `src/ui/tiers.ts`, outside the rules fingerprint. |
| Visual style | Original hand-painted chibi RPG (Zenonia 4 as a quality bar only); workplace ID-badge UI |
| Art source | Generated manually in ChatGPT from prompt packs; processed by our pipeline |
| Layouts | Landscape 16:9 and portrait (device shape) |
| Specials | Full rage. Rage grows over time and through attacks dealt and received. Offensive specials confirm the primary target. SSR sequences hold the combat clock. |
| Overtime | Each surviving fighter loses 1% of max HP per combat second. |
| Battlefield items | Deferred. The proposal specifies auto modes only and randomized 30-second drops. |
| Character selection | Centered lineup, independently scrolling roster and art-led profile with expandable skills. |
| Match report | Seed-free presentation. Rank and applied rating change appear for ranked results. |
| Gacha | Card families with levels, slots and evolutions. Live drafts don't pause; golden drafts at 0:50 and 1:30 do. The 132-card legacy catalog only replays old links. |
| PvP networking | Cloudflare Durable Objects and WebSockets. PeerJS remains the legacy fallback. |
| MMR | Elo with job-title ranks, client-side |
| Voice lines | None (ElevenLabs pipeline built, then removed by decision) |
| Sound library | Meta Oculus Audio Pack 01 (CC BY 4.0); Kenney was unreachable from the dev environment |
| Language | English only |

---

## 18. Conventions

- TypeScript strict; no framework for UI (template strings into `#panel`, event delegation via `data-*`).
- Sim code: no DOM, no Pixi, no `Math.random`, no wall-clock time, use `dmath` for trig/exp; anything stateful goes
  on the `Fighter`. Add new card mechanics as `Aug` fields + one hook in `sim.ts`, never as special cases.
- Data-first: jobs, cards, levels, sounds and prompts are tables; prefer editing data to editing logic.
- Generated files (`public/art`, `public/sfx`, `data/*Balance.ts`, `art/PROMPTS_CARDS.md`) are committed but should
  be regenerated by their scripts, not hand-edited (small hand nudges to balance tables are fine).
- After gameplay changes: `npm test`, then the relevant tuner(s), then a quick browser pass in both layouts.
- Comments explain *why*; user-facing text has Simple and Detailed versions for skills and cards.
