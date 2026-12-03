import { Game } from './game';
import { portraitHeightFor, type Layout } from './render/scene';
import { onArtProgress } from './render/art';
import { renderSettings, type SettingsView } from './ui/menu';
import { icon, type IconName } from './ui/icons';
import { startAuth, onAccountChange, authReady, authUser, supabase } from './auth/client';
import { startStorySync } from './auth/storySync';
import { onRatingChange, startRating } from './auth/rating';
import { showAccount } from './auth/ui';
import './ui/system.css'; // last: the shared screen frame overrides the feature sheets

const game = new Game();
const stage = document.getElementById('stage')!;
const panelEl = document.getElementById('panel')!;
let guestPromptSeen = false;
try { guestPromptSeen = localStorage.getItem('jobwars:guestPromptSeen') === '1'; } catch {}
let guestPrompt: HTMLDialogElement | null = null;
function maybeShowGuestPrompt() {
  if (guestPromptSeen || !supabase || !authReady || authUser || game.title?.open || !panelEl.firstElementChild?.classList.contains('menu')) return;
  if (!guestPrompt) {
    guestPrompt = document.createElement('dialog');
    guestPrompt.className = 'guest-prompt';
    guestPrompt.setAttribute('aria-labelledby', 'guest-prompt-title');
    guestPrompt.setAttribute('aria-describedby', 'guest-prompt-copy');
    guestPrompt.innerHTML = `<h2 id="guest-prompt-title">Playing as a guest</h2>
      <p id="guest-prompt-copy">Play now without an account. Sign in when you want to sync story progress and play ranked matches.</p>
      <div class="guest-prompt-actions">
        <button class="primary" data-guest="signin" autofocus>Sign in</button>
        <button data-guest="continue">Continue as guest</button>
      </div>`;
    guestPrompt.addEventListener('click', (event) => {
      const action = (event.target as HTMLElement).closest<HTMLElement>('[data-guest]')?.dataset.guest;
      if (!action) return;
      guestPrompt?.close();
      if (action === 'signin') showAccount(panelEl, () => game.showMenu());
    });
    guestPrompt.addEventListener('close', () => {
      guestPromptSeen = true;
      try { localStorage.setItem('jobwars:guestPromptSeen', '1'); } catch {}
    });
    document.body.appendChild(guestPrompt);
  }
  if (!guestPrompt.open) guestPrompt.showModal();
}
const authReturn = new URLSearchParams(location.search).has('code') ||
  new URLSearchParams(location.search).has('error') || new URLSearchParams(location.hash.slice(1)).has('error');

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
} catch {}

function resolveLayout(): Layout {
  if (layoutMode !== 'auto') return layoutMode;
  return window.innerWidth < window.innerHeight ? 'portrait' : 'landscape';
}

function portraitH() {
  return portraitHeightFor(window.innerWidth, window.innerHeight);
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
  switch (name) {
    case 'share':
      if (game.manualBattle) break;
      game.sfx.share();
      void game.share(el ?? document.querySelector<HTMLElement>('#controls [data-act="share"]'));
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
        layout: layoutMode,
        details: game.cardDetails ? 'detailed' : 'simple',
      }, () => {
        game.showMenu();
        panelEl.querySelector<HTMLButtonElement>('[data-act=settings]')?.focus();
      });
      break;
    case 'account':
      showAccount(panelEl, () => game.showMenu());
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
      if (game.manualBattle) break;
      if (game.synchronizedPvp) break;
      game.speed = game.speed === 1 ? 2 : 1;
      setBtn('speed', `${game.speed}×`);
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
  // every button clicks; mode tabs and Fight/Watch get their own sounds
  const b = t.closest('button');
  if (b) {
    game.sfx.init();
    game.sfx.ui(b.matches('[data-sel="go"], [data-b="watch"], [data-b="again"]') ? 'go' : b.matches('[data-mode], [data-tformat], [data-tsize]') ? 'tab' : 'click');
  }
  const pref = t.closest<HTMLButtonElement>('button[data-pref]');
  if (pref && panelEl.contains(pref)) setPreference(pref.dataset.pref as keyof SettingsView, pref.dataset.v!);
  const el = t.closest<HTMLElement>('[data-act]');
  if (el) act(el.dataset.act!, el);
});

