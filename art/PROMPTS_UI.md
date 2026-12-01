# Title screen, menu and loader art: 3 images

Three separate ChatGPT messages, one image each. For **every** message, attach the Chef master
(`art/raw/chef/master.png`) **and two or three other characters' masters** (e.g. Firefighter, Nurse,
Builder) so the style and the character designs match. Save the results (any file names) in your assets
folder like this, then tell Claude, or run `npm run art -- --inbox "<assets folder>"` yourself:

| Image | Put it in a folder called | Used for |
|---|---|---|
| 1. Poster, landscape 16:9 | `Poster` | title screen, main-menu background, link previews (desktop) |
| 2. Poster, portrait 9:16 | `Poster` (same folder) | the same on phones |
| 3. UI emblem sheet | `UI` | menu mode emblems, PvP rank insignia, Story district emblems, loader badge |

The pipeline tells the two posters apart by their shape. No text in any image: the game draws the
"JOB WARS" logo and every label itself, so the art never has garbled lettering.

---

## 1. Landing poster: landscape (16:9)

Attach: the busts of the ten SR heroes (`public/art/<id>/bust.webp` for royal-guard, boxer, astronaut, priest, animal-trainer, x-ray-technician, pharmacist, author, paleontologist, meteorologist) plus one SR2 sheet as the style reference. If the tool limits attachments, send the busts in two batches or a single collage.

```
Match the attached Job Wars SR reference art exactly in style: painterly semi-realistic anime rendering on solid chibi bodies about 2.5–3 heads tall, thin warm dark-brown outlines (#2a1d14, never black), textured fabric and scuffed metal, warm rim light, key light from the upper left, saturated warm palette, cinematic depth. Not flat cartoon, not 3D, not pixel art. Every character keeps the exact face, hair and costume from the attached references: distinct individuals, never one shared face.

Create the key-art banner for Job Wars, an auto-battle game where real-world jobs fight as RPG heroes. Wide landscape image, 16:9.

Scene: an epic, joyful battle charge in a sunlit stone arena with low brick walls, wooden crates, barrels and leafy vines. Two rival crowds rush in from the left and the right and clash in the middle.

Feature the ten new SR heroes as the stars, large and in front, each instantly recognisable and matching the attached references exactly:
- Aveline the Royal Guard (centre, leading the charge): red braids, burgundy uniform, ivory plate guards, bronze kite shield, silver lance with a crimson charge trail.
- Malik the Boxer: heavy muscular build, cropped curls, full beard, coral-red gloves, navy shorts; throwing an uppercut with a warm orange impact burst.
- Ari the Astronaut: short dark curls, freckles, gold hoop earring, clear helmet, pearl suit with lavender tubes and copper thrusters; boosting upward in a violet galaxy swirl with gold stars.
- Lucian the Priest: bald, long white beard, stern deep-set eyes, maroon and cream robes with gold trim; raising a bell and censer in a column of golden sanctuary light.
- Renata the Animal Trainer: dark curly ponytail with a mustard bow, green and mustard training vest, whistle, heavy boots; sending her stocky bulldog with a red collar charging forward.
- Sana the X-Ray Technician: dark hair with violet accents, blue and amber protective apron; aiming a handheld scanner that reveals cyan radiographic bones.
- Hana the Pharmacist: curly brown updo, glasses, cream lab coat; hurling jade and violet vials that burst into coloured fumes.
- Idris the Author: silver-streaked hair, round glasses, short beard, teal coat, burgundy scarf; writing in the air with an oversized quill as golden letters fly from a worn manuscript.
- Samira the Paleontologist: braided dark curls, gold earring, tan field coat, teal scarf; swinging a fossil tool as ivory bones rise with turquoise sparks.
- Mira the Meteorologist: dark violet hair with a gold compass ornament, cobalt weather cape, gold wind vane; calling wind, rain and a yellow lightning bolt.

Behind them, smaller and slightly hazier, a crowd of the rest of the roster joins the clash with their work tools as weapons (a chef's cleaver, a firefighter's axe, a welder's torch, a scientist's glowing flask, giant tailor's scissors), so the SR heroes clearly read as the headliners.

Effects: painterly glows in each hero's colours with warm gold highlights, speed lines, dust, sparks from clashing tools, flying coins, and a few glowing collectible cards (purple, blue, green, gold) floating in the air. Light rays from the top. Strong depth: big characters in front, smaller ones behind, soft atmospheric haze in the distance.

Composition: keep the TOP CENTRE third calm and less detailed (sky, light rays, soft glow) because the game logo goes there. Keep the very bottom edge simple. The fight's focal point is the lower middle.

No text, no letters, no logos, no numbers, no UI, no borders, no watermark.
```

