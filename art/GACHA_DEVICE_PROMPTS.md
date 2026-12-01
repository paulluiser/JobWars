# Gacha device art — prompts to generate

Four sprite sheets give every tool its four in-game looks (Lv1 → Lv2 → Lv3 → Evolution) and supply the card icons
for the new tools and all 12 evolutions. Everything else reuses art the game already has:
- **Perks and Bonus cards:** existing card illustrations.
- **S and SR signatures:** each hero's own special-skill icon.
- **Drone, turret, junction box, badge and bumper rail:** the existing sprites as their level 1.

## How to make them

1. Open your image generator (ChatGPT image, etc.). **Attach `art/raw/cards/sheet.png`** (the base card sheet) as the
   style reference. For sheets 3 and 4 also attach `art/raw/drone-operator/sr-peripheral.png` so the drone parts match.
2. Paste one prompt per sheet. Ask for a **large, wide image**. If a cell comes out wrong, reply in the same chat:
   "redo cell 7, keep everything else".
3. Save the four files with these **exact names** into **`art/raw/cards/`**:

| File | Grid | What it is |
|---|---|---|
| `g2-base.png` | 3 columns × 3 rows | Level 1 bodies of the tools that have no existing sprite, plus 2 star pips |
| `g2-evolutions.png` | 4 × 3 | The 12 evolved devices (their 4th look and their card icons) |
| `g2-mods.png` | 4 × 3 | Level 2 add-on parts, one per tool, drawn **alone** |
| `g2-mods-pro.png` | 4 × 3 | Level 3 add-on parts, one per tool, drawn **alone** |

4. Then run:

```bash
npm run art
```

The art step cuts each sheet by grid position. It layers the Lv2 and Lv3 parts onto each Lv1 body and writes everything
to `public/art/cards/g2-*.webp`, registering it in `public/art/manifest.json`. Cell order matters; sizes don't.

**Shared rules for all four sheets.** Each prompt below already includes them:
- A strict grid, one subject per cell, centred, filling about 70% of the cell, never touching a neighbour.
- A transparent background, or one plain flat light colour. No text, numbers, frames, grid lines or ground shadows.
- Three-quarter view, light from the top-left, readable at 32 px.
- No characters, hands or people. These are objects that float or stand beside a fighter.

---

## Sheet 1 — `g2-base.png` (3 × 3)

```
Match the art style of the attached image exactly: original hand-painted 2D mobile game art, clean dark warm-brown outlines (#2a1d14), cel shading with 2–3 tones plus a soft rim light, light from the top-left, saturated warm colours, painted texture (not flat vector, not 3D, not pixel art).

Make ONE sprite sheet of 9 separate game props in a strict grid of 3 columns × 3 rows. Each prop sits alone, centred in its own square cell, fills about 70% of the cell, three-quarter view, and never touches another prop. Transparent background (or one plain flat light background). No text, no numbers, no frames, no grid lines, no ground shadows, no people or hands. Simple, humble workplace materials (paper, cardboard, wood, plain plastic, dull metal) because these are the BASIC level of each device — leave visual room for upgrades. Bold silhouettes readable at 32 px.

Cells left to right, top to bottom:
1. a small plain green insulated thermos flask with a cup lid, floating upright
2. a small round wooden wall clock with a plain cream face and two black hands
3. an orange plastic cone megaphone, plain, mouth facing right
4. a compact grey portable shield generator box with a short charge bar of three cyan lights on the front
5. a yellow folded "A-frame" wet-floor caution sign with a black slipping-figure pictogram (pictogram only, no words)
6. a plain white plastic first-aid kit box with a red cross and a small handle
7. a flat ring of yellow-and-black caution tape lying on the floor, seen from above at an angle, forming an ellipse
8. a single gold five-pointed star, filled, glossy, with a dark outline
9. the same star shape, empty: dark outline with a pale grey-beige inside
```

## Sheet 2 — `g2-evolutions.png` (4 × 3)

```
Match the art style of the attached image exactly: original hand-painted 2D mobile game art, clean dark warm-brown outlines (#2a1d14), cel shading with 2–3 tones plus a soft rim light, light from the top-left, saturated warm colours, painted texture (not flat vector, not 3D, not pixel art).

Make ONE sprite sheet of 12 separate game props in a strict grid of 4 columns × 3 rows. Each prop sits alone, centred in its own square cell, fills about 75% of the cell, three-quarter view, and never touches another prop. Transparent background (or one plain flat light background). No text, no numbers, no frames, no grid lines, no ground shadows, no people or hands.

These are the EVOLVED, top-tier versions of workplace devices: each has a NEW, bigger silhouette than a basic device, polished materials, GOLD trim and gold-ink accents, a small glowing light, and a faint sparkle — clearly the coolest version. Keep them as objects that float or stand on the floor; nothing is worn or held.

Cells left to right, top to bottom:
1. Escort Squadron: two small teal quad-rotor drones flying side by side in formation, gold-trimmed, each with a glowing lens
2. Power Grid: a compact electrical substation box with gold trim, two insulator posts and a crackling blue arc between them
3. Rivet Battery: a squat floor turret with a double barrel, an armoured shield plate, gold rivets
4. Security Detail: two gold ID badges orbiting each other on lanyards, with a soft blue pulse ring between them
5. Backup Generator: a larger industrial generator with a copper coil, gold trim and a cyan hex-pattern glow
6. Field Hospital: a small white medical tent with a gold red-cross emblem and a soft green healing glow at its base
7. Espresso Machine: a chrome espresso machine with gold trim, a pressure gauge, one small cup and swirling steam
8. Lockdown: a ring of yellow-black barrier tape with four traffic cones and a gold stamped "X" plate in the centre (an X shape, not a letter)
9. Slip Hazard: two yellow wet-floor signs with gold trim beside a glossy blue spill with ripples
10. Pinball Route: a curved gold pinball bumper rail with chasing lights and a bright spark at one end
11. Overtime Clock: a brass and gold clock with a glowing gold face, spinning hands and a small chime bell on top
12. Rally Speaker: a gold-trimmed megaphone mounted on a short stand, big curved sound rings, a tiny pennant banner
```

