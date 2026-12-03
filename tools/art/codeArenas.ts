// `npx tsx tools/art/codeArenas.ts`: code-painted stand-ins for the arenas that have no painting yet
// (art/PROMPTS_ARENAS.md). Same square framing and floor rectangle as the painted arenas; writes
// art/raw/arena/<id>.png for `npm run art`. shortcut: procedural art, replace with paintings when they exist.
import sharp from 'sharp';

const S = 1254;
export const FLOOR = { x: 0.11, y: 0.24, w: 0.78, h: 0.57 };
const fx = FLOOR.x * S, fy = FLOOR.y * S, fw = FLOOR.w * S, fh = FLOOR.h * S;
const cx = fx + fw / 2, cy = fy + fh / 2;

// seeded random so the art is the same every run
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const r = (a: number, b: number) => a + rnd() * (b - a);

const defs = (base: string) => `<defs>
  <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="3"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
  <filter id="blotch"><feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="4" seed="9"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .35 0"/></filter>
  <filter id="soft"><feGaussianBlur stdDeviation="6"/></filter>
  <radialGradient id="light" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></radialGradient>
  <linearGradient id="floorShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".3" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
</defs><rect width="${S}" height="${S}" fill="${base}"/>`;

const INK = '#2a1d14';
/** low walls around the floor: back wall top band, side walls, front rail */
function walls(top: string, face: string, cap: string) {
  const t = 26, out: string[] = [];
  out.push(`<rect x="${fx - t}" y="${fy - 58}" width="${fw + 2 * t}" height="58" fill="${face}" stroke="${INK}" stroke-width="4"/>`);
  out.push(`<rect x="${fx - t - 6}" y="${fy - 70}" width="${fw + 2 * t + 12}" height="16" rx="5" fill="${cap}" stroke="${INK}" stroke-width="4"/>`);
  for (const side of [0, 1]) {
    const x = side ? fx + fw : fx - t;
    out.push(`<rect x="${x}" y="${fy - 54}" width="${t}" height="${fh + 54}" fill="${top}" stroke="${INK}" stroke-width="4"/>`);
  }
  out.push(`<rect x="${fx - t}" y="${fy + fh}" width="${fw + 2 * t}" height="${t + 10}" fill="${top}" stroke="${INK}" stroke-width="4"/>`);
  out.push(`<rect x="${fx - t}" y="${fy + fh + t + 10}" width="${fw + 2 * t}" height="22" fill="${face}" stroke="${INK}" stroke-width="4"/>`);
  for (let i = 0; i <= 6; i++) {
    const x = fx - t + i * (fw + 2 * t - 40) / 6;
    out.push(`<rect x="${x}" y="${fy + fh - 6}" width="40" height="${t + 22}" rx="6" fill="${cap}" stroke="${INK}" stroke-width="4"/>`);
  }
  return out.join('');
}

function tiles(color: string, dark: string, cols: number, rows: number) {
  const out = [`<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="${color}"/>`];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const w = fw / cols, h = fh / rows, off = j % 2 ? w / 2 : 0;
    out.push(`<rect x="${fx + i * w - off + 3}" y="${fy + j * h + 3}" width="${w - 6}" height="${h - 6}" rx="5" fill="${color}" stroke="${dark}" stroke-width="2.5" opacity="${r(.75, 1).toFixed(2)}"/>`);
  }
  return `<g clip-path="url(#floorClip)">${out.join('')}</g>`;
}

const finish = () => `<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="url(#floorShade)"/>
<rect width="${S}" height="${S}" filter="url(#blotch)"/><rect width="${S}" height="${S}" fill="#000" filter="url(#grain)" opacity=".5"/>
<rect width="${S}" height="${S}" fill="url(#light)"/>`;
const clip = `<clipPath id="floorClip"><rect x="${fx}" y="${fy}" width="${fw}" height="${fh}"/></clipPath>`;

