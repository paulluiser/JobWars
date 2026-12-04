# Hero skill revamp

The redesign of all 65 heroes' skills, following [SKILL_DESIGN.md](SKILL_DESIGN.md). **Every hero is reworked**: each
skill is new, or upgraded to a sharper signature that meets its tier's floor (SKILL_DESIGN section 2). Numbers are
starting values: the balance pass (SKILL_DESIGN section 6) tunes them, and the final numbers live in the code and
the Detailed texts.

**Status:**
- **Upgrade:** the idea stays and gains a new mechanic, beat or visible state.
- **New:** the skill is replaced.

## Audit summary (2026-12-02)

| Tier | Before the revamp | The revamp |
|---|---|---|
| B (15) | Mostly signature, but passives often invisible, specials often a plain self-buff, and Doctor and Nurse shared a "can't die, then heal" special | Every passive becomes visible; every special gets a job-prop moment; generic skills replaced |
| A (15) | Signature kits with interactions; most specials a single beat | Every special becomes two beats (warning, payoff); every passive shows its counter; actives gain an object or second step |
| S (15) | **Below A in complexity and spectacle**: abstract skills, few own objects, one-beat specials | Rebuilt to the S floor: own objects, skills that feed each other, 2–3 beat specials |
| SR (15) | Kit systems, multi-beat specials | Each gains a new interaction inside its system and a cancel state on its special |
| SSR (5) | Phased set pieces | Each gains a combo payoff that chains its skills |

Overlaps removed:
- **Doctor and Nurse** shared a "can't die, then heal" special. The Doctor's special becomes precision surgery.
- **Architect and Builder** would both raise walls. The Architect draws a blueprint room instead.
- **Clockmaker and Programmer** would both rewind damage. The Clockmaker winds a clockwork key instead.

---

## B tier: one trigger, one rider, one big moment

B kits stay simple: each skill does one clear job thing. The revamp makes every passive **visible** (a counter or
glow on the hero), and gives every special a **job-prop moment** (an object the hero uses on the rival).

