import type { FighterDef } from '../sim/types';
import { face } from './face';
import { arenaCoverUrl, charArt } from '../render/art';
import { isArenaId, type ArenaId } from '../data/arenas';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** How long the VS splash holds the fight (seconds); a click skips it. */
/** The bust, scaled by its measured head size so every hero's head reads the same size (tools/art/bustSize.ts). */
export function bustScaled(d: FighterDef): string {
  const k = charArt(d.id)?.bustScale ?? 1;
  return `<div class="in-bust-art" style="height:100%;transform:scale(${k});transform-origin:50% 30%">${face(d, 'bust')}</div>`;
}

export const INTRO_DUR = 2.3;

/**
 * Pre-fight VS splash: each side's busts slam in from its edge on a team-coloured band with
 * names and roles, a VS stamp lands in the middle, then it all wipes away into "FIGHT!".
 */
export class Intro {
  private el: HTMLElement;
  private timer = 0;

  constructor(stage: HTMLElement, onSkip: () => void) {
    this.el = document.createElement('div');
    this.el.id = 'intro';
    this.el.style.setProperty('--intro-duration', `${INTRO_DUR}s`);
    this.el.addEventListener('click', onSkip);
    stage.appendChild(this.el);
  }

  /** Presentation only: when the local player is on team 1 their side is drawn first (left / top) and keeps its own colour. */
  play(blue: FighterDef[], red: FighterDef[], label: string, arena: ArenaId, localSide?: number) {
    const flip = localSide === 1;
    const side = (team: FighterDef[], cls: string) => `
      <div class="in-side ${cls}">
        <div class="in-busts">${team.map((d, i) => `<div class="in-bust" style="--d:${i * 0.08}s">${bustScaled(d)}</div>`).join('')}</div>
        <div class="in-names">${team.map((d) => `<div class="in-name"><b style="--c:${hex(d.accent)}">${esc(d.displayName)}</b><span>${esc(d.name)} · ${esc(d.role)}</span></div>`).join('')}</div>
      </div>`;
    this.el.innerHTML = `
      ${isArenaId(arena) ? `<img class="in-arena-cover" src="${arenaCoverUrl(arena)}" alt="">` : ''}
      <div class="in-band blue"></div><div class="in-band red"></div>
      ${flip ? `${side(red, 'blue')}${side(blue, 'red')}` : `${side(blue, 'blue')}${side(red, 'red')}`}
      <div class="in-vs">VS</div>
      <div class="in-label">${esc(label)}</div>
      <div class="in-skip">click to skip</div>`;
    this.el.className = '';
    void this.el.offsetWidth;
    this.el.className = `show n${Math.max(blue.length, red.length)}${flip ? ' flip' : ''}`;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.stop(), INTRO_DUR * 1000);
  }

  stop() {
    clearTimeout(this.timer);
    this.el.className = '';
  }
}
