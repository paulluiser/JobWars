import { ROSTER } from '../data/roster';
import { type ArenaChoice } from '../data/arenas';
import type { Sim } from '../sim/sim';
import { followUpDescription, followUpFor } from '../sim/heroMoves';
import type { BattleSide, Fighter, FighterDef, Role } from '../sim/types';
import { face } from './face';
import { randomFighterLock, randomFighterTile, randomSpotlight, startFighterRandom } from './fighterRandom';
import { uiArtUrl, warmPickedFighters } from '../render/art';
import { rankOf, type ReportRating } from '../modes/mmr';
import './matchReport.css';
import { icon } from './icons';
import { tierBadge, tierOf } from './tiers';
import { bindFilterBar, emptyFilter, filterBarHtml, rosterScrollCueHtml, type RosterFilter } from './rosterFilter';
import { signature } from '../data/attributes';
import { SIZES, type Format } from '../modes/tournament';
import { bindReportCards, finalCards, reportCardButton } from './reportCards';
import type { CardReport } from './cardLedger';
import { skillIcon, type SkillKind } from './skillArt';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Lanyard colours per role (design doc §5.5). */
export const ROLE_COLORS: Record<Role, string> = {
  Tank: '#2b4a8a', Fighter: '#d9452b', Assassin: '#2a2a2a', Mage: '#7a4ab8', Marksman: '#3f8a4a', Support: '#f2efe6', Controller: '#e8892a',
};

/** Profile attributes from the live, tuned fighter definitions. */
const ATTR_ROWS: { label: string; get: (d: FighterDef) => number; fmt: (v: number) => string; invert?: boolean }[] = [
  { label: 'HP', get: (d) => d.hp, fmt: (v) => String(v) },
  { label: 'Attack', get: (d) => d.atk, fmt: (v) => String(Math.round(v)) },
  { label: 'Defense', get: (d) => d.def, fmt: (v) => String(Math.round(v)) },
  { label: 'Attack speed', get: (d) => 1 / (d.windup + d.recover + d.attackCooldown), fmt: (v) => `${v.toFixed(2)}/s` },
  { label: 'Move speed', get: (d) => d.speed, fmt: (v) => String(v) },
  { label: 'Reach', get: (d) => d.range, fmt: (v) => String(v) },
  { label: 'Accuracy', get: (d) => d.accuracy, fmt: (v) => `${Math.round(v * 100)}%` },
  { label: 'Evasion', get: (d) => d.evasion, fmt: (v) => `${Math.round(v * 100)}%` },
  { label: 'Block', get: (d) => d.blockChance, fmt: (v) => `${Math.round(v * 100)}%` },
  { label: 'Crit', get: (d) => d.critChance, fmt: (v) => `${Math.round(v * 100)}%` },
  { label: 'Weight', get: (d) => d.weight, fmt: (v) => v.toFixed(2) },
  { label: 'Skill power', get: (d) => d.skillAtk ?? d.atk, fmt: (v) => String(Math.round(v)) },
];

function statBars(d: FighterDef) {
  const statName = (label: string) => label === 'Attack' ? 'Basic attack' : label;
  const stats = ATTR_ROWS.map(({ label, get, fmt }) => {
    const values = ROSTER.map(get);
    const min = Math.min(...values), max = Math.max(...values);
    const value = get(d);
    const ratio = (value - min) / (max - min || 1);
    return { label, ratio, value: fmt(value) };
  });
  const signalStats = stats.filter(({ label }) => label !== 'Skill power');
  const sig = d.premium ? {
    best: signalStats.reduce((best, stat) => stat.ratio > best.ratio ? stat : best).label,
    worst: signalStats.reduce((worst, stat) => stat.ratio < worst.ratio ? stat : worst).label,
  } : signature(d.id);
  const rows = stats.map(({ label, ratio, value }) => {
    const cls = label === sig.best ? 'best' : label === sig.worst ? 'worst' : '';
    return `<div class="stat ${cls}"><span>${statName(label)}</span><div class="sbar"><div style="width:${(8 + ratio * 92).toFixed(0)}%"></div></div><b>${value}</b></div>`;
  }).join('');
  return `<div class="sig"><span class="sig-best">Strength: ${statName(sig.best)}</span><span class="sig-worst">Weakness: ${statName(sig.worst)}</span></div><div class="stats">${rows}</div>`;
}

export type Mode = 'duel' | 'tag' | 'tourney';
export const MODE_LABEL: Record<Mode, string> = { duel: '1v1', tag: 'Tag Team', tourney: 'Tournament' };

export interface SelectState {
  mode: Mode;
  /** duel: [blue, red]; tag: [blue 1, blue 2, red 1, red 2] */
  picks: (FighterDef | undefined)[];
  slot: number;
  focus?: FighterDef;
  detailed: boolean;
  /** roster filter (tier and role), kept while the screen is reopened */
  filter?: RosterFilter;
  /** tournament: chosen entrants, bracket size and format */
  entrants: FighterDef[];
  tSize: number;
  tFormat: Format;
  /** CPU Battle 1v1 / Tag Team: play it as a Gacha match (you draft for Blue, the CPU for Red) */
  gacha: boolean;
  arena: ArenaChoice;
}

