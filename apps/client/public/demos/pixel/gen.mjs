// Pixel-art sprite generator (dependency-free). Run: node gen.mjs [previewDir]
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.dirname(fileURLToPath(import.meta.url));
const PREV = process.argv[2] || null;

// ---------- palette (~28 colours incl. 3 team shades) ----------
const BASE = {
  O: '#1d1410', sk: '#d9a066', skd: '#a56c40',
  cr: '#efe3bd', crm: '#cdb98a', crd: '#97835a',
  br: '#9c6633', brd: '#5d3a1b', brl: '#c28a4c',
  fe: '#e4eaed', fem: '#9aa5ad', fed: '#5d6872',
  wd: '#b98a48', wdd: '#76502a',
  gr: '#46803f', grd: '#27532f', grl: '#74ae56',
  go: '#efc24a',
  hs: '#935f36', hsl: '#b98048', hsd: '#5f3b20',
  st: '#d6ccb0', stm: '#b3a88d', std: '#8b816a', mo: '#6a624e',
};
const TEAMS = {
  red:  { T1: '#f2705a', T2: '#cf3a2c', T3: '#8a1c1c' },
  blue: { T1: '#6ea0f2', T2: '#3066d2', T3: '#1b3a8a' },
};
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
function palette(team) {
  const p = {};
  for (const k in BASE) p[k] = hex(BASE[k]);
  for (const k in TEAMS[team]) p[k] = hex(TEAMS[team][k]);
  p.SH = [0, 0, 0, 70];
  return p;
}

// ---------- PNG writer ----------
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function writePNG(file, w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// ---------- canvas of palette keys ----------
class Cv {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Array(w * h).fill(null); }
  px(x, y, k) { x = Math.round(x); y = Math.round(y); if (k && x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = k; }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.d[y * this.w + x]; }
  rect(x, y, w, h, k) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, k); }
  line(x0, y0, x1, y1, k, t = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy; const o = -((t - 1) >> 1);
    for (;;) {
      this.rect(x0 + o, y0 + o, t, t, k);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  ell(cx, cy, rx, ry, k) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / (rx + 0.35), dy = (y - cy) / (ry + 0.35);
      if (dx * dx + dy * dy <= 1) this.px(x, y, k);
    }
  }
  tri(ax, ay, bx, by, cx, cy, k) {
    const minx = Math.floor(Math.min(ax, bx, cx)), maxx = Math.ceil(Math.max(ax, bx, cx));
    const miny = Math.floor(Math.min(ay, by, cy)), maxy = Math.ceil(Math.max(ay, by, cy));
    const e = (px, py, qx, qy, x, y) => (x - px) * (qy - py) - (y - py) * (qx - px);
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
      const a = e(ax, ay, bx, by, x, y), b = e(bx, by, cx, cy, x, y), c = e(cx, cy, ax, ay, x, y);
      if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) this.px(x, y, k);
    }
  }
  outline(k = 'O') {
    const src = this.d.slice();
    const solid = (x, y) => { const v = x < 0 || y < 0 || x >= this.w || y >= this.h ? null : src[y * this.w + x]; return v && v !== 'SH'; };
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (solid(x, y)) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) this.d[y * this.w + x] = k;
    }
  }
  blit(src, ox, oy) { for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const v = src.d[y * src.w + x]; if (v) this.px(ox + x, oy + y, v); } }
  rgba(pal) {
    const b = Buffer.alloc(this.w * this.h * 4);
    this.d.forEach((k, i) => { if (k) { const c = pal[k]; if (!c) throw new Error('bad key ' + k); b[i * 4] = c[0]; b[i * 4 + 1] = c[1]; b[i * 4 + 2] = c[2]; b[i * 4 + 3] = c[3]; } });
    return b;
  }
}

// draw a shape with '~' then shade it as a lit volume: [light, base, dark]
function solid(c, fn, cols, tl = 2, bl = 2) {
  const before = c.d.slice();
  fn(c, '~');
  const cells = [];
  for (let i = 0; i < c.d.length; i++) if (c.d[i] === '~') cells.push(i);
  const W = c.w;
  const colTop = {}, colBot = {}, rowL = {}, rowR = {};
  for (const i of cells) {
    const x = i % W, y = (i / W) | 0;
    if (colTop[x] === undefined || y < colTop[x]) colTop[x] = y;
    if (colBot[x] === undefined || y > colBot[x]) colBot[x] = y;
    if (rowL[y] === undefined || x < rowL[y]) rowL[y] = x;
    if (rowR[y] === undefined || x > rowR[y]) rowR[y] = x;
  }
  for (const i of cells) {
    const x = i % W, y = (i / W) | 0;
    let k = cols[1];
    if (y - colTop[x] < tl && x <= rowR[y] - 1) k = cols[0];
    if (colBot[x] - y < bl) k = cols[2];
    if (x === rowL[y] && y - colTop[x] < tl + 3) k = cols[0];
    if (x === rowR[y] && colBot[x] - y > 0 && rowR[y] - rowL[y] > 2) k = cols[2];
    c.d[i] = k;
  }
  void before;
}
function box(c, x, y, w, h, [l, b, d]) {
  c.rect(x, y, w, h, b);
  if (w > 3) { for (let j = 0; j < h; j++) { c.px(x, y + j, l); c.px(x + w - 1, y + j, d); if (w > 6) c.px(x + w - 2, y + j, d); } }
  for (let i = 0; i < w; i++) c.px(x + i, y, l);
  if (h > 3) for (let i = 0; i < w; i++) c.px(x + i, y + h - 1, d);
}
const rad = (d) => (d * Math.PI) / 180;
const SKIN = ['sk', 'sk', 'skd'];

function arm(c, sx, sy, hx, hy, sleeve, far, bend = 1.6) {
  const dx = hx - sx, dy = hy - sy, L = Math.hypot(dx, dy) || 1;
  const mx = (sx + hx) / 2 - (dy / L) * bend, my = (sy + hy) / 2 + (dx / L) * bend;
  c.line(sx, sy, mx, my, far ? sleeve[2] : sleeve[1], 3);
  c.px(sx - 1, sy - 1, far ? sleeve[1] : sleeve[0]);
  c.line(mx, my, hx, hy, far ? 'skd' : 'sk', 2);
  c.rect(Math.round(hx) - 1, Math.round(hy) - 1, 2, 2, far ? 'skd' : 'sk');
}
function leg(c, hx, hy, fx, fy, kneeFwd, cols, far, boot, side) {
  const kx = (hx + fx) / 2 + kneeFwd, ky = (hy + fy) / 2;
  const col = far ? cols[2] : cols[1];
  c.line(hx, hy, kx, ky, col, 3);
  c.line(kx, ky, fx, fy - 2, col, 3);
  if (!far) c.px(hx - 1, hy + 1, cols[0]);
  const bc = far ? 'brd' : 'br';
  if (side) { c.rect(fx - 2, fy - 2, 6, 2, 'brd'); c.rect(fx - 2, fy - 3, 4, 1, bc); }
  else { c.rect(fx - 2, fy - 2, 5, 2, 'brd'); c.rect(fx - 2, fy - 3, 4, 1, bc); }
}