| Hero | | Skill | Status | Design |
|---|---|---|---|---|
| **Luca · Chef** | P | Mise en Place | Upgrade | Hits chop ingredients (0–4 pips over Luca). At 4 he tastes the dish: heal 6% max HP and gain Spicy, Hearty or Light 6 s |
| | A | Flambé | Upgrade | Flame cone from the wok: 125% ATK, Burn 2.5 s. A rival already burning gets a flare-up instead: extra knockback |
| | S | Full Course | New | Slams a covered platter onto the rival: the lid lifts, 200% ATK and knockback. Then he eats: heal 12% and all three buffs 5 s |
| **Rafa · Firefighter** | P | Fireproof | Upgrade | Immune to Burn and to Wet's slow; while Wet he gains 15% DEF (soaked gear) |
| | A | High-Pressure Hose | Upgrade | 1.5 s spray, 6 × 36% ATK, pushes back and soaks; leaves a puddle (3 s) that soaks rivals who step in |
| | S | Backdraft | Upgrade | Kicks a door down at the rival: the door flies first (80% ATK), the fireball follows (260%, 335% on a Wet rival, Burn) |
| **Jiro · Electrician** | P | Live Wire | Upgrade | Charge pips 1–4 on the rod; the 4th hit zaps for +60% and stuns a Wet rival 1 s |
| | A | Short Circuit | Upgrade | Shock traps (up to 2); two traps link with a live wire that zaps rivals crossing it (50% ATK) |
| | S | Blackout | Upgrade | The arena dims; five lightning strikes chase the rival; a strike on a Wet rival chains to the nearest other rival |
| **Mina · Nurse** | P | Bandage Wrap | New | After a hit of 8%+ max HP, wraps a visible bandage that heals 35% of that hit over 3 s (8 s cooldown) |
| | A | Clear! | Upgrade | Paddles charge 0.3 s (spark), then shock: 110% ATK, stagger, and Mina heals 5% max HP |
| | S | Code Blue | Upgrade | A crash cart rolls in: can't be knocked out for 5 s (monitor overhead), then the defibrillator heals 25% |
| **Kai · Courier** | P | Express Delivery | Upgrade | Moving fills a parcel meter; when full, the next hit delivers the parcel: +60% and knockback |
| | A | Ram | Upgrade | Scooter ram; leaves a skid mark that slows rivals 30% for 2 s |
| | S | Rush Hour | Upgrade | A horn honks and the lane is marked (warning), then the delivery truck passes three times; the last pass drops an exploding parcel |
| **Finn · Fisher** | P | Patient Angler | Upgrade | A bobber floats over Finn and dips lower the longer he's untouched; crit chance grows with it |
| | A | Hook & Reel | Upgrade | Hooks a far rival and reels them in; a reeled rival is stunned 0.35 s and Wet |
| | S | The Big One | Upgrade | The bobber marks the spot (warning); a giant fish leaps, swallows the rival (hidden 0.6 s), then spits them out (320% ATK, stun, Wet) |
| **Hugo · Welder** | P | Heat Up | Upgrade | The torch glows hotter with each hit (5 steps); at max every hit burns |
| | A | Spark Shower | Upgrade | Spark cone that burns; at max heat it also melts armour (Armour Break 3 s) |
| | S | Forge Weld | Upgrade | Welds a seam around the rival's feet (root 1.2 s, seam glows), then bolts the scrap on as armour (shield 30% of the damage dealt) |
| **Omar · Merchant** | P | Profit Margin | Upgrade | Coins stack visibly over Omar; at 5 coins he buys one of three items (heal, buff or a thrown item) |
| | A | Coin Toss | Upgrade | Flips a coin in the air (visible): heads, a big hit; tails, steals a buff |
| | S | Clearance Sale | Upgrade | Coins rain on the rival (one hit per coin held, 30% ATK each), then he buys a big heal |
| **Mateo · Waiter** | P | Service with a Smile | Upgrade | Hard to hit; after a dodge or parry a towel flick shows the next hit will crit |
| | A | Tray Ricochet | Upgrade | A tray bounces around the arena; each bounce off a wall speeds it up |
| | S | Order Up! | Upgrade | Stacks a tower of plates over the rival (warning), then topples it: plates land in a sequence (6 × 45% ATK) |
| **Tess · Cleaner** | P | Spotless | Upgrade | Every 7 s mops off one debuff, leaving a small wet patch (2 s) that soaks rivals who step in |
| | A | Wet Floor | Upgrade | Mops a slippery zone with a sign; rivals slip and slide |
| | S | Deep Clean | Upgrade | Bleach spray cone: wipes the rival's buffs and poisons them, and leaves a slippery bleach puddle |
| **Dax · Barber** | P | Fresh Cut | Upgrade | Quick hits in a row build a streak (pips); the 3rd becomes a critical cut that bleeds |
| | A | Blow Dry | Upgrade | Blasts the rival back and blows away its shield |
| | S | Signature Style | Upgrade | A five-cut clipper flurry (5 × 45% ATK) ending in a terrible haircut: Blind 2 s and Weaken 25% 5 s |
| **Ken · Doctor** | P | Diagnosis | Upgrade | Every 3rd hit diagnoses the rival: a red X on the weak spot, and the next hit on it is a guaranteed crit. Healing received +15% |
| | A | Anesthesia | Upgrade | An injection that puts the rival to sleep; a diagnosed rival sleeps 0.5 s longer |
| | S | Precision Surgery | New | Marks three incision points (0.5 s warning), then three scalpel cuts: 70% ATK each, Bleed, each healing Ken 4% max HP |
| **Lena · Police** | P | Riot Shield | Upgrade | Better at blocking and parrying; after a block or parry the next swing is a shield bash that staggers 0.3 s |
| | A | Handcuffs | Upgrade | Cuffs the rival (can't move or attack briefly); the cuffs stay on as a mark: Lena's next hit on them +30% |
| | S | Backup Arrives | Upgrade | A siren; two officers rush in from both sides and tackle the rival (2 × 120% ATK, stun) |
| **Soren · Soldier** | P | Battle Hardened | Upgrade | Ammo pips show the magazine; he reloads when empty; tougher when hurt |
| | A | Frag Grenade | Upgrade | Pulls the pin (visible), lobs it: blast, knockback, Bleed |
| | S | Last Stand | Upgrade | Drops sandbags in front (30% less damage from the front while firing), then unloads |
| **Jade · Athlete** | P | Warm Up | Upgrade | A streak counter: each hit in a row swings faster, up to 5 |
| | A | Power Shot | Upgrade | A ball that ricochets around the arena; the streak adds a bounce |
| | S | Hat Trick | Upgrade | Three unstoppable shots; the third curves around and stuns |

---

## A tier: a visible counter, an object or second step, a two-beat special

| Hero | | Skill | Status | Design |
|---|---|---|---|---|
| **Rowan · Farmer** | P | Harvest Season | Upgrade | Plants a seed every few hits; crops grow in three visible stages; rolling over a grown crop heals |
| | A | Scythe Sweep | Upgrade | Three spins, slowing nearby rivals; harvested crops fly at the rival as projectiles |
| | S | Bountiful Harvest | Upgrade | Beat 1: crop shadows mark the ground. Beat 2: giant pumpkins drop and roll toward the rival |
| **Mack · Builder** | P | Hard Hat | New | The first skill hit every 8 s clangs off the hat (−60%) and stores a brick; his next Brick Wall stands 1 s longer and stuns longer |
| | A | Brick Wall | Upgrade | Builds a wall; rivals bouncing into it hard are stunned |
| | S | Demolition Day | Upgrade | Beat 1: a crane swings into view, the wrecking-ball arc is marked. Beat 2: the ball swings through |
| **Bram · Miner** | P | Lucky Strike | Upgrade | Hits dig up gems that orbit Bram (up to 3), each a stacking power-up |
| | A | Tunnel | Upgrade | Burrows (visible dirt trail), bursts out under the rival and launches them |
| | S | Cave-In | Upgrade | Beat 1: cracks spread over the rival. Beat 2: rocks fall in two waves; a gem drops for Bram |
| **Nico · Plumber** | P | Pipe Network | Upgrade | Leaves pipes; pops out of another one; up to 3 pipes shown |
| | A | Plunger Yank | Upgrade | Sticks a plunger on the rival (silence), pulls them in |
| | S | Flood | Upgrade | Beat 1: each pipe bursts in turn, spraying. Beat 2: the wave washes the rival away |
| **Joe · Mechanic** | P | Spare Parts | Upgrade | Blocks, dodges and hits taken drop scrap; scrap repairs Joe or upgrades his turret |
| | A | Deploy Turret | Upgrade | Builds a turret that shoots and slows; scrap levels it up (pips) |
| | S | Mech Suit | Upgrade | Beat 1: parts fly together around Joe. Beat 2: the mech suit form, hitting harder and resisting control |
| **Ravi · Engineer** | P | Measured Twice | Upgrade | Measuring ticks over the rival; at 3 the rival is marked and takes extra damage |
| | A | Load Test | Upgrade | Drops a steel beam on the rival; if it misses, the beam stays as a solid object to bounce rivals into |
| | S | Grand Design | Upgrade | Beat 1: blueprint marks and a slowing field. Beat 2: the demolition charges blow in sequence |
| **Skye · Pilot** | P | Altitude | Upgrade | A plane shadow grows under Skye while untouched; when full she's airborne for the next swing |
| | A | Flare Barrage | Upgrade | Bright flares that blind |
| | S | Airstrike | Upgrade | Beat 1: a flyby lane is marked. Beat 2: the plane passes and bombs fall along the lane |
| **Milo · Tailor** | P | Measure Up | Upgrade | Thread wraps the rival a turn per hit (3 turns shown); at 3 they're tied up briefly |
| | A | Needle Volley | Upgrade | A fan of needles that bleeds |
| | S | Sew Shut | Upgrade | Beat 1: four stitches pin the rival to the floor (root). Beat 2: snip, a burst |
| **Felix · Scientist** | P | Hypothesis | Upgrade | The flask on his belt shows the next random effect; the same result twice lasts longer |
| | A | Volatile Mixture | Upgrade | An acid puddle that poisons and melts armour |
| | S | Eureka! | Upgrade | Beat 1: he drinks the serum and transforms. Beat 2: the monster form |
| **Elias · Teacher** | P | Lesson Plan | Upgrade | Takes notes on each rival skill (pips); less damage from skills he's seen |
| | A | Pop Quiz | Upgrade | A quiz card over the rival: confused unless they hit Elias within 1 s |
| | S | Detention | Upgrade | Beat 1: a desk and chalkboard drop around the rival. Beat 2: locked in place, their active stalled |
| **Theo · Programmer** | P | Ctrl+Z | Upgrade | An undo icon over Theo when ready; undoes the next big hit |
| | A | Inject Bug | Upgrade | A bug crawls to the rival (dodgeable), then makes them glitch |
| | S | Blue Screen | Upgrade | Beat 1: a frozen screen over the rival (stun). Beat 2: Theo reboots with a speed boost |
| **Elise · Accountant** | P | Compound Interest | Upgrade | A ledger counts the debt owed by the rival; pays back damage with interest |
| | A | Audit | Upgrade | Taxes away the rival's buffs; each one hurts |
| | S | Foreclosure | Upgrade | Beat 1: a FORECLOSED stamp lands on the rival (warning). Beat 2: a giant calculator slams down, scaled by the debt |
| **Vera · Lawyer** | P | Objection! | Upgrade | A raised hand shows when ready; softens the next rival skill and silences the caster |
| | A | Cross-Examine | Upgrade | Puts the rival on trial; using a skill soon after gets it punished |
| | S | Verdict: Guilty | Upgrade | Beat 1: a judge's bench rises behind the rival. Beat 2: the gavel slams, harder per bad effect |
| **Yara · Artist** | P | Palette | Upgrade | Hits cycle three colours (shown); all three on the rival make a splash |
| | A | Brushstroke | Upgrade | Paints a pool of the current colour |
| | S | Living Canvas | Upgrade | Beat 1: paints a copy of herself stroke by stroke. Beat 2: the copy fights 6 s, repeating her hits |
| **Zuri · Musician** | P | On Beat | Upgrade | A metronome ticks over Zuri; hits on the beat do extra damage, and the chorus heals |
| | A | Power Chord | Upgrade | A sound wave that pushes back and silences |
| | S | Encore | Upgrade | Beat 1: a spotlight; the rival dances closer. Beat 2: the final chord blasts them back |

---

## S tier: own objects, skills that feed each other, 2–3 beat specials

### Reina · Train Conductor · Controller
| | Skill | Status | Design |
|---|---|---|---|
| P | Timetable | New | A departure board over Reina counts down 8 s. On departure, her next hit blows the whistle: extra knockback and Slow 1.5 s |
| A | Signal Post | New | Plants a signal post (8 s, destroyable, 3 hits) aimed at the rival; a lane runs from it. Rivals in the lane are Slowed 35% while the light is red |
| S | Night Express | Upgrade | Beat 1: whistle and lane warning (0.9 s), along the Signal Post's lane if one stands, else toward the rival. Beat 2: the locomotive (280% ATK, big knockback). Beats 3–4: two carriages (60% ATK each). Rivals held at a red signal are rooted 0.5 s before the engine arrives |

Counterplay: leave the lane during the warning; break the post. Art: signal post (red and green), lane decal, locomotive, two carriages, departure board.

### Aya · Locksmith · Assassin
| | Skill | Status | Design |
|---|---|---|---|
| P | False Tumbler | Upgrade | A dodge or parry primes her next hit, which picks the guard: it can't be blocked or parried and sets a tumbler (up to 3, shown over the rival) |
| A | Pick the Lock | New | Slips to the rival's side and works the lock: her next 3 hits within 4 s can't be blocked and each sets a tumbler |
| S | Master Key | New | Beat 1: a ring of bolts slams down around the rival (0.6 s warning, then root 1 s). Beat 2: Aya turns a giant key, 3 strikes of 60% ATK. Beat 3: if 3 tumblers are set, the lock bursts open (+90% ATK, Armour Break 4 s). Clears the tumblers |

Counterplay: tumblers fade after 6 s without a new one; step out of the ring during the warning. Art: tumbler pips, bolt ring, giant key, lock burst.

### Nika · Architect · Controller
| | Skill | Status | Design |
|---|---|---|---|
| P | Load-Bearing | Upgrade | Hard collisions stack Load (up to 3 pips), each +8% DEF for 4 s; Cantilever spends the Load for +20% damage per stack |
| A | Floor Plan | New | Draws a blueprint room (a square zone, 6 s) around the rival. Crossing its drawn walls slows a rival 50% for 1 s; Nika's hits on rivals inside deal +15% |
| S | Cantilever | Upgrade | Beat 1: the blueprint glows and a beam extends from Nika (0.8 s warning along its shadow). Beat 2: the beam drops (230% ATK). Beat 3: a rival inside a Floor Plan has the room collapse on them (stun 1 s) |

Counterplay: leave the room before the beam drops. Art: blueprint room decal (cyan lines), the beam, collapsing room outline.

### Dante · Lighthouse Keeper · Marksman
| | Skill | Status | Design |
|---|---|---|---|
| P | Watch Change | Upgrade | A rival beyond 350 px is on watch (a lamp icon over them): Dante's next hit on them deals +25% and Lights them for 2 s |
| A | Fog Lamp | New | The lantern beam lights a rival (Lit, 5 s): Dante's attacks on a Lit rival can't be dodged and deal +15% |
| S | Beacon Sweep | Upgrade | The lighthouse lamp turns: a beam sweeps a full circle around Dante twice (each sweep telegraphed by a thin leading line). Each pass hits every rival it crosses for 90% ATK and Blinds 1 s; Lit rivals take double |

Counterplay: stay out of the beam's reach or cross behind the leading line. Art: lantern beam, rotating lighthouse beam (long wedge), Lit outline.

### Lila · Florist · Support
| | Skill | Status | Design |
|---|---|---|---|
| P | Fresh Stems | Upgrade | Every 4 clean hits grows a bloom that heals whoever on her side picks it up; Briar Bouquet consumes blooms on the floor for extra thorns |
| A | Greenhouse Bed | Upgrade | Plants a bed that heals allies standing in it; blooms grown inside it are ready twice as fast |
| S | Briar Bouquet | Upgrade | Beat 1: throws a bouquet at the rival; it lands and vines grab (root 0.8 s). Beat 2: thorns erupt in a ring (180% ATK, Bleed). Beat 3: petals fall, healing allies in the ring 10% max HP |

Art: bloom pickup, greenhouse bed decal, bouquet, vine root, thorn ring, petal fall.

### Imani · Customs Inspector · Tank
| | Skill | Status | Design |
|---|---|---|---|
| P | Duty Ledger | Upgrade | Each block or parry stamps the ledger (up to 3 stamps, shown) |
| A | Inspection Gate | New | Sets a customs gate (6 s) between Imani and the rival. A rival passing through is inspected: one buff is confiscated and moved to Imani, and the rival is Slowed 1 s |
| S | Return to Sender | Upgrade | Beat 1: slaps a parcel label on the rival (0.5 s). Beat 2: kicks the parcel back: 150% ATK plus 40% of the damage Imani took in the last 5 s, +25% per stamp, big knockback. Spends the stamps |

Counterplay: don't hit into her guard; go around the gate. Art: ledger stamps, customs gate (barrier arm), parcel label, parcel kick.

### Celeste · Photographer · Mage
| | Skill | Status | Design |
|---|---|---|---|
| P | Exposure Meter | Upgrade | Each crit exposes a frame (up to 3 pips) and brings Fill Flash forward; Photo Finish with 3 frames develops one more guaranteed crit |
| A | Fill Flash | Upgrade | A close flash cone that blinds; a rival blinded when Photo Finish fires is frozen 0.4 s longer |
| S | Photo Finish | New | Beat 1: a viewfinder frame settles over the rival (1 s warning). Beat 2: the shutter fires: 220% ATK and the rival freezes in the frame (stun 0.8 s). Beat 3: a print of the rival drops: Celeste's next 2 hits on them crit |

Counterplay: leave the frame during the warning. Art: viewfinder frame, shutter flash, photo print.

### Leif · Glassblower · Mage
| | Skill | Status | Design |
|---|---|---|---|
| P | Annealing | Upgrade | The glass glows while he casts: 30% less damage during casts, plus 5% DEF per bead on the floor |
| A | Glass Bead | Upgrade | Sets a molten bead (up to 3) that hardens in 1 s and shatters under a rival: shards and Bleed |
| S | Prismatic Fracture | Upgrade | Beat 1: a molten orb inflates on the pipe. Beat 2: thrown, it splits into three prism bursts (staggered). Beads on the floor caught in a burst shatter too, for extra hits |

### Sia · Choreographer · Assassin
| | Skill | Status | Design |
|---|---|---|---|
| P | Count Eight | Upgrade | A visible 1–8 count advances on each hit; on 8 she finishes the phrase with a free spin strike (80% ATK) and a burst of speed |
| A | Cross Step | Upgrade | Dashes past the rival on the count, cutting if close; a cut advances the count by 2 |
| S | Final Position | Upgrade | An eight-count routine. Beat 1 (counts 1–4): four steps that draw the rival into the dance (pull, Slow). Beat 2 (counts 5–8): four strikes of 50% ATK. Beat 3: the final pose reverses the rival's momentum |

Art: count pips 1–8, ribbon trails, final-pose flourish.

### Aurel · Clockmaker · Controller
| | Skill | Status | Design |
|---|---|---|---|
| P | Tick Tock | Upgrade | Each clean hit adds a gear (up to 4 pips): each shortens Wind the Spring's cooldown and winds the next key tighter |
| A | Wind the Spring | New | Fixes a clockwork key to the rival. After 2.5 s it unwinds: 150% ATK and a spin (stagger 0.6 s). Each hit Aurel lands meanwhile winds it tighter (+20%) |
| S | Last Chime | Upgrade | Beat 1: a clock face appears under the rival (1.2 s warning). Beat 2: the hands sweep; the rival is Slowed 60% while the bell tolls three times (70% ATK each). Beat 3: the final chime stuns 0.8 s |

Counterplay: the key is visible, so the rival can back off to stop extra winds; the clock face can be outrun during its warning. Art: wind-up key, clock face decal, sweeping hands, bell toll rings.

### Nour · Perfumer · Support
| | Skill | Status | Design |
|---|---|---|---|
| P | Top Note | Upgrade | Taking damage releases a top note: a puff that gives allies nearby Haste 1 s and readies Sillage sooner |
| A | Sillage | Upgrade | Her scent trail follows her for 3 s; allies who step in it gain Haste |
| S | Base Notes | Upgrade | Three notes. Beat 1 (top): a spray at the rival. Beat 2 (heart): a cloud blooms, Weakening rivals inside. Beat 3 (base): the cloud lingers, cleansing allies and healing them over time |

### Inez · Cartographer · Controller
| | Skill | Status | Design |
|---|---|---|---|
| P | Survey Line | Upgrade | Hits near an arena edge drop a survey stake; rivals near a stake are pushed further by her hits |
| A | Plot Boundary | Upgrade | Drives a map pin that pushes rivals inward; two pins join with a rope line that rivals can't cross for 3 s |
| S | Fold the Map | Upgrade | Beat 1: marks the fold line along her pins (or toward the rival). Beat 2: the map folds; rivals on the path are pulled to the crease. Beat 3: the crease snaps shut (crush and stun) |


### Nori · Sound Engineer · Mage
| | Skill | Status | Design |
|---|---|---|---|
| P | Clean Signal | Upgrade | Crits tune a signal meter; a full signal grants resilience and lengthens the next Phase Cancel |
| A | Phase Cancel | Upgrade | Sets a speaker that pulses once, briefly silencing rivals in range; the speaker stays and becomes one of Feedback Loop's three |
| S | Feedback Loop | Upgrade | Beat 1: sets three speakers in a triangle around the rival. Beat 2: three pulses ping-pong between them, each stronger. Speakers can be destroyed to cut the loop short |

### Esmé · Jeweler · Assassin
| | Skill | Status | Design |
|---|---|---|---|
| P | Hard Facet | Upgrade | Crit chance rises the closer she is; each crit cuts a facet on the rival (up to 3) for Brilliant Cut |
| A | Gemcut Dash | Upgrade | Dashes into precision range for an armour-piercing strike that cuts a facet |
| S | Brilliant Cut | Upgrade | Beats 1–3: three cuts that trace a gem's facets on the rival. Beat 4: the gem shatters (Armour Break 4 s) |

### Bastien · Pastry Sculptor · Tank
| | Skill | Status | Design |
|---|---|---|---|
| P | Tempered Sugar | Upgrade | Heavy blows harden sugar (3 pips), each restoring guard; at 3 his next Sugar Shell is thicker |
| A | Sugar Shell | Upgrade | A crackling sugar shell that steadies him; when it breaks it shatters into shards around him |
| S | Caramel Fault | Upgrade | Beat 1: a ring of brittle sugar spreads around him (warning). Beat 2: it cracks along the edge, rupturing under rivals; a rival inside the ring is caught in hardening caramel (Slow) |

---

## SR tier: kit systems with one new interaction each

SR kits keep their systems (forms, companions, terrain, scans) and gain **one new interaction inside the system** plus
a **cancel state** on the special (what happens if its target is lost mid-sequence), and a 6-frame skill strip in the art.

| Hero | System | New interaction |
|---|---|---|
| **Zahara · Stage Magician** | Mirror, Ember, Silk forms | **Encore:** rolling the same form twice in a row performs its encore version (Mirror: two decoys; Ember: a fire ring; Silk: a binding ribbon) |
| **Tomas · Blacksmith** | Reforged blades | **Quench Steam:** Masterwork Quench leaves a steam cloud that blinds rivals inside for 1.5 s |
| **Tiago · Drone Operator** | Pursuit drones | **Recall:** a drone near Tiago intercepts one incoming projectile and is spent |
| **Marek · Puppeteer** | Stage puppets | **Mimic:** a puppet repeats the last basic attack the marked rival made, at 50% |
| **Vesper · Observatory Keeper** | Stars and gravity | **Constellation:** three stored stars orbit Vesper as shields; each absorbs one hit |
| **Samira · Paleontologist** | Fossils | **Complete Skeleton:** after a jaw, tail and claw fossil have each struck, the next Unearth raises a full skeleton that charges |
| **Mira · Meteorologist** | Weather | **Front:** two weathers in a row combine (rain then lightning chains; wind then rain drives the puddle toward the rival) |
| **Aveline · Royal Guard** | Mount | **Banner:** dismounting plants the royal banner; allies near it gain Fortify 4 s |
| **Ari · Astronaut** | Orbit | **Low Gravity:** on the Moon, Ari's hits launch rivals higher (extra airborne time) |
| **Malik · Boxer** | Count and combos | **Crowd:** landed combos fill a crowd meter; a full crowd makes the next Final Round's uppercut a knockdown |
| **Renata · Animal Trainer** | Bulldog | **Trick:** after three bites, the bulldog performs a trick: a spinning leap that knocks the rival down |
| **Sana · X-Ray Technician** | Scans | **Fracture:** a full scan reveals a fracture point; hits there crit |
| **Lucian · Priest** | Sanctuary | **Bell Tolls:** each heal rings the bell (3 tolls shown); at 3, his next Benediction also cleanses everyone nearby |
| **Hana · Pharmacist** | Vials | **Prescription:** an antidote used on a debuffed ally also returns that debuff to its source |
| **Idris · Author** | Manuscript | **Genre:** the manuscript's genre (shown) changes Final Chapter: Tragedy (bigger damage), Comedy (rivals stumble), Epic (a third burst) |

## SSR tier: phased set pieces with a combo payoff

SSR kits keep their phased skills and gain a **combo payoff** that chains passive, active and special.

| Hero | Combo payoff |
|---|---|
| **Maris · Deep-Sea Diver** | **Depth Charge:** surfacing from Sounding Dive under a rival who is already lifted by From the Abyss slams them twice |
| **Elspeth · Beekeeper** | **Royal Jelly:** a full Honey store when Queen's Procession starts adds a third swarm and heals her on each sting |
| **Ewan · Butcher** | **Butcher's Block:** catching both returning blades within 1 s makes the next Back to the Block cut three times |
| **Calder · Zookeeper** | **Stampede:** when the announced animal matches the one he calls, it charges twice |
| **Lenore · Mentalist** | **Puppet Strings:** a rival who steps on command twice in a row is linked longer and swings at its own ally in Tag and Battle Royale |

---

## New SSR heroes (concepts, 2026-12-02)

Ten new SSR heroes, designed for the art redo. Each follows the SSR floor: phased skills with their own animation, a
combo between skills, and a 4-beat special.

**Built 2026-12-03** in `src/sim/kitsSsr2.ts` (texts in `src/data/ssr.ts`, tests in `tests/kits-ssr2.test.ts`). Specials
are non-paused 4-beat sequences with a cancel state; code shapes stand in for the sprites until the redo art is wired.
Open points the designs left, as built: Sigrún's machete form lasts 4 s, Prey fades after 6 s, and The Hunt's snare
holds twice as long on a rival her bolt pinned in the last 2.5 s (Quarry). Aram's statue is invulnerable and
CC-immune; Patina counts "still" as staying within 36 units. Nadeesha's finished invention fires at 150%. Bolt is
breakable (3 swings) and rebuilt after 8 s. Maybelle reloads every 4 shots. Femke's poison is capped (her hits build
1 stack every 2.8 s, tiles up to 2) because poison scales with max HP, not ATK. Arjun's clean hits mend the most hurt ally (the
heal that sprouts seedlings); specimens' regeneration doesn't stack. Rupert's misses are accuracy misses; his ×3 crit lands as a second hit. Akosua's link:
the rival's next damage echoes for 40%, her next damage is halved onto the rival.