function gear(x: number, y: number, rad: number, teeth: number, fill: string) {
  const pts: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const a = i / (teeth * 2) * Math.PI * 2, rr = i % 2 ? rad : rad * 1.18;
    pts.push(`${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="${INK}" stroke-width="4"/><circle cx="${x}" cy="${y}" r="${rad * .35}" fill="#3a2a18" stroke="${INK}" stroke-width="4"/>`;
}

function clockwork() {
  const back = [`<rect width="${S}" height="${fy - 58}" fill="#7a4a2c"/>`];
  for (let y = 0; y < fy - 60; y += 34) for (let x = (y / 34) % 2 ? -40 : 0; x < S; x += 80)
    back.push(`<rect x="${x + 2}" y="${y + 2}" width="76" height="30" fill="#8c5634" stroke="#5e3820" stroke-width="2"/>`);
  back.push(`<circle cx="${S / 2}" cy="${fy / 2 - 30}" r="${fy * .36}" fill="#efe1b8" stroke="#b8862e" stroke-width="14"/>`);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    back.push(`<line x1="${S / 2 + Math.cos(a) * fy * .28}" y1="${fy / 2 - 30 + Math.sin(a) * fy * .28}" x2="${S / 2 + Math.cos(a) * fy * .33}" y2="${fy / 2 - 30 + Math.sin(a) * fy * .33}" stroke="${INK}" stroke-width="6"/>`);
  }
  back.push(`<line x1="${S / 2}" y1="${fy / 2 - 30}" x2="${S / 2 + 40}" y2="${fy / 2 - 90}" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><line x1="${S / 2}" y1="${fy / 2 - 30}" x2="${S / 2 - 70}" y2="${fy / 2 - 20}" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`);
  const sides: string[] = [];
  for (const [x, y, rad] of [[60, 420, 52], [70, 640, 38], [1190, 470, 58], [1180, 760, 40], [90, 980, 46], [1160, 1010, 50]] as const)
    sides.push(gear(x, y, rad, 10, '#c79a3a'));
  for (const x of [30, 1215]) sides.push(`<rect x="${x - 10}" y="${fy}" width="20" height="${fh}" fill="#b5642e" stroke="${INK}" stroke-width="3"/>`);
  const floor = [tiles('#d8b06a', '#a87e3c', 10, 7)];
  for (const k of [.18, .3, .42]) floor.push(`<ellipse cx="${cx}" cy="${cy}" rx="${fw * k}" ry="${fh * k}" fill="none" stroke="#9a6e2c" stroke-width="5" opacity=".75"/>`);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    floor.push(`<line x1="${cx + Math.cos(a) * fw * .36}" y1="${cy + Math.sin(a) * fh * .36}" x2="${cx + Math.cos(a) * fw * .42}" y2="${cy + Math.sin(a) * fh * .42}" stroke="#7d5420" stroke-width="6" opacity=".7"/>`);
  }
  return [defs('#5a3a22'), clip, back.join(''), sides.join(''), floor.join(''), walls('#b88a4a', '#8a5a2e', '#d9b25c'), finish()].join('');
}

function fungal() {
  const back = [`<rect width="${S}" height="${fy - 50}" fill="#2c2b33"/>`];
  for (let i = 0; i < 26; i++) back.push(`<ellipse cx="${r(0, S)}" cy="${r(0, fy - 60)}" rx="${r(60, 160)}" ry="${r(40, 90)}" fill="${['#3a3842', '#45424e', '#34323c'][i % 3]}" stroke="#1d1b22" stroke-width="3"/>`);
  const shroom = (x: number, y: number, s: number, cap: string) =>
    `<rect x="${x - s * .18}" y="${y - s * .7}" width="${s * .36}" height="${s * .7}" rx="${s * .12}" fill="#e8dcc0" stroke="${INK}" stroke-width="3"/>` +
    `<ellipse cx="${x}" cy="${y - s * .7}" rx="${s * .62}" ry="${s * .36}" fill="${cap}" stroke="${INK}" stroke-width="4"/>` +
    `<circle cx="${x - s * .2}" cy="${y - s * .78}" r="${s * .07}" fill="#fff5d6" opacity=".8"/><circle cx="${x + s * .18}" cy="${y - s * .72}" r="${s * .05}" fill="#fff5d6" opacity=".8"/>`;
  const sides: string[] = [];
  for (let i = 0; i < 34; i++) {
    const left = i % 2 === 0, x = left ? r(10, fx - 40) : r(fx + fw + 40, S - 10), y = r(fy - 10, S - 20);
    sides.push(`<circle cx="${x}" cy="${y - 20}" r="${r(30, 60)}" fill="${i % 3 ? '#f2a640' : '#a65ad6'}" opacity=".18" filter="url(#soft)"/>`);
    sides.push(shroom(x, y, r(40, 95), i % 3 ? '#e8902e' : '#8c46c4'));
  }
  for (let i = 0; i < 16; i++) sides.push(shroom(r(40, S - 40), r(fy - 140, fy - 70), r(40, 80), i % 2 ? '#e8902e' : '#8c46c4'));
  const floor = [tiles('#7f8579', '#5c6157', 9, 6)];
  for (let i = 0; i < 40; i++) floor.push(`<ellipse cx="${r(fx, fx + fw)}" cy="${r(fy, fy + fh)}" rx="${r(18, 60)}" ry="${r(8, 26)}" fill="#6b8a4e" opacity="${r(.15, .35).toFixed(2)}"/>`);
  return [defs('#1f1d24'), clip, back.join(''), floor.join(''), walls('#6c6d68', '#4c4d4a', '#8a8b84'), sides.join(''), finish()].join('');
}

