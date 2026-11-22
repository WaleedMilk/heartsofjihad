import { POINTS } from "../data/points";
import { MAPGEN as G, MOVE_MULT, T, type Terrain } from "../data/terrain";
import { fbm } from "./noise";
import type { GameMap, MapPoint } from "./types";

/**
 * Seeded map generation with N-fold rotational symmetry: every tile samples noise at its
 * "canonical" point folded into the first sector, so all players' surroundings are alike.
 */
function build(seed: number, players: number, size: number): GameMap {
  const c = size / 2;
  const sector = (Math.PI * 2) / Math.max(1, players);
  const canon = (x: number, y: number): [number, number] => {
    const dx = x - c;
    const dy = y - c;
    const r = Math.hypot(dx, dy);
    const th = Math.atan2(dy, dx);
    const t2 = ((th % sector) + sector) % sector;
    return [c + r * Math.cos(t2), c + r * Math.sin(t2)];
  };

  const a0 = -Math.PI / 2;
  const R = size * G.startRadiusFrac;
  const starts: GameMap["starts"] = [];
  const gold: GameMap["gold"] = [];
  // unrounded positions keep clearing circles exactly symmetric; the integer lists are what the game uses
  const startsF: Array<{ x: number; y: number }> = [];
  const goldF: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < players; i++) {
    const a = a0 + i * sector;
    const sx = c + R * Math.cos(a);
    const sy = c + R * Math.sin(a);
    startsF.push({ x: sx, y: sy });
    starts.push({ x: Math.floor(sx), y: Math.floor(sy) });
    const addGold = (gx: number, gy: number): void => {
      goldF.push({ x: gx, y: gy });
      gold.push({ x: Math.floor(gx), y: Math.floor(gy) });
    };
    for (const da of [G.goldAngle, -G.goldAngle]) addGold(sx + G.goldOffset * Math.cos(a + da), sy + G.goldOffset * Math.sin(a + da));
    if (players > 1) {
      const ma = a + sector / 2;
      const mr = size * G.midGoldRadiusFrac;
      addGold(c + mr * Math.cos(ma), c + mr * Math.sin(ma));
    }
  }

  // neutral capture points sit between players; one set per sector keeps maps symmetric
  const points: MapPoint[] = [];
  const pointsF: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < players; i++) {
    const a = a0 + i * sector;
    for (const kind of ["mosque", "oasis", "ruins", "ruinTower"] as const) {
      const pl = POINTS.place[kind];
      const pa = a + sector * pl.angle;
      const px = c + size * pl.radius * Math.cos(pa);
      const py = c + size * pl.radius * Math.sin(pa);
      pointsF.push({ x: px, y: py });
      points.push({ kind, x: Math.floor(px), y: Math.floor(py) });
    }
  }

  const tiles = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [qx, qy] = canon(x + 0.5, y + 0.5);
      const e = Math.min(1, Math.max(0, 0.5 + (fbm(qx * G.elevFreq, qy * G.elevFreq, seed + 1) - 0.5) * G.elevContrast));
      const m = fbm(qx * G.moistFreq, qy * G.moistFreq, seed + 2);
      const rv = fbm(qx * G.riverFreq, qy * G.riverFreq, seed + 3, 2);
      const ramp = fbm(qx * G.rampFreq, qy * G.rampFreq, seed + 4, 2);
      const ford = fbm(qx * G.fordFreq, qy * G.fordFreq, seed + 5, 2);
      let t: Terrain = T.STEPPE;
      if (e < G.cliffLo && Math.abs(rv - 0.5) < G.riverWidth) {
        t = ford > G.fordThreshold ? T.FORD : T.WATER;
      } else if (e >= G.hillLo) t = T.HILL;
      else if (e >= G.cliffLo) t = ramp > G.rampThreshold ? T.HILL : T.ROCK;
      else if (m > G.forestMoist) t = T.FOREST;
      else if (m < G.dunesMoist) t = T.DUNES;

      // forest belt around each start so wood is always near
      for (const s of startsF) {
        const d = Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y);
        if (d <= G.startClearRadius) t = T.STEPPE;
        else if (d <= G.startForestOuter && d >= G.startForestInner && (t === T.STEPPE || t === T.DUNES)) {
          const f = fbm(qx * 0.15, qy * 0.15, seed + 6, 2);
          if (f > 0.48) t = T.FOREST;
        }
      }
      for (const g of goldF) if (Math.hypot(x + 0.5 - g.x, y + 0.5 - g.y) <= 2) t = T.STEPPE;
      for (const g of pointsF) if (Math.hypot(x + 0.5 - g.x, y + 0.5 - g.y) <= POINTS.place.clearRadius) t = T.STEPPE;
      tiles[y * size + x] = t;
    }
  }
  return { w: size, h: size, tiles, blocked: new Uint8Array(size * size), road: new Uint8Array(size * size), starts, gold, points, seed };
}

/** BFS reachability between all start positions for a unit kind. */
export function startsConnected(map: GameMap, kind: "infantry" | "cavalry"): boolean {
  const { w, h, tiles } = map;
  const first = map.starts[0];
  if (!first) return true;
  const seen = new Uint8Array(w * h);
  const q: number[] = [first.y * w + first.x];
  seen[q[0]!] = 1;
  for (let i = 0; i < q.length; i++) {
    const cur = q[i]!;
    const cx = cur % w;
    const cy = (cur / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (seen[ni] || MOVE_MULT[tiles[ni]! as Terrain][kind] === 0) continue;
      seen[ni] = 1;
      q.push(ni);
    }
  }
  return map.starts.every((s) => seen[s.y * w + s.x] === 1);
}

export function generateMap(seed: number, players: number, size: number = G.defaultSize): GameMap {
  let last: GameMap | null = null;
  for (let attempt = 0; attempt < G.maxAttempts; attempt++) {
    const s = seed + attempt * 7919;
    const m = build(s, players, size);
    last = m;
    const ok = startsConnected(m, "infantry") && (attempt >= G.maxAttempts * 0.66 || startsConnected(m, "cavalry"));
    if (ok) return { ...m, seed: s };
  }
  throw new Error(`mapgen: no connected map for seed ${seed} (last attempt ${last?.seed})`);
}
