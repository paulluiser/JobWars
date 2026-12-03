# Job Wars skill design

How hero skills are designed, written, built and checked. Every hero has a **passive**, an **active** (cooldown) and a
**special** (spends full rage). The game is skill-driven: a hero's skills are its identity. A player should recognise a
hero from its skills alone, with the sprite hidden.

The per-hero designs are in [SKILL_REVAMP.md](SKILL_REVAMP.md). The art each skill needs follows
[art/SPRITE_STANDARD.md](../art/SPRITE_STANDARD.md) and [art/STYLE_GUIDE.md](../art/STYLE_GUIDE.md) (rarity ladder 1.9).

---

## 1. Signature first

1. **The job verb.** Every skill is something this job really does, turned up to fight scale: a chef flambés, a
   locksmith picks a lock, a cartographer folds the map. Start from the job's tools and daily actions, never from a
   generic effect ("deals damage and slows").
2. **The signature test.** Swap the skill onto another hero. If it still makes sense, it isn't a signature: redesign
   it. Generic effects (a heal, a slow, a stun) are allowed only as the *result* of a job action, never as the idea.
3. **The visible prop.** Each skill shows the job's tool, object or material on screen (the wok, the train, the
   blueprint). If a skill has nothing to draw, it isn't specific enough.
4. **One hero, one idea.** The three skills of a hero share one theme and feed each other: the passive sets up the
   active or special, or the special pays off what the passive built.
5. **No two heroes share a mechanic.** Before designing, check SKILL_REVAMP.md for the same core mechanic (rewind,
   decoy, summon of the same kind, the same status combo). Similar results are fine; the same idea is not.

---

## 2. Rarity: complexity and spectacle grow, power does not

Tiers (B → A → S → SR → SSR → UR) change **how complex and how spectacular** a kit is, **never how strong** it is
(`src/ui/tiers.ts`: tiers are a label; every hero is balanced to the same targets, section 6). Each tier must meet
its floor and stay clearly above the tier below.

| | B | A | S | SR | SSR | UR |
|---|---|---|---|---|---|---|
| **Passive** | One trigger, one effect | Builds a visible counter or condition that pays off | Feeds the active or special (a charge, a stored object) | A kit system: a resource, form, companion or terrain the whole kit uses | A system with states the player reads (shown in the HUD or on the sprite) | Rewrites one combat rule for this hero |
| **Active** | One action with one rider effect | Two-step, or an object that persists | Places its own object (zone, trap, wall, summon) or interacts with the passive | Several outcomes depending on the kit state, with its own object or companion | Phased: start, travel, impact, recovery, plus a cancel state if the target is lost | Phased, and changes the arena |
| **Special** | One big moment (one beat) | Two beats (warning, payoff) | Two or three beats, using an object the kit made | A staged sequence of 3+ beats with a telegraph and a counterplay window | A set piece of 4+ beats with its own animation strips and layers | A cinematic that takes over the arena, with a transformation or second form |
| **Interactions** | None needed | One (with a status or the passive) | Skills feed each other | Skills feed each other and react to the rival's state | Skills chain into combos with timing | A full system |
| **Visual budget** | 1 prop, 1 effect colour, single-layer effects | 1–2 props, 2 colours, core + glow | Own object art, 2–3 colours, particles | Kit sheet (objects, summons), back/body/front layers, ground decals | Per-skill animation strips, emissive layers, a unique impact per skill | Arena-wide lighting and overlays |
| **Special cutscene** | Shared bust card | Shared card, hero backdrop tint | Custom backdrop | Custom pose art, 2 beats | Animated 3–5 beats | Full cinematic |

**Complexity cap.** A lower tier may keep a richer kit it already has, but an S kit must always read as more
involved than any A kit, an SR kit more than any S kit, and so on. If a lower-tier kit becomes as elaborate as the
tier above, simplify it or move the hero up a tier.

---

## 3. Anatomy of a skill

Write every skill in SKILL_REVAMP.md with these parts:

| Part | Content |
|---|---|
| **Name** | The job's own phrase ("Flambé", "Wet Floor", "Fold the Map"); 1–3 words |
| **Fantasy** | One line: what the hero is doing, in job terms |
| **Mechanic** | Trigger or targeting, the effect, numbers (in % ATK, % max HP, seconds) |
| **Beats** | For multi-beat skills: each beat with its timing (warning, hold, contact, recovery) |
| **Counterplay** | How the rival sees it coming and what they can do (dodge the lane, leave the zone, break the object) |
| **Interactions** | What it feeds or reads: the passive, statuses, other skills, the arena |
| **Art** | The props, poses, effects and kit objects it needs (SPRITE_STANDARD names) |
| **Status** | Keep, Refine or New (for the revamp) |

