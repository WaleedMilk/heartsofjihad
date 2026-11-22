import { f, P, line, circ, ell, poly, path, rect, star, ik, polar, add } from './lib.mjs';
import { figure, gait } from './units.mjs';
const TAU = Math.PI * 2;
export const CAV = { frames: { idle: 2, walk: 8, attack: 6 } };

function pose(anim, i) {
  if (anim === 'idle') return { bob: -0.35 * i, tilt: 0, nod: i, tail: i ? 1.2 : -0.5, legs: [[-1, 0], [1, 0], [-1, 0], [1, 0]], hR: [4, 6], aw: 140, hL: [3, 8] };
  if (anim === 'walk') {
    const ph = (i / 8) * TAU, mk = (x0, off) => [x0 + Math.sin(ph + off * TAU) * 5.5, Math.max(0, Math.cos(ph + off * TAU)) * 3.8];
    // order: far hind, far fore, near hind, near fore
    return { bob: -Math.abs(Math.sin(ph * 2)) * 0.7, tilt: 0, nod: Math.sin(ph * 2), tail: Math.sin(ph) * 1.6, legs: [mk(-9, 0.5), mk(8, 0.75), mk(-9, 0), mk(8, 0.25)], hR: [4, 5], aw: 130, hL: [3, 8] };
  }
  const A = [
    { hR: [3, 4], aw: 125, tilt: 0 }, { hR: [-1, 5], aw: 100, tilt: -1 }, { hR: [5, 3], aw: 92, tilt: 3 },
    { hR: [10, 2], aw: 88, tilt: 7 }, { hR: [11, 2], aw: 90, tilt: 5 }, { hR: [4, 4], aw: 115, tilt: 1 },
  ][i];
  const up = Math.max(0, A.tilt);
  return { bob: -up * 0.2, tilt: A.tilt, nod: -up * 0.2, tail: 2 + up * 0.4, legs: [[-9, 0], [8 + up * 0.5, up * 1.6], [-9, 0], [9 + up * 0.6, up * 2]], hR: A.hR, aw: A.aw, hL: [3, 8], lanceLen: 34 };
}

const leg = (top, foot, bend, col) => {
  const [kn] = ik(top, foot, 7.6, 7.6, bend);
  const mid = [kn[0] + (foot[0] - kn[0]) * 0.45, kn[1] + (foot[1] - kn[1]) * 0.45];
  return line([top, kn, foot], 2.7, col) + line([mid, foot], 2.8, P.ivory) + ell(foot[0] + 0.5, foot[1] + 0.4, 1.9, 1.15, P.boot);
};

function capE(T) {
  let s = poly([[-10.5, -27.5], [7.5, -27.8], [9.2, -21], [8.6, -13.5], [-12, -13.5], [-12.8, -21]], T.m);
  s += poly([[-10.5, -27.5], [7.5, -27.8], [7.8, -25.8], [-10.8, -25.6]], T.d);
  s += line([[-10.4, -26.6], [7.6, -26.8]], 0.5, P.gold, 'stroke-dasharray="1.2 1"');
  for (let x = -12; x < 8.5; x += 3.12) s += poly([[x, -13.6], [x + 1.56, -10], [x + 3.12, -13.6]], T.d, `stroke="${P.gold}" stroke-width="0.5"`);
  s += line([[-12, -13.6], [8.6, -13.6]], 0.9, P.gold);
  s += star(-1.7, -20.2, 4.9, P.ivory, `stroke="${P.gold}" stroke-width="0.4"`) + circ(-1.7, -20.2, 2.2, T.d) + circ(-1.7, -20.2, 0.9, P.gold);
  return s;
}

