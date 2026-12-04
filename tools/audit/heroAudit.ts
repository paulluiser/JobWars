/**
 * B / A / S hero audit harness (audit-low, derived from heroAuditHigh). Headless and deterministic: drives every SR and SSR kit through its
 * active, special, signature, miss paths, repeated casts, KO mid-sequence and full Duel / Tag / Royale fights,
 * then checks invariants and the art a cue needs.
 *
 *   npx tsx tools/audit/heroAuditHigh.ts [hero-id ...] [--json out.json]
 *
 * Invariants checked (a line is printed per finding):
 *   - no exception, no NaN position, fights end before the clock + slack
 *   - nobody deals skill/basic hits after their own KO (timers, hazards, summons)
 *   - nobody takes hits after their KO
 *   - owned hazards don't keep acting long after the owner's KO (Tag / Royale)
 *   - the special's sequence (cinematic) ends and the caster leaves 'cast'
 *   - specials confirm on the primary target in reach and out of reach
 *   - repeated casts don't pile up unbounded summons
 *   - every `ssr-layer` prop and kit `fx` prop resolves to a texture key the art manifest provides
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { SIGNATURES } from '../../src/data/cardFamilies';
import { byId } from '../../src/data/roster';
import { gachaOpts } from '../../src/modes/gacha';
import { redoCueName, redoKitAlias } from '../../src/render/redoKit';
import { Sim, type SimOpts } from '../../src/sim/sim';
import type { Fighter, FighterDef, SimEvent } from '../../src/sim/types';
import { A_TIER_IDS, B_TIER_IDS, SR_TIER_IDS, SSR_TIER_IDS } from '../../src/ui/tiers';
import { ROSTER } from '../../src/data/roster';

const OWNED_ELSEWHERE = new Set(['sculptor', 'blacksmith', 'tomas', 'calder', 'aveline']);

interface Finding { hero: string; scenario: string; problem: string }
const findings: Finding[] = [];
const report: Record<string, Record<string, unknown>> = {};
const flag = (hero: string, scenario: string, problem: string) => findings.push({ hero, scenario, problem });

// ------------------------------------------------------------------ art keys from the manifest
const manifest = JSON.parse(readFileSync('public/art/manifest.json', 'utf8'));
type Sheet = { names?: string[]; frames?: Record<string, unknown> };
const sheetNames = (s: Sheet | undefined) => (s?.names ?? Object.keys(s?.frames ?? {})).filter(Boolean);

function textureKeys(id: string) {
  const keys = new Set<string>();
  const c = manifest.characters?.[id];
  if (!c) return keys;
  for (const name of Object.keys(c.srProps ?? {})) keys.add(name);
  for (const part of Object.keys(c.combat ?? {})) keys.add(`combat/${id}/${part === 'basic' ? 'attack' : part}`);
  for (const part of Object.keys(c.combatSheet?.frames ?? {})) keys.add(`combat/${id}/${part}`);
  if (c.ssr) {
    for (const sheet of Object.values(c.ssr.layers ?? {}) as Sheet[]) for (const n of sheetNames(sheet)) keys.add(`skill/${id}/${n}`);
    for (const n of Object.keys(c.ssr.effects ?? {})) keys.add(`skill/${id}/${n}`);
    for (const [part] of Object.entries(c.ssr.aliases ?? {})) keys.add(`skill/${id}/${part}`);
  }
  for (const sup of [c.skill, c.attack]) {
    if (!sup) continue;
    for (const n of Object.keys(sup.effects ?? {})) keys.add(`skill/${id}/${n}`);
    for (const n of Object.keys(sup.atlas?.frames ?? {})) if (n.endsWith('-effect')) keys.add(`skill/${id}/${n}`);
    if (sup.poses?.['curtain-fold'] || sup.atlas?.frames?.['curtain-fold']) keys.add(`skill/${id}/curtain-fold`);
  }
  if (c.redo) {
    for (const n of sheetNames(c.redo.fx)) keys.add(`skill/${id}/redo-${n}`);
    for (const sheet of c.redo.kit ?? []) for (const n of sheetNames(sheet)) {
      keys.add(`skill/${id}/kit-${n}`);
      const alias = redoKitAlias(id, n);
      if (alias) keys.add(alias);
    }
  }
  return keys;
}
const sharedProps = new Set<string>([...Object.keys(manifest.props ?? {}), ...Object.keys(manifest.cards ?? {}).filter(k => k.startsWith('fx-'))]);
// SR props of every hero register globally (srProps names); the pharmacist also borrows the priest's.
for (const c of Object.values(manifest.characters ?? {}) as { srProps?: Record<string, string> }[]) for (const n of Object.keys(c.srProps ?? {})) sharedProps.add(n);

/** what scene.ts / game.ts try, in order, for a cue prop */
function resolveLayer(id: string, prop: string, keys: Set<string>) {
  return keys.has(`skill/${id}/${prop}`) || keys.has(`skill/${id}/kit-${redoCueName(prop)}`);
}
function resolveFx(id: string, prop: string, keys: Set<string>) {
  return keys.has(`skill/${id}/kit-${redoCueName(prop)}`) || sharedProps.has(prop) || keys.has(prop);
}

