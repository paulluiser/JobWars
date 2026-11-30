# Premium combat art prompts

Attach the matching painted character sheet to each prompt. Export the nine cells in order after checking the transparent gutters and testing the effects in game.

## train-conductor

Create one square 3x3 production asset atlas for the character in the attached Job Wars character sheet. Each of the 9 equal cells is centred on a 1/6, 3/6, or 5/6 grid centre. Give each cell 15% transparent padding all around with completely empty gutters. Hand-painted 2D chibi action RPG, rich material shading and warm dark-brown contours, legible on mobile. The first three cells are square rounded dark enamel skill icons with a thin warm brass edging, each with exactly one dominating motif. The other six cells are isolated transparent in-game VFX sprites with no tiles or borders. The two swing sprites are horizontal and point right. Make VFX thin and sparse with a readable central shape. No letters, numbers, dividers, watermark, or full character, except a silhouette when requested. Each listed cell must have one isolated sprite. Order left to right by rows.

1. passive icon — Right of Way / brass guard shield split by a railway signal
2. active icon — Signal Stop / ruby station signal lantern
3. special icon — Night Express / front three-quarter steam locomotive
4. basic attack — short gold lantern sweep
5. charged attack — wide crimson lantern swing with gold rails
6. hit confirmation — ruby lens impact flash
7. active skill effect — red stop signal pulse with a small amber rim
8. special skill effect — side-facing plum-and-brass steam locomotive, traveling right, wheels clearly visible, little smoke
9. special aftermath — short copper rails and dissipating steam

## blacksmith

Create one square 3x3 production asset atlas for the character in the attached Job Wars character sheet. Each of the 9 equal cells is centred on a 1/6, 3/6, or 5/6 grid centre. Give each cell 15% transparent padding all around with completely empty gutters. Hand-painted 2D chibi action RPG, rich material shading and warm dark-brown contours, legible on mobile. The first three cells are square rounded dark enamel skill icons with a thin warm brass edging, each with exactly one dominating motif. The other six cells are isolated transparent in-game VFX sprites with no tiles or borders. The two swing sprites are horizontal and point right. Make VFX thin and sparse with a readable central shape. No letters, numbers, dividers, watermark, or full character, except a silhouette when requested. Each listed cell must have one isolated sprite. Order left to right by rows.

1. passive icon — Forge Heat / glowing hot metal on a forge
2. active icon — Anvil Clamp / forged jaws around an anvil
3. special icon — Foundry Hammer / glowing rectangular forging hammer
4. basic attack — short orange hammer swing streak
5. charged attack — heavy broad ember-orange hammer arc
6. hit confirmation — compact sharp forge spark flash
7. active skill effect — steel clamp jaws closing around one point
8. special skill effect — wide molten hammer impact with low spreading orange shockwave
9. special aftermath — three floating cooling forge embers

## stage-magician

Create one square 3x3 production asset atlas for the character in the attached Job Wars character sheet. Each of the 9 equal cells is centred on a 1/6, 3/6, or 5/6 grid centre. Give each cell 15% transparent padding all around with completely empty gutters. Hand-painted 2D chibi action RPG, rich material shading and warm dark-brown contours, legible on mobile. The first three cells are square rounded dark enamel skill icons with a thin warm brass edging, each with exactly one dominating motif. The other six cells are isolated transparent in-game VFX sprites with no tiles or borders. The two swing sprites are horizontal and point right. Make VFX thin and sparse with a readable central shape. No letters, numbers, dividers, watermark, or full character, except a silhouette when requested. Each listed cell must have one isolated sprite. Order left to right by rows.

1. passive icon — Misdirection / two opposing theatrical silhouettes
2. active icon — Pocket Double / purple coat silhouette framed by a gold star
3. special icon — Curtain Exchange / two violet portals joined with gold ribbons
4. basic attack — short purple fingertip magic crescent
5. charged attack — wide violet casting arc with a small gold star
6. hit confirmation — compact plum and gold star flash
7. active skill effect — violet magician decoy silhouette seen waist up, plum overcoat traces outlined in soft gold
8. special skill effect — wide double violet portal seam with forked golden ribbon
9. special aftermath — unraveling violet curtain glow and three gold sparkles

## Import and verify

1. Save the approved sheet as `art/raw/<id>/combat.png`. Keep the three icons on the first row, attack effects on the second, and skill effects on the third.
2. Run `npm run art`. The pipeline exports nine WebP files and adds them to the fighter’s manifest. Inspect the VFX over both light and dark arena floors. Regenerate any sheets with an opaque haze or overlapping cells.
3. Preview the fighter in the picker, then play basic and charged attacks, an active skill, and a special. Check that hit art appears at contact and that delayed skill art follows the gameplay cue.
4. Review the assembled sprite facing both ways at idle, windup, impact, stun, and cast. Adjust the main and far shoulder settings in `art/rig.json` and rerun the build after calibrating.