## 2. Landing poster: portrait (9:16)

Same attachments as the landscape poster.

```
Match the attached Job Wars SR reference art exactly in style: painterly semi-realistic anime rendering on solid chibi bodies about 2.5–3 heads tall, thin warm dark-brown outlines (#2a1d14, never black), textured fabric and scuffed metal, warm rim light, key light from the upper left, saturated warm palette, cinematic depth. Not flat cartoon, not 3D, not pixel art. Every character keeps the exact face, hair and costume from the attached references: distinct individuals, never one shared face.

Create the phone version of the key-art banner for Job Wars, an auto-battle game where real-world jobs fight as RPG heroes. Tall portrait image, 9:16.

Scene: a sunlit stone arena with low brick walls, crates, barrels and vines. A tall vertical pile-up of a battle: Aveline, Malik and Renata with her bulldog charge toward the viewer in the lower half; the other SR heroes leap in from both sides and above (Ari boosting high, Mira in the storm, Lucian in the light).

Feature the ten new SR heroes as the stars, large and in front, each instantly recognisable and matching the attached references exactly:
- Aveline the Royal Guard (centre, leading the charge): red braids, burgundy uniform, ivory plate guards, bronze kite shield, silver lance with a crimson charge trail.
- Malik the Boxer: heavy muscular build, cropped curls, full beard, coral-red gloves, navy shorts; throwing an uppercut with a warm orange impact burst.
- Ari the Astronaut: short dark curls, freckles, gold hoop earring, clear helmet, pearl suit with lavender tubes and copper thrusters; boosting upward in a violet galaxy swirl with gold stars.
- Lucian the Priest: bald, long white beard, stern deep-set eyes, maroon and cream robes with gold trim; raising a bell and censer in a column of golden sanctuary light.
- Renata the Animal Trainer: dark curly ponytail with a mustard bow, green and mustard training vest, whistle, heavy boots; sending her stocky bulldog with a red collar charging forward.
- Sana the X-Ray Technician: dark hair with violet accents, blue and amber protective apron; aiming a handheld scanner that reveals cyan radiographic bones.
- Hana the Pharmacist: curly brown updo, glasses, cream lab coat; hurling jade and violet vials that burst into coloured fumes.
- Idris the Author: silver-streaked hair, round glasses, short beard, teal coat, burgundy scarf; writing in the air with an oversized quill as golden letters fly from a worn manuscript.
- Samira the Paleontologist: braided dark curls, gold earring, tan field coat, teal scarf; swinging a fossil tool as ivory bones rise with turquoise sparks.
- Mira the Meteorologist: dark violet hair with a gold compass ornament, cobalt weather cape, gold wind vane; calling wind, rain and a yellow lightning bolt.

Behind them, smaller and slightly hazier, a crowd of the rest of the roster joins the clash with their work tools as weapons (a chef's cleaver, a firefighter's axe, a welder's torch, a scientist's glowing flask, giant tailor's scissors), so the SR heroes clearly read as the headliners.

Effects: painterly glows in each hero's colours with warm gold highlights, speed lines, dust, sparks from clashing tools, flying coins, and a few glowing collectible cards (purple, blue, green, gold) floating in the air. Light rays from the top.

Composition: keep the TOP QUARTER calm (bright sky, light rays, soft glow) for the game logo, and keep the bottom 12% simple (ground, dust) for a "Tap to start" button. Characters fill the middle.

No text, no letters, no logos, no numbers, no UI, no borders, no watermark.
```

## 3. UI emblem sheet (5 columns × 4 rows)

