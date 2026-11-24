import { describe, expect, it } from "vitest";
import { generateMap } from "../src/mapgen/generate";
import { mapFairness } from "../src/mapgen/fairness";
import { mapFrom } from "./helpers";

describe("generated map fairness", () => {
  it("every generated map treats its starts evenly (wood, open ground, plateaus, cliffs, walk to the centre and the nearest enemy)", () => {
    for (const players of [2, 3, 4, 5, 6]) {
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
        const m = generateMap(seed, players);
        const f = mapFairness(m);
        expect(f.unfair, `players ${players} seed ${seed}: ${JSON.stringify(f.spreads)}`).toEqual([]);
      }
    }
  }, 60000);
  it("the fairness check flags a map where one start is boxed in by cliffs and water", () => {
    const rows = Array.from({ length: 40 }, () => "s".repeat(40));
    const m = mapFrom(rows);
    m.starts = [{ x: 5, y: 5 }, { x: 34, y: 34 }];
    // wall the second start in behind a ring of rock with water outside it
    for (let y = 26; y <= 38; y++) for (let x = 26; x <= 38; x++) if (Math.max(Math.abs(x - 34), Math.abs(y - 34)) === 4) m.tiles[y * 40 + x] = 5;
    for (let y = 22; y <= 40 - 1; y++) for (let x = 22; x <= 39; x++) if (Math.max(Math.abs(x - 34), Math.abs(y - 34)) === 8 && m.tiles[y * 40 + x] === 0) m.tiles[y * 40 + x] = 3;
    expect(mapFairness(m).unfair.length).toBeGreaterThan(0);
  });
});
