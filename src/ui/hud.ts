import { srVariant } from '../render/srArt';
import type { Sim } from '../sim/sim';
import type { BattleSide, Fighter } from '../sim/types';
import { face } from './face';
import { cardIcon, cardOf, stars } from './cards';
import { skillIcon, type SkillKind } from './skillArt';
import { OVERTIME_HP_DRAIN, RAGE } from '../sim/constants';
import { statusBadges, statusInfo, type StatusEffect } from './combatStatus';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

const cooldown = (seconds: number) => `${Math.ceil(seconds)}s`;
const SKILL_KINDS = ['passive', 'active', 'special'] as const;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function skillMeter(f: Fighter, kind: SkillKind) {
  return `<span class="skill-meter ${kind}" role="img">${skillIcon(f.def.id, kind)}<span class="meter-value" aria-hidden="true"></span>${kind === 'special' ? '<span class="rage-track" aria-hidden="true"><i></i></span>' : ''}</span>`;
}

/** last value written per element and style property: the HUD updates every frame, the DOM only on change */
const written = new WeakMap<HTMLElement, Record<string, string>>();
function setStyle(el: HTMLElement, prop: 'width' | 'background' | 'transform', value: string) {
  let last = written.get(el);
  if (!last) written.set(el, last = {});
  if (last[prop] === value) return;
  last[prop] = value;
  el.style[prop] = value;
}

class SkillMeter {
  private value: HTMLElement;
  private rageFill: HTMLElement | null;
  private label = '';

  constructor(private el: HTMLElement, private f: Fighter, private kind: SkillKind) {
    this.value = el.querySelector('.meter-value')!;
    this.rageFill = el.querySelector('.rage-track i');
  }

  update() {
    const { f, kind } = this;
    const active = kind === 'active';
    const special = kind === 'special';
    const recharge = active ? f.activeCd : 0; // specials have no cooldown: they show the rage bar
    const silenced = kind !== 'passive' && f.statuses.some(status => status.kind === 'silence');
    const ready = !silenced && f.state !== 'ko' && (active && recharge <= 0 || special && f.special === 'ready');
    const value = f.state === 'ko' || ready ? '' : recharge > 0 ? cooldown(recharge) : silenced ? '—' : special ? `${Math.floor(f.rage)}%` : '';
    const label = silenced && f.state !== 'ko' ? 'Silenced' : ready ? 'Ready' : value;
    const rage = special ? Math.floor(f.rage / RAGE.max * 100) : 0;
    const key = `${label}/${value}/${rage}`;
    if (this.label === key) return;
    this.label = key;
    this.value.textContent = value;
    this.value.hidden = !value;
    this.el.classList.toggle('ready', ready);
    if (this.rageFill) this.rageFill.style.width = `${rage}%`;
    const description = `${f.def[kind].name}${label ? ` · ${label}` : ''}`;
    const parent = this.el.parentElement!;
    if (parent instanceof HTMLButtonElement) {
      parent.setAttribute('aria-label', description);
      this.el.setAttribute('aria-hidden', 'true');
    }
    else this.el.setAttribute('aria-label', description);
  }
}

class FighterMarker {
  readonly el = document.createElement('div');
  private bar: HTMLElement;
  private lastHp = -1;

  constructor(readonly f: Fighter, color: string) {
    this.el.className = 'fighter-marker';
    this.el.style.setProperty('--team-color', color);
    this.el.innerHTML = '<div class="marker-health"><i></i></div>';
    this.bar = this.el.querySelector('.marker-health i')!;
  }

  update() {
    const f = this.f;
    const health = Math.max(0, Math.min(1, f.hp / f.maxHp));
    if (health !== this.lastHp) {
      this.lastHp = health;
      this.bar.style.transform = `scaleX(${health})`;
      this.el.classList.toggle('low-hp', health <= .3);
    }
  }
}

class Banner {
  ghost: number;
  hold = 0;
  lastHp: number;
  private fill: HTMLElement;
  private ghostEl: HTMLElement;
  private bar: HTMLElement;
  private num: HTMLElement;
  private guard: HTMLElement;
  private chips: HTMLElement;
  private kitReadout: HTMLElement;
  private lastChips = '';
  private cardsEl: HTMLElement | null;
  private lastCards: number | string = -1;
  private meters: SkillMeter[];
  private summaryHealth?: HTMLElement;
  private down: boolean;

