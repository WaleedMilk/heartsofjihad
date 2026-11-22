import { f, P, line, circ, ell, poly, path, rect, star } from './lib.mjs';

const merlons = (x1, x2, y, w, h, fill, step) => { let s = ''; for (let x = x1; x + w <= x2 + 0.01; x += step) s += poly([[x, y], [x, y - h + 1.5], [x + w / 2, y - h], [x + w, y - h + 1.5], [x + w, y]], fill); return s; };
const archPath = (cx, by, w, h) => `M${f(cx - w / 2)},${by} V${f(by - h * 0.55)} Q${f(cx - w / 2)},${f(by - h * 0.86)} ${cx},${f(by - h)} Q${f(cx + w / 2)},${f(by - h * 0.86)} ${f(cx + w / 2)},${f(by - h * 0.55)} V${by} Z`;
const arch = (cx, by, w, h, inner = P.ink, rim = P.gold) => path(archPath(cx, by, w + 2.4, h + 1.6), rim) + path(archPath(cx, by, w, h), inner);
// muqarnas: stacked scallop rows
const muqarnas = (cx, y, w, rows, fill, edge) => { let s = ''; for (let r = 0; r < rows; r++) { const n = rows - r + 1, ww = w * (1 - r * 0.2), cw = ww / n; for (let k = 0; k < n; k++) { const x = cx - ww / 2 + k * cw; s += path(`M${f(x)},${f(y - r * 3.2)} Q${f(x + cw / 2)},${f(y - r * 3.2 - 4.4)} ${f(x + cw)},${f(y - r * 3.2)} Z`, fill, `stroke="${edge}" stroke-width="0.35"`); } } return s; };
function dome(cx, by, rx, h, T = null) {
  const d = `M${cx - rx},${by} C${f(cx - rx * 1.18)},${f(by - h * 0.42)} ${f(cx - rx * 0.36)},${f(by - h * 0.74)} ${cx},${by - h} C${f(cx + rx * 0.36)},${f(by - h * 0.74)} ${f(cx + rx * 1.18)},${f(by - h * 0.42)} ${cx + rx},${by} Z`;
  let s = path(d, P.turq) + path(`M${cx},${by - h} C${f(cx + rx * 0.36)},${f(by - h * 0.74)} ${f(cx + rx * 1.18)},${f(by - h * 0.42)} ${cx + rx},${by} L${cx + rx * 0.1},${by} Z`, P.turqD, 'opacity=".55"');
  s += path(`M${f(cx - rx * 0.78)},${f(by - h * 0.28)} C${f(cx - rx * 0.8)},${f(by - h * 0.5)} ${f(cx - rx * 0.3)},${f(by - h * 0.72)} ${f(cx - rx * 0.12)},${f(by - h * 0.86)}`, 'none', `stroke="${P.turqL}" stroke-width="${f(rx * 0.12)}" stroke-linecap="round" opacity=".8"`);
  for (const k of [-0.62, 0, 0.62]) s += path(`M${f(cx + k * rx)},${by} Q${f(cx + k * rx * 1.25)},${f(by - h * 0.6)} ${cx},${by - h + 1}`, 'none', `stroke="${P.turqD}" stroke-width="0.6" opacity=".7"`);
  s += rect(cx - rx - 1, by - 2.6, rx * 2 + 2, 3.4, P.gold) + line([[cx - rx - 1, by - 0.9], [cx + rx + 1, by - 0.9]], 0.5, P.goldD, 'stroke-dasharray="1.3 1"');
  s += circ(cx, by - h - 1.2, 1.8, P.gold) + line([[cx, by - h - 2], [cx, by - h - 6.5]], 1, P.gold);
  return s;
}
const banner = (x, y, w, h, T) => rect(x - w / 2, y, w, h, T.m, `stroke="${P.gold}" stroke-width=".8"`) + poly([[x - w / 2, y + h], [x, y + h - 3.2], [x + w / 2, y + h]], T.m, `stroke="${P.gold}" stroke-width=".8"`) + star(x, y + h * 0.42, w * 0.36, P.gold, '') + circ(x, y + h * 0.42, w * 0.13, T.d);
const pennant = (x, y, len, T) => line([[x, y], [x, y - 11]], 0.9, P.gold) + path(`M${x},${y - 11} Q${x + len * 0.6},${y - 12.5} ${x + len},${y - 8.5} Q${x + len * 0.55},${y - 8.8} ${x},${y - 6.4} Z`, T.m, `stroke="${P.gold}" stroke-width=".4"`);
const tileBand = (x, y, w, h, T, col = P.turqD) => { let s = rect(x, y, w, h, col); for (let cx = x + h / 2 + 0.6; cx < x + w - h / 2; cx += h + 1.6) s += star(cx, y + h / 2, h * 0.46, P.ivory); return s + line([[x, y], [x + w, y]], 0.5, P.gold) + line([[x, y + h], [x + w, y + h]], 0.5, P.gold); };
const blindArches = (x1, x2, by, w, h, gap) => { let s = ''; for (let x = x1 + w / 2; x + w / 2 <= x2 + 0.1; x += w + gap) s += path(archPath(x, by, w, h), P.sandD, 'opacity=".75"') + path(archPath(x, by, w - 2.4, h - 2), P.sand); return s; };

