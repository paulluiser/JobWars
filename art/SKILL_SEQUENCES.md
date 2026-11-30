# Skill sequences

The baseline fighter atlas keeps its eight frames, three skill icons and five combat effects. For a move with equipment, animated phases, or independently moving art, add a supplemental `art/raw/<fighter>/skill.png`. The pilot format has three equal columns and two equal rows. `src/render/skillSheet.ts` names the six cells in reading order and tells the importer which begin as body frames. Run `npm run art` to produce registered pose textures and the separate effect textures.

Use the fighter’s original approved master as the ImageGen reference. Ask for fully connected limbs, consistent right-facing scale, empty alpha gutters, a shared foot baseline, and no labels, grid lines, ground shadows, or effects built into equipment poses. Keep the moving art outside the body cells. The checked-in PNGs are the approved sources. The importer also exports each drawing’s calibrated tool tip from `SKILL_TIPS` for effects that originate at a nozzle or rod.

| Fighter | Pose cells | Effect cells |
|---|---|---|
| Rowan | Grip and brace, front rotation, back rotation, side rotation, recover | Painted scythe arc |
| Rafa | Pull hose, grip and hold, recoil, close nozzle | Pressurized water and impact splash |
| Finn | Raise rod, cast, reel, lower rod | Hook lure and wake |
| Joe | Mech idle, step A, step B, coil, strike | Mech strike spark |
| Zahara | Sweep to cast decoy, fold into portal, emerge | Decoy, portal, curtain impact |

Use the simulation’s cast and hazard lifetimes to select frames and position effects. Confirm the character mirrors cleanly, an out-of-range pulse has no contact splash, interrupted casts release the body pose, and time-limited forms revert. For online matches, deploy the client and matching Worker when the room rules fingerprint changes.

## Supplemental cast sheets

Use the approved master as the identity reference, or the idle cell of the approved motion sheet when there is no separate master. Draw four connected, right-facing full-body poses and two isolated effects in a 3 × 2 grid. Keep equal cell spacing, transparent gutters, consistent scale and a shared foot baseline. Keep smoke and particles in the effect cells. The first three cells are on the top row. The normal and special effects occupy the final two cells. Import with `npm run art`.

