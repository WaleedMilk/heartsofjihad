// Ink-and-watercolour drawing engine. Everything is deterministic: each part id seeds its own jitter,
// so a part keeps the same wobbly outline in every animation frame (no shimmer).
export const INK = '#3a2a1d';
export const f2 = (n) => Math.round(n * 100) / 100;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const lerp2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

export function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(s) {
  let h = 2166136261;
  for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const hex2 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => {
  const A = hex2(a), B = hex2(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
export const SEPIA = '#4a2f20';

// ---- geometry helpers ----
export function ell(cx, cy, rx, ry, rot = 0, n = 12) {
  const pts = [];
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    pts.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return pts;
}
export function tube(pts, rs, capN = 3) {
  const L = [], R = [];
  const n = pts.length;
  let ad0 = 0, adN = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const ad = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (i === 0) ad0 = ad;
    if (i === n - 1) adN = ad;
    const nx = -Math.sin(ad), ny = Math.cos(ad);
    L.push([pts[i][0] + nx * rs[i], pts[i][1] + ny * rs[i]]);
    R.push([pts[i][0] - nx * rs[i], pts[i][1] - ny * rs[i]]);
  }
  const out = [...L];
  const pe = pts[n - 1], re = rs[n - 1];
  for (let j = 1; j <= capN; j++) {
    const a = adN + Math.PI / 2 - (Math.PI * j) / (capN + 1);
    out.push([pe[0] + Math.cos(a) * re, pe[1] + Math.sin(a) * re]);
  }
  out.push(...R.reverse());
  const ps = pts[0], rst = rs[0];
  for (let j = 1; j <= capN; j++) {
    const a = ad0 - Math.PI / 2 - (Math.PI * j) / (capN + 1);
    out.push([ps[0] + Math.cos(a) * rst, ps[1] + Math.sin(a) * rst]);
  }
  return out;
}
export function ik(a, b, l1, l2, dir) {
  let dx = b[0] - a[0], dy = b[1] - a[1];
  let d = Math.hypot(dx, dy);
  d = clamp(d, Math.abs(l1 - l2) + 0.05, l1 + l2 - 0.05);
  const ang = Math.atan2(dy, dx);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const th = ang + dir * A;
  return {
    mid: [a[0] + l1 * Math.cos(th), a[1] + l1 * Math.sin(th)],
    end: [a[0] + d * Math.cos(ang), a[1] + d * Math.sin(ang)],
  };
}
// keyframe interpolation over dictionaries of numbers/arrays: keys = [[t, {..}], ...]
export function kf(keys, t) {
  t = clamp(t, 0, 1);
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[i + 1];
  let u = t1 === t0 ? 0 : clamp((t - t0) / (t1 - t0), 0, 1);
  u = u * u * (3 - 2 * u);
  const o = {};
  for (const k in a) {
    o[k] = Array.isArray(a[k]) ? [lerp(a[k][0], b[k][0], u), lerp(a[k][1], b[k][1], u)] : lerp(a[k], b[k], u);
  }
  return o;
}

function densify(pts, k, closed) {
  const n = pts.length, m = closed ? n : n - 1, d = [];
  for (let i = 0; i < m; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    for (let s = 0; s < k; s++) { const t = s / k; d.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  if (!closed) d.push(pts[n - 1].slice());
  return d;
}
function wob(d, rng, amp) {
  const n = d.length;
  const r = d.map(() => [rng() * 2 - 1, rng() * 2 - 1]);
  return d.map((p, i) => {
    const a = r[(i + n - 1) % n], b = r[(i + 1) % n], v = r[i];
    return [p[0] + (v[0] * 0.5 + (a[0] + b[0]) * 0.25) * amp * 1.9, p[1] + (v[1] * 0.5 + (a[1] + b[1]) * 0.25) * amp * 1.9];
  });
}
function pathD(P, closed, poly, dx = 0, dy = 0) {
  const n = P.length;
  const F = (q) => `${f2(q[0] + dx)} ${f2(q[1] + dy)}`;
  if (poly || n < 3) return 'M' + P.map(F).join('L') + (closed ? 'Z' : '');
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  if (closed) {
    let d = 'M' + F(mid(P[n - 1], P[0]));
    for (let i = 0; i < n; i++) d += 'Q' + F(P[i]) + ' ' + F(mid(P[i], P[(i + 1) % n]));
    return d + 'Z';
  }
  let d = 'M' + F(P[0]);
  for (let i = 1; i < n - 1; i++) d += 'Q' + F(P[i]) + ' ' + F(mid(P[i], P[i + 1]));
  return d + 'L' + F(P[n - 1]);
}
function bbox(pts) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

// Variable-weight ink line made of short round-capped chunks.
function inkChunks(D, rng, w, closed, poly, bb) {
  let s = '';
  const pts = closed ? [...D, D[0], D[1]] : D;
  let prev = 0.5;
  for (let i = 0; i + 1 < pts.length; i += 3) {
    const seg = pts.slice(i, i + 5);
    if (seg.length < 2) break;
    const my = seg.reduce((a, p) => a + p[1], 0) / seg.length;
    const bias = bb.h > 0 ? clamp((my - bb.cy) / (bb.h / 2), -1, 1) : 0;
    prev = prev * 0.45 + rng() * 0.55;
    const wd = w * (0.55 + 0.95 * prev) * (1 + 0.28 * bias);
    s += `<path d="${pathD(seg, false, poly)}" stroke-width="${f2(wd)}"/>`;
  }
  return s;
}

export class Fig {
  constructor(W, H, pre = 'f') { this.W = W; this.H = H; this.pre = pre; this.o = []; this.n = 0; }
  raw(s) { this.o.push(s); }
  shadow(cx, cy, rx, ry, op = 0.26) {
    this.part('shadow', ell(cx, cy, rx, ry, 0, 14), { fill: '#4a3b26', noInk: true, fop: op, shade: 0, amp: 0.8, edge: 0 });
  }
  // a washed, outlined shape
  part(id, pts, o = {}) {
    const { fill = '#ccc', w = 1.15, k = 2, closed = true, amp = 0.38, shade = 0.3, poly = false, noInk = false, fop = 0.84, edge = 0.45, sketch = true, mis = 1 } = o;
    const base = densify(pts, k, closed);
    const bb = bbox(base);
    const minDim = Math.max(1, Math.min(bb.w, bb.h));
    const rF = mulberry(hash(id + 'f'));
    const rI = mulberry(hash(id));
    const mr = mulberry(hash(id + 'm'));
    const off = clamp(minDim * 0.1, 0.15, 1.0) * mis;
    const ox = (mr() - 0.5) * 2 * off, oy = (mr() - 0.5) * 2 * off;
    const F = wob(base, rF, amp * 1.5);
    const dF = pathD(F, closed, poly, ox, oy);
    let s = `<g>`;
    s += `<path d="${dF}" fill="${fill}" fill-opacity="${fop}" stroke="${fill}" stroke-opacity="${noInk ? 0 : 0.2}" stroke-width="2.2" stroke-linejoin="round"/>`;
    if (edge > 0) s += `<path d="${dF}" fill="none" stroke="${mix(fill, SEPIA, 0.45)}" stroke-opacity="${edge}" stroke-width="1.8" stroke-linejoin="round"/>`;
    if (shade > 0 && closed) {
      const cid = `${this.pre}c${this.n++}`;
      const sh = clamp(minDim * 0.16, 0.6, 2.8);
      const dS = pathD(F, true, poly, ox - sh * 0.7, oy - sh);
      s += `<clipPath id="${cid}"><path d="${dF}"/></clipPath>`;
      s += `<path d="${dF} ${dS}" fill-rule="evenodd" clip-path="url(#${cid})" fill="${mix(fill, SEPIA, 0.5)}" fill-opacity="${shade}"/>`;
    }
    if (!noInk) {
      const D = wob(base, rI, amp);
      s += `<g fill="none" stroke="${INK}" stroke-opacity="0.82" stroke-linecap="round" stroke-linejoin="round">${inkChunks(D, rI, w, closed, poly, bb)}</g>`;
      if (sketch && minDim > 5) {
        const r2 = mulberry(hash(id + 's'));
        const D2 = wob(base, r2, amp * 1.4);
        s += `<path d="${pathD(D2, closed, poly)}" fill="none" stroke="${INK}" stroke-opacity="0.3" stroke-width="${f2(w * 0.4)}" stroke-linecap="round"/>`;
      }
    }
    s += `</g>`;
    this.o.push(s);
  }
  // ink-only line (hatching, strings, details)
  line(id, pts, o = {}) {
    const { w = 0.8, col = INK, op = 0.8, k = 1, amp = 0.25, poly = false } = o;
    const d = wob(densify(pts, k, false), mulberry(hash(id)), amp);
    const bb = bbox(d);
    const rr = mulberry(hash(id + 'w'));
    this.o.push(`<g fill="none" stroke="${col}" stroke-opacity="${op}" stroke-linecap="round" stroke-linejoin="round">${inkChunks(d, rr, w, false, poly, bb)}</g>`);
  }
  // soft pigment splotch without outline
  wash(id, pts, fill, op = 0.5) {
    this.part(id, pts, { fill, noInk: true, fop: op, shade: 0, edge: 0.15, amp: 0.7 });
  }
  body() { return this.o.join(''); }
}

// SVG frame wrapper with the watercolour paper filter applied to the whole figure.
export function filterDefs(id, W, H) {
  return `<filter id="${id}" filterUnits="userSpaceOnUse" x="-4" y="-4" width="${W + 8}" height="${H + 8}" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency="0.085" numOctaves="2" seed="4" result="n"/>
<feDisplacementMap in="SourceGraphic" in2="n" scale="1.5" xChannelSelector="R" yChannelSelector="G" result="d"/>
<feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="9" result="g"/>
<feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.9 0.62" result="ga"/>
<feComposite in="d" in2="ga" operator="in"/>
</filter>`;
}
export function frameGroup(fig, fid, x = 0) {
  return `<g transform="translate(${x},0)"><g filter="url(#${fid})">${fig.body()}</g></g>`;
}