function citadel(T) {
  let s = '';
  // central keep
  s += rect(38, 44, 64, 36, P.sand);
  s += rect(90, 44, 12, 36, P.sandD, 'opacity=".5"');
  s += merlons(38, 102, 44, 5, 5, P.sandL, 8.2);
  s += rect(36, 44, 68, 3, P.sandL);
  s += tileBand(38, 51, 64, 5.2, T, P.lapis);
  s += arch(54, 76, 8, 12, P.ink, P.goldD) + arch(86, 76, 8, 12, P.ink, P.goldD);
  // drum and big dome
  s += rect(51, 28, 38, 17, P.sandL) + rect(78, 28, 11, 17, P.sandD, 'opacity=".45"');
  s += tileBand(51, 36, 38, 5, T, P.turqD);
  for (const x of [58, 70, 82]) s += arch(x, 34.5, 4, 6, P.ink, P.goldD).replace(/.*/, (m) => m);
  s += dome(70, 29, 21, 25);
  s += pennant(70, 3 + 0, 13, T).replace(/.*/, (m) => m);
  // outer wall
  s += rect(6, 80, 128, 40, P.sand);
  s += rect(100, 80, 34, 40, P.sandD, 'opacity=".4"');
  s += poly([[4, 78], [136, 78], [136, 84], [4, 84]], P.sandL);
  s += merlons(6, 134, 78, 5, 5.6, P.sandL, 8.5);
  s += tileBand(6, 88, 128, 5.4, T, P.turqD);
  s += blindArches(32, 108, 118, 11, 19, 3.5);
  s += rect(2, 117, 136, 5, P.sandD);
  // gate
  s += arch(70, 120, 20, 32, P.ink, P.gold);
  s += path(archPath(70, 120, 14, 26), '#2a2548');
  s += line([[70, 94], [70, 120]], 0.5, P.goldD, 'opacity=".7"') + line([[63.5, 108], [76.5, 108]], 0.5, P.goldD, 'opacity=".5"');
  s += muqarnas(70, 91, 22, 3, P.ivory, P.goldD);
  s += banner(46, 96, 10, 18, T) + banner(94, 96, 10, 18, T);
  // corner towers
  for (const cx of [17, 123]) {
    s += rect(cx - 13, 52, 26, 68, P.sand);
    s += rect(cx + 2, 52, 11, 68, P.sandD, 'opacity=".5"');
    s += rect(cx - 15, 49, 30, 5, P.sandL) + merlons(cx - 15, cx + 15, 49, 5, 5, P.sandL, 8.4);
    s += tileBand(cx - 13, 66, 26, 5.4, T, P.turqD);
    s += tileBand(cx - 13, 100, 26, 5.4, T, P.turqD);
    s += arch(cx, 96, 6, 12, P.ink, P.goldD);
    s += dome(cx, 49, 12.5, 17);
    s += pennant(cx, 22, 11, T);
    s += rect(cx - 15, 117, 30, 5, P.sandD);
  }
  return s;
}