| Fighter ID | Normal preparation | Normal release | Special preparation | Special release | Normal effect | Special effect |
|---|---|---|---|---|---|---|
| accountant | Hold calculator and ledger | Press calculator briskly | Lift sealed foreclosure ledger | Slam ledger closed low | Green coins with paper receipts | Heavy green ledger impact ring with coins |
| architect | Hold blueprint partly open | Sweep rolled blueprint sideways | Lift plan wide in both hands | Snap blueprint down with a decisive stance | Cyan drafting angle and sideways force line | Cyan folded building plan with angular root bands |
| artist | Hold paint-loaded brush to one side | Swing wide brush along floor | Hold oversized paintbrush upright with free hand open | Slash forward in a bold mimed pose | Low colored puddle splat in red yellow and blue | Painted copy silhouette made of brush strokes, no ground or frame |
| athlete | Set feet beside soccer ball | Kick ball forward with follow-through | Balance low before an acrobatic kick | Explosive overhead bicycle kick, full connected anatomy | Isolated black-white soccer ball with blue motion lines | Golden final strike ball wake |
| barber | Lift oversized clippers near shoulder | Lunge forward with clippers | Spread clippers and comb for a finishing flourish | Wide lateral cut, low stance | Silver clipper snip effect with clipped hair | Silver and red multi-cut crossing slash |
| blacksmith | Open tongs, lower hammer | Clamp forward, lift hammer | Raise furnace hammer overhead | Slam hammer low with both hands | Glowing clamp and sparks | Orange forge fissure |
| builder | Carry two tan bricks | Kneel to set a brick | Brace with demolition remote | Trigger the demolition remote with both hands | Stacked brick barricade | Steel wrecking ball on a chain |
| cartographer | Spread parchment map | Snap scroll forward with right hand | Hold map open with both hands | Fold parchment inward in low stance | Golden compass shove streak | Elongated parchment path folding toward center |
| chef | Tilt a sauce-filled wok back | Flip the wok forward, fire remains separate | Clutch a covered platter | Kneel to reveal the feast | Orange fan of wok flame | Overhead circular feast of plates, roast and herbs |
| choreographer | Wind torso and raise left leg | Perform sliding step with both arms extended | Brace back before rhythm turn | Sharp forward dance finisher with free leg up | Pink curved footwork ribbon | Two magenta ribbons and star-like final hit |
| cleaner | Lean back with mop raised | Sweep low with mop | Brace holding a lime spray canister | Push nozzle forward in two hands | Ground puddle with soap sheen | Broad mint-green bleach plume |
| clockmaker | Raise brass clockwork dial | Extend clock face forward while turning key | Grip large chime clock mechanism | Wind the chime mechanism with shoulders braced | Small golden time-dial pulse | Expanding brass chime ring around bright bell |
| courier | Crouch astride courier scooter | Lean forward on fast scooter | Grab parcel off shoulder | Throw parcel underhand | Orange scooter speed wake | Bright red wheeled delivery truck facing right |
| customs-inspector | Ready crest shield to chest | Raise shield to brace and nudge forward | Lift embossed brass stamp | Slam stamp into ground, shield aside | Embossed navy-gold shield barrier | Gold seal and heavy concentric impact rings |
| doctor | Prepare capped syringe and medical pouch | Reach forward with syringe | Kneel opening a red surgical case | Use two hands on a rescue monitor | Blue-green injection glint | Cyan cardiac stabilization ring with green cross |
| drone-operator | Lift remote and look up | Stretch controller forward while crouched | Point the controller toward flight corridor | Lean while banking drone using remote | Isolated compact teal four-rotor survey drone facing right | Teal forward drone streak and broad amber sweep |
| electrician | Kneel with a coil mine held with both hands | Place coil mine on floor | Tense with copper lightning conductor up | Drive conductor into ground | Compact copper coil shock trap | Jagged yellow-white lightning bolt with violet fringes |
| engineer | Hold compact bomb in both hands | Roll bomb toward ground | Raise blueprint and remote together | Press remote while crouching | Copper and blue deployable engineer bomb | Bright blue cross-shaped demolition shock |
| florist | Hold seed bulb and crouch | Plant bloom with both hands low | Hold briar basket close | Toss thorn branches outward with both hands | Low healing flower bed with petals | Dark pink thorn ring with flowers |
| glassblower | Hold blowpipe at waist over glowing bead | Extend blowpipe and release bead | Hold broad pipe braced in both hands | Whip pipe forward into wide stance | Single hot violet glass bead | Prism fragments and teal-violet refracted glass shock |
| jeweler | Set engraving tool at waist | Dash forward with precise tool | Hold twin cutters low in wide stance | Cross arms into final faceting cut | Small teal gemstone slash | Three sharp faceted turquoise crescent cuts |
| lawyer | Grip law book and small gavel | Point gavel toward rival | Raise gavel over head | Drive gavel down while kneeling | Short amber objection slash | Isolated oversized wood gavel with gold impact sparks |
| lighthouse-keeper | Hold lantern low | Aim lantern beam straight ahead | Lift lantern overhead and brace | Sweep lantern horizontally | Narrow pale yellow and cream beacon wedge | Isolated broad gold horizontal sweeping beam |
| locksmith | Hold brass key with knife-like precision | Pivot low into side thrust | Cross tools and turn away before blink | Twist and stab forward from low stance | Angled lockpick slash with golden keyhole | Two burgundy and gold precision arcs |
| merchant | Hold open coin purse | Throw a single coin hard | Heft overflowing gold sack | Swing gold sack forward | Small gold coin fan | Burst of heavy gold coins from torn pouch |
| miner | Plant pickaxe and bend to dig | Erupt from crouch with pickaxe swing | Brace with pickaxe raised | Strike ground with pickaxe, wide stance | Flying ore and broken stones | One heavy rugged falling boulder |
| musician | Hold instrument ready and lean back | Strum firmly stepping forward | Lift instrument and plant feet | Perform a wide power chord low | Pink and gold short sound slash | Broad magenta musical shock ring, no text |
| nurse | Wind up defibrillator paddles | Step forward and bring paddles together | Open red medical case | Hold a monitor steady while kneeling | Turquoise electrical paddle arc | Circular pink cardiac lifeline, no text |
| observatory-keeper | Brace brass telescope at shoulder | Aim telescope into sky forward | Lift brass star chart in both hands | Lower star chart as if calling down a meteor | Pinpoint violet orbit with pale white glint | Large lavender meteor with separate comet tail |
| pastry-sculptor | Prepare two-handed icing bag | Pipe around body with pastry bag | Raise ornate sugar mallet | Slam sugar mallet onto ground | Opaque curled caramel sugar shield | Fractured amber caramel floor ring |
| perfumer | Pick up pastel perfume atomizer | Squeeze atomizer gently while leaning forward | Raise ornate violet perfume bottle | Swing the bottle opening across chest | Soft pale peach mist ribbon | Lilac cloud of unfolding petals |
| photographer | Lift camera toward face | Crouch into flash with camera at eye | Kneel with heavy camera and wider lens | Hold a stable two-handed exposure stance | Warm ivory camera flash cone | Large mauve lens aperture with glowing photographic plate |
| pilot | Hold flare launcher down | Fire flare launcher straight upward | Call air support through handheld radio | Point along airstrike lane with radio at cheek | Single orange flare with a bright trail | One falling aircraft bomb with amber tail |
| plumber | Wind up a red cup attached to cable launcher | Drive launcher forward | Grip two-handed adjustable valve tool | Crank valve open while braced | Red rubber plunger head with trailing cable | Pale green-blue triangular fan of water and steam |
| police | Brace baton held near chest | Reach forward snapping cuffs closed | Raise riot shield and shoulder radio | Lean forward shield first | Pair of snapping silver handcuffs | Blue siren streak with shield edge |
| programmer | Raise laptop halfway | Tap key on open laptop while lunging | Hold blue-lit portable terminal | Press a large key with extended finger | Purple pixel glitch burst | Blue fractured screen shock in four square shards |
| puppeteer | Lift string controller above shoulder | Tug a string diagonally in wide stance | Raise both hands with wooden crossbar | Crouch pulling four strings inward | Two taut pale gold threads around a knot | Wide isolated web of glowing puppeteer threads |
| scientist | Hold flask low by hip | Overarm throw glass flask | Drink purple serum vial | Powered-up hunched stance with same clothes, slightly bulked and green shimmer kept separate | Isolated acid-streaked flask | Acid-green burst of potion vapor and droplets |
| soldier | Shoulder a chunky orange-tipped fantasy launcher | Lean forward tossing a round prop grenade | Brace in wide stance gripping paintball-style launcher | Kneel and fire with controlled recoil | Round green stylized game grenade | Yellow-orange tracer streak and stylized shell fragments |
| sound-engineer | Hold audio controls ready | Press front control with right hand | Raise handheld mixer in two hands | Drop right hand onto fader in wide stance | Narrow pale blue audio waveform | Three expanding electric blue and lavender ring ripples |
| tailor | Ready threaded needle between fingers | Flick needle forward | Raise oversized red shears | Close the shears at waist height | Thin threaded needle and loop | Red and ivory scissor-cut arcs with taut threads |
| teacher | Hold chalk and open workbook | Throw chalk forward | Raise a wooden ruler and closed ledger | Bang ruler onto open ledger, grounded stance | White chalk comet | Wooden detention stamp and magenta paper ribbons |
| train-conductor | Lift signaling paddle | Extend paddle sideways in a halt signal | Grip railway lantern high | Sweep lantern across chest as signal | Golden horizontal rail signal streak | Isolated ornate gold and navy steam engine in profile facing right |
| waiter | Hold silver tray horizontally | Bow into a spinning horizontal tray toss | Balance tall stack of dishes | Throw last coffee cup while balancing on one foot | Isolated round silver serving tray | Cup of coffee spilling in a short arc |
| welder | Lift torch and lower mask | Crouch and aim lit torch forward | Raise welding torch in two hands | Arc the torch upward while braced | White-cyan focused welding sparks | Orange molten weld explosion with metal fragments |