### Sigrún · Hunter · Marksman
| | Skill | Status | Design |
|---|---|---|---|
| P | Tracker's Mark | New | Each hit leaves a track on the rival (3 shown); at 3 the rival becomes Prey: the next bolt or machete cut on Prey is a guaranteed crit |
| A | Switch Draw | New | Swaps weapons with a move: drawing the machete lunges in with a cleaving slash; drawing the crossbow vaults back and fires a pinning bolt (root 0.6 s) |
| S | The Hunt | New | Beat 1: a hunting horn sounds and she melts into cover (hidden). Beat 2: a snare springs under the Prey (root). Beat 3: three crossbow bolts. Beat 4: a machete finisher dash. If the target is lost, she reappears and fires one bolt |

Counterplay: keep moving to stop tracks stacking; the snare is marked before it springs. Art: track pips, Prey mark, snare trap, crossbow bolt, machete slash arc, hunting horn sound rings, camouflage shimmer.

### Aram · Sculptor · Tank
| | Skill | Status | Design |
|---|---|---|---|
| P | Patina | New | Standing still hardens him into stone (3 stone pips, +DEF each); moving cracks the stone off |
| A | Living Statue | New | He becomes a marble statue for 2 s: immune to everything and unmovable, while the ground around him crumbles in rings, cracking under rivals (damage and slow) |
| S | Masterpiece | New | Arena-wide: every rival, wherever it stands, is sculpted once. Beat 1: marble blocks rise around each rival. Beat 2: he strikes the chisel and the blocks crumble inward. Beat 3: the rival is left as a marble bust (petrified, stun 1 s). Beat 4: the bust shatters for a final hit |

