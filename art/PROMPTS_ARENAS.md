# Job Wars arena prompts

Use the built-in image generation tool. Attach [Job Fair Arena](raw/arena/market.png) as the reference, then generate one full-resolution image per district. Use the shared prompt followed by the district's **District** line. The filename in each heading is relative to `art/raw/arena/`.

## Shared prompt

Generate one finished square, opaque, full-bleed background for Job Wars, an original hand-painted 2D mobile RPG. Use the attached Job Fair arena as a strict camera, geometry, framing and painting reference. Retheme the entire setting as described below. Keep the same centered, straight-on elevated 3/4 viewpoint, no rotation or isometric diagonal. Preserve the reference floor perimeter and its position: back edge around 23% from top, front edge around 81%, side boundaries gently splay outward toward viewer, tall back wall plus low continuous left, right, and front boundaries. All four inner edges clearly readable and uninterrupted. Large flat playable floor spanning most of the image, quiet medium-light matte texture and faint low-contrast center roundel if appropriate. All decorative objects and their major shadows are confined to the back wall or beyond the perimeter. Match the reference's chunky warm-brown outlines, richly painted texture, clear shapes and soft upper-left lighting. Distinct recognizable district, cohesive with the reference. No characters, no objects on the playable floor, no UI, lettering, logos or watermarks. One square scene.

## `downtown.png`

District: Downtown street plaza. Warm gray municipal paving, low stone-and-iron barriers with terracotta caps, tall back facade of cozy brick storefronts with teal and russet awnings, café planters and a parked delivery bicycle beyond the barriers. Amber late-afternoon city light.

## `construction.png`

District: Construction site. Muted honey-tan poured concrete with a faint circular chalk stencil, continuous low timber barricades with restrained ochre striping, high plywood and scaffold back wall. Keep an excavator silhouette, cones, stacked lumber and sandbags beyond the barriers. Warm dust and subdued indigo steel details.

## `hospital.png`

District: Hospital courtyard. Cool light-gray garden pavers, low cream stone planters that read as continuous walls and a taller cream-and-teal hospital facade behind the floor. Glazed wing, restrained medical cross symbol on the back wall, clean hedges and blue hydrangeas beyond. Soft morning light and a calm mint palette.

## `city-hall.png`

District: City Hall and campus quad. Sandstone flags with a subdued circular mosaic at center, low limestone balustrades, and taller collegiate brick and carved limestone back wall. At the far back show arched institutional windows, ivy, blue banners without lettering, and autumn hedges off the floor. Warm cream, red brick, muted navy.

## `farm-harbour.png`

District: Farm and harbour dock. A broad dry golden timber loading deck with subtle plank grain and low continuous timber guardrails, tall rear bulkhead with a barn-like waterside storehouse. Beyond the rails only, show olive fields, teal harbor water, mooring ropes, fish crates and sacks of produce. Pleasant sunny maritime light.

## `theatre.png`

District: Theatre stage and grand hall. Broad medium-warm honey-brown wood floor with faint circular parquet inlay, continuous low carved stage/box rails and a tall back proscenium with burgundy curtains. Brass trims, gilded plaster, stacked scenery and lamps behind the boundaries. Soft amber footlights and rich wine accents, even soft light on the entire playable floor.

## Interactive arenas

Use the same square composition and opaque painted background. Keep the playable floor clear. The simulation
draws the warnings, damage, moving cover and terrain changes over the painting. Use the construction arena as
a second reference for warm contours and readable floor texture. Calibrate each painting in `art/rig.json`.

| Source | District |
|---|---|
| `kilnworks.png` | Warm sandy firebrick ceramics yard, flush cast-iron vent seams, pottery and kiln mouths behind the walls. |
| `tidal-docks.png` | Damp sandy brick dock with mud seams, tidal pools beyond the seawalls and weathered boathouses. |
| `quarry.png` | Limestone flags and a terraced stone quarry with timber loading structures outside the floor. |
| `glassworks.png` | Artisan glasshouse with intact matte teal glass tiles set in a bronze lattice. |
| `sky-garden.png` | Rooftop ivory garden court with distant terracotta roofs, pastel clouds and peripheral wind ornaments. |
| `rail-yard.png` | Pale concrete rail repair yard with a flush horizontal rail strip and an old crimson locomotive beyond the floor. |
| `meteor-basin.png` | Mauve paved basin with amber sky, fractured basalt outside the walls and no painted meteors. |
| `frost-vault.png` | Pale blue ice slab floor, navy retaining walls, frosted lanterns and outer snowbanks. |
| `clockwork-court.png` | Brass and ochre clock-tower court with flush engraved rings and peripheral copper machinery. |
| `fungal-grotto.png` | Moss-gray cavern arena with amber and purple mushrooms outside its retaining walls. |