export type SelectResult =
  | { mode: 'menu' }
  | { mode: 'duel' | 'tag'; picks: FighterDef[]; gacha: boolean; arena: ArenaChoice }
  | { mode: 'tourney'; entrants: FighterDef[]; format: Format; arena: ArenaChoice };

/** n different jobs at random, keeping the ones in `keep` */
export function randomJobs(n: number, keep: FighterDef[] = []): FighterDef[] {
  const out = keep.slice(0, n);
  const pool = ROSTER.filter((d) => !out.includes(d));
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}
/** how many jobs a tournament needs: one per entry (duel), two per team (tag) */
export const jobsNeeded = (st: Pick<SelectState, 'tSize' | 'tFormat'>) => st.tSize * (st.tFormat === 'tag' ? 2 : 1);
const teamOf = (st: SelectState, slot: number) => (slot < st.picks.length / 2 ? 0 : 1);

/** Start a new lineup whenever the player enters a CPU mode. */
export function setMode(st: SelectState, mode: Mode) {
  st.mode = mode;
  st.picks = Array.from({ length: mode === 'tag' ? 4 : 2 });
  st.entrants = [];
  st.slot = 0;
  st.focus = undefined;
  if (mode === 'tourney' && st.tFormat === 'tag' && st.tSize > 8) st.tSize = 8;
}

const SKILL_KINDS: readonly SkillKind[] = ['passive', 'active', 'special'];

function fighterSkillIcons(focus: FighterDef, skill: SkillKind) {
  return `<div class="spotlight-icons" role="group" aria-label="Fighter skills">${SKILL_KINDS.map(kind =>
    `<button type="button" data-inspect="${kind}" title="${esc(focus[kind].name)}" aria-label="${kind}: ${esc(focus[kind].name)}" aria-pressed="${skill === kind}">
      ${skillIcon(focus.id, kind)}
    </button>`).join('')}</div>`;
}

function fighterAbility(focus: FighterDef, detailed: boolean, kind: SkillKind) {
  const move = focus[kind];
  const meta = kind === 'active' ? `${focus.active.cooldown}s cooldown` : kind === 'special' ? 'Ready at full rage' : focus.passive.cooldown !== undefined ? `${focus.passive.cooldown}s passive timer` : 'No fixed cooldown';
  return `<div class="skill-copy">
    <div class="skill-name">${esc(move.name)}</div>
    <div class="skill-tag">${kind} · ${meta}</div>
    <p>${esc(detailed ? move.detailed : move.simple)}</p>
    ${detailed && kind === 'special' ? `<div class="quote">“${esc(focus.special.quote)}”</div>` : ''}
  </div>`;
}

function fighterSkillContent(focus: FighterDef, detailed: boolean, skill: SkillKind) {
  const followUp = followUpFor(focus.id);
  return `<div class="profile-content">
      <div class="seg" role="group" aria-label="Description detail">
        <button data-sel="simple" class="${detailed ? '' : 'on'}" aria-pressed="${!detailed}">Simple</button>
        <button data-sel="detailed" class="${detailed ? 'on' : ''}" aria-pressed="${detailed}">Detailed</button>
      </div>
      <div class="skill ${skill}">${skillIcon(focus.id, skill)}${fighterAbility(focus, detailed, skill)}</div>
      ${followUp ? `<details class="profile-stats"><summary>Follow-up · ${esc(followUp.name)}</summary><p>${esc(followUpDescription(followUp))}</p></details>` : ''}
      <details class="profile-stats"><summary>Fighter stats</summary>${focus.premium ? '' : `<p class="d-title">${esc(focus.title)} · covers ${esc(focus.mergedFrom)}</p>`}${statBars(focus)}</details>
  </div>`;
}

export function fighterProfileHtml(focus: FighterDef, detailed: boolean, skill: SkillKind) {
  return `<div class="spotlight">
    <div class="spotlight-art">${face(focus, 'bust')}</div>
    <div class="spotlight-name">
      <h3 class="d-name">${esc(focus.displayName)}</h3>
      <div class="d-identity">${esc(focus.name)} <span class="d-role">${focus.role}</span>${tierBadge(focus, 'd-tier')}</div>
      <p class="d-quirk">${esc(focus.quirk)}</p>
    </div>
  </div>
  <div class="spotlight-tools">
    ${fighterSkillIcons(focus, skill)}
    <details class="profile-more"><summary>Skill info</summary>${fighterSkillContent(focus, detailed, skill)}</details>
  </div>`;
}

function showdownSkillIcon(fighter: FighterDef, kind: SkillKind) {
  return `<span aria-hidden="true">${kind[0].toUpperCase()}</span>${skillIcon(fighter.id, kind)}`;
}

