import { OFFLINE_SPEEDS, nextOfflineSpeed, type OfflineSpeed } from './render/playback';
import { Game } from './game';
import { ROSTER, byId } from './data/roster';
import { charArt, combatIconUrl } from './render/art';
import { portraitHeightFor, type Layout } from './render/scene';
import { renderSettings, type SettingsView } from './ui/menu';
import { icon, type IconName } from './ui/icons';
import { mountArenaQuirkButton } from './ui/arenaQuirk';
import './ui/system.css'; // last: the shared screen frame overrides the feature sheets

import { setDevMode, tryDevCode } from './dev/devMode';
const game = new Game();
const stage = document.getElementById('stage')!;
const panelEl = document.getElementById('panel')!;
// in battle: a round button with the arena quirk icon (only while a fight is on screen)
mountArenaQuirkButton(() => game.sim && !document.body.classList.contains('selecting') && !panelEl.classList.contains('show')
  ? game.sim.opts.arena : undefined);

// ---- layout: auto follows the window shape; portrait can be forced for recording vertical clips ----
type LayoutMode = SettingsView['layout'];
const MODES: LayoutMode[] = ['auto', 'portrait', 'landscape'];
const urlLayout = new URLSearchParams(location.search).get('layout') as LayoutMode | null;
let layoutMode: LayoutMode = urlLayout && MODES.includes(urlLayout) ? urlLayout : 'auto';
try {
  const saved = localStorage.getItem('layoutMode') as LayoutMode | null;
  if (!urlLayout && saved && MODES.includes(saved)) layoutMode = saved;
  game.sfx.setMuted(localStorage.getItem('soundMuted') === '1');
  game.juice.enabled = localStorage.getItem('combatEffects') !== 'off';
  const savedSpeed = Number(localStorage.getItem('offlineSpeed')) as OfflineSpeed;
  if (OFFLINE_SPEEDS.includes(savedSpeed)) game.speed = savedSpeed;
} catch {}

function resolveLayout(): Layout {
  if (game.recordingMatch) return 'portrait';
  if (layoutMode !== 'auto') return layoutMode;
  return window.innerWidth < window.innerHeight ? 'portrait' : 'landscape';
}

function portraitH() {
  return game.recordingMatch ? 1920 : portraitHeightFor(window.innerWidth, window.innerHeight);
}

function applyLayout() {
  const l = resolveLayout();
  document.body.classList.toggle('portrait', l === 'portrait');
  // portrait stage takes the device's real shape (9:16 .. ~9:19.5) so phones have no dead strip
  const h = portraitH();
  stage.style.setProperty('--ph', String(h));
  if (game.scene.app) game.scene.setLayout(l, h);
}
window.addEventListener('resize', applyLayout);

function fightUtility(el: HTMLElement, glyph: IconName, label: string) {
  el.innerHTML = `<span class="fight-utility">${icon(glyph)}<span>${label}</span></span>`;
}

function setBtn(act: string, label: string) {
  const b = document.querySelector<HTMLButtonElement>(`#controls [data-act="${act}"]`);
  if (!b) return;
  if (act === 'pause') fightUtility(b, game.paused ? 'play' : 'pause', label);
  else b.textContent = label;
}

const CUTSCENES = ['full', 'short', 'off'] as const;

function setPreference(key: keyof SettingsView, value: string) {
  let storageKey: string;
  let stored = value;
  switch (key) {
    case 'sound':
      game.sfx.init();
      game.sfx.setMuted(value === 'off');
      storageKey = 'soundMuted';
      stored = game.sfx.muted ? '1' : '0';
      break;
    case 'juice':
      game.juice.enabled = value === 'on';
      storageKey = 'combatEffects';
      break;
    case 'cutscene':
      game.cutMode = value as SettingsView['cutscene'];
      storageKey = 'cutsceneMode';
      break;
    case 'speed': {
      const speed = Number(value) as OfflineSpeed;
      if (!OFFLINE_SPEEDS.includes(speed)) return;
      game.speed = speed;
      setBtn('speed', `${speed}×`);
      storageKey = 'offlineSpeed';
      break;
    }
    case 'layout':
      layoutMode = value as LayoutMode;
      applyLayout();
      storageKey = 'layoutMode';
      break;
    case 'details':
      game.cardDetails = value === 'detailed';
      storageKey = 'detailMode';
      break;
  }
  try { localStorage.setItem(storageKey, stored); } catch {}
  for (const option of panelEl.querySelectorAll<HTMLButtonElement>(`button[data-pref="${key}"]`)) {
    option.setAttribute('aria-pressed', String(option.dataset.v === value));
  }
}

