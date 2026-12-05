import { MAX_DISPLAY_NAME_LENGTH, type RoomView } from '../net/roomWire';
import { bindShowdownCards, fighterProfileHtml, manualGuide, pickSlate, ROLE_COLORS, showdownCard, slatePortrait } from './screens';
import type { SkillKind } from './skillArt';
import { devSettingsHtml } from '../dev/devMode';
import { COMMON_ROSTER, ROSTER } from '../data/roster';
import { PVP_MODES, type PvpMode } from '../net/pvp';
import { RANKS, rankOf, type Profile } from '../modes/mmr';
import { CHAPTERS, LEVELS, isOpen, totalStars, type Level, type Progress } from '../modes/story';
import type { FighterDef } from '../sim/types';
import { face } from './face';
import { randomFighterLock, randomFighterTile, randomSpotlight, startFighterRandom } from './fighterRandom';
import { cardIcon, cardOf } from './cards';
import { posterUrl, uiArtUrl, warmPickedFighters } from '../render/art';
import { icon, type IconName } from './icons';
import { showMapGallery } from './mapGallery';
import { tierBadge, tierOf } from './tiers';
import { bindFilterBar, emptyFilter, filterBarHtml, rosterScrollCueHtml, type RosterFilter } from './rosterFilter';

/** the shared header back button: an arrow icon, with the label shown when there is room */
export const backButton = (m: string, label: string, aria = label) =>
  `<button class="back" data-m="${m}" aria-label="${aria}">${icon('back')}<span>${label}</span></button>`;
import './workshop.css';
import './picker.css';

/** a menu emblem from the UI sheet (art/PROMPTS_UI.md), or a glyph until it exists */
const emblem = (id: string, glyph: string, cls = 'emb') => {
  const url = uiArtUrl(id);
  return `<span class="${cls}" aria-hidden="true">${url ? `<img src="${url}" alt="">` : `<i>${glyph}</i>`}</span>`;
};
const RANK_GLYPH: Record<string, string> = { Intern: '📛', Associate: '🟢', Specialist: '🔷', Manager: '🟣', Director: '🏅', Executive: '🎖️', CEO: '👑' };
const rankEmblem = (name: string) => emblem(`rank-${name.toLowerCase()}`, RANK_GLYPH[name] ?? '⭐', 'rk-emb');

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const byId = (id: string) => ROSTER.find((d) => d.id === id)!;
const stars = (n: number, of = 3) => `<span class="stars" aria-label="${n} of ${of} stars">${'★'.repeat(n)}<i>${'★'.repeat(of - n)}</i></span>`;

function show(panel: HTMLElement, html: string, onClick: (t: HTMLElement) => void) {
  const focused = document.activeElement;
  const previous = focused instanceof HTMLButtonElement && panel.contains(focused) ? focused.dataset : null;
  const surface = panel.firstElementChild?.classList[0];
  const rosterScroll = panel.querySelector<HTMLElement>('.roster-scroll')?.scrollTop ?? 0;
  const sheetScroll = panel.querySelector<HTMLElement>('.desk-sheet')?.scrollTop ?? 0;
  const guideOpen = panel.querySelector<HTMLDetailsElement>('.control-guide')?.open;
  const details = ['.profile-more', '.profile-stats', '.level-rules'].filter((selector) =>
    panel.querySelector<HTMLDetailsElement>(selector)?.open);
  panel.innerHTML = html;
  panel.onclick = (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-m]');
    if (t && !(t as HTMLButtonElement).disabled) onClick(t);
  };
  panel.classList.add('show', 'wide');
  if (surface !== panel.firstElementChild?.classList[0]) return;
  for (const selector of details) {
    const disclosure = panel.querySelector<HTMLDetailsElement>(selector);
    if (disclosure) disclosure.open = true;
  }
  const roster = panel.querySelector<HTMLElement>('.roster-scroll');
  if (roster) roster.scrollTop = rosterScroll;
  const guide = panel.querySelector<HTMLDetailsElement>('.control-guide');
  if (guide && guideOpen) guide.open = true;
  const sheet = panel.querySelector<HTMLElement>('.desk-sheet');
  if (sheet) sheet.scrollTop = sheetScroll;
  if (previous) {
    [...panel.querySelectorAll<HTMLButtonElement>('button[data-m]:enabled')].find((button) =>
      button.dataset.m === previous.m && button.dataset.v === previous.v)?.focus({ preventScroll: true });
  }
}

// ---------------- main menu ----------------

export const SHOW_MANUAL_MODE_CHOICES = false;

