import { T, type Terrain } from "../src/data/terrain";
import type { GameMap } from "../src/mapgen/types";

/** Hand-built map: `rows` of chars. s=steppe w=water f=ford r=rock m=mountain h=hill t=forest d=dunes */
export function mapFrom(rows: string[]): GameMap {
  const code: Record<string, Terrain> = { s: T.STEPPE, w: T.WATER, f: T.FORD, r: T.ROCK, m: T.MOUNTAIN, h: T.HILL, t: T.FOREST, d: T.DUNES };
  const h = rows.length;
  const w = rows[0]!.length;
  const tiles = new Uint8Array(w * h);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { tiles[y * w + x] = code[ch]!; }));
  return { w, h, tiles, blocked: new Uint8Array(w * h), road: new Uint8Array(w * h), starts: [], gold: [], points: [], seed: 0 };
}

import { addBuilding, spawnUnit } from "../src/systems/economy";
import { worldFromMap } from "../src/world";
import type { World } from "../src/types";

/**
 * A hand-made world with no starting units. Each player gets a far-away citadel (top-left / bottom-right
 * corner of the map) so victory logic doesn't eliminate anyone, unless `citadels` is false.
 */
export function testWorld(rows: string[], players = 2, citadels = true): World {
  const map = mapFrom(rows);
  const w = worldFromMap(map, 1, players);
  w.noBorders = true;
  if (citadels) {
    for (let o = 0; o < players; o++) {
      const x = o % 2 === 0 ? 0 : map.w - 3;
      const y = o % 2 === 0 ? 0 : map.h - 3;
      addBuilding(w, o, "citadel", x, y, true);
    }
  }
  return w;
}
export const rows = (w: number, h: number, ch = "s"): string[] => Array.from({ length: h }, () => ch.repeat(w));
export { spawnUnit, addBuilding };

/** Add a gold vein to a hand-made world (all the per-vein arrays grow with it). */
export function addVein(w: World, x: number, y: number, gold = 3500): number {
  w.map.gold.push({ x, y });
  const n = w.map.gold.length;
  const workers = new Int32Array(n); workers.set(w.veinWorkers);
  const left = new Float32Array(n); left.set(w.veinLeft); left[n - 1] = gold;
  w.veinWorkers = workers;
  w.veinLeft = left;
  return n - 1;
}