Counterplay: hit him before he hardens; leave the crumbling rings. Art: stone pips, statue form, crumbling floor rings, marble blocks, marble bust of the rival, chisel strike spark, marble shards.

### Nadeesha · Inventor · Controller
| | Skill | Status | Design |
|---|---|---|---|
| P | Prototype | New | Hits collect parts (a gear meter); a full meter finishes the next invention, shown as a blueprint over her head |
| A | Eureka Gadget | New | Deploys the finished invention, rotating through four: a spring boxing glove (knockback), a net launcher (root), rocket boots (dash), a tesla coil (zap zone) |
| S | Grand Invention | New | Beat 1: blueprints unfold around her. Beat 2: she assembles a giant contraption from her parts. Beat 3: it fires every gadget in sequence. Beat 4: it bursts into spare parts that refill her gear meter |

Counterplay: the next gadget is shown; the contraption can be dodged gadget by gadget. Art: gear meter pips, blueprint icon, spring boxing glove, net, rocket boots, tesla coil, giant contraption, spare-parts burst.

### Wei · Robotics Engineer · Fighter
| | Skill | Status | Design |
|---|---|---|---|
| P | Remote Link | New | A small companion bot, Bolt, follows him, repairs the suit and charges suit energy (pips) |
| A | Suit Up | New | Calls the robot suit and leaps in: for 6 s heavy punches and a rocket fist; he ejects with a burst when energy runs out |
| S | Overdrive Protocol | New | Beat 1: the suit overclocks with steam vents. Beat 2: a rocket-fist barrage. Beat 3: the suit launches itself into the rival like a missile while Wei ejects. Beat 4: Wei lands and the suit reassembles |

