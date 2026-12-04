import { FAMILY_BY_ID, PERKS, type FamilyCard } from '../data/cardFamilies';
import { loadoutFromCards } from '../modes/gacha';
import type { Sim } from '../sim/sim';
import type { BattleSide, SimEvent } from '../sim/types';

/**
 * Render-only bookkeeping for Gacha cards: works out which card caused a hit, heal, block or shield
 * absorb from the events the sim already emits, so the game can call it out ("🛸 Pursuit Drone 52")
 * and the match report can show what each card did. Nothing here feeds back into the sim.
 *
 * Tools are traced exactly (device fire events, device shots, absorbs). Behaviour perks (Sharp Eye,
 * Hard Hat, Light Feet, …) announce themselves with proc events. Pure stat perks have no events; only
 * the ones whose effect shows up as a heal (Canteen Token, Benefit Renewal) are traced, and Health
 * Plan's extra health is estimated from max HP.
 */
export interface CardTally { dmg: number; heal: number; absorbed: number; blocks: number; procs: number }
export interface CardCallout { fighter: number; card: FamilyCard; text: string; tone: 'dmg' | 'heal' | 'block' | 'shield' | 'proc' }
export interface CardReportRow { card: FamilyCard; level: number; summary: string }
export type CardReport = Record<number, CardReportRow[]>;

const SHIELD_TOOLS = new Set(['shield-generator', 'backup-generator', 'safety-briefing']);
const HEAL_TOOLS = new Set(['thermos-buddy', 'espresso-machine', 'donut-box']);
const CALLOUT_GAP = 1.2;
/** perk behaviours announce themselves with a proc event: callout text, tone and the report's noun */
const PROC_CALLOUT: Record<string, [string, CardCallout['tone'], string]> = {
  'sharp-eye': ['WEAK SPOT', 'dmg', 'weak-spot crits'],
  'hard-hat': ['CLANG', 'block', 'clangs'],
  'light-feet': ['DODGE', 'block', 'dodges'],
  'running-shoes': ['DASH', 'proc', 'dashes'],
  'minute-hand': ['DOUBLE TAKE', 'proc', 'instant recharges'],
  'punch-card': ['CLOCK IN', 'proc', 'clock-ins'],
  'rubber-mats': ['BROKE FREE', 'heal', 'breakouts'],
  'grip-tape': ['GRIP', 'dmg', 'crowd-control strikes'],
};
/** instant bonus cards: the moment they land (heals and shields are called out by their numbers) */
const BONUS_CALLOUT: Record<string, string> = {
  payday: '+30 RAGE', 'fresh-start': 'CLEANSED', 'spare-parts': 'ALL DEVICES', 'pep-rally': 'RALLY', 'safety-briefing': 'SHIELD UP',
};
/** tools whose firing is the moment to call out */
const FIRE_CALLOUT: Record<string, string> = {
  'wall-clock': 'TIME STOP', 'overtime-clock': 'TIME STOP', megaphone: 'SHOUT', 'rally-speaker': 'SHOUT',
};

export class CardLedger {
  readonly tally = new Map<string, CardTally>(); // key: `${team}:${cardId}`
  private shots = new Map<number, string[]>();
  private lastFire = new Map<number, { id: string; t: number }>();
  private lastShield = new Map<number, { id: string; t: number }>();
  private healNow = new Map<number, { id: string; tick: number }>();
  private lastCallout = new Map<string, number>();

  constructor(readonly sim: Sim) {}

  private owns(team: BattleSide, id: string) {
    return this.sim.fighters.some(f => f.team === team && f.cards.includes(id));
  }
  private add(team: BattleSide, id: string, key: keyof CardTally, amount: number) {
    const k = `${team}:${id}`;
    const t = this.tally.get(k) ?? { dmg: 0, heal: 0, absorbed: 0, blocks: 0, procs: 0 };
    t[key] += amount;
    this.tally.set(k, t);
  }
  /** a callout, at most one per fighter and card every CALLOUT_GAP seconds */
  private say(fighter: number, id: string, text: string, tone: CardCallout['tone']): CardCallout | null {
    const card = FAMILY_BY_ID.get(id);
    if (!card) return null;
    const k = `${fighter}:${id}`;
    if (this.sim.t - (this.lastCallout.get(k) ?? -9) < CALLOUT_GAP) return null;
    this.lastCallout.set(k, this.sim.t);
    return { fighter, card, text: `${card.glyph} ${card.name}${text ? ' ' + text : ''}`, tone };
  }

