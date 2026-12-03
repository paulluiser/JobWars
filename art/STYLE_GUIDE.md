# Job Wars art style guide

**Read this before creating or changing any character, card, icon or effect art.**

The reference standard is five heroes: **Aveline (Royal Guard)**, **Ari (Astronaut)**, **Maris (Deep-Sea Diver)**,
**Bastien (Pastry Sculptor)** and **Mira (Meteorologist)**. Every new or revised asset must look like it belongs on the
same sheet as these. Older art that doesn't match is migrated toward this standard (section 7). Rarity is shown through
costume, skills, effects and cutscenes (1.9), never through a different drawing style.

Companion documents: [SPRITE_STANDARD.md](SPRITE_STANDARD.md) (what to draw: frames, morphs, effects, files) and
[ROSTER_SPRITE_MIGRATION.md](ROSTER_SPRITE_MIGRATION.md) (per-hero designs for the older roster).

**Reference files: attach these to every character generation, every time**

| Hero | Files |
|---|---|
| Royal Guard | `art/raw/royal-guard/sr2-main.png`, `art/raw/royal-guard/bust.png` |
| Astronaut | `art/raw/astronaut/sr2-main.png`, `art/raw/astronaut/bust.png` |
| Deep-Sea Diver | `art/raw/deep-sea-diver/combat.png`, `art/raw/deep-sea-diver/skill-layers.png`, `art/raw/deep-sea-diver/bust.png` |
| Pastry Sculptor | `art/raw/pastry-sculptor/sr2-main.png`, `art/raw/pastry-sculptor/bust.png` |
| Meteorologist | `art/raw/meteorologist/sr2-main.png`, `art/raw/meteorologist/bust.png` |

If the generator limits attachments, keep the five full-body sheets and drop busts first (keep one bust: the
Astronaut's). Add the hero's own approved idle and bust once they exist. For kit art, also attach the closest
supplemental sheet (`art/raw/royal-guard/sr2-extra.png` for mounts, `art/raw/meteorologist/sr2-extra.png` for
weather and zone effects, `art/raw/astronaut/sr2-extra.png` for movement phases). Never use another migrated hero as
the style reference: copies of copies drift.

---

## 1. Style bible

### 1.1 Full-body sprites (combat, roster, knockout)

- **Proportions.** Chibi but solid. Every hero shares one proportion system, so the roster reads as one cast:

  | Measure | Standard |
  |---|---|
  | Height | About **2.5–3 heads** from feet to the top of the head; every hero stands the same height in the arena |
  | Head | Large, about a third of the standing height; same eye size range across heroes |
  | Hands and boots | Chunky, about the size of the face from brow to chin; same chunkiness for every build |
  | Torso and legs | Compact torso; legs about a third of the height (longer shins only as a signature trait, e.g. the Mentalist) |
  | Width | Set by build: slim, average, athletic, stocky, heavy. Builds change **width and posture, never height** (Malik, Aveline, Bastien and Maris are wider, not taller) |
  | Age | Changes posture, face and hair (a stoop, laugh lines, grey hair), not body size |

  Check a new hero against the five references at arena size: the head, hands and height must match; only width,
  posture and features differ.
- **Rendering.** Painterly **semi-realistic anime** rendering on a chibi body:
  - clear anime shapes with soft painted gradients, broad readable shadows, and selective seams and folds;
  - a warm rim light;
  - small specular highlights on metal, glass and eyes.
  Keep the finish visibly 2D and anime. Avoid photoreal skin pores, dense all-over fabric grain and polished 3D-style highlights.
- **Outlines.** A thin to medium **warm dark-brown contour** (about `#2a1d14`), slightly heavier on the outer silhouette and lighter on interior lines. No pure black outlines.
- **Light.** A key light from the **upper left**, warm bounce from below, and a subtle cool shadow side.
- **Facing.** Full-body poses face **screen-right**, in three-quarter view. The game flips them for the other side.
- **Faces.** Expressive anime eyes with a catchlight, readable eyebrows, and a mouth that shows the action (gritted teeth on a strike, a shout on a special). Keep the same face across every cell.
- **Scale.** In the pose cells (1–8) the hero's head-to-feet height fills about **80% of the cell height**; a tool raised
  above the head may use the space left. The build then evens out every hero to the same standing height
  (`tools/art/heroSize.ts`) and warns when a sheet needs more than a ±20–25% correction: regenerate that sheet rather
  than stretching it.
- **Silhouette.** Readable at **48 px tall**: the job tool, hair shape and one signature colour must be recognisable at arena scale.
- **Tools.** Keep the job tool visible, clearly held and complete in carried poses. For throws, deployment and
  retrieval, show a matching hand pose and move the tool to its own layer.
- **Colour story.** One dominant costume colour, one accent colour and one metal (gold, brass, copper or silver). Saturated but warm. Avoid neon, except in magic effects.

### 1.1a Every character is a distinct individual: identity and diversity

A consistent **style** never means a consistent **face**. Each hero must be recognisable from the face and silhouette
alone, with the costume and tool hidden. Never generate from a single base face or body and recolour it.

**Every hero has an identity card**, written before any art and kept in the hero's design notes (for the older
roster, `ROSTER_SPRITE_MIGRATION.md`). Every line is required:

| Field | What to record |
|---|---|
| Gender | Woman, man or nonbinary (matches `gender` in the fighter data) |
| Heritage and skin tone | The hero's heritage (a real-world region or mix), and the skin tone on the scale below, with undertone |
| Age band | Young adult (18–29), adult (30–44), middle-aged (45–59) or elder (60+) |
| Build | Slim, average, athletic, stocky or heavy, plus posture |
| Face | Shape, eyes, brows, nose, mouth (table below) |
| Hair | Type (straight, wavy, curly, coily, locs or braids, shaved, bald), silhouette, colour; facial hair |
| Unique features | At least **one signature trait no other hero has**, plus any marks: scars, freckles, glasses, prosthetics, vitiligo, hearing aids, tattoos |
| Quirk | A habit or mannerism that shows in `idle-2`, `victory` or `intro` (adjusts glasses, spins a tool, hums) |
| Trait | The personality in one line, shown by the resting expression |

**Spread the roster evenly.** Before writing a card, check the roster distribution (section 8) and pick what the
roster, the tier and the role have least of. Targets, for the whole roster **and within each tier and role**:

| Dimension | Target |
|---|---|
| Gender | Roughly equal women and men; nonbinary heroes present. No tier or role more than 60% one gender |
| Skin tone | Six bands: very light, light, light-medium or olive, medium or tan, medium-deep or brown, deep. Each band at least 10% of the roster; none above 25% |
| Heritage | Heroes from every world region; no region dominates a tier or role |
| Age | Every age band at least 15% of the roster, for women and men alike |
| Build | No build above 30%; heavy and stocky builds across all genders |
| Hair | No hair type above 30%; vary colour too (black, brown, auburn, red, blond, grey, white, dyed) |
| Visible differences | Glasses, prosthetics, mobility aids, hearing aids, vitiligo, scars: present across the roster, drawn as part of a capable fighter |

**Respectful depiction.** Draw features as real, varied people, never as caricature. Heritage shows in the face, skin
and hair; cultural or religious dress only when it belongs to the character and is drawn accurately. No stereotyped
job-heritage pairings.

**Hold the design against drift.** Image generators pull towards one default look (light-medium skin, brown wavy
hair, young adult). State skin tone, hair type, age and build explicitly in every prompt, attach the hero's approved
bust once it exists, and compare the result with the identity card before accepting it: the roster audit (section 8)
found several heroes drawn lighter, younger and with browner, wavier hair than their cards.

**Vary these on purpose, and record the choices in the hero's colour-story row (section 6):**