```
Match the art style of the attached images exactly: original hand-painted 2D game art for a mobile action RPG, clean dark warm-brown outlines (#2a1d14), cel shading with 2–3 tones plus a soft rim light, light from the top-left, saturated warm colours, painted texture (not flat vector, not 3D, not pixel art).

Make ONE sprite sheet of 20 separate game UI emblems arranged in a strict grid of 5 columns × 4 rows. Each emblem sits alone, centred in its own square cell, fills about 75% of the cell, faces the viewer, and never touches another emblem. Transparent background (PNG). No text, no letters, no numbers, no grid lines, no ground shadows. Bold, readable silhouettes like mobile-game menu icons.

Cells are numbered left to right, top to bottom.

Row 1 — game modes and loader:
1. Player vs Player: two crossed work tools (a chef's cleaver and a firefighter's axe) over a round red shield, small sparks
2. Story Mode: an open storybook with a tiny city skyline popping up from its pages
3. CPU Battle: a cute round robot head wearing a little hard hat
4. Tournament: a golden trophy cup with two handles and a star on it
5. Loader badge: a workplace ID badge on a red lanyard clip, blank photo area with a simple worker silhouette

Row 2 — PvP rank insignia (each a badge or medal, increasingly grand and shiny):
6. Intern: a plain paper name tag with a safety pin, beige
7. Associate: a green round pin badge with one small star
8. Specialist: a blue shield badge with two stars
9. Manager: a purple shield badge with three stars and small laurel leaves
10. Director: an orange-and-bronze medal with a ribbon and four stars

Row 3 — top ranks and Story districts:
11. Executive: a red-and-gold crest with wings and five stars
12. CEO: a golden crown resting on a gleaming gold crest with gems
13. Downtown district: a city block of tall buildings with a street lamp
14. Construction Site district: a construction crane lifting a steel beam
15. Hospital Hill district: a hospital building with a big red cross on a small hill

Row 4 — more districts and menu icons:
16. City Hall & Campus district: a domed city hall with a school bell
17. Countryside & Harbor district: a red barn next to a little lighthouse
18. Arts District & Grand Hall district: a grand theatre with red curtains and a spotlight
19. Star: a big shiny golden star with a sparkle
20. Lock: a sturdy brass padlock
```

---

## 4. Painted utility icons (4 columns × 4 rows)

Save the approved transparent PNG as `art/raw/ui/utility.png` and run `npm run art`. The UI processor
reads the order below into `public/art/ui/icon-*.webp` and registers each file in the UI manifest.
Keep `art/raw/ui/sheet.png` for the separate 5 × 4 emblem sheet. `icon()` uses the painted art through
`uiArtUrl` when available and uses the SVG glyph when the manifest entry is absent. Review both the
cut sheet and the actual controls at their display size before replacing an icon.

```
Match the art style of the attached images exactly: original hand-painted 2D game art for a mobile action RPG, clean dark warm-brown outlines (#2a1d14), cel shading with 2–3 tones plus a soft rim light, light from the top-left, saturated warm colours, painted texture (not flat vector, not 3D, not pixel art).

Make ONE sprite sheet of 16 small game UI button icons in a strict grid of 4 columns × 4 rows. Each icon sits alone, centred in its own square cell, fills about 70% of the cell, faces the viewer, and never touches another icon. Transparent background (PNG). No text, no letters, no numbers, no grid lines, no shadows. Very bold, simple silhouettes that stay readable at 20 pixels.

Cells are numbered left to right, top to bottom.
1. Back: a chunky left-pointing arrow made of a bent wooden sign plank
2. Settings: a brass gear cog with a paper-white centre
3. All heroes: two small ID badge cards side by side, one blue, one orange
4. Manual controls: a lavender game controller with a red and a blue button
5. Random: a cream six-sided die showing five dots
6. Swap: two curved arrows chasing each other in a circle
7. Sound: a yellow loudspeaker with two sound waves
8. Combat effects: a yellow impact star burst
9. Cutscenes: a film clapperboard, cream with dark stripes
10. Layout: a phone and a small blue tablet overlapping
11. Descriptions: a cream clipboard with three text lines
12. Info: a round cream badge with a small "i"-shaped dot and stem drawn as a shape, not a letter
13. Pause: two cream rounded bars
14. Play: a yellow triangle
15. More: three round dots in a row
16. Cards: two playing cards fanned, one purple, one yellow
```