function horseE(T, p) {
  const [fh, ff, nh, nf] = p.legs;
  const mk = (l, bend, hipx) => leg([hipx, -15], [l[0], -1.2 - l[1]], bend, P.horse);
  const mkD = (l, bend, hipx) => leg([hipx, -15], [l[0], -1.2 - l[1]], bend, P.horseD);
  let s = '';
  const tl = p.tail;
  s += path(`M-12,-26 Q${-19 + tl},-25 ${-19.5 + tl * 1.6},-10.5 Q${-15.5 + tl * 0.5},-17 -12.3,-20 Z`, P.mane);
  s += mkD(fh, 1, -9) + mkD(ff, -1, 8);
  s += path('M-13.4,-22 Q-13,-28.4 -4,-27.8 L7,-28.4 Q12.5,-28.2 13.6,-22.5 Q14.4,-16 9.5,-14.6 L-8,-14.2 Q-14.4,-14.6 -13.4,-22 Z', P.horse);
  s += path('M-13.4,-22 Q-14.4,-14.6 -8,-14.2 L9.5,-14.6 Q12,-15.5 12.8,-18 Q0,-16 -13.4,-22 Z', P.horseD, 'opacity=".5"');
  const nd = p.nod * 0.5;
  s += poly([[5.5, -28], [10.8, -41 + nd], [15.2, -39.4 + nd], [17.6, -33.4 + nd * 0.6], [14.4, -24.5], [10.5, -23.5]], P.horse);
  s += poly([[10.8, -41 + nd], [15.2, -39.4 + nd], [16.6, -36.5 + nd], [12.5, -35 + nd]], P.horseL, 'opacity=".5"');
  s += poly([[13.4, -40.4 + nd], [21.4, -34.4 + nd], [23.4, -31.6 + nd], [21, -29.8 + nd], [17, -33.8 + nd], [12.6, -35.4 + nd]], P.horse);
  s += poly([[19.2, -32.8 + nd], [23.4, -31.6 + nd], [21, -29.8 + nd], [18.2, -31.4 + nd]], P.horseL, 'opacity=".55"');
  s += poly([[13.6, -40.6 + nd], [12.6, -44.2 + nd], [15.4, -41.2 + nd]], P.horseD);
  s += circ(16.2, -37.2 + nd, 0.6, P.ink);
  s += line([[15.2, -38.6 + nd], [19.6, -32.2 + nd]], 0.7, P.gold);
  s += path(`M10.6,${-41.2 + nd} Q5,-36 3.6,-28.4 L6.6,-28 Q8.4,-34 12.6,${-40 + nd} Z`, P.mane);
  s += line([[15.6, -35.8 + nd], [8, -27.4]], 0.5, P.gold, 'opacity=".9"');
  s += poly([[12.2, -25], [14.8, -25.4], [14.2, -22.4], [11.4, -22.4]], T.m, `stroke="${P.gold}" stroke-width=".5"`);
  s += capE(T);
  s += mk(nh, 1, -9) + mk(nf, -1, 8);
  return s;
}

