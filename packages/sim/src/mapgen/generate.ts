import { POINTS } from "../data/points";
import { MAPGEN as G, MOVE_MULT, N4, N8, T, type Terrain } from "../data/terrain";
import { mapFairness } from "./fairness";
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
    addGold(sx + G.goldOffset * Math.cos(a + G.goldAngle), sy + G.goldOffset * Math.sin(a + G.goldAngle));
    addGold(sx + G.goldFarOffset * Math.cos(a + G.goldFarAngle), sy + G.goldFarOffset * Math.sin(a + G.goldFarAngle));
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

  points.push({ kind: "diwan", x: Math.floor(c), y: Math.floor(c) }); // the contested centre prize
  pointsF.push({ x: c, y: c });

  const tiles = new Uint8Array(size * size);
  const noise = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [qx, qy] = canon(x + 0.5, y + 0.5);
      const e = Math.min(1, Math.max(0, 0.5 + (fbm(qx * G.elevFreq, qy * G.elevFreq, seed + 1) - 0.5) * G.elevContrast));
      const m = fbm(qx * G.moistFreq, qy * G.moistFreq, seed + 2);
      const rv = fbm(qx * G.riverFreq, qy * G.riverFreq, seed + 3, 2);
      const ford = fbm(qx * G.fordFreq, qy * G.fordFreq, seed + 5, 2);
      let t: Terrain = T.STEPPE;
      if (e < G.cliffLo && Math.abs(rv - 0.5) < G.riverWidth) {
        t = ford > G.fordThreshold ? T.FORD : T.WATER;
      } else if (e >= G.hillLo) t = T.HILL; // plateau; walls and ramps are authored below
      else if (m > G.forestMoist) t = T.FOREST;
      else if (m < G.dunesMoist) t = T.DUNES;
      tiles[y * size + x] = t;
      noise[y * size + x] = fbm(qx * 0.15, qy * 0.15, seed + 6, 2);
    }
  }
  const ramps = shapePlateaus(tiles, size, c, startsF);
  const protect = new Uint8Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let t: Terrain = tiles[y * size + x]! as Terrain;
      // forest belt around each start so wood is always near
      for (const s of startsF) {
        const d = Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y);
        if (d <= G.startClearRadius) t = T.STEPPE;
        else if (d <= G.startForestOuter && d >= G.startForestInner && (t === T.STEPPE || t === T.DUNES)) {
          if (noise[y * size + x]! > 0.48) t = T.FOREST;
        }
      }
      let keep = false;
      for (const s of startsF) if (Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y) <= G.startForestOuter) keep = true;
      for (const g of goldF) if (Math.hypot(x + 0.5 - g.x, y + 0.5 - g.y) <= 2) { t = T.STEPPE; keep = true; }
      for (const g of pointsF) if (Math.hypot(x + 0.5 - g.x, y + 0.5 - g.y) <= POINTS.place.clearRadius) { t = T.STEPPE; keep = true; }
      if (keep) protect[y * size + x] = 1; // bases, veins and capture points are never walled in
      tiles[y * size + x] = t;
    }
  }
  const skip = ramps.map((v, i) => v | protect[i]!);
  wallPlateaus(tiles, size, skip);
  sealLeaks(tiles, size, ramps);
  dropIslands(tiles, size);
  return { w: size, h: size, tiles, blocked: new Uint8Array(size * size), road: new Uint8Array(size * size), starts, gold, points, seed };
}

/** Ground a unit can stand on that is not part of a plateau (water and fords are natural walls, not entrances). */
const isLowGround = (t: number): boolean => t !== T.HILL && t !== T.ROCK && t !== T.MOUNTAIN && t !== T.WATER && t !== T.FORD;

/** Ring every plateau with a cliff wall (on the low tiles around it), except lane tiles marked in `ramps`. */
function wallPlateaus(tiles: Uint8Array, size: number, ramps: Uint8Array): void {
  const wall: number[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (ramps[i] || !isLowGround(tiles[i]!)) continue;
      for (const [dx, dy] of N8) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < size && ny < size && tiles[ny * size + nx] === T.HILL) { wall.push(i); break; }
      }
    }
  }
  for (const i of wall) tiles[i] = T.ROCK;
}

/** Any plateau tile still touching low ground that is not part of a real ramp becomes cliff (an override cut into the plateau). */
function sealLeaks(tiles: Uint8Array, size: number, ramps: Uint8Array): void {
  const leaks: number[] = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.HILL || ramps[i]) continue;
    const x = i % size, y = (i / size) | 0;
    for (const [dx, dy] of N4) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < size && ny < size && isLowGround(tiles[ny * size + nx]!)) { leaks.push(i); break; }
    }
  }
  for (const i of leaks) tiles[i] = T.ROCK;
}