// weapons -----------------------------------------------------------
function sword(c, hx, hy, vx, vy, len) {
  const n = Math.hypot(vx, vy) || 1; vx /= n; vy /= n; const px = -vy, py = vx;
  c.line(hx - vx * 2, hy - vy * 2, hx + vx, hy + vy, 'brd', 2);
  c.line(hx + vx * 2.5, hy + vy * 2.5, hx + vx * len, hy + vy * len, 'fem', 2);
  c.line(hx + vx * 2.5, hy + vy * 2.5, hx + vx * len, hy + vy * len, 'fe', 1);
  c.line(hx + vx * 1.6 - px * 2.4, hy + vy * 1.6 - py * 2.4, hx + vx * 1.6 + px * 2.4, hy + vy * 1.6 + py * 2.4, 'go', 1);
  c.px(hx, hy, 'sk'); c.px(hx - 1, hy, 'sk'); c.px(hx, hy + 1, 'skd');
}
function pick(c, hx, hy, vx, vy, len, flat) {
  const n = Math.hypot(vx, vy) || 1; vx /= n; vy /= n;
  const tx = hx + vx * len, ty = hy + vy * len;
  c.line(hx - vx * 3, hy - vy * 3, tx, ty, 'wdd', 2);
  c.line(hx - vx * 3, hy - vy * 3, tx, ty, 'wd', 1);
  let px = -vy, py = vx;
  if (flat) { px = 1; py = -0.15; }
  const bl = flat ? 3 : 3.6;
  c.line(tx - px * bl, ty - py * bl, tx + px * bl, ty + py * bl, 'fem', 2);
  c.line(tx - px * bl, ty - py * bl, tx + px * bl, ty + py * bl, 'fe', 1);
  c.px(tx + px * (bl + 1), ty + py * (bl + 1), 'fem');
  c.px(hx, hy, 'sk'); c.px(hx - 1, hy, 'sk'); c.px(hx, hy + 1, 'skd');
}
function bow(c, bx, by, half, dir, pull) {
  // vertical bow, belly toward dir (+1/-1), limbs at bx; pull = [x,y] hand position or null
  for (let y = -half; y <= half; y++) {
    const r = y / half; const o = Math.round(3.2 * (1 - r * r)) * dir;
    c.px(bx + o, by + y, 'wdd'); c.px(bx + o + dir * -1, by + y, 'wd');
  }
  c.px(bx, by - half, 'wdd'); c.px(bx, by + half, 'wdd');
  if (pull) { c.line(bx, by - half, pull[0], pull[1], 'cr', 1); c.line(pull[0], pull[1], bx, by + half, 'cr', 1); }
  else c.line(bx - dir, by - half + 1, bx - dir, by + half - 1, 'cr', 1);
  c.rect(bx + 3 * dir - (dir < 0 ? 1 : 0), by - 1, 2, 3, 'brd');
}
function arrow(c, x0, y0, x1, y1) {
  c.line(x0, y0, x1, y1, 'wd', 1);
  c.px(x1, y1, 'fe'); c.px(x1 + Math.sign(x1 - x0), y1 + Math.sign(y1 - y0) * 0, 'fe');
  c.px(x0, y0 - 1, 'cr'); c.px(x0 + Math.sign(x1 - x0), y0 + 1, 'cr');
}

// ---------- humanoid kits ----------
const GY = 45, CX = 24;
const FRAMES = { idle: 2, walk: 8, attack: 6 };
const DIRS = ['E', 'S', 'N'];
const ANIMS = ['idle', 'walk', 'attack'];

function head(c, view, hy, kit) { kit.head(c, view, hy); }

const settlerKit = {
  tunic: ['cr', 'crm', 'crd'], legs: ['crm', 'crd', 'brd'], belt: ['T1', 'T2', 'T3'], sleeve: ['cr', 'crm', 'crd'], skirt: true,
  head(c, view, hy) {
    const hx = view === 'E' ? CX + 1 : CX;
    solid(c, (c, k) => c.ell(hx, hy, 4, 4.4, k), SKIN, 1, 2);
    const scarf = (x0, y0, w, h) => { solid(c, (c2, k) => c2.rect(x0, y0, w, h, k), ['cr', 'crm', 'crd'], 1, 1); };
    if (view === 'E') {
      solid(c, (c2, k) => { c2.ell(CX + 0.5, hy - 1.5, 5, 4.4, k); c2.rect(CX - 4, hy - 2, 3, 6, k); }, ['cr', 'crm', 'crd'], 2, 1);
      c.rect(CX - 4, hy - 1, 9, 1, 'T2'); c.px(CX - 4, hy - 1, 'T1');
      solid(c, (c2, k) => c2.ell(CX + 4, hy + 1.5, 1.8, 2.6, k), SKIN, 1, 1);
      c.px(CX + 4, hy + 1, 'O'); c.px(CX - 6, hy + 3, 'crm'); c.px(CX - 6, hy + 4, 'crd'); c.px(CX - 7, hy + 5, 'crd');
    } else if (view === 'S') {
      solid(c, (c2, k) => c2.ell(CX, hy - 1.5, 4.8, 4.2, k), ['cr', 'crm', 'crd'], 2, 1);
      c.rect(CX - 4, hy - 2, 1, 7, 'cr'); c.rect(CX + 4, hy - 2, 1, 7, 'crd');
      c.rect(CX - 4, hy - 1, 9, 1, 'T2'); c.px(CX - 4, hy - 1, 'T1');
      solid(c, (c2, k) => c2.ell(CX, hy + 2, 2.6, 2.4, k), SKIN, 1, 1);
      c.px(CX - 2, hy + 1, 'O'); c.px(CX + 1, hy + 1, 'O');
    } else {
      solid(c, (c2, k) => c2.ell(CX, hy, 4.8, 5, k), ['cr', 'crm', 'crd'], 2, 2); c.rect(CX - 4, hy - 1, 9, 1, 'T2'); c.px(CX - 4, hy - 1, 'T1'); c.rect(CX - 1, hy + 1, 3, 5, 'crd');
      c.px(CX, hy + 5, 'crm');
    }
  },
  back(c, view, shY) {
    if (view === 'E') {
      solid(c, (c2, k) => c2.ell(CX - 6, shY + 5, 3.6, 5.5, k), ['brl', 'br', 'brd']);
      c.rect(CX - 8, shY - 1, 4, 2, 'brd'); c.px(CX - 7, shY - 2, 'br');
    } else if (view === 'N') {
      solid(c, (c2, k) => c2.ell(CX, shY + 4, 5.2, 6.4, k), ['brl', 'br', 'brd']);
      c.rect(CX - 2, shY - 2, 5, 2, 'brd'); c.line(CX - 3, shY + 1, CX + 3, shY + 8, 'brd', 1);
    } else {
      solid(c, (c2, k) => c2.ell(CX + 2, shY - 1, 3.4, 3, k), ['brl', 'br', 'brd']);
    }
  },
  backFront: (view) => view !== 'S',
  hands(ctx) {
    const { view, anim, f, shY, base } = ctx;
    if (anim !== 'attack') return null;
    const E = [[-1, -3, -130], [0, -6, -112], [4, -3, -60], [8, 4, 8], [9, 7, 38], [6, 5, -10]];
    const NS = [[0, -5, -1], [0, -7, -1], [0, -3, -0.7], [0, 4, 0.5], [0, 8, 0.95], [0, 5, 0.3]];
    if (view === 'E') { const [dx, dy] = E[f]; return { R: [CX + dx + 1, shY + dy + 7], L: [CX + dx + 1 + 0, shY + dy + 7], ang: E[f][2] }; }
    const [dx, dy, s] = NS[f]; const sx = view === 'S' ? CX - 6 : CX + 6;
    return { R: [sx + dx, shY + dy + 8], L: [sx + dx + (view === 'S' ? 1 : -1), shY + dy + 4], s };
  },
  hold(c, ctx, H) {
    const { view, anim, f, shY } = ctx;
    if (view === 'E') {
      if (anim === 'attack') { const a = rad(H.ang); pick(c, H.R[0], H.R[1], Math.cos(a), Math.sin(a), 14, false); }
      else pick(c, CX + 3, shY + 8, Math.cos(rad(-140)), Math.sin(rad(-140)), 14, false);
    } else {
      const side = view === 'S' ? 1 : -1;
      if (anim === 'attack') pick(c, H.R[0], H.R[1], 0.3 * side, H.s, 13, true);
      else pick(c, ctx.base.R[0] + side * -1, shY + 10, 0.32 * side, -1, 12, true);
    }
  },
};

