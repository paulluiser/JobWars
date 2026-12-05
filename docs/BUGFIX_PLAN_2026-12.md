# Execution plan: playtest fixes and replay export (2026-12-05)

Source: the user's playtest list of 2026-12-05. Six phases. Each phase lists the files it owns so phases can run in
parallel sessions without editing the same files. Items that change the sim (map effects, overlap rule) need
`npm run pvp:version` and a Worker redeploy; everything else is render/UI only.

**Assumptions (correct before starting if wrong)**
- "Reduce to 70% transparency" and "lower its transparency by 30%" both mean **70% opacity** (alpha 0.7).
- Hero art that is "not aligned with the art style" (Imani, Mira, Inez, Nika, Nadeesha, Arjun, Nori) gets its final
  look from the Codex redo (`art/redo/<id>/05-kit*.png`). This plan fixes what is broken now (missing, wrong,
  untrimmed or invisible sprites) and wires the redo kit sheets when they arrive. It does not repaint old art by hand.
- The developer video has **no audio** in v1 (TikTok and Instagram add music in-app; no voice lines anyway).

---

## Phase A — Combat readability (render/UI only)
Owns: `src/ui/combatStatus.ts`, `src/ui/hud.ts`, `src/ui/battleHud.css`, `src/render/fx.ts` (damage/text), the
`hit` / `dot` / `heal` / `status` / `skill` cases in `src/game.ts`.

| # | Item | Plan |
|---|---|---|
| A1 | Click a buff/debuff in the player card → description | Add `description` to each entry of the `icons` table in `combatStatus.ts` (one plain sentence: what it does, e.g. "Wet: takes extra damage from electric skills; slows burning"). Badges become buttons; click/tap opens a small popover (name, stacks, time left, description) anchored to the badge, closes on outside click or after 4 s. Works in the `+N` overflow too (opens a list). |
| A2 | Noticeable cue when a hero gets a buff/debuff | The `status` event currently only plays a sound. Add `fx.statusPop(target, kind)`: the status icon (same SVG path, drawn as a Pixi sprite) pops above the head at 1.4× then settles, with the name in small text; red ring flash for debuffs, green/gold upward sparkle for buffs; a brief body tint (0.25 s) in the status colour. Throttle: one pop per status kind per target per 0.6 s. |
| A3 | Damage text colours by source | Replace the single merged label per target with one label per **(target, source)** so numbers don't merge across sources. Colours: basic attack white; skill damage cyan-blue (`0x6fd3ff`); special purple (`0xc58bff`); critical gold, larger, with "!" (any source); damage over time by status (burn orange, poison green, bleed red); map damage amber (`0xffc76d`, already used by `sim.note`); heal green `+N` (exists); shield absorb grey "-N" with shield glyph. `hit.skill` and `attacker.casting` tell skill vs special. Add a legend line to the in-game help. |
| A4 | Skill-cast icon pop smaller and less obstructive | Find the cast pop (the `skill` case in `game.ts` plus the `.hud-inspect-icon` / cast badge). Scale to ~70% and alpha 0.7; raise it above the head so it never covers the body. |

Tests: unit test for the colour picker; snapshot that every `StatusKind` has a description.

## Phase B — Maps
Owns: `src/sim/arenaFeatures.ts`, `src/render/arenaFeatures.ts`, `src/data/arenaTraits.ts`, `src/ui/arenaSelect.ts`
+ css, the home screen buttons in `src/ui/menu.ts` / `screens.ts`, a new `src/ui/mapGallery.ts`, the quirk button
in the battle HUD (coordinate with Phase A on `hud.ts`: B adds one button only).

