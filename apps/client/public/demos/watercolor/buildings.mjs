// Static pieces: citadel (3x3), barracks (2x2), archer tower (1x1), conifer.
import { Fig, ell, tube, mulberry, hash } from './lib.mjs';

const S = { stone: '#dccfae', stoneD: '#c2b08c', plaster: '#e6d9b8', roof: '#cf9468', roofD: '#b4764d', dome: '#7eada5', dark: '#52402f', wood: '#a9794d', iron: '#b9bdbc', cream: '#eee2c4' };

function battl(x0, x1, yTop, yBot, n, h) {
  const w = (x1 - x0) / n, p = [[x0, yBot]];
  for (let i = 0; i < n; i++) {
    const a = x0 + i * w;
    p.push([a, yTop - h], [a + w * 0.58, yTop - h], [a + w * 0.58, yTop], [a + w, yTop]);
  }
  p.pop(); p.push([x1, yTop - h], [x1, yBot]);
  return p;
}
function courses(f, id, x0, x1, y0, y1, rows, op = 0.42) {
  const r = mulberry(hash(id));
  for (let j = 0; j < rows; j++) {
    const y = y0 + ((j + 0.5) / rows) * (y1 - y0);
    let x = x0 + 2 + r() * 5;
    while (x < x1 - 4) {
      const l = 5 + r() * 9;
      f.line(`${id}${j}_${Math.round(x)}`, [[x, y + (r() - 0.5)], [Math.min(x + l, x1 - 2), y + (r() - 0.5)]], { w: 0.55, op: op * (0.6 + r() * 0.6), amp: 0.15 });
      x += l + 4 + r() * 8;
    }
  }
}
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const flag = (f, id, x, y, T, len = 14) => {
  f.part(id + 'p', tube([[x, y + 20], [x, y - 2]], [0.9, 0.7]), { fill: S.wood, k: 2, w: 0.8, sketch: false, shade: 0 });
  f.part(id + 'f', [[x, y], [x + len, y + 1.4], [x + len - 4, y + 4.4], [x + len + 0.5, y + 7.6], [x, y + 8]], { fill: T.m, k: 3, w: 0.9, shade: 0.25 });
};

