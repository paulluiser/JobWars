# Job Wars sprite standard

The production spec for every hero sprite: body frames, morphs, effects and everything else a hero ships with.
The **look** (rendering, proportions, identity, diversity, rarity) is in [STYLE_GUIDE.md](STYLE_GUIDE.md). This file says
**what to draw, how many frames, in which sheets, and how to hand it to the build**.

> **Status (2026-12-02).** This is the standard for the full hero redo. The art build (`npm run art`) and the game
> currently read the SR2 format (8 body poses, `STYLE_GUIDE.md` section 2) and the SSR atlas format. Sheets in the
> new format can be drawn now, but they only show in the game once the engine work in section 9 lands. Until then,
> ship SR2 sheets.

---

## 1. Principles

1. **Equal smoothness for every hero.** Every hero, from B to UR, gets the same body frame set (section 3). Rarity adds
   costume detail, skill art, effects and cutscenes (`STYLE_GUIDE.md`, rarity ladder), never smoother core motion.
2. **Key poses first.** Each action is anticipation → contact → follow-through → settle. A frame that doesn't sell one
   of those beats is wasted; the game's squash and stretch, lean, smears and afterimages fill the motion between them.
3. **Packed sheets, one chat.** Every image is 1536 × 1024 px with frames packed at the game's cell size (up to 24
   per image). Generate all of a hero's images in one chat, starting from the approved body sheet. Generate all of a hero's sheets in **one chat**, starting from the approved idle and bust.
4. **Same scale, same baseline.** Every body frame of a hero uses one body scale with the feet on one baseline. The
   build anchors body frames by the feet and evens out heroes' heights (`tools/art/heroSize.ts`).
5. **Readable at arena size.** Every frame passes the 48 px silhouette test; every effect reads at phone size
   (390 × 844) in a 5-player Battle Royale.
6. **Nothing missing, nothing extra.** List every asset in the hero's worksheet (section 8) before generating, and
   draw only what the kit uses.

---

## 2. The sheets a hero ships

