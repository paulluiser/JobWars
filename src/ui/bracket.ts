import type { FighterDef } from '../sim/types';
import { champion, nextMatch, roundName, type Entry, type Match, type Tournament } from '../modes/tournament';
import { face } from './face';
import { uiArtUrl } from '../render/art';
import { icon } from './icons';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export interface BracketActions {
  watch: () => void;
  skip: () => void;
  skipRound: () => void;
  skipAll: () => void;
  quit: () => void;
  again: () => void;
}

/**
 * The bracket board: one column per round, the next match highlighted, results written in
 * as they come. From here you watch the next match or let the rest play out instantly.
 */
export function renderBracket(panel: HTMLElement, t: Tournament, byId: (id: string) => FighterDef, act: BracketActions) {
  const next = nextMatch(t);
  const champ = champion(t);
  const trophy = uiArtUrl('trophy');
  const name = (e: Entry) => e.map((id) => byId(id).displayName).join(' & ');
  const faces = (e: Entry) => e.map((id) => {
    const d = byId(id);
    return `<span class="bf" title="${d.displayName} · ${d.name} · ${d.role}" style="background:${hex(d.color)}">${face(d, 'icon')}</span>`;
  }).join('');
  const side = (m: Match, k: 0 | 1) => {
    const e = k === 0 ? m.a : m.b;
    if (!e) return `<div class="bs tbd"><span class="bf"></span><span class="bn">TBD</span></div>`;
    const cls = m.winner === null ? '' : m.winner === k ? 'won' : 'lost';
    return `<div class="bs ${cls}">${faces(e)}<span class="bn">${name(e)}</span></div>`;
  };
  const cols = t.rounds.map((round, r) => `
    <div class="bcol">
      <div class="bround">${roundName(t, r)}</div>
      <div class="bmatches">
        ${round.map((m, i) => {
          const isNext = next && next.r === r && next.i === i;
          return `<div class="bm ${isNext ? 'next' : ''} ${m.winner !== null ? 'done' : ''}">
            ${isNext ? '<span class="btag">NEXT</span>' : ''}
            ${side(m, 0)}${side(m, 1)}
            ${m.note ? `<div class="bnote">${m.note}</div>` : ''}
          </div>`;
        }).join('')}
      </div>
    </div>`).join('');
  const champCol = `
    <div class="bcol champ-col">
      <div class="bround">Champion</div>
      <div class="bmatches"><div class="bchamp ${champ ? 'set' : ''}">${champ ? `${faces(champ)}<span class="bn">${name(champ)}</span>` : trophy ? `<img class="trophy" src="${trophy}" alt="">` : '<span>Awaiting winner</span>'}</div></div>
    </div>`;

  const nextLabel = next ? `${name(next.m.a!)} vs ${name(next.m.b!)}` : '';
  const foot = champ
    ? `<button data-b="quit">Back to menu</button>
       <span class="hint"></span>
       <button class="primary big" data-b="again">New tournament</button>`
    : `<span class="hint"><small>Up next · ${roundName(t, next!.r)}</small>${nextLabel}</span>
       <div class="b-skips"><button data-b="skip">Skip match</button>
       <button data-b="skipRound">Skip round</button>
       <button data-b="skipAll">Skip to the end</button></div>
       <button class="primary big" data-b="watch">Watch match</button>`;

  const champBanner = champ
    ? `<div class="champion">
         <div class="champ-busts">${champ.map((id) => `<div class="champ-bust">${face(byId(id), 'bust')}</div>`).join('')}</div>
         <div class="champ-text"><div class="champ-kicker">${t.format === 'tag' ? 'TAG TEAM' : '1V1'} TOURNAMENT CHAMPION${champ.length > 1 ? 'S' : ''}</div><div class="champ-name">${name(champ)}</div><span class="stamp">Employee of the month</span></div>
       </div>`
    : '';

  panel.innerHTML = `
    <div class="bracket size-${t.rounds[0].length * 2} ${t.format}">
      <header class="b-head desk-head"><button class="back" data-b="quit" aria-label="${champ ? 'Back to the menu' : 'Quit the tournament'}">${icon('back')}<span>${champ ? 'Menu' : 'Quit'}</span></button><h2 class="b-title">Tournament</h2><span class="b-sub">${t.format === 'tag' ? 'Tag Team' : '1v1'} · ${t.rounds[0].length * 2} ${t.format === 'tag' ? 'teams' : 'fighters'}</span></header>
      ${champBanner}
      <div class="b-board" tabindex="0" role="region" aria-label="Tournament rounds">${cols}${champCol}</div>
      <div class="sel-foot">${foot}</div>
    </div>`;
  panel.onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-b]')?.dataset.b as keyof BracketActions | undefined;
    if (b) act[b]();
  };
  panel.classList.add('show', 'wide');
}
