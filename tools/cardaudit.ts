// Gacha card audit: does each card change the stat it claims to, and can the player see it happen?
//   npx tsx tools/cardaudit.ts [seeds=30] [family|id,...] [window seconds=60]
// For every card: N seeded duels WITH the card against the same duels WITHOUT it (same heroes, same seed,
// Gacha rules, no drafts). Side A (fighter 0) holds the card (tools and perks at level 3, evolutions with
// their tool and perk, signatures on their own job, bonus cards played at 20 s). The metric the card claims
// to move is compared as a paired difference; z = mean / standard error. Feedback = CardLedger callouts
// and device/proc events per minute that name the card (what the HUD can show).
import { ROSTER, byId } from '../src/data/roster';
import { FAMILY_CARDS, type FamilyCard } from '../src/data/cardFamilies';
import { gachaOpts } from '../src/modes/gacha';
import { Sim } from '../src/sim/sim';
import { Rng } from '../src/sim/rng';
import type { FighterDef } from '../src/sim/types';
import { CardLedger } from '../src/ui/cardLedger';

const N = Number(process.argv[2] ?? 30);
const filter = process.argv[3]?.split(',');
const WINDOW = Number(process.argv[4] ?? 60);
const rules = { schedule: [] as number[], goldenPicks: [] as number[], liveDrafts: false };

type Metrics = Record<string, number>;
const UP_B = ['root', 'slow', 'stun', 'wet', 'weaken', 'mark', 'blind', 'silence', 'bleed', 'burn', 'poison', 'armorBreak'] as const;
const UP_A = ['haste', 'shield', 'empower', 'fortify', 'ccA'] as const;

function measure(a: FighterDef, b: FighterDef, seed: number, cards: string[], bonusAt?: string, draftAt20 = false, resetAt20 = !!bonusAt): Metrics {
  const all: string[][] = [cards.filter(id => id !== bonusAt), []];
  const sim = new Sim([[a], [b]], seed, { ...gachaOpts(all, 'duel', rules as never), cards: all });
  const A = sim.fighters[0], B = sim.fighters[1];
  const m: Metrics = {
    dmgOut: 0, basicDmg: 0, skillDmg: 0, devDmg: 0, dmgIn: 0, dotIn: 0, heal: 0, shieldAbs: 0, basicHits: 0, crits: 0,
    misses: 0, hitsIn: 0, blockedIn: 0, basicIn: 0, dodges: 0, actives: 0, specials: 0, swings: 0, slamsIn: 0, feedback: 0, endLead: 0,
    maxHp: A.maxHp, weight: A.def.weight, range: A.def.range, speed: A.def.speed,
  };
  for (const k of [...UP_B, ...UP_A]) m['up_' + k] = 0;
  const ledger = new CardLedger(sim);
  const mine = new Set(cards);
  for (const id of cards) { const ev = FAMILY_CARDS.find(c => c.id === id)?.evolves; if (ev) { mine.add(ev.tool); mine.add(ev.perk); } }
  const start = sim.t;
  let t0 = start;
  while (!sim.over && sim.t - start < WINDOW) {
    let extra: ReturnType<Sim['step']> = [];
    if (resetAt20 && Math.abs(sim.t - start - 20) < 1 / 120) {
      if (bonusAt) extra = sim.addCard(0, bonusAt);
      t0 = sim.t;
      for (const k in m) if (!['maxHp', 'weight', 'range', 'speed'].includes(k)) m[k] = 0;
    }
    if (draftAt20 && Math.abs(sim.t - start - 20) < 1 / 120) (sim as unknown as { surges: number }).surges++;
    const ev = [...extra, ...sim.step()];
    for (let k = 0; k < ev.length; k++) {
      const e = ev[k];
      const call = ledger.observe(ev, k);
      if (call && call.fighter === 0 && mine.has(call.card.id)) m.feedback++;
      switch (e.type) {
        case 'hit':
          if (e.a === 0) { m.dmgOut += e.dmg; if (e.source === 'device') m.devDmg += e.dmg; else if (e.skill) m.skillDmg += e.dmg; else { m.basicDmg += e.dmg; m.basicHits++; if (e.crit) m.crits++; } }
          if (e.b === 0) { m.dmgIn += e.dmg; m.hitsIn++; if (!e.skill && e.source !== 'device') m.basicIn++; }
          break;
        case 'dot': if (e.src === 0) m.dmgOut += e.dmg; if (e.b === 0) { m.dmgIn += e.dmg; m.dotIn += e.dmg; } break;
        case 'wallSlam': if (e.b === 0) { m.dmgIn += e.dmg; m.slamsIn++; } break;
        case 'heal': if (e.b === 0) m.heal += e.amount; break;
        case 'shieldHit': if (e.b === 0) m.shieldAbs += e.absorbed; break;
        case 'miss': if (e.a === 0) m.misses++; break;
        case 'blocked': if (e.b === 0) { m.blockedIn++; m.basicIn++; } break;
        case 'dodge': if (e.b === 0) m.dodges++; break;
        case 'skill': if (e.a === 0) m[e.kind === 'active' ? 'actives' : 'specials']++; break;
        case 'swing': if (e.a === 0) m.swings++; break;
      }
    }
    for (const k of UP_B) m['up_' + k] += (k === 'stun' ? B.state === 'stun' : sim.has(B, k)) ? 1 : 0;
    for (const k of UP_A) m['up_' + k] += (k === 'ccA' ? A.state === 'stun' || sim.has(A, 'root') || sim.has(A, 'slow') : sim.has(A, k)) ? 1 : 0;
  }
  const secs = Math.max(1, sim.t - t0);
  for (const k in m) if (!['maxHp', 'weight', 'range', 'speed'].includes(k)) m[k] = k.startsWith('up_') ? m[k] / 60 / secs : m[k] / secs * 60;
  m.critRate = m.basicHits ? m.crits / m.basicHits : 0;
  m.perBasic = m.basicHits ? m.basicDmg / m.basicHits : 0;
  m.perHitIn = m.hitsIn ? m.dmgIn / m.hitsIn : 0;
  m.missRate = m.basicHits + m.misses ? m.misses / (m.basicHits + m.misses) : 0;
  m.blockRate = m.basicIn ? m.blockedIn / m.basicIn : 0;
  m.endLead = A.hp / A.maxHp - B.hp / B.maxHp;
  return m;
}