## Basic attacks and equipment

Basic and charged attacks use the equipment shown in the approved character art. The mapping is in `src/data/attackStyles.ts`. Close-range blades and hammers strike, pointed tools thrust, shields bash, the Athlete kicks, Soldier and Pilot fire, and jobs with thrown or magical tools launch a projectile or pulse. Aimed attacks use the fighter’s current reach and resolve against the first enemy or solid obstruction on the path. Their rendered trails do not determine the outcome.

An optional `art/raw/<fighter>/attack.png` uses the same six-cell format. The cells are basic aim, basic release, heavy aim, heavy release, basic effect, heavy effect. The importer packs each supplemental sheet into one WebP. The browser loads it when the fighter first enters an arena. Check both facings, release appearance, weapon attachment, cover hits, and recovery back to idle.

When a clear equipment pose already appears in the normal skill sheet, it can be reused for a basic attack. Basic attacks have a separate simulation event from skills. Delayed lane warnings and floor warnings use fight time and show the position and width used by the simulation.

## Knockout poses

Put a full-body, transparent defeated pose in `art/raw/<fighter>/ko.png`. Use the approved fighter reference, with the hero lying head-left and feet-right, so the battle renderer can mirror the fall. Keep the outline, face, outfit, and gear consistent and leave floor shadows to the renderer. The importer trims and exports `public/art/<fighter>/ko.webp`. The pose loads with the fighter and appears after the initial fall.
