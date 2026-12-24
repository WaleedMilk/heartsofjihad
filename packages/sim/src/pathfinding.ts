import { ECONOMY } from "./data/combat";
import { MOVE_MULT, PATH_TIE_NUDGE, type Terrain } from "./data/terrain";
import type { UnitKind } from "./data/units";
import type { GameMap } from "./mapgen/types";

export function tileMult(map: GameMap, kind: UnitKind, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return 0;
  const i = ty * map.w + tx;
  if (map.blocked[i]) return 0;
  const m = MOVE_MULT[map.tiles[i]! as Terrain][kind];
  // a road is paved: it cancels the ground's slowdown (dunes, hills) and then adds the road bonus
  return map.road[i] && m > 0 ? Math.max(m, 1) * ECONOMY.roadSpeedMult : m;
}
export const passable = (map: GameMap, kind: UnitKind, tx: number, ty: number): boolean => tileMult(map, kind, tx, ty) > 0;

/** Nearest passable tile to (tx,ty) by expanding square rings, or null. */
export function nearestPassable(map: GameMap, kind: UnitKind, tx: number, ty: number, maxR = 24): [number, number] | null {
  if (passable(map, kind, tx, ty)) return [tx, ty];
  for (let r = 1; r <= maxR; r++) {
    let best: [number, number] | null = null;
    let bd = Infinity, bc = Infinity;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!passable(map, kind, tx + dx, ty + dy)) continue;
        const d = dx * dx + dy * dy;
        // equal distances are common on a grid: the tile nearer the map centre wins, not the first scanned, so mirrored seats agree
        const c = (tx + dx + 0.5 - map.w / 2) ** 2 + (ty + dy + 0.5 - map.h / 2) ** 2;
        if (d < bd || (d === bd && c < bc)) { bd = d; bc = c; best = [tx + dx, ty + dy]; }
      }
    }
    if (best) return best;
  }
  return null;
}

class MinHeap {
  private items: number[] = [];
  constructor(private key: Float64Array) {}
  get size(): number { return this.items.length; }
  push(n: number): void {
    const a = this.items;
    a.push(n);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.key[a[p]!]! <= this.key[a[i]!]!) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }
  pop(): number {
    const a = this.items;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.key[a[l]!]! < this.key[a[m]!]!) m = l;
        if (r < a.length && this.key[a[r]!]! < this.key[a[m]!]!) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }
    return top;
  }
}

const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
];

/** Every tile the real segment (x0,y0)-(x1,y1) passes through (grid traversal; touching a tile's corner counts), in tile units. */
function segmentTilesClear(map: GameMap, kind: UnitKind, x0: number, y0: number, x1: number, y1: number): boolean {
  let tx = Math.floor(x0), ty = Math.floor(y0);
  const ex = Math.floor(x1), ey = Math.floor(y1);
  const dx = x1 - x0, dy = y1 - y0;
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
  const tDx = dx === 0 ? Infinity : Math.abs(1 / dx), tDy = dy === 0 ? Infinity : Math.abs(1 / dy);
  let tMaxX = dx === 0 ? Infinity : (dx > 0 ? tx + 1 - x0 : x0 - tx) * tDx;
  let tMaxY = dy === 0 ? Infinity : (dy > 0 ? ty + 1 - y0 : y0 - ty) * tDy;
  if (!passable(map, kind, tx, ty)) return false;
  for (let guard = 0; (tx !== ex || ty !== ey) && guard < 4096; guard++) {
    if (Math.abs(tMaxX - tMaxY) < 1e-9) {
      // exactly through a tile corner: both neighbours must be open too, or the unit squeezes between two blocks
      if (!passable(map, kind, tx + sx, ty) || !passable(map, kind, tx, ty + sy)) return false;
      tx += sx; ty += sy; tMaxX += tDx; tMaxY += tDy;
    } else if (tMaxX < tMaxY) { tx += sx; tMaxX += tDx; } else { ty += sy; tMaxY += tDy; }
    if (!passable(map, kind, tx, ty)) return false;
  }
  return true;
}

/** Can a unit at exactly (x0,y0) walk straight to (x1,y1) (tile coordinates) without touching a blocked tile? */
export function walkClear(map: GameMap, kind: UnitKind, x0: number, y0: number, x1: number, y1: number): boolean {
  return segmentTilesClear(map, kind, x0, y0, x1, y1);
}

/** Walking clearance either side of a smoothed segment (tiles): a shortcut that grazes a wall is not taken. */
const CLEARANCE = 0.32;

/** True if a straight walk between tile centres stays on passable tiles with room to spare either side (no corner clipping). */
function lineClear(map: GameMap, kind: UnitKind, x0: number, y0: number, x1: number, y1: number): boolean {
  const ax = x0 + 0.5, ay = y0 + 0.5, bx = x1 + 0.5, by = y1 + 0.5;
  if (!segmentTilesClear(map, kind, ax, ay, bx, by)) return false;
  const len = Math.hypot(bx - ax, by - ay);
  if (len < 1e-6) return true;
  const nx = (-(by - ay) / len) * CLEARANCE, ny = ((bx - ax) / len) * CLEARANCE;
  return segmentTilesClear(map, kind, ax + nx, ay + ny, bx + nx, by + ny) && segmentTilesClear(map, kind, ax - nx, ay - ny, bx - nx, by - ny);
}

