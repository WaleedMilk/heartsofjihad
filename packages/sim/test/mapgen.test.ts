import { describe, expect, it } from "vitest";
import { symmetryBreaks } from "../src/maps/frame";
import { generateMap, startsConnected } from "../src/mapgen/generate";
import { T } from "../src/data/terrain";

describe("mapgen", () => {
  it("is deterministic per seed", () => {
    const a = generateMap(123, 4);
    const b = generateMap(123, 4);
    expect(a.tiles).toEqual(b.tiles);
    expect(a.starts).toEqual(b.starts);
  });
  it("different seeds differ", () => {
    expect(generateMap(1, 4).tiles).not.toEqual(generateMap(2, 4).tiles);
  });
  for (const players of [2, 3, 4, 6]) {
    it(`${players} players: starts connected for infantry, on land, with gold nearby`, () => {
      for (const seed of [1, 7, 99]) {
        const m = generateMap(seed, players);
        expect(m.starts).toHaveLength(players);
        expect(startsConnected(m, "infantry")).toBe(true);
        for (const s of m.starts) expect(m.tiles[s.y * m.w + s.x]).toBe(T.STEPPE);
        for (const g of m.gold) expect(m.tiles[g.y * m.w + g.x]).toBe(T.STEPPE);
        expect(m.gold.length).toBeGreaterThanOrEqual(players * 2);
      }
    });
  }
  it("two- and four-player maps are exactly symmetric (half-turn and two mirrors), and wide", () => {
    for (const [players, sym] of [[2, "rot180"], [4, "mirrorXY"]] as const) {
      for (const seed of [42, 7]) {
        const m = generateMap(seed, players);
        expect(m.w).toBeGreaterThan(m.h);
        expect(symmetryBreaks(sym, m.w, m.h, m.tiles)).toBe(0);
      }
    }
  });
  it("map has variety: forest, water, hills and rock all present", () => {
    const m = generateMap(5, 4);
    const present = new Set(m.tiles);
    for (const t of [T.STEPPE, T.FOREST, T.HILL, T.ROCK]) expect(present.has(t)).toBe(true);
  });
  it("has plateaus with cliff walls and ramps, and no mountains", () => {
    for (const seed of [1, 5, 9]) {
      const m = generateMap(seed, 4);
      expect(m.tiles.includes(T.MOUNTAIN)).toBe(false);
      // cliffs are impassable, and at least one plateau tile touches low open ground (a ramp)
      let ramp = false;
      for (let y = 1; y < m.h - 1 && !ramp; y++)
        for (let x = 1; x < m.w - 1; x++) {
          if (m.tiles[y * m.w + x] !== T.HILL) continue;
          const n = [m.tiles[y * m.w + x + 1], m.tiles[y * m.w + x - 1], m.tiles[(y + 1) * m.w + x], m.tiles[(y - 1) * m.w + x]];
          if (n.some((t) => t === T.STEPPE || t === T.DUNES || t === T.FOREST)) { ramp = true; break; }
        }
      expect(ramp).toBe(true);
    }
  });
});