function desktopShowdownCard(fighter: FighterDef, side: 'blue' | 'red') {
  return `<aside class="showdown-desktop-card ${side}" data-card-fighter="${fighter.id}" aria-label="${esc(fighter.displayName)} stats and skills">
    <div class="showdown-desktop-skills" aria-label="Skills" role="group">
      ${SKILL_KINDS.map(kind => `<button type="button" class="showdown-skill-icon" data-desktop-skill="${kind}"
        aria-label="${esc(fighter[kind].name)}" aria-expanded="false" popovertarget="showdown-${side}-skill" title="${esc(fighter[kind].name)}">${showdownSkillIcon(fighter, kind)}</button>`).join('')}
    </div>
    <section class="showdown-desktop-stats" aria-label="Fighter stats">
      <h3>Fighter stats</h3>
      ${statBars(fighter)}
    </section>
    <div id="showdown-${side}-skill" class="showdown-desktop-info" popover></div>
  </aside>`;
}

export function showdownCard(fighter: FighterDef | undefined, side: 'blue' | 'red') {
  if (!fighter) return '';
  const name = esc(fighter.displayName);
  const followUp = followUpFor(fighter.id);
  return `<details class="showdown-card ${side}" name="showdown-cards" data-card-fighter="${fighter.id}">
    <summary aria-label="${name} skills and stats">
      ${SKILL_KINDS.map(kind => `<span class="showdown-skill-icon" data-card-kind="${kind}" title="${esc(fighter[kind].name)}">
        ${showdownSkillIcon(fighter, kind)}
      </span>`).join('')}
      <span class="showdown-card-heading"><strong>${name}</strong><small>${esc(fighter.name)} · ${fighter.role}</small></span>
      <span class="showdown-card-close" aria-hidden="true">−</span>
    </summary>
    <div class="showdown-card-body">
      <div class="showdown-skill-tabs" role="group" aria-label="${name} skills and stats">
        ${SKILL_KINDS.map(kind => `<button type="button" data-card-kind="${kind}" aria-pressed="false">${kind}</button>`).join('')}
        <button type="button" data-card-kind="stats" aria-pressed="false">Stats</button>
      </div>
      <div class="showdown-skills">
        <div class="showdown-ability" aria-live="polite"></div>
        <button type="button" class="showdown-detail" aria-pressed="false">Detailed description</button>
        ${followUp ? `<details class="profile-stats"><summary>Follow-up</summary><p><b>${esc(followUp.name)}</b> · ${esc(followUpDescription(followUp))}</p></details>` : ''}
      </div>
      <div class="showdown-stats" hidden>${statBars(fighter)}</div>
    </div>
  </details>${desktopShowdownCard(fighter, side)}`;
}

export function bindShowdownCards(stage: HTMLElement, detailed: boolean, previous?: HTMLDetailsElement | null) {
  for (const img of stage.querySelectorAll<HTMLImageElement>('.showdown-skill-icon img')) {
    const fallback = () => { img.hidden = true; };
    img.addEventListener('error', fallback);
    if (img.complete && !img.naturalWidth) fallback();
  }
  for (const card of stage.querySelectorAll<HTMLElement>('.showdown-desktop-card')) {
    const fighter = ROSTER.find(job => job.id === card.dataset.cardFighter)!;
    const info = card.querySelector<HTMLElement>('.showdown-desktop-info')!;
    const buttons = [...card.querySelectorAll<HTMLButtonElement>('[data-desktop-skill]')];
    let expanded = detailed;
    const place = () => {
      const box = card.getBoundingClientRect();
      const belowIcons = buttons[0].getBoundingClientRect().bottom + 6;
      info.style.maxHeight = `${Math.min(240, Math.max(112, innerHeight - belowIcons - 8))}px`;
      const width = Math.min(Math.max(220, box.width), innerWidth - 16);
      info.style.width = `${width}px`;
      info.style.left = `${Math.min(Math.max(8, box.left), innerWidth - width - 8)}px`;
      info.style.top = `${Math.min(belowIcons, innerHeight - 120)}px`;
    };
    for (const button of buttons) button.onclick = event => {
      event.preventDefault();
      if (info.matches(':popover-open') && button.getAttribute('aria-expanded') === 'true') {
        info.hidePopover();
        return;
      }
      const kind = button.dataset.desktopSkill as SkillKind;
      info.innerHTML = `<div class="seg" role="group" aria-label="Description detail">
        <button type="button" data-skill-detail="simple">Simple</button>
        <button type="button" data-skill-detail="detailed">Detailed</button>
      </div><div class="showdown-desktop-description"></div>`;
      const description = info.querySelector<HTMLElement>('.showdown-desktop-description')!;
      const options = info.querySelectorAll<HTMLButtonElement>('[data-skill-detail]');
      const drawDescription = () => {
        description.innerHTML = fighterAbility(fighter, expanded, kind);
        for (const option of options) option.setAttribute('aria-pressed', String(expanded === (option.dataset.skillDetail === 'detailed')));
      };
      for (const option of options) option.onclick = () => {
        expanded = option.dataset.skillDetail === 'detailed';
        drawDescription();
      };
      drawDescription();
      place();
      if (!info.matches(':popover-open')) info.showPopover();
      for (const other of buttons) other.setAttribute('aria-expanded', String(other === button));
    };
    info.addEventListener('toggle', () => {
      if (!info.matches(':popover-open')) {
        for (const button of buttons) button.setAttribute('aria-expanded', 'false');
      }
    });
  }
  for (const card of stage.querySelectorAll<HTMLDetailsElement>('.showdown-card')) {
    const fighter = ROSTER.find(job => job.id === card.dataset.cardFighter)!;
    const active = previous && previous.classList.contains(card.classList.contains('blue') ? 'blue' : 'red') &&
      previous.dataset.cardFighter === fighter.id;
    let skill = active ? (previous.dataset.cardSkill as SkillKind) : 'passive';
    let expandedDescription = active ? previous.dataset.cardDetailed === 'true' : detailed;
    let showStats = !!active && previous.dataset.cardStats === 'true';
    const skills = card.querySelector<HTMLElement>('.showdown-skills')!;
    const stats = card.querySelector<HTMLElement>('.showdown-stats')!;
    const ability = card.querySelector<HTMLElement>('.showdown-ability')!;
    const detail = card.querySelector<HTMLButtonElement>('.showdown-detail')!;
    const tabs = card.querySelectorAll<HTMLButtonElement>('.showdown-skill-tabs button');
    const draw = () => {
      card.dataset.cardSkill = skill;
      card.dataset.cardDetailed = String(expandedDescription);
      card.dataset.cardStats = String(showStats);
      for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.cardKind === (showStats ? 'stats' : skill)));
      skills.hidden = showStats;
      stats.hidden = !showStats;
      detail.setAttribute('aria-pressed', String(expandedDescription));
      ability.innerHTML = fighterAbility(fighter, expandedDescription, skill);
    };
    card.onclick = (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-card-kind], .showdown-detail');
      if (!target || (target.tagName !== 'BUTTON' && card.open)) return;
      if (target.dataset.cardKind === 'stats') showStats = !showStats;
      else if (target.dataset.cardKind) {
        skill = target.dataset.cardKind as SkillKind;
        showStats = false;
      } else expandedDescription = !expandedDescription;
      if (target.tagName === 'BUTTON' && target.dataset.cardKind) card.scrollTop = 0;
      draw();
    };
    if (active) {
      card.open = true;
      const oldSections = previous.querySelectorAll<HTMLDetailsElement>('.profile-stats');
      card.querySelectorAll<HTMLDetailsElement>('.profile-stats').forEach((section, index) => {
        section.open = oldSections[index].open;
      });
      card.scrollTop = previous.scrollTop;
    }
    draw();
  }
}