const infantryKit = {
  tunic: ['T1', 'T2', 'T3'], legs: ['brl', 'br', 'brd'], belt: ['brl', 'brd', 'O'], sleeve: ['T1', 'T2', 'T3'], skirt: true,
  head(c, view, hy) {
    const hx = view === 'E' ? CX + 1 : CX;
    solid(c, (c2, k) => c2.ell(hx, hy, 4, 4.4, k), SKIN, 1, 2);
    const cap = (x0, w) => {
      solid(c, (c2, k) => { c2.ell(x0 + w / 2 - 0.5, hy - 2, w / 2 + 0.2, 3.6, k); c2.rect(x0, hy - 2, w, 2, k); }, ['fe', 'fem', 'fed'], 2, 1);
      c.rect(x0 - 1, hy - 1, w + 2, 1, 'fed');
      c.px(x0 + (w >> 1), hy - 7, 'fem'); c.px(x0 + (w >> 1), hy - 6, 'fe');
    };
    if (view === 'E') {
      cap(CX - 4, 10); c.rect(CX - 5, hy - 1, 3, 6, 'fem'); c.px(CX - 5, hy + 4, 'fed');
      c.px(CX + 4, hy + 1, 'O'); c.rect(CX + 5, hy - 1, 1, 3, 'fem');
    } else if (view === 'S') {
      cap(CX - 4, 9); c.px(CX - 2, hy + 1, 'O'); c.px(CX + 1, hy + 1, 'O'); c.rect(CX, hy - 1, 1, 3, 'fem');
      c.rect(CX - 5, hy - 1, 1, 5, 'fem'); c.rect(CX + 4, hy - 1, 1, 5, 'fed');
    } else {
      solid(c, (c2, k) => c2.ell(CX, hy - 0.5, 4.4, 5, k), ['fe', 'fem', 'fed'], 2, 2);
      c.rect(CX - 4, hy + 1, 9, 1, 'fed'); c.px(CX, hy - 7, 'fem'); c.px(CX, hy - 6, 'fe');
    }
  },
  hands(ctx) {
    const { view, anim, f, shY, base } = ctx;
    const swordHand = view === 'E' ? 'L' : 'R';
    const out = { R: base.R, L: base.L };
    if (anim === 'attack') {
      const E = [[2, 1, -125], [2, -3, -105], [6, 1, -45], [9, 6, 8], [9, 8, 32], [5, 6, -30]];
      const NS = [[0, -1, -1], [0, -4, -1], [0, -1, -0.7], [0, 5, 0.4], [0, 8, 0.95], [0, 5, 0.3]];
      if (view === 'E') { const [dx, dy, a] = E[f]; out.L = [CX + dx + 3, shY + dy + 6]; out.ang = a; out.R = [CX + 3 + (f === 3 || f === 4 ? 2 : 0), shY + 8]; }
      else { const [dx, dy, s] = NS[f]; const sx = view === 'S' ? CX - 7 : CX + 7; out[swordHand] = [sx + dx, shY + dy + 8]; out.s = s; out[view === 'S' ? 'L' : 'L'] = [view === 'S' ? CX + 6 : CX - 6, shY + 8]; }
    } else {
      if (view === 'E') { out.L = [CX + 4, shY + 6]; out.ang = -62 + (anim === 'walk' ? Math.sin(ctx.t) * 6 : 0); out.R = [CX + 3, shY + 8]; }
      else { out[swordHand] = [view === 'S' ? CX - 7 : CX + 7, shY + 8 + (ctx.sw * (view === 'S' ? 1 : -1))]; out.s = -1; out[view === 'S' ? 'L' : 'L'] = [view === 'S' ? CX + 6 : CX - 6, shY + 8]; }
    }
    return out;
  },
  hold(c, ctx, H) {
    const { view, shY } = ctx;
    if (view === 'E') {
      const a = rad(H.ang); sword(c, H.L[0], H.L[1], Math.cos(a), Math.sin(a), 14);
      // shield (near side, slightly angled)
      const sxc = CX + 2 + (ctx.anim === 'attack' && (ctx.f === 3 || ctx.f === 4) ? 2 : 0), syc = shY + 8;
      solid(c, (c2, k) => c2.ell(sxc, syc, 4.4, 6.4, k), ['fem', 'fed', 'fed'], 1, 1);
      solid(c, (c2, k) => c2.ell(sxc, syc, 3.3, 5.3, k), ['T1', 'T2', 'T3'], 2, 2);
      c.px(sxc + 1, syc, 'fe'); c.px(sxc, syc, 'fe'); c.px(sxc + 1, syc + 1, 'fem');
    } else {
      const side = view === 'S' ? 1 : -1;
      const hx = view === 'S' ? CX + 8 : CX - 8, hy = shY + 8;
      if (view === 'S') {
        sword(c, H.R[0], H.R[1], 0.3, H.s, 14);
        solid(c, (c2, k) => c2.ell(hx, hy, 5.4, 6.4, k), ['fem', 'fed', 'fed'], 1, 1);
        solid(c, (c2, k) => c2.ell(hx, hy, 4.2, 5.2, k), ['T1', 'T2', 'T3'], 2, 2);
        c.rect(hx - 1, hy - 1, 2, 2, 'fe'); c.px(hx, hy, 'fem');
      } else {
        solid(c, (c2, k) => c2.ell(hx, hy, 5.4, 6.4, k), ['fem', 'fed', 'fed'], 1, 1);
        solid(c, (c2, k) => c2.ell(hx, hy, 4.2, 5.2, k), ['wd', 'wdd', 'wdd'], 2, 2);
        c.line(hx - 3, hy, hx + 3, hy, 'brd', 1); c.line(hx, hy - 4, hx, hy + 4, 'brd', 1);
        sword(c, H.R[0], H.R[1], -0.3, H.s, 14);
      }
    }
  },
};

