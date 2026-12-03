import type { FighterDef, Role } from '../sim/types';
import { TIERS, tierOf, type Tier } from './tiers';

/**
 * The roster header shared by every picker: "Roster · N fighters" and one filter pill. The pill opens
 * a small popover with a Tier group and a Role group; choices apply at once and combine.
 * Tiles opt in with `data-fighter="<id>"`; the component only toggles their `hidden` attribute.
 */
export interface RosterFilter { tier: Tier | 'all'; role: Role | 'all' }

export const ROLE_ORDER: readonly Role[] = ['Tank', 'Fighter', 'Assassin', 'Mage', 'Marksman', 'Support', 'Controller'];
export const emptyFilter = (): RosterFilter => ({ tier: 'all', role: 'all' });

export const matchesFilter = (fighter: FighterDef, filter: RosterFilter) =>
  (filter.tier === 'all' || tierOf(fighter) === filter.tier) && (filter.role === 'all' || fighter.role === filter.role);

const pillLabel = (filter: RosterFilter) => {
  const parts = [filter.tier === 'all' ? '' : `${filter.tier} tier`, filter.role === 'all' ? '' : filter.role].filter(Boolean);
  return parts.length === 2 ? `${filter.tier} · ${filter.role}` : parts[0] ?? 'All fighters';
};

const countLabel = (shown: number, total: number) => (shown === total ? `${total} fighters` : `${shown} of ${total}`);

let uid = 0;

/** header markup; `fighters` decides which tier and role options exist */
export function filterBarHtml(fighters: readonly FighterDef[], filter: RosterFilter, title = 'Roster') {
  const id = `roster-filter-${++uid}`;
  const tiers = TIERS.filter((tier) => fighters.some((fighter) => tierOf(fighter) === tier));
  const roles = ROLE_ORDER.filter((role) => fighters.some((fighter) => fighter.role === role));
  const shown = fighters.filter((fighter) => matchesFilter(fighter, filter)).length;
  const option = (group: 'tier' | 'role', value: string, label: string) =>
    `<button type="button" class="rf-option${group === 'tier' && value !== 'all' ? ' tier-opt' : ''}" data-f${group}="${value}" aria-pressed="${filter[group] === value}">${group === 'tier' && value !== 'all' ? `<b class="tier-mark tier-${value.toLowerCase()}">${label}</b>` : label}</button>`;
  const active = filter.tier !== 'all' || filter.role !== 'all';
  return `<div class="roster-filter" data-roster-filter>
    <h3 class="rf-title">${title} <small data-rf-count>${countLabel(shown, fighters.length)}</small></h3>
    <button type="button" class="rf-pill${active ? ' active' : ''}" aria-haspopup="true" aria-expanded="false" aria-controls="${id}">
      <span data-rf-label>${pillLabel(filter)}</span><i aria-hidden="true">▾</i></button>
    <div class="rf-pop" id="${id}" role="group" aria-label="Filter the roster" hidden>
      ${tiers.length > 1 ? `<div class="rf-group" role="group" aria-label="Tier"><span class="rf-head">Tier</span>
        <div class="rf-options">${option('tier', 'all', 'All')}${tiers.map((tier) => option('tier', tier, tier)).join('')}</div></div>` : ''}
      ${roles.length > 1 ? `<div class="rf-group" role="group" aria-label="Role"><span class="rf-head">Role</span>
        <div class="rf-options">${option('role', 'all', 'All')}${roles.map((role) => option('role', role, role)).join('')}</div></div>` : ''}
      <button type="button" class="rf-reset" data-freset ${active ? '' : 'hidden'}>Reset filters</button>
    </div>
  </div>`;
}

export function rosterScrollCueHtml() {
  return '<div class="roster-scroll-footer"><button type="button" class="roster-scroll-cue" hidden>More fighters <span aria-hidden="true">↓</span></button></div>';
}

/**
 * Wire one header to its grid. `onChange` runs after the tiles are filtered (to scroll or save state).
 * Returns `apply`, for callers that re-render tiles and need the current filter re-applied.
 */
