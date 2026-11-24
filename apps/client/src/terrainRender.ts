import { T } from "@hoj/sim";
import type { MapData } from "@hoj/protocol";
import { TILE } from "./config";

export type MapTheme = "steppe" | "hattin" | "alamut" | "granada" | "cairo" | "baghdad" | "constantinople" | "merv" | "raqqa";

/** Pixels per tile in the baked terrain texture (drawn at TILE px per tile with linear filtering). */
export const PX = 20;
/** How far (baked px / world px) plateaus are raised above the ground: top surface is shifted up by this much. */
const EB = 18;
export const ELEV_PX = EB * (TILE / PX);

const isRaised = (t: number): boolean => t === T.HILL || t === T.ROCK;
/** Smooth 0..1 raised-ness of the map (plateau = 1, ground = 0), shared by the baker and by entity placement. */
export function raisedGrid(map: MapData): Float32Array {
  const g = new Float32Array(map.w * map.h);
  for (let i = 0; i < g.length; i++) g[i] = isRaised(map.tiles[i]!) ? 1 : 0;
  return blur(g, map.w, map.h, 2);
}
/** Elevation in world pixels at a tile-space position, 0 on the ground and ELEV_PX on a plateau; ramps blend smoothly. */
export function elevationAt(grid: Float32Array, w: number, h: number, x: number, y: number): number {
  return sstep(0.42, 0.58, bil(grid, w, h, x, y)) * ELEV_PX;
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const sstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const hash = (i: number, s: number): number => {
  let h = Math.imul(i + 1, 374761393) ^ Math.imul(s + 7, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Pre-baked periodic fbm noise texture; `at` samples it by world-tile position and feature period. */
class Noise {
  private tex = new Float32Array(256 * 256);
  constructor(seed: number, basePeriod: number, octaves: number) {
    let amp = 0.5;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      const P = basePeriod << o;
      const lat = new Float32Array(P * P);
      for (let i = 0; i < lat.length; i++) lat[i] = hash(i, seed + o * 131);
      for (let y = 0; y < 256; y++) {
        for (let x = 0; x < 256; x++) {
          const fx = (x / 256) * P;
          const fy = (y / 256) * P;
          const ix = Math.floor(fx);
          const iy = Math.floor(fy);
          const tx = fx - ix;
          const ty = fy - iy;
          const sx = tx * tx * (3 - 2 * tx);
          const sy = ty * ty * (3 - 2 * ty);
          const a = lat[(iy % P) * P + (ix % P)]!;
          const b = lat[(iy % P) * P + ((ix + 1) % P)]!;
          const c = lat[((iy + 1) % P) * P + (ix % P)]!;
          const d = lat[((iy + 1) % P) * P + ((ix + 1) % P)]!;
          const idx = y * 256 + x;
          this.tex[idx] = this.tex[idx]! + amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
        }
      }
      norm += amp;
      amp *= 0.5;
    }
    for (let i = 0; i < this.tex.length; i++) this.tex[i] = this.tex[i]! / norm;
  }
  at(x: number, y: number, period: number): number {
    let u = (x / period) % 1;
    let v = (y / period) % 1;
    if (u < 0) u += 1;
    if (v < 0) v += 1;
    const fx = u * 256;
    const fy = v * 256;
    const ix = fx | 0;
    const iy = fy | 0;
    const tx = fx - ix;
    const ty = fy - iy;
    const i0 = ix & 255;
    const i1 = (ix + 1) & 255;
    const j0 = iy << 8;
    const j1 = ((iy + 1) & 255) << 8;
    const t = this.tex;
    const a = t[j0 + i0]!;
    const b = t[j0 + i1]!;
    return a + (b - a) * tx + (t[j1 + i0]! - a) * ty + (a - b - t[j1 + i0]! + t[j1 + i1]!) * tx * ty;
  }
}

/** Bilinear sample of a tile-grid (tile centres at +0.5) with edge clamping. */
function bil(g: Float32Array, w: number, h: number, x: number, y: number): number {
  const gx = x - 0.5;
  const gy = y - 0.5;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const x0 = clamp(ix, 0, w - 1);
  const x1 = clamp(ix + 1, 0, w - 1);
  const y0 = clamp(iy, 0, h - 1);
  const y1 = clamp(iy + 1, 0, h - 1);
  const a = g[y0 * w + x0]!;
  const b = g[y0 * w + x1]!;
  const c = g[y1 * w + x0]!;
  const d = g[y1 * w + x1]!;
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function blur(src: Float32Array, w: number, h: number, passes: number): Float32Array {
  let cur = src;
  for (let p = 0; p < passes; p++) {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = clamp(x + dx, 0, w - 1);
            const yy = clamp(y + dy, 0, h - 1);
            const wgt = (dx === 0 ? 2 : 1) * (dy === 0 ? 2 : 1);
            s += cur[yy * w + xx]! * wgt;
            n += wgt;
          }
        }
        out[y * w + x] = s / n;
      }
    }
    cur = out;
  }
  return cur;
}

