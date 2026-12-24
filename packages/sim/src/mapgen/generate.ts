import type { PointKind } from "../data/points";
import { BASE, MAPGEN as G, MOVE_MULT, N4, N8, T, type Terrain } from "../data/terrain";
import { MapBuilder } from "../maps/builder";
import { canonTile, pointCopies, type Sym } from "../maps/frame";
import { mapFairness } from "./fairness";
import { fbm } from "./noise";
import type { GameMap, MapPoint } from "./types";

type XY = [number, number];

/** The look of one generated map, picked from the seed so matches differ: open plains, three lanes split by ridges, or highlands. */
export type Variant = "plain" | "ridges" | "highlands";
export const VARIANTS: readonly Variant[] = ["plain", "ridges", "highlands"];

/** Where player 0's bases and the neutral points go; the symmetry copies them to every other player. */
interface Layout {
  w: number;
  h: number;
  sym: Sym;
  main: XY;
  natural: XY;
  third: XY;
  points: Array<{ kind: PointKind; at: XY }>;
  /** ridges that split a wide map into lanes; each gap is a choke with a lookout tower */
  ridges: Array<{ pts: XY[]; gaps: XY[] }>;
}

function layoutFor(players: number, variant: Variant): Layout {
  const [w, h] = G.sizes[Math.max(1, Math.min(6, players))]!;
  const ridged = variant === "ridges";
  if (players <= 2) {
    // two players, a half-turn apart: mains at the far ends, three lanes across the middle on ridged maps
    const cx = w / 2, cy = Math.floor(h / 2);
    return {
      w, h, sym: "rot180", main: [20, cy], natural: [37, cy - 15], third: [52, cy + 25],
      points: [
        { kind: "mosque", at: [cx - 14, 20] },
        { kind: "oasis", at: [60, cy + 26] },
        ...(ridged ? [] : [{ kind: "ruinTower" as const, at: [cx - 16, cy - 6] as XY }]),
      ],
      ridges: ridged ? [{ pts: [[48, cy - 18], [cx, cy - 14]], gaps: [[cx - 16, cy - 16]] }, { pts: [[52, cy + 15], [cx, cy + 14]], gaps: [[cx - 14, cy + 15]] }] : [],
    };
  }
  if (players === 4) {
    // four corners, mirrored both ways: teammates share a side (top and bottom), the enemy holds the far side
    return {
      w, h, sym: "mirrorXY", main: [22, 24], natural: [40, 38], third: [60, 18],
      points: [
        { kind: "oasis", at: [64, 25] },
        { kind: "mosque", at: [84, 52] },
        ...(ridged ? [] : [{ kind: "ruinTower" as const, at: [72, 44] as XY }]),
      ],
      ridges: ridged ? [{ pts: [[52, 46], [96, 43]], gaps: [[74, 44]] }] : [],
    };
  }
  // 3, 5 or 6 players on a square, turned about the centre; player 0 starts at the top
  const n = players;
  const half = Math.PI / n;
  const c = w / 2, R = w * G.radialStartFrac;
  const polar = (r: number, off: number): XY => [c + r * Math.sin(off), c - r * Math.cos(off)];
  const main: XY = [Math.floor(c), Math.floor(c - R)];
  return {
    w, h, sym: n === 3 ? "radial3" : n === 5 ? "radial5" : "radial6", main,
    natural: [main[0] + 17, main[1] + 14], third: [main[0] - 13, main[1] + 31],
    points: [
      { kind: "mosque", at: polar(w * 0.3, half * 0.55) },
      { kind: "oasis", at: polar(w * 0.2, -half * 0.45) },
      { kind: "ruinTower", at: polar(w * 0.33, -half * 0.7) },
    ],
    ridges: [],
  };
}

