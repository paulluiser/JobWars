# SR expansion art

Use an existing Job Wars full-body sheet and a painted portrait as references. The body silhouette should have chibi proportions, warm outlined shapes, visible tools at match scale, and bright painterly highlights. Faces and outfits should be consistent across the sheet. Work on transparent alpha and keep subjects inside their cells.

## Baseline sheet

Name it `sr2-main.png` in each fighter's job directory under `art/raw`. The production grid is 5 columns by 4 rows. Read from left to right and top to bottom.

1. Idle, run step A, run step B, windup, strike.
2. Charge, normal skill, special skill, knockout, painted headbust.
3. Roster avatar, passive icon, active icon, special icon, basic attack effect.
4. Charged attack effect, landed hit effect, active effect, special effect, passive prop.

| Fighter | Key visual details |
|---|---|
| Samira | Teal scarf, tan field coat, dark curls, fossil tools and ivory bones with turquoise sparks. |
| Mira | Cobalt weather cape, gold wind vane and distinct wind, rain and lightning effects. |
| Aveline | Red braids, ivory plate guards, burgundy uniform, bronze kite shield and silver lance. Preserve the accepted unmounted sheet. |
| Ari | Pearl suit, lavender tubes, copper thrusters, short dark curls and a clear helmet. |
| Malik | Coral boxing gloves, navy shorts, heavy builds and clear guard, slip and uppercut silhouettes. |
| Renata | Green and mustard training vest, whistle, heavy boots and a stocky bulldog with a red collar. |
| Sana | Blue and amber protective apron, handheld scanner, violet hair accents and cyan radiographic bones. |
| Lucian | Maroon and cream robes, gold trim, bell, censer and warm sanctuary light. |
| Hana | Cream lab coat, glasses and contrasting jade and violet fantasy vials. |
| Idris | Teal coat, burgundy scarf, oversized quill, worn manuscript and golden flying letters. |

## Supplemental sheets

Save each high-resolution headbust as `art/raw/<id>/bust.png` with transparent alpha. The art build uses this portrait in place of the smaller bust cell from the character sheet.

Use `sr2-extra.png` for the grids in `tools/art/sr2.ts`. Aveline's replacement mounted sheet uses her existing on-foot sprite as the reference for facial features, proportions, braid, armor, shield, and rendering. Keep the horse compact in battle and include readable gallop, attack, and braking poses. Renata’s bulldog has dedicated idle, sprint, windup, bite, lunge, recovery, flinch, and knockout sprites. Samira’s fossils have their own slices. Ari’s orbital poses use the base astronaut sheet as the reference for the face, suit, helmet, and thrusters. Sana's three humanoid skeleton silhouettes are selected by fighter size. Malik has dedicated slip, counter, combo and recovery poses. Mira's weather effects, Lucian and Hana's cast effects, and Idris's letter shapes use isolated paint assets.

Optional `sr2-identity.png` uses a 2 × 2 grid for avatar, headbust, knockout and character prop. This lets a portrait or knockout be recut without changing the full-body motion sheet.

## Arena paintings

- `orbit-deck.png` is a standalone dark-slate arena with brass trim, a planet and measured combat floor. It is selectable in the normal arena list. Floor calibration lives in `art/rig.json`.
- `moon-crater.png` is natural lunar regolith with an irregular crater rim and distant Earth. It is the temporary scenery for Low Orbit. The original camera coordinates and combat boundaries are maintained during the transition.

### Moon crater: dedicated orientation paintings (missing)

Today only the square `moon-crater.png` (1254 x 1254) exists, so full-bleed layouts mirror it outward. Painted variants are still needed, matching the other arenas' `-landscape` / `-portrait` convention (same perspective, rim and Earth as `moon-crater.png`; attach it plus a shipped arena landscape/portrait as references):

| File (`art/raw/arena-special/`) | Orientation | Size | Content |
|---|---|---|---|
| `moon-crater-landscape.png` | landscape | 2560 x 1440 | Natural lunar regolith. Irregular crater rim framing a clear central combat floor (same floor rect proportions as the other `-landscape` paintings, about x .315 y .25 w .37 h .55). Distant Earth over the rear rim, stars above. No characters, no UI, no text. |
| `moon-crater-portrait.png` | portrait | 1440 x 2560 | Same scene recomposed tall: Earth and stars in the upper band, rim behind the floor, regolith foreground below (floor rect about x .17 y .36 w .65 h .31). No characters, no UI, no text. |

After ingest, register both in `public/art/manifest.json` props (`sr-moon-crater-landscape`, `sr-moon-crater-portrait`) and the floor rects in `art/rig.json`; the renderer (`drawLunarBackdrop` in `src/render/scene.ts`) must then be pointed at them per layout.

Run `npm run art` and inspect the frames in motion. Verify the mounted Guard at arena scale, both side perspectives of Low Orbit, and the standalone Orbital Deck.