  constructor(readonly el: HTMLElement, readonly f: Fighter, teamColor: string, playerLabel: string | undefined,
    inspect: (f: Fighter, kind: SkillKind, button: HTMLButtonElement) => void, loadout?: HTMLElement,
    inspectStatus?: (kinds: StatusEffect[], button: HTMLButtonElement) => void) {
    const d = f.def;
    el.style.setProperty('--team-color', teamColor);
    const compact = el.classList.contains('hud-royale-rival');
    const body = compact ? document.createElement('div') : el;
    if (compact) {
      body.className = 'hud-rival-body';
      body.id = `hud-rival-${f.idx}`;
      el.innerHTML = `<button type="button" class="hud-rival-summary" aria-controls="${body.id}" aria-expanded="false">
        <span class="hud-rival-portrait" style="background:${hex(d.color)}">${face(d, 'icon')}</span>
        <span class="hud-rival-name">${d.displayName}</span>
        <span class="hud-rival-health"><i></i></span>
      </button>`;
      this.summaryHealth = el.querySelector('.hud-rival-health i')!;
      el.append(body);
    }
    body.innerHTML = `
      <div class="portrait hud-face" style="background:${hex(d.color)}">${face(d, 'icon')}</div>
      <div class="hud-readout">
        <div class="identity">
          <div class="hud-name-line"><span class="name">${d.displayName}</span><span class="player-label"></span></div>
          <div class="hud-subline">
            <span class="title" title="${d.name} · ${d.role}">${d.name} · ${d.role}</span>
            <div class="hud-status">
              <div class="sr-readout" hidden></div>
              <div class="chips" hidden></div>
            </div>
          </div>
        </div>
        <div class="hud-health" role="group" aria-label="Health and guard">
          <div class="hud-health-tracks">
            <div class="bar"><div class="ghost"></div><div class="fill"></div></div>
            <div class="gbar" role="img" aria-label="Guard"><div></div></div>
          </div>
          <span class="hpnum"></span>
        </div>
      </div>
      <div class="skills-row" role="group" aria-label="Skills">${SKILL_KINDS.map(kind =>
        `<button type="button" class="skill-slot" data-skill-info="${kind}" aria-controls="hud-inspector" aria-expanded="false" aria-label="${kind}">${skillMeter(f, kind)}</button>`).join('')}</div>`;
    el.setAttribute('aria-label', d.displayName);
    if (playerLabel) {
      const title = el.querySelector<HTMLElement>('.player-label')!;
      title.textContent = playerLabel;
      title.title = playerLabel;
    }
    this.meters = SKILL_KINDS.map(kind => {
      const button = el.querySelector<HTMLButtonElement>(`[data-skill-info="${kind}"]`)!;
      button.onclick = () => inspect(f, kind, button);
      return new SkillMeter(button.querySelector('.skill-meter')!, f, kind);
    });
    this.fill = el.querySelector('.fill')!;
    this.ghostEl = el.querySelector('.ghost')!;
    this.bar = el.querySelector('.bar')!;
    this.num = el.querySelector('.hpnum')!;
    this.guard = el.querySelector('.gbar > div')!;
    this.chips = el.querySelector('.chips')!;
    // tap a buff/debuff badge (or the +N overflow) to read what it does
    this.chips.addEventListener('click', event => {
      const button = (event.target as Element).closest<HTMLButtonElement>('[data-status], [data-status-more]');
      if (!button || !inspectStatus) return;
      const kinds = (button.dataset.status ?? button.dataset.statusMore ?? '').split(' ').filter(Boolean) as StatusEffect[];
      inspectStatus(kinds, button);
    });
    this.kitReadout = el.querySelector('.sr-readout')!;
    this.cardsEl = loadout?.querySelector('.hcards') ?? null;
    this.ghost = f.hp;
    this.lastHp = f.hp;
    this.down = f.state === 'ko';
    el.classList.remove('low', 'down');
  }

