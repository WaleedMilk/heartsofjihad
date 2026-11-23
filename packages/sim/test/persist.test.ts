import { describe, expect, it } from "vitest";
import { createWorld, exportWorld, importWorld, snapshotFor, step } from "../src";

describe("saving a match", () => {
  it("a world saved mid-match and restored plays on exactly like the original", () => {
    const a = createWorld(11, 2, "steppe", { commanders: ["salahuddin", null] });
    for (let i = 0; i < 250; i++) step(a, []);
    const b = importWorld(structuredClone(exportWorld(a)));
    for (let i = 0; i < 150; i++) { step(a, []); step(b, []); }
    expect(b.tick).toBe(a.tick);
    expect(b.units.map((u) => [u.id, u.x, u.y, u.hp])).toEqual(a.units.map((u) => [u.id, u.x, u.y, u.hp]));
    expect(b.rng.state).toBe(a.rng.state);
    expect(Array.from(snapshotFor(b, 0, false).units)).toEqual(Array.from(snapshotFor(a, 0, false).units));
  });
});
