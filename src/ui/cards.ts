import './cards.css';
import { FAMILY_BY_ID, paired, type CardFamily, type FamilyCard } from '../data/cardFamilies';
import { CARD_BY_ID, CARD_THEME_NAME, GACHA_FORMAT_NAME, RARITY_COLOR, type Card, type CardTheme } from '../data/cards';
import { REVAMP, evolutionReady, type Loadout } from '../modes/gachaDraft';
import { cardArtUrl, combatIconUrl } from '../render/art';
import type { FighterDef } from '../sim/types';
import { face } from './face';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Gacha card families: frame colour and stamp text (colour is never the only cue). */
export const FAMILY_COLOR: Record<CardFamily, string> = {
  tool: '#3f7fd9', perk: '#3f9a52', evolution: '#d39a12', signature: '#8a4fd6', bonus: '#a8926a',
};
const FAMILY_LABEL: Record<CardFamily, string> = {
  tool: 'Tool', perk: 'Perk', evolution: 'Evolution', signature: 'Signature', bonus: 'Bonus',
};

/** Any card id, new family or legacy (old replays and Story gifts still use legacy ids). */
export const cardOf = (id: string): Card | undefined => FAMILY_BY_ID.get(id) ?? CARD_BY_ID.get(id);
const familyOf = (c: Card) => (c as FamilyCard).family as CardFamily | undefined;
const levelOf = (c: Card, loadout?: Loadout) => loadout?.[c.id] ?? 0;
const maxLevel = (c: Card) => (familyOf(c) === 'tool' || familyOf(c) === 'perk' ? 3 : 1);

/**
 * Painted art for a card at a given look. Tools have four looks (Lv1–3 and the evolution, `g2-<tool>-<n>`);
 * the rest reuse existing card illustrations or the hero's own skill icon.
 */
function artUrl(c: Card, level = 1): string | undefined {
  const f = c as FamilyCard;
  if (f.family === 'tool') return cardArtUrl(`g2-${c.id}-${Math.max(1, level)}`) ?? (f.art && cardArtUrl(f.art)) ?? cardArtUrl(c.id);
  if (f.family === 'evolution') {
    const tool = f.evolves?.tool;
    return (tool && cardArtUrl(`g2-${tool}-4`)) ?? (tool && cardArtUrl(`g2-${tool}-3`)) ?? (f.art && cardArtUrl(f.art)) ?? cardArtUrl(c.id);
  }
  if (f.family === 'signature' && f.art?.includes('/')) {
    const [job, part] = f.art.split('/');
    return cardArtUrl(`g2-signature-${job}`) ?? combatIconUrl(job, part.replace(/-icon$/, '')) ?? combatIconUrl(job, 'special');
  }
  return cardArtUrl(c.id) ?? (f.art ? cardArtUrl(f.art) : undefined);
}

const frame = (c: Card) => {
  const family = familyOf(c);
  return family
    ? { cls: `f-${family}`, color: FAMILY_COLOR[family] }
    : { cls: `r-${c.rarity}`, color: RARITY_COLOR[c.rarity] };
};

/** Star pips: filled up to `level`, with an optional glow when the tool can evolve. */
export function stars(level: number, max = 3, ready = false) {
  if (max <= 1) return '';
  return `<span class="cf-stars${ready ? ' ready' : ''}" role="img" aria-label="Level ${level} of ${max}${ready ? ', evolution ready' : ''}">${
    Array.from({ length: max }, (_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>`;
}

/** A card's icon: the painted one when the art exists (art/PROMPTS_CARDS.md), else its glyph. */
export function cardIcon(c: Card, cls = 'cicon', level = 1) {
  const url = artUrl(c, level);
  const { cls: tone, color } = frame(c);
  return `<span class="${cls} ${tone}" style="--rc:${color}">${url ? `<img src="${url}" alt="" draggable="false">` : `<i>${c.glyph}</i>`}</span>`;
}

const legacyTag = (c: Card) => {
  if (c.job) return `<span class="ctag job">${esc(c.job)} only</span>`;
  if (c.role) return `<span class="ctag role">${esc(c.role)} only</span>`;
  const formats = c.formats;
  const label = formats?.length === 1 ? GACHA_FORMAT_NAME[formats[0]]
    : formats?.every((format) => format.startsWith('manual-')) ? 'Manual'
    : formats?.every((format) => format.endsWith('royale')) ? 'Battle Royale'
    : formats?.every((format) => format.endsWith('duel')) ? 'Duel'
    : formats?.every((format) => !format.startsWith('manual-')) ? 'Auto combat'
    : c.theme ? CARD_THEME_NAME[c.theme] : '';
  return label ? `<span class="ctag card-theme">${esc(label)}</span>` : '';
};