function horseFB(view, T, p) {
  const S = view === 'S';
  const [fh, ff, nh, nf] = p.legs;
  const y = (l) => -1.2 - l[1] + (S ? 1 : -1) * l[0] * 0.15;
  const L = (x, top, l, col) => line([[x, top], [x * 1.04, (top + y(l)) / 2], [x * 1.0, y(l)]], 2.8, col) + line([[x, y(l) * 0.35 - 0.6], [x, y(l)]], 2.9, P.ivory) + ell(x, y(l) + 0.5, 2.1, 1.2, P.boot);
  let s = '';
  const dist = S ? [[-5.4, -17, fh, P.horseD], [5.4, -17, nh, P.horseD]] : [[-3.8, -17, ff, P.horseD], [3.8, -17, nf, P.horseD]];
  const near = S ? [[-4, -18, ff, P.horse], [4, -18, nf, P.horse]] : [[-5.4, -17, fh, P.horse], [5.4, -17, nh, P.horse]];
  for (const d of dist) s += L(d[0], d[1], d[2], d[3]);
  s += ell(0, -21, 9.2, 8.6, P.horse);
  s += ell(0, -17, 8.4, 5, P.horseD, 'opacity=".4"');
  if (!S) s += path(`M-1.6,-26 Q${-3.4 + p.tail},-18 ${-2 + p.tail * 1.4},-8.4 Q${1.6 + p.tail},-8.6 ${2.4 + p.tail * 0.6},-18 Q1.2,-24 1.6,-26 Z`, P.mane);
  let cap = poly([[-9.4, -27.6], [9.4, -27.6], [11.4, -18], [11.8, -12.6], [-11.8, -12.6], [-11.4, -18]], T.m);
  cap += poly([[-9.4, -27.6], [9.4, -27.6], [9.8, -25.6], [-9.8, -25.6]], T.d);
  for (let x = -11.8; x < 11.8; x += 3.1) cap += poly([[x, -12.7], [x + 1.55, -9.3], [x + 3.1, -12.7]], T.d, `stroke="${P.gold}" stroke-width="0.5"`);
  cap += line([[-11.8, -12.7], [11.8, -12.7]], 0.9, P.gold);
  cap += star(0, -19.6, S ? 0 : 5, P.ivory, `stroke="${P.gold}" stroke-width="0.4"`);
  if (!S) cap += circ(0, -19.6, 2.2, T.d) + circ(0, -19.6, 0.9, P.gold);
  s += cap;
  if (!S) { s += path(`M-1.6,-26 Q${-3.4 + p.tail},-18 ${-2 + p.tail * 1.4},-8.4 Q${1.6 + p.tail},-8.6 ${2.4 + p.tail * 0.6},-18 Q1.2,-24 1.6,-26 Z`, P.mane); }
  for (const d of near) s += L(d[0], d[1], d[2], d[3]);
  return s;
}
function headS(T, p) { // drawn over rider belly, facing viewer
  const nd = p.nod * 0.4;
  let s = poly([[-3.6, -17], [3.6, -17], [3, -34 + nd], [-3, -34 + nd]], P.horse);
  s += poly([[-3.4, -37 + nd], [3.4, -37 + nd], [3.8, -31 + nd], [2.2, -25.6 + nd], [-2.2, -25.6 + nd], [-3.8, -31 + nd]], P.horse);
  s += poly([[-2.2, -33 + nd], [2.2, -33 + nd], [2.2, -26 + nd], [-2.2, -26 + nd]], P.horseL, 'opacity=".5"');
  s += poly([[-3.4, -37 + nd], [-4.4, -40.4 + nd], [-1.6, -37.8 + nd]], P.horseD) + poly([[3.4, -37 + nd], [4.4, -40.4 + nd], [1.6, -37.8 + nd]], P.horseD);
  s += path(`M-3,-37.4 Q0,-39.4 3,-37.4 L2.6,-33 L-2.6,-33 Z`, P.mane);
  s += circ(-2.4, -33.4 + nd, 0.6, P.ink) + circ(2.4, -33.4 + nd, 0.6, P.ink);
  s += line([[-2.4, -28.4 + nd], [2.4, -28.4 + nd]], 0.8, P.gold);
  s += ell(0, -26.2 + nd, 2.1, 1.1, P.horseD);
  s += poly([[-6.6, -24], [6.6, -24], [5.6, -20.4], [0, -18.6], [-5.6, -20.4]], T.m, `stroke="${P.gold}" stroke-width=".5"`);
  s += star(0, -22, 2.2, P.gold);
  return s;
}

export function cavalryFrame(view, anim, i, T) {
  const p = pose(anim, i);
  const E = view === 'E';
  const rp = { hR: p.hR, aw: p.aw, hL: p.hL, hem: -15, noLegs: true, bob: 0, lanceLen: p.lanceLen, lat: 5 };
  let rider = figure('rider', view, T, rp);
  let s = '';
  const by = p.bob;
  let body, riderLegs = '';
  if (E) {
    body = horseE(T, p);
    const hip = [-1, -26], foot = [2, -14.5];
    const [kn] = ik(hip, foot, 8.2, 8.2, -1);
    riderLegs = line([hip, kn, foot], 3.4, P.ivory) + poly([[0, -17], [3.6, -17], [4.4, -12.8], [-0.4, -12.8]], P.boot) + line([[-1.5, -12.8], [4.6, -12.8]], 0.8, P.gold);
    s = `<g transform="translate(0 ${f(by)}) rotate(${f(-p.tilt)} -9 0)">${body}${riderLegs}<g transform="translate(0 -10)">${rider}</g></g>`;
  } else {
    body = horseFB(view, T, p);
    for (const sd of [-1, 1]) {
      const hip = [sd * 3.2, -26], foot = [sd * 8.4, -15];
      riderLegs += line([hip, [sd * 7.2, -21], foot], 3.4, P.ivory) + poly([[sd * 7 - 1.7, -18], [sd * 7 + 1.7, -18], [sd * 8.4 + 1.6, -13], [sd * 8.4 - 1.6, -13]], P.boot);
    }
    const rid = `<g transform="translate(0 -10)">${rider}</g>`;
    s = `<g transform="translate(0 ${f(by)}) rotate(${f(-p.tilt * 0.3)} 0 0)">` + body + riderLegs + (view === 'S' ? rid + headS(T, p) : rid) + '</g>';
  }
  return s;
}
