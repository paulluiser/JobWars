import { srVariant } from '../render/srArt';
import type { Sim } from '../sim/sim';
import type { BattleSide, Fighter } from '../sim/types';
import { face } from './face';
import { cardIcon, cardOf, stars } from './cards';
import { skillIcon, type SkillKind } from './skillArt';
import { OVERTIME_HP_DRAIN, RAGE } from '../sim/constants';
import { statusBadges } from './combatStatus';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

const cooldown = (seconds: number) => `${Math.ceil(seconds)}s`;

function skillMeter(f: Fighter, kind: SkillKind) {
  return `<span class="skill-meter ${kind}" role="img">${skillIcon(f.def.id, kind)}<span class="meter-value" aria-hidden="true"></span>${kind === 'special' ? '<span class="rage-track" aria-hidden="true"><i></i></span>' : ''}</span>`;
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
    this.el.setAttribute('aria-label', description);
    this.el.parentElement!.title = description;
  }
}

class FighterMarker {
  readonly el = document.createElement('div');
  private bar: HTMLElement;
  private statuses: HTMLElement;
  private meters: SkillMeter[];
  private lastHp = -1;
  private lastStatus = '';

  constructor(readonly f: Fighter, color: string) {
    this.el.className = 'fighter-marker';
    this.el.style.setProperty('--team-color', color);
    this.el.innerHTML = `<div class="marker-health"><i></i></div>
      <div class="marker-skills"><span>${skillMeter(f, 'active')}</span><span>${skillMeter(f, 'special')}</span></div>
      <div class="marker-status"></div>`;
    this.bar = this.el.querySelector('.marker-health i')!;
    this.statuses = this.el.querySelector('.marker-status')!;
    this.meters = [...this.el.querySelectorAll<HTMLElement>('.skill-meter')].map((el, i) => new SkillMeter(el, f, i === 0 ? 'active' : 'special'));
  }

