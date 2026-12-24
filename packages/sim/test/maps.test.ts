import { describe, expect, it } from "vitest";
import { BASE, T } from "../src/data/terrain";
import { TERRITORY } from "../src/data/territory";
import { MAPS } from "../src/maps";
import { validateMap } from "../src/maps/validate";
import { createWorld, step } from "../src/world";

describe("authored maps", () => {
  for (const def of MAPS.filter((m) => m.id !== "steppe")) {
    for (const players of [def.minPlayers, def.maxPlayers].filter((v, i, a) => a.indexOf(v) === i)) {
      it(`${def.name} (${players}p) passes the fairness checks`, () => {
        const map = def.build(5, players);
        expect(map.starts).toHaveLength(players);
        expect(validateMap(map, { ...(def.naval ? { naval: true } : {}), ...(def.sym ? { symmetry: def.sym } : {}) })).toEqual([]);
      });
    }
    it(`${def.name}: every start has wood inside its starting border`, () => {
      const m = def.build(5, def.maxPlayers);
      for (const st of m.starts) {
        let trees = 0;
        for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.tiles[y * m.w + x] === T.FOREST && Math.hypot(x - st.x, y - st.y) <= TERRITORY.citadelRadius) trees++;
        expect(trees, `start ${st.x},${st.y}`).toBeGreaterThanOrEqual(20);
      }
    });
    it(`${def.name} runs a match for 20 seconds`, () => {
      const w = createWorld(3, def.minPlayers, def.id, { commanders: ["salahuddin", "baybars"] });
      for (let i = 0; i < 200; i++) step(w);
      expect(w.units.length).toBeGreaterThan(5);
    });
  }
  for (const id of ["baghdad", "constantinople"]) {
    it(`${id}: all four bases have gold and a grove close by`, () => {
      const m = MAPS.find((d) => d.id === id)!.build(5, 4);
      expect(m.starts).toHaveLength(4);
      for (const s of m.starts) {
        expect(m.gold.filter((g) => Math.hypot(g.x - s.x, g.y - s.y) <= 12).length).toBeGreaterThanOrEqual(1); // one vein inside the border
        expect(m.gold.filter((g) => Math.hypot(g.x - s.x, g.y - s.y) > 13 && Math.hypot(g.x - s.x, g.y - s.y) <= BASE.naturalMaxDist).length).toBeGreaterThanOrEqual(1); // more beyond it
        let trees = 0;
        for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.tiles[y * m.w + x] === T.FOREST && Math.hypot(x - s.x, y - s.y) <= 12) trees++;
        expect(trees).toBeGreaterThanOrEqual(50);
      }
    });
  }
  it("builds are deterministic per seed", () => {
    const a = MAPS[1]!.build(9, 2), b = MAPS[1]!.build(9, 2);
    expect(Buffer.from(a.tiles).equals(Buffer.from(b.tiles))).toBe(true);
  });
});
