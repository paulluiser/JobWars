// npx tsx tools/cardimpact.ts [matches per card] [card ids, comma-separated]  (docs/gacha-card-audit.md explains the method)
// Mirror test: same hero both sides, side A holds one card at max level, side B holds nothing, no drafts.
import { ROSTER } from '../src/data/roster';
import { TOOLS, PERKS, EVOLUTIONS } from '../src/data/cardFamilies';
import { gachaOpts, gachaFormat } from '../src/modes/gacha';
import { Sim } from '../src/sim/sim';
import { Rng } from '../src/sim/rng';
const N = Number(process.argv[2] ?? 80);
const only = process.argv[3]?.split(',');
const want = (id: string) => !only || only.includes(id);
const rules = { schedule: [] as number[], goldenPicks: [] as number[] };
const format = gachaFormat({ tag: false, royale: false, manual: false });
function run(cardsA: string[], label: string) {
  const r = new Rng(99);
  let w = 0, margin = 0, len = 0;
  for (let g = 0; g < N; g++) {
    const h = ROSTER[Math.floor(r.next() * ROSTER.length)];
    const aSide = g % 2;
    const cards: string[][] = [[], []]; cards[aSide] = cardsA;
    const sim = new Sim([[h], [h]], 5000 + g, { ...gachaOpts(cards, format, rules as any), cards });
    while (!sim.over) sim.step();
    w += sim.winner === aSide ? 1 : sim.winner === -1 ? .5 : 0;
    const hp = (s: number) => sim.fighters.filter(f => f.team === s).reduce((t, f) => t + Math.max(0, f.hp) / f.maxHp, 0);
    margin += hp(aSide) - hp(1 - aSide); len += sim.t;
  }
  console.log(`${label.padEnd(22)} win ${(w / N * 100).toFixed(0).padStart(3)}%  hpLead ${(margin / N * 100).toFixed(0).padStart(4)}pts  len ${(len / N).toFixed(0)}s`);
}
run([], 'BASELINE (no card)');
for (const t of TOOLS) if (want(t.id)) run([t.id, t.id, t.id], `tool ${t.id}`);
for (const p of PERKS) if (want(p.id)) run([p.id, p.id, p.id], `perk ${p.id}`);
for (const e of EVOLUTIONS) if (want(e.id)) { const ev = e.evolves!; run([ev.tool, ev.tool, ev.tool, ev.perk, e.id], `evo ${e.id}`); }