/** the stat each card claims to move: [metric, direction] pairs (all must move the right way) */
type Claim = [string, 1 | -1][];
const TOOL_CLAIM: Record<string, Claim> = {
  'pursuit-drone': [['devDmg', 1]], 'junction-box': [['devDmg', 1]], 'nail-turret': [['devDmg', 1]],
  'orbit-badge': [['perHitIn', -1]], 'shield-generator': [['shieldAbs', 1]], 'first-aid-station': [['heal', 1]],
  'thermos-buddy': [['heal', 1], ['up_haste', 1]], 'caution-tape': [['up_root', 1], ['up_slow', 1]],
  'wet-floor-sign': [['up_stun', 1], ['up_wet', 1]], 'bumper-rail': [['up_haste', 1]], 'wall-clock': [['up_stun', 1], ['devDmg', 1]],
  megaphone: [['up_weaken', 1], ['up_empower', 1]],
  'escort-squadron': [['devDmg', 1], ['up_mark', 1]], 'power-grid': [['devDmg', 1]], 'rivet-battery': [['devDmg', 1]],
  'security-detail': [['perHitIn', -1], ['up_fortify', 1]], 'backup-generator': [['shieldAbs', 1]], 'field-hospital': [['heal', 1]],
  'espresso-machine': [['heal', 1], ['up_haste', 1]], lockdown: [['up_root', 1], ['up_slow', 1]], 'slip-hazard': [['up_stun', 1], ['up_wet', 1]],
  'pinball-route': [['devDmg', 1], ['up_haste', 1]], 'overtime-clock': [['up_stun', 1], ['devDmg', 1]], 'rally-speaker': [['up_weaken', 1], ['up_empower', 1]],
  'overtime-pay': [['perBasic', 1]], 'sharp-eye': [['critRate', 1]], 'steady-hands': [['missRate', -1]], 'coffee-break': [['swings', 1]],
  'long-reach': [['range', 1]], 'hard-hat': [['perHitIn', -1]], 'welding-screen': [['dotIn', -1]], 'safety-gear': [['blockRate', 1]],
  'light-feet': [['dodges', 1]], 'health-plan': [['maxHp', 1]], 'canteen-token': [['heal', 1]], 'benefit-renewal': [['heal', 1]],
  'running-shoes': [['up_haste', 1], ['basicDmg', 1]], 'heavy-lunch': [['weight', 1]], 'minute-hand': [['actives', 1]], 'punch-card': [['specials', 1]],
  'rubber-mats': [['up_ccA', -1]], 'grip-tape': [['dmgOut', 1]],
  'donut-box': [['heal', 1]], payday: [['specials', 1]], 'fresh-start': [['up_ccA', -1]], 'spare-parts': [['devDmg', 1]],
  'pep-rally': [['up_empower', 1]], 'safety-briefing': [['shieldAbs', 1]],
};
/** a stat card's aug key → the metric it should move */
const AUG_CLAIM: Record<string, [string, 1 | -1]> = {
  atk: ['perBasic', 1], def: ['perHitIn', -1], defFlat: ['perHitIn', -1], hpMul: ['maxHp', 1], atkSpeed: ['swings', 1], speed: ['speed', 1],
  range: ['range', 1], acc: ['missRate', -1], eva: ['dodges', 1], block: ['blockRate', 1], crit: ['critRate', 1], critDmg: ['perBasic', 1],
  weightMul: ['weight', 1], cdMul: ['actives', 1], skillDmg: ['skillDmg', 1], lifesteal: ['heal', 1], regen: ['heal', 1],
  healOnCast: ['heal', 1], healOnCrit: ['heal', 1], rageMul: ['specials', 1], aegis: ['shieldAbs', 1], dotTakenMul: ['dotIn', -1],
  hasteOnCast: ['up_haste', 1], hasteOnBounce: ['up_haste', 1], burnOnCrit: ['up_burn', 1], executioner: ['dmgOut', 1], chain: ['dmgOut', 1],
  thorns: ['dmgOut', 1], reflectSkill: ['dmgOut', 1], grudge: ['dmgOut', 1], counter: ['dmgOut', 1], comboEvery: ['dmgOut', 1],
  flow: ['dmgOut', 1], lowHpAtk: ['dmgOut', 1], encore: ['specials', 1], ccPower: ['up_slow', 1], ccMul: ['up_ccA', -1],
  secondWind: ['heal', 1], parachute: ['endLead', 1], deviceCd: ['actives', 1],
};
/** kit-specific signature hooks: what the hook should move on the hero's own kit */
const SIG_CLAIM: Record<string, Claim> = {
  'all-aboard': [['up_slow', 1]], 'master-key': [['critRate', 1]], 'load-path': [['up_stun', 1]], 'fog-signal': [['up_blind', 1]],
  perennial: [['heal', 1]], 'duty-free': [['skillDmg', 1]], 'golden-hour': [['up_blind', 1]], 'tempered-glass': [['shieldAbs', 1]],
  'encore-bow': [['up_haste', 1]], mainspring: [['actives', 1]], 'top-note': [['heal', 1]], 'legend-key': [['speed', 1]],
  'gain-staging': [['skillDmg', 1]], flawless: [['perBasic', 1]], 'fondant-layer': [['shieldAbs', 1], ['maxHp', 1]],
  'tempered-edge': [['skillDmg', 1]], 'second-act': [['up_haste', 1]], 'spare-rotor': [['skillDmg', 1]], 'reinforced-strings': [['skillDmg', 1]],
  'clear-skies': [['skillDmg', 1]], 'field-season': [['skillDmg', 1]], 'front-line': [['dmgOut', 1]], 'standard-bearer': [['perHitIn', -1]],
  'tether-line': [['actives', 1]], 'corner-man': [['heal', 1]], 'good-boy': [['skillDmg', 1]], 'contrast-dye': [['up_mark', 1]],
  sanctuary: [['heal', 1]], 'extended-release': [['skillDmg', 1]], 'plot-twist': [['actives', 1]],
};

