// Generator: node gen.mjs   (run with cwd tools/assets or anywhere; resvg is imported by absolute path)
// Writes sprites/*.png (2x) + sprites/meta.json. `node gen.mjs --sheet <dir>` also writes review contact sheets.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { filterDefs, frameGroup } from './lib.mjs';
import { UNITS, TEAMS, nFrames } from './units.mjs';
import { BUILDINGS } from './buildings.mjs';

const require = createRequire(import.meta.url);
const RESVG = '/Users/waleedoo/Desktop/Projects/heartsofjihad/tools/assets/node_modules/@resvg/resvg-js';
const { Resvg } = require(RESVG);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'sprites');
fs.mkdirSync(OUT, { recursive: true });
const SCALE = 2;

function png(svg, w) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: w }, font: { loadSystemFonts: false } }).render().asPng();
}
function strip(W, H, figs) {
  const body = figs.map((f, i) => frameGroup(f, 'wc', i * W)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * figs.length}" height="${H}" viewBox="0 0 ${W * figs.length} ${H}"><defs>${filterDefs('wc', W, H)}</defs>${body}</svg>`;
}

const meta = { scale: SCALE, units: {}, statics: {} };
const DIRS = ['east', 'south', 'north'];
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;

for (const [name, U] of Object.entries(UNITS)) {
  if (only && only !== name) continue;
  meta.units[name] = { W: U.W, H: U.H, ax: U.ax, ay: U.ay, anims: {} };
  for (const anim of ['idle', 'walk', 'attack']) {
    const n = nFrames(name, anim);
    meta.units[name].anims[anim] = { frames: n };
    for (const dir of DIRS) {
      for (const team of ['red', 'blue']) {
        const figs = [];
        for (let i = 0; i < n; i++) figs.push(U.draw(dir, anim, i, n, TEAMS[team]));
        fs.writeFileSync(path.join(OUT, `${name}_${anim}_${dir}_${team}.png`), png(strip(U.W, U.H, figs), U.W * n * SCALE));
      }
    }
  }
}
for (const [name, B] of Object.entries(BUILDINGS)) {
  if (only && only !== name) continue;
  meta.statics[name] = { W: B.W, H: B.H, ax: B.ax, ay: B.ay, teams: B.team };
  for (const team of B.team ? ['red', 'blue'] : ['x']) {
    const f = B.draw(TEAMS[team === 'x' ? 'red' : team]);
    fs.writeFileSync(path.join(OUT, `${name}_${team}.png`), png(strip(B.W, B.H, [f]), B.W * SCALE));
  }
}
if (!only) fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 1));

// ---- review sheets (not part of the demo) ----
const si = process.argv.indexOf('--sheet');
if (si > 0) {
  const dir = process.argv[si + 1];
  fs.mkdirSync(dir, { recursive: true });
  const b64 = (p) => 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
  const terr = b64(path.join(HERE, '..', 'terrain-bg.jpg')).replace('image/png', 'image/jpeg');
  // Sheet 1: every strip at 2x on paper, per unit/team
  for (const name of Object.keys(UNITS)) {
    if (only && only !== name) continue;
    const U = UNITS[name];
    let y = 0, imgs = '', maxW = 0;
    for (const anim of ['idle', 'walk', 'attack']) for (const dir of DIRS) {
      const n = nFrames(name, anim), w = U.W * n * SCALE, h = U.H * SCALE;
      imgs += `<image x="0" y="${y}" width="${w}" height="${h}" href="${b64(path.join(OUT, `${name}_${anim}_${dir}_red.png`))}"/>`;
      imgs += `<image x="${w + 4}" y="${y}" width="${w}" height="${h}" href="${b64(path.join(OUT, `${name}_${anim}_${dir}_blue.png`))}"/>`;
      y += h; maxW = Math.max(maxW, w * 2 + 4);
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${maxW}" height="${y}"><rect width="100%" height="100%" fill="#a7b061"/>${imgs}</svg>`;
    fs.writeFileSync(path.join(dir, `sheet_${name}.png`), png(svg, maxW));
  }
  // Sheet 2: terrain composite at 1.4x with first frames at the real size (1x sprite * 1.4)
  const k = 1.4 / SCALE;
  let comp = `<image x="0" y="0" width="800" height="600" href="${terr}"/>`;
  let x = 440;
  const rows = [['settler', 70], ['infantry', 130], ['archer', 190], ['cavalry', 270]];
  for (const [name, y0] of rows) {
    if (only && only !== name) continue;
    const U = UNITS[name];
    let xx = 430;
    for (const [anim, dir, fi] of [['idle', 'east', 0], ['walk', 'east', 2], ['attack', 'east', 3], ['walk', 'south', 1], ['attack', 'south', 3], ['walk', 'north', 2]]) {
      const n = nFrames(name, anim);
      const file = b64(path.join(OUT, `${name}_${anim}_${dir}_${xx % 2 ? 'blue' : 'red'}.png`));
      comp += `<svg x="${xx - U.ax * 1.4}" y="${y0 - U.ay * 1.4}" width="${U.W * 1.4}" height="${U.H * 1.4}" viewBox="${fi * U.W * SCALE} 0 ${U.W * SCALE} ${U.H * SCALE}"><image width="${U.W * n * SCALE}" height="${U.H * SCALE}" href="${file}"/></svg>`;
      xx += U.W === 104 ? 62 : 48;
    }
  }
  void x; void k;
  let by = 340;
  let bx = 20;
  for (const [name, B] of Object.entries(BUILDINGS)) {
    const file = b64(path.join(OUT, `${name}_${B.team ? 'red' : 'x'}.png`));
    comp += `<image x="${bx - B.ax * 1.4}" y="${by + 130 - B.ay * 1.4}" width="${B.W * 1.4}" height="${B.H * 1.4}" href="${file}"/>`;
    bx += B.W * 1.2 + 10;
  }
  fs.writeFileSync(path.join(dir, 'composite.png'), png(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600">${comp}</svg>`, 1600));
}
console.log('done');