function act(name: string, el?: HTMLElement | null) {
  if (game.recordingMatch) return;
  switch (name) {
    case 'share':
      if (game.manualBattle) break;
      game.sfx.share();
      void game.share(el ?? document.querySelector<HTMLElement>('#controls [data-act="share"]'));
      break;
    case 'devcode': {
      const input = panelEl.querySelector<HTMLInputElement>('#dev-code');
      if (input && tryDevCode(input.value)) act('settings');
      else if (input) { input.value = ''; input.placeholder = 'wrong code'; }
      break;
    }
    case 'devoff':
      setDevMode(false);
      act('settings');
      break;
    case 'devexport':
      void game.exportVideo(applyLayout);
      break;
    case 'skipreplay':
      game.endReplay();
      break;
    case 'new':
      if (game.spec.kind === 'pvp') break; // a PvP rematch goes through both players
      if (game.spec.kind === 'story') game.storyRetry();
      else game.start(game.randomSeed());
      break;
    case 'replay':
      if (game.manualBattle) break;
      if (game.spec.kind === 'pvp' || game.spec.kind === 'story') break;
      game.start(game.seed);
      break;
    case 'select':
      // back to wherever this match was set up (CPU select, bracket, Story level)
      game.backToSetup();
      break;
    case 'menu':
      game.showMenu();
      break;
    case 'settings':
      renderSettings(panelEl, {
        sound: game.sfx.muted ? 'off' : 'on',
        juice: game.juice.enabled ? 'on' : 'off',
        cutscene: game.cutMode,
        speed: String(game.speed),
        layout: layoutMode,
        details: game.cardDetails ? 'detailed' : 'simple',
      }, () => {
        game.showMenu();
        panelEl.querySelector<HTMLButtonElement>('[data-act=settings]')?.focus();
      });
      break;
    case 'buffs':
      game.toggleBuffs();
      break;
    case 'storynext':
      game.storyNext();
      break;
    case 'storyretry':
      game.storyRetry();
      break;
    case 'storymap':
      game.showStory();
      break;
    case 'pvpchat':
      if (el instanceof HTMLButtonElement) game.chat.togglePanel(el);
      break;
    case 'pvprematch':
      game.pvpRematch();
      break;
    case 'pvpleave':
      game.pvpLeave();
      break;
    case 'bracket':
      game.showBracket();
      break;
    case 'cutscene':
      setPreference('cutscene', CUTSCENES[(CUTSCENES.indexOf(game.cutMode) + 1) % CUTSCENES.length]);
      break;
    case 'pause':
      if (game.synchronizedPvp) break;
      game.paused = !game.paused;
      setBtn('pause', game.paused ? 'Resume' : 'Pause');
      break;
    case 'speed':
      if (game.canSetOfflineSpeed) setPreference('speed', String(nextOfflineSpeed(game.speed)));
      break;
    case 'juice':
      setPreference('juice', game.juice.enabled ? 'off' : 'on');
      break;
    case 'layout':
      setPreference('layout', MODES[(MODES.indexOf(layoutMode) + 1) % MODES.length]);
      break;
    case 'sound':
      setPreference('sound', game.sfx.muted ? 'on' : 'off');
      break;
  }
}

panelEl.addEventListener('change', (e) => {
  const select = e.target;
  if (select instanceof HTMLSelectElement && select.dataset.pref) {
    setPreference(select.dataset.pref as keyof SettingsView, select.value);
  }
});