function claimFor(c: FamilyCard): Claim {
  if (TOOL_CLAIM[c.id]) return TOOL_CLAIM[c.id];
  if (SIG_CLAIM[c.id]) return SIG_CLAIM[c.id];
  const keys = Object.keys(c.aug ?? {});
  return keys.filter(k => AUG_CLAIM[k]).map(k => AUG_CLAIM[k]);
}

const STATIC = new Set(['maxHp', 'weight', 'range', 'speed']);
const cards = FAMILY_CARDS.filter(c => !filter || filter.includes(c.family) || filter.includes(c.id));
const rng = new Rng(2026);
const pairs = Array.from({ length: N }, () => [ROSTER[Math.floor(rng.next() * ROSTER.length)], ROSTER[Math.floor(rng.next() * ROSTER.length)]] as const);
const controlCache = new Map<string, Metrics>();
const control = (a: FighterDef, b: FighterDef, seed: number, draft: boolean, reset: boolean) => {
  const k = `${a.id}|${b.id}|${seed}|${draft}|${reset}`;
  if (!controlCache.has(k)) controlCache.set(k, measure(a, b, seed, [], undefined, draft, reset));
  return controlCache.get(k)!;
};

console.log(`cardaudit: ${N} seeded duels per card, ${WINDOW} s window. Columns: metric  without → with  (Δ%, z)  feedback/min`);
for (const c of cards) {
  const loadout = c.family === 'tool' || c.family === 'perk' ? [c.id, c.id, c.id]
    : c.family === 'evolution' ? [c.evolves!.tool, c.evolves!.tool, c.evolves!.tool, c.evolves!.perk, c.id]
      : c.id === 'spare-parts' ? ['pursuit-drone', 'junction-box', c.id] : [c.id];
  const bonus = c.family === 'bonus' ? c.id : undefined;
  const draft = c.id === 'tempered-glass';
  const role = c.role;
  const heroes = (i: number): [FighterDef, FighterDef] => {
    const [a, b] = pairs[i];
    if (c.job) return [byId(c.job)!, b.id === c.job ? pairs[(i + 1) % N][0] : b];
    if (role) { const pool = ROSTER.filter(h => h.role === role); return [pool[i % pool.length], b]; }
    // the rival needs to apply what the card defends against
    if (c.id === 'welding-screen') return [a, byId(['welder', 'pharmacist', 'chef', 'beekeeper'][i % 4]) ?? b];
    return [a, b];
  };
  const claim = claimFor(c);
  const rows: string[] = [];
  let feedback = 0;
  let same = 0; // duels the card left exactly unchanged: it never triggered there
  const diffs: Record<string, number[]> = {};
  const means: Record<string, [number, number]> = {};
  for (let i = 0; i < N; i++) {
    const [a, b] = heroes(i);
    const seed = 9000 + i;
    const base = bonus === 'spare-parts' ? measure(a, b, seed, ['pursuit-drone', 'junction-box'], undefined, false, true) : control(a, b, seed, draft, !!bonus);
    const card = measure(a, b, seed, loadout, bonus, draft);
    feedback += card.feedback;
    if (Object.keys(base).every(k => k === 'feedback' || base[k] === card[k])) same++;
    for (const [k] of [...claim, ['endLead', 1] as [string, 1]]) {
      (diffs[k] ??= []).push(card[k] - base[k]);
      const mm = (means[k] ??= [0, 0]);
      mm[0] += base[k] / N; mm[1] += card[k] / N;
    }
  }
  let ok = claim.length > 0;
  for (const [k, dir] of [...claim, ['endLead', 1] as [string, 1]]) {
    const d = diffs[k];
    const mean = d.reduce((s, x) => s + x, 0) / d.length;
    const sd = Math.sqrt(d.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, d.length - 1));
    const z = sd > 1e-9 ? mean / (sd / Math.sqrt(d.length)) : mean === 0 ? 0 : Math.sign(mean) * 99;
    const [w0, w1] = means[k];
    const pct = Math.abs(w0) > 1e-9 ? (w1 / w0 - 1) * 100 : w1 > 0 ? Infinity : 0;
    const pass = STATIC.has(k) ? mean * dir > 0 : z * dir >= 2;
    if (k !== 'endLead' && !pass) ok = false;
    rows.push(`${k} ${w0.toFixed(k.endsWith('Rate') || k.startsWith('up_') || k === 'endLead' ? 3 : 1)}→${w1.toFixed(k.endsWith('Rate') || k.startsWith('up_') || k === 'endLead' ? 3 : 1)} (${Number.isFinite(pct) ? (pct >= 0 ? '+' : '') + pct.toFixed(0) + '%' : 'new'}, z ${z.toFixed(1)})${k === 'endLead' ? '' : pass ? '' : ' ✗'}`);
  }
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${c.family.padEnd(9)} ${c.id.padEnd(22)} ${rows.join('  ')}  fb ${(feedback / N).toFixed(1)}/min${same ? ` UNCHANGED in ${same}/${N}` : ''}${claim.length ? '' : '  (no measurable claim)'}`);
}
