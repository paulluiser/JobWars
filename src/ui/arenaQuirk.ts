import { ARENA_NAMES, ARENA_QUIRKS, type ArenaId } from '../data/arenas';
import { ARENA_TRAITS } from '../data/arenaTraits';
import './arenaQuirk.css';

const SHEET = (id: string) => `${import.meta.env.BASE_URL}art/arena/${id}-interactions.png`;
/** Which 512 px cell of the 3 × 2 interactions atlas shows the feature best (default: the resting object). */
const ICON_CELL: Partial<Record<ArenaId, number>> = { downtown: 2 };
/** arenas without a painted interactions sheet */
const NO_SHEET = new Set<string>(['rail-yard']);

export const quirkOf = (id: ArenaId) => {
  const trait = ARENA_TRAITS[id];
  return trait ? { name: trait.name, description: trait.description }
    : ARENA_QUIRKS[id] ? { name: ARENA_NAMES[id], description: ARENA_QUIRKS[id]! } : undefined;
};

/** The quirk icon: a cell cropped from the arena's own feature atlas (crate, bale, meteor, …). */
export function quirkIconHtml(id: ArenaId, extra = '') {
  const cell = ICON_CELL[id] ?? 0;
  const style = NO_SHEET.has(id) ? '' :
    ` style="background-image:url('${SHEET(id)}');background-position:${cell % 3 * 50}% ${Math.floor(cell / 3) * 100}%"`;
  return `<span class="quirk-icon ${extra}"${style} aria-hidden="true">${NO_SHEET.has(id) ? '!' : ''}</span>`;
}

export function quirkBannerHtml(id: ArenaId) {
  const quirk = quirkOf(id);
  if (!quirk) return '';
  return `<div class="quirk-banner">${quirkIconHtml(id)}<div><b>${quirk.name}</b><span>${quirk.description}</span></div></div>`;
}

/**
 * The small round in-battle button with the quirk icon; tapping it shows the same description.
 * `arena()` answers the arena of the fight on screen, or undefined when no fight is showing.
 */
export function mountArenaQuirkButton(arena: () => ArenaId | undefined) {
  const hud = document.getElementById('hud');
  if (!hud) return;
  const root = document.createElement('div');
  root.className = 'arena-quirk';
  root.hidden = true;
  root.innerHTML = `<button type="button" aria-expanded="false" aria-label="Arena quirk"></button><div class="arena-quirk-pop" role="status" hidden></div>`;
  hud.append(root);
  const button = root.querySelector('button')!;
  const pop = root.querySelector<HTMLElement>('.arena-quirk-pop')!;
  let shown: ArenaId | undefined;
  const close = () => { pop.hidden = true; button.setAttribute('aria-expanded', 'false'); };
  button.onclick = (e) => {
    e.stopPropagation();
    pop.hidden = !pop.hidden;
    button.setAttribute('aria-expanded', String(!pop.hidden));
  };
  document.addEventListener('pointerdown', (e) => { if (!root.contains(e.target as Node)) close(); });
  const sync = () => {
    const id = arena();
    const quirk = id && quirkOf(id);
    root.hidden = !quirk;
    if (id === shown) return;
    shown = id;
    close();
    if (!id || !quirk) return;
    button.innerHTML = quirkIconHtml(id);
    button.title = quirk.name;
    pop.innerHTML = `<b>${quirk.name}</b><span>${quirk.description}</span>`;
  };
  window.setInterval(sync, 300);
  sync();
}
