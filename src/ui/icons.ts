import { uiArtUrl } from '../render/art';

// Keep the ink-and-paper SVG fallback when the painted art is missing.
const INK = '#2a1d14';
const wrap = (body: string, label = '') =>
  `<svg class="ui-icon" viewBox="0 0 24 24" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const ICONS = {
  back: '<path d="M14.5 5.5 8 12l6.5 6.5" stroke-width="2.6"/>',
  settings: '<circle cx="12" cy="12" r="7.2" fill="#ffd23f"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8" stroke-width="2.4"/><circle cx="12" cy="12" r="2.6" fill="#f6f0e2"/>',
  heroes: '<rect x="3" y="5" width="8" height="10" rx="2" fill="#8fbfe8"/><rect x="13" y="5" width="8" height="10" rx="2" fill="#f2a07b"/><circle cx="7" cy="9" r="1.8" fill="#f6f0e2"/><circle cx="17" cy="9" r="1.8" fill="#f6f0e2"/><path d="M4.5 19h15"/>',
  manual: '<rect x="2.8" y="7.5" width="18.4" height="10" rx="5" fill="#c9b5e8"/><path d="M7.5 10.5v4M5.5 12.5h4"/><circle cx="15.5" cy="11.5" r="1.1" fill="#ff5a46"/><circle cx="17.8" cy="13.8" r="1.1" fill="#3f9cff"/>',
  random: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5" fill="#f6f0e2"/><circle cx="8.5" cy="8.5" r="1.3" fill="' + INK + '"/><circle cx="15.5" cy="15.5" r="1.3" fill="' + INK + '"/><circle cx="12" cy="12" r="1.3" fill="' + INK + '"/><circle cx="15.5" cy="8.5" r="1.3" fill="' + INK + '"/><circle cx="8.5" cy="15.5" r="1.3" fill="' + INK + '"/>',
  swap: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" stroke-width="2.4"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="#ffd23f"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  effects: '<path d="m12 2.8 2.3 5.6 6 .5-4.6 3.9 1.5 5.9L12 15.5l-5.2 3.2 1.5-5.9-4.6-3.9 6-.5z" fill="#ffd23f"/>',
  cutscene: '<rect x="3" y="6" width="18" height="13" rx="2" fill="#f6f0e2"/><path d="M3 10h18M7 6l-1.5 4M12 6l-1.5 4M17 6l-1.5 4"/>',
  layout: '<rect x="3" y="4" width="11" height="16" rx="2" fill="#f6f0e2"/><rect x="11" y="9" width="10" height="7" rx="1.6" fill="#8fbfe8"/>',
  details: '<rect x="4.5" y="3" width="15" height="18" rx="2.2" fill="#f6f0e2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  info: '<circle cx="12" cy="12" r="9" fill="#f6f0e2"/><path d="M12 11v5.5M12 7.6v.2" stroke-width="2.6"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1.2" fill="#f6f0e2"/><rect x="14" y="5" width="4" height="14" rx="1.2" fill="#f6f0e2"/>',
  play: '<path d="M7 4.8v14.4L19 12z" fill="#ffd23f"/>',
  more: '<circle cx="5.5" cy="12" r="1.6" fill="' + INK + '"/><circle cx="12" cy="12" r="1.6" fill="' + INK + '"/><circle cx="18.5" cy="12" r="1.6" fill="' + INK + '"/>',
  cards: '<rect x="3.5" y="6" width="10" height="14" rx="2" fill="#c9b5e8" transform="rotate(-8 8.5 13)"/><rect x="10.5" y="4" width="10" height="14" rx="2" fill="#ffd23f" transform="rotate(8 15.5 11)"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z" fill="#ffd23f"/><path d="M7 6H4.5a3 3 0 0 0 3 4M17 6h2.5a3 3 0 0 1-3 4M12 14v3M8.5 20h7M9.5 17h5"/>',
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, label = '') {
  const src = uiArtUrl(name === 'trophy' ? 'trophy' : `icon-${name}`);
  return src
    ? `<img class="ui-icon" src="${src}" alt="${label}" draggable="false">`
    : wrap(ICONS[name], label);
}