/** Travel cost (time) along a straight tile line, using the same step/multiplier model as A*. */
function lineCost(map: GameMap, kind: UnitKind, x0: number, y0: number, x1: number, y1: number): number {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  let cost = 0;
  while (x !== x1 || y !== y1) {
    const e2 = err * 2;
    let nx = x;
    let ny = y;
    if (e2 > -dy) { err -= dy; nx += sx; }
    if (e2 < dx) { err += dx; ny += sy; }
    cost += (nx !== x && ny !== y ? Math.SQRT2 : 1) / Math.max(0.01, tileMult(map, kind, nx, ny));
    x = nx;
    y = ny;
  }
  return cost;
}

/** Search buffers reused by every `findPath` call (grown when a bigger map comes along). */
let buf = { n: 0, g: new Float64Array(0), f: new Float64Array(0), parent: new Int32Array(0), closed: new Uint8Array(0), stamp: new Uint32Array(0) };
let gen = 0;
function scratch(n: number): typeof buf {
  if (buf.n < n) { buf = { n, g: new Float64Array(n), f: new Float64Array(n), parent: new Int32Array(n), closed: new Uint8Array(n), stamp: new Uint32Array(n) }; gen = 0; }
  return buf;
}
function nextGen(): number {
  gen++;
  if (gen >= 0xffffffff) { buf.stamp.fill(0); gen = 1; }
  return gen;
}

/**
 * Grid A*. Returns waypoints as flat tile-centre coordinates [x0,y0,x1,y1,...] excluding the start tile.
 * If the goal is unreachable, returns a path to the reachable tile closest to it. Empty = nowhere to go.
 */
export function findPath(map: GameMap, kind: UnitKind, sx: number, sy: number, gx: number, gy: number): number[] {
  const goal = nearestPassable(map, kind, gx, gy);
  if (!goal) return [];
  [gx, gy] = goal;
  if (!passable(map, kind, sx, sy)) {
    const s = nearestPassable(map, kind, sx, sy);
    if (!s) return [];
    [sx, sy] = s;
  }
  if (sx === gx && sy === gy) return [];

  const { w, h } = map;
  const n = w * h;
  const { g, f, parent, closed, stamp } = scratch(n);
  // buffers are shared between searches: a tile counts as untouched until this search stamps it
  const gen = nextGen();
  const touch = (i: number): void => { if (stamp[i] !== gen) { stamp[i] = gen; g[i] = Infinity; f[i] = Infinity; parent[i] = -1; closed[i] = 0; } };
  const heap = new MinHeap(f);
  const minCost = 1 / (1.5 * ECONOMY.roadSpeedMult);
  const hf = (x: number, y: number): number => {
    const dx = Math.abs(x - gx);
    const dy = Math.abs(y - gy);
    return (Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy)) * minCost;
  };
  // many routes tie on a grid; a tiny cost for straying from the straight start-goal line picks among them the same way
  // whichever way round the map is (neighbour order would otherwise decide, and favour one side of a symmetric map)
  const lx = gx - sx, ly = gy - sy, ll = Math.hypot(lx, ly) || 1;
  const nudge = (x: number, y: number): number => (Math.abs((x - sx) * ly - (y - sy) * lx) / ll) * PATH_TIE_NUDGE * minCost;

  const start = sy * w + sx;
  const goalIdx = gy * w + gx;
  touch(start);
  g[start] = 0;
  f[start] = hf(sx, sy);
  heap.push(start);
  let best = start;
  let bestH = hf(sx, sy);

  while (heap.size > 0) {
    const cur = heap.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goalIdx) { best = cur; break; }
    const cx = cur % w;
    const cy = (cur / w) | 0;
    const ch = hf(cx, cy);
    if (ch < bestH) { bestH = ch; best = cur; }
    for (const [dx, dy, step] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      const m = tileMult(map, kind, nx, ny);
      if (m <= 0) continue;
      if (dx !== 0 && dy !== 0 && (!passable(map, kind, cx + dx, cy) || !passable(map, kind, cx, cy + dy))) continue;
      const ni = ny * w + nx;
      touch(ni);
      if (closed[ni]) continue;
      const ng = g[cur]! + step / m;
      if (ng < g[ni]!) {
        g[ni] = ng;
        f[ni] = ng + hf(nx, ny) + nudge(nx, ny);
        parent[ni] = cur;
        heap.push(ni);
      }
    }
  }

  const tiles: Array<[number, number]> = [];
  for (let i = best; i !== -1 && i !== start; i = parent[i]!) tiles.push([i % w, (i / w) | 0]);
  tiles.reverse();
  if (tiles.length === 0) return [];

  // string-pulling: skip waypoints that have a clear straight line from the last kept one
  const out: Array<[number, number]> = [];
  let ax = sx;
  let ay = sy;
  let k = 0;
  let prevIdx = start;
  while (k < tiles.length) {
    let far = k;
    for (let j = tiles.length - 1; j > k; j--) {
      const t = tiles[j]!;
      // a shortcut must be clear AND not slower than the route A* chose (so roads are followed, not cut across)
      if (lineClear(map, kind, ax, ay, t[0], t[1]) && lineCost(map, kind, ax, ay, t[0], t[1]) <= (g[t[1] * w + t[0]]! - g[prevIdx]!) * 1.03) { far = j; break; }
    }
    prevIdx = tiles[far]![1] * w + tiles[far]![0];
    const t = tiles[far]!;
    out.push(t);
    ax = t[0];
    ay = t[1];
    k = far + 1;
  }
  const flat: number[] = [];
  for (const [x, y] of out) flat.push(x + 0.5, y + 0.5);
  return flat;
}
