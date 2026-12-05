// Developer replay recipe: everything needed to re-run a finished CPU match tick for tick.
import { Sim, type SimOpts } from '../sim/sim';
import type { FighterDef } from '../sim/types';
import type { ManualInput } from '../sim/manual';
import type { Pick } from '../modes/gacha';
import { cpuPick, offersFor } from '../modes/gachaDraft';

export interface ReplayRecipe {
  teams: [FighterDef[], FighterDef[]];
  seed: number;
  opts: SimOpts;
  /** every Gacha pick of the match (filled in as the fight goes) */
  draftLog: Pick[];
  /** tick → input, only where the input changed */
  inputs: Map<number, ManualInput>;
  mode: string;
  names?: string[];
}

export function makeRecipe(teams: [FighterDef[], FighterDef[]], seed: number, opts: SimOpts, draftLog: Pick[], mode: string, names?: string[]): ReplayRecipe {
  return { teams: [teams[0].slice(), teams[1].slice()], seed, opts: { ...opts }, draftLog, inputs: new Map(), mode, names };
}

/** Log the manual input for the tick about to be stepped (stores changes only). */
export function logInput(recipe: ReplayRecipe, tick: number, input: ManualInput, last: { v?: ManualInput }) {
  const p = last.v;
  if (p && p.x === input.x && p.y === input.y && p.buttons === input.buttons) return;
  last.v = { ...input };
  recipe.inputs.set(tick, { ...input });
}

/** Re-runs a recipe; call `step()` once per sim tick. Mirrors the live loop's draft/surge handling. */
export class RecipeRunner {
  readonly sim: Sim;
  private input: ManualInput = { x: 0, y: 0, buttons: 0 };
  private readonly log: Pick[];
  constructor(readonly recipe: ReplayRecipe) {
    this.sim = new Sim(recipe.teams, recipe.seed, recipe.opts);
    this.log = recipe.draftLog.slice();
  }

  step() {
    const sim = this.sim;
    if (sim.over) return [];
    if (sim.pendingDraft?.live && !sim.cinematic && sim.pendingDraft.applyAt <= sim.tick) this.surge();
    if (sim.opts.manual) {
      this.input = this.recipe.inputs.get(sim.tick) ?? this.input;
      sim.setManualInput(0, this.input);
    }
    const events = sim.step();
    if (sim.paused) this.surge();
    return events;
  }

  /** same as Game.autoSurge, using the recorded picks */
  private surge() {
    const sim = this.sim;
    if (sim.pendingDraft) {
      const pd = sim.pendingDraft;
      for (const team of pd.sides.filter(t => !this.log.some(p => p.team === t && p.pick === pd.pick))) {
        const loadout = sim.fighters.find(f => f.team === team)!.loadout!;
        const offers = offersFor(sim.seed, team, pd.pick, 0, sim.fighters.filter(f => f.team === team).map(f => f.baseDef), loadout, sim.opts.gachaFormat, sim.opts.draftRules?.goldenPicks);
        this.log.push({ team, pick: pd.pick, id: cpuPick(sim.seed, team, pd.pick, offers, loadout).id });
      }
      sim.resolveDraft(this.log);
    } else {
      for (const p of this.log) if (p.pick === sim.surges) sim.addCard(p.team, p.id);
      sim.resume();
    }
  }

  /** run to the end; returns the final sim */
  finish(maxTicks = 200_000) {
    while (!this.sim.over && this.sim.tick < maxTicks) this.step();
    return this.sim;
  }
}