const THEME_COLORS: Record<CardTheme, string> = {
  power: '#a83c2a', guard: '#365873', mobility: '#00675f', support: '#286744', tempo: '#65457d',
};

const nextGolden = (pick: number) => {
  const next = REVAMP.goldenPicks.find((p) => p > pick);
  if (next === undefined) return '';
  const s = REVAMP.schedule[next];
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** What a family card would do for this loadout: the level it reaches and the evolution hint. */
function familyContext(c: FamilyCard, loadout: Loadout | undefined, pick: number) {
  const owned = levelOf(c, loadout);
  const next = c.family === 'tool' || c.family === 'perk' ? Math.min(3, owned + 1) : 1;
  const text = c.details?.[next - 1] ?? c.detailed;
  const pair = paired(c);
  const after = loadout ? { ...loadout, [c.id]: next } : undefined;
  const readyAfter = !!after && c.family !== 'evolution' && evolutionReady(after).some((e) => e.evolves?.tool === c.id || e.evolves?.perk === c.id)
    && !(loadout && evolutionReady(loadout).some((e) => e.evolves?.tool === c.id || e.evolves?.perk === c.id));
  const golden = nextGolden(pick);
  let hint = '';
  if (c.family === 'evolution') {
    const tool = c.evolves && FAMILY_BY_ID.get(c.evolves.tool);
    hint = tool ? `<span class="cf-pair evo">Evolves ${esc(tool.name)}</span>` : '';
  } else if (readyAfter) {
    hint = `<span class="cf-pair ready">Evolution ready${golden ? ` · golden draft ${golden}` : ''}</span>`;
  } else if (pair) {
    const have = loadout?.[pair.id];
    hint = `<span class="cf-pair${have ? ' have' : ''}" title="Tool level 3 plus this pair evolves in a golden draft">Pairs with ▸ ${esc(pair.name)}${have ? ' ✓' : ''}</span>`;
  }
  return { owned, next, text, hint, readyAfter };
}

export interface FaceContext {
  loadout?: Loadout;
  pick?: number;
}

/** A full card face (draft offers, buff panel). */
export function cardFace(c: Card, detailed: boolean, extra = '', ctx: FaceContext = {}) {
  const family = familyOf(c);
  if (!family) {
    return `<div class="cardface r-${c.rarity}${c.theme ? ' expanded-card' : ''}" style="--rc:${RARITY_COLOR[c.rarity]}${c.theme ? `;--card-theme:${THEME_COLORS[c.theme]}` : ''}">
    <div class="cf-rarity">${c.rarity.toUpperCase()}${legacyTag(c)}</div>
    ${cardIcon(c, 'cf-icon')}
    <div class="cf-name">${esc(c.name)}</div>
    <p>${esc(detailed ? c.detailed : c.simple)}</p>
    ${extra}
  </div>`;
  }
  const f = c as FamilyCard;
  const { owned, next, text, hint, readyAfter } = familyContext(f, ctx.loadout, ctx.pick ?? 0);
  const levelled = family === 'tool' || family === 'perk';
  const stamp = levelled && owned ? `${FAMILY_LABEL[family]} · Level up` : FAMILY_LABEL[family];
  const who = f.job ? `<span class="ctag job">${esc(f.job.replace(/-/g, ' '))} only</span>` : f.role ? `<span class="ctag role">${esc(f.role)} only</span>` : '';
  const look = family === 'evolution' ? 4 : family === 'tool' ? next : 1;
  return `<div class="cardface f-${family}${readyAfter ? ' evo-ready' : ''}" style="--rc:${FAMILY_COLOR[family]}">
    <div class="cf-rarity">${esc(stamp.toUpperCase())}${who}</div>
    ${cardIcon(c, 'cf-icon', look)}
    <div class="cf-name">${esc(c.name)}</div>
    ${levelled ? stars(next, 3, readyAfter) : ''}
    <p>${esc(detailed ? text : c.simple)}</p>
    ${hint}
    ${extra}
  </div>`;
}

/** The six slots (3 tools, 3 perks) plus signatures, with stars and evolution glow. */
export function loadoutTrayHtml(loadout: Loadout = {}, pick = 0, compact = false) {
  const entries = Object.entries(loadout).map(([id, level]) => [FAMILY_BY_ID.get(id), level] as const).filter(([c]) => !!c) as [FamilyCard, number][];
  const ready = new Set(evolutionReady(loadout).map((e) => e.evolves!.tool));
  const slot = (c: FamilyCard | undefined, level: number, kind: string) => c
    ? `<span class="lt-slot ${kind}${ready.has(c.id) ? ' ready' : ''}" title="${esc(c.name)}${level ? ` · level ${level}` : ''}">${cardIcon(c, 'cicon', c.family === 'evolution' ? 4 : level)}${c.family === 'evolution' ? '<b class="lt-evo">EVO</b>' : stars(level)}</span>`
    : `<span class="lt-slot ${kind} empty" aria-label="Empty ${kind} slot"></span>`;
  const tools = entries.filter(([c]) => c.family === 'tool' || c.family === 'evolution');
  const perks = entries.filter(([c]) => c.family === 'perk');
  const sigs = entries.filter(([c]) => c.family === 'signature');
  const fill = (list: [FamilyCard, number][], kind: string) =>
    Array.from({ length: 3 }, (_, i) => slot(list[i]?.[0], list[i]?.[1] ?? 0, kind)).join('');
  const golden = nextGolden(pick);
  return `<div class="loadout-tray${compact ? ' compact' : ''}">
    <span class="lt-group" aria-label="Tools">${compact ? '' : '<em>Tools</em>'}${fill(tools, 'tool')}</span>
    <span class="lt-group" aria-label="Perks">${compact ? '' : '<em>Perks</em>'}${fill(perks, 'perk')}</span>
    ${sigs.length ? `<span class="lt-group" aria-label="Signatures">${sigs.map(([c]) => slot(c, 1, 'signature')).join('')}</span>` : ''}
    ${!compact && golden ? `<span class="lt-golden">Next golden draft <b>${golden}</b></span>` : ''}
  </div>`;
}

export interface DraftView {
  title: string;
  subtitle: string;
  offers: Card[];
  rerollsLeft: number;
  /** seconds to choose (0 = no timer) */
  timer: number;
  serverDeadline?: boolean;
  detailed: boolean;
  /** this side's team and cards so far */
  team: FighterDef[];
  owned: string[];
  /** the other side's cards (visible: both see each other's buffs) */
  rivalOwned: string[];
  rivalName: string;
  /** new Gacha: this side's loadout, draft number and whether it's a golden draft */
  loadout?: Loadout;
  pick?: number;
  golden?: boolean;
  /** what an expired timer picks (the CPU's smart pick); random when absent */
  fallback?: () => Card;
}

const reducedMotion = () => {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * The pick overlay. A draft plays as a short sequence so cards never pop out of nowhere:
 *   intro()  - the arena dims and a banner names the draft (golden drafts get the gold treatment)
 *   pick()   - three cards deal in face down and flip over one after another; rerolls re-deal
 *   (choice) - the chosen card lifts and glows, the others drop away, and a waiting note shows
 *              until every side has picked
 *   outro()  - the chosen card flies down toward the HUD and the arena brightens again
 * The countdown auto-picks (the CPU's smart pick) so a match never stalls.
 */
export class DraftOverlay {
  private el: HTMLElement;
  private timer = 0;
  private done: ((c: Card) => void) | null = null;
  private onReroll: (() => void) | null = null;
  private v: DraftView | null = null;
  private stage: 'idle' | 'intro' | 'picking' | 'picked' = 'idle';
  private pickedAt = 0;

  constructor(stage: HTMLElement) {
    this.el = document.createElement('div');
    this.el.id = 'draft';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'true');
    this.el.setAttribute('aria-labelledby', 'draft-title');
    stage.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-card],[data-reroll],[data-detail]');
      if (!t || !this.v || this.stage !== 'picking') return;
      if (t.dataset.card !== undefined) this.finish(this.v.offers[Number(t.dataset.card)], Number(t.dataset.card));
      else if (t.dataset.reroll !== undefined && this.v.rerollsLeft > 0) this.onReroll?.();
      else if (t.dataset.detail !== undefined) {
        this.v.detailed = !this.v.detailed;
        try { localStorage.setItem('detailMode', this.v.detailed ? 'detailed' : 'simple'); } catch {}
        this.draw();
      }
    });
    addEventListener('keydown', (e) => {
      if (this.stage !== 'picking' || !this.v || e.altKey || e.ctrlKey || e.metaKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= this.v.offers.length) {
        e.preventDefault();
        this.finish(this.v.offers[n - 1], n - 1);
      }
    });
  }

  /** a pick is being made (the overlay is waiting for this side's choice) */
  get open() {
    return !!this.done;
  }

  /** the overlay is on screen at any stage */
  get visible() {
    return this.stage !== 'idle';
  }

  /** The arena dims and a banner names the draft before the cards deal in. */
  async intro(title: string, sub: string, golden = false) {
    clearInterval(this.timer);
    this.stage = 'intro';
    this.el.innerHTML = `<div class="dr-intro"><div class="dr-banner"><b>${esc(title)}</b><span>${esc(sub)}</span></div></div>`;
    this.el.className = `show intro${golden ? ' golden' : ''}`;
    await wait(reducedMotion() ? 200 : golden ? 1100 : 850);
  }

  /** Show a pick; resolves with the chosen card. `reroll` swaps the offers in place. */
  pick(v: DraftView, reroll: () => Card[]): Promise<Card> {
    this.v = v;
    this.stage = 'picking';
    this.onReroll = () => {
      if (!this.v) return;
      this.v.offers = reroll();
      this.v.rerollsLeft--;
      this.draw();
    };
    this.draw();
    this.el.className = `show dealing${v.golden ? ' golden' : ''}`;
    this.el.querySelector<HTMLElement>('#draft-title')?.focus({ preventScroll: true });
    clearInterval(this.timer);
    if (v.timer > 0) {
      this.timer = window.setInterval(() => {
        v.timer--;
        const t = this.el.querySelector('.dr-timer');
        if (t) {
          t.textContent = `${Math.max(0, v.timer)}s`;
          t.classList.toggle('closing', v.timer <= 3);
        }
        if (v.timer <= 0 && this.v && this.stage === 'picking') {
          if (this.v.serverDeadline) this.waiting('Time’s up: the room picks for you…');
          else {
            const card = this.v.fallback?.() ?? this.v.offers[Math.floor(Math.random() * this.v.offers.length)];
            this.finish(card, this.v.offers.indexOf(card), true);
          }
        }
      }, 1000);
    }
    return new Promise((res) => (this.done = res));
  }

  /** The chosen card lifts, the rest drop away, and the overlay waits for the other sides. */
  private finish(c: Card, index: number, auto = false) {
    clearInterval(this.timer);
    const d = this.done;
    this.done = null;
    this.stage = 'picked';
    this.pickedAt = performance.now();
    this.el.querySelectorAll<HTMLElement>('.dr-card').forEach((card, i) => card.classList.add(i === index ? 'chosen' : 'discard'));
    this.waiting(auto ? `Auto-picked ${c.name}. Waiting for the other side…` : 'Waiting for the other side…');
    d?.(c);
  }

  private waiting(text: string) {
    this.stage = 'picked';
    this.el.classList.add('picked');
    let note = this.el.querySelector<HTMLElement>('.dr-wait');
    if (!note) {
      note = document.createElement('div');
      note.className = 'dr-wait';
      note.setAttribute('role', 'status');
      this.el.querySelector('.dr-box')?.append(note);
    }
    note.innerHTML = `<i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i><span>${esc(text)}</span>`;
  }

  /** The chosen card flies toward the HUD and the arena brightens; resolves when the overlay is gone. */
  async outro() {
    if (this.stage === 'idle') return;
    clearInterval(this.timer);
    this.done = null;
    if (this.stage === 'picked') await wait(Math.max(0, 420 - (performance.now() - this.pickedAt))); // let the choice read
    this.el.classList.add('leaving');
    await wait(reducedMotion() ? 120 : 460);
    this.el.className = '';
    this.el.innerHTML = '';
    this.stage = 'idle';
  }

  /** close at once without picking (match abandoned) */
  cancel() {
    clearInterval(this.timer);
    this.el.className = '';
    this.done = null;
    this.stage = 'idle';
  }

  private draw() {
    const v = this.v!;
    const strip = (ids: string[]) => ids.map(cardOf).filter(Boolean).map((c) => `<span title="${esc(c!.name)}: ${esc(c!.simple)}">${cardIcon(c!)}</span>`).join('') || '<em>none yet</em>';
    const families = !!v.loadout;
    const ctx = { loadout: v.loadout, pick: v.pick };
    this.el.innerHTML = `
      <div class="dr-box">
        <div class="dr-head">
          <div class="dr-team">${v.team.map((d) => `<span class="dr-face">${face(d, 'icon')}</span>`).join('')}</div>
          <div><div id="draft-title" class="dr-title" tabindex="-1">${esc(v.title)}</div><div class="dr-sub">${esc(v.subtitle)}</div></div>
          ${v.timer > 0 ? `<div class="dr-timer${v.timer <= 3 ? ' closing' : ''}">${v.timer}s</div>` : ''}
        </div>
        <div class="dr-offers">${v.offers.map((c, i) => `<button class="dr-card" data-card="${i}" style="--i:${i}" aria-keyshortcuts="${i + 1}"><span class="dr-flip">${cardFace(c, v.detailed, '', ctx)}<span class="dr-back" aria-hidden="true"></span></span></button>`).join('')}</div>
        <div class="dr-foot">
          <button data-reroll ${v.rerollsLeft > 0 ? '' : 'disabled'}>Reroll (${v.rerollsLeft} left)</button>
          <button data-detail>${v.detailed ? 'Simple' : 'Detailed'}</button>
        </div>
        ${families ? loadoutTrayHtml(v.loadout, v.pick ?? 0) : `<div class="dr-owned"><span>Your cards</span>${strip(v.owned)}</div>
        ${v.rivalName ? `<div class="dr-owned rival"><span>${esc(v.rivalName)}</span>${strip(v.rivalOwned)}</div>` : ''}`}
      </div>`;
  }
}