function citadel(T) {
  const f = new Fig(144, 132, 'z');
  f.shadow(72, 124, 64, 7, 0.28);
  // back towers
  for (const [x0, id] of [[28, 'bl'], [96, 'br']]) {
    f.part(id, battl(x0, x0 + 20, 54, 94, 3, 5), { fill: S.stone, k: 4, w: 1.1, poly: true });
    courses(f, id + 'c', x0, x0 + 20, 56, 92, 5);
  }
  // keep + dome
  f.part('keep', battl(46, 98, 44, 98, 7, 5), { fill: S.plaster, k: 5, w: 1.2, poly: true });
  courses(f, 'kc', 46, 98, 48, 96, 6, 0.3);
  f.part('kwin1', [[58, 58], [58, 52], [61, 49], [64, 52], [64, 58]], { fill: S.dark, k: 1, w: 0.8, sketch: false, shade: 0 });
  f.part('kwin2', [[80, 58], [80, 52], [83, 49], [86, 52], [86, 58]], { fill: S.dark, k: 1, w: 0.8, sketch: false, shade: 0 });
  const dome = [];
  for (let i = 0; i <= 10; i++) { const a = Math.PI - (i / 10) * Math.PI; dome.push([72 + Math.cos(a) * 17, 39 - Math.sin(a) * 19]); }
  f.part('dome', dome, { fill: S.dome, k: 2, w: 1.2, shade: 0.34 });
  f.line('dl1', [[62, 35], [64, 24], [72, 20]], { w: 0.6, op: 0.4 });
  f.part('fin', tube([[72, 20], [72, 8]], [1, 0.4]), { fill: '#d6b25a', k: 2, w: 0.8, sketch: false, shade: 0 });
  flag(f, 'kf', 98, 18, T, 15);
  // curtain wall
  f.part('wall', battl(18, 126, 90, 121, 14, 5), { fill: S.stone, k: 7, w: 1.25, poly: true });
  courses(f, 'wc', 18, 126, 92, 119, 4);
  // front towers
  for (const [x0, id] of [[6, 'fl'], [110, 'fr']]) {
    f.part(id, battl(x0, x0 + 28, 72, 123, 4, 6), { fill: S.stone, k: 5, w: 1.3, poly: true });
    courses(f, id + 'c', x0, x0 + 28, 74, 121, 7);
    f.part(id + 'w', [[x0 + 11, 100], [x0 + 11, 90], [x0 + 14, 86], [x0 + 17, 90], [x0 + 17, 100]], { fill: S.dark, k: 1, w: 0.8, sketch: false, shade: 0 });
    f.part(id + 'b', rect(x0 - 1, 70, x0 + 29, 74), { fill: S.stoneD, k: 4, w: 0.9, poly: true, sketch: false, shade: 0.2 });
  }
  // gate
  f.part('gate', [[62, 122], [62, 106], [64.5, 99], [72, 92], [79.5, 99], [82, 106], [82, 122]], { fill: S.dark, k: 3, w: 1.3 });
  for (const x of [66, 72, 78]) f.line('gp' + x, [[x, 112], [x, 122]], { w: 0.6, op: 0.55 });
  f.part('gtr', tube([[60.5, 122], [60.5, 106], [64, 98], [72, 90.5], [80, 98], [83.5, 106], [83.5, 122]], new Array(7).fill(1.4)), { fill: S.stoneD, k: 1, noInk: true, fop: 0.55, shade: 0, edge: 0 });
  for (const x of [46, 96]) f.part('ban' + x, [[x, 95], [x + 9, 95], [x + 9, 114], [x + 4.5, 109], [x, 114]], { fill: T.m, k: 3, w: 0.95, shade: 0.25 });
  return f;
}
function barracks(T) {
  const f = new Fig(96, 90, 'y');
  f.shadow(48, 83, 42, 5.5, 0.28);
  f.part('wall', rect(14, 50, 82, 84), { fill: S.plaster, k: 6, w: 1.25, poly: true });
  courses(f, 'bw', 14, 82, 52, 82, 3, 0.25);
  for (const x of [14, 33, 63, 82]) f.part('beam' + x, tube([[x, 50], [x, 84]], [1.6, 1.6]), { fill: S.wood, k: 3, w: 0.8, sketch: false, shade: 0.15, mis: 0.3 });
  f.part('beamH', tube([[14, 52], [82, 52]], [1.5, 1.5]), { fill: S.wood, k: 6, w: 0.8, sketch: false, shade: 0.15, mis: 0.3 });
  f.part('door', [[40, 84], [40, 69], [43, 63], [48, 60], [53, 63], [56, 69], [56, 84]], { fill: S.dark, k: 3, w: 1.25 });
  f.line('d1', [[48, 62], [48, 84]], { w: 0.6, op: 0.5 });
  for (const x of [26, 70]) {
    f.part('sh' + x, ell(x, 68, 6.4, 6.4, 0, 12), { fill: T.d, k: 1, w: 1.1 });
    f.part('shf' + x, ell(x, 68, 4.5, 4.5, 0, 10), { fill: S.cream, k: 1, w: 0.7, sketch: false, shade: 0.2 });
    f.part('shb' + x, ell(x, 68, 2, 2, 0, 8), { fill: T.m, k: 1, w: 0.8, sketch: false, shade: 0.1 });
  }
  f.part('roof', [[6, 52], [16, 24], [80, 24], [90, 52]], { fill: S.roof, k: 6, w: 1.35, poly: true });
  f.part('roofs', [[6, 52], [10, 44], [86, 44], [90, 52]], { fill: S.roofD, k: 5, w: 0.8, poly: true, sketch: false, shade: 0.1, fop: 0.6 });
  courses(f, 'rt', 12, 84, 26, 50, 5, 0.45);
  f.part('ridge', [[14, 24], [82, 24], [80, 30], [16, 30]], { fill: T.m, k: 6, w: 1, poly: true, shade: 0.25 });
  f.line('sw1', [[43, 52], [53, 44]], { w: 1.1, op: 0.85 }); f.line('sw2', [[53, 52], [43, 44]], { w: 1.1, op: 0.85 });
  flag(f, 'bf', 86, 10, T, 11);
  return f;
}
function tower(T) {
  const f = new Fig(48, 72, 'x');
  f.shadow(24, 68, 18, 4.2, 0.28);
  f.part('body', [[7, 68], [11, 28], [37, 28], [41, 68]], { fill: S.stone, k: 5, w: 1.3, poly: true });
  courses(f, 'tc', 9, 39, 30, 66, 6);
  f.part('top', battl(5, 43, 28, 34, 5, 6), { fill: S.stoneD, k: 4, w: 1.2, poly: true });
  f.part('s1', [[22, 42], [22, 52], [26, 52], [26, 42]], { fill: S.dark, k: 1, w: 0.8, sketch: false, shade: 0 });
  f.part('s2', [[22, 56], [22, 62], [26, 62], [26, 56]], { fill: S.dark, k: 1, w: 0.8, sketch: false, shade: 0 });
  f.part('band', [[10, 36], [38, 36], [38.5, 39.5], [9.5, 39.5]], { fill: T.m, k: 5, w: 0.9, poly: true, sketch: false, shade: 0.2 });
  flag(f, 'tf', 24, 8, T, 11);
  return f;
}
function tree() {
  const f = new Fig(40, 64, 'w');
  f.shadow(20, 60, 12, 3, 0.3);
  f.part('trunk', tube([[20, 60], [20, 48]], [2.4, 1.9]), { fill: '#8d6440', k: 2, w: 1, shade: 0.25 });
  const tiers = [[38, 58, 14, '#7ea156'], [28, 48, 12, '#719852'], [18, 38, 10, '#648c49'], [6, 27, 7.4, '#5b8344']];
  tiers.forEach(([yt, yb, wh, col], i) => {
    const cx = 20;
    const p = [[cx, yt], [cx + wh, yb - 3], [cx + wh * 0.62, yb], [cx + wh * 0.3, yb - 3], [cx, yb], [cx - wh * 0.3, yb - 3], [cx - wh * 0.62, yb], [cx - wh, yb - 3]];
    f.part('t' + i, p, { fill: col, k: 2, w: 1.15, poly: true, shade: 0.34 });
    const r = mulberry(hash('n' + i));
    for (let j = 0; j < 5; j++) {
      const y = yt + (yb - yt) * (0.3 + r() * 0.55), half = wh * ((y - yt) / (yb - yt));
      const x = cx + (r() - 0.5) * half * 1.2;
      f.line(`nd${i}${j}`, [[x, y], [x + 2 + r() * 2, y + 3]], { w: 0.5, op: 0.4, amp: 0.1 });
    }
  });
  return f;
}

export const BUILDINGS = {
  citadel: { draw: citadel, W: 144, H: 132, ax: 72, ay: 124, team: true },
  barracks: { draw: barracks, W: 96, H: 90, ax: 48, ay: 83, team: true },
  tower: { draw: tower, W: 48, H: 72, ax: 24, ay: 68, team: true },
  tree: { draw: tree, W: 40, H: 64, ax: 20, ay: 60, team: false },
};