function barracks(T) {
  let s = '';
  s += rect(5, 30, 74, 42, P.sand) + rect(66, 30, 13, 42, P.sandD, 'opacity=".45"');
  s += poly([[3, 28], [81, 28], [81, 33], [3, 33]], P.sandL) + merlons(5, 79, 28, 5, 5.5, P.sandL, 8.2);
  s += tileBand(5, 36, 74, 6.4, T, T.d);
  // arcade
  for (const x of [20, 42, 64]) s += arch(x, 71, 11, 22, P.ink, P.gold) + path(archPath(x, 71, 7.4, 17.5), '#2a2548');
  s += rect(2, 70, 80, 5, P.sandD);
  // little dome
  s += rect(32, 18, 20, 11, P.sandL) + tileBand(32, 22, 20, 4, T, P.turqD);
  s += dome(42, 18, 11, 14);
  s += pennant(42, 0 + 6, 11, T).replace(/.*/, (m) => m);
  s += banner(11, 46, 7, 13, T);
  return s;
}

function tower(T) {
  let s = '';
  s += rect(8, 58, 24, 4, P.sandD);
  s += rect(11, 30, 18, 33, P.sand) + rect(21, 30, 8, 33, P.sandD, 'opacity=".5"');
  s += tileBand(11, 44, 18, 5, T, P.turqD);
  s += path(archPath(20, 61, 6.4, 12), P.sandD) + path(archPath(20, 61, 4.2, 9.4), P.ink);
  s += path(archPath(20, 42, 4, 8), P.ink, 'transform="translate(0 -4)"');
  // corbelled cornice
  s += poly([[6, 24], [34, 24], [29, 32], [11, 32]], P.sandL) + muqarnas(20, 32, 18, 2, P.sandD, P.goldD);
  s += rect(6, 20, 28, 5, P.sand) + merlons(6, 34, 20, 4.4, 4.6, P.sandL, 5.9);
  s += tileBand(6, 22, 28, 3.6, T, T.d);
  // pointed cap
  s += path('M10,20 Q10,12 20,3 Q30,12 30,20 Z', P.turq) + path('M20,3 Q30,12 30,20 L21,20 Z', P.turqD, 'opacity=".55"') + path('M12,17 Q13,12 19,6', 'none', `stroke="${P.turqL}" stroke-width="1.1" stroke-linecap="round" opacity=".8"`);
  s += rect(9, 17.5, 22, 3, P.gold);
  s += circ(20, 2.5, 1.5, P.gold);
  s += pennant(20, 3, 9, T).replace(/.*/, (m) => m);
  return s;
}

export const BUILDINGS = {
  citadel: { w: 140, h: 128, pad: 6, draw: citadel },
  barracks: { w: 84, h: 78, pad: 6, draw: barracks },
  tower: { w: 40, h: 66, pad: 6, draw: tower },
};

export function tree() {
  let s = ell(15, 49, 8, 2, P.ink, 'opacity="0"');
  s += poly([[13, 40], [17, 40], [17.6, 49], [12.4, 49]], P.woodD) + poly([[15.4, 40], [17, 40], [17.6, 49], [15.6, 49]], P.boot, 'opacity=".5"');
  const tiers = [[40, 15, 15, P.emerD, P.emer], [31, 12.6, 13.5, P.emer, P.emerL], [23, 10.2, 12, P.emerD, P.emer], [15, 7.6, 10.4, P.emer, P.emerL], [8.5, 5, 8.6, P.emerD, P.emer]];
  tiers.forEach(([by, hw, h, c1, c2], k) => {
    const L = 15 - hw, Rr = 15 + hw, top = by - h;
    let d = `M${L},${by} `;
    const n = 3, w = (Rr - L) / n;
    for (let j = 0; j < n; j++) d += `Q${f(L + w * j + w / 2)},${f(by + 3.4)} ${f(L + w * (j + 1))},${by} `;
    d += `L15,${top} Z`;
    s += path(d, c1);
    s += path(`M15,${top} L${Rr},${by} Q${f(Rr - w / 2)},${f(by + 3.4)} ${f(Rr - w)},${by} L15,${f(top + h * 0.12)} Z`, c2, 'opacity=".85"');
    s += path(`M${f(L + 1)},${by} Q${f(L + w * 0.5)},${f(by + 2.6)} ${f(L + w)},${by - 0.2}`, 'none', `stroke="${P.turqL}" stroke-width=".6" opacity=".6"`);
    s += circ(15 - hw * 0.35, by - 1.2, 0.8, P.gold, 'opacity=".9"');
  });
  s += star(15, 1.8, 2.3, P.gold, '');
  return s;
}