const archerKit = {
  tunic: ['grl', 'gr', 'grd'], legs: ['brl', 'br', 'brd'], belt: ['brl', 'brd', 'O'], sleeve: ['grl', 'gr', 'grd'], skirt: true,
  head(c, view, hy) {
    const hx = view === 'E' ? CX + 1 : CX;
    solid(c, (c2, k) => c2.ell(hx, hy, 4.4, 4.8, k), ['T1', 'T2', 'T3'], 2, 2);
    if (view === 'E') {
      solid(c, (c2, k) => c2.ell(CX + 4, hy + 1, 2.2, 2.8, k), SKIN, 1, 1);
      c.px(CX + 4, hy, 'O'); c.px(CX - 5, hy - 2, 'T2'); c.px(CX - 6, hy - 1, 'T2'); c.px(CX - 6, hy, 'T3');
      c.px(CX - 4, hy - 6, 'T2'); c.px(CX - 3, hy - 7, 'T1');
    } else if (view === 'S') {
      solid(c, (c2, k) => c2.ell(CX, hy + 1.5, 2.8, 3, k), SKIN, 1, 1);
      c.px(CX - 1, hy + 1, 'O'); c.px(CX + 1, hy + 1, 'O'); c.px(CX, hy - 6, 'T1'); c.px(CX + 1, hy - 6, 'T2');
    } else { c.px(CX, hy - 6, 'T1'); c.px(CX + 1, hy - 6, 'T2'); c.line(CX, hy - 3, CX, hy + 4, 'T3', 1); }
  },
  back(c, view, shY) {
    if (view === 'E') {
      c.line(CX - 3, shY + 9, CX - 7, shY - 1, 'brd', 3); c.line(CX - 4, shY + 9, CX - 8, shY - 1, 'br', 1);
      c.px(CX - 8, shY - 3, 'cr'); c.px(CX - 9, shY - 2, 'cr'); c.px(CX - 7, shY - 3, 'fe');
    } else if (view === 'N') {
      c.line(CX + 3, shY + 9, CX - 3, shY - 1, 'brd', 3); c.line(CX + 2, shY + 9, CX - 4, shY - 1, 'br', 1);
      c.px(CX - 3, shY - 3, 'cr'); c.px(CX - 4, shY - 2, 'cr'); c.px(CX - 2, shY - 3, 'fe');
      c.line(CX - 4, shY, CX + 4, shY + 10, 'brd', 1);
    } else { c.line(CX + 4, shY + 1, CX + 6, shY - 3, 'brd', 2); c.px(CX + 6, shY - 4, 'cr'); c.px(CX + 7, shY - 4, 'cr'); }
  },
  backFront: (view) => view !== 'S',
  hands(ctx) {
    const { view, anim, f, shY, base, sw } = ctx;
    const out = { R: base.R, L: base.L, draw: null };
    const dir = view === 'N' ? -1 : 1;
    const bx = view === 'E' ? CX + 9 : view === 'S' ? CX + 8 : CX - 8;
    if (anim !== 'attack') {
      out.bow = { bx, by: shY + 7 + (anim === 'walk' ? Math.round(Math.sin(ctx.t * 2) * 0.6) : 0), pull: null, dir };
      if (view === 'E') out.L = [bx - 2, shY + 7]; else if (view === 'S') out.L = [bx - 1, shY + 9]; else out.L = [bx + 1, shY + 9];
      if (view === 'E') out.R = [CX + 1 - (anim === 'walk' ? sw * 3 : 0), shY + 10];
      return out;
    }
    const by = shY + 4;
    const pullx = [1, 0, -2, -3, 1, 2][f]; // hand offset relative CX (E)
    const raise = [0, 1, 1, 1, 0, 0][f];
    const L = view === 'E' ? [bx - 2, by] : view === 'S' ? [bx - 1, by + 1] : [bx + 1, by + 1];
    out.L = L;
    if (view === 'E') out.R = [CX + pullx, by];
    else if (view === 'S') out.R = [CX - 1 + (pullx > 0 ? 1 : -1) * 0 - (pullx < -1 ? 0 : 0), by + 1];
    else out.R = [CX + 1, by + 1];
    const pulled = f >= 1 && f <= 2;
    out.bow = { bx, by, pull: pulled ? out.R : null, dir, f };
    out.drawn = f >= 1 && f <= 2;
    out.fly = f === 3;
    out.raise = raise;
    return out;
  },
  hold(c, ctx, H) {
    const { view, f, anim } = ctx;
    const b = H.bow; if (!b) return;
    if (anim === 'attack') {
      if (view === 'E') {
        if (H.drawn) arrow(c, H.R[0], H.R[1], b.bx + 5, H.R[1]);
        if (H.fly) arrow(c, b.bx + 9, b.by, b.bx + 15, b.by);
      } else if (H.drawn) {
        arrow(c, H.R[0], H.R[1], b.bx + (view === 'S' ? 1 : -1) * 2, H.R[1] + 0);
      } else if (H.fly) { c.px(b.bx + b.dir * 3, b.by + 4, 'fe'); c.px(b.bx + b.dir * 3, b.by + 5, 'wd'); }
    }
    bow(c, b.bx, b.by, 9, b.dir, b.pull);
    // reassert near hand over string
    if (anim === 'attack' && view === 'E') c.rect(Math.round(H.R[0]) - 1, Math.round(H.R[1]) - 1, 2, 2, 'sk');
    c.rect(Math.round(H.L[0]) - 1, Math.round(H.L[1]) - 1, 2, 2, 'sk');
  },
};

function humanoid(view, anim, f, kit) {
  const c = new Cv(48, 48);
  c.ell(CX, GY, 10, 2.6, 'SH');
  const walk = anim === 'walk';
  const t = walk ? (f / 8) * Math.PI * 2 : 0, sw = Math.sin(t), cs = Math.cos(t);
  const bob = walk ? (Math.abs(sw) < 0.5 ? 1 : 0) : anim === 'idle' ? f % 2 : 0;
  const hipY = 33 - bob, shY = 21 - bob, hy = 15 - bob + (anim === 'idle' && f % 2 ? 0 : 0);
  const stance = anim === 'attack' ? 3 : 2;

  // legs
  const lc = kit.legs;
  const legs = () => {
    if (view === 'E') {
      const nx = walk ? CX + sw * 5 : CX + stance, ny = GY - (walk ? Math.max(0, cs) * 3 : 0);
      const fx = walk ? CX - sw * 5 : CX - stance, fy = GY - (walk ? Math.max(0, -cs) * 3 : 0);
      leg(c, CX, hipY + 1, fx, fy, 1.5, lc, true, 'brd', true);
      return () => leg(c, CX, hipY + 1, nx, ny, 1.5, lc, false, 'br', true);
    }
    const sgn = view === 'S' ? 1 : -1;
    const lL = walk ? Math.max(0, cs) * 3 : 0, lR = walk ? Math.max(0, -cs) * 3 : 0;
    const yL = GY - lL + (walk ? sw * 1.8 * sgn : 0), yR = GY - lR - (walk ? sw * 1.8 * sgn : 0);
    leg(c, CX - 2, hipY + 1, CX - 3, yL, 0, lc, false, 'br', false);
    leg(c, CX + 2, hipY + 1, CX + 3, yR, 0, lc, true, 'brd', false);
    return () => {};
  };

  // base hands (right / left)
  let base;
  if (view === 'E') base = { R: [CX - (walk ? sw * 4 : 0) + 1, shY + 9 - (walk ? Math.abs(cs) : 0)], L: [CX + (walk ? sw * 4 : 0) + 1, shY + 9] };
  else { const sg = view === 'S' ? 1 : -1; base = { R: [CX - 7 * sg, shY + 9 + (walk ? sw * 2 : 0)], L: [CX + 6 * sg, shY + 9 - (walk ? sw * 2 : 0)] }; }
  const ctx = { view, anim, f, t, sw, cs, shY, hipY, hy, base };
  const H = kit.hands(ctx) || base;
  const shoulders = view === 'E'
    ? { R: [CX, shY + 2], L: [CX + 1, shY + 2] }
    : view === 'S' ? { R: [CX - 5, shY + 2], L: [CX + 4, shY + 2] } : { R: [CX + 4, shY + 2], L: [CX - 5, shY + 2] };
  const slv = kit.sleeve;

  if (view === 'E') arm(c, ...shoulders.L, ...H.L, slv, true);
  const nearLeg = legs();
  if (kit.back && view === 'S') kit.back(c, view, shY);
  // torso
  const tw = view === 'E' ? 7 : 10, x0 = view === 'E' ? CX - 3 : CX - 5;
  const th = hipY - shY + 1;
  box(c, x0, shY, tw, th, kit.tunic);
  c.px(x0, shY, kit.tunic[1]); c.px(x0 + tw - 1, shY, kit.tunic[1]);
  if (kit.skirt) {
    c.rect(x0 - 1, hipY + 1, tw + 2, 4, kit.tunic[1]);
    c.rect(x0 - 1, hipY + 1, 1, 4, kit.tunic[0]); c.rect(x0 + tw, hipY + 1, 1, 4, kit.tunic[2]);
    c.rect(x0 - 1, hipY + 4, tw + 2, 1, kit.tunic[2]);
    if (view !== 'E') { c.px(CX, hipY + 3, kit.tunic[2]); c.px(CX, hipY + 4, kit.tunic[2]); }
    else { c.px(CX + 1, hipY + 3, kit.tunic[2]); c.px(CX + 1, hipY + 4, kit.tunic[2]); }
  }
  c.rect(x0, hipY - 1, tw, 2, kit.belt[1]); c.rect(x0, hipY - 1, tw, 1, kit.belt[0]);
  if (view === 'S') c.rect(CX - 1, hipY - 1, 2, 2, 'go');
  nearLeg();
  if (kit.back && kit.backFront(view)) kit.back(c, view, shY);
  c.rect(CX - 1, shY - 2, 3, 3, 'skd');
  head(c, view, hy, kit);
  if (view === 'E') arm(c, ...shoulders.R, ...H.R, slv, false);
  else { arm(c, ...shoulders.R, ...H.R, slv, false); arm(c, ...shoulders.L, ...H.L, slv, true); }
  kit.hold(c, ctx, H);
  c.outline('O');
  return c;
}

