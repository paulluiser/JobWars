import { ROSTER } from '../data/roster';
import { ARENA_NAMES, isArenaId, type ArenaChoice } from '../data/arenas';
import type { Sim } from '../sim/sim';
import type { BattleSide, Fighter, FighterDef, Role } from '../sim/types';
import { face } from './face';
import { uiArtUrl } from '../render/art';
import { rankOf, type RatingChange } from '../modes/mmr';
import './matchReport.css';
import { icon } from './icons';
import { tierBadge, tierOf } from './tiers';
import { bindFilterBar, emptyFilter, filterBarHtml, type RosterFilter } from './rosterFilter';
import { signature } from '../data/attributes';
import { SIZES, type Format } from '../modes/tournament';
import { cardIcon, cardOf } from './cards';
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
  picks: FighterDef[];
  slot: number;
  focus: FighterDef;
  detailed: boolean;
  /** roster filter (tier and role), kept while the screen is reopened */
  filter?: RosterFilter;
  /** tournament: chosen entrants (the rest are drawn at random), bracket size and format */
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
  | { mode: 'tourney'; entrants: FighterDef[]; format: Format };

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

/** Resize the picks when switching between 1v1 (2 jobs) and Tag Team (4 jobs). */
export function setMode(st: SelectState, mode: Mode) {
  st.mode = mode;
  const other = (not: FighterDef) => randomJobs(2).find((d) => d.id !== not.id)!;
  if (mode === 'tag' && st.picks.length === 2) st.picks = [st.picks[0], other(st.picks[0]), st.picks[1], other(st.picks[1])];
  if (mode === 'duel' && st.picks.length === 4) st.picks = [st.picks[0], st.picks[2]];
  st.slot = Math.min(st.slot, st.picks.length - 1);
  if (mode === 'tourney' && st.tFormat === 'tag' && st.tSize > 8) st.tSize = 8;
}

