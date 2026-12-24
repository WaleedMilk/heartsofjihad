// CARTOON CEL VECTOR sprite generator for Hearts of Jihad (production pipeline).
// Run:  cd tools/assets && node src/toon/gen.mjs   (then optionally: node src/toon/contact.mjs)
// Builds parametric SVG rigs frame-by-frame and renders PNG strips at 2x with resvg.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { Resvg } = require('@resvg/resvg-js');
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '../../../../apps/client/public/assets/toon');
mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- palette
const OL = '#3a2112';
const OW = 1.8;
const TEAM_BASE = { red: '#e24b3b', blue: '#3b7de2', gold: '#e2c23b', green: '#3bb85a', purple: '#a64be2', orange: '#e2833b' };
function hex2hsl(h) {
  const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let hh = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    hh = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hh *= 60;
  }
  return [hh, s, l];
}
function hsl2hex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = Math.min(1, Math.max(0, s));
  l = Math.min(1, Math.max(0, l));
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const ch = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return '#' + [ch(0), ch(8), ch(4)].map((v) => v.toString(16).padStart(2, '0')).join('');
}
const towards = (h, target, amt) => {
  const d = ((target - h + 540) % 360) - 180;
  return h + Math.sign(d) * Math.min(Math.abs(d), amt);
};
function mkTeam(base) {
  const [h, s, l] = hex2hsl(base);
  return {
    m: base,
    d: hsl2hex(towards(h, 270, 12), s * 1.05 + 0.04, l * 0.6),
    l: hsl2hex(towards(h, 60, 6), s * 0.9, l + (1 - l) * 0.42),
  };
}
const TEAMS = Object.fromEntries(Object.entries(TEAM_BASE).map(([k, v]) => [k, mkTeam(v)]));

