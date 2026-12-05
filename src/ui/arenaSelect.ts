import { ARENA_COVER_EXPAND_MS, ARENA_COVER_HOLD_MS, ARENA_NAMES, ARENA_QUIRKS, SELECTABLE_ARENAS, type ArenaChoice, type ArenaId } from '../data/arenas';
import { ARENA_TRAITS } from '../data/arenaTraits';
import { arenaCoverUrl, loadSharedArt, warmArena } from '../render/art';
import { quirkBannerHtml } from './arenaQuirk';
import './arenaSelect.css';

const IDLE_SHUFFLE_MS = 180;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const arenaIndex = (id?: string) => SELECTABLE_ARENAS.findIndex(([key]) => key === id);

export function showArenaSelect(panel: HTMLElement, opts: {
  choose?: (choice: ArenaChoice) => void;
  back?: () => void;
  sound: (kind: 'tab' | 'go') => void;
  settled?: ArenaId;
  random?: boolean;
  done?: () => void;
}) {
  void loadSharedArt();
  panel.classList.add('show', 'wide');
  const priorIndex = arenaIndex(panel.querySelector<HTMLElement>('.arena-hero')?.dataset.preview);
  panel.innerHTML = `<section class="arena-select" aria-label="Arena selection">
    <header>${opts.back ? '<button type="button" data-back>Back</button>' : ''}
      <h2>Arena Select</h2><span role="status"></span></header>
    <div class="arena-hero"><img alt=""><div><strong></strong><small></small></div></div>
    <div class="arena-options">
      <button type="button" data-arena="auto" aria-pressed="true"><span class="arena-die" aria-hidden="true">?</span>Random</button>
      ${SELECTABLE_ARENAS.map(([id, name]) => `<button type="button" data-arena="${id}" aria-pressed="false"><img src="${arenaCoverUrl(id)}" alt="">${name}</button>`).join('')}
    </div>
    <footer>${opts.choose ? '<button type="button" class="primary" data-confirm>Lock arena</button>' : ''}</footer>
  </section>`;
  const scene = panel.firstElementChild as HTMLElement;
  const hero = scene.querySelector<HTMLImageElement>('.arena-hero img')!;
  const title = scene.querySelector<HTMLElement>('.arena-hero strong')!;
  const quirk = scene.querySelector<HTMLElement>('.arena-hero small')!;
  const status = scene.querySelector<HTMLElement>('[role=status]')!;
  const buttons = [...scene.querySelectorAll<HTMLButtonElement>('[data-arena]')];
  let choice: ArenaChoice = 'auto';
  let idleTimer = 0;
  let previewIndex = Math.max(0, priorIndex);
  const paint = (id: string, name: string, rolling = false) => {
    const art = arenaCoverUrl(id);
    hero.src = art;
    hero.parentElement!.dataset.preview = id;
    title.textContent = rolling ? '' : name;
    quirk.textContent = rolling ? `Random · ${SELECTABLE_ARENAS.length} arenas`
      : ARENA_TRAITS[id as ArenaId]?.description ?? ARENA_QUIRKS[id as ArenaId] ?? '';
    buttons.forEach((tile) => tile.classList.toggle('arena-rolling-tile', rolling && tile.dataset.arena === id));
  };
  const nextPreview = () => {
    const [id, name] = SELECTABLE_ARENAS[previewIndex];
    paint(id, name, true);
    previewIndex = (previewIndex + 1) % SELECTABLE_ARENAS.length;
  };
  const idlePreview = () => {
    nextPreview();
    if (reducedMotion()) return;
    idleTimer = window.setTimeout(function tick() {
      if (!scene.isConnected || choice !== 'auto' || reducedMotion()) return;
      nextPreview();
      idleTimer = window.setTimeout(tick, IDLE_SHUFFLE_MS);
    }, IDLE_SHUFFLE_MS);
  };
  status.textContent = opts.choose ? 'Choose the battlefield' : 'Waiting for the host';
  scene.querySelector('[data-back]')?.addEventListener('click', () => opts.back?.());
  const disable = () => buttons.forEach(button => { button.disabled = true; });

  if (opts.settled) {
    reveal(opts.settled);
  } else {
    idlePreview();
    if (!opts.choose) {
      disable();
      return;
    }
    for (const button of buttons) button.onclick = () => {
      window.clearTimeout(idleTimer);
      choice = button.dataset.arena as ArenaChoice;
      buttons.forEach(tile => tile.setAttribute('aria-pressed', String(tile === button)));
      if (choice === 'auto') idlePreview();
      else paint(choice, ARENA_NAMES[choice]);
      opts.sound('tab');
    };
    const confirm = scene.querySelector<HTMLButtonElement>('[data-confirm]')!;
    confirm.onclick = () => {
      window.clearTimeout(idleTimer);
      disable();
      confirm.disabled = true;
      opts.choose?.(choice);
    };
    buttons[0].focus();
  }

  function reveal(id: ArenaId) {
    const ready = warmArena(id, document.body.classList.contains('portrait') ? 'portrait' : 'landscape');
    disable();
    const motion = !reducedMotion();
    const rolling = opts.random && motion;
    let frame = 0;
    const roll = SELECTABLE_ARENAS.map((_, i) => SELECTABLE_ARENAS[(previewIndex + i) % SELECTABLE_ARENAS.length])
      .filter(([key]) => key !== id);
    function finish() {
      if (!scene.isConnected) return;
      paint(id, ARENA_NAMES[id]);
      scene.classList.remove('rolling');
      scene.classList.add('settled');
      buttons.find(tile => tile.dataset.arena === id)?.setAttribute('aria-pressed', 'true');
      buttons[0].setAttribute('aria-pressed', 'false');
      status.textContent = 'Arena locked';
      opts.sound('go');
      transitionCover(panel, scene, hero, id, motion);
      window.setTimeout(async () => {
        if (opts.done) {
          // Let the painted arena load under the cover without blocking indefinitely.
          await Promise.race([ready, new Promise(resolve => window.setTimeout(resolve, 900))]);
          if (scene.isConnected) opts.done();
        }
      }, ARENA_COVER_HOLD_MS + (motion ? ARENA_COVER_EXPAND_MS : 0));
    }
    function tick() {
      if (!scene.isConnected) return;
      if (frame >= roll.length) return finish();
      const [next, name] = roll[frame];
      paint(next, name, true);
      if (frame % 2 === 0 || frame >= roll.length - 3) opts.sound('tab');
      const progress = frame++ / Math.max(1, roll.length - 1);
      window.setTimeout(tick, 24 + 72 * progress ** 3);
    }
    if (rolling) {
      scene.classList.add('rolling');
      status.textContent = 'Rolling arenas';
      tick();
    } else finish();
  }
}