const HEIGHT: Record<number, number> = {
  [T.STEPPE]: 0.1, [T.DUNES]: 0.08, [T.FOREST]: 0.12, [T.WATER]: 0, [T.FORD]: 0.02, [T.ROCK]: 0.3, [T.MOUNTAIN]: 0.3, [T.HILL]: 0.3,
};

// base colours (r,g,b)
const FLOOR = [80, 108, 56];
const DEEP = [30, 82, 134];
const SHALLOW = [104, 172, 194];
const FORDC = [128, 180, 192];
const FOAM = [232, 244, 246];
const WET = [150, 138, 104];
const DIRT = [200, 166, 110];
const CLIFF = [150, 128, 104];

interface Biome {
  grass: number[]; sand: number[]; plateau: number[]; rock: number[];
  tuft: number; flower: number; pebble: number; boulder: number;
  flowers: number[][];
  /** how much the forest floor is lightened toward the grass colour (sparse-tree maps) */
  floorLift: number;
}
const FLOWERS_WARM = [[244, 240, 224], [240, 214, 96], [226, 150, 150]];
const BIOMES: Record<MapTheme, Biome> = {
  steppe: { grass: [150, 170, 94], sand: [224, 199, 142], plateau: [166, 172, 106], rock: [152, 141, 122], tuft: 1, flower: 1, pebble: 1, boulder: 0.016, flowers: FLOWERS_WARM, floorLift: 0 },
  hattin: { grass: [174, 168, 100], sand: [226, 202, 148], plateau: [182, 172, 108], rock: [160, 144, 120], tuft: 0.8, flower: 0.5, pebble: 1.6, boulder: 0.035, flowers: [[240, 226, 150], [230, 190, 90]], floorLift: 0.5 },
  alamut: { grass: [126, 152, 92], sand: [212, 192, 146], plateau: [146, 160, 104], rock: [140, 134, 124], tuft: 1.2, flower: 0.7, pebble: 1.4, boulder: 0.04, flowers: [[244, 240, 230], [190, 170, 220]], floorLift: 0.1 },
  granada: { grass: [136, 168, 90], sand: [222, 200, 148], plateau: [158, 172, 104], rock: [158, 142, 118], tuft: 1.2, flower: 1.6, pebble: 0.8, boulder: 0.012, flowers: [[246, 244, 232], [236, 120, 120], [240, 210, 90]], floorLift: 0.25 },
  cairo: { grass: [160, 170, 92], sand: [230, 202, 140], plateau: [176, 172, 104], rock: [168, 148, 116], tuft: 0.8, flower: 0.4, pebble: 1.8, boulder: 0.016, flowers: [[240, 214, 96]], floorLift: 0.6 },
  baghdad: { grass: [158, 164, 96], sand: [224, 198, 140], plateau: [172, 170, 104], rock: [160, 144, 118], tuft: 0.9, flower: 0.5, pebble: 1.5, boulder: 0.012, flowers: [[240, 214, 96], [244, 240, 224]], floorLift: 0.55 },
  merv: { grass: [166, 168, 98], sand: [228, 204, 146], plateau: [176, 172, 106], rock: [164, 148, 120], tuft: 0.8, flower: 0.4, pebble: 1.6, boulder: 0.014, flowers: [[240, 214, 96]], floorLift: 0.5 },
  raqqa: { grass: [140, 168, 96], sand: [222, 200, 146], plateau: [160, 172, 108], rock: [154, 142, 120], tuft: 1.1, flower: 1, pebble: 1, boulder: 0.012, flowers: FLOWERS_WARM, floorLift: 0.2 },
  constantinople: { grass: [138, 166, 100], sand: [214, 196, 150], plateau: [156, 170, 110], rock: [150, 142, 128], tuft: 1.1, flower: 1.2, pebble: 1, boulder: 0.012, flowers: FLOWERS_WARM, floorLift: 0.15 },
};