Every image is **1536 × 1024 px** (one of ChatGPT's native sizes), with several frames packed per image at the
size the game uses. The ready-to-paste prompts and the save folder are in [REDO_PROMPTS.md](REDO_PROMPTS.md).

| Image | Grid | Contents | Who |
|---|---|---|---|
| `01-body.png` | 5 × 4 (307 × 256 cells) | 20 body frames: idle, run, dash, dodge, block, hits, stunned, attack, charge, knockdown, get-up (section 3) | Every hero |
| `02-skills.png` | 5 × 3 (307 × 341 cells) | Skill poses, victory, intro, knockout, the tool, avatar, KO portrait, three medallions, passive prop (sections 3 and 6.1) | Every hero |
| `03-effects.png` | 6 × 4 (256 × 256 cells) | All 24 effect frames (section 5) | Every hero |
| `04-bust.png` | single | The high-resolution bust | Every hero |
| `05-kit.png` | 5 × 4 | Skill strips, summons, objects, projectiles, decals (3.4, 6.2) | When the kit needs it; every SR and SSR |
| `m-<form>-1.png`, `-2.png` | 5 × 4, 5 × 3 | A full body set per lasting form, mount or weapon, plus its transition (section 4) | When the kit has one |
| Cutscene art | — | Special cutscene art (`STYLE_GUIDE.md`, rarity ladder) | S and higher, once the game supports it |
| `sprite-plan.json` | — | Frame names, holds, anchors and attachment points (7.3); written during processing | Every hero |

All sources: transparent PNG, equal cells with clear gutters (at least 6% of the cell), one subject per cell, no text,
grid lines or ground shadows. Every figure is 205 px from feet to head, feet on a baseline 20 px above the cell's
bottom; the build packs body frames into 256 px cells.

---

## 3. Body frames (all tiers)

Full-body frames face **screen-right** in three-quarter view (the game mirrors them), at one body scale, feet on one
baseline. The figure from feet to the top of the head fills about **80% of the cell height**; only a raised tool or
effect may use the space above. Same face, outfit and tool in every cell.

### 3.1 Idle, locomotion and defence (16 frames: sheets 01, 02 and 05)

| # | Name | Beat | Hold (ms) | Notes |
|---|---|---|---|---|
| 1 | `idle-1` | Ready stance | 420 | Weight centred, tool held, the hero's resting expression |
| 2 | `idle-2` | Breath | 420 | Chest and shoulders up 2–3%, a small secondary motion (hair, cape, tool sway). The hero's **quirk** may show here (tapping a foot, adjusting glasses) |
| 3 | `run-1` | Contact, left foot forward | 90 | Heel down, arms opposite the legs |
| 4 | `run-2` | Passing / down | 90 | Body at its lowest, legs crossing |
| 5 | `run-3` | Contact, right foot forward | 90 | Mirror of `run-1` in stride, not a mirrored image |
| 6 | `run-4` | Passing / up | 90 | Body at its highest, one foot pushing off |
| 7 | `dash` | Burst forward | 160 | Strong forward lean, trailing hair or cloth; used for dashes, gap closers and knockback recovery |
| 8 | `dodge` | Sidestep | 180 | Body twisted away, weight on the back foot; reads as an evasion, not a hit |
| 9 | `block` | Guard | held | Tool or arms raised across the body, braced stance |
| 10 | `hit-light` | Flinch | 140 | Head and shoulders snapped back, eyes squeezed |
| 11 | `hit-heavy` | Stagger | 220 | Whole body thrown back, off balance, one foot lifted |
| 12 | `stunned` | Dazed loop | held | Slumped, unfocused eyes; stars and status icons are drawn by the game |
| 13 | `knockdown` | Thrown down | 260 | Mid-fall, body near horizontal, tool still held |
| 14 | `get-up` | Recover | 240 | One knee and one hand on the floor, pushing up |
| 15 | `ko-fall` | Defeated, falling | 260 | Losing grip on the tool |
| 16 | `ko-down` | Defeated, on the floor | held | Lying down, eyes closed or dazed, tool beside them. Fits a wide cell: keep it within the cell's lower half |

### 3.2 Attacks, skills and endings (12 frames: sheets 03 and 04)

| # | Name | Beat | Hold (ms) | Notes |
|---|---|---|---|---|
| 1 | `attack-windup` | Anticipation | the kit's `windup` | Body coiled, tool drawn back, eyes on the target |
| 2 | `attack-strike` | Contact | 80 | Full extension, tool at the end of its arc; ranged heroes at the moment of release |
| 3 | `attack-follow` | Follow-through | 110 | Momentum carries past the target, cloth and hair trailing |
| 4 | `attack-recover` | Settle | rest of `recover` | Returning to stance, between `attack-follow` and `idle-1` |
| 5 | `charge-hold` | Gathering power | held | Low stance, energy at the hand or tool (the glow itself is an effect, section 5) |
| 6 | `charge-release` | Heavy blow | 120 | Bigger, more committed than `attack-strike` |
| 7 | `active-ready` | Skill anticipation | 180 | The hero prepares the active skill (draws the tool, reaches for the prop) |
| 8 | `active-cast` | Skill release | 260 | The skill's defining moment, with room for its effect |
| 9 | `special-ready` | Special anticipation | 220 | Most dramatic build-up: the pose the cutscene cuts away from |
| 10 | `special-cast` | Special release | 320 | The biggest pose the hero has |
| 11 | `victory` | Win | held | A personal celebration that shows the hero's personality and quirk |
| 12 | `intro` | Entrance | 600 | The hero's arrival or taunt at the start of a match |

### 3.3 Timing and motion rules

- **Holds** above are defaults; record any change in `sprite-plan.json`. Run frames speed up with movement speed.
- **Arcs.** The tool tip, head and hands follow smooth arcs across `attack-windup` → `attack-recover`. Check by
  overlaying the four frames: the tool tip should trace one curve.
- **Weight.** Heavier builds sink lower in `run-2` and recover slower; light builds bounce higher in `run-4`.
- **Silhouette change.** Each frame's silhouette must differ clearly from the one before it; two near-identical frames
  read as a stutter.
- **Melee vs ranged.** The strike shows the attack style from `STYLE_GUIDE.md` 1.6: a swing, thrust, shot, throw, cast
  or kick. A ranged hero's `attack-strike` is the release, with the muzzle, hand or tool tip clear for the projectile.
- **Dual-wielders and two-handed tools** keep both items in every frame, in the same hands and at the same scale.

### 3.4 Skill strips (SR and higher)

A skill strip is a short animation for one skill state that the base frames can't carry: Ari's launch and landing,
Malik's uppercut, the Diver's dive. One row, 4–8 cells, same body scale and baseline as the body sheets.

- Beats: anticipation → action (1–3 cells) → impact or hold → recovery. Add a **cancel** cell when the skill can be
  interrupted or lose its target.
- Name cells `<skill>-<beat>` (e.g. `dive-start`, `dive-travel`, `emerge`) and record holds in `sprite-plan.json`.
- How many strips a hero gets is set by the rarity ladder (`STYLE_GUIDE.md`).

---

## 4. Morphs, forms, mounts and weapon swaps

A **morph** is any change of body: a transformation, a stance, a mount, a costume form or a different held weapon.

| Morph kind | Example | Required art |
|---|---|---|
| **Lasting form** (lasts several seconds and moves or attacks) | Stage Magician's forms, a transformation | A full set of `m-<name>-01` … `05` sheets (all 28 body frames), so the form is as smooth as the base body |
| **Mount or vehicle** | Royal Guard mounted | A full body set of the mounted hero, mount included. Mounted frames may be taller; the build keeps the rider's scale |
| **Weapon or tool swap** | Blacksmith's blades | A full body set per weapon when the weapon shows in the silhouette; only sheets `03` and `04` when the weapon is visible in attacks only |
| **Skill-only pose** (exists only during one skill) | A held channel pose | A skill strip (3.4), not a morph |

Every morph also needs:
- **`<name>-in`**, 3 cells: the transformation itself (start, peak with flash or burst, settled new form);
- **`<name>-out`**, 2 cells: back to the base body;
- a **transition effect** (the last cell of the morph's transition sheet);
- the same face and signature trait, recognisable in every form;
- a different silhouette from the base body, so players see the change at arena size.

---

## 5. Effects

Effects are separate sprites, never painted into body frames (except the small glow in `active-cast` and
`special-cast`). Painterly glows in the hero's effect colours (colour story, `STYLE_GUIDE.md` section 6) with warm
gold highlights, soft edges and padding inside the cell.

### 5.1 Effect types and frame counts

| Effect | Frames | Layer | Blend | Notes |
|---|---|---|---|---|
| **Attack trail** (melee) | 3: start, full arc, fade | front | add | The arc of `attack-strike`, matching the tool's path |
| **Projectile** (ranged) | spawn 1 + flight loop 2–3 | front | normal (solid objects) or add (energy) | Points right; the game rotates it. Solid objects keep outlines |
| **Charged attack** | 3, bigger than the trail | front | add | Same shape language, brighter |
| **Impact burst** | 3: flash, expand, dissipate | front | add | The landed hit; one per attack type |
| **Charge-up glow** | loop of 2 | back + front | add | Around the hand or tool in `charge-hold` |
| **Active skill** | 3–6 | as needed | as needed | Its zone, projectile, aura or object; see 5.2 |
| **Special skill** | 4–8 | back, ground and front | as needed | The big moment, layered (5.2) |
| **Ground zone or decal** | spawn 1, loop 2, expire 1 | ground | normal or add | Drawn in the arena's top-down three-quarter perspective; the game scales it to the zone radius |
| **Aura or buff** | loop of 2 | back | add | Around the body, below the hero's silhouette edge |
| **Heal** | 3 | front | add | Rising motes or a soft burst; never confusable with damage |
| **Shield** | on 1, loop 1–2, break 2 | front | add | Translucent, the hero visible through it |
| **Summon in / out** | 3 each | front | add | A puff or flash in the hero's effect colours |
| **Morph transition** | 3 | front | add | Matches the `<name>-in` cells |

### 5.2 Layers

Split a skill into only the layers it needs, in draw order:

1. **Ground telegraph** (the warning area, in arena perspective)
2. **Back effects** (behind the body: auras, wind-ups, portals)
3. **Body** (the hero's frame)
4. **Held or released props** (thrown tools, summons, objects)
5. **Target overlays** (marks and scans on the enemy)
6. **Front effects** (trails, bursts, sparks)

Hazard edges and the space a skill occupies stay readable through the spectacle.

### 5.3 Effect rules

- **Colour.** Hero effect colours plus warm gold. Damage reads warm and sharp; healing soft and rising; control (root,
  freeze, stun) cool and geometric. Neon only for magic.
- **Size.** Effects sized to gameplay: a melee trail matches the attack range; a zone fills its cell edge to edge
  because the game scales it to the radius.
- **No hero-made status art.** Burn, poison, wet, freeze, stun stars and buff icons are **shared assets** (6.4), drawn
  once for the whole game; heroes don't redraw them.
- **Distinct per skill.** Each skill's effect has a shape motif of its own, so players can tell skills apart without
  icons.

---

## 6. Everything else a hero ships

### 6.1 Identity art (`02-skills.png` and `04-bust.png`)

| # | Name | Used in | Rules |
|---|---|---|---|
| 1 | `avatar` | Roster, select screen, HUD | Head and shoulders in a circle-friendly crop, facing right, the hero's resting expression |
| 2 | `bust-small` | Fallback only | Chest-up portrait; the build uses `bust.png` |
| 3 | `ko-portrait` | Results | Defeated, dazed expression |
| 4 | `passive-icon` | HUD, skill sheet | Circular bronze-rim medallion (`STYLE_GUIDE.md` 1.3) |
| 5 | `active-icon` | HUD, skill sheet | Same rim |
| 6 | `special-icon` | HUD, skill sheet, signature Gacha card | Same rim |

`bust.png` is the high-resolution headbust (cutscenes, draft, HUD); the hero icon is cropped from it automatically
(`art/icon-crops.json` nudges the framing).

### 6.2 Kit objects (`kit.png`)

| Object | Frames |
|---|---|
| **Summon or companion** (bulldog, drones, puppets, bees) | `idle-1`, `idle-2`, `move-1`…`move-4`, `attack-ready`, `attack-strike`, `attack-recover`, `hit`, `spawn`, `defeat`: 12 cells, at the hero's body scale |
| **Placed object or terrain** (traps, fossils, signs, turrets) | `spawn`, `idle` (1–2), `trigger` or `active`, `break` or `expire` |
| **Thrown or released prop** (a tool that leaves the hand) | The prop alone, pointing right, with a matching empty-hand pose in the body frame |
| **Passive prop** | One solid outlined item that represents the passive |

### 6.3 Presentation (by tier)

| Asset | Who | Notes |
|---|---|---|
| Special cutscene art | Per the rarity ladder | B–S: the shared bust card. SR and up: custom art per `STYLE_GUIDE.md` |
| Signature Gacha card | Every hero | Uses the special icon automatically; custom art only if the card should look different |
| Home arena | Optional | `art/PROMPTS_ARENAS.md` |
| Chat emote | Optional | `art/PROMPTS_UI.md` |

### 6.4 Shared assets (made once, not per hero)

Status-effect overlays (burn, poison, bleed, wet, freeze, stun, sleep, root, slow, blind, silence, charm, confuse,
mark), buff markers (shield, haste, empower, fortify, super armour, invulnerable), damage and heal numbers, hit flash,
dodge afterimage, shadows, team rings, the cutscene card frame. These live in the game's code or `art/raw/ui/`; a hero
never needs to supply them.

### 6.5 Drawn by the game, not by artists

Shadows, team and target rings, hit flash, squash and stretch, lean, attack smears, dodge afterimages, knockback dust,
screen shake, floating numbers and status icons. Don't paint these into frames.

---

## 7. Files and hand-off

### 7.1 Folder and names

`art/raw/<hero-id>/`, where the id is the fighter's `id` in `src/data/`. Sheet names exactly as in section 2; frame
names exactly as in sections 3–6.

### 7.2 Source requirements

- Transparent PNG (a removable flat background is tolerated; the build strips it).
- Equal cells, clear gutters, one subject per cell, nothing crossing into a neighbour.
- Every image exactly 1536 × 1024 px, in the grid its prompt states.
- No text, numbers, frames, grid lines or ground shadows.

### 7.3 `sprite-plan.json`

One per hero, next to the sheets. For each frame: its sheet and cell, hold in ms if not the default, and the anchor
(the feet for body frames). For each hero: attachment points as fractions of the cell, which effects and props
attach to.

```json
{
  "hero": "florist",
  "facing": "screen-right",
  "frames": { "attack-strike": { "sheet": "03-body-attack", "cell": 2, "holdMs": 80 } },
  "attach": { "hand": [0.62, 0.48], "head": [0.5, 0.16], "chest": [0.5, 0.42], "muzzle": [0.9, 0.44] },
  "effects": { "attack-trail": { "sheet": "effects", "cells": [1, 2, 3], "layer": "front", "blend": "add" } }
}
```

### 7.4 Quality checks

Before accepting a sheet (after `STYLE_GUIDE.md` section 4):

1. **Consistency:** same face, signature trait, outfit, tool and scale in every frame; compare with the approved idle.
2. **Style:** idle next to the reference heroes at arena size (`STYLE_GUIDE.md` 7.1, step 3).
3. **Size:** `npm run art:sizes -- --check`.
4. **Loops:** idle, run and effect loops play without a pop at the seam.
5. **Arcs and contact:** the attack frames trace one arc; the strike lands where the trail and impact appear.
6. **Both facings**, at phone size and in a 5-player Battle Royale.
7. **Silhouettes:** every frame distinct from its neighbours and readable at 48 px.
8. **Completeness:** every row of the worksheet (section 8) has its art.

---

## 8. Worksheet: list the art before generating

Copy this per hero, fill it from the kit, and keep it in the hero's design notes.

| Item | Source | Status |
|---|---|---|
| Identity card | `STYLE_GUIDE.md` 1.1a | |
| `01-body.png` and `02-skills.png` (28 frames + tool) | section 3 | |
| `02-skills.png` (portraits, icons), `04-bust.png` | 6.1 | |
| `03-effects.png` | 5 | |
| Morphs, each with `-in` / `-out` and a transition effect | 4 | |
| Summons, objects, props in `kit.png` | 6.2 | |
| Skill strips (count from the rarity ladder) | 3.4 | |
| Cutscene art (per tier) | `STYLE_GUIDE.md` rarity ladder | |
| `sprite-plan.json` | 7.3 | |
| Colour-story row | `STYLE_GUIDE.md` section 6 | |

---

## 9. Engine work this standard needs

The art can be made now; the game needs these before it can show it (tracked as one engineering task):

1. **Build:** slice the redo sheets (`01`–`11`, `kit-*`, `m-*`, `s-*`, `c-*`) by name and layout; read
   `sprite-plan.json`; pack body frames into atlases anchored by the feet; keep running `heroSize`.
2. **Loader:** load the new atlases, with a fallback chain new format → SR2 → older art, so un-migrated heroes keep
   working.
3. **Pose mapping:** extend `src/render/motionPose.ts` from 8 poses to the 28 frames with holds: the 4-frame run
   paced by speed, `idle-1`/`idle-2` breathing, the four-beat attack, hit-light vs hit-heavy from damage, dodge and
   block from the sim's events, knockdown and get-up from knockdowns, `ko-fall` → `ko-down`.
4. **Victory and intro:** show `victory` on the result screen and `intro` at the start of a match.
5. **Effects:** play effect sprites by name with their frame counts, layers and blend modes.
6. **Cutscenes:** the tiered cutscene formats from the rarity ladder, keeping the Full / Short / Off settings.

None of this changes the sim, so online rules (`npm run pvp:version`) are unaffected unless a kit changes.