// ------------------------------------------------------------------ sim helpers
const def = (id: string): FighterDef => {
  const d = byId(id);
  if (!d) throw new Error(`unknown hero ${id}`);
  return d;
};
const steady = (d: FighterDef): FighterDef => ({ ...d, critChance: 0, evasion: 0 });
const sigOf = (id: string) => SIGNATURES.find(card => card.job === id)?.id;

function stepFor(sim: Sim, seconds: number, sink?: SimEvent[]) {
  const out: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    if (sim.paused) sim.resume();
    const ev = sim.step();
    out.push(...ev);
    if (sim.over) break;
  }
  sink?.push(...out);
  return out;
}

function controlled(id: string, foe = 'chef', far = false, sig = false) {
  const cards = sig && sigOf(id) ? [[sigOf(id)!], []] : [[], []];
  const opts: SimOpts = sig ? { ...gachaOpts(cards, 'duel'), manual: [0, 1], arenaSize: 900 } : { manual: [0, 1], arenaSize: 900 };
  const sim = new Sim([[steady(def(id))], [{ ...steady(def(foe)), blockChance: 0 }]], 42, opts);
  if (sig) {
    (sim.opts as { draftRules?: unknown }).draftRules = undefined;
    (sim as unknown as { nextSurge: number }).nextSurge = Infinity;
  }
  const [owner, rival] = sim.fighters;
  Object.assign(owner, { x: far ? 80 : 360, y: 450, vx: 0, vy: 0, face: 0, targetIdx: rival.idx, state: 'move', stateT: 0 });
  Object.assign(rival, { x: far ? 840 : 470, y: 450, vx: 0, vy: 0, face: Math.PI });
  return { sim, owner, rival };
}

function active(sim: Sim, f: Fighter) {
  sim.setState(f, 'move');
  f.activeCd = 0;
  sim.castActive(f);
}
function special(sim: Sim, f: Fighter) {
  sim.setState(f, 'move');
  f.special = 'ready';
  f.rage = 100;
  sim.castSpecial(f);
}

const hitsOn = (ev: SimEvent[], a: number, b: number) => ev.filter(e => e.type === 'hit' && e.a === a && e.b === b) as Extract<SimEvent, { type: 'hit' }>[];
const dmgOn = (ev: SimEvent[], b: number) => ev.reduce((s, e) => s + ((e.type === 'hit' || e.type === 'dot') && e.b === b ? e.dmg : 0), 0);

function finite(sim: Sim) {
  for (const f of sim.fighters) if (![f.x, f.y, f.vx, f.vy, f.hp].every(Number.isFinite)) return `fighter ${f.def.id} non-finite (${f.x},${f.y},${f.hp})`;
  for (const h of sim.hazards) if (![h.x, h.y, h.r].every(Number.isFinite)) return `hazard ${h.kind} non-finite`;
}

/** run until the special's sequence and cast are over; returns how long it took */
function settle(sim: Sim, f: Fighter, sink: SimEvent[], max = 10) {
  let t = 0;
  while (t < max && (sim.cinematic || f.state === 'cast')) {
    stepFor(sim, 1 / 60, sink);
    t += 1 / 60;
    if (sim.over) break;
  }
  return t;
}

