import { describe, expect, it } from "vitest";
import { MAPS } from "../src/maps";
import { validateMap } from "../src/maps/validate";
import { createWorld, step } from "../src/world";

describe("authored maps", () => {
  for (const def of MAPS.filter((m) => m.id !== "steppe")) {
    for (const players of [def.minPlayers, def.maxPlayers].filter((v, i, a) => a.indexOf(v) === i)) {
      it(`${def.name} (${players}p) passes the fairness checks`, () => {
        const map = def.build(5, players);
        expect(map.starts).toHaveLength(players);
        expect(validateMap(map, { ...(def.naval ? { naval: true } : {}), symmetry: 2 })).toEqual([]);
      });
    }
    it(`${def.name} runs a match for 20 seconds`, () => {
      const w = createWorld(3, def.minPlayers, def.id, { commanders: ["salahuddin", "baybars"] });
      for (let i = 0; i < 200; i++) step(w);
      expect(w.units.length).toBeGreaterThan(5);
    });
  }
  it("builds are deterministic per seed", () => {
    const a = MAPS[1]!.build(9, 2), b = MAPS[1]!.build(9, 2);
    expect(Buffer.from(a.tiles).equals(Buffer.from(b.tiles))).toBe(true);
  });
});
