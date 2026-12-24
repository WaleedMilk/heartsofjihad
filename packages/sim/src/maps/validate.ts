import { BASE } from "../data/terrain";
import { symmetryBreaks, type Sym } from "./frame";
import { MOVE_MULT, type Terrain } from "../data/terrain";
import type { GameMap } from "../mapgen/types";
import { canPlace } from "../placement";
import { TERRITORY } from "../data/territory";

export function reach(map: GameMap, kind: "infantry" | "cavalry", from: { x: number; y: number }): Uint8Array {
  const { w, h, tiles } = map;
  const seen = new Uint8Array(w * h);
  const q: number[] = [from.y * w + from.x];
  seen[q[0]!] = 1;
  for (let i = 0; i < q.length; i++) {
    const cur = q[i]!, cx = cur % w, cy = (cur / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (seen[ni] || MOVE_MULT[tiles[ni]! as Terrain][kind] === 0) continue;
      seen[ni] = 1;
      q.push(ni);
    }
  }
  return seen;
}

/** Fairness and sanity checks for any map. Returns a list of problems (empty = fine). */
export function validateMap(map: GameMap, opts: { naval?: boolean; symmetry?: Sym } = {}): string[] {
  const bad: string[] = [];
  const { w, h } = map;
  const passable = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && MOVE_MULT[map.tiles[y * w + x]! as Terrain].infantry > 0;
  if (map.starts.length < 2) bad.push("needs at least 2 starts");
  map.starts.forEach((s, i) => {
    if (!passable(s.x, s.y)) bad.push(`start ${i} is not on walkable ground`);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!passable(s.x + dx, s.y + dy)) bad.push(`start ${i} has no 3x3 clearing`);
    // exactly one vein inside the Citadel's border; at least one more within reach of a short flag chain
    const dist = (g: { x: number; y: number }): number => Math.hypot(g.x + 0.5 - (s.x + 0.5), g.y + 0.5 - (s.y + 0.5));
    const inside = map.gold.filter((g) => dist(g) <= TERRITORY.citadelRadius).length;
    const reachable = map.gold.filter((g) => dist(g) > TERRITORY.citadelRadius && dist(g) <= BASE.naturalMaxDist).length;
    if (inside !== 1) bad.push(`start ${i} has ${inside} gold veins inside its border (needs exactly 1)`);
    if (reachable < 1) bad.push(`start ${i} has no gold vein within ${BASE.naturalMaxDist} tiles outside its border`);
    const wood = (() => { let n = 0; for (let y = Math.max(0, s.y - 16); y < Math.min(h, s.y + 16); y++) for (let x = Math.max(0, s.x - 16); x < Math.min(w, s.x + 16); x++) if (map.tiles[y * w + x] === 2) n++; return n; })();
    if (wood < 20) bad.push(`start ${i} has only ${wood} forest tiles within 16 tiles`);
  });
  for (const g of map.gold) if (!passable(g.x, g.y)) bad.push(`gold at ${g.x},${g.y} is not on walkable ground`);
  for (const p of map.points) if (p.kind !== "pyramid" && !passable(p.x, p.y)) bad.push(`${p.kind} at ${p.x},${p.y} is not on walkable ground`);
  if (!opts.naval && map.starts.length > 1) {
    const r = reach(map, "infantry", map.starts[0]!);
    map.starts.forEach((s, i) => { if (!r[s.y * w + s.x]) bad.push(`start ${i} is unreachable on foot from start 0`); });
    const rc = reach(map, "cavalry", map.starts[0]!);
    map.starts.forEach((s, i) => { if (!rc[s.y * w + s.x]) bad.push(`start ${i} is unreachable for cavalry from start 0`); });
  }
  if (opts.naval) {
    // every start needs a shoreline to build a dock on, and the strait must really split the land
    const empty = new Uint8Array(w * h);
    map.starts.forEach((s, i) => {
      let found = false;
      for (let y = Math.max(0, s.y - BASE.dockMaxDist); y < Math.min(h, s.y + BASE.dockMaxDist) && !found; y++) for (let x = Math.max(0, s.x - BASE.dockMaxDist); x < Math.min(w, s.x + BASE.dockMaxDist); x++) {
        if (canPlace({ w, h, tiles: map.tiles, blocked: empty, gold: map.gold }, [], "dock", x, y)) { found = true; break; }
      }
      if (!found) bad.push(`start ${i} has no dock site within ${BASE.dockMaxDist} tiles`);
    });
    const r = reach(map, "infantry", map.starts[0]!);
    if (map.starts.every((s) => r[s.y * w + s.x])) bad.push("naval map is walkable end to end (the strait is not splitting it)");
  }
  if (opts.symmetry && opts.symmetry !== "none") {
    const diff = symmetryBreaks(opts.symmetry, w, h, map.tiles);
    if (diff > 0) bad.push(`${diff} tiles break the map's ${opts.symmetry} symmetry`);
  }
  return bad;
}

/** Fraction of walkable land tiles each start can reach within `radius` steps (equal for fair maps). */
export function openness(map: GameMap, start: { x: number; y: number }, radius = 20): number {
  let n = 0;
  const { w, h } = map;
  for (let y = Math.max(0, start.y - radius); y < Math.min(h, start.y + radius); y++) for (let x = Math.max(0, start.x - radius); x < Math.min(w, start.x + radius); x++) {
    if (MOVE_MULT[map.tiles[y * w + x]! as Terrain].infantry > 0) n++;
  }
  return n;
}
