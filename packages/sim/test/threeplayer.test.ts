import { describe, expect, it } from "vitest";
import { MAPS, getMapDef } from "../src/maps";
import { mapFairness } from "../src/mapgen/fairness";
import { reach, validateMap } from "../src/maps/validate";

describe("three-player maps", () => {
  for (const id of ["merv", "raqqa"]) {
    describe(id, () => {
      const def = getMapDef(id);
      it("is registered for exactly three players", () => {
        expect(MAPS.filter((m) => m.id === id)).toHaveLength(1);
        expect(def.minPlayers).toBe(3);
        expect(def.maxPlayers).toBe(3);
      });
      for (const seed of [1, 5, 9, 23]) {
        it(`seed ${seed}: valid, fair, connected, three starts`, () => {
          const m = def.build(seed, 3);
          expect(m.starts).toHaveLength(3);
          expect(validateMap(m)).toEqual([]);
          const f = mapFairness(m);
          expect(f.unfair).toEqual([]);
          expect(f.score).toBeLessThanOrEqual(1);
          for (const kind of ["infantry", "cavalry"] as const) {
            const r = reach(m, kind, m.starts[0]!);
            for (const s of m.starts) expect(r[s.y * m.w + s.x]).toBe(1);
          }
        });
      }
      it("starts sit about 120 degrees apart at the same radius", () => {
        const m = def.build(1, 3);
        const c = (m.w - 1) / 2;
        const rs = m.starts.map((s) => Math.hypot(s.x - c, s.y - c));
        expect(Math.max(...rs) - Math.min(...rs)).toBeLessThan(1.5);
        for (let i = 0; i < 3; i++) {
          const a = m.starts[i]!, b = m.starts[(i + 1) % 3]!;
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(rs[0]! * Math.sqrt(3) - 2);
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(rs[0]! * Math.sqrt(3) + 2);
        }
      });
      it("is deterministic for a seed and varies between seeds", () => {
        const a = def.build(9, 3), b = def.build(9, 3), c = def.build(10, 3);
        expect(Buffer.from(a.tiles).equals(Buffer.from(b.tiles))).toBe(true);
        expect(Buffer.from(a.tiles).equals(Buffer.from(c.tiles))).toBe(false);
      });
    });
  }
});