// ---------- cavalry ----------
const CW = 80, CH = 72, CGX = 40, CGY = 68;
function lancer(c, view, anim, f, hip, lean, sway, t) {
  const sh = hip - 12;
  const x0 = view === 'E' ? CGX - 3 + lean : CGX - 5;
  const tw = view === 'E' ? 7 : 10;
  const mail = ['fe', 'fem', 'fed'];
  // cape behind
  const flut = Math.round(Math.sin(t * 2) * 1.5);
  if (view === 'E') {
    c.tri(CGX - 3 + lean, sh + 1, CGX - 12 - flut, hip + 4, CGX - 4 + lean, hip + 3, 'T2');
    c.tri(CGX - 3 + lean, sh + 1, CGX - 12 - flut, hip + 4, CGX - 8 - flut, sh + 8, 'T3');
    c.px(CGX - 4 + lean, sh + 2, 'T1');
  } else if (view === 'N') {
    c.rect(CGX - 5, sh + 1, 10, 13, 'T2'); c.rect(CGX - 5, sh + 1, 2, 13, 'T1'); c.rect(CGX + 3, sh + 1, 2, 13, 'T3'); c.rect(CGX - 5, sh + 12, 10, 2, 'T3');
  }
  // near leg + boot
  if (view === 'E') {
    c.line(CGX + lean, hip - 1, CGX + 3, hip + 6, 'crd', 4);
    c.line(CGX + 3, hip + 6, CGX + 1, hip + 13, 'brd', 3); c.rect(CGX, hip + 12, 4, 2, 'brd');
  } else {
    c.line(CGX - 4, hip - 1, CGX - 8, hip + 6, 'crd', 4); c.line(CGX - 8, hip + 6, CGX - 9, hip + 12, 'brd', 3);
    c.line(CGX + 4, hip - 1, CGX + 8, hip + 6, 'crd', 4); c.line(CGX + 8, hip + 6, CGX + 9, hip + 12, 'brd', 3);
  }
  box(c, x0, sh, tw, 13, mail);
  c.rect(x0, hip - 2, tw, 2, 'T2'); c.rect(x0, hip - 2, tw, 1, 'T1');
  if (view === 'S') { c.rect(CGX - 1, sh + 1, 2, 9, 'T2'); }
  // head
  const hx = view === 'E' ? CGX + 1 + lean : CGX, hy = sh - 4;
  solid(c, (c2, k) => c2.ell(hx, hy, 4, 4.4, k), SKIN, 1, 2);
  solid(c, (c2, k) => { c2.ell(hx - (view === 'E' ? 0 : 0), hy - 2, 4.4, 3.4, k); c2.rect(hx - 4, hy - 2, 9, 2, k); }, ['fe', 'fem', 'fed'], 2, 1);
  c.rect(hx - 5, hy - 1, 11, 1, 'T2'); c.px(hx - 5, hy - 1, 'T1'); c.px(hx, hy - 7, 'fe'); c.px(hx, hy - 6, 'fem');
  if (view === 'E') { c.px(hx + 3, hy + 1, 'O'); c.rect(hx - 5, hy, 3, 5, 'T2'); c.px(hx - 6, hy + 4, 'T3'); }
  if (view === 'S') { c.px(hx - 2, hy + 1, 'O'); c.px(hx + 1, hy + 1, 'O'); c.rect(hx, hy - 1, 1, 3, 'fem'); }
  if (view === 'N') { solid(c, (c2, k) => c2.ell(hx, hy - 0.5, 4.4, 5, k), ['fe', 'fem', 'fed'], 2, 2); c.rect(hx - 5, hy - 1, 11, 1, 'T2'); }
  // lance + hand
  let hand, vx, vy;
  const L = 28;
  if (view === 'E') {
    const A = anim === 'attack' ? [-70, -45, -12, -2, -8, -50][f] : -78;
    const hdx = anim === 'attack' ? [5, 4, 6, 9, 7, 5][f] : 5;
    const hdy = anim === 'attack' ? [0, 1, 1, 0, 0, 0][f] : 0;
    hand = [CGX + hdx + lean, hip - 3 + hdy]; vx = Math.cos(rad(A)); vy = Math.sin(rad(A));
    arm(c, CGX + lean, sh + 2, hand[0], hand[1], ['fe', 'fem', 'fed'], false);
  } else {
    const side = view === 'S' ? -1 : 1;
    hand = [CGX + side * 8, hip - 2];
    const s = anim === 'attack' ? [-1, -0.8, -0.1, 0.55, 0.7, -0.2][f] : -1;
    vx = side * -0.12; vy = s;
    arm(c, CGX + side * 5, sh + 2, hand[0], hand[1], ['fe', 'fem', 'fed'], false);
    arm(c, CGX - side * 5, sh + 2, CGX - side * 6, hip - 3, ['fe', 'fem', 'fed'], true);
  }
  const tx = hand[0] + vx * L, ty = hand[1] + vy * L;
  c.line(hand[0] - vx * 4, hand[1] - vy * 4, tx, ty, 'wdd', 2);
  c.line(hand[0] - vx * 4, hand[1] - vy * 4, tx, ty, 'wd', 1);
  c.line(tx, ty, tx + vx * 5, ty + vy * 5, 'fem', 2); c.line(tx, ty, tx + vx * 5, ty + vy * 5, 'fe', 1);
  const fl = Math.round(Math.sin(t * 2 + 1) * 1.5);
  if (view === 'E') {
    c.tri(tx - vx * 1, ty - vy * 1 + 1, tx - 10 - fl, ty + 3 + fl, tx - vx * 1 - 2, ty + 7, 'T2');
    c.tri(tx - vx * 1, ty - vy * 1 + 1, tx - 10 - fl, ty + 3 + fl, tx - 2, ty + 3, 'T1');
  } else { c.tri(tx, ty + 2, tx + 7, ty + 4 + fl, tx, ty + 8, 'T2'); c.px(tx + 1, ty + 3, 'T1'); }
  c.rect(Math.round(hand[0]) - 1, Math.round(hand[1]) - 1, 2, 2, 'sk');
}

