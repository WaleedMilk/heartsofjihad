// CARTOON CEL VECTOR sprite generator for Hearts of Jihad (art-style demo).
// Run:  cd tools/assets && node ../../apps/client/public/demos/cartoon/gen.mjs
// Builds parametric SVG rigs frame-by-frame and renders PNG strips at 2x with resvg.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire('/Users/waleedoo/Desktop/Projects/heartsofjihad/tools/assets/package.json');
const { Resvg } = require('@resvg/resvg-js');
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'sprites');
mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- palette
const OL = '#3a2112';
const OW = 1.8;
const TEAMS = {
  red: { m: '#e5392e', d: '#a5201c', l: '#ff7a68' },
  blue: { m: '#2f7ae5', d: '#1c4aa6', l: '#7db2ff' },
};
const SK = ['#f4bd8a', '#d58f58'];
const METAL = ['#dbe3ea', '#8d9cae'];
const WOOD = ['#bc7a3c', '#84491f'];
const CREAM = ['#f7e8bb', '#d3b873'];
const OCHRE = ['#e2b25a', '#b98433'];
const OLIVE = ['#8cae52', '#5f8236'];
const LEATH = ['#a56a33', '#6f4421'];
const SACK = ['#dcb170', '#aa7d3f'];
const HORSE = ['#bf6c31', '#8c4821'];
const MANE = ['#5a3319', '#3b2010'];
const GOLD = '#f2c53d';
const PANTS = '#7a5a3b';
const BOOT = '#4b2d19';
const STONE = ['#e2d3ae', '#b3a07a'];
const STONE2 = ['#d3c299', '#a08c66'];
const WALLTOP = ['#eee0bb', '#c1ae85'];

// ---------------------------------------------------------------- svg helpers
let uid = 0;
const f = (n) => +n.toFixed(2);
const rad = (d) => (d * Math.PI) / 180;
const S_ = (w = OW) => `stroke="${OL}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const C = (x, y, r) => (fill, st) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}" ${st ?? S_()}/>`;
const E = (x, y, rx, ry, rot = 0) => (fill, st) =>
  `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" transform="rotate(${f(rot)} ${f(x)} ${f(y)})" fill="${fill}" ${st ?? S_()}/>`;
const R = (x, y, w, h, r = 0) => (fill, st) =>
  `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${r}" ry="${r}" fill="${fill}" ${st ?? S_()}/>`;
const PA = (d) => (fill, st) => `<path d="${d}" fill="${fill}" ${st ?? S_()}/>`;
const NOS = 'stroke="none"';
/** two-tone cel shape: shade underneath, lit base shifted (ox,oy), outline on top */
function cel(shape, base, shade, ox = -2.2, oy = -2.2) {
  const id = 'k' + uid++;
  return (
    `<clipPath id="${id}">${shape('#000', '')}</clipPath>` +
    shape(shade, NOS) +
    `<g clip-path="url(#${id})"><g transform="translate(${ox} ${oy})">${shape(base, NOS)}</g></g>` +
    shape('none')
  );
}
const flat = (shape, fill) => shape(fill);
const shine = (x, y, rx, ry, rot = -30, o = 0.8) =>
  `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" transform="rotate(${rot} ${f(x)} ${f(y)})" fill="#fff" opacity="${o}"/>`;