Counterplay: break Bolt to stop repairs; the missile launch is telegraphed. Art: companion bot Bolt (12 frames), robot suit form, rocket fist, steam vents, eject burst, suit missile trail.

### Maybelle · Gunsmith · Marksman
| | Skill | Status | Design |
|---|---|---|---|
| P | Custom Load | New | Each reload loads a special round, in order: incendiary, armour-piercing, ricochet (shown on the ammo pips) |
| A | Arsenal Swap | New | Pulls the next gun from her rack: a revolver (fast fan of shots), a shotgun (cone and knockback), a long rifle (piercing line) |
| S | Workshop Barrage | New | Beat 1: she kicks open a gun crate. Beat 2: fires each gun in turn (revolver fan, shotgun blast, rifle line). Beat 3: tosses the empty guns. Beat 4: her custom round explodes on the rival |

Counterplay: each gun has a readable firing pattern; the rifle line is marked. Art: ammo pips (three round colours), gun rack, gun crate, revolver fan muzzle, shotgun cone, rifle piercing line, tossed guns, custom-round explosion.

### Femke · Epidemiologist · Controller
| | Skill | Status | Design |
|---|---|---|---|
| P | Patient Zero | New | Her poison spreads: a poisoned rival infects any rival near it; infection stacks show as spores |
| A | Outbreak Map | New | Marks a grid of floor tiles that become infected one after another, spreading toward rivals (poison, weaken) |
| S | Containment | New | Beat 1: she raises a chart and the infection curve climbs over the arena. Beat 2: every infected rival's spores burst (damage per stack). Beat 3: quarantine tape cordons the most infected rival (root). Beat 4: she vaccinates her side (cleanse and brief immunity) |

