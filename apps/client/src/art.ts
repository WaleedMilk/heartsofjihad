import { T } from "@hoj/sim";
import type { MapData } from "@hoj/protocol";
import { Texture } from "pixi.js";
import { TILE } from "./config";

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
export function makeTreeArt(): TreeArt {
  const alive: SpriteTex[] = [];
  const burnt: SpriteTex[] = [];
  for (let v = 0; v < 4; v++) {
    const s = 0.9 + v * 0.1;
    const w = 40, h = 52;
    alive.push(canvasTex(w, h, (g) => drawConifer(g, 14, 46, s, v / 3, false), 14, 46));
    burnt.push(canvasTex(w, h, (g) => drawConifer(g, 14, 46, s, v / 3, true), 14, 46));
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
/** Scatter 2-3 trees per forest tile with jitter, thinned by noise so groves have clearings and ragged edges. */
export function placeTrees(map: MapData): TreeSpot[] {
  const out: TreeSpot[] = [];
  for (let ty = 0; ty < map.h; ty++) {
    for (let tx = 0; tx < map.w; tx++) {
      const i = ty * map.w + tx;
      if (map.tiles[i] !== T.FOREST) continue;
      const n = hash01(i, 1) > 0.5 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        if (hash01(i, 10 + k) < 0.1) continue;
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