  /** Read one event (events[k]); returns a callout to show, if any. */
  observe(events: readonly SimEvent[], k: number): CardCallout | null {
    const e = events[k];
    const F = this.sim.fighters;
    switch (e.type) {
      case 'device': {
        const team = F[e.a].team;
        if (e.kind === 'fire') {
          this.add(team, e.id, 'procs', 1);
          this.lastFire.set(e.a, { id: e.id, t: this.sim.t });
          if (SHIELD_TOOLS.has(e.id)) this.lastShield.set(e.a, { id: e.id, t: this.sim.t });
          if (HEAL_TOOLS.has(e.id)) this.healNow.set(e.a, { id: e.id, tick: this.sim.tick });
          if (FIRE_CALLOUT[e.id]) return this.say(e.a, e.id, FIRE_CALLOUT[e.id], 'proc');
        } else if (e.kind === 'absorb') {
          this.add(team, e.id, 'blocks', 1);
          return this.say(e.a, e.id, 'BLOCK', 'block');
        } else if (e.kind === 'bonus') {
          this.add(team, e.id, 'procs', 1);
          if (SHIELD_TOOLS.has(e.id)) this.lastShield.set(e.a, { id: e.id, t: this.sim.t });
          if (HEAL_TOOLS.has(e.id)) this.healNow.set(e.a, { id: e.id, tick: this.sim.tick });
          if (BONUS_CALLOUT[e.id]) return this.say(e.a, e.id, BONUS_CALLOUT[e.id], 'proc');
        }
        return null;
      }
      case 'fx': {
        const id = e.fx === 'shot' && e.prop;
        const fam = id && FAMILY_BY_ID.get(id)?.family;
        if (id && (fam === 'tool' || fam === 'evolution')) (this.shots.get(e.a) ?? this.shots.set(e.a, []).get(e.a)!).push(id);
        return null;
      }
      case 'hit': {
        if (e.source !== 'device') return null;
        const queue = this.shots.get(e.a);
        const fired = this.lastFire.get(e.a);
        const id = queue?.shift() ?? (fired && this.sim.t - fired.t < 8 ? fired.id : undefined);
        if (!id) return null;
        this.add(F[e.a].team, id, 'dmg', e.dmg);
        return this.say(e.a, id, String(e.dmg), 'dmg');
      }
      case 'shieldHit': {
        const src = this.lastShield.get(e.b);
        if (!src || this.sim.t - src.t > 12) return null;
        this.add(F[e.b].team, src.id, 'absorbed', e.absorbed);
        return this.say(e.b, src.id, `ABSORB ${e.absorbed}`, 'shield');
      }
      case 'heal': {
        const id = this.healSource(events, k);
        if (!id) return null;
        this.add(F[e.b].team, id, 'heal', e.amount);
        return this.say(e.b, id, `+${e.amount}`, 'heal');
      }
      case 'proc': {
        const id = e.source ?? e.card;
        this.add(F[e.a].team, id, 'procs', 1);
        const call = PROC_CALLOUT[id];
        if (!call) return null;
        const text = id === 'punch-card' ? `+${Math.round(F[e.a].aug.clockIn * F[e.a].aug.rageMul)} RAGE` : call[0];
        return this.say(e.a, id, text, call[1]);
      }
    }
    return null;
  }

