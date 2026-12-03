# Hero sprite redo: ChatGPT prompts

Everything needed to recreate every hero's sprites with ChatGPT: the body frames, skill art, morphs, effects,
portraits and icons, drawn for the **revamped skills** in [docs/SKILL_REVAMP.md](../docs/SKILL_REVAMP.md). It covers
all 65 heroes in **345 images** (4 per hero, plus kit art and morphs).

- **What to draw** is defined in [SPRITE_STANDARD.md](SPRITE_STANDARD.md), and **how it looks** in [STYLE_GUIDE.md](STYLE_GUIDE.md).
- **This file** is the workflow and the shared rules. Each hero's filled, copy-paste prompts are in
  `art/redo/<hero-id>/PROMPTS.md`, listed in [redo/INDEX.md](redo/INDEX.md).
- **Processing:** Claude processes the finished images later (section 7). Until then nothing here changes the game.

---

## 1. The one rule: every image is 1536 × 1024

**Every image in the redo is exactly 1536 × 1024 px, landscape.** That is one of ChatGPT's native output sizes, so
nothing is resized before processing and every sprite of every hero ends up at the same resolution. Frames are packed
several to an image at the size the game uses (the game stores body frames in 256 px cells), so no detail is wasted.

| Image | Grid | Cell | Contents |
|---|---|---|---|
| A `01-body.png` | 5 × 4 | 307 × 256 | The 20 movement, defence and attack frames |
| B `02-skills.png` | 5 × 3 | 307 × 341 | Skill poses, victory, intro, knockout, the tool, avatar, KO portrait, 3 skill icons, passive prop |
| C `03-effects.png` | 6 × 4 | 256 × 256 | All 24 effect frames (no character) |
| D `04-bust.png` | single | — | The high-resolution bust, centred |
| Kit `05-kit.png` | 5 × 4 | 307 × 256 | Skill strips, summons, objects and decals (only heroes whose kit needs them) |
| Morph `m-<form>-1.png`, `-2.png` | 5 × 4, 5 × 3 | as A and B | A full body set in that form, plus the transition |

**Body scale, in every figure cell of every hero:** the figure is **205 px** from feet to the top of the head, the
feet stand on a baseline **20 px above the cell's bottom edge**, and the figure faces **screen-right** in
three-quarter view. One hero is drawn the same size in every frame, and every hero the same size as the others.
Processing evens out small differences (`tools/art/heroSize.ts`).

**If ChatGPT returns another size**, don't crop or resize it: ask again with "the image must be exactly 1536 × 1024
px".

## 2. Visual references: attach these to every hero's chat

These five heroes define the style (`STYLE_GUIDE.md`, top). Image tools accept only a few references per request, so
they are combined into **two files**; attach both to every image request:

| File | Contents |
|---|---|
| `art/redo/_references/style-sheets.jpg` | The five heroes' full sheets (body poses, icons, effects) plus the Deep-Sea Diver's skill layers |
| `art/redo/_references/style-busts.jpg` | The five busts |

With the hero's approved `01-body.png`, that's 3 references per request. Every hero except the five references gets a
**brand-new look** from its identity card (`art/IDENTITY_CARDS.md`), so the hero's current art is never attached. The individual files
are shown below for reading; don't attach them separately.

### Royal Guard (Aveline)

`art/raw/royal-guard/sr2-main.png` · `art/raw/royal-guard/bust.png`

![Royal Guard reference sheet](raw/royal-guard/sr2-main.png)
![Royal Guard bust](raw/royal-guard/bust.png)

### Astronaut (Ari)

`art/raw/astronaut/sr2-main.png` · `art/raw/astronaut/bust.png`

![Astronaut reference sheet](raw/astronaut/sr2-main.png)
![Astronaut bust](raw/astronaut/bust.png)

### Deep-Sea Diver (Maris)