| Trait | Vary across the roster |
|---|---|
| **Face shape** | Round, square, long, heart, angular, soft or bony jaw |
| **Eyes** | Size, shape (round, narrow, droopy, upturned, hooded), spacing, iris colour, lashes, and glasses or goggles |
| **Brows** | Thick, thin, straight, arched, bushy, scarred or split |
| **Nose and mouth** | Button, broad, hooked or long nose; wide, small or full mouth; gap teeth, overbite, a permanent smirk |
| **Skin** | A wide, realistic range of skin tones and undertones; freckles, moles, scars, wrinkles, stubble, blush |
| **Age** | Young adult to elderly: laugh lines, grey or receding hair, posture |
| **Hair** | Silhouette first (curls, buzz, bald, braids, bun, mohawk, long and flowing), then colour and texture; facial hair |
| **Build and height** | Slim, stocky, broad, heavy, wiry, tall within chibi proportions (wider or narrower, never taller); posture |
| **Signature marks** | At least **one unique visual trait** per hero that no other hero shares: an eye patch, freckle pattern, scar, heterochromia, tattoo, distinctive earring, missing tooth, burn mark, prosthetic, a particular hairstyle |
| **Default expression** | Each hero has a resting personality: grumpy, cheerful, smug, sleepy, stern, nervous, serene |

**Rules**
- **The silhouette test.** Fill every hero's idle pose in solid black. No two silhouettes may be confusable at arena scale (48 px).
- **The face test.** Crop every bust to just the face, from brows to chin. No two faces may read as the same person in a different outfit.
- **No duplicate signature trait.** Before choosing one, check the colour-story table, so no two heroes share their unique trait.
- **Diversity is the default.** Spread skin tones, ages, genders, builds and hair types across the roster and within each role. Don't let one look dominate a tier or role.
- **Consistency within the hero.** Approve the neutral combat pose and the bust together first. Use the pair to keep the same eyelids, hairline, marks, costume construction, and equipment across the atlas, portraits, skill casts, forms, and mounts.
- **Shared style rules still apply.** Every face uses the same rendering, line weight, eye-highlight treatment and lighting from 1.1. Only the anatomy and features differ.

**In prompts**, describe the face explicitly. Don't leave the face to the generator's default. For example:
"square jaw, deep-set narrow eyes, thick split left eyebrow, broad nose, short grey beard, weathered olive skin with
sun freckles, mid-fifties, stern resting expression".

### 1.2 Headbusts (cutscenes, draft and HUD portraits)

- Chest-up, three-quarter view facing **screen-right**, with an intense or confident expression that matches the hero's personality.
- Fuller **anime painting** with clear planes of shading, deliberate hair shapes, and selective fabric details. Keep the same stylization as the combat sprite.
- A transparent background. The torso fades or cuts cleanly at the bottom. Nothing touches the top edge except hair or a helmet.
- The same face, hair, costume and colours as the body sheet.

### 1.3 Skill icons (passive, active, special)

- **Circular medallions**: a bronze or gold rim with an inner painted scene on a dark, hero-coloured background (purple for Ari, burgundy for Lucian, and so on).
- One clear subject per icon: the passive shows the hero's trait object, the active shows the skill's tool or motion, and the special shows the big moment.
- The three icons share the same rim and background colour, and are readable at **32 px**.

### 1.4 Effects (attack trails, impacts, skill visuals, props)

- **Painterly glowing effects** in the hero's colour story plus warm gold highlights: swooshes, bursts, rings, smoke and sparkles.
- Soft edges and luminous cores, with no hard outline on glow. Solid objects inside an effect (gears, shards, fossils) still get the brown contour.
- Each effect is isolated with padding, so it can be cut by grid position.
- The **passive prop** is a solid object (a keychain, an instrument, a tool) drawn like a small game item: outlined and lit from the upper left.

### 1.5 Always / never