function cavalry(view, anim, f) {
  const c = new Cv(CW, CH);
  c.ell(CGX, CGY, 20, 3.8, 'SH');
  const walk = anim === 'walk';
  const t = walk ? (f / 8) * Math.PI * 2 : 0;
  const bob = walk ? (Math.cos(t * 2) > 0.2 ? 1 : 0) : anim === 'idle' ? f % 2 : 0;
  const by = 44 - bob;
  const sway = walk ? Math.sin(t) : anim === 'idle' ? (f ? 1 : -1) * 0.6 : 0;
  const HC = ['hsl', 'hs', 'hsd'];
  const lean = anim === 'attack' ? [0, 0, 1, 2, 2, 1][f] : 0;
  const hip = by - 6;

  if (view === 'E') {
    const horseLeg = (jx, p, front, far) => {
      const jy = by + 6;
      const fx = jx + (walk ? Math.sin(p) * 6 : front ? 1 : -1), fy = CGY - (walk ? Math.max(0, Math.cos(p)) * 5 : 0);
      const kx = (jx + fx) / 2 + (front ? 2 : -2), ky = (jy + fy) / 2;
      const col = far ? 'hsd' : 'hs';
      c.line(jx, jy, kx, ky, col, 4); c.line(kx, ky, fx, fy - 2, col, 3);
      if (!far) { c.px(jx - 1, jy + 1, 'hsl'); c.px(jx - 1, jy + 2, 'hsl'); }
      c.rect(fx - 2, fy - 2, 5, 2, 'brd');
    };
    horseLeg(CGX + 10, t + Math.PI, true, true);
    horseLeg(CGX - 11, t, false, true);
    // tail
    c.line(CGX - 15, by - 2, CGX - 19 - Math.round(sway), by + 9, 'brd', 3); c.px(CGX - 16, by - 1, 'br'); c.px(CGX - 19, by + 10, 'brd');
    solid(c, (c2, k) => { c2.ell(CGX + 6, by, 9, 7, k); c2.ell(CGX - 6, by + 1, 10, 7, k); c2.rect(CGX - 6, by - 6, 13, 13, k); }, HC, 2, 3);
    // neck + head
    solid(c, (c2, k) => { c2.line(CGX + 12, by - 3, CGX + 19, by - 13, k, 5); c2.line(CGX + 19, by - 13, CGX + 26, by - 8, k, 4); c2.rect(CGX + 18, by - 14, 5, 4, k); }, HC, 2, 2);
    c.line(CGX + 10, by - 6, CGX + 16, by - 16, 'brd', 2);
    c.px(CGX + 19, by - 17, 'hs'); c.px(CGX + 20, by - 18, 'hsd'); c.px(CGX + 21, by - 17, 'hsd');
    c.px(CGX + 22, by - 12, 'O'); c.px(CGX + 27, by - 7, 'hsd'); c.px(CGX + 26, by - 6, 'hsd');
    // blanket
    c.rect(CGX - 6, by - 7, 13, 8, 'T2'); c.rect(CGX - 6, by - 7, 13, 1, 'T1'); c.rect(CGX - 6, by, 13, 1, 'T3'); c.rect(CGX - 6, by - 7, 1, 8, 'T1');
    c.rect(CGX + 6, by - 7, 1, 8, 'T3'); c.px(CGX - 5, by + 1, 'T3'); c.px(CGX + 1, by + 1, 'T3'); c.px(CGX + 3, by + 1, 'T3');
    horseLeg(CGX - 8, t + Math.PI, false, false);
    horseLeg(CGX + 13, t, true, false);
    lancer(c, view, anim, f, hip, lean, sway, t);
  } else {
    const sgn = view === 'S' ? 1 : -1;
    const legX = (x, jy, p, far, ln) => {
      const fx = x + (walk ? 0 : 0), fy = CGY - (walk ? Math.max(0, Math.cos(p)) * 5 : 0) + (walk ? Math.sin(p) * 1.5 * sgn : 0);
      c.line(x, jy, fx, fy - 2, far ? 'hsd' : 'hs', 4); c.px(x - 1, jy + 1, 'hsl');
      c.rect(fx - 2, fy - 2, 4, 2, 'brd');
    };
    // hind legs (behind) and front legs
    if (view === 'S') {
      legX(CGX - 8, by + 5, t + Math.PI, true); legX(CGX + 8, by + 5, t, true);
      solid(c, (c2, k) => { c2.ell(CGX, by, 11, 9, k); }, HC, 2, 3);
      solid(c, (c2, k) => { c2.ell(CGX, by - 3, 5.2, 9, k); }, HC, 2, 1);
      legX(CGX - 5, by + 8, t, false); legX(CGX + 5, by + 8, t + Math.PI, false);
      solid(c, (c2, k) => { c2.ell(CGX, by + 5, 3.8, 8.5, k); }, HC, 2, 2);
      c.px(CGX - 1, by + 12, 'hsd'); c.px(CGX + 1, by + 12, 'hsd'); c.rect(CGX - 4, by - 1, 1, 3, 'hsd'); c.rect(CGX + 4, by - 1, 1, 3, 'hsd');
      c.px(CGX - 2, by + 2, 'O'); c.px(CGX + 2, by + 2, 'O');
      c.line(CGX, by - 12, CGX, by + 1, 'brd', 2);
      c.rect(CGX - 8, by - 8, 16, 5, 'T2'); c.rect(CGX - 8, by - 8, 16, 1, 'T1'); c.rect(CGX - 8, by - 4, 16, 1, 'T3');
      lancer(c, view, anim, f, hip, 0, sway, t);
    } else {
      legX(CGX - 5, by + 6, t, true); legX(CGX + 5, by + 6, t + Math.PI, true);
      solid(c, (c2, k) => { c2.ell(CGX, by + 1, 11, 10, k); }, HC, 2, 3);
      c.line(CGX, by - 3, CGX + Math.round(sway * 2), by + 12, 'brd', 4); c.line(CGX - 1, by - 3, CGX - 1 + Math.round(sway * 2), by + 11, 'br', 1);
      legX(CGX - 7, by + 8, t, false); legX(CGX + 7, by + 8, t + Math.PI, false);
      c.rect(CGX - 8, by - 8, 16, 6, 'T2'); c.rect(CGX - 8, by - 8, 16, 1, 'T1'); c.rect(CGX - 8, by - 3, 16, 1, 'T3');
      lancer(c, view, anim, f, hip, 0, sway, t);
    }
  }
  c.outline('O');
  return c;
}

