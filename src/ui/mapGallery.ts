import { SELECTABLE_ARENAS, type ArenaId } from '../data/arenas';
import { arenaCoverUrl, loadSharedArt } from '../render/art';
import { quirkIconHtml, quirkOf } from './arenaQuirk';
import './mapGallery.css';

/** "All Maps": a grid of map covers; tapping one shows the painted arena, its name, quirk icon and quirk. */
export function showMapGallery(panel: HTMLElement, back: () => void) {
  void loadSharedArt();
  panel.classList.add('show', 'wide');
  const tiles = SELECTABLE_ARENAS.map(([id, name]) => `<button type="button" data-map="${id}" aria-pressed="false">
      <img src="${arenaCoverUrl(id)}" alt="" loading="lazy"><span>${quirkIconHtml(id)}<b>${name}</b></span></button>`).join('');
  panel.innerHTML = `<section class="map-gallery" aria-label="All maps">
    <header><button type="button" data-back>Back</button><h2>All Maps</h2><span>${SELECTABLE_ARENAS.length} arenas</span></header>
    <div class="map-grid">${tiles}</div>
    <div class="map-detail" role="dialog" aria-modal="true" aria-label="Map details" hidden>
      <img alt=""><div><button type="button" data-close aria-label="Close">×</button><div class="map-detail-text"></div></div>
    </div>
  </section>`;
  const root = panel.firstElementChild as HTMLElement;
  const detail = root.querySelector<HTMLElement>('.map-detail')!;
  const close = () => { detail.hidden = true; };
  const open = (id: ArenaId, name: string) => {
    const quirk = quirkOf(id);
    detail.querySelector('img')!.src = arenaCoverUrl(id);
    detail.querySelector('.map-detail-text')!.innerHTML = `<strong>${name}</strong>${quirk ? `<p>${quirkIconHtml(id)}<span><b>${quirk.name}</b>${quirk.description}</span></p>` : ''}`;
    detail.hidden = false;
    detail.querySelector<HTMLButtonElement>('[data-close]')!.focus();
  };
  panel.onclick = (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-back]')) return back();
    if (t.closest('[data-close]') || t === detail) return close();
    const tile = t.closest<HTMLElement>('[data-map]');
    if (tile) {
      const id = tile.dataset.map as ArenaId;
      open(id, SELECTABLE_ARENAS.find(([key]) => key === id)![1]);
    }
  };
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !detail.hidden) close(); });
  root.querySelector<HTMLButtonElement>('[data-map]')?.focus();
}