  update(dt: number, sim: Sim) {
    const f = this.f;
    let label = '';
    if (f.state !== 'ko') {
      const variant = srVariant(f);
      if (variant) {
        const name = variant[0].toUpperCase() + variant.slice(1);
        const until = f.kit.srMounted ? f.kit.srMountUntil : f.kit.srForm ? f.kit.srFormUntil : f.kit.srBladeUntil;
        label = `${name} · ${Math.max(0, Math.ceil(until - sim.t))}s`;
      } else if (f.def.id === 'blacksmith') {
        label = `Next: ${['Cleaver', 'Rapier', 'Greatblade'][(f.kit.srLastBlade ?? 0) % 3]}`;
      } else if (f.def.id === 'observatory-keeper') {
        label = `${f.kit.vesperStars ?? 0}/3 stars${f.kit.vesperConstellation ? ' · Constellation' : ''}`;
      } else if (f.def.id === 'drone-operator' || f.def.id === 'puppeteer') {
        const drones = f.def.id === 'drone-operator';
        const kind = drones ? 'pursuit-drone' : 'puppet';
        const active = sim.hazards.filter(h => h.kind === kind && h.owner === f.idx && !h.dead).length;
        label = `${active}/2 ${drones ? 'drones' : 'puppets'}`;
      } else {
        const state = f.kit;
        switch (f.def.id) {
          case 'paleontologist': label = state.srBones === 7 ? 'Full skeleton ready' : `${['Jaw', 'Tail', 'Claw'][state.srFossilShape]} · ${state.srFieldNotes}/3`; break;
          case 'meteorologist': label = `Next: ${['Wind', 'Rain', 'Lightning'][state.srForecast - 1]}${state.srForecast !== 1 && sim.t - (state.srLastWeatherAt ?? -99) <= 4 ? ' · Front' : ''}`; break;
          case 'royal-guard': label = 'On foot'; break;
          case 'astronaut': label = state.srOrbit ? 'Moon · +25% damage' : 'Thrusters'; break;
          case 'boxer': label = `Crowd ${state.srCrowd ?? 0}/4 · ${state.srStandingEightUsed ? 'Count used' : 'Count ready'}`; break;
          case 'animal-trainer': label = state.srBulldogLost ? 'Solo · powered up' : (state.srBites ?? 0) >= 3 ? 'Bulldog · trick ready' : `Bulldog · ${state.srBites ?? 0}/3 bites`; break;
          case 'priest': label = `${state.priestResolve}/3 Resolve · ${state.priestTolls ?? 0}/3 tolls`; break;
          case 'pharmacist': label = `${state.pharmacistAntidote}/3 Antidote`; break;
          case 'author': label = `${['Tragedy', 'Comedy', 'Epic'][state.authorGenre ?? 0]} · ${state.authorPages >= 6 ? 'manuscript ready' : `${state.authorPages}/6 pages`}`; break;
          case 'deep-sea-diver': label = state.ssrSubmerged ? 'Submerged' : (state.ssrBallastAt ?? 0) > sim.t ? 'Ballast recharging' : 'Ballast ready'; break;
          case 'beekeeper': label = `${state.ssrHoney ?? 0}/3 Honey`; break;
          case 'butcher': label = state.ssrBlock ? "Butcher's Block ready" : state.ssrCatch ? 'Clean Catch ready' : ''; break;
          case 'zookeeper': label = state.ssrFeeding ? 'Due: Gorilla (call up close)' : 'Due: Rhino (call at range)'; break;
          case 'hunter': label = state.s2Prey ? 'Prey marked · sure crit' : `Tracks ${state.s2Tracks ?? 0}/3${(state.s2MacheteUntil ?? 0) > sim.t ? ' · Machete' : ' · Crossbow'}`; break;
          case 'sculptor': label = (state.s2StatueUntil ?? 0) > sim.t ? 'Living Statue' : `Patina ${state.s2Stone ?? 0}/3`; break;
          case 'inventor': label = `Next: ${['Boxing glove', 'Net', 'Rocket boots', 'Tesla coil'][(state.s2Gadget ?? 0) % 4]} · ${state.s2Ready ? 'blueprint ready' : `${state.s2Parts ?? 0}/4 parts`}`; break;
          case 'robotics-engineer': label = (state.s2SuitUntil ?? 0) > sim.t ? 'Suited up' : `Energy ${state.s2Energy ?? 0}/5${state.s2BoltDownAt ? ' · Bolt down' : ''}`; break;
          case 'gunsmith': label = `${['Revolver', 'Shotgun', 'Rifle'][(state.s2Gun ?? 0) % 3]} next · ${state.s2Loaded ? ['Incendiary', 'Armour-piercing', 'Ricochet'][((state.s2Round ?? 1) - 1) % 3] + ' loaded' : `${4 - (state.s2Shots ?? 0)} shots`}`; break;
          case 'epidemiologist': label = state.s2Spores ? `Outbreak · ${state.s2Spores} spores` : ''; break;
          case 'tattoo-artist': label = `${(state.s2Next ?? 0) % 2 ? 'Dragon' : 'Serpent'} next · Ink ${state.s2Ink ?? 0}/5`; break;
          case 'botanist': label = `${state.s2Specimens ?? 0}/3 specimens grown`; break;
          case 'gambler': label = `Pot ${state.s2Chips ?? 0}/5 · ${state.s2Foot ? 'Foot used' : "Rabbit's foot"}`; break;
          case 'quantum-physicist': label = [(state.passiveReadyAt ?? 0) <= sim.t ? 'Superposed' : '', state.s2LinkOn && (state.s2LinkUntil ?? 0) > sim.t ? 'Entangled' : ''].filter(Boolean).join(' · '); break;
          case 'mentalist': label = [state.ssrMarkedUntil > sim.t ? `Suggestion · ${Math.ceil(state.ssrMarkedUntil - sim.t)}s` : '', state.ssrStrings ? `Strings ${state.ssrStrings}/2` : ''].filter(Boolean).join(' · '); break;
        }
      }
      if ((f.kit.srXrayUntil ?? 0) > sim.t) label = 'Exposed · +12% damage';
    }
    if (this.kitReadout.textContent !== label) {
      this.kitReadout.textContent = label;
      this.kitReadout.hidden = !label;
    }
    if (f.hp < this.lastHp) {
      if (this.lastHp - f.hp > f.maxHp * 0.06) {
        this.bar.classList.remove('shake');
        void this.bar.offsetWidth;
        this.bar.classList.add('shake');
      }
      this.hold = 0.35;
    }
    this.lastHp = f.hp;
    if (this.hold > 0) this.hold -= dt;
    else this.ghost += (f.hp - this.ghost) * Math.min(1, dt * 6);
    if (this.ghost < f.hp) this.ghost = f.hp;
    const down = f.state === 'ko';
    const pct = down ? 0 : f.hp / f.maxHp;
    if (down) this.ghost = 0;
    setStyle(this.fill, 'width', `${(pct * 100).toFixed(2)}%`);
    setStyle(this.ghostEl, 'width', `${(this.ghost / f.maxHp * 100).toFixed(2)}%`);
    this.bar.classList.toggle('low', pct < 0.3);
    this.el.classList.toggle('low', pct < 0.3 && !down);
    this.el.classList.toggle('down', down);
    if (down && !this.down && !reducedMotion()) {
      const frames = [{ transform: 'translateY(0)' }, { transform: 'translateY(2px)' }, { transform: 'translateY(0)' }];
      for (const target of [this.el, ...this.el.querySelectorAll('.hud-rival-summary, .hud-rival-body')]) {
        if (target.getClientRects().length) target.animate(frames, { duration: 260, easing: 'ease-out' });
      }
    }
    this.down = down;
    if (this.summaryHealth) {
      setStyle(this.summaryHealth, 'transform', `scaleX(${Math.max(0, pct).toFixed(4)})`);
      const summary = this.summaryHealth.closest('button')!;
      const label = `${f.def.displayName} · ${f.state === 'ko' ? 'Eliminated' : `${Math.ceil(pct * 100)}% HP`}`;
      if (summary.getAttribute('aria-label') !== label) summary.setAttribute('aria-label', label);
    }
    const hp = down ? 'KO' : this.el.classList.contains('hud-royale-rival')
      ? `${Math.ceil(pct * 100)}%` : `${Math.ceil(f.hp)} / ${f.maxHp}`;
    if (this.num.textContent !== hp) this.num.textContent = hp;
    setStyle(this.guard, 'width', `${down ? 0 : f.guard.toFixed(1)}%`);
    setStyle(this.guard, 'background', f.guard > 50 ? '#8fd3ff' : f.guard > 25 ? '#ffd25a' : '#ff5a46');
    for (const meter of this.meters) meter.update();

    // gacha cards held (newest last); the Cards panel (B) has the details
    const cardKey = f.loadout ? JSON.stringify(f.loadout) : f.cards.length;
    if (this.cardsEl && cardKey !== this.lastCards) {
      this.lastCards = cardKey;
      // new Gacha: one icon per slot with its level; legacy: one icon per card
      this.cardsEl.innerHTML = f.loadout
        ? Object.entries(f.loadout).flatMap(([id, level]) => {
          const c = cardOf(id);
          if (!c) return [];
          const family = (c as { family?: string }).family;
          const look = family === 'evolution' ? 4 : level;
          return [`<span class="hcard" title="${c.name}${family === 'tool' || family === 'perk' ? ` · level ${level}` : ''}: ${c.simple}">${cardIcon(c, 'cicon', look)}${family === 'tool' || family === 'perk' ? stars(level) : ''}</span>`];
        }).join('')
        : f.cards.map(cardOf).filter(Boolean).map((c) => `<span title="${c!.name}: ${c!.simple}">${cardIcon(c!)}</span>`).join('');
      // the tray keeps its place while empty: a first card must not resize the dock or move the arena
      this.cardsEl.parentElement!.classList.toggle('empty', !this.cardsEl.childElementCount);
    }

    const { html } = statusBadges(f, 4);
    if (html !== this.lastChips) {
      this.chips.innerHTML = this.lastChips = html;
      this.chips.hidden = !html;
    }
  }
}