/** A plateau left with no way in (an override cut its ramp off) becomes a rock outcrop instead of an unreachable island. */
function dropIslands(tiles: Uint8Array, size: number): void {
  const seen = new Uint8Array(tiles.length);
  for (let s0 = 0; s0 < tiles.length; s0++) {
    if (tiles[s0] !== T.HILL || seen[s0]) continue;
    const list = [s0];
    seen[s0] = 1;
    let open = false;
    for (let k = 0; k < list.length; k++) {
      const c = list[k]!;
      const cx = c % size, cy = (c / size) | 0;
      for (const [dx, dy] of N4) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const ni = ny * size + nx;
        if (isLowGround(tiles[ni]!)) open = true;
        else if (tiles[ni] === T.HILL && !seen[ni]) { seen[ni] = 1; list.push(ni); }
      }
    }
    if (!open) for (const i of list) tiles[i] = T.ROCK;
  }
}

/**
 * Plateaus get a continuous cliff wall and a few deliberate 3-wide ramps: one facing the map centre and, on big
 * plateaus, a second on the far side. Tiny hills become rock outcrops. Returns the ramp-lane mask.
 */
function shapePlateaus(tiles: Uint8Array, size: number, centre: number, starts: ReadonlyArray<{ x: number; y: number }>): Uint8Array {
  const ramps = new Uint8Array(size * size);
  const comp = new Int32Array(size * size).fill(-1);
  const comps: number[][] = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.HILL || comp[i]! >= 0) continue;
    const id = comps.length;
    const list = [i];
    comp[i] = id;
    for (let k = 0; k < list.length; k++) {
      const cur = list[k]!;
      const cx = cur % size, cy = (cur / size) | 0;
      for (const [dx, dy] of N4) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const ni = ny * size + nx;
        if (tiles[ni] === T.HILL && comp[ni]! < 0) { comp[ni] = id; list.push(ni); }
      }
    }
    comps.push(list);
  }
  for (const list of comps) if (list.length < 12) for (const i of list) tiles[i] = T.ROCK;
  wallPlateaus(tiles, size, ramps);
  const lane = (cx: number, cy: number, angle: number): boolean => {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const cells: number[] = [];
    const mouth: number[] = [];
    let exited = false;
    for (let t = 0; t < 40 && !exited; t += 0.5) {
      const x = Math.floor(cx + dx * t), y = Math.floor(cy + dy * t);
      if (x < 1 || y < 1 || x >= size - 1 || y >= size - 1) return false;
      const here = tiles[y * size + x]!;
      if (here === T.MOUNTAIN || here === T.WATER || here === T.FORD) return false;
      const exit = isLowGround(here);
      for (let o = -1; o <= 1; o++) {
        const px = Math.floor(cx + dx * t - dy * o), py = Math.floor(cy + dy * t + dx * o);
        if (px < 0 || py < 0 || px >= size || py >= size) continue;
        const ti = py * size + px;
        const tt = tiles[ti]!;
        if (exit) mouth.push(ti);
        else if (tt === T.HILL || tt === T.ROCK) cells.push(ti);
      }
      if (exit) exited = true;
    }
    if (!exited) return false;
    for (const i of cells) { tiles[i] = T.HILL; ramps[i] = 1; }
    for (const i of mouth) ramps[i] = 1;
    return true;
  };
  for (const list of comps) {
    if (list.length < 12) continue;
    let sx = 0, sy = 0;
    for (const i of list) { sx += i % size; sy += (i / size) | 0; }
    const cx = sx / list.length + 0.5, cy = sy / list.length + 0.5;
    let toward = Math.atan2(centre - cy, centre - cx);
    if (Math.hypot(centre - cx, centre - cy) < 8) {
      let best = Infinity;
      for (const s of starts) { const d = Math.hypot(s.x - cx, s.y - cy); if (d < best) { best = d; toward = Math.atan2(s.y - cy, s.x - cx); } }
    }
    const tries = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2];
    tries.some((o) => lane(cx, cy, toward + o));
    if (list.length >= 70) tries.some((o) => lane(cx, cy, toward + Math.PI + o));
  }
  return ramps;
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

/**
 * Generate a connected map and prefer a fair one: layouts whose starts differ too much (wood, open ground, high ground, cliffs,
 * walk to the centre and to the nearest enemy) are re-rolled; if none of the attempts is fair, the fairest connected one is kept.
 */
export function generateMap(seed: number, players: number, size: number = G.defaultSize): GameMap {
  let best: { map: GameMap; score: number } | null = null;
  for (let attempt = 0; attempt < G.maxAttempts; attempt++) {
    const s = seed + attempt * 7919;
    const m = build(s, players, size);
    const connected = startsConnected(m, "infantry") && (attempt >= G.maxAttempts * 0.66 || startsConnected(m, "cavalry"));
    if (!connected) continue;
    const f = mapFairness(m);
    if (f.score <= 1) return { ...m, seed: s };
    if (!best || f.score < best.score) best = { map: { ...m, seed: s }, score: f.score };
  }
  if (best) return best.map;
  throw new Error(`mapgen: no connected map for seed ${seed}`);
}