const SK = ['#f4bd8a', '#d58f58'];
const METAL = ['#dbe3ea', '#8d9cae'];
const WOOD = ['#bc7a3c', '#84491f'];
const CREAM = ['#f7e8bb', '#d3b873'];
const OCHRE = ['#e2b25a', '#b98433'];
const OLIVE = ['#8cae52', '#5f8236'];
const LEATH = ['#a56a33', '#6f4421'];
const SACK = ['#dcb170', '#aa7d3f'];
let HORSE = ['#bf6c31', '#8c4821'];
let MANE = ['#5a3319', '#3b2010'];
let KIT = {}; // per-draw kit for commander variants (see HEROES)
const TRIM = ['#f1f4f7', '#8f9db0'];
const GOLD = TRIM[0];
const NUG = ['#f7cf45', '#c28a1c'];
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
let SHIELD_SCALE = 1;
function shield(x, y, r, T, face = true) {
  if (KIT.noShield) return '';
  r *= SHIELD_SCALE;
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
  if (kind === 'lcap') return leatherHead(dir, hx, hy, flap);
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
      s += cel(R(hx - 7.9, hy - 3.8, 15.9, 2.6, 1), TRIM[0], TRIM[1], 0, -0.8);
      s += cel(R(hx + 3.3, hy - 1.4, 2.4, 5.6, 1), METAL[0], METAL[1], -0.5, 0);
      s += cel(PA(`M${hx} ${hy - 8} Q${hx - 5} ${hy - 16} ${hx - 11 + flap} ${hy - 10 + flap} Q${hx - 5} ${hy - 10.5} ${hx + 1} ${hy - 7}Z`), T.m, T.d, 0, -1);
      s += cel(C(hx, hy - 8.4, 1.9), TRIM[0], TRIM[1], -0.4, -0.4);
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
      s += cel(R(hx - 7.9, hy - 3.8, 15.8, 2.6, 1), TRIM[0], TRIM[1], 0, -0.8);
      s += cel(R(hx - 1.2, hy - 1.4, 2.4, 6, 1), METAL[0], METAL[1], -0.5, 0);
      s += cel(PA(`M${hx - 1} ${hy - 8} Q${hx - 6} ${hy - 16} ${hx - 11 + flap} ${hy - 10 + flap} Q${hx - 5} ${hy - 10.5} ${hx + 1} ${hy - 7}Z`), T.m, T.d, 0, -1);
      s += cel(C(hx, hy - 8.4, 1.9), TRIM[0], TRIM[1], -0.4, -0.4);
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
    s += cel(R(hx - 8, hy + 1.6, 16, 2.6, 1), TRIM[0], TRIM[1], 0, -0.8);
    s += cel(PA(`M${hx - 1} ${hy - 8} Q${hx - 6} ${hy - 16} ${hx - 11 + flap} ${hy - 10 + flap} Q${hx - 5} ${hy - 10.5} ${hx + 1} ${hy - 7}Z`), T.m, T.d, 0, -1);
    s += cel(C(hx, hy - 8.4, 1.9), TRIM[0], TRIM[1], -0.4, -0.4);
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

// leather cap (spearman): bare face, brown leather skull cap with a brim strap
function leatherHead(dir, hx, hy, flap = 0) {
  const dome = `M${f(hx - 7.6)} ${f(hy - 1.4)} Q${f(hx - 8.6)} ${f(hy - 10)} ${f(hx)} ${f(hy - 9.4)} Q${f(hx + 7.2)} ${f(hy - 9.6)} ${f(hx + 7.8)} ${f(hy - 1.4)}Z`;
  let s = '';
  if (dir === 'north') {
    s += cel(E(hx, hy + 6.4, 3.6, 2.2), SK[0], SK[1], -0.5, -0.5);
    s += cel(C(hx, hy - 0.4, 8), LEATH[0], LEATH[1], -2.6, -2.8);
    s += cel(PA(dome), LEATH[0], LEATH[1], -1.4, -1.6);
    s += `<path d="M${f(hx - 7.8)} ${f(hy + 1.2)} Q${f(hx)} ${f(hy + 4)} ${f(hx + 7.8)} ${f(hy + 1.2)}" fill="none" stroke="${LEATH[1]}" stroke-width="1.6"/>`;
    return s;
  }
  if (dir === 'east') {
    s += cel(C(hx + 6.9, hy + 1.6, 1.7), SK[0], SK[1], -0.5, -0.5); // nose
    s += cel(C(hx, hy, 7.3), SK[0], SK[1], -1.6, -1.8);
    s += cel(E(hx - 3.6, hy + 1.3, 1.7, 2.1), SK[0], SK[1], -0.3, -0.3); // ear
    s += cel(PA(dome), LEATH[0], LEATH[1], -1.4, -1.6);
    s += cel(R(hx - 8.4, hy - 3, 16.2, 2.4, 1.2), LEATH[1], '#4d2e15', 0, -0.6);
    s += cel(PA(`M${f(hx - 6)} ${f(hy - 3)} L${f(hx + 2)} ${f(hy - 3)} L${f(hx + 2)} ${f(hy + 2)} L${f(hx - 6)} ${f(hy + 2)}Z`), LEATH[0], LEATH[1], -0.4, -0.4);
    s += shine(hx - 2.4, hy - 6, 2.2, 0.9, -30, 0.7);
    s += dot(hx + 3.9, hy + 0.2);
    return s;
  }
  // south: face toward camera, cap brim across the forehead
  s += cel(C(hx, hy, 7.3), SK[0], SK[1], -1.6, -1.8);
  s += cel(PA(dome), LEATH[0], LEATH[1], -1.4, -1.6);
  s += cel(R(hx - 8.4, hy - 3, 16.8, 2.4, 1.2), LEATH[1], '#4d2e15', 0, -0.6);
  s += `<path d="M${f(hx - 7.5)} ${f(hy + 1)} Q${f(hx)} ${f(hy + 3)} ${f(hx + 7.5)} ${f(hy + 1)}" fill="none" stroke="${LEATH[1]}" stroke-width="1.2" opacity=".7"/>`;
  s += dot(hx - 2.7, hy + 2.2) + dot(hx + 2.7, hy + 2.2);
  return s;
}

// ---------------------------------------------------------------- humanoid shell
const CX = 32;
const GR = 58;
const LEGL = 7.8;
const LEG_KIT = { far: '#5d4229', shoe: '#6a4125', shoeFar: '#6b4528', sole: BOOT };
function legs(dir, P, pants, kit = LEG_KIT) {
  const hipY = 44 - P.bob;
  const mk = (hip, foot, sign, boot, shade) => {
    const l = limb2(hip, foot, LEGL, LEGL, sign, 5.4, shade ? kit.far : pants);
    const e = l.end;
    const bx = dir === 'east' ? e[0] + 1.8 : e[0];
    const by = e[1] + 0.3;
    const rx = dir === 'east' ? 4.8 : 3.9;
    return l.svg + cel(E(bx, by, rx, 3, 0), shade ? kit.shoeFar : kit.shoe, kit.sole, -0.4, -0.9);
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
  if (dir !== 'north') s += cel(R(dir === 'east' ? x + w / 2 - 4 : x - 1.6, 41.5, 3.2, 3.6, 0.8), TRIM[0], TRIM[1], -0.4, -0.4);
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
const WICKER = ['#ffc23d', '#d98a12'];
// bright wicker basket (settler's signature): woven bands, rim, team-colour cloth tied over the top
function sackSvg(x, y, r, tie) {
  r *= 1.18;
  let s = cel(E(x, y, r * 0.95, r * 1.05), WICKER[0], WICKER[1], -2.2, -2.4);
  const id = 'k' + uid++;
  s += `<clipPath id="${id}">${E(x, y, r * 0.95, r * 1.05)('#000', '')}</clipPath><g clip-path="url(#${id})">`;
  for (let k = -2; k <= 2; k++) s += `<path d="M${f(x - r)} ${f(y + k * r * 0.42)} Q${f(x)} ${f(y + k * r * 0.42 + 2.2)} ${f(x + r)} ${f(y + k * r * 0.42)}" fill="none" stroke="#a8610c" stroke-width="1"/>`;
  for (let k = -1; k <= 1; k++) s += `<path d="M${f(x + k * r * 0.5)} ${f(y - r)} V${f(y + r)}" stroke="#a8610c" stroke-width=".8" opacity=".8"/>`;
  s += '</g>';
  s += cel(E(x, y - r * 0.92, r * 0.9, r * 0.32), WICKER[0], '#a8610c', -0.8, -0.8);
  s += cel(PA(`M${f(x - r * 0.8)} ${f(y - r * 0.95)} Q${f(x)} ${f(y - r * 1.9)} ${f(x + r * 0.8)} ${f(y - r * 0.95)}Z`), tie, tie, 0, 0);
  s += shine(x - r * 0.45, y - r * 0.2, 1.8, 0.9, -45, 0.8);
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
// dug-in pose frames: 0 = settling (half crouch), 1-2 = held. k scales how far into the pose the body is.
function infantryPose(dir, anim, i, n) {
  if (anim === 'stance') {
    const k = i === 0 ? 0.5 : 1;
    const P = loco(dir, 'idle', i % 2, 2);
    const east = dir === 'east';
    P.sw = { ang: 70, g: gm(dir, 6, 2) };
    // shield raised and brought in front of the face and chest
    P.sh = east ? [8 - 3 * k, 4 - 9 * k] : [8 + 26 * k, 4 - 10 * k];
    P.sy = 1 - 0.07 * k;
    P.sx = 1 + 0.03 * k;
    P.lean = east ? 2 * k : 0;
    P.big = true; // the raised wall shield is drawn larger than the carried one
    return P;
  }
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
// Brute: same footman, shield hand relaxed at the side since he carries none
function brutePose(dir, anim, i, n) {
  const P = infantryPose(dir, anim, i, n);
  P.sh = dir === 'east' ? [P.sh[0] - 6, P.sh[1] + 5] : [P.sh[0], P.sh[1] + 4];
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
    s += (KIT.weapon ?? sword)(G, w.ang);
    s += hand(ab.end);
    s += torso('east', CX, tun, belt, T.d);
    s += head('east', CX + 1.6, hy, 'cap', T, P.flap);
    const sc = add(S1, P.sh);
    const af = limb2(S1, add(sc, [-2, 0]), 6, 6, 1, 4.8, tun[0]);
    s += af.svg;
    s += shield(sc[0], sc[1], 11.6, T);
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
    s += (KIT.weapon ?? sword)(G, w.ang);
    s += hand(ar.end);
    s += limb([Sl, [scx + 2, scy - 3]], 4.8, tun[1]);
    s += shield(scx, scy, 11.8, T);
    s += hand([scx + 4, scy], 2.8);
  } else {
    s += torso('north', CX, tun, belt, T.d);
    s += shield(CX, 40, 10, T, false);
    s += head('north', CX, hy, 'cap', T, P.flap);
    const ar = limb2(Sr, G, 6, 6, -1, 4.8, tun[0]);
    s += ar.svg;
    if (w.sws) s += swoosh(Sr, 22, w.sws[0] - 25, w.sws[1] + 25);
    s += (KIT.weapon ?? sword)(G, w.ang);
    s += hand(ar.end);
    s += limb([Sl, [CX - 8, 44]], 4.8, tun[1]);
    s += hand([CX - 8.4, 45], 2.8);
  }
  return s;
}

// ---------------------------------------------------------------- SPEARMAN
// Infantry with a long spear (about 2x the sword's reach) and a round team-coloured shield.
// Spear: tail 18 px behind the grip, head 23 px ahead (sword: 4 behind, 21 ahead).
const SPEAR_IDLE = { east: { ang: -72, g: [4, -7] }, south: { ang: -80, g: [1, -8] }, north: { ang: -80, g: [-1, -8] } };
const SPEAR_ATK = {
  east: [
    { ang: -35, g: [3, -6], lean: -1.5, sy: 0.93, sx: 1.04 }, // couched high
    { ang: -20, g: [6, -3], lean: -2.2, sy: 1.06, sx: 0.97 }, // level
    { ang: -4, g: [9, 0], lean: 1.2, sy: 1.02, sx: 0.99 }, // full thrust
    { ang: -3, g: [9.5, 0.5], lean: 3, sy: 0.94, sx: 1.05 }, // lunge
    { ang: -8, g: [7, -1], lean: 2, sy: 0.98, sx: 1.02 }, // recover
    { ang: -28, g: [4, -5], lean: 0.5, sy: 1, sx: 1 },
  ],
  south: [
    { ang: -70, g: [1, -9], sy: 0.93, sx: 1.04, lean: 0 },
    { ang: -50, g: [2, -6], sy: 1.07, sx: 0.97, lean: 0 },
    { ang: 40, g: [5, -1], sy: 0.92, sx: 1.06, lean: 0 }, // thrust toward the viewer
    { ang: 45, g: [6, 0], sy: 0.9, sx: 1.07, lean: 0 },
    { ang: 30, g: [4, -2], sy: 0.95, sx: 1.03, lean: 0 },
    { ang: -60, g: [1, -8], sy: 1.02, sx: 0.99, lean: 0 },
  ],
  north: [
    { ang: -100, g: [-1, -7], sy: 0.96, sx: 1.03, lean: 0 },
    { ang: -95, g: [-1, -8], sy: 1.03, sx: 0.98, lean: 0 },
    { ang: -75, g: [0, -9], sy: 0.94, sx: 1.05, lean: 0 }, // thrust away from the viewer
    { ang: -70, g: [0, -10], sy: 0.92, sx: 1.06, lean: 0 },
    { ang: -85, g: [0, -8], sy: 0.98, sx: 1.02, lean: 0 },
    { ang: -105, g: [-1, -6], sy: 1.0, sx: 1.0, lean: 0 },
  ],
};
function spearmanPose(dir, anim, i, n) {
  if (anim === 'stance') {
    const k = i === 0 ? 0.5 : 1;
    const P = loco(dir, 'idle', i % 2, 2);
    const east = dir === 'east';
    // braced: crouched, spear levelled low and forward with the butt set against the ground, shield forward
    const aim = east ? { ang: -72 + 68 * k, g: [4 + 6 * k, -7 + 9 * k], ext: 17 * k } : dir === 'south' ? { ang: -80 + 130 * k, g: [1 + 4 * k, -8 + 7 * k], ext: 8 * k } : { ang: -80 + 18 * k, g: [-1 + 2 * k, -8 + 3 * k], ext: 9 * k };
    P.sp = aim;
    P.sh = east ? [8 + 3 * k, 4 - 1 * k] : [8 + 8 * k, 4];
    P.sy = 1 - 0.09 * k;
    P.sx = 1 + 0.04 * k;
    P.lean = east ? 3 * k : 0;
    P.bob = 0;
    if (east) { P.fa = [8, GR]; P.fb = [-6, GR]; }
    return P;
  }
  const P = loco(dir, anim, i, n);
  const idle = SPEAR_IDLE[dir];
  if (anim === 'idle') {
    P.sp = { ang: idle.ang - 2 * i, g: [idle.g[0], idle.g[1] - i * 0.5] };
    P.sh = [8, 4 + i * 0.5];
  } else if (anim === 'walk') {
    const s = Math.sin(P.th * 2);
    P.sp = { ang: idle.ang + 3 * s, g: [idle.g[0], idle.g[1] + s] };
    P.sh = [8, 4 + s * 0.8];
  } else {
    const a = SPEAR_ATK[dir][i];
    P.sp = { ang: a.ang, g: a.g };
    P.sh = [8, 4];
    P.sy = a.sy;
    P.sx = a.sx;
    P.lean = dir === 'east' ? a.lean : 0;
    P.bob = 0;
    P.flap = i * 1.2 - 2;
    if (i >= 2 && dir === 'east') {
      P.fa = [8, GR];
      P.fb = [-5, GR];
    }
  }
  return P;
}
let SPEAR_TEAM = TEAMS.red;
function spearShaft(G, ang, ext = 0) {
  const d = dirv(ang);
  const n = [-d[1], d[0]];
  const pt = (p) => `${f(p[0])} ${f(p[1])}`;
  const tipBase = add(G, d, 16 + ext);
  const tip = add(G, d, 23 + ext);
  let s = limb([add(G, d, -18 + ext * 0.3), tipBase], 2.4, WOOD[0]);
  s += limb([add(G, d, -2), add(G, d, 3)], 3.4, LEATH[0]); // grip binding
  // team pennant streaming from below the blade: reads as "spear" at a glance
  const a0 = add(G, d, 14 + ext);
  const pen = [a0, add(add(a0, d, -3), n, 7.5), add(add(a0, d, -9), n, 6.2), add(add(a0, d, -12), n, 9.2), add(add(a0, d, -13), n, 3)];
  s += cel(PA(`M${pen.map(pt).join(' L')}Z`), SPEAR_TEAM.m, SPEAR_TEAM.d, -0.6, -0.6);
  s += cel(PA(`M${pt(add(tipBase, n, 3.4))} L${pt(tip)} L${pt(add(tipBase, n, -3.4))}Z`), METAL[0], METAL[1], -0.5, -0.5);
  s += shine(...add(tipBase, d, 2.4), 1.2, 0.5, ang, 0.9);
  return s;
}
function drawSpearman(dir, P, T) {
  SPEAR_TEAM = T;
  const tun = [T.d, hsl2hex(...(([h, sa, l]) => [h, sa, l * 0.72])(hex2hsl(T.d)))];
  const belt = LEATH;
  const w = P.sp;
  const hy = 26;
  let s = '';
  if (dir === 'east') {
    const S1 = [CX + 2, 36];
    const S2 = [CX - 1, 36];
    const G = add(S2, w.g);
    const ab = limb2(S2, G, 6, 6, 1, 4.8, tun[1]);
    s += ab.svg;
    s += torso('east', CX, tun, belt, T.d);
    s += head('east', CX + 1.6, hy, 'lcap', T, P.flap);
    const sc = add(S1, P.sh);
    const af = limb2(S1, add(sc, [-2, 0]), 6, 6, 1, 4.8, tun[0]);
    s += af.svg;
    s += shield(sc[0], sc[1], 8.4, T);
    s += hand(add(sc, [-4.5, 1.2]), 2.8);
    s += spearShaft(G, w.ang, w.ext ?? 0);
    s += hand(ab.end);
    return s;
  }
  const Sl = [CX - 7.5, 36];
  const Sr = [CX + 7.5, 36];
  const G = add(Sr, w.g);
  if (dir === 'south') {
    const scx = CX - 10.5;
    const scy = 41 + (P.sh[1] - 4) * 0.7;
    s += torso('south', CX, tun, belt, T.d);
    s += head('south', CX, hy, 'lcap', T, P.flap);
    const ar = limb2(Sr, G, 6, 6, -1, 4.8, tun[0]);
    s += ar.svg;
    s += spearShaft(G, w.ang, w.ext ?? 0);
    s += hand(ar.end);
    s += limb([Sl, [scx + 2, scy - 3]], 4.8, tun[1]);
    s += shield(scx, scy, 8.4, T);
    s += hand([scx + 4, scy], 2.8);
  } else {
    s += torso('north', CX, tun, belt, T.d);
    s += shield(CX, 40, 7.4, T);
    s += head('north', CX, hy, 'lcap', T, P.flap);
    const ar = limb2(Sr, G, 6, 6, -1, 4.8, tun[0]);
    s += ar.svg;
    s += spearShaft(G, w.ang, w.ext ?? 0);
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
  for (const [dx, dy, r] of [[-2.6, -10, -16], [0, -11.6, 3], [2.8, -10.4, 20]]) {
    const sx = x + dx;
    const sy = y + dy;
    const tx = f(sx + Math.sin(rad(r)) * -5);
    s += `<path d="M${f(sx)} ${f(sy + 5)} L${tx} ${f(sy - 4)}" stroke="${OL}" stroke-width="3.8" stroke-linecap="round" transform="rotate(${rot} ${x} ${y})"/>`;
    s += `<path d="M${f(sx)} ${f(sy + 5)} L${tx} ${f(sy - 4)}" stroke="#fff6dc" stroke-width="2.2" stroke-linecap="round" transform="rotate(${rot} ${x} ${y})"/>`;
    s += `<path d="M${tx} ${f(sy - 3)} l0 -2.6" stroke="${T.m}" stroke-width="3.2" stroke-linecap="round" transform="rotate(${rot} ${x} ${y})"/>`;
  }
  s += `<g transform="rotate(${rot} ${x} ${y})">${cel(R(x - 4.2, y - 8, 8.4, 17, 2.8), LEATH[0], LEATH[1], -1.8, 0)}${cel(R(x - 4.2, y - 8, 8.4, 3.4, 1), T.m, T.d, -1.6, -0.6)}${cel(R(x - 4.2, y + 4, 8.4, 2.4, 1), T.m, T.d, -1.6, -0.6)}</g>`;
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

// ---------------------------------------------------------------- NAPHTHA THROWER (Salahuddin)
// A foot soldier in a soot-brown tunic and head scarf with a satchel of clay pots; he swings a lit pot overhead and lobs it.
// Uses the archer's pose timing: the draw frames are the wind-up, the flight frames show the pot leaving the hand.
const NAPH_TUNIC = ['#8a5a3a', '#5c3a24'];
function potSvg(x, y, lit = true, s = 1) {
  let o = cel(E(x, y, 3.6 * s, 3.2 * s), '#c26a3a', '#7d3c1c', -0.8, -0.8);
  o += cel(R(x - 1.3 * s, y - 4.6 * s, 2.6 * s, 2.2 * s, 0.6), '#c26a3a', '#7d3c1c', 0, 0);
  if (lit) o += `<path d="M${f(x)} ${f(y - 4.6 * s)} q${f(-2.4 * s)} ${f(-3 * s)} 0 ${f(-6.4 * s)} q${f(2.6 * s)} ${f(3 * s)} 0 ${f(6.4 * s)}Z" fill="#ffb347" stroke="#e8541a" stroke-width="1"/>`;
  return o;
}
function satchel(x, y) {
  return cel(R(x - 4, y - 5, 8, 10, 2.4), LEATH[0], LEATH[1], -1.4, -0.6) + potSvg(x - 1.6, y - 6, false, 0.6) + potSvg(x + 1.8, y - 6.4, false, 0.6);
}
function drawNaphtha(dir, P, T) {
  const tun = NAPH_TUNIC;
  const belt = [T.m, T.d];
  const b = P.b;
  const windup = b.arrow || b.pull > 0;
  const fwd = dir === 'east' ? 1 : 0;
  let s = '';
  const hy = 26;
  const Sl = dir === 'east' ? [CX + 2, 36] : [CX - 7.5, 36];
  const Sr = dir === 'east' ? [CX - 1, 36] : [CX + 7.5, 36];
  if (dir === 'east') s += satchel(CX - 6.5, 40);
  s += torso(dir === 'east' ? 'east' : dir, CX, tun, belt);
  if (dir === 'south') s += satchel(CX + 8.5, 38);
  s += head(dir, dir === 'east' ? CX + 1.6 : CX, hy, 'scarf', T, P.flap);
  if (dir === 'north') s += satchel(CX, 41);
  // throwing hand: low at the side, raised behind the head on the wind-up, forward on the release
  const throwHand = windup ? [Sr[0] - 4 * fwd + (fwd ? 0 : 2), 18] : b.flight ? [Sr[0] + 12 * fwd + (fwd ? 0 : -4), 30] : [Sr[0] + 1, 46 - P.bob * 0.3];
  const free = dir === 'east' ? [CX + 8, 42] : [Sl[0] - 1, 45 - P.bob * 0.3];
  const aL = limb2(Sl, free, 6, 6, 1, 4.8, tun[1]);
  const aR = limb2(Sr, throwHand, 6, 6, dir === 'east' ? 1 : -1, 4.8, tun[0]);
  s += aL.svg + aR.svg;
  if (!b.flight) s += potSvg(aR.end[0], aR.end[1] - 2.4, windup || true);
  else {
    // the pot in the air ahead of him, with a short flame trail
    const px = dir === 'east' ? CX + 26 : CX - 2;
    const py = dir === 'north' ? 6 : dir === 'south' ? 52 : 18;
    s += `<path d="M${f(px - (fwd ? 9 : 0))} ${f(py + (fwd ? 2 : dir === 'north' ? 8 : -8))} L${f(px)} ${f(py)}" stroke="#ffb347" stroke-width="2.6" stroke-linecap="round" opacity=".85"/>`;
    s += potSvg(px, py, true, 0.9);
  }
  s += hand(aL.end) + hand(aR.end);
  return s;
}


// ---------------------------------------------------------------- JANISSARY (Suleiman)
// A musketeer in a long red-brown coat and the tall white felt bork hat whose cloth flap falls down the back.
// Archer pose timing: the draw frames are the aim (musket levelled), the flight frames the shot (flash and smoke).
const JAN_COAT = ['#9e3b2c', '#6a2219'];
const BRASS = ['#e2b65a', '#a37a2a'];
function musketSvg(A, B) {
  // A = butt, B = muzzle: a wooden stock on the rear half, a dark iron barrel on the front half
  const mid = [A[0] + (B[0] - A[0]) * 0.45, A[1] + (B[1] - A[1]) * 0.45];
  let o = `<path d="M${f(A[0])} ${f(A[1])} L${f(B[0])} ${f(B[1])}" stroke="${OL}" stroke-width="5" stroke-linecap="round"/>`;
  o += `<path d="M${f(mid[0])} ${f(mid[1])} L${f(B[0])} ${f(B[1])}" stroke="#5b5f66" stroke-width="2.6" stroke-linecap="round"/>`;
  o += `<path d="M${f(A[0])} ${f(A[1])} L${f(mid[0])} ${f(mid[1])}" stroke="${WOOD[0]}" stroke-width="3.4" stroke-linecap="round"/>`;
  return o;
}
function borkHat(dir, hx, hy, T) {
  // tall white felt hat; in profile it leans back and its flap falls behind the head; a team-coloured band at the brow
  if (dir === 'east') {
    let o = cel(PA(`M${f(hx - 4)} ${f(hy - 5)} L${f(hx - 9)} ${f(hy - 21)} Q${f(hx - 5)} ${f(hy - 24)} ${f(hx - 1)} ${f(hy - 21)} L${f(hx + 5)} ${f(hy - 5)}Z`), '#f4efe2', '#c9c0a8', -1.4, 0);
    o += cel(PA(`M${f(hx - 8)} ${f(hy - 19)} Q${f(hx - 16)} ${f(hy - 10)} ${f(hx - 12)} ${f(hy + 6)} L${f(hx - 8)} ${f(hy + 5)} Q${f(hx - 11)} ${f(hy - 8)} ${f(hx - 5)} ${f(hy - 16)}Z`), '#ebe4d2', '#c0b69c', -0.8, 0);
    o += cel(R(hx - 5.4, hy - 7.4, 11, 3.2, 1), T.m, T.d, -0.8, -0.4);
    o += cel(C(hx + 1.4, hy - 10, 1.6), BRASS[0], BRASS[1], -0.3, -0.3);
    return o;
  }
  let o = '';
  if (dir === 'north') o += cel(PA(`M${f(hx - 4)} ${f(hy - 6)} L${f(hx - 5)} ${f(hy + 8)} L${f(hx + 5)} ${f(hy + 8)} L${f(hx + 4)} ${f(hy - 6)}Z`), '#ebe4d2', '#c0b69c', -1, 0);
  o += cel(PA(`M${f(hx - 6)} ${f(hy - 5)} L${f(hx - 4.4)} ${f(hy - 22)} Q${f(hx)} ${f(hy - 25)} ${f(hx + 4.4)} ${f(hy - 22)} L${f(hx + 6)} ${f(hy - 5)}Z`), '#f4efe2', '#c9c0a8', -1.6, 0);
  o += cel(R(hx - 6.6, hy - 7.6, 13.2, 3.2, 1), T.m, T.d, -0.8, -0.4);
  if (dir === 'south') o += cel(C(hx, hy - 11, 1.8), BRASS[0], BRASS[1], -0.3, -0.3);
  return o;
}
function drawJanissary(dir, P, T) {
  const coat = JAN_COAT;
  const b = P.b;
  const aim = b.arrow || b.pull > 0 || b.flight;
  const hy = 26;
  let s = torso(dir === 'east' ? 'east' : dir, CX, coat, [BRASS[0], BRASS[1]]);
  const hx = dir === 'east' ? CX + 1.6 : CX;
  s += head(dir, hx, hy, 'cap', T, P.flap);
  s += borkHat(dir, hx, hy, T);
  if (dir === 'east') {
    const S1 = [CX + 2, 36], S2 = [CX - 1, 36];
    const butt = aim ? [CX - 4, 33] : [CX - 6, 46];
    const muzzle = aim ? [CX + 28, 31] : [CX + 8, 12];
    const front = aim ? [CX + 13, 32.4] : [CX + 2.6, 26];
    const back = aim ? [CX + 1, 33.6] : [CX - 3, 41];
    s += limb2(S2, back, 6, 6, 1, 4.8, coat[1]).svg;
    s += musketSvg(butt, muzzle);
    const af = limb2(S1, front, 6, 6, 1, 4.8, coat[0]);
    s += af.svg + hand(af.end) + hand(back);
    if (b.flight) s += `<circle cx="${f(muzzle[0] + 4)}" cy="${f(muzzle[1])}" r="4.2" fill="#ffd36a" stroke="#f08a2c" stroke-width="1.2"/><circle cx="${f(muzzle[0] + 11)}" cy="${f(muzzle[1] - 3)}" r="5.5" fill="#e8e4dc" opacity=".85"/>`;
    return s;
  }
  // front and back: musket on the right shoulder, or levelled toward the viewer (south) / away (north)
  const Sl = [CX - 7.5, 36], Sr = [CX + 7.5, 36];
  const butt = aim ? [CX + 7, 40] : [CX + 9, 50];
  const muzzle = aim ? [CX + 4, dir === 'south' ? 52 : 22] : [CX + 13, 10];
  s += musketSvg(butt, muzzle);
  const aR = limb2(Sr, aim ? [CX + 6, 42] : [CX + 10, 44], 6, 6, -1, 4.8, coat[0]);
  const aL = limb2(Sl, aim ? [CX + 2, dir === 'south' ? 46 : 30] : [CX - 9, 45 - P.bob * 0.3], 6, 6, 1, 4.8, coat[1]);
  s += aL.svg + aR.svg + hand(aL.end) + hand(aR.end);
  if (b.flight) s += `<circle cx="${f(muzzle[0])}" cy="${f(muzzle[1] + (dir === 'south' ? 3 : -3))}" r="4" fill="#ffd36a" stroke="#f08a2c" stroke-width="1.2"/>`;
  return s;
}

// ---------------------------------------------------------------- RIFLEMAN (Umar Mukhtar)
// A desert fighter in a cream wrapped barracan with a team-striped head cloth, a leather bandolier and a long rifle.
// Same timing as the archer: the draw frames are the aim, the flight frames the shot (flash and a puff).
const RIF_COAT = ['#e4d9bd', '#b0a27e'];
const BANDOLIER = ['#8a5a32', '#5c3a1e'];
function drawRifleman(dir, P, T) {
  const coat = RIF_COAT;
  const b = P.b;
  const aim = b.arrow || b.pull > 0 || b.flight;
  const hy = 26;
  let s = torso(dir === 'east' ? 'east' : dir, CX, coat, [BANDOLIER[0], BANDOLIER[1]]);
  // bandolier across the chest (or back), studded with cartridges
  if (dir !== 'east') {
    s += `<path d="M${CX - 7} 35 L${CX + 7} 47" stroke="${OL}" stroke-width="4.4" stroke-linecap="round"/><path d="M${CX - 7} 35 L${CX + 7} 47" stroke="${BANDOLIER[0]}" stroke-width="2.8" stroke-linecap="round"/>`;
    if (dir === 'south') for (const t of [0.25, 0.5, 0.75]) s += `<circle cx="${f(CX - 7 + 14 * t)}" cy="${f(35 + 12 * t)}" r="0.9" fill="${BRASS[0]}"/>`;
  } else {
    s += `<path d="M${CX - 3} 35 L${CX + 3} 47" stroke="${OL}" stroke-width="4" stroke-linecap="round"/><path d="M${CX - 3} 35 L${CX + 3} 47" stroke="${BANDOLIER[0]}" stroke-width="2.4" stroke-linecap="round"/>`;
  }
  const hx = dir === 'east' ? CX + 1.6 : CX;
  s += head(dir, hx, hy, 'scarf', T, P.flap);
  if (dir === 'east') {
    const S1 = [CX + 2, 36], S2 = [CX - 1, 36];
    const butt = aim ? [CX - 3, 33] : [CX - 6, 47];
    const muzzle = aim ? [CX + 30, 30.4] : [CX + 9, 10];
    const front = aim ? [CX + 14, 31.8] : [CX + 2.6, 26];
    const back = aim ? [CX + 1.4, 33.4] : [CX - 3, 41];
    s += limb2(S2, back, 6, 6, 1, 4.6, coat[1]).svg;
    s += musketSvg(butt, muzzle);
    const af = limb2(S1, front, 6, 6, 1, 4.6, coat[0]);
    s += af.svg + hand(af.end) + hand(back);
    if (b.flight) s += `<circle cx="${f(muzzle[0] + 3)}" cy="${f(muzzle[1])}" r="3.2" fill="#ffd36a" stroke="#f08a2c" stroke-width="1.1"/><circle cx="${f(muzzle[0] + 9)}" cy="${f(muzzle[1] - 2)}" r="3.6" fill="#e8e4dc" opacity=".8"/>`;
    return s;
  }
  const Sl = [CX - 7.5, 36], Sr = [CX + 7.5, 36];
  const butt = aim ? [CX + 7, 40] : [CX + 9, 51];
  const muzzle = aim ? [CX + 4, dir === 'south' ? 53 : 21] : [CX + 14, 8];
  s += musketSvg(butt, muzzle);
  const aR = limb2(Sr, aim ? [CX + 6, 42] : [CX + 10, 44], 6, 6, -1, 4.6, coat[0]);
  const aL = limb2(Sl, aim ? [CX + 2, dir === 'south' ? 46 : 30] : [CX - 9, 45 - P.bob * 0.3], 6, 6, 1, 4.6, coat[1]);
  s += aL.svg + aR.svg + hand(aL.end) + hand(aR.end);
  if (b.flight) s += `<circle cx="${f(muzzle[0])}" cy="${f(muzzle[1] + (dir === 'south' ? 3 : -3))}" r="3.4" fill="#ffd36a" stroke="#f08a2c" stroke-width="1.1"/>`;
  return s;
}

// ---------------------------------------------------------------- BOMBARD (Suleiman)
// A great bronze gun bound to a heavy timber sled, a ramrod and a pile of stone shot; it jolts back when it fires.
const BOMB_ATK = [{ rc: 0, fl: 0 }, { rc: 0, fl: 0 }, { rc: 6, fl: 1 }, { rc: 4, fl: 0.6 }, { rc: 1.5, fl: 0.25 }, { rc: 0, fl: 0 }];
function bombardPose(dir, anim, i, n) {
  if (anim === 'idle') return { rc: 0, fl: 0, bob: 0 };
  if (anim === 'walk') { const t = (2 * Math.PI * i) / n; return { rc: 0, fl: 0, bob: 0.6 * Math.abs(Math.sin(t)) }; }
  const a = BOMB_ATK[i] ?? BOMB_ATK[0];
  return { rc: a.rc, fl: a.fl, bob: 0 };
}
function bombardBody(dir, P) {
  let s = '';
  const g = MAY;
  if (dir === 'east') {
    const x0 = 16 - P.rc;
    s += cel(R(x0, g - 10, 60, 8, 2), WOOD[0], WOOD[1], 0, -1.2); // sled
    for (const x of [x0 + 8, x0 + 44]) s += cel(R(x, g - 4, 7, 4, 1), WOOD[1], '#5f3416', 0, 0);
    s += cel(PA(`M${f(x0 + 4)} ${f(g - 26)} L${f(x0 + 62)} ${f(g - 30)} L${f(x0 + 62)} ${f(g - 14)} L${f(x0 + 4)} ${f(g - 12)}Z`), BRASS[0], BRASS[1], 0, -2.4); // barrel
    s += cel(E(x0 + 63, g - 22, 3.4, 8.4), BRASS[1], '#7d5a1c', 0, 0);
    s += `<ellipse cx="${f(x0 + 63.6)}" cy="${f(g - 22)}" rx="1.8" ry="5.4" fill="#2a1e14"/>`;
    for (const x of [x0 + 18, x0 + 38]) s += `<path d="M${f(x)} ${f(g - 28)} V${f(g - 12)}" stroke="#5b5f66" stroke-width="2.4"/>`; // iron bands
    if (P.fl > 0) {
      s += `<circle cx="${f(x0 + 74)}" cy="${f(g - 32)}" r="${f(6 * P.fl + 2)}" fill="#e8e4dc" opacity="${f(0.8 * P.fl)}"/>`;
      s += `<circle cx="${f(x0 + 69)}" cy="${f(g - 22)}" r="${f(5 * P.fl + 2)}" fill="#ffd36a" stroke="#f08a2c" stroke-width="1.4" opacity="${f(Math.min(1, P.fl + 0.2))}"/>`;
    }
    return s;
  }
  const south = dir === 'south';
  const y0 = south ? -P.rc : P.rc;
  s += cel(R(30, g - 14 + y0, 36, 12, 2), WOOD[0], WOOD[1], 0, -1.2);
  if (south) {
    s += cel(R(36, g - 30 + y0, 24, 18, 3), BRASS[0], BRASS[1], -2, -1.6);
    s += cel(C(48, g - 25 + y0, 9.5), BRASS[0], BRASS[1], -1.4, -1.4);
    s += `<circle cx="48" cy="${f(g - 25 + y0)}" r="6" fill="#2a1e14"/>`;
    if (P.fl > 0) s += `<circle cx="48" cy="${f(g - 22 + y0)}" r="${f(9 * P.fl + 2)}" fill="#ffd36a" stroke="#f08a2c" stroke-width="1.4"/>`;
  } else {
    s += cel(PA(`M38 ${f(g - 12 + y0)} L41 ${f(g - 44 + y0)} L55 ${f(g - 44 + y0)} L58 ${f(g - 12 + y0)}Z`), BRASS[0], BRASS[1], -2, 0);
    s += cel(C(48, g - 14 + y0, 6), BRASS[1], '#7d5a1c', -0.6, -0.6);
    if (P.fl > 0) s += `<circle cx="48" cy="${f(g - 50 + y0)}" r="${f(8 * P.fl + 2)}" fill="#e8e4dc" opacity="${f(0.85 * P.fl)}"/>`;
  }
  return s;
}
function bombardShot(dir) {
  const pts = dir === 'east' ? [[6, 62, 4], [12.5, 63, 3.6], [9, 57.5, 3.4]] : [[14, 62, 4], [20, 63, 3.6], [17, 57.5, 3.4]];
  return pts.map(([x, y, r]) => cel(C(x, y, r), MROCK[0], MROCK[1], -1, -1)).join('');
}
function drawBombard(dir, P, T) {
  const shadow = `<ellipse cx="48" cy="${MAY + 1}" rx="38" ry="4.2" fill="#1b2a10" opacity=".3"/>`;
  const pennant = limb([[dir === 'east' ? 20 : 66, MAY - 10], [dir === 'east' ? 20 : 66, MAY - 34]], 1.4, WOOD[0]) + cel(PA(`M${dir === 'east' ? 21 : 67} ${MAY - 34} l10 3 l-10 3Z`), T.m, T.d, -0.6, -0.4);
  return shadow + `<g transform="translate(0 ${f(-P.bob)})">${pennant}${bombardBody(dir, P)}${bombardShot(dir)}</g>`;
}
function bombardDie(dir, i, T) {
  const fr = DIE_FR[i];
  const e = Math.min(fr, 1);
  const body = bombardBody(dir, { rc: 0, fl: 0 });
  const shadow = `<ellipse cx="48" cy="${f(MAY + 1)}" rx="${f(38 + 4 * e)}" ry="4.4" fill="#1b2a10" opacity=".3"/>`;
  void T;
  return shadow + `<g opacity="${f(Math.max(0.4, 1 - 0.5 * Math.max(0, e - 0.5)))}" transform="rotate(${f(-14 * e)} 48 ${MAY}) translate(0 ${f(4 * e)})">${body}</g>` + bombardShot(dir);
}

// ---------------------------------------------------------------- YURT TRAIN (Alp Arslan)
// A packed Citadel on the road: a white felt yurt on a big two-wheeled cart with a yoke pole, a team band round the felt.
const FELT = ['#f1ead8', '#c8bc9c'];
function yurtPose(dir, anim, i, n) {
  if (anim === 'walk') { const t = (2 * Math.PI * i) / n; return { spin: t, bob: 0.7 * Math.abs(Math.sin(t)) }; }
  return { spin: 0, bob: 0 };
}
function wheel(cx, cy, r, spin) {
  let o = cel(C(cx, cy, r), WOOD[0], WOOD[1], -1, -1);
  o += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r - 2.4)}" fill="#6b4a2a"/>`;
  for (let k = 0; k < 4; k++) {
    const a = spin + (k * Math.PI) / 4;
    o += `<path d="M${f(cx - Math.cos(a) * (r - 2.4))} ${f(cy - Math.sin(a) * (r - 2.4))} L${f(cx + Math.cos(a) * (r - 2.4))} ${f(cy + Math.sin(a) * (r - 2.4))}" stroke="${WOOD[0]}" stroke-width="1.6"/>`;
  }
  return o + cel(C(cx, cy, 2), WOOD[1], '#5f3416', 0, 0);
}
function yurtBody(dir, P, T) {
  const g = MAY;
  let s = '';
  if (dir === 'east') {
    s += limb([[62, g - 14], [88, g - 10]], 2, WOOD[1]); // yoke pole
    s += cel(R(14, g - 20, 52, 7, 2), WOOD[0], WOOD[1], 0, -1); // cart bed
    s += cel(PA(`M16 ${g - 20} V${g - 36} Q40 ${g - 62} 64 ${g - 36} V${g - 20}Z`), FELT[0], FELT[1], -2.6, -1.6); // felt dome
    s += `<path d="M16 ${g - 36} Q40 ${g - 44} 64 ${g - 36}" stroke="${FELT[1]}" stroke-width="1.2" fill="none"/>`;
    s += cel(R(16, g - 31, 48, 4, 1), T.m, T.d, -0.6, -0.4); // team band
    s += cel(R(35, g - 56, 10, 4, 1.5), WOOD[0], WOOD[1], -0.4, 0); // crown
    s += wheel(26, g - 9, 9, P.spin) + wheel(54, g - 9, 9, P.spin);
    return s;
  }
  const south = dir === 'south';
  s += cel(R(22, g - 20, 52, 8, 2), WOOD[0], WOOD[1], 0, -1);
  s += cel(PA(`M24 ${g - 20} V${g - 34} Q48 ${g - 62} 72 ${g - 34} V${g - 20}Z`), FELT[0], FELT[1], -2.6, -1.6);
  s += cel(R(24, g - 30, 48, 4, 1), T.m, T.d, -0.6, -0.4);
  s += cel(R(43, g - 56, 10, 4, 1.5), WOOD[0], WOOD[1], -0.4, 0);
  if (south) {
    s += cel(PA(`M42 ${g - 20} V${g - 32} Q48 ${g - 36} 54 ${g - 32} V${g - 20}Z`), '#b0472e', '#7a2c1a', -0.6, 0); // painted door
    s += limb([[48, g - 12], [48, g + 2]], 2, WOOD[1]);
  }
  s += wheel(20, g - 10, 8, P.spin) + wheel(76, g - 10, 8, P.spin);
  return s;
}
function drawYurt(dir, P, T) {
  const shadow = `<ellipse cx="48" cy="${MAY + 1}" rx="38" ry="4.2" fill="#1b2a10" opacity=".3"/>`;
  return shadow + `<g transform="translate(0 ${f(-P.bob)})">${yurtBody(dir, P, T)}</g>`;
}
function yurtDie(dir, i, T) {
  const e = Math.min(DIE_FR[i], 1);
  const shadow = `<ellipse cx="48" cy="${f(MAY + 1)}" rx="${f(38 + 4 * e)}" ry="4.4" fill="#1b2a10" opacity=".3"/>`;
  return shadow + `<g opacity="${f(Math.max(0.35, 1 - 0.6 * Math.max(0, e - 0.4)))}" transform="rotate(${f(-16 * e)} 48 ${MAY}) translate(0 ${f(5 * e)})">${yurtBody(dir, { spin: 0, bob: 0 }, T)}</g>`;
}

// ---------------------------------------------------------------- TRADE CARAVAN (Harun al-Rashid)
// A sand-coloured camel under a team-striped blanket and bulging packs, led at a steady walk; legs swing in pairs.
const CAMEL = ['#d2a868', '#a07a3c'];
function traderPose(dir, anim, i, n) {
  if (anim === 'walk') { const t = (2 * Math.PI * i) / n; return { ph: t, bob: 0.9 * Math.abs(Math.sin(t)) }; }
  return { ph: 0, bob: 0 };
}
function traderBody(dir, P, T) {
  const g = MAY;
  let s = '';
  if (dir === 'east') {
    const sw = (k) => Math.sin(P.ph + k) * 4;
    for (const [x, k] of [[34, 0], [56, Math.PI], [40, Math.PI], [62, 0]]) s += cel(R(x, g - 22 + Math.abs(sw(k)) * 0.2, 5, 22 - Math.abs(sw(k)) * 0.2, 2), CAMEL[1], '#6e5126', 0, 0) + '';
    s += cel(E(50, g - 30, 24, 10), CAMEL[0], CAMEL[1], -1.6, -1.4); // body
    s += cel(C(46, g - 42, 7), CAMEL[0], CAMEL[1], -1.4, -1.4); // hump
    s += cel(PA(`M68 ${g - 34} Q76 ${g - 50} 80 ${g - 52} L84 ${g - 48} Q78 ${g - 40} 72 ${g - 28}Z`), CAMEL[0], CAMEL[1], -1, -0.8); // neck
    s += cel(E(84, g - 50, 6, 3.6, 12), CAMEL[0], CAMEL[1], -0.6, -0.6) + `<circle cx="86" cy="${g - 51}" r="0.9" fill="#2a1e14"/>`;
    s += cel(R(38, g - 38, 22, 7, 2), T.m, T.d, -1, -0.6); // team blanket
    s += cel(R(32, g - 36, 7, 12, 3), '#c89a5a', '#8a6534', -0.8, 0) + cel(R(58, g - 36, 7, 12, 3), SACK[0], SACK[1], -0.8, 0); // packs
    s += `<path d="M26 ${g - 32} Q22 ${g - 26} 25 ${g - 18}" stroke="${CAMEL[1]}" stroke-width="2" fill="none"/>`; // tail
    return s;
  }
  const south = dir === 'south';
  const sw = Math.sin(P.ph) * 3;
  s += cel(R(36, g - 20 + Math.max(0, sw) * 0.3, 7, 20, 2), CAMEL[1], '#6e5126', 0, 0) + cel(R(53, g - 20 + Math.max(0, -sw) * 0.3, 7, 20, 2), CAMEL[1], '#6e5126', 0, 0);
  s += cel(E(48, g - 32, 18, 14), CAMEL[0], CAMEL[1], -1.6, -1.4);
  s += cel(C(48, g - 46, 7), CAMEL[0], CAMEL[1], -1.4, -1.4);
  s += cel(R(34, g - 42, 28, 8, 2), T.m, T.d, -1, -0.6);
  s += cel(R(28, g - 38, 8, 14, 3), '#c89a5a', '#8a6534', -0.8, 0) + cel(R(60, g - 38, 8, 14, 3), SACK[0], SACK[1], -0.8, 0);
  if (south) { s += cel(E(48, g - 52, 5.2, 7), CAMEL[0], CAMEL[1], -0.6, -0.6) + `<circle cx="46" cy="${g - 54}" r="0.9" fill="#2a1e14"/><circle cx="50.4" cy="${g - 54}" r="0.9" fill="#2a1e14"/>`; }
  return s;
}
function drawTrader(dir, P, T) {
  const shadow = `<ellipse cx="48" cy="${MAY + 1}" rx="28" ry="3.6" fill="#1b2a10" opacity=".3"/>`;
  return shadow + `<g transform="translate(0 ${f(-P.bob)})">${traderBody(dir, P, T)}</g>`;
}
function traderDie(dir, i, T) {
  const e = Math.min(DIE_FR[i], 1);
  const shadow = `<ellipse cx="48" cy="${f(MAY + 1)}" rx="${f(28 + 4 * e)}" ry="3.8" fill="#1b2a10" opacity=".3"/>`;
  return shadow + `<g opacity="${f(Math.max(0.35, 1 - 0.6 * Math.max(0, e - 0.4)))}" transform="rotate(${f(-18 * e)} 48 ${MAY}) translate(0 ${f(4 * e)})">${traderBody(dir, { ph: 0, bob: 0 }, T)}</g>`;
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
// the weapon a cavalry rider holds: the lance, or a bow for the mounted archer (swapped in by cavalryKit while it draws)
let CAV_WEAPON = (G, ang, T, flap) => lanceSvg(G, ang, T, flap);
let CAV_SWOOSH = true;
// a recurve bow held upright at the grip, its belly toward where the lance would point (the facing), string straight behind
function bowHeldSvg(G, ang) {
  const fx = Math.cos((ang * Math.PI) / 180) >= 0 ? 1 : -1;
  const d = [fx, 0];
  const n = [0, 1];
  const t1 = add(G, n, 11), t2 = add(G, n, -11), belly = add(G, d, 7);
  const k1 = add(add(G, n, 13), d, -2), k2 = add(add(G, n, -13), d, -2);
  const wood = `M${f(k1[0])} ${f(k1[1])} Q${f(t1[0])} ${f(t1[1])} ${f(belly[0])} ${f(belly[1])} Q${f(t2[0])} ${f(t2[1])} ${f(k2[0])} ${f(k2[1])}`;
  return `<path d="${wood}" fill="none" stroke="${OL}" stroke-width="${3 + OW * 2}" stroke-linecap="round"/><path d="${wood}" fill="none" stroke="${WOOD[0]}" stroke-width="3" stroke-linecap="round"/><path d="M${f(k1[0])} ${f(k1[1])} L${f(k2[0])} ${f(k2[1])}" stroke="${OL}" stroke-width="1"/>`;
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
  const l = limb2(hip, foot, 8.4, 8.4, signK, w, shade ? HORSE[1] : HORSE[0]);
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
    if (P.lance.sw && CAV_SWOOSH) s += swoosh(add(G, [0, 0]), 8, -70, 70, 2.4);
    s += CAV_WEAPON(G, P.lance.ang, T, P.flap);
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
    s += ar.svg + CAV_WEAPON(G, lanceAng, T, P.flap) + hand(ar.end);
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
  s += ar.svg + CAV_WEAPON(G, lanceAng, T, P.flap) + hand(ar.end);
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

// ---------------------------------------------------------------- KNIGHT (heavy Mamluk-style cavalry)
// Drawn in cavalry-local coordinates (CCX, CG) and scaled by KS into a 120x84 frame, anchored at the hooves.
// Differences from cavalry: bigger horse (x1.25), team caparison with scalloped hem, steel chamfron,
// lamellar rider, a longer lance with a team pennon.
const KW = 120;
const KH = 84;
const KAX = 60;
const KAY = 76;
const KS = 1.1;
const KN_ATK = [{ ang: -44 }, { ang: -26 }, { ang: -8 }, { ang: -6 }, { ang: -28 }, { ang: -58 }];
function knightPose(dir, anim, i, n) {
  const P = cavPose(dir, anim, i, n);
  if (anim === 'attack') P.lance = { ang: KN_ATK[i].ang, g: CAV_ATK[i].g, sw: i === 2 };
  else P.lance = { ang: -62 + (P.lance.ang + 80), g: P.lance.g, sw: false };
  return P;
}
function knightLance(G, ang, T, flap = 0) {
  const d = dirv(ang);
  const n = [-d[1], d[0]];
  const pt = (p) => `${f(p[0])} ${f(p[1])}`;
  const tipBase = add(G, d, 34);
  const tip = add(G, d, 40);
  let s = limb([add(G, d, -18), tipBase], 3.2, WOOD[0]);
  const a = add(G, d, 31);
  const pennon = [a, add(add(a, d, -2), n, 5.5), add(add(a, d, -15), n, 6.5 + flap * 0.5), add(add(a, d, -18), n, 3), add(add(a, d, -14), n, 0.5), add(G, d, 24)];
  s += cel(PA(`M${pennon.map(pt).join(' L')}Z`), T.m, T.d, -0.6, -0.8);
  s += cel(PA(`M${pt(add(tipBase, n, 3.2))} L${pt(tip)} L${pt(add(tipBase, n, -3.2))}Z`), METAL[0], METAL[1], -0.4, -0.4);
  s += shine(...add(tipBase, d, 3), 1.8, 0.7, ang, 0.9);
  return s;
}
function knightRider(dir, rx, seat, P, T) {
  // lamellar cuirass (horizontal plate bands), pauldrons, mail sleeves; kettle helm via head('cap')
  let s = '';
  if (dir === 'east') {
    s += cel(R(rx - 6, seat - 14, 12.4, 14, 4.2), METAL[0], METAL[1], -2.6, -0.6);
    for (const y of [seat - 10.5, seat - 7.2]) s += `<path d="M${f(rx - 5.6)} ${f(y)} H${f(rx + 5.8)}" stroke="${METAL[1]}" stroke-width="0.9" opacity=".9"/>`;
    s += cel(C(rx + 1.2, seat - 13, 3.4), METAL[0], METAL[1], -0.6, -0.6);
    s += cel(R(rx - 6.2, seat - 5.4, 12.6, 3.2, 1.2), LEATH[0], LEATH[1], 0, -0.8);
  } else {
    s += cel(R(rx - 7, seat - 14, 14, 14, 4.6), METAL[0], METAL[1], -2.6, -0.6);
    for (const y of [seat - 10.5, seat - 7.2]) s += `<path d="M${f(rx - 6.4)} ${f(y)} H${f(rx + 6.4)}" stroke="${METAL[1]}" stroke-width="0.9" opacity=".9"/>`;
    s += cel(C(rx - 6.4, seat - 12.6, 3.2), METAL[0], METAL[1], -0.6, -0.6) + cel(C(rx + 6.4, seat - 12.6, 3.2), METAL[0], METAL[1], -0.6, -0.6);
    s += cel(R(rx - 7.2, seat - 5.4, 14.4, 3.2, 1.2), LEATH[0], LEATH[1], 0, -0.8);
  }
  void P;
  void T;
  return s;
}
function drawKnight(dir, P, T) {
  const cx = CCX;
  const th = P.th;
  const bob = P.bob;
  const lg = P.legs;
  const stretch = lg === 'stretch';
  const phs = [0, 0.25, 0.5, 0.75];
  const leg = (k, hipx) => {
    let x;
    let lift;
    if (stretch) {
      x = k % 2 === 0 ? (hipx > cx ? 9 : -9) : hipx > cx ? 3 : -3;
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
  const CAP_TRIM = CREAM;
  const sh = `<ellipse cx="${KAX}" cy="${KAY + 0.8}" rx="32" ry="4.8" fill="#1b2a10" opacity=".3"/>`;
  let s = '';
  if (dir === 'east') {
    const hipY = 56 - bob;
    const hind = [cx - 14, hipY];
    const fore = [cx + 13, hipY];
    const lf = [leg(0, hind[0]), leg(1, fore[0]), leg(2, hind[0]), leg(3, fore[0])];
    const foot = (hip, l) => [hip[0] + l[0], CG - l[1]];
    s += horseLeg(hind, foot(hind, lf[2]), 1, true, 6.6);
    s += horseLeg(fore, foot(fore, lf[3]), -1, true, 6.6);
    const tx = cx - 21;
    const ty = 44 - bob;
    s += `<path d="M${tx} ${ty} Q${tx - 13} ${ty - 1 + P.flap * 0.4} ${tx - 13 + P.flap} ${ty + 16}" fill="none" stroke="${OL}" stroke-width="${7.4 + OW * 2}" stroke-linecap="round"/>`;
    s += `<path d="M${tx} ${ty} Q${tx - 13} ${ty - 1 + P.flap * 0.4} ${tx - 13 + P.flap} ${ty + 16}" fill="none" stroke="${MANE[0]}" stroke-width="7.4" stroke-linecap="round"/>`;
    const nk = [cx + 10, 44 - bob];
    const hd = [cx + 30, 27 - bob + P.headBob * 0.6];
    s += limb([[cx + 17, 23 - bob + P.headBob * 0.4], [cx + 7, 40 - bob]], 6.4, MANE[0]);
    s += limb([nk, [cx + 22, 32 - bob + P.headBob * 0.3]], 13.6, HORSE[0]);
    s += cel(E(cx, 49 - bob, 22.5, 11.4), HORSE[0], HORSE[1], -2.4, -3.4);
    // head with steel chamfron
    s += cel(E(hd[0], hd[1], 11, 6.2, 32), HORSE[0], HORSE[1], -1.4, -1.6);
    s += cel(E(hd[0] + 3.4, hd[1] + 1, 6.2, 4.6, 32), METAL[0], METAL[1], -0.8, -0.9);
    s += cel(E(hd[0] + 7.2, hd[1] + 4, 4.4, 3.4, 32), '#f1c9a0', '#cf9e74', -0.6, -0.8);
    s += cel(PA(`M${f(hd[0] - 5)} ${f(hd[1] - 3)} L${f(hd[0] - 6.8)} ${f(hd[1] - 10.4)} L${f(hd[0] - 1.4)} ${f(hd[1] - 5)}Z`), HORSE[0], HORSE[1], -0.5, -0.6);
    s += dot(hd[0] - 1.8, hd[1] - 1.4, 1.3);
    s += horseLeg(hind, foot(hind, lf[0]), 1, false, 6.6);
    s += horseLeg(fore, foot(fore, lf[1]), -1, false, 6.6);
    // caparison: team cloth over the barrel with a scalloped hem and gold trim
    const capY = 40.5 - bob;
    const capB = 57.5 - bob;
    s += cel(
      PA(`M${cx - 16} ${capY} H${cx + 13} L${cx + 14} ${capB} Q${cx + 10} ${capB + 4} ${cx + 6} ${capB} Q${cx + 2} ${capB + 4} ${cx - 2} ${capB} Q${cx - 6} ${capB + 4} ${cx - 10} ${capB} Q${cx - 13} ${capB + 3} ${cx - 16} ${capB - 1}Z`),
      T.m,
      T.d,
      -2.6,
      -1,
    );
    s += `<path d="M${cx - 15} ${capY + 1.4} H${cx + 13}" stroke="${CAP_TRIM[0]}" stroke-width="1.6"/>`;
    s += `<path d="M${cx - 8} ${capY + 6} v5 M${cx} ${capY + 6} v5 M${cx + 8} ${capY + 6} v5" stroke="${T.d}" stroke-width="1" opacity=".8"/>`;
    // rider
    const seat = 42 - bob;
    const rx = cx - 1 + P.lunge * 0.4;
    const rl = limb2([rx - 1, seat - 1], [rx + 4, seat + 12], 6.6, 6.6, -1, 5.2, '#5d4229');
    s += rl.svg + cel(E(rl.end[0] + 1.4, rl.end[1] + 0.2, 4.2, 2.8), '#6a4125', BOOT, -0.4, -0.8);
    s += knightRider('east', rx, seat + 1, P, T);
    s += head('east', rx + 1.8, seat - 18.5, 'cap', T, P.flap);
    const Sh = [rx + 1.5, seat - 11.5];
    const G = add(Sh, P.lance.g);
    const arm = limb2(Sh, G, 6.4, 6.4, 1, 5, METAL[1]);
    s += arm.svg;
    if (P.lance.sw) s += swoosh(G, 9, -70, 70, 2.4);
    s += knightLance(G, P.lance.ang, T, P.flap);
    s += hand(arm.end);
    return sh + `<g transform="translate(${KAX} ${KAY}) scale(${KS}) rotate(${f(P.tilt)}) translate(${-cx + P.lunge} ${-CG})">${s}</g>`;
  }
  if (dir === 'south') {
    const lift = (k) => {
      if (Array.isArray(lg) || stretch) return 0;
      const a = th - (k ? 0.5 : 0) * 2 * Math.PI;
      return 5 * Math.max(0, Math.cos(a));
    };
    const stepY = (k) => (Array.isArray(lg) || stretch ? 0 : 3 * Math.sin(th - (k ? 0.5 : 0) * 2 * Math.PI));
    s += horseLeg([cx - 9, 58 - bob], [cx - 10, CG - 2 - lift(1) * 0.6 - stepY(1) * 0.3], 1, true, 6);
    s += horseLeg([cx + 9, 58 - bob], [cx + 10, CG - 2 - lift(0) * 0.6 - stepY(0) * 0.3], -1, true, 6);
    // caparison sides hang down either flank
    s += cel(R(cx - 21, 42 - bob, 10, 17, 3), T.m, T.d, -2, -1) + cel(R(cx + 11, 42 - bob, 10, 17, 3), T.m, T.d, -2, -1);
    s += `<path d="M${cx - 21} ${58 - bob} h10 M${cx + 11} ${58 - bob} h10" stroke="${CREAM[0]}" stroke-width="1.4"/>`;
    const seat = 40 - bob;
    s += knightRider('south', cx, seat, P, T);
    s += head('south', cx, seat - 19, 'cap', T, P.flap);
    s += cel(E(cx, 53 - bob, 16.5, 12.8), HORSE[0], HORSE[1], -3, -3.4);
    s += cel(E(cx, 53 - bob, 16, 3.4), METAL[0], METAL[1], 0, -2.6);
    for (const sx of [-1, 1]) {
      const rl = limb([[cx + sx * 6, seat - 1], [cx + sx * 16, 57 - bob]], 5.2, '#5d4229');
      s += rl + cel(E(cx + sx * 16.4, 58.4 - bob, 3.9, 3), '#6a4125', BOOT, -0.4, -0.8);
    }
    s += horseLeg([cx - 7, 59 - bob], [cx - 8, CG + stepY(0) * 0.5 - lift(0)], 1, false, 6.8);
    s += horseLeg([cx + 7, 59 - bob], [cx + 8, CG + stepY(1) * 0.5 - lift(1)], -1, false, 6.8);
    const hy = 35 - bob + P.headBob * 0.5;
    s += limb([[cx, 50 - bob], [cx, hy]], 13.6, HORSE[0]);
    s += cel(PA(`M${cx - 4.6} ${hy - 6} L${cx - 6.6} ${hy - 14} L${cx - 0.8} ${hy - 8}Z`), HORSE[0], HORSE[1], -0.4, -0.4);
    s += cel(PA(`M${cx + 4.6} ${hy - 6} L${cx + 6.6} ${hy - 14} L${cx + 0.8} ${hy - 8}Z`), HORSE[1], HORSE[1], 0, 0);
    s += cel(E(cx, hy + 1, 7.4, 9.6, 0), HORSE[0], HORSE[1], -1.4, -1.6);
    // steel chamfron over the forehead
    s += cel(PA(`M${cx - 6} ${hy - 1} Q${cx} ${hy - 6} ${cx + 6} ${hy - 1} L${cx + 4.4} ${hy + 5} L${cx - 4.4} ${hy + 5}Z`), METAL[0], METAL[1], -0.8, -0.8);
    s += cel(E(cx, hy + 7.8, 5, 3.6), '#f1c9a0', '#cf9e74', -0.6, -0.8);
    s += dot(cx - 1.8, hy + 7.8, 0.8) + dot(cx + 1.8, hy + 7.8, 0.8);
    s += dot(cx - 4.4, hy - 0.5, 1.3) + dot(cx + 4.4, hy - 0.5, 1.3);
    // lance arm (right) and shield-less left hand on the reins
    const Sr = [cx + 6.5, seat - 12];
    const G = add(Sr, [P.lance.g[0] * 0.35 + 3, P.lance.g[1] - 1]);
    const lanceAng = anglePhase(P.lance.ang, 'south');
    const ar = limb2(Sr, G, 6.4, 6.4, -1, 5, METAL[1]);
    s += ar.svg + knightLance(G, lanceAng, T, P.flap) + hand(ar.end);
    const Sl = [cx - 6.5, seat - 12];
    const al = limb2(Sl, [cx - 7, seat + 2], 6.4, 6.4, 1, 5, T.m);
    s += al.svg + hand(al.end);
    return sh + `<g transform="translate(${KAX} ${KAY}) scale(${KS}) rotate(${f(P.tilt * 0.3)}) translate(${-cx} ${-CG})">${s}</g>`;
  }
  // north (back view)
  const lift = (k) => {
    if (Array.isArray(lg) || stretch) return 0;
    const a = th - (k ? 0.5 : 0) * 2 * Math.PI;
    return 5 * Math.max(0, Math.cos(a));
  };
  const stepY = (k) => (Array.isArray(lg) || stretch ? 0 : -3 * Math.sin(th - (k ? 0.5 : 0) * 2 * Math.PI));
  s += horseLeg([cx - 9, 58 - bob], [cx - 9, CG + stepY(0) * 0.5 - lift(0)], 1, false, 6.8);
  s += horseLeg([cx + 9, 58 - bob], [cx + 9, CG + stepY(1) * 0.5 - lift(1)], -1, false, 6.8);
  s += cel(E(cx, 52 - bob, 17.5, 13.6), HORSE[0], HORSE[1], -3, -3.4);
  s += cel(R(cx - 16, 40 - bob, 32, 9, 3), T.m, T.d, -3, -1);
  s += `<path d="M${cx - 15} ${44 - bob} H${cx + 15}" stroke="${CREAM[0]}" stroke-width="1.4"/>`;
  const tl = `M${cx} ${47 - bob} Q${cx + P.flap * 0.3} ${59 - bob} ${cx + P.flap * 0.6} ${68 - bob * 0.3}`;
  s += `<path d="${tl}" fill="none" stroke="${OL}" stroke-width="${8 + OW * 2}" stroke-linecap="round"/><path d="${tl}" fill="none" stroke="${MANE[0]}" stroke-width="8" stroke-linecap="round"/>`;
  const seat = 41 - bob;
  for (const sx of [-1, 1]) {
    s += limb([[cx + sx * 6, seat - 1], [cx + sx * 16, 57 - bob]], 5.2, '#5d4229');
    s += cel(E(cx + sx * 16.4, 58.4 - bob, 3.9, 3), '#6a4125', BOOT, -0.4, -0.8);
  }
  s += knightRider('north', cx, seat, P, T);
  s += head('north', cx, seat - 19, 'cap', T, P.flap);
  const Sr = [cx + 6.5, seat - 12];
  const G = add(Sr, [P.lance.g[0] * 0.35 + 3, P.lance.g[1] - 1]);
  const lanceAng = anglePhase(P.lance.ang, 'north');
  const ar = limb2(Sr, G, 6.4, 6.4, -1, 5, METAL[1]);
  s += ar.svg + knightLance(G, lanceAng, T, P.flap) + hand(ar.end);
  const Sl = [cx - 6.5, seat - 12];
  const al = limb2(Sl, [cx - 8, seat + 1], 6.4, 6.4, 1, 5, T.m);
  s += al.svg + hand(al.end);
  return sh + `<g transform="translate(${KAX} ${KAY}) scale(${KS}) rotate(${f(P.tilt * 0.3)}) translate(${-cx} ${-CG})">${s}</g>`;
}

// ---------------------------------------------------------------- BOAT (transport dhow)
// Anchor = waterline centre (BAX, BAY). Hull sits in the water; the lateen sail and pennant use the team colour.
const BW = 96;
const BH = 64;
const BAX = 48;
const BAY = 46;
const WATER = ['#e9fbff', '#7fc3d9'];
function boatPose(dir, anim, i, n) {
  const P = { roll: 0, bob: 0, dip: [0, 0, 0], wake: 0.3, flap: 0 };
  if (anim === 'walk') {
    const t = (2 * Math.PI * i) / n;
    P.roll = 2.8 * Math.sin(t);
    P.bob = 0.9 * Math.sin(2 * t);
    P.dip = [0, 1, 2].map((k) => (1 + Math.sin(t + (k * 2 * Math.PI) / 3)) / 2); // staggered oar strokes
    P.wake = 0.5 + 0.5 * Math.sin(t);
    P.flap = 2 * Math.sin(t);
  } else if (anim === 'attack') {
    // boats do not fight: a gentle bob only
    const a = Math.sin((2 * Math.PI * i) / 6);
    P.roll = 1.2 * a;
    P.bob = 0.7 * a;
    P.dip = [0.3, 0.3, 0.3];
    P.wake = 0.4;
    P.flap = 1.5 * a;
  } else {
    P.bob = i * 0.4;
    P.roll = i ? 0.5 : -0.5;
    P.flap = i ? 1.2 : -0.8;
  }
  return P;
}
function boatOars(xs, side, P, T) {
  void T;
  let s = '';
  xs.forEach(([x, y0], k) => {
    const d = P.dip[k];
    const end = [x + side[k] * (3 + 2 * d), y0 + 6 + 11 * d];
    s += limb([[x, y0], end], 1.6, WOOD[1]);
    s += cel(E(end[0], end[1], 3, 1.5, side[k] * -20), WOOD[0], WOOD[1], -0.5, -0.5);
  });
  return s;
}
function boatEast(P, T) {
  const hull = 'M10 28 H84 L95 14 L87 41 Q81 51 68 51 H26 Q14 51 10 40 Z';
  const cid = 'bh' + uid++;
  let s = cel(PA(hull), WOOD[0], WOOD[1], -1.6, -1.2);
  s += `<clipPath id="${cid}"><path d="${hull}"/></clipPath><g clip-path="url(#${cid})"><path d="M8 35 H92 M8 43 H92" stroke="${WOOD[1]}" stroke-width="1" opacity=".8"/></g>`;
  s += cel(R(10, 26, 76, 4, 1.4), WOOD[0], WOOD[1], -0.8, -0.8);
  // stern cabin
  s += cel(R(11, 17, 17, 10, 1.6), CREAM[0], CREAM[1], -1.2, -1);
  s += `<rect x="16" y="20.5" width="5" height="3.4" rx="0.8" fill="#3f2a1c"/>`;
  // mast, yard and lateen sail (team colour)
  s += limb([[46, 27], [46, 4]], 2, WOOD[1]);
  s += cel(PA('M46 5 L13 17 L46 27Z'), T.m, T.d, -1.4, -1);
  s += `<path d="M46 13 L30 22" stroke="${T.d}" stroke-width="1" opacity=".8"/>`;
  s += limb([[46, 5], [13, 17]], 1.6, WOOD[0]);
  s += cel(PA(`M46 4 L57 ${f(6 + P.flap * 0.4)} L46 9Z`), T.m, T.d, -0.8, -0.6);
  s += boatOars([[34, 30], [48, 30], [62, 30]], [-1, -1, -1], P, T);
  return s;
}
function boatSouth(P, T) {
  // bow toward the camera: narrow hull, sail billowing in front of the mast
  const hull = 'M29 29 H67 L63 42 Q58 52 48 52 Q38 52 33 42 Z';
  let s = cel(PA(hull), WOOD[0], WOOD[1], -1.6, -1.2);
  s += `<path d="M31 37 H65" stroke="${WOOD[1]}" stroke-width="1" opacity=".8"/>`;
  s += cel(R(27, 26, 42, 4, 1.4), WOOD[0], WOOD[1], -0.8, -0.8);
  s += limb([[48, 28], [48, 5]], 2, WOOD[1]);
  s += cel(PA('M48 6 L31 25 Q48 30 65 25Z'), T.m, T.d, -1.4, -1);
  s += `<path d="M48 12 Q44 20 40 24" stroke="${T.d}" stroke-width="1" fill="none" opacity=".8"/>`;
  s += cel(PA(`M48 5 L57 ${f(7 + P.flap * 0.3)} L48 9Z`), T.m, T.d, -0.6, -0.5);
  s += boatOars([[29, 31], [67, 31]], [-1, 1], P, T);
  return s;
}
function boatNorth(P, T) {
  // stern toward the camera: transom, stern cabin and lantern, sail seen from behind
  let s = limb([[48, 28], [48, 5]], 2, WOOD[1]);
  s += cel(PA('M48 6 L30 24 L66 24Z'), T.m, T.d, -1.4, -1);
  s += cel(PA(`M48 4 L40 ${f(6 + P.flap * 0.3)} L48 9Z`), T.m, T.d, -0.6, -0.5);
  const hull = 'M25 29 H71 L74 41 Q72 52 60 52 H36 Q24 52 22 41 Z';
  s += cel(PA(hull), WOOD[0], WOOD[1], -1.6, -1.2);
  s += `<path d="M24 37 H72" stroke="${WOOD[1]}" stroke-width="1" opacity=".8"/>`;
  s += cel(R(33, 19, 30, 10, 2), CREAM[0], CREAM[1], -1.2, -1);
  s += `<rect x="40" y="22" width="4" height="4" rx="0.8" fill="${NUG[0]}" stroke="${OL}" stroke-width="0.8"/>`;
  s += cel(R(27, 27, 42, 4, 1.4), WOOD[0], WOOD[1], -0.8, -0.8);
  s += boatOars([[29, 31], [67, 31]], [-1, 1], P, T);
  return s;
}
const boatBody = (dir, P, T) => (dir === 'east' ? boatEast(P, T) : dir === 'south' ? boatSouth(P, T) : boatNorth(P, T));
// water in front of the hull: a wave line across the waterline
const boatWaves = () =>
  `<path d="M2 48 Q10 45.6 18 48 T34 48 T50 48 T66 48 T82 48 T94 48" fill="none" stroke="${WATER[0]}" stroke-width="1.4" stroke-linecap="round" opacity=".9"/>` +
  `<path d="M14 51 Q20 49.6 26 51 M70 51 Q76 49.6 82 51" fill="none" stroke="${WATER[1]}" stroke-width="1" stroke-linecap="round" opacity=".8"/>`;
function drawBoat(dir, P, T) {
  const shadow = `<ellipse cx="${BAX}" cy="${BAY + 1.2}" rx="34" ry="4" fill="#1b2a10" opacity=".25"/>`;
  const ring = `<ellipse cx="${BAX}" cy="${BAY + 1}" rx="${f(40 + 2 * P.wake)}" ry="4.2" fill="none" stroke="#ffffff" stroke-width="1.2" opacity="${f(0.35 + 0.4 * P.wake)}"/>`;
  const hull = `<g transform="translate(0 ${f(-P.bob)}) rotate(${f(P.roll)} ${BAX} ${BAY})">${boatBody(dir, P, T)}</g>`;
  return shadow + ring + hull + boatWaves();
}
function boatDie(dir, i, T) {
  // sinking: list to one side, slide under the waterline (clipped), fade, bubbles at the surface
  const e = Math.min(DIE_FR[i], 1);
  const P = boatPose(dir, 'idle', 0, 2);
  const cid = 'bd' + uid++;
  const rot = dir === 'east' ? -12 * e : (dir === 'south' ? 9 : -9) * e;
  const sink = 10 * e;
  let s = `<ellipse cx="${BAX}" cy="${BAY + 1}" rx="${f(40 + 8 * e)}" ry="${f(4.2 + 1.2 * e)}" fill="none" stroke="#ffffff" stroke-width="1.2" opacity="${f(0.75 - 0.3 * e)}"/>`;
  s += `<clipPath id="${cid}"><rect x="0" y="0" width="${BW}" height="${f(BAY + 5 - 16 * e)}"/></clipPath>`;
  s += `<g clip-path="url(#${cid})"><g opacity="${f(1 - 0.8 * e)}"><g transform="translate(0 ${f(sink)}) rotate(${f(rot)} ${BAX} ${BAY})">${boatBody(dir, P, T)}</g></g></g>`;
  if (i >= 1) {
    for (const [bx, r] of [[BAX - 12, 1.6], [BAX + 4, 1.2], [BAX + 14, 1.8]]) {
      const by = BAY - 1 - 3 * i;
      s += `<circle cx="${bx}" cy="${f(by)}" r="${r}" fill="${WATER[0]}" stroke="${WATER[1]}" stroke-width="0.7" opacity="${f(0.9 - 0.12 * i)}"/>`;
    }
  }
  s += boatWaves();
  return s;
}

// ---------------------------------------------------------------- MANGONEL (wheeled siege catapult + crew)
// 96x72 frame, anchor at the ground line under the axle (48, 64). East = side view; south = front, north = back.
// Arm pivots at PIV; angles are screen degrees (0 = right, -90 = up). Front views foreshorten the arm's x only.
const MROCK = ['#b9ad98', '#82765f'];
const MW = 96;
const MH = 72;
const MAY = 64;
const M_PIV = { east: [44, 32], front: [48, 30] };
const M_ARM = 24;
const M_FLIGHT = { east: [82, 9], front: [62, 8] };
// attack: 0-3 wind up (sling loaded), 4 release (stone leaves the sling), 5 arm stops, stone in flight
const MATK = [
  { arm: 128, stone: 'sling' },
  { arm: 160, stone: 'sling' },
  { arm: 96, stone: 'sling' },
  { arm: 22, stone: 'sling' },
  { arm: -32, stone: 'release' },
  { arm: -72, stone: 'flight' },
];
function mArm(view, arm) {
  const d = dirv(arm);
  const sx = view === 'east' ? 1 : 0.42;
  const dv = [d[0] * sx, d[1]];
  return { piv: M_PIV[view], tip: add(M_PIV[view], dv, M_ARM), butt: add(M_PIV[view], dv, -7), dv };
}
function mWheel(x, y, r, rot, dark) {
  const pt = (p) => `${f(p[0])} ${f(p[1])}`;
  let s = cel(C(x, y, r), dark ? WOOD[1] : WOOD[0], dark ? '#5f3416' : WOOD[1], -1.2, -1.2);
  s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r - 2.4)}" fill="none" stroke="${METAL[1]}" stroke-width="1.1" opacity=".9"/>`;
  for (let k = 0; k < 6; k++) {
    const a = rot + k * 60;
    s += `<path d="M${pt(add([x, y], dirv(a), 1.8))} L${pt(add([x, y], dirv(a), r - 2.2))}" stroke="${WOOD[1]}" stroke-width="1.4" stroke-linecap="round"/>`;
  }
  s += cel(C(x, y, 2.2), METAL[0], METAL[1], -0.5, -0.5);
  return s;
}
function mSling(tip, u, stone, flightPt) {
  const n = [-u[1], u[0]];
  const pt = (p) => `${f(p[0])} ${f(p[1])}`;
  const ang = Math.atan2(u[1], u[0]) * (180 / Math.PI);
  let s = '';
  if (stone === 'sling') {
    const pc = add(tip, u, 4.6);
    s += limb([tip, add(pc, n, 3.2)], 1.2, SACK[0]) + limb([tip, add(pc, n, -3.2)], 1.2, SACK[0]);
    s += cel(E(pc[0], pc[1], 3.6, 2.5, ang), LEATH[0], LEATH[1], -0.6, -0.6);
    s += cel(C(pc[0] + u[0] * 0.6, pc[1] + u[1] * 0.6 - 0.8, 2.2), MROCK[0], MROCK[1], -0.6, -0.6);
    return s;
  }
  const sp = stone === 'release' ? add(tip, u, 9) : flightPt;
  for (const k of [-2.2, 1.6]) {
    const a = add(add(sp, u, -6), n, k);
    const b = add(add(sp, u, -13), n, k * 0.6);
    s += `<path d="M${pt(a)} L${pt(b)}" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".85"/>`;
  }
  s += cel(C(sp[0], sp[1], 2.4), MROCK[0], MROCK[1], -0.6, -0.6);
  return s;
}
function mCrew(dir, phase, T) {
  void T;
  const x = 87;
  const feet =
    phase === null
      ? [[x - 1.6, MAY], [x + 1.6, MAY]]
      : [
          [x + 3.2 * Math.sin(phase), MAY - 2.6 * Math.max(0, Math.cos(phase))],
          [x - 3.2 * Math.sin(phase), MAY - 2.6 * Math.max(0, -Math.cos(phase))],
        ];
  const sw = phase === null ? 0 : 2.4 * Math.sin(phase);
  let s = '';
  for (const fp of feet) s += limb([[x, 58], fp], 3, PANTS);
  s += cel(R(x - 4.4, 46, 8.8, 13, 2.6), OCHRE[0], OCHRE[1], -1.4, -0.8);
  s += cel(C(x, 41.4, 4.4), SK[0], SK[1], -1.4, -1.4);
  if (dir === 'north') s += cel(PA(`M${x - 4.8} 40 Q${x} 33.6 ${x + 4.8} 40Z`), OLIVE[0], OLIVE[1], -0.6, -0.8);
  else if (dir === 'east') s += dot(x + 1.8, 40.6, 0.9);
  else s += dot(x - 1.6, 41.8, 0.9) + dot(x + 1.6, 41.8, 0.9);
  s += limb([[x - 3.4, 48], [x - 4.6 - sw, 56]], 2.4, OCHRE[0]) + limb([[x + 3.4, 48], [x + 4.6 + sw, 56]], 2.4, OCHRE[0]);
  return s;
}
function mBanner(x, T) {
  return limb([[x, 44], [x, 12]], 1.6, WOOD[0]) + cel(PA(`M${x} 12 L${x + 13} 16 L${x} 21Z`), T.m, T.d, -0.8, -0.6);
}
function mangonelEast(st, T) {
  const { tip, butt, dv } = mArm('east', st.arm);
  const u = dirv(st.arm);
  const piv = M_PIV.east;
  const n = [-u[1], u[0]];
  let s = mWheel(38, 54, 9.6, st.wheel, true);
  s += limb([[30, 44], piv], 4.2, WOOD[0]) + limb([[58, 44], piv], 4.2, WOOD[1]);
  s += limb([[34, 40], [54, 40]], 2.4, WOOD[1]);
  s += cel(R(12, 44, 70, 6, 1.6), WOOD[0], WOOD[1], -1, -0.8);
  s += cel(E(36, 40, 3.4, 4.4), SACK[0], SACK[1], -0.6, -0.6);
  s += limb([[36, 40], add(piv, u, 12)], 1.2, SACK[0]);
  s += mWheel(28, 54, 10, st.wheel, false);
  s += limb([butt, tip], 4.6, WOOD[0]);
  s += `<path d="M${f(add(butt, n, 1.2)[0])} ${f(add(butt, n, 1.2)[1])} L${f(add(tip, n, 0)[0])} ${f(add(tip, n, 0)[1])}" stroke="${WOOD[1]}" stroke-width="0.9" opacity=".8"/>`;
  s += cel(R(butt[0] - 3.4, butt[1] - 3.4, 6.8, 6.8, 1.4), MROCK[0], MROCK[1], -0.8, -0.8);
  s += cel(C(piv[0], piv[1], 2.8), METAL[0], METAL[1], -0.5, -0.5);
  s += mSling(tip, u, st.stone, M_FLIGHT.east);
  s += mBanner(18, T);
  s += mCrew('east', st.crew, T);
  void dv;
  void n;
  return s;
}
function mangonelFront(st, T, back) {
  const { tip, butt } = mArm('front', st.arm);
  const dv = dirv(st.arm);
  const ux = [dv[0] * 0.42, dv[1]];
  const L = Math.hypot(ux[0], ux[1]);
  const u = [ux[0] / L, ux[1] / L];
  const piv = M_PIV.front;
  const armCol = back ? WOOD[1] : WOOD[0];
  let s = '';
  const arm = () =>
    limb([butt, tip], 4.6, armCol) +
    cel(R(butt[0] - 3.4, butt[1] - 3.4, 6.8, 6.8, 1.4), MROCK[0], MROCK[1], -0.8, -0.8) +
    mSling(tip, u, st.stone, M_FLIGHT.front);
  if (back) s += arm();
  for (const x of [22, 74]) {
    const y1 = 54 + 7 * Math.sin(rad(st.wheel));
    s += cel(E(x, 54, 3.6, 10), back ? WOOD[1] : WOOD[0], '#5f3416', -0.9, -0.8);
    s += `<path d="M${x - 3} ${f(y1)} H${x + 3}" stroke="${WOOD[1]}" stroke-width="1.2" opacity=".85"/>`;
  }
  s += limb([[22, 54], [74, 54]], 2.2, WOOD[1]);
  s += cel(R(12, 44, 72, 5, 1.4), WOOD[0], WOOD[1], -1, -0.8);
  s += limb([[36, 46], piv], 4.2, WOOD[0]) + limb([[60, 46], piv], 4.2, WOOD[0]);
  s += limb([[40, 40], [56, 40]], 2.4, WOOD[1]);
  if (!back) s += arm();
  s += cel(C(piv[0], piv[1], 2.8), METAL[0], METAL[1], -0.5, -0.5);
  s += mBanner(16, T);
  s += mCrew(back ? 'north' : 'south', st.crew, T);
  return s;
}
function mangonelPose(dir, anim, i, n) {
  if (anim === 'idle') return { st: { arm: -62 + i * 1.5, stone: 'sling', wheel: 0, crew: null }, bob: 0 };
  if (anim === 'walk') {
    const t = (2 * Math.PI * i) / n;
    return { st: { arm: -62 + 2 * Math.sin(t), stone: 'sling', wheel: i * 45, crew: t }, bob: 0.7 * Math.abs(Math.sin(t)) };
  }
  const a = MATK[i];
  return { st: { arm: a.arm, stone: a.stone, wheel: 0, crew: null }, bob: 0 };
}
// pile of spare boulders at the rear: a siege-only silhouette cue
function mRockPile(dir) {
  const pts = dir === 'east' ? [[6, 60, 5.4], [13, 62, 4.6], [9.5, 55.2, 4.4]] : [[8, 60, 5.4], [15, 62.4, 4.6], [11.5, 55, 4.4]];
  return pts.map(([x, y, r]) => cel(C(x, y, r), MROCK[0], MROCK[1], -1.2, -1.4)).join('');
}
function drawMangonel(dir, P, T) {
  const shadow = `<ellipse cx="48" cy="${MAY + 1}" rx="40" ry="4.2" fill="#1b2a10" opacity=".3"/>`;
  const body = dir === 'east' ? mangonelEast(P.st, T) : mangonelFront(P.st, T, dir === 'north');
  return shadow + `<g transform="translate(0 ${f(-P.bob)})">${body}${mRockPile(dir)}</g>`;
}
// die: the frame folds down onto its axle line, the arm drops forward, the crew runs off and planks scatter
const MPLANKS = [
  [12, 58, 20, -6],
  [30, 61, 18, 4],
  [52, 60, 22, -3],
  [70, 57, 16, 8],
  [40, 53, 14, -14],
];
function mangonelDie(dir, i, T) {
  const fr = DIE_FR[i];
  const e = Math.min(fr, 1);
  const st = { arm: -70 + 100 * e, stone: null, wheel: 0, crew: null };
  const body = dir === 'east' ? mangonelEast(st, T) : mangonelFront(st, T, dir === 'north');
  const shadow = `<ellipse cx="48" cy="${f(MAY + 1 - 0.6 * e)}" rx="${f(40 + 4 * e)}" ry="${f(4.2 + 0.4 * e)}" fill="#1b2a10" opacity=".3"/>`;
  let s = shadow + `<g opacity="${f(Math.max(0.35, 1 - 0.5 * Math.max(0, e - 0.6)))}"><g transform="translate(0 ${MAY}) scale(1 ${f(1 - 0.5 * e)}) translate(0 ${-MAY})">${body}</g></g>`;
  if (i >= 2) {
    const op = Math.min(1, (fr - 0.5) * 2.2);
    for (const [x, y, w, a] of MPLANKS) {
      s += `<g opacity="${f(op)}" transform="rotate(${a} ${f(x + w / 2)} ${f(y + 1.5)})">${cel(R(x, y, w, 3, 0.8), WOOD[0], WOOD[1], -0.6, -0.6)}</g>`;
    }
  }
  return s;
}

// ---------------------------------------------------------------- HEROES (joke commanders; drawn like units, the game scales them 1.3x)
const HP = (p) => `${f(p[0])} ${f(p[1])}`;
const glow = (x, y, r, op, inner = '#d4f4ff', outer = '#4fb3ff') => {
  const id = 'rg' + uid++;
  return (
    `<radialGradient id="${id}"><stop offset="0" stop-color="${inner}"/><stop offset=".45" stop-color="${outer}" stop-opacity=".6"/><stop offset="1" stop-color="${outer}" stop-opacity="0"/></radialGradient>` +
    `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#${id})" opacity="${f(op)}"/>`
  );
};
const brow = (x0, y0, x1, y1, c = '#8d96a3') =>
  `<path d="M${f(x0)} ${f(y0)} L${f(x1)} ${f(y1)}" stroke="${c}" stroke-width="1.2" stroke-linecap="round"/>`;
const browW = (x0, y0, x1, y1) =>
  `<path d="M${f(x0)} ${f(y0)} L${f(x1)} ${f(y1)}" stroke="${OL}" stroke-width="2.2" stroke-linecap="round"/><path d="M${f(x0)} ${f(y0)} L${f(x1)} ${f(y1)}" stroke="#f4f6f9" stroke-width="1.2" stroke-linecap="round"/>`;
// light silver fringe: pale fill with a soft grey shade step and a lighter outline than the body outline
const hairRing = (x, y, r) =>
  `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#b9c0c8" stroke="#8a929c" stroke-width="1.2"/>` +
  `<circle cx="${f(x - 0.9)}" cy="${f(y - 0.9)}" r="${f(r - 1)}" fill="#eceff2"/>`;
const mouthOpen = (x, y) =>
  `<ellipse cx="${f(x)}" cy="${f(y)}" rx="2" ry="1.7" fill="#4a1d1d" stroke="${OL}" stroke-width=".9"/>`;
const mouthShut = (x, y, w = 1.8) =>
  `<path d="M${f(x - w)} ${f(y)} Q${f(x)} ${f(y + 0.8)} ${f(x + w)} ${f(y)}" fill="none" stroke="${OL}" stroke-width=".9" stroke-linecap="round"/>`;
// second level of "figure" helpers reused by the heroes
function figure(unit, dir, P, T) {
  const U = UNITS[unit];
  const lo = U.lower ? U.lower(dir, P, T) : legs(dir, P, U.pants, U.legKit);
  return wrapFigure(P, lo, U.draw(dir, P, T), dir === 'east' ? CX + P.lean * 0.3 : CX);
}

// ---- BUSINESSMAN (hero_agent): older man, black suit, white shirt, red tie, balding with a white fringe
const AG = {
  suit: ['#3d414c', '#15171d'],
  shirt: ['#ffffff', '#c9cfd8'],
  tie: ['#d52f31', '#7a1417'],
  hair: ['#eef1f5', '#a2abb8'],
  leather: ['#6d4529', '#3a2213'],
  pants: '#1d2028',
  legs: { far: '#121419', shoe: '#1b1b1f', shoeFar: '#141417', sole: '#050506' },
};
const PAPER = ['#ffffff', '#b8bfc9'];
function agentHead(dir, hx, hy, o) {
  let s = '';
  if (dir === 'north') {
    s += cel(E(hx, hy + 6.4, 3.6, 2.2), SK[0], SK[1], -0.5, -0.5);
    s += hairRing(hx, hy - 0.6, 8.8);
    s += cel(E(hx, hy - 5.2, 5.2, 3.6), SK[0], SK[1], -1, -1.2); // bald crown seen from behind
    s += shine(hx - 4.6, hy - 1.2, 2.2, 1, -70, 0.5);
    return s;
  }
  if (dir === 'east') {
    s += hairRing(hx - 1.4, hy - 0.8, 8.8); // white fringe at the back
    s += cel(C(hx + 6.9, hy + 1.6, 1.7), SK[0], SK[1], -0.5, -0.5); // nose
    s += cel(E(hx + 0.2, hy - 0.4, 6.9, 7.8), SK[0], SK[1], -1.6, -1.8); // bald crown
    s += cel(E(hx - 3.6, hy + 1.3, 1.7, 2.1), SK[0], SK[1], -0.3, -0.3); // ear
    s += browW(hx + 2, hy - 3.6, hx + 5.2, hy - 3.8);
    s += dot(hx + 3.8, hy - 0.4);
    s += o.mouth ? mouthOpen(hx + 4.8, hy + 4.8) : mouthShut(hx + 4.8, hy + 4.8, 1.2);
    return s;
  }
  s += hairRing(hx, hy - 1, 8.8); // white fringe ring
  s += cel(E(hx, hy - 0.4, 7.0, 7.9), SK[0], SK[1], -1.6, -1.8); // face
  s += cel(E(hx, hy - 5.6, 5.4, 3.9), SK[0], SK[1], -1, -1.2); // bald crown: skin reaches the top
  s += browW(hx - 4.6, hy - 2.6, hx - 1.2, hy - 3.2) + browW(hx + 1.2, hy - 3.2, hx + 4.6, hy - 2.6);
  s += dot(hx - 2.6, hy + 0.6) + dot(hx + 2.6, hy + 0.6);
  s += o.mouth ? mouthOpen(hx, hy + 4.8) : mouthShut(hx, hy + 4.8, 1.9);
  return s;
}
function agentTorso(dir, x, T) {
  const east = dir === 'east';
  const w = east ? 13.4 : 16;
  let s = cel(R(x - w / 2, 33, w, 13.8, 4), AG.suit[0], AG.suit[1], -2.6, -0.6);
  if (dir === 'north') return s + `<path d="M${x} 41 V46.4" stroke="${AG.suit[1]}" stroke-width="1.2"/>`;
  if (east) {
    const fx = x + w / 2;
    s += cel(PA(`M${f(fx - 4.4)} 33.2 L${f(fx - 0.8)} 33.2 L${f(fx - 2.6)} 40.8Z`), AG.shirt[0], AG.shirt[1], -0.4, -0.4);
    s += cel(PA(`M${f(fx - 3.6)} 34.2 L${f(fx - 1.5)} 34.2 L${f(fx - 1.2)} 44.8 L${f(fx - 2.5)} 46.6 L${f(fx - 3.8)} 44.8Z`), AG.tie[0], AG.tie[1], -0.5, -0.5);
    s += cel(C(fx - 6.2, 37.6, 1.1), T.m, T.d, -0.3, -0.3); // team-colour lapel pin
    return s;
  }
  s += cel(PA(`M${f(x - 4)} 33.2 L${f(x + 4)} 33.2 L${f(x)} 41.6Z`), AG.shirt[0], AG.shirt[1], -0.4, -0.4);
  s += cel(PA(`M${f(x - 1.8)} 34.2 L${f(x + 1.8)} 34.2 L${f(x + 1.3)} 44.8 L${f(x)} 46.6 L${f(x - 1.3)} 44.8Z`), AG.tie[0], AG.tie[1], -0.5, -0.5);
  s += cel(R(x - 2.2, 33.2, 4.4, 2.6, 0.8), AG.tie[0], AG.tie[1], -0.4, -0.4);
  s += `<path d="M${f(x - 4)} 33.4 L${f(x - 7)} 46.4 M${f(x + 4)} 33.4 L${f(x + 7)} 46.4" stroke="${AG.suit[1]}" stroke-width="1" fill="none" opacity=".75"/>`;
  s += cel(C(x - 5.6, 38.6, 1.1), T.m, T.d, -0.3, -0.3); // team-colour lapel pin
  return s;
}
// briefcase held by the hand at h; open = lid thrown back and papers showing
function caseSvg(h, open) {
  const [x, y] = h;
  let s = `<path d="M${f(x - 2)} ${f(y - 1.4)} Q${f(x)} ${f(y - 4.6)} ${f(x + 2)} ${f(y - 1.4)}" fill="none" stroke="${OL}" stroke-width="2.6" stroke-linecap="round"/>`;
  s += `<path d="M${f(x - 2)} ${f(y - 1.4)} Q${f(x)} ${f(y - 4.6)} ${f(x + 2)} ${f(y - 1.4)}" fill="none" stroke="${AG.leather[1]}" stroke-width="1.1" stroke-linecap="round"/>`;
  if (open) {
    s += `<g transform="rotate(-62 ${f(x - 5)} ${f(y - 0.4)})">` + cel(R(x - 5, y - 4.6, 10, 4, 0.8), AG.leather[0], AG.leather[1], -0.8, -0.6) + `</g>`;
  }
  s += cel(R(x - 5, y - 0.4, 10, 7.2, 1.2), AG.leather[0], AG.leather[1], -0.8, -0.6);
  if (open) s += `<path d="M${f(x - 4.4)} ${f(y - 0.4)} L${f(x + 4.4)} ${f(y - 0.4)}" stroke="#f3f5f8" stroke-width="1.8"/>`;
  s += `<path d="M${f(x - 5)} ${f(y + 3.2)} H${f(x + 5)}" stroke="${AG.leather[1]}" stroke-width=".8"/>`;
  return s;
}
function fingers(p, ang) {
  const d = dirv(ang), n = [-d[1], d[0]];
  let s = '';
  for (const sg of [1, -1]) {
    const q = add(add(p, d, 4.2), n, sg * 1.3);
    s += `<path d="M${HP(p)} L${HP(q)}" stroke="${OL}" stroke-width="3" stroke-linecap="round"/><path d="M${HP(p)} L${HP(q)}" stroke="${SK[0]}" stroke-width="1.5" stroke-linecap="round"/>`;
  }
  return s;
}
function drawAgent(dir, P, T) {
  const east = dir === 'east';
  const hy = 26;
  const nearSh = east ? [CX + 2, 36] : [CX + 7.5, 36];
  const farSh = east ? [CX - 1, 36] : [CX - 7.5, 36];
  const arm = (sh, h, sign) => limb2(sh, h, 6, 6, sign, 4.8, AG.suit[0]);
  const farA = arm(farSh, P.far, 1);
  const nearA = arm(nearSh, P.near, east ? 1 : -1);
  const o = { mouth: !!P.mouth };
  let s = '';
  if (east) s += agentTorso(dir, CX, T) + farA.svg + agentHead(dir, CX + 1.6, hy, o) + nearA.svg;
  else s += agentTorso(dir, CX, T) + agentHead(dir, CX, hy, o) + farA.svg + nearA.svg;
  s += caseSvg(farA.end, !!P.open);
  s += hand(farA.end) + hand(nearA.end);
  if (P.ptFing != null) s += fingers(nearA.end, P.ptFing);
  return s;
}
// near hand = tie / point hand, far hand = briefcase
const AG_ATK = {
  south: { near: [[CX + 10.5, 46], [CX + 10.5, 44], [CX + 10.4, 42], [CX + 8.6, 48], [CX + 8.4, 48], [CX + 10, 46]], fing: [null, null, null, 90, 90, null] },
  north: { near: [[CX + 10.5, 46], [CX + 11, 40], [CX + 11, 33], [CX + 10.2, 28], [CX + 10, 27], [CX + 10.5, 44]], fing: [null, null, null, -90, -90, null] },
  east: { near: [[CX + 4, 47], [CX + 6.4, 42.5], [CX + 11, 38.5], [CX + 13.6, 37], [CX + 13.4, 36.6], [CX + 6, 45]], fing: [null, null, 0, 0, 0, null], lean: [0, -0.5, 1, 2.6, 1.4, 0] },
};
function agentPose(dir, anim, i, n) {
  const P = loco(dir, anim, i, n);
  const east = dir === 'east';
  P.far = east ? [CX - 2.5, 46] : [CX - 10.5, 46];
  P.mouth = false;
  P.ptFing = null;
  if (anim === 'idle') {
    P.near = east ? [CX + 3.6, 46] : [CX + 10.5, 46];
    if (i === 1) P.near = east ? [CX + 4.4, 40.6] : [CX + 1.8, 40.6]; // adjusting the tie
  } else if (anim === 'walk') {
    const s = Math.sin(P.th);
    P.near = east ? [CX + 3.4 + 3 * s, 46] : [CX + 10.5, 46 - 1.4 * s];
    P.far = east ? [CX - 2.5 - 2 * s, 46] : [CX - 10.5, 46 + 1.4 * s];
  } else {
    const a = AG_ATK[dir];
    P.near = a.near[i];
    P.ptFing = a.fing[i];
    P.lean = east ? a.lean[i] : 0;
    P.sy = [1, 1, 1.02, 0.96, 0.98, 1][i];
    P.sx = [1, 1, 0.99, 1.04, 1.02, 1][i];
    P.bob = 0;
    P.mouth = i >= 1 && i <= 4; // barking the order
  }
  return P;
}
const AG_PAPERS = [null, [[CX + 4, 20, 20], [CX + 7, 25, -30]], [[CX + 11, 10, 60], [CX + 9, 17, -40]], [[CX + 17, 12, 110], [CX + 15, 23, 30]], [[CX + 20, 40, 200], [CX + 23, 47, 150]], [[CX + 21, 55, 250], [CX + 25, 53, 80]]];
function paperSvg(x, y, rot) {
  return (
    `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rot)})">` +
    cel(R(-2.6, -1.9, 5.2, 3.8, 0.4), PAPER[0], PAPER[1], -0.3, -0.3) +
    `<path d="M-1.6 -0.6 H1.6 M-1.6 0.8 H1.2" stroke="#8a93a0" stroke-width=".5"/></g>`
  );
}
// stumbles, collapses; briefcase pops open during the fall and papers fly out
function agentDie(dir, i, T) {
  const fr = DIE_FR[i], e = Math.min(fr, 1);
  const P0 = agentPose(dir, 'idle', 0, 2);
  P0.open = i > 0;
  const inner = figure('hero_agent', dir, P0, T).replace(/^<ellipse[^>]*#1b2a10[^>]*\/>/, '');
  const sg = dir === 'east' ? -1 : 1;
  const rot = sg * 90 * fr;
  const tx = -sg * 22 * e;
  const ty = -13 * e;
  const cid = 'ad' + uid++;
  let s = `<ellipse cx="${CX}" cy="${f(GR + 0.8 - 5 * e)}" rx="${f(13.5 + 10 * e)}" ry="${f(3.6 + 0.2 * e)}" fill="#1b2a10" opacity=".3"/>`;
  s += `<clipPath id="${cid}"><rect x="0" y="0" width="64" height="${GR + 4}"/></clipPath>`;
  s += `<g clip-path="url(#${cid})"><g transform="translate(${f(tx)} ${f(ty)}) rotate(${f(rot)} ${CX} ${GR}) translate(${CX} ${GR}) scale(${f(1 + 0.04 * e)} ${f(1 - 0.08 * e)}) translate(${-CX} ${-GR})">${inner}</g></g>`;
  if (AG_PAPERS[i]) for (const p of AG_PAPERS[i]) s += paperSvg(...p);
  return s;
}

// ---- WIZARD (hero_ahmad): bare-headed old mage, grey-white robe, team-colour sash, white beard, staff with blue crystal
const AH = { robe: ['#eef1f4', '#aab3bf'], line: '#8b94a1', beard: ['#ffffff', '#cfd5de'], grey: ['#e4e8ee', '#a9b1bd'] };
const CRYS = ['#d9f5ff', '#3d9be6'];
const STAFF_L = 46;
const AH_ATK = [
  { B: [42, 58], ang: -92, kN: 14, kF: null, lean: 0, sy: 1, sx: 1, fl: 0 }, // grip, wind-up begins
  { B: [40, 58], ang: -104, kN: 20, kF: 28, lean: -0.8, sy: 1.02, sx: 0.99, fl: 0.3 }, // raise, two hands
  { B: [36, 58], ang: -110, kN: 20, kF: 30, lean: -1.6, sy: 1.03, sx: 0.98, fl: 1 }, // overhead, flash
  { B: [42, 58], ang: -72, kN: 18, kF: null, lean: 2.6, sy: 0.95, sx: 1.04, fl: 1 }, // slam forward, peak flash
  { B: [44, 58], ang: -78, kN: 18, kF: null, lean: 1.4, sy: 0.97, sx: 1.02, fl: 0.7 }, // impact
  { B: [42, 58], ang: -92, kN: 14, kF: null, lean: 0, sy: 1, sx: 1, fl: 0 }, // recover
];
const AH_DIE_LIT = [0.8, 0.6, 0.4, 0.25, 0.12, 0.05];
function staffSvg(B, ang, lit, fl) {
  const d = dirv(ang), n = [-d[1], d[0]];
  const top = add(B, d, STAFF_L);
  const cc = add(top, d, 3.6);
  let s = glow(cc[0], cc[1], 15, 0.8 * lit);
  s += limb([B, add(add(B, d, 16), n, 1.4), add(add(B, d, 33), n, -1.2), add(top, d, -5)], 3.4, WOOD[0]);
  for (const k of [8, 26]) {
    const kp = add(add(B, d, k), n, 1.2);
    s += cel(C(kp[0], kp[1], 1.5), WOOD[0], WOOD[1], -0.4, -0.4);
  }
  s += limb([add(add(top, d, -6), n, 2.2), add(cc, n, 3.6)], 2.2, WOOD[0]);
  s += limb([add(add(top, d, -6), n, -2.2), add(cc, n, -3.6)], 2.2, WOOD[0]);
  const up = add(cc, d, 6.2), dn = add(cc, d, -5.6), a = add(cc, n, 4), b = add(cc, n, -4);
  s +=
    `<g opacity="${f(0.55 + 0.45 * lit)}">` +
    cel(PA(`M${HP(up)} L${HP(a)} L${HP(dn)} L${HP(b)}Z`), CRYS[0], CRYS[1], -0.6, -0.6) +
    `<path d="M${HP(add(cc, d, 3.2))} L${HP(add(cc, n, 1.4))} L${HP(add(cc, d, -2.4))} L${HP(add(cc, n, -1.2))}Z" fill="#ffffff" opacity=".85"/>` +
    `</g>`;
  if (fl > 0) s += glow(cc[0], cc[1], 22, fl, '#ffffff', '#8fe0ff');
  return s;
}
function ahmadHead(dir, hx, hy) {
  let s = '';
  if (dir === 'north') {
    s += cel(E(hx, hy + 6.4, 3.6, 2.2), SK[0], SK[1], -0.5, -0.5);
    s += cel(C(hx, hy - 0.6, 8.6), AH.grey[0], AH.grey[1], -2.4, -2.6);
    s += shine(hx - 3.4, hy - 4.4, 2.4, 1, -30, 0.5);
    return s;
  }
  if (dir === 'east') {
    s += cel(C(hx - 1.2, hy - 0.8, 8.2), AH.grey[0], AH.grey[1], -2, -2.2);
    s += cel(C(hx + 6.9, hy + 1.6, 1.7), SK[0], SK[1], -0.5, -0.5);
    s += cel(E(hx + 0.4, hy + 0.2, 6.9, 7.2), SK[0], SK[1], -1.6, -1.8);
    s += cel(
      PA(`M${f(hx - 1.6)} ${f(hy + 4)} Q${f(hx + 6)} ${f(hy + 5.2)} ${f(hx + 4.8)} ${f(hy + 13)} Q${f(hx + 3.6)} ${f(hy + 19.6)} ${f(hx - 0.4)} ${f(hy + 20.6)} Q${f(hx - 2.4)} ${f(hy + 12)} ${f(hx - 1.6)} ${f(hy + 4)}Z`),
      AH.beard[0], AH.beard[1], -1, -1
    );
    s += browW(hx + 2, hy - 3.2, hx + 5.4, hy - 3.6);
    s += dot(hx + 3.8, hy - 0.4);
    return s;
  }
  s += cel(C(hx, hy - 0.6, 8.6), AH.grey[0], AH.grey[1], -2.4, -2.6); // grey ring: bald crown
  s += cel(E(hx, hy + 0.4, 6.8, 7.2), SK[0], SK[1], -1.6, -1.8);
  s += cel(
    PA(`M${f(hx - 6.4)} ${f(hy + 0.6)} Q${f(hx - 8.4)} ${f(hy + 12)} ${f(hx - 3.2)} ${f(hy + 20)} Q${f(hx)} ${f(hy + 23.4)} ${f(hx + 3.2)} ${f(hy + 20)} Q${f(hx + 8.4)} ${f(hy + 12)} ${f(hx + 6.4)} ${f(hy + 0.6)} Q${f(hx)} ${f(hy + 4.4)} ${f(hx - 6.4)} ${f(hy + 0.6)}Z`),
    AH.beard[0], AH.beard[1], -1.6, -1.2
  );
  s += browW(hx - 4.6, hy - 2.6, hx - 1.2, hy - 3.2) + browW(hx + 1.2, hy - 3.2, hx + 4.6, hy - 2.6);
  s += dot(hx - 2.6, hy - 0.2) + dot(hx + 2.6, hy - 0.2);
  return s;
}
function ahmadTorso(dir) {
  const east = dir === 'east';
  const w = east ? 13.2 : 16;
  let s = cel(R(CX - w / 2, 33, w, 14, 4), AH.robe[0], AH.robe[1], -2.6, -0.6);
  const ln = (x0, y0, x1, y1) =>
    `<path d="M${f(x0)} ${f(y0)} Q${f((x0 + x1) / 2 + 0.6)} ${f((y0 + y1) / 2)} ${f(x1)} ${f(y1)}" stroke="${AH.line}" stroke-width=".9" fill="none" opacity=".7"/>`;
  s += east ? ln(CX + 1, 38, CX + 2.4, 46.5) : ln(CX - 3.2, 38, CX - 3.6, 46.5) + ln(CX + 3, 38, CX + 3.4, 46.5);
  return s;
}
function ahSash(dir, T) {
  const east = dir === 'east';
  const a = east ? [CX - 4.2, 34] : [CX - 7, 34];
  const b = east ? [CX + 4, 46.6] : [CX + 6, 47];
  return limb([a, b], 3.4, T.m) + limb([b, [b[0] + 0.6, b[1] + 3.4]], 1.8, T.d);
}
function ahmadLower(dir, P) {
  const h = P.hem || 0;
  if (dir === 'east') {
    return (
      cel(PA(`M${f(CX - 5.6)} 41 L${f(CX - 10.2)} 57.6 Q${f(CX + 1)} 59.6 ${f(CX + 10.4 + h)} 57.4 L${f(CX + 5.8)} 41Z`), AH.robe[0], AH.robe[1], -1.6, -0.4) +
      `<path d="M${f(CX + 1.5)} 44 Q${f(CX + 2.6 + h * 0.5)} 51 ${f(CX + 3.6 + h)} 57" stroke="${AH.line}" stroke-width=".9" fill="none" opacity=".7"/>`
    );
  }
  return (
    cel(PA(`M${f(CX - 6.6)} 41 L${f(CX - 11.6 - h)} 57.6 Q${CX} 59.8 ${f(CX + 11.6 + h)} 57.6 L${f(CX + 6.6)} 41Z`), AH.robe[0], AH.robe[1], -1.6, -0.4) +
    `<path d="M${f(CX - 3.4)} 44 Q${f(CX - 4.4 - h * 0.4)} 51 ${f(CX - 6.2 - h)} 57" stroke="${AH.line}" stroke-width=".9" fill="none" opacity=".7"/>` +
    `<path d="M${f(CX + 3.2)} 44 Q${f(CX + 4.4 + h * 0.4)} 51 ${f(CX + 6.2 + h)} 57" stroke="${AH.line}" stroke-width=".9" fill="none" opacity=".7"/>`
  );
}
function drawAhmad(dir, P, T) {
  const east = dir === 'east';
  const nearSh = east ? [CX + 2, 36] : [CX + 7.5, 36];
  const farSh = east ? [CX - 1, 36] : [CX - 7.5, 36];
  const nh = P.near || P.side.near;
  const fh = P.far || P.side.far;
  const farA = limb2(farSh, fh, 6.4, 6.4, 1, 6.2, AH.robe[1]);
  const nearA = limb2(nearSh, nh, 6.4, 6.4, east ? 1 : -1, 6.2, AH.robe[0]);
  let s = ahmadTorso(dir) + ahSash(dir, T);
  if (east) s += farA.svg + ahmadHead(dir, CX + 1.6, 26) + nearA.svg;
  else s += ahmadHead(dir, CX, 26) + farA.svg + nearA.svg;
  if (P.staff) s += staffSvg(P.staff.B, P.staff.ang, P.staff.lit, P.staff.fl);
  s += hand(farA.end) + hand(nearA.end);
  return s;
}
function ahmadPose(dir, anim, i, n) {
  const P = loco(dir, anim, i, n);
  const east = dir === 'east';
  P.side = { near: east ? [CX + 3.6, 47] : [CX + 10, 47], far: east ? [CX - 2, 47] : [CX - 10, 47] };
  P.hem = 0;
  let st;
  let kN = 14;
  let kF = null;
  if (anim === 'idle') {
    st = { B: [CX + 10, GR], ang: -91 - 1.2 * i, lit: 0.85, fl: 0 };
  } else if (anim === 'walk') {
    // staff lifts while swinging and is planted on the ground as each step lands
    const s = Math.sin(P.th), c = Math.cos(P.th);
    st = { B: [CX + 10 + 1.2 * s, GR - 0.5 - 2.2 * Math.max(0, c)], ang: -90 + 3.5 * s, lit: 0.85, fl: 0 };
    P.hem = 1.6 * s;
  } else {
    const a = AH_ATK[i];
    st = { B: a.B, ang: a.ang, lit: 0.95, fl: a.fl };
    kN = a.kN;
    kF = a.kF;
    P.lean = east ? a.lean : 0;
    P.sy = a.sy;
    P.sx = a.sx;
    P.bob = 0;
    P.hem = 0.6 * a.lean;
  }
  P.staff = st;
  const d = dirv(st.ang);
  P.near = add(st.B, d, kN);
  P.far = kF == null ? null : add(st.B, d, kF);
  return P;
}
// sinks to his knees, staff falls, crystal fades
function ahmadDie(dir, i, T) {
  const fr = DIE_FR[i], e = Math.min(fr, 1);
  const P0 = ahmadPose(dir, 'idle', 0, 2);
  P0.staff = null;
  P0.near = null;
  P0.far = null;
  const inner = figure('hero_ahmad', dir, P0, T).replace(/^<ellipse[^>]*#1b2a10[^>]*\/>/, '');
  const sx = 1 + 0.03 * e, sy = 1 - 0.22 * e, rot = dir === 'east' ? 9 * e : 0;
  let s = `<ellipse cx="${CX}" cy="${f(GR + 0.8)}" rx="${f(13.5 + 4 * e)}" ry="3.6" fill="#1b2a10" opacity=".3"/>`;
  s += `<g transform="translate(${CX} ${GR}) rotate(${f(rot)}) scale(${f(sx)} ${f(sy)}) translate(${-CX} ${-GR})">${inner}</g>`;
  s += staffSvg([CX + 10 - 30 * e, GR], -90 + 82 * e, AH_DIE_LIT[i], 0);
  return s;
}

// ---------------------------------------------------------------- kit wrapper (horse palette, weapon, shield) for variants
function withKit(kit, fn) {
  const sv = [HORSE, MANE, KIT];
  if (kit.horse) HORSE = kit.horse;
  if (kit.mane) MANE = kit.mane;
  KIT = kit;
  try {
    return fn();
  } finally {
    [HORSE, MANE, KIT] = sv;
  }
}
const KNIGHT_KIT = { horse: ['#aab3bd', '#6f7a88'], mane: ['#3d4552', '#252b35'] }; // dapple-grey warhorse vs the chestnut light cavalry
const HORSE_ARCHER_KIT = { body: 'cavalry', cape: ['#c9a86a', '#8f7240'], horse: ['#8b5a35', '#5a3720'], mane: ['#2a1c12', '#170f09'], helm: 'turban', trap: 'leather', bowHand: true };
// ---------------------------------------------------------------- COMMANDERS (hero_<id>): public commanders, one accent kit each
// Built on their body kind (infantry / archer / cavalry) with a cape, a helm or headwrap silhouette, a mount trapping or a
// different weapon. Faces stay the small flat dot faces of the base bodies; no emblems with figures, no text.
const GOLDM = ['#ffd75a', '#c8941c'];
const WHITE = ['#faf6ea', '#cfc7ad'];
function staff(G, ang) {
  const d = dirv(ang);
  const n = [-d[1], d[0]];
  let s = limb([add(G, d, -14), add(G, d, 22)], 2.6, WOOD[0]);
  s += cel(C(...add(add(G, d, 23), n, 0), 2.4), GOLDM[0], GOLDM[1], -0.5, -0.5);
  s += limb([add(G, d, -3), add(G, d, 3)], 3.4, WHITE[1]);
  return s;
}
const HK = {
  salahuddin: { body: 'infantry', cape: ['#2f9d63', '#1b6340'], horse: ['#ece9e1', '#b4b0a6'], mane: ['#d3cfc4', '#a09c92'], helm: 'spike', trap: 'gold' },
  harun: { body: 'infantry', cape: ['#34343f', '#16161c'], horse: ['#3b3339', '#1f1a1e'], mane: ['#121014', '#0a090c'], helm: 'turbanTall', trap: 'gold' },
  baybars: { body: 'infantry', cape: ['#f2b53c', '#b97b12'], horse: ['#e7c47e', '#b58d46'], mane: ['#f4ead0', '#c9bb98'], helm: 'plume', trap: 'gold' },
  suleiman: { body: 'infantry', cape: ['#9c2b49', '#5f1730'], helm: 'turbanBig' },
  alpArslan: { body: 'archer', cape: ['#22979c', '#0f5a5e'], helm: 'furHelm' },
  umarMukhtar: { body: 'archer', cape: ['#efe6cf', '#b8ac8a'], helm: 'wrap' },
};
const trimPath = (d, T) => `<path d="${d}" fill="none" stroke="${T.m}" stroke-width="2.4" stroke-linecap="round"/>`;
// cape in the local frame: a = { x: torso centre, sy: shoulder y, hem: hem y, hw: torso half width, flap }
function capeSvg(dir, a, K, T, behind) {
  const { x, sy, hem, hw } = a;
  const fl = a.flap ?? 0;
  const C0 = K.cape;
  let s = '';
  if (dir === 'east') {
    const d = `M${f(x - 1)} ${f(sy)} C${f(x - 8)} ${f(sy + 1)} ${f(x - 15 + fl * 0.4)} ${f(sy + (hem - sy) * 0.5)} ${f(x - 19 + fl)} ${f(hem + 3)} L${f(x - 14 + fl * 0.6)} ${f(hem + 0.5)} L${f(x - 10)} ${f(hem + 3)} L${f(x - 5)} ${f(hem)} L${f(x + 1)} ${f(sy + (hem - sy) * 0.55)}Z`;
    s += cel(PA(d), C0[0], C0[1], -2.4, -1);
    s += trimPath(`M${f(x - 19 + fl)} ${f(hem + 3)} L${f(x - 14 + fl * 0.6)} ${f(hem + 0.5)} L${f(x - 10)} ${f(hem + 3)} L${f(x - 5)} ${f(hem)}`, T);
    if (!behind) s += cel(E(x - 0.5, sy + 1.4, hw * 0.62, 3.2), C0[0], C0[1], -1, -0.8);
  } else if (dir === 'south') {
    const L = `M${f(x - hw)} ${f(sy)} L${f(x - hw - 5)} ${f(sy + 3)} L${f(x - hw - 7)} ${f(hem)} L${f(x - hw + 1.5)} ${f(hem - 1)}Z`;
    const Rr = `M${f(x + hw)} ${f(sy)} L${f(x + hw + 5)} ${f(sy + 3)} L${f(x + hw + 7)} ${f(hem)} L${f(x + hw - 1.5)} ${f(hem - 1)}Z`;
    if (behind) return cel(PA(L), C0[0], C0[1], -1.4, -0.4) + cel(PA(Rr), C0[1], C0[1], 0, 0) + trimPath(`M${f(x - hw - 7)} ${f(hem)} L${f(x - hw + 1.5)} ${f(hem - 1)}`, T) + trimPath(`M${f(x + hw + 7)} ${f(hem)} L${f(x + hw - 1.5)} ${f(hem - 1)}`, T);
    // mantle over the shoulders with a gold clasp
    s += cel(PA(`M${f(x - hw - 1.4)} ${f(sy + 0.4)} Q${f(x)} ${f(sy - 3.6)} ${f(x + hw + 1.4)} ${f(sy + 0.4)} L${f(x + hw + 0.6)} ${f(sy + 4.2)} Q${f(x)} ${f(sy + 0.2)} ${f(x - hw - 0.6)} ${f(sy + 4.2)}Z`), C0[0], C0[1], -1, -0.8);
    s += cel(C(x, sy + 1.6, 1.7), GOLDM[0], GOLDM[1], -0.4, -0.4);
  } else {
    const d = `M${f(x - hw - 0.5)} ${f(sy)} H${f(x + hw + 0.5)} L${f(x + hw + 4)} ${f(hem)} Q${f(x + hw * 0.5)} ${f(hem + 3)} ${f(x)} ${f(hem)} Q${f(x - hw * 0.5)} ${f(hem + 3)} ${f(x - hw - 4)} ${f(hem)}Z`;
    s += cel(PA(d), C0[0], C0[1], -3, -1);
    s += `<path d="M${f(x)} ${f(sy + 2)} V${f(hem)}" stroke="${C0[1]}" stroke-width="1" opacity=".8"/>`;
    s += trimPath(`M${f(x + hw + 4)} ${f(hem)} Q${f(x + hw * 0.5)} ${f(hem + 3)} ${f(x)} ${f(hem)} Q${f(x - hw * 0.5)} ${f(hem + 3)} ${f(x - hw - 4)} ${f(hem)}`, T);
    s += `<path d="M${f(x - hw)} ${f(sy + 0.6)} H${f(x + hw)}" stroke="${GOLDM[0]}" stroke-width="1.6"/>`;
  }
  return s;
}
// helm / headwrap silhouettes drawn over the base head (centre hx, hy; head radius about 8)
function helmSvg(kind, dir, hx, hy, K, T, flap = 0) {
  const E1 = dir === 'east';
  const back = E1 ? -1 : 1; // direction cloth tails hang
  let s = '';
  switch (kind) {
    case 'spike':
      s += cel(PA(`M${f(hx - 3.6)} ${f(hy - 7)} L${f(hx)} ${f(hy - 20)} L${f(hx + 3.6)} ${f(hy - 7)}Z`), GOLDM[0], GOLDM[1], -0.8, -0.6);
      s += cel(C(hx, hy - 20.4, 1.8), GOLDM[0], GOLDM[1], -0.4, -0.4);
      s += cel(R(hx - 8.2, hy - 5.8, 16.4, 2.6, 1), GOLDM[0], GOLDM[1], 0, -0.6);
      break;
    case 'felt': {
      s += cel(PA(`M${f(hx - 7.4)} ${f(hy - 5)} Q${f(hx - 8.6)} ${f(hy - 17)} ${f(hx)} ${f(hy - 17.4)} Q${f(hx + 8.6)} ${f(hy - 17)} ${f(hx + 7.4)} ${f(hy - 5)}Z`), '#8a5a35', '#5b3a20', -1.8, -1.2);
      s += cel(R(hx - 8.4, hy - 7.6, 16.8, 3.8, 1.8), '#3f3027', '#271c15', -0.8, -0.6);
      const fx = hx + (E1 ? -3 : 4.5);
      s += `<path d="M${f(fx)} ${f(hy - 15)} Q${f(fx + 6 * -back)} ${f(hy - 24 + flap)} ${f(fx + 11 * -back)} ${f(hy - 20 + flap)}" fill="none" stroke="${OL}" stroke-width="4.6" stroke-linecap="round"/>`;
      s += `<path d="M${f(fx)} ${f(hy - 15)} Q${f(fx + 6 * -back)} ${f(hy - 24 + flap)} ${f(fx + 11 * -back)} ${f(hy - 20 + flap)}" fill="none" stroke="#fff3d6" stroke-width="2.6" stroke-linecap="round"/>`;
      s += `<path d="M${f(fx + 1)} ${f(hy - 17)} q${f(3 * -back)} -4 ${f(7 * -back)} -3" fill="none" stroke="${T.m}" stroke-width="1.4" stroke-linecap="round"/>`;
      break;
    }
    case 'turbanTall':
      s += cel(E(hx, hy - 10, 8.6, 8.2), '#3b3b47', '#17171d', -1.8, -1.6);
      for (const k of [-4, 0, 4]) s += `<path d="M${f(hx - 8 + k * 0.4)} ${f(hy - 10 + k)} Q${f(hx)} ${f(hy - 13 + k)} ${f(hx + 8 - k * 0.4)} ${f(hy - 10 + k)}" fill="none" stroke="#17171d" stroke-width="1" opacity=".8"/>`;
      s += cel(R(hx - 8.4, hy - 6.2, 16.8, 2.8, 1.2), GOLDM[0], GOLDM[1], 0, -0.6);
      s += cel(C(hx + (E1 ? 2 : 0), hy - 5, 1.7), '#e8483f', '#9a1d18', -0.4, -0.4);
      break;
    case 'plume':
      s += `<path d="M${f(hx)} ${f(hy - 8)} V${f(hy - 15)}" stroke="${OL}" stroke-width="4" stroke-linecap="round"/><path d="M${f(hx)} ${f(hy - 8)} V${f(hy - 15)}" stroke="${GOLDM[0]}" stroke-width="2" stroke-linecap="round"/>`;
      s += cel(PA(`M${f(hx - 1)} ${f(hy - 14)} Q${f(hx - 9 + flap)} ${f(hy - 28)} ${f(hx + 2)} ${f(hy - 26)} Q${f(hx + 9)} ${f(hy - 24 + flap)} ${f(hx + 4)} ${f(hy - 14)}Z`), K.cape[0], K.cape[1], -1.2, -1);
      s += `<path d="M${f(hx + 0.6)} ${f(hy - 15)} Q${f(hx - 1)} ${f(hy - 21)} ${f(hx + 1)} ${f(hy - 25)}" fill="none" stroke="#fff3c8" stroke-width="1" opacity=".9"/>`;
      break;
    case 'turbanBig':
      s += cel(E(hx, hy - 6, 11, 7.4), WHITE[0], WHITE[1], -2, -1.6);
      for (const k of [-3, 0.6, 4]) s += `<path d="M${f(hx - 10 + Math.abs(k) * 0.4)} ${f(hy - 6 + k)} Q${f(hx)} ${f(hy - 9.4 + k)} ${f(hx + 10 - Math.abs(k) * 0.4)} ${f(hy - 6 + k)}" fill="none" stroke="${WHITE[1]}" stroke-width="1"/>`;
      s += cel(C(hx + (E1 ? 3 : 0), hy - 6.4, 1.9), '#e8483f', '#9a1d18', -0.4, -0.4);
      s += `<path d="M${f(hx + (E1 ? 3 : 0))} ${f(hy - 8)} q-2 -7 1 -11" fill="none" stroke="${OL}" stroke-width="3.6" stroke-linecap="round"/><path d="M${f(hx + (E1 ? 3 : 0))} ${f(hy - 8)} q-2 -7 1 -11" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>`;
      break;
    case 'turban': {
      s += cel(E(hx, hy - 5.4, 9.6, 5.8), WHITE[0], WHITE[1], -1.8, -1.4);
      s += `<path d="M${f(hx - 9)} ${f(hy - 4.6)} Q${f(hx)} ${f(hy - 9)} ${f(hx + 9)} ${f(hy - 4.6)}" fill="none" stroke="${WHITE[1]}" stroke-width="1"/>`;
      s += `<path d="M${f(hx - 9.4)} ${f(hy - 3)} Q${f(hx)} ${f(hy - 6)} ${f(hx + 9.4)} ${f(hy - 3)}" fill="none" stroke="${T.m}" stroke-width="1.6" opacity=".95"/>`;
      const tx = hx + back * 7;
      s += cel(PA(`M${f(tx - 2)} ${f(hy - 4)} Q${f(tx + back * 2)} ${f(hy + 4)} ${f(tx + back * 1 + flap * 0.3)} ${f(hy + 10)} L${f(tx - back * 3.4)} ${f(hy + 8)} Q${f(tx - back * 2)} ${f(hy + 2)} ${f(tx - 4)} ${f(hy - 3)}Z`), WHITE[0], WHITE[1], -0.6, -0.4);
      break;
    }
    case 'tallhat':
      s += cel(PA(`M${f(hx - 6.6)} ${f(hy - 4.4)} L${f(hx - 5.2)} ${f(hy - 19)} Q${f(hx)} ${f(hy - 21.4)} ${f(hx + 5.2)} ${f(hy - 19)} L${f(hx + 6.6)} ${f(hy - 4.4)}Z`), K.cape[0], K.cape[1], -2, -1.4);
      s += cel(R(hx - 7.2, hy - 8.4, 14.4, 3.2, 1.2), GOLDM[0], GOLDM[1], 0, -0.6);
      s += `<path d="M${f(hx - 5.4)} ${f(hy - 14)} H${f(hx + 5.4)}" stroke="${K.cape[1]}" stroke-width="1" opacity=".8"/>`;
      s += cel(C(hx, hy - 21.4, 1.6), GOLDM[0], GOLDM[1], -0.4, -0.4);
      break;
    case 'furHelm':
      s += cel(PA(`M${f(hx - 7.6)} ${f(hy - 4)} Q${f(hx - 6.4)} ${f(hy - 12)} ${f(hx)} ${f(hy - 21)} Q${f(hx + 6.4)} ${f(hy - 12)} ${f(hx + 7.6)} ${f(hy - 4)}Z`), METAL[0], METAL[1], -2, -1.4);
      s += cel(R(hx - 8.8, hy - 8, 17.6, 4.8, 2.4), '#6b4a34', '#3e2a1c', -1, -0.8);
      for (const k of [-6, -2, 2, 6]) s += `<path d="M${f(hx + k)} ${f(hy - 7.6)} v3.4" stroke="#3e2a1c" stroke-width=".9" opacity=".8"/>`;
      s += cel(PA(`M${f(hx)} ${f(hy - 20)} Q${f(hx + back * 6)} ${f(hy - 22 + flap)} ${f(hx + back * 10)} ${f(hy - 15 + flap)} Q${f(hx + back * 5)} ${f(hy - 17)} ${f(hx)} ${f(hy - 15)}Z`), K.cape[0], K.cape[1], -0.6, -0.6);
      s += cel(C(hx, hy - 21.2, 1.4), GOLDM[0], GOLDM[1], -0.4, -0.4);
      break;
    case 'wrap': {
      s += cel(E(hx, hy - 4.6, 9.4, 5.4), WHITE[0], WHITE[1], -1.8, -1.4);
      s += `<path d="M${f(hx - 9)} ${f(hy - 3.6)} Q${f(hx)} ${f(hy - 7.6)} ${f(hx + 9)} ${f(hy - 3.6)}" fill="none" stroke="${WHITE[1]}" stroke-width="1"/>`;
      s += `<path d="M${f(hx - 9.2)} ${f(hy - 2.2)} Q${f(hx)} ${f(hy - 5.4)} ${f(hx + 9.2)} ${f(hy - 2.2)}" fill="none" stroke="${T.m}" stroke-width="1.6"/>`;
      const tx = hx + back * 8;
      s += cel(PA(`M${f(tx)} ${f(hy - 5)} Q${f(tx + back * 9 + flap)} ${f(hy - 2)} ${f(tx + back * 12 + flap)} ${f(hy + 6)} L${f(tx + back * 6 + flap * 0.5)} ${f(hy + 3)} Q${f(tx + back * 2)} ${f(hy + 1)} ${f(tx - back * 3)} ${f(hy - 1)}Z`), WHITE[0], WHITE[1], -0.6, -0.4);
      break;
    }
  }
  return s;
}
// ---- humanoid heroes: cape behind the body (north view: over the back), helm over the head
function heroHumanoid(id, base) {
  const K = HK[id];
  return (dir, P, T) =>
    withKit(K, () => {
      const east = dir === 'east';
      const hx = east ? CX + 1.6 : CX;
      const a = { x: CX, sy: 35, hem: 51, hw: east ? 6.4 : 7.5, flap: P.flap };
      let s = '';
      if (dir !== 'north') s += capeSvg(dir, a, K, T, true);
      s += base(dir, P, T);
      if (dir === 'north') s += capeSvg(dir, { ...a, sy: 36 }, K, T, false);
      else if (dir === 'south') s += capeSvg(dir, a, K, T, false);
      else s += capeSvg(dir, a, K, T, false).replace(/^$/, '');
      s += helmSvg(K.helm, dir, hx, 26, K, T, P.flap);
      return s;
    });
}
// ---- cavalry heroes: cape, helm, trappings and (Ertugrul) a bow slung on the back
function trapSvg(dir, P, K, T) {
  const bob = P.bob;
  const cx = CCX;
  const g = K.trap === 'gold' ? GOLDM : LEATH;
  let s = '';
  if (dir === 'east') {
    const hd = [cx + 29, 28 - bob + P.headBob * 0.6];
    s += `<path d="M${cx + 9} ${f(40 - bob)} Q${cx + 19} ${f(42 - bob)} ${cx + 17} ${f(53 - bob)}" fill="none" stroke="${OL}" stroke-width="4.6" stroke-linecap="round"/><path d="M${cx + 9} ${f(40 - bob)} Q${cx + 19} ${f(42 - bob)} ${cx + 17} ${f(53 - bob)}" fill="none" stroke="${g[0]}" stroke-width="2.6" stroke-linecap="round"/>`;
    s += cel(C(cx + 17, 55 - bob, 2.6), T.m, T.d, -0.6, -0.6);
    s += `<path d="M${cx - 11} ${f(54.6 - bob)} H${cx + 9}" stroke="${g[0]}" stroke-width="1.8"/>`;
    s += `<path d="M${f(hd[0] - 2)} ${f(hd[1] - 5.4)} L${f(hd[0] + 6.6)} ${f(hd[1] + 3.6)}" stroke="${OL}" stroke-width="4" stroke-linecap="round"/><path d="M${f(hd[0] - 2)} ${f(hd[1] - 5.4)} L${f(hd[0] + 6.6)} ${f(hd[1] + 3.6)}" stroke="${g[0]}" stroke-width="2" stroke-linecap="round"/>`;
    s += cel(C(hd[0] - 4, hd[1] + 1, 2.2), T.m, T.d, -0.5, -0.5);
  } else if (dir === 'south') {
    const hy = 36 - bob + P.headBob * 0.5;
    s += `<path d="M${cx - 6.4} ${f(hy - 2.4)} Q${cx} ${f(hy - 6.4)} ${cx + 6.4} ${f(hy - 2.4)}" fill="none" stroke="${OL}" stroke-width="4" stroke-linecap="round"/><path d="M${cx - 6.4} ${f(hy - 2.4)} Q${cx} ${f(hy - 6.4)} ${cx + 6.4} ${f(hy - 2.4)}" fill="none" stroke="${g[0]}" stroke-width="2" stroke-linecap="round"/>`;
    s += `<path d="M${cx - 19} ${f(58 - bob)} h9 M${cx + 10} ${f(58 - bob)} h9" stroke="${g[0]}" stroke-width="1.8"/>`;
    s += cel(C(cx - 7.4, hy + 3, 2), T.m, T.d, -0.5, -0.5) + cel(C(cx + 7.4, hy + 3, 2), T.m, T.d, -0.5, -0.5);
  } else {
    s += `<path d="M${cx - 14} ${f(48 - bob)} H${cx + 14}" stroke="${g[0]}" stroke-width="1.8"/>`;
    s += cel(C(cx - 13, 52 - bob, 2.2), T.m, T.d, -0.5, -0.5) + cel(C(cx + 13, 52 - bob, 2.2), T.m, T.d, -0.5, -0.5);
  }
  return s;
}
function bowBack(dir, P) {
  const cx = CCX;
  const seat = (dir === 'east' ? 42 : dir === 'south' ? 40 : 41) - P.bob;
  const bx = dir === 'east' ? cx - 8 : dir === 'south' ? cx - 9.5 : cx + 9.5;
  const wood = `M${f(bx + 2)} ${f(seat - 27)} Q${f(bx - 7)} ${f(seat - 12)} ${f(bx + 2)} ${f(seat + 1)}`;
  return `<path d="${wood}" fill="none" stroke="${OL}" stroke-width="${3 + OW * 2}" stroke-linecap="round"/><path d="${wood}" fill="none" stroke="${WOOD[0]}" stroke-width="3" stroke-linecap="round"/><path d="M${f(bx + 2)} ${f(seat - 27)} L${f(bx + 2)} ${f(seat + 1)}" stroke="${OL}" stroke-width="1"/>`;
}
// a cavalry body dressed in a kit (cape, helm, trappings, an optional bow on the back): mounted commanders and the mounted archer
function cavalryKit(K) {
  return (dir, P, T) =>
    withKit(K, () => {
      if (K.bowHand) { CAV_WEAPON = (G, ang) => bowHeldSvg(G, ang); CAV_SWOOSH = false; }
      try {
      const cx = CCX;
      const bob = P.bob;
      const seat = (dir === 'east' ? 42 : dir === 'south' ? 40 : 41) - bob;
      const rx = cx - 1 + P.lunge * 0.4;
      const base = drawCavalry(dir, P, T);
      const tr = dir === 'east' ? `translate(${cx} ${CG}) scale(${CAV_SCALE}) rotate(${f(P.tilt)}) translate(${-cx + P.lunge} ${-CG})` : `translate(${cx} ${CG}) scale(${CAV_SCALE}) rotate(${f(P.tilt * 0.3)}) translate(${-cx} ${-CG})`;
      const hx = dir === 'east' ? rx + 1.8 : cx;
      const hy = seat - (dir === 'east' ? 18.5 : 19);
      let o = trapSvg(dir, P, K, T);
      if (K.bowBack) o += bowBack(dir, P);
      o += capeSvg(dir, { x: dir === 'east' ? rx : cx, sy: seat - 12.4, hem: seat + 5, hw: dir === 'east' ? 6 : 7, flap: P.flap }, K, T, false);
      o += helmSvg(K.helm, dir, hx, hy, K, T, P.flap);
      return base + `<g transform="${tr}">${o}</g>`;
      } finally { CAV_WEAPON = (G, ang, T, flap) => lanceSvg(G, ang, T, flap); CAV_SWOOSH = true; }
    });
}
const HERO_UNITS = {};
for (const [id, K] of Object.entries(HK)) {
  const name = 'hero_' + id;
  if (K.body === 'cavalry') {
    HERO_UNITS[name] = { W: CW, H: CH, ax: CCX, ay: CG, pose: cavPose, draw: cavalryKit(K), shell: false, like: 'cavalry' };
  } else if (K.body === 'infantry') {
    HERO_UNITS[name] = { W: 64, H: 64, ax: 32, ay: 58, pose: infantryPose, draw: heroHumanoid(id, drawInfantry), pants: '#6b5a48', shell: true, like: 'infantry' };
  } else {
    HERO_UNITS[name] = { W: 64, H: 64, ax: 32, ay: 58, pose: archerPose, draw: heroHumanoid(id, drawArcher), pants: '#6a4f33', shell: true, like: 'archer' };
  }
}

// ---------------------------------------------------------------- unit table
const UNITS = {
  settler: { W: 64, H: 64, ax: 32, ay: 58, pose: settlerPose, draw: drawSettler, pants: '#7e6140', shell: true },
  // Brute: the standard footman, sword only (no shield) so he is never mistaken for the shield soldier
  infantry: { W: 64, H: 64, ax: 32, ay: 58, pose: brutePose, draw: (d, P, T) => withKit({ noShield: true }, () => drawInfantry(d, P, T)), pants: '#6b5a48', shell: true },
  archer: { W: 64, H: 64, ax: 32, ay: 58, pose: archerPose, draw: drawArcher, pants: '#6a4f33', shell: true },
  naphtha: { W: 64, H: 64, ax: 32, ay: 58, pose: archerPose, draw: drawNaphtha, pants: '#5c3a24', shell: true, like: 'archer' },
  janissary: { W: 64, H: 64, ax: 32, ay: 58, pose: archerPose, draw: drawJanissary, pants: '#5a2a20', shell: true, like: 'archer' },
  rifleman: { W: 64, H: 64, ax: 32, ay: 58, pose: archerPose, draw: drawRifleman, pants: '#8c7f62', shell: true, like: 'archer' },
  cavalry: { W: CW, H: CH, ax: CCX, ay: CG, pose: cavPose, draw: drawCavalry, shell: false },
  boat: { W: BW, H: BH, ax: BAX, ay: BAY, pose: boatPose, draw: drawBoat, shell: false, die: boatDie },
  shieldman: { like: 'infantry', W: 64, H: 64, ax: 32, ay: 58, stance: true, pose: infantryPose, draw: (d, P, T) => { SHIELD_SCALE = P.big ? 1.5 : 1; try { return drawInfantry(d, P, T); } finally { SHIELD_SCALE = 1; } }, pants: '#4d4a55', shell: true },
  spearman: { stance: true, W: 96, H: 64, ax: 32, ay: 58, pose: spearmanPose, draw: drawSpearman, pants: '#6b5a48', shell: true },
  knight: { W: KW, H: KH, ax: KAX, ay: KAY, pose: knightPose, draw: (d, P, T) => withKit(KNIGHT_KIT, () => drawKnight(d, P, T)), shell: false },
  // Mounted archer (Baybars's Mamluks, Alp Arslan's horse archers): a light rider in a sand cape and turban, bay horse, bow on the back
  horseArcher: { W: CW, H: CH, ax: CCX, ay: CG, pose: cavPose, draw: cavalryKit(HORSE_ARCHER_KIT), shell: false, like: 'cavalry' },
  mangonel: { W: MW, H: MH, ax: 48, ay: MAY, pose: mangonelPose, draw: drawMangonel, shell: false, die: mangonelDie },
  bombard: { W: MW, H: MH, ax: 48, ay: MAY, pose: bombardPose, draw: drawBombard, shell: false, die: bombardDie },
  yurt: { W: MW, H: MH, ax: 48, ay: MAY, pose: yurtPose, draw: drawYurt, shell: false, die: yurtDie },
  trader: { W: MW, H: MH, ax: 48, ay: MAY, pose: traderPose, draw: drawTrader, shell: false, die: traderDie },
  hero_agent: { W: 64, H: 64, ax: 32, ay: 58, pose: agentPose, draw: drawAgent, pants: AG.pants, legKit: AG.legs, shell: true, die: agentDie },
  hero_ahmad: { W: 64, H: 64, ax: 32, ay: 58, pose: ahmadPose, draw: drawAhmad, lower: ahmadLower, shell: false, die: ahmadDie },
};
Object.assign(UNITS, HERO_UNITS);
const ANIMS = [
  ['idle', 2, 2.5],
  ['walk', 8, 10],
  ['attack', 6, 9],
  ['die', 6, 8],
];
const STANCE_ANIM = ['stance', 3, 3];
const animsOf = (U) => (U.stance ? [...ANIMS, STANCE_ANIM] : ANIMS);
const DIRS = ['south', 'east', 'north'];
// foot units (drawn with the shared body shell) also get three-quarter views, so a unit walking diagonally no longer snaps between side and front
const DIAG = ['southeast', 'northeast'];
const dirsOf = (U) => (U.shell ? [...DIRS, ...DIAG] : DIRS);

// die: deterministic transform of the idle pose. Figure topples about its feet and lies flat; shadow stays on the ground.
const DIE_FR = [0.1, 0.32, 0.62, 0.9, 1.05, 1.0];
const DIE = {
  // len: standing height (px) that becomes the lying length; lift: raise so the body rests on the ground line
  settler: { len: 44, lift: 13 },
  infantry: { len: 46, lift: 13 },
  archer: { len: 46, lift: 13 },
  cavalry: { len: 0, lift: 0 },
  spearman: { len: 44, lift: 13 },
};
function dieFrame(unit, dir, team, i) {
  const U = UNITS[unit];
  let inner = frameSvg(unit, dir, 'idle', 0, 2, team);
  inner = inner.replace(/^<ellipse[^>]*#1b2a10[^>]*\/>/, '');
  const fr = DIE_FR[i];
  const e = Math.min(fr, 1);
  const { ax, ay } = U;
  const kind = U.like ?? unit;
  let body;
  let shadow;
  if (kind === 'cavalry' || kind === 'knight') {
    // topple sideways: seen from the side the horse sags, rolls and flattens onto the ground
    const sg = dir === 'east' ? -1 : 1;
    const sy = 1 - 0.5 * e;
    const rot = dir === 'east' ? -4 * e + (fr > 1 ? -1.5 : 0) : sg * 84 * e;
    if (dir === 'east') {
      body = `<g transform="translate(${ax} ${ay}) rotate(${f(rot)}) scale(${f(1 + 0.12 * e)} ${f(sy)}) translate(${-ax} ${-ay})">${inner}</g>`;
    } else {
      const L = 44;
      body = `<g transform="translate(${f(-sg * (L / 2) * e)} ${f(-11 * e)}) rotate(${f(rot)} ${ax} ${ay})">${inner}</g>`;
    }
    shadow = `<ellipse cx="${ax}" cy="${ay + 0.8}" rx="${f(28 + 8 * e)}" ry="${f(4.2 + 0.2 * e)}" fill="#1b2a10" opacity=".3"/>`;
  } else {
    const D = DIE[kind];
    const sg = dir === 'east' ? -1 : 1;
    const rot = sg * 90 * fr;
    const tx = -sg * (D.len / 2) * e;
    const ty = -D.lift * e;
    body = `<g transform="translate(${f(tx)} ${f(ty)}) rotate(${f(rot)} ${ax} ${ay}) translate(${ax} ${ay}) scale(${f(1 + 0.04 * e)} ${f(1 - 0.08 * e)}) translate(${-ax} ${-ay})">${inner}</g>`;
    body = `<clipPath id="dc${uid}"><rect x="0" y="0" width="${U.W}" height="${ay + 4}"/></clipPath><g clip-path="url(#dc${uid++})">${body}</g>`;
    shadow = `<ellipse cx="${ax}" cy="${f(ay + 0.8 - 5 * e)}" rx="${f(13.5 + 10 * e)}" ry="${f(3.6 + 0.2 * e)}" fill="#1b2a10" opacity=".3"/>`;
  }
  return shadow + body;
}
function frameSvg(unit, dir, anim, i, n, team) {
  const U = UNITS[unit];
  const T = TEAMS[team];
  if (anim === 'die') return U.die ? U.die(dir, i, T) : dieFrame(unit, dir, team, i);
  if (dir === 'southeast' || dir === 'northeast') {
    // three-quarter view: the east pose (weapon and shield forward) drawn on the front / back body
    if (anim === 'die') return frameSvg(unit, 'east', anim, i, n, team);
    const base = dir === 'southeast' ? 'south' : 'north';
    const Pd = U.pose('east', anim, i, n);
    return wrapFigure(Pd, legs(base, Pd, U.pants), U.draw(base, Pd, T), CX);
  }
  const P = U.pose(dir, anim, i, n);
  if (U.lower) return figure(unit, dir, P, T);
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

const manifest = { scale: 2, teams: Object.keys(TEAMS), units: {}, buildings: {} };
const frameCache = {};
for (const [unit, U] of Object.entries(UNITS)) {
  const total = animsOf(U).reduce((a, b) => a + b[1], 0);
  const anims = {};
  let start = 0;
  for (const [name, n, fps] of animsOf(U)) {
    anims[name] = { start, n, fps };
    start += n;
  }
  manifest.units[unit] = { w: U.W, h: U.H, ax: U.ax, ay: U.ay, frames: total, anims, dirs: dirsOf(U, unit) };
  for (const team of Object.keys(TEAMS)) {
    for (const dir of dirsOf(U, unit)) {
      let body = '';
      let idx = 0;
      const frames = [];
      for (const [name, n] of animsOf(U)) {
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
    s += cel(C(cx, baseY - ry - 10, 2.4), TRIM[0], TRIM[1], -0.6, -0.6);
  }
  s += cel(PA(`M${cx - rx} ${baseY} C${cx - rx} ${baseY - ry * 1.5} ${cx - rx * 0.3} ${baseY - ry * 1.5} ${cx} ${baseY - ry - 1} C${cx + rx * 0.3} ${baseY - ry * 1.5} ${cx + rx} ${baseY - ry * 1.5} ${cx + rx} ${baseY}Z`), T.m, T.d, -rx * 0.28, -1);
  s += shine(cx - rx * 0.4, baseY - ry * 0.75, rx * 0.16, ry * 0.3, 30, 0.7);
  s += cel(R(cx - rx - 1.6, baseY - 1.6, rx * 2 + 3.2, 3.6, 1.4), TRIM[0], TRIM[1], 0, -0.9);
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
  // paved forecourt (courtyard) with a geometric tile pattern, drawn first so it lies on the ground
  s += `<ellipse cx="70" cy="119" rx="60" ry="8.5" fill="#cdbf98" ${S_(1.4)}/>`;
  for (let k = -5; k <= 5; k++) s += `<path d="M${70 + k * 10} 113 l5 6.4 l-5 6.4 l-5 -6.4Z" fill="${k % 2 ? '#2f8f8a' : '#f3e6c4'}" opacity=".9"/>`;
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
    s += limb([[x + 16, 19], [x + 16, 8]], 1.4, WOOD[0]) + cel(PA(`M${x + 17} 8 L${x + 27} 10.6 L${x + 17} 13.4Z`), T.m, T.d, -0.8, -0.4);
    s += archWin(x + 11, 66, 10, 14);
  }
  // keep
  s += cel(R(40, 26, 60, 90, 3), STONE[0], STONE[1], -7, 0);
  s += brick(40, 26, 60, 90, 8, 6);
  s += cel(R(37, 18, 66, 10, 2.4), WALLTOP[0], WALLTOP[1], -3, -1);
  s += dome(70, 18, 24, 22, T);
  // tile frieze (plain lozenges) around the keep and gold-studded crown band
  for (let k = 0; k < 6; k++) s += `<path d="M${44 + k * 10} 62 l5 4 l-5 4 l-5 -4Z" fill="${k % 2 ? '#2f7f7a' : '#f3e6c4'}" stroke="${OL}" stroke-width="0.8"/>`;
  for (const x of [47, 86]) s += archWin(x, 40, 7, 13);
  s += archWin(66.5, 36, 7, 12);
  // gate
  s += `<path d="M54 116 V88 Q54 70 70 64 Q86 70 86 88 V116Z" fill="${STONE2[1]}" ${S_()}/>`;
  s += `<path d="M58 116 V90 Q58 75 70 69.5 Q82 75 82 90 V116Z" fill="#5a3519" ${S_()}/>`;
  s += `<path d="M70 70 V116 M64 78 V116 M76 78 V116" stroke="#3b210f" stroke-width="1"/>`;
  s += `<path d="M58 96 H82 M58 106 H82" stroke="#3b210f" stroke-width="1.2"/>`;
  s += cel(C(66, 98, 1.5), GOLD, TRIM[1]) + cel(C(74, 98, 1.5), GOLD, TRIM[1]);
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
  s += cel(C(39, 58, 1.3), GOLD, TRIM[1]) + cel(C(45, 58, 1.3), GOLD, TRIM[1]);
  // windows
  for (const x of [14, 59]) s += `<rect x="${x}" y="46" width="11" height="8" rx="1.5" fill="#3f2a1c" ${S_(1.4)}/>` + `<path d="M${x + 5.5} 46 V54" stroke="#5e4330" stroke-width="1"/>`;
  // roof: pavilion with a pointed peak (tent silhouette)
  s += cel(PA('M2 41 L22 21 L42 7 L62 21 L82 41Z'), T.m, T.d, -6, -1.5);
  for (let r = 0; r < 3; r++) {
    const y = 20 + r * 7;
    s += `<path d="M${f(42 - (y - 7) * 1.5 - 2)} ${y + 3} H${f(42 + (y - 7) * 1.5 + 2)}" stroke="${T.d}" stroke-width="1" opacity=".85"/>`;
  }
  for (const k of [-24, -12, 0, 12, 24]) s += `<path d="M42 8 L${42 + k * 1.5} 40" stroke="${T.d}" stroke-width="0.9" opacity=".7"/>`;
  s += cel(R(1, 39, 82, 4, 1.6), WOOD[0], WOOD[1], 0, -1);
  s += cel(C(42, 6.5, 2.6), GOLDM[0], GOLDM[1], -0.6, -0.6);
  // emblem: round shield with crossed swords over the door
  s += `<path d="M33 24 L51 38 M51 24 L33 38" stroke="${OL}" stroke-width="${3 + OW * 2 - 1}" stroke-linecap="round"/><path d="M33 24 L51 38 M51 24 L33 38" stroke="${METAL[0]}" stroke-width="3" stroke-linecap="round"/>`;
  s += cel(C(42, 31, 6.4), CREAM[0], CREAM[1], -1.6, -1.6) + `<circle cx="42" cy="31" r="4.4" fill="none" stroke="${T.m}" stroke-width="2"/>` + cel(C(42, 31, 1.9), METAL[0], METAL[1], -0.5, -0.5);
  // weapon rack (left front): posts, rail, spears and shields
  s += cel(R(3, 60, 3.2, 17, 1), WOOD[0], WOOD[1], -0.8, 0) + cel(R(21, 60, 3.2, 17, 1), WOOD[0], WOOD[1], -0.8, 0);
  s += cel(R(2, 64, 23, 3, 1), WOOD[0], WOOD[1], 0, -0.8);
  for (const [x, t] of [[8, 46], [13, 44], [18, 47]]) s += limb([[x, 74], [x, t + 6]], 1.8, WOOD[0]) + cel(PA(`M${x - 2.4} ${t + 6} L${x} ${t} L${x + 2.4} ${t + 6}Z`), METAL[0], METAL[1], -0.4, -0.4);
  s += cel(C(12.6, 70, 4.4), T.m, T.d, -1, -1) + cel(C(12.6, 70, 1.5), METAL[0], METAL[1], -0.3, -0.3);
  // small tent (right front)
  s += cel(PA('M59 77 L70 58 L81 77Z'), CREAM[0], CREAM[1], -3, -1) + `<path d="M70 58 V77" stroke="${CREAM[1]}" stroke-width="1"/>` + cel(PA('M64.5 77 L70 66 L75.5 77Z'), '#5a3519', '#3b210f', 0, 0);
  s += cel(PA('M59 77 L70 58 L72.5 62 L62.5 77Z'), T.m, T.d, -1, -1);
  s += limb([[70, 58], [70, 53]], 1.4, WOOD[0]) + cel(PA('M70.5 53 L77 55 L70.5 57Z'), T.m, T.d, -0.4, -0.4);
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
  for (const x of [8, 14.5, 21, 27.5, 33]) s += cel(R(x - 1.6, 24, 3.2, 4.4, 0.8), STONE2[0], STONE2[1], -0.4, -0.4);
  s += archWin(19.5, 31, 5, 12);
  s += archWin(12, 41, 4, 8) ;
  s += cel(PA('M28 36 H36 V44 Q32 49 28 44Z'), T.m, T.d, -1.4, -1) + `<path d="M32 37 V47" stroke="${CREAM[0]}" stroke-width="1.2"/>`;
  s += `<path d="M16 62 V52 Q16 46 22 46 Q28 46 28 52 V62Z" fill="#5a3519" ${S_()}/>`;
  s += `<path d="M22 46 V62" stroke="#3b210f" stroke-width="1"/>`;
  s += limb([[34, 17], [34, 2]], 1.6, WOOD[0]) + cel(PA('M35 2 L45 5 L35 8Z'), T.m, T.d, -1, -0.5);
  return { svg: s + '</g>', W, H, ax: 22, ay: 76 };
}
const STRAW = ['#ecc965', '#bd9740'];
const ROCK = ['#b9ad98', '#82765f'];
const ROCK2 = ['#a89c86', '#756a55'];
const SHADOW = (cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#1b2a10" opacity=".3"/>`;
function stable(T) {
  const W = 84;
  const H = 80;
  let s = SHADOW(42, 70, 38, 7);
  // dark open interior
  s += `<rect x="9" y="38" width="66" height="31" rx="2" fill="#3f2a1c" ${S_()}/>`;
  s += `<path d="M30 40 V68 M54 40 V68" stroke="#5e4330" stroke-width="1.2"/>`;
  // horse peeking from the middle stall
  s += limb([[42, 66], [42, 55]], 11, HORSE[1]);
  s += cel(PA('M37 48 L36 41 L41 46Z'), HORSE[0], HORSE[1], -0.4, -0.4) + cel(PA('M47 48 L48 41 L43 46Z'), HORSE[1], HORSE[1], 0, 0);
  s += cel(E(42, 52, 6.4, 8.2), HORSE[0], HORSE[1], -1.4, -1.6);
  s += cel(PA('M37.5 45 Q42 40 46.5 45 Q42 48 37.5 45Z'), MANE[0], MANE[1], 0, -0.6);
  s += cel(E(42, 58, 4.3, 3.1), '#f1c9a0', '#cf9e74', -0.6, -0.8);
  s += dot(40.4, 58, 0.7) + dot(43.6, 58, 0.7) + dot(38, 51, 1.1) + dot(46, 51, 1.1);
  // hay floor and bales
  s += cel(R(7, 65, 70, 6, 1.6), STRAW[0], STRAW[1], 0, -1);
  s += cel(R(12, 59, 13, 8, 1.5), STRAW[0], STRAW[1], -1.6, -1);
  s += `<path d="M12 63 H25 M18 59 V67" stroke="${STRAW[1]}" stroke-width="1"/>`;
  s += cel(R(60, 60, 12, 7, 1.5), STRAW[0], STRAW[1], -1.6, -1);
  s += `<path d="M60 63.5 H72" stroke="${STRAW[1]}" stroke-width="1"/>`;
  // timber posts
  for (const x of [7, 28, 54, 75]) s += cel(R(x - 2.2, 36, 4.4, 34, 1.2), WOOD[0], WOOD[1], -1.2, 0);
  s += cel(R(5, 39, 74, 4.6, 1.6), WOOD[0], WOOD[1], 0, -1);
  // team cloth valance under the beam
  for (const x of [16, 42, 68]) s += cel(PA(`M${x - 6} 43.6 H${x + 6} V${51} L${x} ${49} L${x - 6} ${51}Z`), T.m, T.d, -1.6, -0.6);
  // hay roof: gambrel barn silhouette with ragged thatch eaves
  s += cel(PA('M0 41 L9 26 L20 11 H64 L75 26 L84 41Z'), STRAW[0], STRAW[1], -6, -1.5);
  s += `<path d="M9 26 H75" stroke="${STRAW[1]}" stroke-width="1.2" opacity=".9"/>`;
  for (let c = 1; c < 10; c++) s += `<path d="M${f(20 + c * 4.4)} 11 L${f(c * 8.4)} 41" stroke="${STRAW[1]}" stroke-width="0.9" opacity=".6"/>`;
  for (let x = 2; x < 84; x += 5.6) s += cel(PA(`M${x} 41 L${x + 2.8} 46 L${x + 5.6} 41Z`), STRAW[0], STRAW[1], -0.4, -0.4);
  s += cel(R(19, 8.6, 46, 4.4, 2), WOOD[0], WOOD[1], 0, -1);
  s += cel(R(0, 38.6, 84, 4, 1.6), WOOD[0], WOOD[1], 0, -1);
  // horse-head plaque
  s += cel(C(42, 25, 7.6), CREAM[0], CREAM[1], -1.6, -1.6);
  s += `<circle cx="42" cy="25" r="5.4" fill="none" stroke="${T.m}" stroke-width="1.8"/>`;
  s += `<path d="M39.4 30 L40.6 24.4 Q40.2 20.6 43 20 L44.2 21.8 L46 23.4 L46.4 25.4 L44.2 25.2 L43.4 27 L43 30Z" fill="${HORSE[1]}" stroke="${OL}" stroke-width="1" stroke-linejoin="round"/>` + dot(44, 23.4, 0.6);
  // hitching rail across the front with a horse head leaning over it, hay bale and trough
  s += cel(R(3, 66, 78, 3.2, 1.2), WOOD[0], WOOD[1], 0, -0.8);
  for (const x of [6, 28, 56, 78]) s += cel(R(x - 1.6, 63, 3.2, 14, 1), WOOD[0], WOOD[1], -0.8, 0);
  s += cel(E(66, 62, 4.6, 5.6), HORSE[0], HORSE[1], -1, -1.2) + cel(PA('M62 58 L61 52 L65 56Z'), HORSE[0], HORSE[1], -0.3, -0.3) + cel(E(66.4, 66, 3.2, 2.4), '#f1c9a0', '#cf9e74', -0.4, -0.5) + dot(64.6, 60.6, 0.9) + `<path d="M62 58 Q60 62 62 66" stroke="${MANE[0]}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  s += cel(R(10, 70, 18, 5, 1.4), WOOD[0], WOOD[1], 0, -0.8) + cel(R(11.4, 70.6, 15.2, 2, 1), STRAW[0], STRAW[1], 0, 0);
  // team flag on ridge
  s += limb([[56, 9], [56, 0]], 1.5, WOOD[0]);
  s += cel(PA('M57 0 L69 2.6 L57 5.4Z'), T.m, T.d, -1, -0.5);
  return { svg: s, W, H, ax: 42, ay: 70 };
}
function goldMine(T) {
  const W = 84;
  const H = 80;
  let s = SHADOW(42, 70, 39, 7);
  // rock outcrop
  s += cel(PA('M2 70 L6 46 L16 36 L22 22 L36 14 L50 18 L58 12 L70 24 L78 40 L82 70Z'), ROCK[0], ROCK[1], -6, -3);
  s += cel(PA('M2 70 L8 56 L18 50 L26 40 L24 70Z'), ROCK2[0], ROCK2[1], -3, -1);
  s += cel(PA('M60 70 L62 52 L72 42 L80 52 L82 70Z'), ROCK2[0], ROCK2[1], -3, -1);
  s += `<path d="M22 22 L28 34 L24 44 M50 18 L46 30 L52 40 M70 24 L64 34" stroke="${ROCK[1]}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
  // gold veins in the rock
  for (const [x, y, r] of [[16, 46, 2.4], [60, 34, 2.8], [66, 28, 1.8], [30, 28, 2], [12, 56, 1.8]]) s += cel(C(x, y, r), NUG[0], NUG[1], -0.6, -0.7) + shine(x - r * 0.3, y - r * 0.4, r * 0.4, r * 0.25, -30, 0.8);
  // mine entrance: dark opening and timber frame
  s += `<path d="M27 70 V46 Q27 38 42 38 Q57 38 57 46 V70Z" fill="#2a1a10" ${S_()}/>`;
  s += `<path d="M32 70 V50 Q32 44 42 44" stroke="#4a3322" stroke-width="1.4" fill="none"/>`;
  s += cel(R(22.5, 38, 5.4, 33, 1.4), WOOD[0], WOOD[1], -1.4, 0) + cel(R(56.5, 38, 5.4, 33, 1.4), WOOD[0], WOOD[1], -1.4, 0);
  s += cel(R(20, 34.5, 44, 6, 1.8), WOOD[0], WOOD[1], 0, -1.2);
  s += `<path d="M30 40.5 L26.5 46 M54 40.5 L57.5 46" stroke="${WOOD[1]}" stroke-width="2.6" stroke-linecap="round"/>`;
  // hanging team cloth over the lintel
  s += cel(PA('M34 40.6 H50 V50 L42 47.6 L34 50Z'), T.m, T.d, -2, -0.6);
  // rails
  s += `<path d="M30 71 H54" stroke="${LEATH[1]}" stroke-width="1.6"/><path d="M34 69 V73 M42 69 V73 M50 69 V73" stroke="${WOOD[1]}" stroke-width="2.4" stroke-linecap="round"/>`;
  // cart with nuggets
  s += cel(PA('M54 60 H80 L77 70 H57Z'), WOOD[0], WOOD[1], -3, -1);
  s += `<path d="M55 64 H79" stroke="${WOOD[1]}" stroke-width="1.1"/>`;
  for (const [x, y, r] of [[59, 59, 3], [64, 57, 3.5], [70, 57.6, 3.2], [75, 59, 2.8], [67, 61.4, 2.6]]) s += cel(C(x, y, r), NUG[0], NUG[1], -0.8, -0.9);
  s += shine(63, 55.4, 1.3, 0.7, -30, 0.9) + shine(69, 56, 1.1, 0.6, -30, 0.9);
  for (const x of [60, 74]) s += cel(C(x, 71, 3.4), METAL[1], '#5d6b7c', -0.6, -0.8) + cel(C(x, 71, 1.1), METAL[0], METAL[1], 0, 0);
  // loose nuggets by the entrance
  s += cel(C(14, 68, 2.4), NUG[0], NUG[1], -0.6, -0.7) + cel(C(19, 69.4, 1.8), NUG[0], NUG[1], -0.5, -0.5);
  // team flag on a pole at the top
  s += limb([[18, 36], [18, 14]], 1.6, WOOD[0]);
  s += cel(PA('M19 14 L33 18 L19 22Z'), T.m, T.d, -1, -0.5);
  return { svg: s, W, H, ax: 42, ay: 70 };
}
function watchtower(T) {
  const W = 40;
  const H = 104;
  let s = `<g transform="translate(0 6)">` + SHADOW(20, 92, 17, 4.6);
  // back legs (shaded) and cross braces
  s += limb([[10, 92], [14, 40]], 3.4, WOOD[1]) + limb([[30, 92], [26, 40]], 3.4, WOOD[1]);
  for (const [y1, y2, xa, xb] of [[88, 66, 11, 29], [66, 44, 13, 27]]) {
    s += limb([[xa, y1], [xb, y2]], 1.8, WOOD[1]) + limb([[xb, y1], [xa, y2]], 1.8, WOOD[1]);
    s += limb([[xa, y2], [xb, y2]], 2.4, WOOD[0]);
  }
  s += limb([[11, 88], [29, 88]], 2.4, WOOD[0]);
  // ladder up the front
  s += limb([[17, 91], [18, 42]], 1.8, WOOD[0]) + limb([[23, 91], [22, 42]], 1.8, WOOD[0]);
  for (let y = 86; y > 44; y -= 7) s += `<path d="M17.6 ${y} H22.4" stroke="${OL}" stroke-width="2.6" stroke-linecap="round"/><path d="M17.6 ${y} H22.4" stroke="${WOOD[1]}" stroke-width="1" stroke-linecap="round"/>`;
  // front legs
  s += limb([[6, 93], [11, 40]], 4, WOOD[0]) + limb([[34, 93], [29, 40]], 4, WOOD[0]);
  s += cel(R(3, 91, 7, 3.6, 1.2), STONE2[0], STONE2[1], -1, -1) + cel(R(30, 91, 7, 3.6, 1.2), STONE2[0], STONE2[1], -1, -1);
  // platform and railing
  s += cel(R(5, 37, 30, 5.4, 1.4), WOOD[0], WOOD[1], 0, -1.2);
  s += `<path d="M8 38 V30 M32 38 V30" stroke="${OL}" stroke-width="${2.6 + 1.8}" stroke-linecap="round"/><path d="M8 38 V30 M32 38 V30" stroke="${WOOD[0]}" stroke-width="2.6" stroke-linecap="round"/>`;
  // lookout archer
  s += head('south', 20, 24, 'hood', T, 0);
  s += cel(R(6, 29, 28, 9, 1.4), WOOD[0], WOOD[1], 0, -1);
  for (const x of [11.5, 17, 22.5, 28]) s += `<path d="M${x} 29.6 V37.6" stroke="${WOOD[1]}" stroke-width="1.1"/>`;
  s += cel(R(5, 28, 30, 3.2, 1.2), WOOD[0], WOOD[1], 0, -1);
  // posts and shingle roof
  s += limb([[9, 29], [9, 12]], 2.6, WOOD[1]) + limb([[31, 29], [31, 12]], 2.6, WOOD[1]);
  s += cel(PA('M2 14 L20 -2 L38 14Z'), '#a0623a', '#6b3a1e', -4, -1.5);
  for (const [x1, y1, x2, y2] of [[6, 12, 34, 12], [10, 8, 30, 8], [14, 4, 26, 4]]) s += `<path d="M${x1} ${y1} H${x2}" stroke="#6b3a1e" stroke-width="0.9" opacity=".8"/>`;
  s += cel(R(1, 12.4, 38, 3.4, 1.4), WOOD[0], WOOD[1], 0, -1);
  // signal bell hanging from the eave
  s += `<path d="M33 14 V18" stroke="${OL}" stroke-width="1"/>` + cel(PA('M30.4 22 Q30.4 17.6 33 17.4 Q35.6 17.6 35.6 22Z'), GOLDM[0], GOLDM[1], -0.6, -0.6);
  // team flag on the roof apex
  s += limb([[20, -1], [20, -12]], 1.5, WOOD[0]);
  s += cel(PA('M21 -12 L33 -8.6 L21 -5Z'), T.m, T.d, -1, -0.5);
  return { svg: s + '</g>', W, H, ax: 20, ay: 98 };
}
function palisade(T) {
  const W = 32;
  const H = 44;
  let s = SHADOW(16, 36, 16, 4.2);
  // back row of stakes (shaded), staggered
  for (let i = 0; i < 6; i++) {
    const x = i * 6.4 - 3.2;
    const top = 8 + (i % 2) * 3;
    s += cel(PA(`M${f(x)} 34 V${top + 6} L${f(x + 3.2)} ${top - 2} L${f(x + 6.4)} ${top + 6} V34Z`), WOOD[1], '#5f3416', -1, 0);
  }
  // front stakes
  for (let i = 0; i < 5; i++) {
    const x = i * 6.4;
    const top = 6 + ((i * 7) % 3) * 2;
    s += cel(PA(`M${f(x)} 36 V${top + 7} L${f(x + 3.2)} ${top - 2} L${f(x + 6.4)} ${top + 7} V36Z`), WOOD[0], WOOD[1], -1.6, 0);
    s += `<path d="M${f(x + 3.2)} ${top + 3} V34" stroke="${WOOD[1]}" stroke-width="0.8" opacity=".6"/>`;
  }
  // rope lashings
  for (const y of [17, 29]) s += `<path d="M0 ${y} H32" stroke="${OL}" stroke-width="3.6"/><path d="M0 ${y} H32" stroke="${SACK[0]}" stroke-width="1.8" stroke-dasharray="3 1.6"/>`;
  // team cloth strip tied across the stakes
  s += cel(PA('M0 20.4 H32 V25.8 L28 24.6 L24 25.8 L20 24.6 L16 25.8 L12 24.6 L8 25.8 L4 24.6 L0 25.8Z'), T.m, T.d, -3, -0.6);
  return { svg: s, W, H, ax: 16, ay: 34 };
}
// border flag: a stake with a stone cairn at its foot and a big team cloth banner (no figures, no script)
function flagPost(T) {
  const W = 32;
  const H = 60;
  let s = SHADOW(16, 52, 12, 3.4);
  // stone cairn
  s += cel(PA('M6 52 Q6 44 12 42 L20 42 Q26 44 26 52Z'), STONE[0], STONE[1], -1.6, -0.6);
  s += cel(PA('M10 44 Q10 40 16 39 Q22 40 22 44Z'), STONE2[0], STONE2[1], -1, -0.4);
  // pole
  s += limb([[16, 42], [16, 4]], 2.4, WOOD[1]) + limb([[16, 42], [16, 4]], 1.2, WOOD[0]);
  s += cel(C(16, 3.5, 2.2), NUG[0], NUG[1], -0.6, -0.6);
  // swallow-tail banner
  s += cel(PA('M17 7 H31 L27 14 L31 21 L27 28 H17Z'), T.m, T.d, -3, -0.8);
  s += `<path d="M19 12 H27" stroke="${CREAM[0]}" stroke-width="1.4"/>`;
  return { svg: s, W, H, ax: 16, ay: 52 };
}
// dock: 2x2 wooden pier on posts over water, winch crane, barrels, rope coil, team pennant
function dock(T) {
  const W = 84;
  const H = 72;
  let s = SHADOW(42, 66, 38, 5.5);
  // posts running down into the water, with ripple rings at their feet
  for (const x of [9, 27, 45, 63, 76]) {
    s += cel(R(x - 2.2, 44, 4.4, 22, 1.2), WOOD[0], WOOD[1], -1.2, 0);
    s += `<ellipse cx="${x}" cy="66" rx="4.6" ry="1.5" fill="none" stroke="${WATER[0]}" stroke-width="0.9" opacity=".85"/>`;
  }
  // cross beam under the deck
  s += cel(R(5, 42, 74, 3.6, 1), WOOD[1], '#5f3416', 0, -0.8);
  // deck planks: lit top, darker front lip, seams
  s += cel(R(3, 32, 78, 9, 1.6), WOOD[0], WOOD[1], -1.2, -0.8);
  s += `<path d="M3 36 H81 M3 39 H81" stroke="${WOOD[1]}" stroke-width="0.9" opacity=".8"/>`;
  for (const x of [15, 27, 39, 51, 63, 75]) s += `<path d="M${x} 32.6 V36" stroke="${WOOD[1]}" stroke-width="0.9" opacity=".8"/>`;
  // barrels standing on the deck
  for (const [x, y, w, h] of [[32, 20, 9, 12], [44, 22, 8, 10]]) {
    s += cel(R(x, y, w, h, 3.5), LEATH[0], LEATH[1], -1.2, -0.6);
    s += `<path d="M${x + 0.6} ${y + 3} H${x + w - 0.6} M${x + 0.6} ${y + h - 3} H${x + w - 0.6}" stroke="${METAL[1]}" stroke-width="1.2"/>`;
  }
  // rope coil on the deck
  s += cel(E(23, 35, 5, 2.4), SACK[0], SACK[1], -0.6, -0.6);
  s += `<ellipse cx="23" cy="35.2" rx="2.4" ry="1.05" fill="none" stroke="${SACK[1]}" stroke-width="1"/>`;
  // winch crane on the right: post, drum, jib, hook on a rope
  s += cel(R(64.5, 10, 3.6, 24, 1), WOOD[0], WOOD[1], -1, 0);
  s += cel(R(61, 19, 9, 6, 1.4), METAL[0], METAL[1], -0.6, -0.6);
  s += limb([[66, 12], [81, 18]], 2.4, WOOD[0]);
  s += `<path d="M80 18.5 V30" stroke="${OL}" stroke-width="1" stroke-dasharray="2 1.4"/>`;
  s += cel(C(80, 31.5, 1.8), METAL[0], METAL[1], -0.5, -0.5);
  // quay bollards on the front lip with a sagging mooring rope and a hanging coil into the water
  for (const x of [14, 70]) s += cel(R(x - 2.6, 33, 5.2, 10, 2.4), WOOD[0], WOOD[1], -1, -1) + cel(C(x, 33, 3), WOOD[0], WOOD[1], -0.8, -0.8);
  s += `<path d="M14 36 Q42 50 70 36" fill="none" stroke="${OL}" stroke-width="3.6"/><path d="M14 36 Q42 50 70 36" fill="none" stroke="${SACK[0]}" stroke-width="1.8" stroke-dasharray="3 1.6"/>`;
  // pennant on a pole at the left end, team colour
  s += limb([[6, 33], [6, 4]], 1.6, WOOD[1]);
  s += cel(PA('M7 4 L19 7.5 L7 11Z'), T.m, T.d, -1, -0.5);
  return { svg: s, W, H, ax: 42, ay: 66 };
}
// workshop: 2x2 siege workshop, timber shed with an open front, a half-built catapult frame inside,
// stacked logs and a rope coil outside, team valance and flag
function workshop(T) {
  const W = 84;
  const H = 80;
  let s = SHADOW(42, 70, 38, 7);
  // interior: dark floor and back planks
  s += `<rect x="9" y="40" width="66" height="29" rx="2" fill="#3f2a1c" ${S_()}/>`;
  s += `<path d="M9 52 H75 M9 60 H75" stroke="#5e4330" stroke-width="1"/>`;
  // half-built catapult: sled beam, uprights, unfinished throwing arm, axle and a rope loop
  s += limb([[26, 62], [34, 44]], 3.2, WOOD[1]) + limb([[58, 62], [50, 44]], 3.2, WOOD[1]);
  s += limb([[30, 52], [58, 42]], 3, WOOD[0]);
  s += cel(R(20, 61, 46, 4, 1), WOOD[0], WOOD[1], 0, -0.8);
  s += cel(C(42, 47, 2.2), METAL[0], METAL[1], -0.5, -0.5);
  s += `<path d="M30 52 q5 4 10 1" stroke="${SACK[1]}" stroke-width="1.2" fill="none"/>`;
  // open front: timber posts and beam
  for (const x of [7, 75]) s += cel(R(x - 2.2, 36, 4.4, 34, 1.2), WOOD[0], WOOD[1], -1.2, 0);
  s += cel(R(5, 37, 74, 4.6, 1.6), WOOD[0], WOOD[1], 0, -1);
  for (const x of [22, 42, 62]) s += cel(PA(`M${x - 6} 41.6 H${x + 6} V49 L${x} 46.6 L${x - 6} 49Z`), T.m, T.d, -1.6, -0.6);
  // shingled mono-pitch roof (high on the right) with a big cog on the gable and a hoist beam
  s += cel(PA('M0 41 L0 26 L84 7 L84 41Z'), '#9a6234', '#663a1c', -6, -1.5);
  for (let r = 0; r < 3; r++) s += `<path d="M0 ${f(32 + r * 3.4 - r * 0)} L84 ${f(21 + r * 7 - r * 0.2)}" stroke="#663a1c" stroke-width="1" opacity=".75"/>`;
  s += cel(R(0, 38.6, 84, 4, 1.6), WOOD[0], WOOD[1], 0, -1);
  const cog = (cx, cy, r) => {
    let d = '';
    for (let k = 0; k < 12; k++) {
      const a0 = (k / 12) * Math.PI * 2;
      const rr = k % 2 ? r : r + 3;
      const a1 = a0 + Math.PI / 12;
      d += `${k ? 'L' : 'M'}${f(cx + Math.cos(a0) * rr)} ${f(cy + Math.sin(a0) * rr)} L${f(cx + Math.cos(a1) * rr)} ${f(cy + Math.sin(a1) * rr)} `;
    }
    return cel(PA(d + 'Z'), METAL[0], METAL[1], -1, -1) + cel(C(cx, cy, r * 0.42), '#4a3a2c', '#2a1e14', -0.4, -0.4);
  };
  s += cog(22, 22, 8);
  s += cog(37, 28.6, 4.6);
  s += cel(R(70, 12, 3.4, 30, 1), WOOD[0], WOOD[1], -0.8, 0);
  s += limb([[71, 14], [54, 14]], 2.6, WOOD[0]);
  s += `<path d="M56 14 V27" stroke="${OL}" stroke-width="1" stroke-dasharray="2 1.4"/>` + cel(R(51.5, 27, 9, 4.4, 2), WOOD[0], WOOD[1], -0.8, -0.6);
  s += cel(C(56, 14, 2), METAL[0], METAL[1], -0.4, -0.4);
  // stacked logs (ends showing) and a rope coil
  for (const [x, y] of [[9, 76], [16, 76], [23, 76], [12.5, 69.5], [19.5, 69.5]]) {
    s += cel(C(x, y, 3.6), WOOD[0], WOOD[1], -1, -1) + `<circle cx="${x}" cy="${y}" r="1.4" fill="none" stroke="${WOOD[1]}" stroke-width="0.8"/>`;
  }
  s += cel(E(70, 74, 5, 2.6), SACK[0], SACK[1], -0.6, -0.6) + `<ellipse cx="70" cy="74.2" rx="2.6" ry="1.2" fill="none" stroke="${SACK[1]}" stroke-width="1"/>`;
  // team flag on the high edge
  s += limb([[77, 11], [77, 0]], 1.5, WOOD[0]);
  s += cel(PA('M64.5 0.5 L77 3 L64.5 6Z'), T.m, T.d, -1, -0.5);
  return { svg: s, W, H, ax: 42, ay: 70 };
}

// armoury: 2x2 stone forge with a chimney, an anvil and a glowing hearth under a team awning, a weapon rack of spears
// and a round shield beside it
function armoury(T) {
  const W = 84;
  const H = 84;
  let s = SHADOW(42, 74, 38, 7);
  // stone chimney at the back right, with a lit cap
  s += cel(R(58, 4, 13, 40, 1.5), STONE[0], STONE[1], -2, 0);
  s += cel(R(56, 2, 17, 5, 1.5), STONE2[0], STONE2[1], 0, -0.8);
  // main block: stone walls with mortar courses
  s += cel(R(8, 30, 68, 42, 2), STONE[0], STONE[1], -3, -1);
  for (const y of [40, 50, 60]) s += `<path d="M9 ${y} H75" stroke="${STONE[1]}" stroke-width="0.9" opacity=".7"/>`;
  for (const [x, y] of [[20, 30], [40, 30], [60, 30], [30, 40], [50, 40], [20, 50], [62, 50], [34, 60], [56, 60]]) s += `<path d="M${x} ${y} V${y + 10}" stroke="${STONE[1]}" stroke-width="0.9" opacity=".6"/>`;
  // flat timber roof edge
  s += cel(R(5, 26, 74, 6, 1.6), WOOD[0], WOOD[1], 0, -1);
  // the hearth: a dark arch with an orange glow
  s += cel(PA('M30 72 V56 Q42 44 54 56 V72Z'), '#3f2a1c', '#24170e', 0, 0);
  s += `<ellipse cx="42" cy="66" rx="8" ry="4.5" fill="#f08a2c" opacity=".9"/><ellipse cx="42" cy="66.5" rx="4.5" ry="2.4" fill="#ffd36a"/>`;
  // team awning over the hearth
  s += cel(PA('M24 50 L60 50 L64 57 L20 57Z'), T.m, T.d, -1.6, -0.6);
  for (const x of [28, 36, 44, 52]) s += `<path d="M${x} 57 l2 3 l2 -3" fill="${T.d}" stroke="${OL}" stroke-width="0.8"/>`;
  // anvil on a stump, in front of the hearth
  s += cel(R(36, 74, 12, 6, 1.4), WOOD[0], WOOD[1], -0.8, -0.6);
  s += cel(PA('M33 70 H51 L49 74 H35Z'), METAL[0], METAL[1], -0.8, -0.6);
  s += cel(PA('M51 70 L56 71 L51 72.5Z'), METAL[0], METAL[1], 0, 0);
  // weapon rack on the left: three spears leaning on a beam
  s += cel(R(4, 52, 20, 3, 1), WOOD[0], WOOD[1], 0, -0.6);
  for (const x of [7, 13, 19]) {
    s += limb([[x, 78], [x + 2, 38]], 1.6, WOOD[1]);
    s += cel(PA(`M${x + 2} 32 L${x + 4} 39 L${x} 39Z`), METAL[0], METAL[1], -0.4, -0.4);
  }
  // a round shield with the team colour, leaning on the right wall
  s += cel(C(70, 66, 7.5), T.m, T.d, -1.4, -1);
  s += cel(C(70, 66, 2.4), METAL[0], METAL[1], -0.4, -0.4);
  // team pennant on the roof's left corner
  s += limb([[7, 27], [7, 8]], 1.4, WOOD[0]);
  s += cel(PA('M8 8 L20 11 L8 14Z'), T.m, T.d, -0.8, -0.4);
  return { svg: s, W, H, ax: 42, ay: 74 };
}

// gun battery (Suleiman): a crescent of wicker gabions filled with earth around a bronze gun, stone shot stacked beside it
function battery(T) {
  const W = 84;
  const H = 76;
  let s = SHADOW(42, 68, 38, 7);
  // earth platform
  s += cel(E(42, 60, 36, 11), '#b08a56', '#7d5f35', 0, -1.4);
  // the gun, pointing up-right over the gabions
  s += cel(R(30, 50, 26, 7, 2), WOOD[0], WOOD[1], 0, -1);
  s += cel(PA('M28 46 L64 30 L67 37 L31 53Z'), BRASS[0], BRASS[1], -1.6, -1.6);
  s += cel(E(65.6, 33.4, 3, 4.4, -24), BRASS[1], '#7d5a1c', 0, 0) + `<ellipse cx="66" cy="33.2" rx="1.5" ry="2.6" transform="rotate(-24 66 33.2)" fill="#2a1e14"/>`;
  // gabions: woven baskets of earth in a ring in front
  for (const [x, y] of [[14, 56], [24, 62], [36, 66], [50, 66], [62, 62], [72, 55]]) {
    s += cel(R(x - 6, y - 12, 12, 14, 3), '#c49a5c', '#8a6534', -1.4, 0);
    for (const yy of [y - 8, y - 4, y]) s += `<path d="M${x - 6} ${yy} H${x + 6}" stroke="#8a6534" stroke-width="0.9" opacity=".8"/>`;
    s += `<ellipse cx="${x}" cy="${y - 12}" rx="6" ry="2" fill="#6b4a2a"/>`;
  }
  // stone shot pyramid and a powder keg
  for (const [x, y] of [[8, 70], [14, 70], [11, 65]]) s += cel(C(x, y, 3.2), MROCK[0], MROCK[1], -0.8, -0.8);
  s += cel(R(70, 62, 9, 11, 2.4), WOOD[0], WOOD[1], -1, 0) + `<path d="M70 65 H79 M70 70 H79" stroke="#5b5f66" stroke-width="1.2"/>`;
  // team banner
  s += limb([[18, 46], [18, 18]], 1.6, WOOD[0]);
  s += cel(PA('M19 18 L34 22 L19 27Z'), T.m, T.d, -1, -0.5);
  return { svg: s, W, H, ax: 42, ay: 68 };
}

// well (Salahuddin): a round stone well with water inside, a little team-coloured roof on two posts, a rope and a bucket
function well(T) {
  const W = 32;
  const H = 48;
  let s = SHADOW(16, 40, 15, 4);
  // posts behind the ring
  for (const x of [5, 27]) s += cel(R(x - 1.6, 12, 3.2, 26, 1), WOOD[0], WOOD[1], -0.8, 0);
  // stone ring: back lip, water, front wall
  s += cel(E(16, 30, 13, 5), STONE2[0], STONE2[1], 0, -0.6);
  s += `<ellipse cx="16" cy="30.4" rx="10" ry="3.4" fill="#3f78a8"/><ellipse cx="14" cy="29.8" rx="4" ry="1.1" fill="#9fd0ea" opacity=".8"/>`;
  s += cel(PA('M3 30 V37 Q16 44 29 37 V30 Q16 37 3 30Z'), STONE[0], STONE[1], -1.4, -0.6);
  for (const x of [9, 16, 23]) s += `<path d="M${x} ${x === 16 ? 34 : 33.2} v5.6" stroke="${STONE[1]}" stroke-width="0.8" opacity=".6"/>`;
  s += `<path d="M4 34.2 Q16 40.6 28 34.2" stroke="${STONE[1]}" stroke-width="0.8" fill="none" opacity=".6"/>`;
  // crossbeam, rope and bucket
  s += limb([[4, 15], [28, 15]], 2.2, WOOD[0]);
  s += `<path d="M16 15 V24" stroke="${OL}" stroke-width="1.6"/><path d="M16 15 V24" stroke="${SACK[0]}" stroke-width="0.8"/>`;
  s += cel(PA('M12.5 23.4 H19.5 L18.6 28.6 H13.4Z'), WOOD[0], WOOD[1], -0.6, -0.4);
  // team roof
  s += cel(PA('M1 15 L16 4 L31 15Z'), T.m, T.d, -1.6, -0.8);
  return { svg: s, W, H, ax: 16, ay: 36 };
}

// camp (Umar Mukhtar): a low dark goat-hair tent on two poles with guy ropes, a water skin and a team pennant
function camp(T) {
  const W = 44;
  const H = 46;
  let s = SHADOW(22, 39, 19, 4);
  // guy ropes
  s += `<path d="M3 38 L10 22 M41 38 L34 22" stroke="${SACK[1]}" stroke-width="0.9"/>`;
  // tent body: a sagging dark roof over an open front
  s += cel(PA('M5 38 L9 22 Q22 15 35 22 L39 38Z'), '#5a4636', '#3a2c22', -1.6, -0.8);
  s += `<path d="M9 22 Q22 26 35 22" stroke="#2c2018" stroke-width="1" fill="none"/>`;
  for (const x of [15, 22, 29]) s += `<path d="M${x} ${x === 22 ? 17.6 : 19} L${x + (x - 22) * 0.35} 38" stroke="#46362a" stroke-width="0.8" opacity=".8"/>`;
  // open front with a striped rug inside
  s += cel(PA('M16 38 L19 27 H25 L28 38Z'), '#2a1e16', '#1c140e', 0, 0);
  s += `<path d="M17.4 34 H26.6 M18.2 31 H25.8" stroke="${T.m}" stroke-width="1.3"/>`;
  // poles and a team pennant on the tallest
  s += limb([[22, 18], [22, 4]], 1.6, WOOD[0]);
  s += cel(PA('M23 5 L34 8 L23 12Z'), T.m, T.d, -1, -0.4);
  // water skin by the door
  s += cel(E(36, 36, 3.2, 2.4), SACK[0], SACK[1], -0.6, -0.4);
  return { svg: s, W, H, ax: 22, ay: 38 };
}

// market (Harun): a 2x2 stall plaza with a big team-striped awning, stacked crates, sacks and a scale
function market(T) {
  const W = 84;
  const H = 76;
  let s = SHADOW(42, 68, 38, 6);
  s += cel(E(42, 60, 36, 11), '#cdb27a', '#9a8250', 0, -1.2); // trodden plaza
  s += cel(R(10, 40, 64, 22, 3), '#8a5a32', '#5c3a1e', -1, -0.8); // counter / stall body
  s += `<path d="M12 50 H72 M12 56 H72" stroke="#5c3a1e" stroke-width="1" opacity=".7"/>`;
  for (const x of [14, 70]) s += limb([[x, 40], [x, 14]], 2.6, WOOD[1]) + limb([[x, 40], [x, 14]], 1.4, WOOD[0]); // posts
  // awning of alternating stripes
  s += cel(PA('M6 18 L78 18 L72 32 L12 32Z'), CREAM[0], CREAM[1], -1.6, -0.8);
  for (let k = 0; k < 5; k++) s += `<path d="M${12 + k * 12} 18 L${14 + k * 10} 32 L${24 + k * 10} 32 L${24 + k * 12} 18Z" fill="${T.m}" opacity=".95"/>`;
  s += `<path d="M6 18 L78 18 L72 32 L12 32Z" fill="none" ${S_()}/>`;
  // goods: sacks, crates, a pot
  s += cel(C(24, 46, 5), SACK[0], SACK[1], -1, -1) + cel(C(34, 47, 4.4), SACK[0], SACK[1], -1, -1);
  s += cel(R(46, 42, 11, 10, 1.5), WOOD[0], WOOD[1], -1, 0) + `<path d="M46 47 H57 M51.5 42 V52" stroke="${WOOD[1]}" stroke-width="1"/>`;
  s += cel(E(64, 48, 4, 5), '#b5483a', '#7a2c20', -0.8, -0.6);
  // coin pennant
  s += limb([[42, 18], [42, 6]], 1.4, WOOD[0]) + cel(PA('M43 6 l10 3 l-10 3Z'), T.m, T.d, -0.6, -0.4);
  return { svg: s, W, H, ax: 42, ay: 68 };
}

const BUILD = { citadel, barracks, stable, goldMine, archerTower: tower, watchtower, palisade, dock, workshop, flag: flagPost, armoury, well, battery, camp, market };
for (const [name, fn] of Object.entries(BUILD)) {
  for (const team of Object.keys(TEAMS)) {
    const b = fn(TEAMS[team]);
    writeFileSync(join(OUT, `${name}_${team}.png`), render(wrapSvg(b.W, b.H, b.svg), b.W, b.H));
    manifest.buildings[name] = { w: b.W, h: b.H, ax: b.ax, ay: b.ay, team: true };
  }
}
// ---------------------------------------------------------------- neutral monuments (point_<name>.png)
// No team colour: the client draws the owner's flag on top at runtime. Palette, outline and light match the units.
// Ground anchor: ax = horizontal centre of the footprint, ay = ground line under the footprint (1x px).
const MON = {
  SAND: ['#e8cf9c', '#b8925a'],
  SAND_D: ['#cfb07a', '#8f6b3c'],
  SAND_L: ['#f3e3b8', '#c4a774'],
  BRICK: '#8f6b3c',
  TEAL: ['#3fa8a0', '#1f6b68'],
  TILE: ['#f3e6c4', '#c9b07a'],
  TILE_TEAL: '#2f7f7a',
  LIME: ['#f0e2bf', '#c4a774'],
  LIME_LINE: '#8f7a52',
  PALM: ['#7fb356', '#3f6b2a'],
  DATE: ['#8a5226', '#4a2a10'],
  REED: ['#c9b35e', '#7c6a2c'],
  POOL: ['#8fd3e6', '#2c6f91'],
  DARK: '#2a1a10',
};
const mStar = (x, y, r) =>
  `<path d="M${f(x)} ${f(y - r)} L${f(x + r * 0.28)} ${f(y - r * 0.28)} L${f(x + r)} ${f(y)} L${f(x + r * 0.28)} ${f(y + r * 0.28)} L${f(x)} ${f(y + r)} L${f(x - r * 0.28)} ${f(y + r * 0.28)} L${f(x - r)} ${f(y)} L${f(x - r * 0.28)} ${f(y - r * 0.28)}Z" fill="#ffffff" stroke="${OL}" stroke-width="0.6"/>`;
const mPoly = (pts, w, col) => {
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join(' ');
  return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
};

function mosque() {
  const W = 110;
  const H = 120;
  let s = SHADOW(55, 113, 52, 6);
  // ruined east wall stub, behind everything
  s += cel(PA('M84 112 V78 L88 74 L92 80 L96 72 L99 78 L99 112Z'), MON.SAND_D[0], MON.SAND_D[1], -2, 0);
  s += `<path d="M90 86 L94 92 L90 98" stroke="${OL}" stroke-width="0.9" fill="none" opacity=".6"/>`;
  // main hall: sandstone walls with a jagged, partly collapsed top
  s += cel(PA('M14 112 V66 L24 62 L30 68 L38 60 L46 64 L52 58 L60 63 L68 66 L76 60 L84 70 V112Z'), MON.SAND[0], MON.SAND[1], -2.6, 0);
  s += brick(14, 66, 70, 46, 6, 7, MON.BRICK);
  // cracked teal dome with a notch broken out of its right shoulder
  s += cel(PA('M24 64 C24 44 34 34 46 34 L56 37 L53 42 L62 44 C68 48 72 55 72 64Z'), MON.TEAL[0], MON.TEAL[1], -2.4, -1.4);
  s += mPoly([[38, 40], [42, 46], [39, 51], [45, 56], [42, 60]], 1, OL);
  s += shine(38, 46, 2.6, 1, 60, 0.7);
  // cream band with a geometric lozenge pattern
  s += cel(R(22, 61, 52, 5, 1), MON.TILE[0], MON.TILE[1], 0, -0.8);
  for (let x = 26; x < 74; x += 6) s += `<path d="M${x} 61.6 L${x + 2} 63.5 L${x} 65.4 L${x - 2} 63.5Z" fill="${MON.TILE_TEAL}"/>`;
  // gold finial on the dome
  s += limb([[46, 34], [46, 21]], 1.8, NUG[1]) + limb([[46, 34], [46, 21]], 0.9, NUG[0]);
  s += cel(C(46, 19.5, 2.8), NUG[0], NUG[1], -0.8, -0.8);
  // dark pointed-arch doorway
  s += `<path d="M41 112 V96 Q41 84 49 76 Q57 84 57 96 V112Z" fill="${MON.DARK}" ${S_()}/>`;
  s += `<path d="M45 112 V98 Q45 90 49 84" stroke="#5e4330" stroke-width="1" fill="none"/>`;
  // geometric tile band to the left of the door
  for (const x of [22, 28, 34]) s += `<path d="M${x} 88 L${x + 2.6} 90.6 L${x} 93.2 L${x - 2.6} 90.6Z" fill="${MON.TILE_TEAL}" stroke="${OL}" stroke-width="0.5"/>`;
  s += mPoly([[26, 76], [30, 84], [27, 92]], 1, OL);
  // snapped minaret on the left with a visible spiral stair and a dark window
  s += cel(PA('M2 112 V44 L4 42 L6 37 L9 41 L11 36 L14 40 V112Z'), MON.SAND_D[0], MON.SAND_D[1], -1.6, 0);
  s += `<path d="M5 108 H10 V103 H5 V98 H10 V93 H5 V88 H10 V83 H5 V78 H10 V73 H5 V68 H10 V63 H5 V58" stroke="${MON.SAND[1]}" stroke-width="1.6" fill="none" stroke-linejoin="round" opacity=".9"/>`;
  s += cel(R(0, 56, 16, 4, 1), MON.SAND_L[0], MON.SAND_L[1], -1, -0.8);
  s += `<path d="M5 52 V49 Q5 46 7.5 46 Q10 46 10 49 V52Z" fill="${MON.DARK}" ${S_(1.2)}/>`;
  // rubble and broken masonry at the base
  for (const [x, y, rx, ry, r] of [[30, 110, 5, 2.6, -8], [42, 112, 3.6, 2.2, 10], [68, 111, 4.6, 2.6, -4], [100, 110, 3.4, 2.2, 14], [24, 111, 3, 2, 0]]) {
    s += cel(E(x, y, rx, ry, r), MON.SAND[0], MON.SAND[1], -0.8, -0.8);
  }
  return { svg: s, W, H, ax: 55, ay: 112 };
}

function ruinTower() {
  const W = 44;
  const H = 80;
  let s = SHADOW(22, 74, 18, 4.4);
  // tower shaft with brick courses and a dark arrow slit
  s += cel(R(6, 22, 32, 52, 2), MON.SAND[0], MON.SAND[1], -3.2, 0);
  s += brick(6, 22, 32, 52, 6, 3, MON.BRICK);
  s += `<path d="M10 50 L15 56 L11 62 L17 70" stroke="${OL}" stroke-width="1.1" fill="none" opacity=".7"/>`;
  s += `<rect x="20.5" y="36" width="3" height="12" rx="1.2" fill="${MON.DARK}" ${S_(1.4)}/>`;
  // cornice band and broken crenellations (one merlon missing, one cut short)
  s += cel(R(4, 18, 36, 6, 1.4), MON.SAND_L[0], MON.SAND_L[1], -2, -1);
  s += cel(R(5, 11, 8, 8, 1), MON.SAND_L[0], MON.SAND_L[1], -1.8, -1);
  s += cel(R(20, 14, 7, 5, 1), MON.SAND_L[0], MON.SAND_L[1], -1.8, -1);
  s += cel(R(31, 9, 7, 10, 1), MON.SAND_L[0], MON.SAND_L[1], -1.8, -1);
  // fallen stones at the base
  for (const [x, y, rx, ry, r] of [[4, 77, 4, 2.6, -10], [40, 77, 4.6, 3, 20], [15, 78, 3.2, 2.2, 0], [27, 79, 2.6, 1.8, 8]]) {
    s += cel(E(x, y, rx, ry, r), MON.SAND_D[0], MON.SAND_D[1], -0.8, -0.8);
  }
  return { svg: s, W, H, ax: 22, ay: 74 };
}

function oasis() {
  const W = 112;
  const H = 96;
  let s = SHADOW(56, 90, 52, 6);
  // date palms behind the pond: trunk with rings, drooping fronds, date clusters
  const palm = (bx, by, tx, ty, seed) => {
    let p = '';
    for (const t of [0.25, 0.45, 0.65, 0.85]) {
      const x = bx + (tx - bx) * t;
      const y = by + (ty - by) * t;
      p += `<path d="M${f(x - 2.2)} ${f(y)} H${f(x + 2.2)}" stroke="${WOOD[1]}" stroke-width="0.9" opacity=".8"/>`;
    }
    p = limb([[bx, by], [tx, ty]], 4.2, WOOD[0]) + p;
    const angs = [-172, -140, -104, -70, -36, -8];
    angs.forEach((a0, k) => {
      const a = a0 + ((seed * 13 + k * 7) % 9) - 4;
      const top = [tx, ty];
      const mid = add(top, dirv(a), 9);
      mid[1] -= 1.5;
      const tip = add(top, dirv(a), 17);
      tip[1] += 5;
      p += limb([top, mid, tip], 3.2, k % 2 ? MON.PALM[1] : MON.PALM[0]);
    });
    p += cel(C(tx, ty, 2.4), MON.PALM[0], MON.PALM[1], -0.6, -0.6);
    p += cel(C(tx - 2.6, ty + 4.2, 1.9), MON.DATE[0], MON.DATE[1], -0.5, -0.5) + cel(C(tx + 1.6, ty + 5.2, 1.9), MON.DATE[0], MON.DATE[1], -0.5, -0.5);
    return p;
  };
  s += palm(50, 66, 54, 20, 1);
  s += palm(20, 72, 22, 26, 2);
  s += palm(80, 70, 84, 30, 3);
  s += palm(100, 74, 102, 42, 4);
  // sandy rim and the pond with sparkling highlights
  s += cel(E(56, 81, 47, 13.5), MON.SAND[0], MON.SAND[1], -1.4, -2);
  s += cel(E(56, 81, 41, 10), MON.POOL[0], MON.POOL[1], -2, -2);
  s += mPoly([[24, 82], [30, 80.6], [36, 82]], 1.1, '#ffffff');
  s += mPoly([[64, 84], [70, 82.6], [76, 84]], 1.1, '#ffffff');
  s += mPoly([[48, 76], [53, 75], [58, 76]], 0.9, '#ffffff');
  for (const [x, y, r] of [[38, 77, 2.2], [82, 80, 2], [60, 88, 2.4]]) s += mStar(x, y, r);
  // reeds along the near edge, a few rocks
  for (const [x, y, dx, h] of [[16, 86, 2, 16], [20, 88, -2, 14], [92, 84, 3, 18], [96, 86, 1, 12]]) {
    s += limb([[x, y], [x + dx, y - h]], 1.8, MON.REED[0]);
    s += cel(E(x + dx, y - h - 1.4, 1.1, 2.6), MON.REED[1], MON.DATE[1], -0.4, -0.4);
  }
  for (const [cx, cy, sc] of [[12, 88, 1], [104, 90, 1.1], [72, 74, 0.7]]) {
    s += cel(PA(`M${f(cx - 8 * sc)} ${f(cy + 1)} L${f(cx - 4 * sc)} ${f(cy - 6 * sc)} L${f(cx + 3 * sc)} ${f(cy - 7 * sc)} L${f(cx + 8 * sc)} ${f(cy + 1)} L${f(cx + 4 * sc)} ${f(cy + 4 * sc)} L${f(cx - 5 * sc)} ${f(cy + 4 * sc)}Z`), ROCK[0], ROCK[1], -1.6, -1.2);
  }
  return { svg: s, W, H, ax: 56, ay: 86 };
}

function ruins() {
  const W = 104;
  const H = 80;
  let s = SHADOW(52, 72, 46, 6);
  // low broken wall at the back
  s += cel(PA('M60 62 L63 56 L69 58 L75 52 L82 56 L90 53 L98 57 V66 H60Z'), MON.SAND[0], MON.SAND[1], -2.2, 0);
  s += mPoly([[70, 60], [74, 64], [71, 66]], 0.9, OL);
  // three columns: left and right with capitals, centre broken off
  const column = (x, top, base, cap) => {
    let p = '';
    if (cap) p += cel(R(x - 7, top - 4, 14, 4, 1), MON.SAND_L[0], MON.SAND_L[1], -1.2, -0.8);
    p += cel(R(x - 5, top, 10, base - top - 4), STONE[0], STONE[1], -2.2, 0);
    for (const dx of [-2.5, 0, 2.5]) p += `<path d="M${f(x + dx)} ${f(top + 4)} V${f(base - 6)}" stroke="${STONE[1]}" stroke-width="0.9" opacity=".7"/>`;
    p += cel(R(x - 7, base - 4, 14, 4, 1), MON.SAND_L[0], MON.SAND_L[1], -1.2, -0.8);
    return p;
  };
  s += column(18, 24, 70, true);
  s += cel(PA('M43 70 V44 L45 41 L47 46 L50 39 L53 42 L56 36 L58 70Z'), STONE[0], STONE[1], -2.2, 0);
  s += cel(R(41, 66, 18, 4, 1), MON.SAND_L[0], MON.SAND_L[1], -1.2, -0.8);
  s += column(80, 30, 70, true);
  // fallen drum on the ground (end face showing)
  s += cel(R(26, 67, 18, 12, 3), STONE2[0], STONE2[1], -2, 0);
  s += cel(E(26, 73, 3.4, 6), STONE[0], STONE[1], -1, 0);
  s += `<path d="M32 68 V78 M37 68 V78" stroke="${STONE2[1]}" stroke-width="0.9" opacity=".7"/>`;
  // rubble
  for (const [x, y, rx, ry, r] of [[52, 74, 3.2, 2, 12], [62, 76, 2.4, 1.6, -6], [90, 74, 3, 2, 18], [8, 74, 2.8, 1.8, -8]]) {
    s += cel(E(x, y, rx, ry, r), STONE2[0], STONE2[1], -0.8, -0.8);
  }
  // gold coins glinting in the rubble
  for (const [x, y] of [[48, 74], [54, 70], [63, 72], [71, 76], [84, 70]]) s += cel(E(x, y, 2.6, 1.5, -10), NUG[0], NUG[1], -0.6, -0.6);
  for (const [x, y, r] of [[49, 66, 2.2], [76, 68, 2.4], [60, 64, 1.8]]) s += mStar(x, y, r);
  return { svg: s, W, H, ax: 52, ay: 72 };
}

function pyramid() {
  // Seen from a corner so it reads as a solid: the left face catches the light, the right face is in shade.
  const W = 170;
  const H = 150;
  const CX = 85;
  const Wp = [10, 116], Sp = [CX, 142], Ep = [160, 116], A = [CX, 20];
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const poly = (pts, fill, st) => `<path d="M${pts.map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')}Z" fill="${fill}" ${st ?? S_()}/>`;
  const N = 12;
  // ground shadow and a sandy plinth around the base
  let s = `<ellipse cx="${CX + 14}" cy="128" rx="82" ry="15" fill="#1b2a10" opacity=".3"/>`;
  s += poly([[2, 117], [CX, 150], [168, 117], [CX, 84]], MON.SAND[1], S_());
  s += poly([[6, 116], [CX, 147], [164, 116], [CX, 88]], MON.SAND[0], 'stroke="none"');
  // the two visible faces
  s += poly([Wp, Sp, A], MON.LIME[0]);
  s += poly([Sp, Ep, A], MON.LIME[1]);
  s += poly([Sp, Ep, A], '#6b5330', 'opacity=".24" stroke="none"');
  // courses of stone: a line across each face per course, with staggered joints
  const L = (t) => lerp(Wp, A, t), M = (t) => lerp(Sp, A, t), R = (t) => lerp(Ep, A, t);
  for (let i = 1; i < N; i++) {
    const t = i / N;
    s += `<path d="M${f(L(t)[0])} ${f(L(t)[1])} L${f(M(t)[0])} ${f(M(t)[1])} L${f(R(t)[0])} ${f(R(t)[1])}" fill="none" stroke="${MON.LIME_LINE}" stroke-width="1" opacity=".75"/>`;
  }
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1) / N;
    const cols = Math.max(2, Math.round(7 * (1 - t0)));
    for (let k = 1; k < cols; k++) {
      const u = (k + (i % 2 ? 0.5 : 0)) / cols;
      if (u >= 1) continue;
      for (const [P, Q] of [[L, M], [M, R]]) {
        const a0 = lerp(P(t0), Q(t0), u), a1 = lerp(P(t1), Q(t1), u);
        s += `<path d="M${f(a0[0])} ${f(a0[1])} L${f(a1[0])} ${f(a1[1])}" stroke="${MON.LIME_LINE}" stroke-width=".7" opacity=".5"/>`;
      }
    }
  }
  // bright ridge along the front corner, dark ridge on the back-left edge is hidden
  s += `<path d="M${Sp[0]} ${Sp[1]} L${A[0]} ${A[1]}" stroke="#fff7e0" stroke-width="1.6" opacity=".55" stroke-linecap="round"/>`;
  // gold pyramidion
  const t = 0.87;
  s += poly([L(t), M(t), A], NUG[0], S_(1.6));
  s += poly([M(t), R(t), A], NUG[1], S_(1.6));
  s += shine(A[0] - 3.5, A[1] + 7, 1.6, 0.7, -60, 0.9);
  // dark doorway with a lintel, in the lit face near the front corner
  const door = (u0, u1, t0, t1) => [lerp(L(t0), M(t0), u0), lerp(L(t0), M(t0), u1), lerp(L(t1), M(t1), u1), lerp(L(t1), M(t1), u0)];
  s += poly(door(0.5, 0.66, 0.03, 0.2), MON.DARK, S_());
  s += poly(door(0.47, 0.69, 0.2, 0.235), MON.LIME[0], S_(1.2));
  return { svg: s, W, H, ax: CX, ay: 142 };
}

function goldVein() {
  const W = 84;
  const H = 72;
  let s = SHADOW(42, 66, 40, 6);
  // grey-brown rock outcrop with two facets
  s += cel(PA('M4 66 L8 42 L22 26 L38 18 L56 22 L70 34 L80 52 L80 66Z'), ROCK[0], ROCK[1], -5, -3);
  s += mPoly([[22, 26], [30, 40], [24, 66]], 1.2, ROCK[1]);
  s += mPoly([[56, 22], [50, 40], [62, 66]], 1.2, ROCK[1]);
  // thick gold veins, each with a bright highlight line
  const veins = [
    [[10, 60], [20, 48], [28, 52], [36, 38], [48, 42], [58, 30]],
    [[42, 64], [50, 54], [60, 56], [66, 46], [74, 40]],
    [[16, 36], [24, 30], [30, 22]],
  ];
  for (const v of veins) {
    s += limb(v, 3.4, NUG[0]);
    s += mPoly(v, 0.8, '#fff7c8');
  }
  // sparkles on the veins
  for (const [x, y, r] of [[30, 46, 2.6], [56, 34, 2.4], [70, 48, 2], [24, 30, 1.8]]) s += mStar(x, y, r);
  // loose nuggets at the foot of the outcrop
  for (const [x, y, r] of [[14, 65, 2.6], [30, 63, 2.1], [64, 65, 2.8], [74, 61, 1.8]]) s += cel(C(x, y, r), NUG[0], NUG[1], -0.6, -0.7);
  return { svg: s, W, H, ax: 42, ay: 66 };
}

const POINTS = { mosque, ruinTower, oasis, ruins, pyramid, goldVein };
manifest.points = {};
for (const [name, fn] of Object.entries(POINTS)) {
  const p = fn();
  writeFileSync(join(OUT, `point_${name}.png`), render(wrapSvg(p.W, p.H, p.svg), p.W, p.H));
  manifest.points[name] = { w: p.W, h: p.H, ax: p.ax, ay: p.ay };
}
// ---------------------------------------------------------------- construction + damage overlays and rubble (neutral, no team colour)
// Same canvas size and anchor as the building sprites of that footprint, so they can be drawn at the building's position.
const FOOT = {
  '1x1': { W: 48, H: 84, ax: 22, ay: 76, x0: 5, x1: 39, top: 32, rx: 19, cx: 22 },
  '2x2': { W: 84, H: 80, ax: 42, ay: 70, x0: 7, x1: 77, top: 12, rx: 38, cx: 42 },
  '3x3': { W: 140, H: 150, ax: 70, ay: 140, x0: 4, x1: 136, top: 22, rx: 64, cx: 70 },
};
function lcg(seed) {
  let a = seed >>> 0;
  return () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function scaffold(fp) {
  const { W, H, ax, ay, x0, x1, top, cx, rx } = fp;
  const gy = ay;
  const levels = 3;
  const wd = x1 - x0;
  let s = '';
  const pole = (x, y0, y1, w, c) => limb([[x, y0], [x, y1]], w, c);
  const px = [x0, x0 + wd * 0.5, x1];
  const ys = [];
  for (let k = 0; k <= levels; k++) ys.push(gy - 3 - ((gy - 3 - top) * k) / levels);
  // back row (shaded), then braces, planks, front row
  for (const x of [x0 + 4, x1 - 4]) s += pole(x, gy - 8, top + 2, 2.6, WOOD[1]);
  s += limb([[x0 + 4, ys[0] - 4], [x1 - 4, ys[1]]], 1.6, WOOD[1]);
  for (let k = 1; k <= levels; k++) {
    const y = ys[k];
    s += cel(R(x0 - 2, y, wd + 4, 3.8, 1), WOOD[0], WOOD[1], 0, -0.8);
    for (let x = x0 + 6; x < x1 - 4; x += 9) s += `<path d="M${f(x)} ${f(y + 0.4)} v3" stroke="${WOOD[1]}" stroke-width=".8"/>`;
  }
  for (const x of px) {
    s += pole(x, gy, top - 2, 3.2, WOOD[0]);
    s += `<ellipse cx="${x}" cy="${gy}" rx="4" ry="1.5" fill="#1b2a10" opacity=".3"/>`;
  }
  for (let k = 0; k < levels; k++) {
    s += limb([[px[0], ys[k]], [px[1], ys[k + 1]]], 1.8, WOOD[1]);
    s += limb([[px[2], ys[k]], [px[1], ys[k + 1]]], 1.8, WOOD[1]);
  }
  // rope lashings and a ladder on the front-left
  for (const x of px) for (let k = 1; k <= levels; k++) s += `<path d="M${x - 2.4} ${f(ys[k] + 1.8)} h4.8" stroke="${SACK[0]}" stroke-width="1.6"/>`;
  const lx = x0 + wd * 0.22;
  s += limb([[lx, gy], [lx + 3, ys[levels] + 2]], 1.6, WOOD[0]) + limb([[lx + 6, gy], [lx + 9, ys[levels] + 2]], 1.6, WOOD[0]);
  for (let k = 0; k < 6; k++) {
    const t = k / 6;
    s += `<path d="M${f(lx + 3 * t)} ${f(gy - (gy - ys[levels] - 2) * t)} h6" stroke="${WOOD[1]}" stroke-width="1.4" stroke-linecap="round"/>`;
  }
  // a plank stack and a pulley at the top
  s += cel(R(x1 - 14, gy - 4, 16, 4, 1), WOOD[0], WOOD[1], 0, -0.8) + cel(R(x1 - 12, gy - 8, 13, 4, 1), WOOD[0], WOOD[1], 0, -0.8);
  s += limb([[px[1], top - 2], [px[1] + 8, top - 2]], 2, WOOD[0]) + `<path d="M${px[1] + 8} ${top - 1} V${top + 8}" stroke="${OL}" stroke-width="1" stroke-dasharray="2 1.4"/>`;
  void W; void H; void cx; void rx;
  return { svg: s, ...fp };
}
function damage(fp, stage, seed) {
  const { x0, x1, top, ay } = fp;
  const rnd = lcg(seed + stage * 977);
  const wd = x1 - x0;
  const hh = ay - top - 6;
  let s = '';
  // scorch marks first (soft dark blotches and soot streaks from the bottom up)
  const nScorch = stage === 1 ? 2 : 5;
  for (let k = 0; k < nScorch; k++) {
    const x = x0 + wd * (0.12 + rnd() * 0.76);
    const y = top + hh * (0.3 + rnd() * 0.6);
    const r = (stage === 1 ? 0.07 : 0.1) * wd * (0.7 + rnd() * 0.6);
    s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 0.8)}" fill="#1c1410" opacity="${stage === 1 ? 0.32 : 0.45}"/>`;
    s += `<path d="M${f(x - r * 0.4)} ${f(y)} Q${f(x - r * 0.2)} ${f(y - r * 1.6)} ${f(x + r * 0.2 + rnd() * 2)} ${f(y - r * 2.6)}" fill="none" stroke="#1c1410" stroke-width="${f(r * 0.5)}" stroke-linecap="round" opacity=".28"/>`;
  }
  // cracks: jagged polylines with a pale edge
  const nCrack = stage === 1 ? 3 : 7;
  for (let k = 0; k < nCrack; k++) {
    let x = x0 + wd * (0.1 + rnd() * 0.8);
    let y = top + hh * (0.15 + rnd() * 0.5);
    const len = 3 + Math.floor(rnd() * 3) + stage;
    let d = `M${f(x)} ${f(y)}`;
    for (let j = 0; j < len; j++) {
      x += (rnd() - 0.5) * 7;
      y += 3 + rnd() * 5 * (stage === 1 ? 1 : 1.3);
      d += ` L${f(x)} ${f(y)}`;
    }
    s += `<path d="${d}" fill="none" stroke="#fff3d0" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity=".5" transform="translate(.8 .8)"/>`;
    s += `<path d="${d}" fill="none" stroke="${OL}" stroke-width="${stage === 1 ? 1.3 : 1.8}" stroke-linecap="round" stroke-linejoin="round" opacity=".92"/>`;
  }
  if (stage === 2) {
    // knocked-out chips of masonry
    for (let k = 0; k < 4; k++) {
      const x = x0 + wd * (0.15 + rnd() * 0.7);
      const y = top + hh * (0.2 + rnd() * 0.6);
      s += `<path d="M${f(x)} ${f(y)} l${f(3 + rnd() * 3)} ${f(rnd() * 2)} l${f(-1 + rnd() * 2)} ${f(3 + rnd() * 2)} l${f(-3 - rnd() * 2)} ${f(-0.5)}Z" fill="#2a1a10" stroke="${OL}" stroke-width=".8" opacity=".85"/>`;
    }
  }
  return { svg: s, ...fp };
}
function rubble(fp, seed) {
  const { cx, ay, rx } = fp;
  const rnd = lcg(seed);
  let s = SHADOW(cx, ay - 1, rx * 0.95, rx * 0.2);
  s += `<ellipse cx="${cx}" cy="${ay - 2}" rx="${f(rx * 0.78)}" ry="${f(rx * 0.17)}" fill="#2a2018" opacity=".55"/>`;
  const n = Math.round(rx / 2.6);
  for (let k = 0; k < n; k++) {
    const t = (k / (n - 1)) * 2 - 1;
    const x = cx + t * rx * 0.8 + (rnd() - 0.5) * 4;
    const mound = 1 - t * t;
    const y = ay - 3 - mound * rx * 0.2 * rnd() - rnd() * 3;
    const r = 2.2 + rnd() * (rx / 14) + mound * 1.4;
    const pal = rnd() < 0.5 ? STONE : STONE2;
    s += cel(PA(`M${f(x - r)} ${f(y + r * 0.6)} L${f(x - r * 0.7)} ${f(y - r * 0.6)} L${f(x + r * 0.3)} ${f(y - r)} L${f(x + r)} ${f(y - r * 0.1)} L${f(x + r * 0.8)} ${f(y + r * 0.7)}Z`), pal[0], pal[1], -0.8, -0.8);
  }
  // broken beams poking out and charred planks
  const nb = Math.max(2, Math.round(rx / 12));
  for (let k = 0; k < nb; k++) {
    const x = cx + (rnd() * 2 - 1) * rx * 0.6;
    const y = ay - 5 - rnd() * rx * 0.1;
    const a = -20 - rnd() * 60;
    const L = 8 + rnd() * rx * 0.3;
    const e = [x + Math.cos(rad(a)) * L, y + Math.sin(rad(a)) * L];
    s += limb([[x, y], e], 3, k % 2 ? '#4a3425' : WOOD[1]);
  }
  // a few embers-black patches and a bent iron fragment
  s += cel(R(cx + rx * 0.3, ay - 7, 8, 2.4, 1), METAL[1], '#5d6b7c', -0.4, -0.4);
  return { svg: s, ...fp };
}
const OVERLAYS = {};
for (const fk of Object.keys(FOOT)) {
  const fp = FOOT[fk];
  OVERLAYS[`scaffold_${fk}`] = () => scaffold(fp);
  OVERLAYS[`damage1_${fk}`] = () => damage(fp, 1, 11 + fk.length * 7 + fp.W);
  OVERLAYS[`damage2_${fk}`] = () => damage(fp, 2, 11 + fk.length * 7 + fp.W);
  OVERLAYS[`rubble_${fk}`] = () => rubble(fp, 5 + fp.W);
}
manifest.overlays = {};
for (const [name, fn] of Object.entries(OVERLAYS)) {
  const o = fn();
  writeFileSync(join(OUT, `${name}.png`), render(wrapSvg(o.W, o.H, o.svg), o.W, o.H));
  manifest.overlays[name] = { w: o.W, h: o.H, ax: o.ax, ay: o.ay };
}
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));

