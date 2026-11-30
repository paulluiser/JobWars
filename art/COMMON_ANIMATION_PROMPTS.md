# Common fighter animation atlases

Attach each fighter’s existing master sprite from `art/raw/<id>/master.png`. Keep the original picker portrait and cutscene bust. Save the approved sheet as `art/raw/<id>/motion.png`, then run `npm run art` and check the eight action poses in `/rig.html`.

## Shared prompt

Create a square transparent RGBA 4×4 game sprite atlas for exactly the SAME Job Wars fighter pictured in the supplied reference. Do not redesign the fighter. Preserve the exact cap or hair, recognizable face, skin tone, silhouette, tool and warm hand-painted chibi style. Keep the same camera, facing RIGHT at three quarters and from slightly above. Give every tile an empty margin. EXACTLY four equal columns and four equal rows, each element individually centered in its mathematical 25%-wide cell with true transparent gutters. No labels, backdrop, floor shadow, panel borders or decorative objects outside each sprite. The character must occupy just 83–88% of each cell height, with every hat, hand, tool and boot inside their cell. For long tools, tilt it diagonally with a firm grip. Keep all eight character silhouettes clean without effects drawn into the pose layer. Match head and torso size across the sheet and have the lowest boot on a common baseline in every character tile.
Row 1, left to right: ready idle balanced on both feet; running contact A with the nearer boot forward, far boot trailing; running contact B with far boot planted forward, near boot pulled back; attack windup with a hip turn, torso coiled, weight shifted back and knees bent.
Row 2: basic strike with full hip and shoulder follow-through, body lunging right; heavy charge crouched or braced with body weight low; active skill pose performing the stated active skill; special release pose performing the stated special, dramatic open silhouette. These are four complete bodies with distinct footwork and gestures.
Row 3: square painted passive skill icon; square painted active skill icon; square painted special skill icon; a short horizontal basic attack trail pointed right. The three icons have a warm thin metal frame and dark enamel field, one unmistakable subject each, no letters. No duplicate held weapon in the trail.
Row 4: a stronger charged attack trail pointed right; a compact confirmed-hit spark; isolated active skill effect; isolated special effect. All arena effects fully transparent outside their shapes, compact and sharply defined without a rectangular haze. Give the trails and spark a palette and shape immediately recognizable as this fighter's job. The last two graphics should make the distinct mechanics readable and should not contain any person. The action poses hold the same existing tool even if the skill produces a separate visual object.

## Fighter briefs

### Luca · Chef (`chef`)

Luca the Chef. Held equipment: a huge steel meat cleaver. The supplied image controls the appearance.
Passive: Mise en Place — Every few hits, cooks a snack that heals and powers up.
Active: Flambé — Tosses fire from the wok and sets the enemy on fire.
Special: Chef's Special — Serves a full-course meal: big heal, clears bad effects, all three buffs.

### Rafa · Firefighter (`firefighter`)

Rafa the Firefighter. Held equipment: a big fire axe with a red head. The supplied image controls the appearance.
Passive: Fireproof — Fire can't hurt them, and getting wet doesn't slow them.
Active: High-Pressure Hose — A water blast that pushes the enemy back and soaks them.
Special: Backdraft — Smashes a door open and a fireball blasts the enemy.

### Finn · Fisher (`fisher`)

Finn the Fisher. Held equipment: a VERY long fishing rod (longer than the character is tall) with a reel near the grip and a line and hook dangling from the tip. The supplied image controls the appearance.
Passive: Patient Angler — Gets more critical hits the longer nobody hits them.
Active: Hook & Reel — Hooks a far-away enemy and reels them in.
Special: The Big One — A giant fish leaps out under the enemy and soaks them.

### Jiro · Electrician (`electrician`)

Jiro the Electrician. Held equipment: a long insulated voltage rod with a yellow rubber grip and a crackling spark at the tip. The supplied image controls the appearance.
Passive: Live Wire — Every 4th hit zaps harder. Wet enemies get stunned.
Active: Short Circuit — Drops a shock trap right where they are.
Special: Blackout — The lights go out and lightning strikes the enemy five times.

### Mina · Nurse (`nurse`)

Mina the Nurse. Held equipment: a defibrillator paddle (white, with a pink stripe) on a coiled cable. The supplied image controls the appearance.
Passive: Triage — Slowly heals over time.
Active: Clear! — Shocks the enemy with paddles and gets a little health back.
Special: Code Blue — Can't be knocked out for 5 seconds, then heals big.

### Kai · Courier (`courier`)