// ------------------------------------------------------------------ per-hero scenarios
const layerProps = new Map<string, Set<string>>();
const fxProps = new Map<string, Set<string>>();
const hazardKinds = new Map<string, Set<string>>();
function collectArt(id: string, owner: number, ev: SimEvent[]) {
  for (const e of ev) {
    if (e.type === 'ssr-layer' && e.a === owner) (layerProps.get(id) ?? layerProps.set(id, new Set()).get(id)!).add(e.prop);
    if (e.type === 'fx' && e.a === owner && e.prop) (fxProps.get(id) ?? fxProps.set(id, new Set()).get(id)!).add(e.prop);
  }
}
function collectHazards(id: string, sim: Sim, owner: number) {
  for (const h of sim.hazards) if (h.owner === owner) (hazardKinds.get(id) ?? hazardKinds.set(id, new Set()).get(id)!).add(h.kind);
}

function guard(id: string, scenario: string, fn: () => void) {
  try { fn(); } catch (err) { flag(id, scenario, `exception: ${(err as Error).stack?.split('\n').slice(0, 3).join(' | ')}`); }
}

function auditHero(id: string) {
  const r: Record<string, unknown> = {};
  report[id] = r;

  // Active: in reach, out of reach, repeated
  guard(id, 'active-near', () => {
    const { sim, owner, rival } = controlled(id);
    const ev: SimEvent[] = [];
    active(sim, owner);
    for (let i = 0; i < 180; i++) { stepFor(sim, 1 / 60, ev); collectHazards(id, sim, owner.idx); }
    collectArt(id, owner.idx, ev);
    r.activeNearHits = hitsOn(ev, owner.idx, rival.idx).length;
    r.activeNearDmg = Math.round(dmgOn(ev, rival.idx));
    r.activeStatuses = [...new Set(ev.filter(e => e.type === 'status' && e.b === rival.idx).map(e => (e as { kind: string }).kind))];
    r.activeSelf = [...new Set(ev.filter(e => e.type === 'status' && e.b === owner.idx).map(e => (e as { kind: string }).kind))];
    r.activeNotes = [...new Set(ev.filter(e => e.type === 'note').map(e => (e as { text: string }).text))].slice(0, 8);
    if (!ev.some(e => e.type === 'skill' && e.kind === 'active') && owner.stats.actives === 0) flag(id, 'active-near', 'active did not cast');
    const bad = finite(sim); if (bad) flag(id, 'active-near', bad);
  });
  guard(id, 'active-far', () => {
    const { sim, owner, rival } = controlled(id, 'chef', true);
    const ev: SimEvent[] = [];
    active(sim, owner);
    stepFor(sim, 3, ev);
    collectArt(id, owner.idx, ev);
    r.activeFarHits = hitsOn(ev, owner.idx, rival.idx).length;
    const bad = finite(sim); if (bad) flag(id, 'active-far', bad);
  });
  guard(id, 'active-repeat', () => {
    const { sim, owner } = controlled(id);
    const ev: SimEvent[] = [];
    let maxOwned = 0, maxKind = '';
    for (let i = 0; i < 8; i++) {
      active(sim, owner);
      for (let k = 0; k < 75; k++) {
        stepFor(sim, 1 / 60, ev);
        const counts = new Map<string, number>();
        for (const h of sim.hazards) if (h.owner === owner.idx && !h.dead) counts.set(h.kind, (counts.get(h.kind) ?? 0) + 1);
        for (const [kind, n] of counts) if (n > maxOwned) { maxOwned = n; maxKind = kind; }
        collectHazards(id, sim, owner.idx);
      }
      if (sim.over) break;
    }
    collectArt(id, owner.idx, ev);
    r.repeatMaxOwned = `${maxOwned} ${maxKind}`;
    if (maxOwned > 6) flag(id, 'active-repeat', `${maxOwned} ${maxKind} hazards alive at once after 8 casts`);
    const bad = finite(sim); if (bad) flag(id, 'active-repeat', bad);
  });

  // Special: in reach, out of reach, twice in a row
  for (const far of [false, true]) {
    const name = far ? 'special-far' : 'special-near';
    guard(id, name, () => {
      const { sim, owner, rival } = controlled(id, 'chef', far);
      const ev: SimEvent[] = [];
      special(sim, owner);
      const took = settle(sim, owner, ev);
      for (let i = 0; i < 180; i++) { stepFor(sim, 1 / 60, ev); collectHazards(id, sim, owner.idx); }
      collectArt(id, owner.idx, ev);
      const hits = hitsOn(ev, owner.idx, rival.idx);
      r[`${name}Hits`] = hits.length;
      r[`${name}Dmg`] = Math.round(dmgOn(ev, rival.idx));
      r[`${name}Seq`] = ev.some(e => e.type === 'cinematic') ? +took.toFixed(2) : 0;
      if (took >= 10) flag(id, name, `special still casting / sequence running after 10 s (state ${owner.state})`);
      if (!hits.length && !ev.some(e => e.type === 'status' && e.b === rival.idx)) flag(id, name, 'special never touched the primary target');
      const bad = finite(sim); if (bad) flag(id, name, bad);
    });
  }
  guard(id, 'special-twice', () => {
    const { sim, owner, rival } = controlled(id);
    const ev: SimEvent[] = [];
    special(sim, owner);
    settle(sim, owner, ev);
    stepFor(sim, .5, ev);
    Object.assign(rival, { x: owner.x + 110, y: owner.y, vx: 0, vy: 0 });
    const before = ev.length;
    special(sim, owner);
    settle(sim, owner, ev);
    stepFor(sim, 2, ev);
    collectArt(id, owner.idx, ev);
    const second = ev.slice(before);
    if (!second.some(e => e.type === 'skill' && e.kind === 'special')) flag(id, 'special-twice', 'second special did not cast');
    else if (!hitsOn(second, owner.idx, rival.idx).length && !second.some(e => e.type === 'status' && e.b === rival.idx) && sim.alive(rival)) flag(id, 'special-twice', 'second special never touched the target');
  });

  // Special while the target is lost mid-sequence (KO by a third party) and the caster KO'd mid-sequence (Tag)
  for (const who of ['target', 'caster'] as const) {
    const name = `special-ko-${who}`;
    guard(id, name, () => {
      const sim = new Sim([[steady(def(id)), steady(def('nurse'))], [steady(def('chef')), steady(def('pilot'))]], 42, { manual: [0, 1], arenaSize: 900 });
      const [owner, ally, rival, rival2] = sim.fighters;
      Object.assign(owner, { x: 360, y: 450, vx: 0, vy: 0, face: 0 });
      Object.assign(ally, { x: 200, y: 250, vx: 0, vy: 0 });
      Object.assign(rival, { x: 470, y: 450, vx: 0, vy: 0, face: Math.PI });
      Object.assign(rival2, { x: 700, y: 700, vx: 0, vy: 0 });
      const ev: SimEvent[] = [];
      special(sim, owner);
      active(sim, ally); // noise
      stepFor(sim, .35, ev);
      const victim = who === 'target' ? rival : owner;
      victim.statuses = victim.statuses.filter(s => s.kind !== 'shield' && s.kind !== 'invuln' && s.kind !== 'lifeSupport'); // a shielded caster would absorb the finishing blow
      victim.hp = 1;
      (sim as unknown as { damage(f: Fighter, d: number, s: number): number }).damage(victim, 50, who === 'target' ? rival2.idx : rival2.idx);
      if (sim.alive(victim)) { victim.hp = 0; }
      const koAt = ev.length;
      const took = settle(sim, owner, ev, 10);
      stepFor(sim, 6, ev);
      const after = ev.slice(koAt);
      const ghostHits = after.filter(e => e.type === 'hit' && (e.b === victim.idx || (who === 'caster' && e.a === owner.idx)));
      if (ghostHits.length) flag(id, name, `${ghostHits.length} hit(s) ${who === 'caster' ? 'by the KO\'d caster' : 'on the KO\'d target'} after KO`);
      if (took >= 10) flag(id, name, 'sequence did not end after KO');
      if (sim.cinematic) flag(id, name, 'cinematic still running 16 s after KO');
      const lingering = sim.hazards.filter(h => h.owner === owner.idx && !h.dead && who === 'caster');
      if (lingering.length) flag(id, name, `owner hazards still alive 6 s after owner KO: ${lingering.map(h => `${h.kind}(life ${h.life.toFixed(1)})`).join(', ')}`);
      if (who === 'caster' && owner.state !== 'ko') flag(id, name, `caster state ${owner.state} after KO`);
      const bad = finite(sim); if (bad) flag(id, name, bad);
    });
  }

  // Signature card: same scripted fight with and without it must differ
  guard(id, 'signature', () => {
    const sig = sigOf(id);
    r.signature = sig ?? '(none)';
    if (!sig) return;
    const trace = (withSig: boolean) => {
      const { sim, owner, rival } = controlled(id, 'chef', false, withSig);
      (sim.opts as { manual?: unknown }).manual = undefined; // let the AI drive both sides
      const ev: SimEvent[] = [];
      stepFor(sim, 40, ev);
      collectArt(id, owner.idx, ev);
      const bad = finite(sim); if (bad) flag(id, 'signature', bad);
      return { ev, owner, rival, sim };
    };
    const plain = trace(false), carded = trace(true);
    r.sigLoadout = carded.owner.loadout ? Object.keys(carded.owner.loadout).join(',') : 'none';
    const sameLen = plain.ev.length === carded.ev.length && JSON.stringify(plain.ev.slice(0, 2000)) === JSON.stringify(carded.ev.slice(0, 2000));
    if (sameLen) flag(id, 'signature', `${sig} changed nothing in a 40 s scripted fight`);
  });

  // Full fights: duel vs several, mirror, tag, royale
  const fights: [string, FighterDef[][], SimOpts][] = [
    ['duel-chef', [[def(id)], [def('chef')]], {}],
    ['duel-pilot', [[def(id)], [def('pilot')]], {}],
    ['duel-boxer', [[def(id)], [def('boxer')]], {}],
    ['mirror', [[def(id)], [def(id)]], {}],
    ['tag', [[def(id), def('nurse')], [def('chef'), def('drone-operator')]], {}],
    ['tag-mirror', [[def(id), def(id)], [def('puppeteer'), def('animal-trainer')]], {}],
    ['royale', [[def(id)], [def('chef')], [def('nurse')], [def('pilot')]], { royale: true }],
    ['gacha', [[def(id)], [def('chef')]], { ...gachaOpts([[sigOf(id) ?? 'hard-hat'], []], 'duel') }],
  ];
  const fightStats: Record<string, string> = {};
  for (const [name, teams, opts] of fights) {
    for (const seed of [1, 2, 3]) guard(id, `${name}#${seed}`, () => {
      const sim = new Sim(teams, seed, { timeLimit: 99, ...opts });
      const ev: SimEvent[] = [];
      const koTick = new Map<number, number>();
      const koOwnerHazardSeen = new Map<number, number>();
      let ticks = 0;
      while (!sim.over && ticks < 60 * 260) {
        if (sim.paused) {
          // Gacha picks: take the first offered card or carry on
          (sim as unknown as { pendingDraft: unknown }).pendingDraft = null;
          sim.resume();
        }
        const out = sim.step();
        ticks++;
        for (const e of out) {
          if (e.type === 'ko') koTick.set(e.b, sim.tick);
          if (e.type === 'hit') {
            const ka = koTick.get(e.a), kb = koTick.get(e.b);
            if (ka !== undefined && sim.tick - ka > 1 && !sim.fighters[e.a].hp) flag(id, `${name}#${seed}`, `hit by KO'd ${sim.fighters[e.a].def.id} ${((sim.tick - ka) / 60).toFixed(2)} s after KO`);
            if (kb !== undefined && sim.tick > kb && !sim.alive(sim.fighters[e.b])) flag(id, `${name}#${seed}`, `hit on KO'd ${sim.fighters[e.b].def.id} by ${sim.fighters[e.a].def.id}`);
          }
        }
        ev.push(...out);
        for (const h of sim.hazards) {
          const k = koTick.get(h.owner);
          if (k !== undefined && !h.dead) koOwnerHazardSeen.set(h.id, Math.max(koOwnerHazardSeen.get(h.id) ?? 0, sim.tick - k));
        }
        collectHazards(id, sim, 0);
        const bad = finite(sim);
        if (bad) { flag(id, `${name}#${seed}`, bad); break; }
      }
      for (const f of sim.fighters) if (f.def.id === id) collectArt(id, f.idx, ev);
      if (!sim.over) flag(id, `${name}#${seed}`, `fight never ended (t=${sim.t.toFixed(1)}, cinematic=${!!sim.cinematic})`);
      const longest = Math.max(0, ...koOwnerHazardSeen.values()) / 60;
      if (longest > 3) {
        const kinds = sim.hazards.filter(h => koTick.has(h.owner)).map(h => h.kind);
        flag(id, `${name}#${seed}`, `a KO'd fighter's hazard stayed ${longest.toFixed(1)} s after KO ${kinds.length ? `(${[...new Set(kinds)].join(',')})` : ''}`);
      }
      const me = sim.fighters.filter(f => f.def.id === id);
      fightStats[`${name}#${seed}`] = `${sim.winner === -1 ? 'draw' : sim.winner === me[0].team ? 'W' : 'L'} t=${sim.t.toFixed(0)} act=${me.map(f => f.stats.actives).join('/')} sp=${me.map(f => f.stats.specials).join('/')}`;
      if (name.startsWith('duel') && seed === 1 && me[0].stats.specials === 0 && sim.t > 40) flag(id, `${name}#${seed}`, 'never cast a special in a 40 s+ duel');
      if (name.startsWith('duel') && seed === 1 && me[0].stats.actives === 0 && sim.t > 20) flag(id, `${name}#${seed}`, 'never cast an active in a 20 s+ duel');
    });
  }
  r.fights = fightStats;
}