export function bindFilterBar(bar: HTMLElement, grid: HTMLElement, fighters: readonly FighterDef[], filter: RosterFilter, onChange?: () => void) {
  const pill = bar.querySelector<HTMLButtonElement>('.rf-pill')!;
  const pop = bar.querySelector<HTMLElement>('.rf-pop')!;
  const byId = new Map(fighters.map((fighter) => [fighter.id, fighter]));
  const cue = grid.nextElementSibling?.querySelector<HTMLButtonElement>('.roster-scroll-cue');
  const syncCue = () => {
    if (cue) cue.hidden = grid.scrollHeight - grid.scrollTop - grid.clientHeight <= 2;
  };
  if (cue) {
    grid.addEventListener('scroll', syncCue, { passive: true });
    cue.onclick = () => {
      grid.scrollBy({ top: Math.max(1, grid.clientHeight * .8), behavior: 'instant' });
      syncCue();
      if (cue.hidden && document.activeElement === cue) grid.focus({ preventScroll: true });
    };
    const observer = new ResizeObserver(() => {
      if (grid.isConnected) syncCue();
      else observer.disconnect();
    });
    observer.observe(grid);
  }

  const apply = () => {
    let shown = 0;
    for (const tile of grid.querySelectorAll<HTMLElement>('[data-fighter]')) {
      const fighter = byId.get(tile.dataset.fighter!);
      const visible = !!fighter && matchesFilter(fighter, filter);
      tile.hidden = !visible;
      if (visible) shown++;
    }
    const active = filter.tier !== 'all' || filter.role !== 'all';
    bar.querySelector('[data-rf-count]')!.textContent = countLabel(shown, fighters.length);
    bar.querySelector('[data-rf-label]')!.textContent = pillLabel(filter);
    pill.classList.toggle('active', active);
    bar.querySelector<HTMLElement>('[data-freset]')!.hidden = !active;
    for (const button of pop.querySelectorAll<HTMLButtonElement>('[data-ftier]')) button.setAttribute('aria-pressed', String(button.dataset.ftier === filter.tier));
    for (const button of pop.querySelectorAll<HTMLButtonElement>('[data-frole]')) button.setAttribute('aria-pressed', String(button.dataset.frole === filter.role));
    let empty = grid.querySelector<HTMLElement>('.rf-empty');
    if (!shown && !empty) {
      empty = document.createElement('p');
      empty.className = 'rf-empty';
      empty.innerHTML = 'No fighters match these filters. <button type="button" data-freset>Reset filters</button>';
      grid.append(empty);
    } else if (shown && empty) empty.remove();
    syncCue();
  };

  const close = (focusPill = false) => {
    if (pop.hidden) return;
    pop.hidden = true;
    pill.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', escape, true);
    removeEventListener('resize', reposition);
    if (focusPill) pill.focus({ preventScroll: true });
  };
  const reposition = () => { if (!pop.hidden) place(); };
  const outside = (event: Event) => { if (!bar.contains(event.target as Node)) close(); };
  const escape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    event.preventDefault();
    close(true);
  };
  /** fixed to the screen so the roster panel never clips it: below the pill, or above when that has more room */
  const place = () => {
    Object.assign(pop.style, { position: 'fixed', top: '0px', left: '0px', right: 'auto', maxHeight: '' });
    const origin = pop.getBoundingClientRect(); // the containing block may not be the viewport
    const anchor = pill.getBoundingClientRect();
    const gap = 6, edge = 8;
    const below = innerHeight - anchor.bottom - gap - edge, above = anchor.top - gap - edge;
    const height = pop.offsetHeight;
    const up = height > below && above > below;
    const room = up ? above : below;
    pop.style.maxHeight = height > room ? `${Math.max(120, room)}px` : '';
    const top = up ? anchor.top - gap - Math.min(height, room) : anchor.bottom + gap;
    const left = Math.max(edge, Math.min(anchor.right - pop.offsetWidth, innerWidth - pop.offsetWidth - edge));
    pop.style.top = `${top - origin.top}px`;
    pop.style.left = `${left - origin.left}px`;
  };
  const open = () => {
    pop.hidden = false;
    place();
    pill.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    addEventListener('resize', reposition);
    (pop.querySelector<HTMLElement>('[aria-pressed="true"]') ?? pop.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  };

  const reset = () => {
    filter.tier = 'all';
    filter.role = 'all';
    apply();
    onChange?.();
  };

  pill.onclick = (event) => {
    event.stopPropagation();
    if (pop.hidden) open();
    else close();
  };
  pop.onclick = (event) => {
    event.stopPropagation();
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button) return;
    if (button.dataset.ftier) filter.tier = button.dataset.ftier as RosterFilter['tier'];
    else if (button.dataset.frole) filter.role = button.dataset.frole as RosterFilter['role'];
    else if (button.dataset.freset !== undefined) return reset();
    apply();
    grid.scrollTop = 0;
    syncCue();
    onChange?.();
  };
  grid.addEventListener('click', (event) => {
    if ((event.target as HTMLElement).closest('.rf-empty [data-freset]')) {
      event.stopPropagation();
      reset();
    }
  });
  apply();
  return apply;
}