Kai the Courier. Held equipment: a big cardboard parcel swung on a sturdy strap like a flail. The supplied image controls the appearance.
Passive: Express Delivery — Turns speed into power: the next hit lands harder.
Active: Ram — Steers the scooter straight into the enemy.
Special: Rush Hour — A delivery truck runs the enemy over three times, then a parcel explodes.

### Rowan · Farmer (`farmer`)

Rowan the Farmer. Held equipment: a long curved scythe with a wooden handle. The supplied image controls the appearance.
Passive: Harvest Season — Plants seeds while fighting. Rolling over grown crops heals.
Active: Scythe Sweep — A wide swing that slows the enemy and harvests nearby crops.
Special: Bountiful Harvest — Giant pumpkins rain down on the enemy.

### Mack · Builder (`builder`)

Mack the Builder. Held equipment: a huge sledgehammer. The supplied image controls the appearance.
Passive: Hard Hat — Takes less damage from skills.
Active: Brick Wall — Builds a wall. Enemies bouncing into it hard get stunned.
Special: Demolition Day — A wrecking ball smashes the enemy and clears the arena.

### Bram · Miner (`miner`)

Bram the Miner. Held equipment: a heavy pickaxe. The supplied image controls the appearance.
Passive: Lucky Strike — Hits sometimes dig up gems that make the Miner stronger.
Active: Tunnel — Burrows underground and bursts out under the enemy.
Special: Cave-In — The ceiling collapses on the enemy.

### Hugo · Welder (`welder`)