  private healSource(events: readonly SimEvent[], k: number): string | undefined {
    const e = events[k] as Extract<SimEvent, { type: 'heal' }>;
    const f = this.sim.fighters[e.b];
    const team = f.team;
    // a device that fired this tick (Thermos Buddy, Espresso Machine, Donut Box)
    const now = this.healNow.get(e.b);
    if (now && now.tick === this.sim.tick) {
      this.healNow.delete(e.b);
      return now.id;
    }
    // a med kit is used up right after it heals; a bonus card announces itself right after its effect
    const next = events[k + 1];
    if (next?.type === 'device' && next.kind === 'bonus' && next.a === e.b && HEAL_TOOLS.has(next.id)) return next.id;
    if (next?.type === 'hazard' && next.action === 'expire' && next.kind === 'med-kit') return 'first-aid-station';
    // standing in a Field Hospital
    if (this.owns(team, 'field-hospital') && this.sim.hazards.some(h => h.kind === 'med-kit' && h.data.level === 4
      && this.sim.fighters[h.owner].team === team && Math.hypot(h.x - f.x, h.y - f.y) <= h.r)) return 'field-hospital';
    // lifesteal lands right after the fighter's own hit
    const prev = events[k - 1], prev2 = events[k - 2];
    const hit = prev?.type === 'hit' ? prev : prev?.type === 'heal' && prev2?.type === 'hit' ? prev2 : undefined;
    if (hit && hit.a === e.b && this.owns(team, 'benefit-renewal')) {
      const level = loadoutFromCards(f.cards)['benefit-renewal'] ?? 1;
      const steal = PERKS.find(p => p.id === 'benefit-renewal')!.levels![level - 1].lifesteal ?? 0;
      if (e.amount <= Math.round(hit.dmg * steal) + 1) return 'benefit-renewal';
    }
    // a regeneration tick of the expected size
    if (!hit && this.owns(team, 'canteen-token') && f.aug.regen) {
      const tick = f.maxHp * f.aug.regen;
      if (e.amount <= Math.round(tick) + 1 && e.amount >= Math.round(tick * .35) - 1) return 'canteen-token';
    }
    return undefined;
  }

  /** What each card did, per team, in loadout order. */
  report(): CardReport {
    const out: CardReport = {};
    const teams = [...new Set(this.sim.fighters.map(f => f.team))];
    for (const team of teams) {
      const members = this.sim.fighters.filter(f => f.team === team);
      const ids = [...new Set(members.flatMap(f => f.cards))];
      const loadout = loadoutFromCards(members[0]?.cards ?? []);
      out[team] = ids.flatMap((id) => {
        const card = FAMILY_BY_ID.get(id);
        if (!card) return [];
        // an evolved tool is reported under its evolution
        if (card.family === 'tool' && ids.some(other => FAMILY_BY_ID.get(other)?.evolves?.tool === id)) return [];
        // an evolution carries what its tool did before it evolved
        const base = card.evolves && this.tally.get(`${team}:${card.evolves.tool}`);
        const own = this.tally.get(`${team}:${id}`);
        const t = base && own ? Object.fromEntries(Object.keys(own).map(k => [k, own[k as keyof CardTally] + base[k as keyof CardTally]])) as unknown as CardTally : own ?? base;
        const parts: string[] = [];
        const n = (v: number) => Math.round(v).toLocaleString();
        if (t?.dmg) parts.push(`${n(t.dmg)} damage`);
        if (t?.heal) parts.push(`${n(t.heal)} healed`);
        if (t?.absorbed) parts.push(`${n(t.absorbed)} absorbed`);
        if (t?.blocks) parts.push(`${t.blocks} block${t.blocks > 1 ? 's' : ''}`);
        if (t?.procs && PROC_CALLOUT[id]) parts.push(`${t.procs} ${PROC_CALLOUT[id][2]}`);
        if (id === 'health-plan') {
          const mul = PERKS.find(p => p.id === 'health-plan')!.levels![(loadout[id] ?? 1) - 1].hpMul ?? 1;
          const extra = members.reduce((s, f) => s + f.maxHp * (1 - 1 / mul), 0);
          if (extra > 0) parts.push(`≈${n(extra)} extra HP`);
        }
        if (!parts.length && t?.procs) parts.push(`triggered ${t.procs}×`);
        if (!parts.length) parts.push(card.family === 'perk' ? 'passive bonus' : card.family === 'bonus' ? 'used' : 'no measurable effect');
        return [{ card, level: loadout[id] ?? 1, summary: parts.join(' · ') }];
      });
    }
    return out;
  }
}
