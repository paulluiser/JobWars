// Render the premium lineup's original, layered illustrations into the normal WebP asset layout.
// From the repository root run: node --import tsx tools/art/premium.ts
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

type Pose = 'swing' | 'aim' | 'carry';
type Hair = 'wave' | 'puff' | 'braid' | 'sweep' | 'crop' | 'curl';
type Outfit = 'coat' | 'apron' | 'armor' | 'wrap' | 'cape' | 'suit';
type Hat = 'cap' | 'band' | 'goggles' | 'veil' | 'crown' | 'pin' | 'none';
type Design = readonly [id: string, fabric: string, trim: string, skin: string, hairColor: string,
  hair: Hair, outfit: Outfit, hat: Hat, prop: string, pose: Pose, offhand?: string];
const lineup: Design[] = [
  ['train-conductor', '#214653', '#e7bc64', '#bd7954', '#2c2328', 'puff', 'coat', 'cap', 'signal', 'carry'],
  ['blacksmith', '#493134', '#ed8051', '#9e563b', '#401e1b', 'crop', 'apron', 'band', 'hammer', 'swing', 'tongs'],
  ['locksmith', '#443962', '#d8b0ed', '#e8ab7a', '#231e31', 'sweep', 'wrap', 'pin', 'lockpick', 'aim', 'key'],
  ['architect', '#17465b', '#84d1bf', '#d89b6c', '#532c22', 'braid', 'coat', 'goggles', 'square', 'aim'],
  ['lighthouse-keeper', '#205b4f', '#f1d479', '#cf8a60', '#d8b9a0', 'wave', 'cape', 'cap', 'beacon', 'carry'],
  ['florist', '#5b733d', '#f3a2bb', '#e6ae82', '#39251f', 'braid', 'apron', 'crown', 'bloom', 'carry'],
  ['stage-magician', '#3b285a', '#f6b96a', '#a8664d', '#261731', 'puff', 'cape', 'none', 'sigil', 'carry', 'sigil'],
  ['customs-inspector', '#35546a', '#f1d17b', '#995b48', '#352324', 'puff', 'armor', 'cap', 'stamp', 'aim', 'shield'],
  ['drone-operator', '#263e47', '#79dbc8', '#c48c69', '#353138', 'crop', 'armor', 'goggles', 'drone', 'aim'],
  ['photographer', '#6a3944', '#f4ba79', '#d89361', '#563429', 'sweep', 'coat', 'none', 'camera', 'aim'],
  ['glassblower', '#476153', '#9decda', '#a86b45', '#35322c', 'sweep', 'apron', 'goggles', 'glass', 'carry'],
  ['choreographer', '#713e62', '#edb79f', '#a36550', '#593145', 'braid', 'wrap', 'pin', 'ribbon', 'swing', 'ribbon'],
  ['clockmaker', '#584636', '#e2bd72', '#daa079', '#7f4c36', 'wave', 'suit', 'goggles', 'clock', 'aim'],
  ['perfumer', '#514863', '#dfacd8', '#e0a17c', '#4f292e', 'curl', 'wrap', 'veil', 'vial', 'aim'],
  ['cartographer', '#3f625c', '#efb55c', '#a9704d', '#402a24', 'curl', 'coat', 'cap', 'map', 'carry'],
  ['puppeteer', '#57426a', '#edb36f', '#e2a880', '#443040', 'wave', 'cape', 'pin', 'marionette', 'carry'],
  ['sound-engineer', '#314752', '#e79465', '#976045', '#29282d', 'crop', 'armor', 'band', 'tuning', 'aim', 'fader'],
  ['jeweler', '#294e51', '#c9e394', '#bd805c', '#543323', 'curl', 'suit', 'pin', 'gem', 'carry'],
  ['pastry-sculptor', '#734a37', '#f3b67e', '#cd8e63', '#4b2725', 'sweep', 'apron', 'crown', 'spatula', 'swing', 'whisk'],
  ['observatory-keeper', '#2b3c69', '#e4cb93', '#d79573', '#c1b6bc', 'wave', 'cape', 'veil', 'orbit', 'carry', 'orbit'],
];

