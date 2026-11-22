// Shared primitives for the miniature-style sprite generator.
export const D = Math.PI / 180;
export const f = (n) => Math.round(n * 100) / 100;
export const pt = (p) => `${f(p[0])},${f(p[1])}`;
export const polar = (a, r) => [Math.sin(a * D) * r, Math.cos(a * D) * r];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];

export const P = {
  ink: '#1b1730', gold: '#e6b73e', goldD: '#a97b1c', ivory: '#f6edd4', ivoryD: '#d8caa6',
  lapis: '#23408f', turq: '#2bb8b0', turqD: '#128079', turqL: '#7fe0d6',
  emer: '#1d7d5c', emerD: '#0f5540', emerL: '#3fae85',
  saff: '#f2b52f', saffD: '#c1841a', verm: '#d9452b', plum: '#5a3566', plumD: '#3b2146',
  skin: '#dba577', skinD: '#b9805a', steel: '#c9d2dc', steelD: '#8794a5', steelL: '#eef3f8',
  wood: '#7d4b24', woodD: '#55321a', boot: '#2d1d1a', sand: '#e9d6a6', sandD: '#c9b07c', sandL: '#f6ead0',
  horse: '#9c5a2f', horseD: '#6f3b1d', horseL: '#bb7a47', mane: '#2a1a18',
};
export const TEAM = {
  red: { m: '#d6322b', d: '#97191a', l: '#f2705a' },
  blue: { m: '#2a62d1', d: '#173b8e', l: '#6f9cf0' },
};

export const line = (pts, w, c, extra = '') =>
  `<polyline points="${pts.map(pt).join(' ')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
export const circ = (x, y, r, fill, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}" ${extra}/>`;
export const ell = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}" ${extra}/>`;
export const poly = (pts, fill, extra = '') => `<polygon points="${pts.map(pt).join(' ')}" fill="${fill}" ${extra}/>`;
export const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
export const rect = (x, y, w, h, fill, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}" ${extra}/>`;

// eight-point star (khatam), the workhorse ornament
export function star(x, y, r, fill, extra = '', inner = 0.62, n = 8, rot = 0) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n + rot * D;
    const rr = i % 2 === 0 ? r : r * inner;
    pts.push([x + Math.sin(a) * rr, y - Math.cos(a) * rr]);
  }
  return poly(pts, fill, extra);
}

// two-bone IK. y axis points down. bend = +-1 picks the side of the joint.
export function ik(s, h, l1, l2, bend) {
  let dx = h[0] - s[0], dy = h[1] - s[1];
  let d = Math.hypot(dx, dy);
  const m = l1 + l2 - 0.05;
  if (d > m) { dx *= m / d; dy *= m / d; d = m; h = [s[0] + dx, s[1] + dy]; }
  if (d < 0.6) d = 0.6;
  const a = Math.atan2(dy, dx);
  const c = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const t = Math.acos(c) * bend;
  return [[s[0] + Math.cos(a + t) * l1, s[1] + Math.sin(a + t) * l1], h];
}

// view matrix: E-space vector (x forward, y down) -> screen
export const VM = { E: [1, 0, 0, 1], S: [0.28, 0.3, 0, 1], N: [0.28, -0.3, 0, 1] };
export function mapv(view, v) {
  const [a, b, c, d] = VM[view];
  return [a * v[0] + c * v[1], b * v[0] + d * v[1]];
}

// Linear item (sword, spear, arrow, pick) drawn along +x then rotated onto the mapped vector.
export function lin(view, hand, vec, draw, lat = 0) {
  const len = Math.hypot(vec[0], vec[1]);
  const vm = mapv(view, vec);
  vm[0] += lat;
  const th = Math.atan2(vm[1], vm[0]) / D;
  const s = Math.hypot(vm[0], vm[1]) / len;
  return `<g transform="translate(${f(hand[0])} ${f(hand[1])}) rotate(${f(th)}) scale(${f(s)} 1)">${draw(len)}</g>`;
}
// Planar item (bow, shield) drawn in E-space, squashed for S/N.
export function planar(view, at, content) {
  const [a, b, c, d] = VM[view];
  return `<g transform="translate(${f(at[0])} ${f(at[1])}) matrix(${a} ${b} ${c} ${d} 0 0)">${content}</g>`;
}

// round shield: gold rim, team field, khatam star, ivory boss
export function shield(cx, cy, r, T, back = false) {
  if (back) {
    return circ(cx, cy, r, T.d) + circ(cx, cy, r, 'none', `stroke="${P.goldD}" stroke-width="0.9"`) + line([[cx - r * 0.7, cy], [cx + r * 0.7, cy]], 1.1, P.woodD);
  }
  return [
    circ(cx, cy, r, P.gold),
    circ(cx, cy, r - 1.0, T.m),
    path(`M${f(cx - r * 0.7)},${f(cy - r * 0.35)} A${f(r * 0.8)},${f(r * 0.8)} 0 0 1 ${f(cx + r * 0.3)},${f(cy - r * 0.75)}`, 'none', `stroke="${T.l}" stroke-width="1.1" stroke-linecap="round" opacity="0.7"`),
    star(cx, cy, r * 0.74, P.gold, `stroke="${P.goldD}" stroke-width="0.25"`),
    circ(cx, cy, r * 0.46, T.d),
    circ(cx, cy, r * 0.26, P.ivory),
    circ(cx, cy, r * 0.1, T.d),
  ].join('');
}

// thin ink contour via dilated alpha, applied per cell
export const OUTLINE_DEFS = (id, x, y, w, h, r = 0.75, op = 0.9) =>
  `<filter id="${id}" filterUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}" color-interpolation-filters="sRGB">` +
  `<feMorphology in="SourceAlpha" operator="dilate" radius="${r}" result="d"/>` +
  `<feFlood flood-color="${P.ink}" flood-opacity="${op}"/><feComposite in2="d" operator="in" result="ol"/>` +
  `<feMerge><feMergeNode in="ol"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
