import { T } from "@hoj/sim";
import type { MapData } from "@hoj/protocol";
import { TILE } from "./config";

/** Pixels per tile in the baked terrain texture (drawn at TILE px per tile with linear filtering). */
export const PX = 20;
/** How far (baked px / world px) plateaus are raised above the ground: top surface is shifted up by this much. */
const EB = 12;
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
const GRASS = [150, 170, 94];
const FLOOR = [80, 108, 56];
const SAND = [224, 199, 142];
const ROCKC = [152, 141, 122];
const MTN_LO = [104, 94, 84];
const MTN_HI = [158, 150, 140];
const SNOW = [243, 243, 238];
const PLATEAU = [166, 172, 106];
const DEEP = [36, 94, 146];
const SHALLOW = [96, 164, 192];
const FORDC = [128, 180, 192];
const FOAM = [232, 244, 246];

export function bakeTerrain(map: MapData): { ground: HTMLCanvasElement; top: HTMLCanvasElement } {
  const S = PX;
  const mw = map.w;
  const mh = map.h;
  const W = mw * S;
  const H = mh * S;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d")!;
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

  const nWarp = new Noise(11, 4, 3);
  const nBig = new Noise(23, 4, 4);
  const nMid = new Noise(37, 8, 3);
  const nFine = new Noise(51, 32, 1);

  const hAt = (x: number, y: number): number => {
    const hb = bil(hGrid, mw, mh, x, y);
    return hb;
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
      const rawLiquid = wt[T.WATER]! + wt[T.FORD]!;
      let tot = 0;
      for (let c = 0; c < 8; c++) {
        const v = wt[c]!;
        const s = v * v * v;
        wt[c] = s;
        tot += s;
      }

      const nb = nBig.at(wx, wy, 16);
      const nm = nMid.at(wx, wy, 5);
      const nf = nFine.at(wx, wy, 2.5);

      // terrain relief shading (hill-shade from the north-west)
      const hHere = hAt(sx, sy);
      const shade = (hAt(sx + e, sy + e) - hAt(sx - e, sy - e)) * 1.6;
      const light = clamp(0.5 + shade, 0.12, 1.0);
      const lm = 0.62 + 0.8 * light;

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
            const v = 0.86 + nb * 0.32 + (nf - 0.5) * 0.14 + (nm - 0.5) * 0.16;
            cr = GRASS[0]! * v; cg = GRASS[1]! * v; cb = GRASS[2]! * v;
            if (nm > 0.62) { cr *= 1.07; cg *= 1.05; cb *= 0.9; }
            if (nf > 0.8) { cr *= 0.88; cg *= 0.92; cb *= 0.86; }
            cr *= lm; cg *= lm; cb *= lm;
            break;
          }
          case T.FOREST: {
            const v = 0.88 + nb * 0.2 + (nf - 0.5) * 0.1;
            cr = FLOOR[0]! * v * lm; cg = FLOOR[1]! * v * lm; cb = FLOOR[2]! * v * lm;
            break;
          }
          case T.DUNES: {
            const ripple = Math.sin((wx * 0.75 + wy * 0.42) * 5.2 + nb * 16 + nm * 3);
            const v = 1 + ripple * 0.075 + (nf - 0.5) * 0.06;
            cr = SAND[0]! * v * lm; cg = SAND[1]! * v * lm; cb = SAND[2]! * v * lm;
            break;
          }
          case T.ROCK: {
            const v = 0.9 + nm * 0.3 + (nf - 0.5) * 0.18;
            cr = ROCKC[0]! * v; cg = ROCKC[1]! * v; cb = ROCKC[2]! * v;
            break;
          }
          case T.MOUNTAIN: {
            const v = 0.82 + nm * 0.3 + (nf - 0.5) * 0.14;
            cr = 104 * v * lm; cg = 93 * v * lm; cb = 82 * v * lm;
            break;
          }
          case T.HILL: {
            const v = 0.92 + nb * 0.2 + (nf - 0.5) * 0.1;
            cr = PLATEAU[0]! * v * lm; cg = PLATEAU[1]! * v * lm; cb = PLATEAU[2]! * v * lm;
            break;
          }
          case T.WATER: {
            const wb = bil(waterGrid, mw, mh, sx, sy);
            const depth = sstep(0.45, 1.0, wb);
            const wave = Math.sin((wx * 1.1 + wy * 0.7) * 9 + nb * 12) * 0.5 + 0.5;
            cr = SHALLOW[0]! + (DEEP[0]! - SHALLOW[0]!) * depth + wave * 8;
            cg = SHALLOW[1]! + (DEEP[1]! - SHALLOW[1]!) * depth + wave * 8;
            cb = SHALLOW[2]! + (DEEP[2]! - SHALLOW[2]!) * depth + wave * 6;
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
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const o = (py * W + px) * 4;
      const m0 = M[py * W + px]!;
      const wall = m0 * (1 - mAt(px, py + EB));
      if (wall > 0.02) {
        // sheer face below the raised top edge: depth fraction f = 0 at the foot, 1 at the lip
        let j = 0;
        while (j < EB && mAt(px, py + j) > 0.5) j++;
        const f = j / EB;
        const rock = tiles[clamp(Math.floor(py / S), 0, mh - 1) * mw + clamp(Math.floor(px / S), 0, mw - 1)] === T.ROCK;
        const wx = px / S, wy = py / S;
        let cr: number, cg: number, cb: number;
        if (rock) {
          const strata = 1 + Math.sin(py * 0.85 + nFine.at(wx * 3, wy * 0.5, 2.5) * 7) * 0.07 + (nFine.at(wx * 3.2, wy * 0.35, 2) - 0.5) * 0.28;
          const crack = Math.abs(Math.sin(wx * 9 + nFine.at(wx * 2, wy * 0.3, 3) * 9)) < 0.06 ? 0.72 : 1;
          const k = (0.3 + 0.62 * f) * strata * crack * (f > 0.88 ? 1.4 : 1); // bright lip at the top edge, dark foot
          cr = 128 * k; cg = 112 * k; cb = 94 * k;
        } else {
          const k = 0.66 + 0.34 * f; // grassy ramp: the surface slopes down to the ground
          cr = dt[o]! * k; cg = dt[o + 1]! * k; cb = dt[o + 2]! * k;
        }
        d[o] = d[o]! + (cr - d[o]!) * wall; d[o + 1] = d[o + 1]! + (cg - d[o + 1]!) * wall; d[o + 2] = d[o + 2]! + (cb - d[o + 2]!) * wall;
      } else if (m0 < 0.5) {
        // soft cast shadow on the ground south-east of the plateau (light from the north-west)
        const sh = (mAt(px - 1, py - 3) + mAt(px - 2, py - 6) + mAt(px - 3, py - 9) + mAt(px - 4, py - 12)) / 4;
        if (sh > 0.01) { const k = 1 - 0.55 * sh * (1 - m0); d[o] = d[o]! * k; d[o + 1] = d[o + 1]! * k; d[o + 2] = d[o + 2]! * k; }
      }
      // top surface: bevel light on the north/west lips, darker on the east lip, alpha from the mask
      let k = 1;
      if (m0 > 0.5) {
        if (mAt(px, py - 5) < 0.5) k *= 1.14;
        if (mAt(px - 4, py) < 0.5) k *= 1.06;
        if (mAt(px + 5, py) < 0.5) k *= 0.8;
        if (mAt(px + 10, py) < 0.5) k *= 0.93;
      }
      dt[o] = dt[o]! * k; dt[o + 1] = dt[o + 1]! * k; dt[o + 2] = dt[o + 2]! * k;
      dt[o + 3] = Math.round(m0 * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const top = document.createElement("canvas");
  top.width = W;
  top.height = H;
  top.getContext("2d")!.putImageData(new ImageData(dt, W, H), 0, 0);

  return { ground: cv, top };
}
