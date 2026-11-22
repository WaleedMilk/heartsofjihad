// Contact sheet for the toon sprites: node src/toon/contact.mjs -> tools/assets/out/toon-contact.png
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { Resvg } = require('@resvg/resvg-js');
const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = join(HERE, '../../../../apps/client/public/assets/toon');
const OUTF = join(HERE, '../../out/toon-contact.png');
mkdirSync(dirname(OUTF), { recursive: true });
const M = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'));
const S = M.scale;
const b64 = (f) => readFileSync(join(DIR, f)).toString('base64');
let body = '';
let y = 0;
const frame = (file, fx, fw, fh, x, yy, nFrames) =>
  `<svg x="${x}" y="${yy}" width="${fw * S}" height="${fh * S}" viewBox="${fx * fw * S} 0 ${fw * S} ${fh * S}"><image href="data:image/png;base64,${b64(file)}" width="${fw * S * nFrames}" height="${fh * S}"/></svg>`;
const rowH = 160;
for (const team of M.teams) {
  let x = 4;
  for (const [u, d] of Object.entries(M.units)) {
    for (const [dir, fi] of [['south', 0], ['east', 0], ['south', d.anims.die.start + d.anims.die.n - 1], ['east', d.anims.die.start + d.anims.die.n - 1]]) {
      body += frame(`${u}_${dir}_${team}.png`, fi, d.w, d.h, x, y, d.frames);
      x += d.w * S;
    }
  }
  y += rowH;
}
// die sequence for infantry/cavalry (red, south + east)
for (const u of ['infantry', 'cavalry', 'boat']) {
  const d = M.units[u];
  for (const dir of ['south', 'east', 'north']) {
    let x = 4;
    for (let i = 0; i < d.anims.die.n; i++) {
      body += frame(`${u}_${dir}_red.png`, d.anims.die.start + i, d.w, d.h, x, y, d.frames);
      x += d.w * S;
    }
    y += d.h * S;
  }
}
for (const team of ['red', 'gold', 'blue']) {
  let x = 4;
  let mh = 0;
  for (const [n, b] of Object.entries(M.buildings)) {
    body += `<svg x="${x}" y="${y}" width="${b.w * S}" height="${b.h * S}"><image href="data:image/png;base64,${b64(`${n}_${team}.png`)}" width="${b.w * S}" height="${b.h * S}"/></svg>`;
    x += b.w * S + 6;
    mh = Math.max(mh, b.h * S);
  }
  y += mh + 4;
}
const rowW = 4 + Object.values(M.units).reduce((a, d) => a + 4 * d.w * S, 0);
const W = Math.max(2000, rowW + 4);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${y}" viewBox="0 0 ${W} ${y}"><rect width="${W}" height="${y}" fill="#7da45a"/>${body}</svg>`;
writeFileSync(OUTF, new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng());
console.log('wrote', OUTF, W, y);
