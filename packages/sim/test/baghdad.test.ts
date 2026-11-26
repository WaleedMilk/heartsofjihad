import { describe, expect, it } from "vitest";
import { T } from "../src/data/terrain";
import { getMapDef } from "../src/maps";
import { reach } from "../src/maps/validate";

describe("Baghdad", () => {
  it("the Tigris can only be crossed at the single central ford, and there is no centre prize", () => {
    const m = getMapDef("baghdad").build(1, 2);
    expect(m.tiles[(m.h >> 1) * m.w + (m.w >> 1)]).toBe(T.FORD);
    expect(m.tiles.filter((t) => t === T.FORD).length).toBeGreaterThan(0);
    expect(m.points.some((p) => p.kind === "diwan")).toBe(false);
    const [a, b] = m.starts;
    expect(reach(m, "infantry", a!)[b!.y * m.w + b!.x]).toBe(1); // the central ford connects the banks
    const noFords = { ...m, tiles: m.tiles.map((t) => (t === T.FORD ? T.WATER : t)) };
    expect(reach(noFords, "infantry", a!)[b!.y * m.w + b!.x]).toBe(0); // and nothing else does
  });
});
