# Combat readability research

These first-party references cover timing, pose playback, compositing, and accessibility. The BattleSim applications are design proposals.

## Timing and animation

| Game | Documented approach | Application to BattleSim |
| --- | --- | --- |
| Guilty Gear Xrd | Arc System Works deliberately uses stepped, individually posed animation to preserve a hand-drawn look. [Technical artist Junya Motomura’s GDC presentation, animation section](https://media.gdcvault.com/gdc2015/presentations/Motomura_Junya_GuiltyGearXrd.pdf#page=27) | Interpolate world position and camera motion. Author distinct sprite holds for anticipation, contact, and recovery. |
| Skullgirls | Lead animator Mariel Cartwright recommends unequal frame holds that emphasize key poses. She describes using brief pauses at contact and explains how follow-through and smear frames help quick actions read. [Cartwright’s GDC presentation, timing section](https://media.gdcvault.com/gdcchina14/presentations/833784_MarielCartwright_PowerfulAndEffective_EN.pdf#page=28) | Prioritize important poses when there are few drawings. Give finishers more emphasis than intermediate pulses, and keep hitstop sparse in busy encounters. |
| Street Fighter V and 6 | Capcom increased hitstop on the final hit of Ed’s Psycho Flicker in SFV. SF6 also uses enhanced sound cues for details such as attack height, distance, and remaining Drive Gauge. [Capcom SFV balance changes](https://game.capcom.com/cfn/sfv/as/pdf/en/adjustmentscever.pdf#page=29), [Capcom’s SF6 feature overview](https://blog.playstation.com/2023/04/20/street-fighter-6-showcase-new-gameplay-details-future-fighters-revealed-and-demo-launched/) | Give activation and contact different sounds. Use impact emphasis selectively to avoid freezing every hit of a multi-hit special. |

## Prioritization during busy fights

| Game | Documented approach | Application to BattleSim |
| --- | --- | --- |
| League of Legends | Riot grades effect prominence by damage, crowd control, dodgeability, and strategic impact. Its VFX update process prioritizes accurate indicators, legibility, and appropriate brightness. [Riot’s clarity principles](https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/), [Riot’s VFX update process](https://www.leagueoflegends.com/en-us/news/dev/dev-behind-the-scenes-of-vfx-updates/) | Preserve accurate danger areas and fighter silhouettes. Dim ordinary hit sparks, repeat particles and text when a more important action shares the frame. |
| Diablo IV | Blizzard reserves the strongest effects for powerful skills and animates some damage areas in sync with effects. Its artists change effect attributes such as particle spawn rate, velocity, and brightness independently. [Blizzard’s VFX deep dive](https://news.blizzard.com/en-gb/article/23746639/diablo-iv-quarterly-updatedecember-2021#Visual) | Use a separate budget for each auxiliary cue. Tie active effect beats to resolved gameplay events. Allow harmless afterglow to linger and let danger indicators expire when their hit window ends. |
| Tekken 8 | Its in-battle HUD selectively surfaces events like counter hits, punishments, and combo summaries. Players can turn this display off. [Bandai Namco’s v2.00.01 notes](https://www.bandainamcoent.com/news/tekken-8-patch-notes-v2-00) | Use a small set of meaningful result cues. Aggregate repeated damage numbers where possible and keep detailed feedback available in a replay. |

## Practice and accessibility

- Riot’s 2XKO replay options expose hitboxes, hurtboxes, collision, a frame-data bar, and input history. BattleSim could use the same principle for a developer overlay or replay inspector that distinguishes skipped rendering from missing animation beats. [2XKO v1.1.5 replay notes](https://2xko.riotgames.com/en-gb/news/game-updates/2xko-patch-notes-1-1-5/)
- Insomniac offers optional 70%, 50%, and 30% game speed in Marvel’s Spider-Man 2 and introduced the approach in Ratchet & Clank: Rift Apart. BattleSim could trial an optional slower offline mode while keeping online simulation shared. [Insomniac’s accessibility overview](https://blog.playstation.com/?p=384830)

## Pilot and verification

Compare a seeded standard duel, a multi-hit special, and a summon-heavy multi-fighter battle before and after tuning. Record actual render-frame intervals, simulation ticks, selected pose IDs, and skill cue timestamps. Review on desktop and a representative physical phone at normal speed. Check that observers can identify the caster, affected area, impact, and outcome without replaying the exchange. If improving the presentation alone proves insufficient, trial a separate offline speed adjustment and compare before revising shared balance.

## BattleSim baseline

Two seeded matches were sampled briefly in local Chrome at 1× with portrait cutscenes disabled to isolate arena playback. The phone measurement used a desktop browser at 390 × 844 and 2× device pixel ratio. The matches used different rosters and fighter counts, so the timings describe each workload on this computer.

| Match | Render frames sampled | Frame interval median / 95th percentile | Single-render-frame run poses | Peak simultaneous timed effects |
| --- | ---: | ---: | ---: | ---: |
| Desktop, 1440 × 900, Chef vs. Firefighter | 1,537 | 16.7 / 17.7 ms | 10 of 240 observed run-pose holds | 16 |
| Phone viewport, Zookeeper and Botanist vs. Beekeeper and Robotics Engineer | 1,380 | 17.6 / 24.8 ms | 38 of 213 observed run-pose holds | 21 |

- Neither sample skipped a numbered run pose in the observed transitions between distinct run frames while the fighter stayed in the move state. One-frame run holds and interruptions were visible in the traces. The shipped art manifest shows missing run cells for four heroes, missing active-strip cells for 14 heroes, and missing foreground special-strip cells for 15 heroes.
- At every sampled frame held by hitstop, the simulation took zero steps while effects were still present. The renderer advances most short strips on presentation time during those holds. Six desktop and eight phone-viewport exits from hitstop moved a fighter root more than one world unit before the simulation took a new step. Inspect the interpolation reset when addressing these discontinuities.
- In the Tag match, Carnivorous Bloom, Suit Up, and Queen’s Procession fired within about 80 ms. The default cast strips are started by a fighter entering a state, while kit effects can be fired separately by simulation events. Sparse holds and a cue hierarchy should be evaluated together.
- The current compact live special uses a single replacement overlay. A back-to-back cast can replace the previous cue. The existing Royale feedback test expects only per-fighter cues in this case and fails against the current implementation. The online catch-up path also intentionally omits most ordinary effect events when more than 12 ticks behind. Online behavior was inspected in code. It was outside the local traces.
