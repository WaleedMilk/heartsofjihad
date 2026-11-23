import { describe, expect, it } from "vitest";
import { T } from "../src/data/terrain";
import { generateMap } from "../src/mapgen/generate";
import { getMapDef } from "../src/maps";

const low = (t: number): boolean => t !== T.HILL && t !== T.ROCK && t !== T.MOUNTAIN && t !== T.WATER && t !== T.FORD;

/** Plateaus (4-connected HILL regions) and, for each, the clusters of HILL tiles that touch low ground (its entrances). */
function plateaus(tiles: Uint8Array, size: number): Array<{ tiles: number; entrances: number }> {
  const seen = new Uint8Array(tiles.length);
  const out: Array<{ tiles: number; entrances: number }> = [];
  for (let s = 0; s < tiles.length; s++) {
    if (tiles[s] !== T.HILL || seen[s]) continue;
    const list = [s];
    seen[s] = 1;
    for (let k = 0; k < list.length; k++) {
      const c = list[k]!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const x = (c % size) + dx, y = Math.floor(c / size) + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const n = y * size + x;
        if (tiles[n] === T.HILL && !seen[n]) { seen[n] = 1; list.push(n); }
      }
    }
    const edge = list.filter((i) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const x = (i % size) + dx!, y = Math.floor(i / size) + dy!;
      return x >= 0 && y >= 0 && x < size && y < size && low(tiles[y * size + x]!);
    }));
    const es = new Set(edge);
    const done = new Set<number>();
    let clusters = 0;
    for (const e of edge) {
      if (done.has(e)) continue;
      clusters++;
      const q = [e];
      done.add(e);
      for (let k = 0; k < q.length; k++) {
        const c = q[k]!;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const x = (c % size) + dx, y = Math.floor(c / size) + dy;
          if (x < 0 || y < 0 || x >= size || y >= size) continue;
          const n = y * size + x;
          if (es.has(n) && !done.has(n)) { done.add(n); q.push(n); }
        }
      }
    }
    out.push({ tiles: list.length, entrances: clusters });
  }
  return out;
}

describe("plateaus", () => {
  it("every generated plateau is walled with one to four clearly defined ramps", () => {
    let total = 0;
    for (const players of [2, 3, 4, 6]) {
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const m = generateMap(seed, players);
        for (const p of plateaus(m.tiles, m.w)) {
          total++;
          expect(p.entrances, `seed ${seed} players ${players} plateau of ${p.tiles}`).toBeGreaterThanOrEqual(1);
          expect(p.entrances, `seed ${seed} players ${players} plateau of ${p.tiles}`).toBeLessThanOrEqual(4);
        }
      }
    }
    expect(total).toBeGreaterThan(10);
  });
});

describe("hand-made maps", () => {
  it("keep gold deposits on a plateau level with it, not in a pit", () => {
    const m = getMapDef("alamut").build(1, 2);
    const onPlateau = m.gold.filter((g) => m.tiles[g.y * m.w + g.x] === T.HILL);
    expect(onPlateau.length).toBeGreaterThan(0);
    for (const g of onPlateau) {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (Math.hypot(dx, dy) > 2) continue;
        expect(m.tiles[(g.y + dy) * m.w + g.x + dx]).not.toBe(T.STEPPE);
      }
    }
  });
});