// ---------- buildings & tree ----------
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
function bricks(c, x, y, w, h) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = i / w;
    let k = u < 0.22 ? 'st' : u < 0.72 ? 'stm' : 'std';
    if (j < 2) k = 'st';
    if (j >= h - 2) k = u < 0.72 ? 'std' : 'mo';
    c.px(x + i, y + j, k);
  }
  for (let j = 0; j < h; j++) {
    const row = Math.floor(j / 5);
    if (j % 5 === 4) { for (let i = 0; i < w; i++) c.px(x + i, y + j, i / w > 0.72 ? 'mo' : 'std'); }
    else { const off = (row % 2) * 4; for (let i = 0; i < w; i++) if ((i + off) % 8 === 0 && i > 0) c.px(x + i, y + j, i / w > 0.72 ? 'mo' : 'std'); }
  }
  for (let n = 0; n < (w * h) / 22; n++) { const i = (rnd() * w) | 0, j = (rnd() * h) | 0; c.px(x + i, y + j, rnd() < 0.5 ? 'st' : 'std'); }
}
function merlons(c, x, y, w, step, mw, mh) {
  for (let i = 0; i + mw <= w; i += step) { c.rect(x + i, y, mw, mh, 'stm'); c.rect(x + i, y, mw, 1, 'st'); c.rect(x + i + mw - 1, y, 1, mh, 'std'); }
}
function banner(c, x, y, w, h) {
  c.rect(x, y, w, h, 'T2'); c.rect(x, y, 2, h, 'T1'); c.rect(x + w - 2, y, 2, h, 'T3'); c.rect(x, y + 3, w, 2, 'T1');
  for (let i = 0; i < w / 2; i++) { c.rect(x + i, y + h - i / 1 * 0.5 - 0, 1, 0, 'T2'); }
  // notched bottom
  const mid = x + (w >> 1); for (let j = 0; j < 4; j++) for (let i = -j; i <= j; i++) c.px(mid + i, y + h - 4 + j, null);
  c.rect(x + 3, y + 8, w - 6, 1, 'go'); c.rect(x + 3, y + 12, w - 6, 1, 'go');
}
function citadel() {
  const c = new Cv(136, 128);
  c.ell(68, 122, 66, 6, 'SH');
  // keep
  bricks(c, 42, 14, 52, 72);
  c.rect(40, 10, 56, 5, 'st'); c.rect(40, 14, 56, 1, 'std');
  merlons(c, 40, 5, 56, 8, 5, 5);
  c.rect(52, 28, 3, 9, 'O'); c.rect(81, 28, 3, 9, 'O'); c.rect(66, 46, 4, 10, 'O'); c.rect(65, 45, 6, 1, 'O');
  banner(c, 60, 16, 16, 30);
  // flag on keep
  c.line(68, 0, 68, 6, 'wdd', 1);
  // wall
  bricks(c, 14, 84, 108, 38);
  c.rect(12, 76, 112, 8, 'st'); c.rect(12, 83, 112, 1, 'std'); c.rect(12, 76, 112, 1, 'st');
  merlons(c, 12, 70, 112, 8, 5, 6);
  // arrow slits
  for (const sx of [32, 48, 88, 104]) c.rect(sx, 94, 2, 8, 'O');
  // gate
  c.rect(56, 98, 24, 24, 'st'); c.ell(68, 100, 12, 10, 'st');
  c.rect(58, 100, 20, 22, 'O'); c.ell(68, 101, 10, 8.5, 'O');
  c.rect(60, 106, 16, 16, 'wd');
  for (let i = 0; i < 16; i += 4) c.rect(60 + i, 106, 1, 16, 'wdd');
  c.rect(60, 111, 16, 1, 'fed'); c.rect(60, 118, 16, 1, 'fed'); c.rect(75, 106, 1, 16, 'wdd'); c.px(72, 114, 'go');
  c.rect(54, 120, 28, 2, 'std'); c.rect(54, 120, 28, 1, 'stm');
  // towers
  for (const tx of [2, 106]) {
    bricks(c, tx, 52, 28, 70);
    c.rect(tx - 2, 44, 32, 8, 'st'); c.rect(tx - 2, 51, 32, 1, 'std');
    merlons(c, tx - 2, 38, 32, 8, 5, 6);
    c.rect(tx + 13, 62, 3, 10, 'O'); c.rect(tx + 13, 88, 3, 10, 'O');
    c.rect(tx, 74, 28, 3, 'T2'); c.rect(tx, 74, 28, 1, 'T1'); c.rect(tx, 76, 28, 1, 'T3');
    c.line(tx + 14, 20, tx + 14, 38, 'wdd', 1);
    c.tri(tx + 15, 21, tx + 27, 25, tx + 15, 31, 'T2'); c.tri(tx + 15, 21, tx + 27, 25, tx + 15, 24, 'T1');
  }
  c.outline('O');
  return c;
}
function barracks() {
  const c = new Cv(100, 84);
  c.ell(50, 78, 46, 5, 'SH');
  // walls
  c.rect(12, 46, 76, 32, 'cr'); c.rect(12, 46, 8, 32, 'cr');
  for (let j = 46; j < 78; j++) { c.px(12, j, 'cr'); for (let i = 76; i < 88; i++) c.px(i, j, i > 82 ? 'crd' : 'crm'); }
  c.rect(12, 70, 76, 8, 'stm'); c.rect(12, 70, 76, 1, 'st'); for (let i = 12; i < 88; i += 8) c.rect(i, 70, 1, 8, 'std'); c.rect(12, 76, 76, 2, 'std');
  c.rect(12, 46, 76, 3, 'wdd'); c.rect(12, 58, 76, 2, 'wdd');
  for (const px of [12, 28, 70, 85]) c.rect(px, 46, 3, 32, 'wdd'), c.rect(px, 46, 1, 32, 'wd');
  // door
  c.rect(38, 52, 22, 26, 'wdd'); c.rect(40, 54, 18, 24, 'O'); c.ell(49, 56, 9, 5, 'O');
  c.rect(41, 60, 16, 18, 'wd'); for (let i = 41; i < 57; i += 4) c.rect(i, 60, 1, 18, 'wdd'); c.rect(41, 66, 16, 1, 'fed'); c.rect(41, 73, 16, 1, 'fed');
  // shield on wall (team)
  solid(c, (c2, k) => c2.ell(22, 64, 5.4, 5.6, k), ['fem', 'fed', 'fed'], 1, 1);
  solid(c, (c2, k) => c2.ell(22, 64, 4, 4.2, k), ['T1', 'T2', 'T3'], 1, 1); c.px(22, 64, 'fe');
  // spear rack
  c.rect(66, 68, 17, 2, 'wdd');
  for (const sx of [68, 73, 78]) { c.line(sx, 68, sx + 1, 52, 'wd', 1); c.px(sx + 1, 50, 'fe'); c.px(sx + 1, 51, 'fem'); c.px(sx + 1, 49, 'fe'); }
  // roof
  c.tri(2, 48, 98, 48, 20, 14, 'T2'); c.tri(98, 48, 20, 14, 80, 14, 'T2');
  for (let y = 14; y <= 48; y++) {
    const half = ((y - 14) / 34);
    const xl = Math.round(20 - 18 * half), xr = Math.round(80 + 18 * half);
    for (let x = xl; x <= xr; x++) {
      const row = Math.floor((y - 14) / 4), off = (row % 2) * 3;
      let k = 'T2';
      if ((y - 14) % 4 === 3) k = 'T3';
      else if ((x + off) % 6 === 0) k = 'T3';
      else if ((y - 14) % 4 === 0) k = 'T1';
      if (x - xl < 2) k = 'T1';
      if (xr - x < 2) k = 'T3';
      c.px(x, y, k);
    }
  }
  c.rect(20, 12, 61, 3, 'T1'); c.rect(20, 14, 61, 1, 'T3');
  c.rect(2, 47, 97, 2, 'T3');
  // banner pole
  c.line(94, 3, 94, 50, 'wdd', 2); c.rect(95, 3, 1, 47, 'wd');
  // crossed swords above door
  c.line(43, 51, 55, 41, 'fe', 1); c.line(55, 51, 43, 41, 'fe', 1); c.rect(48, 44, 2, 2, 'go');
  c.tri(93, 5, 80, 9, 93, 14, 'T2'); c.tri(93, 5, 80, 9, 93, 8, 'T1');
  c.outline('O');
  return c;
}
function tower() {
  const c = new Cv(44, 70);
  c.ell(22, 64, 19, 4, 'SH');
  bricks(c, 9, 28, 26, 36);
  c.rect(9, 52, 26, 0, 'std');
  c.rect(9, 40, 26, 3, 'T2'); c.rect(9, 40, 26, 1, 'T1'); c.rect(9, 42, 26, 1, 'T3');
  c.rect(5, 20, 34, 8, 'st'); c.rect(5, 27, 34, 1, 'std');
  merlons(c, 5, 14, 34, 8, 5, 6); c.rect(37, 14, 2, 0, 'st');
  c.rect(5, 22, 34, 1, 'T2');
  c.rect(21, 32, 3, 8, 'O'); c.rect(14, 46, 0, 0, 'O');
  c.rect(17, 52, 10, 12, 'wdd'); c.ell(22, 53, 5, 3, 'wdd'); c.rect(18, 54, 8, 10, 'wd'); for (let i = 18; i < 26; i += 3) c.rect(i, 54, 1, 10, 'wdd'); c.px(24, 59, 'go');
  c.line(22, 0, 22, 14, 'wdd', 1);
  c.tri(23, 1, 35, 5, 23, 10, 'T2'); c.tri(23, 1, 35, 5, 23, 4, 'T1');
  c.outline('O');
  return c;
}
function tree() {
  const c = new Cv(34, 50);
  c.ell(17, 46, 11, 3, 'SH');
  c.rect(15, 38, 5, 8, 'wdd'); c.rect(15, 38, 2, 8, 'wd'); c.rect(14, 45, 7, 1, 'wdd');
  const tiers = [[2, 15, 8], [9, 24, 11], [17, 33, 14], [25, 42, 16]];
  seed = 777;
  for (const [top, bot, w] of tiers) {
    const cx = 17;
    for (let y = top; y <= bot; y++) {
      const half = ((y - top) / (bot - top)) * w;
      for (let x = Math.ceil(cx - half); x <= Math.floor(cx + half); x++) {
        const u = (x - cx) / Math.max(1, half);
        let k = 'gr';
        if (u < -0.3) k = 'grl'; else if (u > 0.35) k = 'grd';
        if (Math.abs(u + 0.3) < 0.12 && (x + y) % 2 === 0) k = 'gr';
        if (Math.abs(u - 0.35) < 0.12 && (x + y) % 2 === 0) k = 'gr';
        if (bot - y < 2) k = u < -0.3 ? 'gr' : 'grd';
        if ((bot - y) % 5 === 0 && (x + y) % 3 === 0 && bot - y > 2) k = k === 'grl' ? 'gr' : 'grd';
        c.px(x, y, k);
      }
    }
    // ragged lower edge
    for (let x = Math.ceil(cx - w); x <= Math.floor(cx + w); x += 3) if (rnd() < 0.8) c.px(x, bot + 1, 'grd');
  }
  c.px(17, 1, 'grl'); c.px(17, 2, 'grl'); c.px(16, 4, 'grl');
  c.outline('O');
  return c;
}