| Always | Never |
|---|---|
| Transparent background (PNG with alpha) | Coloured, noisy or checkerboard backgrounds (two of the reference sheets have this defect; don't copy it) |
| Equal grid cells with clear gutters | Subjects crossing into a neighbouring cell |
| Same face, proportions and outfit in every cell | Changing hairstyle, age or costume between cells |
| A distinct face and silhouette per hero (1.1a) | Reusing a base face or body and only changing colours |
| Feet on a shared baseline in pose cells | Cropped feet, heads or tool tips |
| Screen-right facing | Mirrored or front-facing combat poses |
| Text-free art | Letters, numbers, logos, watermarks or UI frames inside the art |
| One coherent light direction | Mixed lighting or drop shadows on the ground |

### 1.6 Character logic: weapons and attack range

Decide these before drawing. The art, the attack style and the kit must agree.

**A weapon is optional.** A character can fight with:
- **No weapon:** fists (Malik), dance or footwork (the Choreographer), a companion that does the biting (Renata), or magic cast from open hands.
  - The hands are the "tool". Draw them clearly posed in every cell: fists, open casting palm, pointing command.
  - The silhouette is carried by the costume, hair and effects instead of a weapon.
- **One weapon:** the usual case. It's gripped, attached to the hand and visible in every cell.
- **Two weapons:** dual-wield (one in each hand), or a main tool plus an off-hand item (a shield, a bell, a controller).
  - Both appear in **every** pose cell, in the same hands, at the same scale.
  - The off-hand item has its own rig settings (`offhand…` in `art/rig.json`, tuned on `/rig.html`).
- **Several weapons:** a set the hero cycles through (Tomas's hammer, cleaver, rapier and greatblade) or deploys (Tiago's drones).
  - The carried one is drawn on the main sheet.
  - In SR2, give each alternate weapon its own motion sheet and put deployed object sprites in `sr2-extra.png`.
    For SSR and higher, use the action and object layers defined in section 2.5.
  - Never draw more weapons than the kit uses.

**The range rule.** If a character **holds a ranged weapon** (gun, bow, launcher, sling, wand or focus) or **can attack
at a distance at all** (throws, shoots, casts, kicks a ball), its **basic attack is ranged**. The game makes a basic
attack ranged when its attack style is `shoot`, `toss`, `cast` or `kick` (`rangedAttack` in `src/data/attackStyles.ts`).

- **Example:** Soren the Soldier carries a rifle, so his style is `shoot`. His basic attack fires a shot from range; it isn't a rifle-butt swing.
- **Melee styles** (`strike`, `thrust`, `bash`) only apply when the weapon physically connects within reach: pans, hammers, blades, lances, batons, fists.
- A hero with a melee weapon **and** a ranged trick uses the ranged trick as a **skill**, not the basic attack, unless the trick is how they normally fight.

| Weapon or method | Attack style | Basic attack | Strike pose (cell 5) | Effect cells 15–17 | Impact kind (`WEAPON` in `render/feel.ts`) |
|---|---|---|---|---|---|
| Gun, rifle, flare gun, launcher | `shoot` | Ranged | Firing with muzzle flash | Tracer or bullet · bigger shot · hit spark | `pierce` |
| Thrown object (tray, flask, coins, hook) | `toss` | Ranged | Release at the end of the throw | The thrown object · a bigger throw · its impact | `blunt` or `pierce` by object |
| Magic, tech or energy from the hands or a focus | `cast` | Ranged | Casting thrust with a glow | Bolt or wave · a charged bolt · a burst | `energy` |
| Kicked ball or object | `kick` | Ranged | Follow-through of the kick | The ball · a power kick · its impact | `blunt` |
| Swung blunt weapon or fists | `strike` or `bash` | Melee | End of the swing or punch | Swing trail · heavy trail · impact | `blunt` |
| Blade | `strike` | Melee | End of the slash | Slash arc · heavy arc · cut spark | `slash` |
| Pointed weapon (lance, needle, rapier) | `thrust` | Melee | Full lunge | Thrust streak · heavy streak · puncture | `pierce` |

**Consistency checks**
- A gun or bow holder never swings it as their basic attack.
- An unarmed hero never shows a blade trail.
- A dual-wielder never loses the second weapon between cells.

### 1.7 Kit visual requirements: every mechanic needs its own art

The SR2 20-cell main sheet covers the basics through SR. SSR and higher use the asset plan in section 2.5.
**Read the hero's passive, active and special text and list every mechanic, then add the art each one requires
from this table.** Every row is a real pattern from
the SR heroes; their cell names are in `tools/art/sr.ts` (first SR group) and `extras` in `tools/art/sr2.ts`.

| Mechanic in the kit | Art it requires | SR example (cell names) |
|---|---|---|
| **Forms, stances or morphs** (the hero changes mode) | A **full 8-pose motion sheet per form**, plus a transform burst, a form badge or icon, and each form's own attack projectile or trail in its own colour | Zahara: Mirror, Ember and Silk sheets + `sr-transform` + `sr-mirror-bolt` / `sr-ember-bolt` / `sr-silk-bolt` + badges |
| **Weapon swaps** (cycles weapons) | A full motion sheet per weapon, a small icon per weapon, and a trail per weapon | Tomas: cleaver, rapier and greatblade sheets + `sr-cleaver-icon` … + `sr-cleaver` / `sr-rapier` / `sr-greatblade` trails + `sr-anvil`, `sr-forge-sparks`, `sr-quench` |
| **Mounts or vehicles** | A full 8-pose motion sheet of the mounted hero, at combat scale | Aveline: the mounted sheet in `sr2-extra.png` |
| **Special movement or phase** (flight, leap, orbit, dash) | One pose per phase of the move: take-off, travel, brake, return, land | Ari: `sr-astronaut-launch`, `-float`, `-brake`, `-return`, `-land` |
| **Combos and multi-hit sequences** | One pose per beat of the combo, plus any count or finisher poses | Malik: `sr-boxer-slip-pose`, `-counter-pose`, `-opener-pose`, `-cross-pose`, `-uppercut-pose`, `-count-one/two/three` |
| **Summons, companions and deployables** | Per unit: idle, move A, move B, anticipate, attack, brace or hit, flinch, collapse. Plus launch, projectile, hit and trail art. Use a colour variant per unit if there are two. | Renata: `sr-bulldog-idle`, `-run-a`, `-run-b`, `-anticipate`, `-lunge`, `-brace`, `-flinch`, `-collapse` · Tiago: `sr-drone-teal` / `-amber`, `-launch`, `-bolt`, `-hit`, `-trails`, `-lock` · Marek: `sr-puppet-red` / `-blue`, each with `-lunge` and `-collapse`, plus `sr-puppet-mark`, `-whip`, `-snap` |
| **Destructible or terrain objects** | An idle (waiting) state and an active (striking) state per object shape | Samira: `sr-fossil-jaw-idle` / `sr-fossil-jaw`, the same for tail and claw |
| **Telegraphs and warnings** (the move marks the floor first) | A ground mark or warning in the hero's colours (generic circles and lanes are code-drawn; signature marks are art) | Vesper: `sr-star-warning` · Mira: `sr-lightning-mark` |
| **Persistent zones and fields** | The zone's floor art, plus its pulse or end state | Vesper: `stellar-core`, `gravity-well`, `gravity-implosion` · Mira: `sr-rain-puddle` · Lucian: `sr-priest-sanctuary`, `sr-priest-pulse` |
| **Projectiles** (anything that travels) | One sprite per projectile type, drawn pointing **right** (the game rotates it), plus its impact if it differs from the hero's hit effect | Vesper: `sr-star-bolt`, `falling-star` · Idris: `sr-author-letter`, `-letter-r`, `-letter-and`, `sr-author-ink` · Hana: `sr-pharmacist-vial` |
| **Weather or elemental variants** | One set per element: travelling, floor and impact | Mira: `sr-gust`, `sr-wind-front` · `sr-rain-streaks`, `sr-rain-puddle` · `sr-lightning`, `sr-lightning-impact` |
| **Status overlays on other fighters** (marks, scans, curses) | Overlay art sized for **small, medium and heavy** fighters, plus one for companions if they can be affected | Sana: `sr-xray-small`, `-medium`, `-heavy`, `-dog` |
| **Resources and stacks** (pages, heat, stars, resolve) | A small cue for gaining and spending the resource, and the "full" state if it matters | Idris: `sr-author-pages`, `-book`, `-quills` · Tomas: `sr-forge-sparks` · Vesper: `sr-star-orbit`, `sr-star-fragments` |
| **Cast and channel effects** (heals, blessings, reactions) | The cast cue on the caster, plus the effect on the target or area | Lucian: `sr-priest-bell`, `-blessing` · Hana: `sr-pharmacist-antidote`, `-jade`, `-reaction` |
| **Signature prop** (the hero's identifying object) | The passive prop cell, plus any variant used by a skill | Mira: `sr-wind-vane` · Ari's keychain (cell 20) |

**Rules for kit art**
- **Every gameplay state needs a readable pose or visual cue.** SR2 uses separate cells. SSR and higher can also
  compose sprites, animate attachments or use continuous effects to show state changes.
- **Variants share a silhouette and change colour** (two drones, two puppets, three forms), so players learn one shape.
- **Effects that sit on the floor are drawn from the three-quarter top-down view** of the arena. Effects in the air face the viewer.
- **Projectiles point right**; the game rotates them toward the target.
- **Sizes:**
  - **Summons, objects and overlays:** drawn at the hero's body scale.
  - **Zones:** drawn to fill their cell (the game scales them to the zone radius).
- **For SR2 sheets**, put the kit art in `sr2-extra.png` and register its grid and exact cell names in `extras` in `tools/art/sr2.ts`, **in the same order as the sheet**. Use as many rows as needed, with the same cell size as the main sheet.

### 1.8 Worksheet: list the art before generating anything

Write this list for every new hero and keep it with the hero's prompt. Ari (Astronaut) as an example:

| Kit text | Mechanic | Art required |
|---|---|---|
| Passive: brakes heavy knockback with thrusters | Signature cue | Thruster burst (`sr-thruster`) |
| Active: leaps along a marked path and lands with an impact | Special movement + telegraph | Leap pose and landing impact (`sr-leap`); the warning circle is code-drawn |
| Special: Low Orbit lifts Ari and the target to the Moon, then returns them | Special movement phases + persistent scene | `sr-astronaut-launch`, `-float`, `-brake`, `-return`, `-land`; the orbit launch and return cues; the Moon crater arena painting |
| Basic attack: thruster-powered punches | Melee (`bash`) | Main-sheet cells 5 and 15–17 show the punch and its trail and impact |
| Identity | Prop | Keychain with lantern and star (cell 20) |

If a row has no art yet, the game falls back to code-drawn shapes. Ship the art with the hero so nothing looks placeholder.

### 1.9 Rarity: more captivating at every tier

Skill design itself (signature rules, the per-tier skill floors, balance targets) is in
[docs/SKILL_DESIGN.md](../docs/SKILL_DESIGN.md); this section covers how the tiers look.

**The rule:** each step up the ladder (B → A → S → SR → SSR → UR) makes a hero **more visually captivating**: a more
complex costume, more involved skills, richer skill effects and a bigger special cutscene. Every tier keeps the same
drawing style (1.1), proportions, and body frame set ([SPRITE_STANDARD.md](SPRITE_STANDARD.md) section 3): movement is
equally smooth for every hero. Rarity never changes stats (`src/ui/tiers.ts`).

**Baseline per tier.** Each tier must meet its row and add something visibly beyond the tier below.

| | B | A | S | SR | SSR | UR |
|---|---|---|---|---|---|---|
| **Costume** | Everyday workwear: 2 garment layers, 1 job accessory | 3 layers, one standout accessory (goggles, sash, bandolier) | A signature costume piece that changes the silhouette (cape, long coat, armour piece) | Ornate: 4+ layers, embroidery or engraving, gems or glowing details | Elaborate with moving parts: cape or cloth that swings, mechanical or floating elements, an ambient idle effect | Unique, legendary outfit; a second look (morph) with its own full body set |
| **Materials** | Matte fabric, 1 metal | Fabric + leather + 1 metal | Patterned fabric, 2 metals | Fine trims, gem inlays, light-catching finishes | Emissive details (lit gauges, glowing runes) | Materials that animate (flowing light, shifting patterns) |
| **Skills** | Simple: one clear effect each | One secondary effect (burn, push, slow) | A mechanic with its own object (trap, zone, summon) | Multi-part kit with unique interactions and kit art | Phased skills (start, travel, impact, recover) with cancel states | A signature mechanic no other hero has, plus a form or transformation |
| **Effects** | 1 hero colour + gold, single layer, 3 frames | 2 colours, core + glow layers, 3–4 frames | 2–3 colours, 2 layers + particles, 4–5 frames, own shape motif | 3 colours, back + body + front layers, ground decal, 6+ frames | Layered with light rays or distortion, a unique impact per skill, 8+ frames | Arena-wide effects (lighting change, screen-space overlays), 10+ frames |
| **Skill strips** (SPRITE_STANDARD 3.4) | — | — | — | 1 (the special) | 1 per skill (3) | 1 per skill state, plus the morph transitions |
| **Special cutscene** | Shared bust card | Shared card with the hero's colour backdrop and effect overlay | Card with custom backdrop art and a signature effect | Custom pose art and painted background, 2 beats (ready, release) | Multi-beat animated sequence (3–5 beats) with its own layers | Fully storyboarded cinematic: unique camera framing, arena takeover, 5+ beats |
| **Presence** | `victory` and `intro` from the body set | Same, with a personal flourish | Victory or intro with a prop or effect | Animated intro with an effect | Animated intro and victory with effects | Bespoke intro and victory sequences |

Cutscene lengths stay within the Full / Short / Off settings; a repeated special plays the short version. Lengths are
a gameplay setting (`src/ui/cutscene.ts`), so a longer cutscene for higher tiers is an engine change agreed
separately, not an art decision.

---

## 2. What a new character needs (the complete set)

**For the hero redo, the package is defined in [SPRITE_STANDARD.md](SPRITE_STANDARD.md)** (28 body frames for every
hero, plus identity, effects, kit, morph and tier art). The SR2 package below is the format the build reads **today**;
keep using it until the engine work in SPRITE_STANDARD section 9 lands.

Sections 2.1–2.3 describe the **SR2 package** for fighters through SR. The art build (`tools/art/sr2.ts`, run by
`npm run art`) detects `sr2-main.png` and cuts by **grid position**, so the order is mandatory when using that format.
Section 2.5 defines the SSR and higher tier asset rules.

Folder: `art/raw/<job-id>/` (e.g. `art/raw/florist/`). The id is the fighter's `id` in `src/data/`.

### 2.1 Required

| File | Grid | Contents |
|---|---|---|
| `sr2-main.png` | **5 columns × 4 rows**, 20 cells, at least 1400 × 1120 px, transparent | Motion poses, identity art, icons and effects (cell list below) |
| `bust.png` | Single image, at least 600 × 600 px, transparent | The high-resolution headbust (section 1.2). It replaces the small bust cell from the sheet. |

**`sr2-main.png` cell order** (left to right, top to bottom):

| # | Cell | Notes |
|---|---|---|
| 1 | Idle | Relaxed ready stance, tool held, feet on the baseline |
| 2 | Run step A | Mid-stride, leaning forward |
| 3 | Run step B | The opposite stride |
| 4 | Windup | Anticipation: body coiled, tool drawn back |
| 5 | Strike | The hit: full extension, tool at the end of its arc |
| 6 | Charge | Gathering power: low stance, glow at the hand or tool |
| 7 | Active skill | The normal-skill casting or using pose, with a small integrated effect |
| 8 | Special skill | The biggest, most dramatic pose, with an integrated effect |
| 9 | Knockout | Lying on the ground, eyes closed or dazed, tool dropped nearby |
| 10 | Headbust (small) | A chest-up portrait; the build uses `bust.png` instead, but keep the cell filled |
| 11 | Roster avatar | Head and shoulders in a circle-friendly crop, facing right, smiling or confident |
| 12 | Passive icon | Circular medallion (1.3) |
| 13 | Active icon | Circular medallion |
| 14 | Special icon | Circular medallion |
| 15 | Basic attack effect | The swing trail or projectile of the basic attack |
| 16 | Charged attack effect | A bigger, brighter version for the charged hit |
| 17 | Landed hit effect | The impact burst on contact |
| 18 | Active effect | The normal skill's visual (zone, projectile or aura) |
| 19 | Special effect | The special's main visual (the big moment) |
| 20 | Passive prop | The solid object that represents the passive trait |

Cells 1–8 are animation frames. Keep the **same body scale** in all of them and stand the feet on the same baseline:
the build anchors these cells by the feet.

### 2.2 Add when the kit needs it

| File | When | Grid |
|---|---|---|
| `sr2-extra.png` | The kit spawns its own objects or poses: summons, forms, companions, terrain or projectiles | Set per hero in `extras` in `tools/art/sr2.ts`. Existing layouts are 3 × 2, 4 × 2 or 5 × 1. **Add the hero's entry (names, columns, rows) before generating**, then follow that order exactly. |
| `sr2-identity.png` | To recut the avatar, bust or knockout without touching the motion sheet | 2 × 2: avatar, headbust, knockout, character prop |
| `sr2-motion.png` | To replace only the 8 motion poses with better ones | 4 × 2: Idle, Run A, Run B, Windup / Strike, Charge, Active, Special |

Guidance for `sr2-extra.png` subjects (the full catalog is in 1.7):
- **Summons and companions** (the bulldog, drones, puppets): idle, move A, move B, anticipate, attack, brace, flinch, collapse.
- **Forms or weapons** (Stage Magician forms, Blacksmith blades): one full motion sheet per form, using the same 8-pose order.
- **Terrain and projectiles:** one cell per distinct object and state (e.g. fossil idle / fossil strike).
- **Mounted or transformed variants:** the full 8-pose motion order.

### 2.3 Also create for a new character (outside its folder)

| Asset | Where | Notes |
|---|---|---|
| Signature Gacha card icon | Automatic | The card uses the hero's **special icon** (cell 14) via `g2-signature-<id>`. No extra art is needed unless the card should look different. |
| Arena (only if the hero gets a home arena) | `art/raw/arena/<name>.png` | Same painterly style, a top-down three-quarter combat floor, then floor calibration in `art/rig.json` (see `art/PROMPTS_ARENAS.md`). |
| Chat emote (optional) | `art/raw/ui/` | Follow `art/PROMPTS_UI.md`. |
| New Gacha cards (only if a card is added) | `art/raw/cards/` | Card icons follow `art/PROMPTS_CARDS.md` and **this guide's rendering**, in the same SR style: painterly, warm outlines. |

### 2.4 The non-art checklist for the agent

Art is only half of a new hero. Also update:
1. The fighter data (`src/data/premium.ts`, or the roster file): name, display name, role, colours, skill text.
2. The kit (`src/sim/kits*.ts`) and the AI if needed. Add a test.
3. The tier (`src/ui/tiers.ts`) and the signature card (`src/data/cardFamilies.ts`), wired with `hasSig` (`src/sim/signatures.ts`).
4. The attack style (`src/data/attackStyles.ts`) and the impact kind (`WEAPON` in `src/render/feel.ts`), following the range rule in 1.6: a character who holds a ranged weapon or attacks at a distance gets `shoot`, `toss`, `cast` or `kick`.
5. The hero's colour story row in this guide (section 6).
6. `npm run pvp:version` after any sim or data change, and the handoff (`docs/HANDOFF.md`).

### 2.5 SSR and higher tiers

Start with a neutral combat pose and bust as the identity reference. Record the face, build, signature trait,
costume palette and tool together. Attach the reference files listed at the top and the relevant shipped sprites
from `public/art/<job-id>/` when generating. Use Ari's launch and landing
for phased movement, Malik's cross and uppercut for follow-through, Renata's bulldog for animal motion, Tomas's
cleaver for blade shapes, Sana's scan for target overlays and Lucian's bust for face and material treatment.
Use the full-body and portrait standards in section 1, including the 48 px silhouette test and 32 px icon check.

Create an asset list from the kit. Supply a high-resolution bust, roster avatar, passive/active/special medallions,
legible core combat motion (idle, locomotion, attack, charge, recovery and knockout where used), and the visuals for
each skill state. The 5 × 4 grid, fixed cell count and single extra sheet are optional for SSR and higher. Use
per-action strips, atlases, individual sprites or rigged attachments according to the move. Use transparent PNG
sources and record frame names, durations, anchors, facing, and attachment points. The build and loader must support
the chosen format before the assets ship.

Split sequences into the layers the move actually needs: ground telegraphs, back effects, body and costume motion,
held or released props, companions, target overlays, foreground effects and transitions. Ground art follows the
arena perspective. Flying or rotating objects use their own pivots. Keep hazard edges and occupied space legible
through the spectacle. A moving layer should carry through from anticipation to follow-through and recovery, with
separate impact and recovery beats, and a cancellation beat when a target becomes unavailable.

Storyboard each special against its gameplay cues. For each beat, mark the live warning, when the clock holds and
resumes, which actors and objects move, the actual contact cues and the return to regular combat. Use original
choreography and camera framing. Define a reduced presentation for repeated casts and the Short/Off settings.
Verify both facings, contact and recovery in motion, with portrait and landscape framing and effects reduced.

---

## 3. Prompt templates

Fill in the `<…>` parts. Always **attach the reference files** listed at the top. Generate in **one chat per character**
so the face stays consistent, and reply "redo cell N, keep everything else" for fixes.
For SSR and higher, use the same style and bust directions and replace the grid prompt with the approved asset list
and storyboard.

### 3.1 `sr2-main.png`

```
Match the attached Job Wars SR reference sheets exactly in style: painterly semi-realistic anime rendering on a solid chibi body about 2.5–3 heads tall, thin warm dark-brown outlines (#2a1d14, never black), textured fabric and scuffed metal, warm rim light, key light from the upper left, saturated warm palette. Not flat cartoon, not 3D, not pixel art.

Character: <Name>, the <Job>. <One-line personality>. Identity (draw exactly, do not default): <gender>, <heritage>, <skin tone and undertone>, <age band>, <build>, <hair type and colour>. Face and body (unique to this hero, not a default face): <face shape>, <eyes and brows>, <nose and mouth>, <skin tone and marks>, <age>, <hair silhouette and colour>, <build>, signature trait: <one trait no other hero has>, resting expression: <expression>. Costume: <dominant colour> <garment>, <accent colour> details, <metal> trim, <distinctive features: hair, face, accessories>.
Weapons: <"no weapon: fights with <fists / magic from open hands / a companion>" | "<weapon> in the right hand" | "<weapon> in the right hand and <item> in the left hand, both visible in every pose" | "carries <weapon>; alternates are drawn separately">.
Basic attack: <"MELEE: swings/thrusts <weapon> at close range" | "RANGED: <fires/throws/casts/kicks> <projectile> from a distance">. The strike pose (cell 5) and the attack effects (cells 15–17) must show this.
Skills — passive "<passive name>": <what it does visually>. Active "<active name>": <visual>. Special "<special name>": <visual>.

Make ONE sprite sheet on a fully TRANSPARENT background in a strict grid of 5 columns × 4 rows (20 equal cells with clear gutters). Every subject sits alone inside its own cell, never touching a neighbour. No text, numbers, frames, grid lines or ground shadows. Full-body poses face screen-right in three-quarter view, all at the same body scale, feet on the same baseline. In cells 1–8 the figure from feet to top of head fills about 80% of the cell height; only a raised tool may go higher. Same face and outfit in every cell.

Row 1: 1 idle ready stance · 2 run step A · 3 run step B · 4 windup (tool drawn back, body coiled) · 5 strike (full extension, tool at end of arc)
Row 2: 6 charge (low stance, <colour> glow gathering) · 7 active skill pose with a small <active effect> · 8 special skill pose, most dramatic, with <special effect> · 9 knockout lying on the ground, tool dropped · 10 chest-up headbust, intense expression
Row 3: 11 roster avatar head and shoulders, confident · 12 passive icon · 13 active icon · 14 special icon (12–14 are circular medallions with a bronze rim and a painted scene on a dark <hero colour> background) · 15 basic attack effect: <trail or projectile>
Row 4: 16 charged attack effect, bigger and brighter · 17 landed hit impact burst · 18 active skill effect: <visual> · 19 special effect: <visual> · 20 passive prop: <object>, a solid outlined game item
Effects are painterly glows in <hero colours> with warm gold highlights, soft edges, isolated with padding.
```

### 3.2 `bust.png`

```
Using the attached sheet for this character's face, hair and costume, and the attached Job Wars busts for style: paint a high-resolution chest-up headbust of <Name> the <Job>, three-quarter view facing screen-right, <expression> expression, in rich semi-realistic anime painting (anatomical shading, skin and fabric texture, hair strands, warm rim light from the upper left, thin warm brown contour). Show the <signature tool or accessory> at the chest. Fully TRANSPARENT background, clean cut at the bottom, no text, no frame, no shadow.
```

### 3.3 `sr2-extra.png`

```
Same character and style as the attached sheet. ONE sprite sheet on a TRANSPARENT background, strict grid of <C> columns × <R> rows, equal cells with gutters, one subject per cell, same scale, screen-right facing, no text or shadows.
Cells in order: <name 1: description>, <name 2: description>, …  (exactly the names listed for this hero in tools/art/sr2.ts)
```

---

## 4. Processing and quality checks

1. Save the files with the exact names into `art/raw/<job-id>/`.
2. Run:
   ```bash
   npm run art
   ```
3. Open `public/art/<job-id>/` and check:
   - **Pose cells:** no clipped tool tips, no fragments from neighbouring cells.
   - **Background:** the background is fully gone.
   - **Icons:** all three icons share a rim.
   - **Size:** `npm run art:sizes -- --check` lists every hero's standing height and flags any sheet drawn far off scale.
4. In the game (`npm run dev`), check:
   - idle → windup → strike → recover in **both facing directions**;
   - the knockout;
   - the bust in the cutscene;
   - the icons in the HUD and on the select screen;
   - the effects at **phone size** (390 × 844) and in a 5-player Battle Royale.
5. Compare side by side with an SR reference hero in the same match. If the newcomer looks flatter, darker, more
   cartoonish or more realistic, regenerate the outlier cells, not the whole sheet.

---

## 5. Cards, devices and UI art

- **Gacha card icons and device sprites** use the same rendering rules: painterly, warm brown contours, upper-left light. They're simpler subjects than heroes (one object, readable at 32 px).
- **Tier and level are never shown by drawing style.**
  - **Lv1:** a plain workplace object.
  - **Lv2 and Lv3:** add parts, trim and lights.
  - **Evolution:** a new silhouette, gold trim and glow.
  - **Higher card families:** the game adds the frame colour, shine and glow.
- When a card icon reuses a hero's art (signatures), it uses that hero's medallion icon, which already follows 1.3.
- UI icons follow `art/PROMPTS_UI.md` with the same contour and light rules.

---

## 6. Hero colour stories (SR references, extend with each new hero)

| Hero | Dominant | Accent | Metal | Effect colours | Signature face or body trait |
|---|---|---|---|---|---|
| Ari (Astronaut) | Pearl / cream suit | Lavender tubes | Copper | Violet galaxy, gold stars | Short dark curls, freckles, gold hoop earring |
| Malik (Boxer) | Coral red gloves | Navy | Gold | Warm orange impact | Heavy muscular build, cropped curls, full beard |
| Lucian (Priest) | Maroon robes | Cream | Gold | Golden light, incense smoke | Bald, long white beard, stern deep-set eyes |
| Renata (Animal Trainer) | Green vest | Mustard | Brass | Red collar accents, dust | (record from art) |
| Sana (X-Ray Technician) | Blue apron | Amber | Silver | Cyan radiographic bones | Violet hair accents |
| Hana (Pharmacist) | Cream lab coat | Jade and violet vials | Silver | Jade and violet fumes | Glasses |
| Idris (Author) | Teal coat | Burgundy scarf | Gold | Golden flying letters, ink | (record from art) |
| Samira (Paleontologist) | Tan field coat | Teal scarf | Brass | Ivory bone, turquoise sparks | Dark curls |
| Mira (Meteorologist) | Cobalt cape | Gold vane | Gold | Wind white, rain blue, lightning yellow | (record from art) |
| Aveline (Royal Guard) | Burgundy uniform | Ivory plate | Bronze and silver | Crimson charge trails | Red braids |

### Older roster migration designs

Full facial anatomy, posture and kit notes are in [ROSTER_SPRITE_MIGRATION.md](ROSTER_SPRITE_MIGRATION.md).

| Hero | Dominant | Accent | Metal | Effect colours | Signature face or body trait |
|---|---|---|---|---|---|
| Luca (Chef) | Existing `#f4f1ea` palette | `#d9452b` | Existing equipment finish | `#d9452b` with warm gold | Offset front tooth |
| Rafa (Firefighter) | Existing `#d63b2a` palette | `#f2c230` | Existing equipment finish | `#f2c230` with warm gold | Paired heat scars along the lower jaw |
| Jiro (Electrician) | Existing `#2a4a86` palette | `#f5c518` | Existing equipment finish | `#f5c518` with warm gold | Lightning-shaped sideburn |
| Mina (Nurse) | Existing `#7fcfc4` palette | `#ec6f95` | Existing equipment finish | `#ec6f95` with warm gold | Heart-shaped birthmark under left eye |
| Kai (Courier) | Existing `#f08a24` palette | `#4a3426` | Existing equipment finish | `#4a3426` with warm gold | Silver-capped canine |
| Finn (Fisher) | Existing `#3f7d5a` palette | `#e9c46a` | Existing equipment finish | `#e9c46a` with warm gold | Forked windblown eyebrow |
| Rowan (Farmer) | Existing `#3d6fa5` palette | `#e3c16f` | Existing equipment finish | `#e3c16f` with warm gold | Single wheat-colored temple lock |
| Mack (Builder) | Existing `#ff7a1a` palette | `#f5f5f0` | Existing equipment finish | `#f5f5f0` with warm gold | Centered vertical chin scar |
| Bram (Miner) | Existing `#7a5a3a` palette | `#ffd23f` | Existing equipment finish | `#ffd23f` with warm gold | Coal-dark moustache in silver beard |
| Hugo (Welder) | Existing `#2c3e5a` palette | `#ff9a3c` | Existing equipment finish | `#ff9a3c` with warm gold | Pale streak in forked beard |
| Nico (Plumber) | Existing `#2a9d8f` palette | `#264653` | Existing equipment finish | `#264653` with warm gold | Asymmetrical handlebar moustache |
| Joe (Mechanic) | Existing `#5b7083` palette | `#d62828` | Existing equipment finish | `#d62828` with warm gold | Mismatched goggle lens shapes |
| Ravi (Engineer) | Existing `#3a86ff` palette | `#c9a66b` | Existing equipment finish | `#c9a66b` with warm gold | Strong off-center curved nose |
| Skye (Pilot) | Existing `#7b4a2a` palette | `#f2f2f2` | Existing equipment finish | `#f2f2f2` with warm gold | Single pronounced right-cheek dimple |
| Omar (Merchant) | Existing `#2d6a4f` palette | `#f4d35e` | Existing equipment finish | `#f4d35e` with warm gold | Copper ring on squared beard tip |
| Mateo (Waiter) | Existing `#222831` palette | `#c1121f` | Existing equipment finish | `#c1121f` with warm gold | Beauty mark beside right nostril |
| Tess (Cleaner) | Existing `#4361ee` palette | `#ffd60a` | Existing equipment finish | `#ffd60a` with warm gold | Single spring curl over brow |
| Milo (Tailor) | Existing `#6a4c93` palette | `#ffca3a` | Existing equipment finish | `#ffca3a` with warm gold | Crescent eyeglass lenses |
| Dax (Barber) | Existing `#e63946` palette | `#f1faee` | Existing equipment finish | `#f1faee` with warm gold | Crescent cut in left sideburn |
| Ken (Doctor) | Existing `#4ea8de` palette | `#f8f9fa` | Existing equipment finish | `#f8f9fa` with warm gold | Oval grey patch at hair part |
| Felix (Scientist) | Existing `#7209b7` palette | `#80ffdb` | Existing equipment finish | `#80ffdb` with warm gold | One thick corrective lens |
| Elias (Teacher) | Existing `#8d6e63` palette | `#2a9d8f` | Existing equipment finish | `#2a9d8f` with warm gold | Three-tip silver goatee |
| Theo (Programmer) | Existing `#3a0ca3` palette | `#4cc9f0` | Existing equipment finish | `#4cc9f0` with warm gold | Zigzag shaved part |
| Elise (Accountant) | Existing `#6c757d` palette | `#43aa8b` | Existing equipment finish | `#43aa8b` with warm gold | Diagonal cheek dimple |
| Vera (Lawyer) | Existing `#1d3557` palette | `#e9c46a` | Existing equipment finish | `#e9c46a` with warm gold | Angular gold ear cuff |
| Lena (Police) | Existing `#14213d` palette | `#fca311` | Existing equipment finish | `#fca311` with warm gold | Lower nose bridge scar |
| Soren (Soldier) | Existing `#606c38` palette | `#283618` | Existing equipment finish | `#283618` with warm gold | Teardrop-shaped cheek scar |
| Yara (Artist) | Existing `#ffe8a3` palette | `#e63946` | Existing equipment finish | `#e63946` with warm gold | Single paint-dipped hair tendril |
| Zuri (Musician) | Existing `#2b2d42` palette | `#ef233c` | Existing equipment finish | `#ef233c` with warm gold | Tuning-fork hair pin |
| Jade (Athlete) | Existing `#ffb703` palette | `#219ebc` | Existing equipment finish | `#219ebc` with warm gold | Single strip of outer-brow sports tape |
| Reina (Train Conductor) | Existing `#38445b` palette | `#f9bb58` | Existing equipment finish | `#f9bb58` with warm gold | Off-center pair of railway hair clips |
| Tomas (Blacksmith) | Existing `#75382e` palette | `#ffa253` | Existing equipment finish | `#ffa253` with warm gold | Double-notched eyebrow |
| Aya (Locksmith) | Existing `#204e55` palette | `#f7c859` | Existing equipment finish | `#f7c859` with warm gold | Three geometric shaved temple dashes |
| Nika (Architect) | Existing `#30436b` palette | `#94def6` | Existing equipment finish | `#94def6` with warm gold | Triangular cheek birthmark |
| Dante (Lighthouse Keeper) | Existing `#233957` palette | `#ffe08d` | Existing equipment finish | `#ffe08d` with warm gold | Three small temple seam marks |
| Lila (Florist) | Existing `#41694d` palette | `#f49abd` | Existing equipment finish | `#f49abd` with warm gold | Three freckles beneath lower lip |
| Zahara (Stage Magician) | Existing `#50386f` palette | `#ecb4ff` | Existing equipment finish | `#ecb4ff` with warm gold | Three gold tear crystals beneath one eye |
| Imani (Customs Inspector) | Existing `#233e4a` palette | `#e9bd65` | Existing equipment finish | `#e9bd65` with warm gold | Single white nape stripe |
| Tiago (Drone Operator) | Existing `#31445e` palette | `#76e5d7` | Existing equipment finish | `#76e5d7` with warm gold | Double-diode earpiece |
| Celeste (Photographer) | Existing `#444360` palette | `#f8d5ab` | Existing equipment finish | `#f8d5ab` with warm gold | Oblong honey temple birthmark |
| Leif (Glassblower) | Existing `#3e4b6e` palette | `#e2b5fb` | Existing equipment finish | `#e2b5fb` with warm gold | Red-bridged protection lenses |
| Sia (Choreographer) | Existing `#813856` palette | `#ffadcd` | Existing equipment finish | `#ffadcd` with warm gold | Two separately tied gold hair loops |
| Aurel (Clockmaker) | Existing `#5b4b35` palette | `#e8ca82` | Existing equipment finish | `#e8ca82` with warm gold | Exposed-ratchet monocle |
| Nour (Perfumer) | Existing `#67527a` palette | `#ffc2a5` | Existing equipment finish | `#ffc2a5` with warm gold | Three-loop scarf knot beside ear |
| Inez (Cartographer) | Existing `#43645b` palette | `#e8bc77` | Existing equipment finish | `#e8bc77` with warm gold | Split-tip compass needle pendant |
| Marek (Puppeteer) | Existing `#653b44` palette | `#f8c99d` | Existing equipment finish | `#f8c99d` with warm gold | Three painted eyelid stitches |
| Nori (Sound Engineer) | Existing `#324158` palette | `#a4dbff` | Existing equipment finish | `#a4dbff` with warm gold | Broken-ring ear-cup silhouette |
| Esmé (Jeweler) | Existing `#294c58` palette | `#acf3d8` | Existing equipment finish | `#acf3d8` with warm gold | Green–brown heterochromia |
| Bastien (Pastry Sculptor) | Existing `#735844` palette | `#ffb381` | Existing equipment finish | `#ffb381` with warm gold | Inward-hooked icing-curl moustache |
| Vesper (Observatory Keeper) | Existing `#443458` palette | `#beb9ff` | Existing equipment finish | `#beb9ff` with warm gold | Four-point temple beauty mark |
| Deep-Sea Diver (SSR concept) | Petrol-blue canvas `#344b5a` | Sea-glass green `#8eaa9b` | Tarnished brass | Sea-glass and warm brass | Brass repair staple across the porthole rim. Broad, stocky build with warm mahogany skin, hooded amber-brown eyes, strong brows and a swept-back silver temple lock. |
| Beekeeper (SSR concept) | Warm ivory `#ddc79d` | Honey amber `#ba8241` | Copper | Pollen gold and amber smoke | Skewed square veil frame. Young woman with warm fair skin, a round freckled face, hazel eyes and dark honey-brown curls. |
| Butcher (SSR concept) | Oxblood `#783943` | Slate `#555b60` | Brushed steel | Warm silver and oxblood | Three-tooth cutout on apron clasp. Stocky middle-aged man with ruddy fair skin, a square face, salt-and-pepper crop and auburn handlebar moustache. |
| Zookeeper (SSR concept) | Moss `#5e5a36` | Turquoise `#44847d` | Brass | Turquoise, warm hoof dust and orange feathers | Paw-notched ear cuff. Wiry older man with fair sun-marked skin, a long face, swept-back white fringe and pale blue eyes. |
| Mentalist (SSR concept) | Midnight plum `#503447` | Pale jade `#afc7aa` | Burnished silver | Jade light and plum sparks | Split ink-black and silver-ivory bob. Adult woman with cool fair skin, pale gray eyes, a sage shoulder drape and a lean silhouette with longer shins. |

Add a row for every new hero before generating. Pick a dominant colour that isn't already the dominant of a hero in the same role, and a signature trait no other hero has. Fill in the rows marked "(record from art)" the next time those heroes are touched.

---

## 7. Bringing older art in line

Older B, A and S art predates this standard and reads more cartoonish. Migrate in this order, one hero at a time, using
the section 3 templates with the hero's existing look as the identity reference ("keep this face, outfit and tool;
repaint in the attached SR style"):

1. **Busts and roster avatars** for all heroes. They sit next to SR busts in the draft, HUD and cutscenes, so mismatches show most.
2. **Skill icons** to the bronze-medallion format (1.3).
3. **Full-body motion sheets** as an `sr2-main.png` for each hero, starting with the B and A heroes players see first (the Story starters: Chef, Firefighter, Nurse).
4. **Gacha card icons:** regenerate the outliers flagged by a contact-sheet audit. Never restyle all at once.

### 7.1 Why the style keeps drifting, and how to stop it

Every image is generated from scratch, so anything the prompt and references don't pin down (palette, outline weight,
head size, how large the figure sits in the cell) drifts from one hero to the next. Text alone doesn't hold a style;
the attached images do. For every sheet:

1. **Attach the five reference heroes every time** (the table at the top: Royal Guard, Astronaut, Deep-Sea Diver,
   Pastry Sculptor, Meteorologist) plus, for a migration, the hero's own current art and identity card. Never
   generate from text alone, and never use another migrated hero as the style reference: copies of copies drift.
2. **Paste the 3.1 template unchanged**, including the scale sentence. Change only the `<…>` parts.
3. **Compare before accepting:** put the new idle pose next to the five reference idles at arena size. Reject
   it if it is brighter and flatter (cartoon cel shading), has black or thick outlines, a bigger head than 1 : 2.5,
   or a cooler palette. Fix with "redo cells 1–8 in the exact rendering of the attached reference, keep the face".
4. **Run the build checks** (section 4), including `npm run art:sizes -- --check`. Size is corrected automatically;
   rendering style is not, so step 3 is the gate for it.

Moving a hero to `sr2-main.png` switches it to the SR2 build automatically. Keep the old files until the new sheet passes
the section 4 checks, then delete them in the same commit.

---

## 8. Roster distribution (audit, 2026-12-02)

> **Superseded for the redo:** every hero now has a new identity card that closes these gaps, listed with its
> distribution in [IDENTITY_CARDS.md](IDENTITY_CARDS.md) (source: `tools/art/identityCards.ts`). This section records the
> roster as it was before the redo.

A read-only audit of the 65 heroes against the targets in 1.1a. **No hero has been changed**; the findings feed the
hero redo. Update this section whenever a hero is added or redrawn.

**Sources.** Gender from the fighter data where recorded (SR and SSR) and otherwise from the hero's name, pronouns in
the design notes and the art. Skin tone, age and build from the design cards in `ROSTER_SPRITE_MIGRATION.md` for the
50 older heroes, and from the art and colour-story notes for SR and SSR. Heritage is not recorded on any card yet, so
it can't be audited: add it to every card during the redo.

### 8.1 Totals

| Dimension | Count (of 65) | Against the target |
|---|---|---|
| Gender | Men 35 (54%), women 28 (43%), nonbinary 1, not recorded 1 (Skye) | Balanced overall; skewed within tiers and roles (8.2) |
| Skin tone (as designed) | Very light 6 (9%), light 14 (22%), light-medium 12 (18%), medium 13 (20%), medium-deep 11 (17%), deep 9 (14%) | Close to even; very light just under 10%. **As drawn** it is not (8.3) |
| Age | Young adult 18 (28%), adult 27 (42%), middle-aged 14 (22%), elder 6 (9%) | Elders under 15% |
| Build | Slim 26 (40%), average 13 (20%), athletic 11 (17%), stocky 10 (15%), heavy 5 (8%) | Slim over 30% |
| Hair type | Straight 22 (34%), wavy 21 (32%), curly 10 (15%), coily 7 (11%), locs or braids 3 (5%), shaved 1, bald 1 | Straight and wavy each over 30%; shaved and bald nearly absent |

### 8.2 Gaps to fix in the redo

1. **No older women.** The oldest woman is Nour (late 40s); there are no women elders, and only 2 middle-aged women
   (Nour, Maris). All 6 elders are men.
2. **Heavy builds are all men.** All 5 heavy heroes are men; only 3 of 15 stocky or heavy heroes are women (Lila,
   Imani, Maris).
3. **Gender skew by tier and role.** B is 11 men to 4 women and A is 10 to 4, while S is 10 women to 5 men. Fighter
   (7 men, 2 women), Mage (7 to 4) and Marksman (5 to 2) lean male; Controller leans female (8 women, 3 men).
4. **SSR skin tones.** Four of the five SSR heroes are very light or light; only Maris is darker.
5. **Hair colour.** No blond heroes; most heroes are drawn with brown hair, and red is the only other common colour.
6. **Hair type for women.** Only one woman has short or shaved hair (Aya); no bald women.
7. **Visible differences.** Glasses and monocles are the only ones on the roster: no prosthetics, mobility aids,
   hearing aids or vitiligo.
8. **Same-face cluster.** The young men with brown hair (Luca, Kai, Joe, Mateo, Theo, Dax) read as one face in the
   bust lineup; the face test in 1.1a fails for this group.
9. **Missing records.** Skye's gender, every hero's heritage, and the signature traits of Renata, Idris and Mira
   (marked "record from art" in section 6).

### 8.3 Drift between the cards and the art

The generator pulled several heroes towards light-medium skin, brown wavy hair and a younger face. Redraw these to
their cards (and recheck the rest the same way):

| Hero | Card | Drawn as |
|---|---|---|
| Yara (Artist) | Deep russet skin | Light-medium |
| Esmé (Jeweler) | Dark golden-brown skin | Light |
| Zuri (Musician) | Deep cool-brown skin, long twists | Medium skin |
| Vera (Lawyer) | Rich dark skin, black sculpted coils | Medium skin, brown curls |
| Sia (Choreographer) | Cool dark mahogany skin | Medium |
| Jade (Athlete) | Deep bronze skin | Medium |
| Kai (Courier) | Warm ochre skin, dark curls | Light skin, brown hair |
| Theo (Programmer) | Choppy black layered bob | Messy brown hair |

### 8.4 Per-hero record

Skin is the designed tone (the card), not the drawn one; see 8.3.

| Hero | Tier | Role | Gender | Skin | Age | Build | Hair |
|---|---|---|---|---|---|---|---|
| Luca (Chef) | B | Fighter | Man | Light | Young adult | Average | Wavy |
| Rafa (Firefighter) | B | Tank | Man | Medium-deep | Adult | Stocky | Straight |
| Jiro (Electrician) | B | Mage | Man | Light-medium | Adult | Slim | Straight |
| Mina (Nurse) | B | Support | Woman | Light | Young adult | Slim | Wavy |
| Kai (Courier) | B | Assassin | Man | Medium | Young adult | Slim | Curly |
| Finn (Fisher) | B | Marksman | Man | Very light | Middle-aged | Average | Wavy |
| Hugo (Welder) | B | Fighter | Man | Medium-deep | Adult | Stocky | Straight |
| Omar (Merchant) | B | Support | Man | Medium | Middle-aged | Heavy | Wavy |
| Mateo (Waiter) | B | Assassin | Man | Light-medium | Young adult | Slim | Straight |
| Tess (Cleaner) | B | Support | Woman | Medium-deep | Adult | Athletic | Curly |
| Dax (Barber) | B | Assassin | Man | Medium | Adult | Average | Wavy |
| Ken (Doctor) | B | Support | Man | Light-medium | Middle-aged | Average | Straight |
| Lena (Police) | B | Tank | Woman | Light | Adult | Athletic | Straight |
| Soren (Soldier) | B | Fighter | Man | Medium | Adult | Athletic | Wavy |
| Jade (Athlete) | B | Fighter | Woman | Medium-deep | Young adult | Athletic | Straight |
| Rowan (Farmer) | A | Fighter | Man | Medium | Adult | Athletic | Wavy |
| Mack (Builder) | A | Tank | Man | Medium | Adult | Stocky | Straight |
| Bram (Miner) | A | Fighter | Man | Light-medium | Middle-aged | Stocky | Straight |
| Nico (Plumber) | A | Tank | Man | Light-medium | Adult | Heavy | Straight |
| Joe (Mechanic) | A | Support | Man | Light | Young adult | Slim | Straight |
| Ravi (Engineer) | A | Mage | Man | Medium-deep | Middle-aged | Slim | Straight |
| Skye (Pilot) | A | Marksman | Not recorded | Light | Adult | Slim | Wavy |
| Milo (Tailor) | A | Assassin | Man | Light | Middle-aged | Slim | Straight |
| Felix (Scientist) | A | Mage | Man | Very light | Elder | Slim | Straight |
| Elias (Teacher) | A | Controller | Man | Deep | Middle-aged | Average | Coily |
| Theo (Programmer) | A | Mage | Man | Light | Young adult | Slim | Straight |
| Elise (Accountant) | A | Marksman | Woman | Light-medium | Adult | Slim | Straight |
| Vera (Lawyer) | A | Controller | Woman | Deep | Adult | Athletic | Coily |
| Yara (Artist) | A | Mage | Woman | Medium-deep | Adult | Average | Wavy |
| Zuri (Musician) | A | Support | Woman | Deep | Young adult | Slim | Locs/braids |
| Reina (Train Conductor) | S | Controller | Woman | Medium | Adult | Athletic | Curly |
| Aya (Locksmith) | S | Assassin | Woman | Light | Young adult | Athletic | Shaved |
| Nika (Architect) | S | Controller | Woman | Very light | Adult | Slim | Wavy |
| Dante (Lighthouse Keeper) | S | Marksman | Man | Light-medium | Elder | Slim | Straight |
| Lila (Florist) | S | Support | Woman | Medium | Adult | Stocky | Wavy |
| Imani (Customs Inspector) | S | Tank | Woman | Deep | Adult | Stocky | Locs/braids |
| Celeste (Photographer) | S | Mage | Woman | Light | Adult | Average | Straight |
| Leif (Glassblower) | S | Mage | Man | Medium | Middle-aged | Stocky | Wavy |
| Sia (Choreographer) | S | Assassin | Woman | Deep | Young adult | Slim | Coily |
| Aurel (Clockmaker) | S | Controller | Man | Very light | Elder | Slim | Wavy |
| Nour (Perfumer) | S | Support | Woman | Light-medium | Middle-aged | Average | Curly |
| Inez (Cartographer) | S | Controller | Woman | Medium | Adult | Average | Straight |
| Nori (Sound Engineer) | S | Mage | Man | Deep | Young adult | Athletic | Coily |
| Esmé (Jeweler) | S | Assassin | Woman | Medium-deep | Adult | Slim | Curly |
| Bastien (Pastry Sculptor) | S | Tank | Man | Light-medium | Middle-aged | Heavy | Curly |
| Tomas (Blacksmith) | SR | Fighter | Man | Medium | Middle-aged | Stocky | Wavy |
| Zahara (Stage Magician) | SR | Mage | Woman | Deep | Adult | Slim | Coily |
| Tiago (Drone Operator) | SR | Marksman | Man | Medium-deep | Young adult | Slim | Coily |
| Marek (Puppeteer) | SR | Controller | Man | Very light | Adult | Slim | Wavy |
| Vesper (Observatory Keeper) | SR | Marksman | Man | Light-medium | Elder | Slim | Wavy |
| Samira (Paleontologist) | SR | Mage | Woman | Medium-deep | Adult | Average | Curly |
| Mira (Meteorologist) | SR | Controller | Woman | Light | Young adult | Slim | Wavy |
| Aveline (Royal Guard) | SR | Tank | Woman | Light | Adult | Athletic | Locs/braids |
| Ari (Astronaut) | SR | Fighter | Nonbinary | Medium-deep | Young adult | Average | Curly |
| Malik (Boxer) | SR | Fighter | Man | Deep | Adult | Heavy | Coily |
| Renata (Animal Trainer) | SR | Fighter | Woman | Medium | Young adult | Athletic | Wavy |
| Sana (X-Ray Technician) | SR | Marksman | Woman | Light-medium | Young adult | Slim | Wavy |
| Lucian (Priest) | SR | Support | Man | Deep | Elder | Stocky | Bald |
| Hana (Pharmacist) | SR | Controller | Woman | Medium | Young adult | Average | Curly |
| Idris (Author) | SR | Mage | Man | Light-medium | Middle-aged | Slim | Wavy |
| Maris (Deep-Sea Diver) | SSR | Tank | Woman | Medium-deep | Middle-aged | Stocky | Wavy |
| Elspeth (Beekeeper) | SSR | Controller | Woman | Light | Young adult | Average | Curly |
| Ewan (Butcher) | SSR | Marksman | Man | Light | Middle-aged | Heavy | Straight |
| Calder (Zookeeper) | SSR | Support | Man | Light | Elder | Slim | Straight |
| Lenore (Mentalist) | SSR | Controller | Woman | Very light | Adult | Slim | Straight |