export class Hud {
  private banners: Banner[] = [];
  private markers: FighterMarker[] = [];
  private markerLayer = $('#fighter-markers');
  private stageWidth = 0;
  private stageHeight = 0;
  private allies = $('#hud-allies');
  private rivals = $('#hud-rivals');
  private loadouts = $('.hud-loadouts');
  private inspector = $('#hud-inspector');
  private inspected?: { button: HTMLButtonElement; kind: SkillKind; f: Fighter; label: string };
  private rivalCard?: HTMLButtonElement;
  private north = $('.hud-north');
  private dock = $('.hud-dock');
  private root = $('#hud');
  arenaInsets = { top: 0, bottom: 0 };
  private toolbar = $('#controls');
  private timer = $('#timer');
  private timerPulse?: Animation;
  private overtime = $('#overtime-indicator');
  private bleed = $('#overtime-bleed');
  private ownSide?: BattleSide;
  private nextDraft = $('#next-draft');
  private draftAlert = $('#draft-alert');
  private eliminationFeed = $('#elimination-feed');
  private eliminations: { item: HTMLLIElement; remaining: number }[] = [];
  private vig = [$('#vig0'), $('#vig1')];
  private flashEl = $('#flash');
  private callEl = $('#callout');
  private announcement = 0;
  private announcementPriority = 0;