document.addEventListener('keyup', (e) => { game.manualKey(e, false); });
document.addEventListener('keydown', (e) => {
  if (guestPrompt?.open) return;
  if (game.chat?.open) {
    if (e.code === 'Escape') {
      e.preventDefault();
      game.chat.close();
    }
    return;
  }
  if ((e.target as HTMLElement).closest('input, textarea, select')) return;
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
const fill = boot?.querySelector<HTMLElement>('.fill');
const pct = boot?.querySelector<HTMLElement>('.pct');
const what = boot?.querySelector<HTMLElement>('.what');
const setProgress = (p: number) => {
  const v = Math.round(Math.min(1, p) * 100);
  if (fill) fill.style.width = `${v}%`;
  if (pct) pct.textContent = `${v}%`;
};
onArtProgress((p) => setProgress(0.08 + p * 0.82));

// Animate between screens while keeping updates to the current screen still.
let previousScreen: string | null = null;
new MutationObserver(() => {
  const screen = panelEl.firstElementChild;
  const nextScreen = screen?.classList.item(0) ?? null;
  if (screen && nextScreen !== previousScreen) screen.classList.add('p-enter');
  previousScreen = nextScreen;
  maybeShowGuestPrompt();
}).observe(panelEl, { childList: true });

applyLayout();
startStorySync(() => {
  if (panelEl.firstElementChild?.classList.contains('menu')) game.showMenu();
  else if (panelEl.firstElementChild?.classList.contains('story')) game.showStory();
});
startRating();
onRatingChange(() => {
  if (panelEl.firstElementChild?.classList.contains('menu')) game.showMenu();
  else if (panelEl.firstElementChild?.classList.contains('pvp') && !game.synchronizedPvp) game.showPvp();
});
let lastAccountId: string | null = null;
onAccountChange(() => {
  const id = authUser?.id ?? null;
  const switched = lastAccountId !== id;
  if (switched && game.synchronizedPvp) game.pvpLeave();
  lastAccountId = id;
  if (switched && (game.spec.kind === 'story' || panelEl.firstElementChild?.classList.contains('story'))) game.showMenu();
  else if (switched && panelEl.firstElementChild?.classList.contains('menu')) game.showMenu();
  else if (panelEl.firstElementChild?.classList.contains('account-screen')) showAccount(panelEl, () => game.showMenu());
  else if (switched && panelEl.firstElementChild?.classList.contains('pvp')) game.showPvp();
  if (authUser && guestPrompt?.open) guestPrompt.close();
  maybeShowGuestPrompt();
});
void startAuth();
game
  .init(stage, resolveLayout(), portraitH())
  .then(() => {
    if (authReturn) {
      stage.querySelector<HTMLButtonElement>('#title .t-start')?.click();
      showAccount(panelEl, () => game.showMenu());
    }
    setBtn('pause', 'Pause');
    const cards = stage.querySelector<HTMLElement>('#controls .cards-btn');
    const more = stage.querySelector<HTMLElement>('#controls .fight-more summary');
    if (cards) fightUtility(cards, 'cards', 'Cards');
    if (more) fightUtility(more, 'more', 'More');
    applyLayout();
    setProgress(1);
    setTimeout(() => boot?.classList.add('done'), 100);
    setTimeout(() => boot?.remove(), 400);
  })
  .catch((err) => {
    console.error(err);
    if (what) what.textContent = 'Couldn’t load Job Wars. Reload to try again.';
    if (pct) pct.textContent = '';
  });

// debug handle for testing in the browser console
(window as any).game = game;