Counterplay: spread out to stop infection jumping; leave the spreading tiles. Art: spore stacks, infection floor tiles, infection curve chart, spore burst, quarantine tape cordon, vaccine syringe.

### Remy · Tattoo Artist · Fighter
| | Skill | Status | Design |
|---|---|---|---|
| P | Ink Bond | New | His tattoos glow brighter as he fights (ink meter); a full meter powers up the next tattoo summon |
| A | Living Ink | New | Peels a tattoo off his arm, alternating: the ink serpent slithers out, bites and coils (root, poison); the ink dragon flies out and breathes ink fire in a cone |
| S | Full Sleeve | New | Beat 1: every tattoo glows and his skin goes bare. Beat 2: the dragon and the serpent burst out at full size. Beat 3: the serpent coils the rival while the dragon dives. Beat 4: both return to his skin in a splash of ink |

Counterplay: the serpent can be outrun; the dragon's cone is telegraphed. Art: ink meter, ink serpent (12 frames), ink dragon (12 frames), ink fire cone, ink splash, bare-skin glow.

### Arjun · Botanist · Support
| | Skill | Status | Design |
|---|---|---|---|
| P | Field Specimens | New | Seedlings sprout where he heals; grown specimens give his allies nearby regeneration |
| A | Carnivorous Bloom | New | Plants a venus flytrap that snaps at rivals in reach, or a healing aloe when an ally is hurt |
| S | Overgrowth | New | Beat 1: roots crack the floor in a ring. Beat 2: strangler vines rise and grab rivals (root). Beat 3: a giant corpse flower blooms: toxic pollen on rivals, healing spores on allies. Beat 4: the vines wither into seedlings |