export function fighterProfileHtml(focus: FighterDef, detailed: boolean, skill: SkillKind) {
  const ability = (kind: SkillKind) => {
    const move = focus[kind];
    const meta = kind === 'active' ? `${focus.active.cooldown}s cooldown` : kind === 'special' ? 'No cooldown · ready at full rage' : focus.passive.cooldown !== undefined ? `${focus.passive.cooldown}s passive timer` : 'No fixed cooldown';
    return `<div class="skill ${kind}">
      ${skillIcon(focus.id, kind)}
      <div class="skill-copy"><div class="skill-tag">${kind} · ${meta}</div>
      <div class="skill-name">${esc(move.name)}</div><p>${esc(detailed ? move.detailed : move.simple)}</p>
      ${detailed && kind === 'special' ? `<div class="quote">“${esc(focus.special.quote)}”</div>` : ''}</div>
    </div>`;
  };
  const kinds: SkillKind[] = ['passive', 'active', 'special'];
  return `<div class="spotlight">
    <div class="spotlight-art">${face(focus, 'bust')}</div>
    <div class="spotlight-name">
      <h3 class="d-name">${esc(focus.displayName)}</h3>
      <div class="d-identity">${esc(focus.name)} <span class="d-role">${focus.role}</span>${tierBadge(focus, 'd-tier')}</div>
      <p class="d-quirk">${esc(focus.quirk)}</p>
    </div>
  </div>
  <div class="spotlight-tools">
    <div class="spotlight-icons" role="group" aria-label="Fighter skills">${kinds.map((kind) =>
      `<button type="button" data-inspect="${kind}" title="${esc(focus[kind].name)}" aria-label="${esc(focus[kind].name)}" aria-pressed="${skill === kind}">${skillIcon(focus.id, kind)}</button>`).join('')}</div>
    <details class="profile-more"><summary>Skill info</summary><div class="profile-content">
      <div class="seg" role="group" aria-label="Description detail">
        <button data-sel="simple" class="${detailed ? '' : 'on'}" aria-pressed="${!detailed}">Simple</button>
        <button data-sel="detailed" class="${detailed ? 'on' : ''}" aria-pressed="${detailed}">Detailed</button>
      </div>
      ${ability(skill)}
      <details class="profile-stats"><summary>Fighter stats</summary>${focus.premium ? '' : `<p class="d-title">${esc(focus.title)} · covers ${esc(focus.mergedFrom)}</p>`}${statBars(focus)}</details>
    </div></details>
  </div>`;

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
          ${ROSTER.map((d) => `<button class="badge" data-pick="${d.id}" data-fighter="${d.id}" style="--rc:${ROLE_COLORS[d.role]}"
            aria-label="${esc(d.displayName)}, ${esc(d.name)}, ${d.role}, ${tierOf(d)} tier">
            <span class="strap"></span>
            <span class="face" style="background:${hex(d.color)}">${face(d, 'icon')}${tierBadge(d)}</span>
            <span class="bname">${esc(d.displayName)}</span><span class="brole">${esc(d.name)}</span>
            <span class="marks" aria-hidden="true"></span>
          </button>`).join('')}
          </div>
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
    if (open) region.querySelector<HTMLDetailsElement>('.profile-more')!.open = true;
    if (stats) region.querySelector<HTMLDetailsElement>('.profile-stats')!.open = true;
    regions.set(region, html);
    if (focusAttribute && focusValue) region.querySelector<HTMLElement>(`[${focusAttribute}="${CSS.escape(focusValue)}"]`)?.focus({ preventScroll: true });
  };

  const draw = () => {
    const { picks, slot, focus, detailed, mode } = st;
    const tag = mode === 'tag';
    const tourney = mode === 'tourney';
    screen.className = `select picker-screen mode-${mode}${screen.classList.contains('p-enter') ? ' p-enter' : ''}`;
    for (const btn of modeButtons) {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('on', active);
      btn.setAttribute('aria-selected', String(active));
    }
    badges.forEach((button, index) => {
      const d = ROSTER[index];
      button.classList.toggle('focus', focus.id === d.id);
      button.setAttribute('aria-pressed', String(tourney ? st.entrants.includes(d) : picks.includes(d)));
      const marks = button.querySelector<HTMLElement>('.marks')!;
      if (tourney) {
        const position = st.entrants.indexOf(d);
        update(marks, position < 0 ? '' : `<i class="mk in">${st.tFormat === 'tag' ? `T${(position >> 1) + 1}` : '✓'}</i>`);
      } else {
        update(marks, picks.map((fighter, i) => fighter.id === d.id ?
          teamOf(st, i) ? '<i class="mk red">R</i>' : '<i class="mk blue">B</i>' : '').join(''));
      }
    });

    const slotHtml = (i: number) => {
      const d = picks[i];
      const red = teamOf(st, i) === 1;
      const group = manual ? (red ? 'CPU' : 'You') : red ? 'Red' : 'Blue';
      return `<button class="slot ${red ? 'red' : 'blue'} ${tag ? 'small' : ''} ${slot === i ? 'active' : ''}" data-slot="${i}" aria-pressed="${slot === i}">
        <span class="slot-tag">${group}${tag ? ` ${i % 2 + 1}` : ''}</span>
        <span class="slot-face">${face(d, 'icon')}</span>
        <span class="slot-name">${esc(d.displayName)}</span>
        <span class="slot-role">${esc(d.name)}</span>
      </button>`;
    };
    const entrant = (i: number) => {
      const d = st.entrants[i];
      return d
        ? `<button class="ent" data-unenter="${d.id}" title="Remove ${esc(d.displayName)}">${face(d, 'icon')}<span>${esc(d.displayName)}</span></button>`
        : '<span class="ent empty" aria-label="Open slot" title="Open slot">+</span>';
    };
    const need = jobsNeeded(st);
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
      : `<div class="sel-head">
          ${tag ? `<div class="team blue">${slotHtml(0)}${slotHtml(1)}</div>` : slotHtml(0)}
          <div class="vs-mid" aria-hidden="true">VS</div>
          ${tag ? `<div class="team red">${slotHtml(2)}${slotHtml(3)}</div>` : slotHtml(1)}
        </div>`);

    detail.style.setProperty('--rc', ROLE_COLORS[focus.role]);
    update(detail, fighterProfileHtml(focus, detailed, skill));

    const position = `${manual ? (teamOf(st, slot) ? 'CPU' : 'your side') : teamOf(st, slot) ? 'Red' : 'Blue'}${tag ? ` ${slot % 2 + 1}` : ''}`;
    const hint = hintFlash || (tourney
      ? `${st.entrants.length}/${need} selected${st.entrants.length < need ? ' · Empty slots fill at random' : ''}`
      : `Picking for ${position}`);
    update(dock, `<div class="setup-tools">${tourney
      ? `<button data-sel="tfill">${icon('random')}<span>Random fill</span></button><button data-sel="tclear">Clear</button>`
      : `<button data-sel="rand" class="tool" aria-label="Random fighters" title="Random fighters">${icon('random')}<span>Random</span></button><button data-sel="swap" class="tool" aria-label="Swap sides" title="Swap sides">${icon('swap')}<span>Swap</span></button>
        ${manual ? '' : `<button data-sel="gacha" class="gacha-toggle" role="switch" aria-checked="${st.gacha}" title="Draft tools and perks for Blue. Golden drafts at 0:50 and 1:30 can evolve a tool."><i aria-hidden="true"></i>Gacha</button>`}
        <label class="arena-pick"><span>Arena</span><select data-arena aria-label="Arena"><option value="auto">Auto</option>
          ${Object.entries(ARENA_NAMES).map(([id, name]) => `<option value="${id}" ${st.arena === id ? 'selected' : ''}>${esc(name)}</option>`).join('')}
        </select></label>`}</div>
      <div class="setup-start"><span class="hint" role="status"></span><button class="primary big" data-sel="go">${tourney ? 'Start tournament' : 'Fight!'}</button></div>`);
    const hintEl = dock.querySelector<HTMLElement>('.hint')!;
    if (hintEl.textContent !== hint) hintEl.textContent = hint;
    hintFlash = '';
  };

  screen.onchange = (event) => {
    const select = event.target as HTMLSelectElement;
    if (select.matches('[data-arena]') && (select.value === 'auto' || isArenaId(select.value))) st.arena = select.value;
  };

  panel.onclick = (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-sel],[data-pick],[data-mode],[data-slot],[data-tsize],[data-tformat],[data-unenter],[data-inspect]');
    if (!target || !screen.contains(target)) return;
    const d = target.dataset;
    if (d.mode) {
      setMode(st, d.mode as Mode);
      onMode?.(st.mode);
    } else if (d.slot !== undefined) {
      st.slot = Number(d.slot);
      st.focus = st.picks[st.slot];
    } else if (d.inspect) {
      skill = d.inspect as SkillKind;
      detail.querySelector<HTMLDetailsElement>('.profile-more')!.open = true;
    }
    else if (d.tsize) {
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
        case 'rand':
          st.picks = randomJobs(st.picks.length);
          st.focus = st.picks[0];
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
        case 'tfill':
          st.entrants = randomJobs(jobsNeeded(st), st.entrants);
          break;
        case 'tclear':
          st.entrants = [];
          break;
        case 'go':
          panel.onclick = null;
          if (st.mode === 'tourney') onGo({ mode: 'tourney', entrants: randomJobs(jobsNeeded(st), st.entrants), format: st.tFormat });
          else onGo({ mode: st.mode, picks: st.picks.slice(), gacha: !manual && st.gacha, arena: st.arena });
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

export function reportRating(report: HTMLElement, after: number, before?: number) {
  const area = report.querySelector<HTMLElement>('.report-rating');
  if (!area) return;
  const rank = rankOf(after);
  const badge = uiArtUrl(`rank-${rank.name.toLowerCase()}`);
  const movement = before === undefined ? undefined : after - before;
  const change = movement === undefined ? '' : movement > 0 ? `+${movement}` : movement < 0 ? `−${-movement}` : 'No change';
  area.innerHTML = `
    ${badge ? `<img src="${badge}" alt="">` : ''}
    <div><small>Ranked rating · ${rank.name}</small><strong>${reportNumber.format(after)} MMR</strong></div>
    ${movement === undefined ? '<small>Previous change unavailable</small>' : `<div class="report-movement" data-direction="${Math.sign(movement)}"><b>${change}</b><small>From ${reportNumber.format(before!)}</small></div>`}`;
  area.hidden = false;
}

interface ResultOptions {
  tourney?: string;
  actions?: string;
  names?: string[];
  localSide?: BattleSide;
  winner?: BattleSide | -1;
  unverified?: boolean;
  rating?: RatingChange | { after: number };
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
      <li><span class="ci-icon">${cardIcon(row.card)}</span><span class="ci-name"><b>${esc(row.card.name)}</b>${row.card.family === 'tool' || row.card.family === 'perk' ? ` <small>★${row.level}</small>` : ''}</span><span class="ci-sum">${esc(row.summary)}</span></li>`).join('')}</ul></div>`;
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
    ? `<tr class="report-cards"><th scope="row">Cards picked</th>${fs.map((f) => `<td><div>${f.cards.flatMap((id) => {
      const card = cardOf(id);
      return card ? [`<span title="${esc(card.name)}" aria-label="${esc(card.name)}">${cardIcon(card)}</span>`] : [];
    }).join('') || '—'}</div></td>`).join('')}</tr>` : '';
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
              <span class="report-avatar">${face(f.def, 'icon')}</span>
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
  if (opts.rating) reportRating(panel, opts.rating.after, 'before' in opts.rating ? opts.rating.before : undefined);
  panel.classList.add('show');
}