| # | Item | Plan |
|---|---|---|
| B1 | "All Maps" button next to "All Fighters" | New gallery screen: a grid of map covers; tapping one shows the full painted arena, its name, quirk icon and quirk description. Reuses the arena-select cover art. |
| B2 | Map objects at 70% opacity | In `render/arenaFeatures.ts` draw every map feature (crates, bales, barriers, spray, spotlight, etc.) at alpha 0.7, and give them a neutral outline style so they read as "the arena", not a hero skill. Warnings keep full opacity so they stay readable. |
| B3 | Rigid objects must not overlap (turret vs boulder) | Today feature positions are a pure function of seed and tick and ignore hero objects. Change: when a cycle starts, the sim picks the feature position from a short deterministic candidate list and takes the first that clears every solid hazard (turret, wall, pipe, beam, gem, crop, summons) and fighter spawn by `radius + hazard radius`. Store the chosen position for the cycle. Reverse rule too: hero objects that spawn on an active solid map object are nudged out. **Sim change → `pvp:version`.** |
| B4 | Stronger map quirks | Raise each quirk's effect (target: noticeable in every match, still under one basic combo). Draft: impact damage ×1.5 (meteor 8.5%→12.5%, rail 6.6%→10%, rubble 6%→9%, steam 4.2%→6.5%) with a short stagger; heal zone 1.8%→3%/s; sticky/ice/spores effects ×1.5; bale/crate push 265→400 with 0.4 s stun on hit; spotlight gives +15% damage while lit; lift adds a landing shock. Shorten intervals ~20%. Re-run `npm run balance` to keep role bias within ±3%. **Sim change → `pvp:version`.** |
| B5 | Lock-in reveal 4 s + quirk banner, also viewable in match | Hold the arena reveal 4 s (both random and picked) in `arenaSelect.ts`. Bottom banner: quirk icon + name + one-line description. Only 10 of 18 arenas have `ARENA_TRAITS`; write traits for the other 8 (market, downtown, construction, hospital, city-hall, farm-harbour, theatre, orbit-deck). In battle: a small round button in the HUD with the quirk icon; tap shows the same description. Icons: reuse existing map feature sprites (crate, bale, meteor, …) cropped from their atlases. |
| B6 | Job Fair crate indicator direction | Check `arenaFeatures.ts` crate travel (`x = .5 + side * (2*travel-1) * .28`) against the warning art; if the arrow/stripe points to the start side, flip it so it points where the crate goes. Add a test: warning direction sign equals travel direction sign. |
| B7 | Downtown Plaza spray sprite | Faulty POV: redraw with the depth transform used by other features (ground ellipse squashed by `DEPTH`, jet rising vertically), anchored at its base, sorted by y. If the painted sprite itself is side-on, request a top-down-3/4 sprite in the Codex queue and draw the procedural version meanwhile. |
| B8 | Farm & Harbour hay entry | Replace the current pre-entry animation with a subtle one in the game's style: a soft dust trail and a faint shadow sliding in for the warning, then the bale enters rolling (rotation tied to distance travelled, slight bounce). Smaller warning, no bright flashing. |

## Phase C — Hero select and VS screen (UI only)
Owns: `src/ui/portrait.ts`, `src/ui/face.ts`, `src/ui/picker.css`, VS screen code in `src/ui/intro.ts`.

| # | Item | Plan |
|---|---|---|
| C1 | Wrong icons: Omar (merchant), Elias (teacher), Remy (tattoo-artist); truncated: Tess (cleaner) | Trace which image each tile uses (`face.ts` / manifest `icon`). Likely causes: a redo/legacy fallback picking another hero's file, and a crop box that cuts Tess's head. Fix the source, add a test that every roster hero resolves to its own icon file and that the crop box contains the face. |
| C2 | VS screen busts the same size | Normalise bust display by measured head height (same idea as `tools/art/heroSize.ts`, measured on the bust image) instead of image bounds; store a `bustScale` in the manifest. |

## Phase D — Hero skill visuals
Owns: hero-specific render code in `src/render/scene.ts`, `src/render/fighterView.ts`, `src/render/redoKit.ts`,
`src/render/skillSheet.ts`, `src/render/srArt.ts`, and the art adapter. Sim files only where noted.