  constructor() {
    const stage = $('#stage');
    this.stageWidth = stage.clientWidth;
    this.stageHeight = stage.clientHeight;
    const measure = () => {
      this.layoutDuel();
      const frame = stage.getBoundingClientRect();
      this.stageWidth = frame.width;
      this.stageHeight = frame.height;
      if (!frame.height) return;
      stage.classList.toggle('hud-short', frame.width > frame.height && frame.height <= 480);
      const toolbarHeight = this.toolbar.getBoundingClientRect().height;
      stage.style.setProperty('--fight-toolbar-height', `${toolbarHeight}px`);
      this.arenaInsets.top = (this.north.getBoundingClientRect().bottom - frame.top) / frame.height;
      this.arenaInsets.bottom = (frame.bottom - this.dock.getBoundingClientRect().top) / frame.height;
      stage.style.setProperty('--hud-dock-edge', `${this.arenaInsets.bottom * 100}%`);
    };
    const observer = new ResizeObserver(measure);
    for (const el of [stage, this.north, this.dock, this.toolbar]) observer.observe(el);
    this.inspector.querySelector('button')!.onclick = () => this.closeSkillInfo(true);
    stage.addEventListener('pointerdown', event => {
      const target = event.target as Element;
      if (!target.closest('#hud-inspector, [data-skill-info], [data-status], [data-status-more]')) this.closeSkillInfo();
      if (!target.closest('#hud-inspector, .hud-royale-rival')) this.closeRivalCard();
    });
  }