/** The raw noise terrain at a tile (before plateaus are shaped and bases stamped). */
function noiseTerrain(x: number, y: number, seed: number, variant: Variant): Terrain {
  const hillLo = G.hillLo + (variant === "plain" ? 0.04 : variant === "highlands" ? -0.05 : 0);
  const cliffLo = G.cliffLo + (variant === "highlands" ? -0.03 : 0);
  const forestMoist = G.forestMoist + (variant === "plain" ? 0.04 : 0);
  const e = Math.min(1, Math.max(0, 0.5 + (fbm(x * G.elevFreq, y * G.elevFreq, seed + 1) - 0.5) * G.elevContrast));
  const m = fbm(x * G.moistFreq, y * G.moistFreq, seed + 2);
  const rv = fbm(x * G.riverFreq, y * G.riverFreq, seed + 3, 2);
  const ford = fbm(x * G.fordFreq, y * G.fordFreq, seed + 5, 2);
  if (e < cliffLo && Math.abs(rv - 0.5) < G.riverWidth) return ford > G.fordThreshold ? T.FORD : T.WATER;
  // plateau; walls and ramps are authored below. A finer noise breaks big highs into small mesas, so no plateau swallows a lane
  if (e >= hillLo && fbm(x * G.hillBreakFreq, y * G.hillBreakFreq, seed + 7) > G.hillBreak) return T.HILL;
  if (m > forestMoist) return T.FOREST;
  if (m < G.dunesMoist) return T.DUNES;
  return T.STEPPE;
}

/**
 * Build one candidate map. Player 0's part is drawn on a scratch map (noise, plateaus, bases, lanes, points); then every
 * tile takes the value at its folded position in player 0's part, so all players get the same ground with no seams or holes.
 */
function build(seed: number, players: number, variant: Variant): GameMap {
  const L = layoutFor(players, variant);
  const { w, h, sym } = L;
  const n = w * h;
  const b = new MapBuilder(w, h, T.STEPPE, seed, "none");
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let t = noiseTerrain(x + 0.5, y + 0.5, seed, variant);
    // no plateau may straddle the fold: it would lose its ramp when the map is folded and turn into a wall of rock
    if ((t === T.HILL) && seamDist(sym, w, h, x + 0.5, y + 0.5) < G.seamClear) t = T.STEPPE;
    b.tiles[y * w + x] = t;
  }
  const centre = { x: w / 2, y: h / 2 };
  const ramps = shapePlateaus(b.tiles, w, h, centre, [{ x: L.main[0], y: L.main[1] }]);

  // lanes first, so the bases and points clear their own ground over them
  for (const r of L.ridges) {
    b.path(r.pts, 4, T.ROCK);
    for (const [gx, gy] of r.gaps) { b.disc(gx + 0.5, gy + 0.5, 3.5, T.STEPPE); b.point("ruinTower", gx, gy); }
  }
  b.base({ main: L.main, natural: L.natural, third: L.third });
  // every point gets its own open ground, even where it fell on a cliff or a river
  for (const p of L.points) { b.disc(p.at[0] + 0.5, p.at[1] + 0.5, 3, T.STEPPE); b.point(p.kind, p.at[0], p.at[1]); }
  b.clear(centre.x, centre.y, 6);

  // ground that must never be walled in: the bases, points, and the centre
  const protect = new Uint8Array(n);
  const keep = (cx: number, cy: number, r: number): void => {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, cx + r); x++) {
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) protect[y * w + x] = 1;
    }
  };
  keep(L.main[0] + 0.5, L.main[1] + 0.5, BASE.rimOuter + 1.5);
  keep(L.natural[0] + 0.5, L.natural[1] + 0.5, BASE.naturalClear + 2);
  keep(L.third[0] + 0.5, L.third[1] + 0.5, BASE.thirdClear + 2);
  for (const p of b.points) keep(p.x + 0.5, p.y + 0.5, 3);
  for (const g of b.gold) keep(g.x + 0.5, g.y + 0.5, 2.5);
  keep(centre.x, centre.y, 6);

  // fold: every tile copies player 0's tile at its canonical position
  const tiles = new Uint8Array(n);
  const mask = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [cx, cy] = canonTile(sym, w, h, x, y);
    const rx = Math.round(cx), ry = Math.round(cy);
    if (rx < 0 || ry < 0 || rx >= w || ry >= h) {
      // a corner of a turned square folds to somewhere off the map: plain noise ground there (never high ground)
      const t = noiseTerrain(cx + 0.5, cy + 0.5, seed, variant);
      tiles[y * w + x] = t === T.HILL ? T.STEPPE : t;
      continue;
    }
    const j = ry * w + rx;
    tiles[y * w + x] = b.tiles[j]!;
    mask[y * w + x] = ramps[j]! | protect[j]!;
  }
  // the local cliff rules are the same in every direction, so they keep the map symmetric
  wallPlateaus(tiles, w, h, mask);
  sealLeaks(tiles, w, h, mask);
  dropIslands(tiles, w, h);

  const copiesOf = (x: number, y: number): XY[] => pointCopies(sym, w, h, x + 0.5, y + 0.5).map(([px, py]) => [Math.min(w - 1, Math.max(0, Math.floor(px))), Math.min(h - 1, Math.max(0, Math.floor(py)))]);
  const starts = copiesOf(L.main[0], L.main[1]).slice(0, players).map(([x, y]) => ({ x, y }));
  const gold = b.gold.flatMap((g) => copiesOf(g.x, g.y).map(([x, y]) => (g.kind ? { x, y, kind: g.kind } : { x, y })));
  const points: MapPoint[] = b.points.flatMap((p) => copiesOf(p.x, p.y).map(([x, y]) => ({ kind: p.kind, x, y })));
  points.push({ kind: "diwan", x: Math.floor(centre.x), y: Math.floor(centre.y) }); // the contested centre prize
  return { w, h, tiles, blocked: new Uint8Array(n), road: new Uint8Array(n), starts, gold, points, seed };
}