export function pickSlate(side: 'blue' | 'red', name: string, status: string, fighters: string) {
  return `<section class="pick-slate ${side}" aria-label="${esc(name)} picking slate">
    <header><b>${esc(name)}</b><span>${esc(status)}</span></header>
    <div class="slate-fighters">${fighters}</div>
  </section>`;
}

export function slatePortrait(fighter: FighterDef) {
  return `<span class="slate-portrait">${face(fighter, 'bust')}</span>
    <span class="slate-name"><b>${esc(fighter.displayName)}</b><small>${esc(fighter.name)}</small></span>`;
}

export function manualGuide() {
  return `<details class="control-guide"><summary>How to play</summary><div>
    <p><b>Move</b> with the left joystick or WASD.</p>
    <p><b>Attack</b> with the attack button or Space. Hold for 0.6s to charge. It releases when a target comes into range before the charge expires.</p>
    <p><b>Skills</b> use the two ability buttons or Q and E. Special has no cooldown: it is ready whenever the rage bar is full. Rage fills over time, when you land hits and when you take hits.</p>
  </div></details>`;
}

/**
 * Character select, in three modes:
 *  - 1v1 / Tag Team: pick every slot freely (mirror matches allowed). Clicking a badge fills the
 *    active slot and moves on to the next one.
 *  - Tournament: click badges to enter them (or leave it to chance), pick the bracket size, start.
 * Simple/Detailed toggles the skill descriptions either way.
 */