  setup(sim: Sim, teamColors: string[], yours?: BattleSide, playerNames?: string[]) {
    this.closeSkillInfo();
    this.closeRivalCard();
    this.timerPulse?.cancel();
    this.timer.textContent = String(Math.max(0, Math.ceil(sim.timeLimit - sim.t)));
    this.root.classList.toggle('hud-duel', !sim.opts.royale && sim.fighters.length === 2);
    this.layoutDuel();
    this.markers = sim.fighters.map(f => new FighterMarker(f, teamColors[f.team]));
    this.markerLayer.replaceChildren(...this.markers.map(marker => marker.el));
    this.markerLayer.hidden = true;
    this.allies.replaceChildren();
    this.rivals.replaceChildren();
    this.loadouts.replaceChildren();
    this.loadouts.hidden = true;
    const ownSide = yours ?? sim.fighters[0]?.team;
    this.ownSide = ownSide;
    this.rivals.style.setProperty('--rival-count', String(Math.max(1, sim.fighters.filter(f => f.team !== ownSide).length)));
    this.allies.setAttribute('aria-label', yours === undefined && !playerNames ? 'Blue team' : 'Your fighters');
    this.rivals.setAttribute('aria-label', sim.opts.royale ? 'Battle Royale opponents' : 'Opposing fighters');
    const hasLoadout = !!sim.opts.draftRules || sim.fighters.some(f => f.cards.length > 0);
    const label = (side: BattleSide) => {
      const name = playerNames?.[side] || (sim.opts.royale ? `Player ${side + 1}` : '');
      return side === yours ? (name && name !== 'You' ? `${name} (you)` : 'You') : name;
    };
    this.banners = sim.fighters.map(f => {
      const local = f.team === ownSide;
      const el = document.createElement('article');
      el.className = `banner${local ? ' hud-local' : sim.opts.royale ? ' hud-royale-rival' : ''}`;
      (local ? this.allies : this.rivals).append(el);
      let loadout: HTMLElement | undefined;
      if (local && hasLoadout && !this.loadouts.childElementCount) {
        loadout = document.createElement('div');
        loadout.className = 'hud-picked empty';
        loadout.innerHTML = '<span class="hud-picked-label">Picked cards</span><div class="hcards"></div>';
        this.loadouts.append(loadout);
      }
      const banner = new Banner(el, f, teamColors[f.team], label(f.team), (fighter, kind, button) => {
        this.openSkillInfo(fighter, kind, button);
      }, loadout, (kinds, button) => this.openStatusInfo(f, kinds, button));
      const summary = el.querySelector<HTMLButtonElement>('.hud-rival-summary');
      if (summary) summary.onclick = () => {
        const wasOpen = this.rivalCard === summary;
        this.closeSkillInfo();
        this.closeRivalCard();
        if (wasOpen) return;
        this.rivalCard = summary;
        el.classList.add('hud-rival-expanded');
        summary.setAttribute('aria-expanded', 'true');
      };
      return banner;
    });
    this.overtime.hidden = true;
    this.overtime.textContent = 'Overtime';
    this.overtime.title = `Losing ${OVERTIME_HP_DRAIN * 100}% max HP per second`;
    this.overtime.setAttribute('aria-label', `Overtime. ${this.overtime.title}`);
    this.bleed.classList.remove('active');
    this.nextDraft.hidden = true;
    this.draftAlert.textContent = '';
    this.eliminationFeed.replaceChildren();
    this.eliminations.length = 0;
    this.callEl.className = '';
    this.announcement = 0;
  }

  private layoutDuel() {
    const paired = this.root.classList.contains('hud-duel') && !document.body.classList.contains('portrait');
    const parent = paired ? this.dock : this.north;
    if (this.rivals.parentElement === parent) return;
    this.closeSkillInfo();
    if (paired) this.allies.after(this.rivals);
    else this.north.prepend(this.rivals);
  }

  private openSkillInfo(f: Fighter, kind: SkillKind, button: HTMLButtonElement) {
    if (this.inspected?.button === button) return void this.closeSkillInfo();
    this.closeSkillInfo();
    this.inspected = { f, kind, button, label: '' };
    button.setAttribute('aria-expanded', 'true');
    const rival = this.rivals.contains(button) && this.north.contains(button);
    this.inspector.classList.toggle('hud-inspector-rival', rival);
    (rival ? this.north : this.north.parentElement!).append(this.inspector);
    this.inspector.querySelector('.hud-inspect-icon')!.innerHTML = skillIcon(f.def.id, kind);
    this.inspector.querySelector('h2')!.textContent = f.def[kind].name;
    this.inspector.querySelector('p')!.textContent = f.def[kind].detailed || f.def[kind].simple;
    this.inspector.hidden = false;
    this.updateSkillInfo();
    if (button.matches(':focus-visible')) this.inspector.querySelector('h2')!.focus({ preventScroll: true });
  }