/** Faceted low-poly boulder baked into the ground texture: purely decorative, never blocks anything. */
function drawBoulder(c: CanvasRenderingContext2D, x: number, y: number, r: number, rock: number[], u: number): void {
  c.fillStyle = "rgba(50,40,60,0.28)";
  c.beginPath(); c.ellipse(x + r * 0.5, y + r * 0.2, r * 1.15, r * 0.45, 0, 0, 7); c.fill();
  const n = 6;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash(i, u) * 0.5;
    const rr = r * (0.8 + hash(i + 9, u) * 0.4);
    pts.push([x + Math.cos(a) * rr, y - r * 0.4 + Math.sin(a) * rr * 0.65]);
  }
  const apex: [number, number] = [x - r * 0.15, y - r * 0.95];
  for (let i = 0; i < n; i++) {
    const a = pts[i]!, b = pts[(i + 1) % n]!;
    const mx = (a[0] + b[0]) / 2 - x;
    const my = (a[1] + b[1]) / 2 - (y - r * 0.4);
    const lit = clamp(0.88 - (mx * 0.7 + my * 0.55) / r * 0.42, 0.62, 1.2);
    c.fillStyle = `rgb(${(rock[0]! * lit) | 0},${(rock[1]! * lit) | 0},${(rock[2]! * lit) | 0})`;
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(apex[0], apex[1]); c.closePath(); c.fill();
  }
}

const THEMES: readonly string[] = ["steppe", "hattin", "alamut", "granada", "cairo", "baghdad", "constantinople", "merv", "raqqa"];
/** Fallback theme when the caller passes none: the `?map=` query param (so previews work before the caller is wired), else steppe. */
export function defaultTheme(): MapTheme {
  try {
    const m = new URLSearchParams(location.search).get("map");
    if (m && THEMES.includes(m)) return m as MapTheme;
  } catch { /* no location */ }
  return "steppe";
}

/** Fade the canvas to transparent over the last few tiles on every side, so the map edge is soft and the paper behind shows through. */
function feather(cv: HTMLCanvasElement): void {
  const c = cv.getContext("2d")!;
  const f = PX * 3;
  const { width: W, height: H } = cv;
  c.save();
  c.globalCompositeOperation = "destination-out";
  const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(rx, ry, rw, rh);
  };
  edge(0, 0, f, 0, 0, 0, f, H);
  edge(W, 0, W - f, 0, W - f, 0, f, H);
  edge(0, 0, 0, f, 0, 0, W, f);
  edge(0, H, 0, H - f, 0, H - f, W, f);
  c.restore();
}

