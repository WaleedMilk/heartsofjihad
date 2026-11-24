import { T } from "@hoj/sim";
import type { MapData } from "@hoj/protocol";
import { Texture } from "pixi.js";
import { TILE } from "./config";
import { defaultTheme, type MapTheme } from "./terrainRender";
export type { MapTheme } from "./terrainRender";

/** Style: low-poly faceted solids (mountains, conifers) over smooth ground. See docs/STYLE_GUIDE.md. */
const P = { rockL: "#C7B49A", rockM: "#8F7B67", rockD: "#5C4B3F", snow: "#F3F0E6", snowS: "#B9C4D0", forest: "#4F6B3A", forestL: "#6F8A4E", forestD: "#2F4226", shadow: "rgba(59,47,74,0.32)" };
const SS = 2; // supersampling for sprite textures

const rngOf = (s: number) => { let a = s >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const hash01 = (i: number, k: number): number => { let h = Math.imul(i + 1, 374761393) ^ Math.imul(k + 7, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hexRgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number): string => { const x = hexRgb(a), y = hexRgb(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i]! - v) * t)).join(",")})`; };
type G = CanvasRenderingContext2D;
const poly = (g: G, pts: Array<[number, number]>, fill: string): void => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); };

export interface SpriteTex { tex: Texture; ax: number; ay: number }

function canvasTex(w: number, h: number, draw: (g: G) => void, ax: number, ay: number): SpriteTex {
  const cv = document.createElement("canvas");
  cv.width = Math.ceil(w * SS);
  cv.height = Math.ceil(h * SS);
  const g = cv.getContext("2d")!;
  g.scale(SS, SS);
  draw(g);
  const tex = Texture.from(cv);
  tex.source.scaleMode = "linear";
  return { tex, ax: ax / w, ay: ay / h };
}

// ---------------- conifers ----------------
function drawConifer(g: G, x: number, y: number, s: number, tone: number, burnt: boolean): void {
  g.fillStyle = P.shadow;
  g.beginPath(); g.ellipse(x + 7 * s, y + 1, 11 * s, 4 * s, 0, 0, 7); g.fill();
  g.fillStyle = burnt ? "#1c1714" : "#4E3A28";
  g.fillRect(x - 1.6 * s, y - 5 * s, 3.2 * s, 6 * s);
  for (let i = 0; i < 3; i++) {
    const by = y - 4 * s - i * 9 * s;
    const w = (12 - i * 2.8) * s;
    const hh = 14 * s;
    const lit = burnt ? mix("#3a322e", "#4a403a", i * 0.3) : mix(P.forestL, "#8FB060", i * 0.25 + tone * 0.2);
    const sh = burnt ? mix("#1f1a17", "#2a2420", i * 0.3) : mix(P.forestD, P.forest, i * 0.3 + tone * 0.15);
    poly(g, [[x, by - hh], [x - w, by], [x, by + 2 * s]], lit);
    poly(g, [[x, by - hh], [x, by + 2 * s], [x + w, by]], sh);
  }
}

export interface TreeArt { alive: SpriteTex[]; burnt: SpriteTex[]; stump: SpriteTex }

type Species = "conifer" | "pine" | "cypress" | "olive" | "palm" | "tamarisk" | "scrub" | "acacia";
interface Pal { lit: string; mid: string; dark: string; trunk: string }
const BURNT_PAL: Pal = { lit: "#4a403a", mid: "#352d29", dark: "#1f1a17", trunk: "#1c1714" };
const PALS: Record<Species, Pal> = {
  conifer: { lit: P.forestL, mid: P.forest, dark: P.forestD, trunk: "#4E3A28" },
  pine: { lit: "#587A58", mid: "#3D5B45", dark: "#243A2F", trunk: "#4A372A" },
  cypress: { lit: "#5E7C48", mid: "#3F5A33", dark: "#23361F", trunk: "#4A3A2A" },
  olive: { lit: "#95A56C", mid: "#70824F", dark: "#4B5E3A", trunk: "#6B5640" },
  palm: { lit: "#8BAA4E", mid: "#5F8238", dark: "#3A5426", trunk: "#9A7A52" },
  tamarisk: { lit: "#A3BA80", mid: "#7C9667", dark: "#59704B", trunk: "#6A5240" },
  scrub: { lit: "#B3A76A", mid: "#8C8450", dark: "#615C38", trunk: "#5E4A34" },
  acacia: { lit: "#A7A45E", mid: "#7F7C48", dark: "#56532F", trunk: "#5A4430" },
};
const tc = (p: Pal, burnt: boolean): Pal => (burnt ? BURNT_PAL : p);
const shadowOval = (g: G, x: number, y: number, rx: number, ry: number): void => { g.fillStyle = P.shadow; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };

/** Tall narrow cypress: two faceted halves of a flame shape. */
function drawCypress(g: G, x: number, y: number, s: number, tone: number, burnt: boolean): void {
  const p = tc(PALS.cypress, burnt);
  shadowOval(g, x + 6 * s, y + 1, 8 * s, 3 * s);
  g.fillStyle = p.trunk; g.fillRect(x - 1.3 * s, y - 4 * s, 2.6 * s, 5 * s);
  const hh = 40 * s, w = 6.4 * s;
  const prof: Array<[number, number]> = [[0, 0], [1, 0.1], [1.1, 0.36], [0.85, 0.62], [0.5, 0.85], [0, 1]];
  const side = (sg: number, c: string): void => poly(g, prof.map(([wx, py]) => [x + sg * wx * w, y - 3 * s - py * hh] as [number, number]), c);
  side(-1, mix(p.lit, p.mid, 0.2 + tone * 0.2));
  side(1, mix(p.mid, p.dark, 0.4 - tone * 0.2));
  if (!burnt) poly(g, [[x, y - 3 * s - hh * 0.4], [x - w * 0.9, y - 3 * s - hh * 0.2], [x - w * 0.5, y - 3 * s - hh * 0.7]], mix(p.lit, "#8FB060", 0.2));
}

/** Low spreading olive: trunk + a few flat faceted crowns in silvery green. */
function drawOlive(g: G, x: number, y: number, s: number, tone: number, burnt: boolean): void {
  const p = tc(PALS.olive, burnt);
  shadowOval(g, x + 6 * s, y + 1, 12 * s, 4 * s);
  poly(g, [[x - 2.2 * s, y + 1], [x - 1 * s, y - 9 * s], [x - 3.5 * s, y - 14 * s], [x - 0.5 * s, y - 10 * s], [x + 1 * s, y - 15 * s], [x + 1.6 * s, y - 8 * s], [x + 2.6 * s, y + 1]], p.trunk);
  const blobs: Array<[number, number, number]> = [[-7, -15, 7], [6, -17, 7.5], [0, -23, 8.5], [-2, -13, 8]];
  for (const [bx, by, r] of blobs) {
    const cx = x + bx * s, cy = y + by * s, R = r * s;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.3; pts.push([cx + Math.cos(a) * R * 1.15, cy + Math.sin(a) * R * 0.75]); }
    pts.forEach((a, i) => { const b = pts[(i + 1) % 7]!; const lit = (a[0] + b[0]) / 2 < cx || (a[1] + b[1]) / 2 < cy - R * 0.2; poly(g, [a, b, [cx - R * 0.15, cy - R * 0.5]], lit ? mix(p.lit, p.mid, 0.2 + tone * 0.3) : mix(p.mid, p.dark, 0.35)); });
  }
}

/** Date palm: curved trunk with a drooping crown of faceted fronds. */
function drawPalm(g: G, x: number, y: number, s: number, tone: number, burnt: boolean): void {
  const p = tc(PALS.palm, burnt);
  shadowOval(g, x + 7 * s, y + 1, 10 * s, 3.5 * s);
  const lean = 3 * (tone - 0.5) * s;
  const topX = x + 3 * s + lean, topY = y - 36 * s;
  poly(g, [[x - 2 * s, y + 1], [x + 2 * s, y + 1], [topX + 1.4 * s, topY], [topX - 1.2 * s, topY]], p.trunk);
  for (let i = 1; i < 6; i++) { const t = i / 6; g.fillStyle = "rgba(60,40,24,0.35)"; g.fillRect(x - 2 * s + (topX - x) * t, y - 36 * s * t, 3 * s, 1); }
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.2;
    const len = (15 + (i % 3) * 3) * s;
    const ex = topX + Math.cos(a) * len, ey = topY + Math.sin(a) * len * 0.45 + len * 0.28;
    const mx = topX + Math.cos(a) * len * 0.55, my = topY + Math.sin(a) * len * 0.3 - 4 * s;
    const nx = -Math.sin(a) * 2.6 * s, ny = Math.cos(a) * 1.2 * s;
    const up = Math.sin(a) > 0;
    poly(g, [[topX, topY], [mx + nx, my + ny], [ex, ey], [mx - nx, my - ny]], up ? mix(p.mid, p.dark, 0.3) : mix(p.lit, p.mid, 0.25 + tone * 0.3));
  }
  if (!burnt) { g.fillStyle = "#8A5A2C"; g.beginPath(); g.arc(topX - 1.5 * s, topY + 2 * s, 1.8 * s, 0, 7); g.arc(topX + 1.5 * s, topY + 2.6 * s, 1.6 * s, 0, 7); g.fill(); }
}

/** Feathery tamarisk mound with a hint of pink bloom. */
function drawTamarisk(g: G, x: number, y: number, s: number, tone: number, burnt: boolean): void {
  const p = tc(PALS.tamarisk, burnt);
  shadowOval(g, x + 5 * s, y + 1, 10 * s, 3.4 * s);
  g.fillStyle = p.trunk; g.fillRect(x - 1 * s, y - 7 * s, 2 * s, 8 * s);
  const tufts: Array<[number, number, number]> = [[-6, -9, 6], [5, -10, 6.5], [0, -15, 7.5], [-3, -6, 6], [4, -5, 5.5]];
  for (const [bx, by, r] of tufts) {
    const cx = x + bx * s, cy = y + by * s, R = r * s;
    poly(g, [[cx, cy - R], [cx - R, cy + R * 0.2], [cx - R * 0.2, cy + R * 0.7]], mix(p.lit, p.mid, 0.15 + tone * 0.3));
    poly(g, [[cx, cy - R], [cx - R * 0.2, cy + R * 0.7], [cx + R, cy + R * 0.15]], mix(p.mid, p.dark, 0.3));
  }
  if (!burnt) { g.fillStyle = "#D9A7B0"; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x + (hash01(i, 7) - 0.5) * 12 * s, y - 8 * s - hash01(i, 8) * 9 * s, 1 * s, 0, 7); g.fill(); } }
}

/** Dry scrub bush: a couple of squat faceted domes with a few bare twigs. */
function drawScrub(g: G, x: number, y: number, s: number, tone: number, burnt: boolean): void {
  const p = tc(PALS.scrub, burnt);
  shadowOval(g, x + 4 * s, y + 1, 10 * s, 3 * s);
  const domes: Array<[number, number, number]> = [[-5, -3, 6], [5, -2.5, 5.5], [0, -6, 7]];
  for (const [bx, by, r] of domes) {
    const cx = x + bx * s, cy = y + by * s, R = r * s;
    const n = 6;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) { const a = Math.PI + (i / (n - 1)) * Math.PI; pts.push([cx + Math.cos(a) * R * 1.3, cy + Math.sin(a) * R * 0.95 * (0.85 + hash01(i, bx + 9) * 0.3) + R * 0.3]); }
    const apex: [number, number] = [cx - R * 0.2, cy - R * 0.3];
    for (let i = 0; i < n - 1; i++) poly(g, [pts[i]!, pts[i + 1]!, apex], i < 2 ? mix(p.lit, p.mid, 0.15 + tone * 0.3) : mix(p.mid, p.dark, i * 0.15));
    poly(g, [pts[0]!, pts[n - 1]!, [cx, cy + R * 0.5]], mix(p.dark, p.mid, 0.2));
  }
  if (!burnt) { g.strokeStyle = p.trunk; g.lineWidth = 0.7; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x + (i - 1) * 2 * s, y); g.lineTo(x + (i - 1) * 3.4 * s, y - 4 * s); g.stroke(); } }
}

/** Flat-topped thorn acacia. */
function drawAcacia(g: G, x: number, y: number, s: number, tone: number, burnt: boolean): void {
  const p = tc(PALS.acacia, burnt);
  shadowOval(g, x + 6 * s, y + 1, 11 * s, 3.6 * s);
  poly(g, [[x - 1.6 * s, y + 1], [x + 1.6 * s, y + 1], [x + 1 * s, y - 14 * s], [x - 1 * s, y - 14 * s]], p.trunk);
  poly(g, [[x, y - 11 * s], [x - 9 * s, y - 17 * s], [x - 2 * s, y - 18 * s]], p.trunk);
  const cy = y - 21 * s;
  poly(g, [[x - 14 * s, cy + 3 * s], [x - 8 * s, cy - 3.5 * s], [x + 1 * s, cy - 5 * s], [x + 1 * s, cy + 4 * s]], mix(p.lit, p.mid, 0.2 + tone * 0.3));
  poly(g, [[x + 1 * s, cy - 5 * s], [x + 9 * s, cy - 3 * s], [x + 15 * s, cy + 3 * s], [x + 1 * s, cy + 4 * s]], mix(p.mid, p.dark, 0.35));
}

const DRAW: Record<Species, (g: G, x: number, y: number, s: number, tone: number, burnt: boolean) => void> = {
  conifer: drawConifer, pine: (g, x, y, s, t, b) => drawConifer(g, x, y, s * 1.05, t, b),
  cypress: drawCypress, olive: drawOlive, palm: drawPalm, tamarisk: drawTamarisk, scrub: drawScrub, acacia: drawAcacia,
};
/** The four tree variants of each map: variant index -> species. */
const MIX: Record<MapTheme, [Species, Species, Species, Species]> = {
  steppe: ["conifer", "conifer", "conifer", "conifer"],
  hattin: ["scrub", "scrub", "acacia", "scrub"],
  alamut: ["pine", "pine", "conifer", "cypress"],
  granada: ["olive", "olive", "cypress", "olive"],
  cairo: ["palm", "tamarisk", "palm", "tamarisk"],
  baghdad: ["palm", "palm", "tamarisk", "palm"],
  constantinople: ["cypress", "pine", "cypress", "pine"],
  merv: ["tamarisk", "scrub", "tamarisk", "acacia"],
  raqqa: ["palm", "tamarisk", "olive", "palm"],
};
/** Share of a forest tile's trees kept, so palm clumps / scrub read sparse rather than as dense woodland. */
const DENSITY: Record<MapTheme, number> = { steppe: 1, hattin: 0.7, alamut: 1, granada: 0.85, cairo: 0.55, baghdad: 0.7, constantinople: 0.9, merv: 0.6, raqqa: 0.8 };
let activeTheme: MapTheme = "steppe";

export function makeTreeArt(theme: MapTheme = defaultTheme()): TreeArt {
  activeTheme = theme;
  const alive: SpriteTex[] = [];
  const burnt: SpriteTex[] = [];
  for (let v = 0; v < 4; v++) {
    const sp = MIX[theme][v]!;
    const s = (sp === "conifer" || sp === "pine" ? 0.9 : 0.85) + v * 0.1;
    const w = 44, h = 56;
    const fn = DRAW[sp];
    alive.push(canvasTex(w, h, (g) => fn(g, 16, 50, s, v / 3, false), 16, 50));
    burnt.push(canvasTex(w, h, (g) => fn(g, 16, 50, s, v / 3, true), 16, 50));
  }
  const stump = canvasTex(20, 14, (g) => {
    g.fillStyle = P.shadow; g.beginPath(); g.ellipse(11, 10, 7, 3, 0, 0, 7); g.fill();
    g.fillStyle = "#5B432E"; g.fillRect(6, 6, 8, 5);
    g.fillStyle = "#B08A5A"; g.beginPath(); g.ellipse(10, 6, 4.5, 2.2, 0, 0, 7); g.fill();
    g.strokeStyle = "#7A5A38"; g.lineWidth = 0.6; g.beginPath(); g.ellipse(10, 6, 2.4, 1.1, 0, 0, 7); g.stroke();
  }, 10, 10);
  return { alive, burnt, stump };
}

export interface TreeSpot { tile: number; x: number; y: number; v: number; s: number }
/** Scatter 2-3 trees per forest tile with jitter, thinned by noise so groves have clearings and ragged edges (and by theme density for sparse palm/scrub maps). */
export function placeTrees(map: MapData, theme: MapTheme = activeTheme): TreeSpot[] {
  const out: TreeSpot[] = [];
  const keep = DENSITY[theme];
  for (let ty = 0; ty < map.h; ty++) {
    for (let tx = 0; tx < map.w; tx++) {
      const i = ty * map.w + tx;
      if (map.tiles[i] !== T.FOREST) continue;
      // clumps: sparse themes thin whole 2x2 blocks more than single trees
      const clump = keep < 1 ? hash01((ty >> 1) * 4096 + (tx >> 1), 77) : 1;
      const n = hash01(i, 1) > 0.5 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        if (hash01(i, 10 + k) < 0.1) continue;
        if (keep < 1 && hash01(i, 60 + k) > keep * (0.55 + clump * 0.9)) continue;
        out.push({ tile: i, x: tx + 0.12 + hash01(i, 20 + k) * 0.76, y: ty + 0.2 + hash01(i, 30 + k) * 0.7, v: Math.floor(hash01(i, 40 + k) * 4), s: 0.8 + hash01(i, 50 + k) * 0.4 });
      }
    }
  }
  return out;
}

// ---------------- mountains ----------------
function drawPeak(g: G, cx: number, cy: number, R: number, h: number, r: () => number): void {
  const N = 9;
  const ring: Array<[number, number]> = [];
  const a0 = r() * 6;
  for (let i = 0; i < N; i++) {
    const a = a0 + (i / N) * Math.PI * 2 + r() * 0.3;
    const rad = R * (0.75 + r() * 0.5);
    ring.push([Math.cos(a) * rad, Math.sin(a) * rad]);
  }
  const apex: [number, number] = [(r() - 0.5) * R * 0.2, (r() - 0.5) * R * 0.2];
  const L = [-0.55, -0.5, 0.67];
  // cast shadow to the bottom-right
  poly(g, ring.map(([x, y]) => [cx + x + h * 0.7, cy + y * 0.5 + h * 0.2] as [number, number]), P.shadow);
  const pr = (x: number, y: number, z: number): [number, number] => [cx + x, cy + y * 0.5 - z];
  const facets = ring.map((a, i) => ({ a, b: ring[(i + 1) % N]! })).map(({ a, b }) => {
    const u = [b[0] - a[0], b[1] - a[1], 0];
    const v = [apex[0] - a[0], apex[1] - a[1], h];
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const len = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
    return { a, b, lit: Math.max(0, (n[0]! * L[0]! + n[1]! * L[1]! + n[2]! * L[2]!) / len), ys: (a[1] + b[1]) / 2 };
  }).sort((p, q) => p.ys - q.ys);
  for (const f of facets) {
    poly(g, [pr(f.a[0], f.a[1], 0), pr(f.b[0], f.b[1], 0), pr(apex[0], apex[1], h)], mix(P.rockD, P.rockL, Math.min(1, 0.15 + f.lit * 0.95)));
    if (h > 80) {
      const t = 0.6;
      const at = (q: [number, number]): [number, number] => pr(q[0] * (1 - t) + apex[0] * t, q[1] * (1 - t) + apex[1] * t, h * t);
      poly(g, [at(f.a), at(f.b), pr(apex[0], apex[1], h)], mix(P.snowS, P.snow, Math.min(1, f.lit * 1.4)));
    }
  }
}

export function makePeakArt(seed: number): SpriteTex[] {
  const out: SpriteTex[] = [];
  const r = rngOf(seed);
  for (let v = 0; v < 12; v++) {
    const R = 22 + r() * 30;
    const h = 46 + r() * 90;
    const padX = 6;
    const w = padX * 2 + R * 2.1 + h * 0.8;
    const hh = h + R + h * 0.3 + 8;
    const cx = padX + R * 1.1;
    const cy = h + 6;
    out.push(canvasTex(w, hh, (g) => drawPeak(g, cx, cy, R, h, rngOf(seed + v * 977)), cx, cy));
  }
  return out;
}

export interface PeakSpot { x: number; y: number; v: number; s: number }
/** Poisson-ish scatter of peaks over mountain tiles: bigger toward the interior, smaller on the foothills. */
export function placePeaks(map: MapData): PeakSpot[] {
  const { w, h, tiles } = map;
  const depth = new Float32Array(w * h).fill(99);
  for (let i = 0; i < w * h; i++) if (tiles[i] !== T.MOUNTAIN) depth[i] = 0;
  const relax = (x: number, y: number, dx: number, dy: number, step: number): void => {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return;
    const v = depth[ny * w + nx]! + step;
    if (v < depth[y * w + x]!) depth[y * w + x] = v;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { relax(x, y, -1, 0, 1); relax(x, y, 0, -1, 1); relax(x, y, -1, -1, 1.4); relax(x, y, 1, -1, 1.4); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { relax(x, y, 1, 0, 1); relax(x, y, 0, 1, 1); relax(x, y, 1, 1, 1.4); relax(x, y, -1, 1, 1.4); }
  const r = rngOf(map.seed ^ 0xabcdef);
  const spots: PeakSpot[] = [];
  for (let k = 0; k < w * h * 3; k++) {
    const x = r() * w, y = r() * h;
    const d = depth[Math.floor(y) * w + Math.floor(x)]!;
    if (d <= 0.4 || d >= 90) continue;
    const dd = Math.min(d, 5);
    const spacing = 1.1 + dd * 0.22;
    if (spots.some((s) => Math.hypot(s.x - x, (s.y - y) * 1.3) < spacing)) continue;
    spots.push({ x, y, v: Math.floor(r() * 12), s: 0.55 + dd * 0.14 + r() * 0.2 });
  }
  return spots.sort((a, b) => a.y - b.y);
}

/** world-pixel y used for depth sorting */
export const sortY = (tileY: number): number => tileY * TILE;