const dot = (x, y, r = 1.15, c = OL) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${c}"/>`;
function limb(pts, w, color) {
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join(' ');
  return (
    `<path d="${d}" fill="none" stroke="${OL}" stroke-width="${w + OW * 2}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
  );
}
function ik(A, B, l1, l2, sign) {
  let dx = B[0] - A[0];
  let dy = B[1] - A[1];
  let d = Math.hypot(dx, dy);
  const max = l1 + l2 - 0.05;
  let end = B;
  if (d > max) {
    end = [A[0] + (dx / d) * max, A[1] + (dy / d) * max];
    dx = end[0] - A[0];
    dy = end[1] - A[1];
    d = max;
  }
  if (d < 0.6) d = 0.6;
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const mx = A[0] + (dx * a) / d;
  const my = A[1] + (dy * a) / d;
  return { j: [mx + sign * h * (-dy / d), my + sign * h * (dx / d)], end };
}
function limb2(A, B, l1, l2, sign, w, color) {
  const { j, end } = ik(A, B, l1, l2, sign);
  return { svg: limb([A, j, end], w, color), end };
}
const hand = (p, r = 3) => cel(C(p[0], p[1], r), SK[0], SK[1], -0.8, -0.9);
const dirv = (deg) => [Math.cos(rad(deg)), Math.sin(rad(deg))];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const swoosh = (c, r, a1, a2, w = 2.6) => {
  const p1 = add(c, dirv(a1), r);
  const p2 = add(c, dirv(a2), r);
  const large = Math.abs(a2 - a1) > 180 ? 1 : 0;
  const sweep = a2 > a1 ? 1 : 0;
  return `<path d="M${f(p1[0])} ${f(p1[1])} A${r} ${r} 0 ${large} ${sweep} ${f(p2[0])} ${f(p2[1])}" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="${w}" stroke-linecap="round"/>`;
};

// ---------------------------------------------------------------- weapons
function pickaxe(G, ang) {
  const d = dirv(ang);
  const n = [-d[1], d[0]];
  const butt = add(G, d, -8);
  const T = add(G, d, 14.5);
  let s = limb([butt, add(G, d, 14)], 2.9, WOOD[0]);
  const p1 = add(add(T, n, 8.2), d, -2.4);
  const p2 = add(add(T, n, -8.2), d, -2.4);
  const c = add(T, d, 5.2);
  const dd = `M${f(p1[0])} ${f(p1[1])} Q${f(c[0])} ${f(c[1])} ${f(p2[0])} ${f(p2[1])}`;
  s += `<path d="${dd}" fill="none" stroke="${OL}" stroke-width="${3.4 + OW * 2}" stroke-linecap="round"/>`;
  s += `<path d="${dd}" fill="none" stroke="${METAL[1]}" stroke-width="3.4" stroke-linecap="round"/>`;
  const q1 = add(add(T, n, 6), d, -0.8);
  const q2 = add(add(T, n, -6), d, -0.8);
  const c2 = add(T, d, 4.2);
  s += `<path d="M${f(q1[0])} ${f(q1[1])} Q${f(c2[0] + n[0] * 0)} ${f(c2[1])} ${f(q2[0])} ${f(q2[1])}" fill="none" stroke="${METAL[0]}" stroke-width="1.5" stroke-linecap="round"/>`;
  s += shine(...add(T, d, 3.8), 1.6, 0.8, ang + 90, 0.9);
  return s;
}
function sword(G, ang) {
  const d = dirv(ang);
  const n = [-d[1], d[0]];
  const b1 = add(add(G, d, 3), n, 1.9);
  const b2 = add(add(G, d, 3), n, -1.9);
  const m1 = add(add(G, d, 13), n, 2.1);
  const m2 = add(add(G, d, 13), n, -2.1);
  const tip = add(G, d, 21);
  const pt = (p) => `${f(p[0])} ${f(p[1])}`;
  let s = limb([add(G, d, -4), add(G, d, 3)], 2.8, LEATH[0]);
  s += `<circle cx="${f(add(G, d, -4.6)[0])}" cy="${f(add(G, d, -4.6)[1])}" r="2" fill="${GOLD}" ${S_()}/>`;
  s += cel(PA(`M${pt(b1)} L${pt(m1)} L${pt(tip)} L${pt(m2)} L${pt(b2)}Z`), METAL[0], METAL[1], -0.5, -0.5);
  s += `<path d="M${pt(add(add(G, d, 5), n, 0.6))} L${pt(add(add(G, d, 17), n, 0.5))}" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".9"/>`;
  s += limb([add(add(G, d, 3.2), n, 4.4), add(add(G, d, 3.2), n, -4.4)], 2.4, GOLD);
  return s;
}
function shield(x, y, r, T, face = true) {
  if (!face) {
    return (
      cel(C(x, y, r), WOOD[0], WOOD[1], -2, -2) +
      `<path d="M${f(x - r)} ${f(y)} H${f(x + r)} M${f(x)} ${f(y - r)} V${f(y + r)}" stroke="${OL}" stroke-width="1.1" opacity=".55"/>` +
      cel(C(x, y, 2.4), LEATH[0], LEATH[1], -0.6, -0.6)
    );
  }
  let s = cel(C(x, y, r), T.m, T.d, -2.4, -2.6);
  s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r - 2.1)}" fill="none" stroke="${CREAM[0]}" stroke-width="1.5"/>`;
  s += cel(C(x, y, r * 0.3), METAL[0], METAL[1], -0.6, -0.7);
  s += shine(x - r * 0.52, y - r * 0.5, 2.2, 1.0, -45, 0.85);
  return s;
}
function bowSvg(Gp, phi, pull, arrow, T, flight = 0, c = 5.2, half = 13.5) {
  const u = [Math.sin(rad(phi)), -Math.cos(rad(phi))];
  const n = [Math.cos(rad(phi)), Math.sin(rad(phi))];
  const T1 = add(add(Gp, u, half), n, -c);
  const T2 = add(add(Gp, u, -half), n, -c);
  const ctl = add(Gp, n, c);
  const mid = add(Gp, n, -c);
  const N = add(mid, n, -pull);
  const pt = (p) => `${f(p[0])} ${f(p[1])}`;
  const wood = `M${pt(T1)} Q${pt(ctl)} ${pt(T2)}`;
  let s = `<path d="${wood}" fill="none" stroke="${OL}" stroke-width="${3.4 + OW * 2}" stroke-linecap="round"/>`;
  s += `<path d="${wood}" fill="none" stroke="${WOOD[0]}" stroke-width="3.4" stroke-linecap="round"/>`;
  s += `<path d="${wood}" fill="none" stroke="${WOOD[1]}" stroke-width="1.2" stroke-linecap="round" transform="translate(${f(n[0] * 0.9)} ${f(n[1] * 0.9)})" opacity=".7"/>`;
  s += `<path d="M${pt(T1)} L${pt(N)} L${pt(T2)}" fill="none" stroke="${OL}" stroke-width="1.1"/>`;
  return { svg: s, N, n };
}
function arrowSvg(N, n, len, T) {
  const tail = N;
  const tip = add(N, n, len);
  const nn = [-n[1], n[0]];
  const pt = (p) => `${f(p[0])} ${f(p[1])}`;
  let s = `<path d="M${pt(tail)} L${pt(tip)}" stroke="${OL}" stroke-width="3.4" stroke-linecap="round"/>`;
  s += `<path d="M${pt(tail)} L${pt(tip)}" stroke="#f1dca6" stroke-width="1.5" stroke-linecap="round"/>`;
  const h1 = add(add(tip, n, 3.2), nn, 0);
  s += `<path d="M${pt(add(tip, n, 4.2))} L${pt(add(add(tip, n, -2), nn, 2.4))} L${pt(add(add(tip, n, -2), nn, -2.4))}Z" fill="${METAL[0]}" ${S_(1.3)}/>`;
  const fl = (k) =>
    `<path d="M${pt(add(tail, n, 0.5))} L${pt(add(add(tail, n, 4.5), nn, k * 2.6))} L${pt(add(add(tail, n, 6.5), nn, k * 2.6))} L${pt(add(tail, n, 3.2))}Z" fill="${T.m}" stroke="${OL}" stroke-width="1"/>`;
  s += fl(1) + fl(-1);
  void h1;
  return s;
}

// ---------------------------------------------------------------- heads
function head(dir, hx, hy, kind, T, flap = 0) {
  let s = '';
  const eyeY = hy + 1.2;
  if (dir === 'east') {
    s += cel(C(hx + 6.9, hy + 1.6, 1.7), SK[0], SK[1], -0.5, -0.5); // nose
    if (kind === 'hood') {
      const tp = `M${f(hx - 5)} ${f(hy - 5)} Q${f(hx - 11)} ${f(hy - 9 + flap)} ${f(hx - 16)} ${f(hy - 5 + flap * 1.3)} Q${f(hx - 11)} ${f(hy - 3)} ${f(hx - 5)} ${f(hy + 1)}Z`;
      s += cel(PA(tp), T.m, T.d, 0, -1.6);
      s += cel(C(hx - 1, hy - 0.4, 8.5), T.m, T.d, -2.4, -2.4);
      s += cel(E(hx + 2.6, hy + 1.2, 5.4, 5.5), SK[0], SK[1], -1, -1);
      s += dot(hx + 4.6, hy + 0.7);
      return s;
    }
    s += cel(C(hx, hy, 7.3), SK[0], SK[1], -1.6, -1.8);
    if (kind === 'scarf') {
      const id = 'k' + uid++;
      const poly = `M${hx - 14} ${hy - 14} L${hx + 5.6} ${hy - 14} L${hx + 5.3} ${hy - 3.4} L${hx + 1} ${hy - 1.2} L${hx - 3} ${hy + 2.6} L${hx - 5.5} ${hy + 7.6} L${hx - 14} ${hy + 7.6}Z`;
      s += `<clipPath id="${id}"><path d="${poly}"/></clipPath>`;
      s += `<g clip-path="url(#${id})">${cel(C(hx - 0.7, hy - 0.6, 8.2), CREAM[0], CREAM[1], -2.2, -2.4)}`;
      s += `<path d="M${hx + 5} ${hy - 6.4} Q${hx - 2} ${hy - 6} ${hx - 9} ${hy - 0.5}" fill="none" stroke="${T.m}" stroke-width="2.6"/></g>`;
      s += `<path d="M${hx + 5.3} ${hy - 3.4} L${hx + 1} ${hy - 1.2} L${hx - 3} ${hy + 2.6} L${hx - 5.5} ${hy + 7.6}" fill="none" ${S_()}/>`;
      s += cel(E(hx - 9, hy + 3.6, 4.2, 2.4, 28 + flap * 3), CREAM[0], CREAM[1], -0.6, -0.8);
      s += cel(E(hx - 9.4, hy + 7.4, 3.6, 2.1, 62 + flap * 3), T.m, T.d, -0.6, -0.8);
    } else if (kind === 'cap') {
      s += cel(E(hx - 3.6, hy + 1.3, 1.7, 2.1), SK[0], SK[1], -0.3, -0.3);
      const id = 'k' + uid++;
      s += `<clipPath id="${id}"><rect x="${hx - 12}" y="${hy - 14}" width="24" height="${12.2}"/></clipPath>`;
      s += `<g clip-path="url(#${id})">${cel(C(hx, hy, 8), METAL[0], METAL[1], -2.6, -2.6)}</g>`;
      s += `<path d="M${hx - 7.7} ${hy - 1.8} H${hx + 7.8}" ${S_()}/>`;
      s += cel(R(hx - 7.9, hy - 3.8, 15.9, 2.6, 1), '#f3cd55', '#c18f26', 0, -0.8);
      s += cel(R(hx + 3.3, hy - 1.4, 2.4, 5.6, 1), METAL[0], METAL[1], -0.5, 0);
      s += cel(PA(`M${hx} ${hy - 8} Q${hx - 5} ${hy - 16} ${hx - 11 + flap} ${hy - 10 + flap} Q${hx - 5} ${hy - 10.5} ${hx + 1} ${hy - 7}Z`), T.m, T.d, 0, -1);
      s += cel(C(hx, hy - 8.4, 1.9), '#f3cd55', '#c18f26', -0.4, -0.4);
      s += shine(hx - 2.8, hy - 5.2, 2.6, 1.1, -30);
    }
    s += dot(hx + 3.9, eyeY - 0.8);
    return s;
  }
  if (dir === 'south') {
    if (kind === 'hood') {
      s += cel(PA(`M${hx - 5.4} ${hy - 6} Q${hx - 4} ${hy - 13} ${hx + 5} ${hy - 15.5 + flap} Q${hx + 3.4} ${hy - 9.5} ${hx + 6} ${hy - 5.6}Z`), T.m, T.d, -1, -1);
      s += cel(C(hx, hy - 0.2, 8.6), T.m, T.d, -2.4, -2.6);
      s += cel(E(hx, hy + 1.6, 5.5, 5.8), SK[0], SK[1], -1, -1.2);
    } else if (kind === 'scarf') {
      s += cel(E(hx + 7.4, hy + 7, 2.2, 3.8, -20 + flap * 2), T.m, T.d, -0.6, -0.8);
      s += cel(C(hx, hy - 0.4, 8.3), CREAM[0], CREAM[1], -2.4, -2.6);
      s += `<path d="M${hx - 7.2} ${hy - 3} Q${hx} ${hy - 7.8} ${hx + 7.2} ${hy - 3}" fill="none" stroke="${T.m}" stroke-width="2.6"/>`;
      s += cel(E(hx, hy + 1.9, 5.4, 5.6), SK[0], SK[1], -1, -1.2);
    } else {
      s += cel(C(hx, hy, 7.3), SK[0], SK[1], -1.6, -1.8);
      const id = 'k' + uid++;
      s += `<clipPath id="${id}"><rect x="${hx - 12}" y="${hy - 14}" width="24" height="12.2"/></clipPath>`;
      s += `<g clip-path="url(#${id})">${cel(C(hx, hy, 8), METAL[0], METAL[1], -2.6, -2.6)}</g>`;
      s += `<path d="M${hx - 7.7} ${hy - 1.8} H${hx + 7.8}" ${S_()}/>`;
      s += cel(R(hx - 7.9, hy - 3.8, 15.8, 2.6, 1), '#f3cd55', '#c18f26', 0, -0.8);
      s += cel(R(hx - 1.2, hy - 1.4, 2.4, 6, 1), METAL[0], METAL[1], -0.5, 0);
      s += cel(PA(`M${hx - 1} ${hy - 8} Q${hx - 6} ${hy - 16} ${hx - 11 + flap} ${hy - 10 + flap} Q${hx - 5} ${hy - 10.5} ${hx + 1} ${hy - 7}Z`), T.m, T.d, 0, -1);
      s += cel(C(hx, hy - 8.4, 1.9), '#f3cd55', '#c18f26', -0.4, -0.4);
      s += shine(hx - 3.2, hy - 5.4, 2.6, 1.1, -30);
      s += dot(hx - 3.6, hy + 1.5) + dot(hx + 3.6, hy + 1.5);
      return s;
    }
    s += dot(hx - 2.7, eyeY + 0.4) + dot(hx + 2.7, eyeY + 0.4);
    return s;
  }
  // north (back of head)
  if (kind === 'cap') {
    s += cel(E(hx, hy + 6, 4.2, 2.8), SK[0], SK[1], -0.5, -0.5);
    s += cel(C(hx, hy - 0.4, 8), METAL[0], METAL[1], -2.6, -2.8);
    s += cel(R(hx - 8, hy + 1.6, 16, 2.6, 1), '#f3cd55', '#c18f26', 0, -0.8);
    s += cel(PA(`M${hx - 1} ${hy - 8} Q${hx - 6} ${hy - 16} ${hx - 11 + flap} ${hy - 10 + flap} Q${hx - 5} ${hy - 10.5} ${hx + 1} ${hy - 7}Z`), T.m, T.d, 0, -1);
    s += cel(C(hx, hy - 8.4, 1.9), '#f3cd55', '#c18f26', -0.4, -0.4);
    s += shine(hx - 3.2, hy - 4.6, 2.6, 1.1, -30);
    return s;
  }
  s += cel(E(hx, hy + 6.4, 3.6, 2.2), SK[0], SK[1], -0.5, -0.5);
  if (kind === 'hood') {
    s += cel(PA(`M${hx - 5.4} ${hy - 6} Q${hx - 4} ${hy - 13} ${hx + 5} ${hy - 15.5 + flap} Q${hx + 3.4} ${hy - 9.5} ${hx + 6} ${hy - 5.6}Z`), T.m, T.d, -1, -1);
    s += cel(C(hx, hy - 0.2, 8.6), T.m, T.d, -2.4, -2.6);
    s += `<path d="M${hx} ${hy - 7} V${hy + 7}" stroke="${T.d}" stroke-width="1"/>`;
  } else {
    s += cel(E(hx - 1.5, hy + 8.4, 2, 3.4, 12 + flap * 2), CREAM[0], CREAM[1], -0.6, -0.8);
    s += cel(E(hx + 2.4, hy + 8, 2, 3.2, -12 + flap * 2), T.m, T.d, -0.6, -0.8);
    s += cel(C(hx, hy - 0.4, 8.3), CREAM[0], CREAM[1], -2.4, -2.6);
    s += `<path d="M${hx - 7.8} ${hy + 0.6} Q${hx} ${hy + 4.4} ${hx + 7.8} ${hy + 0.6}" fill="none" stroke="${T.m}" stroke-width="2.6"/>`;
  }
  return s;
}

// ---------------------------------------------------------------- humanoid shell
const CX = 32;
const GR = 58;
const LEGL = 7.8;
function legs(dir, P, pants) {
  const hipY = 44 - P.bob;
  const mk = (hip, foot, sign, boot, shade) => {
    const l = limb2(hip, foot, LEGL, LEGL, sign, 5.4, shade ? '#5d4229' : pants);
    const e = l.end;
    const bx = dir === 'east' ? e[0] + 1.8 : e[0];
    const by = e[1] + 0.3;
    const rx = dir === 'east' ? 4.8 : 3.9;
    return l.svg + cel(E(bx, by, rx, 3, 0), shade ? '#6b4528' : '#6a4125', BOOT, -0.4, -0.9);
  };
  let s = '';
  if (dir === 'east') {
    const hip = [CX - 0.5, hipY];
    s += mk(hip, [CX + P.fb[0], P.fb[1]], -1, true, true);
    s += mk(hip, [CX + P.fa[0], P.fa[1]], -1, true, false);
  } else {
    const feet = [
      { hip: [CX - 3.6, hipY], foot: [CX + P.fa[0], P.fa[1]], sign: 1 },
      { hip: [CX + 3.6, hipY], foot: [CX + P.fb[0], P.fb[1]], sign: -1 },
    ].sort((a, b) => a.foot[1] - b.foot[1]);
    for (const q of feet) s += mk(q.hip, q.foot, q.sign, true, false);
  }
  return s;
}
function torso(dir, x, col, belt, hem) {
  const w = dir === 'east' ? 12.8 : 15;
  let s = cel(R(x - w / 2, 33, w, 13.6, 5), col[0], col[1], -3, -0.5);
  if (hem) s += `<path d="M${x - w / 2 + 1.2} 44.4 H${x + w / 2 - 1.2}" stroke="${hem}" stroke-width="1.4" opacity=".8"/>`;
  s += cel(R(x - w / 2 - 0.2, 41.6, w + 0.4, 3.4, 1.3), belt[0], belt[1], 0, -0.8);
  if (dir !== 'north') s += cel(R(dir === 'east' ? x + w / 2 - 4 : x - 1.6, 41.5, 3.2, 3.6, 0.8), '#f3cd55', '#c18f26', -0.4, -0.4);
  return s;
}
function wrapFigure(P, legsSvg, upperSvg, shadowX = CX) {
  return (
    `<ellipse cx="${shadowX}" cy="${GR + 0.8}" rx="${f(13.5 * (P.sx || 1))}" ry="3.6" fill="#1b2a10" opacity=".3"/>` +
    `<g transform="translate(${CX} ${GR}) scale(${f(P.sx)} ${f(P.sy)}) translate(${-CX} ${-GR})">${legsSvg}<g transform="translate(${f(P.lean)} ${f(-P.bob)})">${upperSvg}</g></g>`
  );
}

// ---------------------------------------------------------------- locomotion
function loco(dir, anim, i, n) {
  const P = { bob: 0, sx: 1, sy: 1, lean: 0, flap: 0, th: 0 };
  const east = dir === 'east';
  if (anim === 'idle') {
    P.sy = 1 + 0.05 * i;
    P.sx = 1 - 0.03 * i;
    P.bob = 0;
    P.th = i;
    P.flap = i ? 1.5 : -1;
    P.fa = east ? [3.4, GR] : [-3.8, GR];
    P.fb = east ? [-3.4, GR] : [3.8, GR];
  } else if (anim === 'walk') {
    const t = (2 * Math.PI * i) / n;
    P.th = t;
    const k = dir === 'south' ? 2.6 : -2.6;
    const lift = (v) => 4.2 * Math.max(0, v);
    if (east) {
      P.fa = [7.4 * Math.sin(t), GR - lift(Math.cos(t))];
      P.fb = [-7.4 * Math.sin(t), GR - lift(-Math.cos(t))];
      P.lean = 1;
    } else {
      P.fa = [-3.8, GR + k * Math.sin(t) - lift(Math.cos(t)) * 0.85];
      P.fb = [3.8, GR - k * Math.sin(t) - lift(-Math.cos(t)) * 0.85];
    }
    P.bob = 1.6 * Math.abs(Math.cos(t));
    P.sy = 1 - 0.055 * Math.sin(t) ** 2;
    P.sx = 1 + 0.04 * Math.sin(t) ** 2;
    P.flap = Math.sin(t * 2) * 2.4;
  } else {
    P.th = i;
    P.fa = east ? [5.5, GR] : [-5, GR];
    P.fb = east ? [-5.5, GR] : [5, GR];
  }
  return P;
}
const gm = (dir, gx, gy) => (dir === 'east' ? [gx, gy] : [2 + gx * 0.4, gy]);

// ---------------------------------------------------------------- SETTLER
const SETTLER_ATK = [
  { ang: -112, g: [1, -2], sy: 0.92, sx: 1.05, lean: -1.5 },
  { ang: -138, g: [0, -9], sy: 1.08, sx: 0.96, lean: -2.2 },
  { ang: -70, g: [5, -6], sy: 1.05, sx: 0.98, lean: 0.5, sw: [-120, -40] },
  { ang: 45, g: [7.5, 8], sy: 0.9, sx: 1.07, lean: 3.2, sw: [-60, 40] },
  { ang: 48, g: [8, 9], sy: 0.93, sx: 1.05, lean: 3.6 },
  { ang: -20, g: [6, 2], sy: 1.02, sx: 0.99, lean: 1 },
];
function settlerPose(dir, anim, i, n) {
  const P = loco(dir, anim, i, n);
  if (anim === 'idle') P.w = { ang: -82 + (i ? 3 : 0), g: gm(dir, 7, 5 - i * 0.6) };
  else if (anim === 'walk') P.w = { ang: -58 + 5 * Math.sin(P.th * 2), g: gm(dir, 5, -1 + Math.sin(P.th * 2)) };
  else {
    const a = SETTLER_ATK[i];
    P.w = { ang: a.ang, g: gm(dir, a.g[0], a.g[1]), sw: a.sw };
    P.sy = a.sy;
    P.sx = a.sx;
    P.lean = dir === 'east' ? a.lean : 0;
    P.bob = 0;
    P.flap = i * 1.4 - 2;
    if (i >= 3 && dir === 'east') {
      P.fa = [8, GR];
      P.fb = [-5, GR];
    }
  }
  return P;
}
function sackSvg(x, y, r, tie) {
  let s = cel(C(x, y, r), SACK[0], SACK[1], -2.2, -2.4);
  s += cel(PA(`M${x - 2.6} ${y - r + 1} L${x - 4.6} ${y - r - 3.6} Q${x} ${y - r - 1.6} ${x + 4.6} ${y - r - 3.6} L${x + 2.6} ${y - r + 1}Z`), SACK[0], SACK[1], -1, -1);
  s += `<path d="M${x - 3} ${y - r + 0.6} Q${x} ${y - r + 2.4} ${x + 3} ${y - r + 0.6}" stroke="${tie}" stroke-width="1.8" fill="none"/>`;
  return s;
}
function drawSettler(dir, P, T) {
  const w = P.w;
  const tun = OCHRE;
  const belt = [T.m, T.d];
  let s = '';
  const hy = 26;
  if (dir === 'east') {
    const S1 = [CX + 2, 36];
    const S2 = [CX - 1, 36];
    const G = add(S1, w.g);
    const d = dirv(w.ang);
    const hb = add(G, d, -6.5);
    s += sackSvg(CX - 9.5, 38.8 + P.th * 0, 6.4, T.m);
    s += torso('east', CX, tun, belt);
    s += head('east', CX + 1.6, hy, 'scarf', T, P.flap);
    const ab = limb2(S2, hb, 6, 6, 1, 4.8, tun[1]);
    const af = limb2(S1, G, 6, 6, 1, 4.8, tun[0]);
    s += ab.svg + af.svg;
    if (w.sw) s += swoosh(S1, 21, w.sw[0], w.sw[1]);
    s += pickaxe(G, w.ang);
    s += hand(ab.end) + hand(af.end);
    return s;
  }
  const Sl = [CX - 7, 36];
  const Sr = [CX + 7, 36];
  const G = add(Sr, w.g);
  const hl = [CX - 8 - Math.sin(P.th) * (dir === 'north' ? -0.5 : 0.5), 45 - P.bob * 0.3];
  if (dir === 'south') {
    s += sackSvg(CX - 8.5, 31, 5.6, T.m);
    s += torso('south', CX, tun, belt);
    s += `<path d="M${CX + 6} 34 L${CX - 6} 44" stroke="${LEATH[1]}" stroke-width="2.2"/>`;
    s += head('south', CX, hy, 'scarf', T, P.flap);
  } else {
    s += torso('north', CX, tun, belt);
    s += sackSvg(CX, 40.4, 8.2, T.m);
    s += head('north', CX, hy, 'scarf', T, P.flap);
  }
  const al = limb2(Sl, hl, 6, 6, 1, 4.8, tun[1]);
  const ar = limb2(Sr, G, 6, 6, -1, 4.8, tun[0]);
  s += al.svg + ar.svg;
  if (w.sw) s += swoosh(Sr, 22, w.sw[0] - 20, w.sw[1] + 20);
  s += pickaxe(G, w.ang);
  s += hand(al.end) + hand(ar.end);
  return s;
}

// ---------------------------------------------------------------- INFANTRY
const INF_ATK = [
  { ang: -128, g: [0, -7], sh: [5, 4], sy: 0.93, sx: 1.04, lean: -1.5 },
  { ang: -142, g: [-1, -10], sh: [4, 3], sy: 1.07, sx: 0.97, lean: -2.2 },
  { ang: -42, g: [7, -3], sh: [7, 3], sy: 1.03, sx: 0.99, lean: 1, sw: [-130, -40] },
  { ang: 28, g: [11, 3], sh: [12, 2], sy: 0.92, sx: 1.06, lean: 3, sw: [-60, 28] },
  { ang: 46, g: [11, 5], sh: [11, 3], sy: 0.95, sx: 1.04, lean: 3.4 },
  { ang: -52, g: [8, -1], sh: [8, 4], sy: 1.02, sx: 0.99, lean: 1 },
];
function infantryPose(dir, anim, i, n) {
  const P = loco(dir, anim, i, n);
  if (anim === 'idle') {
    P.sw = { ang: -62 + i * 3, g: gm(dir, 7, -2 - i * 0.5) };
    P.sh = [8, 4 + i * 0.5];
  } else if (anim === 'walk') {
    P.sw = { ang: -56 + 4 * Math.sin(P.th * 2), g: gm(dir, 7, -2 + Math.sin(P.th * 2)) };
    P.sh = [8, 4 + Math.sin(P.th * 2) * 0.8];
  } else {
    const a = INF_ATK[i];
    P.sw = { ang: a.ang, g: gm(dir, a.g[0], a.g[1]), sws: a.sw };
    P.sh = a.sh;
    P.sy = a.sy;
    P.sx = a.sx;
    P.lean = dir === 'east' ? a.lean : 0;
    P.flap = i * 1.2 - 2;
    if (i >= 3 && dir === 'east') {
      P.fa = [8, GR];
      P.fb = [-5, GR];
    }
  }
  return P;
}
function drawInfantry(dir, P, T) {
  const tun = [T.m, T.d];
  const belt = LEATH;
  let s = '';
  const hy = 26;
  const w = P.sw;
  if (dir === 'east') {
    const S1 = [CX + 2, 36];
    const S2 = [CX - 1, 36];
    const G = add(S2, w.g);
    const ab = limb2(S2, G, 6, 6, 1, 4.8, tun[1]);
    s += ab.svg;
    if (w.sws) s += swoosh(S2, 22, w.sws[0], w.sws[1]);
    s += sword(G, w.ang);
    s += hand(ab.end);
    s += torso('east', CX, tun, belt, T.d);
    s += head('east', CX + 1.6, hy, 'cap', T, P.flap);
    const sc = add(S1, P.sh);
    const af = limb2(S1, add(sc, [-2, 0]), 6, 6, 1, 4.8, tun[0]);
    s += af.svg;
    s += shield(sc[0], sc[1], 9, T);
    s += hand(add(sc, [-4.5, 1.2]), 2.8);
    return s;
  }
  const Sl = [CX - 7.5, 36];
  const Sr = [CX + 7.5, 36];
  const G = add(Sr, w.g);
  const scx = CX - 10.5 + (P.sh[0] - 8) * 0.4;
  const scy = 41 + (P.sh[1] - 4) * 0.7;
  if (dir === 'south') {
    s += torso('south', CX, tun, belt, T.d);
    s += head('south', CX, hy, 'cap', T, P.flap);
    const ar = limb2(Sr, G, 6, 6, -1, 4.8, tun[0]);
    s += ar.svg;
    if (w.sws) s += swoosh(Sr, 22, w.sws[0] - 25, w.sws[1] + 25);
    s += sword(G, w.ang);
    s += hand(ar.end);
    s += limb([Sl, [scx + 2, scy - 3]], 4.8, tun[1]);
    s += shield(scx, scy, 9.2, T);
    s += hand([scx + 4, scy], 2.8);
  } else {
    s += torso('north', CX, tun, belt, T.d);
    s += shield(CX, 40, 8, T, false);
    s += head('north', CX, hy, 'cap', T, P.flap);
    const ar = limb2(Sr, G, 6, 6, -1, 4.8, tun[0]);
    s += ar.svg;
    if (w.sws) s += swoosh(Sr, 22, w.sws[0] - 25, w.sws[1] + 25);
    s += sword(G, w.ang);
    s += hand(ar.end);
    s += limb([Sl, [CX - 8, 44]], 4.8, tun[1]);
    s += hand([CX - 8.4, 45], 2.8);
  }
  return s;
}

// ---------------------------------------------------------------- ARCHER
const ARC_ATK = [
  { g: [10, -1], phi: 4, pull: 0, arrow: true, sy: 0.97, lean: -0.5 },
  { g: [11, -1.5], phi: 0, pull: 3.5, arrow: true, sy: 0.98, lean: -1 },
  { g: [11, -1.5], phi: -1, pull: 8, arrow: true, sy: 0.96, sx: 1.03, lean: -1.8 },
  { g: [11.5, -1.5], phi: -3, pull: 0, arrow: false, flight: 1, sy: 1.04, sx: 0.97, lean: 0.8 },
  { g: [11, -1], phi: -6, pull: 0, arrow: false, sy: 1.0, lean: 1.2 },
  { g: [9, 2], phi: 6, pull: 0, arrow: false, sy: 1.0, lean: 0 },
];
function archerPose(dir, anim, i, n) {
  const P = loco(dir, anim, i, n);
  if (anim === 'idle') P.b = { g: [11, 6 - i * 0.4], phi: 8, pull: 0, arrow: false };
  else if (anim === 'walk') P.b = { g: [11, 5 + Math.sin(P.th * 2) * 0.8], phi: 8 + Math.sin(P.th) * 4, pull: 0, arrow: false };
  else {
    const a = ARC_ATK[i];
    P.b = { g: a.g, phi: a.phi, pull: a.pull, arrow: a.arrow, flight: a.flight };
    P.sy = a.sy;
    P.sx = a.sx ?? 1;
    P.lean = dir === 'east' ? a.lean : 0;
    P.bob = 0;
    if (dir === 'east') {
      P.fa = [5.5, GR];
      P.fb = [-5, GR];
    }
  }
  return P;
}
function quiver(x, y, rot, T) {
  let s = '';
  for (const [dx, dy, r] of [[-2, -9, -14], [0.4, -9.8, 4], [2.6, -8.8, 18]]) {
    const sx = x + dx;
    const sy = y + dy;
    s += `<path d="M${f(sx)} ${f(sy + 4)} L${f(sx + Math.sin(rad(r)) * -4)} ${f(sy - 3)}" stroke="${OL}" stroke-width="3.2" stroke-linecap="round" transform="rotate(${rot} ${x} ${y})"/>`;
    s += `<path d="M${f(sx)} ${f(sy + 4)} L${f(sx + Math.sin(rad(r)) * -4)} ${f(sy - 3)}" stroke="${T.m}" stroke-width="1.6" stroke-linecap="round" transform="rotate(${rot} ${x} ${y})"/>`;
  }
  s += `<g transform="rotate(${rot} ${x} ${y})">${cel(R(x - 3.4, y - 7.5, 6.8, 15, 2.4), LEATH[0], LEATH[1], -1.6, 0)}${cel(R(x - 3.4, y - 7.5, 6.8, 3, 1), T.m, T.d, -1.6, -0.6)}</g>`;
  return s;
}
function drawArcher(dir, P, T) {
  const tun = OLIVE;
  const belt = [T.m, T.d];
  const b = P.b;
  let s = '';
  const hy = 26;
  if (dir === 'east') {
    const S1 = [CX + 2, 36];
    const S2 = [CX - 1, 36];
    const Gp = add(S1, b.g);
    const bow = bowSvg(Gp, b.phi, b.pull, b.arrow, T, 0, 4.4, 11.5);
    s += quiver(CX - 6.5, 36, -22, T);
    s += torso('east', CX, tun, belt);
    s += `<path d="M${CX + 4} 34 L${CX - 5} 44" stroke="${T.d}" stroke-width="2.2"/>`;
    s += head('east', CX + 1.6, hy, 'hood', T, P.flap);
    const hb = b.arrow || b.pull > 0 ? bow.N : add(Gp, bow.n, -5.2 - 2);
    const handB = b.arrow || b.pull > 0 ? bow.N : [CX - 2 + Math.sin(P.th) * 1.5, 45];
    void hb;
    const ab = limb2(S2, handB, 6, 6, 1, 4.8, tun[1]);
    s += ab.svg;
    const af = limb2(S1, [Gp[0] - 1.6, Gp[1]], 6, 6, 1, 4.8, tun[0]);
    s += af.svg;
    s += bow.svg;
    if (b.arrow) s += arrowSvg(bow.N, bow.n, 24, T);
    if (b.flight) {
      s += arrowSvg(add(bow.N, bow.n, 12), bow.n, 24, T);
      for (const dy of [-5, 5]) s += `<path d="M${f(bow.N[0] + 8)} ${f(bow.N[1] + dy)} h-6" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>`;
    }
    s += hand(af.end) + hand(ab.end);
    return s;
  }
  const Sl = [CX - 7.5, 36];
  const Sr = [CX + 7.5, 36];
  const Gp = add(Sl, [-2 + (b.g[0] - 8) * 0.2, b.g[1] - 2 + 0]);
  const bowPull = b.pull * 0.8;
  const bow = bowSvg(Gp, b.phi * 0.3, bowPull, b.arrow, T, 0, 4);
  const flipN = [-bow.n[0], bow.n[1]]; // bulge outward (left), string on the inner side
  void flipN;
  const aimY = dir === 'south' ? 1 : -1;
  if (dir === 'south') {
    s += quiver(CX + 8.5, 31, 22, T);
    s += torso('south', CX, tun, belt);
    s += `<path d="M${CX - 5} 34 L${CX + 6} 44" stroke="${T.d}" stroke-width="2.2"/>`;
    s += head('south', CX, hy, 'hood', T, P.flap);
  } else {
    s += torso('north', CX, tun, belt);
    s += quiver(CX + 1.5, 37, 28, T);
    s += head('north', CX, hy, 'hood', T, P.flap);
  }
  // bow on the viewer-left side, bulging outwards; draw hand pulls toward the face
  const bx = Gp[0] - 1;
  const by = Gp[1] - 2;
  const nockX = bx + 5.2 + b.pull * 0.55;
  const nockY = b.pull > 0 ? by - b.pull * 0.4 : by;
  const wood = `M${f(bx + 2)} ${f(by - 13.5)} Q${f(bx - 7)} ${f(by)} ${f(bx + 2)} ${f(by + 13.5)}`;
  const ar = limb2(Sr, b.arrow || b.pull > 0 ? [nockX, nockY] : [CX + 9, 45 - P.bob * 0.3], [0, 0], 0, 0, 0, 0, '') ;
  void ar;
  const handR = b.arrow || b.pull > 0 ? [nockX, nockY] : [CX + 9, 45 - P.bob * 0.3];
  const arR = limb2(Sr, handR, 6, 6, -1, 4.8, tun[0]);
  const alL = limb2(Sl, [bx - 0.5, by], 6, 6, 1, 4.8, tun[1]);
  s += alL.svg;
  s += `<path d="${wood}" fill="none" stroke="${OL}" stroke-width="${3.4 + OW * 2}" stroke-linecap="round"/><path d="${wood}" fill="none" stroke="${WOOD[0]}" stroke-width="3.4" stroke-linecap="round"/>`;
  s += `<path d="M${f(bx + 2)} ${f(by - 13.5)} L${f(nockX)} ${f(nockY)} L${f(bx + 2)} ${f(by + 13.5)}" fill="none" stroke="${OL}" stroke-width="1.1"/>`;
  s += arR.svg;
  if (b.arrow) {
    const tipY = nockY + aimY * 9;
    s += `<path d="M${f(nockX)} ${f(nockY)} L${f(nockX - 3)} ${f(tipY)}" stroke="${OL}" stroke-width="3.4" stroke-linecap="round"/><path d="M${f(nockX)} ${f(nockY)} L${f(nockX - 3)} ${f(tipY)}" stroke="#f1dca6" stroke-width="1.5" stroke-linecap="round"/>`;
    s += `<circle cx="${f(nockX - 3)}" cy="${f(tipY)}" r="2.1" fill="${METAL[0]}" ${S_(1.3)}/>`;
  }
  if (b.flight) {
    for (const dx of [-5, 0, 5]) s += `<path d="M${f(nockX - 2 + dx)} ${f(nockY + aimY * 12)} v${aimY * 6}" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>`;
  }
  s += hand([bx - 0.5, by]) + hand(arR.end);
  return s;
}

// ---------------------------------------------------------------- CAVALRY
const CW = 112;
const CH = 80;
const CCX = 56;
const CG = 72;
const CAV_SCALE = 0.88;
const CAV_ATK = [
  { ang: -30, g: [8, 3], lunge: 0, tilt: -3, hx: 0 },
  { ang: -10, g: [8, 5], lunge: 0, tilt: -4, hx: 0 },
  { ang: -3, g: [13, 5], lunge: 3, tilt: 3, hx: 3 },
  { ang: -3, g: [15, 6], lunge: 4, tilt: 4, hx: 3 },
  { ang: -26, g: [9, 4], lunge: 1, tilt: 0, hx: 1 },
  { ang: -66, g: [8, 1], lunge: 0, tilt: 0, hx: 0 },
];
function cavPose(dir, anim, i, n) {
  const P = { th: 0, bob: 0, tilt: 0, lunge: 0, flap: 0, headBob: 0, legs: null, lance: { ang: -80, g: [8, 4] } };
  if (anim === 'idle') {
    P.bob = i * 0.9;
    P.headBob = i * 1.4;
    P.flap = i ? 2 : -1;
    P.th = i;
    P.legs = [0, 0, 0, 0];
  } else if (anim === 'walk') {
    const t = (2 * Math.PI * i) / n;
    P.th = t;
    P.bob = 1.7 * Math.abs(Math.sin(t * 2)) * 0.8 + 0.3;
    P.headBob = Math.sin(t * 2) * 1.2;
    P.flap = Math.sin(t * 2 - 1) * 3;
    P.tilt = Math.sin(t * 2) * 0.8;
    P.lance = { ang: -80 + Math.sin(t * 2) * 3, g: [8, 4 + Math.sin(t * 2) * 0.8] };
  } else {
    const a = CAV_ATK[i];
    P.lance = { ang: a.ang, g: a.g, sw: i === 2 };
    P.lunge = a.lunge;
    P.tilt = a.tilt;
    P.headBob = i === 2 ? 2 : 0;
    P.flap = i * 1.5 - 3;
    P.bob = i === 2 ? 1.5 : 0;
    P.th = i * 0.3;
    P.legs = i === 2 || i === 3 ? 'stretch' : [0, 0, 0, 0];
  }
  return P;
}
function lanceSvg(G, ang, T, flap = 0) {
  const d = dirv(ang);
  const n = [-d[1], d[0]];
  const butt = add(G, d, -13);
  const tipBase = add(G, d, 27);
  const tip = add(G, d, 34);
  const pt = (p) => `${f(p[0])} ${f(p[1])}`;
  let s = limb([butt, tipBase], 2.8, WOOD[0]);
  // pennant near the tip, trailing backward
  const a = add(G, d, 26);
  const b = add(G, d, 17);
  const fl = [add(add(b, d, -3), n, 5 + flap * 0.5)];
  s += cel(PA(`M${pt(a)} L${pt(add(add(a, d, -2), n, 6))} L${pt(add(add(a, d, -9), n, 6.5 + flap * 0.6))} L${pt(add(add(a, d, -13), n, 4 + flap * 0.4))} L${pt(add(add(a, d, -9), n, 1.5))} L${pt(b)}Z`), T.m, T.d, -0.6, -0.8);
  void fl;
  s += cel(PA(`M${pt(add(add(tipBase, d, -1), n, 2.4))} L${pt(tip)} L${pt(add(add(tipBase, d, -1), n, -2.4))}Z`), METAL[0], METAL[1], -0.4, -0.4);
  s += shine(...add(tipBase, d, 3), 1.8, 0.7, ang, 0.9);
  return s;
}
function riderBody(dir, x, seatY, P, T, kind) {
  // rider torso+head; dir east/south/north
  const tun = [T.m, T.d];
  let s = '';
  if (dir === 'east') {
    s += cel(R(x - 5.8, seatY - 14, 11.6, 14, 4.6), tun[0], tun[1], -3, -0.5);
    s += cel(R(x - 6, seatY - 5.4, 12, 3.2, 1.2), LEATH[0], LEATH[1], 0, -0.8);
  } else {
    s += cel(R(x - 7, seatY - 14, 14, 14, 4.8), tun[0], tun[1], -3, -0.5);
    s += cel(R(x - 7.2, seatY - 5.4, 14.4, 3.2, 1.2), LEATH[0], LEATH[1], 0, -0.8);
  }
  void kind;
  return s;
}
function horseLeg(hip, foot, signK, shade, w = 5.6) {
  const l = limb2(hip, foot, 8.4, 8.4, signK, w, shade ? '#7d4019' : HORSE[0]);
  const e = l.end;
  return l.svg + cel(E(e[0] + 0.4, e[1] + 0.6, 3.6, 2.8), '#4a2f1d', '#2a180d', -0.4, -0.8);
}
function drawCavalry(dir, P, T) {
  const cx = CCX;
  const th = P.th;
  const bob = P.bob;
  let body = '';
  const lg = P.legs;
  const stretch = lg === 'stretch';
  const phs = [0, 0.25, 0.5, 0.75];
  const leg = (k, hipx) => {
    let x;
    let lift;
    if (stretch) {
      x = k % 2 === 0 ? (hipx > cx ? 9 : -9) : hipx > cx ? 3 : -3; // forelegs reach, hind push
      lift = 0;
    } else if (Array.isArray(lg)) {
      x = k % 2 === 0 ? 2 : -2;
      lift = 0;
    } else {
      const a = th - phs[k] * 2 * Math.PI;
      x = 8.5 * Math.sin(a);
      lift = 6 * Math.max(0, Math.cos(a));
    }
    return [x, lift];
  };
  let s = '';
  const sh = `<ellipse cx="${cx}" cy="${CG + 0.8}" rx="28" ry="4.2" fill="#1b2a10" opacity=".3"/>`;
  if (dir === 'east') {
    const hipY = 56 - bob;
    const hind = [cx - 14, hipY];
    const fore = [cx + 13, hipY];
    const lf = [leg(0, hind[0]), leg(1, fore[0]), leg(2, hind[0]), leg(3, fore[0])]; // nearHind, nearFore, farHind, farFore
    const foot = (hip, l) => [hip[0] + l[0], CG - l[1]];
    // far legs
    s += horseLeg(hind, foot(hind, lf[2]), 1, true);
    s += horseLeg(fore, foot(fore, lf[3]), -1, true);
    // tail
    const tx = cx - 20;
    const ty = 44 - bob;
    s += `<path d="M${tx} ${ty} Q${tx - 12} ${ty - 1 + P.flap * 0.4} ${tx - 12 + P.flap} ${ty + 14}" fill="none" stroke="${OL}" stroke-width="${6.4 + OW * 2}" stroke-linecap="round"/>`;
    s += `<path d="M${tx} ${ty} Q${tx - 12} ${ty - 1 + P.flap * 0.4} ${tx - 12 + P.flap} ${ty + 14}" fill="none" stroke="${MANE[0]}" stroke-width="6.4" stroke-linecap="round"/>`;
    // mane + neck
    const nk = [cx + 10, 44 - bob];
    const hd = [cx + 29, 28 - bob + P.headBob * 0.6];
    s += limb([[cx + 17, 24 - bob + P.headBob * 0.4], [cx + 7, 40 - bob]], 5.6, MANE[0]);
    s += limb([nk, [cx + 21, 33 - bob + P.headBob * 0.3]], 12, HORSE[0]);
    s += cel(E(cx, 49 - bob, 21, 10.2), HORSE[0], HORSE[1], -2.4, -3.4);
    // head
    s += cel(E(hd[0], hd[1], 10, 5.6, 32), HORSE[0], HORSE[1], -1.4, -1.6);
    s += cel(E(hd[0] + 6.4, hd[1] + 3.6, 4.2, 3.4, 32), '#f1c9a0', '#cf9e74', -0.6, -0.8);
    s += dot(hd[0] + 9.2, hd[1] + 4.4, 0.8);
    s += cel(PA(`M${f(hd[0] - 5)} ${f(hd[1] - 3)} L${f(hd[0] - 6.6)} ${f(hd[1] - 9.6)} L${f(hd[0] - 1.4)} ${f(hd[1] - 5)}Z`), HORSE[0], HORSE[1], -0.5, -0.6);
    s += dot(hd[0] + 1.6, hd[1] - 1.4, 1.25);
    s += `<path d="M${f(hd[0] - 6)} ${f(hd[1] - 4)} Q${f(hd[0] - 9)} ${f(hd[1] - 2)} ${f(hd[0] - 8)} ${f(hd[1] + 3)}" stroke="${MANE[0]}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    // near legs
    s += horseLeg(hind, foot(hind, lf[0]), 1, false);
    s += horseLeg(fore, foot(fore, lf[1]), -1, false);
    // blanket
    s += cel(R(cx - 11, 41 - bob, 20, 14, 4), T.m, T.d, -2.6, -1);
    s += `<path d="M${cx - 10} ${52.6 - bob} H${cx + 8}" stroke="${CREAM[0]}" stroke-width="2"/>`;
    // rider
    const seat = 42 - bob;
    const rx = cx - 1 + P.lunge * 0.4;
    const rl = limb2([rx - 1, seat - 1], [rx + 4, seat + 12], 6.2, 6.2, -1, 4.8, PANTS);
    s += rl.svg + cel(E(rl.end[0] + 1.4, rl.end[1] + 0.2, 4, 2.6), '#6a4125', BOOT, -0.4, -0.8);
    s += riderBody('east', rx, seat + 1, P, T);
    s += head('east', rx + 1.8, seat - 18.5, 'cap', T, P.flap);
    const Sh = [rx + 1.5, seat - 11.5];
    const G = add(Sh, P.lance.g);
    const arm = limb2(Sh, G, 6, 6, 1, 4.8, T.d);
    s += arm.svg;
    if (P.lance.sw) s += swoosh(add(G, [0, 0]), 8, -70, 70, 2.4);
    s += lanceSvg(G, P.lance.ang, T, P.flap);
    s += hand(arm.end);
    return sh + `<g transform="translate(${cx} ${CG}) scale(${CAV_SCALE}) rotate(${f(P.tilt)}) translate(${-cx + P.lunge} ${-CG})">${s}</g>`;
  }
  if (dir === 'south') {
    const lift = (k) => {
      if (Array.isArray(lg) || stretch) return 0;
      const a = th - (k ? 0.5 : 0) * 2 * Math.PI;
      return 5 * Math.max(0, Math.cos(a));
    };
    const stepY = (k) => (Array.isArray(lg) || stretch ? 0 : 3 * Math.sin(th - (k ? 0.5 : 0) * 2 * Math.PI));
    // hind peeks
    s += horseLeg([cx - 8, 58 - bob], [cx - 9, CG - 2 - lift(1) * 0.6 - stepY(1) * 0.3], 1, true, 5.4);
    s += horseLeg([cx + 8, 58 - bob], [cx + 9, CG - 2 - lift(0) * 0.6 - stepY(0) * 0.3], -1, true, 5.4);
    // blanket sides
    s += cel(R(cx - 19, 44 - bob, 9, 15, 3), T.m, T.d, -2, -1) + cel(R(cx + 10, 44 - bob, 9, 15, 3), T.m, T.d, -2, -1);
    // rider (behind horse head)
    const seat = 40 - bob;
    s += riderBody('south', cx, seat, P, T);
    s += head('south', cx, seat - 19, 'cap', T, P.flap);
    s += cel(E(cx, 53 - bob, 14.5, 11.5), HORSE[0], HORSE[1], -3, -3.4);
    // rider legs
    for (const sx of [-1, 1]) {
      const rl = limb([[cx + sx * 6, seat - 1], [cx + sx * 15, 57 - bob]], 4.8, PANTS);
      s += rl + cel(E(cx + sx * 15.4, 58.4 - bob, 3.6, 2.8), '#6a4125', BOOT, -0.4, -0.8);
    }
    // forelegs
    s += horseLeg([cx - 6.5, 59 - bob], [cx - 7.5, CG + stepY(0) * 0.5 - lift(0)], 1, false, 6);
    s += horseLeg([cx + 6.5, 59 - bob], [cx + 7.5, CG + stepY(1) * 0.5 - lift(1)], -1, false, 6);
    // neck + head
    const hy = 36 - bob + P.headBob * 0.5;
    s += limb([[cx, 50 - bob], [cx, hy]], 12, HORSE[0]);
    s += cel(PA(`M${cx - 4.2} ${hy - 6} L${cx - 6} ${hy - 13} L${cx - 0.8} ${hy - 8}Z`), HORSE[0], HORSE[1], -0.4, -0.4);
    s += cel(PA(`M${cx + 4.2} ${hy - 6} L${cx + 6} ${hy - 13} L${cx + 0.8} ${hy - 8}Z`), HORSE[1], HORSE[1], 0, 0);
    s += cel(E(cx, hy + 1, 6.8, 9, 0), HORSE[0], HORSE[1], -1.4, -1.6);
    s += cel(PA(`M${cx - 4} ${hy - 6} Q${cx} ${hy - 12} ${cx + 4} ${hy - 6} Q${cx} ${hy - 3} ${cx - 4} ${hy - 6}Z`), MANE[0], MANE[1], 0, -0.6);
    s += cel(E(cx, hy + 7.6, 4.6, 3.4), '#f1c9a0', '#cf9e74', -0.6, -0.8);
    s += dot(cx - 1.6, hy + 7.6, 0.75) + dot(cx + 1.6, hy + 7.6, 0.75);
    s += dot(cx - 4, hy - 0.5, 1.2) + dot(cx + 4, hy - 0.5, 1.2);
    // arms + lance (right = viewer right)
    const Sr = [cx + 6.5, seat - 12];
    const G = add(Sr, [P.lance.g[0] * 0.35 + 3, P.lance.g[1] - 1]);
    const lanceAng = anglePhase(P.lance.ang, 'south');
    const ar = limb2(Sr, G, 6, 6, -1, 4.8, T.d);
    s += ar.svg + lanceSvg(G, lanceAng, T, P.flap) + hand(ar.end);
    const Sl = [cx - 6.5, seat - 12];
    const al = limb2(Sl, [cx - 7, seat + 2], 6, 6, 1, 4.8, T.m);
    s += al.svg + hand(al.end);
    return sh + `<g transform="translate(${cx} ${CG}) scale(${CAV_SCALE}) rotate(${f(P.tilt * 0.3)}) translate(${-cx} ${-CG})">${s}</g>`;
  }
  // north
  const lift = (k) => {
    if (Array.isArray(lg) || stretch) return 0;
    const a = th - (k ? 0.5 : 0) * 2 * Math.PI;
    return 5 * Math.max(0, Math.cos(a));
  };
  const stepY = (k) => (Array.isArray(lg) || stretch ? 0 : -3 * Math.sin(th - (k ? 0.5 : 0) * 2 * Math.PI));
  s += horseLeg([cx - 8, 58 - bob], [cx - 8, CG + stepY(0) * 0.5 - lift(0)], 1, false, 6.2);
  s += horseLeg([cx + 8, 58 - bob], [cx + 8, CG + stepY(1) * 0.5 - lift(1)], -1, false, 6.2);
  s += cel(E(cx, 52 - bob, 15.5, 12), HORSE[0], HORSE[1], -3, -3.4);
  const tl = `M${cx} ${46 - bob} Q${cx + P.flap * 0.3} ${58 - bob} ${cx + P.flap * 0.6} ${67 - bob * 0.3}`;
  s += `<path d="${tl}" fill="none" stroke="${OL}" stroke-width="${7 + OW * 2}" stroke-linecap="round"/><path d="${tl}" fill="none" stroke="${MANE[0]}" stroke-width="7" stroke-linecap="round"/>`;
  s += cel(R(cx - 14, 42 - bob, 28, 6, 3), T.m, T.d, -3, -1);
  const seat = 41 - bob;
  for (const sx of [-1, 1]) {
    s += limb([[cx + sx * 6, seat - 1], [cx + sx * 15, 57 - bob]], 4.8, PANTS);
    s += cel(E(cx + sx * 15.4, 58.4 - bob, 3.6, 2.8), '#6a4125', BOOT, -0.4, -0.8);
  }
  s += riderBody('north', cx, seat, P, T);
  s += head('north', cx, seat - 19, 'cap', T, P.flap);
  const Sr = [cx + 6.5, seat - 12];
  const G = add(Sr, [P.lance.g[0] * 0.35 + 3, P.lance.g[1] - 1]);
  const lanceAng = anglePhase(P.lance.ang, 'north');
  const ar = limb2(Sr, G, 6, 6, -1, 4.8, T.d);
  s += ar.svg + lanceSvg(G, lanceAng, T, P.flap) + hand(ar.end);
  const Sl = [cx - 6.5, seat - 12];
  const al = limb2(Sl, [cx - 8, seat + 1], 6, 6, 1, 4.8, T.m);
  s += al.svg + hand(al.end);
  return sh + `<g transform="translate(${cx} ${CG}) scale(${CAV_SCALE}) rotate(${f(P.tilt * 0.3)}) translate(${-cx} ${-CG})">${s}</g>`;
}
// for S/N view the lance stays near-vertical and leans toward the viewer's side when attacking
function anglePhase(ang, dir) {
  if (ang > -45) return dir === 'south' ? -62 : -100; // couched: lean outward
  return ang;
}

// ---------------------------------------------------------------- unit table
const UNITS = {
  settler: { W: 64, H: 64, ax: 32, ay: 58, pose: settlerPose, draw: drawSettler, pants: '#7e6140', shell: true },
  infantry: { W: 64, H: 64, ax: 32, ay: 58, pose: infantryPose, draw: drawInfantry, pants: '#6b5a48', shell: true },
  archer: { W: 64, H: 64, ax: 32, ay: 58, pose: archerPose, draw: drawArcher, pants: '#6a4f33', shell: true },
  cavalry: { W: CW, H: CH, ax: CCX, ay: CG, pose: cavPose, draw: drawCavalry, shell: false },
};
const ANIMS = [
  ['idle', 2, 2.5],
  ['walk', 8, 10],
  ['attack', 6, 9],
];
const DIRS = ['south', 'east', 'north'];

function frameSvg(unit, dir, anim, i, n, team) {
  const U = UNITS[unit];
  const T = TEAMS[team];
  const P = U.pose(dir, anim, i, n);
  if (!U.shell) return U.draw(dir, P, T);
  const lg = legs(dir, P, U.pants);
  // draw returns the upper-body svg only
  return wrapFigure(P, lg, U.draw(dir, P, T), dir === 'east' ? CX + P.lean * 0.3 : CX);
}

function nest(x, W, H, inner) {
  const id = 'c' + uid++;
  return `<clipPath id="${id}"><rect x="${x}" y="0" width="${W}" height="${H}"/></clipPath><g clip-path="url(#${id})"><g transform="translate(${x} 0)">${inner}</g></g>`;
}
function render(svg, W, H, scale = 2) {
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: Math.round(W * scale) }, font: { loadSystemFonts: false } });
  return r.render().asPng();
}
const wrapSvg = (W, H, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${body}</svg>`;

const manifest = { scale: 2, units: {}, buildings: {} };
const frameCache = {};
for (const [unit, U] of Object.entries(UNITS)) {
  const total = ANIMS.reduce((a, b) => a + b[1], 0);
  const anims = {};
  let start = 0;
  for (const [name, n, fps] of ANIMS) {
    anims[name] = { start, n, fps };
    start += n;
  }
  manifest.units[unit] = { w: U.W, h: U.H, ax: U.ax, ay: U.ay, frames: total, anims, dirs: DIRS };
  for (const team of Object.keys(TEAMS)) {
    for (const dir of DIRS) {
      let body = '';
      let idx = 0;
      const frames = [];
      for (const [name, n] of ANIMS) {
        for (let i = 0; i < n; i++) {
          const inner = frameSvg(unit, dir, name, i, n, team);
          frames.push(inner);
          body += nest(idx * U.W, U.W, U.H, inner);
          idx++;
        }
      }
      frameCache[`${unit}_${dir}_${team}`] = frames;
      writeFileSync(join(OUT, `${unit}_${dir}_${team}.png`), render(wrapSvg(U.W * total, U.H, body), U.W * total, U.H));
    }
  }
}

// ---------------------------------------------------------------- buildings + tree
const merlons = (x0, x1, y, w, h, col, gap) => {
  let s = '';
  for (let x = x0; x + w <= x1 + 0.01; x += w + gap) s += cel(R(x, y, w, h, 1.2), col[0], col[1], -1.8, -1);
  return s;
};
const brick = (x, y, w, h, rows = 3, cols = 4, col = '#8f7d58') => {
  let s = '';
  for (let r = 1; r < rows; r++) s += `<path d="M${x + 1} ${f(y + (h * r) / rows)} H${x + w - 1}" stroke="${col}" stroke-width="0.9" opacity=".7"/>`;
  for (let r = 0; r < rows; r++) {
    for (let c = 1; c < cols; c++) {
      const off = r % 2 ? 0.5 : 0;
      const px = x + ((c - off) * w) / cols;
      if (px > x + 1 && px < x + w - 1) s += `<path d="M${f(px)} ${f(y + (h * r) / rows)} v${f(h / rows)}" stroke="${col}" stroke-width="0.9" opacity=".7"/>`;
    }
  }
  return s;
};
const dome = (cx, baseY, rx, ry, T, spire = true) => {
  let s = '';
  if (spire) {
    s += `<path d="M${cx} ${baseY - ry - 1} V${baseY - ry - 9}" stroke="${OL}" stroke-width="${2.6 + OW * 2 - 1.8}" stroke-linecap="round"/>`;
    s += `<path d="M${cx} ${baseY - ry - 1} V${baseY - ry - 9}" stroke="${GOLD}" stroke-width="2" stroke-linecap="round"/>`;
    s += cel(C(cx, baseY - ry - 10, 2.4), '#f6d86b', '#c9972a', -0.6, -0.6);
  }
  s += cel(PA(`M${cx - rx} ${baseY} C${cx - rx} ${baseY - ry * 1.5} ${cx - rx * 0.3} ${baseY - ry * 1.5} ${cx} ${baseY - ry - 1} C${cx + rx * 0.3} ${baseY - ry * 1.5} ${cx + rx} ${baseY - ry * 1.5} ${cx + rx} ${baseY}Z`), T.m, T.d, -rx * 0.28, -1);
  s += shine(cx - rx * 0.4, baseY - ry * 0.75, rx * 0.16, ry * 0.3, 30, 0.7);
  s += cel(R(cx - rx - 1.6, baseY - 1.6, rx * 2 + 3.2, 3.6, 1.4), '#f3cd55', '#c18f26', 0, -0.9);
  return s;
};
const archWin = (x, y, w, h, rx = 'arch') => {
  const d = `M${x} ${y + h} V${y + w / 2} Q${x} ${y} ${x + w / 2} ${y - 1} Q${x + w} ${y} ${x + w} ${y + w / 2} V${y + h}Z`;
  return `<path d="${d}" fill="#3f2a1c" ${S_(1.4)}/>` + `<path d="M${x + 1.5} ${y + h - 1} V${y + w / 2 + 0.5}" stroke="#5e4330" stroke-width="1"/>`;
};
function banner(x, y, w, h, T) {
  return cel(PA(`M${x} ${y} H${x + w} V${y + h} L${x + w / 2} ${y + h - h * 0.18} L${x} ${y + h}Z`), T.m, T.d, -w * 0.3, 0) + `<path d="M${x + 1.5} ${y + 3.2} H${x + w - 1.5}" stroke="${CREAM[0]}" stroke-width="1.4"/>`;
}
function citadel(T) {
  const W = 140;
  const H = 150;
  let s = `<g transform="translate(0 22)"><ellipse cx="72" cy="117" rx="64" ry="9" fill="#1b2a10" opacity=".3"/>`;
  // front curtain wall
  s += cel(R(12, 72, 116, 42, 2), STONE[0], STONE[1], -4, 0);
  s += brick(12, 72, 116, 42, 4, 10);
  s += cel(R(10, 66, 120, 8, 1.5), WALLTOP[0], WALLTOP[1], -2, -1);
  s += merlons(12, 126, 57, 10, 10, STONE, 5.6);
  s += cel(R(10, 66, 120, 8, 1.5), WALLTOP[0], WALLTOP[1], -2, -1);
  // side towers
  for (const x of [4, 104]) {
    s += cel(R(x, 50, 32, 66, 3), STONE2[0], STONE2[1], -5, 0);
    s += brick(x, 50, 32, 66, 7, 4);
    s += cel(R(x - 2, 44, 36, 8, 2), WALLTOP[0], WALLTOP[1], -2, -1);
    s += dome(x + 16, 44, 15, 14, T);
    s += archWin(x + 11, 66, 10, 14);
  }
  // keep
  s += cel(R(40, 26, 60, 90, 3), STONE[0], STONE[1], -7, 0);
  s += brick(40, 26, 60, 90, 8, 6);
  s += cel(R(37, 18, 66, 10, 2.4), WALLTOP[0], WALLTOP[1], -3, -1);
  s += dome(70, 18, 24, 22, T);
  for (const x of [47, 86]) s += archWin(x, 40, 7, 13);
  s += archWin(66.5, 36, 7, 12);
  // gate
  s += `<path d="M54 116 V88 Q54 70 70 64 Q86 70 86 88 V116Z" fill="${STONE2[1]}" ${S_()}/>`;
  s += `<path d="M58 116 V90 Q58 75 70 69.5 Q82 75 82 90 V116Z" fill="#5a3519" ${S_()}/>`;
  s += `<path d="M70 70 V116 M64 78 V116 M76 78 V116" stroke="#3b210f" stroke-width="1"/>`;
  s += `<path d="M58 96 H82 M58 106 H82" stroke="#3b210f" stroke-width="1.2"/>`;
  s += cel(C(66, 98, 1.5), GOLD, '#c9972a') + cel(C(74, 98, 1.5), GOLD, '#c9972a');
  // banners
  s += banner(26, 80, 11, 26, T) + banner(103, 80, 11, 26, T);
  // steps
  s += cel(R(52, 112, 36, 5, 1.2), STONE2[0], STONE2[1], -2, -1);
  return { svg: s + '</g>', W, H, ax: 70, ay: 140 };
}
function barracks(T) {
  const W = 84;
  const H = 80;
  let s = `<ellipse cx="42" cy="70" rx="38" ry="7" fill="#1b2a10" opacity=".3"/>`;
  // walls
  s += cel(R(9, 38, 66, 31, 2), CREAM[0], CREAM[1], -4, 0);
  s += cel(R(9, 58, 66, 11, 1.5), STONE[0], STONE[1], -3, -1);
  s += brick(9, 58, 66, 11, 2, 8);
  for (const x of [9, 23, 59, 73]) s += `<path d="M${x} 38 V58" stroke="${WOOD[1]}" stroke-width="3" stroke-linecap="round"/>`;
  s += `<path d="M9 38 H75" stroke="${WOOD[1]}" stroke-width="3"/>`;
  // door
  s += `<path d="M34 69 V52 Q34 44 42 44 Q50 44 50 52 V69Z" fill="#5a3519" ${S_()}/>`;
  s += `<path d="M42 44 V69" stroke="#3b210f" stroke-width="1.1"/>`;
  s += cel(C(39, 58, 1.3), GOLD, '#c9972a') + cel(C(45, 58, 1.3), GOLD, '#c9972a');
  // windows
  for (const x of [14, 59]) s += `<rect x="${x}" y="46" width="11" height="8" rx="1.5" fill="#3f2a1c" ${S_(1.4)}/>` + `<path d="M${x + 5.5} 46 V54" stroke="#5e4330" stroke-width="1"/>`;
  // roof
  s += cel(PA('M2 41 L18 14 H66 L82 41Z'), T.m, T.d, -6, -1.5);
  for (let r = 0; r < 3; r++) {
    const y = 20 + r * 7;
    s += `<path d="M${6 + r * 3.4} ${y + 6} H${78 - r * 3.4}" stroke="${T.d}" stroke-width="1" opacity=".85"/>`;
  }
  for (let c = 1; c < 8; c++) s += `<path d="M${f(18 + c * 6.2 - c * 0.5)} 14 L${f(8 + c * 9.2)} 41" stroke="${T.d}" stroke-width="0.9" opacity=".7"/>`;
  s += cel(R(17, 11.5, 50, 4.4, 2), '#f3cd55', '#c18f26', 0, -1);
  s += cel(R(1, 39, 82, 4, 1.6), WOOD[0], WOOD[1], 0, -1);
  // emblem: round shield with crossed swords over the door
  s += `<path d="M31 22 L53 38 M53 22 L31 38" stroke="${OL}" stroke-width="${3 + OW * 2 - 1}" stroke-linecap="round"/><path d="M31 22 L53 38 M53 22 L31 38" stroke="${METAL[0]}" stroke-width="3" stroke-linecap="round"/>`;
  s += cel(C(42, 30, 7.2), CREAM[0], CREAM[1], -1.6, -1.6) + `<circle cx="42" cy="30" r="5" fill="none" stroke="${T.m}" stroke-width="2"/>` + cel(C(42, 30, 2.2), METAL[0], METAL[1], -0.5, -0.5);
  // flag on ridge
  s += limb([[66, 15], [66, 3]], 1.6, WOOD[0]);
  s += cel(PA('M67 3 L80 6.5 L67 10Z'), T.m, T.d, -1, -0.5);
  return { svg: s, W, H, ax: 42, ay: 70 };
}
function tower(T) {
  const W = 48;
  const H = 84;
  let s = `<g transform="translate(0 14)"><ellipse cx="22" cy="62" rx="19" ry="5.2" fill="#1b2a10" opacity=".3"/>`;
  s += cel(R(7, 22, 30, 40, 2), STONE[0], STONE[1], -4.5, 0);
  s += brick(7, 22, 30, 40, 5, 3);
  s += cel(R(4, 17, 36, 7, 1.8), WALLTOP[0], WALLTOP[1], -2, -1);
  // peeking archer
  s += head('south', 22, 9, 'hood', T, 0).replace(/dot\(/g, 'dot(');
  s += merlons(5, 38, 8.5, 8.4, 8.5, STONE, 2.8);
  s += cel(R(4, 17, 36, 7, 1.8), WALLTOP[0], WALLTOP[1], -2, -1);
  s += `<path d="M18 24 H26" stroke="${OL}" stroke-width="0.01"/>`;
  s += archWin(19.5, 31, 5, 12);
  s += archWin(12, 41, 4, 8) ;
  s += `<path d="M16 62 V52 Q16 46 22 46 Q28 46 28 52 V62Z" fill="#5a3519" ${S_()}/>`;
  s += `<path d="M22 46 V62" stroke="#3b210f" stroke-width="1"/>`;
  s += limb([[34, 17], [34, 2]], 1.6, WOOD[0]) + cel(PA('M35 2 L45 5 L35 8Z'), T.m, T.d, -1, -0.5);
  return { svg: s + '</g>', W, H, ax: 22, ay: 76 };
}
function tree() {
  const W = 40;
  const H = 62;
  const G1 = ['#58b84a', '#2f7d3a'];
  const G2 = ['#46a443', '#276e35'];
  let s = `<ellipse cx="20" cy="56" rx="14" ry="4.2" fill="#1b2a10" opacity=".3"/>`;
  s += cel(R(16.4, 46, 7.2, 10, 1.6), WOOD[0], WOOD[1], -2.2, 0);
  const tier = (cx, top, bot, hw, g, k) =>
    cel(PA(`M${cx} ${top} C${cx + hw * 0.5} ${top + (bot - top) * 0.35} ${cx + hw} ${bot - 3} ${cx + hw} ${bot - 1} Q${cx + hw * 0.5} ${bot + 3} ${cx} ${bot + 1.4} Q${cx - hw * 0.5} ${bot + 3} ${cx - hw} ${bot - 1} C${cx - hw} ${bot - 3} ${cx - hw * 0.5} ${top + (bot - top) * 0.35} ${cx}  ${top}Z`), g[0], g[1], -hw * 0.28, 0) + (k ? shine(cx - hw * 0.4, top + (bot - top) * 0.55, 1.4, 3.2, 28, 0.35) : '');
  s += tier(20, 24, 51, 17, G2, true);
  s += tier(20, 12, 38, 14.4, G1, true);
  s += tier(20, 2, 26, 11, G1, true);
  return { svg: s, W, H, ax: 20, ay: 56 };
}
const BUILD = { citadel, barracks, tower };
for (const [name, fn] of Object.entries(BUILD)) {
  for (const team of Object.keys(TEAMS)) {
    const b = fn(TEAMS[team]);
    writeFileSync(join(OUT, `${name}_${team}.png`), render(wrapSvg(b.W, b.H, b.svg), b.W, b.H));
    manifest.buildings[name] = { w: b.W, h: b.H, ax: b.ax, ay: b.ay, team: true };
  }
}
{
  const b = tree();
  writeFileSync(join(OUT, 'tree.png'), render(wrapSvg(b.W, b.H, b.svg), b.W, b.H));
  manifest.buildings.tree = { w: b.W, h: b.H, ax: b.ax, ay: b.ay, team: false };
}
writeFileSync(join(HERE, 'manifest.json'), JSON.stringify(manifest, null, 1));

// ---------------------------------------------------------------- contact sheets (1x for readability, 2x detail)
function sheet(scale, file, team = 'red', pick = null) {
  const rows = [];
  for (const unit of Object.keys(UNITS)) {
    if (pick && !pick.includes(unit)) continue;
    for (const dir of DIRS) rows.push([unit, dir]);
  }
  const maxW = Math.max(...rows.map(([u]) => UNITS[u].W * manifest.units[u].frames));
  const totalH = rows.reduce((a, [u]) => a + UNITS[u].H, 0);
  let body = `<rect width="${maxW}" height="${totalH}" fill="#7da45a"/>`;
  let y = 0;
  for (const [unit, dir] of rows) {
    const U = UNITS[unit];
    const frames = frameCache[`${unit}_${dir}_${team}`];
    frames.forEach((fr, i) => {
      body += `<g transform="translate(0 ${y})">${nest(i * U.W, U.W, U.H, fr)}</g>`;
    });
    y += U.H;
  }
  writeFileSync(join(OUT, file), render(wrapSvg(maxW, totalH, body), maxW, totalH, scale));
}
sheet(1, 'sheet_1x.png');
sheet(2, 'sheet_detail_settler_infantry.png', 'red', ['settler', 'infantry']);
sheet(2, 'sheet_detail_archer.png', 'red', ['archer']);
sheet(2, 'sheet_detail_cavalry.png', 'blue', ['cavalry']);
{
  // buildings + tree preview
  let x = 0;
  let body = `<rect width="520" height="140" fill="#7da45a"/>`;
  for (const [name, fn] of [['citadel', citadel], ['barracks', barracks], ['tower', tower], ['tree', tree]]) {
    const b = fn(TEAMS.red);
    body += `<g transform="translate(${x} 4)">${b.svg}</g>`;
    x += b.W + 10;
  }
  writeFileSync(join(OUT, 'sheet_buildings.png'), render(wrapSvg(520, 140, body), 520, 140, 2));
}
console.log('done');