export function bakeTerrain(map: MapData, theme: MapTheme = defaultTheme()): { ground: HTMLCanvasElement; top: HTMLCanvasElement } {
  const bio = BIOMES[theme];
  const GRASS = bio.grass;
  const SAND = bio.sand;
  const PLATEAU = bio.plateau;
  const S = PX;
  const mw = map.w;
  const mh = map.h;
  const W = mw * S;
  const H = mh * S;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d")!;
  const t0 = performance.now();
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const tiles = map.tiles;

  const hTile = new Float32Array(mw * mh);
  const waterTile = new Float32Array(mw * mh);
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i]!;
    hTile[i] = HEIGHT[t]!;
    waterTile[i] = t === T.WATER ? 1 : t === T.FORD ? 0.45 : 0;
  }
  const hGrid = blur(hTile, mw, mh, 1);
  const rGrid = raisedGrid(map);
  const M = new Float32Array(W * H);
  const waterGrid = blur(waterTile, mw, mh, 3);
  const deepGrid = blur(waterTile, mw, mh, 6);
  // shorelines follow a smoothed liquid mask, so coasts curve instead of stair-stepping along tile corners
  const liquidTile = new Float32Array(mw * mh);
  for (let i = 0; i < tiles.length; i++) liquidTile[i] = tiles[i] === T.WATER || tiles[i] === T.FORD ? 1 : 0;
  const liquidGrid = blur(liquidTile, mw, mh, 2);

  // ramps: plateau tiles that touch low ground; rims: cliff-ring tiles hugging a plateau (drawn as its edge, not as bare rock)
  const rampTile = new Float32Array(mw * mh);
  const rimTile = new Float32Array(mw * mh);
  const isLow = (t: number): boolean => t === T.STEPPE || t === T.DUNES || t === T.FOREST || t === T.FORD || t === T.WATER;
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const t = tiles[y * mw + x]!;
      if (t !== T.HILL && t !== T.ROCK) continue;
      let low = false;
      let hill = false;
      const reach = t === T.ROCK ? 3 : 1;
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= mw || ny >= mh || (dx === 0 && dy === 0)) continue;
          const nt = tiles[ny * mw + nx]!;
          if (t === T.HILL && dx * dy === 0 && isLow(nt)) low = true;
          if (t === T.ROCK && nt === T.HILL) hill = true;
        }
      }
      if (t === T.HILL && low) rampTile[y * mw + x] = 1;
      if (t === T.ROCK && hill) rimTile[y * mw + x] = 1;
    }
  }
  const rampGrid = blur(rampTile, mw, mh, 1);
  const rimGrid = blur(rimTile, mw, mh, 1);
  const RW = new Uint8Array(W * H); // ramp amount per baked pixel

  const nWarp = new Noise(11, 4, 3);
  const nBig = new Noise(23, 4, 4);
  const nBig2 = new Noise(29, 5, 3);
  const nMid = new Noise(37, 8, 3);
  const nFine = new Noise(51, 32, 1);
  const nOct1 = new Noise(61, 8, 2);
  const nOct2 = new Noise(67, 16, 2);
  const nTint = new Noise(71, 3, 2);

  const hAt = (x: number, y: number): number => bil(hGrid, mw, mh, x, y);

  // distance of the nearest start / gold to keep decor from crowding the base
  const nearBase = (x: number, y: number): boolean => {
    for (const s of map.starts) if (Math.hypot(s.x - x, s.y - y) < 6) return true;
    for (const g of map.gold) if (Math.hypot(g.x - x, g.y - y) < 3) return true;
    return false;
  };

  const wt = new Float32Array(8);
  const e = 2.2 / S;
  for (let py = 0; py < H; py++) {
    const wy = (py + 0.5) / S;
    for (let px = 0; px < W; px++) {
      const wx = (px + 0.5) / S;
      // domain warp -> organic biome boundaries
      const sx = wx + (nWarp.at(wx, wy, 22) - 0.5) * 1.5;
      const sy = wy + (nWarp.at(wx + 9.7, wy + 4.2, 22) - 0.5) * 1.5;

      const gx = sx - 0.5;
      const gy = sy - 0.5;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      const fx = gx - ix;
      const fy = gy - iy;
      const x0 = clamp(ix, 0, mw - 1);
      const x1 = clamp(ix + 1, 0, mw - 1);
      const y0 = clamp(iy, 0, mh - 1);
      const y1 = clamp(iy + 1, 0, mh - 1);
      wt.fill(0);
      wt[tiles[y0 * mw + x0]!]! += (1 - fx) * (1 - fy);
      wt[tiles[y0 * mw + x1]!]! += fx * (1 - fy);
      wt[tiles[y1 * mw + x0]!]! += (1 - fx) * fy;
      wt[tiles[y1 * mw + x1]!]! += fx * fy;
      const wl = wt[T.WATER]! + wt[T.FORD]!;
      const lg = bil(liquidGrid, mw, mh, sx, sy);
      const rawLiquid = sstep(0.36, 0.64, lg);
      if (wl > 0 || rawLiquid > 0) {
        const ford = wl > 0 ? wt[T.FORD]! / wl : 0;
        const landSum = 1 - wl;
        if (landSum > 0.0001) {
          for (let c = 0; c < 8; c++) if (c !== T.WATER && c !== T.FORD) wt[c] = wt[c]! * ((1 - rawLiquid) / landSum);
        } else wt[T.STEPPE] = 1 - rawLiquid;
        wt[T.WATER] = rawLiquid * (1 - ford);
        wt[T.FORD] = rawLiquid * ford;
      }

      const nb = nBig.at(wx, wy, 19) * 0.5 + nBig2.at(wx + 13, wy + 7, 31) * 0.5;
      const nm = nMid.at(wx, wy, 5);
      const nf = nFine.at(wx, wy, 2.5);
      const white = hash(py * W + px, 5);

      // sand <-> grass dithering: noise-jittered weights give a grainy, scattered transition band
      const edge = Math.min(wt[T.DUNES]!, wt[T.STEPPE]!) * 2;
      if (wt[T.DUNES]! > 0 && wt[T.STEPPE]! > 0) {
        const j = 0.5 + 0.6 * nf + 0.5 * white;
        wt[T.DUNES] = wt[T.DUNES]! * j;
        wt[T.STEPPE] = wt[T.STEPPE]! * (1.6 - j + 0.3);
      }
      let tot = 0;
      for (let c = 0; c < 8; c++) {
        const v = wt[c]!;
        const s = v * v * v;
        wt[c] = s;
        tot += s;
      }

      // terrain relief shading (hill-shade from the north-west)
      const hHere = hAt(sx, sy);
      const shade = (hAt(sx + e, sy + e) - hAt(sx - e, sy - e)) * 1.6;
      const light = clamp(0.5 + shade, 0.12, 1.0);
      const lm = 0.62 + 0.8 * light;
      void hHere;

      // low-contrast large-scale variation: two extra octaves + a slow warm/cool tint
      const o1 = nOct1.at(wx, wy, 9.3) - 0.5;
      const o2 = nOct2.at(wx + 3.1, wy + 8.9, 3.7) - 0.5;
      const warm = nTint.at(wx, wy, 41) - 0.5;

      let r = 0;
      let g = 0;
      let b = 0;
      for (let c = 0; c < 8; c++) {
        const k = wt[c]! / tot;
        if (k < 0.002) continue;
        let cr: number;
        let cg: number;
        let cb: number;
        switch (c) {
          case T.STEPPE: {
            const v = 0.93 + (nb - 0.5) * 0.17 + (nf - 0.5) * 0.1 + (nm - 0.5) * 0.1 + o1 * 0.12 + o2 * 0.09;
            cr = GRASS[0]! * v * (1 + warm * 0.1); cg = GRASS[1]! * v; cb = GRASS[2]! * v * (1 - warm * 0.14);
            if (nm > 0.64) { cr *= 1.04; cg *= 1.03; cb *= 0.94; }
            if (nf > 0.82) { cr *= 0.93; cg *= 0.95; cb *= 0.92; }
            cr *= lm; cg *= lm; cb *= lm;
            // sparse tufts, flowers and pebbles baked into the texture
            const cid = ((py / 5) | 0) * 1024 + ((px / 5) | 0);
            const hs = hash(cid, 901);
            if (hs < 0.26) {
              const lx = (px % 5) - (0.8 + hash(cid, 902) * 3.4);
              const ly = (py % 5) - (0.8 + hash(cid, 903) * 3.4);
              if (hs < 0.13 * bio.tuft) {
                if (Math.abs(lx) <= 0.6 + (ly < -0.5 ? 0.5 : 0) && ly > -1.8 && ly < 0.7) {
                  const q = ly < -0.8 ? 1.12 : 0.8;
                  cr *= q; cg *= q * (ly < -0.8 ? 1.03 : 1); cb *= q * 0.92;
                }
              } else if (hs < 0.13 * bio.tuft + 0.012 * bio.flower && nm > 0.4) {
                if (lx * lx + ly * ly < 1.1) {
                  const fc = bio.flowers[(hash(cid, 904) * bio.flowers.length) | 0]!;
                  cr = fc[0]!; cg = fc[1]!; cb = fc[2]!;
                }
              } else if (hs > 0.26 - 0.012 * bio.pebble) {
                if (lx * lx * 0.5 + ly * ly < 0.9) {
                  const pv = 0.85 + hash(cid, 905) * 0.25;
                  cr = 150 * pv; cg = 142 * pv; cb = 126 * pv;
                }
              }
            }
            break;
          }
          case T.FOREST: {
            const v = 0.9 + (nb - 0.5) * 0.12 + (nf - 0.5) * 0.1 + o1 * 0.1 + o2 * 0.06;
            const fl = bio.floorLift;
            cr = (FLOOR[0]! + (GRASS[0]! * 0.9 - FLOOR[0]!) * fl) * v * lm; cg = (FLOOR[1]! + (GRASS[1]! * 0.9 - FLOOR[1]!) * fl) * v * lm; cb = (FLOOR[2]! + (GRASS[2]! * 0.9 - FLOOR[2]!) * fl) * v * lm;
            break;
          }
          case T.DUNES: {
            // directional ridges: long gentle NW slopes (lit), short steep SE slopes (shaded), crests wander with noise
            const u = (wx + wy * 0.85) * 0.42 + (nb - 0.5) * 2.2 + (nOct1.at(wx, wy, 9.3) - 0.5) * 0.5;
            const p = u - Math.floor(u);
            const lightPart = 0.1 * sstep(0, 0.68, p);
            const shadowPart = -0.22 * sstep(0.66, 0.8, p) * (1 - sstep(0.86, 1, p));
            const amp = 0.6 + nm * 0.8;
            const v = 1 + (lightPart + shadowPart - 0.02) * amp + (nf - 0.5) * 0.045 + o1 * 0.05;
            cr = SAND[0]! * v * lm; cg = SAND[1]! * v * lm; cb = SAND[2]! * v * lm * (shadowPart < -0.05 ? 0.95 : 1);
            // wind-blown streaks along the ridge direction
            const streak = Math.sin((wx - wy * 1.18) * 9 + nb * 6) * Math.sin((wx - wy * 1.18) * 2.3 + nm * 5);
            if (streak > 0.78 && nf > 0.5) { cr *= 1.04; cg *= 1.04; cb *= 1.05; }
            // grass-edge scatter: pebbles and tiny shrubs
            const cid = ((py / 5) | 0) * 1024 + ((px / 5) | 0);
            const hs = hash(cid, 911);
            if (hs < 0.12 + 0.12 * edge) {
              const lx = (px % 5) - (1 + hash(cid, 912) * 3);
              const ly = (py % 5) - (1 + hash(cid, 913) * 3);
              if (hs < 0.04 * bio.pebble) {
                if (lx * lx * 0.5 + ly * ly < 0.8) { cr *= 0.75; cg *= 0.74; cb *= 0.72; }
              } else if (edge > 0.2 && hs > 0.12 + 0.08 * edge - 0.02 && lx * lx + ly * ly < 1.8) {
                cr = 96 * (1 + ly * -0.1); cg = 118 * (1 + ly * -0.1); cb = 66;
              }
            }
            break;
          }
          case T.ROCK: {
            const rim = sstep(0.1, 0.6, bil(rimGrid, mw, mh, sx, sy));
            const v = 0.92 + (nm - 0.5) * 0.18 + (nf - 0.5) * 0.08;
            const rc = bio.rock;
            // a rim tile is plateau top (cliff face handled separately); isolated badlands stay bare rock
            const pv = 0.94 + (nb - 0.5) * 0.14 + (nf - 0.5) * 0.08;
            cr = (rc[0]! * v) * (1 - rim) + PLATEAU[0]! * pv * lm * rim;
            cg = (rc[1]! * v) * (1 - rim) + PLATEAU[1]! * pv * lm * rim;
            cb = (rc[2]! * v) * (1 - rim) + PLATEAU[2]! * pv * lm * rim;
            break;
          }
          case T.MOUNTAIN: {
            const v = 0.82 + nm * 0.3 + (nf - 0.5) * 0.14;
            cr = 104 * v * lm; cg = 93 * v * lm; cb = 82 * v * lm;
            break;
          }
          case T.HILL: {
            const v = 0.94 + (nb - 0.5) * 0.14 + (nf - 0.5) * 0.08 + o1 * 0.1 + o2 * 0.06;
            cr = PLATEAU[0]! * v * lm * (1 + warm * 0.08); cg = PLATEAU[1]! * v * lm; cb = PLATEAU[2]! * v * lm * (1 - warm * 0.1);
            break;
          }
          case T.WATER: {
            const wb = bil(waterGrid, mw, mh, sx, sy);
            const db = bil(deepGrid, mw, mh, sx, sy);
            const depth = sstep(0.16, 0.7, db) * 0.8 + sstep(0.45, 1.0, wb) * 0.2;
            const wave = Math.sin((wx * 1.1 + wy * 0.7) * 9 + nb * 12) * 0.5 + 0.5;
            cr = SHALLOW[0]! + (DEEP[0]! - SHALLOW[0]!) * depth + wave * 6;
            cg = SHALLOW[1]! + (DEEP[1]! - SHALLOW[1]!) * depth + wave * 7;
            cb = SHALLOW[2]! + (DEEP[2]! - SHALLOW[2]!) * depth + wave * 5;
            // slow caustic net in the shallows
            const ca = Math.sin(wx * 14 + nb * 9) * Math.sin(wy * 12 + nm * 8);
            if (ca > 0.55) { const cs = (ca - 0.55) * 36 * (1 - depth); cr += cs; cg += cs; cb += cs * 0.9; }
            break;
          }
          default: {
            // ford
            const speck = nf > 0.74 ? 1 : 0;
            cr = FORDC[0]! + speck * 80; cg = FORDC[1]! + speck * 28; cb = FORDC[2]! - speck * 34;
            const wave = Math.sin((wx * 1.3 + wy * 0.6) * 10 + nb * 10) * 0.5 + 0.5;
            cr += wave * 10; cg += wave * 10; cb += wave * 8;
          }
        }
        r += cr * k;
        g += cg * k;
        b += cb * k;
      }
      // ramps: bare packed earth worn into the plateau edge
      const rampW = sstep(0.18, 0.62, bil(rampGrid, mw, mh, sx, sy));
      if (rampW > 0.01) {
        const dv = 0.92 + (nf - 0.5) * 0.14 + (nm - 0.5) * 0.12 + Math.sin(wy * 26 + nb * 5) * 0.025;
        const q = rampW * 0.92;
        r += (DIRT[0]! * dv * lm - r) * q;
        g += (DIRT[1]! * dv * lm - g) * q;
        b += (DIRT[2]! * dv * lm - b) * q;
        RW[py * W + px] = Math.round(rampW * 255);
      }
      // wet-sand band on the land side of the coast
      if (rawLiquid < 0.5) {
        const wet = sstep(0.2, 0.33, lg) * (1 - sstep(0.4, 0.47, lg)) * 0.55;
        if (wet > 0.01) {
          r += (WET[0]! * lm * 0.9 - r) * wet;
          g += (WET[1]! * lm * 0.9 - g) * wet;
          b += (WET[2]! * lm * 0.9 - b) * wet;
        }
      }
      // shoreline foam on the water side of the coast
      const land = 1 - rawLiquid;
      if (rawLiquid > 0.5) {
        const foam = sstep(0.26, 0.4, land) * (1 - sstep(0.4, 0.5, land)) * (0.55 + nf * 0.45);
        r += (FOAM[0]! - r) * foam;
        g += (FOAM[1]! - g) * foam;
        b += (FOAM[2]! - b) * foam;
      }
      M[py * W + px] = sstep(0.46, 0.54, bil(rGrid, mw, mh, sx, sy));
      const o = (py * W + px) * 4;
      d[o] = r;
      d[o + 1] = g;
      d[o + 2] = b;
      d[o + 3] = 255;
    }
  }
  const dt = new Uint8ClampedArray(d); // flat colours, used for the raised top surface
  const mAt = (x: number, y: number): number => M[clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)]!;
  const rAt = (x: number, y: number): number => RW[clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)]! / 255;
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const o = (py * W + px) * 4;
      const m0 = M[py * W + px]!;
      const wall = m0 * (1 - mAt(px, py + EB));
      const rampHere = m0 > 0.02 ? Math.max(rAt(px, py), rAt(px, py + 6), rAt(px, py + 12), rAt(px, py + EB)) : 0;
      if (wall > 0.02) {
        // sheer face below the raised top edge: depth fraction f = 0 at the foot, 1 at the lip
        let j = 0;
        while (j < EB && mAt(px, py + j) > 0.5) j++;
        const f = j / EB;
        const rampK = sstep(0.15, 0.75, rampHere);
        const wx = px / S, wy = py / S;
        // 4 horizontal strata with dark seams, a dark foot and a light lip
        const sIdx = Math.min(3, Math.floor(f * 4));
        const frac = f * 4 - sIdx;
        const sTone = 0.9 + hash(sIdx * 17 + Math.floor(wx * 1.3), 3) * 0.2;
        const seam = frac < 0.12 ? 0.78 : 1;
        const grain = 1 + (nFine.at(wx * 2.2, wy * 0.6, 3) - 0.5) * 0.12;
        const crack = Math.abs(Math.sin(wx * 7 + nFine.at(wx * 1.5, wy * 0.3, 3) * 6)) < 0.035 ? 0.8 : 1;
        let kc = (0.42 + 0.5 * f) * sTone * seam * grain * crack;
        if (f < 0.14) kc *= 0.62 + f * 2.5;
        if (f > 0.9) kc *= 1.22;
        // ramp: the packed-earth surface visibly tilts down to the ground, with worn tread lines
        const kr = 0.7 + 0.32 * f + Math.sin(j * 1.35) * 0.03;
        const rr = dt[o]! * kr, rg = dt[o + 1]! * kr, rb = dt[o + 2]! * kr;
        const cr = (CLIFF[0]! * kc) * (1 - rampK) + rr * rampK;
        const cg = (CLIFF[1]! * kc) * (1 - rampK) + rg * rampK;
        const cb = (CLIFF[2]! * kc) * (1 - rampK) + rb * rampK;
        d[o] = d[o]! + (cr - d[o]!) * wall; d[o + 1] = d[o + 1]! + (cg - d[o + 1]!) * wall; d[o + 2] = d[o + 2]! + (cb - d[o + 2]!) * wall;
      } else if (m0 < 0.5) {
        // soft cast shadow on the ground south-east of the plateau (light from the north-west)
        const sh = (mAt(px - 1, py - 3) + mAt(px - 2, py - 6) + mAt(px - 3, py - 9) + mAt(px - 4, py - 12)) / 4;
        // tight dark contact shadow hugging the south and east rim
        const con = Math.max((mAt(px, py - 1) + mAt(px, py - 3) + mAt(px, py - 5)) / 3, (mAt(px - 1, py) + mAt(px - 3, py) + mAt(px - 5, py)) / 3 * 0.8);
        const k = (1 - 0.32 * sh * (1 - m0)) * (1 - 0.42 * con * (1 - m0));
        if (k < 0.999) { d[o] = d[o]! * k; d[o + 1] = d[o + 1]! * k; d[o + 2] = d[o + 2]! * k; }
      }
      // top surface: lighter than the ground, with a stone rim on every open side (so cliffs read all the way round) and a light lip on the north/west
      let k = 1;
      if (m0 > 0.5) {
        k = 1.12;
        const open = (mAt(px, py - 2) < 0.5 ? 1 : 0) + (mAt(px - 2, py) < 0.5 ? 1 : 0) + (mAt(px + 2, py) < 0.5 ? 1 : 0) + (mAt(px, py + 2) < 0.5 ? 1 : 0);
        if (open > 0 && rampHere < 0.3) {
          // 2px dark stone edge with grain, like the top of the cliff wall
          const q = Math.min(0.85, 0.55 + open * 0.15) * (0.8 + 0.4 * hash(py * W + px, 8));
          dt[o] = dt[o]! + (118 - dt[o]!) * q; dt[o + 1] = dt[o + 1]! + (100 - dt[o + 1]!) * q; dt[o + 2] = dt[o + 2]! + (80 - dt[o + 2]!) * q;
        } else {
          if (mAt(px, py - 6) < 0.5 || mAt(px - 5, py) < 0.5) k *= 1.07; // sunlit lip, north and west
          if (mAt(px + 5, py) < 0.5) k *= 0.9; // shaded east side
          if (rampHere < 0.3 && (mAt(px, py - 4) < 0.5 || mAt(px - 4, py) < 0.5 || mAt(px + 4, py) < 0.5 || mAt(px, py + 4) < 0.5)) {
            dt[o] = dt[o]! + (150 - dt[o]!) * 0.25; dt[o + 1] = dt[o + 1]! + (136 - dt[o + 1]!) * 0.25; dt[o + 2] = dt[o + 2]! + (112 - dt[o + 2]!) * 0.25;
          }
        }
      }
      dt[o] = dt[o]! * k; dt[o + 1] = dt[o + 1]! * k; dt[o + 2] = dt[o + 2]! * k;
      dt[o + 3] = Math.round(m0 * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  // decorative boulders and rock clusters on open ground (no gameplay effect)
  for (let ty = 1; ty < mh - 1; ty++) {
    for (let tx = 1; tx < mw - 1; tx++) {
      const t = tiles[ty * mw + tx]!;
      if (t !== T.STEPPE && t !== T.DUNES) continue;
      const hb = hash(ty * mw + tx, 4242);
      if (hb > bio.boulder) continue;
      if (rGrid[ty * mw + tx]! > 0.02 || nearBase(tx, ty)) continue;
      const n = 1 + ((hash(ty * mw + tx, 4243) * 3) | 0);
      for (let q = 0; q < n; q++) {
        const bx = (tx + 0.15 + hash(ty * mw + tx, 4250 + q) * 0.7) * S;
        const by = (ty + 0.3 + hash(ty * mw + tx, 4260 + q) * 0.6) * S;
        drawBoulder(ctx, bx, by, 2.2 + hash(ty * mw + tx, 4270 + q) * 3.4 + (q === 0 ? 1 : 0), bio.rock, q * 31 + tx);
      }
    }
  }
  const top = document.createElement("canvas");
  top.width = W;
  top.height = H;
  top.getContext("2d")!.putImageData(new ImageData(dt, W, H), 0, 0);

  feather(cv);
  feather(top);
  (globalThis as { __bakeMs?: number }).__bakeMs = performance.now() - t0;
  return { ground: cv, top };
}