const ink = '#211917';
const pale = '#fff3d1';
const gold = '#edbd69';
const outlined = (markup: string, fill: string, stroke = ink, width = 3) =>
  `<g fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${markup}</g>`;
const path = (d: string) => `<path d="${d}"/>`;
const rect = (x: number, y: number, w: number, h: number, rx = 3) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
const circle = (cx: number, cy: number, r: number) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
const ellipse = (cx: number, cy: number, rx: number, ry: number) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`;
const star = (x: number, y: number, r: number) => path(`M${x} ${y-r}l${r*.23} ${r*.76} ${r*.77} ${r*.24}-${r*.76} ${r*.23}-${r*.24} ${r*.77}-${r*.23}-${r*.76}-${r*.77}-${r*.24} ${r*.76}-${r*.23}z`);

const hairs: Record<Hair, [string, string]> = {
  wave: ['M35 70q-21-31 3-49 29-20 58-8 29 11 25 48l-10 25-20-17-29 12-18 8z', 'M38 52q-6-23 21-30t45 11q-18-4-26 16-17 2-29 24z'],
  puff: ['M35 76Q16 64 23 39q-4-17 13-21 8-18 26-10 15-11 30 0 17-1 20 13 20 6 15 24 8 15-10 31l-31-10z', 'M38 63q-13-11 1-22-8-17 10-20 6-11 23-8 18-4 24 11 13 4 13 14-13 6-25 5-20 16-46 20z'],
  braid: ['M38 56Q21 60 24 88q-14 18-6 29l11-3 12-23 13 15 21-31 28-10 13-29Q102 6 75 10 39 7 38 56z', 'M38 59Q26 32 59 18q31-15 55 10-11 1-19 14-20 4-31 24L51 53z'],
  sweep: ['M34 57Q18 28 38 19l-2-8 34 3 17-7 14 10q24 8 17 40l-18 27-17-18-34 15z', 'M39 59Q29 30 54 24l42-8q15-2 19 15l-16 2-20 18-9-9-16 22z'],
  crop: ['M36 66Q23 38 39 24l-4-10 28 2 18-4 22 7q20 12 14 32l-14 15-16 14-23-10z', 'M39 54Q29 38 47 23l23-5 31 6 12 14q-18-6-33 6-21-3-35 16z'],
  curl: ['M39 68Q14 61 27 44q-8-15 10-23 2-19 23-15 10-11 25-1 23-1 26 16 18 4 15 26 14 15-5 31l-20-21-32 27z', 'M34 55q-6-8 6-15-1-15 15-16 4-13 18-10 13-3 20 8 18 1 20 14-14 4-23 13-13-10-27 3-14-6-29 3z'],
};
const hats: Record<Hat, string> = {
  none: '',
  cap: 'M30 35l4-16 22-12 31 2 27 13-3 13-28 10z M81 42q29-18 46-7 3 7-9 8-14-4-27 5z',
  band: 'M31 35q36-23 81-13l3 10q-45-7-82 15z M35 41l-12 20 13-5 8-15z',
  goggles: 'M49 34q20-8 47-5l10 5-2 5-13-3q-20 0-42 5z M52 30q-9-1-9 7t9 7q10 0 11-8t-11-6z M82 27q-10-1-11 7t9 9q10 1 11-9t-9-7z',
  veil: 'M39 35q21-23 55-24l9 9q-31 3-61 27z M39 42l-12 16-7 23 16-11 9-28z',
  crown: 'M34 36q3-10 11-12-1-12 11-11 6 1 8 9 7-12 17-7 4 3 5 10 9-9 17-3 3 4 2 9-32-4-71 12z',
  pin: 'M38 42l10-15 13 9-8 14z M45 37l5-6 4 6-5 7z',
};
const coats: Record<Outfit, [string, string]> = {
  coat: ['M60 105l18-3 28 15 14 36-14 16-25-11-15 13-28-9 5-35z', 'M65 108l-6 16 15 13 17-24-13-9z M66 148l-4 12m29-11 8 13'],
  apron: ['M59 106l19-4 28 12 9 20-5 31-21-3-17 8-26-10 3-34z', 'M57 115h35l10 46-19 6-31-10z M62 136h29l4 15H60z'],
  armor: ['M57 105l24-3 25 10 16 15-8 31-15 8-27-5-26 2-7-18 7-26z', 'M55 109l-14 13 17 17 17-11 32 7 10-8-17-16z M79 136l22 1-2 14-23 1z'],
  wrap: ['M59 105l20-4 24 15 13 24-14 21-25 8-24-7-17-12 13-29z', 'M52 120l52 26-5 7-53-22z M58 111l45 23-4 7-46-22z'],
  cape: ['M62 104l20-4 23 12 13 13-4 26-21 13-20-4-17 8-20-10 7-38z', 'M56 108l-15 25 15 2 18-13 16 3 17-11-24-10z M58 145l-8 14m47-16 8 12'],
  suit: ['M62 104l22-3 19 11 15 28-15 25-32-1-22-5-8-25z', 'M61 109l-7 14 23 16 8-23-9-13z M94 120l8 2-3 7-8-2z'],
};

function body(d: Design, crop: 'body' | 'bust' | 'icon') {
  const [id, fabric, trim, skin, hairColor, hair, outfit, hat, prop, pose, offhand] = d;
  const [backHair, foreHair] = hairs[hair];
  const squareJaw = ['train-conductor', 'blacksmith', 'customs-inspector', 'lighthouse-keeper', 'sound-engineer'].includes(id);
  const focused = ['locksmith', 'architect', 'drone-operator', 'cartographer', 'jeweler'].includes(id);
  const brows = focused ? 'M75 65l14 3m13-1 13-5' : 'M74 64q8-6 15 1m13-1q7-4 12 1';
  const jaw = squareJaw ? 'q-1 17-13 23l-20 6-30-9' : 'q-2 16-21 23-22 8-42-9';
  const mouth = squareJaw ? 'M88 91q10 5 22-4l-4 8-13 1z' : 'M92 92q9 4 16-4-1 8-8 9z';
  const accents = {
    'train-conductor': 'M47 128l-10 16m15-38 31 2M51 118l-10 14m15 24 18-3',
    blacksmith: 'M63 126h31m-33 5h33M59 152l9 2m19 0 8-2',
    'lighthouse-keeper': 'M55 110q-22-10-30 6l10 8-19 7 25-2 19-10z',
    florist: 'M48 151q-1-23 13-29m-8 18-14-11m15 8 16-5',
    'stage-magician': 'M54 131q27-1 48-20l-6 13m-39 12 13-2',
    photographer: 'M54 113l14 6 27 36 6 3-36-42',
    choreographer: 'M46 152q-18 1-26 13m31-11q-22 6-23 21',
    'observatory-keeper': 'M53 138l19-11m26 11 11 8m-60 9l8 3m33 1 13 1',
  } as Record<string, string>;
  const [coat, seams] = coats[outfit];
  const cloth = 'url(#cloth)', faceColor = 'url(#skin)', hairShade = 'url(#hair)';
  const width = crop === 'bust' ? 244 : 160;
  const eyeWear = ['architect', 'clockmaker', 'jeweler'].includes(id);
  const freckles = ['florist', 'glassblower', 'pastry-sculptor'].includes(id);
  const darker = ['customs-inspector', 'sound-engineer', 'cartographer'].includes(id);
  const weaponAt = (key: string, x: number, y: number, angle: number, flip: boolean) =>
    `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${flip ? -.83 : .83} .83) translate(-46 -119)">${weaponParts(d, key, flip ? 'left-' : 'right-')}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="190" viewBox="0 0 ${width} 190">
    <defs>
      <linearGradient id="cloth" x2="0.42" y2="1"><stop stop-color="${trim}"/><stop offset=".3" stop-color="${fabric}"/><stop offset="1" stop-color="#271f2b"/></linearGradient>
      <linearGradient id="skin" x2=".85" y2="1"><stop stop-color="${pale}"/><stop offset=".38" stop-color="${skin}"/><stop offset="1" stop-color="${skin}"/></linearGradient>
      <linearGradient id="hair" x2=".7" y2="1"><stop stop-color="${trim}"/><stop offset=".22" stop-color="${hairColor}"/><stop offset="1" stop-color="#1b181c"/></linearGradient>
    </defs>
    ${crop === 'icon' ? `<circle cx="80" cy="63" r="57" fill="${fabric}" stroke="${gold}" stroke-width="3"/><circle cx="80" cy="63" r="51" fill="none" stroke="${trim}" stroke-opacity=".56" stroke-width="2"/>` : ''}
    <g transform="translate(${crop === 'bust' ? 25 : 0} 0)">
    ${crop === 'bust' && offhand ? weaponAt(offhand, 48, 121, -38, true) : ''}
    ${outfit === 'cape' ? outlined(path('M66 105q-31 3-36 36 0 13-15 27l36-4 17-17 15-29z'), fabric) : ''}
    ${outlined(path('M51 145l25-4 6 17-8 21-21 4-8-12z M81 143l23-3 5 19 2 22-23 3-8-12z'), cloth)}
    ${outlined(path('M55 171l18 2 2 10-3 5H47q-5-1-3-7z M88 172l17-2 14 10-1 9H86l-3-8z'), '#382c30')}
    ${outlined(path('M49 182h20m18 0h25'), 'none', trim, 1.8)}
    ${outlined(path(coat), cloth)}
    ${outlined(path(seams), trim, ink, 2)}
    ${accents[id] ? outlined(path(accents[id]), 'none', trim, 2.2) : ''}
    ${outlined(path('M52 154l-4 5m49-7 6 7 M57 111l5-3m37 8 6 4'), 'none', '#fbcd83', 1.7)}
    ${outlined(circle(64, 143, 2) + circle(94, 143, 2), '#ffe3a3', ink, 1.25)}
    ${outlined(path('M51 144q26 4 52-4l2 6q-30 8-54 4z'), '#412a27', ink, 2)}
    ${outlined(rect(72, 142, 14, 9, 2), gold, ink, 2)}
    ${d[10] ? '' : outlined(path('M43 122q9-9 18 0l-6 11-11 13q-7 7-13 0l-2-6 6-8z'), faceColor)}
    ${d[10] ? '' : outlined(path('M44 119q11-6 17 1l-7 12-14-5z'), cloth)}
    ${outlined(path(backHair), hairShade)}
    ${outlined(path(`M56 43q14-17 40-10 24 4 26 31 0 7 7 12l-6 8${jaw}L47 78q-11-2-12-11-1-10 8-10l6 4z`), faceColor)}
    ${outlined(path('M41 62q-2 7 8 11l-2-7m67 11 5 2'), 'none', '#854e42', 1.8)}
    ${outlined(path(foreHair), hairShade)}
    ${outlined(path('M40 45q16-19 39-21m-29 31q8-10 19-18'), 'none', trim, 1.8)}
    ${outlined(path(brows), 'none', ink, 2)}
    ${outlined(path('M72 71q8-8 19 0l-2 9q-12 6-16-2z M101 70q7-5 13 0l-2 8q-7 5-11 0z'), '#fff4e8', ink, 1.6)}
    ${outlined(ellipse(84, 74, 4.7, 6.1) + ellipse(109, 73, 3.8, 5.3), hairColor, ink, 1)}
    ${outlined(circle(85, 71, 1.7) + circle(110, 71, 1.5), '#fff9e1', 'none', 0)}
    ${eyeWear ? outlined(path('M69 67l24-1v11q-2 7-12 8-10 0-11-7z M99 66h18l-1 11q-2 6-8 6-8 0-9-5z M93 72q3-5 6-1M64 67l4 5'), 'none', '#d1a468', 2) : ''}
    ${freckles ? outlined(circle(67, 84, 1) + circle(71, 83, 1) + circle(74, 85, 0.9) + circle(113, 86, 1), '#a75745', 'none', 0) : ''}
    ${outlined(path(darker ? 'M94 94q6-5 13-4' : mouth), '#743b31', ink, 1.5)}
    ${darker ? '' : outlined(path('M93 92q6 2 11-2'), 'none', pale, 1.2)}
    ${outlined(ellipse(67, 84, 5, 1.8), '#e98364', 'none', 0)}
    ${focused ? outlined(path('M95 78l-2 3 4 1'), 'none', '#854e42', 1.5) : ''}
    ${squareJaw ? outlined(path('M65 87l2 5m4-4 2 5m4-3 1 3'), 'none', '#925942', 1.4) : outlined(circle(45, 76, 2.3), gold, ink, 1.3)}
    ${hat === 'none' ? '' : outlined(path(hats[hat]), trim, ink, 2.7)}
    ${hat === 'cap' ? outlined(ellipse(80, 25, 6, 4), gold, ink, 1.8) : outlined(star(52, 38, 4), gold, ink, 1)}
    <g transform="translate(77 114) scale(.18)">${propMarkup(prop, gold, pale)}</g>
    ${crop === 'bust' ? weaponAt(prop, 107, 119, pose === 'aim' ? 74 : 70, false) : ''}
    </g></svg>`;
}

// All props below have bespoke silhouettes. Values are coordinates on a 64 × 64 canvas.
const props: Record<string, [string, string]> = {
  signal: ['M25 13h14l8 10v23l-5 8H22l-5-8V23z M28 13V7h8v6', 'M22 24h20v20H22z M28 34a4 4 0 1 0 8 0a4 4 0 1 0-8 0'],
  hammer: ['M21 8h25l8 9-2 18-13 5h-6v16H23V34l-9-3V15z', 'M19 16h28l1 10H18z M27 38h4v14h-4z'],
  tongs: ['M15 12l8 4 5 21 10-23 8-5 5 5-14 32-7 12-10-4 3-11L11 19z', 'M23 44l15 4m-8-12 8-14m-9 21 1 7'],
  lockpick: ['M14 53l22-41 9-5 8 8-6 11-8-4L24 57z', 'M43 14l3 3-2 3-3-2z M19 45l5 3'],
  key: ['M18 17q0-9 11-11 13 0 16 10 1 10-8 15v24H23V30q-7-4-5-13z', 'M25 16q1-5 6-4 5 0 6 5 0 5-6 6-6 0-6-7z M31 38h9m-9 10h9'],
  square: ['M13 12h36l-7 10H25v28l-12 8z M31 31h20l6 11-8 12-17-4z', 'M17 21h7m-7 8h7m-7 7h7m-7 7h7 M39 35l9 5-4 7-7-5z'],
  beacon: ['M26 7h12l5 7-1 10 9 21-8 10H21l-8-10 9-21-1-10z', 'M32 12l5 8-5 8-5-8z M23 35h18l4 10-5 4H24l-5-4z'],
  bloom: ['M25 50q0-20 7-23 0-11 8-14 2-8 10-6 6 5 1 12 6 3 5 9-6 7-13 4-7 2-8 15l2 9-9 3z M29 43q-6-16-20-14 0 17 18 20z', 'M41 24a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M16 34l11 11'],
  sigil: ['M32 5l8 13 16 1-8 13 8 13-16 1-8 13-8-13-16-1 8-13-8-13 16-1z', 'M32 17l13 15-13 15-13-15z M32 26v12m-6-6h12'],
  stamp: ['M23 8h18l8 7-1 10-5 5v13h12v12H9V43h12V29l-5-5v-9z', 'M17 49h30 M28 17h8m-9 20h10'],
  shield: ['M10 13l22-7 22 7v19q-1 19-22 26-21-7-22-26z', 'M32 16l7 11 12 3-9 6 1 11-11-5-11 5 1-11-9-6 12-3z'],
  drone: ['M6 13h19v10h14V13h19v12H48l-5 13H21L16 25H6z M22 40h20v10H22z', 'M24 29h16v5H24z M28 47h8M15 14v9m34-9v9'],
  camera: ['M12 19h11l4-8h17l4 8h7v32H8V25z', 'M23 34a10 10 0 1 0 20 0a10 10 0 1 0-20 0 M27 34a6 6 0 1 0 12 0a6 6 0 1 0-12 0 M13 25h7'],
  glass: ['M28 6h8l3 9q15 4 14 14-1 16-14 20v9H25v-9Q10 45 11 32q0-12 14-17z', 'M20 28q-1 11 10 13m8-21q8 2 8 11 M32 12v8'],
  ribbon: ['M29 51q-20-6-20-18 2-11 16-10 15-19 28-13 6 5-2 13l-7 6q12 0 14 8-7 18-25 13l6 8-8 1z', 'M19 33q14 8 26-11m-14 23q16 1 24-10'],
  clock: ['M27 7h10l4 6q14 5 14 19a23 23 0 1 1-46 0q-1-14 15-20z', 'M17 32a15 15 0 1 0 30 0a15 15 0 1 0-30 0 M32 22v11l9 6'],
  vial: ['M19 13h8V6h10v7h8l-2 9 8 14-4 18H17l-4-18 8-14z', 'M18 36h28l-4 12H22z M32 18v7m-4-4h8'],
  map: ['M10 13l15 4 15-8 14 6v39l-14-5-15 8-15-5z', 'M25 18v37m15-44v38 M14 39l8-9 11 5 14-11m-6 0h6v7'],
  marionette: ['M9 12l45 1v8H37v7l9 6v8l-9 2 4 13-8 2-5-11-6 11-8-2 5-14-8-4 2-8 11-3v-8H9z', 'M17 21l-1 14m33-14-6 14m-9-5v9'],
  tuning: ['M15 8h9v19l8 8 8-8V8h9v24L37 45v12H27V45L15 32z', 'M22 20v8l10 11 10-11v-8m-10 22v9'],
  fader: ['M17 10h30l5 7v37H12V17z', 'M22 21v24m10-24v24m10-24v24 M18 34h8v5h-8z M28 25h8v5h-8z M38 39h8v5h-8z'],
  gem: ['M16 12h32l10 14-26 31L6 26z', 'M17 13l5 14 10 28 10-28 5-14M7 26h50 M23 27l9-14 9 14'],
  spatula: ['M12 12h36l4 10-4 15H38v19H26V37H16l-5-12z', 'M19 17v15m11-15v15m11-15v15'],
  whisk: ['M31 6q21 8 19 28-3 11-14 14v12h-9V48q-10-4-14-15-3-16 18-27z', 'M32 11q-12 14-8 25l8 8 8-9q3-11-8-24zm0 3v30'],
  orbit: ['M32 4l6 17 16-1-9 13 8 14-17-3-4 16-6-16-15 4 6-16-10-11 17 1z', 'M11 38q4 7 27 1t19-14q-4-6-22 0t-24 13z M28 30a4 4 0 1 0 8 0a4 4 0 1 0-8 0'],
};
const magic = new Set(['sigil', 'orbit']);

function propMarkup(key: string, color: string, trim: string) {
  const [silhouette, etch] = props[key];
  return outlined(path(silhouette), color, ink, 3.2) + outlined(path(etch), 'none', trim, 2.2);
}

function weaponParts(design: Design, key: string, prefix = '') {
  const [, fabric, trim, skin] = design;
  const spell = magic.has(key);
  const tool = `${prefix}tool`;
  return `<defs><linearGradient id="${tool}" x2=".9" y2="1"><stop stop-color="${pale}"/><stop offset=".45" stop-color="${trim}"/><stop offset="1" stop-color="${fabric}"/></linearGradient></defs>
    ${spell ? '' : outlined(rect(40, 57, 11, 47, 5), '#51352e', ink, 3.2)}
    <g transform="translate(14 3)">
      ${spell ? outlined(circle(32, 32, 29), fabric, trim, 2) : ''}
      ${propMarkup(key, `url(#${tool})`, spell ? pale : '#70513a')}
    </g>
    ${outlined(path('M29 119q-2-15 6-22l5-6 10 1 8 10 2 17-9 9-14-1z'), fabric, ink, 3)}
    ${outlined(path('M34 112l3-13 9-5 7 13-6 7z'), trim, ink, 2)}
    ${outlined(spell ? path('M39 101l-4-13 3-11 5 1 3 9 3-14 4-2 4 4-1 17-5 11z') : rect(35, 71, 23, 30, 12), skin)}
    ${outlined(spell ? path('M36 68l4-5m12 0 3 5m-31 5 4-5') : path('M46 78l8 3m-10 5 10 3m-10 5 7 2'), 'none', spell ? pale : '#8d5141', 2)}
  `;
}

function weapon(design: Design, key: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="92" height="138" viewBox="0 0 92 138">${weaponParts(design, key)}</svg>`;
}