function transitionCover(panel: HTMLElement, scene: HTMLElement, hero: HTMLImageElement, id: ArenaId, motion: boolean) {
  const frame = hero.getBoundingClientRect();
  const cover = document.createElement('div');
  cover.className = 'arena-cover-transition';
  cover.setAttribute('aria-hidden', 'true');
  const image = document.createElement('img');
  image.src = hero.src;
  image.alt = '';
  const title = document.createElement('strong');
  title.textContent = ARENA_NAMES[id];
  cover.append(image, title);
  // the quirk banner holds with the cover for the whole 4 s reveal
  cover.insertAdjacentHTML('beforeend', quirkBannerHtml(id));
  document.body.append(cover);
  if (motion) cover.animate([
    { top: `${frame.top}px`, left: `${frame.left}px`, width: `${frame.width}px`, height: `${frame.height}px`, borderRadius: '10px' },
    { top: '0px', left: '0px', width: '100vw', height: '100dvh', borderRadius: '0px' },
  ], { duration: ARENA_COVER_EXPAND_MS, easing: 'cubic-bezier(.2,.7,.25,1)' });
  const observer = new MutationObserver(() => {
    if (!scene.isConnected || !panel.classList.contains('show')) fade();
  });
  const fallback = window.setTimeout(fade, ARENA_COVER_HOLD_MS + ARENA_COVER_EXPAND_MS + 1400);
  function fade() {
    observer.disconnect();
    window.clearTimeout(fallback);
    if (!motion) return cover.remove();
    cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: 'forwards' }).onfinish = () => cover.remove();
  }
  observer.observe(panel, { attributes: true, attributeFilter: ['class'], childList: true });
}