Counterplay: trample seedlings; the flytrap's reach is visible. Art: seedlings, venus flytrap (idle and snap), healing aloe, cracking root ring, strangler vines, giant corpse flower, toxic pollen, healing spores.

### Rupert · Professional Gambler · Assassin
| | Skill | Status | Design |
|---|---|---|---|
| P | House Edge | New | His swings often miss, but the ones that land hit very hard (critical ×3). Each miss adds a chip to his pot (shown); the next hit cashes the pot as bonus damage. Quirk: a lucky rabbit's foot: once per fight, a coin flip saves him from a knockout |
| A | Roll the Dice | New | Rolls two giant dice at the rival: seven is a jackpot hit; doubles roll again; snake eyes stings him instead; any other roll hits for the total |
| S | All In | New | Beat 1: he pushes every chip in. Beat 2: a giant roulette wheel spins under the rival. Beat 3: the ball lands: red, huge damage; black, a long stun; green zero, both. Beat 4: chips rain down, refunding part of the pot |

Counterplay: his misses are frequent, so pressure him; the wheel is marked. Quirks also shown in idle: shuffling cards, flipping a coin. Art: chip pot pips, rabbit's foot charm, coin flip, two giant dice, roulette wheel floor decal, roulette ball, chip rain, playing cards.