// ------------------------------------------------------------------ main
const args = process.argv.slice(2);
const jsonAt = args.indexOf('--json');
const jsonOut = jsonAt >= 0 ? args[jsonAt + 1] : undefined;
const only = args.filter((a, i) => !a.startsWith('--') && (jsonAt < 0 || i !== jsonAt + 1));
const LOW = ROSTER.map(d => d.id).filter(id => !SR_TIER_IDS.has(id) && !SSR_TIER_IDS.has(id) && (B_TIER_IDS.has(id) || A_TIER_IDS.has(id) || !!byId(id)?.premium));
const heroes = LOW.filter(id => !OWNED_ELSEWHERE.has(id) && (!only.length || only.includes(id)));
for (const id of heroes) {
  auditHero(id);
  const keys = textureKeys(id);
  const missingLayer = [...layerProps.get(id) ?? []].filter(p => !resolveLayer(id, p, keys));
  const missingFx = [...fxProps.get(id) ?? []].filter(p => !resolveFx(id, p, keys));
  report[id].layerProps = [...layerProps.get(id) ?? []].join(',');
  report[id].fxProps = [...fxProps.get(id) ?? []].join(',');
  report[id].hazards = [...hazardKinds.get(id) ?? []].join(',');
  if (missingLayer.length) flag(id, 'art', `ssr-layer props with no texture (drawn invisible): ${missingLayer.join(', ')}`);
  report[id].fxPropsNoTexture = missingFx.join(',');
  console.log(`${id.padEnd(20)} done`);
}
const byHero = new Map<string, Finding[]>();
for (const f of findings) (byHero.get(f.hero) ?? byHero.set(f.hero, []).get(f.hero)!).push(f);
console.log('\n=== findings ===');
for (const [hero, list] of byHero) {
  const seen = new Set<string>();
  for (const f of list) {
    const key = `${f.scenario.replace(/#\d$/, '')}: ${f.problem.replace(/[\d.]+ s/g, 'N s')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    console.log(`${hero.padEnd(20)} ${f.scenario.padEnd(18)} ${f.problem}`);
  }
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ report, findings }, null, 1));
console.log(`\n${findings.length} findings across ${byHero.size} heroes (${heroes.length} audited)`);