export function renderSelect(panel: HTMLElement, st: SelectState, onGo: (r: SelectResult) => void, onMode?: (m: Mode) => void, manual = false) {
  let hintFlash = '';
  let skill: SkillKind = 'passive';
  const tabs = (Object.keys(MODE_LABEL) as Mode[]).map((m) =>
    `<button data-mode="${m}" role="tab">${MODE_LABEL[m]}</button>`).join('');
  st.filter ??= emptyFilter();

  panel.innerHTML = `<div class="select picker-screen">
    <header class="select-top">
      <button class="back" data-sel="back" aria-label="Back to the main menu">${icon('back')}<span>Menu</span></button>
      <h2>${manual ? 'Manual vs CPU' : 'CPU Battle'}</h2>
      ${manual ? manualGuide() : `<nav class="modes" role="tablist" aria-label="Battle mode">${tabs}</nav>`}
    </header>
    <div class="select-content">
      <div data-roster-setup></div>
      <div class="sel-body">
        <div class="pick-col">
          ${filterBarHtml(ROSTER, st.filter)}
          <div class="grid" role="region" aria-label="Fighters" tabindex="0">
          ${randomFighterTile()}
          ${ROSTER.map((d) => `<button class="badge" data-pick="${d.id}" data-fighter="${d.id}" style="--rc:${ROLE_COLORS[d.role]}"
            aria-label="${esc(d.displayName)}, ${esc(d.name)}, ${d.role}, ${tierOf(d)} tier">
            <span class="strap"></span>
            <span class="face" style="background:${hex(d.color)}">${face(d, 'select')}${tierBadge(d)}</span>
            <span class="bname">${esc(d.displayName)}</span><span class="brole">${esc(d.name)}</span>
            <span class="marks" aria-hidden="true"></span>
          </button>`).join('')}
          </div>
          ${rosterScrollCueHtml()}
        </div>
        <aside class="detail fighter-profile" tabindex="0" aria-label="Fighter profile"></aside>
      </div>
    </div>
    <footer class="roster-footer">
      <div class="sel-foot" data-roster-actions></div>
    </footer>
  </div>`;
  const screen = panel.firstElementChild as HTMLElement;
  const setup = screen.querySelector<HTMLElement>('[data-roster-setup]')!;
  const detail = screen.querySelector<HTMLElement>('.detail')!;
  const dock = screen.querySelector<HTMLElement>('[data-roster-actions]')!;
  const modeButtons = screen.querySelectorAll<HTMLButtonElement>('[data-mode]');
  const badges = screen.querySelectorAll<HTMLButtonElement>('[data-pick]');
  bindFilterBar(screen.querySelector<HTMLElement>('[data-roster-filter]')!, screen.querySelector<HTMLElement>('.pick-col .grid')!, ROSTER, st.filter);
  const regions = new Map<HTMLElement, string>();
  const update = (region: HTMLElement, html: string) => {
    if (regions.get(region) === html) return;
    const focused = document.activeElement as HTMLElement | null;
    const focusAttribute = region.contains(focused)
      ? ['data-sel', 'data-inspect', 'data-slot', 'data-unenter', 'data-tformat', 'data-tsize'].find((a) => focused?.hasAttribute(a))
      : undefined;
    const focusValue = focusAttribute ? focused?.getAttribute(focusAttribute) : null;
    const open = region.querySelector<HTMLDetailsElement>('.profile-more')?.open;
    const stats = region.querySelector<HTMLDetailsElement>('.profile-stats')?.open;
    region.innerHTML = html;
    const disclosure = region.querySelector<HTMLDetailsElement>('.profile-more');
    if (open && disclosure) disclosure.open = true;
    const statDetails = region.querySelector<HTMLDetailsElement>('.profile-stats');
    if (stats && statDetails) statDetails.open = true;
    regions.set(region, html);
    if (focusAttribute && focusValue != null) region.querySelector<HTMLElement>(`[${focusAttribute}="${CSS.escape(focusValue)}"]`)?.focus({ preventScroll: true });
  };

  const draw = () => {
    const { picks, slot, focus, detailed, mode } = st;
    warmPickedFighters(mode === 'tourney' ? [] : picks.flatMap(fighter => fighter ? [fighter.id] : []));
    const tag = mode === 'tag';
    const tourney = mode === 'tourney';
    screen.className = `select picker-screen mode-${mode}${tag ? ' fighter-spotlight' : tourney ? '' : ' split-showdown'}${screen.classList.contains('p-enter') ? ' p-enter' : ''}`;
    for (const btn of modeButtons) {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('on', active);
      btn.setAttribute('aria-selected', String(active));
    }
    badges.forEach((button, index) => {
      const d = ROSTER[index];
      button.classList.toggle('focus', focus?.id === d.id);
      button.setAttribute('aria-pressed', String(tourney ? st.entrants.includes(d) : picks.includes(d)));
      const marks = button.querySelector<HTMLElement>('.marks')!;
      if (tourney) {
        const position = st.entrants.indexOf(d);
        update(marks, position < 0 ? '' : `<i class="mk in">${st.tFormat === 'tag' ? `T${(position >> 1) + 1}` : '✓'}</i>`);
      } else {
        update(marks, picks.map((fighter, i) => fighter?.id === d.id ?
          teamOf(st, i) ? '<i class="mk red">R</i>' : '<i class="mk blue">B</i>' : '').join(''));
      }
    });

    const slotHtml = (i: number) => {
      const d = picks[i];
      const red = teamOf(st, i) === 1;
      const group = manual ? (red ? 'CPU' : 'You') : red ? 'Red' : 'Blue';
      if (tag) return `<button type="button" class="slate-fighter${d ? '' : ' empty'}" data-slot="${i}" aria-pressed="${slot === i}"
        aria-label="${group} ${i % 2 + 1}, ${d ? esc(d.displayName) : 'Open slot'}">${d ? slatePortrait(d) : '<span class="slate-name">Open slot</span>'}</button>`;
      return `<button class="slot ${red ? 'red' : 'blue'} ${slot === i ? 'active' : ''}" data-slot="${i}" aria-pressed="${slot === i}">
        <span class="slot-tag">${group}</span>
        <span class="slot-face">${d ? face(d, 'bust') : ''}</span>
        <span class="slot-name">${d ? esc(d.displayName) : 'Open slot'}</span>
        <span class="slot-role">${d ? esc(d.name) : ''}</span>
      </button>`;
    };
    const entrant = (i: number) => {
      const d = st.entrants[i];
      return d
        ? `<button class="ent" data-unenter="${d.id}" title="Remove ${esc(d.displayName)}">${face(d, 'select')}<span>${esc(d.displayName)}</span></button>`
        : '<span class="ent empty" aria-label="Open slot" title="Open slot">+</span>';
    };
    const need = jobsNeeded(st);
    const previousCard = setup.querySelector<HTMLDetailsElement>('.showdown-card[open]');
    const previousStage = setup.firstElementChild;
    update(setup, tourney
      ? `<div class="t-setup">
          <div class="t-opts">
            <div class="seg" role="group" aria-label="Format">${(['duel', 'tag'] as Format[]).map((f) => `<button data-tformat="${f}" class="${st.tFormat === f ? 'on' : ''}" aria-pressed="${st.tFormat === f}">${f === 'duel' ? '1v1 bracket' : 'Tag Team bracket'}</button>`).join('')}</div>
            <div class="seg" role="group" aria-label="Bracket size">${SIZES.filter((n) => st.tFormat === 'duel' || n <= 8).map((n) => `<button data-tsize="${n}" class="${st.tSize === n ? 'on' : ''}" aria-pressed="${st.tSize === n}">${n} ${st.tFormat === 'tag' ? 'teams' : 'fighters'}</button>`).join('')}</div>
          </div>
          <div class="t-entrants ${st.tFormat === 'tag' ? 'team-entrants' : ''}" aria-label="Entrants">${st.tFormat === 'tag'
            ? Array.from({ length: st.tSize }, (_, i) => `<div class="entrant-team" aria-label="Team ${i + 1}">${entrant(i * 2)}${entrant(i * 2 + 1)}</div>`).join('')
            : Array.from({ length: need }, (_, i) => entrant(i)).join('')}</div>
        </div>`
      : tag ? `<div class="tag-slates">
          ${pickSlate('blue', 'Blue Team', slot < 2 ? 'Choosing' : `${picks.slice(0, 2).filter(Boolean).length}/2 selected`, slotHtml(0) + slotHtml(1))}
          ${pickSlate('red', 'Red Team', slot >= 2 ? 'Choosing' : `${picks.slice(2).filter(Boolean).length}/2 selected`, slotHtml(2) + slotHtml(3))}
        </div>`
      : `<div class="sel-head">
          ${showdownCard(picks[0], 'blue')}
          <div class="team blue">${slotHtml(0)}</div>
          <div class="vs-mid" aria-hidden="true">VS</div>
          <div class="team red">${slotHtml(1)}</div>
          ${showdownCard(picks[1], 'red')}
        </div>`);

    if (!tag && !tourney && setup.firstElementChild !== previousStage) bindShowdownCards(setup, detailed, previousCard);
    detail.hidden = !tag && !tourney;
    detail.classList.toggle('picker-empty', !focus);
    if (!detail.hidden) {
      if (focus) detail.style.setProperty('--rc', ROLE_COLORS[focus.role]);
      update(detail, focus ? fighterProfileHtml(focus, detailed, skill) : '<span>Choose a fighter</span>');
    }

    const position = `${manual ? (teamOf(st, slot) ? 'CPU' : 'your side') : teamOf(st, slot) ? 'Red' : 'Blue'}${tag ? ` ${slot % 2 + 1}` : ''}`;
    screen.querySelector<HTMLButtonElement>('.random-fighter-tile')!.disabled = tourney && st.entrants.length === need;
    const hint = hintFlash || (tourney
      ? `${st.entrants.length}/${need} selected`
      : `Picking for ${position}`);
    update(dock, `<div class="setup-tools">${tourney
      ? `<button data-sel="tclear">Clear</button>`
      : `<button data-sel="swap" class="tool" aria-label="Swap sides" title="Swap sides">${icon('swap')}<span>Swap</span></button>
        ${manual ? '' : `<button data-sel="gacha" class="gacha-toggle" role="switch" aria-checked="${st.gacha}" title="Draft tools and perks for Blue. Golden drafts at 0:50 and 1:30 can evolve a tool."><i aria-hidden="true"></i>Gacha</button>`}`}</div>
      <div class="setup-start"><span class="hint" role="status"></span><button class="primary big" data-sel="go" data-random-primary ${(tourney ? st.entrants.length === need : st.picks.every(Boolean)) ? '' : 'disabled'}>${tourney ? 'Start tournament' : 'Choose arena'}</button>${randomFighterLock}</div>`);
    const hintEl = dock.querySelector<HTMLElement>('.hint')!;
    if (hintEl.textContent !== hint) hintEl.textContent = hint;
    hintFlash = '';
  };

  screen.querySelector<HTMLButtonElement>('.random-fighter-tile')!.onclick = () => startFighterRandom(panel,
    () => ROSTER.filter((fighter, i) => !badges[i].hidden && (st.mode !== 'tourney' || !st.entrants.includes(fighter))),
    () => st.mode === 'duel' ? screen.querySelector<HTMLElement>(`[data-slot="${st.slot}"] .slot-face`) : randomSpotlight(panel),
    fighter => screen.querySelector<HTMLButtonElement>(`[data-pick="${fighter.id}"]`)?.click(),
  );

  panel.onclick = (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-sel],[data-pick],[data-mode],[data-slot],[data-tsize],[data-tformat],[data-unenter],[data-inspect]');
    if (!target || !screen.contains(target) || target.matches(':disabled')) return;
    const d = target.dataset;
    if (d.mode) {
      if (st.mode === d.mode) return;
      setMode(st, d.mode as Mode);
      onMode?.(st.mode);
    } else if (d.slot !== undefined) {
      st.slot = Number(d.slot);
      st.focus = st.picks[st.slot];
    } else if (d.inspect) {
      skill = d.inspect as SkillKind;
      detail.querySelector<HTMLDetailsElement>('.profile-more')!.open = true;
    } else if (d.tsize) {
      st.tSize = Number(d.tsize);
      st.entrants = st.entrants.slice(0, jobsNeeded(st));
    } else if (d.tformat) {
      st.tFormat = d.tformat as Format;
      if (st.tFormat === 'tag' && st.tSize > 8) st.tSize = 8;
      st.entrants = st.entrants.slice(0, jobsNeeded(st));
    } else if (d.unenter) {
      st.entrants = st.entrants.filter((x) => x.id !== d.unenter);
    } else if (d.pick) {
      const job = ROSTER.find((r) => r.id === d.pick)!;
      st.focus = job;
      if (st.mode === 'tourney') {
        if (st.entrants.includes(job)) st.entrants = st.entrants.filter((x) => x !== job);
        else if (st.entrants.length < jobsNeeded(st)) st.entrants.push(job);
        else hintFlash = 'Bracket full. Remove a fighter first.';
      } else {
        st.picks[st.slot] = job;
        st.slot = (st.slot + 1) % st.picks.length;
      }
    } else {
      switch (d.sel) {
        case 'simple':
        case 'detailed':
          st.detailed = d.sel === 'detailed';
          try { localStorage.setItem('detailMode', st.detailed ? 'detailed' : 'simple'); } catch {}
          break;
        case 'swap': {
          const h = st.picks.length / 2;
          st.picks = [...st.picks.slice(h), ...st.picks.slice(0, h)];
          break;
        }
        case 'gacha':
          st.gacha = !st.gacha;
          try { localStorage.setItem('cpuGacha', st.gacha ? '1' : '0'); } catch {}
          break;
        case 'back':
          panel.onclick = null;
          onGo({ mode: 'menu' });
          return;
        case 'tclear':
          st.entrants = [];
          break;
        case 'go':
          panel.onclick = null;
          if (st.mode === 'tourney') onGo({ mode: 'tourney', entrants: st.entrants.slice(), format: st.tFormat, arena: st.arena });
          else onGo({ mode: st.mode, picks: st.picks.filter((fighter): fighter is FighterDef => !!fighter), gacha: !manual && st.gacha, arena: st.arena });
          return;
      }
    }
    draw();
  };
  draw();
  panel.classList.add('show', 'wide');
}