/**
 * Live drafts: three compact cards while the fight keeps going. The pick applies on a fixed tick, so
 * the tray only collects the choice; `update(seconds)` drives the ring, and at zero a local match
 * takes `fallback` (the smart default) while an online match waits for the room's default.
 */
export class LiveDraftTray {
  private el: HTMLElement;
  private offers: Card[] = [];
  private loadout: Loadout = {};
  private rerollsLeft = 0;
  private detailed = false;
  private reroll: (() => Card[]) | null = null;
  private done: ((c: Card) => void) | null = null;
  private fallback?: () => Card;
  private total = REVAMP.liveWindow;
  private keys = (e: KeyboardEvent) => {
    if (!this.done || e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, [contenteditable="true"]')) return;
    const n = Number(e.key);
    if (n >= 1 && n <= this.offers.length) {
      e.preventDefault();
      this.choose(this.offers[n - 1]);
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      this.doReroll();
    }
  };

  constructor(stage: HTMLElement) {
    this.el = document.createElement('div');
    this.el.id = 'live-draft';
    this.el.setAttribute('role', 'region');
    this.el.setAttribute('aria-label', 'Live draft: pick a card, the fight keeps going');
    stage.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-live],[data-live-reroll]');
      if (!t || !this.done) return;
      if (t.dataset.live !== undefined) this.choose(this.offers[Number(t.dataset.live)]);
      else this.doReroll();
    });
    addEventListener('keydown', this.keys);
  }

  get open() {
    return !!this.done;
  }

  show(offers: Card[], loadout: Loadout, rerollsLeft: number, reroll: () => Card[], done: (c: Card) => void, detailed: boolean, fallback?: () => Card) {
    this.offers = offers;
    this.loadout = loadout;
    this.rerollsLeft = rerollsLeft;
    this.reroll = reroll;
    this.done = done;
    this.detailed = detailed;
    this.fallback = fallback;
    this.total = REVAMP.liveWindow;
    this.draw();
    this.el.className = 'show';
    this.update(this.total);
  }

  /** seconds left in the window */
  update(seconds: number) {
    const ring = this.el.querySelector<HTMLElement>('.ld-timer');
    if (ring) {
      ring.style.setProperty('--left', String(Math.max(0, Math.min(1, seconds / this.total))));
      ring.textContent = String(Math.ceil(Math.max(0, seconds)));
      ring.classList.toggle('closing', seconds <= 2);
    }
    if (seconds > 0 || !this.done) return;
    if (this.fallback) {
      const card = this.fallback();
      this.choose(card, true);
    } else this.cancel();
  }

  /** a short note after the window closes ("Auto-picked") */
  feedback(text: string) {
    this.el.innerHTML = `<div class="ld-note" role="status">${esc(text)}</div>`;
    this.el.className = 'show note';
    window.setTimeout(() => { if (!this.done) this.el.className = ''; }, 1400);
  }

  cancel() {
    this.done = null;
    if (!this.el.classList.contains('note')) this.el.className = '';
  }

  private choose(card: Card, auto = false) {
    const done = this.done;
    if (!done || !card) return;
    this.done = null;
    done(card);
    this.feedback(`${auto ? 'Auto-picked' : 'Picked'}: ${card.name}`);
  }

  private doReroll() {
    if (!this.reroll || this.rerollsLeft <= 0) return;
    this.offers = this.reroll();
    this.rerollsLeft--;
    this.draw();
  }

  private draw() {
    const card = (c: Card, i: number) => {
      const f = c as FamilyCard;
      const ctx = f.family ? familyContext(f, this.loadout, 0) : null;
      const levelled = f.family === 'tool' || f.family === 'perk';
      return `<button class="ld-card ${f.family ? `f-${f.family}` : `r-${c.rarity}`}" data-live="${i}" style="--rc:${f.family ? FAMILY_COLOR[f.family] : RARITY_COLOR[c.rarity]}" aria-keyshortcuts="${i + 1}" title="${esc(ctx?.text ?? c.detailed)}">
        <kbd>${i + 1}</kbd>${cardIcon(c, 'cicon', f.family === 'evolution' ? 4 : f.family === 'tool' ? ctx!.next : 1)}
        <span class="ld-text"><b>${esc(c.name)}</b>${levelled ? stars(ctx!.next, 3, ctx!.readyAfter) : `<small>${esc(f.family ? FAMILY_LABEL[f.family] : c.rarity)}</small>`}
        <small>${esc(this.detailed ? ctx?.text ?? c.detailed : c.simple)}</small></span>
      </button>`;
    };
    this.el.innerHTML = `
      <div class="ld-head"><span class="ld-title">Live draft</span><span class="ld-sub">The fight keeps going</span>
        <button class="ld-reroll" data-live-reroll ${this.rerollsLeft > 0 ? '' : 'disabled'} aria-keyshortcuts="R">Reroll${this.rerollsLeft ? '' : ' (0)'}</button>
        <span class="ld-timer" role="timer" style="--left:1">${this.total}</span></div>
      <div class="ld-offers">${this.offers.map(card).join('')}</div>`;
  }
}

