import { expect, it } from 'vitest';
import { ROSTER } from '../src/data/roster';
import { Sim, type SimOpts } from '../src/sim/sim';
import type { FighterDef } from '../src/sim/types';
import { gachaFormat, gachaOpts, type Pick } from '../src/modes/gacha';
import { cpuPick, offersFor } from '../src/modes/gachaDraft';
import { logInput, makeRecipe, RecipeRunner } from '../src/dev/replayRecipe';
import { ATTACK, CHARGE } from '../src/sim/manual';

/** the live game loop, minus rendering: Game.autoSurge picks for the CPU and the log keeps them */
function live(teams: [FighterDef[], FighterDef[]], seed: number, opts: SimOpts, manual: boolean) {
  const draftLog: Pick[] = [];
  const sim = new Sim(teams, seed, opts);
  const recipe = makeRecipe(teams, seed, sim.opts, draftLog, 'test');
  const last = {};
  let r = seed;
  const rand = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
  let input = { x: 0, y: 0, buttons: 0 };
  const surge = () => {
    const pd = sim.pendingDraft;
    if (pd) {
      for (const team of pd.sides.filter(t => !draftLog.some(p => p.team === t && p.pick === pd.pick))) {
        const loadout = sim.fighters.find(f => f.team === team)!.loadout!;
        const offers = offersFor(sim.seed, team, pd.pick, 0, sim.fighters.filter(f => f.team === team).map(f => f.baseDef), loadout, sim.opts.gachaFormat, sim.opts.draftRules?.goldenPicks);
        draftLog.push({ team, pick: pd.pick, id: cpuPick(sim.seed, team, pd.pick, offers, loadout).id });
      }
      sim.resolveDraft(draftLog);
    } else {
      for (const p of draftLog) if (p.pick === sim.surges) sim.addCard(p.team, p.id);
      sim.resume();
    }
  };
  while (!sim.over && sim.tick < 100_000) {
    if (sim.pendingDraft?.live && !sim.cinematic && sim.pendingDraft.applyAt <= sim.tick) surge();
    if (manual) {
      if (sim.tick % 7 === 0) input = { x: Math.round(rand() * 2 - 1), y: Math.round(rand() * 2 - 1), buttons: rand() < 0.5 ? ATTACK : rand() < 0.2 ? CHARGE : 0 };
      logInput(recipe, sim.tick, input, last);
      sim.setManualInput(0, input);
    }
    sim.step();
    if (sim.paused) surge();
  }
  return { sim, recipe };
}

const byId = (id: string) => ROSTER.find(d => d.id === id)!;

it.each([
  ['classic duel', [[byId('chef')], [byId('builder')]], {}, false],
  ['gacha tag', [[ROSTER[2], ROSTER[3]], [ROSTER[4], ROSTER[5]]], gachaOpts([[], []], gachaFormat({ tag: true, manual: false })), false],
  ['manual gacha', [[byId('chef')], [byId('builder')]], { ...gachaOpts([[], []], gachaFormat({ tag: false, manual: true })), manual: [0] }, true],
] as const)('a recipe re-run reproduces the live result (%s)', (_, teams, opts, manual) => {
  const t = teams as unknown as [FighterDef[], FighterDef[]];
  const a = live(t, 4242, opts as SimOpts, manual);
  expect(a.sim.over).toBe(true);
  if (manual) expect(a.recipe.inputs.size).toBeGreaterThan(10);
  const b = new RecipeRunner(a.recipe).finish();
  expect(b.winner).toBe(a.sim.winner);
  expect(b.tick).toBe(a.sim.tick);
  expect(b.fighters.map(f => f.hp)).toEqual(a.sim.fighters.map(f => f.hp));
});