### Akosua · Quantum Physicist · Mage
| | Skill | Status | Design |
|---|---|---|---|
| P | Superposition | New | A faint quantum copy trails her; a hit has a chance to land on the copy instead, and she collapses into the copy's spot |
| A | Quantum Tunnel | New | Phases through the rival to its other side, leaving an entanglement link: the next damage either of them takes is shared |
| S | Wave Collapse | New | Beat 1: probability clouds fill the space around the rival. Beat 2: she observes, and the rival collapses into one cloud (teleported). Beat 3: a particle beam strikes that spot. Beat 4: a sealed box drops on the rival: stun or double damage, 50/50 |

Counterplay: the clouds show where the rival can land; the beam is marked. Art: quantum copy shimmer, entanglement link line, phase-through trail, probability clouds, particle beam, the sealed box, wave-function rings.

---

## Build order

1. **B tier** (15 heroes): simple, visible, quick to test; sets the shared helpers (visible counters, prop moments).
2. **A tier** (15): two-beat specials and counters.
3. **S tier** (15): the biggest rework.
4. **SR and SSR** (20): the new interactions and cancel states.
5. **Balance pass** across the whole roster (SKILL_DESIGN section 6), after each tier and at the end.
6. **Texts, tests and rules version**, then `npm run art:redo-prompts` so the art prompts draw the new skills.
