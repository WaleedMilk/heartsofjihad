// Hearts of Jihad - Persian miniature sprite generator.
// run:  cd tools/assets && node ../../apps/client/public/demos/miniature/gen.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire('/Users/waleedoo/Desktop/Projects/heartsofjihad/tools/assets/package.json');
const { Resvg } = require('@resvg/resvg-js');
import { TEAM, OUTLINE_DEFS, ell, P } from './lib.mjs';
import { figure, POSES, FRAMES } from './units.mjs';
import { cavalryFrame, CAV } from './cavalry.mjs';
import { BUILDINGS, tree } from './buildings.mjs';

const OUT = path.dirname(fileURLToPath(import.meta.url));
const SCALE = 2;
const DIRS = ['S', 'E', 'N'];
const ANIMS = ['idle', 'walk', 'attack'];
const UNITS = {
  settler: { w: 64, h: 56, shadow: 9 },
  infantry: { w: 64, h: 56, shadow: 9.5 },
  archer: { w: 64, h: 56, shadow: 9 },
  cavalry: { w: 96, h: 72, shadow: 19 },
};

export function frameSvg(unit, view, anim, i, team) {
  const T = TEAM[team];
  if (unit === 'cavalry') return cavalryFrame(view, anim, i, T);
  return figure(unit === 'infantry' ? 'infantry' : unit, view, T, POSES[unit](anim, i));
}

function cell(unit, view, anim, i, team, cx, cy, id) {
  const { w, h, shadow } = UNITS[unit];
  const ax = w / 2, ay = h - 6;
  return `<g transform="translate(${cx} ${cy})">` +
    ell(ax, ay + 0.5, shadow, shadow * 0.28, P.ink, 'opacity="0.26"') +
    `<g filter="url(#${id})"><g transform="translate(${ax} ${ay})">${frameSvg(unit, view, anim, i, team)}</g></g></g>`;
}

function renderSheet(unit, team) {
  const { w, h } = UNITS[unit];
  const cols = 8, rows = DIRS.length * ANIMS.length;
  let body = '';
  const meta = { cell: [w, h], anchor: [w / 2, h - 6], rows: {} };
  let r = 0;
  for (const view of DIRS) for (const anim of ANIMS) {
    meta.rows[`${anim}_${view}`] = { row: r, frames: FRAMES[anim] };
    for (let i = 0; i < FRAMES[anim]; i++) body += cell(unit, view, anim, i, team, i * w, r * h, 'ol');
    r++;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * w * SCALE}" height="${rows * h * SCALE}" viewBox="0 0 ${cols * w} ${rows * h}"><defs>${OUTLINE_DEFS('ol', 0, 0, cols * w, rows * h)}</defs>${body}</svg>`;
  const png = new Resvg(svg, { fitTo: { mode: 'original' } }).render().asPng();
  fs.writeFileSync(path.join(OUT, `sprites/${unit}_${team}.png`), png);
  return meta;
}

function renderSvg(svgInner, w, h, file, defsExtra = '') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * SCALE}" height="${h * SCALE}" viewBox="0 0 ${w} ${h}"><defs>${defsExtra}${OUTLINE_DEFS('ol', 0, 0, w, h, 0.75, 0.9)}</defs><g filter="url(#ol)">${svgInner}</g></svg>`;
  fs.writeFileSync(path.join(OUT, file), new Resvg(svg, { fitTo: { mode: 'original' } }).render().asPng());
}

fs.mkdirSync(path.join(OUT, 'sprites'), { recursive: true });
const meta = { scale: SCALE, units: {}, buildings: {} };
for (const unit of Object.keys(UNITS)) {
  for (const team of ['red', 'blue']) meta.units[unit] = renderSheet(unit, team);
}
for (const [name, b] of Object.entries(BUILDINGS)) {
  meta.buildings[name] = { size: [b.w, b.h], anchor: [b.w / 2, b.h - b.pad] };
  for (const team of ['red', 'blue']) renderSvg(b.draw(TEAM[team]), b.w, b.h, `sprites/${name}_${team}.png`);
}
meta.tree = { size: [30, 52], anchor: [15, 49] };
renderSvg(tree(), 30, 52, 'sprites/tree.png');
fs.writeFileSync(path.join(OUT, 'sprites/meta.json'), JSON.stringify(meta, null, 1));

// ---- debug contact sheet: every row of every unit at 1x (displayed 2x) + composite on terrain
export function contact(team = 'red') {
  const rowsSvg = [];
  let y = 0, maxW = 0;
  const Z = 1.4;
  for (const unit of Object.keys(UNITS)) {
    const { w, h } = UNITS[unit];
    for (const view of DIRS) {
      let x = 0;
      for (const anim of ANIMS) for (let i = 0; i < FRAMES[anim]; i++) {
        rowsSvg.push(cell(unit, view, anim, i, team, x, y, 'olc'));
        x += w * (unit === 'cavalry' ? 0.8 : 0.62);
      }
      y += h * 0.95; maxW = Math.max(maxW, x + w);
    }
  }
  return { body: rowsSvg.join(''), W: maxW, H: y + 10, Z };
}
if (process.argv.includes('--sheet')) {
  const tb = fs.readFileSync(path.join(OUT, '../terrain-bg.jpg')).toString('base64');
  for (const team of ['red']) {
    const c = contact(team);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(c.W * c.Z)}" height="${Math.round(c.H * c.Z)}" viewBox="0 0 ${c.W} ${c.H}"><defs>${OUTLINE_DEFS('olc', 0, 0, c.W, c.H)}<pattern id="bg" width="${800 / c.Z}" height="${600 / c.Z}" patternUnits="userSpaceOnUse" x="-0" y="0"><image width="${800 / c.Z}" height="${600 / c.Z}" href="data:image/jpeg;base64,${tb}"/></pattern></defs><rect width="100%" height="100%" fill="url(#bg)"/>${c.body}</svg>`;
    fs.writeFileSync('/private/tmp/claude-501/-Users-waleedoo-Desktop-Projects-heartsofjihad/e36a1560-4338-4131-82ca-637d0ca08b88/scratchpad/sheet.png', new Resvg(svg, { fitTo: { mode: 'original' } }).render().asPng());
  }
}
console.log('done');