export const teamName = (fs: { def: FighterDef }[]) => fs.map((f) => f.def.displayName).join(' & ');

const reportNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

/** Ranked (old rating, signed change, new rating), unranked and unavailable results each look different. */
function reportRating(report: HTMLElement, rating: ReportRating) {
  const area = report.querySelector<HTMLElement>('.report-rating');
  if (!area) return;
  if (rating === 'unranked') {
    area.dataset.state = 'unranked';
    area.innerHTML = `<div><small>Unranked match</small><strong>Rating unchanged</strong></div>`;
    area.hidden = false;
    return;
  }
  const { after } = rating;
  const before = 'before' in rating ? rating.before : undefined;
  const rank = rankOf(after);
  const badge = uiArtUrl(`rank-${rank.name.toLowerCase()}`);
  const movement = before === undefined ? undefined : after - before;
  const change = movement === undefined ? '' : movement > 0 ? `+${movement}` : movement < 0 ? `−${-movement}` : '±0';
  area.dataset.state = movement === undefined ? 'unavailable' : 'ranked';
  area.innerHTML = movement === undefined
    ? `<div><small>Ranked rating · ${rank.name}</small><strong>${reportNumber.format(after)} MMR</strong></div>
      <div class="report-movement"><b>Change unavailable</b><small>This result was not applied here</small></div>`
    : `${badge ? `<img src="${badge}" alt="">` : ''}
      <div><small>Ranked rating · ${rank.name}</small><strong aria-label="Rating ${reportNumber.format(before!)} to ${reportNumber.format(after)}"><span class="report-rating-old">${reportNumber.format(before!)}</span> <span aria-hidden="true">→</span> ${reportNumber.format(after)} MMR</strong></div>
      <div class="report-movement" data-direction="${Math.sign(movement)}"><b>${change}</b><small>${movement ? 'Rating change' : 'No change'}</small></div>`;
  area.hidden = false;
}