  private openStatusInfo(f: Fighter, kinds: StatusEffect[], button: HTMLButtonElement) {
    if (this.inspected?.button === button) return void this.closeSkillInfo();
    this.closeSkillInfo();
    if (!kinds.length) return;
    // a status panel never relabels itself from a skill meter: kind 'status' skips updateSkillInfo
    this.inspected = { f, kind: 'status' as SkillKind, button, label: 'status' };
    const rival = this.rivals.contains(button) && this.north.contains(button);
    this.inspector.classList.toggle('hud-inspector-rival', rival);
    (rival ? this.north : this.north.parentElement!).append(this.inspector);
    const infos = kinds.map(statusInfo);
    const first = infos[0];
    const icon = this.inspector.querySelector<HTMLElement>('.hud-inspect-icon')!;
    icon.innerHTML = `<span class="status-badge ${first.harmful ? 'harmful' : 'helpful'} hud-status-icon">${first.icon}</span>`;
    this.inspector.querySelector('h2')!.textContent = infos.length > 1 ? 'More effects' : first.label;
    this.inspector.querySelector('p')!.textContent = infos.map(i => infos.length > 1 ? `${i.label}: ${i.description}` : i.description).join('\n');
    const stacks = infos.length === 1 ? f.statuses.find(s => s.kind === kinds[0]) : undefined;
    this.inspector.querySelector('.hud-inspect-meta')!.textContent = [f.def.displayName, first.harmful ? 'Debuff' : 'Buff',
      stacks && stacks.remaining < 99 ? `${stacks.remaining.toFixed(1)}s left` : '', stacks && stacks.stacks > 1 ? `${stacks.stacks} stacks` : '']
      .filter(Boolean).join(' · ');
    this.inspector.hidden = false;
    window.clearTimeout(this.statusTimer);
    this.statusTimer = window.setTimeout(() => { if (this.inspected?.button === button) this.closeSkillInfo(); }, 4000);
  }
  private statusTimer = 0;

  closeSkillInfo(restoreFocus = false) {
    if (!this.inspected) return false;
    const { button } = this.inspected;
    this.inspected = undefined;
    this.inspector.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (restoreFocus) button.focus({ preventScroll: true });
    return true;
  }

  dismissDetails() {
    return this.closeSkillInfo(true) || this.closeRivalCard(true);
  }

  private closeRivalCard(restoreFocus = false) {
    const button = this.rivalCard;
    if (!button) return false;
    button.setAttribute('aria-expanded', 'false');
    button.parentElement!.classList.remove('hud-rival-expanded');
    this.rivalCard = undefined;
    if (restoreFocus) button.focus({ preventScroll: true });
    return true;
  }

  private updateSkillInfo() {
    if (!this.inspected || this.inspected.label === 'status') return;
    const { f, kind, button } = this.inspected;
    const rule = kind === 'special' ? 'Ready at full rage' : kind === 'active' ? `${f.def.active.cooldown}s base cooldown`
      : f.def.passive.cooldown === undefined ? '' : `${f.def.passive.cooldown}s passive timer`;
    const state = button.getAttribute('aria-label')?.slice(f.def[kind].name.length + 3);
    const label = [f.def.displayName, kind, rule, f.state === 'ko' ? 'Knocked out' : state].filter(Boolean).join(' · ');
    if (this.inspected.label === label) return;
    this.inspected.label = label;
    this.inspector.querySelector('.hud-inspect-meta')!.textContent = label;
  }

  update(sim: Sim, dt: number, showDraft: boolean) {
    this.announcement = Math.max(0, this.announcement - dt);
    const overtime = sim.overtime && !sim.over;
    this.overtime.hidden = !overtime;
    const bleeding = overtime && sim.fighters.some(f => f.team === this.ownSide && f.hp > 0);
    this.bleed.classList.toggle('active', bleeding);
    if (bleeding) {
      const elapsed = Math.max(0, sim.t - (sim.overtimeAt ?? sim.t));
      const pulse = elapsed < 1 ? 0 : Math.exp(-5 * (elapsed % 1));
      this.bleed.style.setProperty('--bleed-strength', (.4 + pulse * .32).toFixed(2));
    }
    const draftIn = showDraft ? sim.nextDraftIn : null;
    const draftLabel = draftIn === null ? '' : `Draft · ${Math.max(1, Math.ceil(draftIn))}s`;
    const soon = draftIn !== null && draftIn <= 5;
    this.nextDraft.hidden = !draftLabel;
    this.nextDraft.classList.toggle('approaching', soon);
    const rerollSoon = draftIn !== null && draftIn <= 3;
    this.nextDraft.classList.toggle('reroll-soon', rerollSoon);
    const alert = rerollSoon ? 'Card draft in three seconds' : soon ? 'Card draft approaching' : '';
    if (this.draftAlert.textContent !== alert) this.draftAlert.textContent = alert;
    if (this.nextDraft.textContent !== draftLabel) this.nextDraft.textContent = draftLabel;
    for (const entry of this.eliminations) entry.remaining -= dt;
    while (this.eliminations[0]?.remaining <= 0) this.eliminations.shift()!.item.remove();
    for (const b of this.banners) b.update(dt, sim);
    const noLoadout = !this.loadouts.firstElementChild;
    if (this.loadouts.hidden !== noLoadout) this.loadouts.hidden = noLoadout;
    this.updateSkillInfo();
    const left = Math.max(0, Math.ceil(sim.timeLimit - sim.t));
    const time = String(left);
    this.timer.classList.toggle('urgent', left <= 10);
    this.timer.classList.toggle('critical', left <= 3);
    if (this.timer.textContent !== time) {
      this.timer.textContent = time;
      this.timerPulse?.cancel();
      if (left <= 10 && left > 0 && !sim.over && !reducedMotion()) {
        this.timerPulse = this.timer.animate([
          { transform: `scale(${left <= 3 ? 1.19 : 1.1})` },
          { transform: 'scale(1)' },
        ], { duration: 360, easing: 'cubic-bezier(.18,.72,.3,1)' });
      }
    }
    [0, 1].forEach((team) => this.vig[team].classList.toggle('on', !overtime && !sim.opts.royale && sim.fighters.some((f) => f.team === team && f.state !== 'ko' && f.hp / f.maxHp < 0.3)));
  }