/** How far a point in player 0's part is from the edge of that part (where the copies meet). */
function seamDist(sym: Sym, w: number, h: number, x: number, y: number): number {
  switch (sym) {
    case "rot180": return Math.abs(x - w / 2);
    case "mirrorXY": return Math.min(Math.abs(x - w / 2), Math.abs(y - h / 2));
    case "radial3": case "radial5": case "radial6": {
      const n = sym === "radial3" ? 3 : sym === "radial5" ? 5 : 6;
      const dx = x - w / 2, dy = y - h / 2, r = Math.hypot(dx, dy);
      const off = Math.abs(Math.atan2(dx, -dy)); // angle from straight up
      return r * Math.sin(Math.max(0, Math.PI / n - off));
    }
    default: return Infinity;
  }
}

/** Ground a unit can stand on that is not part of a plateau (water and fords are natural walls, not entrances). */
const isLowGround = (t: number): boolean => t !== T.HILL && t !== T.ROCK && t !== T.MOUNTAIN && t !== T.WATER && t !== T.FORD;

/** Ring every plateau with a cliff wall (on the low tiles around it), except lane tiles marked in `skip`. */
function wallPlateaus(tiles: Uint8Array, w: number, h: number, skip: Uint8Array): void {
  const wall: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (skip[i] || !isLowGround(tiles[i]!)) continue;
      for (const [dx, dy] of N8) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && tiles[ny * w + nx] === T.HILL) { wall.push(i); break; }
      }
    }
  }
  for (const i of wall) tiles[i] = T.ROCK;
}

/** Any plateau tile still touching low ground that is not part of a real ramp becomes cliff (an override cut into the plateau). */
function sealLeaks(tiles: Uint8Array, w: number, h: number, ramps: Uint8Array): void {
  const leaks: number[] = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.HILL || ramps[i]) continue;
    const x = i % w, y = (i / w) | 0;
    for (const [dx, dy] of N4) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && isLowGround(tiles[ny * w + nx]!)) { leaks.push(i); break; }
    }
  }
  for (const i of leaks) tiles[i] = T.ROCK;
}