`art/raw/deep-sea-diver/combat.png` · `art/raw/deep-sea-diver/skill-layers.png` · `art/raw/deep-sea-diver/bust.png`

![Deep-Sea Diver combat sheet](raw/deep-sea-diver/combat.png)
![Deep-Sea Diver skill layers](raw/deep-sea-diver/skill-layers.png)
![Deep-Sea Diver bust](raw/deep-sea-diver/bust.png)

### Pastry Sculptor (Bastien)

`art/raw/pastry-sculptor/sr2-main.png` · `art/raw/pastry-sculptor/bust.png`

![Pastry Sculptor reference sheet](raw/pastry-sculptor/sr2-main.png)
![Pastry Sculptor bust](raw/pastry-sculptor/bust.png)

### Meteorologist (Mira)

`art/raw/meteorologist/sr2-main.png` · `art/raw/meteorologist/bust.png`

![Meteorologist reference sheet](raw/meteorologist/sr2-main.png)
![Meteorologist bust](raw/meteorologist/bust.png)

**Extra references for kit art** (attach only when the hero's kit has that kind of art):

| Kind | File |
|---|---|
| Mounts, morph body sets | `art/raw/royal-guard/sr2-extra.png` |
| Weather, zones and ground effects | `art/raw/meteorologist/sr2-extra.png` |
| Movement phases (skill strips) | `art/raw/astronaut/sr2-extra.png` |
| Summons and companions | `art/raw/animal-trainer/sr2-extra.png` |

**The hero's identity** comes from its card in [IDENTITY_CARDS.md](IDENTITY_CARDS.md) (written into message 1), not from
its current art. Once the new `01-body.png` exists, attach it to every later image of that hero as the identity anchor.

---

## 3. Where to save: one folder per hero

```
art/redo/
  INDEX.md                       every hero, tier and image count
  <hero-id>/                     e.g. art/redo/chef/
    PROMPTS.md                   that hero's prompts (generated)
    01-body.png                  ← save ChatGPT's images here
    02-skills.png
    03-effects.png
    04-bust.png
    05-kit.png                   (only if the hero has kit art)
```

- **One folder per hero.** Use the exact file names from the checklist when you can; if you keep ChatGPT's own names, processing still recognises each sheet by its grid, as long as each hero's images stay in its own folder.
- **PNG**, straight from ChatGPT, no edits, no resizing. Don't add borders, backgrounds or watermarks.
- **One image per file.** If ChatGPT returns two options, save only the chosen one.
- **Redos replace in place**: delete or overwrite the rejected image so only the chosen one is in the folder.
- Keep `art/raw/` as it is; the redo lives entirely in `art/redo/` until processing.

---

## 4. What every hero gets

Every hero, every tier: **4 images**.

| File | Cells |
|---|---|
| `01-body.png` | `idle-1`, `idle-2`, `run-1`…`run-4`, `dash`, `dodge`, `block`, `hit-light`, `hit-heavy`, `stunned`, `attack-windup`, `attack-strike`, `attack-follow`, `attack-recover`, `charge-hold`, `charge-release`, `knockdown`, `get-up` |
| `02-skills.png` | `active-ready`, `active-cast`, `special-ready`, `special-cast`, `victory`, `intro`, `ko-fall`, `ko-down`, `tool`, `avatar`, `ko-portrait`, `passive-icon`, `active-icon`, `special-icon`, `passive-prop` |
| `03-effects.png` | Basic trail or projectile (3), impact (3), charged (3), charge glow (2), dash trail, active effect (6), special effect (6) |
| `04-bust.png` | The bust |

Together these are the 28 body frames of SPRITE_STANDARD section 3, the same for every tier, and the full effect set.

### Extra images by kit and tier

| File | What | Who |
|---|---|---|
| `05-kit.png` (`-1`, `-2` …) | Skill strips, summons (12 frames each), objects, projectiles, overlays and ground decals, 20 per image | Heroes whose kit spawns things or has a skill strip; every SR and SSR (special strip) |
| `m-<form>-1.png`, `m-<form>-2.png` | A morph: the body set in that form, then its skill poses and the transition (`<form>-in-1…3`, `<form>-out-1…2`, `<form>-fx`) | Stage Magician (mirror, ember, silk), Blacksmith (cleaver, rapier, greatblade), Royal Guard (mounted), Mechanic (mech suit), Scientist (Eureka monster) |

**Not yet:** special cutscene art (SPRITE_STANDARD 6.3) waits until the game supports tiered cutscenes.

**Costume and effect richness** follow the rarity ladder (`STYLE_GUIDE.md` 1.9); each hero's message 1 states its
tier's costume and effect baseline and its new skills. Movement frames are the same for every tier.

---

## 5. How to run one hero's chat

1. **New chat:** open a **new ChatGPT chat** for the hero, and use one chat per hero, so the face stays the same
   across every image.
2. **References:** attach the two combined style sheets (section 2), and `01-body.png` once it exists.
3. **Message 1:** paste message 1 from the hero's `PROMPTS.md` (style and character). Wait for "ready".
4. **Body first:** send the `01-body.png` prompt and check it against section 6. Regenerate until the
   **idle-1** frame is right: the face, skin tone, hair, build, costume and tool. This frame becomes the hero's
   identity anchor.
5. **The rest, in order:** send the remaining prompts one at a time, attaching the approved `01-body.png` to each.
   - **Effects:** `03-effects.png` has no character in it.
   - **Morphs:** start with the morph's `01` sheet and approve it before the rest.
6. **Save:** save each image into the hero's folder. Exact names help but aren't required: processing recognises each sheet by its layout.
7. **Fixing one frame:** reply "redo cell N only, keep everything else identical" rather than starting the sheet
   over. If the whole sheet drifts, start again from step 4 in a new chat.

**Order across the roster:** batch by tier, starting with the heroes players see first (the Story starters Chef,
Firefighter and Nurse), then B, A, S, SR and SSR. Finish one hero completely before the next, so a half-done hero
never mixes styles in the game.

---

## 6. Check every image before saving

| Check | Pass when |
|---|---|
| Size | Exactly 1536 × 1024 px |
| Background | Transparent (or one flat colour), no gradient, floor or shadow |
| Grid | The stated grid, clear gutters, nothing crossing a cell edge, nothing cropped |
| Scale | Figure cells: the same height in every cell (205 px), feet on one baseline |
| Identity | Same face, skin tone, hair, build, signature trait, costume and tool as the approved idle |
| Identity card | Skin tone, hair, age and build as written in message 1, not the generator's default look |
| Skills | The skill poses and effects show the new skills in message 1 (the props they name are visible) |
| Style | Next to the five references: same outlines, rendering, light and proportions |
| Facing | Bodies face screen-right; projectiles point right |
| Text | No letters, numbers or labels anywhere (the Boxer's count cards are the only exception) |
| Content | Each cell shows what its line in the prompt asks for, in the stated order |

---

## 7. Hand-off: processing (done by Claude)

When a hero's folder is complete, ask Claude to process it. Processing will:

1. **Check:** check every file's name and size, and that the hero's checklist is complete;
2. **Slice:** slice each sheet by its layout, remove leftover backgrounds and fringes, and anchor body frames by the
   feet;
3. **Pack and size:** pack the frames into the game's atlases and normalize the hero's size (`npm run art:sizes`);
4. **Wire up:** keep the kit art names the game already uses (for example `sr-bulldog-*` and `sr-astronaut-*`) so
   skills keep working;
5. **Report:** report any cell that fails section 6, for a "redo cell N" fix.

Showing all 28 body frames in the game needs the engine work in SPRITE_STANDARD section 9. Until that lands,
processing can still build the SR2 subset (idle, run, windup, strike, charge, active, special, KO) from the new
sheets, so redone heroes show their new look straight away.

**Current path (2026-12-03):** `npm run art:redo-adapt` turns each complete hero folder (01–04) into
`art/raw/<id>/sr2-main.png` + `bust.png` (the old files are kept as `*.pre-redo.png`), then `npm run art` and
`npm run art:sizes` build the game art. The adapter strips flat backgrounds, reads off-grid sheets by object order,
and enlarges figure frames ×1.4 so heroes land at the roster's size target.

---

## 8. Not in the per-hero files

### 8.1 Shared status effects (made once for the whole game)

SPRITE_STANDARD 6.4: one set for every hero. Save to `art/redo/_shared/`, using the same rules as section 1. Paste
the style paragraph from any hero's message 1 first, then:

```
Shared status-effect overlays for the Job Wars arena, drawn small and readable over any fighter. Painterly glows and icons, warm outlines.
Output: ONE image, exactly 1536 × 1024 px (landscape), fully transparent background. A strict grid of 3 columns × 2 rows: six equal 512 × 512 px cells. Every subject sits alone inside its own cell with at least 24 px of empty padding. No text, numbers or labels.
Cells, left to right, top row first:
<the six names for this sheet, from the table below>
```

| File | Cells |
|---|---|
| `status-1.png` | burn (flames licking up), poison (green bubbles), bleed (red droplets), wet (water drips), freeze (ice crust), stun (circling stars) |
| `status-2.png` | sleep (drifting "z" shapes drawn as soft curls, no letters), root (vines gripping the feet), slow (a heavy sand-clock weight), blind (a dark mist band), silence (a sealed-mouth ribbon), charm (floating hearts) |
| `status-3.png` | confuse (swirling spirals), mark (a target reticle), glitch (pixel shards), weaken (a cracked sword), armour break (a cracked shield), disarm (a falling tool) |
| `status-4.png` | shield (a translucent bubble), haste (speed streaks), empower (a rising red aura), fortify (a stone aura), super armour (a gold outline glow), invulnerable (a white-gold radiance) |
| `status-5.png` | airborne (a whirlwind under the feet), spicy (chili flames), hearty (a warm heart glow), light (feather motes), life support (a heartbeat pulse ring), cleanse (a sparkle burst) |

### 8.2 Other art

Gacha cards and devices, arena props, UI emblems and arenas have their own prompt documents:
[PROMPTS_CARDS.md](PROMPTS_CARDS.md), [PROMPTS_PROPS.md](PROMPTS_PROPS.md), [PROMPTS_UI.md](PROMPTS_UI.md) and
[PROMPTS_ARENAS.md](PROMPTS_ARENAS.md).
- **If they're redone too,** generate them at 1536 × 1024 as well, in the grid their document describes, and save
  them to `art/redo/_cards/`, `_props/`, `_ui/` or `_arenas/`.
- **Arenas are a full painting,** not a grid.

---

## 9. Updating the prompts

The per-hero files are generated by `tools/art/redoPrompts.ts`. Don't edit a hero's `PROMPTS.md` by hand. Change
the source and regenerate:

```bash
npm run art:redo-prompts
```

| Change | Where |
|---|---|
| A hero's identity (face, skin tone, age, build, signature trait) | `art/ROSTER_SPRITE_MIGRATION.md`; for the newer SR and SSR heroes, `NEWER` in the script |
| Skills, tier, role, colours | The fighter data in `src/data/` |
| Kit art lists (summons, morphs, strips) | `KITS` in the script |
| The shared prompt wording | `STYLE_BLOCK`, `FORMAT` and `BODY` in the script |

**Before generating:**
- **Skye (Pilot):** the gender isn't recorded. The prompt file has a placeholder; fill it in on the identity card
  first.
- **Heritage and personal quirks:** these aren't on any card yet (`STYLE_GUIDE.md` 8.2). Add them to the card if
  you want the redo to carry them.
