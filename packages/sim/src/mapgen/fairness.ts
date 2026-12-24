import { MAPGEN as G, T } from "../data/terrain";
import { findPath, tileMult } from "../pathfinding";
import type { GameMap } from "./types";

export interface Fairness {
  /** the worst metric's spread divided by its limit (<= 1 is fair) */
  score: number;
  /** metrics over their limit */
  unfair: string[];
  /** per metric: spread (max - min over starts) relative to the larger of the mean and the metric's floor */
  spreads: Record<string, number>;
}

const countNear = (m: GameMap, s: { x: number; y: number }, r: number, pred: (t: number) => boolean): number => {
  let n = 0;
  for (let y = Math.max(0, s.y - r); y <= Math.min(m.h - 1, s.y + r); y++) for (let x = Math.max(0, s.x - r); x <= Math.min(m.w - 1, s.x + r); x++) {
    if (Math.hypot(x - s.x, y - s.y) <= r && pred(m.tiles[y * m.w + x]!)) n++;
  }
  return n;
};

/** Walking time (in tile-steps at base speed) along the A* route between two tiles. */
export function walkCost(m: GameMap, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const p = findPath(m, "infantry", a.x, a.y, b.x, b.y);
  if (p.length === 0) return Infinity;
  let x = a.x + 0.5, y = a.y + 0.5, c = 0;
  for (let i = 0; i < p.length; i += 2) {
    // sample the terrain along the whole segment (path smoothing makes segments long), not just at its end
    const nx = p[i]!, ny = p[i + 1]!;
    const len = Math.hypot(nx - x, ny - y);
    const n = Math.max(1, Math.ceil(len * 2));
    for (let k = 1; k <= n; k++) {
      const sx = x + ((nx - x) * k) / n, sy = y + ((ny - y) * k) / n;
      c += len / n / Math.max(0.3, tileMult(m, "infantry", Math.floor(sx), Math.floor(sy)));
    }
    x = nx; y = ny;
  }
  return c;
}

const spreadOf = (v: number[], floor: number): number => (Math.max(...v) - Math.min(...v)) / Math.max(v.reduce((a, b) => a + b, 0) / v.length, floor);

/** How evenly a map treats its starts: wood, open ground, high ground, cliffs, and the walk to the centre and to the nearest enemy. */
export function mapFairness(map: GameMap): Fairness {
  const F = G.fairness;
  const centre = { x: Math.floor(map.w / 2), y: Math.floor(map.h / 2) };
  const per: Record<string, number[]> = { wood: [], open: [], highGround: [], cliff: [], centre: [], enemy: [] };
  map.starts.forEach((s, i) => {
    per.wood!.push(countNear(map, s, F.wood.radius, (t) => t === T.FOREST));
    per.open!.push(countNear(map, s, F.open.radius, (t) => t !== T.ROCK && t !== T.WATER && t !== T.MOUNTAIN));
    per.highGround!.push(countNear(map, s, F.highGround.radius, (t) => t === T.HILL));
    per.cliff!.push(countNear(map, s, F.cliff.radius, (t) => t === T.ROCK || t === T.MOUNTAIN));
    per.centre!.push(walkCost(map, s, centre));
    per.enemy!.push(Math.min(...map.starts.filter((_, j) => j !== i).map((f) => walkCost(map, s, f))));
  });
  const spreads: Record<string, number> = {};
  const unfair: string[] = [];
  let score = 0;
  for (const k of Object.keys(per)) {
    const cfg = F[k as keyof typeof F];
    const sp = map.starts.length > 1 ? spreadOf(per[k]!, cfg.floor) : 0;
    spreads[k] = sp;
    if (sp > cfg.limit) unfair.push(k);
    score = Math.max(score, sp / cfg.limit);
  }
  return { score, unfair, spreads };
}