Hugo the Welder. Held equipment: a welding torch spitting a bright orange-and-blue flame (#ff9a3c). The supplied image controls the appearance.
Passive: Heat Up — Gets hotter with every hit. When maxed, every hit burns.
Active: Spark Shower — A cone of hot sparks that burns.
Special: Forge Weld — Welds the enemy in place, then wears the scraps as armour.

### Nico · Plumber (`plumber`)

Nico the Plumber. Held equipment: a giant red-handled pipe wrench. The supplied image controls the appearance.
Passive: Pipe Network — Leaves pipes behind and pops out of another one.
Active: Plunger Yank — Sticks a plunger on the enemy so it can’t use skills, and pulls it in.
Special: Flood — The pipes burst and a wave washes the enemy away.

### Joe · Mechanic (`mechanic`)

Joe the Mechanic. Held equipment: an oversized ratchet socket wrench. The supplied image controls the appearance.
Passive: Spare Parts — Blocks, dodges and hits taken leave scrap for repairs.
Active: Deploy Turret — Builds a small turret that shoots and slows.
Special: Mech Suit — Hops into a robot suit: tough, unstoppable, hits twice as hard.

### Ravi · Engineer (`engineer`)

Ravi the Engineer. Held equipment: a long surveyor’s measuring staff with red-and-white ruler markings. The supplied image controls the appearance.
Passive: Measured Twice — After a few hits the enemy is marked and takes extra damage.
Active: Load Test — Drops a steel beam where the enemy is standing. Will it still be there?
Special: Grand Design — Traps the enemy, then everything explodes.

### Skye · Pilot (`pilot`)

Skye the Pilot. Held equipment: a big orange flare pistol. The supplied image controls the appearance.
Passive: Altitude — If nobody hits it for a while, it flies out of reach of the next swing.
Active: Flare Barrage — Shoots bright flares that blind the enemy.
Special: Airstrike — A plane flies over and bombs the enemy.

### Omar · Merchant (`merchant`)

Omar the Merchant. Held equipment: a giant wooden abacus. The supplied image controls the appearance.
Passive: Profit Margin — Earns coins from every hit and buys random items.
Active: Coin Toss — Flips a coin: heads is a big hit, tails steals a buff.
Special: Clearance Sale — Throws all its money at once, then buys a big heal.

### Mateo · Waiter (`waiter`)

Mateo the Waiter. Held equipment: a shiny silver serving tray. The supplied image controls the appearance.
Passive: Service with a Smile — Hard to hit. After dodging or parrying, the next hit is a critical hit.
Active: Tray Ricochet — Throws a tray that bounces around the arena.
Special: Order Up! — Throws a whole tower of plates.

### Tess · Cleaner (`cleaner`)

Tess the Cleaner. Held equipment: a big wet mop. The supplied image controls the appearance.
Passive: Spotless — Regularly cleans off a bad effect.
Active: Wet Floor — Mops the floor so enemies slip and slide.
Special: Deep Clean — A blast of bleach wipes the enemy’s buffs and poisons it.

### Milo · Tailor (`tailor`)

Milo the Tailor. Held equipment: a pair of giant tailor’s shears. The supplied image controls the appearance.
Passive: Measure Up — Hits wrap the enemy in thread until it’s tied up.
Active: Needle Volley — Throws needles that make the enemy bleed.
Special: Sew Shut — Stitches the enemy to the floor, then: snip!

### Dax · Barber (`barber`)

Dax the Barber. Held equipment: an oversized pair of electric hair clippers. The supplied image controls the appearance.
Passive: Fresh Cut — Fast hits in a row turn into critical cuts that bleed.
Active: Blow Dry — Blasts the enemy back and blows away its shield.
Special: Signature Style — Gives the enemy an embarrassing haircut.

### Ken · Doctor (`doctor`)

Ken the Doctor. Held equipment: a giant syringe. The supplied image controls the appearance.
Passive: Diagnosis — Finds the enemy’s weak spot and gets more from healing.
Active: Anesthesia — An injection that puts the enemy to sleep.
Special: Emergency Surgery — A quick operation: can’t be hurt for a moment, heals big, clears bad effects.

### Felix · Scientist (`scientist`)

Felix the Scientist. Held equipment: a large glass flask on a handle, bubbling with glowing green liquid. The supplied image controls the appearance.
Passive: Hypothesis — Hits apply a random potion effect. The same result twice lasts longer.
Active: Volatile Mixture — Throws an acid puddle that poisons and melts armour.
Special: Eureka! — Drinks a strange serum and turns into a monster.

### Elias · Teacher (`teacher`)

Elias the Teacher. Held equipment: a long wooden pointer stick with a chalk tip. The supplied image controls the appearance.
Passive: Lesson Plan — Gets used to the enemy’s skills and takes less damage from them.
Active: Pop Quiz — A surprise question that confuses the enemy.
Special: Detention — Locks the enemy in place and resets its skill.

### Theo · Programmer (`programmer`)

Theo the Programmer. Held equipment: an open laptop wielded like a club, its screen glowing. The supplied image controls the appearance.
Passive: Ctrl+Z — Sometimes undoes a big hit.
Active: Inject Bug — Sends a bug that makes the enemy glitch.
Special: Blue Screen — Crashes the enemy, then gets a speed boost.

### Elise · Accountant (`accountant`)

Elise the Accountant. Held equipment: a giant desk calculator. The supplied image controls the appearance.
Passive: Compound Interest — Pays back part of the damage it takes, with interest.
Active: Audit — Taxes away the enemy’s buffs, and each one hurts.
Special: Foreclosure — Collects everything owed in one huge hit.

### Vera · Lawyer (`lawyer`)

Vera the Lawyer. Held equipment: a big wooden judge’s gavel. The supplied image controls the appearance.
Passive: Objection! — Every so often, cancels an enemy skill completely.
Active: Cross-Examine — Puts the enemy on trial: using a skill soon after gets it punished.
Special: Verdict: Guilty — A giant gavel: the more bad effects the enemy has, the harder it hits.

### Lena · Police (`police`)

Lena the Police. Held equipment: a black police baton. The supplied image controls the appearance.
Passive: Riot Shield — Much better at blocking and parrying.
Active: Handcuffs — Cuffs the enemy so it can’t move or attack.
Special: Backup Arrives — Calls backup: officers tackle the enemy.

### Soren · Soldier (`soldier`)

Soren the Soldier. Held equipment: a chunky cartoon rifle held like a club. The supplied image controls the appearance.
Passive: Battle Hardened — Has longer reach than other Fighters but must reload. Gets tougher when hurt.
Active: Frag Grenade — A grenade that blasts the enemy back and makes it bleed.
Special: Last Stand — Plants its feet and unloads.

### Yara · Artist (`artist`)

Yara the Artist. Held equipment: a giant paintbrush dripping bright paint. The supplied image controls the appearance.
Passive: Palette — Hits cycle through colours. All three on the enemy makes a big splash.
Active: Brushstroke — Paints a pool of the current colour on the floor.
Special: Living Canvas — Paints a copy of itself that repeats every hit.

### Zuri · Musician (`musician`)

Zuri the Musician. Held equipment: an electric guitar held by the neck. The supplied image controls the appearance.
Passive: On Beat — Hits on the beat do extra damage, and the chorus heals.
Active: Power Chord — A sound wave that pushes the enemy away and silences it.
Special: Encore — A concert! The enemy can’t help but dance closer.

### Jade · Athlete (`athlete`)

Jade the Athlete. Held equipment: a wooden baseball bat. The supplied image controls the appearance.
Passive: Warm Up — Swings faster with every hit in a row.
Active: Power Shot — Smacks a ball that ricochets around the arena.
Special: Hat Trick — Three unstoppable shots in a row.