| Hero | Problem | Plan |
|---|---|---|
| Finn (fisher) | Ultimate fish looks outdated | Check which sprite the special draws; switch to the current/redo kit art. |
| Mack (builder) | Wall is one sprite, always facing one way | Draw the wall along its actual axis: segmented (end caps + repeating middle), rotated/foreshortened by the wall angle, with crumble frames as life drops. |
| Rafa (firefighter), Omar (merchant) | Vanish in some movement frames | Find the empty cells: check the redo body sheet frame names vs the animation map (a missing or blank cell maps to nothing). Add a test that every frame an animation references is non-empty. |
| Kai (courier) | Ult shows a blast instead of the bus | The special should call `fx.truck(..., 'bus')`; find where the art key falls back to the explosion. |
| Joe (mechanic) | Turret bullets come from Joe; no suit during special | Turret shots: emit the tracer from the turret hazard's muzzle (`hazard` position + barrel offset) with a visible projectile and impact spark. Suit: the special must swap Joe to his suit form sheet (`m-suit-*`); check the form switch in the art adapter. |
| Reina (train-conductor) | Special has no train | `fx.trainLane(..., paintedTrain)` is missing its art key or the art file; wire it. |
| Nika (architect) | Floor plan sprite faulty | Fix cropping/scale of the blueprint art; draw it flat on the floor with the depth transform. |
| Imani (customs-inspector) | Inspection guide off-style | Wire the redo kit cell when generated; meanwhile check it isn't the stale placeholder. |
| Nori (sound-engineer) | Speaker not trimmed | Run the background-removal pass on that cell (same trimming tool as the other kit sprites) and re-export. |
| Mira (meteorologist) | Local Forecast sprite wrong/missing | Find the art key; wire the correct cell; off-style art waits for redo. |
| Inez (cartographer) | Stake and pin sprite wrong/missing | Same as Mira. |
| Nadeesha (inventor) | Skill and animation sprites faulty | Full audit: list each gadget/skill and which art it draws; new SSR heroes have no final art yet, so make the placeholders consistent and wire the redo sheets when they arrive. |
| Ari (astronaut) | Skill icons in the player card don't render | Check `skillIcon('astronaut', …)` path/manifest entry. |
| Arjun (botanist) | Plants not trimmed; flytrap should face the enemy and animate its bite | Trim; flip/rotate the flytrap toward its target each frame; add a 3-frame bite (open, snap, chew) on attack. |

Also in this phase: wire the redo kit and form sheets (`05-kit*.png`, `m-*.png`) into the game as they arrive from
Codex; that fixes most "off-style" items above at once.

## Phase E — Developer replay video export
Owns: new `src/dev/` (devMode.ts, inputLog.ts, videoExport.ts, portraitCamera.ts), settings UI in `src/ui/screens.ts`
or `menu.ts`, the results screen buttons, a small hook in `src/game.ts` (log manual inputs, keep the replay recipe).

Workflow: Settings → "Developer" field → enter `Dev.me.123` → "Developer mode on" (stored in `localStorage`, with a
"Turn off" button). Start any CPU match (1v1, Tag, Gacha, Royale, manual or auto). On the results screen an
**Export video** button appears. Online rooms excluded.

How it works:
1. **Replay recipe.** The sim is deterministic: picks, seed, sim options, Gacha card picks (already recorded) and,
   for manual battles, the player's inputs. Add an input log (`tick → ManualInput`) recorded while dev mode is on.
2. **Offline re-render.** On export, re-run the match in a fresh `Sim` and render each frame into an offscreen
   **1080 × 1920** Pixi renderer at 30 fps, faster than real time, with a portrait camera that fits the arena width and
   follows the action (zooms on KOs and specials). The DOM HUD isn't in the canvas, so draw a compact video HUD:
   names, HP bars, timer, special name banners, map quirk banner at the start, winner card at the end, small
   "Job Wars" watermark. Specials show the in-arena effects plus the name banner (the DOM cutscene is not captured in v1).
3. **Encoding.** WebCodecs `VideoEncoder` (H.264, `avc1`) muxed to MP4 with a small muxer library
   (`mp4-muxer` / `mediabunny`). Bitrate = `min(8 Mbps, 25 MB × 8 × 0.92 / duration)`, so a 60 s match is ~8 Mbps
   and a 120 s match ~1.5 Mbps, staying near 25 MB. Fallback where H.264 WebCodecs is missing: real-time
   `MediaRecorder` (WebM), with a note.
4. **UI.** Progress bar with Cancel; when done the browser downloads `jobwars-<mode>-<yyyymmdd-hhmm>.mp4`.

Checks needed before building: that scene/fx timers can be driven by a fixed dt (no `performance.now()` in render
logic), and that the re-run reproduces the live result (compare winner and final HP; a test already does this for KO
replay). Note: a hardcoded code is visible in the shipped JavaScript, so it hides the feature but does not secure it.

## Phase F — Verify and ship
- `npm test`, `npm run typecheck`, balance run after B4.
- Play each changed item in the browser preview; screenshot proof per phase.
- `npm run pvp:version` (B3/B4 change the sim), then commit, push and redeploy the Worker **only when the user asks**.

## Order
1. **A** first (small; it touches shared `fx.ts`/`hud.ts`).
2. Then **B**, **C + D**, and **E** in parallel sessions (file ownership above; `game.ts` edits are small and in
   different cases, merge carefully).
3. **F** last.
