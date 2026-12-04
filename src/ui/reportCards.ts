import { FAMILY_BY_ID, type FamilyCard } from '../data/cardFamilies';
import { CARD_BY_ID, RARITY_COLOR, type Card } from '../data/cards';
import { loadoutFromCards } from '../modes/gacha';
import { cardIcon, FAMILY_COLOR, stars } from './cards';

/**
 * Match report card icons: each one is a button that opens the description of the exact form shown
 * (a tool or perk at its level, an evolution rather than the tool it replaced, a legacy card).
 */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const STAMP = { tool: 'Tool', perk: 'Perk', evolution: 'Evolution', signature: 'Signature', bonus: 'Bonus' } as const;

const family = (c: Card) => (c as FamilyCard).family as FamilyCard['family'] | undefined;
const levelled = (c: Card) => family(c) === 'tool' || family(c) === 'perk';
/** the art look: tools show their level, evolutions their evolved look */
export const cardLook = (c: Card, level: number) => family(c) === 'evolution' ? 4 : family(c) === 'tool' ? level : 1;

/** What the report says about a card in the form shown: its stamp, the full text for that level, and the short line. */
export function cardDescription(card: Card, level = 1) {
  const fam = family(card);
  const f = card as FamilyCard;
  const lv = levelled(card) ? Math.max(1, Math.min(3, level)) : 1;
  const text = (levelled(card) ? f.details?.[lv - 1] : undefined) ?? card.detailed ?? card.simple;
  const base = fam === 'evolution' && f.evolves ? FAMILY_BY_ID.get(f.evolves.tool) : undefined;
  const pair = fam === 'evolution' && f.evolves ? FAMILY_BY_ID.get(f.evolves.perk) : undefined;
  const stamp = fam ? `${STAMP[fam]}${levelled(card) ? ` · Level ${lv}` : ''}` : `${card.rarity[0].toUpperCase()}${card.rarity.slice(1)} card`;
  const origin = base ? `Evolved from ${base.name}${pair ? ` + ${pair.name}` : ''}` : '';
  return { name: card.name, stamp, text, simple: card.simple !== text ? card.simple : '', origin, level: lv };
}

/** One icon per card a fighter ended with: family cards by loadout slot (level, evolution), legacy cards as picked. */
export function finalCards(ids: readonly string[]): { card: Card; level: number }[] {
  if (!ids.some((id) => FAMILY_BY_ID.has(id))) return ids.flatMap((id) => {
    const card = CARD_BY_ID.get(id);
    return card ? [{ card, level: 1 }] : [];
  });
  const slots = Object.entries(loadoutFromCards(ids)).flatMap(([id, level]) => {
    const card = FAMILY_BY_ID.get(id);
    return card ? [{ card: card as Card, level }] : [];
  });
  const bonus = [...new Set(ids)].flatMap((id) => {
    const card = FAMILY_BY_ID.get(id);
    return card?.family === 'bonus' ? [{ card: card as Card, level: 1 }] : [];
  });
  return [...slots, ...bonus];
}

export function reportCardButton(card: Card, level = 1, cls = 'cicon') {
  const { name, stamp } = cardDescription(card, level);
  return `<button type="button" class="report-card-btn" data-report-card="${esc(card.id)}" data-level="${level}" aria-haspopup="dialog" aria-label="${esc(`${name}, ${stamp}. Show details`)}" title="${esc(name)}">${cardIcon(card, cls, cardLook(card, level))}</button>`;
}

let openInfo: { el: HTMLElement; button: HTMLButtonElement } | undefined;

function close(restoreFocus: boolean) {
  const open = openInfo;
  if (!open) return false;
  openInfo = undefined;
  open.el.remove();
  open.button.setAttribute('aria-expanded', 'false');
  if (restoreFocus && open.button.isConnected) open.button.focus({ preventScroll: true });
  return true;
}

let bound = false;
function bindGlobal() {
  if (bound) return;
  bound = true;
  // capture: Esc closes the card details before the report's own Esc (back to menu) sees it
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !openInfo) return;
    if (!openInfo.el.isConnected || !openInfo.el.getClientRects().length) return void close(false); // report replaced or hidden
    e.preventDefault();
    e.stopImmediatePropagation();
    close(true);
  }, true);
  document.addEventListener('pointerdown', (e) => {
    if (!openInfo) return;
    const t = e.target as Element;
    if (openInfo.el.contains(t) || t.closest?.('.report-card-btn') === openInfo.button) return;
    close(false);
  }, true);
}

/** Wire the report's card buttons: tap or click opens the details; tap outside, Esc or Close dismisses them. */
export function bindReportCards(panel: HTMLElement) {
  bindGlobal();
  close(false);
  panel.querySelectorAll<HTMLButtonElement>('.report-card-btn').forEach((button) => {
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', () => {
      if (openInfo?.button === button) return void close(true);
      close(false);
      const id = button.dataset.reportCard!;
      const card: Card | undefined = FAMILY_BY_ID.get(id) ?? CARD_BY_ID.get(id);
      if (!card) return;
      const level = Number(button.dataset.level) || 1;
      const d = cardDescription(card, level);
      const fam = family(card);
      const el = document.createElement('section');
      el.className = 'report-card-info';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-labelledby', 'report-card-name');
      el.style.setProperty('--rc', fam ? FAMILY_COLOR[fam] : RARITY_COLOR[card.rarity]);
      el.innerHTML = `
        <span class="rci-icon">${cardIcon(card, 'cicon', cardLook(card, level))}</span>
        <div class="rci-body">
          <small class="rci-stamp">${esc(d.stamp)}</small>
          <h2 id="report-card-name" tabindex="-1">${esc(d.name)}</h2>
          ${levelled(card) ? stars(d.level) : ''}
          ${d.origin ? `<small class="rci-origin">${esc(d.origin)}</small>` : ''}
          <p>${esc(d.text)}</p>
        </div>
        <button type="button" class="rci-close" aria-label="Close card details">×</button>`;
      el.querySelector<HTMLButtonElement>('.rci-close')!.onclick = () => close(true);
      panel.append(el);
      openInfo = { el, button };
      button.setAttribute('aria-expanded', 'true');
      el.querySelector<HTMLElement>('h2')!.focus({ preventScroll: true });
    });
  });
}

/** The report is being replaced or hidden. */
export const closeReportCard = () => close(false);