function tidal() {
  const back = [`<rect width="${S}" height="${fy - 50}" fill="#4f8fa0"/>`];
  for (let i = 0; i < 18; i++) back.push(`<path d="M ${r(0, S)} ${r(30, fy - 80)} q 30 -12 60 0 t 60 0" stroke="#d6eef2" stroke-width="4" fill="none" opacity=".6"/>`);
  for (const x of [150, 470, 820, 1080]) back.push(`<rect x="${x}" y="${fy - 210}" width="170" height="130" fill="#8a6a4a" stroke="${INK}" stroke-width="4"/><polygon points="${x - 14},${fy - 210} ${x + 85},${fy - 290} ${x + 184},${fy - 210}" fill="#5c7a8a" stroke="${INK}" stroke-width="4"/><rect x="${x + 60}" y="${fy - 160}" width="50" height="80" fill="#3a2a1c"/>`);
  const sides: string[] = [];
  for (const left of [true, false]) {
    const x0 = left ? 0 : fx + fw + 26, w = fx - 26;
    sides.push(`<rect x="${x0}" y="${fy - 50}" width="${w}" height="${S - fy + 50}" fill="#4f8fa0"/>`);
    for (let i = 0; i < 6; i++) sides.push(`<ellipse cx="${x0 + r(20, w - 20)}" cy="${r(fy + 40, S - 60)}" rx="${r(22, 50)}" ry="${r(10, 20)}" fill="#7fb6c2" stroke="#3b6c78" stroke-width="3"/>`);
    for (let i = 0; i < 5; i++) sides.push(`<rect x="${x0 + w / 2 - 9}" y="${fy + i * fh / 4}" width="18" height="60" rx="5" fill="#6b4a2c" stroke="${INK}" stroke-width="3"/>`);
  }
  const floor = [tiles('#c9a87a', '#93744c', 12, 8)];
  for (let i = 0; i < 9; i++) {
    const y = r(fy + 30, fy + fh - 30);
    floor.push(`<path d="M ${fx} ${y} C ${fx + fw * .3} ${y + r(-30, 30)}, ${fx + fw * .6} ${y + r(-30, 30)}, ${fx + fw} ${y + r(-20, 20)}" stroke="#6e5232" stroke-width="${r(6, 12).toFixed(1)}" fill="none" opacity=".45"/>`);
  }
  return [defs('#3d7484'), clip, back.join(''), sides.join(''), floor.join(''), walls('#a88a62', '#7a6040', '#cdb48a'), finish()].join('');
}

const ARENAS: Record<string, () => string> = { 'clockwork-court': clockwork, 'fungal-grotto': fungal, 'tidal-docks': tidal };
for (const [id, paint] of Object.entries(ARENAS)) {
  seed = id.length * 977;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${paint()}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(`art/raw/arena/${id}.png`);
  console.log(`wrote art/raw/arena/${id}.png`);
}