// ---------- sheets ----------
const manifest = { units: {}, buildings: {}, scale: 1.4, tile: 32 };
const SHEETS = {};
const unitDefs = {
  settler: { fn: (v, a, f) => humanoid(v, a, f, settlerKit), fw: 48, fh: 48, ax: CX, ay: GY },
  infantry: { fn: (v, a, f) => humanoid(v, a, f, infantryKit), fw: 48, fh: 48, ax: CX, ay: GY },
  archer: { fn: (v, a, f) => humanoid(v, a, f, archerKit), fw: 48, fh: 48, ax: CX, ay: GY },
  cavalry: { fn: cavalry, fw: CW, fh: CH, ax: CGX, ay: CGY },
};
for (const [name, def] of Object.entries(unitDefs)) {
  const rows = DIRS.length * ANIMS.length;
  const cells = [];
  for (const d of DIRS) for (const a of ANIMS) { const r = []; for (let f = 0; f < FRAMES[a]; f++) r.push(def.fn(d, a, f)); cells.push(r); }
  SHEETS[name] = { def, cells };
  manifest.units[name] = { fw: def.fw, fh: def.fh, ax: def.ax, ay: def.ay, frames: FRAMES, dirs: DIRS, anims: ANIMS, cols: 8 };
  for (const team of Object.keys(TEAMS)) {
    const pal = palette(team);
    const W = def.fw * 8, H = def.fh * rows; const buf = Buffer.alloc(W * H * 4);
    cells.forEach((r, ri) => r.forEach((cv, ci) => {
      const b = cv.rgba(pal);
      for (let y = 0; y < def.fh; y++) b.copy(buf, ((ri * def.fh + y) * W + ci * def.fw) * 4, y * def.fw * 4, (y + 1) * def.fw * 4);
    }));
    writePNG(path.join(OUT, `${name}_${team}.png`), W, H, buf);
  }
}
const bdefs = { citadel: [citadel(), 68, 122], barracks: [barracks(), 50, 78], tower: [tower(), 22, 64], tree: [tree(), 17, 46] };
for (const [name, [cv, ax, ay]] of Object.entries(bdefs)) {
  manifest.buildings[name] = { w: cv.w, h: cv.h, ax, ay };
  for (const team of Object.keys(TEAMS)) writePNG(path.join(OUT, `${name}_${team}.png`), cv.w, cv.h, cv.rgba(palette(team)));
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest));

// ---------- preview contact sheets ----------
function preview(file, items, scale, bg, team = 'red') {
  const pal = palette(team);
  const W = Math.max(...items.map((r) => r.reduce((s, it) => s + it.w, 0))) * scale + 8;
  const rowsH = items.map((r) => Math.max(...r.map((i) => i.h)) * scale);
  const H = rowsH.reduce((a, b) => a + b, 0) + 8;
  const buf = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { buf[i * 4] = bg[0]; buf[i * 4 + 1] = bg[1]; buf[i * 4 + 2] = bg[2]; buf[i * 4 + 3] = 255; }
  let oy = 4;
  items.forEach((r, ri) => {
    let ox = 4;
    for (const it of r) {
      const src = it.cv.rgba(pal);
      for (let y = 0; y < it.h * scale; y++) for (let x = 0; x < it.w * scale; x++) {
        const s = (((y / scale) | 0) * it.w + ((x / scale) | 0)) * 4; const a = src[s + 3] / 255; if (!a) continue;
        const d = ((oy + y) * W + ox + x) * 4;
        for (let k = 0; k < 3; k++) buf[d + k] = Math.round(src[s + k] * a + buf[d + k] * (1 - a));
      }
      ox += it.w * scale;
    }
    oy += rowsH[ri];
  });
  writePNG(file, W, H, buf);
}
if (PREV) {
  fs.mkdirSync(PREV, { recursive: true });
  const bg = [104, 128, 76];
  for (const [name, s] of Object.entries(SHEETS)) {
    const items = s.cells.map((r) => r.map((cv) => ({ cv, w: cv.w, h: cv.h })));
    preview(path.join(PREV, `sheet_${name}.png`), items, name === 'cavalry' ? 2 : 3, bg);
    // 1x row of east idle/walk/attack for readability
    const one = [[...s.cells[0].slice(0, 1), ...s.cells[1].slice(0, 4), ...s.cells[2].slice(0, 3), ...s.cells[3].slice(0, 1), ...s.cells[4].slice(0, 2), ...s.cells[6].slice(0, 1), ...s.cells[7].slice(0, 2)].map((cv) => ({ cv, w: cv.w, h: cv.h }))];
    preview(path.join(PREV, `one_${name}.png`), one, 1, bg);
  }
  const b = Object.entries(bdefs).map(([, [cv]]) => ({ cv, w: cv.w, h: cv.h }));
  preview(path.join(PREV, 'buildings.png'), [b], 3, bg);
  preview(path.join(PREV, 'buildings_blue.png'), [b], 2, bg, 'blue');
}
console.log('ok');