  elimination(victim: string, attacker?: string) {
    const item = document.createElement('li');
    item.textContent = attacker ? `${attacker} knocked out ${victim}` : `${victim} eliminated`;
    if (this.eliminations.length === 2) this.eliminations.shift()!.item.remove();
    this.eliminationFeed.append(item);
    this.eliminations.push({ item, remaining: 5 });
  }

  trackFighters(
    visible: boolean,
    screen: { width: number; height: number },
    anchor: (idx: number) => { x: number; y: number } | undefined,
  ) {
    this.markerLayer.hidden = !visible;
    if (!visible) return;
    const compact = this.stageWidth < 700 || this.markers.length > 2;
    this.markerLayer.classList.toggle('compact', compact);
    const sx = this.stageWidth / screen.width, sy = this.stageHeight / screen.height;
    const separation = compact ? 47 : 64;
    const minimum = separation / 2 + 4;
    const clampX = (x: number) => Math.max(minimum, Math.min(this.stageWidth - minimum, x));
    const placements = this.markers.flatMap(marker => {
      const p = marker.f.state === 'ko' ? undefined : anchor(marker.f.idx);
      marker.el.hidden = !p;
      if (!p) return [];
      marker.update();
      return [{ marker, x: clampX(p.x * sx), y: p.y * sy - 5, height: compact ? 5 : 6 }];
    }).sort((a, b) => b.y - a.y);
    const placed: typeof placements = [];
    for (const placement of placements) {
      const { marker, height } = placement;
      let closest = { x: placement.x, y: placement.y, cost: Infinity };
      for (const offset of [0, -separation * .65, separation * .65, -separation, separation]) {
        const x = clampX(placement.x + offset);
        let y = placement.y;
        // Check the lowest occupied position first so lifting the marker can clear the full stack.
        for (const prior of placed) {
          if (Math.abs(prior.x - x) < separation && y - height < prior.y + 3 && y > prior.y - prior.height - 3) {
            y = prior.y - prior.height - 3;
          }
        }
        const cost = Math.abs(x - placement.x) * .85 + placement.y - y;
        if (y >= height + 3 && cost < closest.cost) closest = { x, y, cost };
      }
      marker.el.hidden = !Number.isFinite(closest.cost);
      if (marker.el.hidden) continue;
      const { x, y } = closest;
      // sub-pixel steps: whole-pixel rounding made the markers tick against the smoothly moving sprites
      setStyle(marker.el, 'transform', `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`);
      placed.push({ marker, x, y, height });
      placed.sort((a, b) => b.y - a.y);
    }
  }

  skillFired(idx: number, kind: 'active' | 'special') {
    const meter = this.banners.find(b => b.f.idx === idx)?.el.querySelector(`.skill-meter.${kind}`);
    meter?.animate([{ boxShadow: '0 0 0 2px #ffd166' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 360 });
  }

  flash(opacity = 0.8, ms = 180) {
    this.flashEl.animate([{ opacity }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
  }

  /** The large banner has one slot for combat announcements. */
  announce(text: string, color: string, priority: 1 | 2) {
    if (this.announcement > 0 && priority <= this.announcementPriority) return;
    this.callout(text, color, true);
    this.announcement = 1.4;
    this.announcementPriority = priority;
  }

  callout(text: string, color = '#ffd23f', combat = false) {
    this.callEl.textContent = text;
    this.callEl.style.color = color;
    this.callEl.classList.remove('show');
    this.callEl.classList.toggle('combat', combat);
    void this.callEl.offsetWidth;
    this.callEl.classList.add('show');
  }
}