function icon(design: Design, kind: 'passive' | 'active' | 'special') {
  const [, fabric, trim, , , , , , prop] = design;
  const circuits = kind === 'passive'
    ? path('M12 69h7m91 0h7M40 101l7 6 7-6m20 0 7 6 7-6')
    : kind === 'active'
      ? path('M17 40l15-8m78 55-14 9m-1-64 10 5-5 8M30 86l-4 11 11-1')
      : path('M17 66l10-4m73 0 11 4M27 101l7-11m69 11-7-11M56 15l8-5 8 5');
  const rings = kind === 'passive' ? circle(64, 64, 43)
    : kind === 'active' ? path('M20 79l11-46 33-17 31 16 13 42-27 31H46z')
    : path('M64 12l15 21 26 7-4 27 10 24-27 6-20 20-19-20-27-6 9-25-4-26 26-7z');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
    <defs><radialGradient id="bg"><stop stop-color="${fabric}"/><stop offset="1" stop-color="#241a23"/></radialGradient>
    <linearGradient id="prop" x2=".9" y2="1"><stop stop-color="${pale}"/><stop offset=".58" stop-color="${trim}"/><stop offset="1" stop-color="${fabric}"/></linearGradient></defs>
    ${outlined(rect(4, 4, 120, 120, 21), 'url(#bg)', gold, 4)}
    ${outlined(rings, 'none', trim, 2.4)}
    ${outlined(circuits, 'none', gold, 3)}
    ${outlined(star(23, 27, 5) + star(102, 22, 7) + star(107, 102, 4) + star(26, 99, 6), pale, 'none', 0)}
    <g transform="translate(25 24) scale(1.22)">${propMarkup(prop, 'url(#prop)', pale)}</g>
    ${kind === 'special' ? outlined(path('M45 108h38'), 'none', gold, 3) : ''}
    </svg>`;
}

const root = 'public/art';
const prefix = 'premium';
const rig = (pose: Pose) => ({
  height: 134,
  shoulder: { x: 19, y: -50 },
  weaponLength: 81,
  weaponAngle: 0,
  weaponPose: pose,
  pivot: { x: 0.5, y: 0.86 },
  offhandShoulder: { x: -23, y: -49 },
});
const manifest: Record<string, { body: string; bust: string; icon: string; weapon: string; offhand?: string; rig: ReturnType<typeof rig> }> = {};
const kinds = ['passive', 'active', 'special'] as const;
const webp = (markup: string) => sharp(Buffer.from(markup)).webp({ quality: 88, smartSubsample: true });
await mkdir(`${root}/skills`, { recursive: true });

for (const design of lineup) {
  const [id, , , , , , , , prop, pose, offhand] = design;
  const dir = `${prefix}/${id}`;
  await mkdir(`${root}/${dir}`, { recursive: true });
  const asset = (file: string) => `${dir}/${file}.webp`;
  const entry = manifest[id] = {
    body: asset('body'), bust: asset('bust'), icon: asset('icon'), weapon: asset('weapon'), rig: rig(pose),
  } as (typeof manifest)[string];
  await Promise.all([
    webp(body(design, 'body')).resize(320).toFile(`${root}/${entry.body}`),
    webp(body(design, 'bust')).extract({ left: 0, top: 0, width: 238, height: 157 }).resize(420).toFile(`${root}/${entry.bust}`),
    webp(body(design, 'icon')).extract({ left: 20, top: 3, width: 120, height: 120 }).resize(192).toFile(`${root}/${entry.icon}`),
    webp(weapon(design, prop)).resize(190).toFile(`${root}/${entry.weapon}`),
    ...kinds.map((kind) => webp(icon(design, kind)).toFile(`${root}/skills/${id}-${kind}.webp`)),
  ]);
  if (offhand) {
    entry.offhand = asset('offhand');
    await webp(weapon(design, offhand)).resize(190).toFile(`${root}/${entry.offhand}`);
  }
}

await writeFile(`${root}/${prefix}/manifest.json`, JSON.stringify(manifest, null, 2) + '\n');
