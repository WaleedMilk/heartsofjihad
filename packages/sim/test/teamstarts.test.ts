import { describe, expect, it } from "vitest";
import { createWorld } from "../src/world";

describe("team spawns", () => {
  for (const id of ["constantinople", "baghdad"]) {
    it(`${id}: a 2v2 puts each team on its own bank (teammates start close, opponents far)`, () => {
      const w = createWorld(3, 4, id, { teams: [0, 0, 1, 1], commanders: [null, null, null, null] });
      const s = w.map.starts;
      const d = (a: number, b: number) => Math.hypot(s[a]!.x - s[b]!.x, s[a]!.y - s[b]!.y);
      expect(d(0, 1)).toBeLessThan(d(0, 2));
      expect(d(0, 1)).toBeLessThan(d(0, 3));
      expect(d(2, 3)).toBeLessThan(d(2, 0));
      expect(d(2, 3)).toBeLessThan(d(2, 1));
    });
    it(`${id}: free-for-all keeps the slot order`, () => {
      const a = createWorld(3, 4, id, { commanders: [null, null, null, null] });
      const b = createWorld(3, 4, id, { teams: [0, 1, 2, 3], commanders: [null, null, null, null] });
      expect(a.map.starts).toEqual(b.map.starts);
    });
  }
});