/** Both sides' cards, side by side (the "Cards" button / B key during a Gacha match). */
export function buffPanelHtml(names: string[], cards: string[][], detailed: boolean, loadouts?: Loadout[]) {
  const col = (_: string, i: number) => {
    const loadout = loadouts?.[i];
    const ids = loadout ? Object.keys(loadout) : cards[i];
    const list = [...new Set(ids)].map(cardOf).filter(Boolean) as Card[];
    return `<div class="bp-col ${i ? 'red' : 'blue'}">
      <div class="bp-name">${esc(names[i])} <span>${list.length} card${list.length === 1 ? '' : 's'}</span></div>
      ${list.map((c) => {
        const f = c as FamilyCard;
        const level = loadout?.[c.id] ?? 1;
        const text = f.family ? f.details?.[level - 1] ?? c.detailed : c.detailed;
        const { cls, color } = frame(c);
        return `<div class="bp-card ${cls}" style="--rc:${color}">${cardIcon(c, 'cicon', f.family === 'evolution' ? 4 : level)}<div><b>${esc(c.name)}</b>${f.family ? `<span class="ctag">${FAMILY_LABEL[f.family]}</span>${stars(level, maxLevel(c))}` : legacyTag(c)}<p>${esc(detailed ? text : c.simple)}</p></div></div>`;
      }).join('') || '<p class="bp-none">No cards yet.</p>'}
    </div>`;
  };
  return `<div class="bp-box"><div class="bp-head">Cards in play <button data-act="buffs">Close (B)</button></div><div class="bp-cols">${names.map(col).join('')}</div></div>`;
}