/** A plateau left with no way in (an override cut its ramp off) becomes a rock outcrop instead of an unreachable island. */
function dropIslands(tiles: Uint8Array, w: number, h: number): void {
  const seen = new Uint8Array(tiles.length);
  for (let s0 = 0; s0 < tiles.length; s0++) {
    if (tiles[s0] !== T.HILL || seen[s0]) continue;
    const list = [s0];
    seen[s0] = 1;
    let open = false;
    for (let k = 0; k < list.length; k++) {
      const c = list[k]!;
      const cx = c % w, cy = (c / w) | 0;
      for (const [dx, dy] of N4) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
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
function shapePlateaus(tiles: Uint8Array, w: number, h: number, centre: { x: number; y: number }, starts: ReadonlyArray<{ x: number; y: number }>): Uint8Array {
  const ramps = new Uint8Array(w * h);
  const comp = new Int32Array(w * h).fill(-1);
  const comps: number[][] = [];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== T.HILL || comp[i]! >= 0) continue;
    const id = comps.length;
    const list = [i];
    comp[i] = id;
    for (let k = 0; k < list.length; k++) {
      const cur = list[k]!;
      const cx = cur % w, cy = (cur / w) | 0;
      for (const [dx, dy] of N4) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (tiles[ni] === T.HILL && comp[ni]! < 0) { comp[ni] = id; list.push(ni); }
      }
    }
    comps.push(list);
  }
  for (const list of comps) if (list.length < 12) for (const i of list) tiles[i] = T.ROCK;
  wallPlateaus(tiles, w, h, ramps);
  const lane = (cx: number, cy: number, angle: number): boolean => {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const cells: number[] = [];
    const mouth: number[] = [];
    let exited = false;
    for (let t = 0; t < 40 && !exited; t += 0.5) {
      const x = Math.floor(cx + dx * t), y = Math.floor(cy + dy * t);
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) return false;
      const here = tiles[y * w + x]!;
      if (here === T.MOUNTAIN || here === T.WATER || here === T.FORD) return false;
      const exit = isLowGround(here);
      for (let o = -1; o <= 1; o++) {
        const px = Math.floor(cx + dx * t - dy * o), py = Math.floor(cy + dy * t + dx * o);
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const ti = py * w + px;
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
  // a ramp is cut from the plateau's edge nearest its goal (the map centre, and on big plateaus also the nearest base),
  // so even a huge plateau always gets a way up
  const nearestTo = (list: number[], gx: number, gy: number): { x: number; y: number } => {
    let best = list[0]!, bd = Infinity;
    for (const i of list) { const d = Math.hypot((i % w) + 0.5 - gx, ((i / w) | 0) + 0.5 - gy); if (d < bd) { bd = d; best = i; } }
    return { x: (best % w) + 0.5, y: ((best / w) | 0) + 0.5 };
  };
  const tries = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2];
  for (const list of comps) {
    if (list.length < 12) continue;
    const goals: Array<{ x: number; y: number }> = [centre];
    if (list.length >= 70) {
      let sb = starts[0]!, bd = Infinity;
      for (const st of starts) { const o = nearestTo(list, st.x, st.y); const d = Math.hypot(o.x - st.x, o.y - st.y); if (d < bd) { bd = d; sb = st; } }
      goals.push(sb);
    }
    for (const g of goals) {
      const o = nearestTo(list, g.x, g.y);
      const toward = Math.atan2(g.y - o.y, g.x - o.x);
      // start a few tiles inside the plateau so the ramp is a proper lane, not a notch
      const ox = o.x - Math.cos(toward) * 3, oy = o.y - Math.sin(toward) * 3;
      tries.some((d) => lane(ox, oy, toward + d));
    }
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

/** The variant a seed plays on (kept through re-rolls, so a seed always means the same kind of map). */
export const variantOf = (seed: number): Variant => VARIANTS[((seed % 3) + 3) % 3]!;

/**
 * Generate a connected map and prefer a fair one: layouts whose starts differ too much (wood, open ground, high ground, cliffs,
 * walks to the centre, the nearest enemy and the bases) are re-rolled; if none of the attempts is fair, the fairest connected one is kept.
 */
export function generateMap(seed: number, players: number, variant: Variant = variantOf(seed)): GameMap {
  let best: { map: GameMap; score: number } | null = null;
  for (let attempt = 0; attempt < G.maxAttempts; attempt++) {
    const s = seed + attempt * 7919;
    const m = build(s, players, variant);
    const connected = startsConnected(m, "infantry") && (attempt >= G.maxAttempts * 0.66 || startsConnected(m, "cavalry"));
    if (!connected) continue;
    const f = mapFairness(m);
    if (f.score <= 1) return { ...m, seed: s };
    if (!best || f.score < best.score) best = { map: { ...m, seed: s }, score: f.score };
  }
  if (best) return best.map;
  throw new Error(`mapgen: no connected map for seed ${seed}`);
}
