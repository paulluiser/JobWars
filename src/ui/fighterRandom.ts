import type { FighterDef } from '../sim/types';
import { face } from './face';
import { icon } from './icons';

export const randomFighterTile = (disabled = false) =>
  `<button type="button" class="badge mini random-fighter-tile" aria-pressed="false" ${disabled ? 'disabled' : ''}>
    <span class="random-fighter-dice" aria-hidden="true">${icon('random')}</span><span class="bname">Random</span>
  </button>`;
export const randomFighterLock = '<button type="button" class="primary big random-fighter-lock" hidden>Lock fighter</button>';

const running = new WeakMap<HTMLElement, () => void>();

export function startFighterRandom(panel: HTMLElement, available: () => FighterDef[], portrait: () => HTMLElement | null, lock: (fighter: FighterDef) => void) {
  if (running.has(panel)) {
    running.get(panel)?.();
    return;
  }
  let pool = available();
  if (!pool.length || !portrait()) return;
  const surface = panel.firstElementChild?.classList[0];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = document.createElement('span');
  layer.className = 'random-fighter-inline';
  const art = document.createElement('span');
  art.setAttribute('aria-hidden', 'true');
  const name = document.createElement('strong');
  name.setAttribute('role', 'status');
  name.textContent = 'Random';
  layer.append(art, name);
  let frame = Math.floor(Math.random() * pool.length);
  let revision = 0;
  let clock = 0;
  let settling = false;
  const paint = (fighter: FighterDef) => {
    const version = ++revision;
    const view = document.createElement('span');
    view.innerHTML = face(fighter, 'bust');
    const image = view.querySelector('img');
    const place = () => {
      if (revision === version && layer.isConnected) art.replaceChildren(...view.childNodes);
    };
    if (image) void image.decode().then(place, () => {});
    else place();
  };
  const attach = () => {
    const tile = panel.querySelector<HTMLButtonElement>('.random-fighter-tile:enabled');
    const confirm = panel.querySelector<HTMLButtonElement>('.random-fighter-lock');
    const target = portrait();
    if (!tile || !confirm || !target || panel.firstElementChild?.classList[0] !== surface || !panel.classList.contains('show')) {
      stop();
      return false;
    }
    if (layer.parentElement !== target) {
      for (const card of panel.querySelectorAll<HTMLDetailsElement>('.showdown-card[open]')) card.open = false;
      panel.querySelector<HTMLElement>('.showdown-desktop-info:popover-open')?.hidePopover();
      target.append(layer);
    }
    tile.setAttribute('aria-pressed', 'true');
    confirm.hidden = false;
    confirm.disabled = settling;
    confirm.onclick = settle;
    return true;
  };
  const stop = () => {
    revision++;
    clearTimeout(clock);
    observer.disconnect();
    panel.removeEventListener('click', cancelOnPick, true);
    layer.remove();
    const tile = panel.querySelector('.random-fighter-tile');
    tile?.setAttribute('aria-pressed', 'false');
    const confirm = panel.querySelector<HTMLButtonElement>('.random-fighter-lock');
    if (confirm) {
      confirm.hidden = true;
      confirm.onclick = null;
    }
    running.delete(panel);
  };
  const cancelOnPick = (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest('[data-fighter],[data-mode],[data-slot],[data-sel=swap],[data-sel=tclear],[data-sel=back],[data-sel=go],[data-m=ready],[data-m=play],[data-m=leave],[data-m=map]')) stop();
  };
  const next = () => {
    if (!attach()) return;
    pool = available();
    if (!pool.length) return stop();
    paint(pool[frame++ % pool.length]);
    if (!reduced) clock = window.setTimeout(next, 180);
  };
  function settle() {
    const choices = available();
    if (!choices.length || settling) return;
    settling = true;
    clearTimeout(clock);
    const fighter = choices[Math.floor(Math.random() * choices.length)];
    paint(fighter);
    name.textContent = fighter.displayName;
    layer.classList.add('locked');
    attach();
    clock = window.setTimeout(() => {
      const valid = available().includes(fighter);
      stop();
      if (valid) lock(fighter);
    }, reduced ? 100 : 520);
  }
  const observer = new MutationObserver(() => { attach(); });
  // Observe picker rebuilds, which can happen while an online opponent edits their own lineup.
  observer.observe(panel, { childList: true, attributes: true, attributeFilter: ['class'] });
  panel.addEventListener('click', cancelOnPick, true);
  running.set(panel, stop);
  next();
}

export function randomSpotlight(panel: HTMLElement) {
  return panel.querySelector<HTMLElement>('.fighter-profile .spotlight, .fighter-profile.picker-empty');
}