interface ResultOptions {
  tourney?: string;
  actions?: string;
  names?: string[];
  localSide?: BattleSide;
  winner?: BattleSide | -1;
  unverified?: boolean;
  rating?: ReportRating;
  /** Gacha: what each team's cards did (src/ui/cardLedger.ts) */
  cardReport?: CardReport;
}

function cardReportHtml(sim: Sim, report: CardReport, teamHex: string[], opts: ResultOptions) {
  const teams = Object.keys(report).map(Number).filter((team) => report[team].length);
  if (!teams.length) return '';
  return `<section class="card-impact" aria-label="What the cards did"><h2>What the cards did</h2><div class="card-impact-teams">${teams.map((team) => {
    const members = sim.fighters.filter((f) => f.team === team);
    const who = opts.names?.[team] ?? members.map((f) => f.def.displayName).join(' & ');
    return `<div class="card-impact-team" style="--fighter-team:${teamHex[team] ?? '#93775a'}"><h3>${esc(who)}</h3><ul>${report[team].map((row) => `
      <li><span class="ci-icon">${reportCardButton(row.card, row.level)}</span><span class="ci-name"><b>${esc(row.card.name)}</b>${row.card.family === 'tool' || row.card.family === 'perk' ? ` <small>★${row.level}</small>` : ''}</span><span class="ci-sum">${esc(row.summary)}</span></li>`).join('')}</ul></div>`;
  }).join('')}</div></section>`;
}