---

## 4. Rules every skill follows

**Readability**
- Every area skill shows a **telegraph** before it lands: ground warning (`warnArea`), a lane, a mark. Specials
  always telegraph; actives telegraph when their area is larger than the hero's reach.
- Every lasting state is **visible**: a status icon, a mark on the target, an object in the arena, a HUD counter.
  Hidden counters are not allowed.
- One effect colour family per hero (its colour story), so players can tell whose skill is whose in a 5-player
  Battle Royale.
- A special's beats are separated by at least 0.25 s so each one reads.

**Fairness**
- **Counterplay.** Every active has a way to avoid or punish it. Specials can't be dodged (`skillHit`), so they need
  a telegraph or a positional condition.
- **Crowd control** goes through `applyStun`, `applyStatus` and `stagger`, so diminishing returns and super armour
  apply. No skill chains hard control for more than 2.5 s on one target.
- **No lock-outs.** No skill stops a rival from acting for longer than its own cast time plus 2.5 s.
- **Targets.** Offensive specials confirm the primary target as the hero's current target and hold it during
  windup (HANDOFF 5.5). Area skills hit every rival inside; allies are never hit.

**Modes**
- Works in **1v1, Tag (2v2) and Battle Royale**: an area skill picks targets with `enemiesOf`, and a support skill
  that helps "allies" also helps the caster when alone.
- Works in **manual play**: the active's `canCast` must not depend on information the player can't see; manual
  casts with no valid target fail without spending the cooldown.
- Works with **Gacha cards** (cooldown multipliers, Minute Hand's double cast, crowd-control power): use the shared
  helpers, never private timers that bypass card effects.

**Determinism and code**
- Randomness only from `sim.rng`, never `Math.random`. All timing in combat time (`sim.t`), never wall time.
- Kit state lives in `f.kit`; hazards and summons use `spawnHazard` and the summon helpers.
- Passives with internal cooldowns use `triggerPassive`.
- Any kit change alters online rules: run `npm run pvp:version` and redeploy the Worker with the frontend.

---

## 5. Writing the skill text

Each skill has a **Simple** and a **Detailed** text in the fighter data (`src/data/roster*.ts`, `premium.ts`, `ssr.ts`).

- **Simple:** one sentence, plain words, what the player sees happen. No numbers. "Mops the floor so enemies slip."
- **Detailed:** the exact numbers and conditions, matching the code: trigger, damage (% ATK), duration, cooldown,
  range, what it interacts with.
- Keep the numbers in the text and in the kit in sync; `tests/sim.test.ts` checks the texts.
- Name the job's prop in the Simple text.

---

## 6. Balance targets

Complexity never buys power. After any kit change, run the tuners (`docs/HANDOFF.md`, tuning section):

| Measure | Target, every hero, every tier |
|---|---|
| 1v1 win rate across the roster (`tools/simstats.ts`) | 45–55% |
| Tag win rate (`tools/tagstats.ts`) | 45–55% |
| Average fight length | Within ±15% of the roster average |
| Share of damage from skills | 25–50%: skills matter, basic attacks still matter |
| Special casts per fight | 1–3 in an average 1v1 |

A hero outside a target is retuned through its numbers first (damage %, cooldowns, durations), not by removing its
signature.

---

## 7. Process for a new or revamped kit

1. **Design** the three skills in SKILL_REVAMP.md (section 3), and check the signature test and the tier floor.
2. **Art list.** Add the art each skill needs to the hero's worksheet (SPRITE_STANDARD section 8).
3. **Build** the kit in `src/sim/kits*.ts`, the texts in the fighter data, and the AI conditions in `canCast`.
4. **Test.** Add a test that the active and special fire and do what the text says (`tests/`), and keep
   `tests/sim.test.ts` passing.
5. **Balance** with the tuners until the section 6 targets hold.
6. **Rules version:** `npm run pvp:version`, then redeploy the Worker with the frontend.
7. **Art prompts:** `npm run art:redo-prompts` so the hero's prompts draw the new skills.