  update(limit: number) {
    const f = this.f;
    const health = Math.max(0, Math.min(1, f.hp / f.maxHp));
    if (health !== this.lastHp) {
      this.lastHp = health;
      this.bar.style.transform = `scaleX(${health})`;
      this.el.classList.toggle('low-hp', health <= .3);
    }
    for (const meter of this.meters) meter.update();
    const { html } = statusBadges(f, limit);
    if (html !== this.lastStatus) {
      this.statuses.innerHTML = this.lastStatus = html;
      this.statuses.hidden = !html;
    }
    return !!html;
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
  private cardsEl: HTMLElement;
  private lastCards: number | string = -1;
  private meters: SkillMeter[];

  constructor(readonly el: HTMLElement, readonly f: Fighter, teamColor: string, playerLabel?: string) {
    const d = f.def;
    el.style.setProperty('--team-color', teamColor);
    el.innerHTML = `
      <div class="banner-header">
        <div class="portrait" style="background:${hex(d.color)}">${face(d, 'icon')}</div>
        <div class="identity"><span class="name">${d.displayName}</span><span class="title">${d.name} · ${d.role}</span></div>
      </div>
      <div class="info">
        <div class="health-label"><span>HP</span><span class="hpnum"></span></div>
        <div class="bar"><div class="ghost"></div><div class="fill"></div></div>
        <div class="gbar" role="img" aria-label="Guard"><div></div></div>
        <div class="skills-row">${(['passive', 'active', 'special'] as const).map(kind =>
          `<span class="skill-slot ${kind}">${skillMeter(f, kind)}<span class="skill-name">${d[kind].name}</span></span>`).join('')}</div>
        <div class="sr-readout" hidden></div>
        <div class="chips" hidden></div>
        <div class="hcards"></div>
      </div>`;
    if (playerLabel) {
      const title = el.querySelector<HTMLElement>('.title')!;
      title.textContent = playerLabel;
      title.title = playerLabel;
    }
    this.meters = (['passive', 'active', 'special'] as const).map(kind => new SkillMeter(el.querySelector(`.skill-meter.${kind}`)!, f, kind));
    this.fill = el.querySelector('.fill')!;
    this.ghostEl = el.querySelector('.ghost')!;
    this.bar = el.querySelector('.bar')!;
    this.num = el.querySelector('.hpnum')!;
    this.guard = el.querySelector('.gbar > div')!;
    this.chips = el.querySelector('.chips')!;
    this.kitReadout = el.querySelector('.sr-readout')!;
    this.cardsEl = el.querySelector('.hcards')!;
    this.ghost = f.hp;
    this.lastHp = f.hp;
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
        label = `${f.kit.vesperStars ?? 0}/3 stars`;
      } else if (f.def.id === 'drone-operator' || f.def.id === 'puppeteer') {
        const drones = f.def.id === 'drone-operator';
        const kind = drones ? 'pursuit-drone' : 'puppet';
        const active = sim.hazards.filter(h => h.kind === kind && h.owner === f.idx && !h.dead).length;
        label = `${active}/2 ${drones ? 'drones' : 'puppets'}`;
      } else {
        const state = f.kit;
        switch (f.def.id) {
          case 'paleontologist': label = `${['Jaw', 'Tail', 'Claw'][state.srFossilShape]} · ${state.srFieldNotes}/3`; break;
          case 'meteorologist': label = `Next: ${['Wind', 'Rain', 'Lightning'][state.srForecast - 1]}`; break;
          case 'royal-guard': label = 'On foot'; break;
          case 'astronaut': label = state.srOrbit ? 'Moon · +25% damage' : 'Thrusters'; break;
          case 'boxer': label = state.srStandingEightUsed ? 'Beat the Count used' : 'Beat the Count ready'; break;
          case 'animal-trainer': label = state.srBulldogLost ? 'Solo · powered up' : 'Bulldog · enraged'; break;
          case 'priest': label = `${state.priestResolve}/3 Resolve`; break;
          case 'pharmacist': label = `${state.pharmacistAntidote}/3 Antidote`; break;
          case 'author': label = state.authorPages >= 6 ? 'Manuscript ready' : `${state.authorPages}/6 pages`; break;
          case 'deep-sea-diver': label = state.ssrSubmerged ? 'Submerged' : (state.ssrBallastAt ?? 0) > sim.t ? 'Ballast recharging' : 'Ballast ready'; break;
          case 'beekeeper': label = `${state.ssrHoney ?? 0}/3 Honey`; break;
          case 'butcher': label = state.ssrCatch ? 'Clean Catch ready' : ''; break;
          case 'zookeeper': label = state.ssrFeeding ? 'Next: Gorilla Slam' : 'Next: Rhino Charge'; break;
          case 'mentalist': label = state.ssrMarkedUntil > sim.t ? `Suggestion · ${Math.ceil(state.ssrMarkedUntil - sim.t)}s` : ''; break;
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
    const pct = f.hp / f.maxHp;
    this.fill.style.width = `${pct * 100}%`;
    this.ghostEl.style.width = `${(this.ghost / f.maxHp) * 100}%`;
    this.bar.classList.toggle('low', pct < 0.3);
    this.el.classList.toggle('low', pct < 0.3 && f.state !== 'ko');
    this.el.classList.toggle('down', f.state === 'ko');
    this.num.textContent = this.el.classList.contains('royale-banner')
      ? f.state === 'ko' ? 'Eliminated' : `${Math.ceil(pct * 100)}%`
      : `${Math.ceil(f.hp)} / ${f.maxHp}`;
    this.guard.style.width = `${f.guard}%`;
    this.guard.style.background = f.guard > 50 ? '#8fd3ff' : f.guard > 25 ? '#ffd25a' : '#ff5a46';
    for (const meter of this.meters) meter.update();

    // gacha cards held (newest last); the Cards panel (B) has the details
    const cardKey = f.loadout ? JSON.stringify(f.loadout) : f.cards.length;
    if (cardKey !== this.lastCards) {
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
  private royale = $('#royale-hud');
  private timer = $('#timer');
  private seedEl = $('#seed');
  private overtime = $('#overtime-indicator');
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
    new ResizeObserver(([entry]) => {
      this.stageWidth = entry.contentRect.width;
      this.stageHeight = entry.contentRect.height;
    }).observe(stage);
  }

  setup(sim: Sim, teamColors: string[], yours?: BattleSide, playerNames?: string[]) {
    this.markers = sim.fighters.map(f => new FighterMarker(f, teamColors[f.team]));
    this.markerLayer.replaceChildren(...this.markers.map(marker => marker.el));
    this.markerLayer.hidden = true;
    this.royale.hidden = !sim.opts.royale;
    this.royale.replaceChildren();
    const label = (side: BattleSide) => {
      const name = playerNames?.[side] || (sim.opts.royale ? `Player ${side + 1}` : '');
      return name && side === yours ? `${name} (you)` : name;
    };
    if (sim.opts.royale) {
      this.banners = sim.fighters.map((f) => {
        const el = document.createElement('div');
        el.className = f.team === yours ? 'banner royale-banner local' : 'banner royale-banner';
        this.royale.append(el);
        return new Banner(el, f, teamColors[f.team], label(f.team));
      });
    } else {
      // Blue takes #b0, #b2 (left). Red takes #b1, #b3 (right).
      const seen = [0, 0];
      this.banners = sim.fighters.map((f) => new Banner($(`#b${f.team + 2 * seen[f.team]++}`), f, teamColors[f.team], label(f.team)));
    }
    for (let i = 0; i < 4; i++) $(`#b${i}`).hidden = !this.banners.some((b) => b.el.id === `b${i}`);
    this.seedEl.textContent = ''; // seeds stay internal (replays, share links)
    this.overtime.hidden = true;
    this.overtime.textContent = `Overtime · −${OVERTIME_HP_DRAIN * 100}% max HP/s`;
    this.nextDraft.hidden = true;
    this.draftAlert.textContent = '';
    this.eliminationFeed.replaceChildren();
    this.eliminations.length = 0;
    this.callEl.className = '';
    this.announcement = 0;
  }

  update(sim: Sim, dt: number, showDraft: boolean) {
    this.announcement = Math.max(0, this.announcement - dt);
    this.overtime.hidden = !sim.overtime || sim.over;
    const draftIn = showDraft ? sim.nextDraftIn : null;
    const draftLabel = draftIn === null ? '' : `Next draft in ${Math.max(1, Math.ceil(draftIn))}s`;
    const soon = draftIn !== null && draftIn <= 5;
    this.nextDraft.hidden = !draftLabel;
    this.nextDraft.classList.toggle('approaching', soon);
    const rerollSoon = draftIn !== null && draftIn <= 3;
    this.nextDraft.classList.toggle('reroll-soon', rerollSoon);
    const alert = rerollSoon ? 'Card draft in three seconds' : soon ? 'Card draft approaching' : '';
    if (this.draftAlert.textContent !== alert) this.draftAlert.textContent = alert;
    // the last three seconds count down to the pause: the draft never arrives unannounced
    const label = rerollSoon ? `Card draft in ${Math.max(1, Math.ceil(draftIn))}…` : draftLabel;
    this.nextDraft.classList.toggle('imminent', rerollSoon);
    if (this.nextDraft.textContent !== label) this.nextDraft.textContent = label;
    for (const entry of this.eliminations) entry.remaining -= dt;
    while (this.eliminations[0]?.remaining <= 0) this.eliminations.shift()!.item.remove();
    for (const b of this.banners) b.update(dt, sim);
    const left = Math.max(0, Math.ceil(sim.timeLimit - sim.t));
    this.timer.textContent = String(left);
    this.timer.classList.toggle('urgent', left <= 10);
    [0, 1].forEach((team) => this.vig[team].classList.toggle('on', !sim.opts.royale && sim.fighters.some((f) => f.team === team && f.state !== 'ko' && f.hp / f.maxHp < 0.3)));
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
      const status = marker.update(compact ? 2 : 3);
      return [{ marker, x: clampX(p.x * sx), y: p.y * sy - 5, height: (compact ? 25 : 29) + (status ? 16 : 0) }];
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
      marker.el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -100%)`;
      placed.push({ marker, x, y, height });
      placed.sort((a, b) => b.y - a.y);
    }
  }

  skillFired(idx: number, kind: 'active' | 'special') {
    const selector = `.skill-meter.${kind}`;
    const card = this.banners.find(b => b.f.idx === idx)?.el.querySelector(selector);
    const overhead = this.markers[idx]?.el.querySelector(selector);
    for (const meter of [card, overhead]) {
      if (!meter) continue;
      meter.animate([{ boxShadow: '0 0 0 2px #ffd166' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 360 });
    }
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
