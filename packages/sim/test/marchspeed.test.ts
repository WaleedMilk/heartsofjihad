import { describe, expect, it } from "vitest";
import { UNITS } from "../src/data/units";
import { MOVEMENT } from "../src/data/world";
import { step } from "../src/world";
import { spawnUnit, testWorld } from "./helpers";

/** Open ground distance covered in 5 s by a lone unit ordered far away. */
function covered(kind: "infantry" | "cavalry" | "settler" | "mangonel"): number {
  const w = testWorld(Array.from({ length: 30 }, () => "s".repeat(120)));
  const u = spawnUnit(w, 0, kind, 10, 15);
  step(w, [{ t: "move", owner: 0, ids: [u.id], x: 100, y: 15, formation: "line" }]);
  for (let i = 0; i < 50; i++) step(w, []);
  return u.x - 10;
}

describe("march speed", () => {
  it("foot soldiers and siege march armyFootMult faster than the raw speed table; cavalry and settlers do not", () => {
    const base = (k: keyof typeof UNITS): number => UNITS[k].speed * MOVEMENT.tilesPerSpeedUnit * 5;
    expect(covered("infantry")).toBeCloseTo(base("infantry") * MOVEMENT.armyFootMult, 0);
    expect(covered("mangonel")).toBeCloseTo(base("mangonel") * MOVEMENT.armyFootMult, 0);
    expect(covered("settler")).toBeCloseTo(base("settler"), 0);
    expect(covered("cavalry")).toBeGreaterThan(base("cavalry") * 0.9); // steppe is a touch faster for horses, never slower
  });
});