export function renderMenu(panel: HTMLElement, profile: Profile, story: Progress, go: (where: 'pvp' | 'story' | 'cpu' | 'heroes' | 'manual') => void) {
  const crew = COMMON_ROSTER;
  const recruited = crew.filter((fighter) => story.unlocked.includes(fighter.id)).length;
  const cleared = LEVELS.filter((l) => (story.stars[l.id] ?? 0) > 0).length;
  const portrait = document.body.classList.contains('portrait');
  const poster = posterUrl(portrait);
  // a featured worker rotates beside the cards (the whole roster, in random order)
  const order = [...ROSTER].sort(() => Math.random() - 0.5).slice(0, 8);
  show(panel, `
    <div class="menu">
      <div class="m-bg">${poster ? `<div class="m-poster" style="background-image:url('${poster}')"></div>` : `<div class="m-crowd">${order.slice(0, 6).map((d, i) => `<span style="--i:${i}">${face(d, 'bust')}</span>`).join('')}</div>`}</div>
      <header class="m-bar">
        <span class="m-profile" title="PvP rank">${rankEmblem(rankOf(profile.mmr).name)}<span>${rankOf(profile.mmr).name}</span><b>${ratingNumber.format(profile.mmr)}</b></span>
        <button class="icon-btn" data-act="settings" aria-label="Settings" title="Settings">${icon('settings')}</button>
      </header>
      <div class="m-navigation">
        <div class="m-top">
          <div class="m-title"><span>JOB</span><span>WARS</span></div>
          <div class="m-sub">Real jobs. Real fights. Pick a shift.</div>
        </div>
        <div class="m-cards">
          <button class="m-card pvp" data-m="pvp" style="--i:0">
            <span class="m-strap"></span>${emblem('mode-pvp', '⚔️', 'm-icon')}
            <span class="m-name">Player vs Player</span>
            <span class="m-desc">Ranked auto battles and Royale lobbies.</span>
            <span class="m-meta"><span>${profile.wins}W ${profile.losses}L</span><span>Duel · Tag · Royale</span></span>
            <span class="m-go" aria-hidden="true">›</span>
          </button>
          <button class="m-card story" data-m="story" style="--i:1">
            <span class="m-strap"></span>${emblem('mode-story', '📖', 'm-icon')}
            <span class="m-name">Story Mode</span>
            <span class="m-desc">Fight through Metro City and recruit your crew.</span>
            <span class="m-meta"><span>${cleared}/${LEVELS.length} cleared</span><span>★ ${totalStars(story)}/${LEVELS.length * 3}</span><span>${recruited}/${crew.length} crew</span></span>
            <span class="m-go" aria-hidden="true">›</span>
          </button>
          <button class="m-card cpu" data-m="cpu" style="--i:2">
            <span class="m-strap"></span>${emblem('mode-cpu', '🤖', 'm-icon')}
            <span class="m-name">CPU Battle</span>
            <span class="m-desc">1v1, Tag Team and Tournaments against the CPU.</span>
            <span class="m-meta"><span>All ${ROSTER.length} fighters</span><span>1v1 · Tag · Tournament</span></span>
            <span class="m-go" aria-hidden="true">›</span>
          </button>
        </div>
        <nav class="m-tools" aria-label="More ways to play">
          <button data-m="heroes">${icon('heroes')}<span>All heroes</span></button>
          <button data-m="maps"><svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg><span>All maps</span></button>
          ${SHOW_MANUAL_MODE_CHOICES ? `<button data-m="manual">${icon('manual')}<span>Manual vs CPU</span></button>` : ''}
        </nav>
      </div>
      <div class="m-feature" aria-label="Featured heroes">${order.map((d, i) => `<div class="mf" style="--i:${i};--hero-light:${hex(d.accent)}"><div class="mf-bust">${face(d, 'bust')}</div><div class="mf-tag"><b>${esc(d.displayName)}</b><span>${esc(d.name)} · ${esc(d.role)}</span></div></div>`).join('')}</div>
    </div>`, (t) => t.dataset.m === 'maps' ? showMapGallery(panel, () => renderMenu(panel, profile, story, go))
    : go(t.dataset.m as 'pvp' | 'story' | 'cpu' | 'heroes' | 'manual'));
  // cards lean toward the pointer
  for (const card of panel.querySelectorAll<HTMLElement>('.m-card')) {
    card.addEventListener('pointermove', (e) => {
      const b = card.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
      card.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`);
      card.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`);
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  }
}

export type SettingsView = {
  sound: 'on' | 'off';
  speed: string;
  juice: 'on' | 'off';
  cutscene: 'full' | 'short' | 'off';
  layout: 'auto' | 'portrait' | 'landscape';
  details: 'simple' | 'detailed';
};

export function renderSettings(panel: HTMLElement, settings: SettingsView, back: () => void) {
  const setting = (key: keyof SettingsView, glyph: IconName, label: string, description: string, options: [string, string][]) => `
    <div class="setting-row" role="group" aria-labelledby="pref-${key}">
      ${icon(glyph)}
      <span class="setting-copy"><b id="pref-${key}">${label}</b><small>${description}</small></span>
      <span class="seg-control">${options.map(([value, name]) =>
        `<button type="button" data-pref="${key}" data-v="${value}" aria-pressed="${settings[key] === value}">${name}</button>`).join('')}</span>
    </div>`;
  const toggles: [string, string][] = [['on', 'On'], ['off', 'Off']];
  show(panel, `
    <section class="settings desk-screen">
      <header class="desk-head">${backButton('back', 'Menu', 'Back to the menu')}<h2 tabindex="-1">Settings</h2></header>
      <div class="settings-body">
        <section class="desk-sheet settings-sheet" aria-labelledby="set-av"><h3 id="set-av">Audio and video</h3>
          ${setting('sound', 'sound', 'Sound', 'Music and sound effects.', toggles)}
          ${setting('juice', 'effects', 'Combat effects', 'Screen shake, hit flashes and slow motion.', toggles)}
          ${setting('cutscene', 'cutscene', 'Cutscenes', 'Special move camera sequences.', [['full', 'Full'], ['short', 'Short'], ['off', 'Off']])}
        </section>
        <section class="desk-sheet settings-sheet" aria-labelledby="set-play"><h3 id="set-play">Gameplay</h3>
          ${setting('speed', 'play', 'Offline speed', 'Changes the pace of local battles.', [['1', 'Normal'], ['0.85', '85%'], ['0.7', '70%'], ['2', '2×']])}
          ${setting('layout', 'layout', 'Layout', 'Auto follows the shape of your screen.', [['auto', 'Auto'], ['portrait', 'Portrait'], ['landscape', 'Landscape']])}
          ${setting('details', 'details', 'Descriptions', 'Short summaries or exact card and skill effects.', [['simple', 'Simple'], ['detailed', 'Detailed']])}
        </section>
        <section class="desk-sheet settings-sheet" aria-label="Developer">${devSettingsHtml()}</section>
        <p class="desk-sheet settings-about">${icon('info')}<span>Sound effects from <a href="https://developers.meta.com/vr/downloads/package/oculus-audio-pack-1/" target="_blank" rel="noopener">Oculus Audio Pack 01</a> by Oculus VR, LLC, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</span></p>
        <p class="settings-version">Version ${import.meta.env.VITE_BUILD_VERSION ?? 'dev'}</p>
      </div>
    </section>`, back);
  panel.querySelector('h2')?.focus();
}

// ---------------- PvP ----------------

export interface PvpView {
  mode: PvpMode;
  playerName: string;
  profile: Profile;
  status: string;
  code: string;
  busy: boolean;
  error: string;
  queue?: { started: number; seconds: number; rival?: string };
}

export function queueTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const ratingNumber = new Intl.NumberFormat();
const matchDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const outcomes = { W: 'Win', L: 'Loss', D: 'Draw' } as const;

function pvpRating(profile: Profile) {
  const rank = rankOf(profile.mmr);
  const next = RANKS[RANKS.indexOf(rank) + 1];
  return `
    <section class="pvp-rating" aria-label="PvP rating">
      <div class="rating-identity">
        ${rankEmblem(rank.name)}
        <div><span class="rating-rank">${rank.name}</span><div class="rating-score"><b>${ratingNumber.format(profile.mmr)}</b> <span>MMR</span></div></div>
      </div>
      <div class="rating-progress">
        ${next ? `<span>${ratingNumber.format(next.min - profile.mmr)} MMR to <b>${next.name}</b></span>
          <progress aria-label="Progress to ${next.name}" value="${profile.mmr - rank.min}" max="${next.min - rank.min}"></progress>` : '<span>Top rank reached</span>'}
      </div>
      <dl class="rating-record">
        <div><dt>Wins</dt><dd>${ratingNumber.format(profile.wins)}</dd></div>
        <div><dt>Losses</dt><dd>${ratingNumber.format(profile.losses)}</dd></div>
        <div><dt>Draws</dt><dd>${ratingNumber.format(profile.draws)}</dd></div>
        <div><dt>Peak MMR</dt><dd>${ratingNumber.format(profile.peak)}</dd></div>
      </dl>
    </section>`;
}

function pvpHistory(profile: Profile) {
  if (!profile.history.length) return '<p class="history-empty">No ranked matches yet.</p>';
  const rows = profile.history.map(({ at, mode, result, delta, opp }) => {
    const date = new Date(at);
    const when = Number.isFinite(date.getTime()) ? `<time datetime="${date.toISOString()}">${matchDate.format(date)}</time>` : '';
    const outcome = Object.hasOwn(outcomes, result) ? result : 'D';
    const modeName = Object.hasOwn(PVP_MODES, mode) ? PVP_MODES[mode as PvpMode].name : 'PvP match';
    return `<tr>
      <td><span class="history-result h-${outcome}">${outcomes[outcome]}</span></td>
      <td><b>${modeName}</b>${when}</td><td class="history-number">${ratingNumber.format(opp)}</td>
      <td class="history-number history-${delta > 0 ? 'gain' : delta < 0 ? 'loss' : 'even'}">${delta > 0 ? '+' : ''}${ratingNumber.format(delta)}</td>
    </tr>`;
  }).join('');
  return `<table aria-label="Ranked matches, newest first">
    <thead><tr><th scope="col">Result</th><th scope="col">Format</th><th scope="col">Opponent MMR</th><th scope="col">MMR change</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

const matchFormats = [
  { name: 'Duel', size: '1v1', modes: ['classic1', 'gacha1'] },
  { name: 'Tag Team', size: '2v2', modes: ['classic2', 'gacha2'] },
  { name: 'Battle Royale', size: '3–5 players', modes: ['royaleClassic', 'royaleGacha'] },
  { name: 'Manual Duel', size: '1v1', modes: ['manual1', 'manualGacha'] },
  { name: 'Manual Battle Royale', size: '3–5 players', modes: ['manualRoyale', 'manualRoyaleGacha'] },
] as const;

export function renderPvp(panel: HTMLElement, v: PvpView, act: (a: string, value?: string) => void, roomHosted = false) {
  const showingHistory = !v.busy && panel.querySelector<HTMLElement>('.pvp')?.dataset.view === 'history';
  const joinField = panel.querySelector<HTMLInputElement>('#joincode');
  const joinCode = joinField?.value ?? '';
  const joining = joinField && joinField === document.activeElement;
  const editingName = panel.querySelector('#playername') === document.activeElement;
  const mode = PVP_MODES[v.mode];
  const formats = matchFormats.filter(({ modes: [id] }) => !PVP_MODES[id].manual || (roomHosted && SHOW_MANUAL_MODE_CHOICES));
  const disabled = v.busy ? 'disabled' : '';
  const royaleUnavailable = mode.royale && !roomHosted;
  const lobbyDisabled = royaleUnavailable ? 'disabled' : disabled;
  const current = formats.find(({ modes }) => (modes as readonly PvpMode[]).includes(v.mode)) ?? formats[0];
  const gachaRule = current.modes[1] === v.mode;
  const formatRows = formats.map(({ name, size, modes }) => {
    const picked = current.modes === modes;
    const ranked = !PVP_MODES[modes[0]].manual && !PVP_MODES[modes[0]].royale;
    return `<button class="match-format" data-m="mode" data-v="${gachaRule ? modes[1] : modes[0]}" aria-pressed="${picked}" ${disabled}>
      <b>${name}</b><small>${size}${ranked ? ' · Ranked' : ''}</small></button>`;
  }).join('');
  const ruleToggle = `<div class="seg-control match-rule" role="group" aria-label="Rules">${current.modes.map((id, index) =>
    `<button type="button" data-m="mode" data-v="${id}" aria-pressed="${v.mode === id}" ${disabled}>${index === 0 ? 'Classic' : 'Gacha'}</button>`).join('')}</div>`;
  const matchDetails = [
    mode.manual ? 'Manual controls' : 'Auto combat',
    mode.manual || mode.royale ? 'Unranked' : 'Ranked',
    ...(mode.gacha ? ['Tools, perks and evolutions'] : []),
  ].join(' · ');
  show(panel, `
    <section class="pvp desk-screen" data-view="${showingHistory ? 'history' : 'play'}">
      <header class="desk-head">${backButton('back', 'Menu', 'Back to the menu')}<h2>Player vs Player</h2></header>
      ${pvpRating(v.profile)}
      <div class="pvp-views seg-control" role="group" aria-label="PvP view">
        <button data-m="play" aria-pressed="${!showingHistory}" aria-controls="pvp-play">Play</button>
        <button data-m="history" aria-pressed="${showingHistory}" aria-controls="pvp-history" ${v.busy ? 'disabled' : ''}>Match history</button>
      </div>
      <div id="pvp-play" class="desk-sheet match-desk" ${showingHistory ? 'hidden' : ''}>
        <div class="match-setup">
          <section aria-labelledby="format-title">
            <h3 id="format-title">Match format</h3>
            <div class="match-modes">${formatRows}</div>
            ${ruleToggle}
            <p class="match-description" role="status">${matchDetails}</p>
          </section>
        </div>
        <section class="match-actions" aria-labelledby="lobby-title">
          <h3 id="lobby-title">${mode.royale ? 'Invite your friends' : 'Find an opponent'}</h3>
          ${v.queue ? `<section class="matchmaking ${v.queue.rival ? 'found' : ''}" aria-label="Matchmaking">
            <div class="matchmaking-progress" aria-hidden="true"><i></i><i></i><i></i></div>
            <div class="matchmaking-message" role="status"><strong>${v.queue.rival ? 'Match found' : 'Matching up'}</strong>
              ${v.queue.rival ? `<span>${esc(v.playerName)} <b>vs</b> ${esc(v.queue.rival)}</span>` : ''}</div>
            ${v.queue.rival ? '' : `<time data-queue-time aria-label="Time in queue">${queueTime(v.queue.seconds)}</time><button data-m="cancel">Cancel</button>`}
          </section>` : ''}
          <label class="player-name" for="playername">Display name
            <input id="playername" maxlength="${MAX_DISPLAY_NAME_LENGTH}" value="${esc(v.playerName)}" placeholder="Your name" autocomplete="nickname" ${v.busy ? 'disabled' : ''} required>
          </label>
          ${mode.royale ? '' : `<button class="primary big" data-m="quick" ${v.busy ? 'disabled' : ''}>Quick match</button>`}
          <button class="${mode.royale ? 'primary big' : ''}" data-m="host" ${lobbyDisabled}>Create a lobby</button>
          <div class="lobby-join">
            <label for="joincode">Lobby code</label>
            <div class="join"><input id="joincode" maxlength="5" placeholder="5 characters" value="${esc(joinCode)}" autocomplete="off" autocapitalize="characters" spellcheck="false" ${lobbyDisabled}><button data-m="join" ${lobbyDisabled}>Join</button></div>
          </div>
          ${v.code ? `<div class="lobby-code">Your lobby code<b>${esc(v.code)}</b><button data-m="copycode">Copy</button></div>` : ''}
          ${!v.queue && v.status ? `<div class="pvp-status"><span role="status">${v.busy ? '<i class="spin" aria-hidden="true"></i>' : ''}${esc(v.status)}</span>${v.busy ? '<button data-m="cancel">Cancel</button>' : ''}</div>` : ''}
          ${v.error ? `<div class="pvp-error" role="alert">${esc(v.error)}</div>` : ''}
          <p class="lobby-note">${royaleUnavailable ? 'Battle Royale requires a connection to the lobby server.' : `Lobby codes use the host’s match format. ${roomHosted ? 'Rooms can reconnect after a brief disconnect.' : 'Both players need to keep this page open.'}`}</p>
        </section>
      </div>
      <section id="pvp-history" class="desk-sheet pvp-history" aria-label="Match history" tabindex="0" ${showingHistory ? '' : 'hidden'}>${pvpHistory(v.profile)}</section>
    </section>`, (t) => {
    if (t.dataset.m === 'play' || t.dataset.m === 'history') {
      const history = t.dataset.m === 'history';
      panel.querySelector<HTMLElement>('.pvp')!.dataset.view = t.dataset.m;
      panel.querySelector<HTMLElement>('#pvp-play')!.hidden = history;
      panel.querySelector<HTMLElement>('#pvp-history')!.hidden = !history;
      panel.querySelector('[data-m="play"]')!.setAttribute('aria-pressed', String(!history));
      panel.querySelector('[data-m="history"]')!.setAttribute('aria-pressed', String(history));
      return;
    }
    if (t.dataset.m === 'join') act('join', (panel.querySelector('#joincode') as HTMLInputElement).value);
    else act(t.dataset.m!, t.dataset.v);
  });
  const nameInput = panel.querySelector<HTMLInputElement>('#playername')!;
  if (editingName && !v.busy) nameInput.focus({ preventScroll: true });
  nameInput.addEventListener('input', () => act('playername', nameInput.value));
  const input = panel.querySelector<HTMLInputElement>('#joincode');
  if (joining && !v.busy) input?.focus({ preventScroll: true });
  input?.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') act('join', input.value);
  });
  input?.addEventListener('input', () => (input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '')));
}

export interface HeroPreview {
  fighter?: FighterDef;
  detailed: boolean;
  skill: SkillKind;
  /** roster filter (tier and role) */
  filter?: RosterFilter;
}

function previewHtml(state: HeroPreview) {
  const fighter = state.fighter;
  if (!fighter) return '<aside class="detail fighter-profile picker-empty" aria-label="Fighter profile"><span>Choose a fighter</span></aside>';
  return `<aside class="detail fighter-profile" tabindex="0" aria-label="Fighter profile" style="--rc:${ROLE_COLORS[fighter.role]}">${fighterProfileHtml(fighter, state.detailed, state.skill)}</aside>`;
}

function bindHeroPreview(panel: HTMLElement, state: HeroPreview, fighter = state.fighter) {
  const preview = panel.querySelector<HTMLElement>('.fighter-profile')!;
  preview.onclick = (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-inspect], button[data-sel]');
    if (!button || !fighter) return;
    if (button.dataset.inspect) state.skill = button.dataset.inspect as SkillKind;
    else state.detailed = button.dataset.sel === 'detailed';
    const selector = button.dataset.inspect ? `[data-inspect="${state.skill}"]` : `[data-sel="${button.dataset.sel}"]`;
    const stats = preview.querySelector<HTMLDetailsElement>('.profile-stats')?.open;
    preview.innerHTML = fighterProfileHtml(fighter, state.detailed, state.skill);
    preview.querySelector<HTMLDetailsElement>('.profile-more')!.open = true;
    if (stats) preview.querySelector<HTMLDetailsElement>('.profile-stats')!.open = true;
    preview.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
  };
}

function rosterPane(selected: readonly FighterDef[], locked: boolean, preview: HeroPreview, fighters: readonly FighterDef[] = ROSTER, extra = '', random = false) {
  preview.filter ??= emptyFilter();
  return `<section class="roster-pane" aria-label="Fighter roster">
    ${filterBarHtml(fighters, preview.filter)}${extra}
    <div class="grid mini-grid roster-scroll" role="region" aria-label="Fighters" tabindex="0">${random ? randomFighterTile(locked) : ''}${fighters.map((fighter) => crewButton(
      fighter, selected.includes(fighter), locked,
    )).join('')}</div>
    ${rosterScrollCueHtml()}
  </section>`;
}

function bindRosterSeries(panel: HTMLElement, preview: HeroPreview, fighters: readonly FighterDef[] = ROSTER) {
  const bar = panel.querySelector<HTMLElement>('.roster-pane [data-roster-filter]');
  const grid = panel.querySelector<HTMLElement>('.roster-scroll');
  if (bar && grid) bindFilterBar(bar, grid, fighters, preview.filter ??= emptyFilter());
  const random = panel.querySelector<HTMLButtonElement>('.random-fighter-tile');
  if (random) {
    const candidate = (id: string) => panel.querySelector<HTMLButtonElement>(
      `.roster-scroll [data-fighter="${id}"]:not([hidden]):not(:disabled):not([aria-pressed="true"])`
    );
    random.onclick = () => startFighterRandom(panel, () => {
      if (!panel.querySelector('.random-fighter-tile:enabled')) return [];
      return fighters.filter(fighter => candidate(fighter.id));
    }, () => panel.querySelector<HTMLElement>('.showdown-matchup .pick-slate.blue .slate-portrait') ?? randomSpotlight(panel),
    fighter => candidate(fighter.id)?.click());
  }
}

export function renderHeroLibrary(panel: HTMLElement, detailed: boolean, back: () => void) {
  const preview: HeroPreview = { fighter: ROSTER[0], skill: 'passive', detailed };
  const draw = () => {
    show(panel, `
      <section class="hero-index desk-screen picker-screen">
        <header class="desk-head">${backButton('back', 'Menu', 'Back to the menu')}<h2>All heroes</h2></header>
        <div class="desk-sheet hero-picker">
          ${rosterPane(preview.fighter ? [preview.fighter] : [], false, preview)}
          ${previewHtml(preview)}
        </div>
      </section>`, (button) => {
      if (button.dataset.m === 'back') return back();
      preview.fighter = byId(button.dataset.v!);
      draw();
    });
    bindHeroPreview(panel, preview);
    bindRosterSeries(panel, preview);
  };
  draw();
}

export function renderRoyaleLobby(panel: HTMLElement, view: RoomView, code: string, pick: FighterDef | undefined, notice: string, preview: HeroPreview, act: (action: string, id?: string) => void) {
  warmPickedFighters([...(pick ? [pick.id] : []), ...(view.pickingSlates ?? []).flat()]);
  const occupied = view.occupied ?? [];
  const joined = occupied.filter(Boolean).length;
  const ready = occupied.filter((taken, i) => taken && view.present[i] && view.ready[i]).length;
  const locked = view.ready[view.team];
  const mode = PVP_MODES[view.mode];
  show(panel, `
    <section class="royale-lobby desk-screen picker-screen fighter-spotlight">
      <header class="desk-head">
        ${backButton('leave', 'Leave', 'Leave the lobby')}<h2>${mode.name}</h2>${mode.manual ? manualGuide() : ''}
        <div class="lobby-code">Invite code <b>${esc(code)}</b><button data-m="copycode">Copy</button></div>
      </header>
      <div class="spotlight-picker">
        ${previewHtml({ ...preview, fighter: pick })}
        <ol class="opponent-seats" aria-label="Other lobby seats">${occupied.map((taken, i) => {
          if (i === view.team) return '';
          const slatePick = byId(view.pickingSlates?.[i]?.[0] ?? '');
          const name = taken ? view.playerNames[i] || `Player ${i + 1}` : `Seat ${i + 1}`;
          const state = !taken ? 'open' : !view.present[i] ? 'away' : view.ready[i] ? 'locked' : slatePick ? 'tentative' : 'choosing';
          const status = { open: 'Open seat', away: 'Reconnecting', locked: 'Locked in', tentative: 'Considering (not locked)', choosing: 'Choosing' }[state];
          return `<li class="opponent-seat ${state}" data-state="${state}">
            <div class="opponent-portrait">${slatePick && taken ? face(slatePick, 'bust') : '<span class="slate-placeholder" aria-hidden="true"></span>'}</div>
            <div><b>${esc(name)}${i === 0 && taken ? ' (host)' : ''}</b>
              ${slatePick ? `<strong>${esc(slatePick.displayName)}</strong>` : ''}<small>${status}</small></div>
          </li>`;
        }).join('')}</ol>
        ${rosterPane(pick ? [pick] : [], !!locked, preview, ROSTER, '', true)}
      </div>
      <footer class="brief-footer">
        <span role="status">${esc(notice || (joined < 3 ? `${joined}/5 players · 3 needed`
          : ready < joined ? `${ready}/${joined} ready`
          : view.team === 0 ? `${ready} players ready` : 'Waiting for the host to start'))}</span>
        <div class="royale-actions">${lockControls(!!locked, !pick || !!notice)}
        ${view.team === 0 ? `<button class="primary big" data-m="start" ${joined < 3 || ready < joined || notice ? 'disabled' : ''}>Start battle</button>` : ''}</div>
      </footer>
    </section>`, (button) => act(button.dataset.m!, button.dataset.v));
  bindHeroPreview(panel, preview, pick);
  bindRosterSeries(panel, preview);
}

function lockControls(locked: boolean, unavailable: boolean) {
  return `<button class="primary" data-m="ready" data-random-primary ${locked || unavailable ? 'disabled' : ''}>${locked ? 'Locked' : 'Lock in'}</button>${locked ? '' : randomFighterLock}
    ${locked ? `<button data-m="unlock" ${unavailable ? 'disabled' : ''}>Unlock hero</button>` : ''}`;
}

export function renderPvpPick(panel: HTMLElement, opts: {
  need: number; picks: FighterDef[]; oppPicks: FighterDef[]; oppReady: boolean; ready: boolean; mode: PvpMode;
  myName: string; oppName: string; preview: HeroPreview;
}, act: (action: string, id?: string) => void) {
  warmPickedFighters([...opts.picks, ...opts.oppPicks].map(fighter => fighter.id));
  const mode = PVP_MODES[opts.mode];
  const spotlight = opts.preview.fighter && opts.picks.includes(opts.preview.fighter) ? opts.preview.fighter : opts.picks[0];
  const previousCard = panel.querySelector<HTMLDetailsElement>('.showdown-card[open]');
  const slate = (side: 'blue' | 'red', name: string, picks: FighterDef[], ready: boolean) =>
    pickSlate(side, name, ready ? 'Locked in' : picks.length ? 'Considering' : 'Choosing', Array.from({ length: opts.need }, (_, i) => picks[i]
      ? `<div class="slate-fighter ${ready ? 'locked' : 'tentative'}">${slatePortrait(picks[i])}<em class="slate-state">${ready ? 'Locked' : 'Tentative'}</em></div>`
      : '<div class="slate-fighter vacant"><span class="slate-portrait slate-placeholder" aria-hidden="true"></span><span class="slate-name">Open slot</span></div>').join(''));
  show(panel, `
    <section class="pvp-pick desk-screen picker-screen ${mode.tag ? 'fighter-spotlight' : 'split-showdown'}">
      <header class="desk-head">${backButton('leave', 'Leave', 'Leave the lobby')}<h2>${mode.name}</h2>${mode.manual ? manualGuide() : ''}</header>
      ${mode.tag ? `<div class="spotlight-picker">
        ${previewHtml({ ...opts.preview, fighter: spotlight })}
        <div class="tag-slates">
          ${slate('blue', opts.myName + ' (you)', opts.picks, opts.ready)}
          ${slate('red', opts.oppName, opts.oppPicks, opts.oppReady)}
        </div>
        ${rosterPane(opts.picks, opts.ready, opts.preview, ROSTER, '', true)}
      </div>` : `<div class="pick-showdown">
        <div class="showdown-matchup">
          ${showdownCard(opts.picks[0], 'blue')}
          ${slate('blue', opts.myName + ' (you)', opts.picks, opts.ready)}
          <span class="vs-mid" aria-hidden="true">VS</span>
          ${slate('red', opts.oppName, opts.oppPicks, opts.oppReady)}
          ${showdownCard(opts.oppPicks[0], 'red')}
        </div>
        ${rosterPane(opts.picks, opts.ready, opts.preview, ROSTER, '', true)}
      </div>`}
      <footer class="brief-footer"><span role="status">${opts.ready ? 'Waiting for the opponent' : opts.need === 2 ? 'Choose two fighters' : 'Choose one fighter'}</span>
        <div class="royale-actions">${lockControls(opts.ready, opts.picks.length !== opts.need)}</div></footer>
    </section>`, (button) => act(button.dataset.m!, button.dataset.v));
  if (mode.tag) bindHeroPreview(panel, opts.preview, spotlight);
  else bindShowdownCards(panel, opts.preview.detailed, previousCard);
  bindRosterSeries(panel, opts.preview);
}

// ---------------- Story ----------------

function crewButton(d: FighterDef, picked: boolean, locked = false) {
  return `<button class="badge mini${picked ? ' focus' : ''}" data-m="pick" data-v="${d.id}" data-fighter="${d.id}"
    aria-label="${esc(d.displayName)}, ${esc(d.name)}, ${d.role}, ${tierOf(d)} tier"
    aria-pressed="${picked}" ${locked ? 'disabled' : ''}>
    <span class="face" style="background:${hex(d.color)}">${face(d, 'select')}${tierBadge(d)}</span><span class="bname">${esc(d.displayName)}</span><span class="brole">${esc(d.name)}<span class="badge-role"> · ${esc(d.role)}</span></span></button>`;
}

function fighterSlot(d: FighterDef, kind = '') {
  return `<span class="pslot ${kind}">${face(d, 'select')}<span><b>${esc(d.displayName)}</b><small>${esc(d.name)}</small></span>${kind === 'guest' ? '<i>Guest</i>' : ''}</span>`;
}

export function renderStoryMap(panel: HTMLElement, p: Progress, chapter: number, act: (a: string, v?: string) => void) {
  const ch = CHAPTERS.find((c) => c.n === chapter)!;
  const tabs = CHAPTERS.map((c) => {
    const ls = LEVELS.filter((l) => l.chapter === c.n);
    const open = isOpen(p, ls[0].id);
    const got = ls.reduce((s, l) => s + (p.stars[l.id] ?? 0), 0);
    return `<button class="district" data-m="chapter" data-v="${c.n}" ${open ? '' : 'disabled'} aria-pressed="${c.n === chapter}">
      ${emblem(`district-${c.n}`, String(c.n), 'ch-emb')}<span><b>${esc(c.place)}</b><small>${open ? `★ ${got}/${ls.length * 3}` : 'Locked'}</small></span></button>`;
  }).join('');
  const levels = LEVELS.filter((l) => l.chapter === chapter).map((l) => {
    const open = isOpen(p, l.id);
    const st = p.stars[l.id] ?? 0;
    const enemies = l.enemies.map((id) => `<span class="lv-face">${face(byId(id), 'icon')}</span>`).join('');
    return `<button class="lv ${open ? '' : 'locked'} ${st ? 'done' : ''} ${/BOSS|FINALE/.test(l.title) ? 'boss' : ''}" data-m="level" data-v="${l.id}" ${open ? '' : 'disabled'}>
      <span class="lv-id">${l.id}</span>
      <span class="lv-faces" aria-hidden="true">${open ? enemies : emblem('lock', '', 'lv-lock')}</span>
      <span class="level-summary"><span class="lv-title">${esc(l.title)}</span><span class="lv-twist">${open ? esc(l.twist) : 'Clear the previous level to unlock.'}</span></span>
      ${open ? `<span class="lv-foot">${stars(st)}${l.unlocks.length ? `<span class="lv-unlock">${st ? 'Recruited' : 'Recruit'} ${l.unlocks.map((id) => esc(byId(id).displayName)).join(', ')}</span>` : ''}</span>` : ''}
    </button>`;
  }).join('');
  const crew = COMMON_ROSTER;
  const recruited = crew.filter((d) => p.unlocked.includes(d.id));
  const roster = recruited.map((d) => `<span class="rs" title="${esc(d.displayName)} · ${esc(d.name)}">${face(d, 'icon')}</span>`).join('');
  show(panel, `
    <section class="story desk-screen">
      <header class="desk-head">${backButton('back', 'Menu', 'Back to the menu')}<h2>Story Mode</h2><span class="story-total">★ ${totalStars(p)}/${LEVELS.length * 3}</span></header>
      <div class="desk-sheet story-desk">
        <nav class="districts" aria-label="Story chapters">${tabs}</nav>
        <div class="story-route">
          <div class="chapter-summary">
            ${emblem(`district-${ch.n}`, '', 'district-art')}
            <div><span>Chapter ${ch.n} · ${esc(ch.place)}</span><h3>${esc(ch.name)}</h3><p>${esc(ch.blurb)}</p></div>
          </div>
          <div class="level-list" aria-label="Chapter levels">${levels}</div>
        </div>
        <div class="crew-strip"><b>Your crew <span>${recruited.length}/${crew.length}</span></b><div>${roster}</div></div>
      </div>
    </section>`, (t) => act(t.dataset.m!, t.dataset.v));
}

export function renderLevel(panel: HTMLElement, l: Level, p: Progress, picks: FighterDef[], preview: HeroPreview, act: (a: string, v?: string) => void) {
  const speaker = (who: string) => (who === 'you' ? (picks[0] ? picks[0] : byId(p.unlocked[0])) : byId(who));
  const lines = l.intro.map((ln, i) => {
    const d = speaker(ln.who);
    return `<div class="dl ${ln.who === 'you' ? 'me' : ''}" style="--d:${i * 0.15}s"><span class="dl-face">${face(d, 'icon')}</span><div><b>${ln.who === 'you' ? 'You' : esc(d.displayName)}</b><p>${esc(ln.text)}</p></div></div>`;
  }).join('');
  const need = l.yours;
  warmPickedFighters([...picks.map(fighter => fighter.id), ...l.enemies, ...(l.partner ? [l.partner] : [])]);
  const crew = COMMON_ROSTER.filter((d) => p.unlocked.includes(d.id));
  const spotlight = preview.fighter && picks.includes(preview.fighter) ? preview.fighter : picks[0];
  const detailed = preview.detailed;
  const slots = Array.from({ length: need }, (_, i) => (picks[i] ? fighterSlot(picks[i]) : `<span class="pslot empty">Open slot</span>`)).join('');
  const gifts = [...(l.opts?.myCards ?? [])].map((id) => cardOf(id)).filter(Boolean);
  const theirs = [...(l.opts?.enemyCards ?? [])].map((id) => cardOf(id)).filter(Boolean);
  const best = p.stars[l.id] ?? 0;
  const briefing = `<details class="level-rules"><summary>Match briefing</summary><div class="level-brief">
          <p class="brief-twist">${esc(l.twist)}</p>
          <div class="lv-rules">
            <span>${l.rule === 'survive' ? 'Survive until the bell' : l.rule === 'timeAttack' ? `Win by K.O. within ${l.opts?.timeLimit ?? 0}s` : 'Win by K.O. or lead on HP at the bell'}</span>
            ${l.classic ? '' : `<span>${l.opts?.draftRules ? `A card pick every ${l.opts.draftRules.schedule[3] - l.opts.draftRules.schedule[2]} s` : 'Golden drafts at 0:50 and 1:30'}</span>`}
            <span>Win for 1 star. Earn one extra for 40%+ HP and one for ${l.rule === 'survive' ? '60%+ HP' : `winning within ${l.par}s`}.</span>
          </div>
          ${gifts.length || theirs.length ? `<div class="lv-cards">${gifts.length ? `<div><span>You start with</span>${gifts.map((c) => `<span title="${esc(c!.name)}: ${esc(detailed ? c!.detailed : c!.simple)}">${cardIcon(c!)}</span>`).join('')}</div>` : ''}${theirs.length ? `<div><span>They start with</span>${theirs.map((c) => `<span title="${esc(c!.name)}: ${esc(detailed ? c!.detailed : c!.simple)}">${cardIcon(c!)}</span>`).join('')}</div>` : ''}</div>` : ''}
          <div class="dialogue">${lines}</div>
   </div></details>`;
  show(panel, `
    <section class="level desk-screen picker-screen">
      <header class="desk-head">${backButton('map', 'Map', 'Back to the story map')}<h2>${esc(l.title)}</h2><span class="brief-score">${l.id} ${stars(best)}</span></header>
      <div class="pp-slots picker-lineup">${slots}${l.partner ? fighterSlot(byId(l.partner), 'guest') : ''}<span class="vs-mini">VS</span>${l.enemies.map((id) => fighterSlot(byId(id), 'enemy')).join('')}</div>
      ${briefing}
      <div class="desk-sheet hero-picker">
        ${rosterPane(picks, false, preview, crew, '', true)}
        ${previewHtml({ ...preview, fighter: spotlight })}
      </div>
      <div class="brief-footer"><span>${picks.length}/${need} selected</span>
        <button class="primary big" data-m="play" data-random-primary ${picks.length === need ? '' : 'disabled'}>Start level</button>${randomFighterLock}</div>
    </section>`, (t) => act(t.dataset.m!, t.dataset.v));
  bindHeroPreview(panel, preview, spotlight);
  bindRosterSeries(panel, preview, crew);
}

/** The result card after a Story level: stars, the rival's last word, new recruits. */
export function storyResultHtml(l: Level, won: boolean, starsGot: number, best: number, reason: string, recruits: FighterDef[], hasNext: boolean) {
  const lines = won ? l.win.map((ln) => `<div class="dl"><span class="dl-face">${face(byId(ln.who), 'icon')}</span><div><b>${esc(byId(ln.who).displayName)}</b><p>${esc(ln.text)}</p></div></div>`).join('') : '';
  return `
    <div class="card story-result ${won ? 'won' : 'lost'}">
      <div class="clip"></div>
      <div class="head"><span>STORY · ${l.id} ${esc(l.title).toUpperCase()}</span><span>${won ? 'CLEARED' : 'TRY AGAIN'}</span></div>
      <h1>${won ? 'Level cleared!' : 'Not this time'} <span class="stamp">${won ? 'Hired' : 'Pending'}</span></h1>
      <div class="sr-stars">${stars(starsGot)}<span>${esc(reason)}${won && best > starsGot ? ` · best ${best}★` : ''}</span></div>
      ${lines ? `<div class="dialogue">${lines}</div>` : ''}
      ${recruits.length ? `<div class="recruits"><b>New recruit${recruits.length > 1 ? 's' : ''}!</b>${recruits.map((d) => `<div class="recruit"><span class="rc-bust">${face(d, 'bust')}</span><span>${esc(d.displayName)} · ${esc(d.name)}</span></div>`).join('')}</div>` : ''}
      <div class="actions">
        ${won && hasNext ? '<button class="primary" data-act="storynext">Next level</button>' : ''}
        <button ${won ? '' : 'class="primary"'} data-act="storyretry">Retry</button>
        <button data-act="storymap">Story map</button>
      </div>
    </div>`;
}