export function renderResults(panel: HTMLElement, sim: Sim, teamHex: string[], opts: ResultOptions = {}) {
  const winner = opts.winner ?? sim.winner;
  const fs = sim.fighters;
  const winners = fs.filter((f) => f.team === winner);
  const rows: [string, (f: Fighter) => number][] = [
    ['Health remaining', (f) => Math.max(0, Math.round(100 * f.hp / f.maxHp))],
    ['Direct damage dealt', (f) => f.stats.damageDealt],
    ['HP restored', (f) => f.stats.healing],
    ['Active skill casts', (f) => f.stats.actives],
    ['Special move casts', (f) => f.stats.specials],
  ];
  const title = winner === -1 || winner === null ? 'Draw' : opts.localSide === winner || opts.names?.[winner] === 'You' ? 'You won'
    : opts.names?.[winner] ? `${opts.names[winner]} wins`
    : `${teamName(winners)} win${winners.length > 1 ? '' : 's'}`;
  const cardsRow = fs.some((f) => f.cards.length)
    ? `<tr class="report-cards"><th scope="row">Cards picked</th>${fs.map((f) => `<td><div>${
      finalCards(f.cards).map(({ card, level }) => reportCardButton(card, level)).join('') || '—'}</div></td>`).join('')}</tr>` : '';
  panel.onclick = null;
  panel.classList.remove('wide');
  panel.innerHTML = `
    <section class="card match-report ${fs.length > 2 && !opts.unverified ? 'card-wide' : ''}" aria-label="Match report">
      <header class="report-heading">
        <div><div class="report-context">${opts.tourney ? esc(opts.tourney) : 'Match report'}</div><h1>${esc(title)}</h1></div>
        ${opts.unverified ? '' : `<span class="report-time"><small>Duration</small><b>${sim.t.toFixed(1)}s</b></span>`}
      </header>
      <div class="report-rating" aria-live="polite" hidden></div>
      ${opts.unverified ? '<p class="report-unverified">The room confirmed the result. Fighter statistics are unavailable.</p>' : `
        ${fs.length > 2 ? '<p class="result-table-note">Scroll sideways to compare all fighters.</p>' : ''}
        <div class="result-table" tabindex="0" role="region" aria-label="Fighter performance">
          <table><thead><tr><th scope="col">Performance</th>${fs.map((f) => `
            <th scope="col"><div class="report-fighter" style="--fighter-team:${teamHex[f.team] ?? '#93775a'}">
              <span class="report-avatar">${face(f.def, f.state === 'ko' ? 'ko' : 'icon')}</span>
              <b>${esc(f.def.displayName)}</b><small>${esc(f.def.name)}</small>
              ${opts.localSide !== undefined && opts.names?.[f.team] ? `<small class="result-player">${esc(opts.names[f.team])}</small>` : ''}
            </div></th>`).join('')}</tr></thead>
            <tbody>${rows.map(([label, get], row) => `<tr><th scope="row">${label}</th>${fs.map((fighter) =>
              `<td>${reportNumber.format(get(fighter))}${row === 0 ? '%' : ''}</td>`).join('')}</tr>`).join('')}${cardsRow}</tbody>
          </table>
        </div>
        ${opts.cardReport ? cardReportHtml(sim, opts.cardReport, teamHex, opts) : ''}`}
      <div class="actions">
        ${opts.actions ? opts.actions : opts.tourney
          ? `<button class="primary" data-act="bracket">Back to bracket</button>
             <button data-act="replay">Replay</button>
             <button data-act="share">Share fight</button>`
          : `<button class="primary" data-act="new">Rematch</button>
             <button data-act="replay">Replay</button>
             <button data-act="share">Share fight</button>
             <button data-act="select">Change fighters</button>`}
      </div>
    </section>`;
  if (opts.rating) reportRating(panel, opts.rating);
  bindReportCards(panel);
  panel.classList.add('show');
}
