# SR fighter art source sheets

Use the matching fighter's established portrait and sprite as visual references. Paint full-body chibi fighters with the existing warm paper-and-ink style, bold dark contours, textured costume details and bright three-quarter lighting. Keep identity, proportions and screen-right facing consistent. Draw both hands separately and include the entire figure and tool. Keep limbs and accessories attached, especially in Tomas's heavy windup and recovery. Use transparent backgrounds, equal grid cells and padding. Omit text, guides and shadows.

## Motion sheets

Create a 4 × 2 grid. Place **Idle, Run A, Run B, Windup** in row one and **Strike, Charge, Active, Special** in row two.

| Job folder | Raw sheet | Pose direction |
|---|---|---|
| stage-magician | `sr-mirror.png` | Silver-blue tailcoat, reflecting shard fan, casting hand open. |
| stage-magician | `sr-ember.png` | Copper-red tailcoat, low wide stance, fire from the open hand. |
| stage-magician | `sr-silk.png` | Lilac tailcoat, long silk ribbons, extended directional casting poses. |
| blacksmith | `sr-base.png` | Foundry apron and hammer. Show a solid grip and clear hammer follow-through. |
| blacksmith | `sr-cleaver.png` | Wide single-edge blade, tight stance, short chopping follow-through. |
| blacksmith | `sr-rapier.png` | Narrow rapier, long extension and fencing lunge. |
| blacksmith | `sr-greatblade.png` | Two-handed greatblade, high windup and broad follow-through. |
| drone-operator | `sr-base.png` | Teal tactical equipment, controller near chest, distinct release command and intercept stance. |
| puppeteer | `sr-base.png` | Maroon theater costume, handheld crossbar and clear string-pull poses. |
| observatory-keeper | `sr-base.png` | Amethyst observatory cloak, star casting stance and two-handed gravity cast. |

## Peripheral sheets

Create a 4 × 3 grid per fighter named `sr-peripheral.png`. The first three cells are compact passive, active and special icons. Place every later element on transparent canvas. Match the ordered cell names in `tools/art/sr.ts` so the processor assigns each cue to the correct move.

- **Zahara** has shard, flame and ribbon signatures and individual basic projectiles. Keep Mirror silver-blue, Ember orange-red and Silk violet.
- **Tomas** has an anvil, three blade profiles, forging sparks and three different attack trails. Make each blade silhouette distinct at battle scale.
- **Tiago** has teal and amber pursuit drones and separate launch, bolt and impact art. Use similar body scale and distinct lamp colors.
- **Marek** has a pair of stage puppets with separate idle, lunge and collapsed poses. Keep the crossbar, string, target mark and snap cues legible at small sizes.
- **Vesper** has a falling star, floor warning, stellar core, gravity well, implosion and small star projectiles. Keep the outer well edge readable against a warm arena floor.

Process with `npm run art` from the repository root. Inspect cropped assets for clipped tips, splinters from neighboring cells and opaque backgrounds. In-game, check the idle-to-strike sequence and both facing directions at arena scale, then confirm warnings, hit areas and persistent objects remain distinct in a five-player match.