document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  // every button clicks; mode tabs, Fight/Watch, Back and hero / card picks get their own sounds
  const b = t.closest('button');
  if (b) {
    game.sfx.init();
    game.sfx.ui(b.matches('[data-sel="go"], [data-b="watch"], [data-b="again"], [data-m="ready"], [data-m="play"]') ? 'go'
      : b.matches('[data-back], [data-sel="back"], [data-m="leave"], .back, .dr-back') ? 'back'
      : b.matches('[data-fighter], [data-pick], [data-card], [data-slot]') ? 'pick'
      : b.matches('[data-mode], [data-tformat], [data-tsize]') ? 'tab' : 'click');
  }
  const pref = t.closest<HTMLButtonElement>('button[data-pref]');
  if (pref && panelEl.contains(pref)) setPreference(pref.dataset.pref as keyof SettingsView, pref.dataset.v!);
  const el = t.closest<HTMLElement>('[data-act]');
  if (el) act(el.dataset.act!, el);
});

document.addEventListener('keyup', (e) => { game.manualKey(e, false); });
document.addEventListener('keydown', (e) => {
  if (stage.inert || game.recordingMatch) return;
  if (game.chat?.open) {
    if (e.code === 'Escape') {
      e.preventDefault();
      game.chat.close();
    }
    return;
  }
  if ((e.target as HTMLElement).closest('input, textarea, select')) return;
  if (e.code === 'Escape' && game.hud.dismissDetails()) { e.preventDefault(); return; }
  if ((e.code === 'Enter' || e.code === 'Space') && (e.target as HTMLElement).closest('#hud button')) return;
  if (game.manualKey(e, true)) { e.preventDefault(); return; }
  if (e.repeat) return;
  if (game.manualBattle && e.code === 'Space') return;
  if ((e.code === 'Enter' || e.code === 'Space') && (e.target as HTMLElement).closest('button, summary')) return;
  const map: Record<string, string> = { KeyR: 'new', KeyT: 'replay', Space: 'pause', KeyS: 'speed', KeyJ: 'juice', KeyM: 'sound', KeyL: 'layout', KeyC: 'cutscene', KeyF: 'select', KeyK: 'share', KeyB: 'buffs', Escape: 'menu' };
  if (e.code === 'Escape' && game.draft.open) return;
  if (e.code === 'Escape' && game.started && !game.sim.over) {
    // Esc mid-fight closes the card panel rather than quitting
    e.preventDefault();
    act(game.manualBattle ? game.synchronizedPvp ? 'menu' : 'pause' : 'buffs');
    return;
  }
  if (game.replaying && (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space')) {
    e.preventDefault();
    act('skipreplay');
    return;
  }
  if (e.code === 'Enter' && game.selecting) {
    e.preventDefault();
    document.querySelector<HTMLButtonElement>('[data-sel="go"], [data-b="watch"], [data-b="again"]')?.click();
    return;
  }
  const a = map[e.code];
  if (!a) return;
  e.preventDefault();
  act(a);
});

const boot = document.getElementById('boot');
const SKILL_SPOTLIGHT_MS = 4_000;
const spotlightKinds = ['passive', 'active', 'special'] as const;
const bootDuration = SKILL_SPOTLIGHT_MS * spotlightKinds.length;

function showBootSpotlight() {
  const spotlight = boot?.querySelector<HTMLElement>('.boot-spotlight');
  if (!spotlight) return;
  let previous: string | null = null;
  try { previous = sessionStorage.getItem('bootSpotlightFighter'); } catch {}
  const candidates = ROSTER.filter(fighter => fighter.id !== previous && charArt(fighter.id)?.bustUrl
    && spotlightKinds.every(kind => combatIconUrl(fighter.id, kind)));
  const fighter = candidates[Math.floor(Math.random() * candidates.length)] ?? byId('chef')!;
  try { sessionStorage.setItem('bootSpotlightFighter', fighter.id); } catch {}
  const bust = new Image();
  bust.alt = '';
  bust.fetchPriority = 'high';
  bust.src = charArt(fighter.id)?.bustUrl ?? `${import.meta.env.BASE_URL}art/chef/redo-bust.png`;
  spotlight.querySelector('.boot-portrait')!.replaceChildren(bust);
  spotlight.querySelector('.boot-name')!.textContent = fighter.displayName;
  spotlight.querySelector('.boot-job')!.textContent = fighter.name;
  const skills = spotlight.querySelector('.boot-skills')!;
  const cards = spotlightKinds.map((kind, index) => {
    const card = document.createElement('article');
    card.className = 'boot-skill';
    card.hidden = index !== 0;
    const image = new Image(40, 40);
    image.alt = '';
    image.decoding = 'async';
    image.src = combatIconUrl(fighter.id, kind) ?? `${import.meta.env.BASE_URL}art/${fighter.id}/sr2-${kind}-icon.png`;
    const tag = document.createElement('span');
    tag.className = 'boot-kind';
    tag.textContent = kind;
    const name = document.createElement('h3');
    name.textContent = fighter[kind].name;
    const description = document.createElement('p');
    description.textContent = fighter[kind].simple;
    const copy = document.createElement('div');
    copy.append(tag, name, description);
    card.append(image, copy);
    return card;
  });
  skills.replaceChildren(...cards);
  spotlight.hidden = false;
  boot?.classList.add('has-spotlight');
  return cards.slice(1).map((card, index) => window.setTimeout(() => {
    cards[index].hidden = true;
    card.hidden = false;
  }, SKILL_SPOTLIGHT_MS * (index + 1)));
}

let skillTimers: number[] = [];
let progressTimer: number | undefined;

function startBootSpotlight() {
  skillTimers = showBootSpotlight() ?? [];
  const spotlightStarted = performance.now();
  progressTimer = window.setInterval(() => {
    const elapsed = Math.min(1, (performance.now() - spotlightStarted) / bootDuration);
    setProgress(0.96 * elapsed);
  }, 125);
  return new Promise<void>(resolve => window.setTimeout(resolve, bootDuration));
}

const fill = boot?.querySelector<HTMLElement>('.fill');
const pct = boot?.querySelector<HTMLElement>('.pct');
const what = boot?.querySelector<HTMLElement>('.what');
const setProgress = (p: number) => {
  const v = Math.round(Math.min(1, p) * 100);
  if (fill) fill.style.width = `${v}%`;
  if (pct) pct.textContent = `${v}%`;
};
// Animate between screens while keeping updates to the current screen still.
let previousScreen: string | null = null;
new MutationObserver(() => {
  const screen = panelEl.firstElementChild;
  const nextScreen = screen?.classList.item(0) ?? null;
  if (screen && nextScreen !== previousScreen) screen.classList.add('p-enter');
  previousScreen = nextScreen;
}).observe(panelEl, { childList: true });

applyLayout();
game
  .init(stage, resolveLayout(), portraitH(), startBootSpotlight)
  .then(() => {
    setBtn('pause', 'Pause');
    setBtn('speed', `${game.speed}×`);
    const cards = stage.querySelector<HTMLElement>('#controls .cards-btn');
    const more = stage.querySelector<HTMLElement>('#controls .fight-more summary');
    if (cards) fightUtility(cards, 'cards', 'Cards');
    if (more) fightUtility(more, 'more', 'More');
    applyLayout();
    window.clearInterval(progressTimer);
    setProgress(1);
    window.setTimeout(() => {
      boot?.classList.add('done');
      stage.inert = false;
      window.setTimeout(() => boot?.remove(), 400);
    }, 150);
  })
  .catch((err) => {
    window.clearInterval(progressTimer);
    skillTimers.forEach(timer => window.clearTimeout(timer));
    console.error(err);
    if (what) what.textContent = 'Couldn’t load Job Wars. Reload to try again.';
    if (pct) pct.textContent = '';
  });

// debug handle for testing in the browser console
(window as any).game = game;
