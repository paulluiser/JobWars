# PvP interaction moments (phase 3, parked)

**Status:** parked on 2026-12-02. Nothing is built. Pick it up after the skill revamp, balance pass and rules
version are done. Open question before building: which concept to plan in detail first (Clash is recommended).

**Goal:** short moments in a PvP fight where both players make a choice that changes what happens next, the way a
rock-paper-scissors prompt would, but grounded in this game's own rules.

---

## 1. Why it fits the engine

- **The combat triangle is already RPS.** A plain attack interrupts a charge, a charged blow breaks a block, and a
  block stops a plain attack (HANDOFF §5.2). Players choosing inside that triangle needs no new rules to learn.
- **The plumbing exists.** The Gacha draft already pauses the sim at a set tick (`Sim.pendingDraft`), collects both
  players' picks before a deadline, sends only the picks over the room (`roomSim.ts`), lets the CPU pick on timeout,
  and replays from the log (`resolveDraft`). An interaction moment reuses that pattern, so it stays deterministic,
  replayable and fair online.

## 2. Concepts

### 2.1 Clash (recommended first)
- **When:** both fighters' specials are ready at the same time, or one fires a special while the other is mid-charge.
  About 1–2 times a fight.
- **What happens:** combat freezes and a "CLASH!" card shows three choices: Strike, Charge, Guard. Each player has
  3 s; both choices are revealed together.
- **Result:** the winner's special goes off first with a small bonus (about +20%); the loser's is delayed and
  weakened. A tie makes both bounce apart with a short stagger.

### 2.2 Read the Telegraph
- **When:** an offensive special starts its warning (every special has one, SKILL_DESIGN §4).
- **What happens:** the attacker secretly aims left, centre or right; the defender picks Dodge Left, Dodge Right or
  Brace.
- **Result:** a correct read makes the special miss (or deal half when braced); a wrong read lets it land as normal.

### 2.3 Tool Duel (art layer on Clash)
Each hero's three Clash choices are drawn as its own job tools (the Chef's Sear, Flambé, Lid). The rules underneath
stay the plain triangle. Follows the "signature first" rule (SKILL_DESIGN §1).

### 2.4 Crowd Call (Battle Royale)
Once per fight, around the midpoint, two arena effects built from the arena traits are offered and every player
votes blind. Agreement makes it happen; disagreement is settled by a seeded coin flip. Avoids pausing a whole
Battle Royale for two players.

### 2.5 Rage Bid (alternative to Clash, not alongside)
When both specials are ready, each player secretly bids part of their rage; the higher bid acts first.

### 2.6 Perfect Timing (unranked only)
A timing ring that powers up the active skill. Reflex inputs over the network depend on latency and are easy to
cheat, so keep it to unranked or Manual modes.

## 3. Rules for every moment

- **An edge, never the whole fight.** No single moment may decide a match, or ranked becomes a coin flip.
- **Rare:** at most 1–2 per fight, a hard 3 s timer, CPU picks at random on timeout. Random picks average out, so
  the balance tuners don't need a new model.
- **Modes:** 1v1 and Tag first; Battle Royale uses Crowd Call instead of pausing everyone.
- **Online rules:** any sim change needs `npm run pvp:version` and a Worker redeploy with the frontend.

## 4. Build plan for Clash

1. **Sim:** a "clash pending" state that holds the sim, resolved from logged choices like `resolveDraft`.
2. **UI:** a 3-card overlay with a countdown, simultaneous reveal and a winner flash.
3. **Online:** the room sends each choice, enforces the deadline and logs it for replays and reconnects.
4. **Offline first:** prototype in Manual vs CPU and Classic vs CPU to feel it before it goes online.
5. **Verify:** replay-determinism tests, a balance check with random CPU picks, then the rules version bump.