## Sheet 3 — `g2-mods.png` (4 × 3) — level 2 add-on parts

These parts are pasted on top of each level 1 device. **Draw each part alone, with no device body**, at roughly
the scale it would have on a fist-sized gadget.

```
Match the art style of the attached images exactly: original hand-painted 2D mobile game art, clean dark warm-brown outlines (#2a1d14), cel shading with 2–3 tones plus a soft rim light, light from the top-left, saturated warm colours, painted texture (not flat vector, not 3D, not pixel art).

Make ONE sprite sheet of 12 separate small ADD-ON PARTS in a strict grid of 4 columns × 3 rows. Each part sits alone, centred in its own square cell, fills about 60% of the cell, and never touches another part. Draw ONLY the add-on piece — never the gadget it attaches to. Transparent background (or one plain flat light background). No text, no numbers, no frames, no grid lines, no shadows, no people or hands. These are LEVEL 2 upgrades: brighter colours and a little metal trim compared to basic parts.

Cells left to right, top to bottom:
1. a pair of small spinning drone rotors joined by a thin teal bar, seen slightly from above (matches the attached drone)
2. a yellow-and-black triangular hazard sticker with a lightning bolt pictogram
3. a small olive ammo crate full of silver nails
4. a blue fabric lanyard strap with a metal clip
5. a short black radio antenna with a red tip light
6. a sturdy black carry handle with metal brackets
7. a puff of white steam, soft and rounded
8. two small orange traffic cones side by side
9. a glossy blue water puddle, flat ellipse seen at an angle
10. a straight segment of padded red bumper rail with a metal bracket
11. a brass clock pendulum with a round bob
12. a small white comic speech bubble with three dots inside
```

## Sheet 4 — `g2-mods-pro.png` (4 × 3) — level 3 add-on parts

```
Match the art style of the attached images exactly: original hand-painted 2D mobile game art, clean dark warm-brown outlines (#2a1d14), cel shading with 2–3 tones plus a soft rim light, light from the top-left, saturated warm colours, painted texture (not flat vector, not 3D, not pixel art).

Make ONE sprite sheet of 12 separate small ADD-ON PARTS in a strict grid of 4 columns × 3 rows. Each part sits alone, centred in its own square cell, fills about 60% of the cell, and never touches another part. Draw ONLY the add-on piece — never the gadget it attaches to. Transparent background (or one plain flat light background). No text, no numbers, no frames, no grid lines, no shadows, no people or hands. These are LEVEL 3 "pro" upgrades: polished metal, a small emissive light or glow, and one premium detail each — cooler than level 2 parts, but no gold (gold is reserved for evolutions).

Cells left to right, top to bottom:
1. a rear pair of drone rotors with a small red targeting lens and a thin laser dot (matches the attached drone)
2. a short bundle of black cables with bright blue sparks at the ends
3. a curved steel turret shield plate with rivets
4. a holographic badge card with a shimmering cyan sheen
5. a copper induction coil with faint glowing blue lines
6. a small round amber blinking light on a metal base
7. a chrome pressure gauge with a red needle
8. a small rotating amber siren light
9. a flashing amber beacon light on a short post
10. a strip of small chasing lights (yellow bulbs) on a metal bar
11. a brass clockwork gear cog with a soft glow
12. three concentric curved sound-wave rings in bright orange
```

---

## After running `npm run art`

- **Arena devices:** each tool shows its own look per level. The code-drawn stand-ins (coloured discs, simple
  shapes) disappear once these files exist.
- **Card icons:** the new tools and all 12 evolutions pick up their painted icons.
- **Refresh in the browser:** reload with cache bypass (Shift+Reload) after `npm run art`.
- **Placement:** if a Lv2 or Lv3 part sits in the wrong spot on its device, the placements are per tool in
  `DEVICES` in `tools/art/gacha.ts` (`mod` and `pro` are `[x, y, width, height]` on a 160 × 160 canvas). Tell me
  which tool looks off and I'll nudge it.
